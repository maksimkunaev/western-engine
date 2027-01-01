// The command line: takes the sub-worlds from rules/, a scenario or a text, runs the brain and prints. One turn is brain/top.mjs; the parts it is made of are brain/components.mjs.
//   node brain.mjs life/alice --short --turns=60       a scenario or scene of a sub-world: the block of rules/life/scenarios.txt whose name begins with "alice". It runs on the sub-worlds that file names
//   node brain.mjs violence/4b                         the same with a numbered scenario
//   node brain.mjs "scene: Alice is hungry in the cafe, Otis has a gun... goal: ..."     English → one call of Claude → a state. --worlds=base,life which sub-worlds (nothing said: all) · --save keeps it as a block of scenarios.txt
//   node brain.mjs --presets                           every sub-world and what can be run in it
//   node brain.mjs --check=violence                    the rules against the scenarios of a sub-world: what must happen and what must not, reachability, usefulness, invariants
// WHAT TO SHOW   --short people first, only what changed, in colour · --objects=alice,silver · --only=in,holds,conclusions · --mind=bob the same through Bob's eyes
// HOW LONG       --turns=60 how many turns, also when the days repeat
// ASK            --why="alice holds supper" · --why="not ..." · --ask=bob Bob answers from his own head · --deep also what made it possible
//                --plan what each one would do, by their own head and goals · --plan --ask=bob only Bob
// SWITCH OFF     --goals=2 only the first two default goals · --without=hunger · --no-default-goals · --no-default-properties · --bare no defaults · --no-rule=A5,E5 without these rules
// OTHER          --search=wide the old search, to compare · --prompt what would be sent to Claude · --words every word the laws understand
// Every turn each person looks at the state, picks one action, and the laws change the state. A person decides by their own head: what they see where they are, did, or were told. The table shows the world; --mind=bob shows what Bob knows.
// A scene:  people: alice, otis | places: saloon | things: colt | money: silver | alice hunger hungry | goal alice: not alice hunger hungry (one goal a line, first line first; facts after a comma belong together; ?x is anything: alice holds ?x, ?x kind money) | knows bob: ada holds silver, jack in hotel | hears bob 2 from otis: alice in desert (in turn 2 otis tells bob) | turns: 20 | # note
import { appendFileSync, readFileSync } from 'node:fs';
import { missing, read } from './text.js';
import { translate, words } from './translate.mjs';
import { check } from './check.mjs';
import { GROUPS, advice, because, deeds, steps, table, wrap } from './view.mjs';
import { WORLDS, at, load as open, sceneOf, scenes, worldsOf } from './world.mjs';

const args = process.argv.slice(2), input = args.filter(a => !a.startsWith('--')).join(' ').trim(), has = n => args.includes(`--${n}`), opt = n => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3), pick = n => opt(n)?.split(/[,;]/).map(x => x.trim()).filter(Boolean);
const die = l => { console.error([].concat(l).join('\n')); process.exit(1); }, key = f => f.join(' ');
// what to run: a block of a scenario file (life/alice), or a text about the sub-worlds named. Said, never guessed
function choose() {
  const said = pick('worlds'), [, folder, name] = input.match(/^(\w+)\/([\w-]+)$/) ?? [];
  if (!name) { if (/^\w+\/\w+\s/.test(input)) die(['Either a ready scenario or a text, not both:', '  node brain.mjs life/alice', '  node brain.mjs --worlds=base,life "scene: ..."']); return { worlds: said }; }
  if (!WORLDS.includes(folder)) die(`no sub-world "${folder}". There are: ${WORLDS.join(', ')}`);
  if (!scenes(folder).includes(name)) die([`no scenario "${name}" in rules/${folder}/scenarios.txt`, `There are: ${scenes(folder).join(', ')}`]);
  return { worlds: said ?? worldsOf(folder), ready: sceneOf(folder, name), label: `rules/${folder}/scenarios.txt, "${name}"` };
}
const load = w => open(w, pick('no-rule'), [], { search: opt('search') });

function main() {
  const { worlds: w, ready, label } = choose(), parts = w ?? WORLDS;
  if (opt('check')) { const r = check(WORLDS.includes(opt('check')) ? opt('check') : die(`--check of which sub-world? ${WORLDS.join(', ')}`)); console.log(r.text); process.exitCode = r.good === r.all ? 0 : 1; return; }
  if (has('presets')) return console.log(WORLDS.filter(w => scenes(w).length).map(w => `${w}: ${scenes(w).join(', ')}`).join('\n'));
  if (has('words')) return console.log(words(load(w)));
  if (!input) die(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l, i, a) => i < a.findIndex(x => !x.startsWith('//'))).map(l => l.replace(/^\/\/ ?/, '')));
  const world = load(w); let S;
  if (!has('prompt')) console.log(`SUB-WORLDS ${parts.join(' + ')}: ${world.rules.length} rules`);
  if (ready) { console.log(`PRESET ${label}\n`); S = read(ready, world); }
  else {
    if (!has('prompt')) console.log(`ENGLISH\n${input}\n`); const lines = translate(input, world, { show: has('prompt') }); if (!lines) return;
    console.log(`PARSED\n${lines.split('\n').slice(1).join('\n')}`);
    if (has('save')) { const home = parts.at(-1), slug = input.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40).replace(/^-|-$/g, '') || 'state'; let n = slug; for (let i = 2; scenes(home).includes(n); i++) n = `${slug}-${i}`; appendFileSync(at(`${home}/scenarios.txt`), `\n# ${n}  ${input.replace(/\s+/g, ' ')}\nalone\n${lines.split('\n').filter(l => l.trim() && !l.trim().startsWith('#')).join('\n')}\n`); console.log(`Saved: rules/${home}/scenarios.txt, "${n}"\n`); }
    S = read(lines, world);
  }
  const turns = Number(opt('turns')); if (turns > 0) Object.assign(S, { turns, fixed: true });
  const person = n => { const x = pick(n)?.[0]; if (x && !S.people.includes(x)) die(`no such person: ${x}. People here: ${S.people.join(', ')}`); return x ?? null; }, mind = person('mind'), who = person('ask');
  const short = has('short'), objects = pick('objects'), only = pick('only'), odd = [...(objects ?? []).filter(x => !S.facts.some(f => f[0] === x && f[1] === 'kind')), ...(only ?? []).filter(x => x !== 'kind' && !GROUPS.includes(x) && !world.vocab.props[x] && !world.vocab.relations[x])]; if (odd.length) die(`nothing here is called: ${odd.join(', ')}`);
  const q = opt('why')?.trim().split(/\s+/), not = q?.[0] === 'not', fact = not ? q.slice(1) : q; if (who && !q && !has('plan')) die('--ask=<who> goes with --why="..." or --plan');
  if (q) { if (fact.length !== 3) die('--why takes three words: --why="alice holds supper"'); if (!world.vocab.props[fact[1]] && !world.vocab.relations[fact[1]]) die(`the laws have no word "${fact[1]}"`); if (!S.facts.some(f => f[0] === fact[0] && f[1] === 'kind')) die(`nothing here is called: ${fact[0]}`); }
  const off = n => has('bare') || has(`no-default-${n}`), opts = { first: Number(opt('goals') ?? Infinity), without: pick('without') ?? [] }, props = off('properties') ? S : world.fill(S), full = off('goals') ? { ...props, defaultGoals: false } : world.aim(props, opts);

  if (has('plan')) return console.log(world.plan(full, who).map(p => advice(p.goals, p.me)).join('\n\n'));
  if (q) { const { answer, guess } = world.why(full, fact, { who, not }); return console.log(because(fact, not, answer, { who, guess, deep: has('deep') })); }
  const plain = table({ rules: world.rules, color: short && process.stdout.isTTY }), view = steps(short || objects || only ? wrap(plain, { short, objects, only }) : plain), goalsSaid = m => key(world.rows([], m).map(o => key(o.f)));
  if (!mind) {
    view.step({ name: ready ? 'PRESET' : 'PARSED', note: ready ? 'as written in the file' : 'text turned into a state', facts: world.rows(S.facts, S.minds), missing: missing(S, world.vocab) });
    if (props !== S) view.step({ name: 'DEFAULT', note: 'properties the text does not say', facts: world.rows(props.facts, S.minds), missing: missing(S, world.vocab) });
    if (goalsSaid(full.minds) !== goalsSaid(S.minds)) view.step({ name: 'DEFAULT', note: 'goals: what such people want', facts: world.rows(full.facts, full.minds), missing: missing(S, world.vocab) });
  }
  const { t, end, story, notDone, diary } = world.play(full, { view, mind });
  console.log(`\nTurn ${t}: ${end}.`); if (story.length) console.log(`\nHISTORY${mind ? `, as ${mind} remembers it` : ''}\n${story.join('\n')}`); if (notDone.length) console.log(`\nNOT DONE\n${notDone.join('\n')}`);
  view.laws();
  console.log(`\n${deeds({ diary, people: mind ? [mind] : S.people, rules: world.rules })}`);
}
try { main(); } catch (e) { if (e instanceof TypeError || e instanceof ReferenceError) throw e; die(e.message); }
