// "What launched on your birthday?" Pick a month and day, and if you like the year you were born,
// to see every launch on that day of the year and what flew on the day you were born.
// It opens as a card in the side panel (see App.cardTypes in cards.js), with a share link like
// #birthday-07-16 or #birthday-1969-07-16. The search box also understands dates ("jul 16 1969").
// Nothing typed here is saved or sent anywhere.
(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = d3.format(',');
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const SHORT = MONTHS.map((m) => m.slice(0, 3));
  const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const DAY_MS = 864e5;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const pad = (n) => String(n).padStart(2, '0');
  const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const dayName = ({m, d, y}) => `${MONTHS[m - 1]} ${d}${y ? ', ' + y : ''}`;

  // ---------- Launches by day of the year ----------
  // Launch dates look like "Jul 16, 1969" (world time, UTC)
  const dayOf = App.launches.map((l) => {
    const [, mon, d, y] = /^(\w{3}) (\d+), (\d{4})$/.exec(l.date);
    const m = SHORT.indexOf(mon) + 1;
    return {m, d: +d, y: +y, ms: Date.UTC(+y, m - 1, +d)};
  });
  const byDay = new Map();   // "7-16" -> launches on July 16, oldest first
  App.launches.forEach((l, i) => {
    const k = dayOf[i].m + '-' + dayOf[i].d;
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(l);
  });
  const counts = [...byDay.values()].map((ls) => ls.length);
  const first = dayOf[0], last = dayOf[dayOf.length - 1];

  // Is this a real date? (February 29 only in leap years)
  function check({m, d, y}) {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= DAYS_IN[m - 1])) return 'Pick a month and a day.';
    if (y != null && !(y >= 1900 && y <= last.y + 1)) return `The year should be between 1900 and ${last.y + 1}.`;
    if (y != null && m === 2 && d === 29 && !isLeap(y)) return `${y} had no February 29.`;
    return '';
  }

  // ---------- Reading a date someone typed (used by the search box) ----------
  // "jul 16", "July 16 1969", "16 july 1969", "1969-07-16"
  function parse(text) {
    const t = String(text).toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/[,.]/g, ' ').trim().split(/\s+/);
    const month = (w) => { const i = MONTHS.findIndex((m) => m.toLowerCase() === w || m.slice(0, 3).toLowerCase() === w || (w === 'sept' && m === 'September')); return i + 1; };
    let m = 0, d = 0, y = null, mm;
    if (t.length === 1 && (mm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t[0]))) { y = +mm[1]; m = +mm[2]; d = +mm[3]; }
    else if (t.length === 2 || t.length === 3) {
      if (month(t[0]) && /^\d{1,2}$/.test(t[1])) { m = month(t[0]); d = +t[1]; }
      else if (/^\d{1,2}$/.test(t[0]) && month(t[1])) { m = month(t[1]); d = +t[0]; }
      else return null;
      if (t.length === 3) { if (!/^\d{4}$/.test(t[2])) return null; y = +t[2]; }
    } else return null;
    const day = {m, d, y};
    return check(day) ? null : day;
  }
  App.parseBirthday = parse;
  // How many launches a date has: {onDay: launches on that day of the year, onDate: on that exact date (if a year is given)}
  App.birthdayCounts = ({m, d, y}) => {
    const ls = byDay.get(m + '-' + d) || [];
    return {onDay: ls.length, onDate: y ? ls.filter((l) => l.year === y).length : null};
  };
  App.birthdayName = dayName;

  // ---------- Opening the card ----------
  App.birthdayFromLink = (key) => {
    const mm = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(key);
    if (!mm) return null;
    const day = {m: +mm[2], d: +mm[3], y: mm[1] ? +mm[1] : null};
    return check(day) ? null : day;
  };
  App.openBirthday = ({m, d, y}) => {
    App.closeCard();
    // With a birth year, the globe and timeline go to that year too
    if (y && y >= App.FIRST && y <= App.LAST) App.set({playing: false, pos: y + 0.999});
    App.openCardOf({type: 'birthday', m, d, y, link: `birthday-${y ? y + '-' : ''}${pad(m)}-${pad(d)}`});
  };

  // ---------- The card ----------
  App.cardTypes.birthday = ({m, d, y}) => {
    const out = [], ls = byDay.get(m + '-' + d) || [];
    const tags = window.LAUNCH_DETAILS ? window.LAUNCH_DETAILS.launches.tag : [], stories = window.LAUNCH_STORIES || {};
    const day = `${MONTHS[m - 1]} ${d}`;
    out.push(el('div', 'card-kicker', 'Launches on your birthday'));
    const h = el('h2', 'card-title', dayName({m, d, y})); h.tabIndex = -1; out.push(h);

    // How busy this day of the year is
    const ok = ls.filter((l) => l.ok).length;
    const rank = 1 + counts.filter((c) => c > ls.length).length;
    out.push(el('p', null, `${plural(ls.length, 'rocket has', 'rockets have')} lifted off on ${day} since 1957, and ${ok === ls.length ? (ls.length === 1 ? 'it' : 'all of them') : fmt(ok)} reached orbit. ` +
      (rank === 1 ? 'No day of the year has seen more launches.'
        : counts.every((c) => c >= ls.length) ? 'No day of the year has seen fewer.'
        : `That makes it the ${ordinal(rank)} busiest of the ${counts.length} days of the year.`)));
    const famous = ls.find((l) => stories[tags[l.i]]);
    if (famous) {
      const box = el('div', 'card-explain');
      const b = el('button', 'card-link', `${famous.craft || (famous.mission !== '-' && famous.mission) || famous.rocket} (${famous.year})`);
      b.addEventListener('click', () => App.openLaunch(famous));
      box.append(el('b', null, 'The most famous: '), b, el('br'), document.createTextNode(stories[tags[famous.i]]));
      out.push(box);
    }

    // The day you were born
    if (y) {
      out.push(el('h3', 'card-h', 'The day you were born'));
      const ms = Date.UTC(y, m - 1, d);
      const exact = ls.filter((l) => l.year === y);
      if (ms < first.ms) {
        out.push(el('p', null, `That was before the Space Age: the first satellite, Sputnik 1, went up on ${dayName(first)}.`));
      } else if (ms > last.ms) {
        out.push(el('p', null, `That's after the newest launch in this data (${dayName(last)}).`));
      } else if (exact.length) {
        out.push(el('p', null, exact.length === 1 ? 'One rocket launched that day:' : `${fmt(exact.length)} rockets launched that day:`));
        out.push(App.launchList(exact));
      } else {
        // No launch that day: the nearest ones before and after
        let before = null, after = null;
        App.launches.forEach((l, i) => {
          if (dayOf[i].ms < ms) before = l;
          else if (!after && dayOf[i].ms > ms) after = l;
        });
        out.push(el('p', null, 'No rocket launched that day. The nearest launches:'));
        const ul = el('ul', 'missions card-missions');
        const gap = (l) => Math.round(Math.abs(dayOf[l.i].ms - ms) / DAY_MS);
        if (before) ul.append(App.launchRow(before, `${plural(gap(before), 'day', 'days')} before · ${before.date} · ${before.rocket}`));
        if (after) ul.append(App.launchRow(after, `${plural(gap(after), 'day', 'days')} after · ${after.date} · ${after.rocket}`));
        out.push(ul);
      }
    }

    out.push(el('h3', 'card-h', `Every ${day} launch, oldest first (${fmt(ls.length)})`));
    out.push(App.launchList(ls));
    const again = el('button', 'card-link', 'Try another date');
    again.addEventListener('click', () => openPicker({m, d, y}));
    out.push(el('p', 'card-src', 'Dates are in world time (UTC), so a launch late in the evening in the Americas counts on the next day.'), again);
    return out;
  };

  // ---------- The date picker (the cake button in the top bar) ----------
  const form = $('bday'), monthBox = $('bdayMonth'), dayBox = $('bdayDay'), yearBox = $('bdayYear'), err = $('bdayErr'), openBtn = $('bdayOpen');
  monthBox.append(new Option('Month', ''), ...MONTHS.map((name, i) => new Option(name, i + 1)));
  monthBox.options[0].disabled = true;
  // Only offer the days the month has
  function fillDays() {
    const keep = dayBox.value, n = DAYS_IN[monthBox.value - 1] || 31;
    dayBox.replaceChildren(new Option('Day', ''), ...Array.from({length: n}, (_, i) => new Option(i + 1, i + 1)));
    dayBox.options[0].disabled = true;
    dayBox.value = +keep <= n ? keep : '';
  }
  fillDays();
  monthBox.addEventListener('change', fillDays);
  function openPicker(day) {
    if (day) { monthBox.value = day.m; fillDays(); dayBox.value = day.d; yearBox.value = day.y || ''; }
    err.hidden = true;
    form.hidden = false;
    (monthBox.value ? dayBox : monthBox).focus();
  }
  App.openBirthdayPicker = openPicker;
  const closePicker = () => { form.hidden = true; };
  openBtn.addEventListener('click', () => (form.hidden ? openPicker() : closePicker()));
  $('bdayClose').addEventListener('click', closePicker);
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closePicker(); openBtn.focus(); } });
  document.addEventListener('pointerdown', (e) => { if (!form.hidden && !form.contains(e.target) && !openBtn.contains(e.target)) closePicker(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const yText = yearBox.value.trim();
    const day = {m: +monthBox.value, d: +dayBox.value, y: yText ? +yText : null};
    const problem = yText && !/^\d{4}$/.test(yText) ? 'Type the year as four digits, like 1999.' : check(day);
    if (problem) { err.textContent = problem; err.hidden = false; return; }
    closePicker();
    App.openBirthday(day);
  });
})();
