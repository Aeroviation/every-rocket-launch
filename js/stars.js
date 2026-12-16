// The space background, drawn on a canvas behind the globe:
// a faint Milky Way band with colored nebula clouds (painted once), thousands of small stars,
// brighter stars that twinkle and glow, and now and then a shooting star.
(function () {
  const cv = document.getElementById('stars'), cx = cv.getContext('2d');
  // base = the dark sky, nebulas and Milky Way glow (stays put); sky = the field of small stars (slides with the globe)
  const base = document.createElement('canvas'), bx = base.getContext('2d');
  const sky = document.createElement('canvas'), sx = sky.getContext('2d');
  let W = 0, H = 0, bright = [], shooting = null, nextShot = 0;
  const rnd = Math.random;
  // Real stars come in colors: blue-white, white, yellow, orange
  const COLORS = ['200,215,255', '225,232,255', '255,248,235', '255,232,200', '255,210,170'];

  // Each bright star's glow is painted once per color as a small picture and then reused
  // (making a fresh glow for every star on every update was slow)
  const sprites = {};
  function sprite(c) {
    if (sprites[c]) return sprites[c];
    const s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, `rgba(${c},1)`); grad.addColorStop(0.25, `rgba(${c},0.35)`); grad.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    return (sprites[c] = s);
  }

  function paintSky() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);   // the sky is soft anyway: 1.5x is plenty and much lighter than 2x
    W = innerWidth; H = innerHeight;
    for (const c of [cv, base, sky]) { c.width = W * dpr; c.height = H * dpr; }
    for (const g of [cx, bx, sx]) g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Deep space: almost black, a touch of blue in the middle
    const bg = bx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.8);
    bg.addColorStop(0, '#04060f'); bg.addColorStop(1, '#000000');
    bx.fillStyle = bg; bx.fillRect(0, 0, W, H);

    // Nebula clouds: big soft colored blobs, very faint
    const clouds = [['120,60,200', 0.045], ['40,90,210', 0.045], ['200,60,120', 0.03], ['30,150,170', 0.03]];
    for (let i = 0; i < 14; i++) {
      const [col, a] = clouds[i % clouds.length];
      const x = rnd() * W, y = rnd() * H, r = (0.15 + rnd() * 0.3) * Math.max(W, H);
      const g = bx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
      bx.fillStyle = g; bx.fillRect(0, 0, W, H);
    }

    // The Milky Way: a tilted band of soft light and very many faint stars
    bx.save();
    bx.translate(W / 2, H / 2); bx.rotate(-0.42);
    const band = bx.createLinearGradient(0, -H * 0.35, 0, H * 0.35);
    band.addColorStop(0, 'rgba(160,170,220,0)'); band.addColorStop(0.5, 'rgba(170,175,225,0.05)'); band.addColorStop(1, 'rgba(160,170,220,0)');
    bx.fillStyle = band; bx.fillRect(-W, -H * 0.35, W * 2, H * 0.7);
    for (let i = 0; i < 90; i++) { // dusty patches inside the band
      const x = (rnd() - 0.5) * W * 2, y = (rnd() - 0.5) * H * 0.35, r = 20 + rnd() * 90;
      const g = bx.createRadialGradient(x, y, 0, x, y, r);
      const dark = rnd() < 0.35;
      g.addColorStop(0, dark ? 'rgba(0,0,0,0.3)' : 'rgba(210,200,240,0.03)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      bx.fillStyle = g; bx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const bandStars = Math.round(W * H / 220);
    for (let i = 0; i < bandStars; i++) {
      const y = (rnd() + rnd() + rnd() - 1.5) * H * 0.22; // bunched toward the middle of the band
      bx.fillStyle = `rgba(${COLORS[i % 5]},${0.15 + rnd() * 0.45})`;
      bx.fillRect((rnd() - 0.5) * W * 2, y, 1, 1);
    }
    bx.restore();

    // Lots of tiny stars everywhere: mostly pin-pricks, a few a little bigger
    const faint = Math.round(W * H / 180);
    for (let i = 0; i < faint; i++) {
      const big = rnd() < 0.06;
      sx.fillStyle = `rgba(${COLORS[i % 5]},${big ? 0.5 + rnd() * 0.4 : 0.12 + rnd() * 0.45})`;
      sx.beginPath(); sx.arc(rnd() * W, rnd() * H, big ? 0.9 : 0.35 + rnd() * 0.3, 0, 6.283); sx.fill();
    }

    // Bright stars: drawn every frame so they can twinkle
    bright = Array.from({length: Math.round(W * H / 14000)}, () => ({
      x: rnd() * W, y: rnd() * H, r: 0.6 + rnd() * 1.3, p: rnd() * 6.283, s: 0.6 + rnd() * 1.4, c: COLORS[Math.floor(rnd() * 5)],
    }));
  }

  function star(s, a) {
    cx.globalAlpha = a * App.sky.fade;
    cx.drawImage(sprite(s.c), s.x - s.r * 5, s.y - s.r * 5, s.r * 10, s.r * 10);
    cx.globalAlpha = App.sky.fade;
    if (s.r > 1.8) { // the biggest stars get a little cross of light
      cx.strokeStyle = `rgba(${s.c},${a * 0.5})`; cx.lineWidth = 0.6;
      cx.beginPath(); cx.moveTo(s.x - s.r * 6, s.y); cx.lineTo(s.x + s.r * 6, s.y); cx.moveTo(s.x, s.y - s.r * 6); cx.lineTo(s.x, s.y + s.r * 6); cx.stroke();
    }
  }

  // The sky turns with the globe: when you drag Earth (or it spins), the stars slide the other way
  function skyShift() {
    const c = App.globe && App.globe.controls();
    if (!c) return [0, 0];
    return [-(c.getAzimuthalAngle() / (2 * Math.PI)) * W * 2, (c.getPolarAngle() - Math.PI / 2) * H * 0.6];
  }
  const wrap = (v, m) => ((v % m) + m) % m;

  // Hyper-speed streaks for the opening animation: stars rush out from (or into) one point on the screen,
  // the point we're flying toward (or away from). intro.js sets App.sky.fade (0 = black sky, 1 = normal),
  // App.sky.warp (0 = still, 1 = full speed), App.sky.dir (1 = we look the way we're flying, stars rush outward;
  // -1 = we look backward, stars rush inward) and App.sky.cx / cy (where that point is: 0.5, 0.5 = the middle
  // of the screen; in the intro it sits on the jet, and it can be off screen when we look sideways).
  App.sky = {fade: 1, warp: 0, dir: 1, cx: 0.5, cy: 0.5};
  const rushers = Array.from({length: 500}, () => ({a: rnd() * 6.283, r: 0.05 + rnd() * 1.2, z: rnd(), c: COLORS[Math.floor(rnd() * 5)]}));
  let lastT = 0;
  function drawWarp(t) {
    const dt = Math.min(50, t - lastT) / 1000, w = App.sky.warp, mx = W * App.sky.cx, my = H * App.sky.cy, k = Math.max(W, H) * 0.5;
    cx.lineCap = 'round';
    for (const s of rushers) {
      s.z -= dt * w * 1.6 * App.sky.dir;         // fly toward the viewer (or away when looking backward)
      if (s.z <= 0.02) { s.z = 1; s.a = rnd() * 6.283; s.r = 0.05 + rnd() * 1.2; }
      if (s.z > 1) { s.z = 0.03; s.a = rnd() * 6.283; s.r = 0.05 + rnd() * 1.2; }
      const near = s.r / s.z, far = s.r / Math.min(1, s.z + 0.04 + w * 0.35); // longer streaks at higher speed
      const dx = Math.cos(s.a) * k, dy = Math.sin(s.a) * k;
      cx.strokeStyle = `rgba(${s.c},${Math.min(1, w * (1.2 - s.z))})`;
      cx.lineWidth = 0.6 + (1 - s.z) * 1.6;
      cx.beginPath(); cx.moveTo(mx + dx * far, my + dy * far); cx.lineTo(mx + dx * near, my + dy * near); cx.stroke();
    }
  }

  function draw(t) {
    const [ox, oy] = skyShift(), sxo = wrap(ox, W), syo = wrap(oy, H);
    cx.globalAlpha = 1; cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H);
    cx.globalAlpha = App.sky.fade;
    cx.drawImage(base, 0, 0, W, H);
    // the star picture is drawn four times side by side so it wraps around seamlessly
    for (const dx of [sxo - W, sxo]) for (const dy of [syo - H, syo]) cx.drawImage(sky, dx, dy, W, H);
    for (const s of bright) {
      const p = {x: wrap(s.x + ox, W), y: wrap(s.y + oy, H), r: s.r, c: s.c};
      star(p, App.reduceMotion ? 0.8 : 0.45 + 0.45 * Math.sin(t / (700 * s.s) + s.p));
    }
    // A shooting star every 6 to 14 seconds
    if (!App.reduceMotion) {
      if (!shooting && t > nextShot) {
        const a = 0.3 + rnd() * 0.5;
        shooting = {x: rnd() * W, y: rnd() * H * 0.5, dx: Math.cos(a), dy: Math.sin(a), start: t, len: 120 + rnd() * 120};
        nextShot = t + 6000 + rnd() * 8000;
      }
      if (shooting) {
        const k = (t - shooting.start) / 900;
        if (k > 1) shooting = null;
        else {
          const hx = shooting.x + shooting.dx * k * 500, hy = shooting.y + shooting.dy * k * 500;
          const g = cx.createLinearGradient(hx, hy, hx - shooting.dx * shooting.len, hy - shooting.dy * shooting.len);
          g.addColorStop(0, `rgba(255,255,255,${1 - k})`); g.addColorStop(1, 'rgba(255,255,255,0)');
          cx.strokeStyle = g; cx.lineWidth = 1.5;
          cx.beginPath(); cx.moveTo(hx, hy); cx.lineTo(hx - shooting.dx * shooting.len, hy - shooting.dy * shooting.len); cx.stroke();
        }
      }
    }
    cx.globalAlpha = 1;
    if (App.sky.warp > 0) drawWarp(t);
    lastT = t;
    requestAnimationFrame(draw); // keep drawing so the sky follows the globe
  }
  paintSky();
  addEventListener('resize', paintSky);
  requestAnimationFrame(draw);
})();
