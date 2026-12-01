// التقويم الشامل: طبقات (النوبات، المذاكرات، الصيام، المناسبات، المهام)، التعارض بين المذاكرات وأيام الشغل،
// الإجازات بأيام بعينها، ومشاركة الجدول كصورة بنفس شكل التطبيق.
import { h, icon, fill, openSheet, toast, haptic, toggleRow, segmented } from './ui.js';
import { store } from './store.js';
import { logicalToday } from './prayer.js';
import { MONTHS, WEEKDAYS, WEEK_SHORT, WEEK_START, addDays, addMonths, daysInMonth, iso, parseISO, monthLabel, hijriDate, dayLabel } from './dates.js';
import { shiftOn, shiftOverride, setShiftOverrides } from './shifts.js';
import { eventsOn } from './events.js';
import { fastInfo } from './fasting.js';
import { tasksOn, addTask } from './tasks.js';

/* ---------- الطبقات ---------- */
const LKEY = 'manz:calLayers';
export const CAL_LAYERS = [['shift', 'النوبات', 'briefcase'], ['exams', 'المذاكرات', 'graduation-cap'], ['fasting', 'الصيام', 'moon'], ['events', 'المناسبات', 'calendar-day'], ['tasks', 'المهام', 'list-check']];
const LDEF = { shift: true, exams: true, fasting: true, events: true, tasks: true };
export function calLayers() { try { return { ...LDEF, ...JSON.parse(localStorage.getItem(LKEY) || '{}') }; } catch { return { ...LDEF }; } }
export function toggleCalLayer(k) { const l = calLayers(); l[k] = !l[k]; try { localStorage.setItem(LKEY, JSON.stringify(l)); } catch { /* */ } }

/* ---------- معلومات اليوم ---------- */
export function dayInfo(d) {
  const sh = shiftOn(d);
  const evs = eventsOn(d);
  const exams = evs.filter((e) => e.source === 'exam');
  return { sh, exams, events: evs.filter((e) => e.source !== 'exam'), fast: fastInfo(d), conflict: exams.length > 0 && sh?.kind === 'work' };
}
// شريط رمضان والعيد فوق اليوم
export function fastTag(f) {
  if (f.forbidden) return { t: f.why, c: 'eid' };
  if (f.reasons.some((r) => r.k === 'ramadan')) return { t: `رمضان ${f.hijri?.day || ''}`.trim(), c: 'rm' };
  return null;
}
export const fastNames = (f) => f.reasons.map((r) => r.name).join(' · ');
export function conflictsBetween(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const sh = shiftOn(d);
    if (sh?.kind !== 'work') continue;
    for (const e of eventsOn(d)) if (e.source === 'exam') out.push({ d, e, sh });
  }
  return out;
}
export const examShort = (e) => String(e.title || '').replace(/^[^:]*:\s*/, '') || e.title;
const dayName = (d) => `${WEEKDAYS[parseISO(d).getDay()]} ${parseISO(d).getDate()} ${MONTHS[parseISO(d).getMonth()]}`;

// أول يوم بمرحلة الشغل اللي فيها هاليوم
function workStart(d) { let s = d; for (let i = 0; i < 40 && shiftOn(addDays(s, -1))?.kind === 'work'; i++) s = addDays(s, -1); return s; }
// «ذكّرني رتّب»: مهمة بآخر يوم بالبيت قبل ما تطلع
export function remindArrange(d, e) {
  const today = logicalToday();
  let day = addDays(workStart(d), -1);
  if (day < today) day = today;
  addTask({ title: `رتّب ${examShort(e)} — يوم ${dayName(d)} إنت بالشغل`, notes: 'احكي مع الدكتور تعملها قبل ما تطلع، أو خد إجازة بهاليوم.', date: day, tag: 'study', priority: 1 });
  toast(`انضافت مهمة ${dayLabel(day, today)}: رتّب ${examShort(e)}`);
}
export function makeLeave(days, reason = '') {
  const prev = days.map((d) => [d, shiftOverride(d)]);
  setShiftOverrides(days, 'home', reason);
  haptic('success');
  toast(days.length === 1 ? 'صار إجازة — بالبيت' : `${days.length} أيام صاروا إجازة`, { action: 'تراجع', onAction: () => { for (const [d, o] of prev) setShiftOverrides([d], o?.kind || null, o?.reason || ''); } });
}

/* ---------- الإجازات: أيام بعينها بلا ما يتغيّر نظام النوبة ---------- */
const baseKind = (d) => { const s = shiftOn(d); if (!s) return null; const o = shiftOverride(d); return o ? (o.kind === 'home' ? 'work' : 'home') : s.kind; };
export function openLeaveSheet(startDay, onDone) {
  let ym = startDay.slice(0, 7);
  let kind = baseKind(startDay) === 'home' ? 'work' : 'home';
  const existing = (k) => Object.entries(store.state.settings.shift?.overrides || {}).filter(([, o]) => o.kind === k).map(([d]) => d);
  let sel = new Set(existing(kind));
  if (baseKind(startDay) && baseKind(startDay) !== kind) sel.add(startDay);
  let reason = shiftOverride(startDay)?.reason || '';
  openSheet('إجازة أو تبديل أيام', (body, close) => {
    const render = () => {
      const [y, m] = ym.split('-').map(Number);
      const off = (new Date(y, m - 1, 1).getDay() - WEEK_START + 7) % 7;
      const dim = daysInMonth(y, m - 1);
      const cells = [];
      for (let i = 0; i < off; i++) cells.push(h('span', { class: 'lv-c o' }));
      for (let dd = 1; dd <= dim; dd++) {
        const d = iso(new Date(y, m - 1, dd));
        const b = baseKind(d);
        const ok = b && b !== kind;
        cells.push(h('button', { type: 'button', class: `lv-c ${b === 'work' ? 'w' : b === 'home' ? 'h' : ''}${sel.has(d) ? ' pick' : ''}`, disabled: ok ? null : true,
          onclick: () => { if (sel.has(d)) sel.delete(d); else sel.add(d); haptic('select'); render(); } }, String(dd)));
      }
      const n = [...sel].length;
      fill(body, [
        h('p', { class: 'hint' }, 'اضغط على الأيام اللي تغيّرت. بتتغيّر هي بس، ونظام النوبة بيضل متل ما هو.'),
        segmented([{ value: 'home', label: 'إجازة — بكون بالبيت' }, { value: 'work', label: 'شغل زيادة' }], kind, (v) => { kind = v; sel = new Set(existing(kind)); render(); }),
        h('div', { class: 'wk-nav lv-nav' },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الشهر السابق', onclick: () => { ym = addMonths(ym, -1); render(); } }, icon('chevR', 18)),
          h('b', null, monthLabel(ym)),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الشهر الجاي', onclick: () => { ym = addMonths(ym, 1); render(); } }, icon('chevL', 18))),
        h('div', { class: 'lv-grid lv-wk' }, Array.from({ length: 7 }, (_, i) => h('span', null, WEEK_SHORT[(WEEK_START + i) % 7]))),
        h('div', { class: 'lv-grid' }, cells),
        h('div', { class: 'lv-leg' }, h('span', null, h('i', { class: 'h' }), 'بالبيت'), h('span', null, h('i', { class: 'w' }), 'بالشغل'), h('span', null, h('i', { class: 'pick' }), kind === 'home' ? 'إجازة' : 'شغل زيادة')),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'السبب (اختياري)'), h('input', { type: 'text', value: reason, maxlength: '80', placeholder: kind === 'home' ? 'مثلاً: مذاكرة تشريح' : 'مثلاً: تبديل مع زميل', oninput: (e) => { reason = e.target.value; } })),
        h('button', { type: 'button', class: 'btn block', onclick: () => {
          const clear = existing(kind).filter((d) => !sel.has(d));
          if (sel.size) setShiftOverrides([...sel], kind, reason.trim());
          if (clear.length) setShiftOverrides(clear, null);
          haptic('success');
          toast(n ? `${n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : `${n} أيام`} ${kind === 'home' ? 'إجازة' : 'شغل زيادة'} — النوبة ما تغيّرت` : 'رجعت الأيام متل النوبة');
          close(); onDone?.();
        } }, n ? `احفظ — ${n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : `${n} أيام`}` : 'احفظ'),
      ]);
    };
    render();
  }, { tall: true });
}

/* ---------- مشاركة الجدول: صورة بنفس شكل التطبيق الغامق ---------- */
const SKEY = 'manz:calShare';
const SDEF = { months: 2, shift: true, exams: true, leaves: true, fasting: false, tasks: false, events: false, name: true };
const shareOpts = () => { try { return { ...SDEF, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return { ...SDEF }; } };
const saveShareOpts = (o) => { try { localStorage.setItem(SKEY, JSON.stringify(o)); } catch { /* */ } };

export function openCalendarShare(fromMonth, preset = null) {
  const o = { ...shareOpts(), ...(preset || {}) };
  let busy = false, url = null;
  openSheet('شارك الجدول', (body, close) => {
    const preview = h('div', { class: 'cs-prev' }, h('p', { class: 'muted' }, 'عم نجهّز الصورة…'));
    const refresh = async () => {
      try {
        const blob = await calendarImage(fromMonth, o);
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        fill(preview, [h('img', { src: url, alt: 'صورة الجدول' })]);
      } catch { fill(preview, [h('p', { class: 'muted' }, 'ما زبطت الصورة.')]); }
    };
    const set = (k, v) => { o[k] = v; saveShareOpts(o); refresh(); };
    const nm = (store.state.settings.name || '').trim();
    const build = () => fill(body, [
      segmented([{ value: 1, label: 'هالشهر' }, { value: 2, label: 'هالشهر والجاي' }, { value: 3, label: '3 أشهر' }], o.months, (v) => { set('months', v); build(); }),
      h('div', { class: 'group rows', style: { margin: '10px 0' } },
        store.state.settings.shift?.enabled ? toggleRow({ ic: 'briefcase', title: 'أيام الشغل والبيت', checked: o.shift, onChange: (v) => set('shift', v) }) : null,
        toggleRow({ ic: 'graduation-cap', title: 'المذاكرات', sub: 'اللي بأيام الشغل بتطلع بالأحمر', checked: o.exams, onChange: (v) => set('exams', v) }),
        store.state.settings.shift?.enabled ? toggleRow({ ic: 'house', title: 'الإجازات', checked: o.leaves, onChange: (v) => set('leaves', v) }) : null,
        toggleRow({ ic: 'moon', title: 'الصيام', checked: o.fasting, onChange: (v) => set('fasting', v) }),
        toggleRow({ ic: 'list-check', title: 'عدد المهام بكل يوم', checked: o.tasks, onChange: (v) => set('tasks', v) }),
        toggleRow({ ic: 'calendar-day', title: 'الأحداث والمناسبات', checked: o.events, onChange: (v) => set('events', v) }),
        nm ? toggleRow({ ic: 'id-badge', title: `اسمك فوق («جدول ${nm.split(' ')[0]}»)`, checked: o.name, onChange: (v) => set('name', v) }) : null),
      preview,
      h('button', { type: 'button', class: 'btn block', onclick: async () => {
        if (busy) return; busy = true;
        try {
          const blob = await calendarImage(fromMonth, o);
          const file = new File([blob], 'jadwal.png', { type: 'image/png' });
          if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'الجدول' }); busy = false; return; } catch (err) { if (err?.name === 'AbortError') { busy = false; return; } } }
          const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = 'جدول.png'; document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          toast('انحفظت الصورة — بعتها من التنزيلات');
        } finally { busy = false; }
      } }, icon('image', 16), 'شارك الصورة'),
    ]);
    build();
    refresh();
  }, { tall: true, onClose: () => { if (url) URL.revokeObjectURL(url); } });
}

const FA = { moon: '', warn: '', seed: '', grad: '', cal: '' };
export async function calendarImage(fromMonth, o) {
  try { await document.fonts?.ready; } catch { /* */ }
  const months = Array.from({ length: o.months }, (_, i) => addMonths(fromMonth, i));
  const from = `${months[0]}-01`;
  const [ly, lm] = months[months.length - 1].split('-').map(Number);
  const to = iso(new Date(ly, lm - 1, daysInMonth(ly, lm - 1)));
  const W = 1080, P = 48, GAP = 10, CW = (W - P * 2 - GAP * 6) / 7, CH = 112;
  const meta = months.map((ym) => { const [y, m] = ym.split('-').map(Number); const off = (new Date(y, m - 1, 1).getDay() - WEEK_START + 7) % 7; const dim = daysInMonth(y, m - 1); return { ym, y, m, off, dim, rows: Math.ceil((off + dim) / 7) }; });
  const shiftOnOk = o.shift && store.state.settings.shift?.enabled;
  const conflicts = shiftOnOk && o.exams ? conflictsBetween(from, to) : [];
  const list = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (o.exams) for (const e of eventsOn(d).filter((x) => x.source === 'exam')) { const sh = shiftOnOk ? shiftOn(d) : null; list.push({ d, t: examShort(e), k: 'exam', where: sh ? (sh.kind === 'work' ? 'شغل' : sh.leave && o.leaves ? 'إجازة' : 'بيت') : '', bad: sh?.kind === 'work' }); }
    if (o.events) for (const e of eventsOn(d).filter((x) => x.source !== 'exam' && (x.first || !x.span))) list.push({ d, t: e.title, k: 'event', where: '' });
  }
  const headH = 150, alertH = conflicts.length ? 86 : 0;
  const monthH = (mm) => 92 + 44 + mm.rows * (CH + GAP);
  const legendH = 84, listH = list.length ? 30 + list.length * 66 : 0, footH = 90;
  const H = P + headH + alertH + meta.reduce((a, mm) => a + monthH(mm), 0) + legendH + listH + footH;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const F = (w, s) => `${w} ${s}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
  const FAF = (s) => `900 ${s}px "Font Awesome 6 Free"`;
  const rr = (x, y, w, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // الخلفية: نفس التطبيق
  g.fillStyle = '#0b0b0f'; g.fillRect(0, 0, W, H);
  const gl = g.createRadialGradient(W * 0.85, -60, 10, W * 0.85, -60, 760); gl.addColorStop(0, 'rgba(76,184,212,.2)'); gl.addColorStop(1, 'rgba(76,184,212,0)');
  g.fillStyle = gl; g.fillRect(0, 0, W, H);
  const gl2 = g.createRadialGradient(0, H + 40, 10, 0, H + 40, 700); gl2.addColorStop(0, 'rgba(53,183,145,.12)'); gl2.addColorStop(1, 'rgba(53,183,145,0)');
  g.fillStyle = gl2; g.fillRect(0, 0, W, H);
  g.direction = 'rtl'; g.textBaseline = 'alphabetic';
  let y = P;
  // العنوان
  { const lx = W - P - 92; rr(lx, y, 92, 92, 28); const lg = g.createLinearGradient(lx, y, lx + 92, y + 92); lg.addColorStop(0, '#17263a'); lg.addColorStop(1, '#0b0e14'); g.fillStyle = lg; g.fill(); g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 2; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#4fd1a1'; g.font = FAF(40); g.fillText(FA.seed, lx + 46, y + 61);
    const nm = (store.state.settings.name || '').trim().split(' ')[0];
    const title = o.name && nm ? `جدول ${nm}` : 'الجدول';
    const what = [shiftOnOk ? 'الشغل' : null, o.exams ? 'المذاكرات' : null, o.fasting ? 'الصيام' : null, o.events ? 'المناسبات' : null].filter(Boolean).join(' و');
    g.textAlign = 'right'; g.fillStyle = '#e6e6ec'; g.font = F(700, 50); g.fillText(title, lx - 26, y + 48);
    g.fillStyle = '#8a8a99'; g.font = F(500, 27); g.fillText(`${what ? `${what} · ` : ''}${months.map((ym) => MONTHS[Number(ym.slice(5)) - 1]).join(' و')} ${months[months.length - 1].slice(0, 4)}`, lx - 26, y + 90); }
  y += headH;
  if (conflicts.length) {
    rr(P, y, W - P * 2, 64, 20); g.fillStyle = 'rgba(238,82,83,.09)'; g.fill(); g.strokeStyle = 'rgba(238,82,83,.35)'; g.lineWidth = 2; g.stroke();
    g.textAlign = 'right'; g.fillStyle = '#ee5253'; g.font = FAF(24); g.fillText(FA.warn, W - P - 26, y + 42);
    g.fillStyle = '#f3a0a0'; g.font = F(600, 28);
    const n = conflicts.length;
    g.fillText(`${n === 1 ? 'مذاكرة وحدة' : n === 2 ? 'مذاكرتين' : `${n} مذاكرات`} بأيام الشغل — معلّمة بالأحمر`, W - P - 66, y + 42);
    y += alertH;
  }
  // الأشهر تحت بعض
  for (const mm of meta) {
    const hj1 = hijriDate(`${mm.ym}-01`, { month: 'long' }), hj2 = hijriDate(iso(new Date(mm.y, mm.m - 1, mm.dim)), { month: 'long' });
    g.textAlign = 'right'; g.fillStyle = '#e6e6ec'; g.font = F(700, 38); g.fillText(`${MONTHS[mm.m - 1]} ${mm.y}`, W - P - 4, y + 56);
    g.textAlign = 'left'; g.fillStyle = '#6e6e7d'; g.font = F(500, 24); g.fillText(hj1 === hj2 ? hj1 : `${hj1} — ${hj2}`, P + 4, y + 56);
    y += 92;
    g.textAlign = 'center'; g.fillStyle = '#6e6e7d'; g.font = F(500, 22);
    for (let c = 0; c < 7; c++) g.fillText(WEEK_SHORT[(WEEK_START + c) % 7], W - P - c * (CW + GAP) - CW / 2, y + 26);
    y += 44;
    for (let i = 0; i < mm.rows * 7; i++) {
      const dd = i - mm.off + 1;
      if (dd < 1 || dd > mm.dim) continue;
      const r = Math.floor(i / 7), c = i % 7;
      const x = W - P - (c + 1) * CW - c * GAP, cy = y + r * (CH + GAP);
      const d = iso(new Date(mm.y, mm.m - 1, dd));
      const sh = shiftOnOk ? shiftOn(d) : null;
      const leave = sh?.leave && o.leaves;
      const exams = o.exams ? eventsOn(d).filter((e) => e.source === 'exam') : [];
      const bad = exams.length && sh?.kind === 'work';
      rr(x, cy, CW, CH, 20);
      if (sh) { const cg = g.createLinearGradient(0, cy, 0, cy + CH); const base = sh.kind === 'work' ? '224,160,74' : '53,183,145'; cg.addColorStop(0, `rgba(${base},${sh.kind === 'work' ? 0.24 : 0.19})`); cg.addColorStop(1, `rgba(${base},0.06)`); g.fillStyle = '#14141b'; g.fill(); g.fillStyle = cg; g.fill(); } else { g.fillStyle = '#14141b'; g.fill(); }
      if (leave) { g.save(); g.setLineDash([10, 7]); g.strokeStyle = '#4fd1a1'; g.lineWidth = 3; g.stroke(); g.restore(); } else if (bad) { g.strokeStyle = '#ee5253'; g.lineWidth = 3.5; g.stroke(); } else { g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 2; g.stroke(); }
      if (bad) { g.save(); rr(x, cy, CW, CH, 20); g.clip(); g.beginPath(); g.moveTo(x, cy); g.lineTo(x + 30, cy); g.lineTo(x, cy + 30); g.closePath(); g.fillStyle = '#ee5253'; g.fill(); g.restore(); }
      g.textAlign = 'right'; g.fillStyle = '#e6e6ec'; g.font = F(700, 28); g.fillText(String(dd), x + CW - 12, cy + 38);
      if (o.fasting) { const f = fastInfo(d); if (f.reasons.length && !f.forbidden) { g.textAlign = 'left'; g.fillStyle = '#e8c46a'; g.font = FAF(18); g.fillText(FA.moon, x + (bad ? 30 : 12), cy + 32); } const tg = fastTag(f); if (tg) { g.textAlign = 'right'; g.fillStyle = tg.c === 'eid' ? '#f3a6c8' : '#8fe0bf'; g.font = F(600, 17); g.fillText(tg.t, x + CW - 10, cy + 62); } }
      if (exams.length) {
        const t = examShort(exams[0]);
        g.textAlign = 'right'; g.fillStyle = bad ? '#f6b4b4' : '#a9d4f5'; g.font = F(600, 18);
        let s = t; while (s.length > 2 && g.measureText(s).width > CW - 18) s = s.slice(0, -1);
        g.fillText(s === t ? s : `${s.slice(0, -1)}…`, x + CW - 9, cy + CH - 26);
        rr(x + 10, cy + CH - 16, CW - 20, 7, 4); g.fillStyle = bad ? '#ee5253' : '#4a9ee0'; g.fill();
      } else if (leave) { g.textAlign = 'right'; g.fillStyle = '#8fe0bf'; g.font = F(600, 18); g.fillText('إجازة', x + CW - 10, cy + CH - 16); }
      if (o.tasks) { const n = tasksOn(d).length; if (n && !exams.length) { g.textAlign = 'right'; g.fillStyle = '#a0a0ae'; g.font = F(500, 17); g.fillText(`${n} ${n === 1 ? 'مهمة' : n === 2 ? 'مهمتين' : n <= 10 ? 'مهام' : 'مهمة'}`, x + CW - 10, cy + CH - (leave ? 40 : 16)); } }
      if (o.events && !exams.length) { const ev = eventsOn(d).find((e) => e.source !== 'exam'); if (ev) { rr(x + 10, cy + CH - 16, CW - 20, 7, 4); g.fillStyle = '#e06a9e'; g.fill(); } }
    }
    y += mm.rows * (CH + GAP);
  }
  // دليل الألوان
  y += 20;
  { const items = [];
    if (shiftOnOk) items.push(['rgba(53,183,145,.55)', 'بالبيت'], ['rgba(224,160,74,.7)', 'بالشغل']);
    if (shiftOnOk && o.leaves) items.push(['dash', 'إجازة']);
    if (o.exams) items.push(['#4a9ee0', 'مذاكرة']);
    if (o.exams && shiftOnOk) items.push(['#ee5253', 'مذاكرة بيوم شغل']);
    if (o.fasting) items.push(['moon', 'صيام']);
    if (o.events) items.push(['#e06a9e', 'مناسبة']);
    let x = W - P;
    g.font = F(500, 23);
    for (const [c, t] of items) {
      if (c === 'moon') { g.textAlign = 'right'; g.fillStyle = '#e8c46a'; g.font = FAF(20); g.fillText(FA.moon, x, y + 24); x -= 30; }
      else if (c === 'dash') { g.save(); g.setLineDash([6, 4]); g.strokeStyle = '#4fd1a1'; g.lineWidth = 2.5; rr(x - 26, y + 6, 26, 20, 6); g.stroke(); g.restore(); x -= 36; }
      else { rr(x - 26, y + 6, 26, 20, 6); g.fillStyle = c; g.fill(); x -= 36; }
      g.textAlign = 'right'; g.fillStyle = '#8a8a99'; g.font = F(500, 23); g.fillText(t, x, y + 24); x -= g.measureText(t).width + 30;
    }
  }
  y += legendH - 20;
  // القائمة: المذاكرات (والأحداث) بتواريخها
  if (list.length) {
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.stroke();
    y += 30;
    for (const it of list) {
      const col = it.bad ? '#ee5253' : it.k === 'event' ? '#e06a9e' : '#4a9ee0';
      rr(W - P - 46, y, 46, 46, 14); g.fillStyle = it.bad ? 'rgba(238,82,83,.15)' : it.k === 'event' ? 'rgba(224,106,158,.15)' : 'rgba(74,158,224,.15)'; g.fill();
      g.textAlign = 'center'; g.fillStyle = col; g.font = FAF(20); g.fillText(it.bad ? FA.warn : it.k === 'event' ? FA.cal : FA.grad, W - P - 23, y + 31);
      g.textAlign = 'right'; g.fillStyle = it.bad ? '#f3a0a0' : '#e6e6ec'; g.font = F(600, 26); const dn = dayName(it.d); g.fillText(dn, W - P - 62, y + 32);
      const dw = g.measureText(dn).width;
      g.fillStyle = '#a0a0ae'; g.font = F(500, 25);
      let t = it.t; while (t.length > 3 && g.measureText(t).width > W - P * 2 - 62 - dw - 30 - (it.where ? 120 : 0)) t = t.slice(0, -1);
      g.fillText(t === it.t ? t : `${t}…`, W - P - 62 - dw - 22, y + 32);
      if (it.where) { g.font = F(600, 21); const ww = g.measureText(it.where).width + 26; rr(P, y + 8, ww, 32, 16); g.fillStyle = it.bad ? 'rgba(224,160,74,.18)' : 'rgba(53,183,145,.16)'; g.fill(); g.textAlign = 'center'; g.fillStyle = it.bad ? '#f0c27a' : '#8fe0bf'; g.fillText(it.where, P + ww / 2, y + 31); }
      y += 66;
    }
  }
  // التذييل
  { const fy = H - 44;
    const p1 = 'انعمل بـ', p2 = '«تطبيقي»';
    g.font = F(500, 26); const w1 = g.measureText(p1).width; g.font = F(700, 28); const w2 = g.measureText(p2).width;
    const r = 20, gap = 12, total = r * 2 + gap + w1 + w2, right = W / 2 + total / 2;
    g.beginPath(); g.arc(right - r, fy - 9, r, 0, Math.PI * 2); g.fillStyle = 'rgba(53,183,145,0.2)'; g.fill();
    g.textAlign = 'center'; g.fillStyle = '#6fe0b5'; g.font = FAF(18); g.fillText(FA.seed, right - r, fy - 2);
    g.textAlign = 'right'; g.fillStyle = '#8a8a99'; g.font = F(500, 26); g.fillText(p1, right - r * 2 - gap, fy);
    g.fillStyle = '#7fdcb8'; g.font = F(700, 28); g.fillText(p2, right - r * 2 - gap - w1, fy); }
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}
