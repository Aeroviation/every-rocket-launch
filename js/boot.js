// Runs first, before anything else: the loading screen and the "something went wrong" message.
// While the big pictures of Earth and the planets download, the loading screen counts them.
// If the browser can't draw 3D (no WebGL) or a script fails while starting, it says so instead of
// leaving a blank or half-drawn page.
(function () {
  const PICTURES = 15;   // pictures the 3D scene loads (in img/: Earth day, night, clouds, water, bumps; 10 planet pictures)
  let seen = 0, failed = false;
  const $ = (id) => document.getElementById(id);

  function setProgress() {
    const bar = $('loaderBar'), text = $('loaderText');
    if (!bar || failed) return;
    const k = Math.min(1, seen / PICTURES);
    bar.style.width = Math.round(8 + 92 * k) + '%';
    text.textContent = k < 1 ? `Loading Earth and the planets… ${Math.round(100 * k)}%` : 'Starting…';
  }
  // Count pictures as they finish downloading
  if ('PerformanceObserver' in window) {
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (/\/img\/.+\.(jpe?g|png)$/i.test(e.name)) { seen++; setProgress(); }
      }).observe({type: 'resource', buffered: true});
    } catch (e) { /* older browsers: the bar just stays at its start */ }
  }

  const NO_3D = 'This site draws a 3D globe, and this browser has 3D graphics (WebGL) turned off or not available. Try a recent version of Chrome, Safari, Firefox or Edge.';
  let no3d = false;
  function fail(why) {
    if (failed || (window.App && App.space)) return;   // once the 3D scene is running, a small error is no reason to cover the page
    failed = true;
    if (no3d) why = NO_3D;   // without 3D the globe's scripts fail too; the missing 3D is the real reason
    document.body.classList.add('load-failed');
    const text = $('loaderText');
    if (text) text.textContent = why;
  }
  window.addEventListener('error', () => fail('Sorry, something went wrong while starting the 3D globe. Try reloading the page, or use a recent version of Chrome, Safari, Firefox or Edge.'));

  // No 3D in this browser: say so straight away
  const probe = document.createElement('canvas');
  no3d = !(probe.getContext('webgl2') || probe.getContext('webgl'));
  if (no3d) document.addEventListener('DOMContentLoaded', () => fail(NO_3D));
  document.addEventListener('DOMContentLoaded', setProgress);
})();
