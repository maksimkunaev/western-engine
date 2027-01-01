// The parts the brain is made of. Each one: what goes in → what comes out. None keeps anything between two calls: all it knows comes in its arguments.
// The types (Fact, State, World, Laws, Goal, Deed, Scene, Rule) are in types.mjs. How the parts follow each other is top.mjs.
//
// BEFORE A RUN
//   load(subWorlds)                → laws            the rules of these sub-worlds, the vocabulary, the goals and defaults they speak of      world.mjs
//   translate(english, laws)       → text            English → the lines of a scene. One call of Claude                                         translate.mjs
//   read(text, laws)               → scene           the lines of a scene → people, facts, what each one wants and knows                        text.js
//   start(laws, scene)             → { world, goals }  properties and goals nobody said are filled in; turn 0                                    sim/run.js
// ONE TURN
//   events(laws, world)            → { world, events }  every rule of the kind "event" whose "if" holds is written into the state                sim/sim.js
//   see(laws, world)               → { world, events }  what stands where I stand goes into my list, and takes the place of what I remembered   sim/sim.js
//   morning(world, events)         → world           the turn is open                                                                           sim/sim.js
//   head(laws, world, who)         → head            the filter: what who knows now, taken for a world of its own. No conclusion is put in      core.js
//   decide(laws, head, who, goals) → deed            the first goal that is not so and has a way: the first step of the shortest way            core.js
//   apply(laws, world, who, deed)  → { world, done } the laws let the deed through and change the state; refused (done null): who learns why    sim/sim.js
//   evening(world)                 → world           the turn goes into the past                                                                sim/sim.js
// AFTER A RUN
//   why(laws, world, fact, { who, not }) → answer    why it is so, read back from what happened                                                 core.js
//   check(subWorld)                → report          its scenarios: what must happen and must not, reachability, usefulness, invariants         check.mjs
// INSIDE, under these parts: engine.js: match (which facts fit the conditions), infer (conclusions), change (what a deed or an event writes), menu (what one can do), plan (the shortest way)
export { load } from './world.mjs';
export { translate } from './translate.mjs';
export { read } from './text.js';
export { check } from './check.mjs';
export { head, choose as decide, why } from './core.js';
export { events, see, morning, act as apply, dusk as evening } from '../sim/sim.js';
export const start = (laws, scene) => laws.enter(laws.aim(laws.fill(scene)));
