// سياسة الخصوصية جوّا التطبيق (بنافذة، بترجع منها بزر «رجوع» تحت، أو بالسحب لتحت، أو بزر الرجوع بالهاتف).
// صاحب التطبيق (وهو فاتح بحسابه) بيطلعله «عدّل الصفحة»: بيغيّر، بيزيد، بيحذف، وبتوصل للكل.
import { h, icon, fill, openSheet, toast, haptic } from '../ui.js';
import { currentPage, fetchPage, savePage, bodyNodes, updatedText } from '../pages.js';
import { isAdminNow } from '../stats.js';
import { driveSignIn, driveError } from '../drive.js';

export function openPrivacy(name = 'privacy') {
  openSheet(currentPage(name).title, (body, close) => {
    let page = currentPage(name);
    let editing = null;
    let saving = false;

    const view = () => {
      fill(body, [h('div', { class: 'pv' },
        updatedText(page.updated) ? h('div', { class: 'pv-up' }, updatedText(page.updated)) : null,
        page.sections.map((s, i) => h('section', { class: i === 0 ? 'pv-card' : 'pv-sec' }, s.t ? h('h3', null, s.t) : null, bodyNodes(s.b))),
        isAdminNow() ? h('button', { type: 'button', class: 'btn block secondary', onclick: () => { editing = { title: page.title, sections: page.sections.map((s) => ({ ...s })) }; edit(); } }, icon('pen', 14), 'عدّل الصفحة') : null,
        h('button', { type: 'button', class: 'btn block', onclick: close }, 'رجوع'))]);
    };

    const move = (i, d) => { const a = editing.sections; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; haptic('select'); edit(); };
    const edit = () => {
      fill(body, [h('div', { class: 'pv' },
        h('p', { class: 'pv-hint' }, 'السطر اللي بيبلّش بـ «-» بيصير نقطة. والرابط، أو رقم الواتس مع المفتاح (+963…)، بيصير قابل للضغط. القسم الأول بيطلع كخلاصة فوق.'),
        editing.sections.map((s, i) => h('div', { class: 'pv-ed' },
          h('div', { class: 'pv-edh' },
            h('input', { type: 'text', value: s.t, placeholder: 'العنوان', maxlength: '120', oninput: (e) => { s.t = e.target.value; } }),
            h('button', { type: 'button', class: 'pv-ib', 'aria-label': 'لفوق', disabled: i === 0 ? true : null, onclick: () => move(i, -1) }, icon('arrow-up', 13)),
            h('button', { type: 'button', class: 'pv-ib', 'aria-label': 'لتحت', disabled: i === editing.sections.length - 1 ? true : null, onclick: () => move(i, 1) }, icon('arrow-down', 13)),
            h('button', { type: 'button', class: 'pv-ib del', 'aria-label': 'احذف القسم', onclick: () => { editing.sections.splice(i, 1); haptic('select'); edit(); } }, icon('trash', 13))),
          h('textarea', { rows: String(Math.min(12, Math.max(3, String(s.b || '').split('\n').length + 1))), placeholder: 'النص', maxlength: '4000', oninput: (e) => { s.b = e.target.value; } }, s.b || ''))),
        h('button', { type: 'button', class: 'btn block secondary', onclick: () => { editing.sections.push({ t: '', b: '' }); edit(); setTimeout(() => body.querySelector('.pv-ed:last-of-type input')?.focus(), 60); } }, icon('plus', 14), 'ضيف قسم'),
        h('div', { class: 'pv-acts' },
          h('button', { type: 'button', class: 'btn secondary', onclick: () => { editing = null; view(); } }, 'إلغاء'),
          h('button', { type: 'button', class: 'btn', disabled: saving ? true : null, onclick: save }, icon('check', 14), saving ? 'لحظة…' : 'احفظ وانشر')))]);
    };
    async function save() {
      if (saving) return;
      saving = true; edit();
      try {
        const token = await driveSignIn();
        page = await savePage(name, editing, token);
        editing = null;
        haptic('success');
        toast('انحفظت — بتوصل لكل اللي عندهم التطبيق');
      } catch (e) {
        const m = String(e?.message || e);
        toast(/[؀-ۿ]/.test(m) ? m : m === 'needs-signin' ? 'أكّد حسابك بجوجل وجرّب كمان' : ['denied', 'access_denied', 'popup_closed', 'popup_failed_to_open', 'offline', 'expired'].includes(m) ? driveError(e) : 'ما زبط الحفظ. تأكد من النت وجرّب كمان.', { kind: 'warn' });
      }
      saving = false;
      if (editing) edit(); else view();
    }

    view();
    // آخر نسخة من صاحب التطبيق (بالخلفية)
    fetchPage(name).then((p) => { if (p && !editing && JSON.stringify(p) !== JSON.stringify(page)) { page = p; view(); } }).catch(() => {});
  }, { tall: true });
}
