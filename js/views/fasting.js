import { openFast, openFastType, fastWeek } from './fastLog.js';
import { openDatePicker } from '../ui.js';
// الصيام: تقويم الشهر بالأيام اللي صمتها والسنن الجاية، والتذكير، وقضاء الصيام
import { h, icon, toast, toggleRow } from '../ui.js';
import { MONTHS, WEEK_SHORT, WEEK_START, daysInMonth, iso, shortDate, dayLabel, hijriDate, daysText } from '../dates.js';
import { fastingCfg, setFastingCfg, fastInfo, fastedOn, fastRecord, upcomingFasts, monthFasts, qada, qadaAdd, qadaPlanText } from '../fasting.js';
import { nextRamadan } from '../events.js';
import { secTitle } from './components.js';

export function renderFasting(ctx) {
  const today = ctx.today;
  const c = fastingCfg();
  const choose = day => {
    if(day>today || (day===today && !fastRecord(day) && !fastInfo(day).reasons.length)) return openFastType(day);
    openFast(day,{library:true});
  };
  const mk = today.slice(0, 7);
  const [y, m] = mk.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const off = (first.getDay() - WEEK_START + 7) % 7;
  const cells = [];
  for (let i = 0; i < off; i++) cells.push(h('i', { class: 'x' }));
  for (let dd = 1; dd <= daysInMonth(y, m - 1); dd++) {
    const d = iso(new Date(y, m - 1, dd));
    const f = fastInfo(d);
    const done = fastedOn(d);
    const cls = done ? 'f' : ['stopped','missed'].includes(fastRecord(d)?.status) ? 'unfinished' : f.forbidden ? 'no' : f.reasons.length && d >= today ? 'w' : '';
    cells.push(h('button', {
      type: 'button', class: `${cls}${d === today ? ' t' : ''}`, 'aria-label': d,
      onclick: () => choose(d),
    }, String(dd)));
  }
  const up = upcomingFasts(today, 4);
  const q = qada();
  const ram = nextRamadan(today);
  const fastPlan = qadaPlanText(today, ram).find((x) => x.startsWith('صيام')) || '';
  return h('div', { class: 'fs-page' },
    secTitle(`الصيام — ${MONTHS[m - 1]}`, { ic:'moon',action:h('button',{class:'link-btn',type:'button',onclick:()=>openDatePicker({value:today,today,title:'اختر يوم الصيام',onPick:d=>setTimeout(()=>choose(d),160)})},icon('calendar',13),' تاريخ آخر'), count: monthFasts(mk) ? `صمت ${monthFasts(mk)}` : null }),
    h('div', { class: 'group fs-cal' },
      h('div', { class: 'fs-wk' }, Array.from({ length: 7 }, (_, i) => h('span', null, WEEK_SHORT[(WEEK_START + i) % 7]))),
      h('div', { class: 'fs-grid' }, cells),
      h('div', { class: 'lg3' }, h('span', null, h('i', { style: { background: 'rgba(53,183,145,.5)' } }), 'صمت'), h('span', null, h('i', { style: { background: 'rgba(232,196,106,.35)' } }), 'سنّة جاية'), h('span', null, h('i', { style: { background: 'rgba(238,82,83,.3)' } }), 'ما بيجوز'),h('span',null,h('i',{style:{background:'var(--warn)'}}),'لم يكتمل')),
      h('p', { class: 'fs-tip' }, 'اضغط على اليوم لتحديد نوع الصيام أو تعديل تسجيلك.')),
    up.length ? h('div', { class: 'fs-up' }, up.map((x) => {
      const isT = x.d === today;
      const done = fastedOn(x.d);
      return h('div', { class: `fs-it${isT ? ' today' : ''}` },
        h('span', { class: 'fs-ic' }, icon(x.reasons.some((r) => r.k === 'white') ? 'moon' : x.reasons.some((r) => r.must) ? 'star' : 'calendar-week', 14)),
        h('span', { class: 'fs-in' }, h('b', null, x.reasons.map((r) => r.name).join(' · ')), h('small', null, `${(() => { const dl = dayLabel(x.d, today); return ['اليوم', 'بكرة', 'بعد بكرة'].includes(dl) ? `${dl} ${shortDate(x.d)}` : dl; })()} · ${hijriDate(x.d)}`)),
        h('button',{type:'button',class:'btn small '+(isT?'':'secondary'),onclick:()=>openFastType(x.d)},isT?'نوع الصيام':'النيّة'));
    })) : null,
    fastWeek(today),
    h('div', { class: 'group rows', style: { marginTop: '10px' } },
      toggleRow({ title: 'الاثنين والخميس', sub: 'بيطلعوا بصفحة اليوم', checked: c.monThu, onChange: (v) => setFastingCfg({ monThu: v }) }),
      toggleRow({ title: 'الأيام البيض', sub: '13 و14 و15 من كل شهر هجري', checked: c.white, onChange: (v) => setFastingCfg({ white: v }) }),
      toggleRow({ title: 'عرفة وعاشوراء والست من شوال', checked: c.special, onChange: (v) => setFastingCfg({ special: v }) }),
      toggleRow({ title: 'ذكّرني الليلة اللي قبل', sub: 'الساعة 9 بالليل — «بكرة صيام، لا تنسى السحور»', checked: c.remind !== false, onChange: (v) => setFastingCfg({ remind: v }) })),

    // قضاء الصيام بس (قضاء الصلوات صار بصفحة الصلوات، والسنن إلها صفحة)
    secTitle('قضاء الصيام', { ic: 'rotate-left', count: q.fasts ? daysText(q.fasts) : null }),
    h('div', { class: 'group fs-qada' },
      qRow('أيام عليك', 'utensils', q.fasts || 0, (d) => d>0?qadaAdd('fast',1):openDatePicker({value:today,today,title:'أي يوم صمت قضاء؟',onPick:day=>setTimeout(()=>{
        if(day>today)return toast('اختر اليوم أو يوم سابق');
        if(fastRecord(day)?.debited)return toast('انخصم هاليوم من قبل');
        openFast(day,{library:true,initialType:'qada'});
      },160)}), 'fast'),
      h('div', { class: 'row-note' }, (fastPlan?fastPlan+' · ':'')+'اضغط − لتسجيل يوم قضاء. منطلب تأكيدك قبل الخصم.')));
}
function qRow(name, ic, n, change, kind) {
  return h('div', { class: 'fs-q' },
    h('span', { class: 'fs-qic' }, icon(ic, 13)),
    h('span', { class: 'fs-qn' }, name),
    h('button', { type: 'button', class: 'fs-pm minus', 'aria-label': 'قضيت وحدة', disabled: n ? null : true, onclick: () => change(-1) }, icon('minus', 11)),
    h('b', { class: 'num' }, String(n)),
    h('button', { type: 'button', class: 'fs-pm', 'aria-label': 'زيد', onclick: () => change(1) }, icon('plus', 11)));
}
