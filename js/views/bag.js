// نافذة أغراض الشغل: بأقسام، بكميات «لكل يوم»، باقتراحات جاهزة، و«ناقصني» بتنقل الغرض للمشتريات
import { h, icon, fill, openSheet, toast, haptic, confirmSheet, openActions, openPicker } from '../ui.js';
import { store } from '../store.js';
import { logicalToday } from '../prayer.js';
import { shortDate, WEEKDAYS, parseISO, time12, countText, daysBetween, inDaysText } from '../dates.js';
import { addShop } from '../shopping.js';
import {
  BAG_CATS, BAG_SUGG, bagState, leaveInfo, workDays, qtyOf, catOf, toggleBagItem, addBagItem, updateBagItem, removeBagItem, resetBagRun, bagInShop,
} from '../bag.js';

export const leaveText = (day = logicalToday()) => {
  const l = leaveInfo(day);
  if (!l) return '';
  return `الطلعة ${l.date === day ? 'الليلة' : WEEKDAYS[parseISO(l.date).getDay()]}${l.time ? ` ${time12(l.time)}` : ''} · الشغل ${inDaysText(daysBetween(day, l.firstWork))}`;
};

export function openBag(day = logicalToday()) {
  let cat = 'basic', perDay = false;
  openSheet(null, (body, close) => {
    function render() {
      const st = bagState(day);
      const shifts = !!st.firstWork;
      const input = h('input', { type: 'text', placeholder: 'غرض جديد (مثلاً: الأوراق)', onkeydown: (e) => { if (e.key === 'Enter') add(e.target.value); } });
      function add(v) {
        const it = addBagItem({ text: v, cat, perDay });
        if (!it) return;
        haptic('success');
        render();
        setTimeout(() => body.querySelector('.bg-add input')?.focus(), 30);
      }
      const names = new Set(st.items.map((x) => x.text));
      const sugg = BAG_SUGG.filter((x) => !names.has(x.text));
      const groups = BAG_CATS.map((c) => ({ c, items: st.items.filter((x) => catOf(x) === c.k) })).filter((g) => g.items.length);
      fill(body, [
        h('div', { class: 'bg-head' },
          h('span', { class: 'bg-ic' }, icon('suitcase-rolling', 17)),
          h('span', { class: 'bg-ht' }, h('b', null, st.c.name || 'أغراض الشغل'),
            h('small', null, shifts ? [`نوبة ${countText(workDays(), ['يوم', 'يومين', 'أيام', 'يوم'])}`, 'تبدأ '+shortDate(st.key)].filter(Boolean).join(' · ') : 'فعّل النوبات من تخطيط الشهر مشان القائمة تطلع لحالها قبل كل نوبة')),
          st.total ? h('b', { class: 'bg-pc num' }, `${st.done} من ${st.total}`) : null,
          h('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close', 18))),
        st.total ? h('span', { class: 'bg-bar' }, h('i', { style: { width: `${(st.done / st.total) * 100}%` } })) : null,
        groups.map((g) => h('div', { class: 'bg-grp' },
          h('div', { class: 'bg-gt' }, icon(g.c.icon, 12), g.c.name, h('em', null, `${g.items.filter((x) => st.run[x.id]).length} من ${g.items.length}`)),
          g.items.map((it) => {
            const ok = Boolean(st.run[it.id]);
            const q = qtyOf(it);
            const shop = bagInShop(it.text);
            return h('div', { class: `bg-it${ok ? ' ok' : ''}` },
              h('button', { type: 'button', class: 'bg-cb', 'aria-label': ok ? 'رجّعه' : 'جهّزته', onclick: () => { const on = toggleBagItem(it.id, day); haptic(on ? 'success' : 'select'); render(); } }, ok ? icon('check', 11) : null),
              h('button', { type: 'button', class: 'bg-tx', onclick: () => { const on = toggleBagItem(it.id, day); haptic(on ? 'success' : 'select'); render(); } }, it.text),
              q ? h('span', { class: 'bg-q num' }, `×${q}`, h('small', null, ' لكل يوم')) : null,
              shop ? h('span', { class: 'bg-buy' }, icon('basket-shopping', 9), 'بالمشتريات') : null,
              h('button', { type: 'button', class: 'bg-more', 'aria-label': 'خيارات', onclick: () => itemMenu(it, render) }, icon('ellipsis-vertical', 13)));
          }))),
        !st.total ? h('p', { class: 'bg-empty' }, 'القائمة فاضية. اختار من الاقتراحات تحت، أو اكتب غرضك.') : null,
        h('div', { class: 'bg-add' },
          h('div', { class: 'bg-addr' }, input, h('button', { type: 'button', class: 'btn small', onclick: () => add(input.value) }, icon('plus', 13))),
          h('div', { class: 'chips bg-cats' }, BAG_CATS.map((c) => h('button', { type: 'button', class: 'chip small', 'aria-pressed': String(cat === c.k), onclick: () => { cat = c.k; render(); } }, c.name)),
            h('button', { type: 'button', class: 'chip small', 'aria-pressed': String(perDay), onclick: () => { perDay = !perDay; render(); } }, icon('calendar-day', 10), 'لكل يوم'))),
        sugg.length ? [
          h('div', { class: 'bg-sl' }, 'اقتراحات', st.total ? null : h('button', { type: 'button', class: 'link-btn', onclick: () => { for (const x of sugg) addBagItem(x); haptic('success'); toast(`انضافوا ${countText(sugg.length, ['غرض', 'غرضين', 'أغراض', 'غرض'])}`); render(); } }, 'ضيفهم كلهم')),
          h('div', { class: 'bg-sugs' }, sugg.map((x) => h('button', { type: 'button', onclick: () => { addBagItem(x); haptic('select'); render(); } }, icon('plus', 9), x.text, x.perDay ? h('small', null, ` ×${workDays()}`) : null))),
        ] : null,
        st.total ? h('div', { class: 'bg-ft' },
          h('button', { type: 'button', onclick: async () => { if(!await confirmSheet('تصفير تجهيز النوبة؟','تنشال علامات التجهيز من المهام والروتين لهالنوبة فقط.','صفّر'))return;resetBagRun(day); toast('صفّرنا التجهيز لهالنوبة'); render(); } }, icon('rotate-left', 11), 'صفّر التجهيز'),
          h('button', { type: 'button', class: 'y', onclick: () => close() }, st.done === st.total ? 'كله جاهز' : 'تمام')) : null,
      ]);
    }
    render();
  }, { tall: true });
}

function itemMenu(it, render) {
  const shop = bagInShop(it.text);
  openActions(it.text, [
    shop ? null : { icon: 'basket-shopping', label: 'ناقصني — حطه بالمشتريات', sub: 'بينضاف لـ«مشتريات الشغل» وبيطلع قبل الشغل بيومين', run: () => { addShop([it.text], 'work'); toast(`انضاف للمشتريات: ${it.text}`); render(); } },
    { icon: 'calendar-day', label: it.perDay ? 'مش لكل يوم' : 'لكل يوم', sub: it.perDay ? 'غرض واحد بس' : `الكمية = أيام الشغل (${workDays()})`, run: () => { updateBagItem(it.id, { perDay: !it.perDay }); render(); } },
    { icon: 'layer-group', label: 'غيّر القسم', sub: BAG_CATS.find((c) => c.k === catOf(it))?.name, run: () => openPicker({ title: 'القسم', value: catOf(it), options: BAG_CATS.map((c) => ({ value: c.k, label: c.name, icon: c.icon })), onPick: (v) => { updateBagItem(it.id, { cat: v }); render(); } }) },
    { icon: 'trash', label: 'شيله من القائمة', danger: true, run: () => { removeBagItem(it.id); toast(`انشال: ${it.text}`, { action: 'تراجع', onAction: () => addBagItem(it) }); render(); } },
  ].filter(Boolean));
}
