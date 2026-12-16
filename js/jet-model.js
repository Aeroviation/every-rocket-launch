// The jet in the opening animation: a hypersonic spy plane in the style of the SR-71 Blackbird,
// built shape by shape in code (no model file), so it stays sharp at any zoom.
// Parts: a long body with sharp "chines" (the flat blade-like edges along its sides), a delta wing,
// two big engines with pointed inlet cones, two tail fins leaning inward, a glass cockpit
// and a needle on the nose. Its skin is polished bare metal, silver like a mirror (the chosen finish; matte black is one
// switch away: FINISH below), with panel lines, a dark heat shield on the nose and front edges, and heat-stained
// metal at the engine nozzles. It reflects a studio-style sky and light, Earth, the Sun and the Milky Way.
// All sizes below are in meters (the real SR-71 is about 33 m long and 17 m wide), measured from the nose tip.
// JetModel.build(T, length) returns the jet scaled to `length` scene units, nose pointing along +z.
(function () {
  const DOUBLE_SIDE = 2;
  const MID = 15.5;          // the middle of the jet (meters from the nose): the jet turns around this point
  const SPAN_LEN = 34.1;     // nose needle to engine nozzles
  const NX = 3.3, NY = -0.1; // where each engine sits: 3.3 m out to the side, a little below the middle

  // ---------- Smooth curves through a few chosen points ----------
  // curve([[at, value], ...]) gives a function that passes through every point without overshooting
  function curve(k) {
    const n = k.length, xs = k.map((p) => p[0]), ys = k.map((p) => p[1]), d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
      if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    return (x) => {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      let i = 0; while (x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    };
  }
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  // The higher of two heights, with a rounded fillet where they meet (h = how deep in the fillet, for shading)
  const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return [Math.max(a, b) + h * h * k * 0.25, h]; };
  const range = (a, b, step) => { const out = []; for (let v = a; v < b - 1e-6; v += step) out.push(v); out.push(b); return out; };

  // ---------- The shape ----------
  // Body: radius of the round middle part, and half-width out to the sharp edge (chine, then wing)
  const bodyR = curve([[0, 0], [0.5, 0.1], [1.5, 0.25], [3, 0.4], [5, 0.55], [7, 0.67], [9, 0.76], [11.5, 0.83], [14, 0.86],
    [22, 0.8], [26.5, 0.76], [29.4, 0.66], [31, 0.47], [32.1, 0.22], [32.5, 0]]);
  const bodyW = curve([[0, 0], [0.5, 0.18], [1.5, 0.47], [3, 0.8], [5, 1.13], [7, 1.42], [9.5, 1.73], [11.5, 1.97], [12.6, 2.15],
    [13.6, 2.7], [14.6, 3.3], [15.4, 3.6], [29.1, 3.6], [29.45, 1.0], [32.5, 0]]);
  // Engines: radius along their length (the front opening is at 12.6 m, the nozzle at 32.4 m)
  const engR = curve([[12.6, 0.9], [13.4, 0.97], [15, 1.04], [17.5, 1.1], [28.6, 1.1], [28.75, 1.05], [32.4, 0.99]]);   // with a small step where the nozzle section starts
  // Outer wing: where its front and back edges are (meters from the nose) at each distance from the middle
  const wingFront = curve([[3.2, 13.0], [4.2, 13.6], [4.55, 16.0], [4.85, 18.6], [5.3, 19.7], [8.5, 25.2]]);
  const wingBack = curve([[3.2, 29.25], [7.6, 28.95], [8.5, 27.4]]);
  const wingThick = curve([[3.2, 0.2], [5, 0.15], [8, 0.08], [8.5, 0]]);
  // Cockpit canopy: height above the body and half-width
  const canopyH = curve([[6.9, 0], [7.5, 0.24], [8.2, 0.36], [8.9, 0.38], [9.4, 0.33], [10.0, 0.38], [10.6, 0.34], [11.3, 0.16], [12.8, 0]]);
  const canopyW = curve([[6.9, 0.22], [7.6, 0.42], [8.5, 0.48], [10.5, 0.48], [11.5, 0.36], [12.8, 0.12]]);

  // Height of the body's top and bottom surfaces at distance s from the nose, x out to the side
  function bodySection(s, x) {
    const r = bodyR(s), w = Math.max(bodyW(s), r * 1.04, 1e-4), ax = Math.abs(x);
    const toWing = smooth(12, 15.5, s);
    const edgeY = -0.25 * r * (1 - toWing) - 0.15 * toWing;        // height of the sharp edge
    const topT = 0.75 * r * (1 - toWing) + 0.32 * toWing, botT = 0.35 * r * (1 - toWing) + 0.18 * toWing;
    const f = Math.pow(Math.max(0, 1 - ax / w), 1.5);
    const round = ax < r ? Math.sqrt(r * r - ax * ax) : -(ax - r) * 2;
    const [top, hTop] = smax(round, edgeY + topT * f, Math.max(0.45 * r, 0.05));
    const [bot, hBot] = smax(ax < r ? round * 0.9 : round, -(edgeY - botT * f), Math.max(0.2 * r, 0.05));
    return {top, bot: -bot, w, edgeY, hTop, hBot};
  }
  // How much the area right next to an engine is in its shadow (1 = open, lower = tucked in)
  function nearEngine(s, x, y) {
    if (s < 12.4 || s > 32.6) return 1;
    const d = Math.hypot(Math.abs(x) - NX, y - NY), r = engR(s);
    return 0.5 + 0.5 * smooth(r, r + 0.9, d);
  }

  // ---------- Building blocks ----------
  // A smooth surface from a grid of points: rows of [s, x, y] in meters, then how open the spot is
  // (1 = open, lower = tucked in, in shadow) and how much it glows from air friction at hyper speed (front edges)
  function gridGeo(T, rows, k, uvOf) {
    const nr = rows.length, nc = rows[0].length;
    const P = new Float32Array(nr * nc * 3), SH = new Float32Array(nr * nc * 2), UV = new Float32Array(nr * nc * 2), I = [];
    rows.forEach((row, i) => row.forEach((p, j) => {
      const n = i * nc + j;
      P[n * 3] = p[1] * k; P[n * 3 + 1] = p[2] * k; P[n * 3 + 2] = (MID - p[0]) * k;
      SH[n * 2] = p[3] === undefined ? 1 : p[3]; SH[n * 2 + 1] = p[4] || 0;   // shade: tucked-in shadow, and heat glow at the front edges
      if (uvOf) { const uv = uvOf(p, i, j); UV[n * 2] = uv[0]; UV[n * 2 + 1] = uv[1]; }
    }));
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
      const a = i * nc + j, b = a + nc;
      I.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new T.Geometry();
    geo.setAttribute('position', new T.Attr(P, 3));
    geo.setAttribute('shade', new T.Attr(SH, 2));
    geo.setAttribute('uv', new T.Attr(UV, 2));
    geo.setIndex(I);
    geo.computeVertexNormals();
    return geo;
  }
  // The same rows mirrored to the other side of the jet
  const mirror = (rows) => rows.map((row) => row.map((p) => [p[0], -p[1], p[2], p[3], p[4]]));
  // A round part made by spinning a side outline [[s, radius, open, heat], ...] around a line along the jet
  function lathe(profile, cx, cy, segs) {
    return profile.map(([s, r, ao, heat]) => {
      const row = [];
      for (let j = 0; j <= segs; j++) {
        const a = j / segs * Math.PI * 2;
        row.push([s, cx + Math.cos(a) * r, cy + Math.sin(a) * r, ao === undefined ? 1 : ao, heat || 0]);
      }
      return row;
    });
  }

  function shapes() {
    const parts = [];   // {rows, look, uv?}
    // Body: the top and bottom are separate surfaces so the edge where they meet stays razor sharp
    const stations = [...range(0, 0.5, 0.05), ...range(0.6, 28.7, 0.3), ...range(28.8, 29.7, 0.05), ...range(29.9, 32.5, 0.2)];
    const M = 44, top = [], bot = [];
    for (const s of stations) {
      const r = bodyR(s), w = Math.max(bodyW(s), r * 1.04), a = Math.min(1.3 * r, 0.75 * w);
      const rowT = [], rowB = [];
      for (let j = -M; j <= M; j++) {
        const p = Math.abs(j) / M;
        const ax = p < 0.5 ? a * p / 0.5 : a + (w - a) * (p - 0.5) / 0.5, x = Math.sign(j) * ax;
        const c = bodySection(s, x);
        let yT = c.top, yB = c.bot;
        if (Math.abs(j) === M) yT = yB = (c.top + c.bot) / 2;     // close the edge
        const heat = Math.max(1 - smooth(0, 2.5, s), smooth(0.86, 1, p) * (1 - smooth(9, 16, s)));   // the nose and the chine edges
        rowT.push([s, x, yT, (1 - 0.35 * c.hTop) * nearEngine(s, x, yT), heat]);
        rowB.push([s, x, yB, (1 - 0.3 * c.hBot) * nearEngine(s, x, yB), heat]);
      }
      top.push(rowT); bot.push(rowB);
    }
    parts.push({rows: top, look: 'paint'}, {rows: bot, look: 'paint'});

    // Outer wings, from inside the engine out to the tip, with a gently drooping front edge
    const spans = [...range(3.2, 4.2, 0.25), ...range(4.3, 5.4, 0.08), ...range(5.6, 8.2, 0.2), ...range(8.25, 8.5, 0.05)];
    const C = 28, wingT = [], wingB = [];
    for (const x of spans) {
      const le = wingFront(x), te = wingBack(x), t = wingThick(x);
      const droop = 0.28 * Math.pow(clamp01((x - 5) / 3.5), 1.3);
      const rowT = [], rowB = [];
      for (let i = 0; i < C; i++) {
        const q = (1 - Math.cos(Math.PI * i / (C - 1))) / 2, s = le + (te - le) * q;
        const y = -0.15 - droop * Math.pow(1 - q, 2.5), d = 4 * q * (1 - q);
        const heat = (1 - smooth(0, 0.05, q)) * smooth(4.4, 4.9, x);   // the wing's front edge
        rowT.push([s, x, y + t * d, nearEngine(s, x, y + t * d), heat]);
        rowB.push([s, x, y - t * d * 0.7, nearEngine(s, x, y - t * d * 0.7), heat]);
      }
      wingT.push(rowT); wingB.push(rowB);
    }
    for (const rows of [wingT, wingB]) parts.push({rows, look: 'paint'}, {rows: mirror(rows), look: 'paint'});

    // Engines: outer skin, the rounded lip of the air intake and the dark duct inside, then the nozzle
    const engProfile = [[16, 0.62, 0.15], [14.5, 0.74, 0.3], [13.4, 0.8, 0.55], [12.75, 0.835, 0.8, 0.5], [12.6, 0.855, 1, 1], [12.55, 0.875, 1, 1], [12.6, 0.9, 1, 0.8], [12.7, 0.91, 1, 0.3],
      ...range(12.8, 28.5, 0.3).map((s) => [s, engR(s), 1]), [28.6, 1.1, 1], [28.68, 1.08, 0.8], [28.75, 1.05, 0.85], ...range(29, 32.4, 0.3).map((s) => [s, engR(s), 1]), [32.45, 0.98, 1], [32.43, 0.95, 0.8]];
    const engine = lathe(engProfile, NX, NY, 56);
    parts.push({rows: engine, look: 'paint'}, {rows: mirror(engine), look: 'paint'});
    // Inside the nozzle: glowing hot metal, and the white-hot back wall
    const hotProfile = [[32.43, 0.95, 0.25], [32.0, 0.94, 0.45], [31.6, 0.92, 0.6], [31.55, 0.6, 0.85], [31.5, 0.0, 1]];   // dimmer at the rim, brightest in the middle
    const hot = lathe(hotProfile, NX, NY, 40);
    parts.push({rows: hot, look: 'hot'}, {rows: mirror(hot), look: 'hot'});
    // The pointed cone in each air intake
    const coneProfile = [[10.4, 0, 1, 1], [10.7, 0.06, 1, 0.8], [11.2, 0.16, 1, 0.3], [12.0, 0.31], [12.8, 0.45, 0.9], [13.6, 0.56, 0.6], [14.6, 0.6, 0.35], [16, 0.4, 0.2]];
    const cone = lathe(coneProfile, NX, NY, 40);
    parts.push({rows: cone, look: 'cone'}, {rows: mirror(cone), look: 'cone'});

    // Tail fins on top of the engines, leaning in toward the middle
    const lean = 15 * Math.PI / 180, up = [-Math.sin(lean), Math.cos(lean)], side = [Math.cos(lean), Math.sin(lean)];
    const finT = [], finB = [];
    const FH = 2.35, FC = 20;
    for (const h of [...range(0, 2.2, 0.2), 2.25, 2.3, 2.33, FH]) {
      const k = h / FH, le = 26.2 + 2.4 * k, te = 31.2 - 0.7 * k;
      const t = (0.11 - 0.065 * k) * (h >= FH ? 0 : 1);
      const bx = NX + up[0] * (h - 0.25), by = NY + 0.95 + up[1] * (h - 0.25);   // starts just inside the engine
      const rowT = [], rowB = [];
      for (let i = 0; i < FC; i++) {
        const q = (1 - Math.cos(Math.PI * i / (FC - 1))) / 2, s = le + (te - le) * q, d = 4 * q * (1 - q) * t;
        const ao = 0.6 + 0.4 * smooth(0, 0.6, h), heat = (1 - smooth(0, 0.06, q)) * 0.7;
        rowT.push([s, bx + side[0] * d, by + side[1] * d, ao, heat]);
        rowB.push([s, bx - side[0] * d, by - side[1] * d, ao, heat]);
      }
      finT.push(rowT); finB.push(rowB);
    }
    for (const rows of [finT, finB]) parts.push({rows, look: 'paint'}, {rows: mirror(rows), look: 'paint'});

    // Cockpit canopy: glass with thin frames, sitting on top of the body
    const glass = [];
    for (const s of range(6.9, 12.8, 0.1)) {
      const r = bodyR(s), h = canopyH(s), wc = canopyW(s), row = [];
      for (let j = -20; j <= 20; j++) {
        const x = wc * j / 20, base = Math.sqrt(Math.max(0, r * r - x * x));
        const bump = h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / wc, 2.2)), 0.7);
        row.push([s, x, base + bump + 0.006, 1]);
      }
      glass.push(row);
    }
    parts.push({rows: glass, look: 'canopy', uv: (p, i, j) => [p[0], Math.abs(j - 20) / 20]});

    // The long needle on the nose
    const needle = lathe([[-1.6, 0, 1, 1], [-1.57, 0.022, 1, 1], [-0.6, 0.03, 1, 0.8], [-0.15, 0.045, 1, 0.6], [0.1, 0.07, 1, 0.6], [0.4, 0.09, 1, 0.6]], 0, -0.02, 12);
    parts.push({rows: needle, look: 'metal'});
    return parts;
  }

  // ---------- How it's painted and lit ----------
  const VERT = `
    invariant gl_Position;   // the depth pass below must land on exactly the same depths
    attribute vec2 shade; uniform float meters;
    varying vec3 vN; varying vec3 vW; varying vec3 vP; varying vec2 vUv; varying float vAo; varying float vHeat;
    void main() {
      vAo = shade.x; vHeat = shade.y; vUv = uv; vP = position * meters;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FRAG = `
    uniform vec3 color; uniform float metal; uniform float rough; uniform float gloss;
    uniform float panels; uniform float canopy; uniform float glow; uniform float edges;
    uniform vec3 keyDir; uniform vec3 earthDir; uniform float earthCos; uniform vec3 sunDir;
    uniform vec3 heatPos; uniform float heat; uniform float heatReach; uniform float friction;
    varying vec3 vN; varying vec3 vW; varying vec3 vP; varying vec2 vUv; varying float vAo; varying float vHeat;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    // 1 on a thin line where d = 0 (d in meters; fw = how many meters one screen pixel covers),
    // fading out when the lines get too small to see
    float lineAt(float d, float fw) {
      return (1.0 - smoothstep(0.0, max(fw * 1.2, 0.012), abs(d))) * (1.0 - smoothstep(0.03, 0.11, fw));
    }
    float seam(float v, float every, float fw) { return lineAt((fract(v / every + 0.5) - 0.5) * every, fw); }

    // Reflected stars: a few bright points scattered over the sky. They fade out where the skin curves so fast
    // that a star would be smaller than a pixel and only flicker (fw = how much the reflection turns per pixel).
    float stars(vec3 r, float fw) {
      vec3 a = abs(r); vec2 uv; float face;
      if (a.x >= a.y && a.x >= a.z) { uv = r.yz / a.x; face = r.x > 0.0 ? 1.0 : 2.0; }
      else if (a.y >= a.z) { uv = r.xz / a.y; face = r.y > 0.0 ? 3.0 : 4.0; }
      else { uv = r.xy / a.z; face = r.z > 0.0 ? 5.0 : 6.0; }
      uv = uv * 40.0 + face * 97.0;
      vec2 cell = floor(uv), f = fract(uv) - 0.5;
      float h = hash(cell), d = length(f - (vec2(fract(h * 17.3), fract(h * 29.1)) - 0.5) * 0.7);
      return step(0.86, h) * (1.0 - smoothstep(0.03, 0.09, d)) * (0.5 + 2.5 * fract(h * 53.7)) * (1.0 - smoothstep(0.004, 0.02, fw));
    }
    // What the mirror-like skin reflects. A photo studio's "sky" around the jet: near-black below, a soft glow above,
    // two crisp bright bands near the horizon (the stripes of light that make chrome look like chrome), a big
    // rectangular softbox (upper left), a tall strip light (right) and one overhead; plus the real things around it:
    // Earth (a blue disc with a glowing rim, its true size as seen from the jet), the Sun, the Milky Way and stars.
    // 'blur' softens it all on less polished panels.
    vec3 world(vec3 r, vec3 camUp, vec3 camRight, float blur, float fw) {
      float u = dot(r, camUp), side = dot(r, camRight);
      vec3 c = mix(vec3(0.003, 0.004, 0.008), vec3(0.08, 0.09, 0.115), smoothstep(-0.1 - blur, 0.9, u));
      c += vec3(1.0, 1.04, 1.12) * smoothstep(-0.012 - blur, blur, u) * (1.0 - smoothstep(0.045 - blur, 0.06 + blur, u));
      c += vec3(0.55, 0.6, 0.72) * smoothstep(0.17 - blur, 0.18 + blur, u) * (1.0 - smoothstep(0.2 - blur, 0.215 + blur, u));
      vec3 kr = normalize(cross(keyDir, camUp)), ku = cross(kr, keyDir);
      float kz = dot(r, keyDir);
      if (kz > 0.05) {
        vec2 q = vec2(dot(r, kr), dot(r, ku)) / kz;
        c += vec3(1.0, 0.97, 0.92) * 2.6 * (1.0 - smoothstep(0.38, 0.42 + blur * 2.0, abs(q.x))) * (1.0 - smoothstep(0.2, 0.24 + blur * 2.0, abs(q.y)));
      }
      c += vec3(0.8, 0.88, 1.0) * 1.2 * smoothstep(0.8 - blur, 0.83, side) * (1.0 - smoothstep(0.9, 0.93 + blur, side)) * (1.0 - smoothstep(0.35, 0.45 + blur, abs(u - 0.1)));
      c += vec3(0.85, 0.9, 1.0) * 0.8 * smoothstep(0.64 - blur, 0.66, u) * (1.0 - smoothstep(0.72, 0.74 + blur, u)) * (1.0 - smoothstep(0.5, 0.6 + blur, abs(side)));
      float e = dot(r, earthDir), ew = 0.003 + blur * 0.05;
      float mid = clamp((e - earthCos) / max(1.0 - earthCos, 0.001), 0.0, 1.0);
      c = mix(c, mix(vec3(0.12, 0.3, 0.8), vec3(0.5, 0.68, 0.95), mid * mid), smoothstep(earthCos - ew, earthCos + ew, e));
      c += vec3(0.3, 0.55, 1.0) * 0.7 * exp(-pow((e - earthCos) / (0.012 + blur * 0.05), 2.0));
      float sn = max(dot(r, sunDir), 0.0);
      c += vec3(1.0, 0.95, 0.85) * (pow(sn, 1500.0) * 40.0 + pow(sn, 60.0) * 0.25);
      c += vec3(0.6, 0.55, 0.8) * 0.06 * exp(-pow(dot(r, vec3(0.37, 0.82, 0.44)) / 0.2, 2.0));
      c += vec3(0.85, 0.9, 1.0) * stars(r, fw);
      return c;
    }
    void main() {
      vec3 fwP = fwidth(vP);       // how big one screen pixel is on the jet (meters), for crisp but calm lines
      float fwH = fwidth(vHeat);
      if (glow > 0.0) {   // inside the nozzle: glowing metal, white-hot in the middle
        vec3 hot = mix(vec3(1.0, 0.25, 0.06), vec3(1.0, 0.88, 0.7), vAo * vAo);
        gl_FragColor = vec4(hot * glow * heat * (0.3 + 0.7 * vAo), 1.0);
        #include <colorspace_fragment>
        return;
      }
      vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
      vec3 v = normalize(cameraPosition - vW);
      vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 r = reflect(-v, n);
      float fwR = length(fwidth(r));   // how fast the reflection turns from pixel to pixel
      float ndv = max(dot(n, v), 0.0), ax = abs(vP.x);
      vec3 base = color, tint = vec3(1.0); float m = metal, rg = rough, line = 0.0, glassy = 0.0;
      if (panels > 0.5) {
        // Panel layout (meters): frames across the jet at slightly uneven spacing, lines along it (some left out,
        // so it doesn't look like graph paper), small access hatches in some panels, and on the back of each wing
        // the hinge line of its control surface (elevon), split in two
        float zz = vP.z + 0.3 * sin(vP.z * 0.8), xx = ax + 0.35;
        vec2 at = vec2(floor(zz / 1.9 + 0.5), floor(xx / 1.15 + 0.5));
        float pick = hash(at);
        line = max(seam(zz, 1.9, fwP.z) * step(0.25, pick), seam(xx, 1.15, fwP.x) * 0.8 * step(0.4, fract(pick * 7.13)));
        vec2 cell = vec2(floor(zz / 1.9), floor(xx / 1.15)), loc = (fract(vec2(zz / 1.9, xx / 1.15)) - 0.5) * vec2(1.9, 1.15);
        float h1 = hash(cell + 7.7), h2 = fract(h1 * 13.1), h3 = fract(h1 * 29.3);
        vec2 hatch = abs(loc - vec2(0.3, 0.15) * (vec2(h2, h3) - 0.5)) - vec2(0.3 + 0.25 * h2, 0.16 + 0.1 * h3);
        line = max(line, lineAt(max(hatch.x, hatch.y), max(fwP.x, fwP.z)) * 0.7 * step(0.78, h1));
        float hinge = -12.5 + 0.068 * (ax - 3.2);
        float wing = step(4.6, ax) * step(ax, 7.5);
        line = max(line, wing * max(lineAt(vP.z - hinge, fwP.z), lineAt(ax - 6.0, fwP.x) * step(vP.z, hinge)));
        // Each panel is a slightly different shade and polish, like a real bare-metal plane
        // (not when the panels are too small on screen: it would sparkle)
        float hp = hash(cell + (vP.x < 0.0 ? vec2(0.0, 17.0) : vec2(3.1))), far = smoothstep(0.015, 0.06, max(fwP.x, fwP.z));
        base *= mix(mix(0.9 + 0.14 * hp, 0.95 + 0.07 * hp, metal), 0.97, far);   // (polished metal varies less)
        rg = mix(rg * (0.65 + 0.7 * fract(hp * 9.7)), rg, far);
        // Near the hot engine nozzles bare metal turns gold, violet and blue from the heat
        float eng = (1.0 - smoothstep(1.2, 1.45, length(vec2(ax - 3.3, vP.y + 0.1)))) * smoothstep(-11.0, -13.5, vP.z) * metal;
        tint = mix(vec3(1.0, 0.8, 0.52), vec3(0.8, 0.58, 0.92), smoothstep(-13.0, -15.0, vP.z));
        tint = mix(vec3(1.0), mix(tint, vec3(0.52, 0.64, 1.0), smoothstep(-15.0, -16.9, vP.z)) * 0.85, eng);
      }
      // Heat shield: the nose cap, the intake lips and the front edges are dark carbon (they glow at hyper speed)
      float shield = edges * smoothstep(0.5 - fwH, 0.5 + fwH, vHeat);
      base = mix(base * tint, vec3(0.05, 0.05, 0.055), shield);
      m = mix(m, 0.0, shield); rg = mix(rg, 0.45, shield);
      base *= 1.0 - 0.7 * line; rg = mix(rg, 0.7, line);
      if (canopy > 0.5) {   // gold-tinted glass, except for the thin frames and the fairing behind it
        float s = vUv.x, edge = vUv.y;
        float frame = max(max(step(abs(s - 7.58), 0.06), step(abs(s - 9.15), 0.13)), max(step(10.95, s), step(0.9, edge)));
        glassy = 1.0 - frame;
        base = mix(base, vec3(0.012, 0.01, 0.007), glassy); m = mix(m, 0.0, glassy); rg = mix(rg, 0.04, glassy);
      }
      vec3 env = world(r, camUp, camRight, rg * rg * 0.6, fwR) * mix(vec3(1.0), vec3(1.0, 0.82, 0.55), glassy);
      vec3 F0 = mix(vec3(0.04), base, m);
      vec3 F = F0 + (1.0 - F0) * pow(1.0 - ndv, 5.0) * (1.0 - 0.6 * rg);
      float key = max(dot(n, keyDir), 0.0), fill = dot(n, keyDir) * -0.5 + 0.5, earth = max(dot(n, earthDir), 0.0);
      vec3 col = base * (1.0 - m) * (vec3(0.02, 0.025, 0.04) + vec3(0.05, 0.07, 0.12) * fill + vec3(0.06, 0.1, 0.2) * earth + vec3(1.0, 0.96, 0.9) * key * 0.75);
      col += base * m * key * 0.015;   // polished metal scatters only a little light
      col += env * F * gloss * vAo * (1.0 - 0.5 * line);
      col += vec3(1.0, 0.98, 0.95) * pow(max(dot(n, normalize(keyDir + v)), 0.0), mix(600.0, 40.0, rg)) * F * gloss * mix(0.8, 1.6, m);
      col *= mix(1.0, vAo, 0.85);
      col += vec3(0.35, 0.55, 1.0) * pow(1.0 - ndv, 6.0) * 0.12 * vAo * (1.0 - m);   // a thin cool outline on dark paint
      float d = distance(vW, heatPos);
      col += mix(base, vec3(0.1), m) * vec3(1.0, 0.5, 0.25) * heat * 1.5 / (1.0 + d * d * heatReach);   // glow from the engines
      // At hyper speed the front edges glow red-hot from air friction
      float h = vHeat * friction;
      col += mix(vec3(0.9, 0.2, 0.04), vec3(1.0, 0.75, 0.45), h * h) * h * 1.3;
      col = mix(col, 0.8 + 0.2 * (1.0 - exp(-(col - 0.8) * 5.0)), step(0.8, col));      // soft roll-off for bright spots
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`;
  // The finish: 'silver' (polished bare metal, like a mirror; the chosen one) or 'black' (matte black paint, like the SR-72 drawings).
  // Each part's look: color, metal (1 = bare metal, 0 = paint), rough (0 = mirror, higher = more blurry
  // reflections), gloss (how strong the reflections are), panel lines, heat-shield edges, canopy glass, glow.
  const FINISH = 'silver';
  const FINISHES = {
    silver: {
      paint: {color: [0.95, 0.96, 0.98], metal: 1, rough: 0.07, gloss: 1, panels: 1, edges: 1},   // mirror polish, "super shiny"
      cone: {color: [0.72, 0.73, 0.77], metal: 1, rough: 0.12, gloss: 1, edges: 1},
      metal: {color: [0.8, 0.8, 0.82], metal: 1, rough: 0.1, gloss: 1},
      canopy: {color: [0.95, 0.96, 0.98], metal: 1, rough: 0.07, gloss: 1, canopy: 1},
    },
    black: {
      paint: {color: [0.025, 0.026, 0.03], metal: 0, rough: 0.6, gloss: 0.15, panels: 1},
      cone: {color: [0.04, 0.04, 0.045], metal: 0, rough: 0.4, gloss: 1},
      metal: {color: [0.35, 0.36, 0.38], metal: 1, rough: 0.35, gloss: 1},
      canopy: {color: [0.025, 0.026, 0.03], metal: 0, rough: 0.6, gloss: 0.15, canopy: 1},
    },
  };
  const LOOKS = Object.assign({hot: {color: [1, 1, 1], glow: 1.6}}, FINISHES[FINISH]);

  function build(T, length) {
    const k = length / SPAN_LEN;
    const lights = {keyDir: {value: new T.Vec3(0, 1, 0)}, earthDir: {value: new T.Vec3(0, -1, 0)}, earthCos: {value: 0.97}, sunDir: {value: new T.Vec3(1, 0, 0)},
      heatPos: {value: new T.Vec3()}, heat: {value: 1}, heatReach: {value: 1 / (length * length * 0.05)}, friction: {value: 0}};
    const mats = {};
    for (const [name, L] of Object.entries(LOOKS)) {
      mats[name] = new T.Shader({
        uniforms: Object.assign({color: {value: new T.Vec3(...L.color)}, metal: {value: L.metal || 0}, rough: {value: L.rough || 0.3},
          gloss: {value: L.gloss || 0}, panels: {value: L.panels || 0}, edges: {value: L.edges || 0}, canopy: {value: L.canopy || 0},
          glow: {value: L.glow || 0}, meters: {value: 1 / k}}, lights),
        vertexShader: VERT, fragmentShader: FRAG, side: DOUBLE_SIDE,
      });
    }
    // Depth pass: the jet's surfaces overlap (wings inside engines, cones inside intakes, top and bottom skins),
    // so the costly paint would be worked out several times for the same spot on screen. First every surface
    // only marks how near it is (cheap), then the paint runs once per spot, for the nearest surface only.
    const depthOnly = new T.Shader({uniforms: {meters: {value: 1 / k}}, vertexShader: VERT,
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', colorWrite: false, side: DOUBLE_SIDE});
    const holder = new T.Mesh(new T.Sphere(1, 4, 2), new T.Basic({visible: false}));  // an invisible holder
    holder.name = 'jet';
    for (const p of shapes()) {
      const geo = gridGeo(T, p.rows, k, p.uv), pre = new T.Mesh(geo, depthOnly);
      pre.renderOrder = -1;   // drawn before everything else
      holder.add(pre, new T.Mesh(geo, mats[p.look]));
    }
    const at = (s, x, y) => [x * k, y * k, (MID - s) * k];
    return {
      holder, lights,
      nozzles: [1, -1].map((side) => ({at: at(32.45, NX * side, NY), r: 0.95 * k})),
      // navigation lights: red on the left wingtip, green on the right, a white flasher on each fin
      navLights: [{at: at(27.4, 8.42, -0.38), color: 'red'}, {at: at(27.4, -8.42, -0.38), color: 'green'},
        {at: at(30.2, NX - 0.55, NY + 2.98), color: 'white'}, {at: at(30.2, -NX + 0.55, NY + 2.98), color: 'white'}],
      heatAt: at(33.2, 0, NY),
    };
  }

  window.JetModel = {build};
})();
