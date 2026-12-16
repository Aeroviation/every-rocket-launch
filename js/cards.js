// Launch and rocket cards: click any launch (in a list or a path on the globe) or any rocket name
// to read what the mission was and how it went, or what the rocket is.
// The cards open inside the side panel, over the usual numbers; "Back" goes to the previous card.
// The facts come from site/data/details.js (made by scripts/details.py) and the hand-written notes in
// site/data/rocket-stories.js and site/data/launch-stories.js. They load the first time a card opens.
(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = d3.format(',');
  const panel = $('panel'), card = $('card');
  const PLACE_NAME = Object.fromEntries(App.PLACES.map((p) => [p.key, p.name.replace(/^The /, 'the ')]));

  // ---------- Loading the facts (once) ----------
  let loading = null;
  const script = (src) => new Promise((ok, fail) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
  });
  function loadDetails() {
    loading = loading || Promise.all([script('data/details.js'), script('data/rocket-stories.js'), script('data/launch-stories.js')]);
    return loading;
  }
  App.loadDetails = loadDetails;   // share links (links.js) need the launch tags

  // Every launch of each rocket, in date order
  const byRocket = new Map();
  App.launches.forEach((l) => { if (!byRocket.has(l.rocket)) byRocket.set(l.rocket, []); byRocket.get(l.rocket).push(l); });

  // ---------- Small helpers to build the card ----------
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const link = (text, fn, title) => { const b = el('button', 'card-link', text); b.addEventListener('click', fn); if (title) b.title = title; return b; };
  const para = (...parts) => { const p = el('p'); parts.filter((x) => x != null && x !== '').forEach((x) => p.append(x)); return p; };
  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
  const kg = (n) => (n >= 1000 ? `${fmt(Math.round(n / 100) / 10)} tonnes` : `${fmt(n)} kg`);

  // What each kind of orbit is, in plain words
  const ORBIT = {
    LEO: 'low Earth orbit', SSO: 'a sun-synchronous orbit (a near-polar orbit, often used for photos of Earth)',
    GTO: 'a transfer orbit, a long oval that the satellite later raises to geostationary height (35,786 km)',
    ISS: 'an orbit to reach the International Space Station', LSS: 'an orbit to reach a space station',
    MOL: 'a Molniya orbit (a long, tilted oval that hangs over the far north for hours)',
    GEO: 'geostationary orbit, 35,786 km up, where a satellite seems to hover over one spot',
    EEO: 'a very stretched, oval orbit', MEO: 'medium Earth orbit, where navigation satellites like GPS fly',
    STO: 'a long transfer orbit reaching beyond geostationary height', MTO: 'a transfer orbit toward medium Earth orbit',
    HEO: 'a high Earth orbit', DSO: 'deep space', Test: 'a test flight path',
  };

  // ---------- The card itself ----------
  const stack = [];          // cards opened, newest last: {type: 'launch', l}, {type: 'rocket', name} or another type (see App.cardTypes)
  let savedScroll = 0;

  function open(entry) {
    if (!stack.length) savedScroll = panel.scrollTop;
    stack.push(entry);
    show();
  }
  function back() { stack.pop(); stack.length ? show() : close(); }
  function close() {
    const was = stack.length;
    stack.length = 0;
    card.hidden = true; card.replaceChildren();
    panel.classList.remove('has-card');
    panel.scrollTop = savedScroll;
    if (was) App.emit('card', null);
  }
  App.openLaunch = (l) => open({type: 'launch', l});
  App.openRocket = (name) => open({type: 'rocket', name});
  // Other kinds of card (like the birthday card in birthday.js) add a maker here: entry -> list of page parts.
  // Their entry also carries its share link name, `link`.
  App.cardTypes = {};
  App.openCardOf = open;
  App.closeCard = close;
  App.openCard = () => stack[stack.length - 1] || null;   // the card on top, or null

  function show() {
    App.showPanel && App.showPanel();
    panel.classList.add('has-card');
    card.hidden = false;
    panel.scrollTop = 0;
    const entry = stack[stack.length - 1];
    const top = el('div', 'card-top');
    const right = el('span', 'card-top-right');
    right.append(link('Copy link', () => App.copyLink && App.copyLink(), 'Copy a link that opens this card'), link('Close ✕', close));
    const backBtn = link('‹ Back', back);
    if (stack.length === 1) backBtn.append(el('span', 'wide-only', ' to the panel'));   // the short form fits small screens
    top.append(backBtn, right);
    card.replaceChildren(top, el('p', 'card-loading', 'Loading details…'));
    loadDetails().then(() => {
      if (stack[stack.length - 1] !== entry) return;   // another card was opened meanwhile
      const body = entry.type === 'launch' ? launchCard(entry.l) : entry.type === 'rocket' ? rocketCard(entry.name) : App.cardTypes[entry.type](entry);
      card.replaceChildren(top, ...body);
      card.querySelector('h2').focus({preventScroll: true});
      App.emit('card', entry);
    }, () => card.replaceChildren(top, el('p', 'card-loading', 'Sorry, the details could not be loaded.')));
  }

  // ---------- Launch card ----------
  function verdict(l, score) {
    if (l.ok && score >= 100) return {cls: 'ok', text: '✓ Success'};
    if (l.ok) return {cls: 'part', text: '◐ Mostly worked'};
    if (score > 0) return {cls: 'bad', text: '◐ Partly failed'};
    return {cls: 'bad', text: '✗ Failed'};
  }

  function launchCard(l) {
    const D = window.LAUNCH_DETAILS, d = D.launches, i = l.i;
    const pay = d.pay[i].map(([n, name, purpose, owner, flags]) => {
      const [who, kind] = D.owners[owner].split('|');
      return {n, name, purpose: D.purposes[purpose] || '', who, kind, crew: flags.includes('H'), lostLater: flags.includes('F')};
    });
    const score = d.code[i];
    const title = l.craft || (l.mission && l.mission !== '-' ? l.mission : pay[0] ? pay[0].name : `${l.rocket} launch`);
    const out = [];
    out.push(el('div', 'card-kicker', `Launch · ${l.date}`));
    const h = el('h2', 'card-title', title); h.tabIndex = -1; out.push(h);
    const v = verdict(l, score); out.push(el('div', 'card-badge ' + v.cls, v.text));
    const famous = (window.LAUNCH_STORIES || {})[d.tag[i]];
    if (famous) out.push(el('p', 'card-explain', famous));

    const facts = el('dl', 'card-facts');
    const row = (k, ...v) => { const dt = el('dt', null, k), dd = el('dd'); dd.append(...v); facts.append(dt, dd); };
    row('Rocket', link(l.rocket, () => App.openRocket(l.rocket), 'Open this rocket'));
    row('Launched by', link(l.org.name, () => { close(); App.selectOrg(l.org.name); }, 'Show everything this organization launched'));
    row('From', link(l.site.name, () => { close(); App.selectSite(l.site.name); }, 'Show this launch site'));
    if (l.mission && l.mission !== '-' && l.mission !== title) row('Mission name', document.createTextNode(l.mission));
    if (d.flight[i] && d.flight[i] !== title) row('Also called', document.createTextNode(d.flight[i]));
    out.push(facts);

    // What the mission was
    out.push(el('h3', 'card-h', 'What the mission was'));
    const total = pay.reduce((a, p) => a + p.n, 0);
    const crewed = pay.some((p) => p.crew);
    const craftWord = (p) => (/crew|planet|station|astronomy|telescope/.test(p.purpose) || l.dest ? 'spacecraft' : 'satellite');
    const KIND = {company: 'a company', government: 'a government agency', military: 'a military organization', 'university or amateur': 'a university or amateur group'};
    const ownerText = (p) => `owned by ${p.who}${KIND[p.kind] ? `, ${KIND[p.kind]}` : ''}`;
    if (crewed) out.push(para('🧑‍🚀 A crewed flight: people were on board.'));
    if (!pay.length) out.push(para('The catalog does not list what this launch carried.'));
    else if (total === 1) {
      const p = pay[0];
      out.push(para(`It carried one ${craftWord(p)}: ${p.name}${p.purpose && p.purpose !== 'other' ? ` (used for ${p.purpose})` : ''}, ${ownerText(p)}.`));
    } else if (pay.length === 1) {
      const p = pay[0];
      out.push(para(`It carried ${p.n} ${p.name} ${craftWord(p)}s${p.purpose && p.purpose !== 'other' ? ` (used for ${p.purpose})` : ''}, ${ownerText(p)}.`));
    } else {
      out.push(para(`It carried ${total} payloads (satellites, spacecraft or test loads):`));
      const ul = el('ul', 'card-list');
      pay.forEach((p) => ul.append(el('li', null, `${p.n > 1 ? p.n + ' × ' : ''}${p.name}${p.purpose && p.purpose !== 'other' ? ' · ' + p.purpose : ''} · ${p.who}${p.kind ? ' (' + p.kind + ')' : ''}`)));
      out.push(ul);
      if (d.pay[i].length >= 12) out.push(para('(Only the first 12 kinds are listed.)'));
    }
    if (d.kg[i]) out.push(para(`Payload weight: about ${kg(d.kg[i])}.`));
    const goal = l.dest ? `It was headed for ${PLACE_NAME[l.dest]}${l.stops.length > 1 ? ', flying past ' + l.stops.slice(0, -1).map((k) => PLACE_NAME[k]).join(' and ') + ' on the way' : ''}.`
      : ORBIT[l.orbit] ? `The goal was ${ORBIT[l.orbit]}.` : '';
    if (goal) out.push(para(goal));

    // How it went
    out.push(el('h3', 'card-h', l.ok ? (score >= 100 ? 'How it went' : 'How it went (not quite to plan)') : 'Why it failed'));
    const orb = d.orb[i];
    if (l.ok) {
      if (l.dest) out.push(para(`The ${l.rocket} worked and sent it on its way to ${PLACE_NAME[l.dest]}. (Whether the spacecraft then did its job is a separate story.)`));
      else if (orb) out.push(para(`The ${l.rocket} put it into orbit: lowest point ${fmt(orb[0])} km and highest point ${fmt(orb[1])} km above Earth, tilted ${orb[2]}° to the equator.`));
      else out.push(para(`The ${l.rocket} reached orbit.`));
      if (score < 100) out.push(para(score >= 85 ? 'The main payload was delivered, but a smaller passenger had trouble.' : 'It reached orbit, but not exactly the planned one. The orbit could still be used.'));
      const lost = pay.filter((p) => p.lostLater);
      if (lost.length) out.push(para(`The rocket did its job, but ${lost.map((p) => p.name).join(' and ')} later failed in space.`));
    } else {
      out.push(para(score > 0 ? `It reached orbit, but ${score >= 40 ? 'not an orbit the payload could use' : 'the payload was stranded, damaged or never released'}.` : 'It did not reach orbit.'));
    }
    if (d.cause[i]) out.push(para(d.cause[i]));
    if (d.note[i]) out.push(para(d.note[i]));
    if (!l.ok && !d.cause[i] && !d.note[i]) {
      // Recent failures often have no reason in the catalog yet: it is added once the cause is known
      const recent = App.launches[App.launches.length - 1].when - l.when < 0.25;
      out.push(para(recent ? 'The catalog does not say why yet. A reason is usually added once the cause is known.' : 'The catalog does not say why.'));
    }
    if (d.raw[i]) out.push(el('p', 'card-raw', `Catalog note, word for word: "${d.raw[i]}"`));

    // Facts worked out from the launch list
    const facts2 = [];
    const same = byRocket.get(l.rocket), k = same.indexOf(l) + 1;
    if (l.i === 0) facts2.push('The first orbital launch attempt in history.');
    if (k === 1) facts2.push(`The very first launch of the ${l.rocket}.`);
    else facts2.push(`The ${ordinal(k)} launch of the ${l.rocket}.`);
    if (l.ok && k > 1 && !same.slice(0, k - 1).some((x) => x.ok)) facts2.push(`The first ${l.rocket} to succeed, after ${plural(k - 1, 'failure', 'failures')}.`);
    const before = App.launches.slice(0, l.i);
    if (!before.some((x) => x.org.name === l.org.name)) facts2.push(`The first orbital launch by ${l.org.name}.`);
    else if (l.ok && !before.some((x) => x.org.name === l.org.name && x.ok)) facts2.push(`${l.org.name}'s first successful orbital launch.`);
    if (!before.some((x) => x.site === l.site)) facts2.push(`The first orbital launch from ${l.site.name}.`);
    const inYear = App.launches.filter((x) => x.year === l.year);
    facts2.push(`One of ${fmt(inYear.length)} orbital launches worldwide in ${l.year}.`);
    out.push(el('h3', 'card-h', 'Facts'));
    const ul = el('ul', 'card-list'); facts2.forEach((f) => ul.append(el('li', null, f))); out.push(ul);
    out.push(el('p', 'card-src', `Source: GCAT by Jonathan McDowell, launch ${d.tag[i]}. Explanations of the catalog's short notes are ours.`));
    return out;
  }

  // ---------- Rocket card ----------
  function rocketCard(name) {
    const D = window.LAUNCH_DETAILS, spec = D.rockets[name] || {}, story = (window.ROCKET_STORIES || {})[spec.family];
    const all = byRocket.get(name) || [];
    const ok = all.filter((l) => l.ok).length, first = all[0], last = all[all.length - 1];
    const y = App.year(), thisYear = all.filter((l) => l.year === y).length;
    const out = [];
    out.push(el('div', 'card-kicker', 'Rocket'));
    const h = el('h2', 'card-title', name); h.tabIndex = -1; out.push(h);
    const sub = [spec.maker ? `Built by ${spec.maker}` : null, story ? `Family: ${story.name}` : null].filter(Boolean).join(' · ');
    if (sub) out.push(el('p', 'card-sub', sub));

    const stats = el('div', 'stats card-stats');
    const stat = (value, label) => { const s = el('div', 'stat'); s.append(el('div', 'stat-value', value), el('div', 'stat-label', label)); stats.append(s); };
    stat(fmt(all.length), all.length === 1 ? `launch, in ${first.year}` : `launches in total, ${first.year} to ${last.year}`);
    if (y >= first.year && y <= last.year) stat(fmt(thisYear), `${thisYear === 1 ? 'launch' : 'launches'} in ${y}`);
    else {   // the year on the timeline is outside this rocket's life: show its busiest year instead
      const per = d3.rollups(all, (v) => v.length, (l) => l.year).sort((a, b) => b[1] - a[1])[0];
      stat(fmt(per[1]), `most in one year (${per[0]})`);
    }
    stat(all.length ? Math.round(1000 * ok / all.length) / 10 + '%' : '—', 'reached orbit');
    out.push(stats);
    // What the big number means (people asked: "Falcon 9: 698. 698 rockets?")
    let meaning = all.length === 1 ? `This rocket flew only once${first.ok ? ', and reached orbit.' : ', and failed.'}`
      : `"${fmt(all.length)} launches" means a ${name} lifted off ${fmt(all.length)} times. ${fmt(ok)} of them reached orbit and ${fmt(all.length - ok)} failed.`;
    if (story && story.reusable) meaning += ' Parts of this rocket land and fly again, so one booster can be counted in many launches.';
    else if (all.length > 1) meaning += ' Each launch used a new rocket.';
    out.push(el('p', 'card-explain', meaning));
    if (story) out.push(el('p', 'card-story', story.text));

    // Launches per year, as small columns (failures in red)
    if (all.length > 1) {
      out.push(el('h3', 'card-h', 'Launches per year'));
      out.push(yearChart(all));
    }

    // Size and power
    const rows = [
      ['Height', spec.m && `${spec.m} m`], ['Width', spec.d && `${spec.d} m`], ['Stages', spec.stages],
      ['Weight at liftoff', spec.t && `${fmt(spec.t)} tonnes`], ['Push at liftoff', spec.kn && `${fmt(spec.kn)} kN (about ${fmt(Math.round(spec.kn / 9.81))} tonnes of force)`],
      ['Can lift to low orbit', spec.leo && `up to ${fmt(spec.leo)} kg`], ['Can lift toward geostationary orbit', spec.gto && `up to ${fmt(spec.gto)} kg`],
    ].filter(([, v]) => v);
    if (rows.length) {
      out.push(el('h3', 'card-h', 'Size and power'));
      const dl = el('dl', 'card-facts');
      rows.forEach(([k, v]) => dl.append(el('dt', null, k), el('dd', null, String(v))));
      out.push(dl, el('p', 'card-src', 'From GCAT\'s rocket list. Where a rocket had several versions, these are the biggest numbers.'));
    }

    // Other rockets of the same family
    const family = [...byRocket.entries()].filter(([n]) => n !== name && (D.rockets[n] || {}).family === spec.family && spec.family)
      .sort((a, b) => b[1].length - a[1].length);
    if (family.length) {
      out.push(el('h3', 'card-h', `Other rockets in this family (number of launches)`));
      const wrap = el('div', 'card-chips');
      family.slice(0, 30).forEach(([n, ls]) => wrap.append(link(`${n} (${fmt(ls.length)})`, () => App.openRocket(n))));
      if (family.length > 30) wrap.append(el('span', 'card-src', `and ${family.length - 30} more`));
      out.push(wrap);
    }

    // Every launch, newest first
    out.push(el('h3', 'card-h', `Every ${name} launch, newest first (${fmt(all.length)})`));
    out.push(launchList(all.slice().reverse()));
    return out;
  }

  function yearChart(all) {
    const first = all[0].year, last = all[all.length - 1].year;
    const years = d3.range(first, last + 1).map((year) => ({year, ok: 0, bad: 0}));
    all.forEach((l) => { years[l.year - first][l.ok ? 'ok' : 'bad']++; });
    const W = 300, H = 70, max = d3.max(years, (d) => d.ok + d.bad);
    const x = d3.scaleBand().domain(years.map((d) => d.year)).range([0, W]).paddingInner(years.length > 40 ? 0.1 : 0.2);
    const y = d3.scaleLinear().domain([0, max]).range([H - 14, 14]);
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'card-chart').attr('role', 'img')
      .attr('aria-label', `Launches per year, ${first} to ${last}. Most in one year: ${max}.`);
    years.forEach((d) => {
      const g = svg.append('g');
      if (d.ok) g.append('rect').attr('x', x(d.year)).attr('width', x.bandwidth()).attr('y', y(d.ok)).attr('height', y(0) - y(d.ok)).attr('fill', '#8fb8ff');
      if (d.bad) g.append('rect').attr('x', x(d.year)).attr('width', x.bandwidth()).attr('y', y(d.ok + d.bad)).attr('height', Math.max(1, y(d.ok) - y(d.ok + d.bad) - (d.ok ? 1 : 0))).attr('fill', '#ff4d4f');
      g.append('rect').attr('x', x(d.year)).attr('width', x.step()).attr('y', 12).attr('height', H - 26).attr('fill', 'transparent')
        .append('title').text(`${d.year}: ${plural(d.ok + d.bad, 'launch', 'launches')}${d.bad ? `, ${d.bad} failed` : ''}`);
    });
    svg.append('text').attr('x', 0).attr('y', H - 2).attr('class', 'card-axis').text(first);
    if (last !== first) svg.append('text').attr('x', W).attr('y', H - 2).attr('text-anchor', 'end').attr('class', 'card-axis').text(last === App.LAST ? `${last} (so far)` : last);
    svg.append('text').attr('x', W).attr('y', 10).attr('text-anchor', 'end').attr('class', 'card-axis').text(`most in a year: ${max}`);
    const wrap = el('div', 'card-chart-wrap'); wrap.append(svg.node());
    const key = el('div', 'card-key'); key.innerHTML = '<i style="background:#8fb8ff"></i>reached orbit <i style="background:#ff4d4f"></i>failed';
    wrap.append(key);
    return wrap;
  }

  // A clickable list of launches (also used by the side panel)
  function launchList(items, limit = 400) {
    const ul = el('ul', 'missions card-missions');
    items.slice(0, limit).forEach((l) => ul.append(launchRow(l)));
    if (items.length > limit) ul.append(el('li', 'm-more', `Showing ${fmt(limit)} of ${fmt(items.length)}.`));
    return ul;
  }
  function launchRow(l, sub) {
    const li = el('li');
    const b = el('button', 'm-row'); b.title = 'Open this launch';
    const mark = el('span', l.ok ? 'ok' : 'bad', l.ok ? '✓' : '✗'); mark.title = l.ok ? 'Reached orbit' : 'Failed';
    b.append(mark, el('span', 'm-name', l.craft || (l.mission !== '-' && l.mission) || l.rocket),
      el('span', 'm-sub', sub || [l.date, l.rocket, l.org.name, l.ok ? null : 'failed'].filter(Boolean).join(' · ')));
    b.addEventListener('click', () => App.openLaunch(l));
    li.append(b);
    return li;
  }
  App.launchRow = launchRow;
  App.launchList = launchList;

  // Picking something else on the globe (a country, a site, a planet) closes the card
  App.on('change', (patch) => { if ('selected' in patch && stack.length) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && stack.length) back(); });
})();
