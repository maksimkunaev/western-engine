# Western engine

People in a small town decide what to do by themselves. There is no script and no LLM in the loop: only facts, goals and rules you can read.

```
node brain/top.mjs life alice 12

  1 alice: go office   sam: -    [T0, T3]
  2 alice: work coin   sam: -    [mind]
  3 alice: go cafe   sam: -    [mind]
  4 alice: buy bread coin   sam: -    [mind]
  5 alice: eat bread   sam: -    [mind]
  6 alice: go home   sam: -    [mind]
  7 alice: wash   sam: -    [mind]
```

Nobody wrote "go to work, then buy bread". Alice is hungry, bread costs a coin, and the office pays one.

## Run

Node 22, nothing to install.

```
node brain/top.mjs violence cafe-gun 6      # a hungry, cruel man with a gun
node api.mjs                                # then open http://127.0.0.1:8792/flat/
node brain.mjs --check=life                 # the rules against their scenarios
node brain/test.mjs                         # all tests, about a minute
```

## How it works

- **State** is a list of facts: `[alice, in, home]`.
- **A goal** is a fact somebody wants: `not alice hunger hungry`.
- **Rules** are rows of three kinds: `action` (what somebody chooses), `event` (happens by itself), `derive` (follows from the state). They are close to STRIPS actions, PDDL+ events and PDDL 2.2 derived predicates.
- **Each person has their own head.** They plan from what they saw or were told, and that can be wrong.

Start with `brain/top.mjs`: the whole brain on one page. The rules are in `rules/`.

## Where it stands

| world | scenarios that pass |
|---|---|
| life | 15 of 15 |
| violence | 14 of 14 |
| base | 7 of 12 |

- The scenarios were written together with the rules. They show that the rules do what was meant, not that they work in a new world.
- The rules are written by hand. Learning them is a separate, unsolved question.
- `node brain.mjs "some text"` turns English into a scene with one call of the Claude command line. Nothing else uses a model.

The [3D town](https://western-loop.pages.dev/western/) came first and still runs on an older version of this engine.
