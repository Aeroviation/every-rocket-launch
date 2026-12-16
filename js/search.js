// Search box in the top bar. Type part of a launch, a rocket, a country, a launch site, a company or
// space agency, a planet or a year, then pick a result (click, or arrow keys and Enter) to open it.
// Press / anywhere to jump to the box. On phones the box is a magnifier button that opens a search bar.
// Launches can also be found by what they carried (for example "Hubble"), once the launch details
// have loaded; they start loading the first time the box is used.
(function () {
  const $ = (id) => document.getElementById(id);
  const box = $('search'), input = $('searchInput'), list = $('searchResults'), openBtn = $('searchOpen'), closeBtn = $('searchClose');
  const fmt = d3.format(',');

  // "Ariane 5G+" -> "ariane 5g", "Kobal't" -> "kobal t": lower case, no accents, only letters and digits
  const norm = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const tight = (s) => s.replace(/ /g, '');   // "falcon9" finds "Falcon 9"
  const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

  // A few famous spacecraft that the catalog lists under a short or different name (keyed by GCAT launch tag)
  const ALSO_KNOWN_AS = {
    '2021-130': 'James Webb Space Telescope',
    '1998-067': 'International Space Station ISS first part',
    '2021-035': 'Tiangong Chinese space station first part',
    '2020-033': 'Crew Dragon Demo-2 first SpaceX crew',
  };
  const ORG_KIND = {gov: 'Space agency', mil: 'Military', state: 'State-owned company', co: 'Company'};

  // ---------- Everything that can be found ----------
  // Each item: kind (the label beside it), name, sub (small text under it), text (name, ready to match),
  // weight (a small head start in the ranking) and go (opens it). Launches also have others (their other
  // names, as [label, name]) and more (those names, ready to match).
  let items = null, launchItems = [];
  function count(sel) { let n = 0; for (const l of App.launches) if (App.matches(l, sel)) n++; return n; }
  function add(kind, name, sub, go, weight = 0) {
    const item = {kind, name, sub, go, weight, text: norm(name), more: ''};
    item.tight = tight(item.text);
    items.push(item);
    return item;
  }
  const launchName = (l) => l.craft || (l.mission && l.mission !== '-' ? l.mission : `${l.rocket} launch`);
  function build() {
    items = [];
    const pop = (n) => Math.log10(n + 1) * 3;   // busier things rank a little higher
    // Years
    for (let y = App.FIRST; y <= App.LAST; y++) {
      const n = App.launches.filter((l) => l.year === y).length;
      add('Year', String(y), plural(n, 'launch', 'launches'), () => { App.closeCard(); App.set({selected: null, playing: false, pos: y + 0.999}); }, 20);
    }
    // Countries, launch sites, companies and agencies, planets
    for (const c of App.countryList || []) {
      add('Country', c.name, plural(count({type: 'country', iso: c.iso}), 'launch', 'launches'), () => { App.closeCard(); App.selectCountryByIso(c.iso); }, 8);
    }
    for (const s of App.sites) {
      add('Launch site', s.name, plural(s.launches, 'launch', 'launches'), () => { App.closeCard(); App.selectSite(s.name); }, 5 + pop(s.launches));
    }
    const orgs = new Map(), rockets = new Map();
    for (const l of App.launches) {
      const o = orgs.get(l.org.name) || {kind: l.org.kind, n: 0}; o.n++; orgs.set(l.org.name, o);
      rockets.set(l.rocket, (rockets.get(l.rocket) || 0) + 1);
    }
    orgs.forEach((o, name) => add(ORG_KIND[o.kind] || 'Launcher', name, plural(o.n, 'launch', 'launches'), () => { App.closeCard(); App.selectOrg(name); }, 6 + pop(o.n)));
    rockets.forEach((n, name) => add('Rocket', name, plural(n, 'launch', 'launches'), () => { App.closeCard(); App.openRocket(name); }, 5 + pop(n)));
    for (const p of App.PLACES) {
      add('Planet', p.name, plural(count({type: 'place', key: p.key}), 'mission', 'missions'), () => { App.closeCard(); App.selectPlace(p.key); }, 7);
    }
    // The space race tour (tour.js): found by "story", "tour", "film", "space race"...
    if (App.playTour) {
      const story = add('Story', 'The Space Race and beyond', 'A two-minute film on the globe, from Sputnik to today', () => { App.closeCard(); App.playTour(); }, 15);
      story.alias = norm('space race story tour film movie video watch history');
    }
    // Launches
    // (not by rocket: searching a rocket opens its card, which lists its launches)
    launchItems = App.launches.map((l) => {
      const name = launchName(l);
      const item = add('Launch', name, `${l.date} · ${l.rocket} · ${l.org.name}`, () => {
        App.closeCard(); App.set({playing: false, pos: l.year + 0.999}); App.openLaunch(l);
      }, l.craft ? 2 : 0);
      item.ok = l.ok;
      item.others = l.mission && l.mission !== '-' && l.mission !== name ? [['Mission name', l.mission]] : [];
      item.more = norm(item.others.map((o) => o[1]).join(' '));
      return item;
    });
    addDetails();
  }
  // Once the launch details are in: also match the catalog's flight name, everything each launch carried,
  // and its launch tag ("1969-059"); famous launches (the ones with a hand-written story) rank higher.
  let detailsAdded = false;
  function addDetails() {
    const D = window.LAUNCH_DETAILS;
    if (!D || !items || detailsAdded) return;
    detailsAdded = true;
    const d = D.launches, stories = window.LAUNCH_STORIES || {};
    launchItems.forEach((item, i) => {
      const o = item.others;
      if (ALSO_KNOWN_AS[d.tag[i]]) { o.push(['Also known as', ALSO_KNOWN_AS[d.tag[i]]]); item.alias = norm(ALSO_KNOWN_AS[d.tag[i]]); }
      if (d.flight[i] && d.flight[i] !== item.name) o.push(['Catalog name', d.flight[i]]);
      for (const p of d.pay[i] || []) if (p[1] !== item.name) o.push(['Carried', p[1]]);
      o.push(['Launch tag', d.tag[i]]);
      item.more = norm(o.map((x) => x[1]).join(' '));
      if (stories[d.tag[i]]) item.weight += 12;
    });
    if (input.value.trim()) show();
  }

  // ---------- Matching ----------
  // Best: the whole name. Then: a name that starts with what you typed, then every word you typed starting
  // a word of the name, then the letters anywhere in the name, then the launch's other names.
  function score(item, q, words, qt) {
    const t = item.text;
    let s;
    if (t === q) s = 100;
    else if (t.startsWith(q)) s = 80;
    else if (q.length < 2) return -1;   // one letter only finds names that start with it
    else if (item.alias && words.every((w) => (' ' + item.alias).includes(' ' + w))) s = 70;   // a famous other name
    else if (words.every((w) => (' ' + t).includes(' ' + w))) s = 60;
    else if (t.includes(q) || item.tight.includes(qt)) s = 45;
    else if (item.more && words.every((w) => (' ' + item.more).includes(' ' + w))) s = 30;
    else return -1;
    return s + item.weight;
  }
  const LIMITS = {Launch: 5, Rocket: 4};   // most of one kind shown at once (others: 3)
  // A typed date ("jul 16", "16 july 1969", "1969-07-16") opens the birthday card for it (birthday.js)
  function dateItem(query) {
    const day = App.parseBirthday && App.parseBirthday(query);
    if (!day) return null;
    const n = App.birthdayCounts(day), md = App.birthdayName({m: day.m, d: day.d});
    const sub = (day.y ? `${plural(n.onDate, 'launch', 'launches')} that day · ` : '') + `${plural(n.onDay, 'launch', 'launches')} on ${md} in all years`;
    return {kind: 'Date', name: App.birthdayName(day), sub, go: () => App.openBirthday(day)};
  }
  function find(query) {
    const q = norm(query), words = q.split(' '), qt = tight(q);
    if (!q) return {shown: [], moreLaunches: 0};
    const hits = [];
    const date = dateItem(query);
    if (date) hits.push([1000, date]);
    for (const item of items) { const s = score(item, q, words, qt); if (s >= 0) hits.push([s, item]); }
    hits.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length);
    const per = {}, shown = [];
    let launches = 0;
    for (const [, item] of hits) {
      if (item.kind === 'Launch') launches++;
      per[item.kind] = (per[item.kind] || 0) + 1;
      if (per[item.kind] <= (LIMITS[item.kind] || 3) && shown.length < 9) shown.push(item);
    }
    return {shown, moreLaunches: launches - shown.filter((x) => x.kind === 'Launch').length};
  }

  // ---------- The results list ----------
  let shown = [], active = -1;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // The name with the typed words picked out
  function marked(name, query) {
    const lower = name.toLowerCase(), spans = [];
    for (const w of norm(query).split(' ').filter(Boolean)) {
      const at = lower.indexOf(w);
      if (at >= 0) spans.push([at, at + w.length]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    const out = el('span', 'sr-name');
    let pos = 0;
    for (const [a, b] of spans) {
      if (a < pos) continue;
      out.append(name.slice(pos, a), el('mark', null, name.slice(a, b)));
      pos = b;
    }
    out.append(name.slice(pos));
    return out;
  }
  // For a launch found by another name (what it carried, its mission name...), that name
  function viaOther(item, query) {
    if (!item.others || !item.others.length) return null;
    const words = norm(query).split(' ');
    if (words.every((w) => (' ' + item.text).includes(' ' + w)) || item.text.includes(norm(query))) return null;
    return item.others.find((o) => { const t = ' ' + norm(o[1]); return words.every((w) => t.includes(' ' + w)); }) || null;
  }
  const SUGGEST = ['Apollo 11', 'Falcon 9', 'Hubble', 'Baikonur', 'India', '1969'];
  function show() {
    if (!items) build();
    const query = input.value;
    const rows = [];
    active = -1;
    if (!query.trim()) {
      shown = [];
      const bday = el('button', 'sr-bday', '🎂 What launched on your birthday?'); bday.type = 'button'; bday.tabIndex = -1;
      bday.addEventListener('click', () => { hide(); input.blur(); closeBar(); App.openBirthdayPicker(); });
      const li = el('li'); li.append(bday); rows.push(li);
      if (App.playTour) {
        const film = el('button', 'sr-bday', '🎬 Watch the story of spaceflight (2 min)'); film.type = 'button'; film.tabIndex = -1;
        film.addEventListener('click', () => { hide(); input.blur(); closeBar(); App.playTour(); });
        const li2 = el('li'); li2.append(film); rows.push(li2);
      }
      const tips = el('li', 'sr-tips');
      tips.append(el('span', 'sr-sub', 'Try: '));
      SUGGEST.forEach((s) => {
        const b = el('button', 'sr-tip', s); b.type = 'button'; b.tabIndex = -1;
        b.addEventListener('click', () => { input.value = s; show(); input.focus(); });
        tips.append(b);
      });
      rows.push(tips);
    } else {
      const found = find(query);
      shown = found.shown;
      shown.forEach((item, i) => {
        const li = el('li', 'sr-row'); li.id = 'sr-' + i; li.setAttribute('role', 'option');
        const kind = el('span', 'sr-kind', item.kind);
        const text = el('span', 'sr-text');
        const sub = el('span', 'sr-sub', item.sub);
        const via = viaOther(item, query);   // found by another name: say which
        if (via) sub.textContent = `${via[0]}: ${via[1]} · ${item.sub}`;
        if (item.kind === 'Launch') sub.prepend(el('span', item.ok ? 'ok' : 'bad', item.ok ? '✓ ' : '✗ '));
        text.append(marked(item.name, query), sub);
        li.append(kind, text);
        li.addEventListener('click', () => pick(i));
        li.addEventListener('mousemove', () => { if (active !== i) setActive(i); });
        rows.push(li);
      });
      if (!shown.length) rows.push(el('li', 'sr-note', `Nothing found for "${query.trim()}". Try a mission, a rocket, a country, a company or a year.`));
      else if (found.moreLaunches > 0) rows.push(el('li', 'sr-note', `${plural(found.moreLaunches, 'more launch matches', 'more launches match')}. Type more to narrow it down.`));
      if (shown.length) setActive(0, rows);
    }
    list.replaceChildren(...rows);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  function setActive(i, rows) {
    active = i;
    (rows || [...list.children]).forEach((r) => r.classList && r.classList.toggle('is-active', r.id === 'sr-' + i));
    input.setAttribute('aria-activedescendant', i >= 0 ? 'sr-' + i : '');
    const row = !rows && document.getElementById('sr-' + i);
    if (row) row.scrollIntoView({block: 'nearest'});
  }
  function hide() {
    list.hidden = true; active = -1;
    input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
  }
  function pick(i) {
    const item = shown[i];
    if (!item) return;
    input.value = ''; hide(); input.blur(); closeBar();
    item.go();
  }

  // ---------- Phones: the magnifier button opens a search bar over the top of the screen ----------
  function openBar() { box.classList.add('is-open'); document.body.classList.add('searching'); input.focus(); show(); }
  function closeBar() { box.classList.remove('is-open'); document.body.classList.remove('searching'); }
  openBtn.addEventListener('click', openBar);
  closeBtn.addEventListener('click', () => { input.value = ''; hide(); closeBar(); });

  // ---------- Typing, keys, focus ----------
  input.addEventListener('input', show);
  input.addEventListener('focus', () => {
    App.loadDetails().then(addDetails, () => {});   // so launches can be found by what they carried
    show();
  });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) { hide(); if (!input.value) closeBar(); } }, 150));
  list.addEventListener('mousedown', (e) => e.preventDefault());   // clicking a result doesn't take the focus away first
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) show();
      if (shown.length) setActive((active + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(active >= 0 ? active : 0);
    } else if (e.key === 'Escape') {
      e.stopPropagation();   // Esc here only closes the search (not an open card)
      if (input.value) { input.value = ''; show(); } else { hide(); input.blur(); closeBar(); }
    }
  });
  // "/" (or Ctrl+K / Cmd+K) jumps to the search box from anywhere
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
      if (document.body.classList.contains('intro')) return;
      e.preventDefault();
      if (getComputedStyle(openBtn).display !== 'none') openBar(); else input.focus();
    }
  });
})();
