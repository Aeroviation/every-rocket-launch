// Planets around Earth (not to scale) and dotted paths for missions sent to them.
// globe.gl bundles its own copy of Three.js (the 3D engine) but doesn't share it,
// so we borrow the building blocks we need from objects already in its scene.
(function () {
  const world = App.globe, el = document.getElementById('globe');
  const R = world.getGlobeRadius();

  // Where each place sits on screen around Earth, as if Earth were a clock face:
  // x = right, y = up, in Earth radii from Earth's center; size = in Earth radii (not to scale!).
  // Kept clear of the side panel (right), the year (top left) and the timeline (bottom). The planets sit about
  // a third further out than at first and the normal view is a little farther back (for more room
  // around Earth); the Moon stays close.
  const LAYOUT = {
    sun: {x: -2.5, y: 0.0, size: 0.16, label: 'Sun & deep space'},
    mercury: {x: -1.7, y: 0.95, size: 0.05, label: 'Mercury'},
    venus: {x: -2.2, y: -0.6, size: 0.085, label: 'Venus'},
    moon: {x: 1.2, y: 0.95, size: 0.07, label: 'Moon'},
    mars: {x: 1.3, y: 1.55, size: 0.075, label: 'Mars'},
    small: {x: -0.5, y: 1.6, size: 0.04, label: 'Asteroids & comets'},
    jupiter: {x: -3.1, y: -0.95, size: 0.15, label: 'Jupiter'},
    saturn: {x: 1.55, y: -0.95, size: 0.11, label: 'Saturn'},
    uranus: {x: -1.3, y: 1.65, size: 0.075, label: 'Uranus'},
    neptune: {x: -1.9, y: -1.1, size: 0.075, label: 'Neptune'},
    pluto: {x: -0.85, y: -1.2, size: 0.035, label: 'Pluto'},
  };

  // How long each one takes to spin once, in Earth days (minus = spins backwards).
  // Earth's own spin is the slow turn of the view, so these keep the real speeds compared to Earth.
  const SPIN_DAYS = {moon: 27.3, mercury: 58.6, venus: -243, mars: 1.03, sun: 25.4, small: 0.3,
    jupiter: 0.41, saturn: 0.44, uranus: -0.72, neptune: 0.67, pluto: -6.4};

  // How long each one takes to go once around (in days; the Sun's is Earth's year).
  // Real gaps are huge (the Moon 27 days, Pluto 248 years), so on screen they are squeezed:
  // the Moon goes around in about a minute, Pluto in about an hour, the rest in between.
  const ORBIT_DAYS = {moon: 27.3, mercury: 88, venus: 225, sun: 365, mars: 687, small: 2000,
    jupiter: 4333, saturn: 10759, uranus: 30687, neptune: 60190, pluto: 90560};
  // The Sun's trip around Earth is the day/night cycle on Earth, so it gets its own faster pace
  const DAY_NIGHT_MS = 40000;
  const orbitMs = (k) => (k === 'sun' ? DAY_NIGHT_MS : 60000 * Math.sqrt(ORBIT_DAYS[k] / 27.3));

  const controls = world.controls();
  // Starting spots are laid out on screen as seen from where the camera starts
  const cam0 = world.camera().position, d0 = Math.hypot(cam0.x, cam0.y, cam0.z);
  const back = {x: cam0.x / d0, y: cam0.y / d0, z: cam0.z / d0};                       // toward the camera
  const right = (() => { const x = back.z, z = -back.x, n = Math.hypot(x, z); return {x: x / n, y: 0, z: z / n}; })();
  const up = {x: back.y * right.z - back.z * right.y, y: back.z * right.x - back.x * right.z, z: back.x * right.y - back.y * right.x};
  // A point on that screen plane, carried around Earth's axis by the planet's orbit angle
  function spot(x, y, angle) {
    const px = R * (x * right.x + y * up.x), py = R * (x * right.y + y * up.y), pz = R * (x * right.z + y * up.z);
    const c = Math.cos(angle), s = Math.sin(angle);
    return {x: px * c + pz * s, y: py, z: -px * s + pz * c};
  }
  const where = (L) => spot(L.x, L.y, L.orbit || 0);

  // ---------- Borrow Three.js classes from globe.gl's scene ----------
  function borrow() {
    const T = {};
    world.scene().traverse((o) => {
      if (o.type === 'Mesh' && o.material && o.material.type === 'MeshPhongMaterial' && o.material.map) {
        T.Mesh = o.constructor; T.Sphere = o.geometry.constructor; T.Phong = o.material.constructor;
        T.Texture = o.material.map.constructor; T.colorSpace = o.material.map.colorSpace;
        T.globeMesh = o; T.Vec3 = o.position.constructor;
      }
      if (o.material && o.material.type === 'ShaderMaterial') T.Shader = o.material.constructor; // from the atmosphere glow
      if (o.type === 'Mesh' && o.material && o.material.type === 'MeshBasicMaterial') T.Basic = o.material.constructor;
      if (o.type === 'LineSegments' && !T.Lines) {
        T.Lines = o.constructor; T.LineMat = o.material.constructor;
        T.Geometry = Object.getPrototypeOf(o.geometry.constructor.prototype).constructor;
        T.Attr = o.geometry.attributes.position.constructor;
      }
    });
    return ['Mesh', 'Sphere', 'Phong', 'Texture', 'Basic', 'Lines', 'Geometry', 'Attr'].every((k) => T[k]) ? T : null;
  }

  let T, holder, earth, planets = {}, paths = [];
  const pins = {};   // planet key -> orbit angle to hold it at (instead of moving along its orbit); used by the tour
  // When two name tags would overlap, the one earlier here shows (places with more missions first)
  const TAG_ORDER = ['moon', 'mars', 'venus', 'sun', 'small', 'jupiter', 'saturn', 'mercury', 'uranus', 'neptune', 'pluto'];
  function build() {
    T = borrow();
    if (!T) return setTimeout(build, 300); // wait until the globe has finished loading
    holder = world.scene(); // planets and paths are added straight to the 3D scene
    for (const p of App.PLACES) {
      const L = LAYOUT[p.key];
      const pos = where(L);
      // anchor = an invisible point that holds the planet in place; the planet spins inside it,
      // while glows, rings and the comet's tail stay upright
      const anchor = new T.Mesh(new T.Sphere(1, 4, 2), new T.Basic({visible: false}));
      anchor.position.set(pos.x, pos.y, pos.z);
      const look = PlanetLooks.makeBody(T, p.key, R * L.size);
      anchor.add(look.object);
      (look.extras || []).forEach((x) => anchor.add(x));
      holder.add(anchor);
      planets[p.key] = {group: anchor, look, pos, L};
    }
    // Earth's day and night sides
    const renderer = world.renderer();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // crisp on Retina screens
    earth = PlanetLooks.earthDayNight(T, T.globeMesh, R, renderer.capabilities.getMaxAnisotropy());
    if (earth) { world.globeMaterial(earth.material); holder.add(earth.clouds); }
    // Clickable name tags: plain buttons in a layer over the 3D view, moved to sit just above
    // their planet every frame (see placeTags)
    const layer = document.createElement('div'); layer.className = 'planet-tags';
    el.parentNode.insertBefore(layer, el.nextSibling);
    for (const p of App.PLACES) {
      const b = document.createElement('button'); b.className = 'planet-tag';
      const n = document.createElement('b'); n.textContent = LAYOUT[p.key].label;
      const c = document.createElement('span'); c.className = 'planet-count'; c.dataset.key = p.key;
      b.append(n, c);
      b.addEventListener('click', (e) => { e.stopPropagation(); selectPlace(p.key); });
      layer.appendChild(b);
      planets[p.key].tag = b;
    }
    update();
    requestAnimationFrame(animate);
    // Shared with the opening animation (intro.js), which flies a jet through this scene
    App.space = {T, R, planets, where, orbitMs, pins};
    App.emit('space-ready');
  }

  function selectPlace(key) {
    const p = App.PLACES.find((x) => x.key === key);
    App.set({selected: {type: 'place', key, name: p.name, note: p.note || ''}});
  }
  App.selectPlace = selectPlace;

  // ---------- Camera lock: pick a planet and the camera flies to it and stays with it ----------
  // While a planet is picked, the camera keeps it in the middle of the view as it moves along its orbit
  // (you can still drag to look around it and scroll to zoom). Picking another planet flies straight over
  // to it. Clicking empty space (or "World" in the panel) flies back to the normal, slowly turning view of Earth.
  const FLY_MS = App.reduceMotion ? 0 : 1100;
  const CLOSE = {sun: 8, saturn: 12, small: 10};   // how far the camera sits from the planet, in planet sizes (others: 7)
  let lock = null;   // {key, ...} while flying to or following a planet; {home: true, ...} while flying back
  let saved = null;  // the normal zoom limits, put back when we let go
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const V = (p) => new T.Vec3(p.x, p.y, p.z);
  // Never fly through Earth: points on the way are kept a little outside it
  const outsideEarth = (p, k = 1.25) => { const d = p.length(), min = R * k; return d < min ? p.multiplyScalar(min / Math.max(d, 1e-6)) : p; };
  function lockOn(key) {
    const cam = world.camera(), at = V(planets[key].pos), far = R * planets[key].L.size * (CLOSE[key] || 7);
    // Arrive from the side we're looking from (or from outside, if that would put the camera inside Earth)
    const offset = cam.position.clone().sub(at).normalize().multiplyScalar(far);
    if (at.clone().add(offset).length() < R * 1.3) offset.copy(at).normalize().multiplyScalar(far);
    if (!saved) saved = {min: controls.minDistance, max: controls.maxDistance, toCursor: controls.zoomToCursor};
    controls.zoomToCursor = false;   // zoom straight toward the planet, not toward the mouse
    lock = {key, start: performance.now(), fromPos: cam.position.clone(), fromTarget: controls.target.clone(), offset};
    controls.autoRotate = false; controls.enabled = false;   // hands off while flying
    controls.minDistance = R * planets[key].L.size * 1.8; controls.maxDistance = R * 6;
  }
  function letGo(fly) {
    if (!lock) return;
    const cam = world.camera();
    if (fly) {   // back to the normal view, at the usual distance, from the side we're looking from now
      lock = {home: true, start: performance.now(), fromPos: cam.position.clone(), fromTarget: controls.target.clone(),
        toPos: cam.position.clone().normalize().multiplyScalar(d0)};
      controls.enabled = false;
      return;
    }
    lock = null; controls.enabled = true;   // something else takes over the camera (a country, the intro)
    if (saved) { controls.minDistance = saved.min; controls.maxDistance = saved.max; controls.zoomToCursor = saved.toCursor; saved = null; }
  }
  App.cameraLocked = () => !!lock;
  App.releaseCamera = () => letGo(false);   // stop following a planet at once, without flying home (the tour takes over)
  // globe.gl points the controls back at Earth's center every time you drag or scroll. While a planet is picked
  // that made scrolling jump back to Earth and glitch, so the "point at Earth" step is ignored then.
  function pinTarget() {
    const t = controls.target;   // (globe.gl sometimes swaps in a new target, so check every frame)
    if (t.pinned) return;
    const own = t.setScalar;
    t.setScalar = function (v) { return lock && !lock.home ? this : own.call(this, v); };
    t.pinned = true;
  }
  // Every frame: fly toward the planet (or home), then follow the planet as it moves
  function followLock(now) {
    if (!lock) return;
    pinTarget();
    const cam = world.camera(), k = FLY_MS ? Math.min(1, Math.max(0, now - lock.start) / FLY_MS) : 1, e = ease(k);
    const goal = lock.home ? new T.Vec3(0, 0, 0) : V(planets[lock.key].pos);
    const camGoal = lock.home ? lock.toPos : goal.clone().add(lock.offset);
    if (k < 1) {
      cam.position.copy(outsideEarth(lock.fromPos.clone().lerp(camGoal, e)));
      controls.target.copy(lock.fromTarget.clone().lerp(goal, e));
      cam.lookAt(controls.target);
    } else if (lock.home) {
      cam.position.copy(camGoal); controls.target.set(0, 0, 0); cam.lookAt(controls.target);
      letGo(false);
      if (!App.selected && !App.reduceMotion) controls.autoRotate = true;   // back to the slow spin
    } else {
      if (!lock.last) {   // just arrived: hand the controls back (drag to look around the planet, scroll to zoom)
        cam.position.copy(camGoal); controls.target.copy(goal); controls.enabled = true;
        lock.last = goal.clone();
      }
      controls.zoomSpeed = 1.5;   // globe.gl sets a slow zoom meant for Earth; near a small planet each scroll should do more
      cam.position.add(goal.clone().sub(lock.last));   // move along with the planet
      outsideEarth(cam.position, 1.12);                // (zooming out on the Earth side stops at Earth's surface)
      controls.target.copy(goal); lock.last.copy(goal);
    }
  }

  // Scrolling sideways (two fingers left/right on a trackpad) circles the camera around what it looks at:
  // the picked planet, or Earth. Scrolling up/down still zooms.
  el.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || !T || document.body.classList.contains('intro-playing') || (lock && !lock.last)) return;
    e.preventDefault(); e.stopPropagation();   // (so the zoom doesn't also react)
    const cam = world.camera(), c = controls.target, a = -e.deltaX * 0.004, cs = Math.cos(a), sn = Math.sin(a);
    const x = cam.position.x - c.x, z = cam.position.z - c.z;
    cam.position.x = c.x + x * cs - z * sn; cam.position.z = c.z + x * sn + z * cs;
    outsideEarth(cam.position, 1.12);
    cam.lookAt(c);
    controls.autoRotate = false;
    if (!lock && App.resumeSpin) App.resumeSpin();   // Earth starts spinning again a few seconds later
  }, {capture: true, passive: false});

  // Click a planet itself (not only its name tag) to pick it; click empty space to let go
  let down = null;
  el.addEventListener('pointerdown', (e) => { down = {x: e.clientX, y: e.clientY, t: performance.now()}; });
  el.addEventListener('pointerup', (e) => {
    const click = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 600;
    down = null;
    if (!click || !T || document.body.classList.contains('intro-playing')) return;
    const cam = world.camera(), box = el.getBoundingClientRect();
    const ray = new T.Vec3((e.clientX - box.left) / box.width * 2 - 1, -(e.clientY - box.top) / box.height * 2 + 1, 0.5)
      .unproject(cam).sub(cam.position).normalize();
    // How far along the ray it passes through a ball (null = it misses)
    const hit = (c, r) => {
      const oc = cam.position.clone().sub(c), b = oc.dot(ray), q = oc.lengthSq() - r * r, disc = b * b - q;
      return disc < 0 || -b + Math.sqrt(disc) < 0 ? null : -b - Math.sqrt(disc);
    };
    let best = null;
    for (const k in planets) {   // a little bigger than the planet, so small ones are easy to hit
      const d = hit(V(planets[k].pos), R * planets[k].L.size * 1.6);
      if (d !== null && (!best || d < best.d)) best = {k, d};
    }
    const earth = hit(new T.Vec3(0, 0, 0), R * 1.02);
    if (best && (earth === null || best.d < earth)) selectPlace(best.k);
    else if (earth === null && App.selected && el.style.cursor !== 'pointer') App.set({selected: null});   // empty space (not a launch path: those open their card)
  });

  // ---------- Dotted mission paths from the launch site to the planet ----------
  const surface = (lat, lng) => world.getCoords(lat, lng, 0.005);
  function curvePoints(a, b, n) {
    // A curve that bows outward from Earth so it doesn't cut through it
    const mid = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2};
    const len = Math.hypot(mid.x, mid.y, mid.z) || 1, lift = R * 0.9;
    const c = {x: mid.x / len * (len + lift), y: mid.y / len * (len + lift), z: mid.z / len * (len + lift)};
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      pts.push({x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y, z: u * u * a.z + 2 * u * t * c.z + t * t * b.z});
    }
    return pts;
  }
  // From the launch site to the first planet, then on to each next planet the trip visited
  function pathPoints(l, stops) {
    let pts = curvePoints(surface(l.site.lat, l.site.lon), stops[0].pos, 120);
    for (let i = 1; i < stops.length; i++) pts = pts.concat(curvePoints(stops[i - 1].pos, stops[i].pos, 60).slice(1));
    return pts;
  }
  // every other segment = dotted
  function fillDots(arr, pts, end) {
    let j = 0;
    for (let i = 0; i + 1 <= end; i += 2) { const p = pts[i], q = pts[i + 1]; arr[j++] = p.x; arr[j++] = p.y; arr[j++] = p.z; arr[j++] = q.x; arr[j++] = q.y; arr[j++] = q.z; }
  }
  function makePath(l) {
    const stops = l.stops.map((k) => planets[k]).filter(Boolean); if (!stops.length) return null;
    const pts = pathPoints(l, stops);
    const end = l.ok ? pts.length - 1 : 18; // failed launches stop soon after leaving Earth
    const arr = new Float32Array(Math.ceil(end / 2) * 6); fillDots(arr, pts, end);
    const geo = new T.Geometry(); geo.setAttribute('position', new T.Attr(arr, 3));
    const dim = App.selected && !App.matches(l);
    const color = !l.ok ? 0xff4d4f : parseInt(App.colorOf(l).slice(1), 16);
    const line = new T.Lines(geo, new T.LineMat({color: dim ? 0x555a66 : color, transparent: true, opacity: dim ? 0.25 : 0.9}));
    const head = new T.Mesh(new T.Sphere(0.9, 10, 6), new T.Basic({color: 0xffffff}));
    holder.add(line); holder.add(head);
    return {l, stops, line, head, pts, end, dim, start: performance.now() + Math.random() * 600};
  }
  function clearPaths() {
    for (const p of paths) { holder.remove(p.line); holder.remove(p.head); p.line.geometry.dispose(); p.line.material.dispose(); p.head.geometry.dispose(); p.head.material.dispose(); }
    paths = [];
  }

  let shown = [];
  App.on('visible', (visible) => { shown = visible.filter((l) => l.dest); if (T) drawPaths(); });
  function drawPaths() { clearPaths(); paths = shown.map(makePath).filter(Boolean); }

  // Put each name tag on screen just above its planet; hide it while the planet is behind Earth
  function placeTags() {
    const cam = world.camera(), w = el.clientWidth, h = el.clientHeight;
    const camDist = cam.position.length();
    const earthScreen = new T.Vec3(0, 0, 0).project(cam);
    const edge = new T.Vec3(0, R, 0).applyQuaternion(cam.quaternion).project(cam); // a point on Earth's outline
    const earthR = Math.hypot((edge.x - earthScreen.x) * w / 2, (edge.y - earthScreen.y) * h / 2);
    for (const k in planets) {
      const P = planets[k], L = P.L;
      const c = new T.Vec3(P.pos.x, P.pos.y, P.pos.z);
      const top = c.clone().add(new T.Vec3(0, R * L.size * 1.15, 0).applyQuaternion(cam.quaternion)).project(cam);
      const mid = c.clone().project(cam);
      const [tagW, tagH] = tagSize.get(P.tag) || [0, 24];
      let sy = (1 - top.y) / 2 * h;
      if (sy - tagH < 4) sy = (1 - mid.y) * h - sy + tagH;   // too close to the top edge: the tag goes under the planet instead
      const sx = Math.min(Math.max((top.x + 1) / 2 * w, tagW / 2 + 4), w - tagW / 2 - 4);   // and never sticks out at the sides
      const behind = c.distanceTo(cam.position) > camDist &&
        Math.hypot((mid.x - earthScreen.x) * w / 2, (mid.y - earthScreen.y) * h / 2) < earthR;
      P.tag.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
      P.hide = behind || mid.z > 1 || Math.abs(mid.x) > 1 || underBox(P.tag, sx, sy);
      P.tagAt = [sx, sy];
    }
    // Two tags on top of each other can't be read, so the second one waits until they drift apart.
    // The picked planet's tag always shows; after that, places with more missions go first.
    const sel = App.selected && App.selected.type === 'place' ? App.selected.key : null;
    const shown = [];
    for (const k of TAG_ORDER.filter((x) => planets[x]).sort((a, b) => (b === sel) - (a === sel))) {
      const P = planets[k];
      if (!P.hide) {
        const [w, h] = tagSize.get(P.tag) || [90, 34], [sx, sy] = P.tagAt;
        const box = [sx - w / 2, sy - h, sx + w / 2, sy];
        if (shown.some((o) => box[0] < o[2] + 2 && box[2] > o[0] - 2 && box[1] < o[3] + 2 && box[3] > o[1] - 2)) P.hide = true;
        else shown.push(box);
      }
      if (P.tag.hidden !== P.hide) P.tag.hidden = P.hide;   // only touch the page when it changes
    }
  }
  // A name tag that would sit under the side panel, the timeline, the year or the top bar is hidden
  // (the boxes are see-through, so tags behind them showed as a muddle). Their outlines are re-read now and then.
  let boxes = [], boxesAge = 99;
  const tagSize = new Map();
  const BOX_IDS = ['panel', 'timelineBox', 'readout'];
  function underBox(tag, sx, sy) {
    if (++boxesAge > 30) {
      boxesAge = 0;
      boxes = BOX_IDS.map((id) => document.getElementById(id)).filter((b) => b && !b.classList.contains('is-closed'))
        .flatMap((b) => (b.id === 'readout' ? [...b.querySelectorAll('.year-row > *, .chapter, .next')] : [b]))   // the year, its button and the chapter text, not the empty space beside them
        .map((b) => b.getBoundingClientRect());
      document.querySelectorAll('.nav-right, .brand, .search').forEach((n) => boxes.push(n.getBoundingClientRect()));
    }
    let size = tagSize.get(tag);
    if ((!size || boxesAge === 0) && tag.offsetWidth) tagSize.set(tag, size = [tag.offsetWidth, tag.offsetHeight]);   // measured now and then, not every frame
    const [w, h] = size || [90, 34];
    const l = sx - w / 2, r = sx + w / 2, t = sy - h, b = sy;
    return boxes.some((x) => x.width && l < x.right + 4 && r > x.left - 4 && t < x.bottom + 4 && b > x.top - 4);
  }

  // A bright dot travels along each path, again and again
  let lastFrame = performance.now();
  const EARTH_DAY_MS = 60 / controls.autoRotateSpeed * 1000; // time for one full turn of the view = one Earth day here
  function animate(now) {
    const dt = now - lastFrame; lastFrame = now;
    // Each planet moves along its orbit around Earth; its name tag and mission paths follow
    for (const k in planets) {
      const P = planets[k];
      if (k in pins) P.L.orbit = pins[k];   // held in place (the tour does this)
      else if (!App.reduceMotion) P.L.orbit = (P.L.orbit || 0) + 2 * Math.PI * dt / orbitMs(k);
      else continue;
      P.pos = where(P.L); P.group.position.set(P.pos.x, P.pos.y, P.pos.z);
    }
    if (!App.reduceMotion) {
      for (const p of paths) {
        p.pts = pathPoints(p.l, p.stops);
        fillDots(p.line.geometry.attributes.position.array, p.pts, p.end);
        p.line.geometry.attributes.position.needsUpdate = true;
      }
    }
    // Each planet spins on its own axis at its own speed (relative to Earth's day)
    if (!App.reduceMotion) for (const k in planets) planets[k].spin = (planets[k].spin || 0) + (2 * Math.PI * dt / EARTH_DAY_MS) / SPIN_DAYS[k];
    for (const k in planets) planets[k].look.object.rotation.y = planets[k].spin || 0;
    followLock(now);   // a picked planet: the camera flies to it and moves along with it
    // Glows face the camera; the Sun lights Earth; the comet's tail points away from the Sun
    const cam = world.camera(), sun = planets.sun, comet = planets.small;
    holder.traverse((o) => { if (o.userData.facesCamera) o.quaternion.copy(cam.quaternion); });
    placeTags();
    if (sun && earth) { earth.setSun(sun.pos); if (!App.reduceMotion) earth.animate(dt); }
    for (const k in planets) {
      const P = planets[k];
      if (P === comet && sun) {
        const away = new T.Vec3(P.pos.x - sun.pos.x, P.pos.y - sun.pos.y, P.pos.z - sun.pos.z).normalize();
        const side = new T.Vec3(0, 1, 0).cross(away).normalize();
        P.look.animate(now, away, side);
      } else P.look.animate(now);
    }
    for (const p of paths) {
      const t = ((now - p.start) % 3000) / 3000;
      const i = Math.max(0, Math.min(p.end, Math.floor(t * p.end)));
      const q = p.pts[i]; p.head.position.set(q.x, q.y, q.z);
      p.head.visible = !App.reduceMotion && !p.dim && now > p.start;
    }
    requestAnimationFrame(animate);
  }

  // Name tags show missions so far, and how many launched in the current year
  function update(patch) {
    const y = App.year();
    document.querySelectorAll('.planet-count').forEach((c) => {
      let n = 0, now = 0;
      for (const l of App.launches) if (l.stops.includes(c.dataset.key) && l.year <= y) { n++; if (l.year === y) now++; }
      // Lines on the globe show only this year's launches, so say both numbers
      c.textContent = n ? `${n} ${n === 1 ? 'mission' : 'missions'} so far · ${now} in ${y}` : 'no missions yet';
    });
    document.querySelectorAll('.planet-tag').forEach((b) => b.classList.toggle('is-on', !!App.selected && App.selected.type === 'place' && b.querySelector('.planet-count').dataset.key === App.selected.key));
    if (patch && 'selected' in patch) {
      if (T) drawPaths();
      if (App.selected && App.selected.type === 'place') { if (T) lockOn(App.selected.key); }
      else letGo(!App.selected && !document.body.classList.contains('intro-playing'));
    }
  }
  let lastYear = -1;
  App.on('change', update);
  App.on('tick', () => { if (App.year() !== lastYear) { lastYear = App.year(); update(); } });
  build();
})();
