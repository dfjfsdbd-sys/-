// النوبات: أيام بالبيت وأيام بالشغل بالتناوب (مثلاً 7 و7)، تبدأ من تاريخ معروف
import { store } from './store.js';
import { daysBetween, addDays } from './dates.js';

export const SHIFT_NAMES = { home: 'بالبيت', work: 'بالشغل' };
export const SHIFT_ICON = { home: 'house', work: 'briefcase' };

// أيام بعينها تغيّرت (إجازة = بالبيت بيوم شغل، أو شغل زيادة بيوم بيت) — بلا ما يتغيّر نظام النوبة
const overrides = () => store.state.settings.shift?.overrides || {};
export const shiftOverride = (dayIso) => overrides()[dayIso] || null;
export function setShiftOverrides(days, kind, reason = '') {
  store.update((s) => {
    const o = { ...(s.settings.shift.overrides || {}) };
    for (const d of days) {
      const base = baseShift(d);
      if (!kind || !base || base.kind === kind) delete o[d]; else o[d] = { kind, reason: String(reason || '').slice(0, 80) };
    }
    s.settings.shift.overrides = o;
  });
}
export function shiftOn(dayIso) {
  const base = baseShift(dayIso);
  if (!base) return null;
  const o = overrides();
  if (!Object.keys(o).length) return base;
  // النوع الفعلي لكل يوم، وطول «المرحلة» الحقيقية بعد الإجازات (مثلاً شغل يومين ← إجازة 3 ← شغل يومين)
  const kindOf = (d) => o[d]?.kind || baseShift(d)?.kind;
  const k = kindOf(dayIso);
  let back = 0, fwd = 0;
  while (back < 40 && kindOf(addDays(dayIso, -(back + 1))) === k) back += 1;
  while (fwd < 40 && kindOf(addDays(dayIso, fwd + 1)) === k) fwd += 1;
  const ov = o[dayIso];
  return {
    ...base, kind: k, index: back, dayNo: back + 1, length: back + fwd + 1, first: back === 0, last: fwd === 0,
    override: Boolean(ov), leave: Boolean(ov) && k === 'home', extra: Boolean(ov) && k === 'work', reason: ov?.reason || '',
  };
}
function baseShift(dayIso) {
  const sh = store.state.settings.shift;
  if (!sh?.enabled || !sh.start || !Array.isArray(sh.pattern) || !sh.pattern.length) return null;
  const cycle = sh.pattern.reduce((a, p) => a + (Number(p.days) || 0), 0);
  if (!cycle) return null;
  let n = daysBetween(sh.start, dayIso) % cycle;
  if (n < 0) n += cycle;
  let acc = 0;
  for (let i = 0; i < sh.pattern.length; i++) {
    const p = sh.pattern[i];
    if (n < acc + p.days) return { kind: p.kind, index: n - acc, length: p.days, dayNo: n - acc + 1, first: n === acc, last: n === acc + p.days - 1 };
    acc += p.days;
  }
  return null;
}

// «بطلع عالشغل الأربعاء الساعة 10:30 بالليل» ← أول يوم شغل الخميس، والأربعاء آخر يوم بيت (يوم التجهيز)
// إذا الطلعة بعد الضهر (من الساعة 3) منحسب الشغل من اليوم اللي بعده
export function firstWorkFromLeave(date, time) {
  if (!date) return null;
  return time && time >= '15:00' ? addDays(date, 1) : date;
}
export function startFromLeave(date, time, pattern) {
  const fw = firstWorkFromLeave(date, time);
  const homeDays = Number(pattern?.[0]?.days) || 7;
  return fw ? addDays(fw, -homeDays) : null;
}

// المرحلة التالية من نوع معيّن (أول يوم بالشغل الجاي مثلاً)
export function nextShiftStart(fromIso, kind, maxDays = 60) {
  for (let i = 0; i <= maxDays; i++) {
    const d = addDays(fromIso, i);
    const s = shiftOn(d);
    if (s && s.kind === kind && s.first) return d;
  }
  return null;
}

// «بقي 3 أيام وتروح عالشغل»
export function shiftSummary(todayIso) {
  const s = shiftOn(todayIso);
  if (!s) return null;
  const other = s.kind === 'home' ? 'work' : 'home';
  const next = nextShiftStart(addDays(todayIso, 1), other);
  return { ...s, nextKind: other, nextDate: next, daysLeft: next ? daysBetween(todayIso, next) : null };
}

// هل اليوم يطابق موعد نوبة لمهمة متكرّرة بالنوبات؟
export function matchesShiftRule(dayIso, when) {
  const s = shiftOn(dayIso);
  if (!s) return false;
  switch (when) {
    case 'lastHome': return s.kind === 'home' && s.last;
    case 'firstWork': return s.kind === 'work' && s.first;
    case 'lastWork': return s.kind === 'work' && s.last;
    case 'firstHome': return s.kind === 'home' && s.first;
    case 'homeDays': return s.kind === 'home';
    case 'workDays': return s.kind === 'work';
    default: return false;
  }
}
export const SHIFT_RULES = {
  lastHome: 'آخر يوم بالبيت (قبل الشغل)',
  firstWork: 'أول يوم بالشغل',
  lastWork: 'آخر يوم بالشغل',
  firstHome: 'أول يوم بالبيت',
  homeDays: 'كل أيام البيت',
  workDays: 'كل أيام الشغل',
};
