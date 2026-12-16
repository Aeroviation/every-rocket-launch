// How the Sun, planets, comet and Earth's night side look.
// planets.js decides WHERE things are; this file decides what they LOOK like.
// T = the Three.js building blocks that planets.js borrows from globe.gl.
// Planet photos and Earth at night: Solar System Scope (CC BY 4.0, based on NASA images).
(function () {
  const ADDITIVE = 2, DOUBLE_SIDE = 2, REPEAT = 1000; // Three.js constants (glowing blend, two-sided, tiling)

  // Load a picture as a texture
  function photo(T, url) {
    const img = new Image();
    const tex = new T.Texture(img); tex.colorSpace = T.colorSpace;
    img.onload = () => { tex.needsUpdate = true; };
    img.src = url;
    return tex;
  }

  // A soft round glow, painted once and reused (for the Sun's corona and the comet)
  function glowTexture(T, inner, outer) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, inner); grad.addColorStop(0.35, outer); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const tex = new T.Texture(c); tex.colorSpace = T.colorSpace; tex.needsUpdate = true;
    return tex;
  }
  // A flat square that always faces the camera, showing a glow
  function glowCard(T, tex, size, opacity) {
    const geo = new T.Geometry();
    const h = size / 2;
    geo.setAttribute('position', new T.Attr(new Float32Array([-h, -h, 0, h, -h, 0, h, h, 0, -h, h, 0]), 3));
    geo.setAttribute('uv', new T.Attr(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new T.Mesh(geo, new T.Basic({map: tex, transparent: true, opacity, blending: ADDITIVE, depthWrite: false}));
    m.userData.facesCamera = true;
    return m;
  }

  // Saturn's rings: a flat disc with a hole, colored by the ring photo from the inside edge out
  function ring(T, inner, outer) {
    const N = 96, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(inner * c, 0, inner * s, outer * c, 0, outer * s);
      uv.push(0, 0.5, 1, 0.5);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    }
    const geo = new T.Geometry();
    geo.setAttribute('position', new T.Attr(new Float32Array(pos), 3));
    geo.setAttribute('uv', new T.Attr(new Float32Array(uv), 2));
    geo.setIndex(idx);
    return new T.Mesh(geo, new T.Basic({map: photo(T, 'img/planets/saturn-ring.png'), transparent: true, side: DOUBLE_SIDE, depthWrite: false}));
  }

  // Pluto has no photo map here, so it is painted: beige with darker patches and the bright "heart"
  function plutoTexture(T) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d'), rnd = d3.randomLcg(42);
    g.fillStyle = '#b89c80'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 60; i++) { g.fillStyle = ['#8a6a50', '#a3846a', '#d2bea6'][i % 3]; g.beginPath(); g.arc(rnd() * 256, rnd() * 128, 2 + rnd() * 12, 0, 6.283); g.fill(); }
    g.fillStyle = '#eee4d6'; g.beginPath(); g.ellipse(150, 70, 20, 16, 0.3, 0, 6.283); g.fill();
    const tex = new T.Texture(c); tex.colorSpace = T.colorSpace; tex.needsUpdate = true;
    return tex;
  }

  // ---------- One body ----------
  // Returns {object: the part that spins, extras: parts that don't spin (glows, rings, tail), animate}.
  // Glows are flat cards; planets.js turns them to face the camera every frame (userData.facesCamera).
  function makeBody(T, key, radius) {
    if (key === 'sun') return makeSun(T, radius);
    if (key === 'small') return makeComet(T, radius);
    const map = key === 'pluto' ? plutoTexture(T) : photo(T, `img/planets/${key}.jpg`);
    const body = new T.Mesh(new T.Sphere(radius, 48, 24), new T.Phong({map, shininess: 3}));
    const extras = [];
    if (key === 'saturn') { const r = ring(T, radius * 1.25, radius * 2.3); r.rotation.x = 0.45; extras.push(r); }
    return {object: body, extras, animate() {}};
  }

  // The Sun: a fiery photo that slowly churns, wrapped in glowing, flickering layers
  function makeSun(T, radius) {
    const map = photo(T, 'img/planets/sun.jpg'); map.wrapS = REPEAT;
    const sun = new T.Mesh(new T.Sphere(radius, 48, 24), new T.Basic({map}));
    const flare = photo(T, 'img/planets/sun.jpg'); flare.wrapS = REPEAT;
    const outer = new T.Mesh(new T.Sphere(radius * 1.04, 48, 24), new T.Basic({map: flare, transparent: true, opacity: 0.45, blending: ADDITIVE, depthWrite: false}));
    sun.add(outer);
    const glow = glowTexture(T, 'rgba(255,240,200,1)', 'rgba(255,140,30,0.55)');
    const corona = [glowCard(T, glow, radius * 4.2, 0.9), glowCard(T, glow, radius * 7, 0.35)];
    return {
      object: sun, extras: corona,
      animate(now) {
        map.offset.x = (now / 90000) % 1;           // the surface slowly flows
        flare.offset.x = -(now / 60000) % 1;        // a second layer flows the other way
        const f = 1 + 0.04 * Math.sin(now / 230) + 0.03 * Math.sin(now / 97); // flicker
        corona[0].scale.setScalar(f); corona[1].scale.setScalar(2 - f);
      },
    };
  }

  // A comet: a dark rocky nucleus, a glowing head and a long tail that always points away from the Sun
  function makeComet(T, radius) {
    const nucleus = new T.Mesh(new T.Sphere(radius * 0.55, 24, 12), new T.Phong({map: photo(T, 'img/planets/moon.jpg'), color: 0x8a8070, shininess: 1}));
    nucleus.scale.set(1.3, 0.8, 0.9);
    const head = glowCard(T, glowTexture(T, 'rgba(230,250,255,1)', 'rgba(120,200,255,0.5)'), radius * 4, 0.95);
    const extras = [head];
    // Tail: many glowing puffs in a line, bigger and fainter as they go
    const ion = glowTexture(T, 'rgba(170,220,255,1)', 'rgba(80,150,255,0.4)');
    const dust = glowTexture(T, 'rgba(255,245,220,1)', 'rgba(255,200,140,0.35)');
    const tail = [];
    for (let i = 1; i <= 26; i++) {
      const t = i / 26;
      tail.push({t, kind: 'ion', m: glowCard(T, ion, radius * (1.6 + 4 * t), 0.75 * (1 - t))});
      tail.push({t, kind: 'dust', m: glowCard(T, dust, radius * (1.8 + 5 * t), 0.55 * (1 - t))});
    }
    tail.forEach((p) => extras.push(p.m));
    return {
      object: nucleus, extras,
      // away = direction from the Sun to the comet; side = a direction across it, for the dust tail's bend
      animate(now, away, side) {
        const len = radius * 16;
        for (const p of tail) {
          const bend = p.kind === 'dust' ? Math.pow(p.t, 2) * radius * 5 : 0; // the dust tail curves a little
          const wob = 1 + 0.05 * Math.sin(now / 300 + p.t * 9);
          p.m.position.set(away.x * len * p.t + side.x * bend, away.y * len * p.t + side.y * bend, away.z * len * p.t + side.z * bend);
          p.m.scale.setScalar(wob);
        }
      },
    };
  }

  // ---------- Earth: day side lit by the Sun, night side shows city lights ----------
  // Also: sunlight glints off the oceans, and a layer of clouds drifts slowly above the ground.
  function earthDayNight(T, globeMesh, radius, sharpness) {
    if (!T.Shader) return null;
    const sunDir = new T.Vec3(1, 0, 0);
    // full-size (4096 px) day and night pictures, kept sharp when seen at a slant
    const dayMap = globeMesh.material.map, nightMap = photo(T, 'img/earth-night.jpg');
    dayMap.anisotropy = nightMap.anisotropy = sharpness;
    if (dayMap.image && dayMap.image.complete !== false) dayMap.needsUpdate = true;
    const uniforms = {
      dayMap: {value: dayMap},
      nightMap: {value: nightMap},
      waterMap: {value: photo(T, 'img/earth-water.png')},
      sunDir: {value: sunDir},
      time: {value: 0},
    };
    const vertexShader = `
      varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld;
      void main() {
        vUv = uv;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`;
    const mat = new T.Shader({
      uniforms, vertexShader,
      fragmentShader: `
        uniform sampler2D dayMap; uniform sampler2D nightMap; uniform sampler2D waterMap; uniform vec3 sunDir; uniform float time;
        varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld;
        void main() {
          vec3 n = normalize(vNormal);
          float light = dot(n, sunDir);
          float day = smoothstep(-0.22, 0.25, light);                      // soft, wide line between day and night
          vec3 dayTex = texture2D(dayMap, vUv).rgb;
          vec3 dayColor = dayTex * (0.35 + 0.85 * max(light, 0.0));
          // sunlight glinting off the sea
          float water = texture2D(waterMap, vUv).r;
          vec3 toCam = normalize(cameraPosition - vWorld);
          float glint = pow(max(dot(reflect(-sunDir, n), toCam), 0.0), 30.0) * water * max(light, 0.0);
          dayColor += vec3(1.0, 0.95, 0.85) * glint * 0.6;
          // City lights: the sharp picture plus a soft glow (a blurrier copy the graphics card already keeps)
          vec3 lights = max(texture2D(nightMap, vUv).rgb - 0.02, 0.0);    // drop the dark-blue base so the night stays dark
          vec3 glow = max(texture2D(nightMap, vUv, 2.5).rgb - 0.02, 0.0);
          // Twinkle, like lights seen through moving air: every tiny spot gets its own random rhythm
          vec2 cell = floor(vUv * vec2(4096.0, 2048.0));
          float seed = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          float seed2 = fract(seed * 91.17 + 0.31);
          float wave = sin(time * (2.0 + seed * 5.0) + seed * 6.283) * 0.6 + sin(time * (7.0 + seed2 * 9.0) + seed2 * 6.283) * 0.4;
          float flicker = 0.8 + 0.3 * wave;                                   // between about 0.5 and 1.1
          float sparkle = step(0.985, fract(seed2 * 7.0 + time * 0.07)) * 0.8; // now and then a spot flashes brighter
          flicker += sparkle;
          float glowPulse = 0.9 + 0.1 * sin(time * 1.3 + vUv.x * 40.0);       // the city glow breathes slowly
          vec3 nightColor = (pow(lights, vec3(0.8)) * 3.0 * flicker + glow * 1.6 * glowPulse) * vec3(1.0, 0.82, 0.55) + dayTex * 0.012;
          vec3 color = mix(nightColor, dayColor, day);
          // Blue haze of the air, like Google Earth: a light veil everywhere, thicker toward the edge
          float edge = 1.0 - max(dot(n, toCam), 0.0);
          float haze = 0.04 + 0.75 * pow(edge, 2.6);     // little haze straight below, more toward the rim
          vec3 sky = vec3(0.32, 0.55, 1.0) * (0.15 + 0.85 * day);
          color = mix(color, sky, haze * (0.25 + 0.75 * day));
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    // Clouds: a see-through shell just above the ground, bright by day, almost invisible at night
    const cloudMat = new T.Shader({
      uniforms: {cloudMap: {value: photo(T, 'img/earth-clouds.jpg')}, sunDir: {value: sunDir}},
      vertexShader, transparent: true, depthWrite: false,
      fragmentShader: `
        uniform sampler2D cloudMap; uniform vec3 sunDir;
        varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld;
        void main() {
          float c = texture2D(cloudMap, vUv).r;
          float light = smoothstep(-0.15, 0.3, dot(normalize(vNormal), sunDir));
          float a = min(pow(c, 0.75) * 1.15, 1.0);                           // soft, wispy clouds
          gl_FragColor = vec4(vec3(1.0, 1.0, 1.0) * (0.2 + 0.85 * light), a * (0.06 + 0.9 * light));
          #include <colorspace_fragment>
        }`,
    });
    const clouds = new T.Mesh(new T.Sphere(radius * 1.007, 96, 48), cloudMat);
    return {
      material: mat, clouds,
      setSun(dir) { sunDir.copy(dir).normalize(); },
      animate(dt) { clouds.rotation.y += dt * 0.0000025; uniforms.time.value += dt / 1000; },   // clouds drift, lights flicker
    };
  }

  window.PlanetLooks = {makeBody, earthDayNight, glowTexture, glowCard}; // the intro reuses the glows
})();
