// Share links. The part of the address after # says what is open, so a link can open the site
// straight onto one launch, rocket, place or year:
//   #launch-1969-059 (GCAT's launch tag)   #rocket-falcon-9   #year-1969
//   #country-india   #site-baikonur   #org-spacex   #planet-mars   #birthday-07-16   #birthday-1969-07-16   #next-launches
//   #tour-space-race (plays the space race film)
// Only letters, digits and dashes are used, because Claude's page viewer passes nothing else.
// The address updates as you click around, and "Copy link" copies a link to the public site.
(function () {
  const PUBLIC_URL = 'https://aeroviation.github.io/every-rocket-launch/';
  const $ = (id) => document.getElementById(id);

  // "Falcon 9" -> "falcon-9", "Ariane 5G+" -> "ariane-5g-plus", "1957 ALP" -> "1957-alp"
  const slug = (s) => String(s).replace(/\+/g, ' plus').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const PLACE_SLUG = {small: 'asteroids'};   // planet keys are already short names, except this one
  const placeSlug = (key) => PLACE_SLUG[key] || key;

  // Look-up tables: link name -> thing
  const rockets = new Map(), orgs = new Map(), sites = new Map(), places = new Map();
  App.launches.forEach((l) => { rockets.set(slug(l.rocket), l.rocket); orgs.set(slug(l.org.name), l.org.name); });
  App.sites.forEach((s) => sites.set(slug(s.name), s.name));
  App.PLACES.forEach((p) => places.set(placeSlug(p.key), p.key));

  // ---------- What is open now, as a link name ----------
  let yearMoved = false;   // the address only shows the year once someone has picked one
  function launchName(l) {
    const D = window.LAUNCH_DETAILS;
    return D ? 'launch-' + slug(D.launches.tag[l.i]) : '';
  }
  function current({forCopy} = {}) {
    const c = App.openCard && App.openCard();
    if (c) return c.type === 'launch' ? launchName(c.l) : c.type === 'rocket' ? 'rocket-' + slug(c.name) : c.link || '';
    const s = App.selected;
    if (s && s.type === 'country') return 'country-' + slug(s.name);
    if (s && s.type === 'site') return 'site-' + slug(s.name);
    if (s && s.type === 'org') return 'org-' + slug(s.name);
    if (s && s.type === 'place') return 'planet-' + placeSlug(s.key);
    return (yearMoved && !App.playing) || forCopy ? 'year-' + App.year() : '';
  }

  // ---------- Keep the address in step (a moment after things settle) ----------
  let applying = false, written = location.hash.slice(1), timer = null;
  function write() {
    if (applying) return;
    const name = current();
    if (name === location.hash.slice(1)) return;
    written = name;
    try {
      if (name) location.replace('#' + name);
      else history.replaceState(null, '', location.pathname + location.search);
    } catch (e) { /* some viewers don't allow changing the address; links still work from "Copy link" */ }
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(write, 400); };
  App.on('change', (patch) => {
    if ('pos' in patch && !applying) yearMoved = true;
    if ('playing' in patch && !App.playing && App.pos > App.FIRST + 1) yearMoved = true;
    soon();
  });
  App.on('card', soon);

  // ---------- Open what a link names ----------
  async function apply(name) {
    const m = /^([a-z]+)-([a-z0-9-]+)$/.exec(name || '');
    if (!m) return;
    const [, kind, key] = m;
    applying = true;
    try {
      if (kind === 'year') {
        const y = Number(key);
        if (y >= App.FIRST && y <= App.LAST) { App.closeCard(); yearMoved = true; App.set({selected: null, playing: false, pos: y + 0.999}); }
      } else if (kind === 'launch') {
        await App.loadDetails();
        const i = window.LAUNCH_DETAILS.launches.tag.findIndex((t) => slug(t) === key);
        if (i >= 0) { const l = App.launches[i]; App.set({playing: false, pos: l.year + 0.999}); App.openLaunch(l); }
      } else if (kind === 'rocket' && rockets.has(key)) {
        App.openRocket(rockets.get(key));
      } else if (kind === 'country') {
        const c = (App.countryList || []).find((x) => slug(x.name) === key);
        if (c) App.selectCountryByIso(c.iso);
      } else if (kind === 'site' && sites.has(key)) {
        App.selectSite(sites.get(key));
      } else if (kind === 'org' && orgs.has(key)) {
        App.selectOrg(orgs.get(key));
      } else if (kind === 'planet' && places.has(key)) {
        App.selectPlace(places.get(key));
      } else if (kind === 'next' && key === 'launches') {
        App.openUpcoming();
      } else if (kind === 'tour' && key === 'space-race' && App.playTour) {
        setTimeout(() => App.playTour(), 700);   // a moment for Earth's pictures to finish loading
      } else if (kind === 'birthday') {
        const day = App.birthdayFromLink(key);   // "07-16" or "1969-07-16" (birthday.js)
        if (day) App.openBirthday(day);
      }
    } catch (e) {
      console.warn('Could not open link', name, e);
    } finally {
      written = name;
      applying = false;
    }
  }

  // A link opens the site straight on that thing, so the opening animation is skipped (it can be replayed)
  const startName = location.hash.slice(1);
  if (/^(year|launch|rocket|country|site|org|planet|birthday|next|tour)-[a-z0-9-]+$/.test(startName)) App.skipIntro = true;
  const start = () => apply(startName);
  if (App.space) start(); else App.on('space-ready', start);   // planets need the 3D scene first
  addEventListener('hashchange', () => { const n = location.hash.slice(1); if (n !== written) apply(n); });

  // ---------- "Copy link" ----------
  let toast = null, hideTimer = null;
  function say(text, url) {
    if (!toast) { toast = document.createElement('div'); toast.className = 'toast'; toast.setAttribute('role', 'status'); document.body.appendChild(toast); }
    toast.replaceChildren(document.createTextNode(text));
    if (url) {   // copying was blocked: show the link, selected, so it can be copied by hand
      const box = document.createElement('input'); box.value = url; box.readOnly = true; box.setAttribute('aria-label', 'Link');
      toast.appendChild(box); setTimeout(() => { box.focus(); box.select(); }, 0);
    }
    toast.classList.add('show');
    clearTimeout(hideTimer); hideTimer = setTimeout(() => toast.classList.remove('show'), url ? 9000 : 2500);
  }
  App.copyLink = () => {
    const url = PUBLIC_URL + '#' + current({forCopy: true});
    const copied = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(url) : Promise.reject();
    copied.then(() => say('Link copied'), () => say('Copy this link:', url));
  };
  $('shareView').addEventListener('click', App.copyLink);
  App.linkFor = current;   // used by the feature check
})();
