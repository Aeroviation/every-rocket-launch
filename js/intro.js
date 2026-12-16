// The opening animation (about 9 seconds), played on every visit:
//  1. Hyper speed. We fly along with a silver SR-71-style jet, the camera hanging just in front
//     of its nose, looking back at it. Its front edges glow red-hot, stars streak past, the screen rumbles.
//  2. The camera pulls back to show the whole jet, then swings round behind and above it
//     (a third-person view) as Earth grows ahead.
//  3. Arriving at the solar system, the camera stops following: the jet's afterburners flare,
//     it shoots past Earth in a wide arc and shrinks into the dark, leaving a fading trail.
//     The camera settles on the globe, the Sun rises over Earth's edge and the panels slide in.
// "Skip intro" (or the Space, Enter or Esc key) jumps to the end. "Replay intro" in the top bar plays it again.
// The jet itself is built in jet-model.js.
(function () {
  const ADDITIVE = 2, DOUBLE_SIDE = 2;    // Three.js constants (glowing blend, two-sided)
  const world = App.globe, body = document.body;
  const cam = world.camera(), controls = world.controls();
  const shakeEls = [document.getElementById('stars'), document.getElementById('globe')];

  // ---------- Timing (seconds) ----------
  const CLOSE = 1.5;    // until here the camera hangs just in front of the jet's nose
  const WIDE = 3.2;     // by here it has pulled back to see the whole jet
  const BEHIND = 5.0;   // by here it has swung round behind the jet; now it stops following
  const END = 8.8;      // the jet has vanished; the globe is ready to use
  const UI_IN = 7.9;    // when the panels start sliding in
  const LEN = 6;        // jet length in scene units (Earth's radius is 100)
  const S_END = 470;    // how far from Earth's center the jet is when the camera lets it go
  const V_END = 40;     // its speed then (scene units per second)...
  const RUSH = 3500;    // ...after slowing down from hyper speed (it starts this much farther out)

  const skipBtn = document.createElement('button');
  skipBtn.className = 'intro-skip'; skipBtn.textContent = 'Skip intro';
  skipBtn.hidden = true;
  body.appendChild(skipBtn);

  // ---------- Small vector helpers (plain {x, y, z} objects) ----------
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
  const ORIGIN = {x: 0, y: 0, z: 0};

  // Directions as seen from the normal (home) camera: back = from Earth toward the camera,
  // right and up = the screen's right and up. pt(b, r, u) = a point in those terms.
  let home, back, right, up;
  function setFrame() {
    home = {x: cam.position.x, y: cam.position.y, z: cam.position.z};
    back = norm(home);
    right = norm({x: back.z, y: 0, z: -back.x});
    up = cross(back, right);
  }
  const pt = (b, r, u) => add(add(mul(back, b), mul(right, r)), mul(up, u));

  // ---------- Where the jet is at time t ----------
  // Straight at Earth, braking from hyper speed (over 2000 units a second) down to V_END;
  // then, once the camera lets it go, it curves past Earth's right side and out into deep space.
  function along(t) { const k = Math.max(0, 1 - t / BEHIND); return S_END + V_END * (BEHIND - t) + RUSH * k ** 3; }
  function bezier(p0, p1, p2, p3, u) {
    const a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, c = 3 * u * u * (1 - u), d = u ** 3;
    return add(add(mul(p0, a), mul(p1, b)), add(mul(p2, c), mul(p3, d)));
  }
  const EASE = 0.25;   // the curve starts at V_END, then the jet speeds up
  function jetAt(t) {
    if (t <= BEHIND) return pt(along(t), 0, 0);
    const p0 = pt(S_END, 0, 0), D = END - 0.3 - BEHIND;
    const p1 = add(p0, mul(back, -V_END * D / (3 * EASE)));   // keeps going the same way at first
    const x = Math.min(1, (t - BEHIND) / D);
    return bezier(p0, p1, pt(40, 210, 70), pt(-2400, 1000, 700), EASE * x + (1 - EASE) * x * x);
  }
  // The jet's own directions: f = where its nose points, top = its roof (it banks into the curve), side = its right
  function jetFrame(t) {
    const s = jetAt(t), n1 = jetAt(t + 0.02), n2 = jetAt(t + 0.04);
    const f = norm(sub(n1, s)), turn = sub(sub(n2, n1), sub(n1, s));
    const bend = sub(turn, mul(f, dot(turn, f)));
    let top = add(up, mul(norm(bend), Math.min(1.2, len(bend) * 2)));
    top = norm(sub(top, mul(f, dot(top, f))));
    return {s, f, top, side: cross(f, top)};
  }

  // ---------- Where the camera is and what it looks at ----------
  // While following, the camera sits on an imaginary ball around the jet: `turn` goes from in front
  // of the nose (0) round the right side to behind it (half a circle), `rise` lifts it above the jet.
  function followCam(t) {
    const J = jetFrame(t);
    const turn = Math.PI * smooth(2.3, BEHIND, t);   // starts dead ahead of the nose, so the jet faces us straight on
    const dist = 3.6 + 5.6 * smooth(CLOSE, WIDE, t) + 0.6 * smooth(WIDE, BEHIND, t);
    const rise = 0.1 + 0.2 * smooth(CLOSE, WIDE, t) + 0.08 * smooth(WIDE, BEHIND, t);
    const around = add(mul(J.f, Math.cos(turn)), mul(J.side, Math.sin(turn)));
    let pos = add(J.s, mul(add(mul(around, Math.cos(rise)), mul(J.top, Math.sin(rise))), dist));
    const hand = 1 - smooth(CLOSE, WIDE, t);   // a little hand-held sway while it's close
    pos = add(pos, add(mul(J.side, 0.05 * hand * Math.sin(t * 2.3)), mul(J.top, 0.04 * hand * Math.sin(t * 3.1 + 1))));
    // Look at the middle of the jet (so it sits centered and level), then a bit ahead of it once behind (so it sits low in the picture)
    const ahead = LEN * 1.3 * smooth(WIDE, BEHIND, t);
    return {pos, look: add(J.s, mul(J.f, ahead))};
  }
  function cameraAt(t) {
    if (t <= BEHIND) return followCam(t);
    // Let go: brake to a stop at the normal globe view while the jet flies on, and turn to face Earth
    const c = followCam(BEHIND), k = clamp01((t - BEHIND) / (END - BEHIND));
    const J = jetFrame(t);
    return {pos: lerp(c.pos, home, 1 - (1 - k) ** 2),
      look: lerp(add(J.s, mul(J.f, LEN * 1.3)), ORIGIN, smooth(BEHIND - 0.1, BEHIND + 2.3, t))};
  }

  // ---------- Engine fire ----------
  // An open cone pointing backward (along -z) for each afterburner flame, brightest at the nozzle,
  // with the bright bands ("shock diamonds") real jet flames show
  const PLUME_VERT = `
    attribute float along; varying float vAlong; varying vec3 vN; varying vec3 vW;
    void main() {
      vAlong = along;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const PLUME_FRAG = `
    uniform float strength; varying float vAlong; varying vec3 vN; varying vec3 vW;
    void main() {
      float face = abs(dot(normalize(vN), normalize(cameraPosition - vW)));
      float bands = 0.55 + 0.45 * pow(abs(cos(vAlong * 3.14159 * 4.5)), 8.0);
      float a = pow(1.0 - vAlong, 1.6) * (0.15 + 0.85 * face * face) * strength * bands;
      vec3 c = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.45, 0.2), smoothstep(0.0, 0.5, vAlong));
      c = mix(c, vec3(0.85, 0.35, 0.9), smoothstep(0.5, 1.0, vAlong));
      gl_FragColor = vec4(c, a);
    }`;
  function plume(T, r0, r1, length) {
    const rings = 24, segs = 28, P = [], N = [], A = [], I = [];
    for (let i = 0; i <= rings; i++) {
      const k = i / rings, r = r0 + (r1 - r0) * Math.sqrt(k), z = -k * length;
      for (let j = 0; j <= segs; j++) {
        const a = j / segs * Math.PI * 2;
        P.push(Math.cos(a) * r, Math.sin(a) * r, z); N.push(Math.cos(a), Math.sin(a), 0); A.push(k);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = i * (segs + 1) + j, b = a + segs + 1;
      I.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new T.Geometry();
    geo.setAttribute('position', new T.Attr(new Float32Array(P), 3));
    geo.setAttribute('normal', new T.Attr(new Float32Array(N), 3));
    geo.setAttribute('along', new T.Attr(new Float32Array(A), 1));
    geo.setIndex(I);
    return geo;
  }

  // ---------- Building it: the jet, its flames, lights and the fading trail ----------
  // Glow cards are flat squares that planets.js turns to face the camera every frame.
  const TRAIL = 90, TRAIL_STEP = 0.016;  // 90 puffs, one every 16 ms of flight = about 1.4 s of trail
  const DIAMONDS = 5;                    // bright knots in each flame
  let T, jet, lights, plumeMat, flames = [], navs = [], trail = [], objects = [];
  function build() {
    T = App.space.T;
    const built = JetModel.build(T, LEN);
    jet = built.holder; lights = built.lights; jet.userData.heatAt = built.heatAt;
    const hot = PlanetLooks.glowTexture(T, 'rgba(255,255,255,1)', 'rgba(255,200,170,0.55)');
    const fire = PlanetLooks.glowTexture(T, 'rgba(255,236,200,1)', 'rgba(255,120,60,0.45)');
    const knot = PlanetLooks.glowTexture(T, 'rgba(255,250,250,1)', 'rgba(255,150,210,0.5)');
    plumeMat = new T.Shader({uniforms: {strength: {value: 1}}, vertexShader: PLUME_VERT, fragmentShader: PLUME_FRAG,
      transparent: true, blending: ADDITIVE, depthWrite: false, side: DOUBLE_SIDE});
    for (const n of built.nozzles) {
      const p = new T.Mesh(plume(T, n.r * 0.85, n.r * 1.25, n.r * 9), plumeMat);
      p.position.set(...n.at); jet.add(p);
      flames.push({n, core: PlanetLooks.glowCard(T, hot, n.r * 2.4, 1), halo: PlanetLooks.glowCard(T, fire, n.r * 5, 0.6),
        knots: Array.from({length: DIAMONDS}, (_, i) => PlanetLooks.glowCard(T, knot, n.r * (1.7 - 0.22 * i), 0.8))});
    }
    const navTex = {red: PlanetLooks.glowTexture(T, 'rgba(255,220,220,1)', 'rgba(255,40,40,0.6)'),
      green: PlanetLooks.glowTexture(T, 'rgba(220,255,230,1)', 'rgba(40,255,120,0.6)'),
      white: PlanetLooks.glowTexture(T, 'rgba(255,255,255,1)', 'rgba(200,220,255,0.6)')};
    for (const L of built.navLights) navs.push({L, card: PlanetLooks.glowCard(T, navTex[L.color], LEN * 0.035, 0.9)});
    for (let i = 0; i < TRAIL; i++) trail.push(PlanetLooks.glowCard(T, fire, 1, 0));
    objects = [jet, ...flames.flatMap((f) => [f.core, f.halo, ...f.knots]), ...navs.map((v) => v.card), ...trail];
    objects.forEach((o) => world.scene().add(o));
    // Get the shaders ready now, so the first frames don't stutter
    world.renderer().compile(world.scene(), cam);
    objects.forEach((o) => { o.visible = false; });
  }

  // The Sun starts just hidden behind Earth so that it rises over Earth's edge as the camera settles
  function placeSun() {
    const sun = App.space.planets.sun;
    if (!sun) return;
    const speed = 2 * Math.PI / App.space.orbitMs('sun') * 1000;  // radians per second
    const sunR = App.space.R * sun.L.size * 1.2;
    const hiddenBy = (t, a) => {  // how far inside Earth's outline the Sun is (positive = hidden)
      const c = cameraAt(t).pos, s = App.space.where(Object.assign({}, sun.L, {orbit: a + speed * t}));
      const toEarth = norm(mul(c, -1)), toSun = sub(s, c);
      if (len(toSun) < len(c)) return -1;                    // in front of Earth: not hidden
      const apart = Math.acos(Math.max(-1, Math.min(1, dot(toEarth, norm(toSun)))));
      return Math.asin(App.space.R / len(c)) - apart - Math.asin(sunR / len(toSun));
    };
    const good = [];
    for (let a = 0; a < 2 * Math.PI; a += 0.01) if (hiddenBy(BEHIND - 0.6, a) > 0 && hiddenBy(BEHIND + 1.4, a) < -0.01) good.push(a);
    if (good.length) sun.L.orbit = good[Math.floor(good.length / 2)];
  }

  // ---------- Screen shake: a rumble at hyper speed and a kick when the jet blasts away ----------
  const wobble = (t, s) => Math.sin(t * 31 + s) * 0.5 + Math.sin(t * 57.3 + s * 2.1) * 0.3 + Math.sin(t * 97.1 + s * 3.7) * 0.2;
  function shake(t, k) {
    if (k < 0.01) { shakeEls.forEach((e) => { e.style.transform = ''; }); return; }
    const x = wobble(t, 1) * 22 * k, y = wobble(t, 5) * 16 * k, r = wobble(t, 9) * 0.35 * k;   // only a slight tilt, so the picture never looks crooked
    const s = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(2)}deg) scale(${(1 + 0.035 * k).toFixed(3)})`;
    shakeEls.forEach((e) => { e.style.transform = s; });
  }

  // ---------- Playing it ----------
  // Smooth motion: every picture is worked out for the exact moment the screen shows it (the frame's own
  // timestamp, not "whenever our code happens to run"), and right before the 3D view is drawn, so the
  // camera, the jet and the glows all move in perfectly even steps. Uneven steps were visible as judder
  // while the camera swung round the jet, most of all on big screens.
  let start = -1, frameNow = 0, running = false, fov0 = cam.fov, saved = null;
  function tick(ts) { if (!running) return; frameNow = ts; if (start < 0) start = ts; requestAnimationFrame(tick); }
  world.scene().onBeforeRender = () => { if (running && start >= 0) frame(); };
  function play() {
    if (!App.space || running) return;
    if (!T) build();
    running = true;
    body.classList.add('intro', 'intro-playing'); body.classList.remove('intro-wait');
    skipBtn.hidden = false;
    App.set({selected: null});
    if (!saved) setFrame();
    else cam.position.set(home.x, home.y, home.z);
    saved = {min: controls.minDistance, max: controls.maxDistance};
    controls.autoRotate = false; controls.enabled = false;
    controls.minDistance = 0; controls.maxDistance = Infinity;
    placeSun();
    objects.forEach((o) => { o.visible = true; });
    start = -1;
    requestAnimationFrame(tick);
  }

  function frame() {
    const now = frameNow, t = (now - start) / 1000;
    if (t >= END) return finish();
    // Camera (the globe's controls always look at their target, so we move the target too)
    const c = cameraAt(t);
    cam.position.set(c.pos.x, c.pos.y, c.pos.z);
    controls.target.set(c.look.x, c.look.y, c.look.z);
    cam.lookAt(c.look.x, c.look.y, c.look.z);             // (the controls are switched off while this plays)

    // How fast we're going decides the star streaks, the wide angle and the red-hot edges
    const J = jetFrame(t), vel = mul(sub(jetAt(t + 0.01), J.s), 100), speed = len(vel);
    const fast = t < BEHIND ? clamp01((speed - 80) / 900) : 0;
    const facing = dot(norm(sub(c.look, c.pos)), norm(vel));   // 1 = we look where we fly, -1 = backward
    App.sky.fade = smooth(0.0, 1.0, t);
    App.sky.warp = fast * (0.35 + 0.65 * Math.abs(facing)) * smooth(0.0, 0.4, t);
    cam.fov = fov0 + 14 * fast * (0.4 + 0.6 * smooth(0.8, 2.2, t));   // not too wide at first, so the jet fills the view
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // The star streaks rush in toward the point we're flying away from (right behind the jet, as we look back at it),
    // or out from the point we're flying toward once we're behind the jet. Find where that point is on the screen.
    const d = new T.Vec3(vel.x, vel.y, vel.z).normalize().transformDirection(cam.matrixWorldInverse);
    const forward = d.z < 0;                  // the camera looks along its -z: is the way we fly in front of us?
    if (!forward) d.negate();
    const zz = Math.max(-d.z, 0.02), tanHalf = Math.tan(cam.fov * Math.PI / 360);
    App.sky.cx = Math.max(-2, Math.min(3, 0.5 + d.x / zz / (tanHalf * cam.aspect) / 2));
    App.sky.cy = Math.max(-2, Math.min(3, 0.5 - d.y / zz / tanHalf / 2));
    App.sky.dir = forward ? 1 : -1;

    // The jet
    jet.position.set(J.s.x, J.s.y, J.s.z);
    jet.up.set(J.top.x, J.top.y, J.top.z);
    const nose = add(J.s, J.f);
    jet.lookAt(nose.x, nose.y, nose.z);
    jet.updateMatrixWorld();

    // Lights: a key light from the camera's upper left, Earth's glow, the Sun, the engines' heat
    const e = cam.matrixWorld.elements;   // columns: the camera's right, up and backward directions
    const key = norm({x: -0.55 * e[0] + 0.7 * e[4] + 0.55 * e[8], y: -0.55 * e[1] + 0.7 * e[5] + 0.55 * e[9], z: -0.55 * e[2] + 0.7 * e[6] + 0.55 * e[10]});
    lights.keyDir.value.set(key.x, key.y, key.z);
    const toEarth = norm(mul(J.s, -1));
    lights.earthDir.value.set(toEarth.x, toEarth.y, toEarth.z);
    lights.earthCos.value = Math.sqrt(Math.max(0, 1 - (App.space.R / len(J.s)) ** 2));   // how big Earth looks from the jet (for its reflection)
    const sun = App.space.planets.sun;
    if (sun) { const sp = new T.Vec3(); sun.group.getWorldPosition(sp); sp.sub(jet.position).normalize(); lights.sunDir.value.copy(sp); }
    const vanish = 1 - smooth(END - 1.0, END - 0.2, t);   // the last spark fades into the dark
    const boost = 1 + 0.6 * Math.exp(-(((t - BEHIND - 0.3) / 0.5) ** 2));   // afterburners flare as it blasts away
    const flick = (0.88 + 0.08 * Math.sin(now / 37) + 0.06 * Math.sin(now / 13)) * boost;
    lights.heat.value = flick;
    lights.friction.value = clamp01((speed - 300) / 1200) * smooth(0, 0.3, t);
    const hp = new T.Vec3(...jet.userData.heatAt); jet.localToWorld(hp); lights.heatPos.value.copy(hp);
    plumeMat.uniforms.strength.value = flick * vanish;

    // Flames at each nozzle, with the bright knots strung out behind; they stay visible as a spark far away
    const camDist = len(sub(J.s, c.pos));
    const farScale = Math.max(1, camDist * 0.005 / (LEN * 0.06));
    flames.forEach((f, i) => {
      const at = new T.Vec3(...f.n.at), w = at.clone(); w.z -= f.n.r * 0.4; jet.localToWorld(w);
      const fl = (0.85 + 0.15 * Math.sin(now / 41 + i * 1.7) + 0.08 * Math.sin(now / 17 + i)) * boost;
      f.core.position.copy(w); f.halo.position.copy(w);
      f.core.scale.setScalar(fl * Math.min(farScale, 8));
      f.halo.scale.setScalar(fl * farScale);
      f.core.material.opacity = vanish; f.halo.material.opacity = 0.6 * vanish;
      f.knots.forEach((kn, j) => {
        const p = at.clone(); p.z -= f.n.r * (1.6 + 1.5 * j) * (0.9 + 0.1 * boost); jet.localToWorld(p);
        kn.position.copy(p);
        kn.scale.setScalar(0.9 + 0.15 * Math.sin(now / 23 + j * 2.1 + i));
        kn.material.opacity = (0.75 - 0.12 * j) * vanish * Math.min(1, 1.5 / farScale) * (0.8 + 0.2 * boost);
        kn.visible = kn.material.opacity > 0.004;
      });
    });
    // Navigation lights: red on the left wingtip, green on the right, white flashers on the fins
    const flash = (now % 1100) < 70;
    navs.forEach((v) => {
      const p = new T.Vec3(...v.L.at); jet.localToWorld(p);
      v.card.position.copy(p);
      v.card.material.opacity = (v.L.color === 'white' ? (flash ? 1 : 0) : 0.85) * vanish * Math.min(1, 2 / farScale);
      v.card.visible = v.card.material.opacity > 0.004;
    });

    // Trail: glowing puffs left behind along the path, spreading out and fading with age
    trail.forEach((p, i) => {
      const age = (i + 1) * TRAIL_STEP, when = t - age;
      const a = jetAt(when), b = jetAt(when + 0.01), d = norm(sub(b, a));
      const q = add(a, mul(d, -0.55 * LEN));
      const k = i / TRAIL, toCam = len(sub(q, c.pos));
      p.position.set(q.x, q.y, q.z);
      const size = LEN * (0.18 + 0.7 * k) * Math.min(Math.max(1, toCam * 0.004 / LEN), 4);
      p.scale.setScalar(size);
      // When the jet moves slowly the puffs pile up on top of each other, so make each one fainter;
      // puffs right next to the camera fade so they don't fill the screen,
      // and so do puffs lined up along the line of sight
      const spacing = len(sub(b, a)) * TRAIL_STEP / 0.01;
      const across = len(cross(d, norm(sub(q, c.pos))));
      p.material.opacity = 0.4 * (1 - k) ** 1.6 * vanish * Math.min(1, 0.15 + spacing / (0.25 * size)) *
        smooth(3, 18, toCam) * (0.3 + 0.7 * across);
      p.visible = p.material.opacity > 0.004;   // don't spend time drawing puffs nobody can see
    });

    // Shake: rumbling at hyper speed, a kick as the jet blasts away, then calm
    const rumble = 0.1 * smooth(0, 0.3, t) + 0.5 * fast, kick = 0.4 * Math.exp(-(((t - BEHIND - 0.3) / 0.45) ** 2));
    shake(t, Math.max(rumble, kick) * (1 - smooth(BEHIND + 0.8, BEHIND + 1.6, t)));

    if (t >= UI_IN) body.classList.remove('intro');
    // We run just before drawing, after the scene's positions were already worked out, so update the moved parts now,
    // and turn the glow cards to face the camera's new direction
    objects.forEach((o) => { if (o.userData.facesCamera) o.quaternion.copy(cam.quaternion); o.updateMatrixWorld(); });
  }

  function finish() {
    if (!running) return;
    running = false;
    objects.forEach((o) => { o.visible = false; });
    shake(0, 0);
    cam.position.set(home.x, home.y, home.z);
    controls.target.set(0, 0, 0); cam.lookAt(0, 0, 0);
    cam.fov = fov0; cam.updateProjectionMatrix();
    controls.minDistance = saved.min; controls.maxDistance = saved.max;
    controls.autoRotate = true; controls.enabled = true;   // nothing is picked after the intro, so Earth spins slowly as usual
    App.sky.fade = 1; App.sky.warp = 0; App.sky.dir = 1; App.sky.cx = App.sky.cy = 0.5;
    skipBtn.hidden = true;
    body.classList.remove('intro', 'intro-playing', 'intro-wait');
  }

  skipBtn.addEventListener('click', finish);
  // Space, Enter or Esc skips (and doesn't also start the timeline)
  document.addEventListener('keydown', (e) => {
    if (running && ['Space', 'Enter', 'Escape'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); finish(); }
  }, true);
  const replay = document.getElementById('replayIntro');
  if (replay) replay.addEventListener('click', () => { if (!App.reduceMotion) play(); });

  // Start as soon as the 3D scene is ready. With "reduce motion" turned on, skip the intro.
  if (App.reduceMotion || !window.JetModel || App.skipIntro) {
    body.classList.remove('intro');
    if (replay && !App.skipIntro) replay.hidden = true;   // a share link skips the intro, but it can still be replayed
    return;
  }
  body.classList.add('intro-wait');   // keep the screen dark until the scene has loaded
  App.sky.fade = 0;
  let gaveUp = false;
  // Before starting, wait for every picture in the scene (Earth's 8k maps, the planets) to finish loading
  // and hand them all to the graphics card. Otherwise each one is sent the first time it comes into view,
  // which made the picture stutter as the camera swung round toward Earth.
  function warmUpThenPlay() {
    const pics = new Set(), stop = performance.now() + 6000;
    const grab = (v) => { if (v && v.isTexture) pics.add(v); };
    world.scene().traverse((o) => [].concat(o.material || []).forEach((m) => {
      Object.values(m).forEach(grab);
      if (m.uniforms) Object.values(m.uniforms).forEach((u) => grab(u.value));
    }));
    (function check() {
      if (gaveUp) return;
      const loading = [...pics].some((p) => p.image && p.image.complete === false);
      if (loading && performance.now() < stop) return setTimeout(check, 100);
      const r = world.renderer();
      pics.forEach((p) => { if (p.image) r.initTexture(p); });
      play();
    })();
  }
  if (App.space) warmUpThenPlay(); else App.on('space-ready', () => { if (!gaveUp) warmUpThenPlay(); });
  // If the scene takes too long to load, just show the site
  setTimeout(() => { if (!running && !T) { gaveUp = true; body.classList.remove('intro', 'intro-wait'); App.sky.fade = 1; } }, 10000);
})();
