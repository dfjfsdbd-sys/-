import { h, fill, icon, toast, openSheet, confirmSheet } from '../ui.js';
import { store, backupPayload, isBackup, listSnapshots, localBackup } from '../store.js';
import { fromLegacy, isLegacyBackup } from '../legacy.js';
import { compareRecords, previewMerge, commitMerge, finishReview, originals } from '../merge.js';
import { driveCfg, pauseForComparison, peekRemote, driveError } from '../drive.js';
import { snapSummary } from './recovery.js';

const groups = { conflict: 'مختلف', missing: 'بالنسخة فقط', local: 'بالجهاز فقط', same: 'متطابق' };
const totals = { fasts: 'أيام قضاء الصيام المتبقية', days: 'أيام مسجّلة', complete: 'أيام التعهّد المكتملة', points: 'النقاط', penalties: 'عقوبات معلّقة', tasks: 'المهام', qada: 'رصيد القضاء مع غير المسجّل' };
const errors = {
  invalid: 'ملف النسخة ناقص أو فيه بيانات غير صالحة.',
  duplicate: 'في معرّف مكرّر. ما رح نخلط السجلّين.',
  parent: 'اختار المهمة المتكررة كمان حتى نربط إنجازاتها.',
  snapshot: 'ما قدرنا نحفظ نسختي الرجوع ونتأكد منهما. توقّف الدمج.',
  changed: 'تغيّرت البيانات أو اليوم. ارجع للمقارنة قبل التأكيد.',
};
const warn = e => toast(errors[e?.message] || 'ما قدرنا نتأكد من الحفظ. راجع بيانات الجهاز قبل المتابعة.', { kind:'warn', duration:6000 });
const note = text => h('p', { class:'hint' }, text);
const btn = (label, fn, cls = 'btn secondary block') => h('button', { type:'button', class:cls, onclick:fn }, label);
const line = (title, detail, fn, glyph='chevL') => h('button', { type:'button', class:'row', onclick:fn },
  h('span', { class:'row-main' }, h('span', { class:'row-title' }, title), h('span', { class:'row-sub' }, detail)), icon(glyph,16));
function download(p, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(p)], { type:'application/json' }));
  const a = h('a', { download:'manzumati-' + name + '.json', href:url });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function reviewActions(close) {
  const review = store.state.mergeReview;
  let busy = false;
  async function finish(undo) {
    if (busy) return;
    const ok = await confirmSheet(undo ? 'رجوع لما قبل الدمج' : 'اعتماد البيانات',
      undo ? 'ستعود البيانات لما قبل الدمج، بما فيها الأيام التي عدّلتها بعده. نحفظ الوضع الحالي في سجلّ الرجوع أولاً.'
        : 'بعد المراجعة ستعود المزامنة حسب إعداداتك، ويمكن أن تُرفع هذه البيانات إلى درايف.', undo ? 'تراجع عن الدمج' : 'اعتماد', { danger:undo });
    if (!ok || busy) return;
    busy = true;
    try {
      await finishReview(undo);
      close();
      toast(undo ? 'رجعت بيانات ما قبل الدمج. الرفع ما زال متوقفًا للمراجعة.' : 'تم الاعتماد', { duration:5500 });
    } catch (e) { warn(e); busy = false; }
  }
  return [
    note('الرفع متوقّف حتى تراجع البيانات. تصفّح أيامك وارجع لهون لما تتأكد.'),
    btn('تصفّح السجلات أولًا', close),
    !review.undo ? btn('تراجع عن الدمج', () => finish(true), 'btn danger block') : null,
    btn('اعتماد واستئناف المزامنة', () => finish(false), 'btn block'),
  ];
}
export function openMergeReview() {
  openSheet('مراجعة البيانات', (body, close) => fill(body, reviewActions(close)), { cls:'merge-sheet' });
}
function openHistory() {
  openSheet('النسخ المحفوظة قبل الدمج', body => {
    async function save(id, which) {
      try { download((await originals(id))[which], id + '-' + which); } catch (e) { warn(e); }
    }
    fill(body, [...store.state.mergeHistory].reverse().map(m =>
      h('div', { class:'merge-entry' }, h('b', null, (m.undo ? 'قبل التراجع · ' : 'قبل الدمج · ') + new Date(m.at).toLocaleString('ar-SY')),
        h('div', { class:'two' }, btn('تنزيل نسخة الجهاز', () => save(m.id,'current')), btn('تنزيل المصدر', () => save(m.id,'source'))))));
  }, { cls:'merge-sheet' });
}
export function mergeRows() {
  return [
    store.state.mergeReview ? line('مراجعة الدمج · الرفع متوقّف', 'الرجوع أو الاعتماد بعد التحقق', openMergeReview, 'shield')
      : line('قارن وادمج نسخة', 'اختَر ما تريد إضافته من دون استبدال كل بياناتك', openMerge, 'code-compare'),
    store.state.mergeHistory?.length ? line('نسختا الرجوع', 'تنزيل الأصلين من سجل الدمج', openHistory, 'download') : null,
  ];
}

export function openMerge() {
  if (driveCfg().busy) { toast('انتظر انتهاء الرفع الحالي أولًا'); return; }
  if (store.state.mergeReview) { openMergeReview(); return; }
  pauseForComparison(true);
  openSheet('مقارنة ودمج نسخة', (body, close, { panel, setTitle }) => {
    const selected = new Set();
    let source, rows, sourceLabel, group, page, busy = false;
    const show = (title, children) => { setTitle(title); fill(body, children); panel.scrollTop = 0; };
    function load(p, label) {
      try {
        if (!isBackup(p) && isLegacyBackup(p)) p = { ...backupPayload(), data:fromLegacy(p) };
        if (!isBackup(p)) throw new Error('invalid');
        rows = compareRecords(store.state, p.data);
        source = p; sourceLabel = label; selected.clear();
        group = Object.keys(groups).find(g => rows.some(r => r.group === g)) || 'missing';
        page = 0; compare();
      } catch (e) { warn(errors[e.message] ? e : new Error('invalid')); }
    }
    async function choose() {
      if (busy) return;
      const input = h('input', { type:'file', hidden:true, accept:'.json,application/json', onchange:async () => {
        const f = input.files[0]; input.value = '';
        if (!f) return;
        try { load(JSON.parse(await f.text()), f.name); } catch { warn(new Error('invalid')); }
      } });
      const snaps = await listSnapshots().catch(() => null);
      const local = localBackup();
      show('مقارنة ودمج نسخة', [
        note('الحالة الحالية تبقى الأساس. نزّل نسخة مستقلة منها، ثم اختَر مصدرًا للمقارنة. لا يتم رفع البيانات أثناء المقارنة.'),
        btn('تنزيل نسخة الجهاز الآن', () => download(backupPayload(),'before-' + Date.now())),
        input, btn('اختيار ملف نسخة', () => input.click(), 'btn block'),
        btn('قراءة نسخة درايف', async () => {
          if (busy) return;
          busy = true;
          try {
            const remote = await peekRemote();
            if (!remote) toast('ما في نسخة على درايف');
            else load({ ...backupPayload(), data:remote.data }, 'درايف');
          } catch (e) { toast(driveError(e), { kind:'warn' }); } finally { busy = false; }
        }),
        local ? btn('نسخة المتصفح الاحتياطية', () => load({ ...backupPayload(), data:local }, 'المتصفح')) : null,
        !snaps ? note('تعذّرت قراءة اللقطات المحلية.') : null,
        snaps?.length ? h('div', { class:'rows sheet-rows' }, snaps.filter(sn => sn?.data).map(sn =>
          line(sn.day, snapSummary(sn.data), () => load({ ...backupPayload(), data:sn.data }, sn.day)))) : null,
        btn('إلغاء', close),
      ]);
    }
    function compare() {
      const filtered = rows.filter(r => r.group === group);
      const size = 15;
      const next = btn('معاينة النتيجة', preview, 'btn block');
      const count = () => { next.textContent = 'معاينة النتيجة · ' + selected.size; next.disabled = !selected.size; };
      count();
      show('مقارنة السجلات', [
        note('المصدر · ' + sourceLabel + ' — ' + snapSummary(source.data)),
        note('نقارن المهام والصلوات والتعهّد والعادات والأذكار والورد والصيام والملاحظات. تبقى المواد والإعدادات وسائر الأقسام كما هي.'),
        h('div', { class:'chips' }, Object.entries(groups).map(([key, title]) => h('button', {
          class:'chip', type:'button', 'aria-pressed':String(group === key), onclick:() => { group = key; page = 0; compare(); },
        }, title + ' · ' + rows.filter(r => r.group === key).length))),
        note('المحدّد فقط يؤخذ من النسخة. اترك المهمة المحذوفة دون تحديد.'),
        ...filtered.slice(page*size,(page+1)*size).map(r => {
          const can = !r.blocked && ['missing','conflict'].includes(group);
          const input = can && h('input', { type:'checkbox', checked:selected.has(r.key), onchange:e => {
            if (e.target.checked) selected.add(r.key); else selected.delete(r.key); count();
          } });
          return h('div', { class:'merge-entry' }, h('label', null, input, h('b', null, r.title, r.day && ' · ' + r.day)),
            h('div', null, 'الجهاز · ' + (r.here ?? 'غير موجود')),
            group !== 'same' ? h('div', null, 'النسخة · ' + (r.there ?? 'غير موجود')) : null,
            r.blocked ? h('small', null, r.blocked) : null,
            group === 'conflict' && r.here === r.there ? h('details', null, h('summary', null, 'فروق التفاصيل'),
              ...Object.keys({ ...r.before, ...r.data }).filter(k => JSON.stringify(r.before?.[k]) !== JSON.stringify(r.data?.[k]))
                .map(k => h('div', null, k, ' · ', JSON.stringify(r.before?.[k])?.slice(0,160), ' ← ', JSON.stringify(r.data?.[k])?.slice(0,160)))) : null);
        }),
        !filtered.length ? note('لا توجد سجلات في هذا القسم.') : null,
        filtered.length > size ? h('div', { class:'two' },
          page ? btn('السابق', () => { page--; compare(); }) : null,
          (page+1)*size < filtered.length ? btn('التالي', () => { page++; compare(); }) : null) : null,
        next, btn('تغيير المصدر', choose), btn('إلغاء', close),
      ]);
    }
    function preview() {
      let plan;
      try { plan = previewMerge(source, selected); } catch (e) { warn(e); return; }
      show('قبل الدمج', [
        note('ستُحفظ نسختان مستقلتان على الجهاز أولاً. التطبيق سيعيد قراءة النتيجة ويوقف الرفع حتى تعتمدها.'),
        h('div', { class:'merge-entry' }, Object.entries(totals).map(([k,label]) =>
          h('div', { class:'merge-total' }, label, h('b', null, plan.before[k] + ' ← ' + plan.after[k])))),
        h('details', null, h('summary', null, 'البنود المختارة · ' + plan.rows.length),
          plan.rows.map(r => h('p', null, r.day, ' ', r.title, ' · ', r.there))),
        btn('حفظ الدمج على الجهاز', async () => {
          if (busy) return;
          busy = true;
          try {
            await commitMerge(source, plan);
            show('تم التحقق من الدمج', reviewActions(close));
          } catch (e) { warn(e); } finally { busy = false; }
        }, 'btn block'), btn('تعديل الاختيارات', compare), btn('إلغاء', close),
      ]);
    }
    choose();
  }, { tall:true, cls:'merge-sheet', onClose:() => pauseForComparison(false) });
}
