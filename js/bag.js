// أغراض الشغل: قائمة بأقسام، والأغراض «لكل يوم» كميتها = أيام الشغل. التجهيز بينحفظ لكل نوبة لحالها.
import { store, uid } from './store.js';
import { addDays } from './dates.js';
import { logicalToday } from './prayer.js';
import { nextShiftStart,scheduleAt, shiftOn } from './shifts.js';

export const BAG_CATS = [
  { k: 'basic', name: 'الأساسيات', icon: 'id-card' },
  { k: 'clothes', name: 'لبس', icon: 'shirt' },
  { k: 'care', name: 'عناية ودوا', icon: 'pump-soap' },
  { k: 'food', name: 'أكل', icon: 'utensils' },
  { k: 'worship', name: 'عبادة', icon: 'mosque' },
  { k: 'other', name: 'غير ذلك', icon: 'box' },
];
export const BAG_SUGG = [
  { text: 'الهوية والمحفظة', cat: 'basic' }, { text: 'المفاتيح', cat: 'basic' }, { text: 'الشاحن', cat: 'basic' }, { text: 'السماعات', cat: 'basic' }, { text: 'باور بانك', cat: 'basic' },
  { text: 'قمصان', cat: 'clothes', perDay: true }, { text: 'تياب داخلية', cat: 'clothes', perDay: true }, { text: 'جوارب', cat: 'clothes', perDay: true }, { text: 'بيجاما', cat: 'clothes' }, { text: 'جاكيت', cat: 'clothes' },
  { text: 'فرشاة ومعجون', cat: 'care' }, { text: 'مزيل عرق', cat: 'care' }, { text: 'منشفة', cat: 'care' }, { text: 'الدوا', cat: 'care', perDay: true },
  { text: 'أكل خفيف', cat: 'food' }, { text: 'قنينة مي', cat: 'food' },
  { text: 'مصحف صغير', cat: 'worship' }, { text: 'سجادة صلاة', cat: 'worship' },
  { text: 'كتاب أو دفتر', cat: 'other' },
];

export function bagList() {
  const list = store.state.checklists || [];
  if (list.length) return list[0];
  const c = { id: uid('cl'), name: 'أغراض الشغل', trigger: 'beforeWork', items: [], runs: {} };
  store.update((s) => { s.checklists = s.checklists || []; s.checklists.push(c); }, { silent: true });
  return c;
}
export const workDays = () => Number((scheduleAt(logicalToday())?.pattern || []).find((p) => p.kind === 'work')?.days) || 7;
export const qtyOf = (it) => (it.perDay ? workDays() : null);
export const catOf = (it) => (BAG_CATS.some((c) => c.k === it.cat) ? it.cat : 'other');
// كل نوبة شغل إلها تجهيزها: المفتاح أول يوم شغل جاي
// أثناء الدوام تظل القائمة للنوبة الجارية، حتى لو فُتحت بعد يومها الأول.
export function bagRunKey(day = logicalToday()) {
  const current=shiftOn(day);
  return current?.kind==='work' ? addDays(day,-current.index) : nextShiftStart(day,'work') || day;
}
export function bagState(day = logicalToday()) {
  const c = bagList();
  const key = bagRunKey(day);
  const run = c.runs?.[key] || {};
  const items = c.items || [];
  return { c, key, run, items, done: items.filter((i) => run[i.id]).length, total: items.length, firstWork: shiftOn(day) ? key : null };
}
// يوم الطلعة: آخر يوم بالبيت قبل أول يوم شغل
export function leaveInfo(day = logicalToday()) {
  const fw = nextShiftStart(day, 'work');
  if (!fw) return null;
  return { date: addDays(fw, -1), time: scheduleAt(fw)?.leave?.time || null, firstWork: fw };
}
const upd = (fn) => store.update((s) => { const c = s.checklists?.[0]; if (c) fn(c); });
export function toggleBagItem(iid, day = logicalToday()) {
  bagList();
  const key = bagRunKey(day);
  let on = false;
  upd((c) => { c.runs = c.runs || {}; const r = { ...(c.runs[key] || {}) }; on = !r[iid]; if (on) r[iid] = true; else delete r[iid]; c.runs[key] = r; });
  return on;
}
export function addBagItem({ text, cat = 'other', perDay = false }) {
  const t = String(text || '').trim();
  if (!t) return null;
  bagList();
  const it = { id: uid('ci'), text: t, cat, perDay: Boolean(perDay) };
  upd((c) => { c.items = [...(c.items || []), it]; });
  return it;
}
export function updateBagItem(iid, patch) { upd((c) => { c.items = c.items.map((x) => (x.id === iid ? { ...x, ...patch } : x)); }); }
export function removeBagItem(iid) { upd((c) => { c.items = c.items.filter((x) => x.id !== iid); }); }
export function resetBagRun(day = logicalToday()) { const key = bagRunKey(day); upd((c) => { if (c.runs) delete c.runs[key]; }); }
export const bagInShop = (text) => (store.state.shopping || []).some((x) => !x.done && x.where === 'work' && x.text === text);
// مكانها بصفحة المهام (يوم التجهيز ومبارحه)
export const bagPlace = () => store.state.settings.bagPlace || 'alone';
export function setBagPlace(v) { store.update((s) => { s.settings.bagPlace = v; }); }
export const bagHiddenToday = (day) => store.state.settings.bagHideDay === day;
export function hideBagToday(day, v = true) { store.update((s) => { s.settings.bagHideDay = v ? day : null; }); }
