// Why is it so, or not so any more? Read back from what happened. The world answers from the whole history; a person only from their own deeds and their own list, where every line says where it comes from.
import { infer, key } from './engine.js';
export function createWhy({ rules, history, moments }) {
  const law = new Map(rules.map(r => [r.id, r]));
  return (fact, { who = null, not = false } = {}) => {
    const k = key(fact), row = m => (m.all[who ?? 'world'] ?? []).find(f => key(f.slice(0, 3)) === k), holds = moments.map(m => !!row(m)), at = holds.lastIndexOf(true), now = holds.at(-1), past = who ? history.filter(e => e.who === who) : history;
    const find = (k, side, before = Infinity) => { const e = past.filter(e => e.t <= before && e[side].some(f => key(f) === k)).at(-1); return e ? { e, laws: e.fired.map(i => law.get(i)).filter(r => r) } : null; };
    const chain = (e, told = new Set()) => e.needs.flatMap(n => { const c = find(key(n), 'add', e.t - 1); if (!c || told.has(c.e)) return []; told.add(c.e); return [{ fact: n, ...c, needs: chain(c.e, told) }]; });
    const made = find(k, 'add'), lost = find(k, 'lost');
    if (at < 0 && !made) return { so: 'never' };
    if (not) return now ? { so: 'now' } : lost ? { so: 'over', how: 'deed', ...lost, needs: chain(lost.e) } : { so: 'over', how: 'unknown', last: moments[at].t };
    const out = { so: now ? 'now' : 'over', ended: now ? null : lost, last: at < 0 ? null : moments[at].t }; let i = Math.max(at, 0); while (i > 0 && holds[i - 1]) i--; const since = moments[i].t;
    if (made && (now ? made.e.t >= since : true)) return { ...out, how: 'deed', ...made, needs: chain(made.e) };
    const src = at >= 0 && who ? row(moments[at])[3] : null; if (src !== who && moments[at]?.all[src]) return { ...out, how: 'told', by: src };
    if (!who) { const d = infer(rules, moments[at].all).from.find(x => x.who === 'world' && key(x.fact) === k); if (d) return { ...out, how: 'law', law: d.law, grounds: d.of.map(fact => ({ fact })) }; }
    return { ...out, how: i ? 'unknown' : 'start', since, ways: [] };
  };
}
