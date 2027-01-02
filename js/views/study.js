import { scheduled,byDate,termOf,records } from '../academics.js';
import { courseFields,saveSubject,guardDraft,commitEdit } from './course.js';
import { liveSheet,studyOptions,openGrades } from './semester.js';
import { openWorkCount,openWorkEdit,openWorks } from './assignments.js';
// الدراسة: المواد ومحاضراتها، وجدول المذاكرات والامتحانات (تاريخ، محاضرات داخلة، جاهزيتك، وخطة مذاكرة)
import { h, icon, badge, bar, ring, fill, openSheet, toast, haptic, chips, openDatePicker, openTimePicker, confirmSheet, pickImage, lowResCheck, empty, openActions, openReorder } from '../ui.js';
import { store, uid } from '../store.js';
import { logicalToday } from '../prayer.js';
import { addDays, dayLabel, shortDate, daysBetween, parseISO, MONTHS, WEEKDAYS, time12, durText, daysText, countText, inDaysText } from '../dates.js';
import { MASTERY_STEPS, masteryLabel, studyUnit, unitsProgress, addUnits } from '../library.js';
import { addTask } from '../tasks.js';
import { openFocus } from './focus.js';
import { secTitle, itemCard } from './components.js';
import { ITEM_ICON_CHOICES, TINT_KEYS, tintHex } from '../icons.js';

import { EXAM_KINDS, examView, examsBetween, examCard, openExam, openExamEdit, openShareExams, editPdf, lectureFiles } from './exams.js';
export { EXAM_KINDS, examsBetween, openExam, openExamEdit, openShareExams };
const subjectById = (id) => store.state.subjects.find((x) => x.id === id);

/* ---------- صفحة الدراسة ---------- */
function upcomingExams(){
  return store.state.exams.filter(e=>scheduled(store.state,e)).sort(byDate).map(examView);
}
function showExams(){
  liveSheet('المذاكرات والامتحانات',()=>{
    const exams=upcomingExams();
    return [h('div',{class:'two'},
      h('button',{class:'btn',type:'button',onclick:()=>openExamEdit(null)},icon('plus',16),'إضافة'),
      h('button',{class:'btn secondary',type:'button',disabled:!exams.length,onclick:()=>openShareExams()},icon('share-nodes',15),'مشاركة')),
      exams.length?h('div',{class:'exam-list'},exams.map(e=>examCard(e,logicalToday()))):
        empty('calCheck','ما في مواعيد قادمة. أضف مذاكرة أو امتحان لتبدأ التخطيط.')];
  });
}
function shortcut(ic,name,count,subtitle,color,onclick) {
  return h('button',{type:'button',class:'study-shortcut',style:{'--c':color},onclick,'data-count':count},
    h('span',{},icon(ic,21),h('b',{class:'num'},String(count))),h('strong',{},name),h('small',{},subtitle));
}
export function renderStudy(ctx) {
  const today = ctx.today;
  const subs = store.state.subjects.filter(x=>!x.archived);
  const upcoming = upcomingExams(), works = openWorkCount();
  const overall = subs.length ? subs.reduce((a, s) => a + unitsProgress(s.lectures), 0) / subs.length : 0;
  const lectCount = subs.reduce((a, s) => a + (s.lectures?.length || 0), 0);
  return h('div', null,
    h('div', { class: 'study-hero' },
      ring(overall, 62, { stroke: 5, color: 'var(--sky)', label: `${Math.round(overall * 100)}%` }),
      h('div', null, h('strong', null, `${countText(subs.length, ['مادة وحدة', 'مادتين', 'مواد', 'مادة'])}، ${lectsText(lectCount)}`), h('small', null, upcoming.length ? `أقرب ${upcoming[0].kindLabel}: ${upcoming[0].subjectName} ${dayLabel(upcoming[0].date, today)}` : 'ما في امتحانات قريبة مسجّلة'))),
    h('div',{class:'study-jumps'},
      shortcut('calCheck','المذاكرات',upcoming.length,upcoming.length?'والاختبارات القادمة':'أضف امتحانًا أو مذاكرة','#65baf2',showExams),
      shortcut('clipboard-check','التكاليف',works,works?'بانتظار التسليم':'أضف عملًا أو تكليفًا','#56ceb0',()=>openWorks())),
    secTitle('المواد', { ic: 'grad', count: subs.length, action: h('span', { class: 'sec-acts' },
      subs.length > 1 ? h('button', { type: 'button', class: 'link-btn', onclick: () => openSubjectsOrder() }, icon('arrow-down-up-across-line', 13), 'رتّب') : null,
      h('button', { type: 'button', class: 'link-btn', onclick: () => openSubjectEdit(null) }, icon('plus', 16), 'مادة')) }),
    // المواد بطاقات بصورها بعمودين، والمادة اللي امتحانها قريب عليها علامة
    subs.length ? h('div', { class: 'ic-grid' }, subs.map((s) => {
      const next = (s.lectures || []).find((l) => (l.mastery || 0) < 100);
      const ex = upcoming.find((e) => e.subjectId === s.id);
      return itemCard({
        tint: s.color || 'sky', ic: s.icon || 'grad', image: s.cover||s.image, studyCover:true, title: s.name,
        sub: `${lectsText((s.lectures || []).length)}${next ? ` · التالية ${next.title}` : s.lectures?.length ? ' · كلها ثابتة' : ''}`,
        pct: unitsProgress(s.lectures), tag: ex ? `${ex.kindLabel} ${inDaysText(daysBetween(today, ex.date))}` : null,
        onClick: () => ctx.open(`tracks/subject/${s.id}`),
      });
    })) : empty('grad', 'أضف مواد الفصل ومحاضراتها، وكل محاضرة بتصير مهمة بلمسة.', h('button', { type: 'button', class: 'btn', onclick: () => openSubjectEdit(null) }, icon('plus', 18), 'مادة جديدة')));
}
export function studyActions() { return [
  h('button',{type:'button',class:'icon-btn','aria-label':'خيارات الدراسة',onclick:studyOptions},icon('more',20)),
  h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'إضافة', onclick: () => openActions('إضافة', [{ icon: 'grad', label: 'مادة جديدة', run: () => openSubjectEdit(null) }, { icon: 'calCheck', label: 'مذاكرة أو امتحان', run: () => openExamEdit(null) }, { icon:'tooth',label:'تكليف جديد',run:()=>openWorkEdit() }, store.state.subjects.filter(x=>!x.archived).length > 1 ? { icon: 'arrow-down-up-across-line', label: 'رتّب المواد', run: () => openSubjectsOrder() } : null, { icon: 'share-nodes', label: 'شارك المذاكرات', run: () => openShareExams() }]) }, icon('plus', 20))]; }

// ترتيب المواد: نفس الترتيب بيطلع بصفحة الدراسة والمكتبة ونافذة الإضافة
export function openSubjectsOrder() {
  const subs = store.state.subjects.filter(x=>!x.archived);
  openReorder('رتّب المواد', subs.map((s) => ({ id: s.id, label: s.name, sub: lectsText((s.lectures || []).length), image: s.image, icon: s.icon || 'grad', color: tintHex(s.color || 'sky') })), (ids) => {
    store.update((st) => {
      const pos = new Map(ids.map((id, i) => [id, i]));
      const ordered=st.subjects.filter(x=>pos.has(x.id)).sort((a,b)=>pos.get(a.id)-pos.get(b.id));
      st.subjects=st.subjects.map(x=>pos.has(x.id)?ordered.shift():x);
    });
  });
}
const lectsText = (n) => (n ? countText(n, ['محاضرة وحدة', 'محاضرتين', 'محاضرات', 'محاضرة']) : 'بلا محاضرات');

/* ---------- صفحة المادة ---------- */
export function renderSubject(ctx) {
  const s = subjectById(ctx.params.id);
  if (!s) return h('div', { class: 'empty' }, 'المادة مش موجودة');
  const today = ctx.today;
  const p = unitsProgress(s.lectures);
  const spent = (s.lectures || []).reduce((a, l) => a + (l.spent || 0), 0);
  const exams = (store.state.exams || []).filter((e) => e.subjectId === s.id && scheduled(store.state,e)).sort(byDate).map(examView);
  const root = h('div', null,
    h('div', { class: 'item-hero', style: { '--tint': tintHex(s.color) } },
      badge(s.icon || 'grad', s.color, 64, s.image),
      h('div', null, h('strong', null, s.name), h('small', null, `${(s.lectures || []).length} محاضرة — ${(s.lectures || []).filter((l) => (l.mastery || 0) >= 100).length} ثابتة${spent ? ` — ${durText(spent / 60)} دراسة` : ''}`), bar(p))),
    h('div',{class:'acad-links'}, h('button',{class:'link-btn',onclick:()=>openSubjectEdit(s.id)},termOf(s)+(s.course?.credits?' · '+s.course.credits+' ساعات':'')),h('button',{class:'link-btn',onclick:()=>openGrades(s.id)},'علامات المادة'),h('button',{class:'link-btn',onclick:()=>openWorks(s.id)},'التكاليف')),
    exams.length ? h('div', { class: 'exam-list' }, exams.map((e) => examCard(e, today))) : null,
    secTitle('المحاضرات', { ic: 'list', action: h('button', { type: 'button', class: 'link-btn', onclick: () => openAddLectures(s.id) }, icon('plus', 16), 'أضف') }),
    (s.lectures || []).length ? h('div', { class: 'group rows' }, s.lectures.map((l, i) => lectureRow(s, l, i, today))) : h('div', { class: 'group' }, h('div', { class: 'empty small' }, h('p', null, 'أضف محاضرات المادة (بالعدد أو بالأسماء).'), h('button', { type: 'button', class: 'btn', onclick: () => openAddLectures(s.id) }, icon('plus', 18), 'أضف محاضرات'))));
  root.dataset.title = s.name;
  return root;
}
export function subjectActions(ctx) {
  return h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'خيارات', onclick: () => openActions('المادة', [
    {icon:'chart',label:'علامات المادة',run:()=>openGrades(ctx.params.id)},
    {icon:'tooth',label:'الأعمال والتكاليف',run:()=>openWorks(ctx.params.id)},
    { icon: 'edit', label: 'تعديل المادة', run: () => openSubjectEdit(ctx.params.id) },
    { icon: 'plus', label: 'أضف محاضرات', run: () => openAddLectures(ctx.params.id) },
    { icon: 'calCheck', label: 'مذاكرة أو امتحان لهالمادة', run: () => openExamEdit(null, { subjectId: ctx.params.id }) },
  ]) }, icon('more', 20));
}

function lectureRow(s, l, i, today) {
  const m = l.mastery || 0;
  return h('div', { class: 'row lect-row' },
    h('button', { type: 'button', class: 'row-tap', onclick: () => openLecture(s.id, l.id) },
      l.image ? badge('grad', s.color, 40, l.image) : h('span', { class: 'lect-num num' }, String(i + 1)),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, l.title), h('span', { class: 'row-sub' }, `${masteryLabel(m)}${l.spent ? ` — ${durText(l.spent / 60)}` : ''}`), h('span', { class: 'mastery-dots' }, [50, 75, 100].map((v) => h('i', { class: m >= v ? 'on' : '' }))))),
    h('button', { type: 'button', class: `btn small ${m >= 100 ? 'secondary' : ''}`, onclick: () => startLecture(s, l, today) }, icon('play', 14), m >= 100 ? 'راجع' : 'ادرس'));
}

function startLecture(s, l, today) {
  openFocus({
    title: l.title, sub: s.name, image: l.image || s.image, color: tintHex(s.color), notes: l.notes || '',
    ref: { kind: 'lecture', itemId: s.id, unitId: l.id },
    onNotes: (v) => store.update((st) => { const x = st.subjects.find((y) => y.id === s.id)?.lectures.find((z) => z.id === l.id); if (x) x.notes = v; }, { silent: true }),
    finishOptions: [
      { label: 'درستها أول مرة', sub: 'الإتقان 50%', value: 50 },
      { label: 'راجعتها', sub: 'الإتقان 75%', value: 75 },
      { label: 'ثبّتها وصرت متقن', sub: 'الإتقان 100%', value: 100 },
    ],
    onFinish: (sec, v) => {
      studyUnit('subject', s.id, l.id, { mastery: v == null ? (l.mastery || 0) : Math.max(v, l.mastery || 0), seconds: sec, day: today });
      if (v) toast(`${l.title}: ${masteryLabel(v)}`);
    },
  });
}

function openLecture(sid, lid) {
  const today = logicalToday();
  openSheet('المحاضرة', (body, close, { setTitle }) => {
    function render() {
      const s = subjectById(sid);
      const l = s?.lectures.find((x) => x.id === lid);
      if (!l) { close(); return; }
      setTitle(l.title);
      const set = (patch) => { store.update((st) => { Object.assign(st.subjects.find((y) => y.id === sid).lectures.find((z) => z.id === lid), patch); }); render(); };
      fill(body, [
        h('div', { class: 'lect-head' },
          h('button', { type: 'button', class: 'lect-img', 'aria-label': 'صورة المحاضرة', onclick: async () => { const img = await pickImage(); if (img) set({ image: img }); } }, l.image ? h('img', { src: l.image, alt: '', onload: lowResCheck }) : [icon('image', 26), h('small', null, 'صورة')]),
          h('label', { class: 'field', style: { flex: 1, margin: 0 } }, h('span', { class: 'field-label' }, 'الاسم'), h('input', { type: 'text', value: l.title, onchange: (e) => set({ title: e.target.value.trim() || l.title }) }))),
        h('div', { class: 'sheet-section' }, 'الإتقان'),
        h('div', { class: 'mastery-grid' }, MASTERY_STEPS.map((st) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String((l.mastery || 0) === st.v), onclick: () => { if (st.v > (l.mastery || 0)) studyUnit('subject', sid, lid, { mastery: st.v, day: today }); else set({ mastery: st.v, done: st.v >= 100 }); render(); } }, `${st.v}% ${st.label}`))),
        h('label', { class: 'field', style: { marginTop: '12px' } }, h('span', { class: 'field-label' }, 'ملاحظات المحاضرة'), h('textarea', { rows: 3, onchange: (e) => set({ notes: e.target.value }) }, l.notes || '')),
        // PDF المحاضرة: من الهاتف (بينرفع على درايفك) أو رابط جاهز
        (() => {
          const fs = lectureFiles(l);
          return h('button', { type: 'button', class: 'pdf-pick', style: { marginTop: '12px' }, onclick: () => editPdf(sid, lid, render) },
            h('span', { class: 'pp-ic' }, icon('file-pdf', 20)),
            h('span', null, h('b', null, fs.length ? 'ملفات المحاضرة' : 'أضف ملف المحاضرة'), h('small', null, fs.length ? fs.map((f) => f.name).join(' · ') : 'ملف الدكتور، تفريغ، ملخّص… من هاتفك أو رابط')),
            fs.length ? h('span', { class: 'pill good' }, icon('check', 10), countText(fs.length, ['ملف واحد', 'ملفين', 'ملفات', 'ملف'])) : icon('chevL', 13));
        })(),
        h('div', { class: 'two' },
          h('button', { type: 'button', class: 'btn', onclick: () => { close(); setTimeout(() => startLecture(s, l, today), 250); } }, icon('play', 16), 'ابدأ دراسة'),
          h('button', { type: 'button', class: 'btn secondary', onclick: () => { addTask({ title: `${s.name}: ${l.title}`, date: today, tag: 'study', link: { kind: 'lecture', itemId: sid, unitId: lid, image: l.image || s.image || null } }); toast('انضافت لمهام اليوم'); } }, icon('plus', 16), 'لمهام اليوم')),
        l.image ? h('button', { type: 'button', class: 'btn danger block', onclick: () => set({ image: null }) }, 'شيل الصورة') : null,
        h('button', { type: 'button', class: 'btn danger block', onclick: async () => { if (await confirmSheet('حذف المحاضرة', `حذف «${l.title}»؟`, 'احذف')) { store.update((st) => { const x = st.subjects.find((y) => y.id === sid); x.lectures = x.lectures.filter((z) => z.id !== lid); }); close(); } } }, 'حذف المحاضرة'),
      ]);
    }
    render();
  });
}

function openAddLectures(sid) {
  openSheet('أضف محاضرات', (body, close) => {
    let count = 5, prefix = 'محاضرة', names = '';
    fill(body, [
      h('p', { class: 'hint' }, 'إما بعدد (محاضرة 1، 2، 3…) أو اكتب الأسماء كل وحدة بسطر.'),
      h('div', { class: 'two' },
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'العدد'), h('input', { type: 'number', value: count, oninput: (e) => { count = Number(e.target.value) || 0; } })),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'البادئة'), h('input', { type: 'text', value: prefix, oninput: (e) => { prefix = e.target.value; } }))),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'أو الأسماء'), h('textarea', { rows: 4, placeholder: 'مدخل إلى النسج\nالنسج الظهاري\n…', oninput: (e) => { names = e.target.value; } })),
      h('button', { type: 'button', class: 'btn block', onclick: () => {
        const list = names.split('\n').map((x) => x.trim()).filter(Boolean);
        if (list.length) store.update((st) => { const s = st.subjects.find((y) => y.id === sid); for (const n of list) s.lectures.push({ id: uid('u'), title: n, image: null, mastery: 0, times: 0, spent: 0, estimate: 0, done: false }); });
        else if (count > 0) addUnits('subject', sid, Math.min(200, count), prefix || 'محاضرة');
        close(); toast('انضافت المحاضرات');
      } }, 'أضف'),
    ]);
  });
}

export function openSubjectEdit(id) {
  const ex = id ? subjectById(id) : null;
  const d = ex ? { name: ex.name, color: ex.color, icon: ex.icon || 'grad', image: ex.image, core: ex.core, level: ex.level, rhythm: ex.rhythm } : { name: '', color: 'sky', icon: 'grad', image: null, core: false };
  d.course=structuredClone(ex?.course||{currency:'$',term:store.state.subjects.find(x=>!x.archived&&x.course?.term)?.course.term||''});
  d.cover=ex?.cover||null;
  openSheet(ex ? 'تعديل المادة' : 'مادة جديدة', (body, close) => {
    function render() {
      const expanded=body.querySelector('.acad-details')?.open;
      fill(body, [
        h('div', { class: 'lect-head' },
          h('button', { type: 'button', class: 'lect-img', onclick: async () => { const img = await pickImage(); if (img) { d.image = img; render(); } } }, d.image ? h('img', { src: d.image, alt: '', onload: lowResCheck }) : [icon('image', 26), h('small', null, 'صورة')]),
          h('label', { class: 'field', style: { flex: 1, margin: 0 } }, h('span', { class: 'field-label' }, 'اسم المادة'), h('input', { type: 'text', value: d.name, 'data-autofocus': true, placeholder: 'متل: نسج خاص نظري', oninput: (e) => { d.name = e.target.value; } }))),
        courseFields(d,ex,render,h('div', { class: 'field', style: { marginTop: '12px' } }, h('span', { class: 'field-label' }, 'اللون والأيقونة'),
          h('div', { class: 'tint-row' }, TINT_KEYS.map((k) => h('button', { type: 'button', class: 'tint-dot', 'aria-pressed': String(d.color === k), style: { '--tint': tintHex(k) }, onclick: () => { d.color = k; render(); } }))),
          h('div', { class: 'icon-grid', style: { marginTop: '10px' } }, ['grad', 'book', 'tooth', 'brain', 'pill', 'bulb', 'feather', 'compass'].map((ic) => h('button', { type: 'button', class: 'icon-choice', 'aria-pressed': String(d.icon === ic), style: { '--tint': tintHex(d.color) }, onclick: () => { d.icon = ic; render(); } }, icon(ic, 20)))))),
        h('button', { type: 'button', class: 'btn block', onclick: () => saveSubject(d,ex,close) }, ex ? 'احفظ' : 'أضف المادة'),
        ex ? h('button', { type: 'button', class: 'btn danger block', onclick: async () => { if (await confirmSheet('حذف المادة', 'تنحذف المادة ومحاضراتها وكل تقييماتها وتكاليفها ('+records(store.state,id).length+'). للاحتفاظ فيها استخدم الأرشيف.', 'احذف')) {
          await commitEdit(st=>{st.subjects=st.subjects.filter(y=>y.id!==id);st.exams=st.exams.filter(e=>e.subjectId!==id);st.assignments=st.assignments.filter(e=>e.subjectId!==id)},()=>{close();if(location.hash.includes('subject/'))history.back()});
        } } }, 'حذف المادة') : null,
      ]);
      if(expanded)body.querySelector('.acad-details').open=true;
    }
    render();
  },{guard:guardDraft(d)});

}
