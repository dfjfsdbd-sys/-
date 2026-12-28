import {workActions,monthWorkNote} from './workMonth.js';
// الخطة: الأسبوع (يوم يوم مع التقدّم)، الشهر (تقويم بالنوبات والمواعيد)، والأهداف
import { h, icon, badge, ring, bar, fill, openSheet, toast, haptic, segmented } from '../ui.js';
import { store, uid } from '../store.js';
import { logicalToday, PERIOD_SKY } from '../prayer.js';
import { tasksOn, isDoneOn, sortTasks, dayTaskStats, deadlines } from '../tasks.js';
import { MONTHS, SHORT_MONTHS, weekStartOf, weekDates, weekLabel, addDays, parseISO, WEEKDAYS, WEEK_SHORT, WEEK_START, monthLabel, addMonths, daysInMonth, iso, dayLabel, shortDate, daysBetween, time12, tasksText, inDaysText } from '../dates.js';
import { shiftOn, SHIFT_NAMES, nextShiftStart } from '../shifts.js';
import { dayVerdict, commitActive } from '../commit.js';
import { prayersDone } from '../worship.js';
import { pointsBetween } from '../rewards.js';
import { taskRow, secTitle } from './components.js';
import { openTaskSheet, openCapture } from './capture.js';
import { openDaySheet } from './daysheet.js';
import { renderGoalsInline } from './goals.js';
import { examsBetween, openExam } from './study.js';
import { EVENT_KINDS, eventsOn, bigEvents } from '../events.js';
import { openEventForm } from './eventform.js';
import { openWeekReview, reviewDone } from './review.js';
import { openActions } from '../ui.js';
import { renderProjectsInline } from './projects.js';
import { weekView } from './planweek.js';
import { bagList } from '../bag.js';
import { openBag } from './bag.js';
import { calLayers, toggleCalLayer, CAL_LAYERS, dayInfo, fastTag, fastNames, conflictsBetween, examShort, remindArrange, openLeaveSheet, openCalendarShare } from '../calendar.js';
import { fastedOn } from '../fasting.js';
import { hijriDate } from '../dates.js';

let mode = 'week';
// فتح التخطيط على قسم معيّن (مثلاً «المشاريع» من المكتبة)
export function setPlanMode(m) { mode = m; }
let month = null;

export function renderPlan(ctx) {
  const today = ctx.today;
  if (!month) month = today.slice(0, 7);
  const root = h('div', { class: 'plan' });
  root.append(h('header', { class: 'page-head' }, h('h1', null, 'التخطيط'),
    h('div', { class: 'head-actions' },
      mode === 'month' ? workActions(month,today,()=>ctx.refresh()) : null,
      mode === 'month' ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'شارك الجدول', onclick: () => openCalendarShare(month || today.slice(0, 7)) }, icon('share-nodes', 18)) : null,
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'أضف', onclick: () => openActions('أضف', [{ icon: 'plus', label: 'مهمة', run: () => openCapture() }, { icon: 'calendar-plus', label: 'حدث (موعد، مناسبة، سفر)', run: () => openEventForm(null, {}) }]) }, icon('plus', 20)))));
  root.append(h('div', { style: { padding: '4px 16px 0' } }, segmented([{ value: 'week', label: 'الأسبوع' }, { value: 'month', label: 'الشهر' }, { value: 'year', label: 'السنة' }, { value: 'goals', label: 'الأهداف' }, { value: 'projects', label: 'المشاريع' }], mode, (v) => { mode = v; ctx.refresh(); })));
  if (mode === 'week') root.append(weekView(ctx, today));
  else if (mode === 'month') root.append(monthView(ctx, today));
  else if (mode === 'year') root.append(yearView(ctx, today));
  else if (mode === 'projects') root.append(renderProjectsInline(ctx));
  else root.append(renderGoalsInline(ctx));
  return root;
}
export function planActions() { return null; }

/* ---------- الأسبوع: بملفه لحاله (planweek.js) ---------- */

/* ---------- الشهر: الأحداث بأسمائها، والنوبات، ولوح اليوم تحت ---------- */
let selDay = null;
function evColor(e) { return e.kind === 'commit' ? '#35b791' : e.kind === 'ramadan' ? '#35b791' : (EVENT_KINDS[e.kind] || EVENT_KINDS.other).color; }
function openEv(e) { if (e.source === 'exam') openExam(e.id); else if (e.source === 'event') openEventForm(e.id); }

function monthView(ctx, today) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const offset = (first.getDay() - WEEK_START + 7) % 7;
  const dim = daysInMonth(y, m - 1);
  if (!selDay || selDay.slice(0, 7) !== month) selDay = month === today.slice(0, 7) ? today : `${month}-01`;
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(h('span', { class: 'mc3 out' }));
  const L = calLayers();
  const shOn = Boolean(store.state.settings.shift?.enabled||store.state.settings.shift?.periods?.length);
  for (let dd = 1; dd <= dim; dd++) {
    const d = iso(new Date(y, m - 1, dd));
    const info = dayInfo(d);
    const sh = L.shift ? info.sh : null;
    const evs = [...(L.exams ? info.exams : []), ...(L.events ? info.events : [])];
    const st = dayTaskStats(d, today);
    const past = d < today;
    const v = commitActive() ? dayVerdict(d) : 'future';
    const fasting = L.fasting && info.fast.reasons.length && !info.fast.forbidden;
    const ftag = L.fasting ? fastTag(info.fast) : null;
    const conflict = L.shift && L.exams && info.conflict;
    let lpT = 0, lpDone = false;
    cells.push(h('button', {
      type: 'button', class: `mc3${d === today ? ' td' : ''}${d === selDay ? ' sel' : ''}${past ? ' past' : ''}${sh ? ` sh-${sh.kind}` : ''}${sh?.leave ? ' lv' : ''}${sh?.extra ? ' xw' : ''}${conflict ? ' cf' : ''}`,
      onclick: () => { if (lpDone) { lpDone = false; return; } selDay = d; haptic('select'); ctx.refresh(); },
      // ضغطة مطوّلة على يوم: إجازة أو تبديل
      onpointerdown: shOn ? () => { lpDone = false; clearTimeout(lpT); lpT = setTimeout(() => { lpDone = true; haptic('select'); openLeaveSheet(d, () => ctx.refresh()); }, 560); } : null,
      onpointerup: () => clearTimeout(lpT), onpointerleave: () => clearTimeout(lpT), onpointercancel: () => clearTimeout(lpT),
      oncontextmenu: (e) => e.preventDefault(),
    },
    conflict ? h('i', { class: 'mc3-x' }) : null,
    // الهلال جنب الرقم بنفس السطر (مش فوقه)
    h('b', { class: 'num' }, String(dd), fasting ? h('span', { class: 'mc3-fs' }, icon('moon', 8)) : null, v === 'done' ? h('i', { class: 'mc3-v ok' }) : v === 'broken' ? h('i', { class: 'mc3-v no' }) : null),
    ftag ? h('span', { class: `mc3-tag ${ftag.c}` }, ftag.t) : null,
    sh?.leave ? h('span', { class: 'mc3-tag lv' }, 'إجازة') : sh?.extra ? h('span', { class: 'mc3-tag xw' }, 'شغل') : null,
    evs.slice(0, 2).map((e) => h('span', { class: `mc3-ev${e.span ? ` span${e.first ? ' s' : ''}${e.last ? ' e' : ''}` : ''}${e.source === 'exam' && conflict ? ' bad' : ''}`, style: { '--c': evColor(e) } }, e.span && !e.first && (parseISO(d).getDay() !== WEEK_START) ? ' ' : e.source === 'exam' ? examShort(e) : e.title)),
    evs.length > 2 ? h('small', { class: 'mc3-more' }, `+${evs.length - 2}`) : null,
    L.tasks && !evs.length && st.total ? h('small', { class: `mc3-cnt${past && st.done < st.total ? ' warn' : ''}` }, past ? `${st.done}/${st.total}` : `${st.total} مهام`) : null));
  }
  // التعارضات: مذاكرات بأيام الشغل (من اليوم أو من أول الشهر، لآخر الشهر الجاي)
  const [ny, nm] = addMonths(month, 1).split('-').map(Number);
  const cfTo = iso(new Date(ny, nm - 1, daysInMonth(ny, nm - 1)));
  const cfFrom = `${month}-01` < today ? today : `${month}-01`;
  const cfs = shOn && cfFrom <= cfTo ? conflictsBetween(cfFrom, cfTo) : [];
  return h('div', null,
    h('div', { class: 'cl-layers' }, CAL_LAYERS.filter(([k]) => k !== 'shift' || shOn).map(([k, label, ic]) => h('button', { type: 'button', 'aria-pressed': String(L[k]), onclick: () => { toggleCalLayer(k); haptic('select'); ctx.refresh(); } }, icon(ic, 11), label))),
    cfs.length ? h('div', { class: 'cl-warn' },
      h('div', { class: 'cl-wt' }, icon('triangle-exclamation', 14), cfs.length === 1 ? 'مذاكرة وحدة بيوم شغل' : cfs.length === 2 ? 'مذاكرتين بأيام الشغل' : `${cfs.length} مذاكرات بأيام الشغل`),
      h('ul', null, cfs.slice(0, 5).map((c) => h('li', null, h('button', { type: 'button', onclick: () => { month = c.d.slice(0, 7); selDay = c.d; ctx.refresh(); } }, `${WEEKDAYS[parseISO(c.d).getDay()]} ${parseISO(c.d).getDate()} ${MONTHS[parseISO(c.d).getMonth()]} — ${examShort(c.e)}`), h('small', null, ` (الشغل يوم ${c.sh.dayNo} من ${c.sh.length})`)))),
      h('div', { class: 'cl-wa' },
        h('button', { type: 'button', class: 'btn small secondary', onclick: () => openCalendarShare(month, { shift: true, exams: true, leaves: true, fasting: false, tasks: false, events: false }) }, icon('share-nodes', 13), 'شارك مع صاحب الشغل'),
        h('button', { type: 'button', class: 'btn small', onclick: () => openLeaveSheet(cfs[0].d, () => ctx.refresh()) }, icon('house', 13), 'خد إجازة…'))) : null,
    h('div', { class: 'wk-nav' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الشهر السابق', onclick: () => { month = addMonths(month, -1); ctx.refresh(); } }, icon('chevR', 20)),
      h('button', { type: 'button', class: 'wk-label', onclick: () => { month = today.slice(0, 7); selDay = today; ctx.refresh(); } }, h('b', null, monthLabel(month)), h('small', null, month === today.slice(0, 7) ? 'هذا الشهر' : 'اضغط للرجوع لهالشهر')),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الشهر الجاي', onclick: () => { month = addMonths(month, 1); ctx.refresh(); } }, icon('chevL', 20))),
    monthWorkNote(month,today,()=>ctx.refresh()),
    h('div', { class: 'mc3-wrap' },
      h('div', { class: 'mc3-grid mc3-week' }, Array.from({ length: 7 }, (_, i) => h('span', null, WEEK_SHORT[(WEEK_START + i) % 7]))),
      h('div', { class: 'mc3-grid' }, cells),
      h('div', { class: 'mc3-legend' },
        shOn && L.shift ? [h('span', null, h('i', { style: { background: 'rgba(53,183,145,.55)' } }), 'بالبيت'), h('span', null, h('i', { style: { background: 'rgba(224,160,74,.75)' } }), 'بالشغل'), h('span', null, h('i', { class: 'lg-lv' }), 'إجازة')] : null,
        L.fasting ? h('span', null, icon('moon', 10), 'صيام') : null,
        shOn && L.shift && L.exams ? h('span', null, h('i', { style: { background: 'var(--bad)' } }), 'مذاكرة بيوم شغل') : null,
        Object.entries(EVENT_KINDS).filter(([k]) => k !== 'other' && (k === 'exam' ? L.exams : L.events)).map(([, v]) => h('span', null, h('i', { style: { background: v.color } }), v.name)))),
    shOn ? h('p', { class: 'cl-hint' }, 'ضغطة مطوّلة على أي يوم: إجازة أو تبديل.') : null,
    dayPanel(ctx, selDay, today));
}

function dayPanel(ctx, d, today) {
  const evs = eventsOn(d);
  const list = sortTasks(tasksOn(d), d);
  const info = dayInfo(d);
  const sh = info.sh;
  let shPill = null;
  if (sh) shPill = sh.leave ? h('span', { class: 'pill good' }, 'إجازة — بالبيت') : sh.extra ? h('span', { class: 'pill warn' }, 'شغل زيادة') : sh.kind === 'home' && sh.last ? h('span', { class: 'pill warn' }, 'يوم التجهيز') : h('span', { class: `pill ${sh.kind === 'work' ? 'warn' : 'good'}` }, `${SHIFT_NAMES[sh.kind]} ${sh.dayNo}/${sh.length}`);
  const f = info.fast;
  const fasted = d <= today && fastedOn(d);
  return h('section', { class: 'dp3' },
    h('div', { class: 'dp3-h' }, h('b', null, `${WEEKDAYS[parseISO(d).getDay()]} ${parseISO(d).getDate()} ${MONTHS[parseISO(d).getMonth()]}`), shPill,
      h('span', { class: 'muted' }, list.length ? `${list.length} مهام` : ''),
      h('button', { type: 'button', class: 'link-btn', onclick: () => openDaySheet(d) }, 'التفاصيل')),
    h('small', { class: 'dp3-hj' }, hijriDate(d, { day: 'numeric', month: 'long', year: 'numeric' }), sh?.reason ? ` · ${sh.reason}` : ''),
    // الصيام بهاليوم (أو العيد)
    f.forbidden ? h('div', { class: 'dp3-info eid' }, icon('star', 12), h('span', null, `${f.why} — ما في صيام`))
      : f.reasons.length ? h('div', { class: 'dp3-info fs' }, icon('moon', 12), h('span', null, `صيام: ${fastNames(f)}`), fasted ? h('em', null, 'صمت') : null) : null,
    // مذاكرة بيوم شغل
    info.conflict ? h('div', { class: 'dp3-alert' },
      h('p', null, h('b', null, 'إنت بالشغل بهاليوم'), ` وعندك ${examShort(info.exams[0])}. رتّب قبل ما تطلع: احكي مع الدكتور تعملها قبل، أو خد إجازة.`),
      h('div', { class: 'cl-wa' },
        d >= today ? h('button', { type: 'button', class: 'btn small secondary', onclick: () => remindArrange(d, info.exams[0]) }, icon('bell', 13), 'ذكّرني رتّب') : null,
        h('button', { type: 'button', class: 'btn small', onclick: () => openLeaveSheet(d,()=>ctx.refresh(),examShort(info.exams[0])) }, icon('house', 13), 'خلّيه إجازة'))) : null,
    evs.map((e) => h('button', { type: 'button', class: 'dp3-row', style: { '--c': evColor(e) }, onclick: () => openEv(e) },
      h('span', { class: 'dp3-k' }, (EVENT_KINDS[e.kind] || EVENT_KINDS.other).name), h('span', { class: 'dp3-t' }, e.title), h('small', null, e.time ? time12(e.time) : e.span ? 'سفر' : ''))),
    list.length ? h('div', { class: 'trows' }, list.map((t) => taskRow(t, d, { onOpen: (x) => openTaskSheet(x.id, d), today }))) : (!evs.length ? h('p', { class: 'muted', style: { padding: '4px 2px 8px' } }, d < today ? 'ما كان في شي بهاليوم.' : 'فاضي — خطط إله.') : null),
    d < today && sh ? h('div',{class:'dp3-add'},h('button',{type:'button',onclick:()=>openLeaveSheet(d,()=>ctx.refresh())},icon('house',13),'تعديل الدوام')):null,
    d >= today ? h('div', { class: 'dp3-add' },
      h('button', { type: 'button', onclick: () => openCapture({ date: d }) }, icon('plus', 13), 'مهمة'),
      h('button', { type: 'button', onclick: () => openEventForm(null, { date: d }) }, icon('calendar-plus', 13), 'حدث'),
      sh ? h('button', { type: 'button', onclick: () => openLeaveSheet(d, () => ctx.refresh()) }, icon('house', 13), sh.override ? 'تعديل الإجازة' : 'إجازة') : null) : null);
}

/* ---------- السنة ---------- */
let yearKey = null;
function yearView(ctx, today) {
  if (!yearKey) yearKey = today.slice(0, 4);
  const y = Number(yearKey);
  const boxes = [];
  for (let mi = 0; mi < 12; mi++) {
    const mk = `${y}-${String(mi + 1).padStart(2, '0')}`;
    const dim = daysInMonth(y, mi);
    const off = (new Date(y, mi, 1).getDay() - WEEK_START + 7) % 7;
    let n = 0;
    const cells = [];
    for (let i = 0; i < off; i++) cells.push(h('i', { class: 'x' }));
    for (let dd = 1; dd <= dim; dd++) {
      const d = iso(new Date(y, mi, dd));
      const evs = eventsOn(d);
      if (evs.length) n += evs.filter((e) => !e.span || e.first).length;
      const sh = shiftOn(d);
      cells.push(h('i', { class: `${sh?.kind === 'work' ? 'w' : ''}${evs.length ? ' e' : ''}${d === today ? ' t' : ''}`, style: evs.length ? { '--c': evColor(evs[0]) } : null }));
    }
    boxes.push(h('button', { type: 'button', class: `ym3${mk === today.slice(0, 7) ? ' cur' : ''}`, onclick: () => { month = mk; mode = 'month'; selDay = mk === today.slice(0, 7) ? today : `${mk}-01`; ctx.refresh(); } },
      h('span', { class: 'ym3-h' }, h('b', null, MONTHS[mi]), n ? h('small', null, `${n} ${n === 1 ? 'حدث' : 'أحداث'}`) : null),
      h('span', { class: 'ym3-g' }, cells)));
  }
  const big = bigEvents(today, 400);
  return h('div', null,
    h('div', { class: 'wk-nav' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'السنة السابقة', onclick: () => { yearKey = String(y - 1); ctx.refresh(); } }, icon('chevR', 20)),
      h('button', { type: 'button', class: 'wk-label', onclick: () => { yearKey = today.slice(0, 4); ctx.refresh(); } }, h('b', null, String(y)), h('small', null, yearKey === today.slice(0, 4) ? 'هالسنة' : 'اضغط للرجوع')),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'السنة الجاية', onclick: () => { yearKey = String(y + 1); ctx.refresh(); } }, icon('chevL', 20))),
    h('div', { class: 'ym3-grid' }, boxes),
    secTitle('الأحداث الكبيرة الجاية', { ic: 'flag', count: big.length || null, action: h('button', { type: 'button', class: 'link-btn', onclick: () => openEventForm(null, { kind: 'occasion' }) }, icon('plus', 14), 'حدث') }),
    big.length ? h('div', { class: 'big-list' }, big.slice(0, 12).map((e) => {
      const c = evColor(e);
      const ic = e.kind === 'commit' ? 'seedling' : e.kind === 'ramadan' ? 'moon' : (EVENT_KINDS[e.kind] || EVENT_KINDS.other).icon;
      const dt = parseISO(e.date);
      return h('button', { type: 'button', class: 'big-ev', style: { '--c': c }, onclick: () => (e.source === 'commit' ? ctx.go('progress/commit') : openEv(e)) },
        h('span', { class: 'be-d' }, h('b', { class: 'num' }, String(dt.getDate())), h('small', null, SHORT_MONTHS[dt.getMonth()])),
        h('span', { class: 'be-in' }, h('b', null, e.title), h('small', null, `${inDaysText(e.inDays)}${e.lectures ? ` · ${e.lectures} محاضرة` : ''}`)),
        h('span', { class: 'be-ic' }, icon(ic, 15)));
    })) : h('div', { class: 'group' }, h('div', { class: 'empty small' }, h('p', null, 'ما في أحداث كبيرة جاية. أضف مناسبة أو سفر أو امتحان.'))));
}

/* ---------- قائمة التجهيز قبل النوبة: صارت بملفها (bag.js) ---------- */
export function ensureDefaultChecklist() { return bagList(); }
export function openChecklistRun(id, day = logicalToday()) { openBag(day); }
