import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { speakWithBoundary, playClip, playNarrationClip, stopSpeaking, sentencesWithOffsets } from '../utils/audio';
import { lessonSpeech, type LessonSpeech } from '../services/lessonNarrationApi';
import { profileFor } from '../utils/playVoices';
import { splitWords, buildBoundaries, wordWeight } from '../../../../../utils/wordTiming';
import { spokenWord } from '../../../../../utils/aiReply';
import type { ListenStep, PlayLine } from '../types';

export type NarrationLine = ReturnType<typeof sentencesWithOffsets>[number] & { line?: PlayLine };

// ── Sentence-by-sentence narration engine ────────────────────────────────
// Each SENTENCE is spoken as its own short utterance, then the engine
// advances to the next. This is the reliable, premium approach (Khan Kids /
// Read-Along style): pause/resume never desync, the highlighted line is
// exact (we drive it), seeking maps to whole lines, and pauses fall only at
// punctuation — no robotic word-by-word gaps. `sentenceIdx` is the single
// source of truth for which line is active.
// A play step is spoken one character line at a time; anything else one sentence at a time.
function sentencesFor(step: ListenStep | undefined): NarrationLine[] {
  if (!step) return [];
  if (step.lines?.length) return step.lines.map((line) => ({ sentence: line.text, start: 0, end: line.text.length, line }));
  return sentencesWithOffsets(step.text);
}

// What is actually said for a line: dashes, markdown symbols and emoji stay on screen but are not spoken.
function spokenTokensOf(tokens: string[]): string[] {
  return tokens.map((t) => { const w = spokenWord(t.trim()); return w ? w + (t.match(/\s*$/)?.[0] || ' ') : ''; });
}
export function spokenText(text: string): string {
  return spokenTokensOf(splitWords(text)).join('').trim();
}

// Every Listen line is read in the lesson voice (ElevenLabs, made once and saved on the server):
// narration, the maths tutor, a play's narrator and characters, and Hindi or Urdu lessons. Only where
// audio can't play here (the native app) does the browser/device voice read it.
function usesLessonVoice(): boolean {
  return Platform.OS === 'web' && typeof Audio !== 'undefined';
}

export function useNarration(listenSteps: ListenStep[], isPoem: boolean, lang?: string, navigation?: any) {
  const [listenStep, setListenStep] = useState(0);
  const [listenPlaying, setListenPlaying] = useState(false);
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [paused, setPaused] = useState(false); // stopped mid-line by the student; the word stays lit
  const wordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lineGuardRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [visitedSteps, setVisitedSteps] = useState<Set<number>>(new Set([0]));
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [clockTick, setClockTick] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);

  const playSeqRef = useRef(0); // token invalidates stale onEnd callbacks
  const listenSentencesRef = useRef<NarrationLine[]>([]);
  const playbackRateRef = useRef(playbackRate);
  useEffect(() => { playbackRateRef.current = playbackRate; }, [playbackRate]);
  const langRef = useRef(lang);
  useEffect(() => { langRef.current = lang; }, [lang]);
  const isPoemRef = useRef(isPoem);
  useEffect(() => { isPoemRef.current = isPoem; }, [isPoem]);
  const sentenceYRef = useRef<Record<number, number>>({});
  const leftScrollRef = useRef<any>(null);

  const currentListenStep = listenSteps[listenStep];
  const listenSentences: NarrationLine[] = useMemo(() => sentencesFor(currentListenStep), [currentListenStep]);
  useEffect(() => { listenSentencesRef.current = listenSentences; }, [listenSentences]);
  const listenStepRef = useRef(0);
  useEffect(() => { listenStepRef.current = listenStep; }, [listenStep]);

  // Speak sentence `idx` of the current step (from word `fromWord`, after a pause), then chain to the next.
  function speakFromSentence(idx: number, fromWord = 0) {
    const sents = listenSentencesRef.current;
    if (!sents.length) return;
    const clamped = Math.max(0, Math.min(sents.length - 1, idx));
    const seq = ++playSeqRef.current; // start a fresh sequence
    setPaused(false);
    setSentenceIdx(clamped);
    setListenPlaying(true);
    const speakIdx = (i: number) => {
      if (seq !== playSeqRef.current) return; // superseded — stop
      if (i >= sents.length) { // reached the end
        const stepNow = listenStepRef.current;
        setVisitedSteps(prev => new Set(prev).add(stepNow));
        setCompletedSteps(prev => new Set(prev).add(stepNow));
        // A play carries on into its next scene by itself; the maths tutor stops so the student can try the problem.
        if (sents[0]?.line && sents[0].line.speaker !== 'Tutor' && stepNow + 1 < listenSteps.length) {
          setTimeout(() => { if (seq === playSeqRef.current) playListenStep(stepNow + 1); }, 900);
          return;
        }
        // Finished: the next Play starts again from the top (a play script from its first scene).
        clearWordTimer();
        setListenPlaying(false);
        setSentenceIdx(0);
        setWordIdx(0);
        if (sents[0]?.line && sents[0].line.speaker !== 'Tutor' && stepNow > 0) {
          setListenStep(0);
          listenStepRef.current = 0;
          listenSentencesRef.current = sentencesFor(listenSteps[0]);
        }
        leftScrollRef.current?.scrollTo?.({ y: 0, animated: true });
        return;
      }
      setSentenceIdx(i);
      const line = sents[i].line;
      const sentence = sents[i].sentence.trim();
      const startWord = i === clamped ? fromWord : 0;
      let advanced = false;
      const next = () => {
        if (seq !== playSeqRef.current || advanced) return;
        advanced = true;
        clearWordTimer();
        // Poem cadence: a short breath between lines; a play pauses for the change of speaker.
        const gap = line ? (line.stage ? 500 : 350) : isPoemRef.current ? 450 : 0;
        if (gap) setTimeout(() => { if (seq === playSeqRef.current) speakIdx(i + 1); }, gap);
        else speakIdx(i + 1);
      };
      const guardFor = (ms: number) => {
        // Safety net: if the voice never reports the end of this line, move on anyway.
        if (lineGuardRef.current) clearTimeout(lineGuardRef.current);
        lineGuardRef.current = setTimeout(() => { if (!advanced && seq === playSeqRef.current) { stopSpeaking(); next(); } }, ms);
      };
      const browserVoice = () => {
        if (seq !== playSeqRef.current) return;
        const follow = followWords(sentence, seq, startWord);
        if (!follow.spoken) { next(); return; }
        guardFor(follow.estMs * 3 + 8000);
        speakWithBoundary(
          follow.spoken,
          follow.onWord,
          next,
          playbackRateRef.current,
          { ...(line ? profileFor(line.speaker, line.stage ? undefined : line.direction) : {}), ...(langRef.current && langRef.current !== 'en' ? { lang: langRef.current } : {}) },
          follow.onStart,
        );
      };
      // A recorded line, when the lesson voice can't be had, plays as it was recorded; failing that, the browser voice reads it.
      const recordedOrBrowser = () => {
        if (seq !== playSeqRef.current) return;
        if (!line?.audio) { browserVoice(); return; }
        const follow = followWords(sentence, seq, startWord);
        guardFor(follow.estMs * 3 + 8000);
        if (playClip(line.audio, playbackRateRef.current, next, browserVoice)) follow.onStart();
        else browserVoice();
      };
      const full = spokenText(sentence);
      if (!full) { next(); return; }
      if (!usesLessonVoice()) { recordedOrBrowser(); return; }
      // The lesson voice: the whole line is fetched (made once, then saved) and, after a pause, played from the paused word.
      setWordIdx(startWord > 0 ? startWord : -1);
      lessonSpeech(full).then((speech) => {
        if (seq !== playSeqRef.current) return;
        if (!speech || !playLessonLine(speech, sentence, seq, startWord, next, recordedOrBrowser, guardFor)) recordedOrBrowser();
      });
      // Have the next line ready before this one ends.
      const after = sents[i + 1];
      if (after) {
        const nextText = spokenText(after.sentence.trim());
        if (nextText) lessonSpeech(nextText);
      }
    };
    speakIdx(clamped);
  }

  function clearWordTimer() {
    if (wordTimerRef.current) { clearInterval(wordTimerRef.current); wordTimerRef.current = null; }
    if (lineGuardRef.current) { clearTimeout(lineGuardRef.current); lineGuardRef.current = null; }
  }

  // Word-by-word highlight (same weighting as the bedtime-story reader). Nothing lights up until
  // the voice actually starts (browser voices can take 1-2s). The voice's word boundaries drive it;
  // voices that send none fall back to a weighted estimate counted from the start of speech.
  function followWords(text: string, seq: number, fromWord = 0) {
    clearWordTimer();
    const all = splitWords(text);
    const from = Math.min(Math.max(0, fromWord), all.length - 1);
    const tokens = all.slice(from);
    const spokenTokens = spokenTokensOf(tokens);
    const starts: number[] = [];
    let at = 0;
    for (const t of spokenTokens) { starts.push(at); at += t.length; }
    const bounds = buildBoundaries(tokens);
    const estMs = tokens.reduce((a, t) => a + wordWeight(t), 0) * 220 / (playbackRateRef.current || 1);
    let fromVoice = false;
    let started = false;
    setWordIdx(from > 0 ? from : -1);
    const onStart = () => {
      if (seq !== playSeqRef.current || started) return;
      started = true;
      setWordIdx(from);
      const t0 = Date.now();
      wordTimerRef.current = setInterval(() => {
        if (seq !== playSeqRef.current || fromVoice) { if (wordTimerRef.current) clearInterval(wordTimerRef.current); wordTimerRef.current = null; return; }
        const ratio = (Date.now() - t0) / estMs;
        const found = bounds.findIndex((b) => ratio < b);
        setWordIdx(from + (found === -1 ? tokens.length - 1 : found));
      }, 100);
    };
    // Index (from the start of the line) of the word that the spoken text's character `charIndex` belongs to.
    const tokenAt = (charIndex: number) => {
      let idx = 0;
      while (idx + 1 < starts.length && starts[idx + 1] <= charIndex) idx += 1;
      return from + idx;
    };
    const onWord = (charIndex: number) => {
      if (seq !== playSeqRef.current) return;
      started = true;
      fromVoice = true;
      setWordIdx(tokenAt(charIndex));
    };
    return { spoken: spokenTokens.join('').trim(), estMs, onStart, onWord, tokenAt };
  }

  // Plays a line in the lesson voice; false when it cannot play here. The highlight follows the clip's own
  // word timings; without them it is estimated. After a pause the clip starts at the paused word.
  function playLessonLine(
    speech: LessonSpeech, sentence: string, seq: number, startWord: number,
    next: () => void, fallback: () => void, guardFor: (ms: number) => void,
  ): boolean {
    const timings = speech.wordTimings?.length ? speech.wordTimings : null;
    const follow = followWords(sentence, seq, 0);
    const charStarts: number[] = [];
    let at = 0;
    for (const t of timings || []) {
      const found = follow.spoken.indexOf(t.word, at);
      charStarts.push(found < 0 ? at : found);
      if (found >= 0) at = found + t.word.length;
    }
    let startAt = 0;
    if (timings && startWord > 0) {
      const k = charStarts.findIndex((c) => follow.tokenAt(c) >= startWord);
      if (k > 0) { startAt = Math.max(0, timings[k].startTime - 0.05); setWordIdx(follow.tokenAt(charStarts[k])); }
    }
    guardFor(follow.estMs * 3 + 15000);
    let failed = false;
    const clip = playNarrationClip(speech.audioUrl, playbackRateRef.current, startAt, {
      onStart: () => {
        if (seq !== playSeqRef.current) return;
        if (!timings) { follow.onStart(); return; }
        wordTimerRef.current = setInterval(() => {
          if (seq !== playSeqRef.current || !clip) return;
          const now = clip.currentTime;
          let k = -1;
          while (k + 1 < timings.length && timings[k + 1].startTime <= now) k += 1;
          if (k >= 0) follow.onWord(charStarts[k]);
        }, 80);
      },
      onEnd: next,
      onFail: () => { if (!failed && seq === playSeqRef.current) { failed = true; fallback(); } },
    });
    return !!clip;
  }

  function stopNarration() {
    setPaused(false);
    clearWordTimer();
    playSeqRef.current++; // invalidate any pending onEnd
    stopSpeaking();
    setListenPlaying(false);
  }

  function playListenStep(i: number) {
    if (!listenSteps[i]) return;
    stopNarration();
    setListenStep(i);
    setSentenceIdx(0);
    setWordIdx(0);
    setVisitedSteps(prev => new Set(prev).add(i));
    // Load the new step's lines now: waiting for the re-render let a quick start read the previous step again.
    listenSentencesRef.current = sentencesFor(listenSteps[i]);
    listenStepRef.current = i;
    speakFromSentence(0);
  }

  function toggleListenPlay() {
    if (listenPlaying) {
      stopNarration(); // clean pause — no desync
      setPaused(true);
    } else {
      speakFromSentence(sentenceIdx, Math.max(0, wordIdx)); // carry on from the paused word
    }
  }

  function repeatStep() {
    stopNarration();
    setSentenceIdx(0);
    setTimeout(() => speakFromSentence(0), 0);
  }

  function goToListenStep(i: number, onNavigate?: () => void) {
    if (i < 0 || i >= listenSteps.length) return;
    stopNarration();
    setListenStep(i);
    setSentenceIdx(0);
    setWordIdx(0);
    setVisitedSteps(prev => new Set(prev).add(i));
    onNavigate?.();
  }

  // Previous / Next line (wired to the ⟲10 / ⟳10 transport buttons). Jumping
  // by whole sentences is accurate and meaningful for a Grade-1 reader, unlike
  // the old proportional char-offset guess the Web Speech API forced.
  function skipBy(deltaSec: number) {
    const sents = listenSentencesRef.current;
    if (!sents.length) return;
    const target = Math.max(0, Math.min(sents.length - 1, sentenceIdx + (deltaSec < 0 ? -1 : 1)));
    if (listenPlaying) speakFromSentence(target);
    else { setSentenceIdx(target); setWordIdx(0); }
  }

  function changePlaybackRate(nextRate: number) {
    setPlaybackRate(nextRate);
    playbackRateRef.current = nextRate;
    if (listenPlaying) speakFromSentence(sentenceIdx, Math.max(0, wordIdx)); // carry on at the new rate
  }

  function resetNarration() {
    playSeqRef.current++;
    stopSpeaking();
    setListenPlaying(false);
    setPaused(false);
    setListenStep(0);
    setSentenceIdx(0);
    setWordIdx(0);
    setVisitedSteps(new Set([0]));
    setCompletedSteps(new Set());
  }

  // Ticks every 200ms while a part is actually playing, so the elapsed-time
  // readout moves in real time instead of only updating on word boundaries.
  useEffect(() => {
    if (!listenPlaying) return;
    const id = setInterval(() => setClockTick(t => t + 1), 200);
    return () => clearInterval(id);
  }, [listenPlaying]);

  // Auto-scrolls the passage so the sentence being read stays in view, the
  // same "keep the current line ~1/3 down" behaviour as the bedtime-story
  // Read Along screen.
  useEffect(() => { sentenceYRef.current = {}; }, [listenStep]);
  useEffect(() => {
    if (!listenPlaying) return;
    const y = sentenceYRef.current[sentenceIdx];
    if (y == null) return;
    const target = Math.max(0, y - 130);
    leftScrollRef.current?.scrollTo?.({ y: target, animated: true });
  }, [sentenceIdx, listenPlaying]);

  useEffect(() => () => { playSeqRef.current++; clearWordTimer(); stopSpeaking(); }, []);
  // Drawer screens stay mounted when the student leaves, so stop the voice on blur too.
  useEffect(() => {
    if (typeof navigation?.addListener !== 'function') return;
    return navigation.addListener('blur', stopNarration);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stopNarration only uses refs and state setters
  }, [navigation]);

  return {
    listenStep, listenPlaying, paused, sentenceIdx, wordIdx, visitedSteps, completedSteps, clockTick,
    playbackRate, speedMenuOpen, setSpeedMenuOpen,
    currentListenStep, listenSentences,
    sentenceYRef, leftScrollRef,
    speakFromSentence, stopNarration, playListenStep, toggleListenPlay,
    repeatStep, goToListenStep, skipBy, changePlaybackRate, resetNarration,
  };
}
