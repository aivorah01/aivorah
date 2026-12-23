(function () {
  const root = document.documentElement;
  const intro = document.getElementById('siteIntro');
  if (!root.classList.contains('intro-active')) {
    intro.remove();
    return;
  }

  const video = document.getElementById('introVideo');
  const finalFrame = document.getElementById('introFinal');
  // Blurred copy behind the video on portrait screens only; it loads only when it is shown.
  const backdrop = document.getElementById('introBackdrop');
  const portrait = window.matchMedia('(orientation: portrait)');
  // Phones held upright get the portrait cut of the intro (720×1280), with its own poster and end frame.
  // Chosen once, when the intro starts. Tablets, desktops and TVs keep the 16:9 video.
  const phoneQuery = window.matchMedia('(orientation: portrait) and (max-width: 767px)');
  let phone = phoneQuery.matches;
  if (phone) {
    root.classList.add('intro-phone');
    video.poster = '/home/ai-tutor-mobile-poster.jpg';
    video.src = '/home/ai-tutor-mobile.mp4';
    finalFrame.src = '/home/ai-tutor-mobile-final.jpg';
  }
  // Phones first see the "Tap to Enter" welcome screen (home/entry); the video waits for that tap.
  const hasEntry = root.classList.contains('entry-active') && typeof window.setupIntroEntry === 'function';
  if (!hasEntry) root.classList.remove('entry-active');
  let waitingForEntry = hasEntry;
  const curtain = intro.querySelector('.intro-curtain-left');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const holdDuration = 2000;
  const playbackLimit = 30000;
  let playbackDeadline = hasEntry ? undefined : setTimeout(closeIntro, playbackLimit);
  let holdTimer;
  let revealTimer;
  let playAttempt = 0;
  let closed = false;
  let startupTimer = hasEntry ? undefined : setTimeout(closeIntro, 8000);

  function markSeen() {
    try { window.sessionStorage.setItem('aivorah-intro-seen', '1'); } catch (e) {}
  }

  // Loads the video out of sight, then hands over to the welcome screen (home/entry/entry.js).
  function prepareEntry() {
    video.preload = 'auto';
    video.removeAttribute('poster');
    video.load();
    if (phoneQuery.addEventListener) phoneQuery.addEventListener('change', function () {
      if (!waitingForEntry) return;
      phone = phoneQuery.matches;
      root.classList.toggle('intro-phone', phone);
      video.src = phone ? '/home/ai-tutor-mobile.mp4' : '/home/ai-tutor-demo.mp4';
      finalFrame.src = phone ? '/home/ai-tutor-mobile-final.jpg' : '/home/ai-tutor-final.jpg';
    }, options);
    window.setupIntroEntry({
      video: video,
      signal: listeners.signal,
      onEnter: function () {
        waitingForEntry = false;
        clearTimeout(startupTimer);
        clearTimeout(playbackDeadline);
        startupTimer = setTimeout(closeIntro, 12000);
        playbackDeadline = setTimeout(closeIntro, playbackLimit);
      },
      onRetry: function () {
        waitingForEntry = true;
        clearTimeout(startupTimer);
        clearTimeout(playbackDeadline);
      },
      onUnavailable: closeIntro,
    });
  }

  function closeIntro() {
    if (closed) return;
    const returnFocus = intro.contains(document.activeElement);
    closed = true;
    clearTimeout(startupTimer);
    clearTimeout(playbackDeadline);
    clearTimeout(holdTimer);
    clearTimeout(revealTimer);
    listeners.abort();
    video.pause();
    if (backdrop) backdrop.pause();
    intro.remove();
    root.classList.remove('intro-active', 'intro-revealing', 'entry-active', 'entry-leaving', 'entry-paused');
    if (returnFocus) {
      const heading = document.querySelector('.hero h1');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  function revealHome() {
    if (closed) return;
    root.classList.add('intro-revealing');
    curtain.addEventListener('animationend', closeIntro, { ...options, once: true });
    revealTimer = setTimeout(closeIntro, 2200);
  }

  function playMuted(attempt) {
    intro.setAttribute('data-awaiting-audio', '');
    video.tabIndex = 0;
    video.muted = true;
    video.play().catch(function (error) {
      if (closed || attempt !== playAttempt) return;
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') closeIntro();
    });
  }

  function playWithSound(restart) {
    const attempt = ++playAttempt;
    if (restart) {
      video.pause();
      clearTimeout(holdTimer);
      clearTimeout(playbackDeadline);
      playbackDeadline = setTimeout(closeIntro, playbackLimit);
      finalFrame.hidden = true;
      video.currentTime = 0;
    }
    video.muted = false;
    video.volume = 1;
    video.play().then(function () {
      if (closed || attempt !== playAttempt) return;
      intro.removeAttribute('data-awaiting-audio');
      video.removeAttribute('tabindex');
    }).catch(function (error) {
      if (closed || attempt !== playAttempt || error.name === 'AbortError') return;
      if (error.name !== 'NotAllowedError') closeIntro();
      // After "Tap to Enter" the video never falls back to silent playback; the next touch resumes it.
      else if (!hasEntry) playMuted(attempt);
    });
  }

  function enableSound() {
    if (waitingForEntry) return;
    if (root.classList.contains('intro-revealing')) return;
    if (!video.muted && (!video.paused || video.ended)) return;
    // Not every event unlocks sound (e.g. the end of a scroll). Trying anyway would only restart the video muted.
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    playWithSound(video.muted);
  }

  intro.addEventListener('click', enableSound, options);
  video.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    enableSound();
  }, options);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') { markSeen(); closeIntro(); }
    else enableSound();
  }, options);
  // Browsers start a video with sound only after the visitor has touched, clicked or pressed a key on the
  // page. When the intro had to start muted, the first such touch anywhere turns the sound on — no buttons.
  // Not pointerup: it comes before touchend, and iPhones may refuse sound there, which wastes the tap.
  ['touchend', 'mousedown'].forEach(function (name) {
    document.addEventListener(name, enableSound, options);
  });
  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener('change', function () {
      if (reducedMotion.matches) closeIntro();
    }, options);
  }
  function syncBackdrop() {
    if (!backdrop || closed) return;
    if (phone || !portrait.matches) { backdrop.pause(); return; }
    if (!backdrop.getAttribute('src')) backdrop.src = video.currentSrc || video.src;
    backdrop.muted = true;
    if (Math.abs(backdrop.currentTime - video.currentTime) > 0.3) backdrop.currentTime = video.currentTime;
    if (video.paused || video.ended) backdrop.pause();
    else backdrop.play().catch(function () {});
  }
  ['playing', 'pause', 'seeked', 'timeupdate'].forEach(function (name) {
    video.addEventListener(name, syncBackdrop, options);
  });
  if (portrait.addEventListener) portrait.addEventListener('change', syncBackdrop, options);
  video.addEventListener('playing', function () { clearTimeout(startupTimer); }, options);
  video.addEventListener('error', function () {
    // A failed preload behind the welcome screen is retried by the tap.
    if (!waitingForEntry) closeIntro();
  }, options);
  video.addEventListener('ended', function () {
    markSeen();
    clearTimeout(playbackDeadline);
    finalFrame.hidden = false;
    holdTimer = setTimeout(revealHome, holdDuration);
  }, options);

  if (hasEntry) prepareEntry();
  else {
    markSeen();
    playWithSound(false);
  }
})();
