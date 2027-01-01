// Printing only: the brain (brain.mjs) gives plain steps, this file shows them. It decides nothing.
// Every step is one row of the same table: PRESET or PARSED → DEFAULTS → LAWS → TURN 1 → TURN 2 ...
// steps()  compares a step with the one before: + new, - gone; and keeps the columns.
// wrap()   is optional: it sorts, leaves out and highlights. Without its flags nothing is left out.
// table()  prints what it gets.
// A step: { name, note, facts: [{ f, group, law? }], acts: { who: { did, why, laws, effects } }, ended: [fact], missing: { who: text } }
export const GROUPS = ['props', 'relationships', 'other', 'knows', 'goals', 'conclusions'];
const key = f => f.join(' '), COLOR = { '+': '\x1b[32m', '-': '\x1b[31m', '!': '\x1b[1m' };

// An object is whatever has a kind. A new one gets a new column at the end; one that disappears keeps its column, marked "gone", so the others never move
export function steps(view) {
  let was = null; const order = new Map(), id = o => key(o.f);
  return { ...view, step({ facts, acts = {}, ended = [], missing = {}, ...T }) {
    const kinds = facts.filter(o => o.f[1] === 'kind'), here = new Set(kinds.map(o => o.f[0])), old = new Set(was?.map(id)), now = new Set(facts.map(id)); kinds.forEach(o => order.has(o.f[0]) || order.set(o.f[0], o.f[2]));
    const all = was ? [...facts.map(o => (old.has(id(o)) ? o : { ...o, mark: '+' })), ...was.filter(o => !now.has(id(o))).map(o => ({ ...o, mark: '-' }))] : facts, first = !was; was = facts;
    view.step({ ...T, first, acts, ended, missing, objects: [...order].map(([x, kind]) => ({ x, kind, gone: !here.has(x) })), facts: all.filter(o => order.has(o.f[0])), loose: all.filter(o => !order.has(o.f[0]) && (first || o.mark)) });
  } };
}

// short: people first, then only what changed · objects, only: names of objects and of facts (or groups) to show
export function wrap(view, { short = false, objects = null, only = null }) {
  return { ...view, step(T) {
    const person = o => o.kind === 'person', facts = T.facts.filter(o => (!short || T.first || o.mark) && (!only || only.includes(o.f[1]) || only.includes(o.group)));
    const order = (short ? [...T.objects.filter(person), ...T.objects.filter(o => !person(o))].filter(o => T.acts[o.x] || T.missing[o.x] || facts.some(f => f.f[0] === o.x)) : T.objects).filter(o => !objects || objects.includes(o.x));
    view.step({ ...T, facts, objects: order, loose: short || objects || only ? [] : T.loose });
  } };
}

export function table({ rules, color = false, width = process.stdout.columns || 150 }) {
  const used = new Set(), law = new Map(rules.map(r => [r.id, r])), ids = l => { l.forEach(i => used.add(i)); return l.join(' '); }, HEAD = 12;
  const cell = (T, { x, gone }) => {
    const out = gone ? [['-', 'gone']] : [];
    for (const g of GROUPS) { const l = T.facts.filter(o => o.f[0] === x && o.group === g); if (l.length) out.push([' ', g], ...l.map(o => [o.mark ?? ' ', `${o.mark ?? ' '} ${g === 'goals' ? o.f[2] : `${o.f[1]} ${o.f[2]}`}${o.law ? `  ${ids([o.law])}` : ''}`])); }
    if (T.missing[x]) out.push(['!', 'MISSING'], ['!', `  ${T.missing[x]}`]);
    const a = T.acts[x]; if (a) out.push([' ', 'action'], ['!', `  ${a.did}`], ...(a.why ? [[' ', `  why: ${a.why}`]] : []), ...(a.laws?.length ? [[' ', `  allowed by: ${ids(a.laws)}`]] : []), ...(a.effects?.length ? [[' ', `  changed by: ${ids(a.effects)}`]] : []));
    return out;
  };
  return {
    step(T) {
      const cols = T.objects, wide = width - HEAD - 2, per = Math.max(1, Math.min(cols.length, Math.floor(wide / 33))), W = Math.min(60, Math.floor(wide / per) - 3);
      const paint = (c, s) => (color && COLOR[c] ? `${COLOR[c]}${s}\x1b[0m` : s), row = (head, l) => console.log([head.padEnd(HEAD), ...l].join(' │ ').trimEnd());
      const end = (c, n) => console.log([c.repeat(HEAD), ...Array(n).fill(c.repeat(W))].join(c === '═' ? '═╪═' : '─┼─')), label = [T.name, ...(T.note.match(new RegExp(`.{1,${HEAD}}(?=\\s|$)`, 'g')) ?? []).map(s => s.trim())];
      if (T.first) end('═', per);
      if (!cols.length) { console.log(`${label[0].padEnd(HEAD)} │ nothing changed`); end('═', 1); }
      for (let i = 0; i < cols.length; i += per) {
        const g = cols.slice(i, i + per), cells = g.map(o => [['!', o.x.toUpperCase()], ...cell(T, o)].flatMap(([c, s]) => s.match(new RegExp(`.{1,${W}}(?=\\s|$)|.{1,${W}}`, 'g')).map(p => [c, p]))), side = i ? [] : label;
        for (let k = 0; k < Math.max(side.length, ...cells.map(c => c.length)); k++) row(side[k] ?? '', cells.map(c => paint(c[k]?.[0], (c[k]?.[1] ?? '').padEnd(W))));
        end(i + per >= cols.length ? '═' : '─', g.length);
      }
      if (T.ended.length) console.log(`ended by itself: ${T.ended.map(key).join(', ')}`);
      if (T.loose.length) console.log(`facts about words, not objects: ${T.loose.map(o => `${o.mark === '-' ? '- ' : ''}${key(o.f)}`).join(', ')}`);
    },
    // every law whose number was printed above, once, with its text
    laws() {
      const title = { law: 'ALLOW OR FORBID an action (law)', effect: 'CHANGE the state after an action (effect)', derive: 'CONCLUDE from the state (derive)' };
      for (const [r, name] of Object.entries(title)) { const l = [...used].map(i => law.get(i)).filter(x => x?.reading === r); if (l.length) console.log(`\n${name}: ${l.length} of ${rules.filter(x => x.reading === r).length}\n${l.map(x => `  ${x.id.padEnd(5)} ${x.action ? `${x.action}: ` : ''}${x.text}${x.scope === 'mind' ? '  (own character, not the world)' : ''}`).join('\n')}`); }
    },
  };
}

// The answer to --why as text. who: whose answer it is (null: the world); guess(event) → the aim of another, as the one asked would guess it; deep: also the earlier deeds that made it possible
export function because(fact, not, a, { who, guess, deep }) {
  const say = f => f.map(t => (t?.[0] === '?' ? 'someone' : t)).join(' '), low = s => s[0].toLowerCase() + s.slice(1), call = (n, p) => `${n}(${Object.entries(p).map(([k, v]) => `${k}: ${v ?? '?'}`).join(', ')})`, law = l => `law ${l.id}: ${l.text}`;
  const aim = e => { if (e.goal) return `, ${low(e.goal)}`; const g = guess(e); return g ? `, perhaps ${low(g)}` : who ? ', the aim is not known' : ''; }, deed = e => (e.who === 'by itself:' ? `turn ${e.t}, by itself` : `turn ${e.t}, ${e.who} ${call(e.action, e.params)}${aim(e)}`);
  const tree = (l, pad) => l.flatMap(n => [`${pad}${say(n.fact)}: ${deed(n.e)}`, ...tree(n.needs, `${pad}  `)]), out = [`WHY ${not ? 'not ' : ''}${say(fact)}?  ${who ? `${who} answers` : 'the world answers'}`];
  const made = () => out.push(`Certain: ${deed(a.e)}`, ...a.laws.map(l => `  ${law(l)}`), ...(deep && a.needs.length ? ['  possible only because', ...tree(a.needs, '    ')] : []));
  if (a.so === 'never') return [...out, not ? `It never was so${who ? `, as far as ${who} knows` : ''}.` : who ? `Do not know: ${who} knows nothing of it.` : 'It is not so and never was.'].join('\n');
  if (not) { if (a.so === 'now') out.push('But it is so.'); else if (a.how === 'deed') made(); else out.push(`${who ? 'Do not know' : 'It passed by itself'}: it was so until turn ${a.last}.`); return out.join('\n'); }
  if (a.how === 'deed') made();
  else if (a.how === 'law') out.push(`Certain: it follows from ${law(a.law)}`, ...a.grounds.map(g => `  ${say(g.fact)}${g.e ? `: ${deed(g.e)}` : g.law ? `: ${law(g.law)}` : ''}`));
  else if (a.how === 'told') out.push(`Told by ${a.by}; ${who} did not see how it came about.`);
  else {
    out.push(a.how === 'start' ? `Do not know what made it so: ${who ? `${who} knew it` : 'it was so'} from the start.` : `Do not know: ${who ? `${who} found it so in turn ${a.since} and did not see how it came about` : `it is so since turn ${a.since}, and no deed made it so`}.`);
    const open = a.ways.filter(w => !w.never.length), shut = a.ways.filter(w => w.never.length);
    if (open.length) out.push('Possible:', ...open.map(w => `  ${w.who ?? 'someone'} ${call(w.action, w.params)}${w.signs.length ? `  for: ${w.signs.map(say).join(', ')}` : ''}${w.against.length ? `  against: no "${w.against.map(say).join('", no "')}"` : ''}`));
    if (shut.length) out.push('Ruled out:', ...shut.map(w => `  ${w.action}: would have left "${w.never.map(say).join('", "')}"`));
  }
  if (a.so === 'over') out.push(a.ended ? `Not so any more: ${deed(a.ended.e)}` : `Not so any more${a.last === null ? '' : ` after turn ${a.last}`}.`);
  return out.join('\n');
}

// The answer to --plan as text: each goal and the steps to it
export function advice(l, me) {
  const call = (n, p) => `${n}(${Object.entries(p).map(([k, v]) => `${k}: ${v}`).join(', ')})`; let n = 0;
  return [`PLAN by ${me}`, ...(l.length ? l.flatMap(({ want, steps }) => ['', want.text, ...(steps ? (steps.length ? steps.map(s => `  ${++n}  ${s.who} ${call(s.action, s.params)}`) : ['  already so, as far as they see']) : ['  no way that they see'])]) : ['', `${me} has no goals here.`])].join('\n');
}

// The last lines of every run: what each person did, in order; a new line when something happens by itself
export function deeds({ diary, people, rules }) {
  const law = new Map(rules.map(r => [r.id, r])), out = ['WHO DID WHAT, IN ORDER'];
  for (const x of people) {
    const lines = [[]];
    for (const e of diary) { if (e.events) { if (!e.about || e.about.includes(x) || !e.about.some(y => people.includes(y))) lines.push([`(${e.events.map(i => law.get(i).text).join('; ')})`]); } else if (e.me === x) { const l = lines.at(-1), last = l.at(-1); if (last?.did === e.did) last.n++; else l.push({ did: e.did, n: 1 }); } }
    out.push('', x.toUpperCase(), ...lines.filter(l => l.length).map(l => `  ${l.map(e => (e.did ? `${e.did}${e.n > 1 ? ` ×${e.n}` : ''}` : e)).join(' → ')}`));
  }
  return out.join('\n');
}
