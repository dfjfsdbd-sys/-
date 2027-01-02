import { h, fill, openSheet, toast, haptic, confirmSheet, openDatePicker, pickerField, icon } from '../ui.js';
import { store } from '../store.js';
import { logicalToday, PRAYER_NAMES } from '../prayer.js';
import { longDate } from '../dates.js';
import { dueDates, undated, recordPayment, undoPayment } from '../qada.js';

const dateLabel = d => d ? longDate(d) + ' · ' + d.slice(0, 4) : 'رصيد قديم بلا تاريخ';
const button = (text, run, cls = 'btn block') => h('button', { type: 'button', class: cls, onclick: run }, text);
function failure(err) {
  toast(({ 'already-paid': 'هالصلاة مسجّلة من قبل. اختار تاريخ تاني.', 'no-debt': 'ما في رصيد غير مرتبط لهالتاريخ.',
    date: 'اختار تاريخ الفوات قبل اليوم أو اليوم نفسه.', changed: 'تغيّر السجل. افتحه من جديد.' })[err.message]
    || 'تعذّر حفظ التعديل. راجع السجل وجرّب كمان.', { kind: 'warn' });
}
async function reverse(payment, close) {
  if (!await confirmSheet('تراجع عن القضاء', PRAYER_NAMES[payment.kind] + ' · ' + dateLabel(payment.day) + ' — بيرجع رصيدك وحكم اليوم لحالتهم قبل هالتسجيل.', 'تراجع')) return;
  try {
    await store.checkedEdit(s => undoPayment(s, payment.id, logicalToday()));
    close?.();
    toast('تراجعنا عن هالتسجيل وحده');
  } catch (e) { failure(e); }
}

export function openPayment(kind, payment = null, preferred = null) {
  const today = logicalToday();
  const dates = dueDates(store.state, kind, today);
  if (payment?.day) dates.push(payment.day);
  if (payment?.paidDay) for (let i=dates.length-1;i>=0;i--) if(dates[i]>payment.paidDay) dates.splice(i,1);
  dates.sort();
  const free = undated(store.state, kind) + Number(!!payment?.debit && !payment.auto);
  let chosen = payment ? payment.day : (dates.includes(preferred) ? preferred : dates[0] || null);
  let busy = false;
  openSheet('قضاء ' + PRAYER_NAMES[kind], (body, close) => {
    async function save() {
      if (busy) return;
      if (payment && chosen === payment.day) { close(); return; }
      busy = true;
      try {
        const at = logicalToday();
        const result = await store.checkedEdit(s => {
          const previous = payment ? undoPayment(s, payment.id, at) : null;
          if (previous && (previous.day !== payment.day || previous.at !== payment.at)) throw new Error('changed');
          if (chosen && chosen > (previous?.paidDay || at)) throw new Error('date');
          return recordPayment(s, kind, chosen, at, previous);
        });
        close();
        haptic('success');
        const detail = chosen && store.state.commitLog[chosen]?.verdict;
        const left = detail?.items?.filter(x => !x.ok && x.imp === 'essential').map(x => x.name);
        const msg = !chosen ? 'نقص رصيد القضاء بلا تعديل أي يوم' : detail?.v === 'done' ? 'اكتمل يوم ' + longDate(chosen)
          : left?.length ? 'تسجّل القضاء. باقي ' + left.join('، ') : 'تسجّل القضاء ليوم ' + longDate(chosen);
        toast(msg + ' · المتبقي من ' + PRAYER_NAMES[kind] + ' ' + (dueDates(store.state,kind,at).length + undated(store.state,kind)), { action: payment ? 'تعديل التاريخ' : 'تراجع', duration: 6000,
          onAction: () => payment ? openPayment(kind, result) : reverse(result) });
      } catch (err) { failure(err); busy = false; }
    }
    function draw() {
      const options = [...new Set([...dates, ...(chosen ? [chosen] : [])])].sort().map(d => ({
        value:d,label:dateLabel(d),sub:(d===dates[0] && !payment ? 'الأقدم · ' : '') +
          (d===payment?.day ? 'التسجيل الحالي' : store.state.prayers.log[d]?.[kind]==='missed' ? 'فاتتني' : dates.includes(d) ? 'غير مسجّلة' : 'من الرصيد القديم')
      }));
      if (free) options.push({value:'',label:'رصيد قديم بلا تاريخ'});
      const select = pickerField('تاريخ الصلاة الفائتة',chosen || '',options,v=>{chosen=v||null;draw()});
      fill(body, [
        h('p', { class: 'hint' }, payment ? 'سُجّل القضاء ' + new Date(payment.at).toLocaleString('ar-SY')
          : dates.length ? (options.find(o=>o.value===chosen)?.sub || '') + ' · فيك تغيّر التاريخ قبل الحفظ.'
          : 'رصيد قديم بلا تاريخ. فيك تربطه بيوم معروف أو تنقص من العدّاد فقط.'),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'تاريخ الصلاة الفائتة'), select),
        free ? button('ربط رصيد قديم بتاريخ آخر', () => openDatePicker({ value: chosen || today, today, title: 'تاريخ الفوات',
          onPick: d => { if (d && d <= today) { chosen = d; draw(); } else failure(new Error('date')); } }), 'btn secondary block') : null,
        h('p', { class: 'hint' }, chosen ? 'بتظهر «قُضيت» في يومها ونراجع شروط التعهّد والعقوبة تلقائيًا.' : 'بينقص العداد فقط. ما رح نغيّر أي يوم.'),
        h('div', { class: 'two' }, button('إلغاء', close, 'btn secondary'), button(payment ? 'حفظ التعديل' : 'تأكيد القضاء', save, 'btn')),
        payment ? button('تراجع عن تسجيل القضاء', () => reverse(payment, close), 'btn danger block') : null,
      ]);
    }
    draw();
  });
}

export function paymentHistory() {
  const list = Object.values(store.state.qada.payments || {}).sort((a, b) => b.at - a.at);
  if (!list.length) return null;
  return button('سجلّ القضاء والتعديل (' + list.length + ')', () => {
    openSheet('سجلّ القضاء', (body, close) => {
      body.append(h('div', { class: 'rows sheet-rows' }, list.map(p =>
        h('button', { type: 'button', class: 'row', onclick: () => { close(); openPayment(p.kind, p); } },
          h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, PRAYER_NAMES[p.kind] + ' · ' + dateLabel(p.day)),
            h('span', { class: 'row-sub' }, 'قُضيت ' + new Date(p.at).toLocaleString('ar-SY'))), icon('edit', 16)))));
    });
  }, 'row link-btn');
}
