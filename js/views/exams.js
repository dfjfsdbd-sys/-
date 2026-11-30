// المذاكرات والامتحانات: البطاقة، صفحة المذاكرة (غلاف بصورة المادة، المعلومات، المحاضرات بصورها وروابط PDF)،
// نافذة الإضافة، والمشاركة مع رفقاتك (رابط تفاعلي، صورة، أو ملف) — بلا جاهزيتك ولا تقدّمك.
import { h, icon, ring, bar, fill, openSheet, toast, haptic, openDatePicker, openTimePicker, confirmSheet, toggleRow, openActions } from '../ui.js';
import { store, uid } from '../store.js';
import { logicalToday } from '../prayer.js';
import { addDays, shortDate, daysBetween, parseISO, MONTHS, WEEKDAYS, time12, daysText, countText, inDaysText } from '../dates.js';
import { masteryLabel, unitsProgress } from '../library.js';
import { addTask } from '../tasks.js';
import { plannedUnits } from '../libitems.js';
import { tintHex } from '../icons.js';
import { openSubjectEdit } from './study.js';
import { driveHasToken, driveSignIn, prepareDrive, uploadPublicImage, driveFileAlive, uploadPdfToDrive } from '../drive.js';

export const EXAM_KINDS = { quiz: 'مذاكرة', final: 'امتحان نهائي', practical: 'امتحان عملي', pop: 'كويز', oral: 'شفهي', other: 'تقييم' };
const KIND_TILES = [['quiz', 'مذاكرة', 'clipboard-check'], ['final', 'نهائي', 'flag-checkered'], ['practical', 'عملي', 'flask'], ['pop', 'كويز', 'bolt'], ['oral', 'شفهي', 'comment']];
export const QTYPES = { mcq: { name: 'أتمتة', ic: 'list-ol' }, written: { name: 'كتابي', ic: 'pen' }, mixed: { name: 'مختلط', ic: 'shuffle' } };
const lecWord = (n) => countText(n, ['محاضرة وحدة', 'محاضرتين', 'محاضرات', 'محاضرة']);
const subjectById = (id) => store.state.subjects.find((x) => x.id === id);

export function examView(e) {
  const s = subjectById(e.subjectId);
  const lects = (s?.lectures || []).filter((l) => e.lectureIds?.includes(l.id));
  return { ...e, subject: s, subjectName: s?.name || 'مادة محذوفة', subjectColor: s?.color, kindLabel: EXAM_KINDS[e.kind] || 'امتحان', lectures: lects.length, ready: lects.length ? unitsProgress(lects) : 0, lectureList: lects };
}
export function examsBetween(from, to) {
  return (store.state.exams || []).filter((e) => e.date >= from && e.date <= to).map(examView).sort((a, b) => a.date.localeCompare(b.date));
}
// سطر نظام الأسئلة الصغير
function qsChips(e) {
  const q = QTYPES[e.qtype];
  const out = [];
  if (q) out.push(h('span', null, icon(q.ic, 9), `${q.name}${e.qcount ? ` · ${e.qcount}` : ''}`));
  if (e.duration) out.push(h('span', null, icon('clock', 9), `${e.duration} د`));
  return out.length ? h('div', { class: 'ex-qs' }, out) : null;
}

/* ---------- البطاقة (نفس الشكل اللي عجبك) ---------- */
export function examCard(e, today) {
  const d = parseISO(e.date);
  const n = daysBetween(today, e.date);
  const left = e.lectureList.filter((l) => (l.mastery || 0) < 75).length;
  return h('button', { type: 'button', class: `exam-card${n <= 3 ? ' soon' : ''}`, style: { '--tint': tintHex(e.subjectColor) }, onclick: () => openExam(e.id) },
    h('div', { class: 'ex-date' }, h('b', { class: 'num' }, String(d.getDate())), h('small', null, MONTHS[d.getMonth()]), h('span', null, WEEKDAYS[d.getDay()])),
    h('div', { class: 'ex-main' },
      h('div', { class: 'ex-title' }, h('span', { class: 'pill tint' }, e.kindLabel), h('b', null, e.subjectName)),
      h('small', null, [e.lectures ? lecWord(e.lectures) : null, e.time ? time12(e.time) : null, e.place || null].filter(Boolean).join(' — ') || 'ما حددت المحاضرات'),
      qsChips(e),
      h('div', { class: 'ex-ready' }, h('span', { class: 'ex-rbar' }, h('i', { class: e.ready >= 0.75 ? 'g' : e.ready >= 0.5 ? 'a' : 'r', style: { width: `${Math.round(e.ready * 100)}%` } })), h('span', null, `جاهزيتك ${Math.round(e.ready * 100)}%`))),
    // العدّ بالعربي الصح، وتحته شو باقي من المحاضرات
    h('div', { class: 'ex-count' },
      n >= 2 ? h('small', null, 'بعد') : null,
      h('b', { class: `num${n <= 2 ? ' word' : ''}` }, n === 0 ? 'اليوم' : n === 1 ? 'بكرة' : n === 2 ? 'يومين' : String(n)),
      n >= 3 ? h('small', null, n <= 10 ? 'أيام' : 'يوم') : null,
      left ? h('span', null, `باقي ${lecWord(left)}`) : null));
}

/* ---------- صفحة المذاكرة ---------- */
function thumb(l, i, c, s) {
  const src = l.image || null;
  return h('span', { class: `xl-th${src ? ' img' : ''}`, style: { '--c': c } }, src ? h('img', { src, alt: '', loading: 'lazy' }) : h('b', { class: 'num' }, String(i + 1)));
}
function openPdf(url) { try { window.open(url, '_blank', 'noopener'); } catch { /* */ } }

/* ---------- ملفات المحاضرة ----------
   كل محاضرة إلها قد ما بدّك ملفات بأسمائها (ملف الدكتور، تفريغ المحاضرة مع الشرائح، ملخّص…).
   الأول هو الأساسي: بيفتح بضغطة «PDF»، والباقي بيطلعوا بالقائمة — عندك وعند رفقاتك.
   (l.pdf بيضل = رابط الأساسي، للنسخ القديمة) */
export const DOCTOR_FILE = 'ملف الدكتور';
const FILE_NAMES = [DOCTOR_FILE, 'تفريغ المحاضرة مع الشرائح', 'ملخّص', 'أسئلة دورات'];
export function lectureFiles(l) {
  if (Array.isArray(l?.files) && l.files.length) return l.files;
  return l?.pdf ? [{ id: 'legacy', name: DOCTOR_FILE, url: l.pdf }] : [];
}
// الملفات اللي بيشوفها رفقاتك (الأساسي أولاً)
export const sharedFiles = (l) => lectureFiles(l).filter((f) => !f.hidden && /^https?:\/\//i.test(f.url || ''));
const lectureOf = (st, sid, lid) => st.subjects.find((y) => y.id === sid)?.lectures.find((z) => z.id === lid);
function setFiles(sid, lid, fn) {
  store.update((st) => {
    const x = lectureOf(st, sid, lid);
    if (!x) return;
    const files = fn(lectureFiles(x).map((f) => ({ ...f, id: f.id === 'legacy' ? uid('lf') : f.id })));
    x.files = files;
    x.pdf = files[0]?.url || null;
  });
}
const filesWord = (n) => countText(n, ['ملف واحد', 'ملفين', 'ملفات', 'ملف']);
const hostOf = (u) => { try { const hst = new URL(u).hostname.replace(/^www\./, ''); return /drive\.google|docs\.google/.test(hst) ? 'على درايف' : hst; } catch { return 'رابط'; } };

// قائمة ملفات المحاضرة
export function openLectureFiles(sid, lid, after) {
  let unsub = null;
  openSheet(null, (body, close) => {
    function render() {
      const s = subjectById(sid);
      const l = s?.lectures.find((x) => x.id === lid);
      if (!l) { close(); return; }
      const files = lectureFiles(l);
      fill(body, [
        h('div', { class: 'am-title' },
          h('h3', null, icon('file-pdf', 14), `ملفات «${l.title}»`, h('button', { type: 'button', class: 'am-x', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 16))),
          h('small', null, files.length ? `${filesWord(files.length)} — الأول هو الأساسي، بيفتح بضغطة «PDF»` : 'حط ملف الدكتور، وأي ملف تاني بدّك (تفريغ، ملخّص…)')),
        h('div', { class: 'lf-list' }, files.map((f, i) => h('div', { class: `lf-row${i === 0 ? ' main' : ''}${f.hidden ? ' off' : ''}` },
          h('span', { class: 'lf-ic' }, icon(i === 0 ? 'file-pdf' : 'file-lines', 16)),
          h('span', { class: 'lf-in' },
            h('b', null, f.name || 'ملف', i === 0 ? h('em', { class: 'lf-main' }, 'الأساسي') : null),
            h('small', null, [hostOf(f.url), f.hidden ? 'مخفي عن رفقاتك' : null].filter(Boolean).join(' · '))),
          h('button', { type: 'button', class: 'lf-b', 'aria-label': 'افتح', onclick: () => openPdf(f.url) }, icon('eye', 13)),
          h('button', { type: 'button', class: 'lf-b', 'aria-label': 'خيارات', onclick: () => fileMenu(f, i) }, icon('ellipsis', 13))))),
        h('button', { type: 'button', class: 'lf-add', onclick: () => openAddFile(sid, lid, { suggest: files.length ? null : DOCTOR_FILE }) }, icon('plus', 14), files.length ? 'أضف ملف' : 'أضف ملف الدكتور'),
      ]);
    }
    function fileMenu(f, i) {
      openActions(f.name || 'الملف', [
        { icon: 'pen', label: 'غيّر الاسم', run: () => renameFile(f) },
        i > 0 ? { icon: 'star', label: 'خلّيه الأساسي', sub: 'بيفتح بضغطة «PDF»', run: () => setFiles(sid, lid, (fs) => { const k = fs.findIndex((x) => x.id === f.id); const [m] = fs.splice(k, 1); return [m, ...fs]; }) } : null,
        { icon: 'arrows-rotate', label: 'بدّل الملف', run: () => openAddFile(sid, lid, { replace: f }) },
        { icon: f.hidden ? 'eye' : 'eye-slash', label: f.hidden ? 'ورجيه لرفقاتي' : 'خبّيه عن رفقاتي', sub: f.hidden ? null : 'بيضل عندك، بس ما بيطلع بالمشاركة', run: () => setFiles(sid, lid, (fs) => fs.map((x) => (x.id === f.id ? { ...x, hidden: !x.hidden } : x))) },
        { icon: 'trash', label: 'احذف من المحاضرة', danger: true, sub: 'الملف بيضل بدرايفك', run: () => setFiles(sid, lid, (fs) => fs.filter((x) => x.id !== f.id)) },
      ]);
    }
    function renameFile(f) {
      openSheet('اسم الملف', (bd, cl) => {
        const inp = h('input', { type: 'text', value: f.name || '', 'data-autofocus': true });
        fill(bd, [inp,
          h('div', { class: 'chips', style: { marginTop: '8px' } }, FILE_NAMES.map((nm) => h('button', { type: 'button', class: 'chip small', onclick: () => { inp.value = nm; } }, nm))),
          h('button', { type: 'button', class: 'btn block', style: { marginTop: '12px' }, onclick: () => { const v = inp.value.trim(); if (!v) return; setFiles(sid, lid, (fs) => fs.map((x) => (x.id === f.id ? { ...x, name: v } : x))); cl(); } }, icon('check', 15), 'احفظ')]);
      });
    }
    render();
    unsub = store.subscribe(() => { if (document.contains(body)) render(); });
  }, { onClose: () => { unsub?.(); after?.(); } });
}
// كان اسمها editPdf — بتفتح قائمة الملفات
export const editPdf = openLectureFiles;
// زر الملفات جنب المحاضرة: «PDF» بيفتح الأساسي، و«+2» (أو +) بيفتح القائمة
function filesBtn(s, l, after) {
  const fs = lectureFiles(l);
  if (!fs.length) return h('button', { type: 'button', class: 'xl-pdf add', 'aria-label': 'أضف ملف', onclick: () => openLectureFiles(s.id, l.id, after) }, icon('plus', 10), h('small', null, 'ملف'));
  return h('span', { class: 'xl-files' },
    h('button', { type: 'button', class: 'xl-pdf', 'aria-label': `افتح ${fs[0].name}`, onclick: () => openPdf(fs[0].url) }, icon('file-pdf', 12), h('small', null, 'PDF')),
    h('button', { type: 'button', class: 'xl-more', 'aria-label': 'كل ملفات المحاضرة', onclick: () => openLectureFiles(s.id, l.id, after) }, fs.length > 1 ? h('span', { class: 'num', dir: 'ltr' }, `+${fs.length - 1}`) : icon('plus', 10)));
}

// إضافة ملف (أو تبديل ملف): من الهاتف (بينرفع على درايفك وبينحط رابطه لحاله) أو رابط جاهز
function openAddFile(sid, lid, { replace = null, suggest = null } = {}) {
  const l = subjectById(sid)?.lectures.find((x) => x.id === lid);
  if (!l) return;
  const s = subjectById(sid);
  if (navigator.onLine) prepareDrive().catch(() => {});
  let name = replace?.name || suggest || (lectureFiles(l).length ? '' : DOCTOR_FILE);
  openSheet(replace ? 'بدّل الملف' : 'أضف ملف', (body, close) => {
    const nameInp = h('input', { type: 'text', value: name, placeholder: 'اسم الملف — متل: تفريغ المحاضرة مع الشرائح', oninput: (e) => { name = e.target.value; } });
    const inp = h('input', { type: 'url', dir: 'ltr', value: '', placeholder: 'https://drive.google.com/…' });
    const savePdf = (url) => {
      const nm = (name || '').trim() || (lectureFiles(l).length ? 'ملف' : DOCTOR_FILE);
      if (replace) setFiles(sid, lid, (fs) => fs.map((x) => (x.id === replace.id ? { ...x, url, name: nm } : x)));
      else setFiles(sid, lid, (fs) => [...fs, { id: uid('lf'), name: nm, url }]);
    };
    let busy = null; // نسبة الرفع
    const fileInp = h('input', { type: 'file', accept: 'application/pdf,.pdf', style: { display: 'none' }, onchange: async () => {
      const f = fileInp.files?.[0];
      fileInp.value = '';
      if (!f) return;
      if (!/pdf$/i.test(f.type || f.name)) { toast('اختار ملف PDF.', { kind: 'warn' }); return; }
      busy = 0; draw();
      try {
        const driveName = `${s?.name || 'مادة'} — ${l.title} — ${(name || '').trim() || 'ملف'}.pdf`;
        const url = await uploadPdfToDrive(f, driveName, (p) => { busy = p; draw(); });
        savePdf(url);
        haptic('success'); close();
        toast('انرفع الملف على درايفك وانحط رابطه — رفقاتك بيفتحوه من المشاركة');
      } catch (err) {
        console.warn(err);
        busy = null; draw();
        const why = { 'too-big': 'الملف أكبر من 5 ميغا — ارفعه على درايف وحط رابطه تحت', offline: 'ما في نت', expired: 'انتهى الإذن، جرّب كمان مرة', popup_closed: 'انسكّرت نافذة جوجل', access_denied: 'انلغى تسجيل الدخول' }[err?.message] || 'جرّب بعد شوي';
        toast(`ما انرفع الملف (${why}).`, { kind: 'warn', duration: 5000 });
      }
    } });
    function pickFromPhone() {
      if (!navigator.onLine) { toast('بدها نت لترفع الملف.', { kind: 'warn' }); return; }
      // أول مرة: منفتح حساب جوجل، وبعدها بتضغط مرة تانية لتختار الملف (المتصفح ما بيفتح نافذتين ورا بعض)
      if (!driveHasToken()) {
        driveSignIn().then(() => { try { fileInp.click(); } catch { /* */ } toast('تمام — اختار الملف'); draw(); })
          .catch(() => toast('لازم تختار حساب جوجل لنرفع الملف على درايفك.', { kind: 'warn' }));
        return;
      }
      fileInp.click();
    }
    function draw() {
      fill(body, [
        fileInp,
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'اسم الملف'), nameInp),
        h('div', { class: 'chips', style: { margin: '-4px 0 12px' } }, FILE_NAMES.map((nm) => h('button', { type: 'button', class: 'chip small', 'aria-pressed': String((name || '').trim() === nm), onclick: () => { name = nm; nameInp.value = nm; draw(); } }, nm))),
        busy != null
          ? h('div', { class: 'pdf-up' }, h('div', { class: 'pdf-up-t' }, icon('cloud-arrow-up', 14), `عم نرفع الملف على درايفك… ${Math.round(busy * 100)}%`), bar(busy, { cls: 'good' }))
          : h('button', { type: 'button', class: 'pdf-pick', onclick: pickFromPhone },
            h('span', { class: 'pp-ic' }, icon('mobile-screen', 18)),
            h('span', null, h('b', null, 'اختار الملف من هاتفك'), h('small', null, driveHasToken() ? 'بينرفع على درايفك (مجلّد ملفات المحاضرات) وبينحط رابطه لحاله' : 'بينرفع على درايفك — أول مرة بتختار حساب جوجل')),
            icon('chevL', 13)),
        h('div', { class: 'sheet-section' }, 'أو عندك رابط جاهز'),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'الرابط'), inp),
        h('div', { class: 'two' },
          h('button', { type: 'button', class: 'btn', onclick: () => {
            const v = inp.value.trim();
            if (!/^https?:\/\//i.test(v)) { toast('حط رابط بيبلّش بـ https://', { kind: 'warn' }); return; }
            savePdf(v);
            close(); toast('انحفظ الملف');
          } }, icon('check', 15), 'احفظ الرابط'),
          h('button', { type: 'button', class: 'btn secondary', onclick: () => close() }, 'إلغاء')),
      ]);
    }
    draw();
  });
}

export function openExam(id) {
  const today = logicalToday();
  openSheet(null, (body, close) => {
    function render() {
      const raw = (store.state.exams || []).find((x) => x.id === id);
      if (!raw) { close(); return; }
      const e = examView(raw);
      const s = e.subject;
      const c = tintHex(e.subjectColor || 'sky');
      const n = daysBetween(today, e.date);
      const notReady = e.lectureList.filter((l) => (l.mastery || 0) < 75);
      // اللي إلها مهمة بأيامك (لسّا ما انعملت) انوزّعت — ما منعيد نوزّعها
      const planned = plannedUnits();
      const unplanned = notReady.filter((l) => !planned.has(l.id));
      const perDay = n > 1 ? Math.ceil(notReady.length / (n - 1)) : notReady.length;
      const q = QTYPES[e.qtype];
      const d = parseISO(e.date);
      fill(body, [
        h('div', { class: `xm-cover${s?.image ? ' img' : ''}`, style: { '--c': c } },
          s?.image ? h('img', { src: s.image, alt: '' }) : h('span', { class: 'xm-cic' }, icon(s?.icon || 'grad', 46)),
          h('button', { type: 'button', class: 'xm-btn x', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 15)),
          h('button', { type: 'button', class: 'xm-btn sh', 'aria-label': 'شارك', onclick: () => { close(); setTimeout(() => openShareExams([id]), 260); } }, icon('share-nodes', 14)),
          h('div', { class: 'xm-cap' }, h('span', { class: 'pill tint', style: { '--tint': '#cfe6ff' } }, e.kindLabel), h('b', null, e.subjectName),
            h('small', null, `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${e.time ? ` · ${time12(e.time)}` : ''}`))),
        h('div', { class: 'xm-tiles' },
          h('div', null, icon(q?.ic || 'circle-question', 13), h('b', null, q?.name || 'الأسئلة'), h('small', null, e.qcount ? `${e.qcount} سؤال` : 'مش محدد')),
          h('div', null, icon('clock', 13), h('b', null, e.duration ? `${e.duration} د` : '—'), h('small', null, 'المدة')),
          h('div', null, icon('location-dot', 13), h('b', null, e.place || '—'), h('small', null, 'المكان')),
          h('div', null, icon('hourglass-half', 13), h('b', null, n < 0 ? 'مضى' : n === 0 ? 'اليوم' : n === 1 ? 'بكرة' : daysText(n)), h('small', null, n > 1 ? 'باقي' : ''))),
        n >= 0 && e.lectures ? h('div', { class: 'xm-ready' },
          ring(e.ready, 56, { stroke: 5, color: e.ready >= 0.75 ? 'var(--good)' : e.ready >= 0.5 ? '#f0b766' : 'var(--bad)', label: `${Math.round(e.ready * 100)}%` }),
          h('div', null, h('b', null, 'جاهزيتك'), h('small', null, notReady.length ? `باقي ${lecWord(notReady.length)}${n > 1 ? ` — إذا درست ${perDay} باليوم بتخلص قبلها بيوم` : ''}` : 'كل المحاضرات مراجَعة — الله يوفقك'))) : null,
        n > 0 && unplanned.length ? h('button', { type: 'button', class: 'btn block', style: { margin: '10px 0 0' }, onclick: () => { planExam(raw, unplanned, today); close(); } }, icon('wand', 15), unplanned.length < notReady.length ? `وزّع الباقي (${lecWord(unplanned.length)})` : 'وزّع الباقي على الأيام') : null,
        n > 0 && notReady.length && !unplanned.length ? h('p', { class: 'xm-planned' }, icon('circle-check', 13), 'المحاضرات الباقية كلها موزّعة على أيامك كمهام') : null,
        h('div', { class: 'xm-sec' }, icon('layer-group', 12), `المحاضرات الداخلة`, h('em', { class: 'num' }, String(e.lectures))),
        e.lectureList.length ? h('div', { class: 'xl-list' }, e.lectureList.map((l, i) => {
          const m = l.mastery || 0;
          const idx = (s?.lectures || []).findIndex((x) => x.id === l.id);
          return h('div', { class: 'xl-row' },
            thumb(l, idx >= 0 ? idx : i, c, s),
            h('div', { class: 'xl-in' }, h('b', null, l.title), h('small', null, masteryLabel(m))),
            h('span', { class: 'xl-dots' }, [50, 75, 100].map((v) => h('i', { class: m >= v ? 'on' : '' }))),
            filesBtn(s, l, render));
        })) : h('p', { class: 'muted', style: { margin: '4px 2px' } }, 'ما حددت محاضرات — اضغط عدّل.'),
        e.notes ? h('div', { class: 'xm-note' },
          h('div', { class: 'xm-note-t' }, icon('note-sticky', 12), 'ملاحظات',
            h('button', { type: 'button', class: 'xm-note-ed', onclick: () => { close(); setTimeout(() => openExamEdit(id), 260); } }, icon('pen', 10), 'عدّل')),
          h('p', null, e.notes)) : null,
        e.date < today || e.grade != null ? h('div', { class: 'two', style: { marginTop: '12px' } },
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'العلامة'), h('input', { type: 'number', value: e.grade ?? '', onchange: (ev) => store.update((st) => { st.exams.find((x) => x.id === id).grade = ev.target.value === '' ? null : Number(ev.target.value); }) })),
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'من'), h('input', { type: 'number', value: e.outOf ?? 100, onchange: (ev) => store.update((st) => { st.exams.find((x) => x.id === id).outOf = Number(ev.target.value) || 100; }) }))) : null,
        h('div', { class: 'xm-acts' },
          h('button', { type: 'button', class: 'btn secondary', onclick: () => { close(); setTimeout(() => openExamEdit(id), 260); } }, icon('pen', 13), 'عدّل'),
          h('button', { type: 'button', class: 'btn secondary', onclick: () => { close(); setTimeout(() => openShareExams([id]), 260); } }, icon('share-nodes', 13), 'شارك هي بس'),
          h('button', { type: 'button', class: 'btn danger icon-only', 'aria-label': 'حذف', onclick: async () => { if (await confirmSheet('حذف', 'حذف هالمذاكرة؟', 'احذف')) { store.update((st) => { st.exams = st.exams.filter((x) => x.id !== id); }); close(); } } }, icon('trash', 14))),
      ]);
    }
    render();
  }, { cls: 'xm-sheet' });
}

// توزيع المحاضرات الباقية على الأيام قبل الامتحان (آخر يوم للمراجعة العامة)
export function planExam(e, lects, today) {
  const n = daysBetween(today, e.date);
  const days = Math.max(1, n - 1);
  const per = Math.ceil(lects.length / days);
  let i = 0;
  const s = subjectById(e.subjectId);
  for (let d = 0; d < days && i < lects.length; d++) {
    const date = addDays(today, d);
    for (let k = 0; k < per && i < lects.length; k++, i++) {
      const l = lects[i];
      addTask({ title: `${s?.name}: ${l.title}`, date, tag: 'study', link: { kind: 'lecture', itemId: e.subjectId, unitId: l.id, image: l.image || s?.image || null }, period: null });
    }
  }
  const reviewTitle = `مراجعة عامة: ${s?.name} (${EXAM_KINDS[e.kind] || 'امتحان'})`;
  const reviewDay = addDays(e.date, -1);
  if (n > 1 && !store.state.tasks.some((t) => t.title === reviewTitle && t.date === reviewDay)) addTask({ title: reviewTitle, date: reviewDay, tag: 'study', priority: 1 });
  toast(`انوزّعت ${lecWord(lects.length)} على ${daysText(days)}`);
}

/* ---------- نافذة الإضافة والتعديل ---------- */
export function openExamEdit(id, preset = {}) {
  const ex = id ? store.state.exams.find((x) => x.id === id) : null;
  if (!store.state.subjects.length) { toast('أضف مادة أول.', { kind: 'warn' }); openSubjectEdit(null); return; }
  const today = logicalToday();
  const d = ex ? { outOf: 100, ...JSON.parse(JSON.stringify(ex)) } : { kind: 'quiz', subjectId: preset.subjectId || store.state.subjects.find((x) => !x.archived)?.id || null, date: addDays(today, 7), time: null, place: '', lectureIds: [], notes: '', qtype: null, qcount: null, duration: null, outOf: 100 };
  openSheet(null, (body, close) => {
    // الرقم: بالأزرار للسرعة، أو بتضغط عليه وبتكتب أي رقم (متل العلامة من 25)
    function step(label, key, stepN, min, max, suffix = '') {
      const v = d[key];
      const inp = h('input', { type: 'number', inputmode: 'numeric', class: 'xf-v num', value: v ?? '', placeholder: '—', 'aria-label': label,
        onfocus: (e) => e.target.select(),
        onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
        onchange: (e) => { const n = parseInt(e.target.value, 10); d[key] = Number.isFinite(n) && n > 0 ? Math.max(min, Math.min(max, n)) : null; render(); } });
      return h('div', { class: 'xf-step' }, h('small', null, label),
        h('span', null,
          h('button', { type: 'button', 'aria-label': 'أقل', onclick: () => { d[key] = Math.max(min, (v || 0) - stepN) || null; render(); } }, icon('minus', 10)),
          h('label', { class: 'xf-vw' }, inp, suffix && v ? h('i', null, suffix.trim()) : null),
          h('button', { type: 'button', 'aria-label': 'أكتر', onclick: () => { d[key] = Math.min(max, (v || 0) + stepN); render(); } }, icon('plus', 10))));
    }
    function render() {
      const s = subjectById(d.subjectId);
      const c = tintHex(s?.color || 'sky');
      const n = daysBetween(today, d.date);
      fill(body, [
        h('div', { class: 'am-title' },
          h('h3', null, icon(ex ? 'pen' : 'plus', 14), ex ? 'تعديل المذاكرة' : 'مذاكرة جديدة',
            h('button', { type: 'button', class: 'am-x', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 16))),
          h('small', null, `${WEEKDAYS[parseISO(d.date).getDay()]} ${shortDate(d.date)} · ${n < 0 ? 'مضى' : inDaysText(n)}`)),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label' }, 'المادة'),
          h('div', { class: 'it-row' }, store.state.subjects.filter((x) => !x.archived).map((x) => {
            const xc = tintHex(x.color || 'sky');
            return h('button', { type: 'button', class: `it-card${d.subjectId === x.id ? ' on' : ''}`, style: { '--c': xc }, onclick: () => { if (d.subjectId !== x.id) { d.subjectId = x.id; d.lectureIds = []; haptic('select'); render(); } } },
              h('span', { class: 'it-im xf-im', style: { '--c': xc } }, x.image ? h('img', { src: x.image, alt: '', loading: 'lazy' }) : icon(x.icon || 'grad', 26)),
              h('b', null, x.name), h('small', null, (x.lectures || []).length ? ((x.lectures || []).length === 1 ? 'محاضرة وحدة' : lecWord(x.lectures.length)) : 'بلا محاضرات'));
          }))),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label' }, 'النوع'),
          h('div', { class: 'xf-tiles k5' }, KIND_TILES.map(([k, l, ic]) => h('button', { type: 'button', class: d.kind === k ? 'on' : '', onclick: () => { d.kind = k; haptic('select'); render(); } }, h('i', null, icon(ic, 14)), l)))),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label' }, 'متى ووين'),
          h('div', { class: 'xf-when' },
            h('button', { type: 'button', class: 'on', onclick: () => openDatePicker({ value: d.date, today, title: 'تاريخ المذاكرة', onPick: (v) => { if (v) { d.date = v; render(); } } }) }, icon('calendar', 13), h('b', null, `${WEEKDAYS[parseISO(d.date).getDay()]} ${parseISO(d.date).getDate()}`)),
            h('button', { type: 'button', class: d.time ? 'on' : '', onclick: () => openTimePicker({ value: d.time, onPick: (v) => { d.time = v || null; render(); } }) }, icon('clock', 13), h('b', null, d.time ? time12(d.time) : 'الساعة')),
            h('label', { class: d.place ? 'on' : '' }, icon('location-dot', 13), h('input', { type: 'text', value: d.place || '', placeholder: 'القاعة', oninput: (ev) => { d.place = ev.target.value; } })))),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label' }, 'نظام الأسئلة'),
          h('div', { class: 'xf-tiles k3' }, Object.entries(QTYPES).map(([k, q]) => h('button', { type: 'button', class: d.qtype === k ? 'on' : '', onclick: () => { d.qtype = d.qtype === k ? null : k; haptic('select'); render(); } }, h('i', null, icon(q.ic, 14)), q.name))),
          h('div', { class: 'xf-steps' }, step('عدد الأسئلة', 'qcount', 5, 0, 300), step('المدة', 'duration', 15, 0, 300, ' د'), step('العلامة من', 'outOf', 5, 1, 1000))),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label xf-lh' }, 'المحاضرات الداخلة', h('em', null, `${d.lectureIds.length} من ${(s?.lectures || []).length}`),
          s?.lectures?.length ? h('button', { type: 'button', class: 'link-btn', onclick: () => { d.lectureIds = d.lectureIds.length === s.lectures.length ? [] : s.lectures.map((l) => l.id); render(); } }, d.lectureIds.length === s.lectures.length ? 'ولا وحدة' : 'الكل') : null),
          s?.lectures?.length ? h('div', { class: 'xl-list pick' }, s.lectures.map((l, i) => {
            const on = d.lectureIds.includes(l.id);
            return h('div', { class: `xl-row${on ? ' on' : ''}`, style: { '--c': c } },
              h('button', { type: 'button', class: 'xl-tap', onclick: () => { d.lectureIds = on ? d.lectureIds.filter((x) => x !== l.id) : [...d.lectureIds, l.id]; haptic('select'); render(); } },
                thumb(l, i, c, s), h('div', { class: 'xl-in' }, h('b', null, l.title), h('small', null, `محاضرة ${i + 1}`))),
              (() => { const fs = lectureFiles(l); return h('button', { type: 'button', class: `xl-pdf${fs.length ? '' : ' add'}`, 'aria-label': 'ملفات المحاضرة', onclick: () => openLectureFiles(s.id, l.id, render) }, fs.length ? [icon('file-pdf', 12), fs.length > 1 ? h('small', { class: 'num', dir: 'ltr' }, String(fs.length)) : null] : [icon('plus', 10), h('small', null, 'ملف')]); })(),
              h('span', { class: 'xl-cb' }, on ? icon('check', 11) : null));
          })) : h('p', { class: 'field-hint' }, 'هالمادة ما فيها محاضرات بعد — أضفها من صفحة المادة.')),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label' }, 'ملاحظات'), h('textarea', { rows: 2, placeholder: 'متل: الدكتور قال ركّزوا على الجداول', oninput: (ev) => { d.notes = ev.target.value; } }, d.notes || '')),
        h('div', { class: 'am-sticky' },
          h('button', { type: 'button', class: 'btn', style: { flex: 2 }, onclick: save }, icon('check', 15), ex ? 'احفظ' : `أضف المذاكرة — ${WEEKDAYS[parseISO(d.date).getDay()]} ${parseISO(d.date).getDate()}`),
          h('button', { type: 'button', class: 'btn secondary', style: { flex: 1 }, onclick: () => close() }, 'إلغاء')),
      ]);
    }
    function save() {
      if (!d.subjectId || !d.date) { toast('اختار المادة والتاريخ.', { kind: 'warn' }); return; }
      d.place = (d.place || '').trim();
      store.update((st) => { if (ex) { const i = st.exams.findIndex((x) => x.id === id); st.exams[i] = { ...st.exams[i], ...d }; } else st.exams.push({ id: uid('ex'), ...d, createdAt: Date.now() }); });
      haptic('success'); close(); toast(ex ? 'انحفظت' : `انضافت ${EXAM_KINDS[d.kind]} ${shortDate(d.date)}`);
    }
    render();
  }, { cls: 'task-form' });
}

/* ---------- المشاركة ---------- */
const TITLE_KEY = 'manz:shareTitle';
// صورة مصغّرة (مشان الرابط ما يطول)
function shrink(src, size, q = 0.7) {
  return new Promise((res) => {
    if (!src) { res(null); return; }
    const img = new Image();
    img.onload = () => {
      try {
        const k = Math.min(1, size / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        res(cv.toDataURL('image/jpeg', q));
      } catch { res(null); }
    };
    img.onerror = () => res(null);
    img.crossOrigin = 'anonymous';
    img.src = src;
  });
}
const examsOf = (ids) => ids.map((id) => store.state.exams.find((x) => x.id === id)).filter(Boolean).map(examView).sort((a, b) => a.date.localeCompare(b.date));
// البيانات اللي بتنشارك: مواعيد ومحاضرات وروابط — بلا أي تقدّم.
// pic: كيف بتنحط الصورة (افتراضياً صورة مصغّرة جوّا البيانات، وبالرابط رقم ملفها على درايف)
async function payload(ids, title, { subImg = 0, lecImg = 0, pic = null } = {}) {
  const img = pic || ((src, size) => shrink(src, size));
  const x = [];
  for (const e of examsOf(ids)) {
    const s = e.subject;
    const lecs = [];
    for (const l of e.lectureList) {
      const idx = (s?.lectures || []).findIndex((y) => y.id === l.id);
      // [العنوان، رابط الملف الأساسي، الصورة، الرقم، (كل الملفات بأسمائها إذا أكتر من ملف)]
      const fs = sharedFiles(l);
      const row = [l.title, fs[0]?.url || '', lecImg && l.image ? (await img(l.image, lecImg)) || 0 : 0, idx + 1];
      if (fs.length > 1 || (fs[0] && fs[0].name !== DOCTOR_FILE)) row.push(fs.map((f) => [f.name, f.url]));
      lecs.push(row);
    }
    const o = { s: e.subjectName, c: tintHex(e.subjectColor || 'sky'), ic: s?.icon || 'grad', i: subImg && s?.image ? await img(s.image, subImg) : null, k: e.kindLabel, d: e.date, h: e.time, p: e.place, q: e.qtype, n: e.qcount, m: e.duration, o: e.outOf, no: e.notes, l: lecs };
    // الحقول الفاضية ما منبعتها — كل حرف بيطوّل الرابط
    for (const k of Object.keys(o)) if (o[k] == null || o[k] === '' || o[k] === 0) delete o[k];
    x.push(o);
  }
  return { v: 1, t: title, u: logicalToday(), x };
}
const b64url = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
async function encode(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === 'function') {
    const buf = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
    return `z${b64url(new Uint8Array(buf))}`;
  }
  return `j${b64url(raw)}`;
}
const shareBase = () => new URL('share.html', location.href.split('#')[0]).href;

// الصور ما بتنحط جوّا الرابط نفسه: بتطوّله لآلاف الأحرف، وواتساب وتلغرام بيقصّوه فما بينفتح.
// بدالها بتنرفع على درايفك، والرابط بيحمل رقم كل صورة بس (g:رقم).
export const LINK_SAFE = 3500;
const SUB_PX = 240, LEC_PX = 160;
const picKey = (src, size) => `${size}|${src}`;
// كل الصور اللي بتلزم لهالمذاكرات
export function linkPics(ids) {
  const want = new Map();
  for (const e of examsOf(ids)) {
    if (e.subject?.image) want.set(picKey(e.subject.image, SUB_PX), { src: e.subject.image, size: SUB_PX, name: `${e.subjectName}.jpg` });
    for (const l of e.lectureList) if (l.image) want.set(picKey(l.image, LEC_PX), { src: l.image, size: LEC_PX, name: `${e.subjectName} — ${l.title}.jpg` });
  }
  return want;
}
async function digest(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}
// برفع الصور الناقصة على درايف (اللي انرفعت قبل بتنعاد بلا رفع). بترجّع: مفتاح الصورة ← رقم ملفها
export async function uploadLinkPics(ids, onProgress) {
  const items = [...linkPics(ids).entries()];
  const cache = { ...(store.state.shareImgs || {}) };
  const found = new Map();
  let done = 0, failed = 0;
  onProgress?.(0, items.length);
  await pool(items, 4, async ([k, w]) => {
    const hk = await digest(k);
    let id = cache[hk];
    if (id && !(await driveFileAlive(id))) id = null;
    if (!id) {
      try {
        const data = await shrink(w.src, w.size, 0.82);
        if (data) { id = await uploadPublicImage(await (await fetch(data)).blob(), w.name); cache[hk] = id; }
      } catch (e) { if (e?.message === 'expired') throw e; failed += 1; }
    }
    if (id) found.set(k, id);
    onProgress?.(++done, items.length);
  });
  store.update((s) => { s.shareImgs = cache; }, { silent: true });
  return { found, failed };
}
export async function shareUrl(ids, title, found = null) {
  const opts = found ? { subImg: SUB_PX, lecImg: LEC_PX, pic: (src, size) => (found.has(picKey(src, size)) ? `g:${found.get(picKey(src, size))}` : 0) } : {};
  return `${shareBase()}#${await encode(await payload(ids, title, opts))}`;
}
// تقصير الرابط: is.gd، وإذا ما زبط da.gd (الاتنين بيوصلوا للرابط الكامل). إذا ما زبطوا: null
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
export async function shortenUrl(url) {
  try {
    const r = await withTimeout(fetch(`https://is.gd/create.php?format=json&url=${encodeURIComponent(url)}`), 8000);
    const j = await r.json();
    if (/^https:\/\/is\.gd\/[\w-]+$/.test(j?.shorturl || '')) return j.shorturl;
  } catch { /* منجرّب التانية */ }
  try {
    const r = await withTimeout(fetch(`https://da.gd/s?url=${encodeURIComponent(url)}`), 8000);
    const t = (await r.text()).trim();
    if (r.ok && /^https:\/\/da\.gd\/[\w-]+$/.test(t)) return t;
  } catch { /* */ }
  return null;
}
const examsWord = (n) => countText(n, ['مذاكرة وحدة', 'مذاكرتين', 'مذاكرات', 'مذاكرة']);
// بيبعت الرابط (بضغطة «أرسل» بنافذة «الرابط جاهز»)
async function sendUrl(url, title, n) {
  const text = `${title} — ${n === 1 ? 'مذاكرة' : examsWord(n)}`;
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return; } catch (err) {
      if (err?.name === 'AbortError') return;
      if (err?.name === 'NotAllowedError') throw err;
    }
  }
  await copyUrl(url);
}
async function copyUrl(url) {
  try { await navigator.clipboard.writeText(url); toast('انسخ الرابط — الصقه لرفقاتك'); } catch { window.open(url, '_blank', 'noopener'); }
}
async function shareFile(ids, title) {
  const data = await payload(ids, title, { subImg: 240, lecImg: 120 });
  const tpl = await (await fetch('share.html')).text();
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const html = tpl.replace('</head>', `<script>window.SHARE_DATA=${json};</script></head>`);
  const name = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'مذاكرات'}.html`;
  const file = new File([html], name, { type: 'text/html' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title }); return; } catch (err) { if (err?.name === 'AbortError') return; } }
  download(file, name);
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('انحفظ الملف — بعته من التنزيلات');
}

// صورة بنفس البطاقات (للستوري والمجموعات)
async function shareImage(ids, title) {
  const blob = await examsImage(ids, title);
  const file = new File([blob], 'mudhakarat.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title }); return; } catch (err) { if (err?.name === 'AbortError') return; } }
  download(file, 'مذاكرات.png');
}
export async function examsImage(ids, title) {
  const data = await payload(ids, title, { subImg: 160, lecImg: 0 });
  try { await document.fonts?.ready; } catch { /* */ }
  const W = 1080, P = 56, CH = 230, G = 26;
  const H = P * 2 + 190 + data.x.length * (CH + G);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const F = (w, s) => `${w} ${s}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
  const rr = (x, y, w, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0f1420'); bg.addColorStop(1, '#0b0b0f');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W, 0, 10, W, 0, 700); glow.addColorStop(0, 'rgba(76,184,212,.22)'); glow.addColorStop(1, 'rgba(76,184,212,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.direction = 'rtl'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#e6e6ec'; g.font = F(700, 58); g.fillText(title, W - P, P + 70);
  g.fillStyle = '#8a8a99'; g.font = F(500, 30); g.fillText(`${data.x.length === 1 ? 'مذاكرة وحدة' : `${data.x.length} مذاكرات`} · ${shortDate(data.u)}`, W - P, P + 122);
  let y = P + 190;
  const imgs = await Promise.all(data.x.map((e) => new Promise((res) => { if (!e.i) { res(null); return; } const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = e.i; })));
  data.x.forEach((e, i) => {
    rr(P, y, W - P * 2, CH, 34); g.fillStyle = '#14141b'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 2; g.stroke();
    g.save(); rr(P, y, W - P * 2, CH, 34); g.clip(); g.fillStyle = e.c; g.fillRect(W - P - 10, y, 10, CH); g.restore();
    // التاريخ
    const dx = W - P - 40 - 150, dt = parseISO(e.d);
    rr(dx, y + 30, 150, CH - 60, 26); g.fillStyle = `${e.c}26`; g.fill();
    g.textAlign = 'center'; g.fillStyle = e.c; g.font = F(700, 66); g.fillText(String(dt.getDate()), dx + 75, y + 112);
    g.fillStyle = '#c4c4ce'; g.font = F(500, 26); g.fillText(MONTHS[dt.getMonth()], dx + 75, y + 150);
    g.fillStyle = '#8a8a99'; g.font = F(500, 24); g.fillText(WEEKDAYS[dt.getDay()], dx + 75, y + 182);
    // المعلومات
    g.textAlign = 'right';
    const tx = dx - 30;
    g.fillStyle = '#e6e6ec'; g.font = F(700, 40); g.fillText(e.s, tx, y + 78);
    g.fillStyle = e.c; g.font = F(600, 28); g.fillText(e.k, tx, y + 124);
    g.fillStyle = '#a0a0ae'; g.font = F(500, 27);
    const line = [e.h ? time12(e.h) : null, e.p || null, e.l.length ? lecWord(e.l.length) : null].filter(Boolean).join('  ·  ');
    g.fillText(line, tx, y + 168);
    const q = QTYPES[e.q];
    if (q || e.m) { g.fillStyle = '#8a8a99'; g.font = F(500, 25); g.fillText([q ? `${q.name}${e.n ? ` ${countText(e.n, ['سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال'])}` : ''}` : null, e.m ? `${e.m} دقيقة` : null].filter(Boolean).join('  ·  '), tx, y + 204); }
    // صورة المادة
    const ix = P + 34, iy = y + 45, isz = CH - 90;
    g.save(); rr(ix, iy, isz, isz, 28); g.clip();
    if (imgs[i]) { const im = imgs[i]; const k = Math.max(isz / im.width, isz / im.height); g.drawImage(im, ix + (isz - im.width * k) / 2, iy + (isz - im.height * k) / 2, im.width * k, im.height * k); } else { const gg = g.createLinearGradient(ix, iy, ix + isz, iy + isz); gg.addColorStop(0, e.c); gg.addColorStop(1, '#1b1b24'); g.fillStyle = gg; g.fillRect(ix, iy, isz, isz); }
    g.restore();
    y += CH + G;
  });
  // التذييل: النبتة بدائرتها الخضرا + «انعملت بـ«تطبيقي»» والاسم بلونه وعريض
  {
    const y = H - P / 2 - 6;
    const p1 = 'انعملت بـ', p2 = '«تطبيقي»';
    g.font = F(500, 26); const w1 = g.measureText(p1).width;
    g.font = F(700, 28); const w2 = g.measureText(p2).width;
    const r = 20, gap = 12;
    const total = r * 2 + gap + w1 + w2;
    const right = W / 2 + total / 2;
    g.beginPath(); g.arc(right - r, y - 9, r, 0, Math.PI * 2); g.fillStyle = 'rgba(53,183,145,0.2)'; g.fill();
    g.textAlign = 'center'; g.fillStyle = '#6fe0b5'; g.font = '900 18px "Font Awesome 6 Free"'; g.fillText('', right - r, y - 2);
    g.textAlign = 'right';
    g.fillStyle = '#8a8a99'; g.font = F(500, 26); g.fillText(p1, right - r * 2 - gap, y);
    g.fillStyle = '#7fdcb8'; g.font = F(700, 28); g.fillText(p2, right - r * 2 - gap - w1, y);
  }
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}

export function openShareExams(preIds = null) {
  const today = logicalToday();
  const upcoming = examsBetween(today, '9999-12-31');
  const all = [...upcoming];
  for (const id of preIds || []) if (!all.some((e) => e.id === id)) { const raw = store.state.exams.find((x) => x.id === id); if (raw) all.push(examView(raw)); }
  if (!all.length) { toast('ما في مذاكرات جاية لتشاركها.', { kind: 'warn' }); return; }
  const sel = new Set(preIds || upcoming.map((e) => e.id));
  let how = 'link';
  let title = (() => { try { return localStorage.getItem(TITLE_KEY) || 'المذاكرات الجاية'; } catch { return 'المذاكرات الجاية'; } })();
  let busy = false;
  let withPics = true;
  let progress = null;   // {done, total} وقت رفع الصور
  let ready = null;      // {url, n, t}: الرابط جاهز وبدّه ضغطة جديدة ليتبعت
  const selIds = () => all.filter((e) => sel.has(e.id)).map((e) => e.id);
  // منحضّر عميل جوجل من هلّق، حتى نافذة تسجيل الدخول تنفتح جوّا ضغطة «أرسل»
  if (linkPics(all.map((e) => e.id)).size && navigator.onLine) prepareDrive().catch(() => {});
  openSheet(null, (body, close) => {
    function picsRow() {
      if (how !== 'link') return null;
      const n = linkPics(selIds()).size;
      if (!n) return null;
      return h('div', { class: 'f-row' }, toggleRow({
        ic: 'image', title: `مع صور المواد والمحاضرات (${countText(n, ['صورة وحدة', 'صورتين', 'صور', 'صورة'])})`,
        sub: driveHasToken()
          ? 'الصور بتنحفظ بدرايفك بمجلّد «صور المشاركة»، وبيشوفها بس اللي معه الرابط.'
          : 'بتنحفظ بدرايفك (بتختار حساب جوجل أول مرة)، وبيشوفها بس اللي معه الرابط.',
        checked: withPics, onChange: (v) => { withPics = v; },
      }));
    }
    function render() {
      if (ready) {
        const sub = [examsWord(ready.n), ready.pics ? 'مع صور المواد والمحاضرات' : null].filter(Boolean).join(' · ');
        fill(body, [
          h('div', { class: 'am-title' },
            h('h3', null, icon('circle-check', 14), 'الرابط جاهز', h('button', { type: 'button', class: 'am-x', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 16))),
            h('small', null, sub)),
          ready.failed ? h('p', { class: 'hint' }, `${countText(ready.failed, ['صورة وحدة', 'صورتين', 'صور', 'صورة'])} ما انرفعت — بتطلع مكانها أيقونة المادة`) : null,
          h('div', { class: `sh-short${ready.short ? '' : ' long'}` },
            h('small', null, icon('link', 11), ready.short ? 'الرابط المختصر' : 'الرابط'),
            ready.short
              ? h('b', { dir: 'ltr' }, ready.url.replace(/^https?:\/\//, ''), h('em', null, '← بيفتح الجدول كامل'))
              : h('p', null, 'ما قدرنا نقصّره هلّق (النت أو خدمة التقصير) — رح يتبعت الرابط الطويل، وبيشتغل عادي.')),
          h('div', { class: 'am-sticky' },
            h('button', { type: 'button', class: 'btn secondary', style: { flex: 1 }, onclick: () => copyUrl(ready.url).then(() => close()) }, icon('copy', 15), 'انسخ'),
            h('button', { type: 'button', class: 'btn', style: { flex: 2 }, onclick: () => sendUrl(ready.url, ready.t, ready.n).then(() => close()).catch(() => copyUrl(ready.url).then(() => close())) }, icon('paper-plane', 15), 'أرسل')),
        ]);
        return;
      }
      const label = progress ? (progress.shorten ? 'عم نقصّر الرابط…' : progress.total ? `عم نرفع الصور ${progress.done} من ${progress.total}…` : 'عم نجهّزها…') : busy ? 'عم نجهّزها…' : 'أرسل';
      fill(body, [
        h('div', { class: 'am-title' },
          h('h3', null, icon('share-nodes', 14), 'شارك المذاكرات', h('button', { type: 'button', class: 'am-x', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 16))),
          h('small', null, 'رفقاتك بيشوفوا المواعيد والمحاضرات وروابط الـPDF — مش جاهزيتك ولا تقدّمك')),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label' }, 'شو بدك تشارك؟'),
          h('div', { class: 'chips' }, all.map((e) => h('button', { type: 'button', class: 'chip small', 'aria-pressed': String(sel.has(e.id)), onclick: () => { if (sel.has(e.id)) sel.delete(e.id); else sel.add(e.id); render(); } },
            sel.has(e.id) ? icon('check', 11) : null, `${e.subjectName} ${parseISO(e.date).getDate()}`)))),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label' }, 'العنوان اللي بيطلع فوق'),
          h('input', { type: 'text', value: title, oninput: (ev) => { title = ev.target.value; } })),
        h('div', { class: 'f-row' }, h('label', { class: 'f-label' }, 'كيف؟'),
          h('div', { class: 'sh-opts' }, [
            ['link', 'link', '#4cb8d4', 'رابط تفاعلي', 'بيفتح بأي متصفح — بيضغطوا على المذاكرة فبتطلع محاضراتها بصورها وروابط الـPDF'],
            ['image', 'image', '#e06a9e', 'صورة', 'للستوري والمجموعات — المذاكرات بنفس البطاقات'],
            ['file', 'file-code', '#e8c46a', 'ملف', 'نفس الصفحة التفاعلية مع صور المواد والمحاضرات — بيفتح بدون نت'],
          ].map(([k, ic, c, t, s]) => h('button', { type: 'button', class: `sh-o${how === k ? ' on' : ''}`, style: { '--c': c }, onclick: () => { how = k; render(); } },
            h('span', { class: 'sh-ic' }, icon(ic, 15)), h('span', null, h('b', null, t), h('small', null, s)), how === k ? icon('circle-check', 16) : null)))),
        picsRow(),
        h('div', { class: 'am-sticky' },
          h('button', { type: 'button', class: 'btn', style: { flex: 1 }, disabled: busy || !sel.size ? true : null, onclick: send }, icon('paper-plane', 15), label)),
      ]);
    }
    async function sendLink(ids, t) {
      let found = null, failed = 0;
      if (withPics && linkPics(ids).size) {
        if (!navigator.onLine) { toast('بدها نت لترفع الصور — طفّيت الصور، اضغط «أرسل» لتبعته بلاها.', { kind: 'warn' }); withPics = false; busy = false; render(); return; }
        {
          try {
            await driveSignIn();
            progress = { done: 0, total: 0 }; render();
            ({ found, failed } = await uploadLinkPics(ids, (done, total) => { progress = { done, total }; render(); }));
          } catch (err) {
            // ما زبط درايف: منطفي الصور ومنخلّيه يضغط «أرسل» مرة تانية إذا بدّه يبعته بلاها
            console.warn(err);
            const why = { popup_closed: 'انسكّرت نافذة جوجل', popup_failed_to_open: 'المتصفح منع نافذة جوجل', access_denied: 'انلغى تسجيل الدخول', denied: 'انلغى تسجيل الدخول', offline: 'ما في نت', expired: 'انتهى الإذن، جرّب كمان مرة' }[err?.message] || 'جرّب بعد شوي';
            toast(`ما انرفعت الصور (${why}). اضغط «أرسل» لتبعته بلا صور.`, { kind: 'warn' });
            withPics = false; progress = null; busy = false; render();
            return;
          }
        }
      }
      const long = await shareUrl(ids, t, found);
      // الرابط القصير: is.gd (أو da.gd) — والطويل بيضل احتياط
      progress = { done: 0, total: 0, shorten: true }; render();
      const short = navigator.onLine ? await shortenUrl(long) : null;
      progress = null;
      ready = { url: short || long, short: Boolean(short), t, n: ids.length, failed, pics: Boolean(found?.size) };
      render();
    }
    async function send() {
      if (busy || !sel.size) return;
      const t = (title || '').trim() || 'المذاكرات الجاية';
      try { localStorage.setItem(TITLE_KEY, t); } catch { /* */ }
      busy = true; render();
      const ids = selIds();
      try {
        if (how === 'link') { await sendLink(ids, t); return; }
        if (how === 'file') await shareFile(ids, t);
        else await shareImage(ids, t);
        close();
      } catch (err) { console.warn(err); toast('ما زبطت المشاركة — جرّب طريقة تانية.', { kind: 'warn' }); busy = false; progress = null; render(); }
    }
    render();
  }, { cls: 'task-form' });
}
