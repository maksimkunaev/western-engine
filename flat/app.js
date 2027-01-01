'use strict';

const $ = id => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const COLORS = ['#3b6fd8', '#d8703b', '#2f9e68', '#9a4fc4', '#c43f6e', '#2b96a8', '#8a7a2a', '#5c6375'];

let scenes = {};
let game = null;          // everything about the running scene; replaced on Start
let playing = false;

// ---- API ----

async function api(path, body) {
  const res = await fetch(path, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(path + ': ' + (json.error || res.status));
  return json;
}

// ---- words ----

const word = w => String(w).replace(/_/g, ' ');
const factText = f => f.slice(0, 3).map(word).join(' ');
const goalText = (goal, who) => goal.map(f => {
  const parts = f.map(p => p === '?me' ? who : String(p).startsWith('?') ? 'any' : p);
  return parts.map(word).join(' ');
}).join(' and ');
const deedText = d => (word(d.action) + ' ' + Object.entries(d.params || {}).map(([k, v]) => word(k) + ' ' + word(v)).join(', ')).trim();

// ---- DOM helpers ----

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, attrs);
  node.append(...children.filter(c => c !== null && c !== undefined));
  return node;
}

function svg(tag, attrs, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

function showError(err) {
  $('error').textContent = err ? err.message : '';
  if (err) { setPlaying(false); console.error(err); }
}

// ---- reading the state ----

const factsOf = (state, who) => state.now.world.filter(f => f[0] === who);
const placeOf = (state, who) => (state.now.world.find(f => f[0] === who && f[1] === 'in') || [])[2];

// ---- start ----

async function loadScenes() {
  scenes = await api('/sim/scenes');
  const worlds = Object.keys(scenes).filter(w => scenes[w].length);
  $('world').replaceChildren(...worlds.map(w => new Option(w, w)));
  fillScenes();
}

function fillScenes() {
  $('scene').replaceChildren(...(scenes[$('world').value] || []).map(s => new Option(s, s)));
}

async function start() {
  setPlaying(false);
  showError(null);
  const world = $('world').value;
  const begun = await api('/sim/begin', { world, scene: $('scene').value });
  game = {
    world, ...begun,
    blocked: new Set(),
    last: {},             // person -> what happened to them on the last turn
    busy: false,
    nodes: {}, boxes: {}
  };
  $('entries').replaceChildren();
  $('whyAnswer').textContent = 'Click a property of a person, or type three words.';
  $('whyFact').value = '';
  $('whyWho').replaceChildren(new Option('the true state', ''), ...game.people.map(p => new Option(p + ' knows', p)));
  $('step').disabled = $('play').disabled = $('whyAsk').disabled = false;
  buildMap();
  render();
}

// ---- one turn ----

async function turn() {
  const g = game;
  if (!g || g.busy) return;
  g.busy = true;
  try {
    const { world } = g;
    const dawn = await api('/sim/dawn', { world, state: g.state });
    let state = dawn.state;
    const last = {};
    for (const who of g.people) {
      const plan = await api('/brain/decide', { world, state, who, goals: g.goals[who] || [] });
      const deed = plan.action ? plan : null;
      let result = await api('/sim/act', { world, state, who, deed });
      // The wall: our world refuses any deed that moves somebody into a blocked place.
      const wall = g.people.map(p => {
        const to = placeOf(result.state, p);
        return to !== placeOf(state, p) && g.blocked.has(to) ? to : null;
      }).find(Boolean) || null;
      if (wall) result = await api('/sim/act', { world, state, who, deed: null });
      state = result.state;
      last[who] = { plan, wall, refused: Boolean(deed) && !wall && !result.done };
    }
    state = (await api('/sim/dusk', { state })).state;
    if (g !== game) return;              // another scene was started meanwhile
    g.state = state;
    g.last = last;
    addLog(dawn.events);
    render();
  } finally {
    g.busy = false;
  }
}

function setPlaying(on) {
  playing = on;
  $('play').textContent = on ? 'Pause' : 'Play';
}

async function playLoop() {
  while (playing) {
    await turn();
    await new Promise(done => setTimeout(done, Number($('speed').value)));
  }
}

let loopRunning = false;
async function togglePlay() {
  setPlaying(!playing);
  if (!playing || loopRunning) return;
  loopRunning = true;
  try { await playLoop(); } catch (err) { showError(err); } finally { loopRunning = false; }
}

// ---- map ----

function buildMap() {
  const map = $('map');
  const hatch = svg('pattern', { id: 'hatch', width: 12, height: 12, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
    svg('rect', { width: 12, height: 12, fill: '#fbeceb' }),
    svg('rect', { width: 5, height: 12, fill: '#eeb4b0' }));
  map.replaceChildren(svg('defs', {}, hatch));

  const places = game.places;
  const cols = Math.max(1, Math.ceil(Math.sqrt(places.length)));
  const rows = Math.max(1, Math.ceil(places.length / cols));
  const w = 640 / cols, h = 430 / rows;
  places.forEach((place, i) => {
    const box = { x: (i % cols) * w + 12, y: Math.floor(i / cols) * h + 12, w: w - 24, h: h - 24 };
    const label = svg('text', { x: box.x + box.w / 2, y: box.y + 22 });
    label.textContent = word(place);
    const note = svg('text', { x: box.x + box.w / 2, y: box.y + box.h - 10, class: 'note' });
    const node = svg('g', { class: 'place' },
      svg('rect', { x: box.x, y: box.y, width: box.w, height: box.h, rx: 10 }), label, note);
    node.addEventListener('click', () => {
      if (!game.blocked.delete(place)) game.blocked.add(place);
      renderPlaces();
    });
    map.append(node);
    game.boxes[place] = { ...box, node, note };
  });

  game.people.forEach((who, i) => {
    const initial = svg('text', { class: 'initial', y: 6 });
    initial.textContent = who.charAt(0).toUpperCase();
    const name = svg('text', { class: 'name', y: 34 });
    name.textContent = who;
    const node = svg('g', { class: 'person' },
      svg('circle', { r: 19, fill: COLORS[i % COLORS.length] }), initial, name);
    map.append(node);
    game.nodes[who] = node;
  });
}

function renderPlaces() {
  for (const [place, box] of Object.entries(game.boxes)) {
    const blocked = game.blocked.has(place);
    box.node.classList.toggle('blocked', blocked);
    const turned = game.people.filter(p => game.last[p]?.wall === place);
    box.note.textContent = turned.length ? 'blocked: ' + turned.join(', ') : blocked ? 'blocked' : '';
  }
}

function renderPeopleOnMap() {
  const inside = {};
  for (const who of game.people) (inside[placeOf(game.state, who)] ||= []).push(who);
  for (const [place, here] of Object.entries(inside)) {
    const box = game.boxes[place] || { x: 0, y: 0, w: 640, h: 430 };   // nowhere known: the middle of the map
    const perRow = Math.max(1, Math.floor(box.w / 56));
    const rows = Math.ceil(here.length / perRow);
    here.forEach((who, i) => {
      const inRow = Math.min(perRow, here.length - Math.floor(i / perRow) * perRow);
      const x = box.x + box.w / 2 + ((i % perRow) - (inRow - 1) / 2) * 56;
      const y = box.y + box.h / 2 + (Math.floor(i / perRow) - (rows - 1) / 2) * 58;
      game.nodes[who].style.transform = `translate(${x}px, ${y}px)`;
      game.nodes[who].classList.toggle('refused', Boolean(game.last[who]?.wall));
    });
  }
}

// ---- side panels ----

function card(who, i) {
  const props = el('div', { className: 'props' }, ...factsOf(game.state, who).map(f =>
    el('button', { title: 'Why?', onclick: () => askWhy(f.slice(0, 3), '') }, word(f[1]) + ': ' + word(f[2]))));
  const node = el('div', { className: 'card panel' }, el('h3', {}, who), props);
  node.style.borderLeftColor = COLORS[i % COLORS.length];

  const last = game.last[who];
  if (!last) return node;
  const { plan, wall, refused } = last;
  const row = (title, text, className = '') => el('div', { className: 'row ' + className }, el('b', {}, title + ': '), text);
  if (!plan.action) node.append(row('Did', 'nothing to do', 'muted'));
  else if (wall) node.append(row('Tried', deedText(plan) + ' (blocked at ' + word(wall) + ')', 'bad'));
  else if (refused) node.append(row('Tried', deedText(plan) + ' (refused by the laws)', 'bad'));
  else node.append(row('Did', deedText(plan)));
  if (plan.goal) node.append(row('For', goalText(plan.goal, who)));
  if (plan.way) node.append(row('Plan', plan.way.map(deedText).join(' → ')));
  if (plan.stuck?.length) node.append(row('Stuck', plan.stuck.map(s => goalText(s, who)).join('; '), 'bad'));
  return node;
}

function render() {
  const time = (game.state.now.world.find(f => f[0] === 'world' && f[1] === 'time') || [])[2];
  $('turn').textContent = 'Turn ' + (game.state.log.length - 1);
  $('time').textContent = time ? word(time) : '';
  $('time').classList.toggle('night', time === 'night');
  $('map').classList.toggle('night', time === 'night');
  renderPlaces();
  renderPeopleOnMap();
  $('people').replaceChildren(...game.people.map(card));
}

function addLog(events) {
  const entry = el('div', { className: 'entry' }, el('h4', {}, 'Turn ' + (game.state.log.length - 1)));
  for (const event of events) {
    const line = ([whose, fact], gone) => {
      const text = (gone ? 'no longer: ' : '') + factText(fact);
      return whose === 'world' ? text : whose + (gone ? ' drops: ' : ' learns: ') + factText(fact);
    };
    const changes = [...event.lost.filter(([w]) => w !== 'world').map(c => line(c, true)), ...event.add.map(c => line(c, false))];
    // A removed world fact is only worth a line when nothing took its place.
    for (const change of event.lost) {
      const [whose, fact] = change;
      if (whose === 'world' && !event.add.some(([w, f]) => w === whose && f[0] === fact[0] && f[1] === fact[1])) {
        changes.push(line(change, true));
      }
    }
    entry.append(el('div', { className: 'event', title: 'law ' + event.id }, changes.join('; ')));
  }
  for (const who of game.people) {
    const { plan, wall, refused } = game.last[who];
    let text = plan.action ? deedText(plan) : 'nothing';
    if (wall) text = 'BLOCKED at ' + word(wall) + ', tried ' + text;
    else if (refused) text = 'refused by the laws: ' + text;
    entry.append(el('div', { className: wall || refused ? 'bad' : plan.action ? '' : 'muted' }, el('b', {}, who + ': '), text));
  }
  $('entries').prepend(entry);
}

// ---- why ----

const bySelf = e => !game.people.includes(e.who);

function causeText(e) {
  if (bySelf(e)) return `at turn ${e.t} it happened by itself`;
  const goal = e.goal ? `, to get: ${goalText(e.goal, e.who)}` : '';
  return `at turn ${e.t} ${e.who} did "${deedText(e)}"${goal}`;
}

// A list of lines explaining one answer (or one needed fact inside it).
function explain(a) {
  const items = [];
  if (a.how === 'deed' && a.e) items.push(el('li', {}, 'Because ' + causeText(a.e) + '.'));
  if (a.how === 'law') items.push(el('li', {}, 'It follows from a law.'));
  if (a.how === 'told') items.push(el('li', {}, `${a.by} said so.`));
  if (a.how === 'start') items.push(el('li', {}, 'It was so from the start.'));
  if (a.how === 'unknown') items.push(el('li', {}, `The cause is not known${a.since === undefined ? '' : ` (so since turn ${a.since})`}.`));
  for (const law of a.laws || []) items.push(el('li', { className: 'muted' }, 'Law: ' + law.text));
  for (const need of a.needs || []) {
    if (!need.fact) continue;
    items.push(el('li', {}, 'It needed: ' + factText(need.fact), el('ul', {}, ...explain({ how: need.e ? 'deed' : need.how, ...need }))));
  }
  return items;
}

async function askWhy(fact, who) {
  const g = game;
  $('whyFact').value = fact.join(' ');
  $('whyWho').value = who;
  try {
    const query = { world: g.world, state: g.state, fact };
    if (who) query.who = who;
    const a = await api('/brain/why', query);
    if (g !== game) return;
    const subject = `"${factText(fact)}"` + (who ? `, as far as ${who} knows,` : '');
    let head;
    if (a.so === 'never') head = `${subject} is not so, and the history never had it.`;
    else if (a.so === 'over') head = `${subject} is no longer so${a.last === undefined ? '' : ` (last at turn ${a.last})`}.`;
    else head = `${subject} is so now.`;
    const lines = explain(a);
    if (a.ended?.e) {
      lines.push(el('li', {}, 'It stopped because ' + causeText(a.ended.e) + '.',
        el('ul', {}, ...explain({ laws: a.ended.laws }))));
    }
    $('whyAnswer').className = '';
    $('whyAnswer').replaceChildren(el('div', {}, head), el('ul', {}, ...lines),
      el('details', {}, el('summary', { className: 'muted' }, 'Raw answer'), el('pre', {}, JSON.stringify(a, null, 1))));
    showError(null);
  } catch (err) {
    showError(err);
  }
}

// ---- controls ----

$('world').onchange = fillScenes;
$('start').onclick = () => start().catch(showError);
$('step').onclick = () => { showError(null); turn().catch(showError); };
$('play').onclick = () => { showError(null); togglePlay(); };
$('whyForm').onsubmit = event => {
  event.preventDefault();
  const words = $('whyFact').value.trim().split(/\s+/);
  if (words.length !== 3) return showError(new Error('Type exactly three words: who what value.'));
  askWhy(words, $('whyWho').value);
};

loadScenes().catch(showError);
