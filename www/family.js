// الشخص له سجل واحد؛ النسب (father/mother) مستقل عن الزواج (unions)
export const KEYS = ['father', 'mother'];
const P = (s, id) => s.people[id];
export const parents = (s, id) => KEYS.map(k => P(s, id)?.[k]).filter(p => P(s, p));
export const children = (s, id) => Object.keys(s.people).filter(c => parents(s, c).includes(id));
export const unionsOf = (s, id) => Object.entries(s.unions).filter(([, u]) => (u.h === id || u.w === id) && P(s, u.h) && P(s, u.w));
export const partner = (u, id) => u.h === id ? u.w : u.h;

// كل الأسلاف مع أقصر طريق إليهم
function ups(s, id) {
  const map = new Map([[id, [id]]]);
  const q = [id];
  while (q.length) { const x = q.shift(); for (const p of parents(s, x)) if (!map.has(p)) { map.set(p, [...map.get(x), p]); q.push(p); } }
  return map;
}
export const related = (s, a, b) => {
  const A = ups(s, a), B = ups(s, b);
  if (A.has(b) || B.has(a)) return true;
  const sib = (x, y) => x !== y && parents(s, x).some(p => parents(s, y).includes(p));
  return [...B.keys()].some(y => sib(a, y)) || [...A.keys()].some(x => sib(b, x));
};

export function blood(s, me, x) {
  const A = ups(s, me), B = ups(s, x);
  let best;
  for (const [c, up] of A) if (B.has(c)) { const down = B.get(c), n = up.length + down.length; if (!best || n < best.n) best = { up, down, n }; }
  return best;
}
const sx = (s, id, m, f) => P(s, id).sex === 'f' ? f : m;
function kin(s, me, x) {
  const r = blood(s, me, x); if (!r) return '';
  const u = r.up.length - 1, d = r.down.length - 1;
  const side = u && P(s, r.up[1]).sex === 'f' ? 'لأم' : 'لأب';
  if (!u && !d) return 'أنت';
  if (!d) return u === 1 ? sx(s, x, 'أب', 'أم') : `${sx(s, x, 'جد', 'جدة')}${u > 2 ? ' أعلى' : ''} (${side})`;
  if (!u) return d === 1 ? sx(s, x, 'ابن', 'ابنة') : `${sx(s, x, 'حفيد', 'حفيدة')}${d > 2 ? ' أدنى' : ''}`;
  // أخوان تحت السلف المشترك: من جهتي a ومن جهته b
  const a = P(s, r.up[u - 1]), b = P(s, r.down[d - 1]), top = r.down[d - 1];
  const sf = a.father && a.father === b.father, sm = a.mother && a.mother === b.mother;
  const half = sf && sm ? '' : sf && a.mother && b.mother ? ' لأب' : sm && a.father && b.father ? ' لأم' : '';
  let name;
  if (u === 1) name = sx(s, top, 'أخ', 'أخت') + (sf && sm ? sx(s, top, ' شقيق', ' شقيقة') : half);
  else {
    name = P(s, r.up[u - 1]).sex === 'f' ? sx(s, top, 'خال', 'خالة') : sx(s, top, 'عم', 'عمة');
    if (u === 3) name += sx(s, r.up[1], ' الأب', ' الأم');
    if (u > 3) name += sx(s, r.up[u - 2], ' الجد', ' الجدة');
    name += half;
  }
  for (let i = d - 2; i >= 0; i--) name = sx(s, r.down[i], 'ابن ', 'بنت ') + name;
  return name;
}
export function label(s, x, me = 'me') {
  const direct = kin(s, me, x); if (direct) return direct;
  for (const [, u] of unionsOf(s, x)) {
    const o = partner(u, x), k = o === me ? '' : kin(s, me, o);
    const w = u.divorced ? sx(s, x, 'طليق', 'طليقة') : sx(s, x, 'زوج', 'زوجة');
    if (o === me) return w;
    if (k) return `${w} ${k}`;
  }
  for (const [, u] of unionsOf(s, me)) { const k = kin(s, partner(u, me), x); if (k) return `${k} (من جهة ${sx(s, me, 'زوجتك', 'زوجك')})`; }
  return 'قريب بالمصاهرة';
}

const marry = (s, a, b, id) => {
  if (unionsOf(s, a).some(([, u]) => partner(u, a) === b)) return;
  const [h, w] = P(s, a).sex === 'f' ? [b, a] : [a, b];
  s.unions[id()] = { h, w, divorced: false };
};
const make = (s, data, id) => { const k = id(); s.people[k] = data; return k; };
function setParent(s, child, key, pid, id) {
  const c = P(s, child), old = c[key];
  if (P(s, pid).sex !== (key === 'father' ? 'm' : 'f')) throw key === 'father' ? 'الأب لازم يكون ذكراً.' : 'الأم لازم تكون أنثى.';
  if (old && old !== pid && P(s, old)) {
    if (!P(s, old).ph) throw `${c.nm}: ${key === 'father' ? 'له أب' : 'له أم'} بالفعل. أزل الربط القديم أولاً.`;
    for (const p of Object.values(s.people)) for (const k of KEYS) if (p[k] === old) p[k] = pid;
    for (const u of Object.values(s.unions)) { if (u.h === old) u.h = pid; if (u.w === old) u.w = pid; }
    delete s.people[old];
  }
  if (ups(s, pid).has(child)) throw 'ربط متناقض: لا يمكن أن يكون الشخص من أسلاف نفسه.';
  c[key] = pid;
  const other = c[key === 'father' ? 'mother' : 'father'];
  if (P(s, other)) marry(s, pid, other, id);
}
function ensure(s, child, key, id) {
  if (!P(s, P(s, child)[key])) setParent(s, child, key, make(s, { nm: `${key === 'father' ? 'والد' : 'والدة'} ${P(s, child).nm}`, sex: key === 'father' ? 'm' : 'f', ph: true }, id), id);
  return P(s, child)[key];
}
export const sexFor = (s, base, kind) => ({ father: 'm', brother: 'm', son: 'm', mother: 'f', sister: 'f', daughter: 'f', spouse: P(s, base).sex === 'f' ? 'm' : 'f' })[kind];

// يعيد نسخة معدلة أو يرمي رسالة خطأ
export function link(state, { base, kind, target, data, other, half }, id) {
  const s = structuredClone(state), sex = sexFor(s, base, kind);
  if (target === base) throw 'لا يمكن ربط الشخص بنفسه.';
  if (target && P(s, target).sex !== sex) throw 'نوع الشخص (ذكر/أنثى) لا يناسب هذه الصلة.';
  if (kind === 'father' || kind === 'mother') {
    const old = P(s, base)[kind];
    if (!target && P(s, old)?.ph) Object.assign(P(s, old), data, { sex, ph: false });
    else setParent(s, base, kind, target || make(s, { ...data, sex }, id), id);
  } else {
    const t = target || make(s, { ...data, sex }, id);
    if (kind === 'spouse') {
      const [h, w] = sex === 'f' ? [base, t] : [t, base];
      if (unionsOf(s, w).some(([, u]) => u.h !== h && !u.divorced && !P(s, u.h).dead)) throw 'الزوجة مرتبطة بزوج حالي. سجّل الطلاق أولاً.';
      marry(s, h, w, id);
    } else if (kind === 'son' || kind === 'daughter') {
      const mine = P(s, base).sex === 'f' ? 'mother' : 'father';
      setParent(s, t, mine, base, id);
      if (other) setParent(s, t, mine === 'father' ? 'mother' : 'father', other, id);
    } else {
      const shared = half === 'm' ? ['mother'] : half === 'f' ? ['father'] : KEYS;
      for (const k of shared) setParent(s, t, k, ensure(s, base, k, id), id);
      if (half) {
        const k = half === 'f' ? 'mother' : 'father';
        if (other && other === P(s, base)[k]) throw 'الأخ غير الشقيق له والد/والدة مختلفة.';
        const o = other || P(s, t)[k] || make(s, { nm: k === 'mother' ? 'أم أخرى' : 'أب آخر', sex: k === 'mother' ? 'f' : 'm', ph: true }, id);
        if (o === P(s, base)[k]) throw 'هذا الشخص شقيق وليس أخاً غير شقيق.';
        ensure(s, base, k, id);
        setParent(s, t, k, o, id);
      }
    }
  }
  if (Object.values(s.unions).some(u => P(s, u.h) && P(s, u.w) && related(s, u.h, u.w) && (parents(s, u.h).some(p => parents(s, u.w).includes(p)) || ups(s, u.h).has(u.w) || ups(s, u.w).has(u.h)))) throw 'ربط متناقض: لا زواج بين الأصول والفروع أو الإخوة.';
  if (kind === 'spouse') {
    const t = target;
    if (t && related(state, base, t) && Object.values(s.unions).length) {
      const A = ups(s, base), B = ups(s, t), sib = (x, y) => x !== y && parents(s, x).some(p => parents(s, y).includes(p));
      if ([...A.keys()].some(x => sib(x, t)) || [...B.keys()].some(y => sib(y, base))) throw 'لا يصح الزواج من العم أو العمة أو الخال أو الخالة.';
    }
  }
  return s;
}

export const W = 110, H = 50;
export function layout(s, me = 'me') {
  const gen = { [me]: 0 }, q = [me];
  const visit = (id, g) => { if (!(id in gen)) { gen[id] = g; q.push(id); } };
  for (let i = 0; i < q.length; i++) {
    const x = q[i];
    parents(s, x).forEach(p => visit(p, gen[x] - 1));
    unionsOf(s, x).forEach(([, u]) => visit(partner(u, x), gen[x]));
    children(s, x).forEach(c => visit(c, gen[x] + 1));
  }
  // جهة الأب يميناً (0)، أنا وإخوتي (1)، جهة الأم (2)
  const rank = id => {
    const r = blood(s, me, id); if (!r) return null;
    if (r.up.length < 2) return 10;
    const m = P(s, r.up[1]).sex === 'f', anc = r.down.length === 1;
    return m ? (anc ? 19 : 20) : (anc ? 1 : 0);
  };
  const pos = {}, gens = [...new Set(Object.values(gen))].sort((a, b) => a - b);
  gens.forEach((g, row) => {
    const ids = q.filter(i => gen[i] === g), want = id => {
      const xs = parents(s, id).filter(p => pos[p]).map(p => pos[p].x);
      return xs.length ? xs.reduce((a, b) => a + b) / xs.length : null;
    };
    const core = ids.filter(i => rank(i) !== null).sort((a, b) => rank(a) - rank(b) || (want(a) ?? 0) - (want(b) ?? 0));
    const order = [], add = id => { if (order.includes(id)) return; order.push(id); unionsOf(s, id).map(([, u]) => partner(u, id)).filter(o => gen[o] === g && rank(o) === null).forEach(add); };
    core.forEach(add); ids.forEach(add);
    let x = 0;
    for (const id of order) { x = Math.max(x, want(id) ?? x); pos[id] = { x, y: 20 + row * 120 }; x += W + 16; }
  });
  const width = Math.max(0, ...Object.values(pos).map(p => p.x)) + W + 20;
  for (const p of Object.values(pos)) p.x = width - p.x - W - 10;
  return { pos, width, height: gens.length * 120 + 20 };
}
