// Оливка CRM v2. Логика интерфейса. Данные в Supabase, доступ по RLS.
const C = window.CRM_CONFIG;
const KEY = C.supabaseKey, SB = C.supabaseUrl;
const SESSION_KEY = 'olivkaCrm2Session';
const STAGES = [
  ['new', 'Новый заказ', '#577d9c'],
  ['approval', 'Согласование макета', '#557d9c'],
  ['print', 'Разложен', '#795ba6'],
  ['printing', 'Печать', '#367c81'],
  ['fill', 'Заливка', '#a95478'],
  ['ship', 'Отправлен', '#4e8156'],
  ['completed', 'Завершён', '#367758']
];
const ALL_STAGES = [...STAGES, ['cancelled', 'Отменён', '#777f71']];
const SC = Object.fromEntries(ALL_STAGES.map(s => [s[0], s[2]]));
const SL = Object.fromEntries(ALL_STAGES.map(s => [s[0], s[1]]));
const DONE = 'completed';
const SEG = ['B2C', 'B2B'];

const ICON = {
  funnel: 'M4.5 5.5h15v3.25h-15z M7 11h10v3.25H7z M9.5 16.5h5v3.25h-5z',
  calc: 'M14 4.5H6.75A1.75 1.75 0 0 0 5 6.25v11.5c0 .97.78 1.75 1.75 1.75h10.5c.97 0 1.75-.78 1.75-1.75V9.5L14 4.5Zm0 0v5h5 M12 11.5v5 M9.5 14h5',
  orders: 'M5 8.5v8.25A2.25 2.25 0 0 0 7.25 19h9.5A2.25 2.25 0 0 0 19 16.75V8.5m-14 0L7 5h10l2 3.5m-14 0h14 M10 13.25h4',
  clients: 'M6.5 4.5h11.25c.97 0 1.75.78 1.75 1.75v11.5c0 .97-.78 1.75-1.75 1.75H6.5A1.5 1.5 0 0 1 5 18V6a1.5 1.5 0 0 1 1.5-1.5z M3.5 8h3m-3 4h3m-3 4h3 M14.5 9.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0z M9 16c.4-1.4 1.7-2.25 3.5-2.25s3.1.85 3.5 2.25',
  tasks: 'M19 11v6.2c0 .99-.81 1.8-1.8 1.8H6.8c-1 0-1.8-.81-1.8-1.8V6.8c0-1 .8-1.8 1.8-1.8H14 M9 11.6l2.5 2.4L19.5 6',
  home: 'M10.5 4.5H5.75c-.7 0-1.25.56-1.25 1.25v4.75h6v-6Zm3 0h4.75c.7 0 1.25.56 1.25 1.25v4.75h-6v-6Zm-3 15H5.75c-.7 0-1.25-.56-1.25-1.25V13.5h6v6Zm3 0h4.75c.7 0 1.25-.56 1.25-1.25V13.5h-6v6Z',
  finance: 'M18 9V7a1.5 1.5 0 0 0-1.85-1.46l-10 2.4A2 2 0 0 0 4.6 9.9v6.35c0 1 .8 1.8 1.8 1.8h11.8c1 0 1.8-.8 1.8-1.8V10.8c0-1-.8-1.8-1.8-1.8H5.1 M20 12.2h-4.2a1.4 1.4 0 0 0 0 2.8H20 M16 13.6h.01',
  products: 'M4.5 8 12 4.25 19.5 8v8L12 19.75 4.5 16V8Zm0 0L12 11.75 19.5 8M12 12v7.5M8.25 6.1l7.5 3.75v2.55',
  reports: 'M5 5v12.25C5 18.2 5.8 19 6.75 19H19 M9 15v-3m4 3V9m4 6V7',
  io: 'M7 16V6.5m0 0L4.5 9m2.5-2.5L9.5 9 M17 8v9.5m0 0L14.5 15m2.5 2.5L19.5 15 M5 20h14',
  docs: 'M4.5 8V6.75C4.5 5.78 5.28 5 6.25 5h4L12 7h5.75c.97 0 1.75.78 1.75 1.75v8.5c0 .97-.78 1.75-1.75 1.75H6.25c-.97 0-1.75-.78-1.75-1.75V8Zm0 2.25h15 M8.75 14.5h6.5',
  settings: 'M5 7h5m4 0h5M5 12h9m4 0h1M5 17h2m4 0h8 M14 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm4 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm-7 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  plus: 'M12 5.5v13m-6.5-6.5h13',
  more: 'M6 12h.01m5.99 0h.01m5.99 0h.01',
  search: 'M15.9 15.9l4.1 4.1m-2.8-8.8a6 6 0 1 1-12 0 6 6 0 0 1 12 0z',
  close: 'M6.5 6.5l11 11m0-11-11 11',
  check: 'm5.5 12 4.2 4.2 8.8-8.7',
  back: 'M18.5 12h-13m0 0 5.5-5.5M5.5 12l5.5 5.5',
  forward: 'M5.5 12h13m0 0-5.5-5.5m5.5 5.5L13 17.5',
  previous: 'M14.75 6.5 9.25 12l5.5 5.5',
  next: 'M9.25 6.5 14.75 12l-5.5 5.5',
  copy: 'M15 16.5v1.75c0 .97-.78 1.75-1.75 1.75h-7.5C4.78 20 4 19.22 4 18.25v-7.5C4 9.78 4.78 9 5.75 9H7.5 M9 5.75C9 4.78 9.78 4 10.75 4h7.5c.97 0 1.75.78 1.75 1.75v7.5c0 .97-.78 1.75-1.75 1.75h-7.5C9.78 15 9 14.22 9 13.25v-7.5Z',
  edit: 'M13.5 6.5l4 4M4.5 19.5l4.5-1 10-10a2.8 2.8 0 0 0-4-4l-10 10-0.5 5z',
  erase: 'M4.5 7.5h15M9 7.5V6c0-.83.67-1.5 1.5-1.5h3c.83 0 1.5.67 1.5 1.5v1.5M7 7.5l.65 10.4c.06.9.8 1.6 1.7 1.6h5.3c.9 0 1.64-.7 1.7-1.6L17 7.5M10.3 11v5m3.4-5v5',
  external: 'M13.5 5.5h5v5m0-5-7 7m6 1.5v3A1.5 1.5 0 0 1 16 18.5H7A1.5 1.5 0 0 1 5.5 17V8A1.5 1.5 0 0 1 7 6.5h3',
  upload: 'M12 14V4.5m0 0-3.5 3.5M12 4.5 15.5 8M5.5 13.5V17c0 1.1.9 2 2 2h9c1.1 0 2-.9 2-2v-3.5',
  download: 'M12 4.5V14m0 0-3.5-3.5M12 14l3.5-3.5M5.5 13.5V17c0 1.1.9 2 2 2h9c1.1 0 2-.9 2-2v-3.5',
  refresh: 'M18.2 9a6.7 6.7 0 0 0-11.45-2L5 9m0 0V5m0 4h4m-3.2 6a6.7 6.7 0 0 0 11.45 2L19 15m0 0v4m0-4h-4'
};
const GROUPS = [
  ['Продажи', [['inquiries', 'Заявки', 'both'], ['funnel', 'Воронка', 'both'], ['calc', 'Новый заказ', 'both'], ['orders', 'Заказы', 'both'], ['clients', 'Клиенты', 'both'], ['tasks', 'Задачи', 'both'], ['docs', 'Документы', 'both']]],
  ['Цех', [['stock', 'Склад', 'owner']]],
  ['Сотрудники', [['payroll', 'Заработок', 'both']]],
  ['Управление', [['home', 'Главная', 'owner'], ['finance', 'Финансы', 'owner'], ['products', 'Товары и затраты', 'owner'], ['reports', 'Отчёты', 'owner']]],
  ['Система', [['io', 'Импорт и экспорт', 'owner'], ['settings', 'Роли и доступ', 'owner']]]
];
const ALL_SECTIONS = GROUPS.flatMap(g => g[1]);
ICON.payroll = ICON.finance;
ICON.stock = ICON.orders;
ICON.inquiries = 'M4.5 6.25h15v11.5h-15z M5 7l7 5 7-5';
const sectionLabel = (key,label) => key === 'payroll' ? (me?.role === 'owner' ? 'Зарплата менеджеров' : 'Мой заработок') : label;

let taskCache = [];
let orderCache = [], contactCache = [], teamCache = [], notes = [], seenIds = null, notesOpen = false, pollTimer = null;
let taskFilter = 'mine';
let funnelMine = false, funnelQ = '', clientQ = '', orderQ = '', orderStage = '';
let orderScope = 'all', createdOrder = null;
let session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
let me = null;
let route = 'home', routeInquiryId=null;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rubles = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const money = n => rubles.format(Number(n) || 0) + ' ₽';
const num = v => Number(String(v ?? '').replace(',', '.').replace(/\s/g, '')) || 0;
const today = () => new Date().toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString();
const fmtDT = iso => iso ? new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
const initials = name => (name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const stat = (label, value, tone = '', hint = '', go = '', featured = false) => go
  ? `<div class="stat ${tone} link" role="button" tabindex="0" onclick="location.hash='${go}'" onkeydown="if(event.key==='Enter')location.hash='${go}'"><div class="lbl"><span class="dot"></span>${label}</div><b>${value}</b>${hint ? `<div class="hint">${hint}</div>` : ''}<span class="go">${lineIcon(ICON.forward)}</span></div>`
  : `<div class="stat ${tone}${featured ? ' featured' : ''}"><div class="lbl"><span class="dot"></span>${label}</div><b>${value}</b>${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
// Числовое поле: при «0» поле выделяется и заменяется вводом, ведущие нули убираются
const nf = (id, val, extra = '') => `<input class="num" id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(val)}" ${extra}>`;
const phoneHref = p => 'tel:' + String(p || '').replace(/[^+\d]/g, '');
const mailHref = e => 'mailto:' + e;
const linkHref = l => orderConversationHref(l);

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
  if (notesOpen && !e.composedPath().some(node => node instanceof Element && node.classList.contains('bell-wrap'))) { notesOpen = false; $('notesPanel').hidden = true; }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || $('olivkaQuoteDialog')?.open || !$('modalBg')) return;
  e.preventDefault();
  closeModal();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && me) {loadNotes();refreshInquiries();if(me.role==='manager' && route==='payroll')rerender();} });

function copyField(id, normalizeLink = false) {
  const el = document.getElementById(id);
  const raw = (el && el.value || '').trim();
  const text = normalizeLink ? (orderConversationHref(raw) || raw) : raw;
  if (!text) { toast('Поле пустое', true); return; }
  const done = () => toast('Скопировано');
  const fallback = () => {
    const active = document.activeElement;
    const target = text === raw ? el : document.createElement('textarea');
    if (target !== el) {
      target.value = text;
      target.readOnly = true;
      Object.assign(target.style, {position:'fixed',left:'0',top:'0',opacity:'0',pointerEvents:'none'});
      (el.closest('.modal') || document.body).appendChild(target);
    }
    target.focus(); target.select(); target.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (target !== el) { target.remove(); active?.focus({preventScroll:true}); }
    ok ? done() : toast('Не удалось скопировать', true);
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done, fallback);
  } else { fallback(); }
}

function orderContactPhone(raw) {
  const clean = String(raw ?? '').trim();
  if (!/^\+?[\d ()-]+$/.test(clean)) return '';
  const count = clean.replace(/\D/g, '').length;
  return count >= 10 && count <= 15 ? clean : '';
}
function orderConversationHref(raw) {
  const clean = String(raw ?? '').trim();
  if (!clean || /[\s\\]/.test(clean) || orderContactPhone(clean)) return '';
  if (/^@[a-zA-Z0-9_]{3,32}$/.test(clean)) return 'https://t.me/'+clean.slice(1);
  const explicit = /^https?:\/\//i.test(clean);
  if (!explicit && !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?=\/|[?#]|$)/i.test(clean)) return '';
  try {
    const url = new URL(explicit ? clean : 'https://' + clean);
    return url.hostname && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
async function loadOrderBuyerContact(order) {
  const contactPromise = order.contact_id
    ? q('contacts', 'select=phone,link&id=eq.' + encodeURIComponent(order.contact_id)).catch(() => [])
    : [];
  const inquiryPromise = order.website_inquiry_id
    ? q('website_inquiries', 'select=customer_contact&id=eq.' + encodeURIComponent(order.website_inquiry_id)).catch(() => [])
    : [];
  const [[contact], [inquiry]] = await Promise.all([contactPromise, inquiryPromise]);
  return {
    phone: [order.buyer_phone, contact?.phone, order.buyer_link, inquiry?.customer_contact].map(orderContactPhone).find(Boolean) || '',
    link: [contact?.link, inquiry?.customer_contact].find(value => orderConversationHref(value)) || ''
  };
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
function openModal(html, { drawer = false, opener } = {}) {
  const returnFocus = opener || $('modalBg')?.returnFocus || document.activeElement;
  if (!closeModal({ restoreFocus: false })) return null;

  const bg = document.createElement('div');
  bg.className = drawer ? 'modal-bg order-drawer-backdrop' : 'modal-bg';
  bg.id = 'modalBg';
  bg.innerHTML = drawer
    ? '<div class="order-drawer" role="dialog" aria-modal="true" aria-labelledby="orderDrawerTitle">' + html + '</div>'
    : '<div class="modal" role="dialog">' + html + '</div>';
  bg.addEventListener('mousedown', e => { if (e.target === bg) closeModal(); });
  document.body.appendChild(bg);

  if (drawer) {
    bg.returnFocus = returnFocus;
    $('app').inert = true;
    document.body.classList.add('order-drawer-open');
    const panel = bg.firstElementChild;
    panel.addEventListener('keydown', e => {
      if (e.key !== 'Tab') return;
      const focusable = [...panel.querySelectorAll('button, input, select, textarea, a[href]')]
        .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length && !el.closest('[inert]'));
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first) { e.preventDefault(); return; }
      if ((e.shiftKey && (document.activeElement === first || !focusable.includes(document.activeElement))) ||
          (!e.shiftKey && document.activeElement === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    });
    $('orderDrawerTitle').focus({ preventScroll: true });
  }
  return bg;
}
function closeModal({ force = false, restoreFocus = true } = {}) {
  const modal = $('modalBg');
  if (!modal) return true;
  selectClose();calendarClose();
  if (!force && modal.beforeClose && !modal.beforeClose()) return false;
  modal.afterClose?.();
  modal.remove();
  if (modal.classList.contains('order-drawer-backdrop')) {
    $('app').inert = false;
    document.body.classList.remove('order-drawer-open');
    if (restoreFocus && modal.returnFocus?.isConnected) modal.returnFocus.focus({ preventScroll: true });
  }
  return true;
}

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
  const {returnCount,...request} = opts;
  const headers = { apikey: KEY, 'Content-Type': 'application/json', ...(request.headers || {}) };
  headers.Authorization = 'Bearer ' + (session ? session.access_token : KEY);
  const r = await fetch(SB + path, { ...request, headers });
  if (r.status === 401 && session && !retried) {
    if (await refresh()) return api(path, opts, true);
    saveSession(null); location.reload(); throw new Error('Сессия истекла');
  }
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) throw new Error((data && (data.msg || data.message || data.error_description || data.error)) || ('HTTP ' + r.status));
  if(returnCount){
    const count=r.headers.get('content-range')?.match(/\/(\d+)$/)?.[1];
    return count===undefined?null:Number(count);
  }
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
async function signOut() { clearInterval(pollTimer); await Promise.race([pushBeforeSignOut(),new Promise(resolve=>setTimeout(resolve,1200))]); saveSession(null); location.reload(); }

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
  await Promise.all([loadNotes(),loadInquiryCount()]);
  clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (me) {loadNotes();if(!document.hidden)refreshInquiries();if(me.role==='manager' && route==='payroll' && !document.hidden && !openSelectView)payroll().catch(()=>{});} }, 45000);
  go(location.hash.slice(1) || (me.role === 'owner' ? 'home' : 'funnel'));
}

// ---------- навигация ----------
const canSee = s => s[2] === 'both' || s[2] === me.role;
const compactSidebar = window.matchMedia('(max-width: 1023px)');
let menuTrigger = null;
const lineIcon = path => `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
function buildNav() {
  const ordered=['home','inquiries','orders','funnel','clients','stock','tasks','payroll','finance','products','docs','reports','io','settings'];
  const titles={clients:'Клиенты',payroll:me.role==='owner'?'Начисления':'Моя зарплата',products:'Товары',settings:'Настройки'};
  $('nav').innerHTML=ordered.map(key=>ALL_SECTIONS.find(x=>x[0]===key)).filter(x=>x&&canSee(x)).map(([k,l])=>
    `<a href="#${k}" data-r="${k}">${lineIcon(ICON[k])}<span>${titles[k]||l}</span></a>`).join('');
  $('appSidebar').querySelector('.brand-link').href=me.role==='owner'?'#home':'#funnel';
  $('nav').insertAdjacentHTML('afterbegin',`<a href="#calc" data-r="calc">${lineIcon(ICON.plus)}<span>Новый заказ</span></a>`);
  document.querySelectorAll('nav a[data-r=inquiries]').forEach(a=>{
    const badge=document.createElement('span');badge.className='inquiry-badge';badge.dataset.inquiryBadge='';badge.hidden=true;a.append(badge);
  });
  syncMenu(false);
  paintInquiryCounts();
}
function quickFind(){
  if(!me||$('modalBg')||document.body.classList.contains('menu-open'))return;
  const dialog=openModal(`<div class="quick-find"><div class="ch"><h3>Поиск по CRM</h3><button class="ghost" aria-label="Закрыть" onclick="closeModal()">${lineIcon(ICON.close)}</button></div><input type="search" id="findText" aria-label="Поиск" placeholder="Номер, город, клиент, телефон или раздел"><div id="findResults"></div></div>`);
  if(!dialog)return;
  const input=$('findText'),list=$('findResults');
  let orders=[],contacts=[];
  const draw=()=>{
    const query=input.value.toLowerCase().trim(),digits=query.replace(/\D/g,'');
    const hit=values=>values.some(v=>String(v||'').toLowerCase().includes(query));
    const links=ALL_SECTIONS.filter(canSee).filter(([k,l])=>hit([sectionLabel(k,l),k==='clients'?'Клиенты':''])).map(([k,l])=>[sectionLabel(k,l),()=>{closeModal();location.hash=k}]);
    if(query){
      for(const o of orders.filter(x=>hit([x.buyer_name,x.buyer_link,x.delivery_city,x.order_no,x.product_name])||digits.length>=4&&String(x.buyer_phone||'').replace(/\D/g,'').includes(digits)).slice(0,8))
        links.push([orderNo(o)+' · '+(o.buyer_name||o.product_name)+(o.delivery_city?' · '+o.delivery_city:''),()=>{closeModal();openOrder(o.id,$('quickSearch'))}]);
      for(const c of contacts.filter(x=>hit([x.name,x.link])||digits.length>=4&&String(x.phone||'').replace(/\D/g,'').includes(digits)).slice(0,6))
        links.push(['Клиент · '+c.name,()=>{closeModal();contactCache=contacts;openContact(c.id)}]);
    }
    list.replaceChildren();if(!links.length)list.textContent='Совпадений нет';
    for(const [text,fn] of links){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;list.append(b)}
  };
  input.oninput=draw;input.onkeydown=e=>{if(e.key==='Enter')list.querySelector('button')?.click()};draw();input.focus();
  Promise.all([q('orders','select=id,order_no,buyer_name,buyer_phone,buyer_link,delivery_city,product_name&order=created_at.desc'),q('contacts','select=*&order=name')]).then(data=>{
    if(dialog.isConnected){[orders,contacts]=data;draw()}
  }).catch(()=>{if(dialog.isConnected)toast('Не удалось загрузить заказы и контакты',true)});
}
document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('input,textarea,select,[contenteditable]')&&me&&!$('modalBg')){e.preventDefault();quickFind()}});
function syncMenu(open) {
  document.body.classList.toggle('menu-open', open);
  $('appSidebar').inert = compactSidebar.matches && !open;
  $('appContent').inert = open;
  $('menuBtn')?.setAttribute('aria-expanded', String(open));
}
function toggleMenu() {
  if (!me || !compactSidebar.matches || $('modalBg')) return;
  if (document.body.classList.contains('menu-open')) {
    closeMenu();
    return;
  }
  menuTrigger = $('menuBtn');
  selectClose(); calendarClose();
  if(notesOpen){notesOpen=false;$('notesPanel').hidden=true}
  syncMenu(true);
  $('closeSidebar').focus({ preventScroll: true });
}
function closeMenu(restoreFocus = true) {
  const wasOpen = document.body.classList.contains('menu-open');
  syncMenu(false);
  if (wasOpen && restoreFocus) menuTrigger?.focus({ preventScroll: true });
  menuTrigger = null;
}
compactSidebar.addEventListener('change', () => closeMenu(false));
document.addEventListener('keydown', event => {
  if (!document.body.classList.contains('menu-open')) return;
  if (event.key === 'Escape') { event.preventDefault(); closeMenu(); return; }
  if(event.key!=='Tab')return;
  const focusable=[...$('appSidebar').querySelectorAll('a[href],button:not([disabled])')].filter(node=>node.getClientRects().length);
  if(!focusable.length)return;
  const first=focusable[0],last=focusable.at(-1),active=document.activeElement;
  if(event.shiftKey?(active===first||!focusable.includes(active)):(active===last||!focusable.includes(active))){
    event.preventDefault();(event.shiftKey?last:first).focus();
  }
});
$('nav').addEventListener('click',event=>{
  const selected=event.target.closest('a[data-r]');
  if(selected&&selected.hash===location.hash&&document.body.classList.contains('menu-open'))closeMenu();
});

// Right edge opens the drawer. Leave gestures inside scrollable content alone.
let menuSwipe=null;
document.addEventListener('touchstart',event=>{
  menuSwipe=null;
  if(!me||!compactSidebar.matches||event.touches.length!==1||$('modalBg')||openSelectView||datePopup||
     event.target.closest('input,textarea,select,[contenteditable],.order-drawer,.bell-wrap,dialog'))return;
  const t=event.touches[0],open=document.body.classList.contains('menu-open');
  if(open){
    if(!event.target.closest('#appSidebar,.mscrim'))return;
  }else{
    if(innerWidth-t.clientX>48)return;
    for(let el=event.target;el&&el!==document.body;el=el.parentElement){
      if(el.scrollWidth>el.clientWidth+1&&/^(auto|scroll)$/.test(getComputedStyle(el).overflowX))return;
    }
  }
  menuSwipe={id:t.identifier,x:t.clientX,y:t.clientY,open,at:performance.now()};
},{passive:true});
document.addEventListener('touchmove',event=>{
  if(!menuSwipe)return;
  const t=event.touches[0];
  if(event.touches.length!==1||Math.abs(t.clientY-menuSwipe.y)>44)menuSwipe=null;
},{passive:true});
document.addEventListener('touchcancel',()=>{menuSwipe=null},{passive:true});
document.addEventListener('touchend',event=>{
  const start=menuSwipe;menuSwipe=null;
  if(!start||event.touches.length||performance.now()-start.at>800||!compactSidebar.matches||
    start.open!==document.body.classList.contains('menu-open'))return;
  const t=[...event.changedTouches].find(point=>point.identifier===start.id);
  if(!t)return;
  const dx=t.clientX-start.x,dy=Math.abs(t.clientY-start.y);
  if(Math.abs(dx)<52||dy>44||Math.abs(dx)<dy*1.7)return;
  if(start.open&&dx>0)closeMenu();
  else if(!start.open&&dx<0)toggleMenu();
},{passive:true});
window.addEventListener('hashchange', () => go(location.hash.slice(1)));
function go(raw) {
  if (!me) return;
  let [r, search='']=raw.split('?');
  selectClose();calendarClose();
  if (closeModal() === false) {
    history.replaceState(null, '', '#' + route+(routeInquiryId?'?inquiry='+routeInquiryId:''));
    return;
  }
  closeMenu(false);
  if (r === 'production') { r='funnel'; history.replaceState(null,'','#funnel'); }
  const s = ALL_SECTIONS.find(x => x[0] === r);
  if (!s || !canSee(s)) r = me.role === 'owner' ? 'home' : 'funnel';
  const pageChanged = route !== r;
  if(pageChanged && r==='products') expandedProducts.clear();
  if(pageChanged && r==='funnel' && !boardBatchBusy) {
    boardPicking=false;
    pickedBoardOrders.clear();
    boardBatchMessage='';
  }
  route = r;
  const fromInquiry=r==='calc'?new URLSearchParams(search).get('inquiry'):null;
  routeInquiryId=/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(fromInquiry||'')?fromInquiry:null;
  const cur = ALL_SECTIONS.find(x => x[0] === r);
  $('crumb').textContent = cur ? sectionLabel(cur[0],cur[1]) : '';
  document.querySelectorAll('#nav a').forEach(a => {
    const active = a.dataset.r === r;
    a.classList.toggle('on', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const fn = { home, funnel, stock:stockPage, inquiries, calc, orders, clients, tasks, docs, products, finance, reports, io, settings, payroll }[r];
  const main = $('main');
  main.classList.remove('ui-enter');
  main.dataset.route = r;
  main.innerHTML = '<div class="workspace-loading" role="status"><span></span> Загрузка…</div>';
  if (pageChanged) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  Promise.resolve().then(fn).then(markCards).then(() => {
    if (route === r && pageChanged) main.classList.add('ui-enter');
  }).catch(err => {
    if (route === r) main.innerHTML = `<div class="card"><p class="err" role="alert">${esc(err.message)}</p><button class="ghost" onclick="rerender()">${lineIcon(ICON.refresh)}<span>Повторить</span></button></div>`;
  });
}
function rerender() { go(route+(routeInquiryId?'?inquiry='+routeInquiryId:'')); }
// на телефоне таблицы с 3+ колонками показываем карточками (см. CSS m-cards)
function markCards() {
  document.querySelectorAll('#main table').forEach(t => {
    const cols = t.querySelectorAll('thead th').length || (t.rows[0] ? t.rows[0].cells.length : 0);
    if (cols >= 3 && !t.matches('.m-tasks, .orders-table')) t.classList.add('m-cards');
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
  notes = rows.filter(n=>n.title!=='Проверка пушей CRM');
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
    '<section class="crm-push-box" aria-label="Пуши на телефон"><p data-push-status role="status"></p><div data-push-actions></div></section>' +
    (notes.map(n => `<div class="note ${n.read ? '' : 'new'}" onclick="readNote('${n.id}')">
      <div class="n-t">${esc(n.title)}</div>${n.body ? `<div class="n-b">${esc(n.body)}</div>` : ''}
      <div class="n-d">${fmtDT(n.created_at)}</div></div>`).join('') || '<div class="empty">Пока пусто</div>');
  pushRenderInfo();
}
function toggleNotes() {
  notesOpen = !notesOpen;
  $('notesPanel').hidden = !notesOpen;
  if (notesOpen) { paintNotes(); loadNotes(); pushRefresh(); }
}
async function readNote(id) {
  const n = notes.find(x => x.id === id);
  if (!n) return;
  if(!n.read){
    n.read = true; paintBell(); paintNotes();
    try { await upd('notifications', id, { read: true }); } catch (e) {}
  }
  if(n.title==='Новая заявка с сайта'){
    notesOpen=false;$('notesPanel').hidden=true;
    if(route==='inquiries')refreshInquiries();else location.hash='inquiries';
  }
}
async function readAll() {
  notes.forEach(n => n.read = true); paintBell(); paintNotes();
  try { await api('/rest/v1/notifications?read=eq.false', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ read: true }) }); } catch (e) {}
}

// ---------- заявки с сайта ----------
const inquiryStatuses={new:'Новая',working:'В работе',closed:'Закрыта',converted:'Заказ создан'};
const inquirySections={home:'Главная',business:'Для бизнеса',pets:'Подарки по фото'};
let newInquiryCount=null, inquiryCountSeq=0, inquiryFilter='all', inquiryPage=0, inquiryListKey=null;
const inquiryBatch=30;
const inquiryPlural=n=>n%100>=11&&n%100<=14?'новых':n%10===1?'новая':n%10>=2&&n%10<=4?'новые':'новых';

function paintInquiryCounts(){
  document.querySelectorAll('[data-inquiry-badge]').forEach(b=>{
    b.hidden=!(newInquiryCount>0);
    b.textContent=newInquiryCount>99?'99+':String(newInquiryCount??'');
    b.setAttribute('aria-label',(newInquiryCount??0)+' '+inquiryPlural(newInquiryCount??0));
  });
  const summary=$('iNewSummary');
  if(summary)summary.textContent=newInquiryCount===null?'Открыть заявки':newInquiryCount===0?'Нет новых':newInquiryCount+' '+inquiryPlural(newInquiryCount);
}
async function loadInquiryCount(){
  if(!me)return;
  const seq=++inquiryCountSeq;
  try{
    const count=await api('/rest/v1/website_inquiries?select=id&status=eq.new&limit=1',{returnCount:true,headers:{Prefer:'count=exact'}});
    if(me&&seq===inquiryCountSeq&&Number.isSafeInteger(count)&&count>=0){newInquiryCount=count;paintInquiryCounts()}
  }catch{/* Keep the last verified count on intermittent network errors. */}
}
async function refreshInquiries(){
  await loadInquiryCount();
  if(route==='inquiries'&&!document.hidden&&!$('modalBg')&&$('inquiryList'))loadInquiryList().catch(()=>{});
}
function inquiryContactLink(raw){
  try{
    const clean=String(raw).trim();
    if(!/^https?:\/\//i.test(clean)&&! /^(?:(?:www\.)?vk\.(?:com|ru)|t\.me|vk\.me)\//i.test(clean))return '';
    const url=new URL(/^https?:\/\//i.test(clean)?clean:'https://'+clean);
    return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';
  }catch{return ''}
}
async function inquiries(){
  if(route!=='inquiries')return;
  inquiryListKey=null;
  $('main').innerHTML=`<div class="ph"><div><h2>Заявки с сайта</h2><p>Входящие из калькулятора и формы связи</p></div><button type="button" class="ghost" id="iRefresh">${lineIcon(ICON.refresh)}<span>Обновить</span></button></div>
    <div class="inquiry-filters" role="group" aria-label="Статус заявки">${[['all','Все'],['new','Новые'],['working','В работе'],['converted','Оформленные'],['closed','Закрытые']].map(([k,v])=>`<button type="button" class="ghost" data-inquiry-filter="${k}" aria-pressed="${inquiryFilter===k}">${v}</button>`).join('')}</div>
    <div id="inquiryList" class="inquiry-list"><p class="muted">Загрузка…</p></div><div id="inquiryPaging" class="inquiry-paging" hidden></div>`;
  $('main').querySelectorAll('[data-inquiry-filter]').forEach(b=>b.addEventListener('click',()=>{
    inquiryFilter=b.dataset.inquiryFilter;inquiryPage=0;inquiryListKey=null;
    $('main').querySelectorAll('[data-inquiry-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    showInquiryList();
  }));
  $('iRefresh').addEventListener('click',()=>{loadInquiryCount();showInquiryList()});
  await loadInquiryList();
}
function showInquiryList(){
  loadInquiryList().catch(()=>{
    if(route==='inquiries'&&$('inquiryList')){
      $('inquiryList').innerHTML='<p class="err" role="alert">Не удалось загрузить заявки. Нажмите «Обновить».</p>';
      inquiryListKey=null;
    }
  });
}
async function loadInquiryList(){
  const filter=inquiryFilter,page=inquiryPage,target=$('inquiryList');
  if(!target)return;
  const rows=await q('website_inquiries','select=id,created_at,channel,section,customer_name,customer_contact,message,product_id,product_name,quantity,estimate,status,orders(id,order_no)&order=created_at.desc,id.desc&limit='+(inquiryBatch+1)+'&offset='+(page*inquiryBatch)+(filter==='all'?'':'&status=eq.'+filter));
  if(route!=='inquiries'||target!==$('inquiryList')||page!==inquiryPage||filter!==inquiryFilter)return;
  if(page>0&&!rows.length){inquiryPage--;return loadInquiryList()}
  const key=JSON.stringify([page,filter,rows]);
  if(inquiryListKey===key)return;
  inquiryListKey=key;
  target.innerHTML=rows.slice(0,inquiryBatch).map(x=>{
    const order=Array.isArray(x.orders)?x.orders[0]:x.orders;
    return `<article class="card inquiry-card" data-inquiry-id="${esc(x.id)}">
      <div class="inquiry-card-top"><div><h3>${esc(x.customer_name)}</h3><small>${fmtDT(x.created_at)} · ${esc(inquirySections[x.section]||'Сайт')} · ${x.channel==='calculator'?'Из калькулятора':'Форма связи'}</small></div><span class="inquiry-status ${x.status==='new'?'is-new':''}">${esc(inquiryStatuses[x.status]||'')}</span></div>
      <p class="inquiry-contact"><b>Контакт:</b> ${esc(x.customer_contact)} <button type="button" class="ghost sm" data-inquiry-copy aria-label="Скопировать контакт">${lineIcon(ICON.copy)}</button></p>
      ${x.product_name?`<p><b>${esc(x.product_name)} × ${esc(x.quantity)}</b>${x.estimate===null?'':` · по калькулятору ${money(x.estimate)}`}</p>`:''}
      ${x.message?`<p class="inquiry-message">${esc(x.message)}</p>`:''}
      <div class="inquiry-actions">
      ${x.status==='converted'?(order?`<button type="button" class="ghost" data-inquiry-order>Открыть заказ № ${esc(order.order_no)}</button>`:'<small class="muted">Связанный заказ удалён</small>'):
      x.status==='closed'?'<button type="button" class="ghost" data-inquiry-status="working">Вернуть в работу</button>':
       `${x.status==='new'?'<button type="button" class="ghost" data-inquiry-status="working">Взять в работу</button>':''}<button type="button" data-create-inquiry-order>Создать заказ</button><button type="button" class="ghost" data-inquiry-status="closed">Закрыть</button>`}
      </div></article>`;
  }).join('')||'<div class="card"><p class="muted">Здесь пока нет заявок.</p></div>';
  target.querySelectorAll('[data-inquiry-id]').forEach(card=>{
    const row=rows.find(x=>x.id===card.dataset.inquiryId);
    if(!row)return;
    card.querySelector('[data-inquiry-copy]')?.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(row.customer_contact);toast('Контакт скопирован')}catch{toast('Не удалось скопировать контакт',true)}
    });
    card.querySelectorAll('[data-inquiry-status]').forEach(b=>b.addEventListener('click',async()=>{
      card.querySelectorAll('button').forEach(x=>x.disabled=true);
      try{
        const ok=await api('/rest/v1/rpc/olivka_update_inquiry',{method:'POST',body:JSON.stringify({inquiry_id:row.id,next_status:b.dataset.inquiryStatus})});
        if(!ok)toast('Статус уже изменился. Проверьте заявку.',true);
        await Promise.all([loadInquiryCount(),loadInquiryList()]);
      }catch{toast('Не удалось обновить заявку',true)}
      finally{card.querySelectorAll('button').forEach(x=>x.disabled=false)}
    }));
    card.querySelector('[data-create-inquiry-order]')?.addEventListener('click',()=>{
      location.hash='calc?inquiry='+row.id;
    });
    const order=Array.isArray(row.orders)?row.orders[0]:row.orders;
    card.querySelector('[data-inquiry-order]')?.addEventListener('click',e=>openOrder(order.id,e.currentTarget));
  });
  const paging=$('inquiryPaging');
  paging.hidden=page===0&&rows.length<=inquiryBatch;
  paging.innerHTML=`<button type="button" class="ghost" data-page="-1" ${page===0?'disabled':''}>Назад</button><span>Страница ${page+1}</span><button type="button" class="ghost" data-page="1" ${rows.length<=inquiryBatch?'disabled':''}>Дальше</button>`;
  paging.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{inquiryPage+=Number(b.dataset.page);showInquiryList()}));
}

// ---------- расчёт заказа ----------
// Себестоимость = (себестоимость + доставка) × кол-во + доп. статьи.
// Реклама = % от суммы заказа. Плата менеджера = ₽ за шт. или % от суммы.
function calcOrder(p, qty, price, costs, designTotal = 0, includeDelivery = true) {
  const amount = qty * price + designTotal;
  if (!p) return { amount, cost: 0, delivery: 0, ad: 0, fee: 0, profit: amount };
  const extra = (costs || []).filter(c => c.product_id === p.id)
    .reduce((s, c) => s + (c.per_unit ? num(c.amount) * qty : num(c.amount)), 0);
  const delivery = includeDelivery && qty > 0 ? Math.max(0,num(p.delivery_cost)) : 0;
  const cost = qty * num(p.unit_cost) + extra + delivery;
  const ad = amount * num(p.ad_percent) / 100;
  const fee = p.manager_fee_type === 'percent' ? amount * num(p.manager_fee_value) / 100 : num(p.manager_fee_value) * qty;
  return { amount, cost, delivery, ad, fee, profit: amount - cost - ad - fee };
}
// Only an employee with the manager role earns commission and design pay.
// The owner receives business profit; the owner's orders have no payroll expense.
function orderOwnershipLabel(id) {
  if (id && id === me?.user_id) return 'Мой заказ';
  const role = orderAssigneeRole(id);
  if (role === 'manager') return 'Заказ менеджера';
  if (role === 'owner') return 'Заказ владельца';
  return 'Не указано, чей заказ';
}
function orderAssigneeRole(id) {
  if (!id) return null;
  if (id === me?.user_id) return me.role;
  return teamCache.find(t => t.user_id === id)?.role ?? null;
}
function orderLineEconomics(o, products, costs, snapshot = null, preview = false, includeDelivery = true) {
  const product = products.find(x => x.id === o.product_id);
  const e = calcOrder(product, num(o.qty), num(o.price_per_unit), costs, designSum(o), includeDelivery);
  const recipient=workPayRecipient(o);
  const role = orderAssigneeRole(recipient);
  const eligible = o.stage !== 'cancelled' && Boolean(recipient) &&
    (role === 'manager' || (role == null && snapshot?.manager === recipient));
  const round = v => Math.round((v + Number.EPSILON) * 100) / 100;
  let fee = 0, designPay = 0;
  if (eligible) {
    if (snapshot && !preview) {
      fee = num(snapshot.fee);
      designPay = num(snapshot.design);
    } else {
      const sourceRates=Boolean(o.customer_source && product?.manager_inbound_percent!=null && product?.manager_found_percent!=null);
      const feeType = snapshot?.fee_type ?? (sourceRates?'percent':product?.manager_fee_type);
      const feeRate = num(snapshot?.fee_rate ?? (sourceRates?(o.customer_source==='found'?product.manager_found_percent:product.manager_inbound_percent):product?.manager_fee_value));
      fee = round(feeType === 'percent' ? e.amount * feeRate / 100 : num(o.qty) * feeRate);
      const designRate = snapshot?.design_rate ?? product?.design_price ?? o.design_price_per_unit;
      designPay = round(num(o.design_qty) * num(designRate));
    }
  }
  e.designPay = designPay;
  e.layoutPay = eligible && snapshot && !preview ? num(snapshot.layout) : 0;
  e.fee = fee + designPay + e.layoutPay;
  e.profit = e.amount - e.cost - e.ad - e.fee;
  return e;
}
const stageName = k => SL[k] || k;
const deliveryCity = value => String(value ?? '').trim().replace(/\s+/g,' ') || null;
const orderNo = o => (o.order_no != null ? '№ ' + o.order_no : '№ —');
const designSum = o => o.design_included ? 0 : num(o.design_qty) * num(o.design_price_per_unit);
const orderExtras = o => Array.isArray(o.extra_items) ? o.extra_items : [];
const orderLines = o => [o,...orderExtras(o).map(x=>({...x,manager_id:o.manager_id,work_pay_recipient:o.work_pay_recipient,stage:o.stage,customer_source:o.customer_source}))];
const lineSum = o => num(o.qty)*num(o.price_per_unit)+designSum(o);
const orderSum = o => orderLines(o).reduce((v,x)=>v+lineSum(x),0);
const orderQuantity = o => orderLines(o).reduce((v,x)=>v+num(x.qty),0);
const orderDesignQuantity = o => orderLines(o).reduce((v,x)=>v+num(x.design_qty),0);
const orderTitle = o => orderLines(o).map(x=>x.product_name||'Товар не указан').join(' + ');
function orderLineSnapshot(snapshot,line,index){
  if(!snapshot)return null;
  if(index)return snapshot.extra?.[line.line_id]||null;
  return snapshot.base_fee==null?snapshot:{...snapshot,fee:snapshot.base_fee,design:snapshot.base_design};
}
// One parcel per order. Assign the maximum configured delivery to one line
// so the per-product report and the order totals reconcile exactly.
function deliveryLineIndex(lines,products){
  let max=0,index=-1;
  lines.forEach((line,i)=>{
    const rate=num(products.find(p=>p.id===line.product_id)?.delivery_cost);
    if(num(line.qty)>0&&rate>max){max=rate;index=i;}
  });
  return index;
}
function orderEconomics(o,products,costs,snapshot=null,preview=false){
  const lines=orderLines(o),deliveryIndex=deliveryLineIndex(lines,products);
  return lines.reduce((total,line,index)=>{
    const v=orderLineEconomics(line,products,costs,orderLineSnapshot(snapshot,line,index),preview,index===deliveryIndex);
    for(const k of ['amount','cost','delivery','ad','fee','designPay','layoutPay','profit'])total[k]+=v[k];
    return total;
  },{amount:0,cost:0,delivery:0,ad:0,fee:0,designPay:0,layoutPay:0,profit:0});
}
async function supportsOrderExtras(){
  try{await q('orders','select=extra_items,price_tier_snapshot,customer_source&limit=0');return true;}catch{return false;}
}
const sourceLabel = source => source==='found'?'Самостоятельно найденный клиент':source==='inbound'?'Входящий / старый клиент':'Старый тариф';
function tierForQty(tiers,qty){
  return (Array.isArray(tiers)?tiers:[]).filter(t=>num(t.min)<=qty).sort((a,b)=>num(b.min)-num(a.min))[0]||null;
}
function tierPrice(tiers,qty,base){return tierForQty(tiers,qty)?.price??base;}
function tierHint(tiers,qty,base){
  const price=tierPrice(tiers,qty,base),tier=tierForQty(tiers,qty);
  if(price==null)return 'Цена не задана';
  return money(price)+' / шт.'+(tier?' · от '+tier.min+' шт.':'');
}
async function pricedCatalog(){
  const [rows,prices,layout]=await Promise.all([
    q('product_list','select=id,name,sale_price,design_price,design_included&active=eq.true&order=name'),
    payrollSafe('olivka_catalog_price_tiers',{}),
    payrollSafe('olivka_catalog_layout_defaults',{})
  ]);
  if(prices.error && await supportsOrderExtras())throw Error('Не удалось загрузить тарифы по тиражу: '+prices.error);
  if(layout.error)throw Error('Не удалось загрузить настройки раскладки.');
  return rows.map(p=>({...p,price_tiers:prices.data?.[p.id]||[],layout_defaults:layout.data?.[p.id]||null}));
}
const newOrderLink = `<a class="order-action" href="#calc">${lineIcon(ICON.plus)}<span>Новый заказ</span></a>`;
const stageBadge = stage => `<span class="pill stage-pill" style="--stage-color:${SC[stage] || 'var(--muted)'}">${esc(stageName(stage))}</span>`;
const dateForOrder = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const pluralRu = new Intl.PluralRules('ru-RU');
const dayMs = 86400000;
function orderDateKey(value = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}
function orderDeadline(order) {
  const iso = order.due_date || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { date: 'Без срока', label: '', tone: '' };
  const date = new Date(iso + 'T12:00:00');
  const current = new Date();
  const day = dateForOrder.format(date) + (date.getFullYear() === current.getFullYear() ? '' : ' ' + date.getFullYear());
  if (order.stage === DONE || order.stage === 'cancelled') return { date: day, label: '', tone: '' };
  const delta = Math.round((Date.parse(iso) - Date.parse(orderDateKey(current))) / dayMs);
  if (delta < 0) {
    const lateDays = -delta;
    const unit = { one: 'день', few: 'дня', many: 'дней' }[pluralRu.select(lateDays)] || 'дней';
    return { date: day, label: `Просрочено на ${lateDays} ${unit}`, tone: 'late' };
  }
  if (delta === 0) return { date: day, label: 'Сегодня', tone: 'soon' };
  if (delta === 1) return { date: day, label: 'Завтра', tone: 'soon' };
  return { date: day, label: '', tone: '' };
}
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
  const [orders, products, costs, fin, fixed, openTasks, payrollData, payrollEco] = await Promise.all([
    q('orders', 'select=*'), q('products', 'select=*'), q('product_costs', 'select=*'),
    q('finances', 'select=*'), q('fixed_expenses', 'select=*&active=eq.true&order=name'),
    q('tasks', 'select=id,due_at,done,assignee_id&done=eq.false'),
    payrollSafe('olivka_payroll_overview', {p_history:false}), payrollSafe('olivka_payroll_order_economics', {})
  ]);
  if(route !== 'home') return;
  orderCache = orders;
  const month = payrollDate().slice(0,7);
  const active = orders.filter(o => o.stage !== 'cancelled');
  const inWork = active.filter(o => o.stage !== DONE);
  const monthOrders = active.filter(o => o.created_at && payrollDate(new Date(o.created_at)).slice(0,7) === month);
  const m = monthOrders.reduce((s, o) => {
    const e = orderEconomics(o, products, costs, payrollEco.data?.[o.id]);
    return { amount: s.amount + e.amount, profit: s.profit + e.profit, ad: s.ad + e.ad, fee: s.fee + e.fee, designPay: s.designPay + e.designPay, layoutPay:s.layoutPay+e.layoutPay, cost: s.cost + e.cost };
  }, { amount: 0, profit: 0, ad: 0, fee: 0, designPay: 0, layoutPay:0, cost: 0 });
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
    <div class="ph dash-head"><div><h2>Главная</h2><p>${new Date().toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Moscow'})} · Киров</p></div>${newOrderLink}</div>
    <div class="dash-tiles">
      ${stat('Заказы за месяц',money(m.amount),'brand',monthOrders.length+' зак.','reports')}
      ${stat('Чистая прибыль',money(net),net<0?'bad':'good','За месяц','finance')}
      ${stat('В работе',inWork.length,'brand','Просрочено · '+overdue.length,'orders')}
      ${stat('Менеджеру',money(m.fee),'','За месяц','payroll')}
    </div>
    ${salesGraphPanel('homeSalesDaily')}
    <div class="dash-pair">${salesGraphPanel('homeSalesGraph')}
      <section class="card dash-focus"><h3>Требуют внимания</h3>
        <a href="#orders" onclick="orderScope='late';orderStage='';orderQ=''">Просроченные заказы <b>${overdue.length}</b></a>
        <a href="#tasks">Задачи с истёкшим сроком <b>${overdueTasks.length}</b></a>
        <a href="#tasks">Открытые задачи <b>${openTasks.length}</b></a>
        <a href="#funnel">В производстве <b>${inWork.filter(o=>['print','printing','fill'].includes(o.stage)).length}</b></a>
      </section>
    </div>
    ${payrollHomeCard(payrollData, payrollEco)}
    ${monthOrders.some(o=>orderAssigneeRole(workPayRecipient(o))==='manager' && !payrollEco.data?.[o.id])?'<p class="payroll-warning">Для части заказов начисления рассчитаны предварительно.</p>':''}
    <div class="dash-detail">
      ${stat('Себестоимость и доставка', money(m.cost), 'warn')}
      ${stat('Реклама', money(m.ad), 'warn')}
      ${stat('Начислено менеджеру по заказам', money(m.fee), 'warn', 'Дизайн: ' + money(m.designPay) + ' · раскладка: ' + money(m.layoutPay), 'payroll')}
      ${stat('Прибыль по заказам', money(m.profit), 'good')}
      ${stat('Обязательные платежи в месяц', money(fixedTotal), 'bad', '', 'finance')}
      ${stat('Доп. доходы', money(extraIncome), 'good')}
      ${stat('Доп. расходы', money(extraExpense), extraExpense ? 'bad' : '')}
      ${stat('До безубыточности', gap > 0 ? ordersLeft + ' зак.' : 'покрыто', gap > 0 ? 'bad' : 'good', gap > 0 ? 'не хватает ' + money(gap) : 'обязательные платежи закрыты')}
    </div>
    <div class="grid2">
      <div class="card"><div class="ch"><h3>Обязательные платежи</h3></div>
        <div class="tbl-wrap"><table>${fixed.map(f => `<tr><td>${esc(f.name)}</td><td style="text-align:right"><b>${money(f.amount)}</b> в месяц</td></tr>`).join('') || '<tr><td class="muted">Не заданы</td></tr>'}</table></div>
      </div>
      <div class="card"><div class="ch"><h3>Ближайшие сроки</h3></div>
        <div class="deadline-list">${upcoming.map(o => `<div class="deadline-row">
          <time class="deadline-date ${o.due_date < today() ? 'overdue' : ''}" datetime="${esc(o.due_date)}">${esc(o.due_date.split('-').reverse().join('.'))}</time>
          <div class="deadline-info"><strong>${esc(orderNo(o))} · ${esc(orderTitle(o))}</strong><small>${esc(o.buyer_name)}</small></div>
          <div class="deadline-status">${stageBadge(o.stage)}</div>
        </div>`).join('') || '<p class="muted">Открытых заказов с датой нет</p>'}</div>
      </div>
    </div>`;
  const graphRows=salesGraphRows(orders,products,costs,payrollEco.data);
  mountSalesGraph('homeSalesGraph',graphRows);
  mountSalesGraph('homeSalesDaily',graphRows,'daily');
}

// ---------- воронка ----------
const BOARD_COMPACT = '(max-width: 1180px)';
const boardStageOrder = new Map(ALL_STAGES.map(([key], index) => [key, index]));
const boardStageShort = { new: 'Новые', approval: 'Согласование', print: 'Разложен', printing: 'Печать', fill: 'Заливка', ship: 'Отправлен', completed: 'Завершён', cancelled: 'Отменён' };
const pendingStageUpdates = new Set();
let boardStage = null;
let draggedBoardOrder = null;
const pickedBoardOrders = new Set();
let boardPicking = false;
let boardBatchBusy = false;
let boardBatchMessage = '';
let boardBarResize = null;

async function funnel() {
  const [orders, contacts] = await Promise.all([
    q('orders', 'select=*&order=due_date.asc.nullslast,created_at.desc'),
    q('contacts', 'select=id,name')
  ]);
  if (route !== 'funnel') return;
  orderCache = orders;
  contactCache = contacts;
  $('main').innerHTML = `<div class="ph"><div><h2>Воронка продаж</h2><p>Заказы по этапам производства</p></div>${newOrderLink}</div>
    <a class="card inquiry-funnel-link" href="#inquiries"><div><strong>Заявки с сайта</strong><small>Калькулятор и форма связи</small></div><b id="iNewSummary"></b></a>
    <div class="board-tools">
      <label class="board-search" for="fSearch">
        ${lineIcon(ICON.search)}
        <input id="fSearch" type="search" aria-label="Поиск заказов" placeholder="Номер, город, товар или покупатель" value="${esc(funnelQ)}">
      </label>
      <div class="seg" role="group" aria-label="Заказы по ответственному">
        <button type="button" class="${funnelMine ? '' : 'on'}" aria-pressed="${!funnelMine}" data-funnel-mine="false">Все заказы</button>
        <button type="button" class="${funnelMine ? 'on' : ''}" aria-pressed="${funnelMine}" data-funnel-mine="true">Мои</button>
      </div>
    </div>
    ${boardBatchToolbar()}
    <div id="board" class="production-board"></div>`;

  paintInquiryCounts();loadInquiryCount();
  $('fSearch').addEventListener('input', event => {
    funnelQ = event.target.value;
    paintBoard({ selectMatchingStage: true });
  });
  const mineButtons = $('main').querySelectorAll('[data-funnel-mine]');
  mineButtons.forEach(button => button.addEventListener('click', () => {
    funnelMine = button.dataset.funnelMine === 'true';
    mineButtons.forEach(candidate => {
      const active = candidate === button;
      candidate.classList.toggle('on', active);
      candidate.setAttribute('aria-pressed', String(active));
    });
    paintBoard({ selectMatchingStage: true });
  }));
  bindBoardBatchToolbar();
  bindBoard($('board'));
  paintBoard();
}

function boardBatchToolbar() {
  return `<div class="board-batch" id="boardBatch">
      <button type="button" class="ghost" id="boardBatchToggle" aria-pressed="false">Выбрать заказы</button>
      <fieldset id="boardBatchControls" hidden>
        <span id="boardBatchCount" aria-live="polite"></span>
        <label><span>Перенести в</span><select id="boardBatchStage" aria-label="Перенести в"><option value="">Выбери этап</option>${ALL_STAGES.map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
        <button type="button" id="boardBatchMove">Перенести</button>
      </fieldset>
      <p id="boardBatchStatus" role="status" aria-live="polite"></p>
    </div>`;
}

function bindBoardBatchToolbar() {
  $('boardBatchToggle').addEventListener('click', () => {
    if (boardBatchBusy) return;
    boardPicking = !boardPicking;
    pickedBoardOrders.clear();
    boardBatchMessage = '';
    $('boardBatchStage').value = '';
    paintBoard();
  });
  $('boardBatchStage').addEventListener('change', syncBoardBatch);
  const batchPanel = $('boardBatch');
  const topbar = document.querySelector('#appContent > .topbar');
  if (topbar) {
    const syncTop = () => batchPanel.style.setProperty('--board-sticky-top', topbar.offsetHeight + 'px');
    syncTop();
    if ('ResizeObserver' in window) {
      boardBarResize?.disconnect();
      boardBarResize = new ResizeObserver(syncTop);
      boardBarResize.observe(topbar);
    }
  }
  $('boardBatchMove').addEventListener('click', () => moveBoardBatch([...pickedBoardOrders], $('boardBatchStage').value));
  bindReworkPanel();
}

function filteredOrders() {
  const query = funnelQ.trim().toLocaleLowerCase('ru-RU');
  const orderNumber = query.replace(/^[№#]\s*/, '');
  return orderCache.filter(order => boardStageOrder.has(order.stage)
    && (!funnelMine || order.manager_id === me.user_id)
    && (!query || [orderTitle(order), order.buyer_name, order.delivery_city].some(value =>
      String(value || '').toLocaleLowerCase('ru-RU').includes(query))
      || (orderNumber && String(order.order_no ?? '').includes(orderNumber))))
    .sort((a, b) => boardStageOrder.get(a.stage) - boardStageOrder.get(b.stage)
      || (a.due_date || '9999-12-31').localeCompare(b.due_date || '9999-12-31')
      || (b.created_at || '').localeCompare(a.created_at || '')
      || num(b.order_no) - num(a.order_no));
}

function boardVisibleOrders() {
  const orders = filteredOrders();
  return matchMedia(BOARD_COMPACT).matches
    ? orders.filter(order => order.stage === boardStage)
    : orders;
}

const orderCreatedFormatter = new Intl.DateTimeFormat('ru-RU', {timeZone:'Europe/Moscow', day:'2-digit', month:'2-digit', year:'numeric'});
function orderCreatedDate(order) {
  if (!order.created_at) return '';
  const date = new Date(order.created_at);
  return Number.isNaN(date.getTime()) ? '' : orderCreatedFormatter.format(date);
}
function orderCreatedBadge(order) {
  const date = orderCreatedDate(order);
  return date ? `<span class="order-created-date" title="Дата внесения заказа">Создан: <time datetime="${esc(order.created_at)}">${esc(date)}</time></span>` : '';
}

function boardCardHtml(order) {
  const { date, label, tone } = orderDeadline(order);
  const number = orderNo(order);
  const title = orderTitle(order);
  const dateText = order.due_date ? date : '';
  const deadlineLabel = label && label !== dateText ? label : '';
  return `<article class="board-order-card${boardPicking && pickedBoardOrders.has(order.id) ? ' is-picked' : ''}" id="board-order-${esc(order.id)}" data-board-order="${esc(order.id)}" draggable="true"${pendingStageUpdates.has(order.id) ? ' aria-busy="true"' : ''}>
    ${boardPicking ? `<label class="board-batch-pick"><input type="checkbox" data-board-pick aria-label="Выбрать заказ ${esc(number)}"${pickedBoardOrders.has(order.id) ? ' checked' : ''}${boardBatchBusy ? ' disabled' : ''}></label>` : ''}
    <button class="board-order-open" id="board-open-${esc(order.id)}" type="button" data-open-board-order>
      <span class="board-visually-hidden">Открыть заказ</span>
      <span class="board-card-top"><span class="board-number">${esc(number)}</span>
        ${dateText ? `<time class="board-due ${esc(tone)}" datetime="${esc(order.due_date)}">${esc(dateText)}</time>` : `<span class="board-due">${esc(deadlineLabel || 'Без срока')}</span>`}</span>
      ${dateText && tone && deadlineLabel ? `<span class="board-deadline ${esc(tone)}">${esc(deadlineLabel)}</span>` : ''}
      ${orderCreatedBadge(order)}
      <span class="board-order-title">${esc(title)} <span class="board-order-quantity">× ${esc(orderQuantity(order))}</span></span>
      <span class="board-buyer">${esc(order.buyer_name || 'Покупатель не указан')}${order.delivery_city ? ' · '+esc(order.delivery_city) : ''}</span>
      <span class="board-card-bottom"><strong>${money(orderSum(order))}</strong><span class="board-manager" title="${esc(teamName(order.manager_id))}">${esc(teamName(order.manager_id))}</span></span>
    </button>
    <div class="board-stage-actions"><select class="board-order-status" aria-label="Этап заказа ${esc(number)}" data-board-status>
      ${ALL_STAGES.map(([key, text]) => `<option value="${key}"${key === order.stage ? ' selected' : ''}>${text}</option>`).join('')}
    </select>
    <button class="ghost board-files" type="button" data-board-files title="Макеты" aria-label="Макеты ${esc(number)}">${lineIcon(ICON.upload)}</button></div>
  </article>`;
}

function boardHtml(orders) {
  const stages = ALL_STAGES.map(([key, label, color]) => ({
    key, label, color, orders: orders.filter(order => order.stage === key)
  }));
  const filtered = funnelMine || Boolean(funnelQ.trim());
  return `<div class="board-stages" role="group" aria-label="Этапы производства">
    ${stages.map(({ key, label, color, orders }) => `<button type="button" data-board-stage="${key}" aria-label="${label}, заказов: ${orders.length}"
      aria-pressed="${key === boardStage}" style="--board-stage-color:${color}"><span>${boardStageShort[key]}</span><b>${orders.length}</b></button>`).join('')}
  </div>
  <div class="board-columns" style="--board-column-count:${stages.length}">
    ${stages.map(({ key, label, color, orders }) => `<section class="board-column" data-board-column="${key}" data-selected="${key === boardStage}"
      style="--board-stage-color:${color}" aria-labelledby="board-title-${key}">
      <header class="board-column-head">
        <div class="board-column-label"><h3 id="board-title-${key}">${label}</h3><span class="board-column-count" aria-label="Заказов: ${orders.length}">${orders.length}</span></div>
        <span class="board-column-total">${money(orders.reduce((sum, order) => sum + orderSum(order), 0))}</span>
      </header>
      <div class="board-column-orders">
        ${orders.map(boardCardHtml).join('') || `<p class="board-empty">${filtered ? 'Нет заказов по фильтру' : 'Нет заказов'}</p>`}
      </div>
    </section>`).join('')}
  </div>`;
}

function switchBoardStage(board, stage) {
  boardStage = stage;
  board.querySelectorAll('[data-board-stage]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.boardStage === stage));
  });
  board.querySelectorAll('[data-board-column]').forEach(column => {
    column.dataset.selected = String(column.dataset.boardColumn === stage);
  });
}

function bindBoard(board) {
  board.addEventListener('click', event => {
    const stage = event.target.closest('[data-board-stage]')?.dataset.boardStage;
    if (stage) switchBoardStage(board, stage);
    const files = event.target.closest('[data-board-files]');
    if (files) {openOrderLayouts(files.closest('[data-board-order]').dataset.boardOrder,files);return;}
    const opener = event.target.closest('[data-open-board-order]');
    if (opener) openOrder(opener.closest('[data-board-order]').dataset.boardOrder, opener);
  });
  board.addEventListener('change', event => {
    if (event.target.matches('[data-board-pick]')) {
      const id = event.target.closest('[data-board-order]').dataset.boardOrder;
      event.target.closest('[data-board-order]').classList.toggle('is-picked', event.target.checked);
      if (event.target.checked) pickedBoardOrders.add(id);
      else pickedBoardOrders.delete(id);
      boardBatchMessage = '';
      syncBoardBatch();
      return;
    }
    if (!event.target.matches('[data-board-status]')) return;
    setStage(event.target.closest('[data-board-order]').dataset.boardOrder, event.target.value);
  });

  function clearDrag() {
    board.querySelectorAll('.is-drop-target, .is-dragging').forEach(element => {
      element.classList.remove('is-drop-target', 'is-dragging');
    });
    draggedBoardOrder = null;
  }

  board.addEventListener('dragstart', event => {
    const card = event.target.closest('[data-board-order]');
    if (!card || boardBatchBusy || event.target.closest?.('[data-board-pick]') || pendingStageUpdates.has(card.dataset.boardOrder)) {
      event.preventDefault();
      return;
    }
    draggedBoardOrder = card.dataset.boardOrder;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', draggedBoardOrder);
    card.classList.add('is-dragging');
  });
  board.addEventListener('dragover', event => {
    const column = event.target.closest('[data-board-column]');
    if (!column || !draggedBoardOrder) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    column.classList.add('is-drop-target');
  });
  board.addEventListener('dragleave', event => {
    const column = event.target.closest('[data-board-column]');
    if (column && !column.contains(event.relatedTarget)) column.classList.remove('is-drop-target');
  });
  board.addEventListener('dragend', clearDrag);
  board.addEventListener('drop', event => {
    const stage = event.target.closest('[data-board-column]')?.dataset.boardColumn;
    if (!stage || !draggedBoardOrder) return;
    event.preventDefault();
    const id = draggedBoardOrder;
    clearDrag();
    if (boardPicking && pickedBoardOrders.has(id)) moveBoardBatch([...pickedBoardOrders], stage);
    else setStage(id, stage);
  });
}

function boardCardPositions(board) {
  const positions = new Map();
  board.querySelectorAll('[data-board-order]').forEach(card => {
    if (card.getClientRects().length) positions.set(card.dataset.boardOrder, card.getBoundingClientRect());
  });
  return positions;
}

function animateBoardMove(board, before) {
  const moved = [];
  board.querySelectorAll('[data-board-order]').forEach(card => {
    if (!before.has(card.dataset.boardOrder) || !card.getClientRects().length) return;
    const previous = before.get(card.dataset.boardOrder);
    const current = card.getBoundingClientRect();
    const dx = previous.left - current.left;
    const dy = previous.top - current.top;
    if (dx || dy) moved.push([card, dx, dy]);
  });
  moved.forEach(([card, dx, dy]) => card.animate(
    [{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'translate(0,0)' }],
    { duration: 230, easing: 'cubic-bezier(.22,1,.36,1)' }
  ));
}

const LAYOUT_REQUIRED_STAGES = new Set(['print','printing','fill','ship','completed']);
async function layoutStageBlock(order, target) {
  if (!order || order.stage === target || !LAYOUT_REQUIRED_STAGES.has(target)) return '';
  try {
    const files = await listOrderLayouts(order.id);
    if (files.some(file => Number(file.metadata?.size) > 0)) return '';
    return 'Перед переходом в «' + stageName(target) + '» загрузите непустой макет в карточке заказа или через «Макеты заказа».';
  } catch {
    return 'Не удалось проверить макет. Этап не изменён; попробуйте снова.';
  }
}

function syncBoardBatch() {
  const panel = $('boardBatch');
  if (route !== 'funnel' || !panel) return;
  const toggle = $('boardBatchToggle');
  toggle.textContent = boardPicking ? 'Снять выбор' : 'Выбрать заказы';
  toggle.setAttribute('aria-pressed', String(boardPicking));
  toggle.disabled = boardBatchBusy;
  const controls = $('boardBatchControls');
  controls.hidden = !boardPicking;
  controls.disabled = boardBatchBusy;
  $('boardBatchCount').textContent = 'Выбрано: ' + pickedBoardOrders.size;
  $('boardBatchMove').disabled = !pickedBoardOrders.size || !Object.hasOwn(SL, $('boardBatchStage').value);
  $('boardBatchStatus').textContent = boardBatchMessage;
  syncReworkPanel();
}

async function moveBoardBatch(ids, stage) {
  if (boardBatchBusy || !ids.length || !Object.hasOwn(SL, stage)) return;
  const selected = ids.map(id => orderCache.find(order => order.id === id));
  if (selected.some(order => !order || pendingStageUpdates.has(order.id))) {
    boardBatchMessage = 'Не удалось проверить все выбранные заказы. Попробуйте обновить воронку.';
    syncBoardBatch();
    return;
  }
  const moving = selected.filter(order => order.stage !== stage);
  if (!moving.length) {
    boardBatchMessage = 'Все выбранные заказы уже на этом этапе.';
    syncBoardBatch();
    return;
  }
  boardBatchBusy = true;
  moving.forEach(order => pendingStageUpdates.add(order.id));
  boardBatchMessage = 'Проверяем заказы…';
  paintBoard();
  try {
    // Preflight every selected order before requesting any production change.
    const blocked = [];
    for (const order of moving) {
      const reason = await layoutStageBlock(order, stage);
      if (reason) blocked.push({order,reason});
    }
    if (blocked.length) {
      boardBatchMessage = 'Ничего не перенесено. ' + orderNo(blocked[0].order) + ': ' + blocked[0].reason
        + (blocked.length > 1 ? ' Всего не прошли проверку: ' + blocked.length + '.' : '');
      return;
    }
    boardBatchMessage = 'Переносим заказы…';
    syncBoardBatch();
    let moved = 0;
    for (const order of moving) {
      try {
        const params = new URLSearchParams({id:'eq.'+order.id,stage:'eq.'+order.stage,select:'id,stage'});
        const saved = await api('/rest/v1/orders?' + params, {
          method:'PATCH', headers:{Prefer:'return=representation'}, body:JSON.stringify({stage})
        });
        if (!Array.isArray(saved) || !saved.some(row => row.id === order.id && row.stage === stage)) continue;
        order.stage = stage;
        pickedBoardOrders.delete(order.id);
        moved++;
      } catch { /* Leave this order selected so the user can refresh or retry. */ }
    }
    for (const order of selected) if (order.stage === stage) pickedBoardOrders.delete(order.id);
    const failed = moving.length - moved;
    boardBatchMessage = failed
      ? 'Подтверждён перенос: ' + moved + ' из ' + moving.length + '. Остальные не подтверждены. Обновите список перед повтором.'
      : 'Перенесено: ' + moved + ' · ' + stageName(stage) + '.';
    if (!failed && route === 'funnel' && matchMedia(BOARD_COMPACT).matches) boardStage = stage;
  } finally {
    boardBatchBusy = false;
    moving.forEach(order => pendingStageUpdates.delete(order.id));
    paintBoard();
    paintOrders();
  }
}

async function setStage(id, stage) {
  const order = orderCache.find(row => row.id === id);
  if (!order || order.stage === stage || !Object.hasOwn(SL, stage)) return;
  if (pendingStageUpdates.has(id)) { paintBoard(); return; }
  const previous = order.stage;
  pendingStageUpdates.add(id);
  try {
    const blocked = await layoutStageBlock(order, stage);
    if (blocked) {
      paintBoard();
      paintOrders(id);
      toast(blocked, true);
      return;
    }
    order.stage = stage;
    paintBoard({ animate: true });
    const updated = await upd('orders', id, { stage });
    if (Array.isArray(updated) && !updated.length) throw new Error('Проверьте доступ к заказу');
    if (route === 'funnel' && matchMedia(BOARD_COMPACT).matches && boardStage !== stage) {
      toast(`Заказ ${orderNo(order)} · ${stageName(stage)}`);
    }
  } catch (err) {
    order.stage = previous;
    paintBoard({ animate: true });
    toast('Не удалось сохранить этап: ' + err.message, true);
  } finally {
    pendingStageUpdates.delete(id);
    $('board-order-' + id)?.removeAttribute('aria-busy');
  }
}

function paintBoard({ animate = false, selectMatchingStage = false } = {}) {
  const board = $('board');
  if (route === 'funnel' && board) {
    const orders = filteredOrders();
    if (!boardStage || (selectMatchingStage && orders.length && !orders.some(order => order.stage === boardStage))) {
      boardStage = orders[0]?.stage || STAGES[0][0];
    }
    const active = document.activeElement;
    const focusedOrder = board.contains(active) && active.closest('[data-board-order]');
    const before = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? boardCardPositions(board) : null;
    const horizontalScroll = board.querySelector('.board-columns')?.scrollLeft || 0;
    board.innerHTML = boardHtml(orders);
    syncBoardBatch();
    const columns = board.querySelector('.board-columns');
    if (columns) columns.scrollLeft = horizontalScroll;
    syncOliveSelects();
    if (focusedOrder) {
      const card = $('board-order-' + focusedOrder.dataset.boardOrder);
      const next = card?.querySelector(active.matches('[data-board-status]') ? '[data-board-status]' : '[data-open-board-order]');
      const fallback = board.querySelector('[data-board-stage][aria-pressed=true]');
      const target = [next, fallback, $('fSearch')].find(element => element?.getClientRects().length);
      target?.focus({ preventScroll: true });
    }
    if (before) animateBoardMove(board, before);
  }
  if (route === 'orders' && $('ordersBody')) paintOrders();
}

// ---------- карточка заказа ----------
let orderOpenRequest = 0;
const pendingOrderDeletions = new Set();

function deliverySummary(row) {
  if (!row) return '';
  const titles = {working:'Заполняется',draft:'Черновик',review:'Проверь в Ozon',created:'Заявка оформлена'};
  const parts = ['Ozon Доставка', titles[row.phase] || 'Уточни статус в Ozon'];
  if (row.phase==='created') {
    if (Number.isInteger(row.fee)) parts.push(row.fee+' ₽');
    parts.push(row.tracking ? 'Отправление № '+row.tracking : 'Номер пока недоступен');
    if (Number.isInteger(row.seconds)) parts.push(row.seconds+' с');
  }
  return parts.join(' · ');
}
async function showDelivery(id, box) {
  if (!box || !box.isConnected || me?.role!=='owner') return;
  let row;
  try {
    [row]=await api('/rest/v1/rpc/olivka_delivery',{method:'POST',body:JSON.stringify({p_id:id})});
    box.textContent=deliverySummary(row);
  } catch {
    box.textContent='Статус Ozon временно недоступен';
  }
  box.hidden=!box.textContent;
  if (box.isConnected && (!row || row.phase==='working'))
    setTimeout(()=>showDelivery(id,box),row ? 5000 : 15000);
}

async function openOrder(id, opener) {
  const request = ++orderOpenRequest;
  const openedFrom = route;
  const previousModal = $('modalBg');
  const returnFocus = previousModal?.returnFocus || opener || document.activeElement;
  const isCurrent = () => request === orderOpenRequest && route === openedFrom && $('modalBg') === previousModal;
  try {
    let order = orderCache.find(row => row.id === id);
    if (!order) [order] = await q('orders', 'select=*&id=eq.' + encodeURIComponent(id));
    if (!isCurrent()) return;
    if (!order) { toast('Заказ не найден', true); return; }

    const isOwner = me.role === 'owner';
    const productFilter = order.product_id ? 'id=eq.' + encodeURIComponent(order.product_id) : '';
    const [products, costs, tariff, pay, catalog, extraEnabled, buyerContact] = await Promise.all([
      isOwner ? q('products', 'select=*') : [],
      isOwner ? q('product_costs', 'select=*') : [],
      !isOwner && productFilter && order.design_price_per_unit == null && order.design_included !== true
        ? q('product_list', 'select=design_price,design_included&' + productFilter)
        : [],
      isOwner ? payrollSafe('olivka_payroll_order_economics', {p_order:id}) : {data:null},
      pricedCatalog(), supportsOrderExtras(), loadOrderBuyerContact(order)
    ]);
    if (isCurrent()) renderOrderDrawer(order, isOwner, products, costs, tariff[0], returnFocus, pay.data?.[id], catalog, extraEnabled, buyerContact);
  } catch (error) {
    if (isCurrent()) toast('Не удалось открыть заказ. ' + error.message, true);
  }
}

function renderOrderDrawer(o, isOwner, products, costs, tariff, opener, payrollSnapshot = null, catalog=[], extraEnabled=false, buyerContact={}) {
  const product = isOwner ? products.find(p=>p.id===o.product_id) : tariff;
  const designIncluded = o.design_included ?? (o.design_price_per_unit == null && product?.design_included === true);
  const designRate = designIncluded ? 0 : o.design_price_per_unit ?? product?.design_price;
  const eco = isOwner ? orderEconomics(o, products, costs, payrollSnapshot) : null;
  const { previous, next } = getOrderNeighbors(o.id);
  const neighborButton = (id, order, label, icon) =>
    `<button id="${id}" type="button" class="ghost order-drawer-icon" ${order ? '' : 'disabled'}
      aria-label="${label}${order ? ' ' + esc(orderNo(order)) : ''}" title="${label}">${icon}</button>`;
  const missingStage = !ALL_STAGES.some(([key]) => key === o.stage);
  const switching = !!$('modalBg')?.order;
  const drawer = openModal(`
    <form id="orderDrawerForm" class="order-drawer-form">
      <header class="order-drawer-header">
        <div class="order-drawer-heading">
          <div class="order-drawer-number">Заказ ${esc(orderNo(o))}<span class="order-ownership">${orderOwnershipLabel(o.manager_id)}</span></div>
          <div class="order-drawer-controls">
            ${previous || next ? `<div class="order-drawer-neighbors" role="group" aria-label="Соседние заказы">
              ${neighborButton('mPreviousOrder', previous, 'Предыдущий заказ', lineIcon(ICON.previous))}
              ${neighborButton('mNextOrder', next, 'Следующий заказ', lineIcon(ICON.next))}
            </div>` : ''}
            <button type="button" id="mOrderClose" class="ghost order-drawer-icon" aria-label="Закрыть" title="Закрыть">${lineIcon(ICON.close)}</button>
          </div>
        </div>
        <h2 id="orderDrawerTitle" tabindex="-1">${esc(orderTitle(o))}</h2>
        <div class="order-drawer-chips">
          <span id="mStatusSummary" class="order-drawer-chip order-drawer-stage"></span>
          <span id="mDeadlineSummary" class="order-drawer-chip order-drawer-deadline"></span>
        </div>
      </header>
      <div class="order-drawer-content">
        <section class="order-drawer-section" aria-label="Макеты заказа">${layoutPanel()}</section>
        <section class="order-drawer-section" aria-labelledby="orderScheduleHeading">
          <h3 id="orderScheduleHeading">Статус и срок</h3>
          <div class="order-drawer-grid">
            <label>Статус<select id="mStage">
              ${missingStage ? `<option value="${esc(o.stage)}" selected>${esc(stageName(o.stage))}</option>` : ''}
              ${ALL_STAGES.map(([key, label]) => `<option value="${key}"${key === o.stage ? ' selected' : ''}>${label}</option>`).join('')}
            </select></label>
            <label>Срок сдачи<input id="mDue" type="date" value="${esc(o.due_date || '')}"></label>
            ${extraEnabled?`<label class="order-drawer-wide">Источник клиента<input value="${esc(sourceLabel(o.customer_source))}" readonly></label>`:''}
          </div>
        </section>
        <section class="order-drawer-section" aria-labelledby="orderCustomerHeading">
          <h3 id="orderCustomerHeading">Покупатель</h3>
          <div class="order-drawer-grid">
            <label class="copy-field">Имя или компания<span class="copy-row"><input id="mBuyer" value="${esc(o.buyer_name || '')}"><button type="button" class="copy-btn" title="Скопировать" aria-label="Скопировать покупателя" onclick="copyField('mBuyer')">${lineIcon(ICON.copy)}</button></span></label>
            ${isOwner ? '<output class="order-drawer-wide muted" id="ozonDeliveryStatus" aria-live="polite" hidden></output>' : ''}
            <label class="copy-field">Город<span class="copy-row"><input id="mDeliveryCity" maxlength="120" autocomplete="off" placeholder="Город получателя" value="${esc(o.delivery_city || '')}"><button type="button" class="copy-btn" aria-label="Скопировать город" onclick="copyField('mDeliveryCity')">${lineIcon(ICON.copy)}</button></span></label>
            <label class="copy-field"><span id="mBuyerLinkLabel">Ссылка на переписку</span><span class="copy-row"><input id="mLink" value="${esc(o.buyer_link || '')}" placeholder="t.me/…, vk.com/…" spellcheck="false" autocapitalize="off" autocorrect="off"><button type="button" class="copy-btn" title="Скопировать" id="mBuyerLinkCopy" aria-label="Скопировать ссылку" onclick="copyField('mLink', true)">${lineIcon(ICON.copy)}</button></span></label>
            ${buyerContact.phone ? '<label class="copy-field">Телефон<span class="copy-row"><input id="mBuyerPhone" value="'+esc(buyerContact.phone)+'" readonly><button type="button" class="copy-btn" title="Скопировать" aria-label="Скопировать телефон" onclick="copyField(\'mBuyerPhone\')">'+lineIcon(ICON.copy)+'</button></span></label>' : ''}
            ${buyerContact.link ? '<label id="mLinkedBuyerLinkRow" class="copy-field" hidden>Ссылка из контакта<span class="copy-row"><input id="mLinkedBuyerLink" value="'+esc(buyerContact.link)+'" readonly><button type="button" class="copy-btn" title="Скопировать" aria-label="Скопировать ссылку контакта" onclick="copyField(\'mLinkedBuyerLink\', true)">'+lineIcon(ICON.copy)+'</button></span></label>' : ''}
            <a id="mOpenBuyerLink" class="order-drawer-wide order-buyer-open" target="_blank" rel="noopener noreferrer" hidden>${lineIcon(ICON.external)}<span>Открыть переписку</span></a>
          </div>
        </section>
        <section class="order-drawer-section" aria-labelledby="orderDetailsHeading">
          <h3 id="orderDetailsHeading">Позиции заказа</h3><p class="multi-first-title">1. ${esc(o.product_name || 'Основной товар')}</p>
          <div class="order-drawer-grid">
            <label>Количество, шт.<input id="mQty" type="number" step="1" min="1" max="2147483647" inputmode="numeric" value="${esc(o.qty)}" required></label>
            <label>Цена за штуку, ₽<input id="mTierPrice" value="${esc(o.price_per_unit)}" readonly><small id="mTierHint" class="tier-price-hint">${esc(tierHint(o.price_tier_snapshot,o.qty,o.price_per_unit))}</small></label>
            <div class="design-block">
              <label class="design-toggle"><input id="mDesign" type="checkbox" ${num(o.design_qty) ? 'checked' : ''}> Добавить дизайн</label>
              <div id="mDesignFields" class="order-drawer-grid design-fields" hidden>
                ${designCountField('mDesignQty', o.design_qty)}
                ${isOwner && !designIncluded ? `<label>Цена клиента за один дизайн, ₽<input id="mDesignPrice" type="number" value="${esc(designRate ?? '')}" min="0" step="0.01" inputmode="decimal" placeholder="Цена не задана"></label>` : ''}
                ${isOwner && designIncluded ? '<p class="muted">Дизайн включён в цену товара.</p>' : ''}
              </div>
            </div>
          </div>
          ${extraEnabled ? '<div id="mExtraItems" class="multi-items"></div>' : (orderExtras(o).length?'<p class="err">Дополнительные позиции недоступны для редактирования.</p>':'')}
        </section>
        <section class="order-drawer-section">${orderWorkFields('m',isOwner,o,payrollSnapshot,catalog.find(p=>p.id===o.product_id))}</section>
        <section class="order-drawer-section" aria-labelledby="orderNotesHeading">
          <h3 id="orderNotesHeading"><label for="mNote">Внутренний комментарий</label></h3>
          <textarea id="mNote" rows="3">${esc(o.note || '')}</textarea>
        </section>
        ${eco ? `<section class="order-drawer-section" aria-labelledby="orderEconomicsHeading">
          <h3 id="orderEconomicsHeading">Экономика заказа</h3>
          <div id="mOrderEconomics" class="order-drawer-economics">
            <div class="kv"><span>Себестоимость</span><b>− ${money(eco.cost-eco.delivery)}</b></div>
            <div class="kv"><span>Доставка за весь заказ</span><b>− ${money(eco.delivery)}</b></div>
            <div class="kv"><span>Реклама</span><b>− ${money(eco.ad)}</b></div>
            <div class="kv"><span>За ведение заказа</span><b>− ${money(eco.fee - eco.designPay - eco.layoutPay)}</b></div>
            <div class="kv"><span>Менеджеру за дизайн</span><b>− ${money(eco.designPay)}</b></div>
            <div class="kv"><span>Менеджеру за раскладку</span><b>− ${money(eco.layoutPay)}</b></div>
            <div class="kv total"><span>Прибыль по заказу</span><b style="color:${eco.profit < 0 ? 'var(--bad)' : 'var(--good)'}">${money(eco.profit)}</b></div>
          </div>
        </section>` : ''}
      </div>
      <footer class="order-drawer-footer">
        <p id="mOrderError" class="order-drawer-error" role="alert" hidden></p>
        <div class="order-drawer-footer-row">
          <div class="order-drawer-total"><span>Сумма заказа</span><strong id="mOrderTotal">${money(orderSum(o))}</strong></div>
          <div class="order-drawer-actions">
            ${isOwner ? `<button type="button" id="mOrderDelete" class="danger">${lineIcon(ICON.erase)}<span>Удалить заказ</span></button>` : ''}
            ${isOwner ? '<button type="button" class="ghost" id="mQuote">КП в PDF</button>' : ''}
            <button type="submit" id="mOrderSave">${lineIcon(ICON.check)}<span>Сохранить</span></button>
          </div>
        </div>
      </footer>
    </form>`, { drawer: true, opener });
  if (!drawer) return;
  if (switching) drawer.classList.add('order-switch');
  drawer.order = o;
  if (isOwner) showDelivery(o.id, $('ozonDeliveryStatus'));

  const form = $('orderDrawerForm');
  const linkField = $('mLink');
  const openBuyerLink = $('mOpenBuyerLink');
  const linkedBuyerLinkRow = $('mLinkedBuyerLinkRow');
  const syncBuyerLink = () => {
    const typed = linkField.value.trim();
    const isPhone = Boolean(orderContactPhone(typed));
    $('mBuyerLinkLabel').textContent = isPhone ? 'Телефон в заказе' : 'Ссылка на переписку';
    $('mBuyerLinkCopy').setAttribute('aria-label', isPhone ? 'Скопировать телефон из заказа' : 'Скопировать ссылку');
    const ownHref = orderConversationHref(typed);
    const linkedHref = (!typed || orderContactPhone(typed)) ? orderConversationHref(buyerContact.link) : '';
    const href = ownHref || linkedHref;
    openBuyerLink.hidden = !href;
    if (href) openBuyerLink.href = href;
    else openBuyerLink.removeAttribute('href');
    if (linkedBuyerLinkRow) linkedBuyerLinkRow.hidden = !linkedHref;
  };
  linkField.addEventListener('input', syncBuyerLink);
  syncBuyerLink();
  const toggle = $('mDesign');
  const qtyField = $('mQty');
  const designQtyField = $('mDesignQty');
  const priceField = $('mDesignPrice');
  const stageField = $('mStage');
  const dueField = $('mDue');
  const updateSummary = () => {
    const status = $('mStatusSummary');
    status.textContent = stageName(stageField.value);
    status.style.setProperty('--order-stage', SC[stageField.value] || 'var(--brand-d)');
    const deadline = orderDeadline({ ...o, stage: stageField.value, due_date: dueField.value });
    const dateSummary = $('mDeadlineSummary');
    dateSummary.dataset.tone = deadline.tone || '';
    dateSummary.textContent = [deadline.date, deadline.label].filter(Boolean).join(' · ') || 'Срок не задан';
  };
  let quoteDraft=null;
  const updateTotal = () => {
    if (priceField) {
      priceField.disabled = !toggle.checked;
      priceField.required = toggle.checked;
    }
    const designQty = toggle.checked ? designQtyField.valueAsNumber : 0;
    const rate = priceField ? priceField.valueAsNumber : designRate;
    const extras = drawer.extraEditor?.read() || {items:orderExtras(o),valid:true};
    const unitPrice=tierPrice(o.price_tier_snapshot,qtyField.valueAsNumber,o.price_per_unit);
    $('mTierPrice').value=unitPrice??'';$('mTierHint').textContent=tierHint(o.price_tier_snapshot,qtyField.valueAsNumber,o.price_per_unit);
    const work=getWorkPayFields('m',isOwner);
    const updated = { ...o, ...work.payload, manager_design_rate_input:payrollSnapshot?.manager_design_override, layout_preview_rate:work.previewRate, qty: qtyField.valueAsNumber, price_per_unit:unitPrice,design_qty: designQty, design_price_per_unit: rate, design_included: designIncluded,extra_items:extras.items };
    const valid = work.valid && extras.valid && qtyField.validity.valid && designQtyField.validity.valid &&
      (!toggle.checked || (rate != null && !Number.isNaN(rate) && (!priceField || priceField.validity.valid)));
    quoteDraft = valid ? updated : null;
    $('mOrderTotal').textContent = valid ? money(orderSum(updated)) : '—';
    if (eco && valid) {
      const draft = {...updated, stage:stageField.value};
      const current = orderEconomics(draft, products, costs, payrollSnapshot, true);
      const primary = orderLineEconomics(draft,products,costs,orderLineSnapshot(payrollSnapshot,draft,0),true);
      showWorkPaySummary('m',draft,{...current,products,snapshot:payrollSnapshot,primaryDesign:primary.designPay,defaultDesignRate:payrollSnapshot?.design_rate ?? product?.design_price});
      const [cost, delivery, ad, fee, designPay, layoutPay, profit] = $('mOrderEconomics').querySelectorAll('b');
      const details=workPayPreview(draft,{...current,primaryDesign:primary.designPay,defaultDesignRate:payrollSnapshot?.design_rate ?? product?.design_price});
      cost.textContent = '− ' + money(current.cost-current.delivery);
      delivery.textContent = '− ' + money(current.delivery);
      ad.textContent = '− ' + money(current.ad);
      fee.textContent = '− ' + money(details.fee);
      designPay.textContent = '− ' + money(details.design);
      layoutPay.textContent = '− ' + money(details.layout);
      const net=current.amount-current.cost-current.ad-details.total;
      profit.textContent = money(net);
      profit.style.color = net < 0 ? 'var(--bad)' : 'var(--good)';
    }
  };

  if(extraEnabled)drawer.extraEditor=bindExtraItems($('mExtraItems'),catalog,orderExtras(o),updateTotal,'m');
  bindDesignToggle(toggle, $('mDesignFields'), designQtyField, updateTotal);
  updateSummary();
  for (const field of [qtyField, designQtyField, priceField]) field?.addEventListener('input', updateTotal);
  stageField.addEventListener('change', () => {updateSummary();updateTotal();});
  dueField.addEventListener('input', updateSummary);
  $('mWorkPay').addEventListener('input',updateTotal);

  const readFields = () => JSON.stringify([...form.elements]
    .filter(field => field.id && field.type !== "file" && !field.disabled && !field.readOnly && field.matches('input, select, textarea'))
    .map(field => [field.id, field.type === 'checkbox' ? field.checked : field.value]));
  const initialFields = readFields();
  const isDirty = () => readFields() !== initialFields;
  drawer.beforeClose = () => {
    if (!session) return true;
    if (drawer.dataset.saving || pendingOrderDeletions.has(o.id)) return false;
    return !isDirty() || confirm('В заказе есть несохранённые изменения. Закрыть без сохранения?');
  };
  const warnUnload = event => {
    if (!session || (!isDirty() && !drawer.dataset.layoutBusy)) return;
    event.preventDefault();
    event.returnValue = '';
  };
  window.addEventListener('beforeunload', warnUnload);
  drawer.afterClose = () => window.removeEventListener('beforeunload', warnUnload);

  bindOrderLayouts(o.id,drawer);
  $('mOrderClose').addEventListener('click', () => closeModal());
  $('mQuote')?.addEventListener('click', () => {
    updateTotal();
    if (!quoteDraft) {toast('Проверьте количество и цены всех позиций перед созданием КП.',true);return;}
    showOlivkaQuote({...quoteDraft,buyer_name:$('mBuyer').value,due_date:dueField.value});
  });
  if (previous) $('mPreviousOrder').addEventListener('click', () => openOrder(previous.id));
  if (next) $('mNextOrder').addEventListener('click', () => openOrder(next.id));
  $('mOrderDelete')?.addEventListener('click', () => deleteOrder(o.id));
  form.addEventListener('input', () => { $('mOrderError').hidden = true; });
  form.addEventListener('submit', event => {
    event.preventDefault();
    saveOrderCard(o.id, designRate);
  });
}

function repaintOrderContext(id, opener) {
  if (route !== 'orders' && route !== 'funnel') { rerender(); return; }
  paintBoard();
  const focus = (opener?.id && $(opener.id)) || $('order-' + id) || $('oSearch') || $('fSearch');
  focus?.focus({ preventScroll: true });
}

function showOrderDrawerError(message) {
  const error = $('mOrderError');
  error.textContent = message;
  error.hidden = false;
}

async function saveOrderCard(id, catalogDesignRate) {
  const drawer = $('modalBg');
  const submit = $('mOrderSave');
  const form = $('orderDrawerForm');
  if (drawer?.order?.id !== id || submit.disabled || pendingOrderDeletions.has(id) || !form.reportValidity()) return;
  const design = $('mDesign').checked;
  const designPrice = $('mDesignPrice');
  const designRate = designPrice ? designPrice.valueAsNumber : catalogDesignRate;
  if (design && (designRate == null || Number.isNaN(designRate))) {
    showOrderDrawerError('Владелец должен указать цену за дизайн в карточке товара или заказа.');
    return;
  }
  const row = {
    stage: $('mStage').value,
    qty: $('mQty').valueAsNumber,
    design_qty: design ? $('mDesignQty').valueAsNumber : 0,
    due_date: $('mDue').value || null,
    buyer_name: $('mBuyer').value.trim(),
    delivery_city: deliveryCity($('mDeliveryCity').value),
    buyer_link: $('mLink').value.trim(),
    note: $('mNote').value.trim()
  };
  if (me.role === 'owner') {
    if (design && designPrice) row.design_price_per_unit = designPrice.valueAsNumber;
  }
  const work=getWorkPayFields('m',me.role==='owner');
  if(!work.valid){showOrderDrawerError(work.error||'Проверьте количество раскладок.');return;}
  if(me.role==='owner' && design && designPrice && Number(drawer.order.design_price_per_unit)!==designPrice.valueAsNumber &&
      !Object.hasOwn(work.payload,'pay_design'))work.payload.pay_design=$('mPayDesign').checked;
  Object.assign(row,work.payload);
  if(drawer.extraEditor){const extra=drawer.extraEditor.read();if(!extra.valid){showOrderDrawerError('Проверьте дополнительные позиции.');return;}row.extra_items=extra.payload;}
  const content = form.querySelector('.order-drawer-content');
  drawer.dataset.saving = 'true';
  content.inert = true;
  submit.disabled = true;
  submit.querySelector('span').textContent = 'Сохраняем…';
  $('mOrderError').hidden = true;
  try {
    const blocked = await layoutStageBlock(drawer.order, row.stage);
    if (blocked) {
      if ($('modalBg') === drawer) {
        showOrderDrawerError(blocked);
        $('layoutUpload').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      }
      return;
    }
    const rows = await upd('orders', id, row);
    if (rows?.[0]?.id !== id) throw new Error('Проверьте права на заказ и обновите список.');
    const cached = orderCache.find(order => order.id === id);
    if (cached) Object.assign(cached, rows[0]);
    if ($('modalBg') === drawer) closeModal({ force: true, restoreFocus: false });
    toast('Заказ сохранён');
    repaintOrderContext(id, drawer.returnFocus);
  } catch (error) {
    if ($('modalBg') === drawer) showOrderDrawerError('Не удалось сохранить заказ. ' + error.message);
  } finally {
    delete drawer.dataset.saving;
    content.inert = false;
    submit.disabled = false;
    submit.querySelector('span').textContent = 'Сохранить';
  }
}

async function deleteOrder(id) {
  if (me?.role !== 'owner') { toast('Удалять заказы может только владелец', true); return; }
  const modal = $('modalBg');
  const drawer = modal?.order?.id === id ? modal : null;
  if (pendingOrderDeletions.has(id) || drawer?.dataset.saving) return;
  const order = orderCache.find(row => row.id === id) || drawer?.order;
  if (!order) { toast('Заказ не найден. Обновите список.', true); return; }
  const label = order.order_no == null ? '' : ' ' + orderNo(order);
  if (!confirm('Удалить заказ' + label + '? Действие необратимо.')) return;
  const opener = drawer?.returnFocus || document.activeElement;
  pendingOrderDeletions.add(id);
  try {
    const deleted = await api('/rest/v1/orders?id=eq.' + encodeURIComponent(id) + '&select=id', {
      method: 'DELETE', headers: { Prefer: 'return=representation' }
    });
    if (deleted?.[0]?.id !== id) {
      toast('Заказ' + label + ' не удалён. Обновите список и проверьте права доступа.', true);
      return;
    }
    orderCache = orderCache.filter(row => row.id !== id);
    if (drawer && $('modalBg') === drawer) closeModal({ force: true, restoreFocus: false });
    toast('Заказ' + label + ' удалён');
    repaintOrderContext(id, opener);
  } catch (error) {
    toast('Не удалось удалить заказ' + label + '. ' + error.message, true);
  } finally {
    pendingOrderDeletions.delete(id);
  }
}

// ---------- новый заказ ----------
function orderEditorPicker({ id, name, label, action, placeholder, options, required = false }) {
  return `<div class="editor-picker order-wide">
    <div class="editor-picker-control">
      <label for="${id}"><span class="field-caption">${label}${required ? ' <span class="required-mark" aria-hidden="true"></span>' : ''}</span>
        <select id="${id}" name="${name}" ${required ? 'required' : ''} ${required ? `aria-describedby="${id}Error"` : ''}>
          <option value="">${placeholder}</option>${options.map(o => `<option value="${esc(o.id)}">${esc(o.label)}</option>`).join('')}
        </select>
      </label>
      ${options.length ? `<button type="button" class="ghost editor-find" aria-label="${action}" aria-expanded="false" aria-controls="${id}SearchPanel">${lineIcon(ICON.search)}<span>Найти</span></button>` : ''}
    </div>
    ${options.length ? `<div id="${id}SearchPanel" class="editor-search" hidden>
      <label>${action}<input type="search" autocomplete="off" placeholder="Начните вводить название"></label>
      <span class="editor-search-count" aria-live="polite"></span>
    </div>` : ''}
    ${required ? `<p class="editor-field-error" id="${id}Error" hidden></p>` : ''}
  </div>`;
}

function bindOrderEditorPicker(select) {
  const picker = select.closest('.editor-picker');
  const button = picker.querySelector('.editor-find');
  if (!button) return;
  const panel = picker.querySelector('.editor-search');
  const search = panel.querySelector('input');
  const count = panel.querySelector('.editor-search-count');
  const options = Array.from(select.options);
  const normalize = value => value.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
  const choices = options.slice(1).map(option => ({ option, text: normalize(option.text) }));
  let matches = choices;

  const filter = () => {
    const term = normalize(search.value);
    const selected = select.value;
    matches = choices.filter(choice => choice.text.includes(term));
    const visible = new Set(matches.map(choice => choice.option));
    const displayed = options.filter(option => !option.value || option.value === selected || visible.has(option));
    select.replaceChildren(...displayed);
    select.value = selected;
    count.textContent = term ? matches.length ? `Найдено ${matches.length}` : 'Совпадений нет' : '';
  };
  const close = () => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    search.value = '';
    filter();
  };
  button.addEventListener('click', () => {
    if (!panel.hidden) {
      close();
      return;
    }
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    search.focus();
  });
  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      button.focus();
    } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (event.key === 'Enter' && matches.length === 1) {
        select.value = matches[0].option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      select.focus();
    }
  });
  select.addEventListener('change', close);
}


/* Additional line items, server canonicalizes prices and stores them atomically. */
function bindExtraItems(host,catalog,initial,onChange,prefix){
  const records=new Map();
  host.innerHTML='<div class="multi-items-list"></div><button type="button" class="ghost multi-add">'+lineIcon(ICON.plus)+'<span>Добавить позицию</span></button>';
  const list=host.querySelector('.multi-items-list'),add=host.querySelector('.multi-add');
  const renumber=()=>{
    [...list.children].forEach((row,i)=>row.querySelector('.multi-index').textContent='Позиция '+(i+2));
    add.disabled=list.children.length>=49;
  };
  const read=()=>{
    let valid=true;const items=[],payload=[];
    for(const row of list.children){
      const prior=records.get(row.dataset.lineId),field=row.querySelector('.multi-product'),qty=row.querySelector('.multi-qty'),design=row.querySelector('.multi-design');
      const p=catalog.find(x=>String(x.id)===field.value);
      const prod=prior||p;
      const count=qty.valueAsNumber,designs=design.valueAsNumber;
      const included=prior?Boolean(prior.design_included):Boolean(p?.design_included);
      const tiers=prior?prior.price_tier_snapshot:p?.price_tiers;
      const price=tierPrice(tiers,count,prior?.price_per_unit??p?.sale_price);
      const rate=included?0:(prior?.design_price_per_unit??p?.design_price);
      const missing=!prod||price==null||num(price)<=0||(!included&&designs>0&&rate==null)||(!prior&&designs>0&&p?.design_price==null);
      const ok=!missing&&qty.validity.valid&&design.validity.valid&&Number.isInteger(count)&&Number.isInteger(designs);
      if(!ok)valid=false;
      const item={line_id:row.dataset.lineId,product_id:field.value,product_name:prior?.product_name??p?.name,qty:Number.isFinite(count)?count:0,design_qty:Number.isFinite(designs)?designs:0,price_per_unit:price,design_price_per_unit:rate,design_included:included};
      items.push(item);payload.push({line_id:item.line_id,product_id:item.product_id,qty:item.qty,design_qty:item.design_qty});
      row.querySelector('.multi-line-total').textContent=ok?money(lineSum(item)):'—';
      row.querySelector('.multi-line-hint').textContent=missing?'Выберите товар с заданной ценой и тарифом.':tierHint(tiers,count,price)+(included&&designs>0?' · Дизайн включён':'');
    }
    return {valid,items,payload};
  };
  const append=(prior=null)=>{
    const id=prior?.line_id||crypto.randomUUID(),row=document.createElement('div');
    row.className='multi-item';row.dataset.lineId=id;records.set(id,prior);
    const options=prior?'<option value="'+esc(prior.product_id)+'">'+esc(prior.product_name)+'</option>':'<option value="">Выберите товар</option>'+catalog.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');
    row.innerHTML='<div class="multi-item-head"><strong class="multi-index"></strong><button type="button" class="ghost multi-remove" title="Удалить позицию" aria-label="Удалить позицию">'+lineIcon(ICON.erase)+'</button></div>'+
      '<div class="multi-item-grid"><label class="multi-product-label">Товар<select class="multi-product" id="'+prefix+'ExtraProduct_'+id+'" '+(prior?'disabled':'required')+'>'+options+'</select></label>'+
      '<label>Количество, шт.<input class="multi-qty" id="'+prefix+'ExtraQty_'+id+'" type="number" min="1" max="2147483647" step="1" inputmode="numeric" value="'+esc(prior?.qty??1)+'" required></label>'+
      '<label>Дизайнов (0 — нет)<input class="multi-design" id="'+prefix+'ExtraDesign_'+id+'" type="number" min="0" max="2147483647" step="1" inputmode="numeric" value="'+esc(prior?.design_qty??0)+'" required></label></div>'+
      '<div class="multi-item-bottom"><small class="multi-line-hint"></small><span>Сумма: <b class="multi-line-total">—</b></span></div>';
    list.appendChild(row);
    row.querySelector('.multi-remove').addEventListener('click',()=>{records.delete(id);row.remove();renumber();onChange();});
    row.addEventListener('input',onChange);row.addEventListener('change',onChange);
    renumber();
  };
  initial.forEach(append);
  add.addEventListener('click',()=>{if(list.children.length>=49)return;append();onChange();list.lastElementChild.querySelector('.multi-product').focus();});
  renumber();
  return {read};
}

async function calc() {
  const inquiryId=routeInquiryId;
  const isOwner = me.role === 'owner';
  const [products, contacts, productDetails, costs, extraEnabled, inquiryRows] = await Promise.all([
    pricedCatalog(),
    q('contacts', 'select=id,name,link,phone&order=name'),
    isOwner ? q('products', 'select=*') : [],
    isOwner ? q('product_costs', 'select=*') : [],supportsOrderExtras(),
    inquiryId?q('website_inquiries','select=id,status,customer_name,customer_contact,message,product_id,product_name,quantity,estimate&id=eq.'+inquiryId):[]
  ]);
  if (route !== 'calc'||routeInquiryId!==inquiryId) return;
  const inquiry=inquiryRows[0];
  if(inquiryId&&(!inquiry||!['new','working'].includes(inquiry.status))){
    $('main').innerHTML='<div class="card"><h2>Заявка недоступна для оформления</h2><p>Она уже оформлена, закрыта или не найдена.</p><a href="#inquiries">К заявкам</a></div>';
    return;
  }
  const contactPicker = orderEditorPicker({
    id: 'cContact', name: 'contact', label: 'Контакт из базы', action: 'Найти контакт',
    placeholder: 'Ввести данные вручную',
    options: contacts.map(c => ({ id: c.id, label: c.name + (c.link ? ' · ' + c.link : '') }))
  });
  const productPicker = orderEditorPicker({
    id: 'cProduct', name: 'product', label: 'Товар', action: 'Найти товар',
    placeholder: 'Выберите товар', required: true,
    options: products.map(p => ({ id: p.id, label: p.name + (isOwner ? (p.sale_price == null ? ' · цена не задана' : ' · ' + money(p.sale_price)) : '') }))
  });

  $('main').innerHTML = `<div class="editor-heading ph"><div>
    <a class="editor-back" href="#orders">${lineIcon(ICON.back)}<span>К заказам</span></a>
    <h2>Новый заказ</h2>
  </div>${isOwner ? '<button type="button" class="ghost" id="cQuote">КП в PDF</button>' : ''}</div>
    <form id="newOrder" class="order-editor" novalidate>
      <div class="editor-fields">
        <section class="card editor-section" aria-labelledby="editorCustomer">
          <h3 id="editorCustomer" class="section-title">${lineIcon(ICON.clients)}<span>Покупатель</span></h3>
          <div class="form">
            ${contactPicker}
            <div class="editor-field">
              <label for="cBuyer"><span class="field-caption">Имя или компания <span class="required-mark" aria-hidden="true"></span></span><input id="cBuyer" name="buyer" required placeholder="Как обращаться к клиенту" aria-describedby="cBuyerError"></label>
              <p class="editor-field-error" id="cBuyerError" hidden></p>
            </div>
            <label>Город<input name="deliveryCity" maxlength="120" autocomplete="off" placeholder="Город получателя"></label>
            <label>Телефон<input type="tel" name="buyerPhone" autocomplete="tel" placeholder="+7 …"></label>
            <label>Ссылка на переписку<input name="link" inputmode="url" autocomplete="off" placeholder="t.me/… или vk.com/…"></label>
          </div>
        </section>
        <section class="card editor-section" aria-labelledby="editorProduct">
          <h3 id="editorProduct" class="section-title">${lineIcon(ICON.products)}<span>Позиции заказа</span></h3><p class="multi-first-title">1. Основной товар</p>
          <div class="form">
            ${productPicker}
            <div class="editor-field">
              <label for="cQty"><span class="field-caption">Количество товара, шт. <span class="required-mark" aria-hidden="true"></span></span><input id="cQty" name="qty" type="number" inputmode="numeric" min="1" max="2147483647" step="1" value="1" required aria-describedby="cQtyError"></label><small id="cTierHint" class="tier-price-hint">Выберите товар</small>
              <p class="editor-field-error" id="cQtyError" hidden></p>
            </div>
            <div class="design-block editor-design">
              <label class="editor-design-toggle"><input name="design" type="checkbox" aria-controls="cDesignFields"><span>Добавить дизайн</span></label>
              <div id="cDesignFields" class="editor-disclosure" aria-hidden="true" inert>
                <div class="editor-disclosure-content">
                  <div class="editor-design-count">
                    <label for="cDesignQty">Количество дизайнов<input id="cDesignQty" type="number" min="1" max="2147483647" step="1" inputmode="numeric" value="1" aria-describedby="cDesignQtyError" disabled></label>
                    <p class="editor-field-error" id="cDesignQtyError" hidden></p>
                    ${isOwner?'<label id="cClientDesignRow">Цена клиента за один дизайн, ₽<input id="cClientDesign" type="number" min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Цена из каталога"></label>':''}
                  </div>
                </div>
              </div>
            </div>
          </div>
          ${extraEnabled?'<div id="cExtraItems" class="multi-items"></div>':'<p class="muted multi-disabled">Для нескольких позиций необходимо установить обновление базы Supabase.</p>'}
        </section>
        <section class="card editor-section">${orderWorkFields('c',isOwner)}</section>
        <section class="card editor-section" aria-labelledby="editorDetails">
          <h3 id="editorDetails" class="section-title">${lineIcon(ICON.tasks)}<span>Срок и детали</span></h3>
          <div class="form">
            <div class="editor-field">
              <label>Дата сдачи<input id="cDue" name="due" type="date" aria-describedby="cDueHint cDueError"><small id="cDueHint">Можно указать после согласования с клиентом.</small></label>
              <p class="editor-field-error" id="cDueError" hidden></p>
            </div>
            ${extraEnabled?'<label class="order-wide">Источник клиента<select id="cSource" name="source"><option value="inbound">Входящий / старый клиент</option><option value="found">Самостоятельно найденный клиент</option></select></label>':''}
            <label class="order-wide">Внутренний комментарий<textarea name="note" rows="3" placeholder="Размер, материал и договорённости по заказу"></textarea></label>
          </div>
        </section>
      </div>
      <aside class="card order-summary editor-summary" id="preview" aria-label="Сводка заказа">
        ${isOwner ? '<details class="editor-financials"><summary>Расчёт заказа</summary><div id="cSummaryLines"></div></details>' : ''}
        <div class="editor-submitbar">
          <div class="editor-submitrow">
            <div class="order-total"><span>Итог для клиента</span><strong id="cOrderTotal" aria-live="polite">—</strong></div>
            <button type="submit">${lineIcon(ICON.plus)}<span>Создать заказ</span></button>
          </div>
          <p id="cMsg" class="editor-submit-message" role="alert" hidden></p>
        </div>
      </aside>
    </form>`;

  const form = $('newOrder');
  const fields = form.elements;
  if(inquiry){
    const heading=$('main').querySelector('.editor-heading');
    heading.querySelector('h2').textContent='Заказ из заявки';
    const back=heading.querySelector('.editor-back');
    back.href='#inquiries';back.querySelector('span').textContent='К заявкам';
    const help=document.createElement('p');
    help.textContent='Проверьте контакт, тираж и срок перед сохранением.'+(inquiry.estimate==null?'':' Оценка на сайте: '+money(inquiry.estimate)+'.');
    heading.querySelector('div').append(help);
    fields.buyer.value=inquiry.customer_name;
    fields.buyerPhone.value=orderContactPhone(inquiry.customer_contact);
    fields.link.value=fields.buyerPhone.value?'':inquiryContactLink(inquiry.customer_contact);
    const info=['Заявка с сайта','Контакт: '+inquiry.customer_contact];
    if(inquiry.product_name)info.push(inquiry.product_name+' × '+inquiry.quantity+(inquiry.estimate==null?'':' · по калькулятору '+money(inquiry.estimate)));
    if(inquiry.message)info.push(inquiry.message);
    fields.note.value=info.join('\n');
    if(inquiry.quantity)fields.qty.value=String(inquiry.quantity);
    if(products.some(p=>String(p.id)===inquiry.product_id))fields.product.value=inquiry.product_id;
  }
  const designQty = $('cDesignQty');
  const designFields = $('cDesignFields');
  const totals = $('cOrderTotal');
  const summary = $('cSummaryLines');
  const message = $('cMsg');
  const submit = form.querySelector('button[type="submit"]');
  const validatedFields = [fields.buyer, fields.product, fields.qty, designQty, fields.due];
  const selectedProduct = () => products.find(p => String(p.id) === fields.product.value);
  let extraEditor=null;
  let attemptedSubmit = false;
  let quoteDraft = null;

  if (summary) summary.closest('details').open = window.matchMedia('(min-width: 768px)').matches;

  const updateError = (field, show = attemptedSubmit) => {
    const error = $(field.id + 'Error');
    const invalid = show && !field.disabled && !field.validity.valid;
    field.setAttribute('aria-invalid', String(invalid));
    error.hidden = !invalid;
    error.textContent = invalid ? field.validationMessage : '';
  };

  const updateSummary = () => {
    const product = selectedProduct();
    const qty = fields.qty.valueAsNumber || 0;
    const designs = fields.design.checked ? designQty.valueAsNumber || 0 : 0;
    const price = tierPrice(product?.price_tiers,qty,product?.sale_price);
    $('cTierHint').textContent=product?tierHint(product.price_tiers,qty,product.sale_price):'Выберите товар';
    const designIncluded = product?.design_included === true;
    const clientDesign=$('cClientDesign');
    const custom=clientDesign?.valueAsNumber;
    if(clientDesign){clientDesign.disabled=designIncluded||!fields.design.checked;$('cClientDesignRow').hidden=designIncluded;}
    const designRate = designIncluded ? 0 : (Number.isFinite(custom)?custom:product?.design_price);
    const missingPrice = product && (price == null || (fields.design.checked && (!designIncluded&&(designRate == null||(clientDesign&&!clientDesign.validity.valid)))));
    const details = productDetails.find(p => p.id === product?.id);
    const extra=extraEditor?.read()||{items:[],valid:true};
    const draft={product_id:product?.id,product_name:product?.name,qty,price_per_unit:price,design_qty:designs,design_price_per_unit:designRate,design_included:designIncluded,manager_id:me.user_id,stage:'new',extra_items:extra.items,customer_source:extraEnabled?fields.source.value:null};
    quoteDraft = product && !missingPrice && extra.valid && fields.qty.validity.valid &&
      (!fields.design.checked || designQty.validity.valid) ? draft : null;
    const work=getWorkPayFields('c',isOwner);
    const preview={...draft,...work.payload,layout_preview_rate:work.previewRate};
    const result=orderEconomics(preview,productDetails,costs,null,true);
    const primary=orderLineEconomics(preview,productDetails,costs,null,true);
    const payBase={...result,products:productDetails,primaryDesign:primary.designPay,defaultDesignRate:product?.design_price};
    const amounts=workPayPreview(preview,payBase);
    showWorkPaySummary('c',product&&work.valid&&!missingPrice&&extra.valid?preview:null,payBase);
    if(work.error) $('cWorkPaySummary').textContent=work.error;
    const priceMessage = price == null
      ? 'Владелец должен указать цену за штуку в карточке товара.'
      : 'Владелец должен указать цену за дизайн в карточке товара.';

    const total = product && !missingPrice && extra.valid ? money(result.amount) : '—';
    if (totals.textContent !== total) totals.textContent = total;
    fields.product.setCustomValidity(missingPrice ? priceMessage : product ? '' : 'Выберите товар.');
    updateError(fields.product, attemptedSubmit || Boolean(missingPrice));
    if (summary) summary.innerHTML = product ? `
      ${orderLines(draft).map(line=>`<div class="kv"><span>${esc(line.product_name||'Товар')} × ${num(line.qty)}${num(line.design_qty)?' · дизайн × '+num(line.design_qty):''}</span><b>${money(lineSum(line))}</b></div>`).join('')}
      ${details && !missingPrice && extra.valid ? `<div class="kv"><span>Себестоимость</span><b>${money(result.cost-result.delivery)}</b></div>
      <div class="kv"><span>Доставка за весь заказ</span><b>${money(result.delivery)}</b></div>
      <div class="kv"><span>Реклама</span><b>${money(result.ad)}</b></div>
      <div class="kv"><span>За ведение заказа</span><b>${money(amounts.fee)}</b></div>
      <div class="kv"><span>Менеджеру за дизайн</span><b>${money(amounts.design)}</b></div>
      <div class="kv"><span>Менеджеру за раскладку</span><b>${money(amounts.layout)}</b></div>
      <div class="kv"><span>Прибыль по заказу</span><b>${money(result.amount-result.cost-result.ad-amounts.total)}</b></div>` : ''}`
      : '<p class="muted">Выберите товар, чтобы увидеть расчёт.</p>';
  };

  const updateField = field => {
    if (field === fields.buyer) {
      field.setCustomValidity(field.value.trim() ? '' : 'Укажите имя покупателя или название компании.');
    } else if (field === fields.qty || field === designQty) {
      field.setCustomValidity('');
      if (!field.disabled && !field.validity.valid) {
        field.setCustomValidity('Введите целое количество от 1 до 2 147 483 647.');
      }
    }
    updateError(field);
  };

  bindOrderEditorPicker(fields.contact);
  bindOrderEditorPicker(fields.product);
  fields.contact.addEventListener('change', () => {
    const contact = contacts.find(c => String(c.id) === fields.contact.value);
    if (contact) {
      fields.buyer.value = contact.name || '';
      fields.link.value = contact.link || '';
      fields.buyerPhone.value=contact.phone||'';
    }
    updateField(fields.buyer);
  });
  fields.buyerPhone.addEventListener('input',()=>fields.buyerPhone.setCustomValidity(''));
  fields.buyer.addEventListener('input', () => updateField(fields.buyer));
  fields.due.addEventListener('input', () => updateField(fields.due));
  fields.product.addEventListener('change', () => {applyNewLayoutDefaults(selectedProduct());updateSummary();});
  fields.source?.addEventListener('change',updateSummary);
  for (const field of [fields.qty, designQty]) {
    field.addEventListener('input', () => {
      updateField(field);
      updateSummary();
    });
  }
  $('cWorkPay').addEventListener('input',updateSummary);
  $('cClientDesign')?.addEventListener('input',updateSummary);
  const updateDesign = () => {
    const enabled = fields.design.checked;
    designFields.classList.toggle('is-open', enabled);
    designFields.inert = !enabled;
    designFields.setAttribute('aria-hidden', String(!enabled));
    designQty.disabled = !enabled;
    designQty.required = enabled;
    updateField(designQty);
    updateSummary();
  };
  if(extraEnabled)extraEditor=bindExtraItems($('cExtraItems'),products,[],updateSummary,'c');
  applyNewLayoutDefaults(selectedProduct());
  fields.design.addEventListener('change', updateDesign);
  updateDesign();
  $('cQuote')?.addEventListener('click', () => {
    updateSummary();
    if (!quoteDraft) {toast('Выберите товар и проверьте тираж и цены перед созданием КП.',true);return;}
    showOlivkaQuote({...quoteDraft,buyer_name:fields.buyer.value,due_date:fields.due.value});
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    attemptedSubmit = true;
    updateSummary();
    if(fields.buyerPhone.value.trim()&&!orderContactPhone(fields.buyerPhone.value)){
      fields.buyerPhone.setCustomValidity('Проверьте номер телефона');fields.buyerPhone.reportValidity();return;
    }
    validatedFields.forEach(updateField);
    const invalid = validatedFields.find(field => !field.disabled && !field.validity.valid);
    if (invalid) {
      invalid.focus();
      return;
    }
    const product = selectedProduct();
    if (!product) return;
    const work=getWorkPayFields('c',isOwner);
    if(!work.valid){message.textContent=work.error||'Проверьте количество раскладок.';message.hidden=false;return;}
    const extra=extraEditor?.read()||{valid:true,payload:[]};
    if(!extra.valid){message.textContent='Проверьте дополнительные позиции.';message.hidden=false;return;}
    submit.disabled = true;
    submit.querySelector('span').textContent = 'Сохраняем…';
    message.hidden = true;
    try {
      const [created] = await ins('orders', {
        product_id: product.id, product_name: product.name,
        qty: fields.qty.valueAsNumber, price_per_unit: Number(tierPrice(product.price_tiers,fields.qty.valueAsNumber,product.sale_price)),
        design_qty: fields.design.checked ? designQty.valueAsNumber : 0,
        due_date: fields.due.value || null, buyer_name: fields.buyer.value.trim(),
        delivery_city: deliveryCity(fields.deliveryCity.value), buyer_phone:fields.buyerPhone.value.trim()||null, buyer_link: fields.link.value.trim(), contact_id: fields.contact.value || null,
        note: fields.note.value.trim(), stage: 'new', manager_id:me.user_id,
        ...work.payload,
        ...(isOwner&&!$('cClientDesign').disabled&&$('cClientDesign').value!==''?{design_price_per_unit:$('cClientDesign').valueAsNumber}:{}),
        ...(extraEnabled?{extra_items:extra.payload,customer_source:fields.source.value}:{}),
        ...(inquiry?{website_inquiry_id:inquiry.id}:{})
      });
      if(inquiry)loadInquiryCount();
      if (form.isConnected) showCreatedOrder(created);
      else toast(created?.order_no == null ? 'Заказ создан' : 'Заказ № ' + created.order_no + ' создан');
    } catch (err) {
      message.textContent = 'Не удалось создать заказ. ' + err.message;
      message.hidden = false;
    } finally {
      submit.disabled = false;
      submit.querySelector('span').textContent = 'Создать заказ';
    }
  });
}

// ---------- заказы ----------
const ORDER_SCOPES = [['all', 'Все'], ['mine', 'Мои'], ['today', 'На сегодня'], ['late', 'Просрочено']];
function matchesOrderScope(order, scope, todayKey) {
  if (scope === 'mine') return order.manager_id === me.user_id;
  if (scope === 'all') return true;
  if (!order.due_date || order.stage === DONE || order.stage === 'cancelled') return false;
  return scope === 'today' ? order.due_date === todayKey : order.due_date < todayKey;
}
function visibleOrders() {
  const query = orderQ.toLowerCase().trim().replace(/ё/g, 'е');
  const terms = query ? query.split(/\s+/) : [];
  const todayKey = orderDateKey();
  return orderCache.filter(order => {
    if (!matchesOrderScope(order, orderScope, todayKey) || (orderStage && order.stage !== orderStage)) return false;
    const haystack = [orderTitle(order), order.buyer_name, orderNo(order), order.buyer_link, order.buyer_phone, order.delivery_city]
      .join(' ').toLowerCase().replace(/ё/g, 'е');
    return terms.every(term => haystack.includes(term));
  });
}
function getOrderNeighbors(id) {
  const rows = route === 'orders' ? visibleOrders() : route === 'funnel' ? boardVisibleOrders() : [];
  const index = rows.findIndex(order => order.id === id);
  return index < 0 ? { previous: null, next: null } : { previous: rows[index - 1] ?? null, next: rows[index + 1] ?? null };
}
function showCreatedOrder(order) {
  orderQ = '';
  orderStage = '';
  orderScope = 'all';
  createdOrder = order?.id ? order : null;
  if (!createdOrder) toast('Заказ создан');
  location.hash = 'orders';
}
async function orders() {
  const rows = await q('orders', 'select=*&order=created_at.desc,order_no.desc');
  if (route !== 'orders') return;
  orderCache = rows;
  const created = createdOrder;
  createdOrder = null;
  $('main').innerHTML = `<section class="orders-page">
    <div class="ph orders-heading"><div><h2>Заказы</h2></div>${newOrderLink}</div>
    ${created ? `<div id="orderCreated" class="order-created">
      <div class="order-created-label" role="status">${lineIcon(ICON.check)}<strong>Заказ ${orderNo(created)} создан</strong></div>
      <button type="button" class="order-link" id="openCreated"><span>Открыть заказ</span>${lineIcon(ICON.forward)}</button>
      <button type="button" class="order-icon-button" id="dismissCreated" aria-label="Скрыть сообщение">${lineIcon(ICON.close)}</button>
    </div>` : ''}
    <div class="orders-panel">
      <div class="orders-controls">
        <div class="orders-search">
          ${lineIcon(ICON.search)}
          <input type="search" id="oSearch" aria-label="Поиск заказов" placeholder="Номер, город, клиент или товар" value="${esc(orderQ)}" autocomplete="off">
        </div>
        <select id="oStage" aria-label="Фильтр по статусу"><option value="">Все статусы</option>${ALL_STAGES.map(([k, l]) => `<option value="${k}"${k === orderStage ? ' selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div class="orders-quick-row">
        <div class="orders-filters" role="group" aria-label="Быстрые фильтры">
          ${ORDER_SCOPES.map(([key, label]) => `<button type="button" data-order-scope="${key}" aria-pressed="${orderScope === key}">${label}</button>`).join('')}
        </div>
        <span id="ordersMatchCount" class="orders-match-count" aria-live="polite"></span>
      </div>
      <div id="ordersResults" class="tbl-wrap"><table class="orders-table orders-table-owner">
        <thead><tr><th scope="col">Номер</th><th scope="col">Клиент</th><th scope="col">Товар</th><th scope="col">Срок</th><th scope="col">Сумма</th><th scope="col">Статус</th><th scope="col" aria-label="Действия"></th></tr></thead>
        <tbody id="ordersBody"></tbody>
      </table></div>
      <div id="ordersEmpty" class="orders-empty" hidden></div>
    </div>
  </section>`;
  $('oSearch').addEventListener('input', event => { orderQ = event.target.value; paintOrders(); });
  $('oStage').addEventListener('change', event => { orderStage = event.target.value; paintOrders(); });
  document.querySelector('.orders-filters').addEventListener('click', event => {
    const button = event.target.closest('[data-order-scope]');
    if (!button) return;
    orderScope = button.dataset.orderScope;
    paintOrders();
  });
  $('ordersBody').addEventListener('click', event => {
    const row = event.target.closest('[data-order-row]');
    if (!row || event.target.closest('select, a, .olive-select')) return;
    const layoutButton = event.target.closest('[data-order-layouts]');
    if (layoutButton) { openOrderLayouts(row.dataset.orderRow, layoutButton); return; }
    if (event.target.closest('[data-delete-order]')) {
      deleteOrder(row.dataset.orderRow);
      return;
    }
    const button = row.querySelector('[data-order-id]');
    openOrder(row.dataset.orderRow, button);
  });
  $('ordersBody').addEventListener('change', event => {
    const select = event.target.closest('[data-stage-order]');
    if (select) setStage(select.dataset.stageOrder, select.value);
  });
  $('openCreated')?.addEventListener('click', event => openOrder(created.id, event.currentTarget));
  $('dismissCreated')?.addEventListener('click', () => {
    $('orderCreated')?.remove();
    $('oSearch')?.focus({ preventScroll: true });
  });
  paintOrders(created?.id);
}
function orderRow(order, highlightId) {
  const deadline = orderDeadline(order);
  const ownerName = me.role === 'owner' && order.manager_id ? teamName(order.manager_id) : '';
  const count = orderQuantity(order);
  const designs = orderDesignQuantity(order);
  const id = esc(order.id);
  const contactUrl = orderConversationHref(order.buyer_link);
  return `<tr class="order-record${order.id === highlightId ? ' order-record-new' : ''}" data-order-row="${id}">
    <td class="order-number"><button type="button" id="order-${id}" data-order-id="${id}" class="order-number-button" aria-label="Открыть заказ ${orderNo(order)}">${orderNo(order)}</button>${orderCreatedBadge(order)}</td>
    <td class="order-person"><div class="order-person-name"><strong>${esc(order.buyer_name || 'Клиент не указан')}</strong>
      ${contactUrl ? `<a href="${esc(contactUrl)}" class="order-contact-link" target="_blank" rel="noopener noreferrer" aria-label="Переписка с клиентом" title="Переписка с клиентом">${lineIcon(ICON.external)}</a>` : ''}
      </div>${order.delivery_city ? `<small>${esc(order.delivery_city)}</small>` : ''}${ownerName && ownerName !== '—' ? `<small>${esc(ownerName)}</small>` : ''}</td>
    <td class="order-item"><span>${esc(orderTitle(order))}</span><small>${count} шт.${designs ? ' · Дизайн ' + designs : ''}</small></td>
    <td class="order-due${deadline.tone ? ' order-due-' + deadline.tone : ''}"><span>${esc(deadline.date)}</span>${deadline.label ? `<small>${esc(deadline.label)}</small>` : ''}</td>
    <td class="order-amount">${money(orderSum(order))}</td>
    <td class="order-status"><div class="order-status-control" style="--stage-color:${SC[order.stage] || 'var(--muted)'}">
      <span class="order-status-dot" aria-hidden="true"></span>
      <span class="order-status-mobile" aria-hidden="true">${esc(stageName(order.stage))}</span>
      <select data-stage-order="${id}" aria-label="Статус заказа ${orderNo(order)}">
        ${ALL_STAGES.map(([key, label]) => `<option value="${key}"${order.stage === key ? ' selected' : ''}>${label}</option>`).join('')}
      </select>
    </div></td>
    <td class="order-delete"><div class="order-file-actions"><button type="button" class="order-icon-button order-layout-button" data-order-layouts aria-label="Макеты заказа ${orderNo(order)}" title="Загрузить или скачать макеты">${lineIcon(ICON.docs)}</button>${me.role === 'owner' ? `<button type="button" class="order-icon-button order-delete-button" data-delete-order aria-label="Удалить заказ ${orderNo(order)}" title="Удалить заказ">${lineIcon(ICON.erase)}</button>` : ''}</div></td>
  </tr>`;
}
function paintOrders(highlightId) {
  const body = $('ordersBody');
  if (!body) return;
  const activeStage = document.activeElement?.dataset.stageOrder;
  const rows = visibleOrders();
  document.querySelectorAll('[data-order-scope]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.orderScope === orderScope));
  });
  $('ordersMatchCount').textContent = `${rows.length} ${{one:'заказ',few:'заказа',many:'заказов'}[pluralRu.select(rows.length)] || 'заказов'}`;
  $('ordersResults').hidden = !rows.length;
  const empty = $('ordersEmpty');
  empty.hidden = Boolean(rows.length);
  if (!rows.length) {
    const title = orderCache.length ? 'Заказов по этим фильтрам нет' : 'Заказов пока нет';
    empty.innerHTML = `${lineIcon(ICON.orders)}<p>${title}</p>${orderCache.length ? '<button type="button" class="ghost" id="resetOrderFilters">Сбросить фильтры</button>' : ''}`;
    $('resetOrderFilters')?.addEventListener('click', () => {
      orderScope = 'all'; orderQ = ''; orderStage = '';
      $('oSearch').value = ''; $('oStage').value = '';
      paintOrders();
      $('oSearch').focus();
    });
  }
  body.innerHTML = rows.map(o => orderRow(o, highlightId)).join('');
  syncOliveSelects();
  if (activeStage) [...body.querySelectorAll('[data-stage-order]')].find(el => el.dataset.stageOrder === activeStage)?.focus({ preventScroll: true });
}


const LAYOUT_BUCKET = 'order-layouts';
const LAYOUT_LIMIT = 25 * 1024 * 1024;
// Reversible ASCII key; original name restored for downloads.
function layoutEncodeName(name) {
  return encodeURIComponent(name).replace(/_/g,'%5F').replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16)).replace(/%/g,'_');
}
function layoutDecodeName(key) {
  try {
    return decodeURIComponent(key.slice(key.indexOf('_')+1).replace(/_/g,'%')).replace(/[\\/\x00-\x1f]/g,'_') || 'Макет';
  } catch {return key;}
}
function layoutPath(id, name) {return encodeURIComponent(id)+'/'+encodeURIComponent(name);}
async function layoutRequest(path, opts = {}, retried = false) {
  if (!session || !me) throw new Error('Войдите в CRM');
  const r = await fetch(SB+'/storage/v1'+path,{...opts,headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,...(opts.headers||{})}});
  if (r.status===401 && !retried && await refresh()) return layoutRequest(path,opts,true);
  if (!r.ok) {
    let details={};try{details=await r.json();}catch{}
    throw new Error(details.message||details.error||('HTTP '+r.status));
  }
  return r;
}
async function listOrderLayouts(id) {
  const files=[];
  for(let offset=0;;offset+=100){
    const r=await layoutRequest('/object/list/'+LAYOUT_BUCKET,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:id,limit:100,offset,sortBy:{column:'created_at',order:'desc'}})});
    const page=await r.json();
    if(!Array.isArray(page))throw new Error('Не удалось получить список макетов');
    files.push(...page.filter(x=>x.id&&x.name));
    if(page.length<100)return files;
  }
}
function canCopyLayoutImage(file) {
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(layoutDecodeName(file.name));
}
async function layoutImagePng(id,file) {
  const r=await layoutRequest('/object/authenticated/'+LAYOUT_BUCKET+'/'+layoutPath(id,file.name));
  const blob=await r.blob();
  // Preserve the original PNG bytes when possible.
  const signature=new Uint8Array(await blob.slice(0,8).arrayBuffer());
  if(signature.length===8 && [137,80,78,71,13,10,26,10].every((v,i)=>signature[i]===v))
    return new Blob([blob],{type:'image/png'});
  const src=URL.createObjectURL(blob);
  try {
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Не удалось прочитать изображение'));img.src=src;});
    const canvas=document.createElement('canvas');
    canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('Не удалось подготовить изображение');
    ctx.drawImage(img,0,0);
    return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Не удалось подготовить PNG')),'image/png'));
  } finally {URL.revokeObjectURL(src);}
}
function copyOrderLayoutImage(png) {
  if(!window.isSecureContext || !navigator.clipboard?.write || typeof ClipboardItem==='undefined')
    throw new Error('Браузер не поддерживает автоматическое копирование изображений');
  return navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
}
function layoutPanel(){
  return `<div class="order-layout-panel">
    <div class="layout-actions">
      <button type="button" id="layoutUpload">${lineIcon(ICON.upload)} Загрузить дизайн</button>
      <input id="layoutFiles" type="file" multiple hidden style="display:none!important" aria-label="Файлы дизайна">
      <small>До 25 МБ на файл</small>
    </div>
    <p id="layoutHint" role="status" hidden></p><p id="layoutMessage" role="status" aria-live="polite"></p><div id="layoutList" class="order-layout-list"></div><div id="layoutCopyPreview" hidden style="display:none;border:1px solid var(--line,#ddd);border-radius:10px;padding:12px;gap:8px;"><img id="layoutCopyImage" alt="Макет для копирования" style="display:block;max-width:100%;max-height:210px;object-fit:contain;margin:auto;user-select:auto;-webkit-user-select:auto"><p class="muted">Если вставка не работает: правой кнопкой по картинке → «Копировать изображение».</p><button type="button" class="ghost" id="layoutCopyRetry">Скопировать ещё раз</button></div></div>`;
}

async function openOrderLayouts(id,opener) {
  const order=orderCache.find(o=>o.id===id);
  if(!order){toast('Заказ не найден',true);return;}
  const modal=openModal(`<div class="order-layout-dialog"><div class="order-layout-heading"><h3>Макеты · ${esc(orderNo(order))}</h3><button type="button" class="order-icon-button" id="layoutClose" aria-label="Закрыть">${lineIcon(ICON.close)}</button></div><p class="muted">${esc(order.buyer_name||'')} · Оригиналы без сжатия</p>${layoutPanel()}</div>`,{opener});
  if(!modal)return;
  bindOrderLayouts(id,modal,opener);
}
function bindOrderLayouts(id,modal,opener){
  let busy=false,files=[],copyBlob=null,copyUrl=null;
  const active=()=>$('modalBg')===modal;
  const message=(value,bad=false)=>{if(active()){$('layoutMessage').textContent=value;$('layoutMessage').style.color=bad?'var(--bad)':'';}};
  const before=modal.beforeClose,after=modal.afterClose;
  const stage=modal.querySelector('#mStage');
  let listed=false;
  function hint(){
    if(!stage||!active())return;
    const required=listed && stage.value!==modal.order.stage && LAYOUT_REQUIRED_STAGES.has(stage.value) && !files.some(f=>Number(f.metadata?.size)>0);
    $('layoutHint').hidden=!required;
    $('layoutHint').textContent=required?'Для этапа «'+stageName(stage.value)+'» загрузите макет, затем нажмите «Сохранить».':'';
  }
  stage?.addEventListener('change',()=>{hint();$('mOrderError').hidden=true;});
  let locked=[],version=0;
  const setBusy=value=>{
    busy=value;
    if(!active())return;
    if(value){
      modal.dataset.layoutBusy='1';
      locked=[...modal.querySelectorAll('.order-layout-panel button,.order-layout-panel input,#mOrderSave,#mOrderDelete,#mPreviousOrder,#mNextOrder')].filter(el=>!el.disabled);
      locked.forEach(el=>el.disabled=true);
    }else{
      delete modal.dataset.layoutBusy;
      locked.forEach(el=>el.disabled=false);
      locked=[];
    }
  };
  modal.beforeClose=()=>!busy&&(!before||before());
  modal.afterClose=()=>{after?.();if(copyUrl)URL.revokeObjectURL(copyUrl);copyBlob=null;if(opener?.isConnected)opener.focus({preventScroll:true});};
  if($('layoutClose'))$('layoutClose').onclick=()=>closeModal();
  function clearCopyPreview(){
    if(copyUrl)URL.revokeObjectURL(copyUrl);
    copyBlob=null;copyUrl=null;
    if(active()){
      $('layoutCopyImage').removeAttribute('src');
      $('layoutCopyPreview').hidden=true;$('layoutCopyPreview').style.display='none';
    }
  }
  function showCopyPreview(png){
    if(!active())return;
    clearCopyPreview();
    copyBlob=png;copyUrl=URL.createObjectURL(png);
    $('layoutCopyImage').src=copyUrl;
    $('layoutCopyPreview').hidden=false;$('layoutCopyPreview').style.display='grid';
  }
  $('layoutCopyRetry').onclick=async()=>{
    if(busy||!copyBlob)return;
    try{
      // Direct click with a ready Blob, no network delay before clipboard.write.
      const writing=copyOrderLayoutImage(copyBlob);
      setBusy(true);await writing;message('Изображение скопировано. Вставьте через Cmd+V или Ctrl+V.');
    }catch(e){message('Браузер не разрешил копирование: '+(e.message||e.name||'').trim()+'. Используйте правую кнопку на изображении.',true);}
    finally{setBusy(false);}
  };
  async function reload(){
    const seq=++version;
    let result;
    try{result=await listOrderLayouts(id);}
    catch(e){
      if(!active()||seq!==version)return;
      $('layoutList').innerHTML='<button type="button" class="ghost">Повторить загрузку списка</button>';
      $('layoutList').firstChild.onclick=()=>{if(!busy)reload().catch(()=>{});};
      throw e;
    }
    if(!active()||seq!==version)return;
    files=result;listed=true;hint();
    $('layoutList').innerHTML=files.length?files.map((f,i)=>`<div class="order-layout-file"><div><strong>${esc(layoutDecodeName(f.name))}</strong><small>${f.metadata?.size!=null?esc((Number(f.metadata.size)/1024/1024).toFixed(2)+' МБ'):''}</small></div>${canCopyLayoutImage(f)?`<button type="button" class="order-icon-button" data-layout-copy="${i}" title="Скопировать изображение" aria-label="Скопировать изображение">${lineIcon(ICON.copy)}</button>`:''}<button type="button" class="order-icon-button" data-layout-download="${i}" title="Скачать оригинал" aria-label="Скачать макет">${lineIcon(ICON.download)}</button>${me.role==='owner'?`<button type="button" class="order-icon-button order-delete-button" data-layout-delete="${i}" title="Удалить макет" aria-label="Удалить макет">${lineIcon(ICON.erase)}</button>`:''}</div>`).join(''):'';
  }
  $('layoutUpload').onclick=()=>$('layoutFiles').click();
  $('layoutFiles').onchange=async()=>{
    const selected=[...$('layoutFiles').files];
    $('layoutFiles').value='';
    if(busy||!selected.length||modal.dataset.saving)return;
    if(selected.some(f=>!f.size||f.size>LAYOUT_LIMIT||layoutEncodeName(f.name).length>850)){message('Файл пустой, больше 25 МБ или слишком длинное имя',true);return;}
    setBusy(true);let uploaded=0;
    try{
      for(const f of selected){
        message('Загрузка '+(uploaded+1)+' из '+selected.length+'…');
        const key=crypto.randomUUID()+'_'+layoutEncodeName(f.name);
        await layoutRequest('/object/'+LAYOUT_BUCKET+'/'+layoutPath(id,key),{method:'POST',headers:{'Content-Type':f.type||'application/octet-stream','x-upsert':'false'},body:f});
        uploaded++;
      }
      if(!active())return;
      await reload();message('Сохранено в заказе: '+uploaded);
      if(active()&&$('mOrderError'))$('mOrderError').hidden=true;
    }catch(e){
      message('Загружено: '+uploaded+'. '+e.message,true);
      if(uploaded && uploaded<selected.length && active()){try{await reload();}catch{}}
    }finally{setBusy(false);}
  };
  $('layoutList').onclick=async event=>{
    const copy=event.target.closest('[data-layout-copy]'),download=event.target.closest('[data-layout-download]'),remove=event.target.closest('[data-layout-delete]');
    if(busy||(!copy&&!download&&!remove))return;
    const f=files[Number(copy?copy.dataset.layoutCopy:download?download.dataset.layoutDownload:remove.dataset.layoutDelete)];
    if(!f)return;
    if(remove&&(me.role!=='owner'||!confirm('Удалить макет «'+layoutDecodeName(f.name)+'»?')))return;
    setBusy(true);
    try{
      if(copy){
        clearCopyPreview();
        message('Подготовка изображения…');
        // Launch download and write in the original click. If the browser
        // rejects Promise-based ClipboardItem, keep a real Blob for retry.
        const png=Promise.resolve().then(()=>layoutImagePng(id,f));
        let clipboardError=null;
        try{await copyOrderLayoutImage(png);}catch(e){clipboardError=e;}
        const ready=await png;
        showCopyPreview(ready);
        if(clipboardError)message('Автокопирование недоступно: '+(clipboardError.message||clipboardError.name||'').trim()+'. Нажмите «Скопировать ещё раз» или используйте правую кнопку на изображении.',true);
        else message('Изображение скопировано. Вставьте через Cmd+V или Ctrl+V.');
      }else if(download){
        message('Скачивание…');
        const r=await layoutRequest('/object/authenticated/'+LAYOUT_BUCKET+'/'+layoutPath(id,f.name));
        const blob=await r.blob(),url=URL.createObjectURL(blob);
        const a=document.createElement('a');a.href=url;a.download=layoutDecodeName(f.name);document.body.appendChild(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);message('Файл скачивается');
      }else{
        clearCopyPreview();
        await layoutRequest('/object/'+LAYOUT_BUCKET+'/'+layoutPath(id,f.name),{method:'DELETE'});
        await reload();message('Макет удалён');
      }
    }catch(e){message(e.message,true);}finally{setBusy(false);}
  };
  reload().catch(()=>{});
}

async function removeRow(table, id) {
  if (!confirm('Удалить запись?')) return;
  try { await del(table, id); toast('Удалено'); rerender(); } catch (err) { toast(err.message, true); }
}

// ---------- контакты ----------
async function clients() {
  contactCache = await q('contacts', 'select=*,companies(name)&order=created_at.desc');
  $('main').innerHTML = `<div class="ph"><div><h2>Клиенты</h2></div></div>
    <details class="card compact-form"><summary>Добавить клиента</summary>
      <div class="form">
        <label>Имя<input id="kName"></label><label>Телефон<input id="kPhone"></label>
        <label>Почта<input id="kEmail"></label><label>Ссылка<input id="kLink" placeholder="t.me/…"></label>
        <label>Сегмент<select id="kSeg">${SEG.map(s => `<option>${s}</option>`).join('')}</select></label>
        <label>Компания<input id="kCompany" placeholder="для B2B"></label>
      </div>
      <div class="row-end"><span id="kMsg" class="muted"></span><button onclick="saveContact()">${lineIcon(ICON.check)}<span>Сохранить</span></button></div></details>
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
      <td>${linkHref(c.link) ? `<a href="${esc(linkHref(c.link))}" target="_blank" rel="noopener noreferrer">${esc(c.link)}</a>` : esc(c.link||'')}</td>
      <td><button type="button" class="danger x" aria-label="Удалить контакт" title="Удалить контакт" onclick="removeRow('contacts','${c.id}')">${lineIcon(ICON.erase)}</button></td></tr>`).join('')
    || '<tr><td colspan="6" class="empty">Ничего не найдено</td></tr>';
}
async function openContact(id) {
  const c = contactCache.find(x => x.id === id);
  if (!c) return;
  const linked = await q('orders', 'select=*&contact_id=eq.' + id + '&order=order_no.desc');
  openModal(`
    <div class="ch"><b style="font-size:17px">${esc(c.name)}</b><button class="ghost sm" onclick="closeModal()">${lineIcon(ICON.close)}<span>Закрыть</span></button></div>
    <div class="form">
      <label class="copy-field">Имя<span class="copy-row"><input id="cName" value="${esc(c.name)}"><button type="button" class="copy-btn" aria-label="Скопировать покупателя" title="Скопировать" onclick="copyField('cName')">${lineIcon(ICON.copy)}</button></span></label>
      <label>Компания<input id="cCompany" value="${esc(c.companies && c.companies.name || '')}" placeholder="для B2B"></label>
      <label>Сегмент<select id="cSegM">${SEG.map(s => `<option${s === c.segment ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
      <label class="copy-field">Телефон<span class="copy-row"><input id="cPhone" value="${esc(c.phone || '')}"><button type="button" class="copy-btn" aria-label="Скопировать телефон" title="Скопировать" onclick="copyField('cPhone')">${lineIcon(ICON.copy)}</button></span></label>
      <label>Почта<input id="cEmail" value="${esc(c.email || '')}"></label>
      <label class="copy-field" style="grid-column:1/-1">Ссылка<span class="copy-row"><input id="cLinkM" value="${esc(c.link || '')}"><button type="button" class="copy-btn" aria-label="Скопировать ссылку" title="Скопировать" onclick="copyField('cLinkM', true)">${lineIcon(ICON.copy)}</button></span></label>
      <a id="openContactProfile" class="order-buyer-open" target="_blank" rel="noopener noreferrer" hidden>${lineIcon(ICON.external)}<span>Открыть переписку</span></a>
    </div>
    <h3 style="margin:18px 0 8px">Заказы клиента (${linked.length})</h3>
    <div class="tbl-wrap"><table>${linked.map(o => `<tr style="cursor:pointer" onclick="closeModal();openOrder('${o.id}')"><td><span class="pill brand">${orderNo(o)}</span></td><td>${esc(orderTitle(o))} × ${orderQuantity(o)}</td><td><b>${money(orderSum(o))}</b></td><td>${stageBadge(o.stage)}</td></tr>`).join('') || '<tr><td class="muted">Заказов пока нет</td></tr>'}</table></div>
    <div class="row-end"><button onclick="saveContactCard('${c.id}')">${lineIcon(ICON.check)}<span>Сохранить</span></button></div>`);
  const field = $('cLinkM');
  const link = $('openContactProfile');
  const syncProfileLink = () => {
    const href = orderConversationHref(field.value);
    link.hidden = !href;
    if (href) link.href = href;
    else link.removeAttribute('href');
  };
  field.addEventListener('input', syncProfileLink);
  syncProfileLink();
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
    <div class="ch"><b style="font-size:16px">Задача</b><button class="ghost sm" onclick="closeModal()">${lineIcon(ICON.close)}<span>Закрыть</span></button></div>
    <div class="form">
      <div style="font-size:15px;font-weight:600;line-height:1.35;white-space:pre-wrap;word-break:break-word">${esc(t.title)}</div>
      <label class="row-end" style="justify-content:flex-start;gap:8px"><input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask('${t.id}',this.checked);closeModal()"> Выполнена</label>
      <label>Исполнитель
        <select onchange="reassign('${t.id}',this.value)">${teamCache.map(x => `<option value="${x.user_id}"${x.user_id === t.assignee_id ? ' selected' : ''}>${esc(x.full_name)}</option>`).join('')}</select>
      </label>
      <div class="muted" style="font-size:13px">Поставил: ${esc(teamName(t.author_id))}</div>
      <div class="${late ? 'overdue' : 'muted'}" style="font-size:13px">Срок: ${t.due_at ? fmtDT(t.due_at) : '—'}</div>
      <div class="row-end"><button class="danger" onclick="closeModal();removeRow('tasks','${t.id}')">${lineIcon(ICON.erase)}<span>Удалить задачу</span></button></div>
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
      <div class="row-end"><span id="tMsg" class="muted"></span><button onclick="saveTask()">${lineIcon(ICON.plus)}<span>Поставить задачу</span></button></div></div>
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
            <td><input type="checkbox" aria-label="Выполнена: ${esc(t.title)}" ${t.done ? 'checked' : ''} onchange="toggleTask('${t.id}',this.checked)"></td>
            <td><span class="ttl2">${esc(t.title)}</span></td>
            <td><select class="inline" aria-label="Исполнитель: ${esc(t.title)}" onchange="reassign('${t.id}',this.value)">${teamCache.map(x => `<option value="${x.user_id}"${x.user_id === t.assignee_id ? ' selected' : ''}>${esc(x.full_name)}</option>`).join('')}</select></td>
            <td class="muted">${esc(teamName(t.author_id))}</td>
            <td class="${late ? 'overdue' : ''}">${t.due_at ? fmtDT(t.due_at) : '—'}</td>
            <td><button type="button" class="danger x" aria-label="Удалить задачу" title="Удалить задачу" onclick="removeRow('tasks','${t.id}')">${lineIcon(ICON.erase)}</button></td></tr>`;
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

/* Product quantity tiers and optional source-specific commission. */
function tierRow(t={}){
  return `<div class="tier-row"><label>От, шт.<input class="tier-min" type="number" min="1" max="2147483647" step="1" inputmode="numeric" value="${esc(t.min??'')}"></label><label>До, шт.<output class="tier-max">—</output></label><label>Цена, ₽<input class="tier-value" type="number" min="0.01" max="1000000000" step="0.01" inputmode="decimal" value="${esc(t.price??'')}"></label><button type="button" class="ghost tier-remove" aria-label="Удалить диапазон">${lineIcon(ICON.erase)}</button></div>`;
}
function tierFields(id,p){
  const tiers=Array.isArray(p.price_tiers)?p.price_tiers:[];
  return `<div class="tier-settings"><label>Тип цены<select id="tierMode_${id}"><option value="fixed"${tiers.length?'':' selected'}>Фиксированная</option><option value="tiers"${tiers.length?' selected':''}>По тиражу</option></select></label>
    <div id="tierPanel_${id}" class="tier-panel"${tiers.length?'':' hidden'}><p class="muted">Укажите нижнюю границу каждого диапазона. Верхняя рассчитывается автоматически.</p><div class="tier-rows">${tiers.map(tierRow).join('')}</div><button type="button" class="ghost tier-add">${lineIcon(ICON.plus)}<span>Добавить диапазон</span></button></div></div>`;
}
function sourceFeeFields(id,p){
  const enabled=p.manager_inbound_percent!=null&&p.manager_found_percent!=null;
  return `<div class="tier-settings source-settings"><label class="source-toggle"><input id="sourceMode_${id}" type="checkbox"${enabled?' checked':''}> Ставка по источнику клиента</label><div class="source-rates" id="sourcePanel_${id}"${enabled?'':' hidden'}><label>Входящий / старый, %<input id="inbound_${id}" type="number" min="0" max="100" step="0.01" value="${esc(p.manager_inbound_percent??5)}"></label><label>Найденный, %<input id="found_${id}" type="number" min="0" max="100" step="0.01" value="${esc(p.manager_found_percent??10)}"></label><small class="muted">Процент применяется к сумме позиции.</small></div></div>`;
}
function bindTierFields(id){
  const mode=$('tierMode_'+id),panel=$('tierPanel_'+id),base=$('ps_'+id),rows=panel.querySelector('.tier-rows');
  const source=$('sourceMode_'+id),sourcePanel=$('sourcePanel_'+id);
  const refresh=()=>{
    const use=mode.value==='tiers';panel.hidden=!use;base.readOnly=use;
    if(use&&!rows.children.length)rows.insertAdjacentHTML('beforeend',tierRow({min:1,price:base.value||''}));
    const sorted=[...rows.children].sort((a,b)=>num(a.querySelector('.tier-min').value)-num(b.querySelector('.tier-min').value));
    sorted.forEach((row,i)=>{const n=sorted[i+1];row.querySelector('.tier-max').textContent=n&&num(n.querySelector('.tier-min').value)>0?String(num(n.querySelector('.tier-min').value)-1):'∞';});
    if(use&&sorted.length)base.value=sorted[0].querySelector('.tier-value').value;
    sourcePanel.hidden=!source.checked;
    for(const key of ['pt_','pv_'])$(key+id).closest('label').hidden=source.checked;
    $('pt_'+id).disabled=source.checked;$('pv_'+id).disabled=source.checked;
    panel.querySelector('.tier-add').disabled=rows.children.length>=100;
  };
  mode.addEventListener('change',refresh);source.addEventListener('change',refresh);
  panel.addEventListener('input',refresh);
  panel.addEventListener('click',e=>{
    const remove=e.target.closest('.tier-remove'),add=e.target.closest('.tier-add');
    if(remove){remove.closest('.tier-row').remove();refresh();}
    else if(add&&rows.children.length<100){const next=Math.max(0,...[...rows.querySelectorAll('.tier-min')].map(x=>num(x.value)))+1;rows.insertAdjacentHTML('beforeend',tierRow({min:next}));refresh();rows.lastElementChild.querySelector('.tier-min').focus();}
  });refresh();
}
function readTierFields(id){
  const mode=$('tierMode_'+id);if(!mode)return {};
  const use=mode.value==='tiers';
  const rows=[...$('tierPanel_'+id).querySelectorAll('.tier-row')];
  const tiers=use?rows.map(r=>({min:r.querySelector('.tier-min').valueAsNumber,price:r.querySelector('.tier-value').valueAsNumber})).sort((a,b)=>a.min-b.min):[];
  if(use&&(!tiers.length||tiers[0].min!==1||tiers.some((t,i)=>!Number.isInteger(t.min)||t.min<1||t.min>2147483647||!Number.isFinite(t.price)||t.price<=0||t.price>1000000000||Math.abs(t.price*100-Math.round(t.price*100))>0.00001||(i>0&&tiers[i-1].min===t.min)))){
    toast('Сетка цен: первый тираж 1, границы уникальны, цены положительны.',true);return null;
  }
  const enabled=$('handling_'+id).checked&&$('sourceMode_'+id).checked;
  const inbound=$('inbound_'+id).valueAsNumber,found=$('found_'+id).valueAsNumber;
  if(enabled&&(!Number.isFinite(inbound)||!Number.isFinite(found)||inbound<0||inbound>100||found<0||found>100)){toast('Укажите оба процента от 0 до 100.',true);return null;}
  return {price_tiers:tiers,manager_inbound_percent:enabled?inbound:null,manager_found_percent:enabled?found:null,...(use?{sale_price:tiers[0].price}:{})};
}
async function setProductActive(pid,active){
  if(me?.role!=='owner')return;
  if(!confirm(active?'Вернуть товар в каталог?':'Убрать товар из выбора в новых заказах? Старые заказы сохранятся.'))return;
  try{const rows=await upd('products',pid,{active});if(rows?.[0]?.id!==pid)throw Error('Изменение не подтверждено');toast(active?'Товар возвращён':'Товар в архиве');rerender();}catch(e){toast(e.message,true);}
}

function websiteCatalogField(id,p,available) {
  if(!available)return '';
  return `<label>Показывать на сайте<select id="websiteSection_${id}">
    <option value=""${!p.website_section?' selected':''}>Не показывать</option>
    <option value="business"${p.website_section==='business'?' selected':''}>Для бизнеса</option>
    <option value="pets"${p.website_section==='pets'?' selected':''}>Подарки по фото</option>
  </select><small class="muted">${p.active===false?'Товар в архиве и скрыт с сайта.':'После сохранения название, цена и тиражи обновятся на сайте.'}</small></label>`;
}
function hasHandlingFee(p){
 return (p.manager_inbound_percent!=null&&p.manager_found_percent!=null)||num(p.manager_fee_value)>0;
}
function syncFeeUnit(el){
  el.closest('.product-group').querySelector('[data-fee-unit]').textContent=el.value==='percent'?'Ставка, %':'За штуку, ₽';
}
function productFields(id, p, tierEnabled=false, websiteEnabled=false) {
  return `<div class="product-groups">
    <section class="product-group"><h4>${lineIcon(ICON.products)}<span>Товар и цена</span></h4><div class="form product-grid">
      <label>Название<input id="pn_${id}" value="${esc(p.name)}"></label>
      <label>Цена продажи за шт., ₽<input id="ps_${id}" type="number" min="0.01" step="0.01" inputmode="decimal" value="${esc(p.sale_price ?? '')}"></label>
      ${tierEnabled?tierFields(id,p):''}
      ${websiteCatalogField(id,p,websiteEnabled)}
    </div></section>
    <section class="product-group"><h4>${lineIcon(ICON.calc)}<span>Дизайн</span></h4><div class="form product-grid">
      <label>Цена для клиента<select id="pgm_${id}">
      <option value="separate"${p.design_included ? '' : ' selected'}>Отдельно</option>
      <option value="included"${p.design_included ? ' selected' : ''}>В цене товара</option>
    </select></label>
      <label>Менеджеру за дизайн, ₽<input id="pg_${id}" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(p.design_price ?? '')}" aria-describedby="pg_hint_${id}"><small id="pg_hint_${id}" class="muted">За один дизайн.</small></label>
    </div></section>
    ${productLayoutFields(id,p)}
    <section class="product-group"><h4>${lineIcon(ICON.finance)}<span>Расходы</span></h4><div class="form product-grid product-grid-three">
      <label>За штуку, ₽${nf('pc_' + id, p.unit_cost)}</label>
      <label>Доставка, ₽${nf('pd_' + id, p.delivery_cost)}</label>
      <label>Реклама, %${nf('pa_' + id, p.ad_percent)}</label>
    </div></section>
    <section class="product-group"><h4>${lineIcon(ICON.reports)}<span>Менеджеру за ведение заказа</span></h4>
      <label class="source-toggle handling-enable"><input type="checkbox" id="handling_${id}" aria-controls="handlingFields_${id}" onchange="document.getElementById(this.getAttribute('aria-controls')).hidden=!this.checked" ${hasHandlingFee(p)?'checked':''}>Оплачивать ведение заказа</label>
      <div class="form product-grid handling-fields" id="handlingFields_${id}" ${hasHandlingFee(p)?'':'hidden'}>
      
      <label>Способ расчёта<select onchange="syncFeeUnit(this)" id="pt_${id}"><option value="fixed"${p.manager_fee_type !== 'percent' ? ' selected' : ''}>₽ за шт.</option><option value="percent"${p.manager_fee_type === 'percent' ? ' selected' : ''}>% от сделки</option></select></label>
      <label><span data-fee-unit>${p.manager_fee_type==="percent"?"Ставка, %":"За штуку, ₽"}</span>${nf('pv_' + id, p.manager_fee_value)}</label>
      ${tierEnabled?sourceFeeFields(id,p):''}
    </div></section>
  </div>`;
}
function readProductFields(id) {
  const designPrice = $('pg_' + id);
  const pricing=readTierFields(id);if(pricing===null)return null;
  const handling=$('handling_'+id).checked;
  const bySource=handling&&$('sourceMode_'+id)?.checked;
  const value=num($('pv_'+id).value);
  if(handling&&!bySource&&(!Number.isFinite(value)||value<=0||($('pt_'+id).value==='percent'&&value>100))){
    toast('Укажите ставку больше нуля. Процент не может превышать 100.',true);
    $('pv_'+id).focus();return null;
  }
  if(!handling){
    pricing.manager_inbound_percent=null;
    pricing.manager_found_percent=null;
  }
  const layout=readProductLayoutFields(id);if(layout===null)return null;
  const website=$('websiteSection_'+id);
  if(website?.value && !((pricing.sale_price ?? $('ps_'+id).valueAsNumber)>0)){toast('Для публикации на сайте укажите цену больше нуля.',true);return null;}
  return {
    name: $('pn_' + id).value.trim(),
    sale_price: Number.isNaN($('ps_' + id).valueAsNumber) ? null : $('ps_' + id).valueAsNumber,
    design_included: $('pgm_' + id).value === 'included',
    design_price: Number.isNaN(designPrice.valueAsNumber) ? null : designPrice.valueAsNumber,
    unit_cost: num($('pc_' + id).value),
    delivery_cost: num($('pd_' + id).value),
    ad_percent: num($('pa_' + id).value),
    manager_fee_type: $('pt_' + id).value,
    manager_fee_value: handling?value:0,
    ...pricing,
    ...layout,
    ...(website?{website_section:website.value||null}:{})
  };
}
let expandedProducts = new Set();
function payCaption(p) {
 const fee=p.manager_inbound_percent!=null&&p.manager_found_percent!=null?
   p.manager_inbound_percent+'% / '+p.manager_found_percent+'%':p.manager_fee_type==='percent'?num(p.manager_fee_value)+'%':money(p.manager_fee_value)+'/шт.';
 return [hasHandlingFee(p)?'Ведение · '+fee:'Без оплаты ведения',p.design_price!=null?'Дизайн · '+money(p.design_price):'',p.layout_pay_rate!=null?'Раскладка · '+money(p.layout_pay_rate):''].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('');
}
function productCard(p, costs, tierEnabled=false, websiteEnabled=false) {
  const list = costs.filter(c => c.product_id === p.id);
  const one = calcOrder(p, 1, 0, costs).cost;
  return `<details class="card product-saved-card" data-product-id="${esc(p.id)}"${expandedProducts.has(p.id)?' open':''}><summary class="product-catalog-summary"><span class="product-catalog-name" id="productTitle_${p.id}">${esc(p.name || 'Без названия')}</span><span class="product-rates">${payCaption(p)}</span><span class="product-catalog-price">${Array.isArray(p.price_tiers)&&p.price_tiers.length?'от '+money(Math.min(...p.price_tiers.map(t=>num(t.price))))+' / шт.':p.sale_price==null?'Не задана':money(p.sale_price)+' / шт.'}</span><svg class="product-catalog-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="product-catalog-body"><div class="product-catalog-tools"><button type="button" class="ghost sm" onclick="renameProduct('${p.id}',this)">${lineIcon(ICON.edit)}<span>Переименовать</span></button></div><p class="muted product-cost-caption">Себестоимость при заказе из 1 шт.: <b>${money(one)}</b></p>
    ${productFields(p.id,p,tierEnabled,websiteEnabled)}
    <div class="row-end"><button class="ghost sm" onclick="setProductActive('${p.id}',${p.active===false})">${lineIcon(ICON.products)}<span>${p.active===false?'Вернуть в каталог':'В архив'}</span></button><button onclick="saveProduct('${p.id}')">${lineIcon(ICON.check)}<span>Сохранить</span></button></div>
    <h3 style="margin:20px 0 8px">Доп. статьи затрат</h3>
    <div class="tbl-wrap"><table>${list.map(c => `<tr><td>${esc(c.name)}</td><td><b>${money(c.amount)}</b></td><td class="muted">${c.per_unit ? 'за штуку' : 'за весь заказ'}</td><td style="text-align:right"><button type="button" class="danger x" aria-label="Удалить статью затрат" title="Удалить статью затрат" onclick="removeRow('product_costs','${c.id}')">${lineIcon(ICON.erase)}</button></td></tr>`).join('') || '<tr><td class="muted">Статей нет</td></tr>'}</table></div>
    <div class="row"><label style="flex:2;min-width:160px">Статья<input id="cn_${p.id}" placeholder="дизайн, упаковка"></label>
      <label>Сумма, ₽${nf('ca_' + p.id, '0')}</label>
      <label>Тип<select id="ct_${p.id}"><option value="1">за штуку</option><option value="0">за весь заказ</option></select></label>
      <button class="sm" onclick="saveCost('${p.id}')">${lineIcon(ICON.plus)}<span>Добавить</span></button></div>
  </div></details>`;
}
async function products() {
  const [prods, costs, fixed] = await Promise.all([
    q('products', 'select=*&order=name'), q('product_costs', 'select=*'), q('fixed_expenses', 'select=*&order=name')
  ]);
  if(route !== 'products') return;
  expandedProducts = new Set(prods.filter(p=>expandedProducts.has(p.id)).map(p=>p.id));
  const tierEnabled=await supportsOrderExtras();if(route!=='products')return;
  const websiteEnabled=prods.length===0 || prods.some(p=>Object.hasOwn(p,'website_section'));
  const activeProds=prods.filter(p=>p.active!==false), archivedProds=prods.filter(p=>p.active===false);
  const fixedTotal = fixed.filter(f => f.active).reduce((s, f) => s + num(f.amount), 0);
  $('main').innerHTML = `<div class="ph"><div><h2>Товары и затраты</h2><p>Цены, тиражи и ставки менеджера</p></div></div>
    <details class="card compact-form"><summary>Постоянные расходы · ${money(fixedTotal)} в месяц</summary>
      <div class="tbl-wrap"><table>${fixed.map(f => `<tr><td>${esc(f.name)}</td><td style="text-align:right">${nf('fx_' + f.id, f.amount, `onchange="saveFixed('${f.id}',this.value)" style="width:150px;display:inline-block"`)} ₽</td><td style="text-align:right"><button type="button" class="danger x" aria-label="Удалить обязательный платёж" title="Удалить обязательный платёж" onclick="removeRow('fixed_expenses','${f.id}')">${lineIcon(ICON.erase)}</button></td></tr>`).join('')}</table></div>
      <div class="row"><label style="flex:2;min-width:160px">Название<input id="fxName" placeholder="например, интернет"></label>
        <label>Сумма, ₽${nf('fxAmt', '0')}</label><button onclick="addFixed()">${lineIcon(ICON.plus)}<span>Добавить</span></button></div></details>
    <details class="card compact-form"><summary>Новый товар</summary>
      ${productFields('new', { name: '', unit_cost: 0, delivery_cost: 0, ad_percent: 0, manager_fee_type: 'fixed', manager_fee_value: 0 },tierEnabled,websiteEnabled)}
      <div class="row-end"><span id="pMsg" class="muted"></span><button onclick="saveNewProduct()">${lineIcon(ICON.plus)}<span>Добавить товар</span></button></div></details>
    <section class="product-catalog-list" aria-label="Сохранённые товары"><div class="product-catalog-heading"><h3>Сохранённые товары</h3><span class="muted">${activeProds.length}</span></div>${activeProds.map(p => productCard(p,costs,tierEnabled,websiteEnabled)).join('') || '<p class="muted">Товаров пока нет.</p>'}</section>
    ${archivedProds.length?`<details class="card catalog-archive"><summary>Архив товаров (${archivedProds.length})</summary><div class="product-catalog-list">${archivedProds.map(p=>productCard(p,costs,tierEnabled,websiteEnabled)).join('')}</div></details>`:''}`;
  if(tierEnabled)for(const id of ['new',...prods.map(p=>p.id)])bindTierFields(id);
  $('main').querySelectorAll('.product-saved-card').forEach(card=>card.addEventListener('toggle',()=>{
    if(!card.isConnected)return;
    if(card.open)expandedProducts.add(card.dataset.productId);else expandedProducts.delete(card.dataset.productId);
  }));
}
async function saveNewProduct() {
  const f = readProductFields('new');
  if (!f)return;
  if (!f.name) { $('pMsg').textContent = 'Введите название'; return; }
  if (!$('ps_new').reportValidity() || !$('pg_new').reportValidity()) return;
  if (f.sale_price == null) { $('pMsg').textContent = 'Укажите цену продажи за штуку'; return; }
  try { await ins('products', f); toast('Товар добавлен'); rerender(); } catch (err) { toast(err.message, true); }
}
function renameProduct(pid, opener) {
  if (me?.role !== 'owner') return;
  const input = $('pn_' + pid), title = $('productTitle_' + pid);
  if (!input || !title) return;
  const before = title.textContent;
  const modal = openModal(`<form id="renameProductForm"><h3 id="renameProductHeading">Переименовать товар</h3>
    <div class="form"><label style="grid-column:1/-1">Новое название<input id="renameProductName" value="${esc(input.value)}" required autocomplete="off"></label></div>
    <p class="muted">Изменится только название в каталоге. Уже оформленные заказы сохранят прежнее название.</p>
    <p id="renameProductError" class="err" role="alert" hidden></p>
    <div class="mf"><button type="button" class="ghost" onclick="closeModal()">Отмена</button><button type="submit">${lineIcon(ICON.check)}<span>Сохранить</span></button></div>
  </form>`);
  if (!modal) return;
  modal.firstElementChild.setAttribute('aria-labelledby','renameProductHeading');
  modal.firstElementChild.setAttribute('aria-modal','true');
  $('app').inert = true;
  modal.afterClose = () => {$('app').inert=false; if(opener?.isConnected)opener.focus({preventScroll:true});};
  const form=$('renameProductForm'),field=$('renameProductName'),error=$('renameProductError'),submit=form.querySelector('button[type=submit]');
  let saving=false;
  modal.beforeClose=()=>!saving;
  field.focus();field.select();
  form.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    const list=[...form.querySelectorAll('input,button')].filter(e=>!e.disabled);
    if(!list.length)return;
    if(event.shiftKey&&document.activeElement===list[0]){event.preventDefault();list.at(-1).focus();}
    else if(!event.shiftKey&&document.activeElement===list.at(-1)){event.preventDefault();list[0].focus();}
  });
  field.addEventListener('input',()=>{field.setCustomValidity('');error.hidden=true;});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(saving)return;
    const name=field.value.trim();
    field.setCustomValidity(name?'':'Введите название товара');
    if(!field.reportValidity())return;
    if(name===before){input.value=name;closeModal();return;}
    saving=true;submit.disabled=true;field.readOnly=true;error.hidden=true;
    submit.querySelector('span').textContent='Сохраняем…';
    try{
      const rows=await upd('products',pid,{name});
      if(rows?.[0]?.id!==pid || rows[0].name!==name)throw new Error('База не подтвердила изменение названия.');
      if(input.isConnected)input.value=rows[0].name;
      if(title.isConnected)title.textContent=rows[0].name;
      closeModal({force:true});toast('Название товара изменено');
    }catch(err){error.textContent=err.message;error.hidden=false;}
    finally{saving=false;submit.disabled=false;field.readOnly=false;submit.querySelector('span').textContent='Сохранить';}
  });
}
async function saveProduct(pid) {
  const f = readProductFields(pid);
  if (!f)return;
  if (!f.name) { toast('Название не может быть пустым', true); return; }
  if (!$('ps_' + pid).reportValidity() || !$('pg_' + pid).reportValidity()) return;
  try { const rows = await upd('products', pid, f); if(rows?.[0]?.id!==pid)throw new Error('База не подтвердила сохранение товара.'); toast('Сохранено'); rerender(); } catch (err) { toast(err.message, true); }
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
  const [rows,orders,products,costs,payrollEco] = await Promise.all([
    q('finances','select=*&order=date.desc'),q('orders','select=*'),q('products','select=*'),
    q('product_costs','select=*'),payrollSafe('olivka_payroll_order_economics',{})
  ]);
  if (route!=='finance') return;
  $('main').innerHTML = `<div class="ph"><div><h2>Финансы</h2><p>Доходы и расходы, которые не связаны с заказами</p></div></div>
    <div class="card"><div class="ch"><h3>Новая запись</h3></div>
      <div class="form">
        <label>Дата<input id="fDate" type="date" value="${today()}"></label>
        <label>Тип<select id="fKind"><option value="income">доход</option><option value="expense">расход</option></select></label>
        <label>Статья<input id="fCat" placeholder="аренда, зарплата, реклама"></label>
        <label>Сумма, ₽${nf('fAmt', '0')}</label>
      </div>
      <div class="row-end"><span id="fMsg" class="muted"></span><button onclick="saveFinance()">${lineIcon(ICON.plus)}<span>Добавить</span></button></div></div>
    <div class="card flush"><div class="tbl-wrap"><table>
      <thead><tr><th>Дата</th><th>Тип</th><th>Статья</th><th>Сумма</th><th></th></tr></thead>
      <tbody>${rows.map(f => `<tr><td>${esc(f.date)}</td><td><span class="pill ${f.kind === 'income' ? 'good' : 'bad'}">${f.kind === 'income' ? 'доход' : 'расход'}</span></td><td>${esc(f.category)}</td><td><b>${money(f.amount)}</b></td><td><button type="button" class="danger x" aria-label="Удалить запись" title="Удалить запись" onclick="removeRow('finances','${f.id}')">${lineIcon(ICON.erase)}</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Записей нет</td></tr>'}</tbody>
    </table></div></div>
    ${salesGraphPanel('financeSalesGraph')}
    ${salesGraphPanel('financeSalesDaily')}`;
  const graphRows=salesGraphRows(orders,products,costs,payrollEco.data);
  mountSalesGraph('financeSalesGraph',graphRows);
  mountSalesGraph('financeSalesDaily',graphRows,'daily');
}
async function saveFinance() {
  if (!$('fCat').value.trim() || !num($('fAmt').value)) { $('fMsg').textContent = 'Заполните статью и сумму'; return; }
  try { await ins('finances', { date: $('fDate').value, kind: $('fKind').value, category: $('fCat').value.trim(), amount: num($('fAmt').value) }); rerender(); }
  catch (err) { toast(err.message, true); }
}


/* Payroll: all balances and authorization are computed by Supabase RPCs. */
let payrollManager = '', payrollPeriod = '';
const payrollPending = new Map();
const payrollKinds = {fixed:'Фиксированная оплата',order:'Вознаграждение за заказ',design:'Оплата дизайна',layout:'Оплата раскладки',payment:'Выплата',adjustment:'Корректировка'};
const payrollRPC = (name, args) => api('/rest/v1/rpc/'+name, {method:'POST',body:JSON.stringify(args)});
async function payrollSafe(name,args) {
  try {return {data:await payrollRPC(name,args),error:null};}
  catch(error){return {data:null,error:error.message||'Ошибка запроса'};}
}
function payrollDate(date=new Date()){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day;
}
const payrollMonthName = value => new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(value.slice(0,7)+'-01T12:00:00Z'));
const payrollSigned = amount => (num(amount)<0?'−':'+')+money(Math.abs(num(amount)));
function payrollHomeCard(response,economics){
  const accounts=response.data?.accounts;
  if(!Array.isArray(accounts)) return '<div class="card payroll-notice"><div><strong>Зарплата менеджеров</strong><p>Баланс пока недоступен. Проверьте подключение миграции зарплаты.</p></div><a class="order-action" href="#payroll">Открыть</a></div>';
  const total=accounts.reduce((v,a)=>v+Math.max(0,num(a.balance)),0);
  const advance=accounts.reduce((v,a)=>v+Math.max(0,-num(a.balance)),0);
  const paid=accounts.reduce((v,a)=>v+num(a.paid),0);
  return `<a href="#payroll" class="payroll-home-card">
    <span class="payroll-home-icon">${lineIcon(ICON.finance)}</span>
    <div class="payroll-home-value"><span>К выплате менеджерам</span><strong>${money(total)}</strong><small>Выплачено всего: ${money(paid)}${advance?' · Аванс сверх начислений: '+money(advance):''}</small></div>
    <span class="payroll-home-link">Начисления и выплаты ${lineIcon(ICON.forward)}</span></a>
    ${economics.error?'<p class="payroll-warning">Не удалось загрузить зафиксированные начисления для расчёта прибыли. Обновите страницу.</p>':''}`;
}
function payrollPeriodOptions(start,current){
  const arr=[];const [y,m]=current.split('-').map(Number);
  for(let i=0;i<240;i++){const d=new Date(Date.UTC(y,m-1-i,1));const k=d.toISOString().slice(0,7);if(k<start)break;arr.push(k);}
  return arr;
}
const payrollMetric = (label,value,hint='') => `<div class="payroll-metric"><span>${esc(label)}</span><strong>${money(value)}</strong>${hint?'<small>'+esc(hint)+'</small>':''}</div>`;
function payrollHistory(operations,filtered){
  return `<div class="card payroll-history"><div class="ch"><h3>${lineIcon(ICON.reports)} История операций</h3><span class="muted">${filtered?'За выбранный месяц':'Последние операции'}</span></div>
    ${operations.length?'<div class="payroll-entries">'+operations.map(o=>`<article class="payroll-entry">
      <span class="payroll-entry-icon ${num(o.amount)<0?'out':'in'}">${lineIcon(num(o.amount)<0?ICON.forward:ICON.back)}</span>
      <div class="payroll-entry-text"><strong>${esc(payrollKinds[o.kind]||o.kind)}${o.order_no?' · № '+esc(o.order_no):''}</strong>
        <small>${esc(o.occurred_on?.split('-').reverse().join('.')||'')} · ${esc(o.period?.slice(0,7)||'')}${o.estimated?' · Проверить тариф':''}</small>
        ${o.note?'<p>'+esc(o.note)+'</p>':''}</div>
      <strong class="payroll-entry-amount ${num(o.amount)<0?'negative':'positive'}">${payrollSigned(o.amount)}</strong></article>`).join('')+'</div>':'<p class="payroll-empty">Операций пока нет.</p>'}
    ${operations.length===200?'<p class="muted">Показано 200 последних операций. Выберите месяц, чтобы уточнить историю.</p>':''}</div>`;
}
async function payroll(){
  const owner=me.role==='owner';
  const base=await payrollSafe('olivka_payroll_overview',{p_history:!owner,p_period:payrollPeriod||null});
  if(route!=='payroll')return;
  const title=owner?'Зарплата менеджеров':'Мой заработок';
  if(!base.data){
    $('main').innerHTML=`<div class="ph"><div><h2>${title}</h2><p>Начисления и выплаты</p></div></div><div class="card"><h3>Раздел пока недоступен</h3><p class="muted">Владелец должен выполнить миграцию в Supabase. Если она уже установлена, обновите страницу.</p><p class="err">${esc(base.error)}</p><button class="ghost" onclick="rerender()">${lineIcon(ICON.refresh)} Повторить</button></div>`;
    return;
  }
  const accounts=base.data.accounts||[];
  if(!accounts.length){
    $('main').innerHTML=`<div class="ph"><div><h2>${title}</h2></div></div><div class="card"><p class="muted">Менеджеры пока не найдены в зарплатном учёте.</p></div>`;return;
  }
  if(!accounts.some(a=>a.manager_id===payrollManager))payrollManager=accounts[0].manager_id;
  const response=owner?await payrollSafe('olivka_payroll_overview',{p_manager:payrollManager,p_period:payrollPeriod||null,p_history:true}):base;
  if(route!=='payroll')return;
  const a=response.data?.accounts?.[0];
  if(!a){$('main').innerHTML='<div class="card"><p class="err">Не удалось загрузить баланс. '+esc(response.error)+'</p><button class="ghost" onclick="rerender()">Повторить</button></div>';return;}
  const current=payrollDate().slice(0,7), period=response.data.period;
  const balance=num(a.balance), months=payrollPeriodOptions(response.data.start_period,current);
  const accountOptions=accounts.map(v=>`<option value="${esc(v.manager_id)}"${v.manager_id===a.manager_id?' selected':''}>${esc(v.name||'Менеджер')}</option>`).join('');
  $('main').innerHTML=`<div class="ph"><div><h2>${title}</h2><p>Общий баланс не обнуляется при смене месяца</p></div><button type="button" class="ghost payroll-refresh" onclick="rerender()" aria-label="Обновить баланс">${lineIcon(ICON.refresh)}<span>Обновить</span></button></div>
    <div class="card payroll-toolbar"><div class="payroll-filter-grid">
      ${owner?'<label>Сотрудник<select id="payrollManager">'+accountOptions+'</select></label>':''}
      <label>Период<select id="payrollPeriod"><option value="">Текущий месяц · вся история</option>${months.map(m=>`<option value="${m}"${m===payrollPeriod?' selected':''}>${esc(payrollMonthName(m))}</option>`).join('')}</select></label>
    </div></div>
    <div class="payroll-balance"><div class="payroll-balance-head"><span>${lineIcon(ICON.finance)} ${balance<0?'Аванс сверх начислений':'Остаток к выплате'}</span><small>${esc(a.name||'Менеджер')}</small></div>
      <strong>${money(Math.abs(balance))}</strong><p>Начисления за всё время минус фактические выплаты, с учётом корректировок.</p>
      <div class="payroll-balance-totals"><div><span>Начислено всего</span><b>${money(a.earned)}</b></div><div><span>Выплачено всего</span><b>${money(a.paid)}</b></div>${num(a.adjustments)?'<div><span>Корректировки</span><b>'+payrollSigned(a.adjustments)+'</b></div>':''}</div>
    </div>
    <div class="payroll-section-head"><h3>${esc(payrollMonthName(period))}</h3><span class="muted">Начисления за период</span></div>
    <div class="payroll-metrics">
      ${payrollMetric('Фиксированная оплата',a.month_fixed,num(a.month_fixed)?'Начислено после отчёта':money(a.fixed_amount)+' после закрытия месяца')}
      ${payrollMetric('За заказы',a.month_orders)}
      ${payrollMetric('За дизайн',a.month_design)}
      ${payrollMetric('За раскладку',a.month_layout)}
      ${payrollMetric('Выплачено за месяц',a.month_paid)}
    </div>
    ${num(a.review_count)?`<div class="payroll-warning">Заказов с восстановленными тарифами: ${a.review_count}. Начисления по старым заказам требуют проверки владельцем.</div>`:''}
    ${owner?`<div class="card payroll-record"><div class="ch"><h3>${lineIcon(ICON.finance)} Внести выплату</h3></div>
      <form id="payrollRecordForm">
        <div class="payroll-filter-grid">
          <label>Операция<select name="kind"><option value="payment">Выплата / аванс</option><option value="adjustment">Корректировка баланса</option></select></label>
          <label>Сумма, ₽<input name="amount" type="number" step="0.01" min="0.01" max="1000000000" inputmode="decimal" placeholder="0" required></label>
          <label>Дата<input name="date" type="date" value="${payrollDate()}" max="${payrollDate()}" required></label>
          <label>Комментарий<input name="note" maxlength="500" placeholder="Например, аванс"></label>
        </div>
        <p id="payrollRecordHint" class="muted">Введите положительную сумму. CRM сама вычтет её из баланса.</p>
        <div class="payroll-record-footer"><div><span>Баланс после операции</span><b id="payrollAfter">${money(balance)}</b></div><button type="submit">${lineIcon(ICON.check)}<span>Записать выплату</span></button></div>
        <p id="payrollRecordError" class="err" role="alert" hidden></p>
      </form></div>`:''}
    ${payrollHistory(response.data.operations||[],Boolean(payrollPeriod))}`;
  $('payrollManager')?.addEventListener('change',e=>{payrollManager=e.target.value;rerender();});
  $('payrollPeriod').addEventListener('change',e=>{payrollPeriod=e.target.value;rerender();});
  if(owner) bindPayrollRecord(a);
}
function bindPayrollRecord(account){
  const form=$('payrollRecordForm'),fields=form.elements,button=form.querySelector('button[type=submit]');
  const msg=$('payrollRecordError'), after=$('payrollAfter'), hint=$('payrollRecordHint');
  const update=()=>{
    const adjustment=fields.kind.value==='adjustment';
    fields.amount.min=adjustment?'-1000000000':'0.01';
    fields.note.required=adjustment;
    fields.amount.setCustomValidity(fields.amount.value!==''&&num(fields.amount.value)===0?'Сумма не должна быть нулевой':'');
    hint.textContent=adjustment?'Положительная сумма увеличивает баланс, отрицательная уменьшает. Укажите причину.':'Введите положительную сумму. CRM сама вычтет её из баланса.';
    after.textContent=money(num(account.balance)+(adjustment?1:-1)*num(fields.amount.value));
    button.querySelector('span').textContent=adjustment?'Записать корректировку':'Записать выплату';
  };
  fields.kind.addEventListener('change',update);fields.amount.addEventListener('input',update);update();
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(button.disabled||!form.reportValidity())return;
    const payload={p_manager:account.manager_id,p_kind:fields.kind.value,p_amount:fields.amount.valueAsNumber,p_date:fields.date.value,p_note:fields.note.value.trim()};
    if(!Number.isFinite(payload.p_amount)||payload.p_amount===0)return;
    const key='olivkaPayroll:'+me.user_id+':'+JSON.stringify(payload);
    let request=payrollPending.get(key);
    try{request=request||sessionStorage.getItem(key);}catch{}
    request=request||crypto.randomUUID();
    payrollPending.set(key,request);try{sessionStorage.setItem(key,request);}catch{}
    button.disabled=true;msg.hidden=true;button.querySelector('span').textContent='Сохраняем…';
    try{
      await payrollRPC('olivka_payroll_record',{...payload,p_request:request});
      payrollPending.delete(key);try{sessionStorage.removeItem(key);}catch{}
      toast('Операция записана');
      if(form.isConnected)rerender();
    }catch(error){msg.textContent='Не удалось подтвердить запись. '+error.message+' Повторите с теми же данными, чтобы исключить дублирование.';msg.hidden=false;}
    finally{button.disabled=false;update();}
  });
}

// ---------- отчёты (владелец) ----------
async function reports() {
  const [orders, products, costs, payrollEco] = await Promise.all([q('orders', 'select=*'), q('products', 'select=*'), q('product_costs', 'select=*'), payrollSafe('olivka_payroll_order_economics',{})]);
  if(route!=='reports')return;
  const byProduct = Object.create(null);
  orders.filter(o => o.stage !== 'cancelled').forEach(o => {
    const counted=new Set();
    const lines=orderLines(o),deliveryIndex=deliveryLineIndex(lines,products);
    lines.forEach((line,index)=>{
      const k=line.product_name||'—';
      const e=orderLineEconomics(line,products,costs,orderLineSnapshot(payrollEco.data?.[o.id],line,index),false,index===deliveryIndex);
      byProduct[k] ||= {n:0,qty:0,amount:0,profit:0};
      if(!counted.has(k)){byProduct[k].n++;counted.add(k);}
      byProduct[k].qty+=num(line.qty);byProduct[k].amount+=e.amount;byProduct[k].profit+=e.profit;
    });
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
    ${salesGraphPanel('reportSalesGraph')}
    <div id="monthlyBox"></div>`;
  mountSalesGraph('reportSalesGraph',salesGraphRows(orders,products,costs,payrollEco.data),'daily');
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
      + '<td><button class="ghost" onclick="event.stopPropagation();exportMonthCsv(\'' + r.period + '\')">' + lineIcon(ICON.download) + '<span>CSV</span></button></td></tr>').join('')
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
    + line('Менеджеру за заказы, дизайн и раскладку', '− ' + money(r.manager_fee))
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
    + '<div class="mf"><button class="ghost" onclick="exportMonthCsv(\'' + period + '\')">' + lineIcon(ICON.download) + '<span>Скачать CSV</span></button></div>');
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

/* Branded select: native value and existing form/event/API logic stay intact. */
const selectViews = new WeakMap();
let openSelectView = null;
let selectViewCounter = 0;
const selectChevron = '<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>';

function selectClose() {
  const view = openSelectView;
  if (!view) return;
  openSelectView = null;
  view.trigger.setAttribute('aria-expanded', 'false');
  view.trigger.removeAttribute('aria-activedescendant');
  view.trigger.removeAttribute('aria-controls');
  view.popup.remove();
  view.popup = null;
}
function selectPosition(view) {
  if (!view.trigger.isConnected || !view.trigger.getClientRects().length) { selectClose(); return; }
  const r = view.trigger.getBoundingClientRect();
  const vv = window.visualViewport;
  const leftEdge = vv?.offsetLeft || 0, topEdge = vv?.offsetTop || 0;
  const width = vv?.width || window.innerWidth, height = vv?.height || window.innerHeight;
  const bottomEdge = topEdge + height, rightEdge = leftEdge + width;
  const below = bottomEdge - r.bottom - 12, above = r.top - topEdge - 12;
  const w = Math.min(Math.max(r.width, 220), width - 16);
  view.popup.style.width = w + 'px';
  const desired = Math.min(320, view.popup.scrollHeight + 2);
  const up = below < desired && above > below;
  const maxHeight = Math.max(44, Math.min(320, up ? above : below));
  view.popup.style.maxHeight = maxHeight + 'px';
  view.popup.style.left = Math.max(leftEdge + 8, Math.min(r.left, rightEdge - w - 8)) + 'px';
  const h = Math.min(view.popup.scrollHeight + 2, maxHeight);
  view.popup.style.top = (up ? Math.max(topEdge + 8, r.top - h - 6) : r.bottom + 6) + 'px';
  view.popup.dataset.direction = up ? 'up' : 'down';
}
function selectSync(view) {
  const {select, trigger, wrap, text, dot} = view;
  const option = select.selectedOptions[0];
  const value = select.value;
  const label = option?.label || option?.textContent || 'Выберите';
  if (text.textContent !== label) { text.textContent = label; trigger.title = label; }
  const accessibleName = view.label + ': ' + label;
  if (trigger.getAttribute('aria-label') !== accessibleName) trigger.setAttribute('aria-label', accessibleName);
  if(trigger.disabled!==select.disabled)trigger.disabled=select.disabled;
  const invalid=select.getAttribute('aria-invalid');
  if(invalid!==null&&trigger.getAttribute('aria-invalid')!==invalid)trigger.setAttribute('aria-invalid',invalid);
  const required = String(select.required);
  if (trigger.getAttribute('aria-required') !== required) trigger.setAttribute('aria-required', required);
  wrap.dataset.empty = String(!value);
  if (view.stage) {
    wrap.style.setProperty('--stage-color', SC[value] || 'var(--muted)');
    dot.hidden = !value;
  }
}
function selectOptions(view) {
  return [...view.select.options].filter(o => !o.hidden && !o.disabled);
}
function selectHighlight(view, i) {
  if (!view.popup) return;
  const options = [...view.popup.querySelectorAll('[role=option]')];
  if (!options.length) return;
  view.index = Math.min(Math.max(0,i), options.length - 1);
  options.forEach((o,j) => o.classList.toggle('is-active',j === view.index));
  const active = options[view.index];
  view.trigger.setAttribute('aria-activedescendant', active.id);
  if (active.offsetTop < view.popup.scrollTop) view.popup.scrollTop = active.offsetTop;
  else if (active.offsetTop + active.offsetHeight > view.popup.scrollTop + view.popup.clientHeight)
    view.popup.scrollTop = active.offsetTop + active.offsetHeight - view.popup.clientHeight;
}
function selectChoose(view, i) {
  const option = view.options[i];
  if (!option || !view.select.isConnected || view.select.disabled) { selectClose(); return; }
  const changed = view.select.selectedIndex !== option.index;
  selectClose();
  view.trigger.focus({preventScroll:true});
  if (!changed) return;
  view.select.selectedIndex = option.index;
  selectSync(view);
  view.select.dispatchEvent(new Event('input',{bubbles:true}));
  view.select.dispatchEvent(new Event('change',{bubbles:true}));
}
function selectOpen(view, atEnd = false) {
  if (view.select.disabled) return;
  calendarClose();selectClose();
  view.options = selectOptions(view);
  if (!view.options.length) return;
  const menu = document.createElement('div');
  menu.className = 'olive-select-menu';
  menu.id = view.id;
  menu.setAttribute('role','listbox');
  menu.setAttribute('aria-label',view.label);
  view.popup = menu;
  view.options.forEach((option,i) => {
    const row = document.createElement('div');
    row.className = 'olive-select-option';
    row.id = view.id + '-' + i;
    row.setAttribute('role','option');
    row.setAttribute('aria-selected',String(option.selected));
    row.dataset.index = String(i);
    if (view.stage && SC[option.value]) {
      const dot = document.createElement('span');
      dot.className = 'olive-stage-dot';
      dot.style.backgroundColor = SC[option.value];
      row.append(dot);
    }
    const label = document.createElement('span');
    label.className = 'olive-option-label';
    label.textContent = option.label;
    row.append(label);
    const check = document.createElement('span');
    check.className = 'olive-option-check';
    check.innerHTML = lineIcon(ICON.check);
    check.setAttribute('aria-hidden','true');
    row.append(check);
    menu.append(row);
  });
  menu.addEventListener('mousedown',e => e.preventDefault());
  menu.addEventListener('click',e => {
    const row = e.target.closest('[role=option]');
    if (row) selectChoose(view, Number(row.dataset.index));
  });
  document.body.append(menu);
  openSelectView = view;
  view.trigger.setAttribute('aria-expanded','true');
  view.trigger.setAttribute('aria-controls',view.id);
  selectPosition(view);
  const selected = view.options.findIndex(o => o.selected);
  selectHighlight(view, selected >= 0 ? selected : atEnd ? view.options.length - 1 : 0);
}
function selectKey(view,e) {
  const open = openSelectView === view;
  if (e.key === 'Tab') { if (open) selectClose(); return; }
  if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); selectClose(); return; }
  if (['Enter',' ','ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
    e.preventDefault(); e.stopPropagation();
    if (!open) { selectOpen(view,e.key==='ArrowUp'||e.key==='End'); return; }
    if (e.key === 'Enter' || e.key === ' ') selectChoose(view,view.index);
    else selectHighlight(view,e.key === 'Home' ? 0 : e.key === 'End' ? view.options.length-1 : view.index + (e.key==='ArrowUp' ? -1 : 1));
  } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (!open) selectOpen(view);
    if (openSelectView !== view) return;
    const now = Date.now();
    view.search = now - (view.lastKey || 0) > 700 ? e.key : (view.search || '') + e.key;
    view.lastKey = now;
    const term = view.search.toLocaleLowerCase('ru');
    const i = view.options.findIndex(o => o.label.trim().toLocaleLowerCase('ru').startsWith(term));
    if (i >= 0) selectHighlight(view,i);
    e.preventDefault(); e.stopPropagation();
  }
}
function enhanceSelect(select) {
  if (select.multiple || select.size > 1) return;
  const previous = selectViews.get(select);
  if (previous) { selectSync(previous); return; }
  const stage = select.matches('[data-board-status], [data-stage-order], #mStage, #oStage');
  const label = select.getAttribute('aria-label') || [...(select.labels?.[0]?.childNodes || [])].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim() || 'Выбор значения';
  const wrap = document.createElement('span');
  wrap.className = 'olive-select' + (stage ? ' olive-stage-select' : '') + (select.matches('.inline') ? ' olive-select-inline' : '');
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'olive-select-trigger';
  trigger.setAttribute('role','combobox');
  trigger.setAttribute('aria-haspopup','listbox');
  trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-label',label);
  const id = 'olive-options-' + (++selectViewCounter);
  if (select.hasAttribute('data-board-status')) trigger.dataset.boardStatus = '';
  if (select.hasAttribute('data-stage-order')) trigger.dataset.stageOrder = select.dataset.stageOrder;
  const dot = document.createElement('span');
  dot.className = 'olive-stage-dot';
  dot.hidden = !stage;
  const text = document.createElement('span');
  text.className = 'olive-select-text';
  const arrow = document.createElement('span');
  arrow.className = 'olive-select-arrow';
  arrow.innerHTML = selectChevron;
  trigger.append(dot,text,arrow);
  const wasFocused = document.activeElement === select;
  select.before(wrap);
  wrap.append(select,trigger);
  select.classList.add('olive-select-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden','true');
  const view = {select,wrap,trigger,dot,text,id,label,stage,popup:null,index:0};
  selectViews.set(select,view);
  selectSync(view);
  select.addEventListener('focus',()=>trigger.focus({preventScroll:true}));
  select.addEventListener('change',()=>selectSync(view));
  select.addEventListener('input',()=>selectSync(view));
  select.addEventListener('invalid',()=>{ if(!select.disabled) { trigger.setAttribute('aria-invalid','true'); trigger.focus({preventScroll:true}); } });
  select.addEventListener('change',()=>{ if(select.validity.valid) trigger.removeAttribute('aria-invalid'); });
  trigger.addEventListener('click',e=>{
    e.preventDefault();e.stopPropagation();
    if(openSelectView===view)selectClose();else selectOpen(view);
  });
  trigger.addEventListener('keydown',e=>selectKey(view,e));
  trigger.addEventListener('dragstart',e=>{e.preventDefault();e.stopPropagation();});
  for(const fieldLabel of select.labels || []) fieldLabel.addEventListener('click',e=>{
    if(wrap.contains(e.target) || e.target.closest?.('button,input,select,textarea,a'))return;
    e.preventDefault(); trigger.focus({preventScroll:true});
  });
  if(wasFocused) trigger.focus({preventScroll:true});
}

/* Calendar button uses the original date input, so validation and saved values stay unchanged. */
const dateViews = new WeakMap();
let datePopup = null;
const calendarIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="6" width="16" height="15" rx="2"/><path d="M8 3v6m8-6v6M4 11h16"/></svg>';
const dateKey = (y,m,d) => String(y).padStart(4,'0')+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
function calendarClose(focus=false){
  if(!datePopup)return;
  const p=datePopup;datePopup=null;
  p.menu.remove();p.button.setAttribute('aria-expanded','false');
  if(focus && p.button.isConnected)p.button.focus({preventScroll:true});
}
function calendarPosition(){
  const p=datePopup;if(!p)return;
  if(!p.button.isConnected||!p.button.getClientRects().length){calendarClose();return;}
  const rect=p.button.getBoundingClientRect(), vv=window.visualViewport;
  const w=vv?.width||innerWidth,h=vv?.height||innerHeight,x=vv?.offsetLeft||0,y=vv?.offsetTop||0;
  const width=Math.min(304,w-16);
  p.menu.style.width=width+'px';
  const below=y+h-rect.bottom-12,above=rect.top-y-12;
  const up=below<p.menu.scrollHeight&&above>below;
  const maxH=Math.max(80,up?above:below);
  p.menu.style.maxHeight=maxH+'px';
  const height=Math.min(p.menu.scrollHeight,maxH);
  p.menu.style.left=Math.max(x+8,Math.min(rect.right-width,x+w-width-8))+'px';
  p.menu.style.top=(up?Math.max(y+8,rect.top-height-6):rect.bottom+6)+'px';
}
function calendarCommit(p,key){
  const field=p.field;
  if(field.disabled||field.readOnly||!field.isConnected)return;
  const value=field.type==='datetime-local'?key+'T'+(p.time||'00:00'):key;
  const before=field.value;
  field.value=value;
  if(!field.validity.valid){field.value=before;return;}
  calendarClose(true);
  if(before!==field.value){field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));}
}
function calendarRender(p){
  const monthTitle=new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric'}).format(new Date(p.year,p.month,1));
  p.menu.replaceChildren();
  const header=document.createElement('div');header.className='olive-calendar-head';
  const nav=(step,icon,label)=>{
    const b=document.createElement('button');b.type='button';b.className='olive-calendar-nav';b.innerHTML=lineIcon(icon);b.setAttribute('aria-label',label);
    b.addEventListener('click',()=>{const d=new Date(p.year,p.month+step,1);p.year=d.getFullYear();p.month=d.getMonth();calendarRender(p);p.menu.querySelector(step<0?'.olive-calendar-prev':'.olive-calendar-next')?.focus();});
    b.classList.add(step<0?'olive-calendar-prev':'olive-calendar-next');return b;
  };
  const title=document.createElement('strong');title.textContent=monthTitle;
  header.append(nav(-1,ICON.previous,'Предыдущий месяц'),title,nav(1,ICON.next,'Следующий месяц'));p.menu.append(header);
  const grid=document.createElement('div');grid.className='olive-calendar-grid';
  for(const name of ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']){const el=document.createElement('span');el.className='olive-calendar-weekday';el.textContent=name;grid.append(el);}
  const offset=(new Date(p.year,p.month,1).getDay()+6)%7;
  const count=new Date(p.year,p.month+1,0).getDate();
  const now=new Date(), nowKey=dateKey(now.getFullYear(),now.getMonth(),now.getDate());
  for(let i=0;i<offset;i++){const blank=document.createElement('span');blank.setAttribute('aria-hidden','true');grid.append(blank);}
  for(let d=1;d<=count;d++){
    const key=dateKey(p.year,p.month,d),b=document.createElement('button');
    b.type='button';b.className='olive-calendar-day';b.textContent=String(d);b.dataset.key=key;
    b.setAttribute('aria-label',new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric'}).format(new Date(p.year,p.month,d)));
    b.setAttribute('aria-pressed',String(key===p.key));if(key===nowKey)b.classList.add('is-today');
    b.disabled=Boolean((p.field.min&&key<p.field.min.slice(0,10))||(p.field.max&&key>p.field.max.slice(0,10)));
    b.addEventListener('click',()=>{p.key=key;if(p.field.type==='date')calendarCommit(p,key);else{grid.querySelectorAll('button').forEach(day=>day.setAttribute('aria-pressed',String(day.dataset.key===key)));}});
    grid.append(b);
  }
  p.menu.append(grid);
  if(p.field.type==='datetime-local'){
    const footer=document.createElement('div');footer.className='olive-calendar-footer';
    const label=document.createElement('label');label.textContent='Время';
    const time=document.createElement('input');time.type='time';time.value=p.time;time.addEventListener('input',()=>{p.time=time.value;});label.append(time);
    const apply=document.createElement('button');apply.type='button';apply.className='olive-calendar-apply';apply.textContent='Готово';apply.addEventListener('click',()=>{if(time.validity.valid&&time.value){calendarCommit(p,p.key);}});
    footer.append(label,apply);p.menu.append(footer);
  }
  calendarPosition();
}
function calendarOpen(field,button){
  if(field.disabled||field.readOnly)return;
  if(datePopup?.field===field){calendarClose(true);return;}
  calendarClose();selectClose();
  const now=new Date(),key=field.value.slice(0,10)||dateKey(now.getFullYear(),now.getMonth(),now.getDate());
  const [year,month]=key.split('-').map(Number);
  const menu=document.createElement('div');menu.className='olive-calendar';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Выбор даты');
  datePopup={field,button,menu,key,year,month:month-1,time:field.value.slice(11,16)||'00:00'};
  document.body.append(menu);button.setAttribute('aria-expanded','true');calendarRender(datePopup);
  (menu.querySelector('[aria-pressed=true]:not(:disabled)')||menu.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
}
function enhanceDate(field){
  if(dateViews.has(field)){const b=dateViews.get(field);b.disabled=field.disabled||field.readOnly;field.parentElement.classList.toggle('is-empty',!field.value);return;}
  const wrap=document.createElement('span');wrap.className='olive-date';
  const button=document.createElement('button');button.type='button';button.className='olive-date-button';
  button.innerHTML=calendarIcon;button.setAttribute('aria-label','Открыть календарь');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
  button.disabled=field.disabled||field.readOnly;
  const placeholder=document.createElement('span');placeholder.className='olive-date-placeholder';placeholder.setAttribute('aria-hidden','true');
  placeholder.textContent=field.type==='datetime-local'?'дд.мм.гггг · чч:мм':'дд.мм.гггг';
  field.before(wrap);wrap.append(field,button,placeholder);field.classList.add('olive-date-input');dateViews.set(field,button);
  const syncEmpty=()=>wrap.classList.toggle('is-empty',!field.value);
  syncEmpty();field.addEventListener('input',syncEmpty);field.addEventListener('change',syncEmpty);
  button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();calendarOpen(field,button);});
}
document.addEventListener('pointerdown',e=>{if(datePopup&&!datePopup.menu.contains(e.target)&&!datePopup.button.contains(e.target))calendarClose();},true);
document.addEventListener('keydown',e=>{if(datePopup&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();calendarClose(true);}},true);
document.addEventListener('focusin',e=>{if(datePopup&&!datePopup.menu.contains(e.target)&&!datePopup.button.contains(e.target))calendarClose();});
window.addEventListener('resize',calendarPosition);
window.addEventListener('scroll',e=>{if(datePopup&&(!(e.target instanceof Node)||!datePopup.menu.contains(e.target)))calendarPosition();},true);
window.visualViewport?.addEventListener('resize',calendarPosition);

function syncWorkspaceHeaders() {
  document.querySelectorAll('#main .card .ch h3').forEach(heading=>{
    if(heading.dataset.oliveIcon)return;
    heading.dataset.oliveIcon='1';
    const name=heading.textContent.toLowerCase();
    const icon=/платеж|платёж|расход|затрат|финанс/.test(name)?ICON.finance:/срок|задач/.test(name)?ICON.tasks:/товар/.test(name)?ICON.products:/контакт|покупател/.test(name)?ICON.clients:/документ/.test(name)?ICON.docs:/импорт/.test(name)?ICON.upload:/экспорт/.test(name)?ICON.download:(ICON[route]||ICON.home);
    heading.insertAdjacentHTML('afterbegin',lineIcon(icon));
  });
}
function syncOliveSelects() {
  if (openSelectView && !openSelectView.trigger.isConnected) selectClose();
  document.querySelectorAll('#main select, #modalBg select').forEach(enhanceSelect);
  document.querySelectorAll('#main input[type=date],#main input[type=datetime-local],#modalBg input[type=date],#modalBg input[type=datetime-local]').forEach(enhanceDate);
  if(datePopup && !datePopup.button.isConnected)calendarClose();
  syncWorkspaceHeaders();
}
let selectSyncQueued = false;
const selectObserver = new MutationObserver(records=>{
  if (!records.some(r => r.type==='childList' || r.target.matches?.('select,option,input[type=date],input[type=datetime-local]'))) return;
  if(selectSyncQueued)return;
  selectSyncQueued=true;
  queueMicrotask(()=>{ selectSyncQueued=false; syncOliveSelects(); });
});
selectObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','selected','hidden','required','aria-invalid']});
document.addEventListener('pointerdown',e=>{
  if(openSelectView && !openSelectView.wrap.contains(e.target) && !openSelectView.popup.contains(e.target))selectClose();
},true);
document.addEventListener('focusin',e=>{
  if(openSelectView && !openSelectView.wrap.contains(e.target) && !openSelectView.popup.contains(e.target))selectClose();
});
window.addEventListener('resize',()=>{if(openSelectView)selectPosition(openSelectView);});
window.addEventListener('scroll',e=>{if(openSelectView && (!(e.target instanceof Node) || !openSelectView.popup.contains(e.target)))selectPosition(openSelectView);},true);
window.visualViewport?.addEventListener('resize',()=>{if(openSelectView)selectPosition(openSelectView);});

// Visual file picker; native selection, validation and upload remain unchanged.
function filePicker(id, accept = '', label = 'Выбрать файл') {
  return `<span class="file-picker">
    <span class="file-picker-name" aria-live="polite">Файл не выбран</span>
    <span class="file-picker-action" aria-hidden="true">${lineIcon(ICON.upload)}<span>Выбрать файл</span></span>
    <input type="file" id="${esc(id)}" ${accept ? `accept="${esc(accept)}"` : ''} aria-label="${esc(label)}" onchange="updateFilePicker(this)">
  </span>`;
}
function updateFilePicker(input) {
  const box = input.closest('.file-picker');
  if (!box) return;
  const name = input.files[0]?.name || '';
  const caption = box.querySelector('.file-picker-name');
  caption.textContent = name || 'Файл не выбран';
  caption.title = name;
  box.classList.toggle('has-file', Boolean(name));
}

async function io() {
  $('main').innerHTML = `<div class="ph"><div><h2>Импорт и экспорт</h2><p>Выгрузка в CSV открывается в Excel</p></div></div>
    <div class="card"><div class="ch"><h3>Экспорт</h3></div><div class="row">
      <button class="ghost" onclick="exportCsv('orders')">${lineIcon(ICON.orders)}<span>Заказы</span></button><button class="ghost" onclick="exportCsv('contacts')">${lineIcon(ICON.clients)}<span>Контакты</span></button><button class="ghost" onclick="exportCsv('finances')">${lineIcon(ICON.finance)}<span>Финансы</span></button></div></div>
    <div class="card"><div class="ch"><h3>Импорт контактов из CSV</h3></div>
      <p class="muted" style="margin:0 0 12px">Столбцы: имя, телефон, почта, ссылка, сегмент (B2C/B2B). Первая строка — заголовки.</p>
      <div class="row">${filePicker('csvFile', '.csv', 'Выбрать CSV для импорта')}<button onclick="importCsv()">${lineIcon(ICON.upload)}<span>Импортировать</span></button><span id="ioMsg" class="muted"></span></div></div>`;
}
function toCsv(rows) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  return [keys.join(';'), ...rows.map(r => keys.map(k => cell(r[k])).join(';'))].join('\n');
}
async function exportCsv(table) {
  const rows = await q(table, 'select=*');
  const exportRows=table==='orders'?rows.map(o=>({...o,extra_items:JSON.stringify(orderExtras(o)),all_products:orderTitle(o),total_quantity:orderQuantity(o),total_amount:orderSum(o)})):rows;
  const blob = new Blob(['\ufeff' + toCsv(exportRows)], { type: 'text/csv;charset=utf-8' });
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
        <tr><td>Собственные начисления и выплаты</td><td><span class="pill good">да</span></td><td><span class="pill good">да</span></td></tr>
        <tr><td>Управление выплатами менеджерам</td><td><span class="pill good">да</span></td><td><span class="pill">нет</span></td></tr>
        <tr><td>Удаление заказов</td><td><span class="pill good">да</span></td><td><span class="pill">нет</span></td></tr>
      </tbody></table></div></div>
    <div class="card flush"><div class="tbl-wrap"><table>
      <thead><tr><th>Имя</th><th>Роль</th><th>ID</th></tr></thead>
      <tbody>${profs.map(p => `<tr><td class="ttl2">${esc(p.full_name)}</td><td><span class="pill ${p.role === 'owner' ? 'brand' : ''}">${p.role === 'owner' ? 'владелец' : 'менеджер'}</span></td><td class="muted">${esc(p.user_id)}</td></tr>`).join('')}</tbody>
    </table></div></div>
    <p class="muted">Права выдаются в базе (RLS), а не только скрыты в интерфейсе. Новых пользователей добавляем вручную через SQL.</p>`;
}

// Keep native scrolling, but remove number-input focus before the browser's
// wheel default action can increment/decrement its value. Delegated so dynamic
// order items, dialogs and catalog tiers are covered too.
function preventNumberWheelChange(event) {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement && active.type === 'number') {
    active.blur();
  }
}
document.addEventListener('wheel', preventNumberWheelChange, {capture:true, passive:true});

// Text-based decimal fields already trim leading zeros. Do the same for
// native numeric fields without modifying decimal fractions or other inputs.
document.addEventListener('input', event => {
  const field = event.target;
  if (!(field instanceof HTMLInputElement) || field.type !== 'number' || event.isComposing) return;
  const old = field.value;
  const next = old.replace(/^(-?)0+(?=[0-9])/, '$1');
  if (next !== old) field.value = next;
}, true);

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
        <label style="grid-column:1/-1">Файл${filePicker('dFile', '', 'Выбрать документ')}</label>
      </div>
      <div class="row-end"><span id="dMsg" class="muted"></span><button onclick="uploadDoc()">${lineIcon(ICON.upload)}<span>Загрузить</span></button></div></div>
    <div class="card flush">
      <div class="tbl-wrap"><table>
        <thead><tr><th>Документ</th><th>Категория</th><th>Загрузил</th><th>Дата</th><th>Размер</th><th></th></tr></thead>
        <tbody>${rows.map(d => `<tr>
          <td><b>${esc(d.title)}</b><div class="muted" style="font-size:12px">${esc(d.file_name)}</div></td>
          <td><span class="pill brand">${esc(d.category)}</span></td>
          <td class="muted">${esc(teamName(d.uploaded_by))}</td>
          <td class="muted">${fmtDT(d.created_at)}</td>
          <td class="muted">${fmtSize(d.file_size)}</td>
          <td style="text-align:right;white-space:nowrap"><button class="ghost sm" onclick="openDoc('${d.id}')">${lineIcon(ICON.external)}<span>Открыть</span></button> ${canDelete(d) ? `<button type="button" class="danger x" aria-label="Удалить документ" title="Удалить документ" onclick="deleteDoc('${d.id}')">${lineIcon(ICON.erase)}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Документов пока нет</td></tr>'}</tbody>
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
