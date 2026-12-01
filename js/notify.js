// التذكيرات: إشعار من التطبيق وهو مفتوح أو بالخلفية القريبة، ولأي مهمة بساعة: «أضف لتقويم جوجل» (تذكير مضمون حتى والتطبيق مسكّر)
import { store } from './store.js';
import { toast } from './ui.js';
import { logicalToday, adhanFor, PRAYER_NAMES } from './prayer.js';
import { tasksOn, isDoneOn } from './tasks.js';
import { addDays, parseISO, toMin, fromMin, time12 } from './dates.js';
import { sleepCfg, sleepTimes } from './sleep.js';
import { fastingCfg, fastInfo, sunnahRemindCfg, QABLIYYA, sunnahOn, qada } from './fasting.js';
import { prayerOn } from './worship.js';
import { KH_PRAYERS, khushuOn, khushuRemindOn, khushuText } from './khushu.js';

const pad = (n) => String(n).padStart(2, '0');
function stamp(dayIso, hhmm, plusMin = 0) {
  const d = parseISO(dayIso);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m + plusMin, 0, 0);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}
export function googleCalendarUrl(t, day) {
  const date = t.date || day;
  const start = stamp(date, t.time);
  const end = stamp(date, t.time, Math.max(15, t.estimate || 30));
  const p = new URLSearchParams({ action: 'TEMPLATE', text: t.title, dates: `${start}/${end}`, details: t.notes || 'من تطبيقي' });
  if (t.recur?.type === 'daily') p.set('recur', 'RRULE:FREQ=DAILY');
  if (t.recur?.type === 'weekly' && t.recur.days?.length) p.set('recur', `RRULE:FREQ=WEEKLY;BYDAY=${t.recur.days.map((d) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(',')}`);
  if (t.recur?.type === 'monthly') p.set('recur', 'RRULE:FREQ=MONTHLY');
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export const notifySupported = () => 'Notification' in window;
export async function askPermission() {
  if (!notifySupported()) return false;
  if (Notification.permission === 'granted') return true;
  const r = await Notification.requestPermission();
  return r === 'granted';
}
async function show(title, body, tag) {
  try {
    if (notifySupported() && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg) { reg.showNotification(title, { body, tag, icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar' }); return; }
      new Notification(title, { body, tag, dir: 'rtl' });
      return;
    }
  } catch { /* */ }
  if (document.visibilityState === 'visible') toast(`${title}${body ? ` — ${body}` : ''}`, { kind: 'gold', duration: 7000 });
}

const fired = new Set();
let timer = 0;
// كل دقيقة: شو مستحق خلال الدقيقة الجاية؟
function tick() {
  const s = store.state.settings.notify || {};
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const cal = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const day = logicalToday(now);
  if (s.tasks !== false) {
    for (const d of new Set([day, cal])) {
      for (const t of tasksOn(d)) {
        if (t.remind == null || !t.time || isDoneOn(t, d)) continue;
        let at = toMin(t.time) - (t.remind || 0);
        let atDay = d;
        while (at < 0) { at += 1440; atDay = addDays(atDay, -1); }
        const key = `t:${t.id}:${d}`;
        if (atDay === cal && Math.abs(at - nowMin) <= 1 && !fired.has(key)) { fired.add(key); show(t.title, t.remind ? `بعد ${t.remind >= 60 ? `${t.remind / 60} ساعة` : `${t.remind} دقيقة`}` : 'هلق وقتها', key); }
      }
    }
  }
  // وقت النوم: «نام هلّق لتلحق الفجر» (محسوب من فجر بكرة)
  const sl = sleepCfg();
  if (sl.remind !== false) {
    const st = sleepTimes(day);
    const at = parseISO(day);
    at.setMinutes(st.bed);
    const key = `s:${day}`;
    if (Math.abs(now - at) <= 60000 && !fired.has(key)) {
      fired.add(key);
      show('نام هلّق لتلحق الفجر', `الفجر ${time12(fromMin(st.fajr))} · لا تنسى أذكار النوم`, key);
    }
  }
  // الليلة اللي قبل صيام سنّة: الساعة 9 بالليل
  if (fastingCfg().remind !== false && nowMin >= 21 * 60 && nowMin <= 21 * 60 + 1) {
    const tm = addDays(day, 1);
    const fi = fastInfo(tm);
    const key = `f:${tm}`;
    if (fi.reasons.length && !fired.has(key)) { fired.add(key); show(`بكرة صيام ${fi.reasons.map((r) => r.name).join(' و')}`, 'لا تنسى السحور ونيّة الصيام', key); }
  }
  // بعد الأذان بكم دقيقة: «صلّي القبلية بالبيت وانزل عالجامع»، ومعها «عليك قضاء» إذا في
  {
    const sr = sunnahRemindCfg();
    const qp = store.state.settings.qadaRemind !== false ? qada().prayers : {};
    for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      // الفجر بيصير قبل ما يبلّش اليوم المنطقي (بعد الفجر بنص ساعة)، فيومه هو اليوم بالتقويم
      const pd = k === 'fajr' ? cal : day;
      const a = adhanFor(pd);
      if (!a[k] || (toMin(a[k]) + (sr.min || 5)) % 1440 !== nowMin || prayerOn(pd, k)) continue;
      const q = QABLIYYA[k];
      const key = `q:${pd}:${k}`;
      if (sr.on && sr.prayers[k] && !sunnahOn(pd)[`${k}_b`] && !fired.has(key)) {
        fired.add(key);
        show(`أذّن ${PRAYER_NAMES[k]}`, `صلّي القبلية (${q.rak === 2 ? 'ركعتين' : `${q.rak} ركعات`}) بالبيت، وانزل عالجامع تلحق الجماعة.`, key);
      }
      const qk = `qd:${pd}:${k}`;
      if (qp[k] > 0 && !fired.has(qk)) { fired.add(qk); show(`عليك قضاء ${PRAYER_NAMES[k]}`, 'صلّيه بعد الفرض — ما بياخد غير 5 دقايق.', qk); }
    }
  }
  // تذكير الخشوع: قبل الأذان بعشر دقايق، بآية أو حديث صحيح
  if (khushuOn() && khushuRemindOn()) {
    for (const k of KH_PRAYERS) {
      const pd = k === 'fajr' ? cal : day;
      const a = adhanFor(pd);
      if (!a[k] || (toMin(a[k]) - 10 + 1440) % 1440 !== nowMin || prayerOn(pd, k)) continue;
      const key = `kh:${pd}:${k}`;
      if (fired.has(key)) continue;
      fired.add(key);
      const { text } = khushuText(pd, k);
      show(`${PRAYER_NAMES[k]} بعد 10 دقايق — استحضر الخشوع`, `${text.t.replace(/[«»]/g, '').slice(0, 120)} (${text.src})`, key);
    }
  }
  if (s.prayers) {
    const a = adhanFor(cal);
    for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const key = `p:${cal}:${k}`;
      if (a[k] && toMin(a[k]) === nowMin && !fired.has(key)) { fired.add(key); show(`أذان ${PRAYER_NAMES[k]}`, 'حيّ على الصلاة', key); }
    }
  }
}
export function startReminders() {
  clearInterval(timer);
  timer = setInterval(tick, 30000);
  tick();
}
