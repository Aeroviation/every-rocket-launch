// The side panel: numbers for the whole world, a country, a launch site or a planet.
(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = d3.format(',');
  const show = (ids, on) => ids.forEach((id) => { $(id).hidden = !on; });

  // A list heading, with what the numbers count shown at the right (e.g. "launches")
  function heading(id, text, unit) {
    const h = $(id); h.replaceChildren(document.createTextNode(text));
    if (unit) { const u = document.createElement('span'); u.className = 'unit'; u.textContent = unit; h.appendChild(u); }
  }

  // A list of labeled bars. Items: {label, n, color?, onClick?}. unit + when say what n counts, e.g. "launches", "in 2025"
  function bars(list, items, unit = 'launches', when = '') {
    const max = d3.max(items, (d) => d.n) || 1;
    list.replaceChildren(...items.map((d) => {
      const li = document.createElement('li');
      li.title = `${d.label}: ${fmt(d.n)} ${d.n === 1 ? unit.replace(/es$|s$/, '') : unit}${when ? ' ' + when : ''}${d.onClick ? ' · click to open' : ''}`;
      const name = document.createElement(d.onClick ? 'button' : 'div');
      name.className = 'name';
      if (d.color) { const dot = document.createElement('i'); dot.className = 'dot'; dot.style.background = d.color; name.appendChild(dot); }
      name.appendChild(document.createTextNode(d.label));
      if (d.onClick) name.addEventListener('click', d.onClick);
      const track = document.createElement('div'); track.className = 'track';
      const fill = document.createElement('div'); fill.className = 'fill'; fill.style.width = (100 * d.n / max) + '%'; fill.style.background = d.color || '#8fb8ff';
      track.appendChild(fill);
      track.hidden = items.length < 2;  // a bar only means something next to other bars
      const num = document.createElement('div'); num.className = 'num'; num.textContent = fmt(d.n);
      li.append(name, num, track);
      return li;
    }));
  }

  // A list of single launches, newest first: ✓/✗, name, then date · rocket · who. Click one to read about it (cards.js).
  function missionList(items, limit) {
    const rows = items.slice().reverse().slice(0, limit).map((l) => App.launchRow(l));
    if (items.length > limit) {
      const li = document.createElement('li'); li.className = 'm-more';
      li.textContent = `Showing the newest ${limit} of ${fmt(items.length)}.`;
      rows.push(li);
    }
    $('missions').replaceChildren(...rows);
  }

  const count = (arr, key) => { const m = new Map(); arr.forEach((l) => { const k = key(l); m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const top = (map, k) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, k);
  // One bar per group, except the two shared groups, which get one bar per company or country
  const groupBars = (arr) => {
    const out = [];
    App.GROUPS.forEach((g, i) => {
      const mine = arr.filter((l) => l.group === i);
      if (!App.SHARED.includes(i)) out.push({label: App.groupLabel(g, App.year()), color: g.color, n: mine.length, i});
      else count(mine, App.memberName).forEach((n, name) => out.push({label: name, color: App.memberColor[name], n, i,
        member: App.membersBy(g, 9999).find((m) => m.name === name)}));
    });
    return out.filter((d) => d.n > 0).sort((a, b) => b.n - a.n);
  };

  function render() {
    const y = App.year(), sel = App.selected;
    const mine = App.launches.filter((l) => App.matches(l));
    const upTo = mine.filter((l) => l.year <= y), thisYear = upTo.filter((l) => l.year === y);
    const ok = upTo.filter((l) => l.ok).length;

    // Breadcrumb trail: World › Country › Site
    const crumbs = $('crumbs'); crumbs.replaceChildren();
    const link = (text, fn) => { const b = document.createElement('button'); b.textContent = text; b.addEventListener('click', fn); return b; };
    const sep = () => { const s = document.createElement('span'); s.textContent = '›'; return s; };
    if (!sel) crumbs.textContent = 'World';
    else {
      crumbs.append(link('World', () => App.set({selected: null})), sep());
      if (sel.type === 'site' && sel.iso) crumbs.append(link(sel.country, () => App.selectCountryByIso(sel.iso)), sep());
      crumbs.append(document.createTextNode(sel.name));
    }

    $('panelTitle').textContent = sel ? sel.name : 'The whole world';
    let note = sel ? sel.note || '' : '';
    if (sel && sel.type === 'country') {
      const by = upTo.filter((l) => l.iso === sel.iso).length, from = upTo.filter((l) => l.siteIso === sel.iso && l.iso !== sel.iso).length;
      if (!by && from) note = `${sel.name} hasn't launched its own rockets, but other countries have launched ${fmt(from)} times from launch sites here.`;
    }
    if (sel && sel.type === 'site') note = sel.country;
    if (sel && sel.type === 'place') note = (sel.note ? sel.note + ' ' : '') + '✓ means the rocket launched it successfully. It does not tell you whether the spacecraft arrived.';
    $('panelNote').textContent = note;

    const what = sel && sel.type === 'place' ? 'missions' : 'launches';
    $('statYear').textContent = fmt(thisYear.length);
    $('statYearLabel').textContent = `${thisYear.length === 1 ? what.replace(/s$/, '') : what} in ${y}`;
    $('statTotal').textContent = fmt(upTo.length);
    $('statTotalLabel').textContent = `${what} from 1957 to ${y}`;
    $('statRate').nextElementSibling.textContent = sel && sel.type === 'place' ? 'of them launched successfully' : `of these ${what} succeeded`;
    $('statRate').textContent = upTo.length ? Math.round(100 * ok / upTo.length) + '%' : '—';

    // Who launched: this year for the world, all years so far for a selection
    const who = sel ? upTo : thisYear, when = sel ? `from 1957 to ${y}` : `in ${y}`;
    heading('listTitle', sel ? `Who launched, 1957 to ${y}` : `Who launched in ${y}`, 'launches');
    const isOrg = sel && sel.type === 'org';
    show(['listTitle', 'bars'], !isOrg);
    if (isOrg) {
      // a single company: its launch sites, rockets and every launch are shown below
    } else if (sel && sel.type === 'place') {
      heading('listTitle', `Who went there, 1957 to ${y}`, 'missions');
      bars($('bars'), top(count(upTo, (l) => l.org.name), 50).map(([label, n]) => ({label, n, onClick: () => App.selectOrg(label)})), 'missions', when);
    } else if (sel && sel.type === 'country' && upTo.some((l) => l.iso === sel.iso)) {
      // Inside a country: its government agencies and each private company, by number of launches
      heading('listTitle', `Agencies and companies, 1957 to ${y}`, 'launches');
      const orgs = count(upTo.filter((l) => l.iso === sel.iso), (l) => l.org);
      bars($('bars'), top(orgs, 50).map(([o, n]) => ({label: o.name, n, onClick: () => App.selectOrg(o.name)})), 'launches', when);
    } else {
      // Every name opens in the panel: a country, or (for companies outside the US) the company itself
      const iso = (d) => App.GROUP_ISO[App.GROUPS[d.i].key];
      bars($('bars'), groupBars(who).map((d) => ({...d, onClick: sel ? null : d.member ? () => App.selectMember(d.member) : iso(d) ? () => App.selectCountryByIso(iso(d)) : null})), 'launches', when);
    }

    // Launch sites (world and country views)
    const showSites = !sel || sel.type === 'country' || sel.type === 'org';
    show(['siteTitle', 'sites'], showSites && upTo.length > 0);
    if (showSites) {
      heading('siteTitle', sel ? `Launch sites used, 1957 to ${y}` : `Busiest launch sites in ${y}`, 'launches');
      bars($('sites'), top(count(sel ? upTo : thisYear, (l) => l.site.name), 5).map(([label, n]) => ({label, n, onClick: () => App.selectSite(label)})), 'launches', when);
    }

    // Most-used rockets: the number is how many times that kind of rocket launched (one rocket per launch)
    const rockets = count(sel ? upTo : thisYear, (l) => l.rocket);
    heading('rocketTitle', sel ? `Most-used rockets, 1957 to ${y}` : `Most-used rockets in ${y}`, 'launches');
    show(['rocketTitle', 'rockets'], rockets.size > 0 && !(sel && sel.type === 'place'));
    bars($('rockets'), top(rockets, 5).map(([label, n]) => ({label, n, onClick: () => App.openRocket(label)})), 'launches', when);

    // Single launches: every launch of the year (world, country) or so far (site, planet, organization). Click one to read about it.
    const sinceStart = sel && (sel.type === 'site' || sel.type === 'place' || sel.type === 'org');
    const list = sinceStart ? upTo : thisYear;
    show(['missionTitle', 'missions'], list.length > 0);
    heading('missionTitle', sel && sel.type === 'place' ? `Every mission, 1957 to ${y}` : sel && sel.type === 'org' ? `Every launch, 1957 to ${y}`
      : sel && sel.type === 'site' ? `Every launch from here, 1957 to ${y}` : `Every launch in ${y} (${fmt(list.length)})`, 'click one');
    missionList(list, 400);
    $('panelHint').hidden = !!sel || hintSeen;
  }

  // The "click a country..." tip shows until the first time you click something, then stays away
  // (remembered in this browser, if it allows that)
  let hintSeen = false;
  try { hintSeen = localStorage.getItem('erl-hint-seen') === '1'; } catch (e) { /* no storage: show the tip each visit */ }
  const seen = () => {
    if (hintSeen) return;
    hintSeen = true; $('panelHint').hidden = true;
    try { localStorage.setItem('erl-hint-seen', '1'); } catch (e) { /* fine */ }
  };
  App.on('change', (patch) => { if (patch.selected) seen(); });
  App.on('card', (entry) => { if (entry) seen(); });

  // On phones the panel starts small; this button opens the rest
  $('more').addEventListener('click', () => {
    const open = $('panel').classList.toggle('open');
    $('more').textContent = open ? 'Hide details' : 'Show details';
    $('more').setAttribute('aria-expanded', open);
  });

  let lastYear = -1, lastSel;
  const maybe = () => { if (App.year() !== lastYear || App.selected !== lastSel) { lastYear = App.year(); lastSel = App.selected; render(); } };
  App.on('change', maybe); App.on('tick', maybe);
  render();
})();
