# Western engine

State + rules → next state. Each person plans from what they know and picks one action a turn. No dependencies, Node 22.

## Map

```
brain/top.mjs         the whole brain on one page: run, turn, think
brain/components.mjs  the parts, each with what goes in and what comes out
brain/types.mjs       every type in one place
sim/                  the link between a world and the brain
rules/                vocab.json, goals.json, defaults.json, town.txt
rules/<world>/        rules.json and scenarios.txt: base, life, violence
api.mjs, flat/        the same over HTTP, and a simple 2D page
```

## Commands

```
node brain/top.mjs life alice 12     run a scene
node brain.mjs --check=life          rules against their scenarios
node brain/test.mjs                  all tests, about a minute
node api.mjs                         2D page: http://127.0.0.1:8792/flat/
```

## Rules of the format

- A fact is a triple: `[who, what, value]`. Values are words, not numbers. A goal is a fact somebody wants.
- A rule has one of three kinds, in `reading`:
  - `action`: what somebody chooses. `needs` is what must hold, `add` / `remove` is what changes.
  - `event`: happens by itself and is written down.
  - `derive`: worked out again every time, never written.
- One more row, `mind` in `rules/base`, says which facts a person can see or always knows.
- A word is either written or derived, never both.
- `not` in front of a fact: it must not hold. `was 3`: it held for three turns in a row.
- A person decides only from their own head: what they saw or were told. It may be wrong.

## When changing things

- A new world is a new folder in `rules/` with `rules.json` and `scenarios.txt`. New words go to `rules/vocab.json`.
- The engine knows no world: names of people, places and things appear in `brain/` only as examples in comments, help and tests.
- `brain/` and `sim/` import nothing from outside this repository.
- Every new rule gets a scenario. Run the check of its world and the tests before a commit.
- Known state: life 15 of 15, violence 14 of 14, base 7 of 12.
