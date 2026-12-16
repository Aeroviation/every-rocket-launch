// Starts everything: the play button, speed buttons, legend, chapter text and the opening slide-in.
(function () {
  const $ = (id) => document.getElementById(id);
  const YEAR_MS = 2200; // how long one year takes at Normal speed

  // Legend: one scrolling row with every launcher and its color. A name appears (with a pop)
  // in the year of its first launch. Private companies and smaller agencies are listed one by one,
  // each in its own color. Click any name to open it in the side panel.
  const btn = (text, fn) => { const b = document.createElement('button'); b.textContent = text; b.addEventListener('click', fn); return b; };
  const legendItems = [];   // {li, first, label(year), open()}
  function item(color, first, label, open, about) {
    const li = document.createElement('li'), i = document.createElement('i'), t = document.createElement('span');
    i.style.background = color; li.append(i, t); li.hidden = true; if (about) li.title = about;
    legendItems.push({li, t, first, label, open, shown: ''});
    return li;
  }
  const lis = [];
  App.GROUPS.forEach((g) => {
    if (App.SHARED.includes(g.index)) {
      for (const m of App.membersBy(g, App.LAST)) lis.push(item(App.memberColor[m.name], m.first, () => m.name, () => App.selectOrg(m.name), App.groupLabel(g, App.LAST)));
    } else {
      const iso = App.GROUP_ISO[g.key];
      lis.push(item(g.color, g.first, (y) => App.groupLabel(g, y), iso ? () => App.selectCountryByIso(iso) : null, g.about));
    }
  });
  const failLi = document.createElement('li'); const failI = document.createElement('i'); failI.style.background = '#ff4d4f';
  failLi.append(failI, document.createTextNode('Failed'));
  $('legend').replaceChildren(...lis, failLi);
  // A mouse wheel scrolls the row sideways
  $('legend').addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $('legend').scrollLeft += e.deltaY; e.preventDefault(); } }, {passive: false});
  let legendYear = null;
  function legend() {
    const y = App.year();
    if (y === legendYear) return;
    const forward = legendYear !== null && y > legendYear;
    legendYear = y;
    for (const d of legendItems) {
      const show = d.first <= y;
      const appears = show && d.li.hidden;
      if (appears && forward && !App.reduceMotion) { d.li.classList.remove('pop'); void d.li.offsetWidth; d.li.classList.add('pop'); }
      d.li.hidden = !show;
      if (appears && forward) { // slide the row along so a new name is in view
        const row = $('legend'), right = d.li.offsetLeft + d.li.offsetWidth + 30 - row.offsetLeft;
        if (right > row.scrollLeft + row.clientWidth) row.scrollTo({left: right - row.clientWidth, behavior: App.reduceMotion ? 'auto' : 'smooth'});
      }
      const label = d.label(y);
      if (label !== d.shown) { d.shown = label; d.t.replaceChildren(d.open ? btn(label, d.open) : document.createTextNode(label)); }
    }
  }
  App.on('change', legend); App.on('tick', legend);
  legend();

  // Year and chapter readout
  let shownChapter = null;
  function readout() {
    const y = App.year();
    $('year').textContent = y;
    const c = App.chapter(y);
    if (c !== shownChapter) {
      shownChapter = c;
      $('chapterName').textContent = c.name; $('chapterText').textContent = c.text;
      $('chapter').style.borderColor = c.color;
    }
  }

  // Playing
  let lastT = null;
  function frame(t) {
    if (!App.playing) return;
    if (lastT == null) lastT = t;
    const dt = Math.min(100, t - lastT); lastT = t;
    App.pos = Math.min(App.LAST + 0.999, App.pos + (dt / YEAR_MS) * App.speed);
    App.emit('tick');
    readout();
    if (App.pos >= App.LAST + 0.999) { App.set({playing: false}); return; }
    requestAnimationFrame(frame);
  }
  function setIcon() {
    $('playIcon').setAttribute('d', App.playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5v14l11-7z');
    $('play').setAttribute('aria-label', App.playing ? 'Pause' : App.pos >= App.LAST + 0.999 ? 'Replay' : 'Play');
  }
  App.on('change', (patch) => {
    if ('playing' in patch) { lastT = null; setIcon(); if (App.playing) requestAnimationFrame(frame); }
    readout();
  });

  $('play').addEventListener('click', () => {
    $('play').classList.remove('pulse');
    if (!App.playing && App.pos >= App.LAST + 0.999) App.pos = App.FIRST;
    if (!App.playing && Math.floor(App.pos) === App.year() && App.pos % 1 > 0.99) App.pos = Math.floor(App.pos); // start at the beginning of the year
    App.set({playing: !App.playing});
  });
  document.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-speed]').forEach((o) => o.classList.toggle('is-on', o === b));
    App.set({speed: Number(b.dataset.speed)});
  }));
  document.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); $('play').click(); } });

  readout(); setIcon();
  $('play').classList.add('pulse');

  // How fresh the data is: "1957 to Dec 14, 2026" under the site's name, and in the credit
  const [ly, lm, ld] = String(window.LAUNCH_DATA.lastLaunchDate || '').split(/\s+/);
  if (ly && lm && ld) {
    const last = `${lm} ${Number(ld)}, ${ly}`;
    $('dataDate').textContent = `1957 to ${last}`;
    $('creditData').textContent = `Data: GCAT by Jonathan McDowell, launches up to ${last}.`;
  }

  // The opening animation (and the panels sliding in after it) is in intro.js

  // Open/close arrows: the arrow slides its box off the screen (year left, side panel right,
  // timeline down) and a small tab at that edge brings it back
  function setHidden(id, hide) {
    const box = $(id), tab = document.querySelector(`[data-unfold="${id}"]`);
    box.classList.toggle('is-closed', hide);
    box.inert = hide;                 // hidden boxes can't be reached with the keyboard
    tab.hidden = !hide;
    (hide ? tab : box.querySelector('[data-fold]')).focus({preventScroll: true});
  }
  document.querySelectorAll('[data-fold]').forEach((b) => b.addEventListener('click', () => setHidden(b.dataset.fold, true)));
  document.querySelectorAll('[data-unfold]').forEach((b) => b.addEventListener('click', () => setHidden(b.dataset.unfold, false)));
  // Clicking a country, launch site, planet or name opens the side panel again so you can read about it
  App.on('change', (patch) => { if (patch.selected && $('panel').classList.contains('is-closed')) setHidden('panel', false); });
  // Launch and rocket cards (cards.js) open the panel too, fully on phones
  App.showPanel = () => {
    if ($('panel').classList.contains('is-closed')) setHidden('panel', false);
    if (!$('panel').classList.contains('open')) $('more').click();
  };
})();
