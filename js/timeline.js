// The timeline strip at the bottom: launches per year as small stacked columns.
// It is also the year slider: click or drag on it to jump to a year.
(function () {
  const box = document.getElementById('timeline');
  const fmt = d3.format(',');
  // Launches per year for whatever is selected (a country or a planet)
  function perYear(sel) {
    const m = new Map();
    for (const l of App.launches) if (App.matches(l, sel)) m.set(l.year, (m.get(l.year) || 0) + 1);
    return m;
  }

  // Launches per year for each company and smaller agency (the shared groups)
  const sharedByYear = new Map();
  for (const l of App.launches) {
    if (!App.SHARED.includes(l.group)) continue;
    const m = sharedByYear.get(l.year) || new Map(), n = App.memberName(l);
    m.set(n, (m.get(n) || 0) + 1); sharedByYear.set(l.year, m);
  }

  let x, svg, W, H, m;
  function draw() {
    W = box.clientWidth; H = box.clientHeight;
    const names = W >= 600 && H >= 60;   // chapter names above the bars, when there's room for them
    m = {t: names ? 12 : 4, r: 4, b: 18, l: 4};
    box.replaceChildren();
    svg = d3.select(box).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Launches per year, 1957 to 2026');
    const years = App.byYear;
    x = d3.scaleBand().domain(years.map((d) => d.year)).range([m.l, W - m.r]).paddingInner(0.2);
    const sel = App.selected && perYear(App.selected);
    const val = (d) => (sel ? sel.get(d.year) || 0 : d.total);
    const y = d3.scaleLinear().domain([0, d3.max(years, val) || 1]).range([H - m.b, m.t]);

    // Chapter names
    App.CHAPTERS.forEach((c) => svg.append('text').attr('class', 'tl-band').attr('x', x(c.from)).attr('y', 9).text(names ? c.name : ''));

    const g = svg.append('g');
    years.forEach((d) => {
      const col = g.append('g').attr('class', 'tl-col').attr('data-year', d.year);
      if (sel) {
        const v = val(d);
        if (v) col.append('rect').attr('x', x(d.year)).attr('width', x.bandwidth()).attr('y', y(v)).attr('height', y(0) - y(v)).attr('rx', 1.5).attr('fill', '#8fb8ff');
      } else {
        let acc = 0;
        const piece = (v, color) => {
          col.append('rect').attr('x', x(d.year)).attr('width', x.bandwidth()).attr('y', y(acc + v)).attr('height', Math.max(0, y(acc) - y(acc + v) - 0.5)).attr('fill', color);
          acc += v;
        };
        App.GROUPS.forEach((gr) => {
          if (App.SHARED.includes(gr.index)) { // companies and smaller agencies: one piece each, in its own color
            (sharedByYear.get(d.year) || new Map()).forEach((v, name) => { if (App.memberGroup[name] === gr.index) piece(v, App.memberColor[name]); });
          } else if (d[gr.key]) piece(d[gr.key], gr.color);
        });
      }
      col.append('title').text(`${d.year}: ${fmt(val(d))} launches`);
    });
    const step = W < 600 ? 20 : 10;
    svg.append('g').attr('transform', `translate(0,${H - m.b})`)
      .call(d3.axisBottom(x).tickValues(years.map((d) => d.year).filter((v) => v % step === 0)).tickSize(3));
    head = svg.append('line').attr('class', 'tl-head').attr('y1', m.t - 2).attr('y2', H - m.b);
    cols = g.selectAll('.tl-col').nodes();
    valOf = val;
    moveHead();
  }

  // Runs every frame: slides the playhead smoothly and fades in the years already passed.
  let head, cols = [], valOf;
  function moveHead() {
    if (!head) return;
    const pos = Math.min(App.pos, App.LAST + 0.999);
    const hx = m.l + (pos - App.FIRST) * x.step();
    head.attr('x1', hx).attr('x2', hx);
    const cur = App.year();
    for (const c of cols) {
      const yr = +c.getAttribute('data-year');
      const target = yr < cur ? 1 : yr === cur ? 0.25 + 0.75 * Math.min(1, (pos - cur) * 1.5) : 0.22;
      c.setAttribute('opacity', target.toFixed(3));
    }
    box.setAttribute('aria-valuenow', cur);
    box.setAttribute('aria-valuetext', `${cur}, ${fmt(valOf(App.byYear[cur - App.FIRST]))} launches`);
  }

  function yearAt(px) {
    const i = Math.round((px - m.l - x.bandwidth() / 2) / x.step());
    return Math.max(App.FIRST, Math.min(App.LAST, App.FIRST + i));
  }
  let dragging = false;
  const jump = (ev) => { const r = box.getBoundingClientRect(); App.set({pos: yearAt(ev.clientX - r.left) + 0.999, playing: false}); };
  box.addEventListener('pointerdown', (ev) => { dragging = true; box.setPointerCapture(ev.pointerId); jump(ev); });
  box.addEventListener('pointermove', (ev) => { if (dragging) jump(ev); });
  box.addEventListener('pointerup', () => { dragging = false; });
  box.addEventListener('keydown', (ev) => {
    const d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    if (d) { ev.preventDefault(); App.set({pos: Math.max(App.FIRST, Math.min(App.LAST, App.year() + d)) + 0.999, playing: false}); }
  });

  let lastSel;
  function maybeDraw(force) {
    if (force || App.selected !== lastSel) { lastSel = App.selected; draw(); } else moveHead();
  }
  App.on('change', () => maybeDraw());
  App.on('tick', () => moveHead());
  new ResizeObserver(() => maybeDraw(true)).observe(box);
})();
