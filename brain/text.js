// A state written down → { people, minds, facts, turns, ... } for sim/run.js.
import { isVar } from './engine.js';
const key = f => f.join(' '), list = s => s.split(/[,;]/).map(x => x.trim()).filter(Boolean);


// lines of a scene → a state, checked against the words of the laws
export function read(text, { vocab, goals, wish }) {
  const LISTS = vocab.lists, sorts = Object.keys(LISTS).join(', '), facts = [], minds = {}, knows = {}, aims = [], hears = [], bad = []; let turns = 20;
  for (const l of text.split('\n').map(x => x.replace(/#.*/, '').trim()).filter(Boolean)) {
    const h = l.match(/^hears\s+(\w+)\s+(\d+)\s+from\s+(\w+)\s*:\s*(.*)$/); if (h) { hears.push({ who: h[1], t: Number(h[2]), from: h[3], facts: list(h[4]).map(x => x.split(/\s+/)) }); continue; }
    const [, head, who, rest] = l.match(/^(\w+)(?:\s+(\w+))?\s*:\s*(.*)$/) ?? [], f = l.split(/\s+/);
    if (LISTS[head]) list(rest).forEach(x => facts.push([x, 'kind', LISTS[head]]));
    else if (head === 'goal' && who) { wish(rest); aims.push(...goals[rest].goal.map(f => [who, f])); (minds[who] ??= []).push(rest); } else if (head === 'knows' && who) knows[who] = list(rest).map(x => x.split(/\s+/)); else if (head === 'turns' && Number(rest) > 0) turns = Number(rest);
    else if (!head && f.length === 3) facts.push(f); else bad.push(`"${l}": cannot read this line`);
  }
  const is = new Set(facts.filter(f => f[1] === 'kind').map(f => f[0])), people = facts.filter(f => f[2] === 'person').map(f => f[0]);
  for (const [who, l] of Object.entries(knows)) { if (!people.includes(who)) bad.push(`knows ${who}: ${who} is not in people`); l.filter(f => f.length !== 3).forEach(f => bad.push(`knows ${who}: "${key(f)}" must be three words`)); }
  for (const h of hears) { for (const x of [h.who, h.from]) if (!people.includes(x)) bad.push(`hears ${h.who}: ${x} is not in people`); h.facts.filter(f => f.length !== 3).forEach(f => bad.push(`hears ${h.who}: "${key(f)}" must be three words`)); }
  const wishful = aims.map(([who, f]) => { const g = f[0] === 'not' ? f.slice(1) : f; if (g.length !== 3) bad.push(`goal ${who}: "${key(f)}" must be three words, or "not" and three words`); return g; }).filter(g => g.length === 3);
  for (const [x, r, y] of [...facts, ...wishful, ...[...hears.flatMap(h => h.facts), ...Object.values(knows).flat()].filter(f => f.length === 3)].filter(f => f[1] !== 'kind')) {
    const p = vocab.props[r], v = vocab.relations[r], at = `"${x} ${r} ${y}"`; if (!p && !v) { bad.push(`${at}: the laws have no word "${r}"`); continue; }
    if (!is.has(x) && !isVar(x)) bad.push(`${at}: what is ${x}? List it in one of: ${sorts}`); if (p?.values && !(y in p.values)) bad.push(`${at}: ${r} can be ${Object.keys(p.values).join(', ')}`);
    if (v && !is.has(y) && !isVar(y) && !vocab.relations[y]) bad.push(`${at}: what is ${y}? List it in one of: ${sorts}`);
  }
  for (const x of Object.keys(minds)) if (!people.includes(x)) bad.push(`goal ${x}: ${x} is not in people`);
  if (!people.length) bad.push('nobody here: add people: ...'); if (bad.length) throw new Error([...bad, 'All words: node brain.mjs --words'].join('\n'));
  return { people, minds: Object.fromEntries(people.map(x => [x, minds[x] ?? []])), facts: [...new Map(facts.map(f => [key(f), f])).values()], turns, knows, hears };
}

// what the state does not say about where everybody and everything is: only told, never filled in. Which words say where: vocab.where; of which kinds it is asked: vocab.placed
export const placed = (vocab, facts, x) => facts.filter(f => vocab.where[f[1]] && f[vocab.where[f[1]] === 'first' ? 0 : 2] === x);
export const missing = (S, vocab) => Object.fromEntries(S.facts.filter(f => f[1] === 'kind' && vocab.placed.includes(f[2]) && !placed(vocab, S.facts, f[0]).length).map(([x]) => [x, `where is ${x}? Say it with one of: ${Object.keys(vocab.where).join(', ')}`]));
