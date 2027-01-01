// English → lines of a scene (brain/text.js reads them). One call of Claude by subscription. Every word comes from rules/vocab.json
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';

export const words = ({ vocab }) => ['PROPERTIES', ...Object.entries(vocab.props).map(([r, v]) => `<${v.of ?? 'person'}> ${r} ${Object.keys(v.values ?? { yes: 1 }).join(' | ')} — ${v.def}`), '', 'RELATIONS', ...Object.entries(vocab.relations).map(([r, v]) => `<${v.sig?.[0]}> ${r} <${v.sig?.[1]}> — ${v.def}`)].join('\n');

export function translate(text, world, { show = false } = {}) {
  const system = `Turn the text into a state for a rule engine. Output only lines like these, no explanation, no code fence:
people: alice, otis
places: saloon
things: colt
money: silver            (one name is one coin)
alice hunger hungry      (who, property, value)
alice in saloon          (who, relation, whom or what)
goal bob: bob in saloon                        (what bob wants to be true: facts in the same three-word form)
goal alice: not alice hunger hungry            (or not to be true)
goal alice: alice holds ?x, ?x kind money      (one goal a line, most important first; facts after a comma belong together; ?x is anything or anybody that fits)
knows bob: ada holds silver, jack in hotel   (only when the text says what somebody knows or thinks: facts in the same three-word form)
hears bob 2 from otis: alice in desert   (only when the text says that later somebody tells somebody something: in turn 2)
# not said: ...          (anything in the text these words cannot express)
Write down everything the text states or plainly means: people in one scene are in the same place, and every person and thing is somewhere or held by someone. If the text gives no place at all, write "places: room" and put everybody there. The text may have two parts, "scene:" and "goal:". The scene is only how things are: a need in it (hungry, wounded) is a state, never a goal. The goal part is only what people want; a need named there ("goal: Alice is hungry") is both: she is hungry now, and she wants it to end. With no such parts, write a goal only where the text says that somebody wants, needs or is going to do something. Do not invent feelings, goals or events. Use only the words below, spelled exactly; if none fits, write "# not said". Names: one lower-case word.

${words(world)}`;
  if (show) { console.log(`claude -p --model sonnet\n\n--- system\n${system}\n\n--- user\n${text}`); return null; }
  const nvm = `${homedir()}/.nvm/versions/node`, claude = [...(process.env.PATH ?? '').split(':'), `${homedir()}/.local/bin`, ...(existsSync(nvm) ? readdirSync(nvm).map(v => `${nvm}/${v}/bin`) : [])].map(d => `${d}/claude`).find(p => existsSync(p)) ; if (!claude) throw new Error('no "claude" program found');
  const r = spawnSync(claude, ['-p', '--model', 'sonnet', '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--system-prompt', system], { input: text, encoding: 'utf8', cwd: tmpdir() });
  if (r.error || r.status !== 0) throw new Error(`Claude did not answer: ${r.error?.message ?? (r.stderr || r.stdout)}`);
  return `# ${text.replace(/\s+/g, ' ')}\n${r.stdout.trim()}\n`;
}
