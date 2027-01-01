// The brain. It answers two questions, keeps nothing and changes nothing: all it knows comes in the arguments. It does not know who asks: a 3D world, a 2D one, a text, a simulation.
//   laws    { rules, vocab }
//   world   { now, past, saw, log }   plain data, so it goes to a file or over the network and back
//           now: { world: facts, alice: what she knows, ... } · past: the turns before · saw: the same turns as each person knew them · log: what was done on each turn and how it ended
//   goals   [goal, ...]   of one person, first is most important; a goal is a list of facts that must become so: [['not', '?me', 'hunger', 'hungry']]
//           { always: [facts] } is a goal of the other type: it must stay so. No plan passes through a state where it is not so; when it is broken, mending it comes before everything else
//   decide(laws, world, who, goals)  → { action, params, goal, way, stuck }   what this person would do now, by what they know. action null: nothing to do · stuck: goals with no way
//           it is two steps: head(laws, world, who) → what they know · choose(laws, head, who, goals) → the deed
//   why(laws, world, fact, { who, not })  → why it is so, or not so any more: read back from the log. who: that person answers, from their own deeds and their own list
import { concluded, heads, infer, match, plan } from './engine.js';
import { createWhy } from './why.js';

// what a person has in mind: their list taken for the world, and the list itself. The list: what they remember, what the filter gives (engine.js: heads), what a rule says they know.
// No concluded word comes in from a rule: in the head it is worked out again from what the head holds, so it goes when its grounds go
export const known = (laws, w, me) => { const own = heads(laws.rules, w.now)[me]?.length ?? 0, made = concluded(laws.rules); return { world: (infer(laws.rules, w.now, w.past).all[me] ?? []).filter((f, i) => i < own || !made.has(f[1])).map(f => f.slice(0, 3)), [me]: w.now[me] ?? [] }; };

// head: what this person knows now and knew on the turns before, taken for a world of its own
export const head = (laws, w, me) => ({ now: known(laws, w, me), past: w.saw[me] ?? [] });
// a head + goals → a deed
export function choose(laws, { now: S, past }, me, goals, path = plan) {
  const mine = infer(laws.rules, S, past).all, stuck = [], holds = g => match(g, mine, past, { '?me': me }).length;
  const always = goals.filter(g => g.always), kept = always.filter(g => holds(g.always)).map(g => g.always);
  for (const goal of [...always.filter(g => !holds(g.always)), ...goals.filter(g => !g.always)]) {
    if (!goal.always && holds(goal)) { kept.push(goal); continue; }
    const way = path(laws.rules, laws.vocab, S, past, me, goal.always ?? goal, kept); if (way) return { action: way[0].action, params: way[0].params, goal, way, stuck };
    stuck.push(goal);
  }
  return { action: null, params: {}, goal: null, way: null, stuck };
}
export const decide = (laws, w, me, goals, path) => choose(laws, head(laws, w, me), me, goals, path);

export function why(laws, w, fact, opts) {
  const plain = l => l.filter(([x]) => x === 'world').map(([, f]) => f), moments = w.log.map(e => ({ t: e.t, all: infer(laws.rules, e.now, w.past.slice(0, Math.max(0, e.t - 1))).all }));
  const history = w.log.flatMap(e => [...e.events.map(x => ({ t: e.t, who: 'by itself:', action: x.id, params: {}, needs: [], fired: x.fired, add: plain(x.add), lost: plain(x.lost) })), ...Object.entries(e.acts).map(([who, a]) => ({ t: e.t, who, ...a, add: plain(a.add), lost: plain(a.lost) }))]);
  return createWhy({ rules: laws.rules, history, moments })(fact, opts);
}
