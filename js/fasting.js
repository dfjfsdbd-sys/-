// الصيام (السنن بالهجري)، القضاء (صلوات وأيام صيام بعدّاد)، والسنن الرواتب والنوافل
import { store } from './store.js';
import { addDays, hijriParts, weekday, daysBetween, daysText, inDaysText } from './dates.js';
import { logicalToday } from './prayer.js';
import { recordPayment, dueDates, prayerBalance } from './qada.js';
import { setPoints } from './settlement.js';
import { validDay } from './qada.js';
import { award } from './rewards.js';

/* ---------- السنن ---------- */
export const SUNNAH_SLOTS = [
  { k: 'fajr_b', name: 'قبل الفجر', rak: 2, prayer: 'fajr' },
  { k: 'dhuhr_b', name: 'قبل الظهر', rak: 4, prayer: 'dhuhr' },
  { k: 'dhuhr_a', name: 'بعد الظهر', rak: 2, prayer: 'dhuhr' },
  { k: 'maghrib_a', name: 'بعد المغرب', rak: 2, prayer: 'maghrib' },
  { k: 'isha_a', name: 'بعد العشاء', rak: 2, prayer: 'isha' },
];
// قبليات مستحبّة (مش من الرواتب الـ12): بتطلع بنافذة الصلاة إذا التزمتها من صفحة السنن
export const EXTRA_SLOTS = [
  { k: 'asr_b', name: 'قبل العصر', rak: 4, prayer: 'asr', extra: true },
  { k: 'maghrib_b', name: 'قبل المغرب', rak: 2, prayer: 'maghrib', extra: true },
  { k: 'isha_b', name: 'قبل العشاء', rak: 2, prayer: 'isha', extra: true },
];
// القبلية لكل صلاة (للتذكير بعد الأذان): المؤكّدة الفجر والظهر
export const QABLIYYA = { fajr: { rak: 2, strong: true }, dhuhr: { rak: 4, strong: true }, asr: { rak: 4 }, maghrib: { rak: 2 }, isha: { rak: 2 } };
export function sunnahRemindCfg() {
  const s = store.state.settings.sunnahRemind || {};
  return { on: true, min: 5, ...s, prayers: { fajr: true, dhuhr: true, asr: false, maghrib: false, isha: false, ...(s.prayers || {}) } };
}
export function setSunnahRemind(patch) { store.update((s) => { s.settings.sunnahRemind = { ...sunnahRemindCfg(), ...patch }; }); }
export const NAWAFIL = [{ k: 'duha', name: 'الضحى', icon: 'sun' }, { k: 'witr', name: 'الوتر', icon: 'moon' }, { k: 'qiyam', name: 'قيام الليل', icon: 'star' }];
export function sunnahOn(day) {
  const s = store.state.sunnah?.[day] || {};
  const legacy = store.state.prayers.log?.[day] || {};
  // النسخة القديمة: «صلّيت السنّة الراتبة» لكل صلاة
  const out = { ...s };
  for (const sl of SUNNAH_SLOTS) if (out[sl.k] == null && legacy[`${sl.prayer}_s`] && SUNNAH_SLOTS.find((x) => x.prayer === sl.prayer) === sl) out[sl.k] = true;
  return out;
}
export function toggleSunnahSlot(day, k) {
  const on = !sunnahOn(day)[k];
  store.update((s) => { s.sunnah = s.sunnah || {}; s.sunnah[day] = { ...(s.sunnah[day] || {}), [k]: on }; });
  if (on) award(`sunnah:${day}:${k}`, 1, 'سنّة', day);
  return on;
}
export const rakaatOn = (day) => { const s = sunnahOn(day); return SUNNAH_SLOTS.reduce((a, x) => a + (s[x.k] ? x.rak : 0), 0); };
export function sunnahStreak(today = logicalToday()) {
  let d = rakaatOn(today) >= 12 ? today : addDays(today, -1);
  let n = 0;
  while (rakaatOn(d) >= 12 && n < 400) { n += 1; d = addDays(d, -1); }
  return n;
}

/* ---------- الصيام ---------- */
const fcfg = () => ({ monThu: false, white: true, special: true, remind: true, ...(store.state.fasting || {}) });
export const fastingCfg = fcfg;
export function setFastingCfg(patch) { store.update((s) => { s.fasting = { ...fcfg(), ...patch, log: s.fasting?.log || {} }; }); }
// شو سبب صيام هاليوم (إن وجد)؟ forbidden = يوم ما بيجوز صيامه
export function fastInfo(day) {
  const c = fcfg();
  const hp = hijriParts(day);
  if (!hp) return { reasons: [], forbidden: false };
  const { month: m, day: d } = hp;
  if ((m === 10 && d === 1) || (m === 12 && d >= 10 && d <= 13)) return { reasons: [], forbidden: true, why: m === 10 ? 'عيد الفطر' : d === 10 ? 'عيد الأضحى' : 'أيام التشريق' };
  const reasons = [];
  if (m === 9) reasons.push({ k: 'ramadan', name: 'رمضان', must: true });
  if (c.special) {
    if (m === 12 && d === 9) reasons.push({ k: 'arafah', name: 'يوم عرفة' });
    if (m === 1 && (d === 9 || d === 10)) reasons.push({ k: 'ashura', name: d === 10 ? 'عاشوراء' : 'تاسوعاء' });
    if (m === 10 && d >= 2) { const n = shawwalCount(day); if (n < 6) reasons.push({ k: 'shawwal', name: `الست من شوال (${n} من 6)` }); }
  }
  if (c.white && d >= 13 && d <= 15 && m !== 9) reasons.push({ k: 'white', name: 'الأيام البيض' });
  if (c.monThu && m !== 9) { const wd = weekday(day); if (wd === 1) reasons.push({ k: 'mon', name: 'الاثنين' }); if (wd === 4) reasons.push({ k: 'thu', name: 'الخميس' }); }
  const record=fastRecord(day);
  if (record?.type && Object.hasOwn(FAST_TYPES,record.type) && (record.automatic!==true || !reasons.length)) {
    return { reasons:[{k:record.type,name:FAST_TYPES[record.type],must:record.type==='ramadan'}], forbidden:false, hijri:hp };
  }
  return { reasons, forbidden:false, hijri:hp };
}

export const FAST_TYPES = { voluntary:'تطوّع', qada:'قضاء', ramadan:'رمضان', vow:'نذر' };
export const FAST_STATES = { planned:'ناوي أصوم', active:'صائم الآن', done:'أتممت', missed:'لم أصم', stopped:'لم أكمل' };
export const fastComplete = e => e===true || e?.status==='done';
export const fastRecord = day => {
  const e=store.state.fasting.log[day];
  return e===true ? {status:'done'} : e || null;
};
export const fastedOn = day => fastComplete(store.state.fasting.log[day]);

// رصيد القضاء ومهمة اليوم والمكافأة جزء من نفس معاملة الحفظ.
export function applyFast(s,day,next) {
  if(!validDay(day) || (next && next!==true && (!Object.hasOwn(FAST_STATES,next.status) ||
      !Object.hasOwn(FAST_TYPES,next.type) || (next.debited && (next.status!=='done'||next.type!=='qada'))))) throw new Error('invalid-fast');
  const old=s.fasting.log[day];
  const delta=Number(!!old?.debited)-Number(!!next?.debited);
  if(delta){
    const balance=Number(s.qada.fasts || 0);
    if(!Number.isSafeInteger(balance)||balance+delta<0) throw new Error('balance');
    s.qada.fasts=balance+delta;
    (s.qada.log ||= []).push({d:day,kind:'fast',delta,linked:true,at:Date.now()});
  }
  if(next) s.fasting.log[day]=next; else delete s.fasting.log[day];
  if(s.dayMarks?.[day]) delete s.dayMarks[day].fast;
  setPoints(s,'fast:'+day,fastComplete(next)?15:0,'صيام',day);
  setPoints(s,'qada:fast:'+day,next?.debited?2:0,'قضاء',day);
}
export async function saveFast(day,next,expected=fastRecord(day)) {
  if(JSON.stringify(expected)!==JSON.stringify(fastRecord(day))) throw new Error('changed');
  if(next && (fastInfo(day).forbidden || (day>logicalToday() && next.status!=='planned'))) throw new Error('date');
  const previous=store.state.fasting.log[day];
  const saved=next?{...next,at:Date.now()}:null;
  await store.checkedEdit(s=>applyFast(s,day,saved));
  return async()=>{
    if(JSON.stringify(saved)!==JSON.stringify(fastRecord(day))) throw new Error('changed');
    await store.checkedEdit(s=>applyFast(s,day,previous));
  };
}
function shawwalCount(day) {
  const hp = hijriParts(day);
  if (!hp) return 0;
  let n = 0;
  for (let i = 1; i <= 30; i++) { const d = addDays(day, -i); const p = hijriParts(d); if (!p || p.month !== 10 || p.year !== hp.year) break; if (fastedOn(d) && (!fastRecord(d).type || fastRecord(d).type==='voluntary')) n += 1; }
  return n;
}
export function upcomingFasts(today = logicalToday(), n = 4) {
  const out = [];
  for (let i = 0; i < 60 && out.length < n; i++) {
    const d = addDays(today, i);
    const f = fastInfo(d);
    if (f.reasons.length) out.push({ d, ...f });
  }
  return out;
}
export const monthFasts = (monthKey) => Object.keys(store.state.fasting?.log || {}).filter((d) => d.startsWith(monthKey) && fastedOn(d)).length;

/* ---------- القضاء ---------- */
export const QADA_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const qd = () => ({ prayers: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, fasts: 0, log: [], ...(store.state.qada || {}) });
// نكتب التعديلات على الرصيد الأصلي فقط حتى لا نكرّر الصلوات غير المسجلة.
export const qada = (today = logicalToday()) => ({...qd(), ...prayerBalance(store.state,today)});
export function qadaAdd(kind, delta, day = logicalToday()) {
  if (kind !== 'fast' && delta < 0) {
    const date = dueDates(store.state, kind, day)[0] || null;
    return store.update(s => recordPayment(s, kind, date, day));
  }
  store.update(s => {
    s.qada = qd();
    if (kind === 'fast') s.qada.fasts = Math.max(0, (s.qada.fasts || 0) + delta);
    else s.qada.prayers[kind] = Math.max(0, (s.qada.prayers[kind] || 0) + delta);
    s.qada.log = [...(s.qada.log || []).slice(-199), { d: day, kind, delta }];
  });
  if (delta < 0) award(`qada:${day}:${kind}:${Date.now()}`, 2, 'قضاء', day);
}
export const qadaAutoOn = () => store.state.settings.qadaAuto !== false;
// صلوات مبارح اللي ما انسجّلت (منسأل عنها مرة وحدة، وبس إذا إنت عم تسجّل صلواتك عادةً)
export function unloggedAsk(today = logicalToday()) {
  if (!qadaAutoOn()) return null;
  const y = addDays(today, -1);
  if (store.state.qada?.asked?.[y]) return null;
  const balance = qada(today);
  const keys = QADA_PRAYERS.filter(k => !store.state.prayers.log[y]?.[k] && balance.dates[k].includes(y));
  return keys.length ? { day: y, keys } : null;
}
export function markAsked(day) {
  store.update((s) => {
    s.qada = qd();
    const keep = addDays(logicalToday(), -30);
    s.qada.asked = { ...Object.fromEntries(Object.entries(s.qada.asked || {}).filter(([d]) => d >= keep)), [day]: true };
  });
}
export const qadaPrayersTotal = (today = logicalToday()) => Object.values(qada(today).prayers).reduce((a, b) => a + b, 0);
export function qadaPlanText(today, ramadanDate) {
  const out = [];
  const p = qadaPrayersTotal();
  if (p) out.push(`إذا قضيت صلاة مع كل فرض بتخلص الصلوات خلال ${daysText(Math.ceil(p / 5))}`);
  const f = qd().fasts;
  if (f && ramadanDate) {
    const days = daysBetween(today, ramadanDate);
    const every = Math.max(1, Math.floor(days / f));
    if (days > 0) out.push(`صيام: رمضان ${inDaysText(days)} — يوم ${every === 1 ? 'كل يوم' : every === 2 ? 'كل يومين' : `كل ${daysText(every)}`}`);
  }
  return out;
}
