// The 3D globe: Earth, country borders, launch sites and dotted launch paths.
(function () {
  const el = document.getElementById('globe');
  const countries = topojson.feature(window.COUNTRIES_TOPO, window.COUNTRIES_TOPO.objects.countries).features;
  // Which country each launch site is in (sea and air launches have none)
  App.sites.forEach((s) => { const f = countries.find((c) => d3.geoContains(c, [s.lon, s.lat])); s.iso = f ? f.id : null; });
  App.launches.forEach((l) => { l.siteIso = l.site.iso; });
  // Countries you can click: ones that launched rockets, or host a launch site
  const spaceCountries = new Set(App.launches.flatMap((l) => [l.iso, l.siteIso]).filter(Boolean));
  // The countries you can click, by name (share links use the names)
  App.countryList = countries.filter((f) => spaceCountries.has(f.id)).map((f) => ({iso: f.id, name: App.countryName(f.id, f.properties.name)}));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  // ---------- Where each launch path ends ----------
  // We know the launch site and the orbit, so we draw a curve leaving the site
  // in roughly the direction the rocket flew. It is an illustration, not a real track.
  const SOUTHBOUND = new Set(['Vandenberg', 'Taiyuan', 'Jiuquan', 'Sriharikota', 'Mahia', 'Kodiak', 'Wenchang', 'Yellow Sea launches']);
  const rad = Math.PI / 180;
  function pathEnd(l) {
    const lat = l.site.lat, lon = l.site.lon, o = l.orbit;
    let inc = l.inc;
    if (inc == null) inc = /GTO|GEO|STO|MTO/.test(o) ? Math.abs(lat) : o === 'SSO' ? 98 : /ISS|LSS/.test(o) ? 51.6 : o === 'MOL' ? 63 : Math.abs(lat) + 2;
    const ratio = Math.cos(inc * rad) / Math.cos(lat * rad);
    let bearing = Math.abs(ratio) > 1 ? 90 : Math.asin(ratio) / rad;          // degrees from north
    if (inc >= 80 && inc <= 110 && SOUTHBOUND.has(l.site.name)) bearing = 180 - bearing; // polar launches heading south
    if (bearing < 0) bearing += 360;
    const dist = !l.ok ? 7 : o === 'DSO' ? 85 : /HEO|EEO|MOL/.test(o) ? 70 : /GTO|GEO|STO/.test(o) ? 62 : /MEO|MTO/.test(o) ? 52 : 36;
    const d = dist * rad, th = bearing * rad, p1 = lat * rad, l1 = lon * rad;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(th));
    const l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return {lat: p2 / rad, lng: ((l2 / rad + 540) % 360) - 180,
      alt: !l.ok ? 0.04 : o === 'DSO' ? 0.55 : /GTO|GEO|STO|HEO|EEO|MOL/.test(o) ? 0.3 : 0.14};
  }
  App.launches.forEach((l) => Object.assign(l, {end: pathEnd(l)}));

  // ---------- Build the globe ----------
  let hovered = null;
  const world = new Globe(el)
    .backgroundColor('rgba(0,0,0,0)')
    .globeImageUrl('img/earth-day.jpg')
    .bumpImageUrl('img/earth-topology.png')
    .showAtmosphere(true).atmosphereColor('#6fa8ff').atmosphereAltitude(0.2)
    // Countries
    .polygonsData(countries)
    .polygonAltitude((f) => (App.selected && App.selected.iso === f.id ? 0.012 : 0.004))
    .polygonCapColor((f) => App.selected && App.selected.type === 'country' && App.selected.iso === f.id ? 'rgba(51,140,237,0.32)'
      : f === hovered ? 'rgba(255,255,255,0.12)' : spaceCountries.has(f.id) ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0)')
    .polygonSideColor(() => 'rgba(0,0,0,0)')
    .polygonStrokeColor((f) => (App.selected && App.selected.iso === f.id ? 'rgba(160,200,255,0.9)' : 'rgba(255,255,255,0.12)'))  // faint borders keep the natural look
    .polygonsTransitionDuration(300)
    .polygonLabel((f) => `<div class="globe-tip"><b>${esc(App.countryName(f.id, f.properties.name))}</b><br><span>${spaceCountries.has(f.id) ? 'Click to see its launches' : 'No orbital launches'}</span></div>`)
    .onPolygonHover((f) => { hovered = f; world.polygonCapColor(world.polygonCapColor()); el.style.cursor = f ? 'pointer' : ''; })
    .onPolygonClick((f) => selectCountry(f))
    // Launch sites
    .pointLat((s) => s.lat).pointLng((s) => s.lon)
    .pointColor(() => '#d8e8ff').pointAltitude(0.006)
    .pointRadius((s) => 0.18 + Math.sqrt(s.soFar) / 55)
    .pointLabel((s) => `<div class="globe-tip"><b>${esc(s.name)}</b><br>${d3.format(',')(s.soFar)} <span>launches up to ${App.year()} · click to see them</span></div>`)
    .onPointClick((s) => App.selectSite(s.name))
    // Launch paths
    .arcStartLat((l) => l.site.lat).arcStartLng((l) => l.site.lon)
    .arcEndLat((l) => l.end.lat).arcEndLng((l) => l.end.lng)
    .arcAltitude((l) => l.end.alt)
    .arcColor((l) => {
      const c = l.ok ? App.colorOf(l) : '#ff4d4f';
      const dim = App.selected && !App.matches(l);
      return dim ? ['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.02)'] : [c, c + '22'];
    })
    .arcStroke(0.5)
    .arcDashLength(0.05).arcDashGap(0.035)
    .arcDashAnimateTime(App.reduceMotion ? 0 : 2400)
    .arcsTransitionDuration(0)
    .arcLabel((l) => `<div class="globe-tip"><b>${esc(l.rocket)}</b> · ${esc(l.date)}<br><span>${esc(l.mission)}</span><br>${l.ok ? 'Reached orbit' : '<b style="color:#ff6b6d">Failed</b>'} · <span>from ${esc(l.site.name)}</span><br><span>Click for the full story</span></div>`)
    .onArcClick((l) => App.openLaunch(l))
    .onArcHover((l) => { el.style.cursor = l ? 'pointer' : ''; })
    // A ring pulses at the launch site when a rocket lifts off
    .ringLat((r) => r.site.lat).ringLng((r) => r.site.lon)
    .ringColor((r) => (t) => (r.ok ? `rgba(180,215,255,${1 - t})` : `rgba(255,77,79,${1 - t})`))
    .ringMaxRadius(2.2).ringPropagationSpeed(2.5).ringRepeatPeriod(App.reduceMotion ? 0 : 900);

  const homeAlt = () => (el.clientWidth < 600 ? 4.6 : 3.5);   // camera height above Earth, in Earth radii
  App.homeDistance = () => world.getGlobeRadius() * (1 + homeAlt());   // the same, from Earth's center (tour.js flies back to it)
  world.pointOfView({lat: 25, lng: 30, altitude: homeAlt()});
  const controls = world.controls();
  controls.autoRotate = !App.reduceMotion; controls.autoRotateSpeed = 0.35;
  controls.minDistance = 130; controls.maxDistance = 600;
  // Spin slowly; pause while you drag, then pick up again a few seconds later (only in the world view)
  let idle;
  const resumeLater = () => { clearTimeout(idle); idle = setTimeout(() => { if (!App.selected && !App.reduceMotion) controls.autoRotate = true; }, 4000); };
  el.addEventListener('pointerdown', () => { controls.autoRotate = false; clearTimeout(idle); });
  el.addEventListener('pointerup', resumeLater);
  App.resumeSpin = resumeLater;   // planets.js uses it after you circle the view by scrolling sideways

  function resize() { world.width(el.clientWidth).height(el.clientHeight); measureLift(); }

  // ---------- Phones and tablets: keep Earth in the open space the panels leave ----------
  // Held upright, the side panel and the timeline sit at the bottom of the screen, so the picture is slid up;
  // turned sideways, the panel takes the right side, so the picture is slid left. The slide is the camera's
  // "view offset": Earth ends up centered in the space that's left, and glides there.
  let shift = {x: 0, y: 0}, shiftGoal = {x: 0, y: 0}, sheetTop = null, gliding = false;
  const sheetLayout = () => innerWidth <= 820 && innerHeight > 500;   // same tests as the CSS
  const sidewaysLayout = () => innerHeight <= 500 && innerWidth > innerHeight;
  // Where a box will sit once it stops sliding (the boxes slide in after the intro; this ignores the slide,
  // so Earth can start moving at the same time)
  function spot(box) {
    let left = 0, top = 0;
    for (let e = box; e; e = e.offsetParent) { left += e.offsetLeft; top += e.offsetTop; }
    return {left, top, right: left + box.offsetWidth, bottom: top + box.offsetHeight};
  }
  function measureLift() {
    const body = document.body, panel = document.getElementById('panel'), tl = document.getElementById('timelineBox');
    shiftGoal = {x: 0, y: 0};
    if (body.classList.contains('intro') || body.classList.contains('touring') || !panel || !(sheetLayout() || sidewaysLayout())) { glide(); return; }
    const panelShown = !panel.classList.contains('is-closed');
    let bottom = innerHeight, right = innerWidth;
    if (!tl.classList.contains('is-closed')) bottom = spot(tl).top;
    const top = spot(document.querySelector(sheetLayout() ? '.year-row' : '.nav')).bottom;
    if (sheetLayout()) {
      // The panel's top edge while it's folded small (opening it to read more doesn't move Earth)
      if (!panel.classList.contains('open') && panelShown) sheetTop = spot(panel).top;
      if (panelShown && sheetTop != null) bottom = Math.min(bottom, sheetTop);
    } else if (panelShown) {
      right = spot(panel).left;
    }
    shiftGoal = {x: Math.max(0, Math.round(innerWidth / 2 - right / 2)), y: Math.max(0, Math.round(innerHeight / 2 - (top + bottom) / 2))};
    glide();
  }
  function glide() {
    if (gliding) return;
    gliding = true;
    requestAnimationFrame(function step() {
      const cam = world.camera(), w = el.clientWidth, h = el.clientHeight;
      for (const k of ['x', 'y']) {
        shift[k] = App.reduceMotion ? shiftGoal[k] : shift[k] + (shiftGoal[k] - shift[k]) * 0.12;
        if (Math.abs(shiftGoal[k] - shift[k]) < 0.5) shift[k] = shiftGoal[k];
      }
      if (shift.x > 0.5 || shift.y > 0.5) cam.setViewOffset(w, h, shift.x, shift.y, w, h); else cam.clearViewOffset();
      if (shift.x !== shiftGoal.x || shift.y !== shiftGoal.y) requestAnimationFrame(step); else gliding = false;
    });
  }
  App.measureLift = measureLift;
  let measureQueued = false;
  const remeasure = () => { if (!measureQueued) { measureQueued = true; requestAnimationFrame(() => { measureQueued = false; measureLift(); }); } };
  addEventListener('DOMContentLoaded', () => {
    const watch = ['panel', 'timelineBox'].map((id) => document.getElementById(id));
    const ro = new ResizeObserver(remeasure); watch.forEach((b) => ro.observe(b));
    const mo = new MutationObserver(remeasure);
    [document.body, ...watch].forEach((b) => mo.observe(b, {attributes: true, attributeFilter: ['class']}));
    watch.forEach((b) => b.addEventListener('transitionend', remeasure));
  });
  resize(); addEventListener('resize', resize);

  // ---------- Country selection ----------
  function selectCountry(f) {
    if (!f || !spaceCountries.has(f.id)) return;
    App.set({selected: {type: 'country', iso: f.id, name: App.countryName(f.id, f.properties.name), note: (App.COUNTRY_INFO[f.id] || {}).note || ''}});
  }
  App.selectCountryByIso = (iso) => selectCountry(countries.find((f) => f.id === iso));
  App.selectSite = (name) => {
    const s = App.sites.find((x) => x.name === name);
    const f = s && countries.find((c) => c.id === s.iso);
    App.set({selected: {type: 'site', name, iso: s && s.iso, country: f ? App.countryName(f.id, f.properties.name) : 'At sea or in the air', note: ''}});
  };
  function flyTo() {
    if (App.selected && App.selected.type === 'place') {
      // planets.js moves the camera for planets
    } else if (App.selected && App.selected.type === 'site') {
      const s = App.sites.find((x) => x.name === App.selected.name);
      controls.autoRotate = false;
      world.pointOfView({lat: s.lat, lng: s.lon, altitude: el.clientWidth < 600 ? 2.0 : 1.2}, 1200);
    } else if (App.selected && App.selected.type === 'org') {
      // a company: fly to the launch site it used most
      const used = new Map(); App.launches.forEach((l) => { if (App.matches(l)) used.set(l.site, (used.get(l.site) || 0) + 1); });
      const s = [...used.entries()].sort((a, b) => b[1] - a[1])[0][0];
      controls.autoRotate = false;
      world.pointOfView({lat: s.lat, lng: s.lon, altitude: el.clientWidth < 600 ? 2.6 : 1.8}, 1200);
    } else if (App.selected) {
      const f = countries.find((c) => c.id === App.selected.iso);
      const [lng, lat] = d3.geoCentroid(f);
      controls.autoRotate = false;
      world.pointOfView({lat, lng, altitude: el.clientWidth < 600 ? 2.2 : 1.5}, 1200);
    } else {
      if (!(App.cameraLocked && App.cameraLocked())) world.pointOfView({altitude: homeAlt()}, 1200);   // (planets.js flies back from a planet itself)
      resumeLater();
    }
    world.polygonCapColor(world.polygonCapColor()).polygonAltitude(world.polygonAltitude()).polygonStrokeColor(world.polygonStrokeColor());
    world.arcColor(world.arcColor());
  }

  // ---------- Which launches to show ----------
  let shownKey = '', siteYear = -1;
  function update(patch) {
    const y = App.year();
    // Launch sites grow as launches add up
    if (y !== siteYear) {
      siteYear = y;
      const counts = new Map();
      for (const l of App.launches) { if (l.year > y) break; counts.set(l.site, (counts.get(l.site) || 0) + 1); }
      world.pointsData(App.sites.filter((s) => counts.has(s)).map((s) => Object.assign(s, {soFar: counts.get(s)})));
    }
    // While playing: the last ~6 weeks of launches. While paused: the whole year.
    const from = App.playing ? App.pos - 0.12 : y, to = App.playing ? App.pos : y + 1;
    const visible = App.launches.filter((l) => l.when > from && l.when <= to);
    const key = visible.length ? visible[0].i + '-' + visible[visible.length - 1].i : 'none';
    if (key !== shownKey) {
      shownKey = key;
      world.arcsData(visible.filter((l) => !l.dest)); // missions beyond Earth are drawn by planets.js
      App.emit('visible', visible);
      world.ringsData(App.playing ? visible.filter((l) => l.when > App.pos - 0.03) : []);
    }
    if (patch && 'selected' in patch) flyTo();
  }
  App.on('change', update);
  App.on('tick', update);
  update();
  App.globe = world;
})();
