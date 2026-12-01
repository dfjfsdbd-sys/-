// السنن اللي التزمتها: شو مستحق اليوم، شو عملت، الثبات، المستوى، والسنّة الجاية المقترحة
import { store } from './store.js';
import { addDays, parseISO, daysBetween } from './dates.js';
import { logicalToday } from './prayer.js';
import { award, revoke } from './rewards.js';
import { SUNAN, SUNAN_ORDER } from './data/sunan.js';
import { sunnahOn, toggleSunnahSlot, rakaatOn } from './fasting.js';

const cfg = () => ({ on: {}, log: {}, snooze: null, place: 'morning', hideDay: null, ...(store.state.sunan || {}) });
export const sunanCfg = cfg;
export const sunnaById = (id) => SUNAN.find((x) => x.id === id);
export const isCommitted = (id) => Boolean(cfg().on?.[id]);
export const committedList = () => SUNAN.filter((x) => cfg().on?.[x.id]);

export function commitSunna(id, v = true, today = logicalToday()) {
  store.update((s) => {
    s.sunan = cfg();
    s.sunan.on = { ...s.sunan.on };
    if (v) s.sunan.on[id] = today; else delete s.sunan.on[id];
  });
}
export const appliesOn = (x, day) => (x.when === 'friday' ? parseISO(day).getDay() === 5 : true);
// الرواتب: من 12، والباقي عمل أو لأ
export function sunnaScore(day, x) {
  if (x.kind === 'rawatib') return Math.min(1, rakaatOn(day) / 12);
  if (x.slot) return sunnahOn(day)[x.slot] ? 1 : 0;
  return cfg().log?.[day]?.[x.id] ? 1 : 0;
}
export const sunnaDone = (day, x) => sunnaScore(day, x) >= 1;
export function toggleSunna(day, x) {
  if (x.kind === 'rawatib') return null;
  if (x.slot) return toggleSunnahSlot(day, x.slot);
  const on = !sunnaDone(day, x);
  store.update((s) => {
    s.sunan = cfg();
    s.sunan.log = { ...(s.sunan.log || {}) };
    const d = { ...(s.sunan.log[day] || {}) };
    if (on) d[x.id] = true; else delete d[x.id];
    s.sunan.log[day] = d;
  });
  const k = `sunna:${day}:${x.id}`;
  if (on) award(k, 1, 'سنّة', day); else revoke(k);
  return on;
}
// المستحق بيوم معيّن: اللي كان ملتزمه وقتها
export const dueOn = (day) => committedList().filter((x) => appliesOn(x, day) && (cfg().on[x.id] || '') <= day);
export function dayRatio(day) {
  const l = dueOn(day);
  if (!l.length) return null;
  return l.reduce((a, x) => a + sunnaScore(day, x), 0) / l.length;
}
// كم يوم ورا بعض كنت ثابت (80٪ وفوق) — اليوم بينحسب إذا وصلت، وإلا من مبارح
export function steadyDays(today = logicalToday()) {
  const r0 = dayRatio(today);
  let d = r0 != null && r0 >= 0.8 ? today : addDays(today, -1);
  let n = 0;
  for (let i = 0; i < 400; i++) { const r = dayRatio(d); if (r == null || r < 0.8) break; n += 1; d = addDays(d, -1); }
  return n;
}
export const LEVELS = [1, 4, 9, 15, 22];
export function levelInfo(n = committedList().length) {
  const level = LEVELS.filter((t) => n >= t).length;
  return { level, max: LEVELS.length, next: LEVELS[level] || null };
}
const STEADY_FOR = 14;
// السنّة الجاية: أول وحدة (أو لما تثبت أسبوعين على سننك وصار لك أسبوعين من آخر وحدة ضفتها)
export function suggestion(today = logicalToday()) {
  const c = cfg();
  if (c.snooze && c.snooze > today) return null;
  const list = committedList();
  const pick = () => SUNAN_ORDER.map(sunnaById).find((x) => x && !c.on[x.id]);
  if (!list.length) return { x: pick(), first: true };
  const lastAdd = list.map((x) => c.on[x.id]).sort().pop();
  if (steadyDays(today) >= STEADY_FOR && daysBetween(lastAdd, today) >= STEADY_FOR) { const x = pick(); return x ? { x, first: false } : null; }
  return null;
}
export function daysToSuggest(today = logicalToday()) {
  const list = committedList();
  if (!list.length) return 0;
  const lastAdd = list.map((x) => cfg().on[x.id]).sort().pop();
  return Math.max(0, STEADY_FOR - steadyDays(today), STEADY_FOR - daysBetween(lastAdd, today));
}
export function snoozeSuggestion(today = logicalToday()) { store.update((s) => { s.sunan = { ...cfg(), snooze: addDays(today, 7) }; }); }
// «سنن اليوم» بصفحة المهام: كل الملتزمة ما عدا اللي بنافذة الصلاة (الرواتب والقبليات)
export const todayCardItems = (day) => dueOn(day).filter((x) => x.when !== 'prayer');
export const sunanPlace = () => cfg().place || 'morning';
export function setSunanPlace(v) { store.update((s) => { s.sunan = { ...cfg(), place: v }; }); }
export const sunanHiddenToday = (day) => cfg().hideDay === day;
export function hideSunanToday(day, v = true) { store.update((s) => { s.sunan = { ...cfg(), hideDay: v ? day : null }; }); }
