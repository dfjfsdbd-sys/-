import {napButton} from './nap.js';
import {openWorkMonth} from './workMonth.js';
// صفحة «روتيني» (التبويب الأخير): لوحة يومك الثابت — النوبة، يومك على ساعة الـ24، الليلة،
// روتين بكرة، وأغراض الشغل. والإعدادات صارت بزر ⚙ فوق.
import { h, icon, openSheet, fill } from '../ui.js';
import { store } from '../store.js';
import { nowMinOfLogical, PERIODS, PERIOD_SKY, PERIOD_SHORT } from '../prayer.js';
import { addDays, parseISO, WEEK_SHORT, WEEKDAYS, time12, fromMin, daysText, countText } from '../dates.js';
import { scheduleAt, shiftOn, shiftSummary, SHIFT_NAMES } from '../shifts.js';
import { sleepCfg, sleepTimes, freeTotal, wakeLog, wakeStreak, isWorkDay, NAP_PERIODS } from '../sleep.js';
import { isAndroid, phoneAlarmUrl } from '../alarm.js';
import { kindOn, routineItems, itemOn, itemLabel, shiftsEnabled, AUTO_SUBJECT } from '../routine.js';
import { TAGS } from '../tasks.js';
import { tintHex } from '../icons.js';
import { libItems } from '../libitems.js';
import { bagState } from '../bag.js';
import { secTitle } from './components.js';
import { clock24 } from './sleepview.js';
import { openBag, leaveText } from './bag.js';
import { openAdhkar } from './worship.js';

const COL = { sleep: '#6F86D9', nap: '#35b791', work: '#e0a04a', prayer: '#f1ede2' };
const hrs = (m) => { const v = m / 60; return v >= 10 ? String(Math.round(v)) : String(+v.toFixed(1)); };

export function renderMyRoutine(ctx) {
  const today = ctx.today;
  return h('div', { class: 'mr' },
    shiftCard(ctx, today),
    dayCard(ctx, today),napButton(),
    tonightCard(ctx, today),
    tomorrowCard(ctx, today),
    shiftsEnabled() ? bagCard(today) : null);
}
export function myRoutineActions(ctx) {
  return h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الإعدادات', onclick: () => ctx.open('settings/all') }, icon('gear', 19));
}

/* ---------- النوبة ---------- */
function shiftCard(ctx, today) {
  if (!shiftsEnabled()) {
    return h('button', { type: 'button', class: 'group mr-sh off', onclick: () => openWorkMonth(today.slice(0,7),today,()=>ctx.refresh()) },
      h('span', { class: 'mr-ic' }, icon('briefcase', 16)),
      h('span', { class: 'mr-t' }, h('b', null, 'عندك نوبات بيت وشغل؟'), h('small', null, 'فعّلها من تخطيط الشهر، وبيطلع هون وين إنت وكم باقي')), icon('chevL', 14));
  }
  const s = shiftOn(today);
  const sum = shiftSummary(today);
  if (!s || !sum) return null;
  const home = s.kind === 'home';
  const pat = scheduleAt(today)?.pattern || [];
  const otherLen = Number(pat.find((p) => p.kind !== s.kind)?.days) || 7;
  const first = addDays(today, -(s.dayNo - 1));
  const cells = Array.from({ length: s.length + otherLen }, (_, i) => { const d = addDays(first, i); return { d, k: shiftOn(d) }; });
  const sub = home
    ? `${s.last ? 'اليوم يوم التجهيز · ' : s.dayNo === s.length - 1 ? 'بكرة يوم التجهيز · ' : ''}${leaveText(today)}`
    : `بترجع عالبيت ${WEEKDAYS[parseISO(sum.nextDate || today).getDay()]}`;
  return h('button', { type: 'button', class: `group mr-sh ${s.kind}`, onclick: () => openWorkMonth(today.slice(0,7),today,()=>ctx.refresh()) },
    h('div', { class: 'mr-shh' },
      h('span', { class: 'mr-ic' }, icon(home ? 'house' : 'briefcase', 16)),
      h('span', { class: 'mr-t' }, h('b', null, `${SHIFT_NAMES[s.kind]} — اليوم ${s.dayNo} من ${s.length}`), h('small', null, sub)),
      sum.daysLeft != null ? h('span', { class: 'mr-go' }, h('b', null, sum.daysLeft === 1 ? 'بكرة' : daysText(sum.daysLeft)), h('small', null, home ? 'الشغل' : 'البيت')) : null),
    h('div', { class: 'mr-cyc' }, cells.map(({ d, k }) => h('i', { class: `${k?.kind === 'work' ? 'w' : k?.last ? 'p' : 'h'}${d === today ? ' t' : ''}` }, WEEK_SHORT[parseISO(d).getDay()]))),
    h('div', { class: 'mr-cyl' }, h('span', null, `${home ? 'البيت' : 'الشغل'} ${countText(s.length, ['يوم', 'يومين', 'أيام', 'يوم'])}`), h('span', null, `${home ? 'الشغل' : 'البيت'} ${countText(otherLen, ['يوم', 'يومين', 'أيام', 'يوم'])}`)));
}

/* ---------- يومي الثابت ---------- */
function dayCard(ctx, today) {
  const c = sleepCfg();
  const st = sleepTimes(today);
  const work = isWorkDay(today);
  const dur = store.state.settings.prayer?.duration || 30;
  const row = (col, label, val) => h('div', null, h('i', { style: { background: col } }), label, h('b', null, val));
  return [
    secTitle('يومي الثابت', { ic: 'clock', action: h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.open('settings/sleep') }, 'التفاصيل', icon('chevL', 12)) }),
    h('button', { type: 'button', class: 'group mr-day', onclick: () => ctx.open('settings/sleep') },
      h('div', { class: 'clock24 mr-clk' }, clock24(today, work ? 'work' : 'home', true),
        h('div', { class: 'mid' }, h('span', null, h('b', { class: 'num' }, `${hrs(freeTotal(today))} س`), h('small', null, 'فراغ اليوم')))),
      h('div', { class: 'mr-dl' },
        row(COL.sleep, 'النوم', `${time12(fromMin(st.bed))} — ${time12(fromMin(st.wake))}`),
        c.nap.on ? row(COL.nap, `قيلولة ${NAP_PERIODS[c.nap.period] || ''}`, `${c.nap.minutes} د`) : null,
        row(COL.prayer, 'الصلوات', `5 · ${dur} د`),
        shiftsEnabled() && c.work.on !== false ? row(COL.work, 'الشغل', work ? `${time12(c.work.from)} — ${time12(c.work.to)}` : 'بأيام الشغل') : null)),
  ];
}

/* ---------- الليلة ---------- */
function tonightCard(ctx, today) {
  const c = sleepCfg();
  const st = sleepTimes(today);
  const now = nowMinOfLogical();
  const left = st.bed - now;
  const mode = c.wakeMode === 'qiyam' ? 'بتفيق لقيام الليل' : c.wakeMode === 'custom' ? `بتفيق ${time12(fromMin(st.wake))}` : `بتفيق قبل الفجر بـ ${Number(c.wakeBefore) || 0} د`;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const streak = wakeStreak(today);
  const gap = st.fajr - st.wake > 10;
  return [
    secTitle('الليلة', { ic: 'moon' }),
    h('div', { class: 'group mr-nt' },
      h('div', { class: 'mr-ntt' },
        h('span', { class: 'mr-ic' }, icon('bed', 16)),
        h('span', { class: 'mr-t' }, h('b', null, `نام الساعة ${time12(fromMin(st.bed))}`), h('small', null, `${countText(c.cycles, ['دورة', 'دورتين', 'دورات', 'دورة'])} · ${mode}`)),
        h('span', { class: 'mr-cd' }, left > 0
          ? [h('b', { class: 'num' }, left < 60 ? `${left} د` : left < 360 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${Math.round(left / 60)} س`), h('small', null, 'للنوم')]
          : [h('b', null, 'هلّق'), h('small', null, 'وقت النوم')])),
      h('div', { class: 'mr-tl' },
        h('span', { class: 'mr-pt' }, h('b', { class: 'num' }, time12(fromMin(st.bed)).replace(/ [صم]$/, '')), h('small', null, 'نوم')),
        h('span', { class: 'mr-cy' }, Array.from({ length: c.cycles }, () => h('i'))),
        h('span', { class: 'mr-pt' }, h('b', { class: 'num' }, time12(fromMin(st.wake)).replace(/ [صم]$/, '')), h('small', null, c.wakeMode === 'qiyam' ? 'قيام' : 'صحيان')),
        gap ? [h('span', { class: 'mr-cy gap' }, h('i')), h('span', { class: 'mr-pt' }, h('b', { class: 'num' }, time12(fromMin(st.fajr)).replace(/ [صم]$/, '')), h('small', null, 'الفجر'))] : null),
      h('div', { class: 'mr-acts' },
        h('button', { type: 'button', class: 'y', onclick: () => openAdhkar('sleep', today) }, icon('hands-praying', 12), 'أذكار النوم'),
        h('button', { type: 'button', onclick: () => openPhoneAlarm(st.wake) }, icon('clock', 12), `اضبط المنبه ${time12(fromMin(st.wake)).replace(/ [صم]$/, '')}`),
        h('button', { type: 'button', onclick: () => ctx.open('settings/sleep') }, icon('sliders', 12), 'غيّر')),
      h('div', { class: 'mr-wk' }, 'صحيت عالفجر:',
        days.map((d) => { const l = wakeLog(d); return h('i', { class: l ? (l.fajr ? 'y' : 'n') : 'e' }, l ? icon(l.fajr ? 'check' : 'close', 8) : null); }),
        streak ? h('span', null, `${streak} ورا بعض`) : null)),
  ];
}

/* ---------- روتين بكرة ---------- */
function itemColor(it) {
  if (it.type === 'study' && it.itemId === AUTO_SUBJECT) return tintHex(TAGS.study.tint);
  const li = libItems(it.type).find((x) => x.id === it.itemId);
  return tintHex(li?.color || (TAGS[it.type] || TAGS.general).tint);
}
function tomorrowCard(ctx, today) {
  const tm = addDays(today, 1);
  const k = kindOn(tm);
  const items = routineItems(k).filter((it) => itemOn(it, tm)).sort((a, b) => PERIODS.indexOf(a.period) - PERIODS.indexOf(b.period));
  const sh = shiftOn(tm);
  const label = sh ? (sh.kind === 'home' && sh.last ? 'يوم التجهيز' : SHIFT_NAMES[sh.kind]) : null;
  const any = routineItems('home').length + routineItems('work').length;
  return [
    secTitle(`روتين بكرة${label ? ` (${label})` : ''}`, { ic: 'repeat', action: h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.open('settings/routine') }, any ? 'عدّل' : 'اعمله', icon('chevL', 12)) }),
    items.length ? h('div', { class: 'group mr-rt' }, items.map((it) => {
      const tg = TAGS[it.type] || TAGS.general;
      return h('button', { type: 'button', class: 'mr-ri', style: { '--c': itemColor(it) }, onclick: () => ctx.open('settings/routine') },
        h('span', { class: 'mr-im' }, icon(tg.icon, 13)),
        h('span', { class: 'mr-t' }, h('b', null, itemLabel(it)), h('small', null, it.estimate ? (it.estimate >= 60 ? `${+(it.estimate / 60).toFixed(1)} س` : `${it.estimate} د`) : tg.name)),
        h('span', { class: 'mr-wh', style: { '--sk': PERIOD_SKY[it.period] || 'var(--ink3)' } }, it.time ? time12(it.time) : PERIOD_SHORT[it.period] || 'بأي وقت'));
    })) : h('button', { type: 'button', class: 'group mr-empty', onclick: () => ctx.open('settings/routine') },
      icon('repeat', 18),
      h('b', null, any ? `ما في بنود لـ${k === 'work' ? 'أيام الشغل' : 'أيام البيت'}` : 'ما عملت روتينك لسّا'),
      h('small', null, 'الروتين = الشي اللي بتعمله كل يوم بنفس الوقت. منقترح عليك من مكتبتك، وبضغطة بتبلّش.')),
  ];
}

/* ---------- أغراض الشغل ---------- */
function bagCard(today) {
  const bs = bagState(today);
  const pct = bs.total ? bs.done / bs.total : 0;
  return [
    secTitle('أغراض الشغل', { ic: 'suitcase' }),
    h('button', { type: 'button', class: 'group mr-bag', onclick: () => openBag(today) },
      h('div', { class: 'mr-bgh' },
        h('span', { class: 'mr-ic' }, icon('suitcase-rolling', 16)),
        h('span', { class: 'mr-t' }, h('b', null, bs.total ? `جهّزت ${bs.done} من ${bs.total}` : 'اعمل قائمة أغراضك'), h('small', null, leaveText(today) || 'بأقسام، والأغراض «لكل يوم» بتنحسب كميتها لحالها')),
        bs.total ? h('b', { class: 'mr-pc num' }, `${Math.round(pct * 100)}٪`) : icon('chevL', 14)),
      bs.total ? h('span', { class: 'mr-bar' }, h('i', { style: { width: `${pct * 100}%` } })) : null),
  ];
}

/* ---------- منبّه الجوال (بدل وضع السرير) ---------- */
export function openPhoneAlarm(wakeMin) {
  const hhmm = fromMin(wakeMin);
  if (isAndroid()) { location.href = phoneAlarmUrl(hhmm, 'تطبيقي: صحيان'); return; }
  openSheet('اضبط منبّه جوالك', (body, close) => fill(body, [
    h('div', { class: 'mr-al' }, h('b', { class: 'num' }, time12(hhmm))),
    h('p', { class: 'hint' }, 'افتح تطبيق الساعة ← المنبّه ← + واضبطه على هالوقت. منبّه الجوال بيرنّ أكيد حتى والتطبيق مسكّر.'),
    h('button', { type: 'button', class: 'btn block', onclick: () => close() }, 'تمام'),
  ]));
}
