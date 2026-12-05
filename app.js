// Оливка CRM v2. Логика интерфейса. Данные в Supabase, доступ по RLS.
const C = window.CRM_CONFIG;
const KEY = C.supabaseKey, SB = C.supabaseUrl;
const SESSION_KEY = 'olivkaCrm2Session';
const STAGES = [
  ['new', 'Новый заказ', '#3f7fb0'],
  ['layout', 'Подготовка макета', '#c59a2c'],
  ['print', 'Печать', '#7a5bb5'],
  ['fill', 'Заливка', '#c2578a'],
  ['ship', 'Отправка', '#1f8a4c']
];
const ALL_STAGES = [...STAGES, ['cancelled', 'Отменён', '#9a9d90']];
const SC = Object.fromEntries(ALL_STAGES.map(s => [s[0], s[2]]));
const SL = Object.fromEntries(ALL_STAGES.map(s => [s[0], s[1]]));
const DONE = 'ship';
const SEG = ['B2C', 'B2B'];

const ICON = {
  funnel: 'M3 4h18l-7 9v6l-4 2v-8z',
  calc: 'M5 3h14v18H5z M9 7h6 M9 11h2 M13 11h2 M9 15h2 M13 15h2',
  orders: 'M9 4h6a2 2 0 0 1 2 2v14H7V6a2 2 0 0 1 2-2z M9 9h6 M9 13h6',
  clients: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  tasks: 'M9 11l3 3 8-8 M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h9',
  home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  finance: 'M12 1v22 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
  products: 'M21 16V8l-9-5-9 5v8l9 5 9-5z M3.3 7L12 12l8.7-5 M12 22V12',
  reports: 'M3 3v18h18 M7 14l4-4 3 3 5-6',
  io: 'M12 3v12 M7 8l5-5 5 5 M5 21h14',
  docs: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M8 13h8 M8 17h5',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3 M12 19v3 M2 12h3 M19 12h3'
};
const GROUPS = [
  ['Продажи', [['funnel', 'Воронка', 'both'], ['calc', 'Новый заказ', 'both'], ['orders', 'Заказы', 'both'], ['clients', 'Контакты', 'both'], ['tasks', 'Задачи', 'both'], ['docs', 'Документы', 'both']]],
  ['Управление', [['home', 'Главная', 'owner'], ['finance', 'Финансы', 'owner'], ['products', 'Товары и затраты', 'owner'], ['reports', 'Отчёты', 'owner']]],
  ['Система', [['io', 'Импорт и экспорт', 'owner'], ['settings', 'Роли и доступ', 'owner']]]
];
const ALL_SECTIONS = GROUPS.flatMap(g => g[1]);

let taskCache = [];
let orderCache = [], contactCache = [], teamCache = [], notes = [], seenIds = null, notesOpen = false, pollTimer = null;
let taskFilter = 'mine';
let funnelMine = false, funnelQ = '', clientQ = '', orderQ = '', orderStage = '';
let session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
let me = null;
let route = 'home';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rubles = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const money = n => rubles.format(Number(n) || 0) + ' ₽';
const num = v => Number(String(v ?? '').replace(',', '.').replace(/\s/g, '')) || 0;
const today = () => new Date().toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString();
const fmtDT = iso => iso ? new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
const initials = name => (name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const stat = (label, value, tone = '', hint = '', go = '') => go
  ? `<div class="stat ${tone} link" role="button" tabindex="0" onclick="location.hash='${go}'" onkeydown="if(event.key==='Enter')location.hash='${go}'"><div class="lbl"><span class="dot"></span>${label}</div><b>${value}</b>${hint ? `<div class="hint">${hint}</div>` : ''}<span class="go">→</span></div>`
  : `<div class="stat ${tone}"><div class="lbl"><span class="dot"></span>${label}</div><b>${value}</b>${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
// Числовое поле: при «0» поле выделяется и заменяется вводом, ведущие нули убираются
const nf = (id, val, extra = '') => `<input class="num" id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(val)}" ${extra}>`;
const phoneHref = p => 'tel:' + String(p || '').replace(/[^+\d]/g, '');
const mailHref = e => 'mailto:' + e;
const linkHref = l => l.startsWith('http') ? l : 'https://' + l;

document.addEventListener('input', e => {
  const t = e.target;
  if (!t.classList || !t.classList.contains('num')) return;
  let v = t.value.replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = v.split('.');
  if (parts.length > 2) v = parts[0] + '.' + parts.slice(1).join('');
  v = v.replace(/^0+(?=\d)/, '');
  if (v.startsWith('.')) v = '0' + v;
  if (v !== t.value) t.value = v;
}, true);
document.addEventListener('focusin', e => {
  const t = e.target;
  if (t.classList && t.classList.contains('num') && (t.value === '0' || t.value === '')) setTimeout(() => t.select(), 0);
});
document.addEventListener('focusout', e => {
  const t = e.target;
  if (t.classList && t.classList.contains('num') && t.value === '') t.value = '0';
});
document.addEventListener('click', e => {
  if (notesOpen && !e.target.closest('.bell-wrap')) { notesOpen = false; $('notesPanel').hidden = true; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && me) loadNotes(); });

function copyField(id) {
  const el = document.getElementById(id);
  const text = (el && el.value || '').trim();
  if (!text) { toast('Поле пустое', true); return; }
  const done = () => toast('Скопировано');
  const fallback = () => {
    el.focus(); el.select(); el.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ok ? done() : toast('Не удалось скопировать', true);
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done, fallback);
  } else { fallback(); }
}

function toast(msg, bad) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, 4000);
}

// ---------- модальное окно карточки ----------
function openModal(html) {
  closeModal();
  const bg = document.createElement('div');
  bg.className = 'modal-bg'; bg.id = 'modalBg';
  bg.innerHTML = '<div class="modal" role="dialog">' + html + '</div>';
  bg.addEventListener('mousedown', e => { if (e.target === bg) closeModal(); });
  document.body.appendChild(bg);
}
function closeModal() { const m = $('modalBg'); if (m) m.remove(); }

function saveSession(s) {
  session = s;
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

async function refresh() {
  if (!session || !session.refresh_token) return false;
  const r = await fetch(SB + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: session.refresh_token })
  });
  if (!r.ok) return false;
  const d = await r.json();
  saveSession({ ...session, access_token: d.access_token, refresh_token: d.refresh_token });
  return true;
}

async function api(path, opts = {}, retried = false) {
  const headers = { apikey: KEY, 'Content-Type': 'application/json', ...(opts.headers || {}) };
  headers.Authorization = 'Bearer ' + (session ? session.access_token : KEY);
  const r = await fetch(SB + path, { ...opts, headers });
  if (r.status === 401 && session && !retried) {
    if (await refresh()) return api(path, opts, true);
    saveSession(null); location.reload(); throw new Error('Сессия истекла');
  }
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) throw new Error((data && (data.msg || data.message || data.error_description || data.error)) || ('HTTP ' + r.status));
  return data;
}
const q = (table, query = '') => api('/rest/v1/' + table + (query ? '?' + query : ''));
const ins = (table, row) => api('/rest/v1/' + table, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) });
const upd = (table, id, row) => api('/rest/v1/' + table + '?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) });
const del = (table, id) => api('/rest/v1/' + table + '?id=eq.' + id, { method: 'DELETE' });

// ---------- вход ----------
async function signIn(e) {
  e.preventDefault(); $('loginErr').textContent = '';
  try {
    const d = await api('/auth/v1/token?grant_type=password', {
      method: 'POST', body: JSON.stringify({ email: $('email').value.trim(), password: $('password').value })
    });
    $('password').value = '';
    saveSession({ access_token: d.access_token, refresh_token: d.refresh_token, email: d.user && d.user.email });
    await start();
  } catch (err) {
    $('loginErr').textContent = /invalid/i.test(err.message) ? 'Неверная почта или пароль' : err.message;
  }
}
function signOut() { clearInterval(pollTimer); saveSession(null); location.reload(); }

async function start() {
  if (!session) { $('login').hidden = false; $('app').hidden = true; return; }
  try {
    const u = await api('/auth/v1/user');
    const p = await q('profiles', 'select=role,full_name&user_id=eq.' + u.id);
    if (!p || !p.length) {
      $('login').hidden = true; $('app').hidden = false;
      $('nav').innerHTML = ''; $('who').textContent = u.email;
      $('main').innerHTML = '<div class="card"><h3>Нет доступа</h3><p class="muted">Ваш аккаунт ещё не назначен в CRM. Попросите владельца добавить вас в таблицу profiles.</p></div>';
      return;
    }
    me = { user_id: u.id, email: u.email, role: p[0].role, full_name: p[0].full_name || u.email };
  } catch (err) {
    saveSession(null); $('loginErr').textContent = 'Нужен повторный вход'; $('login').hidden = false; $('app').hidden = true; return;
  }
  $('login').hidden = true; $('app').hidden = false;
  const roleName = me.role === 'owner' ? 'Владелец' : 'Менеджер';
  $('who').textContent = me.full_name;
  $('whoRole').textContent = roleName;
  $('avatar').textContent = initials(me.full_name);
  buildNav();
  await loadTeam();
  await loadNotes();
  clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (me) loadNotes(); }, 45000);
  go(location.hash.slice(1) || (me.role === 'owner' ? 'home' : 'funnel'));
}

// ---------- навигация ----------
const canSee = s => s[2] === 'both' || s[2] === me.role;
function buildNav() {
  $('nav').innerHTML = GROUPS.map(([g, items]) => {
    const vis = items.filter(canSee);
    if (!vis.length) return '';
    return `<div class="grp">${g}</div>` + vis.map(([k, l]) =>
      `<a href="#${k}" data-r="${k}"><svg viewBox="0 0 24 24"><path d="${ICON[k]}"/></svg><span>${l}</span></a>`).join('');
  }).join('');
}
// мобильное меню: выезжающая панель из кнопки «Меню» в шапке
function toggleMenu() { document.body.classList.toggle('menu-open'); }
function closeMenu() { document.body.classList.remove('menu-open'); }
function highlightMobile() { closeMenu(); }
window.addEventListener('hashchange', () => go(location.hash.slice(1)));
function go(r) {
  if (!me) return;
  closeMenu();
  const s = ALL_SECTIONS.find(x => x[0] === r);
  if (!s || !canSee(s)) r = me.role === 'owner' ? 'home' : 'funnel';
  route = r;
  const cur = ALL_SECTIONS.find(x => x[0] === r);
  $('crumb').textContent = cur ? cur[1] : '';
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === r));
  highlightMobile();
  closeModal();
  const fn = { home, funnel, calc, orders, clients, tasks, docs, products, finance, reports, io, settings }[r];
  $('main').innerHTML = '<p class="muted">Загрузка…</p>';
  Promise.resolve().then(fn).then(markCards).catch(err => { $('main').innerHTML = `<div class="card"><p class="err">${esc(err.message)}</p></div>`; });
}
function rerender() { go(route); }
// на телефоне таблицы с 3+ колонками показываем карточками (см. CSS m-cards)
function markCards() {
  document.querySelectorAll('#main table').forEach(t => {
    const cols = t.querySelectorAll('thead th').length || (t.rows[0] ? t.rows[0].cells.length : 0);
    if (cols >= 3 && !t.classList.contains('m-tasks')) t.classList.add('m-cards');
  });
}

// ---------- команда и уведомления ----------
async function loadTeam() {
  try { teamCache = await q('team_list', 'select=user_id,full_name,role&order=full_name'); }
  catch (e) { teamCache = []; }
}
const teamName = uid => { const t = teamCache.find(x => x.user_id === uid); return t ? t.full_name : '—'; };

async function loadNotes() {
  let rows;
  try { rows = await q('notifications', 'select=*&order=created_at.desc&limit=40'); }
  catch (e) { return; }
  if (seenIds) {
    const fresh = rows.filter(n => !n.read && !seenIds.has(n.id));
    if (fresh.length) toast(fresh.length === 1 ? fresh[0].title + (fresh[0].body ? ': ' + fresh[0].body : '') : 'Новых уведомлений: ' + fresh.length);
  }
  seenIds = new Set(rows.map(n => n.id));
  notes = rows;
  paintBell();
  if (notesOpen) paintNotes();
}
function paintBell() {
  const n = notes.filter(x => !x.read).length;
  const b = $('bellCount');
  b.hidden = !n;
  b.textContent = n > 9 ? '9+' : n;
}
function paintNotes() {
  const unread = notes.filter(n => !n.read).length;
  $('notesPanel').innerHTML = `<div class="np-h"><b>Уведомления</b>${unread ? '<button class="ghost sm" onclick="readAll()">Прочитать все</button>' : ''}</div>` +
    (notes.map(n => `<div class="note ${n.read ? '' : 'new'}" onclick="readNote('${n.id}')">
      <div class="n-t">${esc(n.title)}</div>${n.body ? `<div class="n-b">${esc(n.body)}</div>` : ''}
      <div class="n-d">${fmtDT(n.created_at)}</div></div>`).join('') || '<div class="empty">Пока пусто</div>');
}
function toggleNotes() {
  notesOpen = !notesOpen;
  $('notesPanel').hidden = !notesOpen;
  if (notesOpen) { paintNotes(); loadNotes(); }
}
async function readNote(id) {
  const n = notes.find(x => x.id === id);
  if (!n || n.read) return;
  n.read = true; paintBell(); paintNotes();
  try { await upd('notifications', id, { read: true }); } catch (e) {}
}
async function readAll() {
  notes.forEach(n => n.read = true); paintBell(); paintNotes();
  try { await api('/rest/v1/notifications?read=eq.false', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ read: true }) }); } catch (e) {}
}

// ---------- расчёт заказа ----------
// Себестоимость = (себестоимость + доставка) × кол-во + доп. статьи.
// Реклама = % от суммы заказа. Плата менеджера = ₽ за шт. или % от суммы.
function calcOrder(p, qty, price, costs, designTotal = 0) {
  const amount = qty * price + designTotal;
  if (!p) return { amount, cost: 0, ad: 0, fee: 0, profit: amount };
  const extra = (costs || []).filter(c => c.product_id === p.id)
    .reduce((s, c) => s + (c.per_unit ? num(c.amount) * qty : num(c.amount)), 0);
  const cost = qty * (num(p.unit_cost) + num(p.delivery_cost)) + extra;
  const ad = amount * num(p.ad_percent) / 100;
  const fee = p.manager_fee_type === 'percent' ? amount * num(p.manager_fee_value) / 100 : num(p.manager_fee_value) * qty;
  return { amount, cost, ad, fee, profit: amount - cost - ad - fee };
}
function orderEconomics(o, products, costs) {
  return calcOrder(products.find(x => x.id === o.product_id), num(o.qty), num(o.price_per_unit), costs, designSum(o));
}
const stageName = k => SL[k] || k;
const orderNo = o => (o.order_no != null ? '№ ' + o.order_no : '№ —');
const designSum = o => o.design_included ? 0 : num(o.design_qty) * num(o.design_price_per_unit);
const orderSum = o => num(o.qty) * num(o.price_per_unit) + designSum(o);
const newOrderLink = '<a class="order-action" href="#calc">＋ Новый заказ</a>';
const designCountField = (id, count) => `<label>Количество дизайнов<input id="${id}" type="number" step="1" min="1" max="2147483647" inputmode="numeric" value="${esc(count || 1)}"></label>`;
function bindDesignToggle(toggle, fields, qty, onChange) {
  const sync = () => {
    fields.hidden = !toggle.checked;
    qty.disabled = !toggle.checked;
    qty.required = toggle.checked;
    onChange();
  };
  toggle.addEventListener('change', sync);
  sync();
}

// ---------- главная (владелец) ----------
async function home() {
  const [orders, products, costs, fin, fixed, openTasks] = await Promise.all([
    q('orders', 'select=*'), q('products', 'select=*'), q('product_costs', 'select=*'),
    q('finances', 'select=*'), q('fixed_expenses', 'select=*&active=eq.true&order=name'),
    q('tasks', 'select=id,due_at,done,assignee_id&done=eq.false')
  ]);
  orderCache = orders;
  const month = today().slice(0, 7);
  const active = orders.filter(o => o.stage !== 'cancelled');
  const inWork = active.filter(o => o.stage !== DONE);
  const monthOrders = active.filter(o => (o.created_at || '').slice(0, 7) === month);
  const m = monthOrders.reduce((s, o) => {
    const e = orderEconomics(o, products, costs);
    return { amount: s.amount + e.amount, profit: s.profit + e.profit, ad: s.ad + e.ad, fee: s.fee + e.fee, cost: s.cost + e.cost };
  }, { amount: 0, profit: 0, ad: 0, fee: 0, cost: 0 });
  const monthFin = fin.filter(f => (f.date || '').slice(0, 7) === month);
  const extraIncome = monthFin.filter(f => f.kind === 'income').reduce((s, f) => s + num(f.amount), 0);
  const extraExpense = monthFin.filter(f => f.kind === 'expense').reduce((s, f) => s + num(f.amount), 0);
  const fixedTotal = fixed.reduce((s, f) => s + num(f.amount), 0);
  const net = m.profit + extraIncome - extraExpense - fixedTotal;
  const gap = fixedTotal + extraExpense - extraIncome - m.profit;
  const avgProfit = monthOrders.length ? m.profit / monthOrders.length : 0;
  const ordersLeft = gap > 0 && avgProfit > 0 ? Math.ceil(gap / avgProfit) : 0;
  const overdue = inWork.filter(o => o.due_date && o.due_date < today());
  const overdueTasks = openTasks.filter(t => t.due_at && t.due_at < nowIso());
  const upcoming = inWork.filter(o => o.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 8);
  $('main').innerHTML = `
    <div class="ph"><div><h2>Главная</h2><p>Итоги за ${month}</p></div></div>
    <div class="stats">
      ${stat('Выручка по заказам', money(m.amount), 'brand', '', 'reports')}
      ${stat('Себестоимость и доставка', money(m.cost), 'warn')}
      ${stat('Реклама', money(m.ad), 'warn')}
      ${stat('Зарплата менеджера по заказам', money(m.fee), 'warn')}
      ${stat('Прибыль по заказам', money(m.profit), 'good')}
      ${stat('Обязательные платежи в месяц', money(fixedTotal), 'bad', '', 'finance')}
      ${stat('Доп. доходы', money(extraIncome), 'good')}
      ${stat('Доп. расходы', money(extraExpense), extraExpense ? 'bad' : '')}
      ${stat('Чистая прибыль за месяц', money(net), net < 0 ? 'bad' : 'good', 'прибыль − обязательные − доп. расходы + доп. доходы')}
      ${stat('До безубыточности', gap > 0 ? ordersLeft + ' зак.' : 'покрыто', gap > 0 ? 'bad' : 'good', gap > 0 ? 'не хватает ' + money(gap) : 'обязательные платежи закрыты')}
      ${stat('Заказов в работе', inWork.length, 'brand', '', 'orders')}
      ${stat('Заказов просрочено', overdue.length, overdue.length ? 'bad' : '', '', 'orders')}
      ${stat('Задач открыто', openTasks.length, 'brand', '', 'tasks')}
      ${stat('Задач просрочено', overdueTasks.length, overdueTasks.length ? 'bad' : '', '', 'tasks')}
    </div>
    <div class="grid2">
      <div class="card"><div class="ch"><h3>Обязательные платежи</h3></div>
        <div class="tbl-wrap"><table>${fixed.map(f => `<tr><td>${esc(f.name)}</td><td style="text-align:right"><b>${money(f.amount)}</b> в месяц</td></tr>`).join('') || '<tr><td class="muted">Не заданы</td></tr>'}</table></div>
      </div>
      <div class="card"><div class="ch"><h3>Ближайшие сроки</h3></div>
        <div class="tbl-wrap"><table>${upcoming.map(o => `<tr>
          <td class="${o.due_date < today() ? 'overdue' : ''}">${esc(o.due_date)}</td><td><span class="pill brand">${orderNo(o)}</span></td>
          <td>${esc(o.product_name)}</td><td class="muted">${esc(o.buyer_name)}</td><td><span class="pill">${stageName(o.stage)}</span></td></tr>`).join('') || '<tr><td class="muted">Открытых заказов с датой нет</td></tr>'}</table></div>
      </div>
    </div>`;
}

// ---------- воронка ----------
async function funnel() {
  const [orders, contacts] = await Promise.all([q('orders', 'select=*&order=due_date.asc.nullslast'), q('contacts', 'select=id,name')]);
  orderCache = orders; contactCache = contacts;
  $('main').innerHTML = `<div class="ph"><div><h2>Воронка продаж</h2><p>Заказы по этапам производства</p></div>${newOrderLink}</div>
    <div class="card flush" style="margin-bottom:14px"><div class="toolbar">
      <input id="fSearch" placeholder="Поиск: товар, покупатель, номер" value="${esc(funnelQ)}" oninput="funnelQ=this.value;paintBoard()" style="max-width:340px">
      <div class="seg">
        <button class="${funnelMine ? '' : 'on'}" onclick="funnelMine=false;rerender()">Все заказы</button>
        <button class="${funnelMine ? 'on' : ''}" onclick="funnelMine=true;rerender()">Мои</button>
      </div>
    </div></div>
    <div id="board"></div>`;
  paintBoard();
}
function filteredOrders() {
  const s = (funnelQ || '').trim().toLowerCase();
  return orderCache.filter(o => (!funnelMine || o.manager_id === me.user_id) &&
    (!s || [o.product_name, o.buyer_name, orderNo(o)].some(v => String(v || '').toLowerCase().includes(s))));
}
function cardHtml(o) {
  const od = o.due_date && o.due_date < today() && o.stage !== DONE;
  return `<div class="kcard" style="--sc:${SC[o.stage]}" draggable="true" ondragstart="event.dataTransfer.setData('text/plain','${o.id}');this.classList.add('dragging')" ondragend="this.classList.remove('dragging')" onclick="if(!event.target.closest('select'))openOrder('${o.id}')">
    <div class="top"><span class="pill brand">${orderNo(o)}</span><span class="${od ? 'overdue' : ''}">${o.due_date ? esc(o.due_date) : 'без срока'}</span></div>
    <div class="ttl">${esc(o.product_name || 'Без названия')} × ${o.qty}</div>
    <div class="who">${esc(o.buyer_name || '—')}</div>
    <div class="foot"><span class="amt">${money(orderSum(o))}</span>
      <select onchange="setStage('${o.id}',this.value)">${ALL_STAGES.map(([k, l]) => `<option value="${k}"${k === o.stage ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="mgr">Менеджер: ${esc(teamName(o.manager_id))}</div>
  </div>`;
}
function boardHtml() {
  const rows = filteredOrders();
  return `<div class="kanban">${STAGES.map(([k, label, color]) => {
    const list = rows.filter(o => o.stage === k);
    const sum = list.reduce((s, o) => s + orderSum(o), 0);
    return `<div class="col" style="--sc:${color}" ondragover="event.preventDefault();this.classList.add('over')" ondragleave="this.classList.remove('over')" ondrop="dropOn(event,'${k}')">
      <div class="col-head"><span class="t">${label}</span><span class="pill">${list.length}</span></div>
      <div class="sum">${money(sum)}</div>
      ${list.map(cardHtml).join('') || '<div class="drop">Перетащите сюда</div>'}
    </div>`;
  }).join('')}</div>`;
}
function dropOn(e, stage) {
  e.preventDefault();
  document.querySelectorAll('.col.over').forEach(c => c.classList.remove('over'));
  setStage(e.dataTransfer.getData('text/plain'), stage);
}
// Этап меняется сразу на экране, запись в базу идёт фоном; при ошибке возвращаем назад
async function setStage(id, stage) {
  const o = orderCache.find(x => x.id === id);
  if (!o || o.stage === stage) return;
  const prev = o.stage;
  o.stage = stage; paintBoard();
  try { await upd('orders', id, { stage }); }
  catch (err) { o.stage = prev; paintBoard(); toast('Не удалось сохранить этап: ' + err.message, true); }
}
function paintBoard() {
  if (route === 'funnel' && $('board')) $('board').innerHTML = boardHtml();
  if (route === 'orders' && $('ordersBody')) paintOrders();
}

// ---------- карточка заказа ----------
async function openOrder(id) {
  const o = orderCache.find(x => x.id === id);
  if (!o) return;
  const isOwner = me.role === 'owner';
  const [products, costs, tariff] = await Promise.all([
    isOwner ? q('products', 'select=*') : [],
    isOwner ? q('product_costs', 'select=*') : [],
    !isOwner && o.product_id && o.design_price_per_unit == null && o.design_included !== true
      ? q('product_list', 'select=design_price,design_included&id=eq.' + encodeURIComponent(o.product_id))
      : []
  ]);
  const product = isOwner ? products.find(p => p.id === o.product_id) : tariff[0];
  const designIncluded = o.design_included ?? (o.design_price_per_unit == null && product?.design_included === true);
  const designRate = designIncluded ? 0 : o.design_price_per_unit ?? product?.design_price;
  const eco = isOwner ? orderEconomics(o, products, costs) : null;
  openModal(`
    <div class="ch"><div><span class="pill brand">${orderNo(o)}</span> <b style="font-size:17px;margin-left:6px">${esc(o.product_name || 'Заказ')}</b></div>
      <button class="ghost sm" onclick="closeModal()">Закрыть</button></div>
    <div class="form">
      <label>Статус<select id="mStage">${ALL_STAGES.map(([k, l]) => `<option value="${k}"${k === o.stage ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Менеджер<select id="mManager" ${isOwner ? '' : 'disabled'}>${teamCache.map(t => `<option value="${t.user_id}"${t.user_id === o.manager_id ? ' selected' : ''}>${esc(t.full_name)}</option>`).join('')}</select></label>
      <label>Количество, шт.${nf('mQty', o.qty)}</label>
      ${isOwner ? `<label>Цена за штуку, ₽<input value="${esc(o.price_per_unit)}" readonly></label>` : ''}
      <div class="design-block">
        <label class="design-toggle"><input id="mDesign" type="checkbox" ${num(o.design_qty) ? 'checked' : ''}> Добавить дизайн</label>
        <div id="mDesignFields" class="form design-fields" hidden>
          ${designCountField('mDesignQty', o.design_qty)}
          ${isOwner && !designIncluded ? `<label>Цена за дизайн, ₽<input id="mDesignPrice" type="number" value="${esc(designRate ?? '')}" min="0" step="0.01" inputmode="decimal" placeholder="Цена не задана"></label>` : ''}
          ${isOwner && designIncluded ? '<p class="muted">Дизайн включён в цену товара.</p>' : ''}
        </div>
      </div>
      <label>Срок сдачи<input id="mDue" type="date" value="${esc(o.due_date || '')}"></label>
      <label class="copy-field">Покупатель<span class="copy-row"><input id="mBuyer" value="${esc(o.buyer_name || '')}"><button type="button" class="copy-btn" title="Скопировать" aria-label="Скопировать покупателя" onclick="copyField('mBuyer')">⧉</button></span></label>
      <label class="copy-field">Ссылка на покупателя<span class="copy-row"><input id="mLink" value="${esc(o.buyer_link || '')}" placeholder="t.me/…, vk.com/…" spellcheck="false" autocapitalize="off" autocorrect="off"><button type="button" class="copy-btn" title="Скопировать" aria-label="Скопировать ссылку" onclick="copyField('mLink')">⧉</button></span></label>
      <label style="grid-column:1/-1">Комментарий<textarea id="mNote" rows="3">${esc(o.note || '')}</textarea></label>
    </div>
    <div class="kv total" style="margin-top:14px"><span>Сумма заказа</span><b id="mOrderTotal">${money(orderSum(o))}</b></div>
    ${eco ? `<div id="mOrderEconomics" class="calc-box" style="margin-top:16px">
      <div class="kv"><span>Себестоимость и доставка</span><b>− ${money(eco.cost)}</b></div>
      <div class="kv"><span>Реклама</span><b>− ${money(eco.ad)}</b></div>
      <div class="kv"><span>Плата менеджера</span><b>− ${money(eco.fee)}</b></div>
      <div class="kv total"><span>Прибыль по заказу</span><b style="color:${eco.profit < 0 ? 'var(--bad)' : 'var(--good)'}">${money(eco.profit)}</b></div>
    </div>` : ''}
    <div class="row-end">
      ${isOwner ? `<button class="danger sm" onclick="deleteOrder('${o.id}')">Удалить заказ</button>` : ''}
      <button id="mOrderSave">Сохранить</button>
    </div>`);

  const priceField = $('mDesignPrice');
  const updateTotal = () => {
    const designQty = $('mDesign').checked ? num($('mDesignQty').value) : 0;
    const rate = priceField ? priceField.valueAsNumber : designRate;
    const updated = { ...o, qty: num($('mQty').value), design_qty: designQty, design_price_per_unit: rate, design_included: designIncluded };
    $('mOrderTotal').textContent = designQty && (rate == null || Number.isNaN(rate)) ? '—' : money(orderSum(updated));
    if (eco) {
      const current = orderEconomics(updated, products, costs);
      const [cost, ad, fee, profit] = $('mOrderEconomics').querySelectorAll('b');
      cost.textContent = '− ' + money(current.cost);
      ad.textContent = '− ' + money(current.ad);
      fee.textContent = '− ' + money(current.fee);
      profit.textContent = money(current.profit);
      profit.style.color = current.profit < 0 ? 'var(--bad)' : 'var(--good)';
    }
  };
  bindDesignToggle($('mDesign'), $('mDesignFields'), $('mDesignQty'), updateTotal);
  $('mQty').addEventListener('input', updateTotal);
  $('mDesignQty').addEventListener('input', updateTotal);
  priceField?.addEventListener('input', updateTotal);
  $('mOrderSave').addEventListener('click', () => saveOrderCard(id, designRate));
}
async function saveOrderCard(id, catalogDesignRate) {
  const submit = $('mOrderSave');
  if (submit.disabled) return;
  const design = $('mDesign').checked;
  const designQty = $('mDesignQty');
  const designPrice = $('mDesignPrice');
  if (design && !designQty.reportValidity()) return;
  const designRate = designPrice ? designPrice.valueAsNumber : catalogDesignRate;
  if (design && designPrice && !designPrice.reportValidity()) return;
  if (design && (designRate == null || Number.isNaN(designRate))) {
    toast('Владелец должен указать цену за дизайн в карточке товара или заказа.', true);
    return;
  }
  const row = {
    stage: $('mStage').value,
    qty: Math.max(1, Math.round(num($('mQty').value))),
    design_qty: design ? designQty.valueAsNumber : 0,
    due_date: $('mDue').value || null,
    buyer_name: $('mBuyer').value.trim(),
    buyer_link: $('mLink').value.trim(),
    note: $('mNote').value.trim()
  };
  if (me.role === 'owner') {
    row.manager_id = $('mManager').value;
    if (design && designPrice) row.design_price_per_unit = designPrice.valueAsNumber;
  }
  submit.disabled = true;
  try { await upd('orders', id, row); closeModal(); toast('Заказ сохранён'); rerender(); }
  catch (err) { toast('Не удалось сохранить: ' + err.message, true); }
  finally { submit.disabled = false; }
}
const pendingOrderDeletions = new Set();
async function deleteOrder(id) {
  if (me?.role !== 'owner') { toast('Удалять заказы может только владелец', true); return; }
  if (pendingOrderDeletions.has(id)) return;
  const order = orderCache.find(o => o.id === id);
  if (!order) { toast('Заказ не найден. Обновите список.', true); return; }
  const label = order.order_no == null ? '' : ' ' + orderNo(order);
  if (!confirm('Удалить заказ' + label + '? Действие необратимо.')) return;
  pendingOrderDeletions.add(id);
  try {
    const deleted = await api('/rest/v1/orders?id=eq.' + encodeURIComponent(id) + '&select=id', {
      method: 'DELETE', headers: { Prefer: 'return=representation' }
    });
    if (deleted?.[0]?.id !== id) {
      toast('Заказ' + label + ' не удалён. Обновите список и проверьте права доступа.', true);
      return;
    }
    closeModal();
    toast('Заказ' + label + ' удалён');
    rerender();
  } catch (err) {
    toast('Не удалось удалить заказ' + label + '. ' + err.message, true);
  } finally {
    pendingOrderDeletions.delete(id);
  }
}

// ---------- новый заказ ----------
async function calc() {
  const isOwner = me.role === 'owner';
  const [products, contacts, productDetails, costs] = await Promise.all([
    q('product_list', 'select=id,name,sale_price,design_price,design_included&active=eq.true&order=name'),
    q('contacts', 'select=id,name,link&order=name'),
    isOwner ? q('products', 'select=*') : [],
    isOwner ? q('product_costs', 'select=*') : []
  ]);
  if (route !== 'calc') return;

  $('main').innerHTML = `<div class="ph"><div><h2>Новый заказ</h2><p>Номер присвоится после сохранения</p></div></div>
    <form id="newOrder" class="order-editor">
      <div>
        <section class="card">
          <h3>Покупатель</h3>
          <div class="form">
            <label class="order-wide">Контакт из базы<select name="contact"><option value="">Ввести данные вручную</option>${contacts.map(c => `<option value="${esc(c.id)}">${esc(c.name)}${c.link ? ' · ' + esc(c.link) : ''}</option>`).join('')}</select></label>
            <label>Имя или компания <span aria-hidden="true">*</span><input name="buyer" required placeholder="Как обращаться к клиенту"></label>
            <label>Ссылка на переписку<input name="link" placeholder="t.me/… или vk.com/…"></label>
          </div>
        </section>
        <section class="card">
          <h3>Тираж и дизайн</h3>
          <div class="form">
            <label>Товар <span aria-hidden="true">*</span><select name="product" required><option value="">Выберите товар</option>${products.map(p => `<option value="${esc(p.id)}">${esc(p.name)}${isOwner ? (p.sale_price == null ? ' · цена не задана' : ' · ' + money(p.sale_price)) : ''}</option>`).join('')}</select></label>
            <label>Количество товара, шт. <span aria-hidden="true">*</span><input name="qty" type="number" inputmode="numeric" min="1" max="2147483647" step="1" value="1" required></label>
            <div class="design-block">
              <label class="design-toggle"><input name="design" type="checkbox"> Добавить дизайн</label>
              <div id="cDesignFields" class="form design-fields" hidden>
                ${designCountField('cDesignQty', 1)}
              </div>
            </div>
          </div>
        </section>
        <section class="card">
          <h3>Срок и детали</h3>
          <div class="form">
            <label>Дата сдачи<input name="due" type="date"><small>Можно указать после согласования с клиентом.</small></label>
            <label class="order-wide">Внутренний комментарий<textarea name="note" rows="3" placeholder="Размер, материал и другие договорённости по заказу"></textarea></label>
          </div>
        </section>
      </div>
      <aside class="card order-summary">
        <h3>Сводка заказа</h3>
        <div id="preview" aria-live="polite"></div>
        <div class="kv"><span>Ответственная</span><b>${esc(me.full_name)}</b></div>
        <p id="cMsg" class="err" role="alert" hidden></p>
        <button type="submit">Создать заказ</button>
      </aside>
    </form>`;

  const form = $('newOrder');
  const fields = form.elements;
  const designQty = $('cDesignQty');
  const preview = $('preview');
  const message = $('cMsg');
  const submit = form.querySelector('button[type="submit"]');
  const selectedProduct = () => products.find(p => String(p.id) === fields.product.value);
  const updateSummary = () => {
    const product = selectedProduct();
    const qty = fields.qty.valueAsNumber || 0;
    const designs = fields.design.checked ? designQty.valueAsNumber || 0 : 0;
    const price = product?.sale_price;
    const designIncluded = product?.design_included === true;
    const designRate = designIncluded ? 0 : product?.design_price;
    const missingPrice = product && (price == null || (fields.design.checked && designRate == null));
    const details = productDetails.find(p => p.id === product?.id);
    const designTotal = num(designRate) * designs;
    const result = calcOrder(details, qty, num(price), costs, designTotal);
    const total = product && !missingPrice ? money(result.amount) : '—';
    const priceMessage = product?.sale_price == null
      ? 'Владелец должен указать цену за штуку в карточке товара.'
      : 'Владелец должен указать цену за дизайн в карточке товара.';
    preview.innerHTML = `
      <div class="order-total"><span>Сумма заказа</span><strong>${total}</strong></div>
      ${!product ? '<p class="muted">Выберите товар, чтобы увидеть сумму.</p>' : ''}
      ${missingPrice ? `<p class="err">${priceMessage}</p>` : ''}
      ${isOwner && product ? `<div class="kv"><span>Товар, ${qty} шт.</span><b>${price == null ? '—' : money(price) + ' / шт.'}</b></div>
      ${fields.design.checked ? `<div class="kv"><span>Дизайн, ${designs} шт.</span><b>${designIncluded ? 'Включён в цену' : designRate == null ? '—' : money(designRate) + ' / шт.'}</b></div>` : ''}` : ''}
      ${details && !missingPrice ? `<div class="kv"><span>Себестоимость и доставка</span><b>${money(result.cost)}</b></div>
      <div class="kv"><span>Реклама</span><b>${money(result.ad)}</b></div>
      <div class="kv"><span>Плата менеджера</span><b>${money(result.fee)}</b></div>
      <div class="kv"><span>Прибыль по заказу</span><b>${money(result.profit)}</b></div>` : ''}`;
    fields.product.setCustomValidity(missingPrice ? priceMessage : '');
  };

  fields.contact.addEventListener('change', () => {
    const contact = contacts.find(c => String(c.id) === fields.contact.value);
    if (contact) {
      fields.buyer.value = contact.name || '';
      fields.link.value = contact.link || '';
    }
    fields.buyer.setCustomValidity('');
  });
  fields.buyer.addEventListener('input', () => fields.buyer.setCustomValidity(''));
  fields.product.addEventListener('change', updateSummary);
  fields.qty.addEventListener('input', updateSummary);
  designQty.addEventListener('input', updateSummary);
  bindDesignToggle(fields.design, $('cDesignFields'), designQty, updateSummary);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const buyer = fields.buyer.value.trim();
    if (!buyer) {
      fields.buyer.setCustomValidity('Укажите имя покупателя или название компании.');
      fields.buyer.reportValidity();
      return;
    }
    const product = selectedProduct();
    if (!product) return;
    submit.disabled = true;
    submit.textContent = 'Сохраняем…';
    message.hidden = true;
    try {
      const [created] = await ins('orders', {
        product_id: product.id, product_name: product.name,
        qty: fields.qty.valueAsNumber, price_per_unit: Number(product.sale_price),
        design_qty: fields.design.checked ? designQty.valueAsNumber : 0,
        due_date: fields.due.value || null, buyer_name: buyer,
        buyer_link: fields.link.value.trim(), contact_id: fields.contact.value || null,
        note: fields.note.value.trim(), stage: 'new', manager_id: me.user_id
      });
      toast(created?.order_no == null ? 'Заказ создан' : 'Заказ № ' + created.order_no + ' создан');
      if (form.isConnected) {
        orderQ = '';
        orderStage = '';
        location.hash = 'orders';
      }
    } catch (err) {
      message.textContent = 'Не удалось создать заказ. ' + err.message;
      message.hidden = false;
    } finally {
      submit.disabled = false;
      submit.textContent = 'Создать заказ';
    }
  });
}

// ---------- заказы ----------
async function orders() {
  orderCache = await q('orders', 'select=*&order=created_at.desc,order_no.desc');
  $('main').innerHTML = `<div class="ph"><div><h2>Заказы</h2><p>Сначала новые по дате создания. Нажмите на заказ, чтобы открыть его.</p></div>${newOrderLink}</div>
    <div class="card flush">
      <div class="toolbar">
        <input id="oSearch" placeholder="Поиск: товар, покупатель, номер" value="${esc(orderQ)}" oninput="orderQ=this.value;paintOrders()" style="max-width:320px">
        <select id="oStage" onchange="orderStage=this.value;paintOrders()" style="max-width:220px"><option value="">Все статусы</option>${ALL_STAGES.map(([k, l]) => `<option value="${k}"${k === orderStage ? ' selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>Номер</th><th>Срок</th><th>Товар</th><th>Кол-во</th><th>Сумма</th><th>Покупатель</th><th>Менеджер</th><th>Статус</th>${me.role === 'owner' ? '<th></th>' : ''}</tr></thead>
        <tbody id="ordersBody"></tbody>
      </table></div>
    </div>`;
  paintOrders();
}
function paintOrders() {
  const s = (orderQ || '').trim().toLowerCase();
  const rows = orderCache.filter(o => (!orderStage || o.stage === orderStage) &&
    (!s || [o.product_name, o.buyer_name, orderNo(o)].some(v => String(v || '').toLowerCase().includes(s))));
  $('ordersBody').innerHTML = rows.map(o => `<tr class="orow" style="cursor:pointer" onclick="if(!event.target.closest('select,button,a'))openOrder('${o.id}')">
      <td class="c-no"><span class="pill brand">${orderNo(o)}</span></td>
      <td class="c-due">${esc(o.due_date || '—')}</td>
      <td class="c-prod">${esc(o.product_name)}<span class="m-buyer"> · ${esc(o.buyer_name || "")}</span></td>
      <td class="c-qty">${o.qty}</td>
      <td class="c-sum"><b>${money(orderSum(o))}</b></td>
      <td class="c-buyer">${esc(o.buyer_name)}${o.buyer_link ? ` <a href="${esc(linkHref(o.buyer_link))}" target="_blank" rel="noopener">ссылка</a>` : ''}</td>
      <td class="c-mgr muted">${esc(teamName(o.manager_id))}</td>
      <td class="c-stage"><select class="inline" onchange="setStage('${o.id}',this.value)">${ALL_STAGES.map(([k, l]) => `<option value="${k}"${k === o.stage ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
      ${me.role === 'owner' ? `<td class="c-del"><button class="danger x" aria-label="Удалить заказ ${orderNo(o)}" onclick="deleteOrder('${o.id}')">×</button></td>` : ''}
    </tr>`).join('') || `<tr><td colspan="9" class="empty">Заказов не найдено</td></tr>`;
}
async function removeRow(table, id) {
  if (!confirm('Удалить запись?')) return;
  try { await del(table, id); toast('Удалено'); rerender(); } catch (err) { toast(err.message, true); }
}

// ---------- контакты ----------
async function clients() {
  contactCache = await q('contacts', 'select=*,companies(name)&order=created_at.desc');
  $('main').innerHTML = `<div class="ph"><div><h2>Контакты</h2><p>Клиенты B2C и B2B. Нажмите строку, чтобы открыть карточку клиента</p></div></div>
    <div class="card"><div class="ch"><h3>Новый контакт</h3></div>
      <div class="form">
        <label>Имя<input id="kName"></label><label>Телефон<input id="kPhone"></label>
        <label>Почта<input id="kEmail"></label><label>Ссылка<input id="kLink" placeholder="t.me/…"></label>
        <label>Сегмент<select id="kSeg">${SEG.map(s => `<option>${s}</option>`).join('')}</select></label>
        <label>Компания<input id="kCompany" placeholder="для B2B"></label>
      </div>
      <div class="row-end"><span id="kMsg" class="muted"></span><button onclick="saveContact()">Сохранить</button></div></div>
    <div class="card flush">
      <div class="toolbar">
        <input id="kSearch" placeholder="Поиск: имя, телефон, почта, ссылка" value="${esc(clientQ)}" oninput="clientQ=this.value;paintClients()" style="max-width:360px">
        <span class="muted" id="kCount"></span>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>Имя</th><th>Сегмент</th><th>Телефон</th><th>Почта</th><th>Ссылка</th><th></th></tr></thead>
        <tbody id="clientsBody"></tbody>
      </table></div>
    </div>`;
  paintClients();
}
function paintClients() {
  const s = (clientQ || '').trim().toLowerCase();
  const rows = contactCache.filter(c => !s || [c.name, c.phone, c.email, c.link, c.companies && c.companies.name].some(v => String(v || '').toLowerCase().includes(s)));
  $('kCount').textContent = 'Найдено: ' + rows.length;
  $('clientsBody').innerHTML = rows.map(c => `<tr style="cursor:pointer" onclick="if(!event.target.closest('a,button'))openContact('${c.id}')">
      <td class="ttl2">${esc(c.name)}${c.companies && c.companies.name ? `<div class="muted" style="font-size:12px;font-weight:400">${esc(c.companies.name)}</div>` : ''}</td>
      <td><span class="pill ${c.segment === 'B2B' ? 'brand' : ''}">${esc(c.segment)}</span></td>
      <td>${c.phone ? `<a href="${esc(phoneHref(c.phone))}">${esc(c.phone)}</a>` : ''}</td>
      <td>${c.email ? `<a href="${esc(mailHref(c.email))}">${esc(c.email)}</a>` : ''}</td>
      <td>${c.link ? `<a href="${esc(linkHref(c.link))}" target="_blank" rel="noopener">${esc(c.link)}</a>` : ''}</td>
      <td><button class="danger x" onclick="removeRow('contacts','${c.id}')">×</button></td></tr>`).join('')
    || '<tr><td colspan="6" class="empty">Ничего не найдено</td></tr>';
}
async function openContact(id) {
  const c = contactCache.find(x => x.id === id);
  if (!c) return;
  const linked = await q('orders', 'select=id,order_no,product_name,qty,price_per_unit,design_qty,design_price_per_unit,design_included,stage&contact_id=eq.' + id + '&order=order_no.desc');
  openModal(`
    <div class="ch"><b style="font-size:17px">${esc(c.name)}</b><button class="ghost sm" onclick="closeModal()">Закрыть</button></div>
    <div class="form">
      <label>Имя<input id="cName" value="${esc(c.name)}"></label>
      <label>Компания<input id="cCompany" value="${esc(c.companies && c.companies.name || '')}" placeholder="для B2B"></label>
      <label>Сегмент<select id="cSegM">${SEG.map(s => `<option${s === c.segment ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
      <label>Телефон<input id="cPhone" value="${esc(c.phone || '')}"></label>
      <label>Почта<input id="cEmail" value="${esc(c.email || '')}"></label>
      <label style="grid-column:1/-1">Ссылка<input id="cLinkM" value="${esc(c.link || '')}"></label>
    </div>
    <h3 style="margin:18px 0 8px">Заказы клиента (${linked.length})</h3>
    <div class="tbl-wrap"><table>${linked.map(o => `<tr style="cursor:pointer" onclick="closeModal();openOrder('${o.id}')"><td><span class="pill brand">${orderNo(o)}</span></td><td>${esc(o.product_name)} × ${o.qty}</td><td><b>${money(orderSum(o))}</b></td><td><span class="pill">${stageName(o.stage)}</span></td></tr>`).join('') || '<tr><td class="muted">Заказов пока нет</td></tr>'}</table></div>
    <div class="row-end"><button onclick="saveContactCard('${c.id}')">Сохранить</button></div>`);
}
async function saveContactCard(id) {
  const name = $('cName').value.trim();
  if (!name) { toast('Введите имя', true); return; }
  try {
    const companyName = $('cCompany') ? $('cCompany').value.trim() : '';
    const cur = contactCache.find(x => x.id === id);
    let company_id = cur ? cur.company_id : null;
    if (companyName) {
      if (cur && cur.companies && cur.companies.name === companyName && cur.company_id) { /* без изменений */ }
      else { const c = await ins('companies', { name: companyName, segment: $('cSegM').value }); company_id = c[0].id; }
    } else { company_id = null; }
    await upd('contacts', id, { name, segment: $('cSegM').value, phone: $('cPhone').value.trim(), email: $('cEmail').value.trim(), link: $('cLinkM').value.trim(), company_id });
    closeModal(); toast('Контакт сохранён'); rerender();
  } catch (err) { toast(err.message, true); }
}
async function saveContact() {
  if (!$('kName').value.trim()) { $('kMsg').textContent = 'Введите имя'; return; }
  try {
    let company_id = null;
    if ($('kCompany').value.trim()) {
      const c = await ins('companies', { name: $('kCompany').value.trim(), segment: $('kSeg').value });
      company_id = c[0].id;
    }
    await ins('contacts', { name: $('kName').value.trim(), phone: $('kPhone').value.trim(), email: $('kEmail').value.trim(), link: $('kLink').value.trim(), segment: $('kSeg').value, company_id });
    toast('Контакт сохранён');
    rerender();
  } catch (err) { toast(err.message, true); }
}

// ---------- задачи ----------
// окно задачи: полный текст и управление (тот же функционал, что в строке)
function openTask(id) {
  const t = (taskCache || []).find(x => x.id === id);
  if (!t) return;
  const late = t.due_at && !t.done && t.due_at < nowIso();
  openModal(`
    <div class="ch"><b style="font-size:16px">Задача</b><button class="ghost sm" onclick="closeModal()">Закрыть</button></div>
    <div class="form">
      <div style="font-size:15px;font-weight:600;line-height:1.35;white-space:pre-wrap;word-break:break-word">${esc(t.title)}</div>
      <label class="row-end" style="justify-content:flex-start;gap:8px"><input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask('${t.id}',this.checked);closeModal()"> Выполнена</label>
      <label>Исполнитель
        <select onchange="reassign('${t.id}',this.value)">${teamCache.map(x => `<option value="${x.user_id}"${x.user_id === t.assignee_id ? ' selected' : ''}>${esc(x.full_name)}</option>`).join('')}</select>
      </label>
      <div class="muted" style="font-size:13px">Поставил: ${esc(teamName(t.author_id))}</div>
      <div class="${late ? 'overdue' : 'muted'}" style="font-size:13px">Срок: ${t.due_at ? fmtDT(t.due_at) : '—'}</div>
      <div class="row-end"><button class="danger" onclick="closeModal();removeRow('tasks','${t.id}')">Удалить задачу</button></div>
    </div>`);
}
async function tasks() {
  const [rows, contacts] = await Promise.all([
    q('tasks', 'select=*&order=done.asc,due_at.asc.nullslast'),
    q('contacts', 'select=id,name&order=name')
  ]);
  taskCache = rows;
  const mine = rows.filter(t => t.assignee_id === me.user_id).length;
  const byMe = rows.filter(t => t.author_id === me.user_id && t.assignee_id !== me.user_id).length;
  const list = rows.filter(t => taskFilter === 'mine' ? t.assignee_id === me.user_id
    : taskFilter === 'by' ? t.author_id === me.user_id && t.assignee_id !== me.user_id : true);
  const now = nowIso();
  $('main').innerHTML = `<div class="ph"><div><h2>Задачи</h2><p>При назначении задачи коллеге уведомление появится в его колокольчике CRM.</p></div></div>
    <div class="card"><div class="ch"><h3>Новая задача</h3></div>
      <div class="form">
        <label style="grid-column:span 2">Что сделать<input id="tTitle" placeholder="например, обновить макет для заказа"></label>
        <label>Исполнитель<select id="tAssignee">${teamCache.map(t => `<option value="${t.user_id}"${t.user_id === me.user_id ? ' selected' : ''}>${esc(t.full_name)}${t.user_id === me.user_id ? ' (я)' : ''}</option>`).join('') || `<option value="${me.user_id}">Я</option>`}</select></label>
        <label>Срок<input id="tDue" type="datetime-local"></label>
        <label>Контакт<select id="tContact"><option value="">—</option>${contacts.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
      </div>
      <div class="row-end"><span id="tMsg" class="muted"></span><button onclick="saveTask()">Поставить задачу</button></div></div>
    <div class="card flush">
      <div class="toolbar">
        <div class="seg">
          <button class="${taskFilter === 'mine' ? 'on' : ''}" onclick="setTaskFilter('mine')">Мне (${mine})</button>
          <button class="${taskFilter === 'by' ? 'on' : ''}" onclick="setTaskFilter('by')">Поставленные мной (${byMe})</button>
          <button class="${taskFilter === 'all' ? 'on' : ''}" onclick="setTaskFilter('all')">Все (${rows.length})</button>
        </div>
      </div>
      <div class="tbl-wrap"><table class="m-tasks">
        <thead><tr><th style="width:40px"></th><th>Задача</th><th>Исполнитель</th><th>Поставил</th><th>Срок</th><th></th></tr></thead>
        <tbody>${list.map(t => {
          const late = t.due_at && !t.done && t.due_at < now;
          return `<tr class="${t.done ? 'is-done' : ''}" onclick="if(!event.target.closest('a,button,input,select'))openTask('${t.id}')" style="cursor:pointer">
            <td><input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask('${t.id}',this.checked)"></td>
            <td><span class="ttl2">${esc(t.title)}</span></td>
            <td><select class="inline" onchange="reassign('${t.id}',this.value)">${teamCache.map(x => `<option value="${x.user_id}"${x.user_id === t.assignee_id ? ' selected' : ''}>${esc(x.full_name)}</option>`).join('')}</select></td>
            <td class="muted">${esc(teamName(t.author_id))}</td>
            <td class="${late ? 'overdue' : ''}">${t.due_at ? fmtDT(t.due_at) : '—'}</td>
            <td><button class="danger x" onclick="removeRow('tasks','${t.id}')">×</button></td></tr>`;
        }).join('') || '<tr><td colspan="6" class="empty">Задач в этом списке нет</td></tr>'}</tbody>
      </table></div>
    </div>`;
}
function setTaskFilter(f) { taskFilter = f; rerender(); }
async function saveTask() {
  const title = $('tTitle').value.trim();
  if (!title) { $('tMsg').textContent = 'Введите текст задачи'; return; }
  const assignee = $('tAssignee').value || me.user_id;
  try {
    await ins('tasks', {
      title, due_at: $('tDue').value ? new Date($('tDue').value).toISOString() : null,
      contact_id: $('tContact').value || null, assignee_id: assignee, author_id: me.user_id
    });
    taskFilter = assignee === me.user_id ? 'mine' : 'by';
    toast(assignee === me.user_id ? 'Задача добавлена' : 'Задача поставлена: ' + teamName(assignee));
    rerender();
  } catch (err) { $('tMsg').textContent = err.message; }
}
async function reassign(id, uid) {
  try { await upd('tasks', id, { assignee_id: uid }); toast('Исполнитель изменён: ' + teamName(uid)); rerender(); }
  catch (err) { toast(err.message, true); }
}
async function toggleTask(id, done) {
  try { await upd('tasks', id, { done }); rerender(); } catch (err) { toast(err.message, true); }
}

// ---------- товары и затраты (владелец) ----------
function productFields(id, p) {
  return `<div class="form">
    <label>Название<input id="pn_${id}" value="${esc(p.name)}"></label>
    <label>Цена продажи за шт., ₽<input id="ps_${id}" type="number" min="0.01" step="0.01" inputmode="decimal" value="${esc(p.sale_price ?? '')}"></label>
    <label>Оплата дизайна<select id="pgm_${id}" data-design-price="pg_${id}">
      <option value="separate"${p.design_included ? '' : ' selected'}>Оплачивается отдельно</option>
      <option value="included"${p.design_included ? ' selected' : ''}>Включён в цену товара</option>
    </select></label>
    <label${p.design_included ? ' hidden' : ''}>Доплата за один дизайн, ₽<input id="pg_${id}" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(p.design_price ?? '')}"${p.design_included ? ' disabled' : ''}></label>
    <label>Себестоимость за шт., ₽${nf('pc_' + id, p.unit_cost)}</label>
    <label>Доставка за шт., ₽${nf('pd_' + id, p.delivery_cost)}</label>
    <label>Реклама, % от суммы заказа${nf('pa_' + id, p.ad_percent)}</label>
    <label>Плата менеджера<select id="pt_${id}"><option value="fixed"${p.manager_fee_type !== 'percent' ? ' selected' : ''}>₽ за шт.</option><option value="percent"${p.manager_fee_type === 'percent' ? ' selected' : ''}>% от сделки</option></select></label>
    <label>Значение (₽ или %)${nf('pv_' + id, p.manager_fee_value)}</label>
  </div>`;
}
function readProductFields(id) {
  const designPrice = $('pg_' + id);
  return {
    name: $('pn_' + id).value.trim(),
    sale_price: Number.isNaN($('ps_' + id).valueAsNumber) ? null : $('ps_' + id).valueAsNumber,
    design_included: designPrice.disabled,
    ...(designPrice.disabled ? {} : { design_price: Number.isNaN(designPrice.valueAsNumber) ? null : designPrice.valueAsNumber }),
    unit_cost: num($('pc_' + id).value),
    delivery_cost: num($('pd_' + id).value),
    ad_percent: num($('pa_' + id).value),
    manager_fee_type: $('pt_' + id).value,
    manager_fee_value: num($('pv_' + id).value)
  };
}
function productCard(p, costs) {
  const list = costs.filter(c => c.product_id === p.id);
  const one = calcOrder(p, 1, 0, costs).cost;
  return `<div class="card"><div class="ch"><h3>${esc(p.name || 'Без названия')}</h3><span class="muted">Себестоимость при заказе из 1 шт.: <b>${money(one)}</b></span></div>
    ${productFields(p.id, p)}
    <div class="row-end"><button class="danger sm" onclick="removeRow('products','${p.id}')">Удалить товар</button><button onclick="saveProduct('${p.id}')">Сохранить</button></div>
    <h3 style="margin:20px 0 8px">Доп. статьи затрат</h3>
    <div class="tbl-wrap"><table>${list.map(c => `<tr><td>${esc(c.name)}</td><td><b>${money(c.amount)}</b></td><td class="muted">${c.per_unit ? 'за штуку' : 'за весь заказ'}</td><td style="text-align:right"><button class="danger x" onclick="removeRow('product_costs','${c.id}')">×</button></td></tr>`).join('') || '<tr><td class="muted">Статей нет</td></tr>'}</table></div>
    <div class="row"><label style="flex:2;min-width:160px">Статья<input id="cn_${p.id}" placeholder="дизайн, упаковка"></label>
      <label>Сумма, ₽${nf('ca_' + p.id, '0')}</label>
      <label>Тип<select id="ct_${p.id}"><option value="1">за штуку</option><option value="0">за весь заказ</option></select></label>
      <button class="sm" onclick="saveCost('${p.id}')">Добавить</button></div>
  </div>`;
}
async function products() {
  const [prods, costs, fixed] = await Promise.all([
    q('products', 'select=*&order=name'), q('product_costs', 'select=*'), q('fixed_expenses', 'select=*&order=name')
  ]);
  const fixedTotal = fixed.filter(f => f.active).reduce((s, f) => s + num(f.amount), 0);
  $('main').innerHTML = `<div class="ph"><div><h2>Товары и затраты</h2><p>Цены продажи, тарифы на дизайн и расходы по товарам</p></div></div>
    <div class="card"><div class="ch"><h3>Обязательные платежи в месяц</h3><span class="pill bad">${money(fixedTotal)} в месяц</span></div>
      <div class="tbl-wrap"><table>${fixed.map(f => `<tr><td>${esc(f.name)}</td><td style="text-align:right">${nf('fx_' + f.id, f.amount, `onchange="saveFixed('${f.id}',this.value)" style="width:150px;display:inline-block"`)} ₽</td><td style="text-align:right"><button class="danger x" onclick="removeRow('fixed_expenses','${f.id}')">×</button></td></tr>`).join('')}</table></div>
      <div class="row"><label style="flex:2;min-width:160px">Название<input id="fxName" placeholder="например, интернет"></label>
        <label>Сумма, ₽${nf('fxAmt', '0')}</label><button onclick="addFixed()">Добавить</button></div></div>
    <div class="card"><div class="ch"><h3>Новый товар</h3></div>
      ${productFields('new', { name: '', unit_cost: 0, delivery_cost: 0, ad_percent: 0, manager_fee_type: 'fixed', manager_fee_value: 0 })}
      <div class="row-end"><span id="pMsg" class="muted"></span><button onclick="saveNewProduct()">Добавить товар</button></div></div>
    ${prods.map(p => productCard(p, costs)).join('') || '<p class="muted">Товаров пока нет.</p>'}`;
  $('main').querySelectorAll('select[data-design-price]').forEach(mode => {
    const price = $(mode.dataset.designPrice);
    mode.addEventListener('change', () => {
      const included = mode.value === 'included';
      price.disabled = included;
      price.closest('label').hidden = included;
    });
  });
}
async function saveNewProduct() {
  const f = readProductFields('new');
  if (!f.name) { $('pMsg').textContent = 'Введите название'; return; }
  if (!$('ps_new').reportValidity() || !$('pg_new').reportValidity()) return;
  if (f.sale_price == null) { $('pMsg').textContent = 'Укажите цену продажи за штуку'; return; }
  try { await ins('products', f); toast('Товар добавлен'); rerender(); } catch (err) { toast(err.message, true); }
}
async function saveProduct(pid) {
  const f = readProductFields(pid);
  if (!f.name) { toast('Название не может быть пустым', true); return; }
  if (!$('ps_' + pid).reportValidity() || !$('pg_' + pid).reportValidity()) return;
  try { await upd('products', pid, f); toast('Сохранено'); rerender(); } catch (err) { toast(err.message, true); }
}
async function saveCost(pid) {
  const n = $('cn_' + pid).value.trim();
  if (!n) return;
  try { await ins('product_costs', { product_id: pid, name: n, amount: num($('ca_' + pid).value), per_unit: $('ct_' + pid).value === '1' }); rerender(); }
  catch (err) { toast(err.message, true); }
}
async function addFixed() {
  const n = $('fxName').value.trim();
  if (!n) return;
  try { await ins('fixed_expenses', { name: n, amount: num($('fxAmt').value) }); rerender(); } catch (err) { toast(err.message, true); }
}
async function saveFixed(id, value) {
  try { await upd('fixed_expenses', id, { amount: num(value) }); toast('Сумма обновлена'); rerender(); } catch (err) { toast(err.message, true); }
}

// ---------- финансы (владелец) ----------
async function finance() {
  const rows = await q('finances', 'select=*&order=date.desc');
  $('main').innerHTML = `<div class="ph"><div><h2>Финансы</h2><p>Доходы и расходы, которые не связаны с заказами</p></div></div>
    <div class="card"><div class="ch"><h3>Новая запись</h3></div>
      <div class="form">
        <label>Дата<input id="fDate" type="date" value="${today()}"></label>
        <label>Тип<select id="fKind"><option value="income">доход</option><option value="expense">расход</option></select></label>
        <label>Статья<input id="fCat" placeholder="аренда, зарплата, реклама"></label>
        <label>Сумма, ₽${nf('fAmt', '0')}</label>
      </div>
      <div class="row-end"><span id="fMsg" class="muted"></span><button onclick="saveFinance()">Добавить</button></div></div>
    <div class="card flush"><div class="tbl-wrap"><table>
      <thead><tr><th>Дата</th><th>Тип</th><th>Статья</th><th>Сумма</th><th></th></tr></thead>
      <tbody>${rows.map(f => `<tr><td>${esc(f.date)}</td><td><span class="pill ${f.kind === 'income' ? 'good' : 'bad'}">${f.kind === 'income' ? 'доход' : 'расход'}</span></td><td>${esc(f.category)}</td><td><b>${money(f.amount)}</b></td><td><button class="danger x" onclick="removeRow('finances','${f.id}')">×</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Записей нет</td></tr>'}</tbody>
    </table></div></div>`;
}
async function saveFinance() {
  if (!$('fCat').value.trim() || !num($('fAmt').value)) { $('fMsg').textContent = 'Заполните статью и сумму'; return; }
  try { await ins('finances', { date: $('fDate').value, kind: $('fKind').value, category: $('fCat').value.trim(), amount: num($('fAmt').value) }); rerender(); }
  catch (err) { toast(err.message, true); }
}

// ---------- отчёты (владелец) ----------
async function reports() {
  const [orders, products, costs] = await Promise.all([q('orders', 'select=*'), q('products', 'select=*'), q('product_costs', 'select=*')]);
  const byProduct = {};
  orders.filter(o => o.stage !== 'cancelled').forEach(o => {
    const k = o.product_name || '—';
    const e = orderEconomics(o, products, costs);
    byProduct[k] = byProduct[k] || { n: 0, qty: 0, amount: 0, profit: 0 };
    byProduct[k].n++; byProduct[k].qty += num(o.qty); byProduct[k].amount += e.amount; byProduct[k].profit += e.profit;
  });
  const live = orders.filter(o => o.stage !== 'cancelled');
  const stageIdx = s => STAGES.findIndex(x => x[0] === s);
  // «Дошли до этапа»: заказ, который сейчас на этом этапе или дальше по воронке
  const reached = STAGES.map((_, i) => live.filter(o => stageIdx(o.stage) >= i).length);
  const sales = STAGES.map(([k, l, c], i) => {
    const now = live.filter(o => o.stage === k);
    return { label: l, color: c, count: now.length, sum: now.reduce((s, o) => s + orderSum(o), 0), reached: reached[i],
      conv: i === 0 ? null : (reached[i - 1] ? Math.round(reached[i] / reached[i - 1] * 100) : 0) };
  });
  const cancelled = orders.filter(o => o.stage === 'cancelled');
  const totalNow = live.length || 1;
  $('main').innerHTML = `<div class="ph"><div><h2>Отчёты</h2><p>Анализ продаж по этапам и сводка по товарам</p></div></div>
    <div class="card flush"><div class="ch" style="padding:18px 18px 0"><h3>Анализ продаж</h3><span class="muted">Отменено: ${cancelled.length} · на сумму ${money(cancelled.reduce((s, o) => s + orderSum(o), 0))}</span></div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>Этап</th><th>Сейчас</th><th>Сумма сейчас</th><th>Дошли до этапа</th><th>Переход с прошлого этапа</th><th style="width:28%">Доля</th></tr></thead>
        <tbody>${sales.map(s => `<tr>
          <td><span class="sdot" style="background:${s.color};display:inline-block;margin-right:8px"></span><span class="ttl2">${esc(s.label)}</span></td>
          <td>${s.count}</td><td>${money(s.sum)}</td><td>${s.reached}</td>
          <td>${s.conv === null ? '<span class="muted">—</span>' : `<span class="pill ${s.conv >= 50 ? 'good' : s.conv >= 25 ? 'warn' : 'bad'}">${s.conv}%</span>`}</td>
          <td><div style="height:8px;background:#eef0e7;border-radius:6px;overflow:hidden"><div style="height:100%;width:${Math.round(s.count / totalNow * 100)}%;background:${s.color};border-radius:6px;transition:width .6s ease"></div></div></td>
        </tr>`).join('')}</tbody>
      </table></div>
      <p class="muted" style="padding:12px 18px 16px;margin:0">«Дошли до этапа» — все живые заказы, которые сейчас на этом этапе или дальше. Переход = доля от предыдущего этапа.</p>
    </div>
    <div class="card flush"><div class="ch" style="padding:18px 18px 0"><h3>По товарам</h3></div><div class="tbl-wrap"><table>
      <thead><tr><th>Товар</th><th>Заказов</th><th>Штук</th><th>Сумма</th><th>Прибыль</th></tr></thead>
      <tbody>${Object.entries(byProduct).sort((a, b) => b[1].amount - a[1].amount).map(([k, v]) => `<tr><td class="ttl2">${esc(k)}</td><td>${v.n}</td><td>${v.qty}</td><td>${money(v.amount)}</td><td style="color:${v.profit < 0 ? 'var(--bad)' : 'var(--good)'}"><b>${money(v.profit)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Нет данных</td></tr>'}</tbody>
    </table></div></div>
    <div id="monthlyBox"></div>`;
  paintMonthly();
}

// ---------- сохранённые месяцы (ежемесячный отчёт 1 числа) ----------
let monthlyCache = [];
async function paintMonthly() {
  const box = $('monthlyBox'); if (!box) return;
  try { monthlyCache = await q('monthly_reports', 'select=*&order=period.desc'); }
  catch (e) { monthlyCache = []; }
  if (!monthlyCache.length) {
    box.innerHTML = '<div class="card flush"><div class="ch" style="padding:18px 18px 0"><h3>Сохранённые месяцы</h3></div>'
      + '<p class="muted" style="padding:12px 18px 18px;margin:0">Пока нет. 1 числа каждого месяца сюда сохранится отчёт за прошлый месяц.</p></div>';
    return;
  }
  box.innerHTML = '<div class="card flush"><div class="ch" style="padding:18px 18px 0"><h3>Сохранённые месяцы</h3><span class="muted">Формируются автоматически 1 числа</span></div>'
    + '<div class="tbl-wrap"><table><thead><tr><th>Месяц</th><th>Заказов</th><th>Выручка</th><th>Прибыль</th><th>Итог месяца</th><th></th></tr></thead><tbody>'
    + monthlyCache.map(r => '<tr style="cursor:pointer" onclick="openMonth(\'' + r.period + '\')">'
      + '<td class="ttl2">' + esc(r.period) + '</td><td>' + r.orders_count + '</td><td>' + money(r.amount) + '</td>'
      + '<td style="color:' + (num(r.profit) < 0 ? 'var(--bad)' : 'var(--good)') + '"><b>' + money(r.profit) + '</b></td>'
      + '<td><b>' + money(r.net) + '</b></td>'
      + '<td><button class="ghost" onclick="event.stopPropagation();exportMonthCsv(\'' + r.period + '\')">CSV</button></td></tr>').join('')
    + '</tbody></table></div></div>';
}

function openMonth(period) {
  const r = monthlyCache.find(x => x.period === period); if (!r) return;
  const orders = Array.isArray(r.orders_json) ? r.orders_json : [];
  const fin = Array.isArray(r.finances_json) ? r.finances_json : [];
  const line = (label, val, bold) => '<div class="kv"><span>' + (bold ? '<b>' + label + '</b>' : label) + '</span><b>' + val + '</b></div>';
  openModal('<h3>Отчёт за ' + esc(period) + '</h3>'
    + line('Выручка по заказам', money(r.amount))
    + line('Себестоимость', '− ' + money(r.cost))
    + line('Реклама', '− ' + money(r.ad))
    + line('Плата менеджера по товарам', '− ' + money(r.manager_fee))
    + line('Прибыль по заказам', money(r.profit))
    + line('Доп. доходы', '+ ' + money(r.extra_income))
    + line('Доп. расходы', '− ' + money(r.extra_expense))
    + line('Обязательные платежи', '− ' + money(r.fixed_total))
    + line('Итог месяца', money(r.net), true)
    + '<h3 style="margin-top:16px">Заказы (' + orders.length + ')</h3>'
    + '<div class="tbl-wrap"><table><thead><tr><th>№</th><th>Товар</th><th>Кол-во</th><th>Сумма</th><th>Покупатель</th></tr></thead><tbody>'
    + orders.map(o => '<tr><td>№ ' + esc(o.order_no ?? '—') + '</td><td>' + esc(o.product || '') + '</td><td>' + o.qty + '</td><td>' + money(o.amount) + '</td><td>' + esc(o.buyer || '') + '</td></tr>').join('')
    + '</tbody></table></div>'
    + '<h3 style="margin-top:16px">Доходы и расходы (' + fin.length + ')</h3>'
    + '<div class="tbl-wrap"><table><thead><tr><th>Дата</th><th>Тип</th><th>Статья</th><th>Сумма</th></tr></thead><tbody>'
    + fin.map(f => '<tr><td>' + esc(f.date) + '</td><td>' + (f.kind === 'income' ? 'доход' : 'расход') + '</td><td>' + esc(f.category) + '</td><td>' + money(f.amount) + '</td></tr>').join('')
    + '</tbody></table></div>'
    + '<div class="mf"><button class="ghost" onclick="exportMonthCsv(\'' + period + '\')">Скачать CSV</button></div>');
}

function exportMonthCsv(period) {
  const r = monthlyCache.find(x => x.period === period); if (!r) return;
  const rows = (Array.isArray(r.orders_json) ? r.orders_json : []).map(o => ({
    'Период': period, '№ заказа': o.order_no ?? '', 'Дата создания': (o.created_at || '').slice(0, 10),
    'Срок': o.due_date || '', 'Товар': o.product || '', 'Кол-во': o.qty, 'Цена': o.price,
    'Сумма': o.amount, 'Покупатель': o.buyer || '', 'Статус': o.stage || ''
  }));
  const blob = new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'otchet-' + period + '.csv'; a.click();
}

// ---------- импорт и экспорт (владелец) ----------
async function io() {
  $('main').innerHTML = `<div class="ph"><div><h2>Импорт и экспорт</h2><p>Выгрузка в CSV открывается в Excel</p></div></div>
    <div class="card"><div class="ch"><h3>Экспорт</h3></div><div class="row">
      <button class="ghost" onclick="exportCsv('orders')">Заказы</button><button class="ghost" onclick="exportCsv('contacts')">Контакты</button><button class="ghost" onclick="exportCsv('finances')">Финансы</button></div></div>
    <div class="card"><div class="ch"><h3>Импорт контактов из CSV</h3></div>
      <p class="muted" style="margin:0 0 12px">Столбцы: имя, телефон, почта, ссылка, сегмент (B2C/B2B). Первая строка — заголовки.</p>
      <div class="row"><input type="file" id="csvFile" accept=".csv" style="max-width:300px"><button onclick="importCsv()">Импортировать</button><span id="ioMsg" class="muted"></span></div></div>`;
}
function toCsv(rows) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  return [keys.join(';'), ...rows.map(r => keys.map(k => cell(r[k])).join(';'))].join('\n');
}
async function exportCsv(table) {
  const rows = await q(table, 'select=*');
  const blob = new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = table + '.csv'; a.click();
}
function parseCsv(text) {
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim());
  const sep = lines[0].includes(';') ? ';' : ',';
  const head = lines[0].split(sep).map(h => h.trim().toLowerCase());
  return lines.slice(1).map(l => { const v = l.split(sep); const o = {}; head.forEach((h, i) => o[h] = (v[i] || '').replace(/^"|"$/g, '').trim()); return o; });
}
async function importCsv() {
  const f = $('csvFile').files[0];
  if (!f) { $('ioMsg').textContent = 'Выберите файл'; return; }
  const rows = parseCsv(await f.text());
  const map = { 'имя': 'name', 'телефон': 'phone', 'почта': 'email', 'ссылка': 'link', 'сегмент': 'segment' };
  const data = rows.map(r => {
    const o = {}; Object.keys(r).forEach(k => { o[map[k] || k] = r[k]; });
    return { name: o.name || '', phone: o.phone || '', email: o.email || '', link: o.link || '', segment: SEG.includes(o.segment) ? o.segment : 'B2C' };
  }).filter(r => r.name);
  if (!data.length) { $('ioMsg').textContent = 'Нет строк с именем'; return; }
  try { await ins('contacts', data); $('ioMsg').textContent = 'Импортировано: ' + data.length; }
  catch (err) { $('ioMsg').textContent = err.message; }
}

// ---------- роли и доступ (владелец) ----------
async function settings() {
  const profs = await q('profiles', 'select=*');
  $('main').innerHTML = `<div class="ph"><div><h2>Роли и доступ</h2><p>Что видит каждая роль</p></div></div>
    <div class="card flush"><div class="tbl-wrap"><table>
      <thead><tr><th>Раздел</th><th>Владелец</th><th>Менеджер</th></tr></thead>
      <tbody>
        <tr><td>Главная, финансы, отчёты, товары и себестоимость, импорт</td><td><span class="pill good">да</span></td><td><span class="pill">нет</span></td></tr>
        <tr><td>Воронка, новый заказ, заказы, контакты, задачи</td><td><span class="pill good">да</span></td><td><span class="pill good">да</span></td></tr>
        <tr><td>Удаление заказов</td><td><span class="pill good">да</span></td><td><span class="pill">нет</span></td></tr>
      </tbody></table></div></div>
    <div class="card flush"><div class="tbl-wrap"><table>
      <thead><tr><th>Имя</th><th>Роль</th><th>ID</th></tr></thead>
      <tbody>${profs.map(p => `<tr><td class="ttl2">${esc(p.full_name)}</td><td><span class="pill ${p.role === 'owner' ? 'brand' : ''}">${p.role === 'owner' ? 'владелец' : 'менеджер'}</span></td><td class="muted">${esc(p.user_id)}</td></tr>`).join('')}</tbody>
    </table></div></div>
    <p class="muted">Права выдаются в базе (RLS), а не только скрыты в интерфейсе. Новых пользователей добавляем вручную через SQL.</p>`;
}

start();


// ---------- документы (все роли: загрузка и список; владелец видит всё) ----------
const DOC_CATS = ['Договор', 'Счёт', 'Акт', 'Макет', 'Прайс', 'Прочее'];
function fmtSize(b) { if (!b) return '—'; return b > 1048576 ? (b / 1048576).toFixed(1) + ' МБ' : Math.max(1, Math.round(b / 1024)) + ' КБ'; }
function safeName(n) { return n.normalize('NFKD').replace(/[^\w.\-]+/g, '_').slice(0, 120) || 'file'; }
async function docs() {
  const rows = await q('documents', 'select=*&order=created_at.desc');
  const canDelete = d => d.uploaded_by === me.user_id || me.role === 'owner';
  $('main').innerHTML = `<div class="ph"><div><h2>Документы</h2><p>Договоры, счета, акты, макеты и прайсы. Загрузку может сделать и менеджер.</p></div></div>
    <div class="card"><div class="ch"><h3>Загрузить документ</h3></div>
      <div class="form">
        <label style="grid-column:span 2">Название<input id="dTitle" placeholder="например, Договор с школой №5"></label>
        <label>Категория<select id="dCat">${DOC_CATS.map(c => `<option>${c}</option>`).join('')}</select></label>
        <label style="grid-column:1/-1">Файл<input type="file" id="dFile"></label>
      </div>
      <div class="row-end"><span id="dMsg" class="muted"></span><button onclick="uploadDoc()">Загрузить</button></div></div>
    <div class="card flush">
      <div class="tbl-wrap"><table>
        <thead><tr><th>Документ</th><th>Категория</th><th>Загрузил</th><th>Дата</th><th>Размер</th><th></th></tr></thead>
        <tbody>${rows.map(d => `<tr>
          <td><b>${esc(d.title)}</b><div class="muted" style="font-size:12px">${esc(d.file_name)}</div></td>
          <td><span class="pill brand">${esc(d.category)}</span></td>
          <td class="muted">${esc(teamName(d.uploaded_by))}</td>
          <td class="muted">${fmtDT(d.created_at)}</td>
          <td class="muted">${fmtSize(d.file_size)}</td>
          <td style="text-align:right;white-space:nowrap"><button class="ghost sm" onclick="openDoc('${d.id}')">Открыть</button> ${canDelete(d) ? `<button class="danger x" onclick="deleteDoc('${d.id}')">×</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Документов пока нет</td></tr>'}</tbody>
      </table></div>
    </div>`;
}
async function uploadDoc() {
  const title = $('dTitle').value.trim();
  const f = $('dFile').files[0];
  if (!title) { $('dMsg').textContent = 'Введите название'; return; }
  if (!f) { $('dMsg').textContent = 'Выберите файл'; return; }
  if (f.size > 20 * 1048576) { $('dMsg').textContent = 'Файл больше 20 МБ'; return; }
  $('dMsg').textContent = 'Загружаю…';
  const path = me.user_id + '/' + Date.now() + '_' + safeName(f.name);
  try {
    const res = await fetch(SB + '/storage/v1/object/documents/' + path, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': f.type || 'application/octet-stream', 'x-upsert': 'false' },
      body: f
    });
    if (!res.ok) throw new Error('Не удалось загрузить файл: ' + res.status);
    await ins('documents', { title, category: $('dCat').value, file_path: path, file_name: f.name, file_size: f.size, mime: f.type || null });
    toast('Документ загружен');
    rerender();
  } catch (err) { $('dMsg').textContent = err.message; }
}
async function openDoc(id) {
  try {
    const d = (await q('documents', 'select=file_path,file_name&id=eq.' + id))[0];
    const res = await fetch(SB + '/storage/v1/object/sign/documents/' + d.file_path, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: 300 })
    });
    const j = await res.json();
    if (!res.ok || !j.signedURL) throw new Error('Не удалось открыть файл');
    window.open(SB + '/storage/v1' + j.signedURL, '_blank');
  } catch (err) { toast(err.message, true); }
}
async function deleteDoc(id) {
  if (!confirm('Удалить документ?')) return;
  try {
    const d = (await q('documents', 'select=file_path&id=eq.' + id))[0];
    await del('documents', id);
    await fetch(SB + '/storage/v1/object/documents/' + d.file_path, { method: 'DELETE', headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token } });
    toast('Документ удалён'); rerender();
  } catch (err) { toast(err.message, true); }
}
