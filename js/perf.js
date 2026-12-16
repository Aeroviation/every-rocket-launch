// Keeps the site smooth on slower computers.
// Twice a second it looks at how long the screen updates took. If the 3D view can't keep up with the
// screen (it keeps missing updates), it draws the 3D view a little less sharp, one step at a time
// (on a Retina screen: 2x, 1.75x, 1.5x, 1.25x, then 1x), until it runs smoothly.
// On a very big screen (like a 1440p or 4K monitor) it may go a little further, to 0.85x and 0.75x:
// that many pixels is a lot of work, and smooth motion matters more than the last bit of sharpness.
// It only ever steps down, so the picture doesn't keep flipping between sharp and soft.
(function () {
  const best = Math.min(window.devicePixelRatio || 1, 2);
  const steps = [2, 1.75, 1.5, 1.25, 1].filter((v) => v <= best);
  if (steps[0] !== best) steps.unshift(best);
  if (innerWidth * innerHeight > 3.4e6) steps.push(0.85, 0.75);   // a big screen even at 1x
  let level = 0, last = 0, total = 0, windows = 0, refresh = Infinity, times = [];

  function tick(now) {
    const dt = last ? now - last : 0;
    last = now;
    if (dt > 1000 || document.hidden) { times = []; total = 0; windows = 0; }   // a pause (hidden tab, loading): start counting again
    else if (dt) { times.push(dt); total += dt; }
    if (total >= 500) {
      times.sort((a, b) => a - b);
      refresh = Math.min(refresh, times[Math.floor(times.length * 0.1)]);   // how often this screen updates (60 Hz = 16.7 ms)
      const kept = times.slice(0, Math.max(1, times.length - 2));          // ignore the two worst: one-off hiccups, not steady slowness
      const avg = kept.reduce((a, b) => a + b, 0) / kept.length;
      times = []; total = 0;
      // Too slow = on average a quarter of a screen update late (at least 12 ms a frame, so fast 144 Hz screens aren't chased)
      if (++windows > 1 && avg > Math.max(1.25 * refresh, 12) && level < steps.length - 1) {   // skip the first half second
        level++;
        App.globe.renderer().setPixelRatio(steps[level]);
        App.emit('sharpness', steps[level]);
      }
    }
    requestAnimationFrame(tick);
  }
  // Start once the 3D scene (planets included) is ready
  App.on('space-ready', () => requestAnimationFrame(tick));
})();
