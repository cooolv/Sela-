import * as T from './family.js';
const V = 'https://www.gstatic.com/firebasejs/12.0.0/firebase-';
const $ = s => document.querySelector(s);
const toast = m => { $('#toast').textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => $('#toast').textContent = '', 5000); };
const ERR = {
  'auth/email-already-in-use': 'البريد مسجل بالفعل، سجّل الدخول.',
  'auth/invalid-email': 'البريد الإلكتروني غير صحيح.',
  'auth/weak-password': 'كلمة المرور ضعيفة (6 أحرف على الأقل).',
  'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة.',
  'auth/network-request-failed': 'تأكد من اتصال الإنترنت.',
  'auth/operation-not-allowed': 'فعّل Email/Password من Firebase Authentication.',
  'auth/configuration-not-found': 'فعّل Authentication في مشروع Firebase.',
  PERMISSION_DENIED: 'قاعدة البيانات رافضة: انشر قواعد database.rules.json.'
};
const fail = e => toast(ERR[e.code] || ERR[e.code?.toUpperCase()] || (/permission.denied/i.test(e.message) ? ERR.PERMISSION_DENIED : 'حدث خطأ: ' + (e.code || e.message)));
const theme = t => { document.documentElement.dataset.theme = t; localStorage.theme = t; };
theme(localStorage.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'));
$('#theme').onclick = () => { $('#themes').returnValue = ''; $('#themes').showModal(); };
$('#themes').onclose = () => $('#themes').returnValue && theme($('#themes').returnValue);

if (!window.FIREBASE_CONFIG) { $('#auth').hidden = false; $('#af').textContent = 'إعدادات Firebase غير موجودة. أضف المتغير FIREBASE_CONFIG في GitHub ثم أعد البناء.'; throw new Error('no config'); }

let A, D, F;
try {
  [F, A, D] = await Promise.all(['app', 'auth', 'database'].map(n => import(V + n + '.js')));
} catch (e) { $('#auth').hidden = false; $('#af').textContent = 'تعذر التحميل. تأكد من الإنترنت ثم أعد فتح التطبيق.'; throw e; }
const fb = F.initializeApp(window.FIREBASE_CONFIG);
const auth = A.initializeAuth(fb, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence] });
const db = D.getDatabase(fb);

let reg = false, S = { people: {}, unions: {} }, editing = null, stop = null, pendingName = '';
const mode = () => {
  $('#go').textContent = reg ? 'إنشاء الحساب' : 'تسجيل الدخول';
  $('#swap').textContent = reg ? 'لدي حساب' : 'إنشاء حساب جديد';
  $('.reg').hidden = !reg; $('.reg').required = reg;
};
mode();
$('#swap').onclick = () => { reg = !reg; mode(); };
$('#af').onsubmit = async e => {
  e.preventDefault();
  const f = e.target.elements, email = f.email.value.trim();
  $('#go').disabled = true;
  try {
    if (reg) {
      pendingName = f.nm.value.trim();
      const { user } = await A.createUserWithEmailAndPassword(auth, email, f.pass.value);
      await A.updateProfile(user, { displayName: pendingName });
      $('#hello').textContent = 'أهلاً ' + pendingName;
    } else await A.signInWithEmailAndPassword(auth, email, f.pass.value);
    e.target.reset();
  } catch (err) { fail(err); }
  $('#go').disabled = false;
};
$('#forgot').onclick = () => {
  const email = $('#af').elements.email.value.trim();
  if (!email) return toast('اكتب بريدك أولاً.');
  A.sendPasswordResetEmail(auth, email).then(() => toast('أرسلنا رابط إعادة التعيين.'), fail);
};
$('#out').onclick = () => A.signOut(auth);

const root = () => D.ref(db, 'users/' + auth.currentUser.uid);
const newId = () => D.push(root()).key;
// يكتب الفروق فقط، دفعة واحدة
const save = next => {
  const patch = {};
  for (const t of ['people', 'unions']) for (const k of new Set([...Object.keys(S[t]), ...Object.keys(next[t])]))
    if (JSON.stringify(S[t][k]) !== JSON.stringify(next[t][k])) patch[`${t}/${k}`] = next[t][k] ?? null;
  return D.update(root(), patch).catch(fail);
};

A.onAuthStateChanged(auth, u => {
  stop?.(); stop = null; S = { people: {}, unions: {} };
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('#auth').hidden = !!u; $('#app').hidden = !u;
  if (!u) return;
  const name = u.displayName || pendingName;
  $('#hello').textContent = 'أهلاً ' + name;
  stop = D.onValue(root(), snap => {
    const v = snap.val() || {};
    S = { people: v.people || {}, unions: v.unions || {} };
    if (S.people.me) return render();
    // أول تشغيل: ننقل السجلات القديمة دون حذفها، ولا نخمن نسباً غير الأب والأم
    const next = { people: { me: { nm: name || 'أنا', sex: 'm' } }, unions: {} };
    for (const [id, { rel, via, ...r }] of Object.entries(v.relatives || {})) {
      const sex = /^(أم|أخت|عمة|خالة|جدة|زوجة|ابنة)$/.test(rel) ? 'f' : 'm';
      next.people[id] = { ...r, sex, notes: [r.notes, 'الصلة القديمة: ' + rel].filter(Boolean).join('\n') };
      const key = { أب: 'father', أم: 'mother' }[rel];
      if (key && !via && !next.people.me[key]) next.people.me[key] = id;
    }
    save(next);
  }, fail);
});

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const days = d => d ? Math.floor((Date.parse(today()) - Date.parse(d)) / 864e5) : Infinity;
const late = r => !r.dead && !r.ph && days(r.last) > 30;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wa = p => p.replace(/\D/g, '').replace(/^00/, '').replace(/^0(?=1\d{9}$)/, '20');
const cut = (t, n) => t.length > n ? t.slice(0, n) + '…' : t;
const COLORS = ['#2a9d8f', '#e07a2f', '#8a5cc2', '#c2476b', '#4a7fd0'];
let zoom = 1, centered = false;

function drawTree() {
  const { pos, width, height } = T.layout(S), mid = id => pos[id].x + T.W / 2;
  let lines = '', n = 0;
  for (const u of Object.values(S.unions)) if (pos[u.h] && pos[u.w]) {
    const y = pos[u.h].y + T.H, rail = y + 7 + (n++ % 3) * 5;
    lines += `<path stroke="var(--late)" ${u.divorced ? 'stroke-dasharray="4 4"' : ''} d="M${mid(u.h)} ${y}V${rail}H${mid(u.w)}V${pos[u.w].y + T.H}"/>`;
  }
  const fams = {};
  for (const id in pos) { const ps = T.parents(S, id).filter(p => pos[p]); if (ps.length) (fams[ps.join()] ??= { ps, kids: [] }).kids.push(id); }
  Object.values(fams).forEach(({ ps, kids }, i) => {
    const x = ps.reduce((s, p) => s + mid(p), 0) / ps.length, y = pos[ps[0]].y + T.H, bus = y + 30 + (i % 5) * 7;
    const xs = [x, ...kids.map(mid)];
    lines += `<path stroke="${COLORS[i % 5]}" d="M${x} ${y + 7}V${bus}M${Math.min(...xs)} ${bus}H${Math.max(...xs)}${kids.map(k => `M${mid(k)} ${bus}V${pos[k].y}`).join('')}"/>`;
  });
  const nodes = Object.entries(pos).map(([id, p]) => {
    const r = S.people[id];
    return `<g data-id="${id}" tabindex="0" class="${id === 'me' ? 'me' : ''} ${r.ph ? 'ph' : ''} ${r.dead ? 'dead' : late(r) ? 'late' : ''}" transform="translate(${p.x} ${p.y})"><title>${esc(r.nm)}</title><rect width="${T.W}" height="${T.H}" rx="12"/><text x="${T.W / 2}" y="21">${r.sex === 'f' ? '♀' : '♂'} ${esc(cut(r.nm, 13))}</text><text class="sub" x="${T.W / 2}" y="39">${esc(cut(T.label(S, id), 20))}</text></g>`;
  }).join('');
  $('#tree').innerHTML = `<svg width="${width * zoom}" height="${height * zoom}" viewBox="0 0 ${width} ${height}">${lines}${nodes}</svg>`;
  const loose = Object.keys(S.people).filter(id => !pos[id]);
  $('#loose').innerHTML = loose.length ? '<p>غير مربوطين بالشجرة (اضغط للربط):</p>' + loose.map(id => `<button data-id="${id}">${esc(S.people[id].nm)}</button>`).join('') : '';
  if (!centered && pos.me && $('#tree').clientWidth) { centered = true; $('#tree').querySelector('.me').scrollIntoView({ block: 'nearest', inline: 'center' }); }
}
$('#zin').onclick = () => { zoom = Math.min(2, zoom * 1.2); drawTree(); };
$('#zout').onclick = () => { zoom = Math.max(.4, zoom / 1.2); drawTree(); };

const buttons = (id, r) => `${r.phone && !r.dead ? `<a href="tel:${esc(r.phone)}">اتصال</a><a href="https://wa.me/${wa(r.phone)}" target="_blank">واتساب</a>` : ''}
  ${r.dead || id === 'me' ? '' : '<button data-do="done">تواصلت اليوم</button>'}<button data-do="edit">تعديل</button><button data-do="add">إضافة قريب له</button>${id === 'me' ? '' : '<button data-do="copy">نسخ</button><button data-do="del">حذف</button>'}`;
const details = r => `<small>${r.dead ? 'لا تنسَ الدعاء له' : r.last ? 'آخر تواصل: ' + esc(r.last) : ''}
${esc([r.place, r.phone, r.email, r.notes].filter(Boolean).join('\n'))}</small>`;

function render() {
  if (!S.people.me) return;
  drawTree();
  const all = Object.entries(S.people).filter(([id, r]) => id !== 'me' && !r.ph).sort((a, b) => days(b[1].last) - days(a[1].last));
  const q = $('#q').value.trim().toLowerCase();
  const alive = all.filter(([, r]) => !r.dead).slice(0, 24);
  $('#orbit').innerHTML = [45, 75, 105].map(r => `<circle r="${r}"/>`).join('') + alive.map(([id, r], i) => {
    const n = days(r.last), d = n <= 14 ? 45 : n <= 30 ? 75 : 105, a = i / alive.length * 2 * Math.PI, x = d * Math.cos(a), y = d * Math.sin(a);
    return `<line x2="${x}" y2="${y}"/><circle class="dot ${late(r) ? 'late' : ''}" data-id="${id}" cx="${x}" cy="${y}" r="8"/><text x="${x}" y="${y + 18}">${esc(r.nm)}</text>`;
  }).join('') + '<circle class="dot" r="16"/><text y="30">أنت</text>';
  $('#stats').textContent = all.length ? `${all.length} من الأقارب، منهم ${all.filter(([, r]) => late(r)).length} ينتظرون اتصالك` : 'اضغط على اسمك في الشجرة وأضف أباك أو أمك';
  $('#list').innerHTML = all.filter(([id, r]) => [r.nm, T.label(S, id), r.place].join(' ').toLowerCase().includes(q)).map(([id, r]) =>
    `<li data-id="${id}" class="${late(r) ? 'late' : ''}"><b>${esc(r.nm)}</b> (${esc(T.label(S, id))})${details(r)}${buttons(id, r)}</li>`).join('');
}
$('#q').oninput = render;

let shown = 'me', base = null;
const info = id => {
  const r = S.people[id]; if (!r) return;
  shown = id;
  const links = [...T.KEYS.filter(k => S.people[r[k]]).map(k => `<p>${k === 'father' ? 'الأب' : 'الأم'}: ${esc(S.people[r[k]].nm)} <button data-do="cut" data-k="${k}">فك الربط</button></p>`),
    ...T.unionsOf(S, id).map(([k, u]) => `<p>${u.divorced ? 'طلاق من' : 'متزوج من'}: ${esc(S.people[T.partner(u, id)].nm)} <button data-do="div" data-k="${k}">${u.divorced ? 'إلغاء الطلاق' : 'تسجيل طلاق'}</button><button data-do="unmarry" data-k="${k}">فك الربط</button></p>`)].join('');
  $('#info').innerHTML = `<h3>${esc(r.nm)}</h3><b>${esc(T.label(S, id))}</b>${details(r)}${links}${buttons(id, r)}<button data-do="close">إغلاق</button>`;
  $('#info').showModal();
};

const F_ = () => $('#rf').elements;
const opts = (ids, first) => (first ? `<option value="">${first}</option>` : '') + ids.map(i => `<option value="${i}">${esc(S.people[i].nm)} (${esc(T.label(S, i))})</option>`).join('');
const KINDS = { father: 'أب', mother: 'أم', brother: 'أخ', sister: 'أخت', son: 'ابن', daughter: 'ابنة', spouse: '', uncle: 'عم', aunt: 'عمة', muncle: 'خال', maunt: 'خالة' };
const SHORT = { uncle: ['father', 'brother'], aunt: ['father', 'sister'], muncle: ['mother', 'brother'], maunt: ['mother', 'sister'] };
function sync() {
  const f = F_(), kind = f.kind.value, sib = /brother|sister|uncle|aunt/.test(kind), child = /son|daughter/.test(kind);
  const real = SHORT[kind] ? SHORT[kind][1] : kind, anchor = SHORT[kind] ? S.people[base][SHORT[kind][0]] : base;
  $('.half').hidden = !sib;
  $('.oth').hidden = !(child || (sib && f.half.value));
  let others = [];
  if (child) others = T.unionsOf(S, base).map(([, u]) => T.partner(u, base));
  else if (sib && f.half.value && S.people[anchor]) {
    const mine = f.half.value === 'f' ? 'father' : 'mother', p = S.people[anchor][mine];
    if (S.people[p]) others = T.unionsOf(S, p).map(([, u]) => T.partner(u, p)).filter(o => o !== S.people[anchor][mine === 'father' ? 'mother' : 'father']);
  }
  f.other.innerHTML = opts(others, 'غير محدد');
  if (child && others.length === 1) f.other.value = others[0];
  const sex = T.sexFor(S, base, real);
  f.target.innerHTML = opts(Object.keys(S.people).filter(i => i !== anchor && i !== base && S.people[i].sex === sex), 'شخص جديد');
  f.sex.value = sex;
  $('#fields').hidden = !!f.target.value;
}
function form(id, addTo) {
  const f = F_(); $('#rf').reset(); editing = id; base = addTo;
  $('#lk').hidden = !addTo; $('#fields').hidden = false; f.sex.disabled = !!addTo;
  if (addTo) {
    const me = S.people[addTo].sex;
    f.kind.innerHTML = Object.entries(KINDS).filter(([k]) => addTo === 'me' || !SHORT[k]).map(([k, t]) => `<option value="${k}">${t || (me === 'f' ? 'زوج' : 'زوجة')}</option>`).join('');
    sync();
  } else for (const [k, v] of Object.entries(S.people[id])) if (f[k]) f[k][k === 'dead' ? 'checked' : 'value'] = v;
  $('#dlg').showModal();
}
F_().kind.onchange = F_().half.onchange = sync;
F_().target.onchange = () => $('#fields').hidden = !!F_().target.value;
$('#cancel').onclick = () => $('#dlg').close();
$('#rf').onsubmit = e => {
  e.preventDefault();
  const f = F_(), t = f.target.value;
  const data = {};
  for (const k of ['nm', 'place', 'phone', 'email', 'last', 'notes']) data[k] = f[k].value.trim();
  data.dead = f.dead.checked;
  if ((!base || !t) && !data.nm) return toast('اكتب الاسم.');
  try {
    let next;
    if (base) {
      let kind = f.kind.value, from = base, state = S;
      if (SHORT[kind]) {
        const [p, k] = SHORT[kind];
        if (!state.people[state.people[base][p]]) state = T.link(state, { base, kind: p, data: { nm: p === 'father' ? 'والدي' : 'والدتي', ph: true } }, newId);
        from = state.people[base][p]; kind = k;
      }
      next = T.link(state, { base: from, kind, target: t || null, data, other: $('.oth').hidden ? '' : f.other.value, half: $('.half').hidden ? '' : f.half.value }, newId);
    } else {
      const old = S.people[editing], sex = f.sex.value;
      if (sex !== old.sex && (T.children(S, editing).length || T.unionsOf(S, editing).length)) throw 'فك روابط الزواج والأبناء قبل تغيير النوع.';
      next = structuredClone(S); next.people[editing] = { ...old, ...data, sex, ph: false };
    }
    save(next); $('#dlg').close();
  } catch (err) { typeof err === 'string' ? toast(err) : fail(err); }
};

const act = (name, id, key) => {
  const r = S.people[id], next = structuredClone(S);
  if (name === 'edit') return form(id);
  if (name === 'add') return form(null, id);
  if (name === 'copy') return navigator.clipboard.writeText(`${r.nm} ${r.phone || ''}`).then(() => toast('تم النسخ.'));
  if (name === 'done') { next.people[id].last = today(); toast('وصلك الله كما وصلت رحمك.'); }
  else if (name === 'div') next.unions[key].divorced = !next.unions[key].divorced;
  else if (name === 'unmarry' && confirm('فك رابطة الزواج؟ نسب الأبناء لن يتغير.')) delete next.unions[key];
  else if (name === 'cut' && confirm('فك رابطة النسب؟')) delete next.people[id][key];
  else if (name === 'del') {
    if (T.children(S, id).length) return toast('فك ربط أبنائه أولاً (من بطاقة كل ابن).');
    if (!confirm('حذف ' + r.nm + '؟')) return;
    delete next.people[id];
    for (const [k] of T.unionsOf(S, id)) delete next.unions[k];
  }
  save(next);
};
$('#info').onclick = e => {
  const { do: name, k } = e.target.dataset; if (!name) return;
  $('#info').close(); if (name !== 'close') act(name, shown, k);
};
$('#list').onclick = e => { if (e.target.dataset.do) act(e.target.dataset.do, e.target.closest('li').dataset.id); };
$('#treebox').onclick = e => { const n = e.target.closest('[data-id]'); if (n) info(n.dataset.id); };
$('#tree').onkeydown = e => { if (e.key === 'Enter') info(e.target.dataset.id); };
$('#orbit').onclick = e => e.target.dataset.id && info(e.target.dataset.id);

let tree = true;
const view = () => {
  $('#treebox').hidden = !tree; $('#flat').hidden = tree;
  $('#view').textContent = tree ? 'عرض القائمة' : 'عرض شجرة العائلة';
};
$('#view').onclick = () => { tree = !tree; view(); if (tree) render(); };
view();
$('#add').onclick = () => form(null, 'me');
