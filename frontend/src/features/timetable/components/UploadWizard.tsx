/**
 * Upload a teacher or class timetable: select -> template -> upload ->
 * preview & edit -> validate -> publish. The file becomes a draft; nothing is
 * published until the admin reviews it and presses Publish.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { ManageOptions, Target, TargetState, TimetableKind, UploadIssue, UploadResult } from '../types';
import { ApiError, downloadTemplate, fetchTarget, uploadTimetable } from '../api';
import { PERIOD_TYPE_LABEL, DAY_SHORT, classLabel, fmtDateTime, initials } from '../utils';
import DraftEditor from './DraftEditor';
import { TTBanner, TTButton, TTCard, TTSegmented, TTSelect, TTStepper, TTText, useTTLayout, useTones } from '../ui/TimetableUi';

const MAX = 10 * 1024 * 1024;

export default function UploadWizard({ kind: fixedKind, initialTarget, options, onClose, onOpenPeriods, onDone }: {
  kind?: TimetableKind; initialTarget?: Target | null; options: ManageOptions | null;
  onClose: () => void; onOpenPeriods: () => void; onDone: (message: string) => void;
}) {
  const { colors } = useTheme();
  const tones = useTones();
  const { isDesktop } = useTTLayout();
  const [kind, setKind] = useState<TimetableKind>(initialTarget?.kind || fixedKind || 'class');
  const [teacherId, setTeacherId] = useState(initialTarget?.kind === 'teacher' ? initialTarget.teacherId : '');
  const [cls, setCls] = useState(initialTarget?.kind === 'class' ? `${initialTarget.grade}|${initialTarget.section}` : '');
  const [programme, setProgramme] = useState('');
  const [step, setStep] = useState(initialTarget ? 1 : 0);
  const [state, setState] = useState<TargetState | null>(null);
  const [stateError, setStateError] = useState('');
  const [downloading, setDownloading] = useState('');
  const [file, setFile] = useState<{ blob: Blob; name: string; size: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<{ message: string; issues?: UploadIssue[]; pdfUnavailable?: boolean; needsPeriods?: boolean } | null>(null);
  const [askReplace, setAskReplace] = useState<{ updatedAt: string; updatedBy: string | null } | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const dropRef = useRef<any>(null);

  const target: Target | null = kind === 'teacher' ? (teacherId ? { kind, teacherId } : null)
    : cls ? { kind, grade: cls.split('|')[0], section: cls.split('|')[1] || '' } : null;
  const teacher = options?.teachers.find((t) => t.id === teacherId) || null;
  const label = kind === 'teacher' ? teacher?.name || '' : classLabel(cls.split('|')[0], cls.split('|')[1]);
  const accept = kind === 'class' ? '.xlsx,.csv,.pdf' : '.xlsx,.csv';

  const programmes = useMemo(() => [...new Set((options?.classes || []).map((c) => c.programme).filter(Boolean))] as string[], [options]);
  const classOpts = (options?.classes || []).filter((c) => !programme || c.programme === programme).map((c) => ({ value: `${c.grade}|${c.section}`, label: c.label, sub: c.programme ? `IB ${c.programme}` : undefined }));

  useEffect(() => {
    if (!target || step < 1) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the old error before a new fetch
    setStateError('');
    fetchTarget(target).then((s) => { if (alive) setState(s); }).catch((e) => { if (alive) setStateError(e.message); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch when the chosen target changes
  }, [kind, teacherId, cls, step >= 1]);

  const choose = (f: File) => {
    setProblem(null);
    const ok = kind === 'class' ? /\.(xlsx|csv|pdf)$/i.test(f.name) : /\.(xlsx|csv)$/i.test(f.name);
    if (!ok) { setProblem({ message: kind === 'class' ? 'Choose an .xlsx, .csv or .pdf file.' : 'Choose an .xlsx or .csv file made from the teacher template.' }); return; }
    if (f.size > MAX) { setProblem({ message: 'The file must be under 10 MB.' }); return; }
    if (!f.size) { setProblem({ message: 'That file is empty.' }); return; }
    setFile({ blob: f, name: f.name, size: f.size });
  };
  const pick = () => {
    if (Platform.OS !== 'web') { setProblem({ message: 'Upload timetables from the web app on a computer.' }); return; }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => { const f = input.files?.[0]; if (f) choose(f); };
    input.click();
  };

  // Web drag & drop on the drop zone.
  useEffect(() => {
    if (Platform.OS !== 'web' || step !== 2) return;
    const node: HTMLElement | null = dropRef.current;
    if (!node || !node.addEventListener) return;
    const over = (e: DragEvent) => { e.preventDefault(); setDragging(true); };
    const leave = () => setDragging(false);
    const drop = (e: DragEvent) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer?.files?.[0]; if (f) choose(f); };
    node.addEventListener('dragover', over); node.addEventListener('dragleave', leave); node.addEventListener('drop', drop);
    return () => { node.removeEventListener('dragover', over); node.removeEventListener('dragleave', leave); node.removeEventListener('drop', drop); };
  });

  const download = async (format: 'xlsx' | 'csv') => {
    if (!target) return;
    setDownloading(format); setProblem(null);
    try { await downloadTemplate(target, format); } catch (e) {
      const err = e as ApiError;
      setProblem({ message: err.message, needsPeriods: !!err.body?.needsPeriodSettings });
    } finally { setDownloading(''); }
  };

  const send = async (replace: boolean) => {
    if (!target || !file) return;
    setUploading(true); setProblem(null); setAskReplace(null);
    try {
      const r = await uploadTimetable(target, file.blob, file.name, replace);
      setResult(r);
      setStep(3);
    } catch (e) {
      const err = e as ApiError;
      if (err.body?.draftExists) setAskReplace({ updatedAt: err.body.draft?.updatedAt, updatedBy: err.body.draft?.updatedBy });
      else setProblem({ message: err.message, issues: err.body?.issues, pdfUnavailable: !!err.body?.pdfUnavailable, needsPeriods: !!err.body?.needsPeriodSettings });
    } finally { setUploading(false); }
  };

  const steps = [kind === 'teacher' ? 'Select teacher' : 'Select class', 'Download template', 'Upload file', 'Preview & edit', 'Validate', 'Publish'];

  if (step === 3 && result && target) {
    return (
      <View style={{ gap: 14 }}>
        <TTCard><TTStepper steps={steps} current={3} /></TTCard>
        <DraftEditor draft={result.draft} label={label} options={options} parseIssues={result.parse.issues} liveVersionNo={state?.live?.versionNo ?? null} today={state?.today || new Date().toISOString().slice(0, 10)}
          onReload={() => { setResult(null); setStep(2); }}
          onDone={(published, message) => (published || message ? onDone(message || '') : onClose())} />
      </View>
    );
  }

  const sched = state?.schedule;
  const side = (
    <View style={{ gap: 14 }}>
      {target && (
        <TTCard highlight style={{ gap: 8 }}>
          <TTText variant="label">{kind === 'teacher' ? 'Selected teacher' : 'Selected class'}</TTText>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardDark, alignItems: 'center', justifyContent: 'center' }}>
              {kind === 'teacher' ? <Text style={{ fontWeight: '800', color: colors.primary }}>{initials(label)}</Text> : <Feather name="layers" size={20} color={colors.primary} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 16, color: colors.textHeading }}>{label}</Text>
              {kind === 'teacher' && teacher && <TTText variant="small">{[teacher.email, (teacher.subjects || []).join(', ')].filter(Boolean).join(' · ')}</TTText>}
              {state?.live ? <TTText variant="small">Live: version {state.live.versionNo} · {fmtDateTime(state.live.publishedAt)}</TTText> : state ? <TTText variant="small">No published timetable yet</TTText> : null}
            </View>
          </View>
          {state?.draft && <TTBanner tone="warning" title="A draft is already open">{`Saved ${fmtDateTime(state.draft.updatedAt)}${state.draft.updatedBy ? ` by ${state.draft.updatedBy}` : ''}. Uploading asks before replacing it.`}</TTBanner>}
        </TTCard>
      )}
      <TTCard style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Feather name="clock" size={18} color={colors.primary} />
          <TTText variant="h3" style={{ flex: 1 }}>Periods</TTText>
          <TTButton size="sm" variant="secondary" label="Configure" iconRight="arrow-right" onPress={onOpenPeriods} />
        </View>
        {sched ? (
          <TTText variant="small">
            {sched.workingDays.map((d) => DAY_SHORT[d]).join(', ')} · {sched.periods.filter((p) => p.type === 'class').length} class periods, {sched.periods.filter((p) => p.type !== 'class').map((p) => p.name || PERIOD_TYPE_LABEL[p.type]).join(', ') || 'no breaks'}
            {sched.source === 'timetables' ? ' (from existing timetables: save Period Settings to confirm)' : ''}
          </TTText>
        ) : state ? <TTText variant="small" color={tones.warning.fg}>No bell schedule yet. Set up Period Settings first.</TTText> : <TTText variant="small">Choose who the timetable is for.</TTText>}
      </TTCard>
      <TTCard style={{ gap: 6 }}>
        <TTText variant="h3">File requirements</TTText>
        {[
          `Use the Aivorah ${kind} timetable template.`,
          kind === 'class' ? 'Supported: .xlsx, .csv (or a .pdf, read by AI and always reviewed).' : 'Supported: .xlsx, .csv.',
          'One row per day and period; keep Day, Period and Period ID as downloaded.',
          kind === 'teacher' ? 'Columns: Day, Period, Start, End, Session Type, Subject, Grade, Section, Room.' : 'Columns: Day, Period, Start, End, Session Type, Subject, Teacher Email, Room.',
          'Up to 10 MB and 2,000 rows.',
        ].map((t) => (
          <View key={t} style={{ flexDirection: 'row', gap: 8 }}>
            <Feather name="check" size={15} color={tones.success.fg} style={{ marginTop: 3 }} />
            <TTText variant="small" style={{ flex: 1 }}>{t}</TTText>
          </View>
        ))}
      </TTCard>
      <TTBanner tone="info" title="Synchronization">
        {kind === 'teacher' ? 'Before publishing, this teacher timetable is checked against the class timetables (same class, subject and time) and against other teachers and rooms.'
          : 'Before publishing, this class timetable is checked against teacher timetables for double-booked teachers and rooms.'}
      </TTBanner>
    </View>
  );

  const main = (
    <TTCard style={{ gap: 16 }}>
      {step === 0 && (
        <>
          <TTText variant="h2">Step 1: {kind === 'teacher' ? 'Select the teacher' : 'Select the class'}</TTText>
          {!fixedKind && <TTSegmented label="Timetable type" value={kind} onChange={(k) => { setKind(k); setState(null); }} options={[{ key: 'teacher', label: 'Teacher timetable' }, { key: 'class', label: 'Class timetable' }]} />}
          {kind === 'teacher' ? (
            <TTSelect label="Teacher *" value={teacherId} onChange={(v) => { setTeacherId(v); setState(null); }} searchable placeholder="Choose a teacher" testID="tt-wizard-teacher"
              options={(options?.teachers || []).map((t) => ({ value: t.id, label: t.name, sub: [t.email, (t.subjects || []).join(', ')].filter(Boolean).join(' · ') }))} />
          ) : (
            <View style={{ gap: 12 }}>
              {programmes.length > 0 && <TTSelect label="Programme" value={programme} onChange={(v) => { setProgramme(v); setCls(''); }} options={[{ value: '', label: 'All programmes' }, ...programmes.map((p) => ({ value: p, label: `IB ${p}` }))]} />}
              <TTSelect label="Grade and section *" value={cls} onChange={(v) => { setCls(v); setState(null); }} searchable placeholder="Choose a class" options={classOpts} testID="tt-wizard-class" />
            </View>
          )}
          {!options && <TTText variant="small">Loading teachers and classes…</TTText>}
        </>
      )}
      {step === 1 && (
        <>
          <TTText variant="h2">Step 2: Download the template</TTText>
          <TTText>The template is made for {label} from your bell schedule{state?.live ? ' and is filled with the live timetable, so you only change what is new' : ''}. It has dropdowns with your school’s {kind === 'teacher' ? 'classes' : 'teachers'}, subjects and rooms.</TTText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <TTButton icon="download" label="Download Excel (.xlsx)" onPress={() => download('xlsx')} loading={downloading === 'xlsx'} disabled={!sched} testID="tt-download-xlsx" />
            <TTButton variant="secondary" icon="file-text" label="Download CSV" onPress={() => download('csv')} loading={downloading === 'csv'} disabled={!sched} />
          </View>
          {stateError && <TTBanner tone="error" title="Could not load this timetable">{stateError}</TTBanner>}
        </>
      )}
      {step === 2 && (
        <>
          <TTText variant="h2">Step 3: Upload the filled file</TTText>
          <Pressable ref={dropRef} onPress={pick} accessibilityRole="button" accessibilityLabel={`Choose a file (${accept})`} testID="tt-dropzone"
            style={(s: any) => [{ alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 16, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: dragging || s.hovered ? colors.primary : colors.borderColor, backgroundColor: dragging ? colors.navActiveBg : colors.surfaceSubtle }]}>
            <Feather name="upload-cloud" size={34} color={colors.primary} />
            <TTText variant="h3">{file ? file.name : 'Drag and drop your file here, or click to browse'}</TTText>
            <TTText variant="small">{file ? `${Math.max(1, Math.round(file.size / 1024))} KB · click to choose another` : `Supported: ${accept.replace(/\./g, '').toUpperCase().replace(/,/g, ', ')} · up to 10 MB`}</TTText>
          </Pressable>
          {askReplace && (
            <TTBanner tone="warning" title="Replace the open draft?" action={(
              <><TTButton size="sm" label="Replace draft with this file" onPress={() => send(true)} loading={uploading} testID="tt-replace-draft" /><TTButton size="sm" variant="secondary" label="Keep the draft" onPress={() => setAskReplace(null)} /></>
            )}>
              {`${label} already has an unpublished draft (saved ${fmtDateTime(askReplace.updatedAt)}${askReplace.updatedBy ? ` by ${askReplace.updatedBy}` : ''}). The published timetable is not affected either way.`}
            </TTBanner>
          )}
        </>
      )}
      {problem && (
        <TTBanner tone="error" title="Not uploaded" testID="tt-upload-error" action={problem.needsPeriods ? <TTButton size="sm" label="Open Period Settings" onPress={onOpenPeriods} /> : problem.pdfUnavailable ? <TTButton size="sm" variant="secondary" icon="download" label="Download the template instead" onPress={() => { setProblem(null); setStep(1); }} /> : undefined}>
          {problem.issues?.length ? (
            <View style={{ gap: 4 }}>
              <TTText variant="small">{problem.message}</TTText>
              {problem.issues.slice(0, 12).map((i, n) => <TTText key={n} variant="small">• {i.row ? `Row ${i.row}: ` : ''}{i.message}</TTText>)}
            </View>
          ) : problem.message}
        </TTBanner>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.borderColor, paddingTop: 14 }}>
        <TTButton variant="secondary" label={step === 0 ? 'Cancel' : 'Back'} icon={step === 0 ? undefined : 'arrow-left'} onPress={() => (step === 0 || (step === 1 && initialTarget) ? onClose() : setStep(step - 1))} />
        {step === 0 && <TTButton label="Next: Download template" iconRight="arrow-right" onPress={() => setStep(1)} disabled={!target} testID="tt-wizard-next" />}
        {step === 1 && <TTButton label={kind === 'class' ? 'Next: Upload file' : 'I have the file: Upload'} iconRight="arrow-right" onPress={() => setStep(2)} disabled={!state} testID="tt-wizard-next" />}
        {step === 2 && <TTButton icon="upload" label="Upload and preview" onPress={() => send(false)} loading={uploading} disabled={!file} testID="tt-wizard-upload" />}
      </View>
    </TTCard>
  );

  return (
    <View style={{ gap: 14 }} testID="tt-upload-wizard">
      <TTCard><TTStepper steps={steps} current={step} /></TTCard>
      {isDesktop ? (
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 0 }}>{main}</View>
          <View style={{ width: 380 }}>{side}</View>
        </View>
      ) : <View style={{ gap: 14 }}>{main}{side}</View>}
    </View>
  );
}
