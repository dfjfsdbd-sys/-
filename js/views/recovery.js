// حماية البيانات: إذا التطبيق ما قدر يقرا بياناتك، أو رجعت فاضية على جهاز كان فيه بيانات،
// ما منكتب ولا شي فوقها، ومنعرض شاشة فيها: جرّب كمان، أو رجّع من النسخ التلقائية / ملف / درايف.
import { confirmSheet, h, icon, fill, toast } from '../ui.js';
import { store, defaultState, hasContent, listSnapshots, localBackup, isBackup } from '../store.js';
import { isLegacyBackup, fromLegacy } from '../legacy.js';
import { peekRemote, driveError, clearPendingSync } from '../drive.js';
import { shortDate } from '../dates.js';

// ملخّص نسخة: عدد المهام والمواد، وآخر يوم فيه نشاط (صلاة، تعهّد، ورد…) — لتعرف أي وحدة الأحدث
export function lastActiveDay(d) {
  let last = '';
  const scan = (o) => { for (const k of Object.keys(o || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k > last) last = k; };
  scan(d?.prayers?.log); scan(d?.commitLog); scan(d?.habitLog); scan(d?.quran?.log); scan(d?.dayMarks); scan(d?.sleepLog); scan(d?.fasting?.log);
  return last;
}
export function snapSummary(d) {
  const last = lastActiveDay(d);
  return [`${d?.tasks?.length || 0} مهمة`, `${d?.subjects?.length || 0} مادة`, d?.textMemory?.length ? d.textMemory.length+' نص للحفظ' : null, `${Object.keys(d?.prayers?.log || {}).length} يوم صلوات`, last ? `آخر نشاط ${shortDate(last)}` : null].filter(Boolean).join(' · ');
}

function overlay(build) {
  const root = h('div', { class: 'wl rc', role: 'dialog', 'aria-modal': 'true' });
  document.body.append(root);
  document.body.classList.add('wl-lock');
  const inner = h('div', { class: 'wl-in' });
  root.append(inner);
  build(inner);
  return root;
}

export function storageErrorScreen(event) {
  const conflict = event?.type === 'store-conflict';
  overlay((el) => fill(el, [
    h('div', { class: 'wl-loc' }, icon('triangle-exclamation', 26)),
    h('div', { class: 'wl-h', style: { textAlign: 'center' } }, conflict ? 'تغيّرت بيانات الجهاز أثناء الحفظ' : 'ما قدرنا نفتح بياناتك هالمرة'),
    h('div', { class: 'wl-hs', style: { textAlign: 'center' } }, conflict
      ? 'وقّفنا الحفظ والمزامنة حتى ما نكتب فوق نسخة أحدث. سكّر أي تبويب تاني للتطبيق وجرّب كمان. تأكد من آخر تعديل بعد إعادة الفتح.'
      : 'وقّفنا الحفظ والمزامنة حتى ما نكتب فوق بياناتك. جرّب كمان أو سكّر التطبيق وافتحه من جديد. ما تمسح بيانات المتصفح.'),
    h('div', { class: 'wl-sp' }),
    h('button', { type: 'button', class: 'wl-next', onclick: () => location.reload() }, icon('rotate', 15), 'جرّب كمان'),
  ]));
}

export function recoveryScreen() {
  overlay(async (el) => {
    const snaps = await listSnapshots().catch(() => null);
    const good = (snaps || []).filter(s => Array.isArray(s?.data?.tasks) && hasContent(s.data));
    const local = localBackup();
    async function restoreData(data, startNew = false) {
      if (el.inert) return;
      el.inert = true;
      if (!await store.restoreMissing(data)) {
        el.inert = false;
        toast('ما قدرنا نحفظ. اضغط «جرّب كمان» لنتأكد من بيانات الجهاز.', { kind: 'warn' });
        return;
      }
      clearPendingSync();
      toast(startNew ? 'تم البدء من جديد' : 'رجعت بياناتك', { kind: 'ok' });
      setTimeout(() => location.reload(), 700);
    }
    const fileIn = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      e.target.value = '';
      try {
        const p = JSON.parse(await f.text());
        const data = isBackup(p) ? p.data : isLegacyBackup(p) ? fromLegacy(p) : null;
        if (!data) { toast('هالملف مش نسخة من التطبيق', { kind: 'warn' }); return; }
        await restoreData(data);
      } catch { toast('ما قدرنا نقرا الملف', { kind: 'warn' }); }
    } });
    fill(el, [
      h('div', { class: 'wl-loc' }, icon('shield-halved', 26)),
      h('div', { class: 'wl-h', style: { textAlign: 'center' } }, 'ما انقرت بياناتك هالمرة'),
      h('div', { class: 'wl-hs', style: { textAlign: 'center' } }, 'هالجهاز كان فيه بيانات، وما كتبنا شي فوقها. جرّب كمان، أو اختار شو بدك ترجّع:'),
      h('button', { type: 'button', class: 'wl-next', onclick: () => location.reload() }, icon('rotate', 15), 'جرّب كمان'),
      !snaps ? h('p', { class: 'wl-hs' }, 'ما قدرنا نقرأ اللقطات المحلية. جرّب كمان قبل اختيار نسخة ثانية.') : null,
      local ? h('button', { type: 'button', class: 'rc-snap', onclick: () => restoreData(local) },
        h('span', null, h('b', null, 'نسخة المتصفح الاحتياطية، ممكن تكون أقدم'), h('small', null, snapSummary(local))), icon('rotate-left', 14)) : null,
      good.length ? h('div', { class: 'rc-list' },
        h('b', null, 'النسخ التلقائية على هالجهاز'),
        good.map((s) => h('button', { type: 'button', class: 'rc-snap', onclick: () => restoreData(s.data) },
          h('span', null, h('b', null, s.manual ? s.day : `بداية ${shortDate(s.day)}`), h('small', null, snapSummary(s.data))), icon('rotate-left', 14)))) : null,
      h('button', { type: 'button', class: 'wl-alt', onclick: () => fileIn.click() }, icon('file-import', 14), ' رجّع من ملف نسخة'),
      // درايف: منقرا النسخة بس (بلا ما نرفع شي من هون)
      h('button', { type: 'button', class: 'wl-alt', onclick: async () => {
        try {
          const remote = await peekRemote();
          if (!remote) { toast('ما في نسخة على درايف', { kind: 'warn' }); return; }
          await restoreData(remote.data);
        } catch (e) { toast(driveError(e), { kind: 'warn' }); }
      } }, icon('cloud', 14), ' رجّع من درايف'),
      h('button', { type: 'button', class: 'wl-alt rc-new', onclick: async () => {
        if (!await confirmSheet('تبدأ من جديد بلا بيانات؟','النسخ التلقائية بتضل محفوظة.','ابدأ من جديد')) return;
        restoreData(defaultState(), true);
      } }, 'ابدأ من جديد'),
      fileIn,
    ]);
  });
}
