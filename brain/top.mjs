// The whole brain on one page: the parts in the order they are called. No logic of its own: that is in components.mjs, each part with what goes in and what comes out.
//   node brain/top.mjs life alice 12        the scene "alice" of rules/life/scenarios.txt, 12 turns: who did what
// Read from the bottom: run is a whole run, turn is one turn, think is one person on their turn.
import { apply, decide, evening, events, head, load, morning, read, see, start } from './components.mjs';
import { sceneOf, worldsOf } from './world.mjs';

// one person on their turn: what they know + what they want → a deed
export const think = (laws, world, who, goals) => decide(laws, head(laws, world, who), who, goals);

// one turn: the world moves by itself, everybody looks, then each one thinks and acts. choose: think, or a player, or anything called the same way
export function turn(laws, world, goals, choose = think) {
  const a = events(laws, world);                            // what happens by itself
  const b = see(laws, a.world);                             // what each one sees where they stand
  const happened = [...a.events, ...b.events], acts = {};
  let w = morning(b.world, happened);
  for (const who of Object.keys(w.saw)) {
    const deed = choose(laws, w, who, goals[who] ?? []);    // head + goals → deed
    const r = apply(laws, w, who, deed);                    // the laws change the state, or refuse
    w = r.world; acts[who] = { ...deed, done: r.done };
  }
  return { world: evening(w), events: happened, acts };
}

// a whole run: sub-worlds + the text of a scene → the world at the end and what happened on every turn
export function run(subWorlds, text, turns = 20) {
  const laws = load(subWorlds);
  let { world, goals } = start(laws, read(text, laws));
  const story = [];
  for (let t = 1; t <= turns; t++) {
    const r = turn(laws, world, goals);
    world = r.world; story.push({ t, events: r.events.map(e => e.id), acts: r.acts });
  }
  return { world, story };
}

if (process.argv[1]?.endsWith('top.mjs')) {
  const [subWorld, name, turns = 12] = process.argv.slice(2);
  const { story } = run(worldsOf(subWorld), sceneOf(subWorld, name), Number(turns));
  for (const { t, events, acts } of story) console.log(String(t).padStart(3), Object.entries(acts).map(([who, a]) => `${who}: ${a.action ? [a.action, ...Object.values(a.params)].join(' ') + (a.done ? '' : ' (refused)') : '-'}`).join('   '), events.length ? `   [${events.join(', ')}]` : '');
}
