// لوحة المدير: بتطلع بس لصاحب التطبيق، وهو فاتح بحسابه بجوجل.
// السكربت بحسابه بيتأكد من حساب جوجل قبل ما يعطي أي رقم — بلا كلمات سر وبلا أبواب مخفية.
import { h, icon } from '../ui.js';
import { daysBetween, countText } from '../dates.js';
import { logicalToday } from '../prayer.js';
import { STATS_URL, isAdminNow } from '../stats.js';
import { driveTokenSilent, driveSignIn, driveError } from '../drive.js';
import { secTitle } from './components.js';

const APP_NAMES = { tatbiqi: 'تطبيقي', mizaniyati: 'ميزانيتي' };
let data = null, loading = false, err = null, appFilter = 'all';

async function load(ctx, interactive) {
  loading = true; err = null;
  try {
    const token = interactive ? await driveSignIn() : await driveTokenSilent();
    // الرمز بيروح بجسم الطلب (مش بالرابط)، والسكربت بيسأل جوجل لمين هالرمز
    const r = await fetch(STATS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'admin', token }) });
    const j = await r.json();
    if (j.error === 'token') throw new Error('needs-signin');
    if (j.error) throw new Error('هاللوحة لحساب صاحب التطبيق بس');
    data = j;
  } catch (e) {
    const m = String(e?.message || e);
    const known = ['expired', 'denied', 'access_denied', 'popup_closed', 'popup_failed_to_open', 'offline'];
    err = m === 'needs-signin' ? 'signin' : /[؀-ۿ]/.test(m) ? m : known.includes(m) ? driveError(e) : 'ما قدرنا نوصل للجدول. تأكد من النت.';
  }
  loading = false;
  ctx.refresh();
}

// المدينة من الإحداثيات التقريبية (منخزّنها حتى ما نسأل كل مرة)
const geoKey = (u) => `${u.lat},${u.lng}`;
const geoCache = () => { try { return JSON.parse(localStorage.getItem('manz:geo') || '{}'); } catch { return {}; } };
let geoBusy = false;
async function fillCities(users, ctx) {
  if (geoBusy) return;
  const cache = geoCache();
  const todo = [...new Set(users.filter((u) => u.lat !== '' && u.lat != null && !(geoKey(u) in cache)).map(geoKey))];
  if (!todo.length) return;
  geoBusy = true;
  for (const k of todo.slice(0, 8)) {
    const [lat, lng] = k.split(',');
    try {
      const j = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=ar&lat=${lat}&lon=${lng}`)).json();
      const a = j.address || {};
      cache[k] = a.city || a.town || a.state_district || a.state || a.county || '';
    } catch { cache[k] = ''; }
    try { localStorage.setItem('manz:geo', JSON.stringify(cache)); } catch { /* */ }
    await new Promise((r) => setTimeout(r, 1100));
  }
  geoBusy = false;
  ctx.refresh();
}
const cityOf = (u) => (u.lat === '' || u.lat == null ? '' : (geoCache()[geoKey(u)] || `${u.lat}، ${u.lng}`));

const DAYS = ['يوم', 'يومين', 'أيام', 'يوم'];
function ago(d, today) {
  if (!d) return '—';
  const n = daysBetween(String(d).slice(0, 10), today);
  return n <= 0 ? 'اليوم' : n === 1 ? 'مبارح' : `من ${countText(n, DAYS)}`;
}
function statusOf(u, today) {
  const last = daysBetween(String(u.last).slice(0, 10), today);
  const age = daysBetween(String(u.joined || u.first).slice(0, 10), today);
  const f = u.gender === 'female';
  if (age <= 3 && last <= 1) return { t: f ? 'جديدة' : 'جديد', c: 'w' };
  if (last <= 1 && Number(u.active7) >= 5) return { t: f ? 'ملتزمة' : 'ملتزم', c: 'g' };
  if (last <= 3) return { t: f ? 'مستمرة' : 'مستمر', c: 'g' };
  return { t: f ? 'تركت' : 'ترك', c: 'r' };
}
function retention(users, today, n) {
  const pool = users.filter((u) => daysBetween(String(u.joined || u.first).slice(0, 10), today) >= n);
  if (!pool.length) return null;
  const kept = pool.filter((u) => daysBetween(String(u.joined || u.first).slice(0, 10), String(u.last).slice(0, 10)) >= n);
  return { pct: kept.length / pool.length, of: pool.length };
}
// متوسط الدقائق بيوم الاستخدام (آخر أسبوع)
const perDay = (u) => { const m = Number(u.min7) || 0, d = Math.max(1, Number(u.active7) || 0); return Math.round(m / d); };
const minText = (m) => (m < 1 ? 'أقل من دقيقة' : m < 60 ? `${m} د` : `${Math.floor(m / 60)} س ${m % 60 ? `${m % 60} د` : ''}`.trim());

const box = (ic, text, btn) => h('div', { class: 'group' }, h('div', { class: 'empty' }, icon(ic, 26), h('p', null, text), btn || null));

export function renderAdmin(ctx) {
  const root = h('div', { class: 'adm' });
  if (!STATS_URL) { root.append(box('table', 'لسّا ما ربطنا جدول الإحصائيات.')); return root; }
  if (!isAdminNow()) { root.append(box('lock', 'هاللوحة لصاحب التطبيق بس.')); return root; }
  if (!data && !loading && !err) load(ctx, false);
  if (loading && !data) { root.append(h('p', { class: 'muted', style: { textAlign: 'center', padding: '40px 0' } }, 'عم نجيب الأرقام…')); return root; }
  if (err && !data) {
    root.append(err === 'signin'
      ? box('user-check', 'تأكيد حسابك بجوجل (بلا كلمة سر)', h('button', { type: 'button', class: 'btn', onclick: () => load(ctx, true) }, 'تأكيد بحساب جوجل'))
      : box('triangle-exclamation', `ما زبط: ${err}`, h('button', { type: 'button', class: 'btn', onclick: () => load(ctx, true) }, 'جرّب كمان')));
    return root;
  }
  const today = logicalToday();
  const all = (data.users || []).filter((u) => u.id);
  const users = appFilter === 'all' ? all : all.filter((u) => u.app === appFilter);
  fillCities(users, ctx);
  const lastN = (u) => daysBetween(String(u.last).slice(0, 10), today);
  const joinN = (u) => daysBetween(String(u.joined || u.first).slice(0, 10), today);
  const m = users.filter((u) => u.gender === 'male').length, f = users.filter((u) => u.gender === 'female').length;
  const apps = [...new Set(all.map((u) => u.app))];
  const cities = {};
  for (const u of users) { const c = cityOf(u) || 'بلا مدينة'; cities[c] = (cities[c] || 0) + 1; }
  const ret = [['بعد يوم', retention(users, today, 1)], ['بعد أسبوع', retention(users, today, 7)], ['بعد شهر', retention(users, today, 30)]];
  const act = users.filter((u) => lastN(u) <= 6);
  const avgMin = act.length ? Math.round(act.reduce((x, u) => x + perDay(u), 0) / act.length) : 0;
  if (apps.length > 1) root.append(h('div', { class: 'seg adm-apps' }, [['all', 'الكل'], ...apps.map((a) => [a, APP_NAMES[a] || a])].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(appFilter === v), onclick: () => { appFilter = v; ctx.refresh(); } }, l))));
  root.append(
    h('div', { class: 'adm-st' },
      h('div', null, h('b', { class: 'num' }, String(users.length)), h('small', null, 'مستخدم'), h('em', null, `+${users.filter((u) => joinN(u) <= 6).length} هالأسبوع`)),
      h('div', null, h('b', { class: 'num' }, String(users.filter((u) => lastN(u) <= 0).length)), h('small', null, 'فاتوا اليوم')),
      h('div', null, h('b', { class: 'num' }, String(act.length)), h('small', null, 'فاتوا هالأسبوع')),
      h('div', null, h('b', { class: 'num' }, minText(avgMin)), h('small', null, 'بيقعدوا باليوم (متوسط)')),
      h('div', null, h('b', { class: 'num' }, `${m} · ${f}`), h('small', null, 'شباب · بنات'))),
    h('div', { class: 'group adm-ret' }, h('b', null, 'مين لسّا مستمر؟'),
      ret.map(([l, r]) => h('div', { class: 'adm-rr' }, h('span', null, l), h('span', { class: 'adm-bar' }, h('i', { style: { width: `${r ? Math.round(r.pct * 100) : 0}%` } })), h('b', { class: 'num' }, r ? `${Math.round(r.pct * 100)}٪` : '—')))),
    secTitle('المستخدمين', { ic: 'users', count: users.length || null, action: h('button', { type: 'button', class: 'link-btn', onclick: () => { data = null; ctx.refresh(); } }, icon('rotate', 12), 'حدّث') }),
    h('div', { class: 'group adm-ul' }, users.length ? [...users].sort((a, b) => String(b.last).localeCompare(String(a.last))).map((u) => {
      const s = statusOf(u, today);
      const d14 = String(u.days14 || '').padStart(14, '0').slice(-14);
      return h('div', { class: 'adm-u' },
        h('span', { class: `adm-av ${u.gender === 'female' ? 'f' : 'm'}` }, (u.name || '؟').trim().charAt(0) || '؟'),
        h('span', { class: 'adm-ui' },
          h('b', null, u.name || 'بلا اسم', apps.length > 1 ? h('em', null, ` · ${APP_NAMES[u.app] || u.app}`) : null),
          h('small', null, [cityOf(u) || 'بلا مدينة', `من ${joinN(u) <= 0 ? 'اليوم' : countText(joinN(u), DAYS)}`, `آخر مرة ${ago(u.last, today)}`, Number(u.active7) ? `${minText(perDay(u))} باليوم` : null, u.version ? `v${u.version}` : null].filter(Boolean).join(' · ')),
          h('span', { class: 'adm-act' }, [...d14].map((c) => h('i', { class: c === '1' ? 'y' : '' })))),
        h('span', { class: `adm-tag ${s.c}` }, s.t));
    }) : h('div', { class: 'empty small' }, h('p', null, 'لسّا ما في حدا.'))),
    secTitle('المدن', { ic: 'location-dot' }),
    h('div', { class: 'adm-city' }, Object.entries(cities).sort((a, b) => b[1] - a[1]).map(([c, n]) => h('span', null, c, ' ', h('b', { class: 'num' }, String(n))))),
    h('p', { class: 'muted', style: { margin: '12px 16px 0', lineHeight: 1.7 } }, 'المربعات الصغيرة = آخر 14 يوم (الأخضر = فات على التطبيق). الأرقام بتتحدّث مرة باليوم من كل جهاز.'));
  return root;
}
