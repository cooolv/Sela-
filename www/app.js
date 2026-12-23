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

let reg = false, items = {}, editing = null, stop = null, pendingName = '';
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

const path = id => D.ref(db, `users/${auth.currentUser.uid}/relatives` + (id ? '/' + id : ''));
A.onAuthStateChanged(auth, u => {
  stop?.(); stop = null; items = {}; render();
  $('#auth').hidden = !!u; $('#app').hidden = !u;
  if (!u) return;
  $('#hello').textContent = 'أهلاً ' + (u.displayName || pendingName);
  stop = D.onValue(path(), s => { items = s.val() || {}; render(); }, fail);
});

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const days = d => d ? Math.floor((Date.parse(today()) - Date.parse(d)) / 864e5) : Infinity;
const late = r => !r.dead && days(r.last) > 30;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wa = p => p.replace(/\D/g, '').replace(/^00/, '').replace(/^0(?=1\d{9}$)/, '20');

const parent = id => items[items[id]?.via] ? items[id].via : '';
// صلته بك: "ابن" تحت "عم" تصبح "ابن عم"
const label = (id, seen = new Set()) => {
  if (!items[id] || seen.has(id)) return '';
  seen.add(id);
  return `${items[id].rel} ${label(parent(id), seen)}`.trim();
};
const under = (id, top) => { for (const seen = new Set(); id && !seen.has(id); id = parent(id)) { if (id === top) return true; seen.add(id); } return false; };
const kids = p => Object.keys(items).filter(id => parent(id) === p);
const branch = p => {
  const k = kids(p);
  return k.length ? '<ul>' + k.map(id => { const r = items[id]; return `<li><button data-node="${id}" class="${r.dead ? 'dead' : late(r) ? 'late' : ''}">${esc(r.nm)}<small>${esc(label(id))}</small></button>${branch(id)}</li>`; }).join('') + '</ul>' : '';
};

function render() {
  $('#tree').innerHTML = `<ul><li><button class="me" data-node="">أنا</button>${branch('')}</li></ul>`;
  const all = Object.entries(items).sort((a, b) => days(b[1].last) - days(a[1].last));
  const q = $('#q').value.trim().toLowerCase();
  const alive = all.filter(([, r]) => !r.dead).slice(0, 24);
  $('#orbit').innerHTML = [45, 75, 105].map(r => `<circle r="${r}"/>`).join('') + alive.map(([id, r], i) => {
    const n = days(r.last), d = n <= 14 ? 45 : n <= 30 ? 75 : 105, a = i / alive.length * 2 * Math.PI;
    const x = d * Math.cos(a), y = d * Math.sin(a);
    return `<line x2="${x}" y2="${y}"/><circle class="dot ${late(r) ? 'late' : ''}" data-id="${id}" cx="${x}" cy="${y}" r="8"/><text x="${x}" y="${y + 18}">${esc(r.nm)}</text>`;
  }).join('') + '<circle class="dot" r="16"/><text y="30">أنت</text>';
  $('#stats').textContent = all.length ? `${all.length} من الأقارب، منهم ${all.filter(([, r]) => late(r)).length} ينتظرون اتصالك` : 'أضف أول قريب لتبدأ دائرة الصلة';
  $('#list').innerHTML = all.filter(([, r]) => [r.nm, label(id), r.place].join(' ').toLowerCase().includes(q)).map(([id, r]) => `
    <li data-id="${id}" class="${late(r) ? 'late' : ''}"><b>${esc(r.nm)}</b> (${esc(label(id))})
    <small>${r.dead ? 'لا تنسَ الدعاء له' : r.last ? 'آخر تواصل: ' + esc(r.last) : 'لم تسجل تواصلاً بعد'}
${esc([r.place, r.phone, r.email, r.notes].filter(Boolean).join('\n'))}</small>
    ${r.phone && !r.dead ? `<a href="tel:${esc(r.phone)}">اتصال</a><a href="https://wa.me/${wa(r.phone)}" target="_blank">واتساب</a>` : ''}
    ${r.dead ? '' : '<button data-do="done">تواصلت اليوم</button>'}<button data-do="edit">تعديل</button><button data-do="copy">نسخ</button><button data-do="del">حذف</button></li>`).join('');
}
$('#q').oninput = render;

$('#rf').elements.rel.innerHTML = 'أم,أب,ابن,ابنة,أخ,أخت,عم,عمة,أولاد العم,خال,خالة,أولاد الخال,أولاد الخالة,جد,جدة,زوجة,زوج,أقارب الأب,أقارب الأم'.split(',').map(x => `<option>${x}</option>`).join('');
const open = (id, via = '') => {
  editing = id; const f = $('#rf'); f.reset();
  f.elements.via.innerHTML = '<option value="">أنا</option>' + Object.keys(items).filter(k => !id || !under(k, id)).map(k => `<option value="${k}">${esc(items[k].nm)} (${esc(label(k))})</option>`).join('');
  f.elements.via.value = via;
  for (const [k, v] of Object.entries(items[id] || {})) if (f.elements[k]) f.elements[k][k === 'dead' ? 'checked' : 'value'] = v;
  $('#dlg').showModal();
};
$('#add').onclick = () => open(null);
$('#cancel').onclick = () => $('#dlg').close();
$('#rf').onsubmit = () => {
  const data = Object.fromEntries(new FormData($('#rf')));
  data.dead = data.dead === 'on';
  (editing ? D.set(path(editing), data) : D.set(D.push(path()), data)).catch(fail);
};
$('#orbit').onclick = e => e.target.dataset.id && open(e.target.dataset.id);
const remove = id => {
  if (kids(id).length) return toast('انقل أو احذف من هم من طرفه أولاً.');
  if (confirm('حذف ' + items[id].nm + '؟')) D.remove(path(id)).catch(fail);
};
const act = (name, id) => {
  const r = items[id];
  if (name === 'edit') open(id, parent(id));
  if (name === 'add') open(null, id);
  if (name === 'done') D.update(path(id), { last: today() }).then(() => toast('وصلك الله كما وصلت رحمك.'), fail);
  if (name === 'copy') navigator.clipboard.writeText(`${r.nm} ${r.phone || ''}`).then(() => toast('تم النسخ.'));
  if (name === 'del') remove(id);
};
$('#list').onclick = e => {
  if (e.target.dataset.do) act(e.target.dataset.do, e.target.closest('li').dataset.id);
};

let shown = '';
$('#tree').onclick = e => {
  const node = e.target.closest('[data-node]'); if (!node) return;
  const id = node.dataset.node, r = items[id];
  if (!id) return open(null);
  shown = id;
  $('#info').innerHTML = `<h3>${esc(r.nm)}</h3><b>${esc(label(id))}</b>
    <small>${r.dead ? 'لا تنسَ الدعاء له' : r.last ? 'آخر تواصل: ' + esc(r.last) : 'لم تسجل تواصلاً بعد'}
${esc([r.place, r.phone, r.email, r.notes].filter(Boolean).join('\n'))}</small>
    ${r.phone && !r.dead ? `<a href="tel:${esc(r.phone)}">اتصال</a><a href="https://wa.me/${wa(r.phone)}" target="_blank">واتساب</a>` : ''}
    ${r.dead ? '' : '<button data-do="done">تواصلت اليوم</button>'}<button data-do="add">إضافة من طرفه</button><button data-do="edit">تعديل</button><button data-do="del">حذف</button><button data-do="close">إغلاق</button>`;
  $('#info').showModal();
};
$('#info').onclick = e => {
  const name = e.target.dataset.do; if (!name) return;
  $('#info').close(); act(name, shown);
};

let tree = true;
const view = () => {
  $('#tree').hidden = !tree; $('#flat').hidden = tree;
  $('#view').textContent = tree ? 'عرض القائمة' : 'عرض شجرة العائلة';
};
$('#view').onclick = () => { tree = !tree; view(); };
view();
