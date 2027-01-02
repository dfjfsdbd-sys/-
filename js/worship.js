// العبادات: سجلّ الصلوات، الأذكار، ورد القرآن والختمات، والحفظ
import { store, uid } from './store.js';
import { award, revoke, POINTS } from './rewards.js';
import { PRAYERS, logicalToday } from './prayer.js';
export * from './adhkar.js';
import { TOTAL_PAGES } from './data/quran-meta.js';
import { addDays, daysBetween } from './dates.js';
import { changePrayer } from './qada.js';
import { correctDay, prayed } from './settlement.js';

/* ---------- الصلوات ---------- */
export const PRAYER_STATUS = {
  jamaah: { label: 'جماعة', short: 'جماعة', tint: 'mint', pts: POINTS.prayerJamaah },
  ontime: { label: 'بوقتها', short: 'بوقتها', tint: 'sky', pts: POINTS.prayer },
  late: { label: 'متأخرة', short: 'متأخرة', tint: 'amber', pts: 1 },
  qada: { label: 'قُضيت', short: 'قُضيت', tint: 'amber', pts: 0 },
  sunnah: { label: 'بوقتها', short: 'بوقتها', tint: 'sky', pts: POINTS.prayer },
  missed: { label: 'فاتتني', short: 'فاتت', tint: 'coral', pts: 0 },
};
export const prayerOn = (day, key) => store.state.prayers.log?.[day]?.[key] || null;
// بترجع 'added' إذا الفايتة انضافت للقضاء لحالها، أو 'removed' إذا انشالت منه
export function setPrayer(day, key, status) {
  if (status === 'qada') return null;
  return store.update(s => changePrayer(s, day, key, status || null, logicalToday()));
}
export function prayerSunnah(day, key) { return Boolean(store.state.prayers.log?.[day]?.[`${key}_s`]); }
export function toggleSunnah(day, key) {
  store.update((s) => {
    s.prayers.log[day] = s.prayers.log[day] || {};
    s.prayers.log[day][`${key}_s`] = !s.prayers.log[day][`${key}_s`];
  });
}
export function prayersDone(day) {
  return PRAYERS.filter((k) => prayed(prayerOn(day, k))).length;
}

/* ---------- القرآن ---------- */
export const quranPage = () => store.state.quran.page || 1;
export function pagesReadOn(day) { return store.state.quran.log?.[day]?.pages || 0; }
// تسجيل قراءة: وصلت للصفحة n (أو قرأت عدداً من الصفحات)
export function readQuranTo(day, toPage) {
  const from = quranPage();
  let pages = toPage - from + 1;
  if (toPage < from) pages = 0;
  if (pages <= 0) return 0;
  let finished = false;
  store.update((s) => {
    const q = s.quran;
    q.log[day] = q.log[day] || { pages: 0 };
    q.log[day].planned ??= plannedPages(day,s);
    q.log[day].pages += pages;
    q.log[day].to = toPage;
    q.page = toPage + 1;
    if (q.page > TOTAL_PAGES) {
      finished = true;
      q.page = 1;
      const n = (q.khatmas?.length || 0) + 1;
      q.khatmas.push({ id: uid('kh'), n, done: true, end: day, start: q.currentStart || null });
      q.currentStart = addDays(day, 1);
    }
    if (!q.currentStart) q.currentStart = day;
    correctDay(s, day, ['quran'], logicalToday(), { replaceCheck:true });
  });
  award(`quran:${day}:${toPage}`, pages * POINTS.quranPage, `قرآن ${pages} صفحة`, day);
  if (finished) rollPlan(day);
  return finished ? -1 : pages;
}
// تراجع عن قراءة وحدة بعينها (زر «تراجع» بعد ما تعلّم الورد تمّ)
export function unreadQuran(day, pages, toPage) {
  if (!pages || pages < 0) return;
  store.update((s) => {
    const q = s.quran, l = q.log?.[day];
    if (!l) return;
    l.pages = Math.max(0, (l.pages || 0) - pages);
    if (!l.pages) delete q.log[day]; else l.to = toPage - pages;
    q.page = Math.max(1, toPage - pages + 1);
    correctDay(s, day, ['quran'], logicalToday(), { replaceCheck:true });
  });
  revoke(`quran:${day}:${toPage}`);
}
export function addQuranPages(day, n) { return readQuranTo(day, Math.min(TOTAL_PAGES, quranPage() + n - 1)); }
export function undoQuranDay(day) {
  const log = store.state.quran.log?.[day];
  if (!log?.pages) return;
  store.update((s) => {
    s.quran.page = Math.max(1, (s.quran.page || 1) - log.pages);
    delete s.quran.log[day];
    correctDay(s, day, ['quran'], logicalToday(), { replaceCheck:true });
  });
  for (const e of [...store.state.rewards.ledger]) if (e.k.startsWith(`quran:${day}:`)) revoke(e.k);
}
export function quranStats(today) {
  const q = store.state.quran;
  const page = q.page || 1;
  const read = page - 1;
  const daily = store.state.settings.quranDaily || 10;
  const left = TOTAL_PAGES - read;
  // متوسط آخر 14 يوماً لتوقّع الختم
  let sum = 0;
  for (let i = 0; i < 14; i++) sum += pagesReadOn(addDays(today, -i));
  const avg = sum / 14;
  const pace = Math.max(avg, 0.0001);
  const etaDays = avg > 0 ? Math.ceil(left / pace) : null;
  return { page, read, left, pct: read / TOTAL_PAGES, daily, todayPages: pagesReadOn(today), avg, etaDays, eta: etaDays != null ? addDays(today, etaDays) : null, khatmas: (q.khatmas || []).length, daysToGoal: Math.ceil(left / daily) };
}
/* ---------- خطة الختمة ---------- */
// plan: { mode: 'days' | 'month', days, perMonth, start, end, startPage, n }
// ورد اليوم = الباقي من الختمة (من مكانك ببداية اليوم) ÷ الأيام الباقية للموعد.
// إذا ما كمّلت، بكرة بينحسب من جديد فالباقي بيتوزّع لحاله.
export const khatmaDuration = (plan) => (plan.mode === 'month' ? Math.max(3, Math.floor(30 / Math.max(1, plan.perMonth || 1))) : Math.max(1, plan.days || 7));
export function setKhatmaPlan({ mode = 'days', days = 7, perMonth = 4, fromStart = true }, today = logicalToday()) {
  const plan = { mode, days, perMonth, start: today, n: 1 };
  plan.end = addDays(today, khatmaDuration(plan) - 1);
  store.update((s) => {
    if (fromStart && (s.quran.page || 1) !== 1) {
      // البداية من أول المصحف: منحفظ وين كنت كختمة ناقصة ما بتنحسب
      s.quran.page = 1;
    }
    plan.startPage = s.quran.page || 1;
    s.quran.plan = plan;
    s.quran.core = s.quran.core ?? true;
  });
}
export function clearKhatmaPlan() { store.update((s) => { s.quran.plan = null; }); }
// حصة التاريخ من الخطة الأصلية، بلا تكرار المتأخرات.
export function plannedPages(day, s=store.state) {
  const q=s.quran, p=q.plan;
  const fixed = Number(q.log?.[day]?.planned);
  if (fixed > 0) return fixed;
  if (p && day>=p.start && day<=p.end) {
    const pages=TOTAL_PAGES-Math.max(1,Number(p.startPage)||1)+1;
    const duration=Math.max(1,daysBetween(p.start,p.end)+1);
    const i=daysBetween(p.start,day);
    return Math.ceil((i+1)*pages/duration)-Math.ceil(i*pages/duration);
  }
  return Math.max(0,Number(s.settings.quranDaily) || 0);
}
export function wirdToday(today = logicalToday()) {
  const q = store.state.quran;
  const read = pagesReadOn(today);
  const nowPage = q.page || 1;
  const dayStart = Math.max(1, nowPage - read);
  const plan = q.plan || null;
  let target;
  let daysLeft = null;
  if (plan) {
    daysLeft = Math.max(1, daysBetween(today, plan.end) + 1);
    const remaining = TOTAL_PAGES - dayStart + 1;
    target = Math.max(1, Math.ceil(remaining / daysLeft));
  } else target = store.state.settings.quranDaily || 10;
  const to = Math.min(TOTAL_PAGES, dayStart + target - 1);
  const overall = (nowPage - 1) / TOTAL_PAGES;
  // متوقّع الختم على سرعة آخر أسبوع
  let sum = 0; for (let i = 1; i <= 7; i++) sum += pagesReadOn(addDays(today, -i));
  const avg = (sum + read) / 7.5;
  const eta = avg > 0 ? addDays(today, Math.ceil((TOTAL_PAGES - nowPage + 1) / avg)) : null;
  return { from: dayStart, to, target, read, done: read >= target, nowPage, plan, daysLeft, overall, eta, monthCount: plan?.mode === 'month' ? plan.perMonth : null };
}
// بعد ما تخلص ختمة: إذا الخطة شهرية بتبلّش الختمة الجاية لحالها
function rollPlan(day) {
  const plan = store.state.quran.plan;
  if (!plan) return;
  store.update((s) => {
    if (plan.mode === 'month') {
      const next = { ...plan, n: (plan.n || 1) + 1, start: addDays(day, 1), startPage: 1 };
      next.end = addDays(next.start, khatmaDuration(next) - 1);
      s.quran.plan = next;
    } else s.quran.plan = { ...plan, done: true, end: day };
  });
}

export function quranStreak(today) {
  let n = 0, d = pagesReadOn(today) ? today : addDays(today, -1);
  for (let i = 0; i < 400; i++) { if (pagesReadOn(d) > 0) { n += 1; d = addDays(d, -1); } else break; }
  return n;
}

/* ---------- الحفظ ---------- */
// كل عنصر حفظ: سورة أو صفحات، فيه وحدات، لكل وحدة: جديد/قيد الحفظ/محفوظ، وآخر مراجعة
export function hifzDue(today) {
  const out = [];
  for (const h of store.state.quran.hifz || []) {
    for (const u of h.units || []) {
      if (u.mastery >= 100 && u.lastReview) {
        const gap = daysBetween(u.lastReview, today);
        const interval = Math.min(30, 2 ** Math.min(5, u.reviews || 0));
        if (gap >= interval) out.push({ h, u, gap });
      }
    }
  }
  return out;
}
