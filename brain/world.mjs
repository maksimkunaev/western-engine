// The laws from the disk. rules/ is flat:
//   rules/<sub-world>/rules.json     the rules of one sub-world, a rule a line (types.mjs: KINDS)
//   rules/<sub-world>/scenarios.txt  its scenarios and scenes, and on which sub-worlds they run ("worlds: base, life")
//   rules/vocab.json                 one vocabulary for all · rules/goals.json: what everybody wants · rules/defaults.json: properties not said
//   rules/town.txt                   the town every scenario starts from
// A folder with a rules.json is a sub-world: put it there and it is found, nothing else names it.
// No sub-world stands on another: whoever runs names the list, load(['base', 'life']). Rows are joined by the name of the action, so a sub-world adds a need to a deed of another without touching it.
// A word is either written (by a deed, an event, the scene) or concluded, never both.
// What a deed needs is joined by "and" only, as the preconditions of STRIPS: every row of every sub-world must hold. There is no "or" among needs.
// "This or that" is a conclusion: two derive rows that give one word, and the deed needs that word.
// Of the vocabulary, the goals and the defaults only what the loaded rules speak of is taken: an action no row names does not exist, a goal about a word no rule knows is left out.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createWorld } from '../sim/run.js';
import { flaw, goalFlaw, wordOf } from './types.mjs';

export const RULES = new URL('../rules/', import.meta.url), at = p => new URL(p, RULES), text = p => (existsSync(at(p)) ? readFileSync(at(p), 'utf8') : ''), json = p => (existsSync(at(p)) ? JSON.parse(text(p)) : undefined);
export const WORLDS = readdirSync(RULES).filter(w => existsSync(at(`${w}/rules.json`))).sort();
const names = s => String(s).split(/[,;\s]+/).filter(Boolean);

// ── scenarios.txt: blocks split by an empty line. "# name", the lines of a scene, expect: / never: / within:, "alone" when it does not start from the town ──
// → [{ name, key (its first word), scene, expect, never, within, alone }]
export function scenarios(source) {
  const items = s => s.split(';').map(x => x.trim()).filter(Boolean);
  return source.replace(/^worlds:.*$/m, '').split(/\n\s*\n/).map(block => {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean), line = head => lines.find(l => l.startsWith(`${head}:`))?.slice(head.length + 1).trim(), name = lines.find(l => l.startsWith('#'))?.slice(1).trim() ?? '?';
    const scene = lines.filter(l => !l.startsWith('#') && l !== 'alone' && !/^(expect|never|within):/.test(l));
    return { name, key: name.split(/\s+/)[0], scene: scene.join('\n'), expect: items(line('expect') ?? ''), never: items(line('never') ?? ''), within: Number(line('within')) || 20, alone: lines.includes('alone') };
  }).filter(s => s.scene);
}
// the sub-worlds the scenarios of w run on, as its file says
export const worldsOf = w => names(/^worlds:(.*)$/m.exec(text(`${w}/scenarios.txt`))?.[1] ?? w);
// the names of what can be run in a sub-world
export const scenes = w => scenarios(text(`${w}/scenarios.txt`)).map(s => s.key);
// the whole text of one scenario or scene: the town first, unless it stands alone
export function sceneOf(w, key) { const s = scenarios(text(`${w}/scenarios.txt`)).find(s => s.key === key); if (!s) throw new Error(`no scenario "${key}" in rules/${w}/scenarios.txt. There are: ${scenes(w).join(', ')}`); return `${s.alone ? '' : `${text('town.txt')}\n`}${s.scene}\n`; }

// a row of an action → for each action it names: a law of the engine (what it needs) and an effect (what it gives). A need of nothing but "not" is marked (block): it stops the deed only when the state says so
const word = c => (c[0] === 'knows' ? null : c[c[0] === 'not' ? 2 : 1]), words = l => l.map(word).filter(w => typeof w === 'string' && w[0] !== '?');
function laws(rows, actions) {
  const made = new Map(rows.filter(r => r.reading === 'derive').flatMap(r => words(r.add).map(w => [w, r.id])));
  for (const r of rows.filter(r => r.reading === 'action' || r.reading === 'event')) for (const w of words([...(r.add ?? []), ...(r.remove ?? [])])) if (made.has(w)) throw new Error(`the word "${w}" is concluded by "${made.get(w)}" and written by "${r.id}": a word is either written or concluded`);
  return rows.flatMap(r => { if (r.reading !== 'action') return [r];
    const l = r.action === '*' ? Object.keys(actions).filter(a => !r.except?.includes(a)) : [].concat(r.action); for (const a of [...l, ...(r.except ?? [])]) if (!actions[a]) throw new Error(`${r.id}: no action called "${a}"`);
    const gives = r.add?.length || r.remove?.length; if (!r.needs?.length && !gives) throw new Error(`${r.id}: an action row says what the deed needs or what it gives, this one says neither`);
    return l.flatMap(action => [...(r.needs?.length ? [{ ...r, reading: 'law', action, text: `${r.text}${r.needs.every(c => c[0] === 'not') ? '  (block)' : ''}`, if: r.needs, add: [], remove: [] }] : []), ...(gives ? [{ ...r, reading: r.hope ? 'expect' : 'effect', action, if: r.if ?? [], add: r.add ?? [], remove: r.remove ?? [] }] : [])]); });
}
// worlds: the sub-worlds, a list or "base, life"; nothing said: all · off: names of rules to leave out · more: rules on top of the files · opts: { search: 'wide' }
export function load(worlds, off = [], more = [], opts = {}) {
  const parts = worlds ? [].concat(worlds).flatMap(names) : WORLDS, odd = parts.filter(w => !WORLDS.includes(w)); if (odd.length) throw new Error(`no sub-world "${odd.join(', ')}". There are: ${WORLDS.join(', ')}`);
  const all = [...parts.flatMap(w => json(`${w}/rules.json`)), ...more], ids = all.map(r => r.id), bad = all.map(flaw).find(Boolean); if (bad) throw new Error(bad);
  const none = off.filter(i => !ids.includes(i)); if (none.length) throw new Error(`no such rule in ${parts.join(' + ')}: ${none.join(', ')}`); const twice = ids.filter((x, i) => ids.indexOf(x) !== i); if (twice.length) throw new Error(`${parts.join(' + ')}: two rules are called ${twice.join(', ')}`);
  // only what these rules speak of
  const rows = all.filter(r => !off.includes(r.id)), spoken = new Set(all.flatMap(r => [...(r.if ?? []), ...(r.needs ?? []), ...(r.add ?? []), ...(r.remove ?? [])].map(wordOf))), named = new Set(all.flatMap(r => [].concat(r.action ?? []))), V = json('vocab.json'), D = json('defaults.json'), G = json('goals.json');
  const vocab = { ...V, actions: Object.fromEntries(Object.entries(V.actions).filter(([a]) => named.has(a))) }, wrong = Object.values(G).flat().map(goalFlaw).find(Boolean); if (wrong) throw new Error(`rules/goals.json: ${wrong}`);
  const pick = (o, keep) => Object.fromEntries(Object.entries(o).map(([kind, v]) => [kind, keep(v)]));
  return createWorld({ ...opts, rules: laws(rows, vocab.actions), vocab,
    defaults: { properties: pick(D.properties, p => Object.fromEntries(Object.entries(p).filter(([w]) => spoken.has(w)))), goals: pick(G, l => l.filter(g => spoken.has(wordOf(g.goal)))) } });
}
