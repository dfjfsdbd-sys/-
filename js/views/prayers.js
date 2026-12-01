// صفحة «الصلوات والسنن»: صلوات اليوم مع سننها، الأسبوع، القضاء (تلقائي)، ورابط السنن، وتذكير السنّة القبلية
import { h, icon, toast, haptic, toggleRow, openSheet, fill } from '../ui.js';
import { store } from '../store.js';
import { logicalToday, adhanFor, PRAYERS, PRAYER_NAMES, PERIOD_SKY } from '../prayer.js';
import { prayerOn, setPrayer, PRAYER_STATUS } from '../worship.js';
import { time12, countText, daysText, dayLabel, minutesText } from '../dates.js';
import {
  SUNNAH_SLOTS, EXTRA_SLOTS, sunnahOn, QADA_PRAYERS, qada, qadaAdd, qadaPrayersTotal, qadaAutoOn,
  unloggedAsk, markAsked, QABLIYYA, sunnahRemindCfg, setSunnahRemind,
} from '../fasting.js';
import { invalidateDay } from '../commit.js';
import { committedList, dueOn, sunnaDone, isCommitted } from '../sunan.js';
import { secTitle } from './components.js';
import { weekPct } from '../khushu.js';
import { openPrayerSheet, prayerWeek } from './worship.js';
import { openDaySheet } from './daysheet.js';

export const prayersText = (n) => countText(n, ['صلاة', 'صلاتين', 'صلوات', 'صلاة']);
export const sunanText = (n) => countText(n, ['سنّة', 'سنّتين', 'سنن', 'سنّة']);
export const rakText = (n) => (n === 2 ? 'ركعتين' : `${n} ركعات`);
export function namesJoin(keys) {
  const n = keys.map((k) => PRAYER_NAMES[k]);
  return n.length === 1 ? n[0] : `${n.slice(0, -1).join('، ')} و${n[n.length - 1]}`;
}
// السنن اللي بتطلع مع هالصلاة: الرواتب، والقبليات المستحبّة إذا التزمتها
export const slotsFor = (key) => [...SUNNAH_SLOTS, ...EXTRA_SLOTS.filter((sl) => isCommitted(sl.k))].filter((sl) => sl.prayer === key);

/* ---------- سؤال صلوات مبارح اللي ما انسجّلت ---------- */
export function askCard(today) {
  const a = unloggedAsk(today);
  if (!a) return null;
  const one = a.keys.length === 1;
  const set = (v) => {
    let added = 0;
    for (const k of a.keys) if (setPrayer(a.day, k, v) === 'added') added += 1;
    invalidateDay(a.day);
    markAsked(a.day);
    haptic(v === 'missed' ? 'warn' : 'success');
    toast(v === 'missed' ? (added ? `انضافت للقضاء: ${namesJoin(a.keys)}` : 'تسجّلت فايتة') : 'تقبّل الله');
  };
  return h('div', { class: 'wp-ask' },
    h('div', { class: 'wp-aq' }, icon('circle-question', 15),
      h('span', null, 'مبارح ما سجّلت ', h('b', null, one ? `صلاة ${PRAYER_NAMES[a.keys[0]]}` : namesJoin(a.keys)), ` — ${one ? 'صلّيتها' : 'صلّيتهم'}؟`),
      h('button', { type: 'button', class: 'wp-ax', 'aria-label': 'سكّر', onclick: () => markAsked(a.day) }, icon('close', 12))),
    h('div', { class: 'wp-aa' },
      h('button', { type: 'button', class: 'y', onclick: () => set('ontime') }, icon('check', 12), one ? 'صلّيتها' : 'صلّيتهم'),
      h('button', { type: 'button', class: 'n', onclick: () => set('missed') }, icon('rotate-left', 12), `${one ? 'فاتتني' : 'فاتوني'}${qadaAutoOn() ? ' — للقضاء' : ''}`)),
    one ? null : h('button', { type: 'button', class: 'wp-a1', onclick: () => { markAsked(a.day); openDaySheet(a.day); } }, 'كل وحدة لحالها'));
}

/* ---------- الصفحة ---------- */
export function renderPrayers(ctx) {
  const today = ctx.today;
  const root = h('div', { class: 'wp' });
  const ask = askCard(today);
  if (ask) root.append(ask);
  const jm = PRAYERS.filter((k) => prayerOn(today, k) === 'jamaah').length;
  root.append(secTitle('اليوم', { ic: 'mosque', count: jm ? `${prayersText(jm)} بالجامع` : null }),
    h('div', { class: 'group rows' }, PRAYERS.map((k) => prayerRow(today, k))),
    prayerWeek(today));

  // القضاء
  root.append(secTitle('القضاء', { ic: 'rotate-left' }), qadaCard(today),
    h('div', { class: 'group rows', style: { marginTop: '10px' } },
      toggleRow({ title: '«فاتتني» بتنضاف للقضاء لحالها', sub: 'وإذا عدّلتها بعدين بتنشال', checked: qadaAutoOn(), onChange: (v) => store.update((s) => { s.settings.qadaAuto = v; }) }),
      toggleRow({ title: 'ذكّرني أقضي مع الفرض', sub: 'بعد الأذان: «عليك قضاء ظهر»', checked: store.state.settings.qadaRemind !== false, onChange: (v) => store.update((s) => { s.settings.qadaRemind = v; }) }),
      toggleRow({ title: 'اقترح القضاء بوقت الفراغ', sub: 'بصفحة المهام، بالفترة الفاضية', checked: store.state.settings.qadaSuggest !== false, onChange: (v) => store.update((s) => { s.settings.qadaSuggest = v; }) }),
      h('button', { type: 'button', class: 'row', onclick: () => openQadaSheet(today, true) },
        h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, 'عندك قضاء قديم؟'), h('span', { class: 'row-sub' }, 'حطّ العدد لكل صلاة بإيدك')), icon('chevL', 18))));

  // السنن
  const cl = committedList();
  const due = dueOn(today);
  const dn = due.filter((x) => sunnaDone(today, x)).length;
  root.append(h('button', { type: 'button', class: 'group wp-link', onclick: () => ctx.open('tracks/sunnah') },
    h('span', { class: 'wp-si', style: { '--c': '#e8c46a' } }, icon('star', 16)),
    h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, 'السنن'),
      h('span', { class: 'row-sub' }, cl.length ? `ملتزم بـ ${sunanText(cl.length)} · اليوم ${dn} من ${due.length}` : 'الرواتب والنوافل وسنن اليوم — اختار شو بدك تلتزم')),
    icon('chevL', 18)));
  // الخشوع
  { const wk = weekPct(today);
    root.append(h('button', { type: 'button', class: 'group wp-link', style: { marginTop: '10px' }, onclick: () => ctx.open('tracks/khushu') },
      h('span', { class: 'wp-si', style: { '--c': '#4fd1a1' } }, icon('heart', 16)),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, 'الخشوع'),
        h('span', { class: 'row-sub' }, wk == null ? 'قيّم خشوعك بعد كل صلاة، وشوف تطوّرك أسبوع بأسبوع' : `متوسط هالأسبوع ${wk}٪`)),
      icon('chevL', 18))); }

  // تذكير القبلية
  root.append(secTitle('تذكير السنّة القبلية', { ic: 'bell' }), remindCard());
  return root;
}

function prayerRow(day, k) {
  const st = prayerOn(day, k);
  const sn = sunnahOn(day);
  const slots = slotsFor(k);
  return h('button', { type: 'button', class: 'row wp-pr', onclick: () => openPrayerSheet(day, k) },
    h('span', { class: 'pr-sq', style: { '--sky': PERIOD_SKY[k] } }, icon(st === 'missed' ? 'close' : st && st !== 'jamaah' ? 'check' : 'mosque', 17)),
    h('span', { class: 'row-main' },
      h('span', { class: 'row-title' }, `صلاة ${PRAYER_NAMES[k]}`),
      h('span', { class: 'row-sub' }, time12(adhanFor(day)[k])),
      slots.length ? h('span', { class: 'wp-dots' }, slots.map((sl) => h('em', { class: sn[sl.k] ? 'ok' : '' }, sn[sl.k] ? icon('check', 8) : null, sl.k.endsWith('_b') ? 'القبلية' : 'البعدية'))) : null),
    st ? h('span', { class: `pill ${st === 'missed' ? 'bad' : st === 'late' ? 'warn' : 'good'}` }, PRAYER_STATUS[st].label) : h('span', { class: 'pill' }, 'سجّل'));
}

function qadaCard(today) {
  const q = qada();
  const total = qadaPrayersTotal();
  const lastAuto = [...(q.log || [])].reverse().find((e) => e.auto && e.delta > 0 && q.auto?.[`${e.d}:${e.kind}`]);
  const label = total === 1 ? 'صلاة عليك' : total === 2 ? 'صلاتين عليك' : total >= 3 && total <= 10 ? 'صلوات عليك' : 'صلاة عليك';
  return h('div', { class: `group wp-qd${total ? '' : ' zero'}` },
    h('div', { class: 'wp-qh' },
      h('b', { class: 'wp-qn num' }, String(total)),
      h('span', null, h('b', null, total ? label : 'ما عليك قضاء'),
        h('small', null, lastAuto ? `آخر وحدة انضافت لحالها: ${PRAYER_NAMES[lastAuto.kind]} ${dayLabel(lastAuto.d, today)}` : qadaAutoOn() ? 'الصلاة اللي بتعلّمها «فاتتني» بتنضاف هون لحالها' : 'زيد العدد من «عندك قضاء قديم؟»'))),
    total ? h('div', { class: 'wp-q5' }, QADA_PRAYERS.map((k) => {
      const n = q.prayers[k] || 0;
      return h('button', { type: 'button', class: n ? 'has' : '', disabled: n ? null : true, 'aria-label': `قضيت ${PRAYER_NAMES[k]}`, onclick: () => { qadaAdd(k, -1, today); haptic('success'); toast(`تقبّل الله — قضيت ${PRAYER_NAMES[k]}`); } },
        h('b', { class: 'num' }, String(n)), PRAYER_NAMES[k], n ? h('em', null, 'قضيت') : null);
    })) : null,
    total ? h('div', { class: 'wp-tip' }, icon('lightbulb', 12),
      h('span', null, 'إذا قضيت صلاة مع كل فرض بتخلص ', h('b', null, `خلال ${daysText(Math.ceil(total / 5))}`), '. «من نسي صلاة فليصلّها إذا ذكرها» — متفق عليه')) : null);
}

/* ---------- نافذة القضاء (من الاقتراحات، ومن «عندك قضاء قديم؟») ---------- */
export function openQadaSheet(today = logicalToday(), edit = false) {
  let unsub = null;
  openSheet(edit ? 'عدد القضاء' : 'القضاء', (body) => {
    function render() {
      const q = qada();
      const total = qadaPrayersTotal();
      fill(body, [
        h('p', { class: 'hint' }, edit ? 'إذا عليك صلوات من قبل، زيد عددها بـ+. وكل ما تقضي وحدة اضغط −.' : `عليك ${prayersText(total)}. صلّي اللي بتقدر عليه هلّق، وعلّم كل وحدة بـ−.`),
        h('div', { class: 'group fs-qada' }, QADA_PRAYERS.map((k) => {
          const n = q.prayers[k] || 0;
          return h('div', { class: 'fs-q' },
            h('span', { class: 'fs-qic' }, icon('mosque', 13)),
            h('span', { class: 'fs-qn' }, PRAYER_NAMES[k]),
            h('button', { type: 'button', class: 'fs-pm minus', 'aria-label': 'قضيت وحدة', disabled: n ? null : true, onclick: () => { qadaAdd(k, -1, today); haptic('success'); toast('تقبّل الله'); } }, icon('minus', 11)),
            h('b', { class: 'num' }, String(n)),
            h('button', { type: 'button', class: 'fs-pm', 'aria-label': 'زيد', onclick: () => qadaAdd(k, 1, today) }, icon('plus', 11)));
        })),
      ]);
    }
    render();
    unsub = store.subscribe(() => { if (document.contains(body)) render(); });
  }, { onClose: () => unsub?.() });
}

/* ---------- تذكير السنّة القبلية بعد الأذان ---------- */
function remindCard() {
  const c = sunnahRemindCfg();
  return h('div', { class: 'group rows' },
    toggleRow({ title: 'ذكّرني بعد الأذان', sub: '«صلّي القبلية بالبيت وانزل عالجامع» — بيشتغل والتطبيق مفتوح أو بالخلفية', checked: c.on, onChange: (v) => setSunnahRemind({ on: v }) }),
    c.on ? h('div', { class: 'wp-mins' }, h('span', null, 'بعد الأذان بـ'),
      [2, 5, 10].map((m) => h('button', { type: 'button', 'aria-pressed': String(c.min === m), onclick: () => setSunnahRemind({ min: m }) }, minutesText(m)))) : null,
    c.on ? PRAYERS.map((k) => toggleRow({ title: PRAYER_NAMES[k], sub: `${rakText(QABLIYYA[k].rak)} — ${QABLIYYA[k].strong ? 'مؤكّدة' : 'مستحبّة'}`, checked: Boolean(c.prayers[k]), onChange: (v) => setSunnahRemind({ prayers: { ...c.prayers, [k]: v } }) })) : null);
}
