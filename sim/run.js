// Many turns in a row, on top of sim.js (one turn: events → each person decides → the deed is applied). Here is only what a run needs: default properties and goals, words said from outside, the diary, when to stop.
//   const world = createWorld({ rules, vocab, defaults }) · fill(state) default properties · aim(state) default goals · play(state) · plan(state, who) · why(state, fact, { who, not })
import { change, effects, infer, key, match, plan as planLight, planWide } from '../brain/engine.js';
import { decide, known, why as ask } from '../brain/core.js';
import { begin, dawn } from './sim.js';
import { turn as step } from '../brain/top.mjs';
const list = s => s.split(/[,;]/).map(x => x.trim()).filter(Boolean), call = (a, p) => `${a}(${Object.entries(p).map(([k, v]) => `${k}: ${v}`).join(', ')})`;

export function createWorld({ rules, vocab, defaults, search }) { // search: 'wide' is the search before the light world, kept to compare
  const path = search === 'wide' ? planWide : planLight, laws = { rules, vocab };
  const goals = {}, events = rules.filter(r => r.reading === 'event'), PAST = Math.max(1, ...rules.flatMap(r => r.if.map(c => Number(/^was (\d+)$/.exec(c[0] ?? '')?.[1] ?? 1)))); // how many turns back any rule looks
  // a goal is a state as well, only a wished one. Two types: "sometimes" is made so when it is not so; "always" must stay so on every step of every plan, and when it is broken, mending it comes first
  const wish = (said, always = false) => { const name = always ? `always ${said}` : said; goals[name] = { text: `${always ? 'To stay so always' : 'To make it so'}: ${said}`, goal: list(said).map(x => x.split(/\s+/)), always }; return name; };
  // properties the state does not say; the text always wins
  function fill(S) {
    const added = S.facts.filter(f => f[1] === 'kind').flatMap(([x, , kind]) => Object.entries(defaults.properties[kind] ?? {}).filter(([r]) => !S.facts.some(f => f[0] === x && f[1] === r)).map(([r, y]) => [x, r, y]));
    return { ...S, facts: [...S.facts, ...added] };
  }
  // default goals go by the state one starts with and come first, then those of the text · first: only so many of the "sometimes" ones (0: no default goals at all) · without: none about these words
  const goalsOf = (x, facts, { first = Infinity, without = [] } = {}) => { const all = facts.filter(f => f[0] === x).flatMap(f => defaults.goals[f[1] === 'kind' ? f[2] : `${f[1]} ${f[2]}`] ?? []), fixed = g => g.when === 'always', free = g => !without.some(w => g.goal.includes(w));
    return [...(first ? all.filter(fixed).filter(free) : []), ...all.filter(g => !fixed(g)).filter((g, i) => i < first && free(g))].map(g => wish(key(g.goal), fixed(g))); };
  const aim = (S, opts) => ({ ...S, minds: Object.fromEntries(S.people.map(x => [x, [...new Set([...goalsOf(x, S.facts, opts), ...S.minds[x]])]])) });
  const start = S => ({ world: S.facts, ...Object.fromEntries(S.people.map(x => [x, (S.knows?.[x] ?? []).map(f => [...f, 'start'])])) });
  const rows = (facts, minds, knows = {}) => [...facts.map(f => ({ f, group: vocab.props[f[1]] ? 'props' : vocab.relations[f[1]] ? 'relationships' : 'other' })), ...Object.entries(knows).flatMap(([x, l]) => l.map(f => ({ f: [x, 'knows', `${key(f.slice(0, 3))}  (${f[3]})`], group: 'knows' }))), ...Object.entries(minds).flatMap(([x, l]) => l.map(g => ({ f: [x, 'goals', g], group: 'goals' })))];

  // The same knowledge and the same goals give the same answer, so it is not worked out twice (thought: the answers of this run). Nothing is remembered about what was tried: one new fact, and the person thinks again.
  // How far back "the same knowledge" reaches is said by the rules a plan reads: their longest "was"
  const back = l => Math.max(0, ...l.flatMap(c => { const n = /^was(?: (\d+))?$/.exec(c[0] === 'not' ? c[1] : c[0]); return n ? [Number(n[1] ?? 1)] : []; })), LOOK = back(rules.filter(r => r.reading !== 'event').flatMap(r => r.if)), mark = s => Object.entries(s).map(([w, l]) => w + l.map(key).sort().join()).join('|');
  // thought: the answers of this run; core.js itself keeps nothing
  const thinker = thought => (laws, w, me, goals) => {
    if (!thought) return decide(laws, w, me, goals, path);
    const look = Math.max(LOOK, back(goals.flat())), k = [me, JSON.stringify(goals), mark(known(laws, w, me)), ...(look ? w.saw[me].slice(-look) : []).map(mark)].join('\n');
    if (!thought.has(k)) thought.set(k, decide(laws, w, me, goals, path)); return thought.get(k);
  };
  // a state as it is written down → the world of turn 0 and everybody's goals, as the brain takes them
  const enter = S => { const { world: facts, ...knows } = start(S); return { world: begin(facts, knows), goals: Object.fromEntries(S.people.map(x => [x, S.minds[x].map(g => (goals[g].always ? { always: goals[g].goal } : goals[g].goal))])) }; };
  const said = (g, me) => goals[g].text.replaceAll('?me', me);

  function play(S, { view: show = null, mind = null, again = false } = {}) { // again: think every goal through on every turn, even when nothing new is known
    const think = thinker(again ? null : new Map()), { world: first, goals: wants } = enter(S), name = (me, goal) => S.minds[me][wants[me].indexOf(goal)];
    let w = first, t = 0, end = `stopped after ${S.turns} turns`; const history = [], moments = [], diary = [], seen = new Set(), last = {}, hears = S.hears ?? [];
    const print = (past, name, note, more = {}) => { const st = w.now, all = infer(rules, st, past).all; moments.push({ t, all }); show?.step({ name, note, ...more, facts: mind ? rows((all[mind] ?? []).map(f => f.slice(0, 3)), { [mind]: S.minds[mind] }) : rows(st.world, S.minds, Object.fromEntries(S.people.map(x => [x, st[x] ?? []]))) }); };
    print([], mind ? 'KNOWS' : 'START', mind ? `what ${mind} knows at the start` : 'the world and what each one knows');
    const note = (e, r) => { const plain = l => l.filter(([w]) => w === 'world').map(([, f]) => f), k = l => l.filter(([w]) => w !== 'world').map(([w, f]) => `${w} knows ${key(f.slice(0, 3))} (${f[3]})`); history.push({ ...e, add: plain(r.add), lost: plain(r.lost), fired: r.fired, knows: r.add.filter(([w]) => w !== 'world'), changed: [...plain(r.add).map(f => `+${key(f)}`), ...plain(r.lost).map(f => `-${key(f)}`), ...k(r.add).map(x => `+${x}`), ...k(r.lost.filter(([w, f]) => !r.add.some(([v, g]) => v === w && g[0] === f[0] && g[1] === f[1]))).map(x => `-${x}`)] }); };
    let quiet = 0; // turns in a row when nothing happened: only when no rule can look back past them is it really the end
    while (t < S.turns) {
      t++; const did = {}, past = w.past;
      for (const h of hears.filter(h => h.t === t)) for (const f of h.facts) w = { ...w, now: { ...w.now, [h.who]: [...(w.now[h.who] ?? []).filter(g => g[0] !== f[0] || g[1] !== f[1]), [...f, h.from]] } };
      const turn = step(laws, w, wants, think); w = turn.world;
      for (const e of turn.events) { note({ t, who: 'by itself:', action: e.id, params: {}, needs: [] }, e); const about = [...e.add, ...e.lost].filter(([x]) => x === 'world').map(([, f]) => f[0]); if (about.length) diary.push({ t, events: [e.id], about: [...new Set(about)] }); }
      for (const [me, { action, params, goal, stuck, done }] of Object.entries(turn.acts)) {
        last[me] = { stuck: stuck.map(g => name(me, g)) }; const cannot = last[me].stuck[0];
        if (!action) { did[me] = { did: cannot ? `stuck: ${said(cannot, me)}` : 'nothing to do' }; diary.push({ t, me, did: cannot ? 'stuck' : 'nothing' }); continue; }
        if (!done) { did[me] = { did: `${call(action, params)}: tried, but the world is not as they think` }; diary.push({ t, me, did: `failed: ${[action, ...Object.values(params)].join(' ')}` }); continue; }
        const why = said(name(me, goal), me); note({ t, who: me, action, params, goal: why, needs: done.needs }, done);
        diary.push({ t, me, did: [action, ...Object.values(params)].join(' ') }); did[me] = { did: call(action, params), why, laws: done.laws, effects: done.fired };
      }
      print(past, `TURN ${t}`, mind ? `what ${mind} did and knows` : 'who did what', { acts: mind ? { [mind]: did[mind] } : did, ended: [] });
      const late = hears.some(h => h.t > t), k = JSON.stringify([w.now, ...w.past.slice(-PAST)].map(s => Object.entries(s).map(([w, l]) => [w, l.map(key).sort()])));
      quiet = turn.events.length || Object.values(turn.acts).some(a => a.done) ? 0 : quiet + 1; if (quiet > PAST && !late) { end = 'nobody has anything left to do'; break; } if (seen.has(k) && !S.fixed && !late) { end = 'going in a circle: everything was exactly like this before'; break; } seen.add(k);
    }
    const mine = mind ? history.filter(h => h.who === mind) : history, story = mine.filter(h => h.changed.length).map(h => `${h.t}  ${h.who} ${call(h.action, h.params)}  ${h.changed.join('  ')}`);
    const notDone = S.people.filter(x => !mind || x === mind).flatMap(x => (S.minds[x].length ? (last[x]?.stuck ?? []).map(g => `${x} cannot: ${said(g, x)}`) : [`${x} has no goals, so does nothing: add "goal: ${x} ..." to the text`]));
    return { t, end, story, notDone, diary, history, moments, st: w.now, world: w, name };
  }
  // every goal and the steps to it, each from where the one before ends; who sees what is around them first
  function plan(S, who) {
    const { world: facts, ...lists } = start(S), st = dawn(laws, begin(facts, lists)).world.now;
    return (who ? [who] : S.people).map(me => { let s = known(laws, begin(st.world, Object.fromEntries(Object.entries(st).filter(([x]) => x !== 'world'))), me); const kept = [], out = [];
      for (const g of S.minds[me]) { const goal = goals[g].goal, want = { text: said(g, me) }; if (match(goal, infer(rules, s).all, [], { '?me': me }).length) { kept.push(goal); out.push({ want, steps: [] }); continue; } const way = path(rules, vocab, s, [], me, goal, kept); out.push({ want, steps: way && way.map(m => ({ who: me, action: m.action, params: m.params })) }); if (!way) continue; kept.push(goal);
        for (const m of way) { const r = change(effects(rules, m.action, ['effect', 'expect']), s, infer(rules, s).all, [], m.b); s = r.state; for (const [w, f] of r.add) if (w === me) s.world = [...s.world, f.slice(0, 3)]; } }
      return { me, goals: out }; });
  }
  // the brain answers with the goal itself; here it is said in words
  const why = (S, fact, opts) => { const r = play(S), tell = a => { if (a?.e && Array.isArray(a.e.goal)) a.e.goal = said(r.name(a.e.who, a.e.goal), a.e.who); a?.needs?.forEach(tell); if (a?.ended) tell(a.ended); return a; }; return { answer: tell(ask(laws, r.world, fact, opts)), guess: () => null }; };
  return { rules, vocab, goals, defaults, wish, fill, aim, enter, rows, play, plan, why };
}
