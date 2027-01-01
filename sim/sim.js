// The link between the brain and whoever shows the world. Not the brain: it only asks it. Here the laws are taken at their word: a deed changes the world exactly as the rules say.
// A world with a body of its own (3D, 2D, a player) owns the turn: dawn → for each person: ask the brain, try it there, act → dusk. Between the calls it may write into world.now what really came of it.
//   begin(facts, knows)           → world, turn 0
//   events(laws, world)           → { world, events }   what happens by itself
//   see(laws, world)              → { world, events }   what each one sees where they stand
//   morning(world, events)        → world               the turn is open · dawn(laws, world): the three in a row
//   act(laws, world, who, deed)   → { world, done }     deed: { action, params, goal } or null (did nothing, or it did not work out there). done null: the laws do not allow it
//   dusk(world)                   → world               the turn goes into the past
//   A whole turn with nobody in between is brain/top.mjs: turn
import { change, effects, infer, isVar, match, menu, mind, part } from '../brain/engine.js';
import { known } from '../brain/core.js';

export const begin = (facts, knows) => { const now = { world: facts, ...knows }; return { now, past: [], saw: Object.fromEntries(Object.keys(knows).map(x => [x, []])), log: [{ t: 0, now, events: [], acts: {} }] }; };
const all = (laws, w) => infer(laws.rules, w.now, w.past).all;

export function apply(laws, w, me, action, params = {}) {
  const facts = all(laws, w), same = p => Object.keys(p).length === Object.keys(params).length && Object.entries(p).every(([k, v]) => params[k] === v), can = menu(laws.rules, laws.vocab, facts, w.past, me).find(x => x.action === action && same(x.params)); if (!can) return null;
  const must = effects(laws.rules, action, ['law']), conditions = must.flatMap(l => l.if), hit = match(conditions, facts, w.past, can.b)[0], { state, add, lost, fired } = change(effects(laws.rules, action), w.now, facts, w.past, can.b);
  return { world: { ...w, now: state }, laws: must.map(l => l.id), needs: conditions.filter(c => c.length === 3 && c[0] !== 'not' && c[1] !== 'differs').map(c => c.map(x => hit[x] ?? x)), fired, add, lost };
}

// what happens by itself: every rule of the kind "event" whose "if" holds, one after another, each on what the one before left
export function events(laws, world) {
  let w = world; const events = [];
  for (const e of laws.rules.filter(r => r.reading === 'event')) { const { state, add, lost, fired } = change([e], w.now, all(laws, w), w.past); if (add.length || lost.length) { w = { ...w, now: state }; events.push({ id: e.id, fired, add, lost }); } }
  return { world: w, events };
}
// what everybody sees where they stand goes into their lists
export function see(laws, world) { const seen = sight(laws, world); return seen ? { world: { ...world, now: seen.state }, events: [seen.event] } : { world, events: [] }; }
// the turn is open: from here on the deeds of this turn are noted in world.turn
export const morning = (world, events) => ({ ...world, turn: { morning: world.now, events, saw: {}, acts: {} } });
export function dawn(laws, world) { const a = events(laws, world), b = see(laws, a.world), all = [...a.events, ...b.events]; return { world: morning(b.world, all), events: all }; }
// Sight, the written half of the head (the other half is the filter, engine.js: heads). Whoever and whatever stands where I stand: its visible facts take the place of all I remembered of them,
// so a fact that is gone is gone from my list too. Who I thought was here and is not: I no longer know where they are. What is out of sight stays as I last saw it, for good.
function sight(laws, w) {
  const M = mind(laws.rules); if (!M) return null; const T = w.now.world, now = { ...w.now }, add = [], lost = [], is = (f, g) => f.length === g.length && f.every((t, i) => t === g[i]);
  for (const me of Object.keys(w.now)) { if (me === 'world') continue; const p = T.find(f => f[0] === me && f[1] === M.row.where)?.[2]; if (p === undefined) continue;
    const here = new Set(T.filter(f => f[1] === M.row.where && f[2] === p && f[0] !== me).map(f => f[0])), seen = T.filter(f => here.has(f[0]) && M.visible.has(f[1])).map(f => [...f, M.row.saw]);
    const mine = w.now[me], kept = mine.filter(h => seen.some(f => is(f, h)) || (!(here.has(h[0]) && M.visible.has(h[1])) && !(h[1] === M.row.where && h[2] === p && h[0] !== me && !here.has(h[0])))), fresh = seen.filter(f => !kept.some(h => is(f, h)));
    if (kept.length === mine.length && !fresh.length) continue; now[me] = [...kept, ...fresh]; for (const h of mine) if (!kept.includes(h)) lost.push([me, h]); for (const f of fresh) add.push([me, f]); }
  return add.length || lost.length ? { state: now, event: { id: M.row.id, fired: [M.row.id], add, lost } } : null;
}
// A deed the laws of the world did not let through: its doer thought it possible, so their head and the world differ. They learn exactly that: the fact that stood in the way comes into their list, a fact they counted on and that is not so goes out of it
function learn(laws, w, me, deed) {
  const b = { '?actor': me, ...Object.fromEntries((laws.vocab.actions[deed.action]?.sig ?? []).map(s => [`?${s}`, deed.params?.[s]])) }, past = w.saw[me] ?? [];
  const truth = all(laws, w).world, head = infer(laws.rules, known(laws, w, me), past).all, fits = (f, g) => f.every((t, i) => t === null || t === undefined || isVar(t) || t === g[i]);
  let mine = w.now[me] ?? [];
  for (const c of effects(laws.rules, deed.action, ['law']).flatMap(l => l.if)) {
    const { not, was, who, f } = part(c); if (was || who !== 'world' || c[1] === 'differs' || !match([c], head, past, b).length) continue;
    const g = f.map(t => (isVar(t) ? b[t] ?? t : t)), there = truth.filter(x => fits(g, x));
    if (not) for (const x of there) { if (!mine.some(h => fits(x, h))) mine = [...mine, [...x.slice(0, 3), 'saw']]; }
    else if (!there.length && !g.some(t => t === null || isVar(t))) mine = mine.filter(h => !fits(g, h));
  }
  return mine === (w.now[me] ?? []) ? w : { ...w, now: { ...w.now, [me]: mine } };
}

export function act(laws, w0, me, deed) {
  const saw = { world: known(laws, w0, me).world }, r = deed?.action ? apply(laws, w0, me, deed.action, deed.params) : null, { world, ...done } = r ?? {}, w = deed?.action && !r ? learn(laws, w0, me, deed) : w0;
  return { world: { ...(world ?? w), turn: { ...w.turn, saw: { ...w.turn.saw, [me]: saw }, acts: r ? { ...w.turn.acts, [me]: { action: deed.action, params: deed.params ?? {}, goal: deed.goal ?? null, ...done } } : w.turn.acts } }, done: r ? done : null };
}
export const dusk = ({ turn, ...w }) => ({ ...w, past: [...w.past, turn.morning], saw: Object.fromEntries(Object.entries(w.saw).map(([x, l]) => [x, [...l, turn.saw[x] ?? { world: [] }]])), log: [...w.log, { t: w.log.length, now: w.now, events: turn.events, acts: turn.acts }] });
