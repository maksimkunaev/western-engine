// node brain.mjs --check=violence — the rules of a world against its file of scenarios, rules/<world>/scenarios.txt.
// A scenario is a scene plus what must happen and what must not:
//   # its name
//   people: alice, otis  ...the lines of a scene...
//   expect: otis aim alice; otis eat bread      each must happen at some turn, in any order
//   never:  otis shoot alice                    none may happen
//   within: 6                                   turns; 20 if not said
// An item is a deed ("who action params", fewer params mean any) or a fact ("alice health well"). An empty line ends a scenario.
// Every scenario starts from the town, rules/town.txt: its lines come first, the scenario adds its own. A block marked "alone" is a whole scene by itself.
// The file says on which sub-worlds its scenarios run: "worlds: base, life". A block with no expect: and no never: is a scene to run, not a scenario: the check passes it by.
// The answer: a line per scenario with the reason when it fails, then four tables over the whole pack: reachability, usefulness, invariants, rules.
// A reason is of one of four kinds:
//   WORD       the scene uses a word the laws do not have
//   STATE      something is missing at the start: a fact no rule can make, only the scene can say it
//   NO REASON  it was possible, or could have been made possible by a deed, but no goal led there
//   WRONG      the rules gave what the scenario forbids: an unwanted deed or fact, or a deed the world refused is tried again on the next turn (refused once is fine: that is how they learn)
import { match, menu, part } from './engine.js';
import { placed, read } from './text.js';
import { json, load, scenarios, text, worldsOf } from './world.mjs';

const key = f => f.join(' ');

// one scenario → { ok, reasons, run }
function one(W, s, town) {
  let run; try { const S = W.aim(W.fill(read(`${town}\n${s.scene}`, W))); run = W.play({ ...S, turns: s.within, fixed: true }); } catch (e) { const m = e.message.split('\n')[0]; return { ok: false, reasons: [`${/have no word/.test(m) ? 'WORD     ' : 'STATE    '}  the scene cannot be read: ${m}`] }; }
  // a word some rule can make so (or, for a fact in the way, take away) is a matter of deeds; a word no rule touches only the scene can say
  const open = t => t === null || t === undefined || String(t).startsWith('?'), by = (f, side) => [...new Set(W.rules.filter(r => ['effect', 'event', 'derive'].includes(r.reading) && r[side].some(c => { const g = part(c).f; return g[1] === f[1] && (open(g[2]) || open(f[2]) || g[2] === f[2]); })).map(r => r.action ?? r.id))];
  const laws = W.rules.filter(r => r.reading === 'law'), after = run.moments.filter(m => m.t > 0), past = t => run.world.past.slice(0, t), reasons = [];
  const isDeed = x => Boolean(W.vocab.actions[x.split(/\s+/)[1]]), deeds = x => { const [me, ...did] = x.split(/\s+/), d = did.join(' '); return run.diary.filter(e => e.me === me && (e.did === d || e.did.startsWith(`${d} `))); };
  const holds = x => after.filter(m => m.all.world.some(f => key(f) === x)).map(m => m.t);
  // the turn on which the deed was nearest to possible: the fewest rules in its way
  const inTheWay = x => { const [me, action, ...params] = x.split(/\s+/), sig = W.vocab.actions[action].sig, b = { '?actor': me, ...Object.fromEntries(params.map((p, i) => [`?${sig[i]}`, p])) };
    const at = after.map(m => ({ t: m.t, stop: laws.filter(r => r.action === action && !match(r.if, m.all, past(m.t), b).length) })).sort((a, c) => a.stop.length - c.stop.length)[0];
    if (!at.stop.length) return { kind: 'NO REASON', why: `possible on turn ${at.t}, but no goal led to it` };
    const m = after.find(m => m.t === at.t), lack = at.stop.flatMap(r => r.if.filter(c => c[1] !== 'differs' && !match([c], m.all, past(m.t), b).length)).map(c => ({ c, can: by(part(c).f, part(c).not ? 'remove' : 'add') })), fixed = lack.filter(x => !x.can.length);
    const said = fixed.length ? `only the scene can say: ${fixed.map(x => key(x.c.map(t => b[t] ?? t ?? 'anything'))).join(', ')}` : lack.length ? `could be made so by: ${[...new Set(lack.flatMap(x => x.can))].join(', ')}; nobody had a reason` : '';
    return { kind: fixed.length ? 'STATE    ' : 'NO REASON', why: `nearest on turn ${at.t}, in the way: ${at.stop.map(r => `${r.id} (${r.text})`).join('; ')}${said ? ` — ${said}` : ''}` }; };
  for (const x of s.expect) { if (isDeed(x) ? deeds(x).length : holds(x).length) continue; const can = by(x.split(/\s+/), 'add'), r = isDeed(x) ? inTheWay(x) : can.length ? { kind: 'NO REASON', why: `never became so; could be made so by: ${can.join(', ')}` } : { kind: 'STATE    ', why: 'never became so, and no rule can make it so' };
    reasons.push(`${r.kind}  expected, did not happen: ${x} — ${r.why}`); }
  for (const x of s.never) {
    if (!isDeed(x)) { const t = holds(x); if (t.length) reasons.push(`WRONG      not expected, became so: ${x} — on turn ${t[0]}`); continue; }
    const d = deeds(x)[0]; if (!d) continue; const h = run.history.find(h => h.who === d.me && h.t === d.t), way = run.history.filter(g => g.who === d.me && g.goal === h?.goal).map(g => g.action).join(', ');
    reasons.push(`WRONG      not expected, happened: ${d.me} ${d.did} — on turn ${d.t}, for the goal "${h?.goal ?? '?'}", as a step of: ${way}`);
  }
  for (const [i, e] of run.diary.entries()) if (e.me && e.did.startsWith('failed: ') && run.diary.slice(0, i).some(p => p.t === e.t - 1 && p.me === e.me && p.did === e.did)) reasons.push(`WRONG      refused the turn before and tried again: ${e.me} ${e.did.slice(8)} on turn ${e.t}`);
  return { ok: !reasons.length, reasons, run };
}

// what must hold at the end of every turn
function broken(W, run) {
  const out = [], V = W.vocab, [state, dead] = V.dead;
  for (const m of run.moments) { const w = m.all.world;
    for (const [x, , kind] of w.filter(f => f[1] === 'kind')) { const at = placed(V, w, x); if (kind === 'person') { if (at.length !== 1) out.push(`turn ${m.t}: ${x} is in ${at.length} places`); } else if (at.length > 1) out.push(`turn ${m.t}: ${x} is in two places or hands at once (${at.map(key).join(', ')})`); }
    for (const [p, v] of Object.entries(W.vocab.props)) if (v.values) for (const x of new Set(w.filter(f => f[1] === p).map(f => f[0]))) { const l = w.filter(f => f[0] === x && f[1] === p); if (l.length > 1) out.push(`turn ${m.t}: ${x} ${p} has two values (${l.map(f => f[2]).join(', ')})`); }
  }
  for (const h of run.history) if (run.moments.find(m => m.t === h.t - 1)?.all.world.some(f => key(f) === `${h.who} ${state} ${dead}`)) out.push(`turn ${h.t}: ${h.who} is dead and did ${h.action}`);
  return out;
}

export function check(w, source, more = []) { // source: scenarios given as a text instead of the file · more: rules on top of the world's
  const file = `${w}/scenarios.txt`, list = source ? scenarios(source) : scenarios(text(file)).filter(s => s.expect.length || s.never.length); if (!list.length) throw new Error(`no scenarios: rules/${file}`);
  const mine = json(`${w}/rules.json`) ?? [], W = load(worldsOf(w), [], more), own = { rules: mine.map(r => r.id), actions: [...new Set(mine.filter(r => r.add?.length || r.remove?.length).flatMap(r => [].concat(r.action ?? [])))].filter(a => W.vocab.actions[a]) }, town = text('town.txt'), results = list.map(s => ({ ...s, ...one(W, s, s.alone ? '' : town) })), ran = results.filter(r => r.run);
  const out = [`CHECK ${w}: ${list.length} scenarios, rules/${file}`, ''];
  for (const r of results) out.push(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.name}`, ...r.reasons.map(x => `        ${x}`));

  // which actions were possible for somebody at the end of some turn, and which were chosen
  const possible = new Set(), chosen = new Set(), fired = Object.fromEntries(W.rules.map(r => [r.id, new Set()])), people = m => m.all.world.filter(f => f[1] === 'kind' && f[2] === 'person').map(f => f[0]);
  for (const [i, { run }] of ran.entries()) {
    for (const h of run.history) { if (h.who !== 'by itself:') { chosen.add(h.action); W.rules.filter(r => r.reading === 'law' && r.action === h.action && !r.text.endsWith('(block)')).forEach(r => fired[r.id].add(i)); } else fired[h.action]?.add(i); for (const id of h.fired ?? []) fired[id]?.add(i); }
    for (const m of run.moments) { const past = run.world.past.slice(0, m.t);
      for (const me of people(m)) for (const x of menu(W.rules, W.vocab, m.all, past, me)) possible.add(x.action);
      for (const r of W.rules) { if (r.reading === 'derive' && match(r.if, m.all, past, {}).length) fired[r.id].add(i); if (r.reading === 'law' && r.text.endsWith('(block)') && people(m).some(me => match([r.if[0].slice(1)], m.all, past, { '?actor': me }).length)) fired[r.id].add(i); } }
  }
  const stuck = ran.flatMap(r => r.run.notDone.map(x => `${x}  (${r.name.split(' ')[0]})`)), wrong = ran.flatMap(r => broken(W, r.run).map(x => `${x}  (${r.name.split(' ')[0]})`)), n = id => fired[id]?.size ?? 0, some = l => (l.length ? l.join(', ') : 'none');
  out.push('', 'REACHABILITY', `  actions of ${w} possible for nobody on any turn: ${some(own.actions.filter(a => !possible.has(a)))}`, '  goals with no way to the end:', ...(stuck.length ? [...new Set(stuck)].map(x => `    ${x}`) : ['    none']));
  out.push('', 'USEFULNESS', `  actions of ${w} possible for somebody, chosen by nobody: ${some(own.actions.filter(a => possible.has(a) && !chosen.has(a)))}`);
  out.push('', 'INVARIANTS', ...(wrong.length ? wrong.map(x => `  ${x}`) : ['  all hold: a thing is never in two places or hands, a person is in one place, a property has one value, the dead do nothing']));
  out.push('', 'RULES', `  rules of ${w} at work in no scenario: ${some(own.rules.filter(id => n(id) === 0))}`, `  in one scenario only: ${some(own.rules.filter(id => n(id) === 1))}`);
  const good = results.filter(r => r.ok).length, kinds = ['WORD', 'STATE', 'NO REASON', 'WRONG'].map(k => `${k} ${results.flatMap(r => r.reasons).filter(x => x.startsWith(k)).length}`).join(' · ');
  out.push('', `${good} of ${list.length} scenarios pass. Reasons by kind: ${kinds}`);
  return { results, good, all: list.length, text: out.join('\n') };
}
