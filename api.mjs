// The brain and the link over HTTP, for any world that shows it: node api.mjs [port] → http://127.0.0.1:8792/flat/
// Everything is POST with JSON and answers JSON. Nothing is kept between calls: the caller holds the state and sends it back.
//   "world" is the name of a set of laws (life); "state" is { now, past, saw, log }, see brain/core.js
// THE BRAIN
//   /brain/decide  { world, state, who, goals }          → { action, params, goal, way, stuck }
//   /brain/why     { world, state, fact, who?, not? }    → why it is so
// THE LINK (sim/sim.js): the laws taken at their word
//   /sim/begin     { world, scene }                      → { state, goals, people, places }
//   /sim/dawn      { world, state }                      → { state, events }
//   /sim/act       { world, state, who, deed }           → { state, done }      deed: what decide gave, or null
//   /sim/dusk      { state }                             → { state }
//   /sim/step      { world, state, goals }               → { state, events, acts }   a whole turn at once
//   GET /sim/scenes                                      → { life: [alice, ...] }
// GET /flat/... gives the files of flat/
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORLDS, load, sceneOf, scenes, worldsOf } from './brain/world.mjs';
import { read } from './brain/text.js';
import { decide, why } from './brain/core.js';
import { act, dawn, dusk } from './sim/sim.js';
import { turn as step } from './brain/top.mjs';

const opened = {}, open = w => { if (!WORLDS.includes(w)) throw new Error(`no world "${w}". Worlds: ${WORLDS.join(', ')}`); return (opened[w] ??= load(worldsOf(w))); };
const CALLS = {
  '/brain/decide': q => decide(open(q.world), q.state, q.who, q.goals),
  '/brain/why': q => why(open(q.world), q.state, q.fact, { who: q.who ?? null, not: !!q.not }),
  '/sim/begin': q => { const W = open(q.world), S = W.aim(W.fill(read(sceneOf(q.world, q.scene), W))), { world: state, goals } = W.enter(S); return { state, goals, people: S.people, places: S.facts.filter(f => f[1] === 'kind' && f[2] === 'place').map(f => f[0]) }; },
  '/sim/dawn': q => { const r = dawn(open(q.world), q.state); return { state: r.world, events: r.events }; },
  '/sim/act': q => { const r = act(open(q.world), q.state, q.who, q.deed); return { state: r.world, done: r.done }; },
  '/sim/dusk': q => ({ state: dusk(q.state) }),
  '/sim/step': q => { const r = step(open(q.world), q.state, q.goals); return { state: r.world, events: r.events, acts: r.acts }; },
};
const FLAT = resolve(fileURLToPath(new URL('./flat/', import.meta.url))), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const send = (s, code, body, type = 'application/json') => { s.writeHead(code, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-cache' }); s.end(body); };

export const server = createServer((q, s) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (q.method === 'GET') {
    if (path === '/sim/scenes') return send(s, 200, JSON.stringify(Object.fromEntries(WORLDS.map(w => [w, scenes(w)]))));
    if (path === '/') { s.writeHead(302, { location: '/flat/' }); return s.end(); }
    const file = resolve(FLAT, `.${path.replace(/^\/flat/, '')}${path.endsWith('/') ? 'index.html' : ''}`);
    if (!path.startsWith('/flat/') || !(file + sep).startsWith(FLAT + sep) || !existsSync(file) || !statSync(file).isFile()) return send(s, 404, 'not found', 'text/plain');
    return send(s, 200, readFileSync(file), TYPE[extname(file)] ?? 'application/octet-stream');
  }
  if (q.method !== 'POST' || !CALLS[path]) return send(s, 404, JSON.stringify({ error: `no such call: ${q.method} ${path}` }));
  let t = ''; q.on('data', d => (t += d)).on('end', () => { try { send(s, 200, JSON.stringify(CALLS[path](JSON.parse(t || '{}')))); } catch (e) { send(s, 400, JSON.stringify({ error: e.message })); } });
});
if (process.argv[1] === fileURLToPath(import.meta.url)) { const port = Number(process.argv[2]) || 8792; server.listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/flat/`)); }
