import { preparing,byDate } from '../academics.js';
// صفحة الأسبوع بالتخطيط (فكرة النسخة الأولى بشكل أحسن):
// أسابيع الشهر ← خطة الشهر من المكتبة ← الصندوق ← مهام الأسبوع بلا يوم ← الأيام (بالبيت/بالشغل، الفراغ، الفترات)
import { h, icon, badge, fill, openSheet, toast, haptic, openActions, openPicker, confirmSheet } from '../ui.js';
import { store } from '../store.js';
import { logicalToday, PERIODS, PERIOD_SKY } from '../prayer.js';
import { MONTHS, SHORT_MONTHS, WEEKDAYS, WEEK_SHORT, addDays, parseISO, weekStartOf, weekDates, addMonths, time12, fromMin, countText, tasksText, shortDate, daysBetween } from '../dates.js';
import { tasksOn, isDoneOn, periodOf, dayTaskStats, sortTasks, TAGS } from '../tasks.js';
import { shiftOn } from '../shifts.js';
import { sleepCfg, sleepTimes } from '../sleep.js';
import { tintHex } from '../icons.js';
import { unitsFor, plannedUnits } from '../libitems.js';
import { EVENT_KINDS, eventsOn } from '../events.js';
import {
  monthOfWeek, weeksOfMonth, boxTasks, weekPool, weekLoad, placeTask, dayFree, estOf, planEntries, entryStats, addPlanTasks,
  removePlanEntry, orderTasks, deadlineOf, suggestWeeks, suggestDays, applyWeeks, applyDays, rollWeeks,
} from '../planning.js';
import { secTitle } from './components.js';
import { openCapture, openTaskSheet, STATION_NAMES } from './capture.js';
import { openDaySheet } from './daysheet.js';
import { linkedItem } from './taskopen.js';
import { examsBetween, openExam } from './study.js';
import { openWeekReview, reviewDone } from './review.js';
import { openEventForm } from './eventform.js';

const SHORT = { fajr: 'الفجر', morning: 'الصباح', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
let weekStart = null;
const openDays = new Set();
let boxAll = false;

/* ---------- أدوات ---------- */
const hShort = (m) => (m < 60 ? `${Math.max(0, Math.round(m))} د` : `${+(m / 60).toFixed(1)} س`);
function hWords(m) {
  if (m < 25) return `${Math.round(m)} د`;
  if (m < 45) return 'نص ساعة';
  if (m < 75) return 'ساعة';
  if (m < 105) return 'ساعة ونص';
  if (m < 135) return 'ساعتين';
  return `${+(m / 60).toFixed(1)} س`;
}
const unitsText = (n) => countText(n, ['وحدة', 'وحدتين', 'وحدات', 'وحدة']);
function rangeText(ws) {
  const a = parseISO(ws), b = parseISO(addDays(ws, 6));
  const two = a.getMonth() !== b.getMonth();
  return `${a.getDate()}${two ? ` ${SHORT_MONTHS[a.getMonth()]}` : ''} — ${b.getDate()}${two ? ` ${SHORT_MONTHS[b.getMonth()]}` : ''}`;
}
export function colorOf(t) {
  const it = linkedItem(t);
  return tintHex(it?.color || (TAGS[t.tag] || TAGS.general).tint);
}
function shiftPill(d) {
  const sh = shiftOn(d);
  if (!sh) return null;
  if (sh.kind === 'home' && sh.last) return h('span', { class: 'wv-pill p' }, icon('suitcase', 9), 'يوم التجهيز');
  return h('span', { class: `wv-pill ${sh.kind === 'work' ? 'w' : 'h'}` }, icon(sh.kind === 'work' ? 'briefcase' : 'house', 9), `${sh.kind === 'work' ? 'بالشغل' : 'بالبيت'} ${sh.dayNo}/${sh.length}`);
}
const workText = () => { const w = sleepCfg().work; return w?.from && w?.to ? `الشغل ${time12(w.from)} — ${time12(w.to)}` : 'يوم شغل'; };
// اسم مختصر للشرائح: «الاحتجاج بالآثار…: 25 صفحة» بدل الاسم الطويل كامل، و«مجالس فقه النفس 001» بلا تكرار اسم السلسلة
export function shortTitle(t) {
  const s = t.title || '';
  const it = linkedItem(t);
  if (!it?.name || !s.startsWith(`${it.name}: `)) return s;
  const unit = s.slice(it.name.length + 2).split(' | ')[0].trim();
  if (unit.includes(it.name)) return unit;
  const nm = it.name.length > 16 ? `${it.name.split(/\s+/).slice(0, 2).join(' ')}…` : it.name;
  return `${nm}: ${unit}`;
}
function chip(t, extra = null, onTap = () => openMoveSheet(t.id)) {
  return h('button', { type: 'button', class: `wv-ch${t.done ? ' ok' : ''}`, style: { '--c': colorOf(t) }, onclick: onTap }, shortTitle(t), extra ? h('small', null, extra) : null);
}

/* ---------- الصفحة ---------- */
export function weekView(ctx, today) {
  rollWeeks(today);
  if (!weekStart) weekStart = weekStartOf(today);
  const mk = monthOfWeek(weekStart);
  const weeks = weeksOfMonth(mk);
  const root = h('div', { class: 'wv' });
  root.append(monthNav(ctx, mk, weeks, today));
  if (weekStart <= today) {
    root.append(h('button', { type: 'button', class: `rv-open${reviewDone(weekStart) ? ' done' : ''}`, onclick: () => openWeekReview(weekStart) },
      icon(reviewDone(weekStart) ? 'check' : 'calendar-check', 14), reviewDone(weekStart) ? 'راجعت هالأسبوع — افتح المراجعة' : 'مراجعة الأسبوع: أرقامك، وين قصّرت، والجاي', icon('chevL', 12)));
  }
  root.append(monthPlanCard(ctx, mk, today), boxCard(ctx, mk, today), poolCard(ctx, weeks, today), daysSection(ctx, today));
  return root;
}

function monthNav(ctx, mk, weeks, today) {
  const go = (m) => { const ws = weeksOfMonth(m); const cur = weekStartOf(today); weekStart = ws.includes(cur) ? cur : ws[0]; haptic('select'); ctx.refresh(); };
  const strip = h('div', { class: 'wv-wks' }, weeks.map((ws, i) => {
    const past = addDays(ws, 6) < today;
    const cur = ws === weekStartOf(today);
    const L = weekLoad(ws, today);
    const pct = past ? (L.n ? L.done / L.n : 0) : L.pct;
    return h('button', { type: 'button', class: `wv-wk${ws === weekStart ? ' on' : ''}${past ? ' past' : ''}`, onclick: () => { if (ws !== weekStart) { weekStart = ws; haptic('select'); ctx.refresh(); } } },
      h('b', null, `الأسبوع ${i + 1}`), h('small', null, rangeText(ws)),
      h('span', { class: 'wv-ld' }, h('i', { style: { width: `${Math.round(pct * 100)}%` } })),
      h('span', { class: 'wv-wn' }, [L.n ? tasksText(L.n) : 'فاضي', cur ? 'هلّق' : past ? 'مضى' : null].filter(Boolean).join(' · ')));
  }));
  requestAnimationFrame(() => { const on = strip.querySelector('.on'); if (on) strip.scrollLeft = on.offsetLeft - strip.clientWidth / 2 + on.clientWidth / 2; });
  const [y, m] = mk.split('-').map(Number);
  return h('div', { class: 'wv-top' },
    h('div', { class: 'wv-mh' },
      h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'الشهر السابق', onclick: () => go(addMonths(mk, -1)) }, icon('chevR', 16)),
      h('button', { type: 'button', class: 'wv-mlbl', onclick: () => { weekStart = weekStartOf(today); ctx.refresh(); } }, `${MONTHS[m - 1]}${y !== Number(today.slice(0, 4)) ? ` ${y}` : ''}`),
      h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'الشهر الجاي', onclick: () => go(addMonths(mk, 1)) }, icon('chevL', 16))),
    strip);
}

/* ---------- خطة الشهر من المكتبة ---------- */
const DEF = { study: ['grad', 'sky'], book: ['book', 'brown'], self: ['spa', 'violet'], series: ['clapper', 'rose'] };
function itemOf(type, itemId) {
  const s = store.state;
  if (type === 'study') return s.subjects.find((x) => x.id === itemId) || null;
  if (type === 'book') return s.books.find((x) => x.id === itemId) || null;
  return s.series.find((x) => x.id === itemId) || null;
}
function entrySub(e, st, today) {
  const it = itemOf(e.type, e.itemId);
  if (e.type === 'study') {
    const ex = (store.state.exams || []).filter((x) => x.subjectId === e.itemId && preparing(store.state,x)).sort(byDate)[0];
    return `${countText(st.total, ['محاضرة', 'محاضرتين', 'محاضرات', 'محاضرة'])}${ex ? ` · قبل المذاكرة ${shortDate(ex.date)}` : ''}`;
  }
  if (e.type === 'book' && it?.mode === 'pages' && !it?.seriesId) return `${st.pages} صفحة بـ ${countText(st.total, ['جلسة', 'جلستين', 'جلسات', 'جلسة'])}`;
  if (e.type === 'book') return countText(st.total, ['درس', 'درسين', 'دروس', 'درس']);
  return countText(st.total, ['حلقة', 'حلقتين', 'حلقات', 'حلقة']);
}
function monthPlanCard(ctx, mk, today) {
  const m = Number(mk.slice(5));
  const entries = planEntries(mk).filter((e) => itemOf(e.type, e.itemId));
  const stats = entries.map((e) => entryStats(e));
  const sum = (k) => stats.reduce((a, x) => a + x[k], 0);
  const total = sum('total'), done = sum('done'), box = sum('box'), sched = sum('sched');
  return h('div', null,
    secTitle(`خطة ${MONTHS[m - 1]}`, { ic: 'book-open', count: 'من المكتبة' }),
    h('div', { class: 'group wv-mp' },
      h('div', { class: 'wv-mph' }, h('span', { class: 'wv-mpi' }, icon('flag', 15)),
        h('span', { class: 'wv-mpt' }, h('b', null, entries.length ? `${countText(entries.length, ['عنصر واحد', 'عنصرين', 'عناصر', 'عنصر'])} هالشهر` : 'شو بدك تخلّص هالشهر؟'),
          h('small', null, entries.length ? `${unitsText(total)} · خلصت ${done} · بالأسابيع ${sched} · بالصندوق ${box}` : 'اختار من مكتبتك: محاضرات، صفحات، حلقات — وبينزلوا بالصندوق')),
        total ? h('b', { class: 'wv-mpc num' }, `${Math.round((done / total) * 100)}٪`) : null),
      entries.map((e, i) => {
        const st = stats[i];
        const it = itemOf(e.type, e.itemId);
        const [ic, tint] = DEF[e.type] || DEF.book;
        const w = (n) => `${st.total ? (n / st.total) * 100 : 0}%`;
        return h('button', { type: 'button', class: 'wv-mi', onclick: () => entryActions(ctx, mk, e, it) },
          badge(it.icon || ic, it.color || tint, 34, it.image || null),
          h('span', { class: 'wv-mit' }, h('b', null, it.name), h('small', null, entrySub(e, st, today)),
            h('span', { class: 'wv-seg3' }, h('i', { class: 'd', style: { width: w(st.done) } }), h('i', { class: 'w', style: { width: w(st.sched) } }), h('i', { class: 'b', style: { width: w(st.box) } }))));
      }),
      entries.length ? h('div', { class: 'wv-key' }, h('span', null, h('i', { style: { background: '#4fd1a1' } }), 'خلصت'), h('span', null, h('i', { style: { background: '#4cb8d4' } }), 'بأسبوع'), h('span', null, h('i', { style: { background: 'rgba(232,196,106,.55)' } }), 'بالصندوق')) : null,
      h('button', { type: 'button', class: 'wv-addl', onclick: () => openMonthPicker(mk) }, icon('plus', 12), 'ضيف من المكتبة')));
}
function entryActions(ctx, mk, e, it) {
  const st = entryStats(e);
  openActions(it.name, [
    { icon: 'plus', label: 'ضيف كمان منها', run: () => openMonthPicker(mk, { type: e.type, itemId: e.itemId }) },
    st.box ? { icon: 'box-archive', label: 'شيل اللي بالصندوق', sub: `${tasksText(st.box)} لسّا ما إلها أسبوع`, run: () => { removePlanEntry(mk, e.id, { onlyBox: true }); toast('انشالوا من الصندوق'); } } : null,
    { icon: 'trash', label: 'شيلها من خطة الشهر', sub: 'مهامها اللي ما انعملت بتنحذف، والمنجزة بتضل', danger: true, run: async () => { if (await confirmSheet('شيلها من الخطة', `«${it.name}» ومهامها اللي ما انعملت (${tasksText(st.total - st.done)})؟`, 'شيلها')) removePlanEntry(mk, e.id); } },
  ].filter(Boolean));
}

/* ---------- الصندوق ---------- */
function boxCard(ctx, mk, today) {
  const list = orderTasks(boxTasks(), today);
  const more = list.length > 14 && !boxAll;
  const shown = more ? list.slice(0, 12) : list;
  const hasWeeks = weeksOfMonth(mk).some((ws) => addDays(ws, 6) >= today);
  return h('div', null,
    secTitle('الصندوق', { ic: 'box-archive', count: list.length || null }),
    h('div', { class: 'group wv-box' },
      list.length ? [
        h('p', { class: 'wv-sub' }, 'مهام لسّا ما إلها أسبوع. اضغط على وحدة لتنقلها.'),
        h('div', { class: 'wv-chips' }, shown.map((t) => chip(t, t.pages ? `${t.pages} ص` : null)),
          more ? h('button', { type: 'button', class: 'wv-more', onclick: () => { boxAll = true; ctx.refresh(); } }, `+${list.length - 12} كمان`) : null),
        hasWeeks ? h('button', { type: 'button', class: 'wv-auto sec', onclick: () => openAutoWeeks(mk) }, icon('wand-magic-sparkles', 13), 'وزّعهم على الأسابيع') : null,
      ] : h('p', { class: 'wv-sub' }, 'الصندوق فاضي. ضيف من خطة الشهر، أو أي مهمة بلا تاريخ بتنزل هون.')));
}

/* ---------- مهام الأسبوع بلا يوم ---------- */
function poolCard(ctx, weeks, today) {
  if (addDays(weekStart, 6) < today) return h('div');
  const list = orderTasks(weekPool(weekStart), today);
  const i = weeks.indexOf(weekStart);
  const isCur = weekStart === weekStartOf(today);
  return h('div', null,
    secTitle(isCur ? 'هالأسبوع بلا يوم' : `الأسبوع ${i + 1} بلا يوم`, { ic: 'calendar-week', count: list.length || null }),
    h('div', { class: 'group wv-box wv-pool' },
      list.length ? [
        h('div', { class: 'wv-chips', style: { marginTop: '0' } }, list.map((t) => chip(t, t.pages ? `${t.pages} ص` : null))),
        h('button', { type: 'button', class: 'wv-auto', onclick: () => openAutoDays(weekStart) }, icon('wand-magic-sparkles', 13), 'وزّعهم على الأيام'),
      ] : h('p', { class: 'wv-sub' }, boxTasks().length ? 'انقل من الصندوق لهالأسبوع، وبعدين وزّع على الأيام.' : 'كل مهام هالأسبوع إلها أيام.')));
}

/* ---------- الأيام ---------- */
function daysSection(ctx, today) {
  const days = weekDates(weekStart);
  const left = days.filter((d) => d >= today).length;
  const ex = examsBetween(days[0], days[6],true);
  let labelsShown = false;
  return h('div', null,
    secTitle('الأيام', { ic: 'calendar-days', count: left ? (left === 1 ? 'يوم باقي' : left === 2 ? 'يومين باقيين' : `${left} أيام باقية`) : 'مضى' }),
    ex.length ? h('div', { class: 'group rows', style: { marginBottom: '8px' } }, ex.map((e) => h('button', { type: 'button', class: 'row', onclick: () => openExam(e.id) },
      badge('grad', 'sky', 34),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, `${e.kindLabel}: ${e.subjectName}`), h('span', { class: 'row-sub' }, `${WEEKDAYS[parseISO(e.date).getDay()]} ${shortDate(e.date)}${e.time ? ` ${time12(e.time)}` : ''}`)),
      h('span', { class: 'pill warn' }, daysBetween(today, e.date) >= 0 ? (daysBetween(today, e.date) === 0 ? 'اليوم' : `بعد ${daysBetween(today, e.date)}`) : 'مضى')))) : null,
    h('div', { class: 'wv-days' }, days.map((d) => {
      const showLabels = !labelsShown && d >= today;
      if (showLabels) labelsShown = true;
      return dayCard(ctx, d, today, showLabels);
    })));
}

function dayCard(ctx, d, today, labels) {
  const dt = parseISO(d);
  const sh = shiftOn(d);
  const dateEl = h('span', { class: 'wv-dt' }, h('b', { class: 'num' }, String(dt.getDate())), h('small', null, SHORT_MONTHS[dt.getMonth()]));
  if (d < today) {
    const st = dayTaskStats(d, today);
    return h('button', { type: 'button', class: `wv-day past ${sh?.kind || ''}`, onclick: () => openDaySheet(d) },
      h('span', { class: 'wv-dh' }, dateEl, h('span', { class: 'wv-di' }, h('b', null, WEEKDAYS[dt.getDay()]), h('small', null, `مضى · ${st.total ? `أنجزت ${st.done} من ${st.total}` : 'ما كان في مهام'}`)), icon('chevL', 12)));
  }
  const isT = d === today;
  const all = tasksOn(d);
  const list = sortTasks(all.filter((t) => !t.recur), d);
  const rec = all.length - list.length;
  const doneN = list.filter((t) => isDoneOn(t, d)).length;
  const f = dayFree(d, today);
  const open = openDays.has(d);
  const sub = list.length ? `${tasksText(list.length)}${doneN ? ` · أنجزت ${doneN}` : ''}` : sh?.kind === 'work' ? workText() : 'فاضي';
  const leave = store.state.settings.shift?.leave;
  const evs = eventsOn(d);
  return h('section', { class: `wv-day ${sh?.kind || ''}${isT ? ' today' : ''}` },
    h('div', { class: 'wv-dh' }, dateEl,
      h('button', { type: 'button', class: 'wv-di', onclick: () => openDaySheet(d) },
        h('b', null, WEEKDAYS[dt.getDay()], isT ? h('span', { class: 'wv-pill t' }, 'اليوم') : null, shiftPill(d)),
        h('small', null, `${sub}${rec ? ` · ${countText(rec, ['متكرّرة وحدة', 'متكرّرتين', 'متكرّرة', 'متكرّرة'])}` : ''}`)),
      h('span', { class: `wv-free${f.free < 120 ? ' lo' : ''}` }, h('b', { class: 'num' }, hShort(f.free)), h('small', null, 'فراغ')),
      h('button', { type: 'button', class: 'wv-plus', 'aria-label': 'أضف مهمة', onclick: () => openCapture({ date: d }) }, icon('plus', 12))),
    stripEl(f.rows, labels),
    leave?.date === d ? h('div', { class: 'wv-evt' }, icon('car', 11), `الطلعة عالشغل ${leave.time ? time12(leave.time) : ''}`) : null,
    evs.length ? h('div', { class: 'wv-evs' }, evs.map((e) => h('button', { type: 'button', class: 'wv-ev', style: { '--c': (EVENT_KINDS[e.kind] || EVENT_KINDS.other).color || '#4cb8d4' }, onclick: () => (e.source === 'exam' ? openExam(e.id) : e.source === 'event' ? openEventForm(e.id) : null) }, icon((EVENT_KINDS[e.kind] || EVENT_KINDS.other).icon, 10), e.title))) : null,
    open ? periodsView(d, f, list) : (list.length ? h('div', { class: 'wv-tk' }, list.map((t) => {
      const k = periodOf(t, d);
      return chip(t, t.time ? time12(t.time) : k ? SHORT[k] : null);
    })) : null),
    h('button', { type: 'button', class: 'wv-exp', onclick: () => { if (open) openDays.delete(d); else openDays.add(d); haptic('select'); ctx.refresh(); } },
      icon(open ? 'chevron-up' : 'layer-group', 11), open ? 'سكّر الفترات' : 'افتح بالفترات'));
}

// شريط اليوم: الفترات الست بطولها الحقيقي — الفاتح فاضي، الغامق محجوز، المخطّط شغل، الرمادي نوم أو مضى
function stripEl(rows, labels) {
  return [
    h('div', { class: 'wv-strip' }, rows.map((r) => {
      const wk = r.len && r.work >= r.len * 0.8;
      const off = !wk && (r.past || (r.free <= 0 && !r.booked));
      const pct = r.free ? Math.min(100, (r.booked / r.free) * 100) : (r.booked ? 100 : 0);
      return h('span', { class: wk ? 'wk' : off ? 'sl' : '', style: { flex: String(Math.max(8, r.len)), '--sk': PERIOD_SKY[r.k] } }, wk || off ? null : h('i', { style: { width: `${pct}%` } }));
    })),
    labels ? h('div', { class: 'wv-stl' }, rows.map((r) => h('span', { style: { flex: String(Math.max(8, r.len)) } }, SHORT[r.k]))) : null,
  ];
}

// اليوم بالفترات: كل فترة بوقتها وفراغها، والشغل والنوم، والمهام فيها
function periodsView(d, f, list) {
  const rows = f.rows;
  const byK = (keys) => list.filter((t) => keys.includes(periodOf(t, d)));
  const loose = list.filter((t) => !periodOf(t, d));
  const out = [];
  if (loose.length) out.push(h('div', { class: 'wv-per', style: { '--sk': 'var(--ink3)' } }, h('span', { class: 'wv-pk' }),
    h('span', { class: 'wv-pm' }, h('span', { class: 'wv-pt' }, 'بلا فترة', h('em', null, 'بأي وقت اليوم')), h('div', { class: 'wv-pz' }, loose.map((t) => chip(t, `${estOf(t)} د`))))));
  const bed = sleepTimes(d).bed;
  const w = sleepCfg().work;
  for (let i = 0; i < rows.length;) {
    const isWork = (r) => r.len && r.work >= r.len * 0.8;
    let j = i;
    if (isWork(rows[i])) while (j + 1 < rows.length && isWork(rows[j + 1])) j += 1;
    const grp = rows.slice(i, j + 1);
    i = j + 1;
    const keys = grp.map((r) => r.k);
    const k = keys[0];
    const free = grp.reduce((a, r) => a + r.left, 0);
    const work = grp.some((r) => r.work > 0);
    const allWork = isWork(grp[0]);
    const rest = grp.reduce((a, r) => a + r.rest, 0);
    const names = grp.length > 1 ? `${keys.slice(0, -1).map((x) => SHORT[x]).join(' و')} و${SHORT[keys[keys.length - 1]]}` : STATION_NAMES[k];
    const tasks = byK(keys);
    out.push(h('div', { class: 'wv-per', style: { '--sk': PERIOD_SKY[k] } }, h('span', { class: 'wv-pk' }),
      h('span', { class: 'wv-pm' },
        h('span', { class: 'wv-pt' }, names,
          allWork ? h('span', { class: 'wv-fb wk' }, 'بالشغل') : free > 0 ? h('span', { class: 'wv-fb' }, `فراغ ${hWords(free)}`) : h('span', { class: 'wv-fb no' }, grp[0].past ? 'مضت' : 'ما في فراغ'),
          h('em', null, `${time12(fromMin(grp[0].from))} — ${time12(fromMin(grp[grp.length - 1].to))}`)),
        work && w?.from ? h('div', { class: 'wv-busy' }, icon('briefcase', 11), workLine(w, grp[0].from, grp[grp.length - 1].to)) : null,
        rest > 0 && k !== 'isha' ? h('div', { class: 'wv-sleep' }, icon('bed', 11), 'نوم أو قيلولة (الروتين الثابت)') : null,
        tasks.length ? h('div', { class: 'wv-pz' }, tasks.map((t) => chip(t, t.time ? time12(t.time) : `${estOf(t)} د`))) : null,
        !allWork && free > 0 ? h('div', { class: 'wv-pz' }, h('button', { type: 'button', class: 'wv-drop', onclick: () => putHere(d, k) }, icon('plus', 10), 'حط مهمة هون')) : null,
        k === 'isha' ? h('div', { class: 'wv-sleep' }, icon('moon', 11), `النوم ${time12(fromMin(bed))}`) : null)));
  }
  return h('div', { class: 'wv-pers' }, out);
}
// سطر الشغل بالفترة: «بالشغل لـ 8:40 م» إذا بلّش قبلها، «الشغل من 8:00 ص» إذا بلّش فيها
function workLine(w, a, b) {
  const [fh, fm] = w.from.split(':').map(Number);
  const [th, tm] = w.to.split(':').map(Number);
  const f = fh * 60 + fm;
  let t = th * 60 + tm;
  if (t <= f) t += 1440;
  if (f <= a) return `بالشغل لـ ${time12(w.to)}`;
  if (t >= b) return `الشغل من ${time12(w.from)}`;
  return `الشغل ${time12(w.from)} — ${time12(w.to)}`;
}
function putHere(d, k) {
  const cands = orderTasks([...weekPool(weekStartOf(d)), ...boxTasks()]);
  if (!cands.length) { openCapture({ date: d, period: k }); return; }
  openPicker({
    title: `حط مهمة بـ${STATION_NAMES[k]}`, value: null,
    options: [...cands.map((t) => ({ value: t.id, label: shortTitle(t), sub: `${t.week ? 'هالأسبوع' : 'الصندوق'} · ${estOf(t)} د` })), { value: '__new', label: 'مهمة جديدة', sub: 'من نافذة الإضافة' }],
    onPick: (v) => { if (v === '__new') setTimeout(() => openCapture({ date: d, period: k }), 250); else { placeTask(v, { date: d, period: k }); haptic('success'); toast(`انحطّت ${STATION_NAMES[k]}`); } },
  });
}

/* ---------- «وين بدك تحطها؟» ---------- */
export function openMoveSheet(id) {
  const today = logicalToday();
  const t0 = store.state.tasks.find((x) => x.id === id);
  if (!t0) return;
  if (t0.recur) { openTaskSheet(id, t0.date || today); return; }
  let selWeek = t0.date ? weekStartOf(t0.date) : t0.week || (weekStart && addDays(weekStart, 6) >= today ? weekStart : weekStartOf(today));
  let selDay = t0.date && t0.date >= today ? t0.date : null;
  let selPeriod = selDay ? periodOf(t0, selDay) : null;
  openSheet(null, (body, close) => {
    function render() {
      const t = store.state.tasks.find((x) => x.id === id);
      if (!t) { close(); return; }
      const it = linkedItem(t);
      const dl = deadlineOf(t, today);
      const cur = weekStartOf(today);
      const weeks = Array.from({ length: 6 }, (_, i) => addDays(cur, i * 7));
      if (!weeks.includes(selWeek)) weeks.push(selWeek);
      const days = weekDates(selWeek);
      const f = selDay ? dayFree(selDay, today) : null;
      fill(body, [
        h('div', { class: 'wv-sht' },
          badge(it?.icon || (TAGS[t.tag] || TAGS.general).icon || 'list-check', it?.color || (TAGS[t.tag] || TAGS.general).tint, 40, t.link?.image || it?.image || null),
          h('span', null, h('b', null, t.title), h('small', null, [it?.name && !t.title.startsWith(it.name) ? it.name : null, `${estOf(t)} د`, dl ? `قبل ${shortDate(dl)}` : null].filter(Boolean).join(' · '))),
          h('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 18))),
        h('div', { class: 'wv-fl' }, 'الأسبوع'),
        h('div', { class: 'wv-chips wv-wsel' }, weeks.map((ws) => h('button', { type: 'button', class: `wv-ch${ws === selWeek ? ' sel' : ''}`, style: { '--c': 'var(--accent)' }, onclick: () => { selWeek = ws; selDay = null; selPeriod = null; render(); } }, ws === cur ? 'هالأسبوع' : rangeText(ws)))),
        h('div', { class: 'wv-fl' }, 'اليوم', h('em', null, 'الرقم = فراغه')),
        h('div', { class: 'wv-g7' }, days.map((d) => {
          const past = d < today;
          const sh = shiftOn(d);
          const fr = past ? 0 : dayFree(d, today).free;
          return h('button', { type: 'button', class: `${past ? 'x' : ''}${sh?.kind === 'work' ? ' w' : ''}${d === selDay ? ' on' : ''}`, disabled: past ? true : null, onclick: () => { selDay = selDay === d ? null : d; selPeriod = null; render(); } },
            WEEK_SHORT[parseISO(d).getDay()], h('b', { class: 'num' }, String(parseISO(d).getDate())), h('em', null, past ? '—' : hShort(fr)));
        })),
        selDay ? [
          h('div', { class: 'wv-fl' }, `الفترة (${WEEKDAYS[parseISO(selDay).getDay()]})`, h('em', null, 'اختياري')),
          h('div', { class: 'wv-g6' }, f.rows.map((r) => h('button', { type: 'button', class: `${r.left <= 0 ? 'no' : ''}${selPeriod === r.k ? ' on' : ''}`, style: { '--sk': PERIOD_SKY[r.k] }, onclick: () => { selPeriod = selPeriod === r.k ? null : r.k; render(); } },
            STATION_NAMES[r.k], h('small', null, r.len && r.work >= r.len * 0.8 ? 'بالشغل' : r.left > 0 ? hWords(r.left) : 'ما في')))),
        ] : null,
        h('div', { class: 'wv-row' },
          t.date || t.week ? h('button', { type: 'button', onclick: () => { placeTask(id, {}); haptic('select'); toast('رجعت للصندوق'); close(); } }, 'رجّعها للصندوق') : null,
          h('button', { type: 'button', class: 'y', onclick: () => {
            if (selDay) { placeTask(id, { date: selDay, period: selPeriod }); toast(`انحطّت ${WEEKDAYS[parseISO(selDay).getDay()]}${selPeriod ? ` · ${STATION_NAMES[selPeriod]}` : ''}`); }
            else { placeTask(id, { week: selWeek }); toast(selWeek === cur ? 'انحطّت بمهام هالأسبوع' : `انحطّت بأسبوع ${rangeText(selWeek)}`); }
            haptic('success'); close();
          } }, selDay ? 'حطها هون' : 'حطها بهالأسبوع')),
        h('button', { type: 'button', class: 'link-btn wv-edit', onclick: () => { close(); setTimeout(() => openTaskSheet(id, t.date || today), 250); } }, icon('pen', 11), 'تعديل المهمة'),
      ]);
    }
    render();
  });
}

/* ---------- خطة الشهر: اختار من المكتبة ---------- */
const libTiles = () => {
  const s = store.state;
  return [
    ...(s.subjects || []).filter((x) => !x.archived && (x.lectures || []).length).map((x) => ({ type: 'study', it: x, n: countText(x.lectures.length, ['محاضرة', 'محاضرتين', 'محاضرات', 'محاضرة']) })),
    ...(s.books || []).map((x) => { const u = unitsFor('book', x.id); return { type: 'book', it: x, n: u ? countText(u.length, ['درس', 'درسين', 'دروس', 'درس']) : x.totalPages ? `${x.totalPages} صفحة` : 'كتاب' }; }),
    ...(s.series || []).filter((x) => x.kind !== 'book' && (x.episodes || []).length).map((x) => ({ type: x.kind === 'self' ? 'self' : 'series', it: x, n: countText(x.episodes.length, ['حلقة', 'حلقتين', 'حلقات', 'حلقة']) })),
  ];
};
const unitDone = (u) => Boolean(u.done) || (u.mastery || 0) >= 100;
export function openMonthPicker(mk, preset = null) {
  const today = logicalToday();
  const m = Number(mk.slice(5));
  let sel = preset;
  let picked = null, amount = 0, per = 25;
  openSheet(null, (body, close, { setTitle } = {}) => {
    function pick(x) {
      sel = { type: x.type, itemId: x.it.id };
      picked = null;
      render();
    }
    function render() {
      if (!sel) {
        fill(body, [
          h('div', { class: 'wv-ph' }, h('b', null, `شو بدك تخلّص ب${MONTHS[m - 1]}؟`), h('small', null, 'اختار مادة أو كتاب أو سلسلة')),
          h('div', { class: 'wv-lib' }, libTiles().map((x) => {
            const [ic, tint] = DEF[x.type] || DEF.book;
            return h('button', { type: 'button', class: 'wv-li', style: { '--c': tintHex(x.it.color || tint) }, onclick: () => pick(x) },
              h('span', { class: 'wv-lim' }, x.it.image ? h('img', { src: x.it.image, alt: '' }) : icon(x.it.icon || ic, 20)), h('b', null, x.it.name), h('small', null, x.n));
          })),
        ]);
        return;
      }
      const it = itemOf(sel.type, sel.itemId);
      if (!it) { sel = null; render(); return; }
      const planned = plannedUnits();
      const back = h('button', { type: 'button', class: 'link-btn', onclick: () => { sel = null; render(); } }, icon('chevR', 12), 'رجوع');
      const units = sel.type === 'study' ? it.lectures || [] : sel.type === 'book' ? unitsFor('book', it.id) : it.episodes || [];
      const add = (list) => {
        if (!list.length) { toast('ما اخترت شي.', { kind: 'warn' }); return; }
        addPlanTasks(mk, sel.type, it.id, list);
        haptic('success');
        toast(`نزلوا ${tasksText(list.length)} للصندوق`);
        close();
      };
      // كتاب بالصفحات: كم صفحة هالشهر، مقسومة جلسات
      if (sel.type === 'book' && !units) {
        const inPlan = store.state.tasks.filter((t) => !t.done && t.link?.kind === 'book' && t.link.itemId === it.id).reduce((a, t) => a + (t.pages || 0), 0);
        const from = (it.pagesRead || 0) + inPlan + 1;
        const leftP = Math.max(0, (it.totalPages || from + 99) - from + 1);
        if (!amount) amount = Math.min(100, leftP) || 50;
        const n = Math.ceil(amount / per);
        fill(body, [
          h('div', { class: 'wv-ph' }, back, h('b', null, `${it.name} — كم صفحة هالشهر؟`)),
          h('div', { class: 'wv-amt' },
            h('button', { type: 'button', class: 'icon-btn small', onclick: () => { amount = Math.max(per, amount - 10); render(); } }, icon('minus', 14)),
            h('b', { class: 'num' }, String(amount)),
            h('button', { type: 'button', class: 'icon-btn small', onclick: () => { amount = Math.min(leftP || 2000, amount + 10); render(); } }, icon('plus', 14)),
            h('small', null, `من ص ${from} لـ ${from + amount - 1}`)),
          h('div', { class: 'wv-fl' }, 'مقسّمة على جلسات من'),
          h('div', { class: 'wv-chips', style: { marginTop: '0' } }, [15, 25, 50].map((p) => h('button', { type: 'button', class: `wv-ch${per === p ? ' sel' : ''}`, style: { '--c': 'var(--accent)' }, onclick: () => { per = p; render(); } }, `${p} صفحة`))),
          h('p', { class: 'wv-sub', style: { marginTop: '8px' } }, `= ${countText(n, ['جلسة وحدة', 'جلستين', 'جلسات', 'جلسة'])} · كل وحدة تقريباً ${Math.round(per * 1.4)} دقيقة`),
          h('button', { type: 'button', class: 'btn block', style: { marginTop: '12px' }, onclick: () => add(Array.from({ length: n }, (_, i) => { const p = Math.min(per, amount - i * per); return { title: `${it.name}: ${p} صفحة`, pages: p, estimate: Math.round(p * 1.4) }; })) }, icon('box-archive', 15), `نزّل ${tasksText(n)} للصندوق`),
        ]);
        return;
      }
      // سلسلة: كم حلقة هالشهر، من الجاية
      if (sel.type === 'self' || sel.type === 'series') {
        const fresh = units.filter((u) => !unitDone(u) && !planned.has(u.id));
        if (!amount) amount = Math.min(8, fresh.length);
        const list = fresh.slice(0, amount);
        fill(body, [
          h('div', { class: 'wv-ph' }, back, h('b', null, `${it.name} — كم حلقة هالشهر؟`)),
          fresh.length ? [
            h('div', { class: 'wv-amt' },
              h('button', { type: 'button', class: 'icon-btn small', onclick: () => { amount = Math.max(1, amount - 1); render(); } }, icon('minus', 14)),
              h('b', { class: 'num' }, String(amount)),
              h('button', { type: 'button', class: 'icon-btn small', onclick: () => { amount = Math.min(fresh.length, amount + 1); render(); } }, icon('plus', 14)),
              h('small', null, list.length ? `من «${list[0].title}»` : '')),
            h('div', { class: 'wv-units' }, list.map((u) => h('div', { class: 'wv-un on' }, h('span', { class: 'wv-cb' }, icon('check', 9)), u.title, h('em', null, u.duration ? `${Math.max(10, Math.round(u.duration / 60))} د` : '')))),
            h('button', { type: 'button', class: 'btn block', style: { marginTop: '12px' }, onclick: () => add(list.map((u) => ({ title: `${it.name}: ${u.title}`, unitId: u.id, estimate: u.duration ? Math.max(10, Math.round(u.duration / 60)) : 30 }))) }, icon('box-archive', 15), `نزّل ${tasksText(list.length)} للصندوق`),
          ] : h('p', { class: 'wv-sub' }, 'كل حلقاتها إما خلصت أو مخطّطة.'),
        ]);
        return;
      }
      // مادة أو كتاب بدروس: بتعلّم الوحدات
      if (!picked) picked = new Set(units.filter((u) => !unitDone(u) && !planned.has(u.id)).map((u) => u.id));
      const ex = sel.type === 'study' ? (store.state.exams || []).filter((x) => x.subjectId === it.id && preparing(store.state,x)).sort(byDate)[0] : null;
      const avail = units.filter((u) => !unitDone(u) && !planned.has(u.id));
      const word = sel.type === 'study' ? 'محاضراته' : 'دروسه';
      fill(body, [
        h('div', { class: 'wv-ph' }, back, h('b', null, `${it.name} — شو من ${word}؟`)),
        h('div', { class: 'wv-units' }, units.map((u) => {
          const dn = unitDone(u), pl = planned.has(u.id);
          const on = picked.has(u.id);
          return h('button', { type: 'button', class: `wv-un${on ? ' on' : ''}${dn || pl ? ' dis' : ''}`, disabled: dn || pl ? true : null, onclick: () => { if (on) picked.delete(u.id); else picked.add(u.id); render(); } },
            h('span', { class: 'wv-cb' }, on || dn ? icon('check', 9) : null), u.title, h('em', null, dn ? 'خالصة' : pl ? 'مخطّطة' : `${u.estimate || 45} د`));
        })),
        h('div', { class: 'wv-chips' },
          h('button', { type: 'button', class: 'wv-ch', style: { '--c': 'var(--accent)' }, onclick: () => { picked = new Set(avail.map((u) => u.id)); render(); } }, 'كل الباقي'),
          ex ? h('button', { type: 'button', class: 'wv-ch', style: { '--c': 'var(--accent)' }, onclick: () => { picked = new Set(avail.filter((u) => ex.lectureIds?.includes(u.id)).map((u) => u.id)); render(); } }, `المذاكرة الجاية بس (${shortDate(ex.date)})`) : null,
          h('button', { type: 'button', class: 'wv-ch', style: { '--c': 'var(--accent)' }, onclick: () => { picked = new Set(); render(); } }, 'ولا شي')),
        h('button', { type: 'button', class: 'btn block', style: { marginTop: '12px' }, disabled: picked.size ? null : true, onclick: () => add(units.filter((u) => picked.has(u.id)).map((u) => ({ title: `${it.name}: ${u.title}`, unitId: u.id, estimate: u.estimate || (u.duration ? Math.max(10, Math.round(u.duration / 60)) : 45) }))) },
          icon('box-archive', 15), picked.size ? `نزّل ${tasksText(picked.size)} للصندوق` : 'اختار شي'),
      ]);
    }
    render();
  }, { tall: true });
}

/* ---------- التوزيع التلقائي: اقتراح بينعرض قبل ---------- */
function sugRows(rows) { return h('div', { class: 'wv-sug' }, rows); }
function sugChip(t, extra) { return h('span', { style: { '--c': colorOf(t) } }, shortTitle(t), extra ? h('em', null, extra) : null); }
function weekKindText(ws) {
  const k = weekDates(ws).map((d) => shiftOn(d)?.kind).filter(Boolean);
  if (!k.length) return '';
  const w = k.filter((x) => x === 'work').length;
  return w >= 5 ? 'بالشغل' : w <= 2 ? 'بالبيت' : 'بيت وشغل';
}
function openAutoWeeks(mk) {
  const today = logicalToday();
  const list = suggestWeeks(mk, today);
  if (!list.length) { toast('ما في شي بالصندوق لنوزّعه.'); return; }
  const weeks = weeksOfMonth(mk).filter((ws) => addDays(ws, 6) >= today);
  const all = weeksOfMonth(mk);
  openSheet(null, (body, close) => {
    fill(body, [
      h('div', { class: 'wv-ph' }, h('b', null, `${tasksText(list.length)} على أسابيع ${MONTHS[Number(mk.slice(5)) - 1]}`), h('small', null, 'الأسابيع الأفضى بتاخد أكتر، والمحاضرات قبل مذاكرتها وبترتيبها')),
      sugRows(weeks.map((ws) => {
        const xs = list.filter((x) => x.ws === ws);
        return h('div', { class: 'wv-sr' }, h('span', { class: 'wv-sd' }, `الأسبوع ${all.indexOf(ws) + 1}`, h('small', null, [rangeText(ws), weekKindText(ws)].filter(Boolean).join(' · '))),
          h('span', { class: 'wv-sx' }, xs.length ? xs.map((x) => sugChip(x.t)) : h('span', { class: 'none' }, 'خلّيناه فاضي')));
      })),
      h('div', { class: 'wv-row' },
        h('button', { type: 'button', onclick: () => close() }, 'بوزّعهم بإيدي'),
        h('button', { type: 'button', class: 'y', onclick: () => { applyWeeks(list); haptic('success'); toast(`توزّعوا ${tasksText(list.length)} على الأسابيع`); close(); } }, 'وزّعهم هيك')),
    ]);
  }, { tall: true });
}
function openAutoDays(ws) {
  const today = logicalToday();
  const list = suggestDays(ws, today);
  if (!list.length) { toast('ما في مهام بلا يوم بهالأسبوع.'); return; }
  const days = weekDates(ws).filter((d) => d >= today);
  openSheet(null, (body, close) => {
    fill(body, [
      h('div', { class: 'wv-ph' }, h('b', null, 'هيك منقترح نوزّعهم'), h('small', null, `${tasksText(list.length)} على الأيام الباقية، حسب فراغك (أيام البيت أكتر)`)),
      sugRows(days.map((d) => {
        const xs = list.filter((x) => x.d === d);
        const sh = shiftOn(d);
        const kind = d === today ? 'اليوم' : sh?.kind === 'work' ? 'بالشغل' : sh?.last ? 'تجهيز' : sh ? 'بالبيت' : '';
        return h('div', { class: 'wv-sr' }, h('span', { class: 'wv-sd' }, WEEKDAYS[parseISO(d).getDay()], h('small', null, [kind, hShort(dayFree(d, today).free)].filter(Boolean).join(' · '))),
          h('span', { class: 'wv-sx' }, xs.length ? xs.map((x) => sugChip(x.t, x.k ? SHORT[x.k] : null)) : h('span', { class: 'none' }, 'خلّيناه فاضي')));
      })),
      h('div', { class: 'wv-row' },
        h('button', { type: 'button', onclick: () => close() }, 'بوزّعهم بإيدي'),
        h('button', { type: 'button', class: 'y', onclick: () => { applyDays(list); haptic('success'); toast(`توزّعوا ${tasksText(list.length)} على الأيام`); close(); } }, 'وزّعهم هيك')),
    ]);
  }, { tall: true });
}
