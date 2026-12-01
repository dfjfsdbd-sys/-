// المشتريات: قوائم أغراض بدّك تشتريها — للبيت، للشغل، أو بأي مكان.
// بتطلع بصفحة المهام كقائمة بتنطوي: مشتريات البيت وإنت بالبيت، ومشتريات الشغل وإنت بالشغل
// أو قبل الشغل بيومين (حتى تلحق تشتريها)، واللي «بأي مكان» دايماً.
// اللي بتشتريه بيضل معلّم لآخر اليوم وبعدين بيختفي.
import { store, uid } from './store.js';
import { logicalToday } from './prayer.js';
import { shiftSummary } from './shifts.js';
import { addDays } from './dates.js';

export const SHOP_WHERE = {
  home: { name: 'للبيت', title: 'مشتريات البيت', icon: 'house', tint: '#e8c46a' },
  work: { name: 'للشغل', title: 'مشتريات الشغل', icon: 'briefcase', tint: '#4cb8d4' },
  any: { name: 'بأي مكان', title: 'مشتريات', icon: 'basket-shopping', tint: '#e8c46a' },
};
export const WORK_LEAD_DAYS = 2;

export const shopItems = () => store.state.shopping || [];
export function addShop(lines, where = 'home') {
  const list = lines.map((x) => x.trim()).filter(Boolean);
  if (!list.length) return 0;
  store.update((s) => {
    s.shopping = s.shopping || [];
    for (const text of list) s.shopping.push({ id: uid('sh'), text, where, done: false, doneDay: null, at: Date.now() });
  });
  return list.length;
}
export function toggleShop(id, day = logicalToday()) {
  store.update((s) => {
    const x = (s.shopping || []).find((y) => y.id === id);
    if (!x) return;
    x.done = !x.done;
    x.doneDay = x.done ? day : null;
  });
}
export function removeShop(id) { store.update((s) => { s.shopping = (s.shopping || []).filter((y) => y.id !== id); }); }
// اللي انشرى من أكتر من أسبوع منشيله
export function pruneShop(day = logicalToday()) {
  const cut = addDays(day, -7);
  if (!shopItems().some((x) => x.done && x.doneDay && x.doneDay < cut)) return;
  store.update((s) => { s.shopping = (s.shopping || []).filter((x) => !(x.done && x.doneDay && x.doneDay < cut)); }, { silent: true });
}

// وين إنت اليوم: بالبيت أو بالشغل (بلا نوبات = بالبيت)، وكم باقي للشغل
export function shopContext(day = logicalToday()) {
  const sh = shiftSummary(day);
  if (!sh) return { at: 'home', workIn: null };
  return { at: sh.kind, workIn: sh.kind === 'home' ? sh.daysLeft : 0 };
}
// القوائم اللي لازم تطلع اليوم (مع أغراضها: الباقية + اللي انشرت اليوم)
export function shopGroupsFor(day = logicalToday()) {
  const ctx = shopContext(day);
  const visible = (x) => !x.done || x.doneDay === day;
  const out = [];
  for (const where of ['home', 'work', 'any']) {
    const items = shopItems().filter((x) => (x.where || 'home') === where && visible(x));
    if (!items.some((x) => !x.done)) continue;
    let show = where === 'any';
    if (where === 'home') show = ctx.at === 'home';
    if (where === 'work') show = ctx.at === 'work' || (ctx.workIn != null && ctx.workIn <= WORK_LEAD_DAYS);
    if (!show) continue;
    out.push({ where, ...SHOP_WHERE[where], items, left: items.filter((x) => !x.done).length, workIn: where === 'work' && ctx.at === 'home' ? ctx.workIn : null });
  }
  return out;
}
// القوائم اللي ما عم تطلع هلّق (للتذكير إنها موجودة)
export function shopHiddenCount(day = logicalToday()) {
  const shown = new Set(shopGroupsFor(day).map((g) => g.where));
  return shopItems().filter((x) => !x.done && !shown.has(x.where || 'home')).length;
}

// وين بتطلع القائمة بصفحة المهام: بفترة معيّنة أو «لحالها» فوق المحطات
export const shopPlace = () => store.state.settings.shopPeriod || 'morning';
export function setShopPlace(k) { store.update((s) => { s.settings.shopPeriod = k; }); }
export const shopHiddenToday = (day = logicalToday()) => store.state.settings.shopHideDay === day;
export function hideShopToday(day = logicalToday(), v = true) { store.update((s) => { s.settings.shopHideDay = v ? day : null; }); }
