// The space race tour: a film of about two minutes through the biggest moments in spaceflight, played on the
// globe itself. The camera dives to the launch pads, rockets lift off and draw their orbits, Apollo 11 flies to
// the Moon, Voyager races out past Jupiter, and the years sweep by, between black cinema bars with titles.
// Start it with "Watch the story" (under the chapter text), from the search box, or the link #tour-space-race.
// Space pauses, the arrow keys jump between scenes, Esc ends it.
// Every caption must be checkable: dates and counts come from the launch data; the rest is well-known history.
(function () {
  const ADDITIVE = 2;
  const world = App.globe, body = document.body, cam = world.camera(), controls = world.controls();
  const $ = (id) => document.getElementById(id);
  const shakeEls = [$('stars'), $('globe')];
  const R = 100;   // Earth's radius in scene units

  // ---------- Small helpers (plain {x, y, z} vectors) ----------
  const add = (a, b) => ({x: a.x + b.x, y: a.y + b.y, z: a.z + b.z});
  const sub = (a, b) => ({x: a.x - b.x, y: a.y - b.y, z: a.z - b.z});
  const mul = (a, k) => ({x: a.x * k, y: a.y * k, z: a.z * k});
  const len = (a) => Math.hypot(a.x, a.y, a.z);
  const norm = (a) => mul(a, 1 / (len(a) || 1));
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => ({x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x});
  const lerp = (a, b, k) => add(a, mul(sub(b, a), k));
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const UP = {x: 0, y: 1, z: 0}, ORIGIN = {x: 0, y: 0, z: 0};
  const rad = Math.PI / 180;
  // A point above the map: latitude, longitude, height in Earth radii
  const at = (lat, lon, alt = 0) => { const c = world.getCoords(lat, lon, alt); return {x: c.x, y: c.y, z: c.z}; };
  // Where you end up going `d` degrees around the Earth from a place, heading `bearing` degrees from north
  function dest(lat, lon, bearing, d) {
    const p1 = lat * rad, l1 = lon * rad, th = bearing * rad, dd = d * rad;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(dd) + Math.cos(p1) * Math.sin(dd) * Math.cos(th));
    const l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(dd) * Math.cos(p1), Math.cos(dd) - Math.sin(p1) * Math.sin(p2));
    return [p2 / rad, l2 / rad];
  }
  // The heading that puts a rocket into an orbit tilted `inc` degrees (as in globe.js)
  const headingFor = (lat, inc) => { const r = Math.cos(inc * rad) / Math.cos(lat * rad); return Math.abs(r) > 1 ? 90 : Math.asin(r) / rad; };
  // Swing from one camera spot to another around Earth (never through it), rising a little on the way
  function swing(a, b, k, lift = 0) {
    const ra = len(a), rb = len(b), na = norm(a), nb = norm(b);
    const omega = Math.acos(Math.max(-1, Math.min(1, dot(na, nb))));
    let dir;
    if (omega < 1e-4) dir = na;
    else { const s = Math.sin(omega); dir = add(mul(na, Math.sin((1 - k) * omega) / s), mul(nb, Math.sin(k * omega) / s)); }
    return mul(norm(dir), ra + (rb - ra) * k + lift * Math.sin(Math.PI * k));
  }
  function bezier(p0, p1, p2, p3, u) {
    const a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, c = 3 * u * u * (1 - u), d = u ** 3;
    return add(add(mul(p0, a), mul(p1, b)), add(mul(p2, c), mul(p3, d)));
  }

  // ---------- Launch sites and flights ----------
  const SITE = (name) => App.sites.find((s) => s.name === name);
  // A rocket's path, `u` seconds after liftoff: it climbs to orbit height while tipping over toward `heading`
  // (`climb` seconds), then flies on around the Earth, speeding up to `speed` degrees a second.
  function flight(s, inc, {alt = 0.14, climb = 2.6, down = 22, speed = 40} = {}) {
    const lat = s.lat, lon = s.lon, h = headingFor(lat, inc), v0 = 2 * down / climb;
    const along = (u) => {
      if (u <= 0) return 0;
      if (u <= climb) return down * (u / climb) ** 2;
      const x = u - climb, k = Math.min(1, x / 1.5);
      return down + v0 * x + (speed - v0) * (x < 1.5 ? 1.5 * (k ** 3 - 0.5 * k ** 4) : 0.75 + (x - 1.5));
    };
    const height = (u) => (u <= 0 ? 0 : u >= climb ? alt : alt * (1 - (1 - u / climb) ** 2));
    const f = (u) => { const [la, lo] = dest(lat, lon, h, along(u)); return at(la, lo, height(u)); };
    f.along = along; f.alt = alt; f.down = down; f.climb = climb; f.heading = h; f.site = s;
    f.ring = (d) => { const [la, lo] = dest(lat, lon, h, d); return at(la, lo, alt); };   // a point on the orbit
    return f;
  }
  // The camera spot looking along a launch: behind the pad, up high, looking out over it toward the way it flies
  function padView(s, heading, {back = 95, height = 70, ahead = 40, lookUp = 8, turn = 0} = {}) {
    const p = at(s.lat, s.lon, 0), n = norm(p);
    const north = norm(sub(UP, mul(n, dot(UP, n)))), east = cross(north, n);
    const hh = (heading + turn) * rad, f = add(mul(north, Math.cos(hh)), mul(east, Math.sin(hh)));
    return {pos: add(add(p, mul(n, height)), mul(f, -back)), look: add(add(p, mul(f, ahead)), mul(n, lookUp))};
  }
  const earthView = (dir, dist) => ({pos: mul(norm(dir), dist), look: ORIGIN});
  // A launch seen from near the pad, the camera tilting up to follow the rocket as it climbs (`follow`: how much)
  function launchShot(f, u, opts, follow = 0.55) {
    const v = padView(f.site, f.heading, opts), k = follow * smooth(0.2, 2.4, u);
    return {pos: v.pos, look: lerp(v.look, f(Math.max(0.01, Math.min(u, f.climb + 0.6))), k)};
  }

  // ---------- Glowing things: rockets with fiery trails, orbit rings, flashes ----------
  let T, objects = [], fire, hot, soft;
  const TRAIL = 70, STEP = 0.03;   // 70 puffs, one every 30 ms of flight
  function makeRocket(color, trailTex = fire) {
    const r = {core: PlanetLooks.glowCard(T, hot, 6, 1), halo: PlanetLooks.glowCard(T, PlanetLooks.glowTexture(T, 'rgba(255,255,255,0.9)', color), 16, 0.6),
      trail: Array.from({length: TRAIL}, () => PlanetLooks.glowCard(T, trailTex, 1, 0))};
    objects.push(r.core, r.halo, ...r.trail);
    return r;
  }
  function makeRing(color, n = 150) {
    const tex = PlanetLooks.glowTexture(T, 'rgba(255,255,255,1)', color);
    const puffs = Array.from({length: n}, () => PlanetLooks.glowCard(T, tex, 3.4, 0));
    objects.push(...puffs);
    return puffs;
  }
  let rockets, smoke, rings, flash, cloud;
  function build() {
    T = App.space.T;
    hot = PlanetLooks.glowTexture(T, 'rgba(255,255,255,1)', 'rgba(255,220,180,0.6)');
    fire = PlanetLooks.glowTexture(T, 'rgba(255,236,200,1)', 'rgba(255,120,60,0.45)');
    soft = PlanetLooks.glowTexture(T, 'rgba(255,255,255,0.9)', 'rgba(220,230,255,0.35)');
    rockets = [makeRocket('rgba(120,190,255,0.5)'), makeRocket('rgba(255,170,90,0.5)')];
    smoke = [makeRocket('rgba(255,230,200,0.4)', soft), makeRocket('rgba(255,230,200,0.4)', soft)];   // Challenger's two boosters
    rings = [makeRing('rgba(120,180,255,0.55)'), makeRing('rgba(255,200,120,0.55)')];
    flash = PlanetLooks.glowCard(T, hot, 10, 0); cloud = PlanetLooks.glowCard(T, soft, 10, 0);
    objects.push(flash, cloud);
    objects.forEach((o) => { o.visible = false; world.scene().add(o); });
  }
  function hideAll() { objects.forEach((o) => { o.visible = false; }); }
  // Draw a rocket `u` seconds into its flight along path `f` (with its trail of fire behind it)
  function drawRocket(r, f, u, {fade = 1, size = 1, trailFade = 1} = {}) {
    if (u <= 0 || fade <= 0.01) return;
    const p = f(u), toCam = len(sub(p, cam.position)), far = Math.max(1, toCam / 160);
    r.core.position.set(p.x, p.y, p.z); r.core.scale.setScalar(size * far * (0.9 + 0.1 * Math.sin(u * 40)));
    r.core.material.opacity = fade; r.core.visible = true;
    r.halo.position.copy(r.core.position); r.halo.scale.setScalar(size * far); r.halo.material.opacity = 0.6 * fade; r.halo.visible = true;
    let prev = p;
    r.trail.forEach((puff, i) => {
      const w = u - (i + 1) * STEP;
      if (w <= 0) { puff.visible = false; return; }
      const q = f(w), k = i / TRAIL, low = 1 - clamp01(len(q) / R - 1) / 0.08;   // thick smoke near the ground
      const base = size * (1.2 + 5 * k + 7 * Math.max(0, low) * k) * Math.min(far, 3);
      const gap = len(sub(q, prev)); prev = q;   // flying fast, the puffs spread apart: make them bigger so the trail stays one stream
      puff.position.set(q.x, q.y, q.z);
      puff.scale.setScalar(Math.max(base, Math.min(2 * gap, base * 4)));
      puff.material.opacity = 0.5 * (1 - k) ** 1.5 * fade * trailFade;
      puff.visible = puff.material.opacity > 0.004;
    });
  }
  // An orbit ring drawn in behind the satellite: dots from where it reached orbit up to how far it has flown
  function drawRing(puffs, f, u, {fade = 1, turns = 1} = {}) {
    const start = f.down, done = f.along(u) - start, n = puffs.length, step = 360 * turns / n;
    puffs.forEach((puff, j) => {
      const d = j * step;
      if (d > done || fade <= 0.01) { puff.visible = false; return; }
      const q = f.ring(start + d);
      puff.position.set(q.x, q.y, q.z);
      puff.material.opacity = 0.9 * fade * (0.6 + 0.4 * smooth(done - 40, done, d));
      puff.visible = true;
    });
  }
  // A bright flash at the pad as the engines light, fading over a second or two
  function drawFlash(s, u) {
    if (u < 0 || u > 2.2) { flash.visible = false; return; }
    const p = at(s.lat, s.lon, 0.004);
    flash.position.set(p.x, p.y, p.z);
    flash.scale.setScalar(0.4 + 1.3 * smooth(0, 0.35, u));
    flash.material.opacity = 0.9 * smooth(0, 0.08, u) * (1 - smooth(0.2, 1.8, u));
    flash.visible = true;
  }

  // ---------- Holding the Sun and planets where they look best ----------
  // The Sun is held low over the pad (morning light: long shadows, city lights just across the line of night)
  function sunAngleFor(target, wantDot, camAt = cam.position) {
    const sun = App.space.planets.sun, n = norm(target);
    let best = 0, bestScore = -Infinity;
    for (let a = 0; a < 2 * Math.PI; a += 0.02) {
      const s = norm(App.space.where(Object.assign({}, sun.L, {orbit: a})));
      const score = -Math.abs(dot(s, n) - wantDot) + 0.2 * dot(s, norm(sub(camAt, target)));
      if (score > bestScore) { bestScore = score; best = a; }
    }
    return best;
  }
  // A planet held in the spot that's most nearly "straight up" from a place (or along a direction)
  function planetAngleFor(key, dir) {
    const P = App.space.planets[key], n = norm(dir);
    let best = 0, bestDot = -2;
    for (let a = 0; a < 2 * Math.PI; a += 0.02) {
      const d = dot(norm(App.space.where(Object.assign({}, P.L, {orbit: a}))), n);
      if (d > bestDot) { bestDot = d; best = a; }
    }
    return best;
  }
  // Held planets glide to their new spots (so the sunlight sweeps round instead of jumping between scenes)
  const aims = {};
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function aim(key, angle) {
    const pins = App.space.pins, P = App.space.planets[key];
    aims[key] = {from: key in pins ? pins[key] : (P.L.orbit || 0), to: angle, at: clock};
  }
  function letGo(key) { delete aims[key]; delete App.space.pins[key]; }
  function moveAims() {
    for (const key in aims) { const a = aims[key]; App.space.pins[key] = a.from + wrap(a.to - a.from) * ease(clamp01((clock - a.at) / 1.6)); }
  }
  // The Sun's orbit angle that puts it at a compass direction around Earth (as seen from above: atan2(x, z))
  function sunAtAzimuth(az) {
    const sun = App.space.planets.sun, b = App.space.where(Object.assign({}, sun.L, {orbit: 0}));
    return az - Math.atan2(b.x, b.z);
  }
  const planetPos = (key) => { const p = App.space.planets[key]; return App.space.where(Object.assign({}, p.L, {orbit: App.space.pins[key] ?? p.L.orbit})); };

  // ---------- The scenes ----------
  // Each scene: how long it lasts (s), the timeline position (`year`: a number, or a function of time for sweeps),
  // `setup()` (run as it starts), `cam(t)` (where the camera is and looks), `fx(t)` (the glowing effects),
  // and its caption: `cap` = [date line, title, text], shown from `capAt` to `capOut` seconds into the scene.
  // The camera glides from wherever it was into each new scene over the first `glide` seconds.
  // Where the camera waits at each launch pad: how far behind, how high, how far ahead it looks, turned how far
  // from the way the rocket flies (in scene units: Earth's radius is 100)
  const PAD1 = {back: 62, height: 36, ahead: 26, lookUp: 9}, PAD4 = {back: 64, height: 40, ahead: 28, lookUp: 10, turn: 20},
    PAD5 = {back: 60, height: 36, ahead: 26, lookUp: 9, turn: -25}, PAD6 = {back: 52, height: 14, ahead: 6, lookUp: 9, turn: 95},
    PAD7 = {back: 64, height: 42, ahead: 26, lookUp: 9, turn: 30};
  let BAIK, CAPE, sputnik, vostok, apollo, voyager, challenger, zarya, falcon, falconBack;
  const scenes = [];
  function makeScenes() {
    BAIK = SITE('Baikonur'); CAPE = SITE('Cape Canaveral and Kennedy');
    sputnik = flight(BAIK, 65, {speed: 34});
    vostok = flight(BAIK, 65, {speed: 60, climb: 2.4});
    apollo = flight(CAPE, 32.5, {climb: 2.8, speed: 30});
    voyager = flight(CAPE, 29, {climb: 2.6, speed: 30});
    challenger = flight(CAPE, 28.5, {climb: 6, down: 4});
    zarya = flight(BAIK, 51.6, {speed: 45});
    falcon = flight(CAPE, 47, {climb: 3.2, speed: 30});
    const fp = norm(at(CAPE.lat, CAPE.lon));
    const ring = (f) => norm(cross(norm(at(f.site.lat, f.site.lon)), sub(f.ring(f.down + 1), f.ring(f.down))));   // the orbit's axis
    const LAST = App.LAST;
    scenes.length = 0;
    scenes.push(
      { // 0. Opening: rushing in from deep space
        dur: 7, year: 1957.5, glide: 0, capAt: 1.6, capOut: 5.8,
        cap: [`1957 to ${LAST}`, 'The Space Race and beyond', 'Nearly seventy years of rockets, in two minutes.'],
        setup() { aim('sun', sunAngleFor(at(BAIK.lat, BAIK.lon), 0.3, padView(BAIK, sputnik.heading, PAD1).pos)); },
        cam(t) {
          const end = padView(BAIK, sputnik.heading, {back: 260, height: 210});
          const from = mul(norm(end.pos), 2600);
          const k = ease(smooth(0, 7, t));
          return {pos: swing(from, end.pos, k), look: lerp(ORIGIN, end.look, smooth(3, 7, t)), warp: 1 - smooth(1.5, 5.5, t), warpIn: true};
        },
      },
      { // 1. Sputnik
        dur: 12, year: 1957.76, glide: 2.2, capAt: 3.2, capOut: 11,
        cap: ['October 4, 1957 · Baikonur', 'Sputnik 1', 'The Soviet Union puts the first artificial satellite into orbit. Its radio beeps for three weeks, and the Space Race begins.'],
        cam(t) {
          const u = t - 1.4, pad = launchShot(sputnik, u, Object.assign({}, PAD1, {back: PAD1.back - 10 * smooth(0, 5, t)}));
          const wide = earthView(add(mul(ring(sputnik), 0.55), norm(at(BAIK.lat, BAIK.lon))), 360);
          const k = ease(smooth(5.2, 9.5, t));
          return {pos: swing(pad.pos, wide.pos, k, 40), look: lerp(pad.look, wide.look, k)};
        },
        fx(t) { const u = t - 1.4; drawFlash(BAIK, u); drawRocket(rockets[0], sputnik, u, {size: 0.9}); drawRing(rings[0], sputnik, u); return {shake: 0.3 * Math.exp(-(((u - 0.4) / 0.6) ** 2))}; },
      },
      { // 2. Gagarin
        dur: 9, year: 1961.28, glide: 2.4, capAt: 2, capOut: 8.5,
        cap: ['April 12, 1961 · Baikonur', 'Vostok 1', 'Yuri Gagarin becomes the first person in space: one orbit around the Earth, in 108 minutes.'],
        setup() { aim('sun', sunAngleFor(at(BAIK.lat, BAIK.lon), 0.15, padView(BAIK, vostok.heading, {back: 60, height: 40, turn: -35}).pos)); },
        cam(t) {
          const pad = launchShot(vostok, t - 1.6, {back: 60, height: 40, ahead: 24, lookUp: 8, turn: -35});
          const wide = earthView(add(mul(ring(vostok), 0.9), mul(norm(at(BAIK.lat, BAIK.lon)), 0.5)), 330);
          const k = ease(smooth(3, 6, t));
          return {pos: swing(pad.pos, wide.pos, k, 30), look: lerp(pad.look, wide.look, k)};
        },
        fx(t) { const u = t - 1.6; drawFlash(BAIK, u); drawRocket(rockets[0], vostok, u, {size: 0.9}); drawRing(rings[0], vostok, u); return {shake: 0.25 * Math.exp(-(((u - 0.4) / 0.6) ** 2))}; },
      },
      { // 3. The race heats up: 1961 to 1967
        dur: 9, year: (t) => 1961.3 + 6.69 * smooth(0.6, 8.2, t), glide: 2, capAt: 1.2, capOut: 8.6, counter: true,
        cap: ['1961 to 1967', 'The race heats up', 'The US and the Soviet Union race to launch more and more: from 50 launches in 1961 to 139 in 1967, a record that stands until 2021.'],
        setup() { aim('sun', sunAtAzimuth(0.9 + 0.8)); },
        sunAz: (t) => 0.9 + 0.35 * t / 9 + 0.8,   // light from just to the side of the camera, as it circles
        cam(t) { const a = 0.9 + 0.35 * t / 9; return {pos: {x: 380 * Math.sin(a), y: 150, z: 380 * Math.cos(a)}, look: ORIGIN}; },
      },
      { // 4. Apollo 11: launch, then off to the Moon
        dur: 15, year: 1969.54, glide: 2.4, capAt: 3, capOut: 13.5,
        cap: ['July 16, 1969 · Cape Canaveral', 'Apollo 11', 'A Saturn V sends three astronauts to the Moon. Four days later, Neil Armstrong and Buzz Aldrin walk on it.'],
        setup() {
          aim('sun', sunAngleFor(at(CAPE.lat, CAPE.lon), 0.35, padView(CAPE, apollo.heading, PAD4).pos));
          aim('moon', planetAngleFor('moon', add(fp, mul(UP, 0.4))));
        },
        path(u) {   // into a parking orbit, then a long curve out to the Moon, then round it
          const LEAVE = 4.2, ARRIVE = 11.2;
          if (u <= LEAVE) return apollo(u);
          const m = planetPos('moon'), mr = R * App.space.planets.moon.L.size;
          const p0 = apollo(LEAVE), v = norm(sub(apollo(LEAVE + 0.05), p0));
          const toM = norm(sub(m, p0)), side = norm(cross(toM, UP));
          const p3 = add(m, mul(side, mr * 1.9));
          if (u <= ARRIVE) {
            const k = (u - LEAVE) / (ARRIVE - LEAVE), w = 1 - (1 - k) ** 2.2;
            return bezier(p0, add(p0, mul(v, 70)), add(p3, add(mul(toM, -60), mul(UP, 25))), p3, w);
          }
          const a = (u - ARRIVE) * 0.9, c = Math.cos(a), s = Math.sin(a);   // circling the Moon
          return add(m, mul(add(mul(side, c), mul(toM, s)), mr * 1.9));
        },
        cam(t) {
          const u = t - 1.4, pad = launchShot(apollo, u, PAD4);
          if (u < 3.6) return pad;
          // Chase: behind the spacecraft, then settle beside the Moon
          const p = this.path(u), q = this.path(u + 0.15), dir = norm(sub(q, p)), m = planetPos('moon');
          const chase = {pos: add(add(p, mul(dir, -34)), mul(norm(p), 12)), look: add(p, mul(dir, 30))};
          // Off to one side of the Moon, Earth's edge in the corner, as the spacecraft circles round it
          const toM = norm(sub(m, apollo(4.2))), side = norm(cross(toM, UP));
          const moonShot = {pos: add(add(add(m, mul(norm(m), 30)), mul(side, 46)), mul(UP, 12)), look: lerp(m, ORIGIN, 0.12)};
          const k1 = ease(smooth(3.6, 5.6, u)), k2 = ease(smooth(9.2, 11.8, u));
          const c = {pos: lerp(pad.pos, chase.pos, k1), look: lerp(pad.look, chase.look, k1)};
          return {pos: lerp(c.pos, moonShot.pos, k2), look: lerp(c.look, moonShot.look, k2), fov: -6 * k2};
        },
        fx(t) {
          const u = t - 1.4;
          drawFlash(CAPE, u);
          drawRocket(rockets[1], (w) => this.path(w), u, {size: u > 4 ? 0.55 : 1.1});
          return {shake: 0.4 * Math.exp(-(((u - 0.5) / 0.8) ** 2))};
        },
      },
      { // 5. Voyager: out past Jupiter into deep space
        dur: 12, year: 1977.68, glide: 2.6, capAt: 2.6, capOut: 11.4,
        cap: ['August and September 1977 · Cape Canaveral', 'Voyager 1 and 2', 'Two probes set off for the giant planets. Voyager 2 is still the only spacecraft to have visited Uranus and Neptune.'],
        setup() {
          aim('sun', sunAngleFor(at(CAPE.lat, CAPE.lon), 0.4, padView(CAPE, voyager.heading, PAD5).pos));
          aim('jupiter', planetAngleFor('jupiter', add(fp, mul(cross(fp, UP), -0.9))));
        },
        path(u) {
          const OUT = 3.4;
          if (u <= OUT) return voyager(u);
          const j = planetPos('jupiter'), jr = R * App.space.planets.jupiter.L.size;
          const p0 = voyager(OUT), v = norm(sub(voyager(OUT + 0.05), p0)), toJ = norm(sub(j, p0));
          const fly = add(j, mul(norm(cross(toJ, UP)), jr * 2.2));            // swing close by Jupiter...
          if (u <= 8.2) return bezier(p0, add(p0, mul(v, 90)), add(fly, mul(toJ, -120)), fly, (u - OUT) / (8.2 - OUT));
          const out = norm(add(toJ, mul(norm(cross(toJ, UP)), 0.6)));         // ...which flings it on, out of the solar system
          return add(fly, mul(out, 160 * (u - 8.2) + 25 * (u - 8.2) ** 2));
        },
        cam(t) {
          const u = t - 1.2, pad = launchShot(voyager, u, PAD5);
          if (u < 2.6) return pad;
          const p = this.path(u), q = this.path(u + 0.12), dir = norm(sub(q, p));
          const chase = {pos: add(add(p, mul(dir, -40)), mul(UP, 14)), look: add(p, mul(dir, 40))};
          const k = ease(smooth(2.6, 4.4, u));
          return {pos: lerp(pad.pos, chase.pos, k), look: lerp(pad.look, chase.look, k), warp: smooth(8.4, 9.6, u), fov: 10 * smooth(8.4, 10, u)};
        },
        fx(t) {
          const u = t - 1.2;
          drawFlash(CAPE, u);
          drawRocket(rockets[1], (w) => this.path(w), u, {size: u > 3 ? 0.6 : 1});
          return {shake: 0.3 * Math.exp(-(((u - 0.5) / 0.7) ** 2))};
        },
      },
      { // 6. Challenger: seen from the side, low over the sea; the shuttle's trail stops, two booster trails split away
        dur: 11, year: 1986.07, glide: 3.2, capAt: 4.6, capOut: 10.6, somber: true,
        cap: ['January 28, 1986 · Cape Canaveral', 'Challenger', 'The Space Shuttle breaks apart 73 seconds after liftoff, and all seven crew members are lost. Shuttles stay grounded for more than two and a half years.'],
        setup() {
          letGo('jupiter');
          aim('sun', sunAngleFor(at(CAPE.lat, CAPE.lon), 0.6, padView(CAPE, challenger.heading, PAD6).pos));
          aim('moon', planetAngleFor('moon', mul(fp, -1)));   // out of the way, behind Earth
        },
        cam(t) {
          const v = padView(CAPE, challenger.heading, Object.assign({}, PAD6, {back: PAD6.back - 6 * smooth(2, 11, t)}));
          return {pos: v.pos, look: lerp(v.look, challenger(2.4), 0.35 * smooth(2.4, 5.5, t))};
        },
        fx(t) {
          const u = t - 2.4, BREAK = 2.4;
          drawFlash(CAPE, u);
          drawRocket(rockets[1], challenger, Math.min(u, BREAK), {size: 0.8, fade: u < BREAK ? 1 : 1 - smooth(BREAK, BREAK + 0.4, u), trailFade: 1 - smooth(BREAK + 2, 10, u)});
          if (u > BREAK) {
            // a soft white cloud where it broke apart, slowly spreading and fading
            const p = challenger(BREAK); cloud.position.set(p.x, p.y, p.z);
            cloud.scale.setScalar(0.5 + 1.6 * smooth(BREAK, BREAK + 3, u));
            cloud.material.opacity = 0.7 * smooth(BREAK, BREAK + 0.3, u) * (1 - smooth(BREAK + 3, 8.4, u)); cloud.visible = true;
            // the two boosters fly on, out of control, their trails splitting apart
            const up = norm(p), fwd = norm(sub(challenger(BREAK + 0.05), p)), side = norm(cross(up, sub(cam.position, p)));   // split across the screen
            [1, -1].forEach((sgn, j) => {
              const path = (w) => {
                if (w <= BREAK) return challenger(w);
                const x = w - BREAK;
                return add(p, add(add(mul(side, sgn * 2.6 * x), mul(up, 3.2 * x - 0.22 * x * x)), mul(fwd, 0.8 * x)));
              };
              drawRocket(smoke[j], path, Math.min(u, BREAK + 3.4), {size: 0.5, fade: 1 - smooth(BREAK + 2.4, BREAK + 3.4, u), trailFade: 0.9 * (1 - smooth(BREAK + 4, 8.4, u))});
            });
          }
          return {};
        },
      },
      { // 7. The International Space Station
        dur: 10, year: 1998.89, glide: 2.6, capAt: 2.6, capOut: 9.6,
        cap: ['November 20, 1998 · Baikonur', 'The International Space Station', 'Its first module, Zarya, goes up. People have lived on board without a break since November 2000.'],
        setup() {
          aim('sun', sunAngleFor(at(BAIK.lat, BAIK.lon), 0.2, padView(BAIK, zarya.heading, PAD7).pos));
          aim('moon', planetAngleFor('moon', mul(this.wideDir(8), -1)));   // behind Earth, not in front of it
        },
        wideDir(t) { const a = 0.6 + 0.12 * t; return add(mul(ring(zarya), 0.75), mul(norm({x: Math.cos(a), y: 0.3, z: Math.sin(a)}), 0.65)); },
        cam(t) {
          const pad = launchShot(zarya, t - 1.2, PAD7);
          const wide = earthView(this.wideDir(t), 320);
          const k = ease(smooth(3.6, 7, t));
          return {pos: swing(pad.pos, wide.pos, k, 30), look: lerp(pad.look, wide.look, k)};
        },
        fx(t) { const u = t - 1.2; drawFlash(BAIK, u); drawRocket(rockets[0], zarya, u, {size: 0.9}); drawRing(rings[1], zarya, u, {fade: 1}); return {shake: 0.25 * Math.exp(-(((u - 0.4) / 0.6) ** 2))}; },
      },
      { // 8. A booster flies back and lands
        dur: 11, year: 2015.98, glide: 2.8, capAt: 2.4, capOut: 10.6,
        cap: ['December 2015 · Cape Canaveral', 'A booster comes back', 'After sending 11 satellites on their way, a Falcon 9 first stage flies back and lands upright. Reused rockets are a big part of why launches have soared since.'],
        setup() { letGo('moon'); aim('sun', sunAngleFor(at(CAPE.lat, CAPE.lon), 0.45, padView(CAPE, falcon.heading, {back: 85, height: 50, turn: -70}).pos)); },
        cam(t) { return padView(CAPE, falcon.heading, {back: 85, height: 50 + 10 * smooth(0, 11, t), ahead: 22, lookUp: 16, turn: -70}); },
        fx(t) {
          const u = t - 1.4, SEP = 2.3;
          drawFlash(CAPE, u);
          drawRocket(rockets[1], falcon, u, {size: u > SEP ? 0.7 : 1});   // the second stage flies on
          // The first stage: up with the rocket, then it flips, flies back and lands near the pad
          const back = (w) => {
            if (w <= SEP) return falcon(w);
            const top = falcon(SEP), padTop = at(CAPE.lat + 0.12, CAPE.lon + 0.08, 0.002);
            const k = clamp01((w - SEP) / 4.2), e = 1 - (1 - k) ** 1.8;
            return bezier(top, add(top, mul(norm(top), 6)), add(padTop, mul(norm(padTop), 16)), padTop, e);
          };
          if (u > SEP) drawRocket(rockets[0], back, u, {size: 0.6 + 0.5 * smooth(SEP + 3.4, SEP + 4.2, u), fade: 1 - smooth(SEP + 4.6, SEP + 5.6, u)});
          const landed = u - (SEP + 4.2);
          if (landed > 0 && landed < 2) {   // the landing burn lights up the pad
            const p = back(SEP + 4.2); flash.position.set(p.x, p.y, p.z);
            flash.scale.setScalar(0.5 + 0.8 * smooth(0, 0.3, landed)); flash.material.opacity = smooth(0, 0.1, landed) * (1 - smooth(0.3, 2, landed)); flash.visible = true;
          }
          return {shake: 0.3 * Math.exp(-(((u - 0.5) / 0.7) ** 2)) + 0.12 * Math.exp(-(((landed - 0.1) / 0.3) ** 2))};
        },
      },
      { // 9. The boom: 2016 to today, then the end titles
        dur: 15, year: (t) => 2016 + (LAST + 0.999 - 2016) * smooth(0.5, 9.5, t), glide: 2.6, capAt: 1, capOut: 9.8, counter: true,
        cap: [`2016 to ${LAST}`, 'The boom', '2025 brings 329 launches, the most ever in one year. SpaceX alone flies 170 of them.'],
        endCap: {at: 10.4, cap: ['Every rocket launch · 1957 to today', 'Your turn', 'Press play, search for anything, or click a country, a launch site or a planet.']},
        setup() { aim('sun', sunAtAzimuth(2.2 + 0.8)); },
        sunAz: (t) => 2.2 + 0.25 * t + 0.8,
        cam(t) {
          const a = 2.2 + 0.25 * t, d = 400 + 60 * smooth(9, 15, t);
          return {pos: {x: d * Math.sin(a), y: 120 + 40 * smooth(9, 15, t), z: d * Math.cos(a)}, look: ORIGIN};
        },
      },
    );
    let t = 0;
    scenes.forEach((s) => { s.start = t; t += s.dur; });
    return t;
  }

  // ---------- The page parts: cinema bars, captions, the controls ----------
  const box = $('tour'), capBox = $('tourCap'), counter = $('tourCount'), countYear = $('tourYear'), countN = $('tourN');
  // Launch times by year, to count "launches so far this year" as the years sweep by
  const whenByYear = new Map();
  App.launches.forEach((l) => { if (!whenByYear.has(l.year)) whenByYear.set(l.year, []); whenByYear.get(l.year).push(l.when); });
  function countUpTo(pos) {
    const list = whenByYear.get(Math.floor(pos)) || [];
    let n = 0; for (const w of list) if (w <= pos) n++;
    return n;
  }
  const [capDate, capTitle, capText] = ['tourDate', 'tourTitle', 'tourText'].map($);
  let shownCap = null;
  function caption(c) {
    if (c === shownCap) return;
    shownCap = c;
    capBox.classList.remove('show');
    if (!c) return;
    // Out, swap the words, back in (a short pause between, so the change reads as a new title)
    clearTimeout(caption.timer);
    caption.timer = setTimeout(() => {
      capDate.textContent = c[0]; capTitle.textContent = c[1]; capText.textContent = c[2];
      void capBox.offsetWidth; capBox.classList.add('show');
    }, 350);
  }
  const dots = $('tourDots');
  // The scene marks fill up like a progress bar: done ones full, the one playing part-way
  function drawDots(i, k) { [...dots.children].forEach((d, j) => d.style.setProperty('--p', j < i ? 1 : j > i ? 0 : k.toFixed(3))); }

  // ---------- Playing it ----------
  let opener = null;   // what started the tour: the keyboard focus goes back there at the end
  let running = false, paused = false, total = 0, clock = 0, lastTs = -1, scene = -1, from = null, saved = null, fov0 = cam.fov;
  const prevRender = world.scene().onBeforeRender;
  world.scene().onBeforeRender = function (...a) { if (prevRender) prevRender.apply(this, a); if (running) frame(); };

  function play() {
    if (running || !App.space || body.classList.contains('intro-playing')) return;
    if (!T) build();
    total = makeScenes();
    if (!dots.children.length) scenes.forEach((s, i) => { const d = document.createElement('button'); d.type = 'button'; d.title = s.cap[1]; d.setAttribute('aria-label', 'Scene ' + (i + 1) + ': ' + s.cap[1]); d.addEventListener('click', () => jump(i)); dots.append(d); });
    App.closeCard && App.closeCard();
    if (App.selected) App.set({selected: null});
    App.releaseCamera && App.releaseCamera();
    App.set({playing: false});
    saved = {min: controls.minDistance, max: controls.maxDistance};
    controls.autoRotate = false; controls.enabled = false; controls.minDistance = 0; controls.maxDistance = Infinity;
    opener = document.activeElement;
    running = true; paused = false; clock = 0; lastTs = -1; scene = -1; shownCap = null;
    body.classList.add('touring'); box.hidden = false;
    requestAnimationFrame(() => box.classList.add('on'));
    setPauseIcon();
    $('tourPause').focus({preventScroll: true});
  }
  App.playTour = play;

  function jump(i) {
    if (!running) return;
    i = Math.max(0, Math.min(scenes.length - 1, i));
    clock = scenes[i].start; scene = -1;   // re-enter the scene (its glide starts from where the camera is now)
  }

  function frame() {
    const now = performance.now();
    if (lastTs < 0) lastTs = now;
    if (!paused) clock += Math.min(0.1, (now - lastTs) / 1000);
    lastTs = now;
    if (clock >= total) return finish();
    let i = scenes.findIndex((s) => clock < s.start + s.dur);
    const S = scenes[i], t = clock - S.start;
    if (i !== scene) {   // a new scene starts
      scene = i; from = {pos: {x: cam.position.x, y: cam.position.y, z: cam.position.z}, look: {x: controls.target.x, y: controls.target.y, z: controls.target.z}};
      hideAll();
      if (S.setup) S.setup();
      if (snapAims) { for (const k in aims) aims[k].at = -1e9; snapAims = false; }   // (tests: no gliding, be there at once)
      body.classList.toggle('tour-somber', !!S.somber);
    }
    if (S.sunAz && aims.sun) aims.sun.to = sunAtAzimuth(S.sunAz(t));
    moveAims();
    // Timeline: the year (or a sweep through the years), with the launches of the last few weeks on the globe
    App.playing = true;
    App.pos = typeof S.year === 'function' ? S.year(t) : S.year;
    App.emit('tick');
    if (S.counter) { const y = Math.floor(App.pos), n = countUpTo(App.pos); countYear.textContent = y; countN.textContent = n + (n === 1 ? ' launch' : ' launches'); }
    drawDots(i, t / S.dur);
    counter.classList.toggle('show', !!S.counter && t > 0.4 && t < (S.endCap ? S.endCap.at - 0.6 : S.dur - 0.4));

    // Camera: glide in from where it was, then follow the scene's own moves
    let c = S.cam.call(S, t);
    // Phones held upright see much less from side to side: step back so the picture still fits across
    const back = cam.aspect < 1 ? Math.min(2.2, Math.pow(1 / cam.aspect, 0.75)) : 1;
    if (back > 1) c = Object.assign({}, c, {pos: add(c.look, mul(sub(c.pos, c.look), back))});
    if (S.glide && t < S.glide) {
      const k = ease(t / S.glide);
      c = Object.assign({}, c, {pos: swing(from.pos, c.pos, k, 40 * (1 - Math.abs(2 * k - 1))), look: lerp(from.look, c.look, k)});
    }
    cam.position.set(c.pos.x, c.pos.y, c.pos.z);
    controls.target.set(c.look.x, c.look.y, c.look.z);
    cam.lookAt(c.look.x, c.look.y, c.look.z);
    cam.fov = fov0 + (c.fov || 0);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // Star streaks while racing through space
    const warp = App.reduceMotion ? 0 : (c.warp || 0);
    App.sky.warp = warp; App.sky.dir = 1; App.sky.cx = 0.5; App.sky.cy = 0.5;

    // Effects
    let shake = 0;
    if (S.fx) { hideAll(); const r = S.fx.call(S, t) || {}; shake = r.shake || 0; }
    shakeIt(now / 1000, App.reduceMotion ? 0 : shake);
    objects.forEach((o) => { if (o.visible) { if (o.userData.facesCamera) o.quaternion.copy(cam.quaternion); o.updateMatrixWorld(); } });

    // Captions
    const cap = S.endCap && t >= S.endCap.at ? S.endCap.cap : t >= S.capAt && t < S.capOut ? S.cap : null;
    caption(cap);
  }

  // Screen shake: a rumble at liftoff
  const wobble = (t, s) => Math.sin(t * 31 + s) * 0.5 + Math.sin(t * 57.3 + s * 2.1) * 0.3 + Math.sin(t * 97.1 + s * 3.7) * 0.2;
  function shakeIt(t, k) {
    const tr = k < 0.01 ? '' : `translate(${(wobble(t, 1) * 18 * k).toFixed(1)}px, ${(wobble(t, 5) * 13 * k).toFixed(1)}px) scale(${(1 + 0.03 * k).toFixed(3)})`;
    shakeEls.forEach((e) => { e.style.transform = tr; });
  }

  function finish() {
    if (!running) return;
    running = false;
    hideAll(); shakeIt(0, 0); caption(null);
    Object.keys(aims).forEach(letGo);
    App.sky.warp = 0; App.sky.dir = 1; App.sky.cx = App.sky.cy = 0.5;
    cam.fov = fov0; cam.updateProjectionMatrix();
    // Back to the normal view of the whole world, at the newest year
    const home = mul(norm({x: cam.position.x, y: cam.position.y, z: cam.position.z}), App.homeDistance ? App.homeDistance() : 450);
    cam.position.set(home.x, home.y, home.z); controls.target.set(0, 0, 0); cam.lookAt(0, 0, 0);
    controls.minDistance = saved.min; controls.maxDistance = saved.max;
    controls.enabled = true; controls.autoRotate = !App.reduceMotion;
    App.playing = false;
    App.set({playing: false, pos: App.LAST + 0.999});
    box.classList.remove('on'); body.classList.remove('touring', 'tour-somber', 'tour-paused'); paused = false;
    if (opener && opener !== body && opener.offsetParent) opener.focus({preventScroll: true});
    counter.classList.remove('show');
    setTimeout(() => { if (!running) box.hidden = true; }, 700);
  }
  App.endTour = finish;
  // Jump to a moment of the film, in seconds from the start (the tests use this to check each scene)
  let snapAims = false;
  App.tourSeek = (sec) => { if (running) { clock = Math.max(0, Math.min(total - 0.01, sec)); scene = -1; snapAims = true; } };
  App.tourPause = () => { if (running && !paused) togglePause(); };

  function setPauseIcon() {
    $('tourPauseIcon').setAttribute('d', paused ? 'M8 5v14l11-7z' : 'M6 5h4v14H6zM14 5h4v14h-4z');
    $('tourPause').setAttribute('aria-label', paused ? 'Play the tour' : 'Pause the tour');
    $('tourPause').title = paused ? 'Play (Space)' : 'Pause (Space)';
  }
  const togglePause = () => { paused = !paused; setPauseIcon(); body.classList.toggle('tour-paused', paused); };
  $('tourPause').addEventListener('click', togglePause);
  $('tourPrev').addEventListener('click', () => jump(scene - (clock - scenes[scene].start < 1.5 ? 1 : 0)));
  $('tourNext').addEventListener('click', () => jump(scene + 1));
  $('tourExit').addEventListener('click', finish);
  // Keys while it plays: Space pauses, arrows jump between scenes, Esc ends it (and nothing else reacts to them)
  document.addEventListener('keydown', (e) => {
    if (!running) return;
    const k = e.code;
    if (k === 'Space') togglePause();
    else if (k === 'ArrowRight') jump(scene + 1);
    else if (k === 'ArrowLeft') jump(scene - (clock - scenes[scene].start < 1.5 ? 1 : 0));
    else if (k === 'Escape') finish();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  document.querySelectorAll('[data-tour]').forEach((b) => { b.hidden = false; b.addEventListener('click', play); });
})();
