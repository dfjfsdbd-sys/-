import { uid } from './store.js';
import { PRAYERS } from './prayer.js';
import { parseISO, iso, addDays } from './dates.js';
import { PRAYERS_REQ, correctDay, setPoints, prayed } from './settlement.js';
import { POINTS } from './rewards.js';

export const prayerPoints = { jamaah: POINTS.prayerJamaah, ontime: POINTS.prayer, sunnah: POINTS.prayer, late: 1 };
export const validDay = day => typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && iso(parseISO(day)) === day;
export const received = (s, kind, day) => Object.values(s.qada.payments || {}).find(p => p.kind === kind && p.day === day);
const count = (s, kind) => Number(s.qada.prayers[kind]) || 0;

// الرصيد المعلّق مشتق من السجل. ما منكتب «فاتتني» لمجرد غياب التسجيل.
export function pendingPrayers(s, today) {
  const log = s.prayers.log;
  const result = Object.fromEntries(PRAYERS.map(k => [k, []]));
  const explicit = Object.keys(log).filter(d => d <= today && validDay(d) && PRAYERS.some(k => log[d]?.[k])).sort();
  for (const day of explicit) for (const k of PRAYERS) {
    if (log[day][k] === 'missed') result[k].push(day);
  }
  if (s.settings.qadaAuto !== false) {
    const c = s.commitment;
    // يشمل اليوم المنتهي ولو كان خاليًا بالكامل. لا نستنتج ديونًا قبل بدء الاستخدام.
    const floor = validDay(s.settings.appStartDay) ? s.settings.appStartDay :
      [explicit[0], c?.active && c.includePrayers !== false && c.startDate].filter(validDay).sort()[0];
    if (floor) {
      for (let d = floor; d < today; d = addDays(d, 1)) {
        const entry = s.commitLog[d];
        if (entry?.verdict?.items?.some(i => i.id === PRAYERS_REQ && i.ok) ||
            (entry?.checks?.[PRAYERS_REQ] && !PRAYERS.some(k => log[d]?.[k]))) continue;
        for (const k of PRAYERS) if (!log[d]?.[k]) result[k].push(d);
      }
    }
  }
  for (const dates of Object.values(result)) dates.sort();
  return result;
}

export function dueDates(s, kind, today) {
  return pendingPrayers(s, today)[kind];
}
export function prayerBalance(s, today) {
  const dates = pendingPrayers(s, today);
  const prayers = {};
  let pending = 0;
  for (const k of PRAYERS) {
    const recorded = dates[k].filter(d => s.prayers.log[d]?.[k] === 'missed').length;
    pending += dates[k].length - recorded;
    prayers[k] = dates[k].length + undated(s, k);
  }
  return {prayers, pending, dates};
}
export function undated(s, kind) {
  const auto = Object.keys(s.qada.auto || {}).filter(k => k.endsWith(':' + kind) && s.qada.auto[k]).length;
  return Math.max(0, count(s, kind) - auto);
}
function writePrayer(s, day, kind, status, today) {
  const row = (s.prayers.log[day] ||= {});
  if (status) row[kind] = status;
  else delete row[kind];
  setPoints(s, `prayer:${day}:${kind}`, prayerPoints[status] || 0, 'صلاة ' + kind, day);
  correctDay(s, day, [PRAYERS_REQ], today);
}
function log(s, record) {
  s.qada.log = [...(s.qada.log || []).slice(-199), record];
}

// التاريخ الأصلي يحدد اليوم الذي يُجبر، والتوقيت الفعلي يحدد متى تم القضاء.
export function recordPayment(s, kind, day, today, original = null) {
  if (!PRAYERS.includes(kind) || (day && (!validDay(day) || day > today))) throw new Error('date');
  const prev = day ? s.prayers.log[day]?.[kind] || null : null;
  if (prayed(prev) || (day && received(s, kind, day))) throw new Error('already-paid');
  const key = day + ':' + kind;
  const auto = !!s.qada.auto?.[key];
  const linked = day && dueDates(s, kind, today).includes(day);
  const debit = auto || (!linked && undated(s, kind) > 0);
  if (!debit && !linked) throw new Error('no-debt');
  if (debit && count(s, kind) < 1) throw new Error('no-debt');
  const payment = { id: original?.id || uid('qp'), day, kind, prev, auto, debit,
    paidDay: original?.paidDay || today, at: original?.at || Date.now() };
  (s.qada.payments ||= {})[payment.id] = payment;
  if (auto) delete s.qada.auto[key];
  if (debit) s.qada.prayers[kind] = count(s, kind) - 1;
  log(s, { d: payment.paidDay, kind, delta: debit ? -1 : 0, payment: payment.id, sourceDay: day });
  if (day) writePrayer(s, day, kind, 'qada', today);
  setPoints(s, 'qada:' + payment.id, 2, 'قضاء', payment.paidDay);
  return payment;
}

export function undoPayment(s, id, today) {
  const p = s.qada.payments?.[id];
  if (!p || (p.day && s.prayers.log[p.day]?.[p.kind] !== 'qada')) throw new Error('changed');
  delete s.qada.payments[id];
  if (p.auto) (s.qada.auto ||= {})[p.day + ':' + p.kind] = true;
  if (p.debit) s.qada.prayers[p.kind] = count(s, p.kind) + 1;
  log(s, { d: today, kind: p.kind, delta: p.debit ? 1 : 0, reversed: id, sourceDay: p.day });
  if (p.day) writePrayer(s, p.day, p.kind, p.prev, today);
  setPoints(s, 'qada:' + id, 0);
  return p;
}

export function changePrayer(s, day, kind, status, today) {
  if (!PRAYERS.includes(kind) || !validDay(day) || day > today) return null;
  let prev = s.prayers.log[day]?.[kind] || null;
  if (prev === status) return null;
  const payment = received(s, kind, day);
  if (payment) prev = undoPayment(s, payment.id, today).prev;
  const key = day + ':' + kind;
  const q = s.qada;
  let result = null;
  if (status === 'missed' && prev !== 'missed' && !q.auto?.[key]) {
    (q.auto ||= {})[key] = true;
    q.prayers[kind] = count(s, kind) + 1;
    log(s, { d: day, kind, delta: 1, auto: true });
    result = 'added';
  } else if (status !== 'missed' && q.auto?.[key]) {
    delete q.auto[key];
    q.prayers[kind] = Math.max(0, count(s, kind) - 1);
    log(s, { d: day, kind, delta: -1, auto: true });
    result = 'removed';
  }
  writePrayer(s, day, kind, status, today);
  return result;
}
