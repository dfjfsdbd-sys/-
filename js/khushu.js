// الخشوع بالصلاة: بعد كل صلاة «كيف كان خشوعك؟» بخمس درجات، تذكير قبل الصلاة الجاية بآية أو حديث صحيح،
// وتطوّر أسبوع بأسبوع بدرجات بتطلعها شوي شوي.
import { store } from './store.js';
import { addDays, toMin } from './dates.js';
import { adhanFor, logicalToday } from './prayer.js';
import { prayerOn } from './worship.js';

export const KH_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const KH_LEVELS = [
  { n: 1, name: 'مشتّت', icon: 'wind', pct: 20 },
  { n: 2, name: 'قليل', icon: 'cloud', pct: 40 },
  { n: 3, name: 'نص نص', icon: 'circle-half-stroke', pct: 60 },
  { n: 4, name: 'منيح', icon: 'sun', pct: 80 },
  { n: 5, name: 'حاضر', icon: 'heart', pct: 100 },
];
// أهداف الدرجات: بتطلع درجة لما توصل الهدف 3 أيام بالأسبوع
export const KH_TARGETS = [40, 50, 65, 75, 85, 95];

export const khushuOn = () => store.state.settings.khushuOff !== true;
export const khushuSunnahOn = () => store.state.settings.khushuSunnah === true;
export const khushuRemindOn = () => store.state.settings.khushuRemindOff !== true;
export const khushuOf = (day, k) => store.state.khushu?.[day]?.[k] ?? null;
export function setKhushu(day, k, n) {
  store.update((s) => { s.khushu = s.khushu || {}; s.khushu[day] = { ...(s.khushu[day] || {}), [k]: n }; });
}
const pctOf = (n) => (n ? KH_LEVELS[n - 1].pct : null);

// متوسط يوم (الفروض بس) بالمية
export function dayPct(day) {
  const v = KH_PRAYERS.map((k) => khushuOf(day, k)).filter((n) => n);
  return v.length ? Math.round(v.reduce((a, n) => a + pctOf(n), 0) / v.length) : null;
}
function avgOver(days, keyFilter = KH_PRAYERS) {
  const v = [];
  for (const d of days) for (const k of keyFilter) { const n = khushuOf(d, k); if (n) v.push(pctOf(n)); }
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}
const lastDays = (end, n) => Array.from({ length: n }, (_, i) => addDays(end, -i));
export const weekPct = (today) => avgOver(lastDays(today, 7));
export const prevWeekPct = (today) => avgOver(lastDays(addDays(today, -7), 7));
export function weeksTrend(today, n = 5) {
  return Array.from({ length: n }, (_, i) => avgOver(lastDays(addDays(today, -7 * (n - 1 - i)), 7)));
}
export function perPrayer(today, n = 14) {
  return Object.fromEntries(KH_PRAYERS.map((k) => [k, avgOver(lastDays(today, n), [k])]));
}
export const ratedCount = (today, n = 7) => lastDays(today, n).reduce((a, d) => a + KH_PRAYERS.filter((k) => khushuOf(d, k)).length, 0);

// الدرجة: كل ما توصل الهدف 3 أيام بآخر أسبوع، بتطلع وحدة
export function khushuLevel(today) {
  let lv = Math.min(store.state.settings.khushuLevel || 0, KH_TARGETS.length - 1);
  const target = KH_TARGETS[lv];
  const met = lastDays(today, 7).filter((d) => (dayPct(d) ?? 0) >= target).length;
  if (met >= 3 && lv < KH_TARGETS.length - 1 && store.state.settings.khushuLevelAt !== today) {
    lv += 1;
    store.update((s) => { s.settings.khushuLevel = lv; s.settings.khushuLevelAt = today; }, { silent: true });
    return { lv, target: KH_TARGETS[lv], met: 0, up: true };
  }
  return { lv, target, met, up: false };
}

/* ---------- التذكير: آيات وأحاديث صحيحة بمصادرها، وأفكار عملية ---------- */
export const KH_TEXTS = [
  { t: 'قَدْ أَفْلَحَ الْمُؤْمِنُونَ ۝ الَّذِينَ هُمْ فِي صَلَاتِهِمْ خَاشِعُونَ', src: 'المؤمنون: 1–2', q: true },
  { t: 'وَاسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ ۚ وَإِنَّهَا لَكَبِيرَةٌ إِلَّا عَلَى الْخَاشِعِينَ', src: 'البقرة: 45', q: true },
  { t: 'حَافِظُوا عَلَى الصَّلَوَاتِ وَالصَّلَاةِ الْوُسْطَىٰ وَقُومُوا لِلَّهِ قَانِتِينَ', src: 'البقرة: 238', q: true },
  { t: 'وَأَقِمِ الصَّلَاةَ لِذِكْرِي', src: 'طه: 14', q: true },
  { t: '«الإحسان أن تعبد الله كأنك تراه، فإن لم تكن تراه فإنه يراك»', src: 'متفق عليه' },
  { t: '«ما من امرئ مسلم تحضره صلاة مكتوبة، فيحسن وضوءها وخشوعها وركوعها، إلا كانت كفّارة لما قبلها من الذنوب ما لم يؤتِ كبيرة»', src: 'رواه مسلم' },
  { t: '«إذا قمت في صلاتك فصلِّ صلاة مودِّع»', src: 'رواه أحمد وابن ماجه، وحسّنه الألباني' },
  { t: '«إن الرجل لينصرف وما كُتب له إلا عُشر صلاته، تُسعها، ثُمنها… نصفها»', src: 'رواه أبو داود، وصحّحه الألباني' },
  { t: '«أقرب ما يكون العبد من ربه وهو ساجد، فأكثروا الدعاء»', src: 'رواه مسلم' },
  { t: '«قسمتُ الصلاة بيني وبين عبدي نصفين، ولعبدي ما سأل» — فإذا قال: الحمد لله رب العالمين، قال الله: حمدني عبدي', src: 'حديث قدسي، رواه مسلم' },
];
export const KH_TIPS = [
  'وقّف قبل التكبير ثانيتين، وتذكّر إنك واقف قدّام الله.',
  'بالفاتحة وقّف بعد كل آية — الله عم يردّ عليك: «حمدني عبدي».',
  'اقرا سورة بتعرف معناها، أو اقرا تفسيرها قبل الصلاة.',
  'طوّل السجود شوي، وادعي بشي بدك ياه من قلبك.',
  'بعّد الهاتف، وصلّي بمكان هادي.',
  'اتوضّى بتأنّي — الوضوء بداية الخشوع.',
  'حرّك عيونك لمكان السجود بس، وما تتلفّت.',
];
const dayIndex = (day) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000);
export function khushuText(day, key) { const i = dayIndex(day) * 5 + KH_PRAYERS.indexOf(key); return { text: KH_TEXTS[((i % KH_TEXTS.length) + KH_TEXTS.length) % KH_TEXTS.length], tip: KH_TIPS[((i % KH_TIPS.length) + KH_TIPS.length) % KH_TIPS.length] }; }

// تذكير قبل الصلاة الجاية: من ربع ساعة قبل الأذان لـ 25 دقيقة بعده، إذا لسّا ما سجّلتها
export function khushuReminder(day = logicalToday(), now = new Date()) {
  if (!khushuOn() || !khushuRemindOn()) return null;
  const a = adhanFor(day);
  let nowMin = now.getHours() * 60 + now.getMinutes();
  if (nowMin < toMin(a.fajr) - 90) nowMin += 1440; // بعد نص الليل: لسّا نفس اليوم المنطقي
  for (const key of KH_PRAYERS) {
    const t = toMin(a[key]);
    if (nowMin >= t - 15 && nowMin <= t + 25 && !prayerOn(day, key)) {
      const i = KH_PRAYERS.indexOf(key);
      let prev = null;
      for (let j = i - 1; j >= 0; j--) { const n = khushuOf(day, KH_PRAYERS[j]); if (n) { prev = { key: KH_PRAYERS[j], n }; break; } }
      return { key, mins: t - nowMin, prev, ...khushuText(day, key) };
    }
  }
  return null;
}
