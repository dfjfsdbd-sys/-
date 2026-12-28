// النوبات: أيام بالبيت وأيام بالشغل بالتناوب (مثلاً 7 و7)، تبدأ من تاريخ معروف
import { store } from './store.js';
import { daysBetween, addDays } from './dates.js';

export const SHIFT_NAMES = { home: 'بالبيت', work: 'بالشغل' };
export const SHIFT_ICON = { home: 'house', work: 'briefcase' };

// أيام بعينها تغيّرت (إجازة = بالبيت بيوم شغل، أو شغل زيادة بيوم بيت) — بلا ما يتغيّر نظام النوبة
const overrides = () => store.state.settings.shift?.overrides || {};
export const shiftOverride = (dayIso) => overrides()[dayIso] || null;
export const LEAVES={admin:'إدارية',exam:'امتحان',health:'صحية',unpaid:'بلا راتب'};
export function scheduleAt(day,sh=store.state.settings.shift){
  return sh?.periods?.findLast(r=>r.from<=day) || (sh?.periods?.length?null:sh);
}
export function saveSchedule(sh,rule){
  if(!rule.from||!rule.start||rule.pattern.some(p=>!Number.isInteger(p.days)||p.days<1||p.days>30))throw Error('تحقّق من التاريخ وأيام النوبة');
  const previous=sh.periods||[{from:'0001-01-01',start:sh.start,enabled:sh.enabled,pattern:sh.pattern,leave:sh.leave}];
  const periods=previous.filter(r=>r.from!==rule.from).concat(rule).sort((a,b)=>a.from.localeCompare(b.from));
  Object.assign(sh,periods.at(-1),{periods});
}
export function policyFor(sh,year){
  const p=sh.years?.[year]||{};
  return {rate:p.rate??null,currency:p.currency||'$',limits:p.limits||{},paid:{admin:true,exam:true,health:true,...p.paid,unpaid:false}};
}
export function balances(sh,month){
  const year=month.slice(0,4),policy=policyFor(sh,year);
  const used={admin:0,exam:0,health:0,unpaid:0};
  const deductions={},days=[];
  let unpaid=0,unknown=0,unclassified=0;
  for(const [day,row] of Object.entries(sh.overrides||{}).sort()){
    if(day.slice(0,4)!==year||row.kind!=='home'||baseShift(day,sh)?.kind!=='work')continue;
    if(Object.hasOwn(LEAVES,row.type))used[row.type]++;else unclassified++;
    if(!day.startsWith(month))continue;
    days.push({day,...row});
    if(row.paid===false){
      unpaid++;
      if(row.rate==null)unknown++;
      else{const key=row.currency||policy.currency;deductions[key]=Math.round(((deductions[key]||0)+row.rate)*100)/100}
    }
  }
  return {policy,used,days,unpaid,deductions,unknown,unclassified};
}
export function applyLeave(sh,days,{kind,type,reason='',remove=false}){
  const changes={...sh.overrides};
  for(const d of new Set(days)){
    if(remove){delete changes[d];continue}
    const base=baseShift(d,sh);
    if(!base||base.kind===kind)throw Error('اختر أيام دوام للإجازة وأيام راحة للشغل الإضافي');
    const prev=changes[d],p=policyFor(sh,d.slice(0,4));
    const paid=p.paid[type];
    if(kind==='home'&&!Object.hasOwn(LEAVES,type))throw Error('اختر نوع الإجازة');
    const keep=prev?.type===type&&prev.paid===false&&prev.rate!=null;
    changes[d]=kind==='home'?{kind,reason,type,paid,rate:paid?0:keep?prev.rate:p.rate,currency:keep?prev.currency:p.currency}:{kind,reason};
  }
  sh.overrides=changes;
}
export function shiftOn(dayIso) {
  const base = baseShift(dayIso);
  if (!base) return null;
  const o = overrides();
  if (!Object.keys(o).length && !store.state.settings.shift.periods?.length) return base;
  // النوع الفعلي لكل يوم، وطول «المرحلة» الحقيقية بعد الإجازات (مثلاً شغل يومين ← إجازة 3 ← شغل يومين)
  const kindOf = (d) => {const b=baseShift(d);return b&&(o[d]?.kind||b.kind)};
  const k = kindOf(dayIso);
  let back = 0, fwd = 0;
  while (back < 40 && kindOf(addDays(dayIso, -(back + 1))) === k) back += 1;
  while (fwd < 40 && kindOf(addDays(dayIso, fwd + 1)) === k) fwd += 1;
  const ov = o[dayIso]?.kind===base.kind?null:o[dayIso];
  return {
    ...base, kind: k, index: back, dayNo: back + 1, length: back + fwd + 1, first: back === 0, last: fwd === 0,
    override: Boolean(ov), leave: Boolean(ov) && k === 'home', extra: Boolean(ov) && k === 'work', reason: ov?.reason || '',
  };
}
export function baseShift(dayIso,settings) {
  const sh = scheduleAt(dayIso,settings);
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
