// Every type of the brain, in one place. All of it is plain data: it goes to a file or over the network and comes back the same.
//
// Fact       [who, word, value]                      ["alice", "in", "home"] · ["bread", "edible", "yes"]. Values are words, never numbers
// Known      [who, word, value, source]              a fact in somebody's list, and where it comes from: saw · self · common · start · the name of who said it
// Condition  a fact as a rule reads it. ?x is anything, the same everywhere in the rule; null is anything at all. In front of it may stand:
//              "not"            it must not be so                 ["not", "?to", "open", "no"]
//              "was" / "was 3"  so last turn / three turns running ["was 10", "?x", "energy", "rested"]
//              "knows", who     in the list of who                ["knows", "?actor", "?who", "in", "?q"]
//            and [x, "differs", y]: the two are not the same
// State      { world: Fact[], alice: Known[], bob: Known[], ... }     world is the truth, a list is what that person remembers
// World      { now: State, past: State[], saw: { alice: State[] }, log: [...] }   a run so far: the state, the turns before, the same turns as each one knew them, what was done
// Deed       { action, params: { to: "park" }, goal }         what somebody does on a turn, and the goal it serves. action null: nothing
// Goal       [Condition, ...]                                  of the type "sometimes": made so when it is not so. ?me is the person
//            { always: [Condition, ...] }                      of the type "always": it must stay so on every step of every plan; broken, it is mended first
// Scene      { people, facts, minds: { alice: [names of goals] }, knows, hears, turns }      a text read by read(): the start of a run
// Laws       { rules: Rule[], vocab: Vocab, defaults, goals }  what load() gives for a list of sub-worlds
// Vocab      { kinds, lists: { people: "person" } the heads of a scene, where: { in: "first", holds: "last" } the words that say where a thing is and on which side it stands, placed: kinds that must be somewhere, dead: [word, value], props: { hunger: { of, values, def } }, relations: { in: { sig, def } }, actions: { go: { sig: ["to"], def } } }   rules/vocab.json, one for all sub-worlds
//
// Rule       a row of rules/<sub-world>/rules.json: { id, reading, text, ... }. Three kinds, in "reading", and one row of settings:
export const KINDS = {
  action: 'a part of a deed somebody chooses. action: its name, a list, or "*" with except · needs: [Condition] all must hold, joined by "and" only · if / add / remove: what it changes and when · hope: true: only hoped for, the plan counts on it, the world does not do it · scope: "mind": character',
  derive: 'a conclusion: if → add. Worked out anew every time, written nowhere, no deed touches it. "This or that" is two derive rows that give one word',
  event: 'happens by itself as soon as its "if" holds: add / remove, written into the state',
  mind: 'not a rule: the words of the filter that fills a head. where · visible · common · self · saw',
};
// A goal in rules/goals.json: { when, goal: Condition }
export const WHEN = { always: 'must stay so on every step', sometimes: 'made so when it is not so' };

const list = x => Array.isArray(x), facts = l => list(l) && l.every(c => list(c) && c.length >= 3);
// what is wrong with a row of rules.json, in words; null when it is well written
export function flaw(r) {
  if (!r?.id) return 'a rule has no id'; if (!KINDS[r.reading]) return `${r.id}: "reading" is ${JSON.stringify(r.reading)}, it must be one of ${Object.keys(KINDS).join(', ')}`;
  for (const k of ['if', 'needs', 'add', 'remove']) if (r[k] !== undefined && !facts(r[k])) return `${r.id}: "${k}" must be a list of facts`;
  if (r.reading === 'action' && !r.action) return `${r.id}: an action row names its action`; if (r.reading !== 'action' && (r.needs || r.hope)) return `${r.id}: only an action has "needs" and "hope"`;
  if (r.reading === 'derive' && r.remove?.length) return `${r.id}: a conclusion takes nothing away: it goes by itself when its grounds go`;
  return null;
}
export const goalFlaw = g => (WHEN[g?.when] && list(g.goal) && g.goal.length >= 3 ? null : `a goal is { "when": ${Object.keys(WHEN).map(x => `"${x}"`).join(' or ')}, "goal": [who, word, value] }, this is ${JSON.stringify(g)}`);
// the word a condition is about, whatever stands in front of it
export const wordOf = c => { let l = c[0] === 'not' ? c.slice(1) : c; if (l[0] === 'knows') l = l.slice(2); else if (/^was/.test(l[0] ?? '')) l = l.slice(1); return l[1]; };
