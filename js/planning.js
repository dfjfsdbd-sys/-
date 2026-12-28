import { preparing } from './academics.js';
// التخطيط من فوق لتحت: خطة الشهر من المكتبة ← الصندوق ← الأسبوع ← اليوم ← الفترة
// مهمة بلا تاريخ وبلا أسبوع = بالصندوق. بلا تاريخ وإلها week = بمهام الأسبوع. وإلها تاريخ = بيومها.
import { store, uid } from './store.js';
import { addDays, weekStartOf, weekDates } from './dates.js';
import { logicalToday, PERIODS, nowMinOfLogical } from './prayer.js';
import { periodBreakdown } from './sleep.js';
import { tasksOn, isDoneOn, periodOf, newTask } from './tasks.js';
import { makeLink, unitsFor } from './libitems.js';

/* ---------- أسابيع الشهر: كل أسبوع تابع للشهر اللي فيه نصّه ---------- */
export const monthOfWeek = (ws) => addDays(ws, 3).slice(0, 7);
export function weeksOfMonth(mk) {
  let ws = weekStartOf(`${mk}-01`);
  if (monthOfWeek(ws) !== mk) ws = addDays(ws, 7);
  const out = [];
  for (let i = 0; i < 6 && monthOfWeek(ws) === mk; i++) { out.push(ws); ws = addDays(ws, 7); }
  return out;
}

/* ---------- الصندوق ومهام الأسبوع ---------- */
const isOpen = (t) => !t.recur && !t.done;
export const boxTasks = () => store.state.tasks.filter((t) => isOpen(t) && !t.date && !t.week);
export const weekPool = (ws) => store.state.tasks.filter((t) => isOpen(t) && !t.date && t.week === ws);
// مهام الأسبوع (غير المتكرّرة): اللي بأيامه واللي بمهامه بلا يوم
export function weekTasks(ws) {
  const end = addDays(ws, 6);
  return store.state.tasks.filter((t) => !t.recur && ((t.date && t.date >= ws && t.date <= end) || (!t.date && t.week === ws)));
}
export const estOf = (t) => t.estimate || 30;

// وين بدك تحطها: صندوق، أسبوع، أو يوم (وفترة)
export function placeTask(id, { week = null, date = null, period = null } = {}) {
  store.update((s) => {
    const t = s.tasks.find((x) => x.id === id);
    if (!t || t.recur) return;
    if (date) {
      if (t.date !== date || (period && t.period !== period)) t.time = null;
      t.date = date; t.period = period || null; t.week = null;
    } else { t.date = null; t.period = null; t.time = null; t.week = week || null; }
  });
}

/* ---------- الفراغ ---------- */
// فراغ اليوم: الفترات (ناقص النوم والشغل والقيلولة) وناقص المهام المحطوطة فيها
export function dayFree(d, today = logicalToday()) {
  if (d < today) return { rows: [], free: 0, booked: 0 };
  const rows = periodBreakdown(d, { from: d === today ? nowMinOfLogical() : null });
  const booked = Object.fromEntries(PERIODS.map((k) => [k, 0]));
  let loose = 0;
  for (const t of tasksOn(d)) {
    if (isDoneOn(t, d)) continue;
    const k = periodOf(t, d);
    if (k && booked[k] != null) booked[k] += t.estimate || 0; else loose += t.estimate || 0;
  }
  const out = rows.map((r) => ({ ...r, booked: booked[r.k], left: Math.max(0, r.free - booked[r.k]) }));
  const left = out.reduce((a, r) => a + r.left, 0);
  return { rows: out, free: Math.max(0, left - loose), booked: Object.values(booked).reduce((a, b) => a + b, 0) + loose };
}
// حمل الأسبوع: المحجوز من (المحجوز + الفاضي الباقي)
export function weekLoad(ws, today = logicalToday()) {
  const tasks = weekTasks(ws);
  let free = 0;
  for (const d of weekDates(ws)) if (d >= today) free += dayFree(d, today).free;
  const pool = tasks.filter((t) => !t.date && !t.done).reduce((a, t) => a + estOf(t), 0);
  const dated = tasks.filter((t) => t.date && !t.done && t.date >= today).reduce((a, t) => a + (t.estimate || 0), 0);
  const tot = dated + free;
  return { n: tasks.length, done: tasks.filter((t) => t.done).length, pct: tot ? Math.min(1, (dated + pool) / tot) : (pool ? 1 : 0), free: Math.max(0, free - pool) };
}

/* ---------- خطة الشهر من المكتبة ---------- */
const TAG = { study: 'study', book: 'book', self: 'self', series: 'series' };
export const planEntries = (mk) => (store.state.monthPlan || {})[mk] || [];
export const entryTasks = (e) => store.state.tasks.filter((t) => t.planId === e.id);
export function entryStats(e) {
  const ts = entryTasks(e);
  const done = ts.filter((t) => t.done).length;
  const box = ts.filter((t) => !t.done && !t.date && !t.week).length;
  return { total: ts.length, done, box, sched: ts.length - done - box, pages: ts.reduce((a, t) => a + (t.pages || 0), 0) };
}
// list: [{ title, unitId, estimate, pages }]
export function addPlanTasks(mk, type, itemId, list) {
  let id = null;
  store.update((s) => {
    s.monthPlan = s.monthPlan || {};
    const arr = s.monthPlan[mk] = s.monthPlan[mk] || [];
    let e = arr.find((x) => x.type === type && x.itemId === itemId);
    if (!e) { e = { id: uid('mp'), type, itemId, at: Date.now() }; arr.push(e); }
    id = e.id;
    for (const x of list) {
      const f = { title: x.title, tag: TAG[type] || 'general', link: makeLink(type, itemId, x.unitId || null), estimate: x.estimate || 30, planId: e.id, planMonth: mk };
      if (x.pages) f.pages = x.pages;
      s.tasks.push(newTask(f));
    }
  });
  return id;
}
// شيل عنصر من الخطة: مهامه اللي ما انعملت بتنحذف (والمنجزة بتضل بسجلّك)
export function removePlanEntry(mk, id, { onlyBox = false } = {}) {
  store.update((s) => {
    s.tasks = s.tasks.filter((t) => !(t.planId === id && !t.done && (!onlyBox || (!t.date && !t.week))));
    if (!onlyBox && s.monthPlan?.[mk]) s.monthPlan[mk] = s.monthPlan[mk].filter((x) => x.id !== id);
  });
}

/* ---------- الترتيب والمواعيد ---------- */
// آخر موعد للمهمة: مذاكرة فيها هالمحاضرة، أو «لازم قبل» تبعها
export function deadlineOf(t, today = logicalToday()) {
  let dl = t.due && t.due >= today ? t.due : null;
  if (t.link?.kind === 'lecture') {
    const ex = (store.state.exams || []).filter((e) => preparing(store.state,e) && e.lectureIds?.includes(t.link.unitId)).map((e) => e.date).sort()[0];
    if (ex && (!dl || ex < dl)) dl = ex;
  }
  return dl;
}
const groupKey = (t) => t.planId || t.link?.itemId || t.id;
function unitIndex(t) {
  if (!t.link?.unitId) return 0;
  const type = t.link.kind === 'lecture' ? 'study' : t.link.kind === 'episode' ? 'series' : 'book';
  const units = type === 'series' ? (store.state.series.find((x) => x.id === t.link.itemId)?.episodes || []) : (unitsFor(type, t.link.itemId) || []);
  const i = units.findIndex((u) => u.id === t.link.unitId);
  return i < 0 ? 0 : i;
}
export function orderTasks(list, today = logicalToday()) {
  return [...list].sort((a, b) => (deadlineOf(a, today) || '9999').localeCompare(deadlineOf(b, today) || '9999')
    || String(groupKey(a)).localeCompare(String(groupKey(b))) || unitIndex(a) - unitIndex(b) || (a.createdAt || 0) - (b.createdAt || 0));
}

/* ---------- التوزيع التلقائي (اقتراح بينعرض قبل ما ينطبّق) ---------- */
// الصندوق ← أسابيع الشهر: كل عنصر بيتوزّع بترتيبه على الأسابيع حسب فراغها (أيام البيت أكتر)، وقبل مذاكرته
export function suggestWeeks(mk, today = logicalToday()) {
  const weeks = weeksOfMonth(mk).filter((ws) => addDays(ws, 6) >= today);
  if (!weeks.length) return [];
  const cap = {}, load = {};
  for (const ws of weeks) {
    let c = 0;
    for (const d of weekDates(ws)) if (d >= today) c += dayFree(d, today).free;
    load[ws] = weekPool(ws).reduce((a, t) => a + estOf(t), 0);
    cap[ws] = Math.max(30, c);
  }
  const groups = new Map();
  for (const t of orderTasks(boxTasks(), today)) { const k = groupKey(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const out = [];
  for (const list of groups.values()) {
    const dl = list.map((t) => deadlineOf(t, today)).filter(Boolean).sort()[0];
    let el = weeks.filter((ws) => !dl || ws < dl);
    if (!el.length) el = [weeks[0]];
    const w = el.map((ws) => Math.max(1, cap[ws] - load[ws]));
    const sum = w.reduce((a, b) => a + b, 0);
    const raw = w.map((x) => (list.length * x) / sum);
    const q = raw.map(Math.floor);
    let rest = list.length - q.reduce((a, b) => a + b, 0);
    raw.map((x, i) => [x - q[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, rest).forEach(([, i]) => { q[i] += 1; });
    let j = 0;
    el.forEach((ws, i) => { for (let n = 0; n < q[i]; n++, j++) { out.push({ t: list[j], ws }); load[ws] += estOf(list[j]); } });
  }
  return out;
}
// مهام الأسبوع بلا يوم ← الأيام الباقية والفترات: كل مهمة لليوم الأفضى (مع توزيع)، وبالفترة اللي بتساعها
export function suggestDays(ws, today = logicalToday()) {
  const days = weekDates(ws).filter((d) => d >= today);
  if (!days.length) return [];
  const info = Object.fromEntries(days.map((d) => { const f = dayFree(d, today); return [d, { rows: f.rows.map((r) => ({ ...r })), cap: Math.max(30, f.free), load: 0, n: 0 }]; }));
  const out = [];
  for (const t of orderTasks(weekPool(ws), today)) {
    const e = estOf(t);
    const dl = deadlineOf(t, today);
    let el = days.filter((d) => !dl || d < dl);
    if (!el.length) el = days;
    // اليوم اللي باقيله أكبر فراغ (مع شوية توزيع: كل مهمة بنفس اليوم بتحسب كأنها ساعة أقل)،
    // فأيام الشغل القليلة الفراغ ما بتاخد شي إلا إذا أيام البيت امتلت
    let best = el[0], bv = -Infinity;
    for (const d of el) { const x = info[d]; const v = (x.cap - x.load) - 60 * x.n - (x.cap - x.load < e ? 10000 : 0); if (v > bv + 1e-9) { bv = v; best = d; } }
    const x = info[best];
    const fit = x.rows.filter((r) => r.left >= e).sort((a, b) => b.left - a.left)[0] || x.rows.filter((r) => r.left > 0).sort((a, b) => b.left - a.left)[0] || null;
    if (fit) fit.left -= e;
    x.load += e; x.n += 1;
    out.push({ t, d: best, k: fit?.k || null });
  }
  return out;
}
export function applyWeeks(list) { store.update((s) => { for (const { t, ws } of list) { const x = s.tasks.find((y) => y.id === t.id); if (x) { x.week = ws; x.date = null; } } }); }
export function applyDays(list) { store.update((s) => { for (const { t, d, k } of list) { const x = s.tasks.find((y) => y.id === t.id); if (x) { x.date = d; x.period = k; x.time = null; x.week = null; } } }); }

/* ---------- نهاية الأسبوع: اللي ما انعمل بيرجع للصندوق ---------- */
export function rollWeeks(today = logicalToday()) {
  const ws = weekStartOf(today);
  const ids = new Set(store.state.tasks.filter((t) => isOpen(t) && ((!t.date && t.week && t.week < ws) || (t.planId && t.date && t.date < ws))).map((t) => t.id));
  if (!ids.size) return 0;
  store.update((s) => { for (const t of s.tasks) if (ids.has(t.id)) { t.week = null; if (t.planId) { t.date = null; t.period = null; t.time = null; } } }, { silent: true });
  return ids.size;
}
