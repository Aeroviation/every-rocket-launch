# Every Rocket Launch

An interactive 3D globe of every orbital rocket launch since Sputnik in 1957, about 7,400 launches.

**Open the site:** https://aeroviation.github.io/every-rocket-launch/

## What you can do

- Press play and watch the launches year by year. Dotted paths streak out of the launch sites, colored by who launched them: NASA, the US military, SpaceX, the Soviet and Russian programs, China, Europe, Japan, India, private companies and smaller space agencies.
- Drag the timeline to any year. It also shows how many launches there were each year, across the Space Race, the slowdown after the Cold War and today's boom.
- Click a country, a launch site, a company or a planet to see its launches, its busiest rockets and its success rate.
- Click any launch to read what the mission was and how it went, or why it failed, in plain English. Click any rocket name for its history, launches per year, size and power.
- Click the Moon or a planet and the camera flies there and follows it along its orbit.
- Share what you found: the address always matches what's open (for example [#launch-1969-059](https://aeroviation.github.io/every-rocket-launch/#launch-1969-059) is Apollo 11), and "Copy link" copies it.
- Search for any launch, rocket, country, launch site, company, planet or year from the top bar (press / to jump there). Launches can also be found by what they carried, like "Hubble".
- See what launched on your birthday, and on the day you were born.
- A live countdown to the next launch, with the next few after it.
- Watch the story: a two-minute film on the globe, from Sputnik to today's boom, with the camera flying to the launch pads, out to the Moon and past Jupiter.
- Works on phones and tablets too, held upright or sideways.

## How it's built

- **JavaScript** for everything on the page: the 3D scene with [globe.gl](https://github.com/vasturiano/globe.gl) and [Three.js](https://threejs.org), charts with [D3](https://d3js.org), and a small event system that keeps the globe, timeline and side panel in step.
- **GLSL** shaders for Earth's day and night sides, city lights and clouds, and the intro jet's metal finish and engine flames.
- **HTML and CSS** with no build step: the site is plain files that any web server can host.
- **Python (pandas)** scripts turn the raw launch catalog into the compact data files the site loads. They live in the private development repository.

Built by Aeroviation, working with AI coding assistants (mainly Claude by Anthropic).

## Data and credits

- Launch data: [GCAT](https://planet4589.org/space/gcat/) by Jonathan McDowell (CC BY 4.0).
- Upcoming launches: [Launch Library 2](https://thespacedevs.com/llapi) by The Space Devs.
- Earth, planet and city-light images: [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0), based on NASA images.
- Country borders: Natural Earth, through [world-atlas](https://github.com/topojson/world-atlas) (license in `data/world-atlas-LICENSE.txt`).
- Libraries: D3, globe.gl and topojson-client, with their licenses in `lib/`.

Launch paths on the globe show roughly the direction each rocket flew, not real tracking data.
