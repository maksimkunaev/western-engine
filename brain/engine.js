// The engine of the new format. It knows the words of a rule (knows, not, was, differs) and no word of any world.
// A state is lists of triples: { world: [[alice, in, home], ...], bob: [[alice, in, park, otis], ...] }. world is the truth; a person's list is what they know, and the fourth word is where it comes from.
// In a rule:  [x, r, y] in the world · ["knows", who, x, r, y] in the list of who, a sixth word is the source · before either of them "not" · ["was", x, r, y] so last turn, ["was 3", x, r, y] three turns running · [x, "differs", y] · ?a is anything, the same everywhere in a rule · null is anything at all
export const isVar = t => typeof t === 'string' && t[0] === '?';
export const key = f => f.join(' ');
const put = (t, b) => (isVar(t) ? b[t] ?? t : t), fill = (f, b) => f.map(t => put(t, b)), full = f => !f.some(t => t === null || isVar(t));

// a line of a rule → { not, was, who, f }: who is whose list to look in
const read = new WeakMap();
export function part(c) {
  let p = read.get(c); if (p) return p; const not = c[0] === 'not', l = not ? c.slice(1) : c, was = /^was(?: (\d+))?$/.exec(l[0] ?? ''), knows = l[0] === 'knows';
  p = { not, was: was ? Number(was[1] ?? 1) : 0, who: knows ? l[1] : 'world', f: knows ? l.slice(2) : was ? l.slice(1) : l }; read.set(c, p); return p;
}
const lay = (p, f, b) => { const out = { ...b }; for (let i = 0; i < p.length; i++) { const t = isVar(p[i]) ? out[p[i]] : p[i]; if (t === null) continue; if (t === undefined) out[p[i]] = f[i]; else if (t !== f[i]) return null; } return out; };

// the facts of a list with this word in the middle. A list only ever grows at its end, so its index grows with it. No word given: the whole list
const words = new WeakMap(), none = [];
function facts(l, r) {
  if (typeof r !== 'string' || isVar(r)) return l; let x = words.get(l); if (!x) words.set(l, x = { n: 0, by: new Map() });
  for (; x.n < l.length; x.n++) { const w = l[x.n][1], a = x.by.get(w); if (a) a.push(l[x.n]); else x.by.set(w, [l[x.n]]); }
  return x.by.get(r) ?? none;
}

// every way the conditions can be true. past: the states of the turns before, the last one at the end. soft: the light world of light() below, where "not" is read more freely
export function match(conds, S, past = [], b = {}, soft = null) {
  const order = c => (part(c).not || c[1] === 'differs' ? 1 : 0); let all = [b]; // what is denied is looked at last, when the names are known
  for (const c of [...conds].sort((x, y) => order(x) - order(y))) {
    if (c[1] === 'differs') { all = all.filter(b => put(c[0], b) !== put(c[2], b)); continue; }
    const { not, was, who, f } = part(c), now = was ? past.slice(-was) : [not && soft ? soft.base : S], earlier = now.slice(0, -1), next = [];
    for (const b of all) {
      const whose = put(who, b), lists = isVar(whose) ? Object.keys(S).filter(w => w !== 'world') : [whose], hits = [];
      if (now.length >= (was || 1)) for (const w of lists) for (const g of facts(now.at(-1)[w] ?? [], put(f[1], b))) { const x = lay(f, g, isVar(who) ? { ...b, [who]: w } : b); if (x && earlier.every(s => (s[w] ?? []).some(h => lay(fill(f, x), h, {})))) hits.push(x); if (x && not && hits.length) break; }
      if (not) { if (!hits.length || (soft && !was && soft.may(whose, fill(f, b)))) next.push(b); } else next.push(...hits);
    }
    all = next; if (!all.length) break;
  }
  return all;
}

const same = (f, g) => f.every((t, i) => t === null || isVar(t) || t === g[i]), has = (l, f) => l.some(g => g.length === f.length && f.every((t, i) => t === g[i]));
// ── Conclusions (derive), and "not" over a conclusion ──
// A conclusion is never stored: infer() works all of them out again from the state it is given, every time. Inside one such working-out facts are only added, never taken back.
// So a rule that says "not X" must be asked only after everything that can conclude X has finished. Example, in this order in the file:
//     harmless:  person, not lawless   → harmless
//     menacing:  person, not harmless  → menacing
//     lawless:   morality low          → lawless
//   Read top to bottom, cruel Otis comes out harmless (nobody has said "lawless" yet) and then lawless as well. Right is: lawless first, so not harmless, so menacing.
// The order of rules in the file therefore means nothing. layers(rules) reads the order from the words of the rules alone, once per table, as stratified axioms do in PDDL 2.2:
//   rule A rests on rule B when A reads a word B concludes; if it reads it under "not", A goes one layer above B.
//   Above: layer 1 lawless · layer 2 harmless · layer 3 menacing. infer() then runs layer after layer, each to its end (grow).
// When the words give no order, a conclusion rests on its own "not" (a unless b, b unless a): an error that names the rules. A rule with ?r in the place of a word reads every word,
// so next to a "not" over a conclusion it is such an error too: name the word.
// The light world (soft) reads every "not" in its base and never in what is being concluded, so there the order never mattered.
// layers → [[rules of layer 1], [of layer 2], ...]
const laid = new WeakMap();
export function layers(rules) {
  if (laid.has(rules)) return laid.get(rules);
  const derive = rules.filter(r => r.reading === 'derive'), any = t => t === null || isVar(t), mind = c => part(c).who !== 'world', word = c => part(c).f[1];
  // what a rule rests on: the rules that conclude a word it reads now (not "was": the past is whole already), the world and people's lists apart
  const rests = new Map(derive.map(r => [r, r.if.filter(c => !part(c).was && word(c) !== 'differs').flatMap(c => derive.filter(q => q.add.some(a => mind(a) === mind(c) && (any(word(a)) || any(word(c)) || word(a) === word(c)))).map(q => ({ q, not: part(c).not })))]));
  const reach = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), rests.get(a).some(e => reach(e.q, b, seen))));
  const odd = derive.filter(r => rests.get(r).some(e => e.not && reach(e.q, r))); // a rule that denies what rests on itself
  if (odd.length) throw new Error(`conclusions in a circle: ${odd.map(r => `"${r.id}"`).join(', ')} say "not" of what rests on themselves. A rule with ?r in the place of a word reads every word: name the word`);
  const at = new Map(derive.map(r => [r, 0])); for (let moved = true; moved;) { moved = false; for (const r of derive) for (const { q, not } of rests.get(r)) { const n = at.get(q) + (not ? 1 : 0); if (at.get(r) < n) { at.set(r, n); moved = true; } } }
  let out = []; for (const r of derive) (out[at.get(r)] ??= []).push(r); out = out.filter(Boolean);
  laid.set(rules, out); return out;
}
const copy = S => Object.fromEntries(Object.entries(S).map(([w, l]) => [w, [...l]]));
// these rules on out until nothing new comes. A "not" is read in out itself, or where soft says
function grow(derive, out, past, soft, from = []) {
  for (let grew = true; grew;) {
    grew = false;
    for (const r of derive) for (const b of match(r.if, out, past, {}, soft)) for (const c of r.add) { const { who, f } = part(c), w = put(who, b), g = fill(f, b); if (!full(g) || isVar(w) || (out[w] ??= []).some(h => same(g.slice(0, 3), h))) continue; out[w].push(g); from.push({ who: w, fact: g, law: r, of: r.if.filter(c => !part(c).not && c[1] !== 'differs').map(c => fill(c, b)) }); grew = true; }
  }
  return { all: out, from };
}
// ── The head: a filter ──
// What a person knows by themselves is not a conclusion and not a deed: it is a part of the written facts, put into their list. All about oneself, and every word that is common.
// The words of the filter are named by one row of the rules, "reading": "mind": { where, visible, common, self, saw }. A word is marked by a fact with no conditions: [in, visible, yes].
// What is seen where one stands is written into the list by whoever runs the turn (sim.js: sight), since it must be remembered after one has left.
// Conclusions are never put into a head: they are worked out in it, by the same rules, from what the head holds.
const minds = new WeakMap(), made = new WeakMap();
export function mind(rules) {
  if (minds.has(rules)) return minds.get(rules);
  const row = rules.find(r => r.reading === 'mind'), marks = rules.filter(r => r.reading === 'derive' && !r.if.length).flatMap(r => r.add), of = w => new Set(marks.filter(f => f[1] === w).map(f => f[0]));
  const out = row ? { row, visible: of(row.visible), common: of(row.common) } : null; minds.set(rules, out); return out;
}
// the words that are concluded about the world, and so never written
export function concluded(rules) { if (!made.has(rules)) made.set(rules, new Set(rules.filter(r => r.reading === 'derive').flatMap(r => r.add.filter(c => part(c).who === 'world').map(c => part(c).f[1])).filter(w => !isVar(w)))); return made.get(rules); }
// the state with every list filled by the filter
export function heads(rules, S) {
  const M = mind(rules), out = copy(S); if (!M) return out;
  for (const me of Object.keys(out)) if (me !== 'world') for (const f of S.world ?? []) if ((f[0] === me || M.common.has(f[1])) && !out[me].some(h => same(f, h))) out[me].push([...f, f[0] === me ? M.row.self : M.row.common]);
  return out;
}
// the state as each one knows it (the filter) and everything that follows from it (derive); from: which rule gave what. The order of the rules in the file means nothing
export function infer(rules, S, past, soft) {
  if (soft) return grow(rules.filter(r => r.reading === 'derive'), heads(rules, S), past, soft); // the light world reads every "not" in its base: no order to keep
  const out = heads(rules, S), from = []; for (const l of layers(rules)) grow(l, out, past, undefined, from); return { all: out, from };
}
// rules that change something, all at once: first everything they take away, then everything they give
export function change(effects, S, all, past, b = {}) {
  const gone = [], add = [], fired = [];
  for (const e of effects) { const hits = match(e.if, all, past, b), n = add.length + gone.length; for (const x of hits) { for (const c of e.remove) gone.push([put(part(c).who, x), fill(part(c).f, x)]); for (const c of e.add) { const f = fill(part(c).f, x); if (full(f)) add.push([put(part(c).who, x), f]); } } if (add.length + gone.length > n) fired.push(e.id); }
  const next = Object.fromEntries(Object.entries(S).map(([w, l]) => [w, l.filter(f => !gone.some(([g, p]) => g === w && same(p, f)))]));
  for (const [w, f] of add) if (!has(next[w] ??= [], f)) next[w].push(f);
  const diff = (A, B) => Object.keys(A).flatMap(w => A[w].filter(f => !has(B[w] ?? [], f)).map(f => [w, f]));
  return { state: next, add: diff(next, S), lost: diff(S, next), fired };
}

// what who can do: the laws of an action must all hold
export function menu(rules, vocab, all, past, who, soft) {
  return Object.entries(vocab.actions).flatMap(([action, { sig }]) => { const seen = new Set(); return match(rules.filter(r => r.reading === 'law' && r.action === action).flatMap(r => r.if), all, past, { '?actor': who }, soft).flatMap(b => { const params = Object.fromEntries(sig.map(s => [s, b[`?${s}`]])), k = JSON.stringify(params); if (seen.has(k) || Object.values(params).includes(undefined)) return []; seen.add(k); return [{ action, params, b: { '?actor': who, ...Object.fromEntries(sig.map(s => [`?${s}`, params[s]])) } }]; }); });
}
export const effects = (rules, action, kinds = ['effect']) => rules.filter(r => r.action === action && kinds.includes(r.reading));

// The light world, to see how far a goal is: facts only come, nothing goes, and what a deed could take away is noted, so that a "not" can come true.
// → after how many layers of deeds the goal holds; Infinity: never, or not within deep. Whatever is possible in the world is possible here, so it never says "never" of a way that exists, and never counts more steps than the shortest way has
function light(rules, vocab, base, past, me, goal, deep) {
  const have = Object.fromEntries(Object.entries(base).map(([w, l]) => [w, [...l]])), gone = {}, noted = new Set(), follows = rules.filter(r => r.reading === 'derive').flatMap(r => r.add.map(c => [part(c).who, ...part(c).f.slice(0, 3)]));
  const any = t => t === null || isVar(t), meet = (p, q) => [0, 1, 2].every(i => any(p[i]) || any(q[i]) || p[i] === q[i]), fits = (p, g) => { const m = {}; return p.every((t, i) => { const x = g[i]; if (any(x) || t === null) return true; if (!isVar(t)) return t === x; m[t] ??= x; return m[t] === x; }); };
  // "not f" may be true: something could take such a fact away, or it is a conclusion, and a conclusion goes when its grounds go
  const soft = { base, may: (w, f) => isVar(w) || (gone[w] ?? []).some(q => meet(f, q)) || follows.some(a => (w !== 'world' || !isVar(a[0])) && fits(a, [w, ...f])) }; // a conclusion written into somebody's list is never one about the world
  for (let d = 0; ; d++) {
    const all = infer(rules, have, past, soft).all; if (match(goal, all, past, { '?me': me }, soft).length) return d; if (d >= deep) return Infinity;
    let grew = false; const come = (w, f) => { if (!has(have[w] ??= [], f)) { have[w].push(f); grew = true; } }, go = (w, f) => { const k = `${w} ${key(f)}`; if (!noted.has(k)) { noted.add(k); (gone[w] ??= []).push(f); grew = true; } };
    for (const m of menu(rules, vocab, all, past, me, soft)) for (const e of effects(rules, m.action, ['effect', 'expect'])) for (const x of match(e.if, all, past, m.b, soft)) {
      for (const c of e.remove) { const w = put(part(c).who, x), f = fill(part(c).f, x); go(w, f); if (w === me) go('world', f.slice(0, 3)); }
      for (const c of e.add) { const w = put(part(c).who, x), f = fill(part(c).f, x); if (!full(f) || isVar(w)) continue; come(w, f); if (w === me) come('world', f.slice(0, 3)); }
    }
    if (!grew) return Infinity;
  }
}

// The shortest way to a goal in one's own thoughts. S: what they know, as if it were the world. kept: what must stay true all the way
// Here "expect" rules work too: what one may hope for from a deed (ask, and you may get an answer). In the world they do nothing
// Layer by layer, as planWide, but a state from which the goal is too far for the steps that are left (light) is not followed. First with as many steps as the light world needs, then one more, and so on: the way found is the one planWide finds
export function plan(rules, vocab, S, past, me, goal, kept = [], deep = 8, most = 3000) {
  const id = s => Object.entries(s).map(([w, l]) => w + l.map(key).sort().join()).join('|'), far = new Map(), left = (k, all) => { if (!far.has(k)) far.set(k, light(rules, vocab, all, past, me, goal, deep)); return far.get(k); }, start = infer(rules, S, past).all;
  for (let steps = Math.max(1, left(id(S), start)); steps <= deep; steps++) {
    const seen = new Set([id(S)]); let front = [{ s: S, now: start, path: [] }]; // now: the state with all that follows from it, worked out once
    for (let d = 0; d < steps && front.length; d++) {
      const next = [];
      for (const { s, now, path } of front) for (const m of menu(rules, vocab, now, past, me)) {
        const r = change(effects(rules, m.action, ['effect', 'expect']), s, now, past, m.b), n = r.state;
        for (const [w, f] of r.lost) if (w === me) n.world = n.world.filter(g => !same(f.slice(0, 3), g)); for (const [w, f] of r.add) if (w === me && !has(n.world, f.slice(0, 3))) n.world = [...n.world, f.slice(0, 3)]; // what one learns, one takes for true
        const k = id(n); if (seen.has(k)) continue; seen.add(k); const all = infer(rules, n, past).all, way = [...path, m];
        if (kept.some(g => !match(g, all, past, { '?me': me }).length)) continue; if (match(goal, all, past, { '?me': me }).length) return way;
        if (seen.size > most) return null; if (d + 1 + left(k, all) <= steps) next.push({ s: n, now: all, path: way });
      }
      front = next;
    }
  }
  return null;
}

// The search before light(): the same shortest way, found by trying everything, layer by layer. Kept to compare: node brain.mjs ... --search=wide
export function planWide(rules, vocab, S, past, me, goal, kept = [], deep = 8, most = 3000) {
  const id = s => Object.entries(s).map(([w, l]) => w + l.map(key).sort().join()).join('|'), seen = new Set([id(S)]); let front = [{ s: S, now: infer(rules, S, past).all, path: [] }]; // now: the state with all that follows from it, worked out once
  for (let d = 0; d < deep && front.length; d++) {
    const next = [];
    for (const { s, now, path } of front) for (const m of menu(rules, vocab, now, past, me)) {
      const r = change(effects(rules, m.action, ['effect', 'expect']), s, now, past, m.b), n = r.state;
      for (const [w, f] of r.lost) if (w === me) n.world = n.world.filter(g => !same(f.slice(0, 3), g)); for (const [w, f] of r.add) if (w === me && !has(n.world, f.slice(0, 3))) n.world = [...n.world, f.slice(0, 3)]; // what one learns, one takes for true
      const k = id(n); if (seen.has(k)) continue; seen.add(k); const all = infer(rules, n, past).all, way = [...path, m];
      if (kept.some(g => !match(g, all, past, { '?me': me }).length)) continue; if (match(goal, all, past, { '?me': me }).length) return way;
      if (seen.size > most) return null; next.push({ s: n, now: all, path: way });
    }
    front = next;
  }
  return null;
}
