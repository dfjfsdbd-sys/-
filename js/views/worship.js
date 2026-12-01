// العبادات: الصلوات، شاشة الأذكار بالعدّاد، ورد القرآن والمصحف، والحفظ
import { h, icon, badge, ring, bar, fill, openSheet, toast, haptic, chips, toggleRow, openPicker, confirmSheet, segmented } from '../ui.js';
import { store, uid } from '../store.js';
import { kvGet, kvSet } from '../db.js';
import { logicalToday, adhanFor, nextPrayer, PRAYERS, PRAYER_NAMES, PERIOD_SKY } from '../prayer.js';
import { prayerOn, setPrayer, PRAYER_STATUS, prayersDone, prayerSunnah, toggleSunnah, adhkarList, allAdhkarLists, adhkarDone, setAdhkarDone, adhkarSettings, loadAdhkarSession, saveAdhkarSession, quranStats, quranPage, readQuranTo, addQuranPages, undoQuranDay, pagesReadOn, quranStreak, hifzDue } from '../worship.js';
import { SURAHS, TOTAL_PAGES, juzOfPage, surahOfPage, juzStart, pageLabel } from '../data/quran-meta.js';
import { addDays, dayLabel, shortDate, time12, daysText, pagesText, WEEK_SHORT, parseISO, countText, inDaysText, daysBetween } from '../dates.js';
import { secTitle } from './components.js';
import { award, POINTS } from '../rewards.js';
import { invalidateDay } from '../commit.js';
import { hifzToday, hifzStats } from '../hifz.js';
import { sunnahOn, toggleSunnahSlot, rakaatOn, fastInfo, upcomingFasts, qada, qadaAdd, qadaPrayersTotal } from '../fasting.js';
import { openCounter } from './duas.js';
import { khatmaPlanCard } from './khatma.js';
import { askCard, prayersText, slotsFor } from './prayers.js';
import { renderHifz, hifzActions } from './hifz.js';
import { KH_LEVELS, khushuOn, khushuSunnahOn, khushuOf, setKhushu } from '../khushu.js';

const ADHKAR_ID_ORDER = ['morning', 'evening', 'prayer', 'sleep', 'wake'];

/* ---------- الصفحة: أربع أقسام (الصلوات والسنن، القرآن والحفظ، الأذكار، الصيام) ---------- */
const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
export const khatmaOrd = (n) => ORD[n - 1] || `رقم ${n}`;
export const khatmasText = (n) => countText(n, ['ختمة', 'ختمتين', 'ختمات', 'ختمة']);
const QTAB_KEY = 'manz:quranTab';
export const quranTab = () => { try { return localStorage.getItem(QTAB_KEY) === 'hifz' ? 'hifz' : 'read'; } catch { return 'read'; } };
export function setQuranTab(v) { try { localStorage.setItem(QTAB_KEY, v); } catch { /* */ } }
export const yearGoal = (year) => store.state.quran.yearGoal?.[year] || 0;
const khatmasIn = (year) => (store.state.quran.khatmas || []).filter((k) => (k.end || '').startsWith(year)).length;
const tapCard = (onTap) => ({ role: 'button', tabindex: '0', onclick: onTap, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(); } } });
const secHead = (ic, title, sub, chev = true) => h('div', { class: 'wp-sh' }, h('span', { class: 'wp-si' }, icon(ic, 18)), h('span', { class: 'wp-st' }, h('b', null, title), h('small', null, sub)), chev ? icon('chevL', 15) : null);
const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
function hifzLine(ht) {
  if (!ht) return 'اعمل خطة حفظ: جديد كل يوم ومراجعة';
  if (ht.done) return 'حفظ اليوم خلص';
  const parts = [ht.portion && !ht.log.new ? 'جديد' : null, (ht.near.length && !ht.log.near) || (ht.far.length && !ht.log.far) ? 'مراجعة' : null].filter(Boolean);
  return `اليوم: ${parts.join(' + ') || 'مراجعة'}`;
}

export function renderWorship(ctx) {
  const today = ctx.today;
  const root = h('div', { class: 'wp' });
  const ask = askCard(today);
  if (ask) root.append(ask);

  // الصلوات والسنن
  const jm = PRAYERS.filter((k) => prayerOn(today, k) === 'jamaah').length;
  const np = nextPrayer();
  const rk = rakaatOn(today);
  const qn = qadaPrayersTotal();
  const a = adhanFor(today);
  root.append(h('div', { class: 'wp-sec', style: { '--c': '#35b791' }, ...tapCard(() => ctx.open('tracks/prayers')) },
    secHead('mosque', 'الصلوات والسنن', [jm ? `${prayersText(jm)} بالجامع اليوم` : `${prayersDone(today)} من 5 اليوم`, np?.key ? `الجاي ${PRAYER_NAMES[np.key]} ${time12(np.time)}` : null].filter(Boolean).join(' · ')),
    h('div', { class: 'wp-prs' }, PRAYERS.map((k) => {
      const st = prayerOn(today, k);
      const isNext = !st && np?.key === k && k !== 'fajr';
      const cls = st === 'jamaah' ? 'jm' : st === 'missed' ? 'ms' : st === 'late' ? 'lt' : st ? 'on' : isNext ? 'nx' : '';
      const ic = st === 'jamaah' ? 'mosque' : st === 'missed' ? 'close' : st === 'late' ? 'clock' : st ? 'check' : isNext ? 'clock' : 'mosque';
      return h('button', { type: 'button', class: `wp-pc ${cls}`, onclick: stop(() => openPrayerSheet(today, k)) },
        h('i', null, icon(ic, 13)), h('b', null, PRAYER_NAMES[k]), h('small', null, st ? PRAYER_STATUS[st].short : time12(a[k])));
    })),
    h('div', { class: 'wp-foot' },
      h('span', { class: 'wp-mini' }, h('span', null, 'الرواتب'), h('span', { class: 'wp-bar' }, h('i', { style: { width: `${Math.min(100, (rk / 12) * 100)}%` } })), h('b', { class: 'num' }, `${rk}/12`)),
      qn ? h('span', { class: 'pill bad' }, icon('rotate-left', 10), `قضاء ${qn}`) : null)));

  // القرآن: القراءة والختمات والحفظ
  const qs = quranStats(today);
  const s = surahOfPage(qs.page);
  const ht = hifzToday(today);
  const hs = hifzStats(today);
  const year = today.slice(0, 4);
  const goal = yearGoal(year);
  const openQ = (tab) => { setQuranTab(tab); ctx.open('tracks/quran'); };
  root.append(h('div', { class: 'wp-sec', style: { '--c': '#e8c46a' }, ...tapCard(() => openQ('read')) },
    secHead('book-quran', 'القرآن الكريم', 'القراءة والختمات والحفظ'),
    h('div', { class: 'wp-q' },
      ring(qs.pct, 66, { stroke: 6, color: '#e8c46a', label: `${Math.round(qs.pct * 100)}٪` }),
      h('div', { class: 'wp-qi' }, h('small', null, `الختمة ${khatmaOrd(qs.khatmas + 1)}`), h('strong', null, `سورة ${s.name}`), h('span', null, `الصفحة ${qs.page} — الجزء ${juzOfPage(qs.page)}`)),
      h('div', { class: 'wp-qt' }, h('b', { class: 'num' }, `${qs.todayPages}/${qs.daily}`), h('small', null, 'اليوم'))),
    bar(Math.min(1, qs.todayPages / qs.daily), { cls: 'gold' }),
    h('div', { class: 'wp-line', style: { '--lc': '#e8c46a' } }, h('i', null, icon('medal', 12)),
      h('span', null, h('b', null, qs.khatmas ? `ختمت ${khatmasText(qs.khatmas)}` : 'أول ختمة إلك بالتطبيق'),
        h('small', null, [goal ? `هدف ${year}: ${khatmasIn(year)} من ${goal}` : null, qs.etaDays ? `بهالسرعة بتختم ${khatmaOrd(qs.khatmas + 1)} ${inDaysText(qs.etaDays)}` : 'سجّل قراءتك لنحسب إيمتى بتختم'].filter(Boolean).join(' · ')))),
    h('div', { class: 'wp-line', style: { '--lc': '#4fd1a1' }, ...tapCard(() => openQ('hifz')), onclick: stop(() => openQ('hifz')) }, h('i', null, icon('brain', 12)),
      h('span', null, h('b', null, 'الحفظ'), h('small', null, hifzLine(ht))),
      hs.pages ? h('span', { class: 'pill good' }, `${+hs.juzCount.toFixed(1)} جزء`) : null),
    h('div', { class: 'two', style: { marginTop: '10px' } },
      h('button', { type: 'button', class: 'btn secondary', onclick: stop(() => openQuranLog(today)) }, icon('plus', 16), 'سجّل قراءة'),
      h('button', { type: 'button', class: 'btn', onclick: stop(() => openReader(qs.page, today)) }, icon('bookOpen', 16), 'افتح المصحف'))));

  // الأذكار والصيام
  const lists = allAdhkarLists().filter((l) => adhkarSettings(l.id).enabled || adhkarDone(today, l.id));
  const fi = fastInfo(today);
  const nx = upcomingFasts(addDays(today, 1), 1)[0];
  const qf = qada().fasts || 0;
  root.append(h('div', { class: 'wp-two' },
    h('div', { class: 'wp-sec', style: { '--c': '#62C2D6' }, ...tapCard(() => ctx.open('tracks/adhkar')) },
      secHead('hands-praying', 'الأذكار', 'والأدعية والعدّاد', false),
      h('div', { class: 'wp-chips' }, lists.map((l) => {
        const d = adhkarDone(today, l.id);
        return h('button', { type: 'button', class: d ? 'ok' : '', onclick: stop(() => openAdhkar(l.id, today)) }, d ? icon('check', 9) : null, l.short || l.name.replace(/^أذكار\s+/, ''));
      }))),
    h('div', { class: 'wp-sec', style: { '--c': '#8E8CF0' }, ...tapCard(() => ctx.open('tracks/fasting')) },
      secHead('moon', 'الصيام', 'وقضاؤه', false),
      h('div', { class: 'wp-nxt' },
        fi.reasons.length ? [h('b', null, `اليوم: ${fi.reasons.map((r) => r.name).join('، ')}`), h('small', null, 'صايم؟ علّم من صفحة الصيام')]
          : nx ? [h('b', null, nx.reasons[0].name), h('small', null, `الجاي: ${dayLabel(nx.d, today)}`)] : [h('b', null, 'ما في صيام قريب'), h('small', null, 'فعّل الاثنين والخميس من صفحته')],
        qf ? h('small', { class: 'wp-qf' }, `قضاء ${daysText(qf)}`) : null))));
  return root;
}

/* ---------- صفحة الأذكار ---------- */
export function renderAdhkarPage(ctx) {
  const today = ctx.today;
  return h('div', null,
    secTitle('الأذكار', { ic: 'beads', action: h('span', { class: 'sec-acts' },
      h('button', { type: 'button', class: 'link-btn', onclick: () => openCounter() }, icon('beads', 14), 'العدّاد'),
      h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.open('tracks/duas') }, icon('hands-praying', 14), 'الأدعية')) }),
    h('div', { class: 'group rows' }, allAdhkarLists().map((l) => {
      const st = adhkarSettings(l.id);
      const d = adhkarDone(today, l.id);
      return h('div', { class: 'row' },
        h('button', { type: 'button', class: 'row-tap', onclick: () => openAdhkar(l.id, today) },
          badge(d ? 'check' : (l.icon || 'beads'), d ? 'mint' : (l.tint || 'dawn'), 40, d ? null : l.image),
          h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, l.name),
            h('span', { class: 'row-sub' }, d ? 'تمّت اليوم' : `${l.items.length} ذكر${st.core ? ' — من التعهّد' : st.enabled ? ' — بصفحة اليوم' : ''}`))),
        h('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'إعدادات', onclick: () => openAdhkarSettings(l) }, icon('sliders', 18)));
    })));
}

export function prayerWeek(today) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return h('div', { class: 'group pw-grid' },
    h('div', { class: 'pw-row head' }, h('span'), days.map((d) => h('span', null, WEEK_SHORT[parseISO(d).getDay()]))),
    PRAYERS.map((k) => h('div', { class: 'pw-row' }, h('span', null, PRAYER_NAMES[k]),
      days.map((d) => { const st = prayerOn(d, k); return h('button', { type: 'button', class: `pw-cell ${st || ''}`, onclick: () => openPrayerSheet(d, k), 'aria-label': `${PRAYER_NAMES[k]} ${d}` }); }))));
}

// كم يوم ورا بعض صلّيت هالصلاة بالجامع جماعة (لحد اليوم أو مبارح)
function mosqueStreak(key, day) {
  let d = prayerOn(day, key) === 'jamaah' ? day : addDays(day, -1);
  let n = 0;
  while (prayerOn(d, key) === 'jamaah' && n < 400) { n += 1; d = addDays(d, -1); }
  return n;
}
const rakText = (n) => (n === 2 ? 'ركعتين' : `${n} ركعات`);

// نافذة الصلاة: بتمشي متل الصلاة نفسها — السنّة القبلية ← الفرض («بالجامع جماعة» أوّل وأكبر) ← السنّة البعدية
export function openPrayerSheet(day, key) {
  const a = adhanFor(day);
  const today = logicalToday();
  let unsub = null;
  openSheet(null, (body, close) => {
    // الخشوع: خمس درجات (للفرض كبيرة، وللسنّة صغيرة إذا مفعّلة)
    function khRow(k, main, onPicked) {
      const cur = khushuOf(day, k);
      return h('div', { class: `kh-ask${main ? '' : ' sm'}` },
        main ? h('div', { class: 'kh-q' }, icon('heart', 11), h('b', null, 'كيف كان خشوعك؟'), h('small', null, 'ما حدا بيشوفه غيرك')) : null,
        h('div', { class: 'kh-lv' }, KH_LEVELS.map((L) => h('button', { type: 'button', class: cur === L.n ? 'on' : '', 'aria-pressed': String(cur === L.n), 'aria-label': L.name,
          onclick: (e) => { e.stopPropagation(); setKhushu(day, k, L.n); haptic('select'); onPicked?.(); } }, icon(L.icon, main ? 15 : 11), main ? h('span', null, L.name) : null))));
    }
    function slotCard(sl, before) {
      const on = Boolean(sunnahOn(day)[sl.k]);
      return h('div', { class: `ps2-step${on ? ' ok' : ''}` },
        h('button', { type: 'button', class: `ps2-sn${on ? ' ok' : ''}`, 'aria-pressed': String(on), onclick: () => { toggleSunnahSlot(day, sl.k); haptic(on ? 'select' : 'success'); } },
          h('span', { class: 'ps2-r num' }, String(sl.rak)),
          h('span', { class: 'ps2-in' }, h('b', null, before ? 'السنّة القبلية' : 'السنّة البعدية'),
            h('small', null, `${rakText(sl.rak)} — ${sl.extra ? (key === 'asr' ? 'مستحبّة قبل الفرض' : 'بين الأذان والإقامة') : before ? (key === 'fajr' ? 'خيرٌ من الدنيا وما فيها' : 'بالبيت قبل ما تنزل') : 'بعد الفرض'}`)),
          h('span', { class: 'ps2-tg' }, on ? [icon('check', 10), 'صلّيتها'] : 'صلّيتها؟')),
        on && khushuOn() && khushuSunnahOn() ? khRow(sl.k, false) : null);
    }
    function render() {
      const st = prayerOn(day, key);
      const slots = slotsFor(key);
      const qn = qada().prayers?.[key] || 0;
      const before = slots.filter((sl) => sl.k.endsWith('_b'));
      const after = slots.filter((sl) => sl.k.endsWith('_a'));
      const streak = mosqueStreak(key, day);
      const rk = rakaatOn(day);
      const pick = (v) => {
        const r = setPrayer(day, key, v);
        if (day < today) invalidateDay(day);
        haptic(v === 'missed' ? 'warn' : 'success');
        if (v && v !== 'missed') toast(`تقبّل الله — ${v === 'jamaah' ? 'بالجامع جماعة' : PRAYER_STATUS[v].label}`);
        else if (r === 'added') toast(`انضافت للقضاء — صلّيها لما تقدر، والله يتقبّل`);
        // إذا في سنّة بعدية لسّا ما صلّيتها، أو لسّا ما قيّمت الخشوع، منخلّي النافذة؛ وإلا منسكّر
        const needKh = v && v !== 'missed' && khushuOn() && khushuOf(day, key) == null;
        if (!v || (!needKh && !after.some((sl) => !sunnahOn(day)[sl.k]))) close();
      };
      const afterKh = () => { if (!after.some((sl) => !sunnahOn(day)[sl.k])) setTimeout(() => close(), 380); };
      const fardBtn = (k, ic, label) => h('button', { type: 'button', class: `ps2-s ${k}${st === k ? ' on' : ''}`, 'aria-pressed': String(st === k), onclick: () => pick(k) }, icon(ic, 14), label);
      fill(body, [
        h('div', { class: 'ps2-h' },
          h('span', { class: 'ps2-ic' }, icon('mosque', 19)),
          h('span', { class: 'ps2-tt' }, h('b', null, `صلاة ${PRAYER_NAMES[key]}`), h('small', null, `${dayLabel(day, today)} · الأذان ${time12(a[key])}`)),
          streak ? h('span', { class: 'ps2-str' }, h('b', { class: 'num' }, String(streak)), h('small', null, streak === 1 ? 'يوم بالجامع' : streak === 2 ? 'يومين بالجامع' : 'أيام بالجامع ورا بعض')) : null,
          h('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 18))),
        h('div', { class: 'ps2-tl' },
          before.map((sl) => slotCard(sl, true)),
          h('div', { class: `ps2-step${st && st !== 'missed' ? ' ok' : ''}` },
            h('div', { class: 'ps2-fard' },
              h('div', { class: 'ps2-ft' }, icon('circle', 7), 'الفرض'),
              h('button', { type: 'button', class: `ps2-mosque${st === 'jamaah' ? ' on' : ''}`, 'aria-pressed': String(st === 'jamaah'), onclick: () => pick('jamaah') },
                h('span', { class: 'ps2-mi' }, icon('mosque', 18)),
                h('span', { class: 'ps2-in' }, h('b', null, 'بالجامع جماعة'), h('small', null, 'أجرها 27 درجة')),
                h('span', { class: 'ps2-pts num', dir: 'ltr' }, st === 'jamaah' ? icon('check', 14) : `+${PRAYER_STATUS.jamaah.pts}`)),
              h('div', { class: 'ps2-3' }, fardBtn('ontime', 'check', 'بوقتها'), fardBtn('late', 'clock', 'متأخرة'), fardBtn('missed', 'close', 'فاتتني')),
              st && st !== 'missed' && khushuOn() ? khRow(key, true, afterKh) : null)),
          qn ? h('div', { class: 'ps2-step' },
            h('div', { class: 'wp-qr' },
              h('span', { class: 'wp-qri' }, icon('rotate-left', 13)),
              h('span', { class: 'ps2-in' }, h('b', null, `قضاء ${PRAYER_NAMES[key]}`), h('small', null, `عليك ${prayersText(qn)} — صلّيها بعد الفرض`)),
              h('button', { type: 'button', class: 'wp-qrb', onclick: () => { qadaAdd(key, -1, day); haptic('success'); toast('تقبّل الله — قضيت وحدة'); } }, 'قضيت وحدة'))) : null,
          after.map((sl) => slotCard(sl, false))),
        slots.length || rk ? h('div', { class: 'ps2-prog' }, h('span', null, 'الرواتب اليوم'), h('span', { class: 'ps2-bar' }, h('i', { style: { width: `${Math.min(100, (rk / 12) * 100)}%` } })), h('b', { class: 'num' }, `${rk} من 12`)) : null,
        rk < 12 ? h('div', { class: 'ps2-hd' }, icon('quote-right', 12), h('span', null, '«من صلّى اثنتي عشرة ركعة في يوم وليلة بُني له بهنّ بيت في الجنة» — رواه مسلم')) : h('div', { class: 'ps2-hd ok' }, icon('house', 12), h('span', null, 'كمّلت الرواتب الـ12 اليوم — بُني لك بيت في الجنة بإذن الله')),
        st ? h('button', { type: 'button', class: 'btn danger block', style: { marginTop: '10px' }, onclick: () => pick(null) }, 'امسح تسجيل الفرض') : null,
      ]);
    }
    render();
    unsub = store.subscribe(() => { if (document.contains(body)) render(); });
  }, { onClose: () => unsub?.(), cls: 'ps2-sheet' });
}

/* ---------- شاشة الأذكار ---------- */
// اسم الجلالة بلون ذهبي خفيف (مش بالآيات)، وفضل الذكر بصندوق والجملة المؤثرة فيه ملوّنة
const H = '[\\u064B-\\u0652\\u0670]*';
const ALLAH_RE = new RegExp(`^[«(]?(?:[وفبكت]${H})?(?:ا${H})?ل${H}ل${H}ه${H}(?:م${H})?[،,.:؛»)!]*$`);
function markAllah(line, quran) {
  if (quran) return [line];
  return line.split(/(\s+)/).flatMap((w) => {
    if (!w || !ALLAH_RE.test(w)) return [w];
    // علامات الترقيم حوالين الكلمة بتضل بلونها
    const m = w.match(/^([«(]?)(.*?)([،,.:؛»)!]*)$/);
    return [m[1], h('span', { class: 'az-al' }, m[2]), m[3]].filter(Boolean);
  });
}
const FADL = ['أُجير من الجن', 'تكفيك من كل شيء', 'دخل الجنة', 'أدّى شكر يومه', 'كفاه الله ما أهمّه', 'لم يضرّه شيء', 'أن يرضيه يوم القيامة', 'لم تضرّه حُمة', 'عدل عشر رقاب', 'حُطّت خطاياه', 'أدركته شفاعتي', 'غُفرت خطاياه', 'دخول الجنة', 'من الله حافظ', 'كفتاه', 'خير لكما من خادم', 'غُفر له'];
const FADL_RE = new RegExp(`(${FADL.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
function srcView(src) {
  const i = src.lastIndexOf(' — ');
  if (i <= 0) return h('p', { class: 'az-src' }, src);
  const virtue = src.slice(0, i);
  const parts = virtue.split(FADL_RE);
  const marked = parts.length > 1 ? parts.map((p, j) => (j % 2 ? h('mark', null, p) : p)) : [h('mark', null, virtue)];
  return h('p', { class: 'az-src az-fadl' }, icon('gem', 11), ' ', ...marked, h('span', { class: 'az-ref' }, ` — ${src.slice(i + 3)}`));
}
export function openAdhkar(id, day = logicalToday()) {
  const list = adhkarList(id);
  if (!list) return;
  const counts = loadAdhkarSession(day, id);
  let idx = list.items.findIndex((x) => (counts[x.id] || 0) < x.count);
  if (idx < 0) idx = 0;
  openSheet(null, (body, close) => {
    function finished() { return list.items.every((x) => (counts[x.id] || 0) >= x.count); }
    function render() {
      const item = list.items[idx];
      const c = counts[item.id] || 0;
      const totalReps = list.items.reduce((a, x) => a + x.count, 0);
      const doneReps = list.items.reduce((a, x) => a + Math.min(x.count, counts[x.id] || 0), 0);
      const allDone = finished();
      fill(body, [
        h('div', { class: 'az-head' },
          h('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 22)),
          h('div', null, h('b', null, list.name), h('small', null, `${idx + 1} من ${list.items.length}`)),
          h('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'تعديل', onclick: () => { close(); setTimeout(() => openAdhkarSettings(list), 250); } }, icon('sliders', 20))),
        bar(doneReps / totalReps, { cls: allDone ? 'good' : '' }),
        allDone ? doneView() : h('div', { class: 'az-card', role: 'button', tabindex: '0', onclick: () => tap(), onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tap(); } } },
          item.title ? h('div', { class: 'az-title' }, item.title) : null,
          item.pre ? h('p', { class: 'az-pre' }, item.pre) : null,
          h('p', { class: item.quran ? 'az-text quran' : 'az-text' }, ...String(item.text).split('\n').flatMap((ln, i) => (i ? [h('br'), ...markAllah(ln, item.quran)] : markAllah(ln, item.quran)))),
          item.src ? srcView(item.src) : null),
        allDone ? null : h('div', { class: 'az-foot' },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'السابق', disabled: idx === 0 ? true : null, onclick: () => { if (idx > 0) { idx -= 1; render(); } } }, icon('chevR', 22)),
          h('button', { type: 'button', class: `az-count${c >= item.count ? ' full' : ''}`, onclick: () => tap() },
            ring(c / item.count, 96, { stroke: 6, color: c >= item.count ? 'var(--good)' : 'var(--accent)' }),
            h('span', null, h('b', { class: 'num' }, String(Math.max(0, item.count - c))), h('small', null, item.count > 1 ? 'باقي' : 'مرة'))),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'التالي', onclick: () => next() }, icon('chevL', 22))),
        allDone ? null : h('p', { class: 'az-hint' }, 'اضغط على النص أو الدائرة للعدّ'),
      ]);
    }
    function doneView() {
      return h('div', { class: 'az-done' },
        badge('check', 'mint', 72),
        h('h3', null, 'تقبّل الله'),
        h('p', null, `أنهيت ${list.name}`),
        h('button', { type: 'button', class: 'btn block', onclick: () => close() }, 'تمّ'),
        h('button', { type: 'button', class: 'btn secondary block', onclick: () => { for (const k of Object.keys(counts)) delete counts[k]; idx = 0; saveAdhkarSession(day, id, counts); render(); } }, 'من الأول'));
    }
    function tap() {
      const item = list.items[idx];
      counts[item.id] = (counts[item.id] || 0) + 1;
      saveAdhkarSession(day, id, counts);
      if (counts[item.id] >= item.count) {
        haptic('select');
        if (finished()) { complete(); return; }
        setTimeout(() => next(), 260);
      } else haptic('tap');
      render();
    }
    function next() {
      const n = list.items.findIndex((x, i) => i > idx && (counts[x.id] || 0) < x.count);
      if (n >= 0) idx = n; else if (idx < list.items.length - 1) idx += 1;
      render();
    }
    function complete() {
      if (!adhkarDone(day, id)) { setAdhkarDone(day, id, true); if (day < logicalToday()) invalidateDay(day); }
      haptic('success');
      render();
    }
    render();
  }, { full: true, cls: 'az-sheet' });
}

function openAdhkarSettings(l) {
  openSheet(l.name, (body) => {
    function render() {
      const st = adhkarSettings(l.id);
      const set = (patch) => { store.update((s) => { s.adhkar.lists = s.adhkar.lists || {}; s.adhkar.lists[l.id] = { ...(s.adhkar.lists[l.id] || {}), ...patch }; }); render(); };
      fill(body, [
        h('div', { class: 'rows sheet-rows' },
          toggleRow({ title: 'بصفحة اليوم', sub: 'بطاقة صغيرة بتذكّرك بوقتها', checked: st.enabled, onChange: (v) => set({ enabled: v }) }),
          toggleRow({ title: 'من شروط التعهّد', sub: 'اليوم ما بيكمل إلا فيها (إذا أساسية)', checked: st.core, onChange: (v) => set({ core: v, enabled: v || st.enabled }) })),
        st.core ? h('div', { class: 'seg' }, ['essential', 'secondary'].map((v) => h('button', { type: 'button', 'aria-pressed': String((st.level || 'essential') === v), onclick: () => set({ level: v }) }, v === 'essential' ? 'أساسية' : 'ثانوية'))) : null,
        h('div', { class: 'sheet-section' }, 'الأذكار وعدد مرات كل واحد'),
        h('div', { class: 'rows sheet-rows' }, (adhkarList(l.id)?.items || []).map((x) => h('div', { class: 'row' },
          h('span', { class: 'row-main' }, h('span', { class: 'row-title az-mini' }, x.title || x.text.slice(0, 60))),
          h('span', { class: 'pill' }, `×${x.count}`)))),
      ]);
    }
    render();
  });
}

function openTasbeeh() {
  let target = 33;
  openSheet('المسبحة', (body) => {
    function render() {
      const n = store.state.adhkar.tasbeeh || 0;
      fill(body, [
        h('div', { class: 'chips', style: { justifyContent: 'center', marginBottom: '12px' } }, [33, 100, 1000].map((t) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(target === t), onclick: () => { target = t; render(); } }, `${t}`))),
        h('button', { type: 'button', class: 'tasbeeh', onclick: () => { store.update((s) => { s.adhkar.tasbeeh = (s.adhkar.tasbeeh || 0) + 1; }, { silent: true }); haptic((n + 1) % target === 0 ? 'success' : 'tap'); render(); } },
          ring((n % target) / target, 200, { stroke: 8, color: 'var(--accent)' }),
          h('span', null, h('b', { class: 'num' }, String(n)), h('small', null, `الدورة ${Math.floor(n / target) + 1}`))),
        h('button', { type: 'button', class: 'btn secondary block', onclick: () => { store.update((s) => { s.adhkar.tasbeeh = 0; }); render(); } }, 'صفّر'),
      ]);
    }
    render();
  });
}

/* ---------- القرآن ---------- */
export function openQuranLog(day = logicalToday()) {
  openSheet('ورد القرآن', (body, close) => {
    function render() {
      const qs = quranStats(day === logicalToday() ? day : logicalToday());
      const page = quranPage();
      const s = surahOfPage(page);
      const today = pagesReadOn(day);
      const toInput = h('input', { type: 'number', inputmode: 'numeric', min: page, max: TOTAL_PAGES, placeholder: `مثلاً ${Math.min(TOTAL_PAGES, page + 9)}` });
      const add = (n) => {
        const r = addQuranPages(day, n);
        if (day < logicalToday()) invalidateDay(day);
        haptic('success');
        if (r === -1) toast('مبارك! ختمت القرآن الكريم', { kind: 'gold', duration: 6000 }); else toast(`سجّلنا ${pagesText(n)}`);
        render();
      };
      fill(body, [
        h('div', { class: 'ql-now' },
          h('small', null, 'وصلت لـ'),
          h('strong', null, `سورة ${s.name}`),
          h('span', null, `الصفحة ${page} — الجزء ${juzOfPage(page)}`)),
        h('p', { class: 'hint' }, `${dayLabel(day, logicalToday())}: قرأت ${pagesText(today) === 'صفحة' ? 'صفحة' : today ? pagesText(today) : 'ولا صفحة'} — الهدف ${qs.daily}`),
        h('div', { class: 'ql-btns' }, [1, 2, 5, 10, 20].map((n) => h('button', { type: 'button', class: 'chip', onclick: () => add(n) }, `+${n}`))),
        h('div', { class: 'ql-to' },
          h('label', { class: 'field', style: { flex: 1, margin: 0 } }, h('span', { class: 'field-label' }, 'أو وصلت للصفحة'), toInput),
          h('button', { type: 'button', class: 'btn', onclick: () => { const v = Number(toInput.value); if (!v || v < page) { toast('اكتب رقم صفحة بعد مكانك الحالي.', { kind: 'warn' }); return; } const n = v - page + 1; readQuranTo(day, Math.min(TOTAL_PAGES, v)); if (day < logicalToday()) invalidateDay(day); haptic('success'); toast(`سجّلنا ${pagesText(n)}`); render(); } }, 'سجّل')),
        h('button', { type: 'button', class: 'btn secondary block', onclick: () => { close(); setTimeout(() => openReader(page, day), 250); } }, icon('bookOpen', 18), 'اقرأ من المصحف هون'),
        today ? h('button', { type: 'button', class: 'btn danger block', onclick: () => { undoQuranDay(day); render(); } }, 'امسح قراءة هاليوم') : null,
      ]);
    }
    render();
  });
}

export function renderQuran(ctx) {
  const tab = quranTab();
  const seg = h('div', { class: 'wp-seg' }, [['read', 'book-quran', 'القراءة'], ['hifz', 'brain', 'الحفظ']].map(([v, ic, l]) => h('button', {
    type: 'button', 'aria-pressed': String(tab === v), onclick: () => { if (tab !== v) { setQuranTab(v); haptic('select'); ctx.refresh(); window.scrollTo(0, 0); } },
  }, icon(ic, 14), l)));
  if (tab === 'hifz') return h('div', null, seg, renderHifz(ctx));
  const today = ctx.today;
  const qs = quranStats(today);
  const streak = quranStreak(today);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const max = Math.max(qs.daily, ...days.map((d) => pagesReadOn(d)));
  const s = surahOfPage(qs.page);
  const khs = store.state.quran.khatmas || [];
  const year = today.slice(0, 4);
  const goal = yearGoal(year);
  const doneY = khatmasIn(year);
  return h('div', null, seg,
    h('div', { class: 'group wp-kh' },
      h('div', { class: 'wp-kt' },
        ring(qs.pct, 88, { stroke: 7, color: '#e8c46a', label: [h('b', { class: 'num' }, `${Math.round(qs.pct * 100)}٪`), h('small', { class: 'num' }, `${qs.read} / 604`)] }),
        h('div', { class: 'wp-ki' }, h('small', null, `الختمة ${khatmaOrd(qs.khatmas + 1)}`), h('strong', null, `سورة ${s.name}`), h('span', null, `الصفحة ${qs.page} — الجزء ${juzOfPage(qs.page)} · باقي ${pagesText(qs.left)}`))),
      h('div', { class: 'wp-eta' },
        h('span', null, h('b', { class: 'num' }, `${qs.todayPages}/${qs.daily}`), 'اليوم'),
        h('span', null, h('b', { class: 'num' }, qs.avg ? qs.avg.toFixed(1) : '0'), 'معدّل صفحاتك'),
        h('span', null, h('b', null, qs.etaDays ? daysText(qs.etaDays) : '—'), qs.etaDays ? 'وبتختم' : 'سجّل لنحسب')),
      h('div', { class: 'mini-chart' }, days.map((d) => h('i', { style: { height: `${Math.max(4, (pagesReadOn(d) / max) * 100)}%` }, class: pagesReadOn(d) >= qs.daily ? 'good' : pagesReadOn(d) ? '' : 'nil', title: `${d}: ${pagesReadOn(d)}` }))),
      h('p', { class: 'muted', style: { marginTop: '8px' } }, streak ? `${daysText(streak)} ورا بعض وإنت قارئ` : 'ابدأ اليوم سلسلة قراءة'),
      h('div', { class: 'two', style: { marginTop: '10px' } },
        h('button', { type: 'button', class: 'btn secondary', onclick: () => openQuranLog(today) }, icon('plus', 18), 'سجّل قراءة'),
        h('button', { type: 'button', class: 'btn', onclick: () => openReader(qs.page, today) }, icon('bookOpen', 18), 'افتح المصحف'))),
    secTitle('ختماتي', { ic: 'medal', count: khs.length || null }),
    h('div', { class: 'wp-meds' },
      h('div', { class: 'wp-md cur' }, h('i', null, icon('hourglass-half', 15)), h('b', null, khatmaOrd(qs.khatmas + 1)), h('small', null, `${Math.round(qs.pct * 100)}٪ هلّق`)),
      [...khs].reverse().map((k) => h('div', { class: 'wp-md' }, h('i', null, icon('medal', 16)), h('b', null, khatmaOrd(k.n)),
        h('small', null, k.end ? `ختمتها ${shortDate(k.end)}` : 'من قبل التطبيق', k.end && k.start ? [h('br'), `بـ ${daysText(Math.max(1, daysBetween(k.start, k.end) + 1))}`] : null)))),
    h('button', { type: 'button', class: 'group wp-goal', onclick: () => openPicker({
      title: `هدف الختمات لسنة ${year}`, value: goal,
      options: [{ value: 0, label: 'بلا هدف' }, ...[1, 2, 3, 4, 5, 6, 8, 10, 12, 24].map((n) => ({ value: n, label: khatmasText(n), sub: `يعني ختمة كل ${daysText(Math.round(365 / n))} تقريباً` }))],
      onPick: (v) => store.update((st) => { st.quran.yearGoal = { ...(st.quran.yearGoal || {}), [year]: v }; }),
    }) },
    icon('flag', 14),
    h('span', null, goal ? ['هدف ', h('b', null, year), `: ${khatmasText(goal)}`] : `حطّ هدف ختمات لسنة ${year}`),
    goal ? h('span', { class: 'wp-bar' }, h('i', { style: { width: `${Math.min(100, (doneY / goal) * 100)}%` } })) : h('span', { class: 'wp-sp' }),
    goal ? h('b', { class: 'num' }, `${doneY}/${goal}`) : icon('chevL', 14)),
    // التخطيط للختمة هون (مش بنافذة الورد اللي بصفحة المهام)
    secTitle('خطة الختمة', { ic: 'flag' }),
    khatmaPlanCard(today),
    secTitle(store.state.quran.plan ? 'الورد اليومي (لما توقف الخطة)' : 'الورد اليومي بلا خطة', { ic: 'target' }),
    h('div', { class: 'group rows' },
      h('div', { class: 'row' }, h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, 'عدد الصفحات باليوم'), h('span', { class: 'row-sub' }, 'الختمة كل 30 يوم = 20 صفحة')),
        h('div', { class: 'stepper' },
          h('button', { type: 'button', class: 'icon-btn small', onclick: () => store.update((s) => { s.settings.quranDaily = Math.max(1, (s.settings.quranDaily || 10) - 1); }) }, icon('minus', 16)),
          h('b', { class: 'stepper-val' }, String(qs.daily)),
          h('button', { type: 'button', class: 'icon-btn small', onclick: () => store.update((s) => { s.settings.quranDaily = Math.min(60, (s.settings.quranDaily || 10) + 1); }) }, icon('plus', 16)))),
      toggleRow({ title: 'الورد من شروط التعهّد', sub: 'اليوم ما بيكمل إلا لما تقرأ وردك', checked: Boolean(store.state.quran.core), onChange: (v) => store.update((s) => { s.quran.core = v; }) }),
      h('button', { type: 'button', class: 'row', onclick: () => openPicker({ title: 'ابدأ من سورة', value: surahOfPage(qs.page).n, options: SURAHS.map((x) => ({ value: x.n, label: `${x.n}. ${x.name}`, sub: `صفحة ${x.page}` })), onPick: (n) => store.update((s) => { s.quran.page = SURAHS[n - 1].page; }) }) },
        h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, 'غيّر مكانك بالمصحف'), h('span', { class: 'row-sub' }, 'إذا كنت قارئ لمكان معيّن قبل التطبيق')), icon('chevL', 18))),
  );

}
export function quranActions() { return quranTab() === 'hifz' ? hifzActions() : null; }

// المصحف: نص الصفحة من موقع alquran.cloud (ويتخزّن على الجهاز بعد أول فتح)
export async function fetchPage(n) {
  const cached = await kvGet(`qp:${n}`);
  if (cached) return cached;
  const r = await fetch(`https://api.alquran.cloud/v1/page/${n}/quran-uthmani`);
  if (!r.ok) throw new Error('net');
  const j = await r.json();
  const ayahs = (j.data?.ayahs || []).map((a) => ({ t: String(a.text || '').replace(/﻿/g, ''), n: a.numberInSurah, s: a.surah?.number, sn: a.surah?.name }));
  kvSet(`qp:${n}`, ayahs);
  return ayahs;
}
export function openReader(startPage = quranPage(), day = logicalToday()) {
  let page = startPage;
  const startedAt = quranPage();
  openSheet(null, (body, close) => {
    const text = h('div', { class: 'mushaf' });
    async function load() {
      fill(text, [h('p', { class: 'muted', style: { textAlign: 'center', padding: '40px 0' } }, 'عم نجيب الصفحة…')]);
      try {
        const ayahs = await fetchPage(page);
        const parts = [];
        let lastS = null;
        for (const a of ayahs) {
          if (a.s !== lastS && a.n === 1) {
            parts.push(h('div', { class: 'm-surah' }, a.sn || `سورة ${SURAHS[a.s - 1]?.name}`));
            let t = a.t;
            // أول آية بكل سورة (غير الفاتحة والتوبة) جاية ومعها البسملة: منفصلها بسطر لحالها
            if (a.s !== 1 && a.s !== 9 && /^بِسْمِ/.test(t.normalize('NFC'))) {
              const w = t.trim().split(/\s+/);
              parts.push(h('div', { class: 'm-basmala' }, w.slice(0, 4).join(' ')));
              t = w.slice(4).join(' ');
            }
            parts.push(h('span', null, `${t} `), h('span', { class: 'm-num' }, `﴿${a.n.toLocaleString('ar-EG')}﴾ `));
          } else parts.push(h('span', null, `${a.t} `), h('span', { class: 'm-num' }, `﴿${a.n.toLocaleString('ar-EG')}﴾ `));
          lastS = a.s;
        }
        fill(text, [h('p', { class: 'm-text' }, parts)]);
      } catch {
        fill(text, [h('div', { class: 'empty' }, icon('wifiOff', 30), h('p', null, 'الصفحة بدها نت أول مرة. بعدين بتنفتح بدون نت.'))]);
      }
    }
    function render() {
      fill(body, [
        h('div', { class: 'az-head' },
          h('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 22)),
          h('div', null, h('b', null, `سورة ${surahOfPage(page).name}`), h('small', null, `صفحة ${page} — الجزء ${juzOfPage(page)}`)),
          h('span', { style: { width: '42px' } })),
        text,
        h('div', { class: 'm-foot' },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الصفحة السابقة', onclick: () => { if (page > 1) { page -= 1; render(); } } }, icon('chevR', 22)),
          h('button', { type: 'button', class: 'btn good', onclick: () => {
            if (page < quranPage()) { toast('هالصفحة مسجّلة من قبل.'); return; }
            const n = page - quranPage() + 1;
            const r = readQuranTo(day, page);
            if (day < logicalToday()) invalidateDay(day);
            haptic('success');
            toast(r === -1 ? 'مبارك! ختمت القرآن الكريم' : `سجّلنا ${pagesText(n)} — وصلت لصفحة ${page}`, { kind: r === -1 ? 'gold' : 'ok' });
            if (page < TOTAL_PAGES) { page += 1; render(); }
          } }, icon('check', 18), 'قرأتها'),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الصفحة التالية', onclick: () => { if (page < TOTAL_PAGES) { page += 1; render(); } } }, icon('chevL', 22))),
      ]);
      load();
      body.scrollTop = 0;
    }
    render();
  }, { full: true, cls: 'reader-sheet' });
}

/* ---------- الحفظ ---------- */
function openHifzAdd() {
  openSheet('شو بدك تحفظ؟', (body, close) => {
    let mode = 'surah';
    let surah = 78, from = 582, to = 604, name = '';
    function render() {
      fill(body, [
        h('div', { class: 'seg' }, [['surah', 'سورة'], ['juz', 'جزء'], ['pages', 'صفحات']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(mode === v), onclick: () => { mode = v; render(); } }, l))),
        mode === 'surah' ? h('button', { type: 'button', class: 'select-btn', onclick: () => openPicker({ title: 'السورة', value: surah, options: SURAHS.map((x) => ({ value: x.n, label: `${x.n}. ${x.name}`, sub: `${x.ayahs} آية` })), onPick: (v) => { surah = v; render(); } }) }, icon('quran', 18), h('span', { class: 'sb-val' }, `سورة ${SURAHS[surah - 1].name}`), icon('chevD', 18))
          : mode === 'juz' ? h('div', { class: 'chips' }, Array.from({ length: 30 }, (_, i) => 30 - i).map((j) => h('button', { type: 'button', class: 'chip small', 'aria-pressed': String(from === juzStart(j)), onclick: () => { from = juzStart(j); to = j === 30 ? 604 : juzStart(j + 1) - 1; name = `الجزء ${j}`; render(); } }, String(j))))
            : h('div', { class: 'two' },
              h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'من صفحة'), h('input', { type: 'number', value: from, onchange: (e) => { from = Number(e.target.value); } })),
              h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'لصفحة'), h('input', { type: 'number', value: to, onchange: (e) => { to = Number(e.target.value); } }))),
        h('button', { type: 'button', class: 'btn block', onclick: save }, 'أضف'),
      ]);
    }
    function save() {
      let item;
      if (mode === 'surah') {
        const s = SURAHS[surah - 1];
        const per = s.ayahs <= 20 ? s.ayahs : 10;
        const units = [];
        for (let a = 1; a <= s.ayahs; a += per) units.push({ id: uid('hu'), title: `الآيات ${a}–${Math.min(s.ayahs, a + per - 1)}`, mastery: 0, reviews: 0 });
        item = { id: uid('hz'), name: `سورة ${s.name}`, kind: 'surah', surah, units, color: 'gold' };
      } else {
        const a = Math.max(1, Math.min(from, to)), b = Math.min(TOTAL_PAGES, Math.max(from, to));
        item = { id: uid('hz'), name: mode === 'juz' && name ? name : `الصفحات ${a}–${b}`, kind: 'pages', units: Array.from({ length: b - a + 1 }, (_, i) => ({ id: uid('hu'), title: `صفحة ${a + i}`, page: a + i, mastery: 0, reviews: 0 })), color: 'gold' };
      }
      store.update((s) => { s.quran.hifz.push(item); });
      close();
      toast(`انضاف «${item.name}» للحفظ`);
    }
    render();
  });
}
function openHifz(id, today) {
  openSheet('الحفظ', (body, close, { setTitle }) => {
    function render() {
      const x = (store.state.quran.hifz || []).find((y) => y.id === id);
      if (!x) { close(); return; }
      setTitle(x.name);
      const set = (uid_, patch) => store.update((s) => { const it = s.quran.hifz.find((y) => y.id === id); const u = it.units.find((z) => z.id === uid_); Object.assign(u, patch); });
      fill(body, [
        h('p', { class: 'hint' }, 'لكل مقطع: احفظ ← ثبّت ← راجع. المحفوظ بيرجع للمراجعة بفترات بتطول (يوم، يومين، 4، 8…).'),
        h('div', { class: 'rows sheet-rows' }, x.units.map((u) => {
          const st = u.mastery >= 100 ? 'محفوظ' : u.mastery >= 50 ? 'قيد التثبيت' : 'جديد';
          return h('div', { class: 'row' },
            h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, u.title), h('span', { class: 'row-sub' }, `${st}${u.lastReview ? ` — آخر مراجعة ${dayLabel(u.lastReview, today)}` : ''}`)),
            u.mastery < 100
              ? h('button', { type: 'button', class: 'btn small secondary', onclick: () => { const m = u.mastery >= 50 ? 100 : 50; set(u.id, { mastery: m, lastReview: today, reviews: m >= 100 ? 1 : 0 }); award(`hifz:${u.id}:${m}`, POINTS.unit, 'حفظ', today); store.update((s) => { s.unitLog.push({ d: today, item: id, unit: u.id, w: 0.5 }); }); render(); } }, u.mastery >= 50 ? 'ثبّتّه' : 'حفظته')
              : h('button', { type: 'button', class: 'btn small ghost', onclick: () => { set(u.id, { lastReview: today, reviews: (u.reviews || 0) + 1 }); award(`hifzr:${u.id}:${today}`, 2, 'مراجعة', today); render(); } }, 'راجعته'));
        })),
        h('button', { type: 'button', class: 'btn danger block', onclick: async () => { if (await confirmSheet('حذف', `حذف «${x.name}» من الحفظ؟`, 'احذف')) { store.update((s) => { s.quran.hifz = s.quran.hifz.filter((y) => y.id !== id); }); close(); } } }, 'حذف'),
      ]);
    }
    render();
  });
}
