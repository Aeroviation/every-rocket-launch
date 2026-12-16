// Countdown to the next orbital launch, under the year. Click it for the next few launches.
// Live times come from Launch Library 2 by The Space Devs (ll.thespacedevs.com: free, 15 requests an hour
// without a key). The site asks at most every 15 minutes and remembers the answer in the browser in between.
// Where it can't ask (the Claude page viewer blocks other websites, or the service is busy), it shows the copy
// saved in site/data/upcoming.js by scripts/update_upcoming.py, and says when that copy was saved.
(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = d3.format(',');
  const API = 'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=30&mode=normal';
  const ASK_EVERY = 15 * 60e3, MEMORY = 'erl-upcoming';
  const WAITING = new Set(['Go', 'TBD', 'TBC', 'Hold']);   // statuses of launches still to come
  const STATUS = {Go: 'Go for launch', TBC: 'Time to be confirmed', TBD: 'Date not set yet', Hold: 'On hold'};
  const PRECISE = new Set(['Second', 'Minute']);           // times exact enough for a ticking clock
  const box = $('nextLaunch');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // One upcoming launch, in a few plain fields (the same as compact() in scripts/update_upcoming.py)
  function compact(x) {
    const mission = x.mission || {}, pad = x.pad || {};
    return {
      name: mission.name || x.name.split(' | ').pop(),
      rocket: ((x.rocket || {}).configuration || {}).name || '',
      provider: (x.launch_service_provider || {}).name || '',
      net: x.net, prec: (x.net_precision || {}).name || '', status: (x.status || {}).abbrev || '',
      pad: pad.name || '', place: (pad.location || {}).name || '',
      lat: pad.latitude != null ? +pad.latitude : null, lon: pad.longitude != null ? +pad.longitude : null,
      orbit: (mission.orbit || {}).name || '', desc: (mission.description || '').replace(/\s+/g, ' ').trim(),
    };
  }
  const isOrbital = (x) => WAITING.has((x.status || {}).abbrev) && (((x.mission || {}).orbit || {}).abbrev !== 'Sub');

  // ---------- Getting the list ----------
  let list = [], live = null, asOf = 0;   // live: true = from Launch Library 2, false = the saved copy, null = still asking
  function use(launches, isLive, at) {
    list = launches.map((l) => ({...l, ms: Date.parse(l.net)})).filter((l) => !isNaN(l.ms)).sort((a, b) => a.ms - b.ms);
    live = isLive; asOf = at;
    tick();
    if (cardOpen()) App.openUpcoming();   // redraw an open "Next launches" card with the new list
  }
  function remembered() { try { return JSON.parse(localStorage.getItem(MEMORY)); } catch (e) { return null; } }
  function load(first) {
    const mem = remembered();
    if (first) use((window.UPCOMING || {}).launches || [], null, 0);   // something to show while asking
    if (mem && Date.now() - mem.at < ASK_EVERY) return use(mem.launches, true, mem.at);
    fetch(API).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d) => {
      const launches = d.results.filter(isOrbital).map(compact).slice(0, 12);
      try { localStorage.setItem(MEMORY, JSON.stringify({at: Date.now(), launches})); } catch (e) { /* private mode: fine */ }
      use(launches, true, Date.now());
    }).catch(() => {
      // Can't ask: the newer of what this browser remembers and the copy saved with the site
      const saved = window.UPCOMING || {launches: []}, savedAt = Date.parse(saved.saved) || 0;
      if (mem && mem.at > savedAt) use(mem.launches, true, mem.at);
      else use(saved.launches, false, savedAt);
    });
  }

  // ---------- Words for times ----------
  const pad2 = (n) => String(n).padStart(2, '0');
  const localTime = (ms, withTime = true) => new Date(ms).toLocaleString(undefined, withTime
    ? {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}
    : {month: 'short', day: 'numeric', year: 'numeric'});
  // "T– 1d 04:12:33", "in about 2 days", "Aiming for Dec 20"
  function clock(l, now) {
    const left = l.ms - now;
    if (left <= 0) return 'Launching now';
    const exact = PRECISE.has(l.prec) && l.status !== 'TBD';
    if (exact) {
      const s = Math.floor(left / 1000), d = Math.floor(s / 86400);
      return `T– ${d ? d + 'd ' : ''}${pad2(Math.floor(s / 3600) % 24)}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}`;
    }
    if (l.prec === 'Hour' && l.status !== 'TBD') {
      const h = Math.round(left / 36e5);
      return h < 48 ? `in about ${h} hour${h === 1 ? '' : 's'}` : `in about ${Math.round(h / 24)} days`;
    }
    if (/Month|Quarter|Half|Year/.test(l.prec)) return 'Aiming for ' + new Date(l.ms).toLocaleString(undefined, {month: 'long', year: 'numeric'});
    return 'Aiming for ' + new Date(l.ms).toLocaleString(undefined, {month: 'short', day: 'numeric'});
  }
  const showsTime = (l) => (PRECISE.has(l.prec) || l.prec === 'Hour') && l.status !== 'TBD';
  // Launches still to come (a launch counts as "now" for 15 minutes after its time)
  const coming = (now) => list.filter((l) => l.ms > now - 15 * 60e3);
  const ago = (ms) => { const m = Math.round((Date.now() - ms) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : localTime(ms); };

  // ---------- The countdown under the year ----------
  function tick() {
    const now = Date.now(), next = coming(now)[0];
    box.hidden = !next;
    if (next) {
      $('nextClock').textContent = clock(next, now);
      $('nextName').textContent = `${next.rocket} · ${next.name}`;
      $('nextWhere').textContent = `${STATUS[next.status] || next.status} · ${next.place.split(',')[0]}`;
      $('nextSrc').textContent = live ? 'Live' : live === false ? 'Saved ' + localTime(asOf, false) : '';
      $('nextSrc').className = 'next-src' + (live ? ' is-live' : '');
      box.title = `${next.rocket} · ${next.name}\n${showsTime(next) ? localTime(next.ms) : ''}\nClick to see the next launches`;
    }
    // The open card's clocks tick too
    document.querySelectorAll('#card [data-ms]').forEach((e) => { const l = list[+e.dataset.i]; if (l) e.textContent = clock(l, now); });
  }
  setInterval(() => { if (!document.hidden) tick(); }, 1000);
  setInterval(load, ASK_EVERY);

  // ---------- The "Next launches" card ----------
  const cardOpen = () => { const c = App.openCard && App.openCard(); return c && c.type === 'upcoming'; };
  // Matching names in the launch history, so a launch site or rocket can be opened
  const squash = (s) => String(s).toLowerCase().replace(/^long march /, 'chang zheng ').replace(/[^a-z0-9]/g, '');
  const rocketNames = new Map(App.launches.map((l) => [squash(l.rocket), l.rocket]));
  const rocketCount = (name) => App.launches.filter((l) => l.rocket === name).length;
  function nearestSite(lat, lon) {
    if (lat == null) return null;
    let best = null, bestKm = 60;   // within 60 km
    for (const s of App.sites) {
      const km = 111 * Math.hypot(s.lat - lat, (s.lon - lon) * Math.cos(lat * Math.PI / 180));
      if (km < bestKm) { best = s; bestKm = km; }
    }
    return best;
  }
  App.cardTypes.upcoming = () => {
    const out = [], now = Date.now();
    out.push(el('div', 'card-kicker', 'Coming up'));
    const h = el('h2', 'card-title', 'Next launches'); h.tabIndex = -1; out.push(h);
    out.push(el('p', 'card-sub', live ? `Live from Launch Library 2, checked ${ago(asOf)}. Times are in your time zone.`
      : live === false ? `Saved ${localTime(asOf)}: times may have changed since. The public site shows live times: aeroviation.github.io/every-rocket-launch`
      : 'Checking for the newest times…'));
    const ul = el('ul', 'up-list');
    coming(now).slice(0, 8).forEach((l) => {
      const li = el('li', 'up-item');
      const when = el('div', 'up-when');
      const c = el('span', 'up-clock', clock(l, now)); c.dataset.ms = l.ms; c.dataset.i = list.indexOf(l);
      when.append(c, el('span', 'up-status s-' + l.status, STATUS[l.status] || l.status));
      li.append(when, el('b', 'up-name', `${l.rocket} · ${l.name}`));
      li.append(el('div', 'up-sub', [l.provider, showsTime(l) ? localTime(l.ms) : null, l.orbit].filter(Boolean).join(' · ')));
      li.append(el('div', 'up-sub', [l.pad, l.place].filter(Boolean).join(', ')));
      if (l.desc) li.append(el('p', 'up-desc', l.desc.length > 260 ? l.desc.slice(0, 250).replace(/\s+\S*$/, '') + '…' : l.desc));
      // Links into the launch history
      const links = el('div', 'up-links'), site = nearestSite(l.lat, l.lon), rocket = rocketNames.get(squash(l.rocket));
      if (site) { const b = el('button', 'card-link', `${site.name}: ${fmt(site.launches)} launches so far`); b.addEventListener('click', () => App.selectSite(site.name)); links.append(b); }
      if (rocket) { const b = el('button', 'card-link', `${rocket}: ${fmt(rocketCount(rocket))} launches so far`); b.addEventListener('click', () => App.openRocket(rocket)); links.append(b); }
      if (links.children.length) li.append(links);
      ul.append(li);
    });
    if (!ul.children.length) ul.append(el('li', 'up-item', 'No upcoming launches in the saved list. Open the public site for live times.'));
    out.push(ul);
    out.push(el('p', 'card-src', 'Launch times often slip. "Go for launch" means the time is set; the others can still move by days. ' +
      'Suborbital flights are left out, like everywhere on this site. Upcoming launches: Launch Library 2 by The Space Devs.'));
    return out;
  };
  App.openUpcoming = () => { App.closeCard(); App.openCardOf({type: 'upcoming', link: 'next-launches'}); };
  box.addEventListener('click', App.openUpcoming);

  load(true);
})();
