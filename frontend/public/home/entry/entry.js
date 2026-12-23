// Welcome screen before the intro video on phones: the tap on "Tap to Enter" starts the video with its sound.
// intro.js owns the video and the way to the homepage; this file owns the button and the move into the video.
window.setupIntroEntry = function (options) {
  const root = document.documentElement;
  const video = options.video;
  const signal = options.signal;
  const entry = document.getElementById('introEntry');
  const button = document.getElementById('introEnter');
  const leaveDuration = 400;
  const maxRefusals = 3;
  let entering = false;
  let refusals = 0;

  function onVisibility() {
    root.classList.toggle('entry-paused', document.hidden);
  }

  function restore() {
    entering = false;
    button.classList.remove('is-pressed');
    button.removeAttribute('aria-busy');
  }

  function leave() {
    if (signal.aborted) return;
    root.classList.add('entry-leaving');
    setTimeout(function () {
      if (signal.aborted) return;
      document.removeEventListener('visibilitychange', onVisibility);
      entry.remove();
      root.classList.remove('entry-active', 'entry-leaving', 'entry-paused');
    }, leaveDuration);
  }

  // Playback has begun: reveal it as soon as a frame has been drawn, so there is no black or white flash.
  function reveal() {
    let revealed = false;
    function once() {
      if (revealed) return;
      revealed = true;
      leave();
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(once);
    setTimeout(once, 120);
  }

  button.addEventListener('click', function () {
    if (entering || signal.aborted) return;
    entering = true;
    button.classList.add('is-pressed');
    button.setAttribute('aria-busy', 'true');

    // Everything up to play() must stay inside this click: browsers allow sound only then.
    if (video.error) video.load();
    video.defaultMuted = false;
    video.muted = false;
    video.volume = 1;
    if (video.currentTime !== 0) video.currentTime = 0;
    const playback = video.play();
    options.onEnter();

    playback.then(function () {
      if (!signal.aborted) reveal();
    }).catch(function (error) {
      if (signal.aborted) return;
      const canRetry = error.name === 'NotAllowedError' || error.name === 'AbortError';
      if (!canRetry || ++refusals >= maxRefusals) { options.onUnavailable(); return; }
      restore();
      options.onRetry();
    });
  }, { signal: signal });

  document.addEventListener('visibilitychange', onVisibility, { signal: signal });
};
