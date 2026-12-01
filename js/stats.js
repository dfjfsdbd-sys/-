// إحصائيات بسيطة لصاحب التطبيق: مرة باليوم سطر صغير لجدوله (جدول جوجل عبر سكربت).
// بيروح بس: معرّف عشوائي، الاسم، شب/بنت، إيمتى بلّش، أيام الاستخدام، كم دقيقة بيقعد، والمدينة تقريباً.
// ما بيروح أبداً: الإيميل، كلمة السر، ولا شي من اللي بيكتبه (مهام، عبادات، ملاحظات، أوقات).
import { store, uid, APP_VERSION } from './store.js';
import { logicalToday } from './prayer.js';
import { addDays } from './dates.js';

import { STATS_URL, ADMIN_HASHES } from './config.js';
export { STATS_URL };

export function markActive(day = logicalToday()) {
  const a = store.state.settings.activeDays || {};
  if (a[day]) return;
  const keep = addDays(day, -60);
  const next = Object.fromEntries(Object.entries(a).filter(([d]) => d >= keep));
  next[day] = 1;
  store.update((s) => { s.settings.activeDays = next; }, { silent: true });
}

// كم دقيقة التطبيق مفتوح قدامك (كل دقيقة والشاشة ظاهرة = دقيقة)
const USE_KEY = 'manz:use';
const useLog = () => { try { return JSON.parse(localStorage.getItem(USE_KEY) || '{}') || {}; } catch { return {}; } };
export function tickUse(day = logicalToday()) {
  if (document.visibilityState !== 'visible' || document.body.classList.contains('wl-lock')) return;
  const u = useLog();
  u[day] = (u[day] || 0) + 1;
  const keep = addDays(day, -35);
  for (const d of Object.keys(u)) if (d < keep) delete u[d];
  try { localStorage.setItem(USE_KEY, JSON.stringify(u)); } catch { /* */ }
}

export function statsPayload(day = logicalToday()) {
  const s = store.state, st = s.settings;
  const a = st.activeDays || {};
  const u = useLog();
  const count = (n) => Array.from({ length: n }, (_, i) => (a[addDays(day, -i)] ? 1 : 0)).reduce((x, y) => x + y, 0);
  const min7 = Array.from({ length: 7 }, (_, i) => u[addDays(day, -i)] || 0).reduce((x, y) => x + y, 0);
  const p = st.prayer || {};
  // المدينة تقريباً بس: رقم عشري واحد (حوالي 10 كم)
  const r1 = (v) => (v == null ? '' : Math.round(v * 10) / 10);
  return {
    app: 'tatbiqi', id: st.statsId, name: (st.name || '').slice(0, 40), gender: st.gender || '',
    joined: st.appStartDay || String(s.createdAt || '').slice(0, 10), day, version: APP_VERSION, signin: st.signin || '',
    active7: count(7), active30: count(30), days14: Array.from({ length: 14 }, (_, i) => (a[addDays(day, i - 13)] ? '1' : '0')).join(''),
    min7, lat: r1(p.lat), lng: r1(p.lng),
  };
}
export function pingStats(day = logicalToday()) {
  markActive(day);
  const st = store.state.settings;
  if (!STATS_URL || !st.welcomed || st.statsPing === day || !navigator.onLine) return;
  if (!st.statsId) store.update((s) => { s.settings.statsId = uid('u'); }, { silent: true });
  // text/plain بلا ترويسات زيادة: ما في طلب تمهيدي، والسكربت بيقرا المحتوى كـ JSON
  fetch(STATS_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(statsPayload(day)) })
    .then(() => store.update((s) => { s.settings.statsPing = day; }, { silent: true }))
    .catch(() => {});
}

// هل هالجهاز فاتح بحساب المدير؟ (منقارن بصمة الإيميل المحفوظ على الجهاز، بلا ما نبعت شي)
let adminMemo = { email: null, yes: false };
export async function sha256Hex(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function checkAdmin(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!ADMIN_HASHES.length || !e || !crypto?.subtle) { adminMemo = { email: e, yes: false }; return false; }
  if (adminMemo.email === e) return adminMemo.yes;
  const yes = ADMIN_HASHES.includes(await sha256Hex(e));
  adminMemo = { email: e, yes };
  return yes;
}
export const isAdminNow = () => adminMemo.yes;
