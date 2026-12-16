// Shared data and state for the whole page.
// Every other file reads from window.App and listens for changes with App.on('change', fn).
(function () {
  const L = window.LAUNCHES.launches;
  const sites = window.LAUNCHES.sites;

  // Launcher groups: one color each, used everywhere.
  // first = year of the group's first launch (legend entries appear then)
  // labels = [[from year, name], ...]: a group's name can change over time (e.g. Soviet Union -> Roscosmos)
  const GROUPS = [
    {key: 'ussr_russia', labels: [[1957, 'Soviet space program'], [1992, 'Roscosmos']], about: 'Soviet and Russian space agency and military, and their state-owned launch companies', color: '#338ced'},
    {key: 'nasa', labels: [[1957, 'NASA']], color: '#5fe6fc',
      about: 'Launches run by NASA itself, such as the Space Shuttle. NASA missions flown by companies (ULA, SpaceX...) count under the company.'},
    {key: 'us_mil', labels: [[1957, 'US military']], color: '#d6d878',
      about: 'Launches run by the US Air Force, Space Force, Army and Navy. Military missions flown by companies count under the company.'},
    {key: 'spacex', labels: [[1957, 'SpaceX']], color: '#00a888'},
    {key: 'china', labels: [[1957, 'CNSA / CASC']], about: 'China\'s space agency and its state-owned rocket makers', color: '#d28e05'},
    {key: 'europe', labels: [[1957, 'CNES & ELDO'], [1975, 'ESA'], [1984, 'ESA & Arianespace']], about: 'European and French space agencies and Arianespace', color: '#e24d8b'},
    {key: 'japan', labels: [[1957, 'ISAS & NASDA'], [2003, 'JAXA']], about: 'Japan\'s space agencies and Mitsubishi Heavy Industries', color: '#0aac23'},
    {key: 'india', labels: [[1957, 'ISRO']], about: 'Indian Space Research Organisation', color: '#9887ef'},
    {key: 'companies', labels: [[1957, 'Private companies']], about: 'Private launch companies other than SpaceX', color: '#c9cfdb'},
    {key: 'others', labels: [[1957, 'Other space agencies']], about: 'Smaller national space agencies', color: '#7c8496'},
  ];
  GROUPS.forEach((g, i) => { g.first = (window.LAUNCH_DATA.years.find((y) => y[g.key] > 0) || {}).year; g.index = i; });
  // A group's name in a given year
  const groupLabel = (g, year) => g.labels.filter(([from]) => from <= year).pop()[1];

  // Which country on the map each launching organization belongs to.
  // iso = the country's number in the map file (ISO 3166 numeric).
  const STATES = {
    US: {iso: '840'}, SU: {iso: '643'}, RU: {iso: '643'}, CN: {iso: '156'},
    F: {iso: '250'}, 'I-ESA': {iso: '250'}, 'I-ELDO': {iso: '250'},
    J: {iso: '392'}, IN: {iso: '356'}, NZ: {iso: '554'}, IR: {iso: '364'}, IL: {iso: '376'},
    KR: {iso: '410'}, KP: {iso: '408'}, UK: {iso: '826'}, BR: {iso: '076'}, D: {iso: '276'},
    AU: {iso: '036'}, I: {iso: '380'},
  };
  // Friendlier names and notes for some countries.
  const COUNTRY_INFO = {
    '840': {name: 'United States'},
    '643': {name: 'Russia', note: 'Includes Soviet Union launches (1957 to 1991).'},
    '250': {name: 'France and Europe', note: 'Includes Arianespace and European Space Agency launches.'},
    '554': {name: 'New Zealand', note: 'Rocket Lab, an American-founded company, launches from New Zealand.'},
  };

  // Who launched it: {name, gov} where gov = true for governments and state-owned companies
  // kind: 'gov' = space agency, 'mil' = military, 'state' = state-owned company, 'co' = private company
  const ORGS = window.LAUNCHES.orgs.map((s) => { const [name, kind] = s.split('|'); return {name, kind}; });

  // Unpack the compact data into one object per launch.
  const launches = L.year.map((year, i) => ({
    i, year, t: L.t[i], when: year + L.t[i], date: L.date[i],
    site: sites[L.site[i]], group: L.group[i], ok: L.ok[i] === 1,
    orbit: L.orbit[i], inc: L.inc[i], rocket: L.rocket[i], mission: L.mission[i],
    iso: (STATES[L.state[i]] || {}).iso || null, state: L.state[i],
    dest: L.dest[i], stops: L.also[i] ? [...L.also[i].split(','), L.dest[i]] : [L.dest[i]], craft: L.craft[i], org: ORGS[L.org[i]],
  }));

  // Names for the organizations' countries, used in lists
  const STATE_NAMES = {
    US: 'United States', SU: 'Soviet Union', RU: 'Russia', CN: 'China', F: 'Europe (France)', 'I-ESA': 'Europe (ESA)',
    'I-ELDO': 'Europe (ELDO)', J: 'Japan', IN: 'India', NZ: 'New Zealand', IR: 'Iran', IL: 'Israel', KR: 'South Korea',
    KP: 'North Korea', UK: 'United Kingdom', BR: 'Brazil', D: 'Germany', AU: 'Australia', I: 'Italy', CYM: 'Sea Launch',
  };

  // Places beyond Earth that missions were sent to
  const PLACES = [
    {key: 'moon', name: 'The Moon'},
    {key: 'venus', name: 'Venus'},
    {key: 'mars', name: 'Mars'},
    {key: 'mercury', name: 'Mercury'},
    {key: 'sun', name: 'The Sun and deep space', note: 'Telescopes and probes parked far from Earth or circling the Sun, such as the James Webb Space Telescope.'},
    {key: 'small', name: 'Asteroids and comets'},
    {key: 'jupiter', name: 'Jupiter', note: 'Missions that flew past or orbited Jupiter, including Voyager, Galileo, Juno and Europa Clipper.'},
    {key: 'saturn', name: 'Saturn', note: 'Pioneer 11 and the two Voyagers flew past; Cassini orbited it for 13 years.'},
    {key: 'uranus', name: 'Uranus', note: 'Only one spacecraft has ever been there: Voyager 2 flew past in 1986.'},
    {key: 'neptune', name: 'Neptune', note: 'Only one spacecraft has ever been there: Voyager 2 flew past in 1989.'},
    {key: 'pluto', name: 'Pluto', note: 'New Horizons flew past in 2015. Pluto is a dwarf planet.'},
  ];

  // The two shared groups (private companies, smaller agencies) are listed by each organization's name
  const memberName = (l) => l.org.name;
  const SHARED = ['companies', 'others'].map((k) => GROUPS.findIndex((g) => g.key === k));
  // Names in each shared group, in order of first launch: {name, first}
  const members = {};
  SHARED.forEach((gi) => { members[gi] = []; });
  launches.forEach((l) => {
    if (!(l.group in members)) return;
    const n = memberName(l);
    if (!members[l.group].some((m) => m.name === n)) members[l.group].push({name: n, first: l.year});
  });
  // Each of those companies and agencies gets its own color, spread around the color wheel
  // (in order of first launch, so names that appear one after another look clearly different)
  const memberColor = {}, memberGroup = {};
  SHARED.forEach((gi) => members[gi].forEach((m) => { memberGroup[m.name] = gi; }));
  SHARED.flatMap((gi) => members[gi]).sort((a, b) => a.first - b.first).forEach((m, i) => {
    m.color = d3.hsl((i * 137.5 + 15) % 360, i % 2 ? 0.6 : 0.8, [0.62, 0.72, 0.52][i % 3]).formatHex();
    memberColor[m.name] = m.color;
  });
  // The color of one launch's line: its company or agency's own color in the shared groups, else its group's
  const colorOf = (l) => (SHARED.includes(l.group) ? memberColor[memberName(l)] : GROUPS[l.group].color);
  // Names in a shared group that have launched by a given year
  const membersBy = (g, year) => (members[g.index] || []).filter((m) => m.first <= year);
  // Which country on the map each launcher group opens when clicked (shared groups: none)
  const GROUP_ISO = {ussr_russia: '643', nasa: '840', us_mil: '840', spacex: '840', china: '156', europe: '250', japan: '392', india: '356'};

  const FIRST = launches[0].year, LAST = launches[launches.length - 1].year;

  // The three chapters of the story.
  const CHAPTERS = [
    {from: 1957, to: 1990, name: 'The Space Race', color: '#338ced',
      text: 'The US and the Soviet Union race into space. Launches jump from 3 in 1957 to 139 in 1967 and stay high through the Cold War.'},
    {from: 1991, to: 2017, name: 'The slowdown', color: '#e76624',
      text: 'The Soviet Union breaks up and space budgets shrink. Launches fall to just 54 in 2004.'},
    {from: 2018, to: LAST, name: 'The boom', color: '#00a888',
      text: 'Reusable SpaceX rockets and fast growth in China set off a surge. 2021 beats the 1967 record, and 2025 reaches 329 launches.'},
  ];

  // Simple event system so files can react to changes.
  const handlers = {};
  const App = {
    launches, sites, GROUPS, groupLabel, membersBy, memberName, memberColor, memberGroup, colorOf, SHARED, GROUP_ISO, STATE_NAMES, PLACES, STATES, COUNTRY_INFO, CHAPTERS, FIRST, LAST,
    byYear: window.LAUNCH_DATA.years,
    pos: FIRST + 0.999,     // the playhead, in years (e.g. 1969.5 = middle of 1969)
    playing: false,
    speed: 1,
    selected: null,         // null = whole world, or {type: 'country'|'site'|'place'|'org', ...}
    reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); },
    emit(evt, arg) { (handlers[evt] || []).forEach((fn) => fn(arg)); },
    set(patch) { Object.assign(App, patch); App.emit('change', patch); },
    year() { return Math.min(LAST, Math.floor(App.pos)); },
    chapter(y) { return CHAPTERS.find((c) => y >= c.from && y <= c.to); },
    // Open one organization (agency or company) in the side panel
    selectOrg(name) {
      const l = launches.find((x) => x.org.name === name);
      const note = l.org.kind === 'co' ? 'A private launch company.' : l.org.kind === 'state' ? 'A state-owned launch company.' : l.org.kind === 'mil' ? 'A military launch service.' : 'A space agency.';
      App.set({selected: {type: 'org', name, note}});
    },
    selectMember(m) { App.selectOrg(m.name); },
    countryName(iso, mapName) { return (COUNTRY_INFO[iso] || {}).name || mapName; },
    // Does a launch belong to what is selected (a country or a planet)?
    matches(l, sel = App.selected) {
      if (!sel) return true;
      if (sel.type === 'country') return l.iso === sel.iso || l.siteIso === sel.iso;
      if (sel.type === 'site') return l.site.name === sel.name;
      if (sel.type === 'place') return l.stops.includes(sel.key); // a trip can visit several planets
      if (sel.type === 'org') return l.org.name === sel.name;
      return true;
    },
  };
  window.App = App;
})();
