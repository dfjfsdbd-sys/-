// صفحة السنن: سنني اليوم، السنّة الجاية المقترحة (بالتدريج)، وكل السنن بأقسام بتختار منها شو تلتزم
import { h, icon, toast, haptic, ring } from '../ui.js';
import { daysText } from '../dates.js';
import { SUNAN, SUNAN_CATS, WHEN_LABEL } from '../data/sunan.js';
import {
  committedList, dueOn, sunnaDone, toggleSunna, commitSunna, isCommitted, sunanCfg,
  steadyDays, levelInfo, suggestion, daysToSuggest, snoozeSuggestion,
} from '../sunan.js';
import { rakaatOn } from '../fasting.js';
import { secTitle } from './components.js';
import { sunanText } from './prayers.js';

const CAT_KEY = 'manz:sunanCat';
const curCat = () => { try { return localStorage.getItem(CAT_KEY) || 'prayer'; } catch { return 'prayer'; } };
const setCat = (k) => { try { localStorage.setItem(CAT_KEY, k); } catch { /* */ } };

export function renderSunnah(ctx) {
  const today = ctx.today;
  const list = committedList();
  const due = dueOn(today);
  const done = due.filter((x) => sunnaDone(today, x)).length;
  const steady = steadyDays(today);
  const lv = levelInfo(list.length);
  const sg = suggestion(today);
  const root = h('div', { class: 'wp' });

  const dts = daysToSuggest(today);
  const line = list.length
    ? `${steady ? `ثابت ${list.length === 1 ? 'عليها' : 'عليهم'} من ${daysText(steady)}` : 'كل يوم بتعلّم اللي عملته'}${dts > 0 ? ` — كمان ${daysText(dts)} ومنقترح عليك سنّة جديدة.` : '.'}`
    : 'اختار سنّة من تحت وثبت عليها. كل ما ثبتت أسبوعين منقترح عليك وحدة جديدة.';
  root.append(h('div', { class: 'group wp-hero' },
    h('div', { class: 'wp-hr' },
      ring(due.length ? done / due.length : 0, 74, { stroke: 6, color: '#e8c46a', label: [h('b', { class: 'num' }, `${done}/${due.length}`), h('small', null, 'اليوم')] }),
      h('div', { class: 'wp-hi' }, h('b', null, list.length ? `ملتزم بـ ${sunanText(list.length)}` : 'ابدأ بسنّة وحدة'), h('small', null, line))),
    h('div', { class: 'wp-lvl' }, Array.from({ length: lv.max }, (_, i) => h('i', { class: i < lv.level ? 'on' : '' }))),
    h('div', { class: 'wp-lvlt' }, h('span', null, 'المستوى ', h('b', null, String(lv.level)), ` من ${lv.max}`),
      h('span', null, lv.next ? `المستوى الجاي: ${sunanText(lv.next)}` : 'وصلت لأعلى مستوى'))));

  if (due.length) {
    root.append(secTitle('سنني اليوم', { ic: 'list-check', count: `${done} من ${due.length}` }),
      h('div', { class: 'group wp-chk' }, due.map((x) => checkRow(x, today, ctx))));
  }

  if (sg?.x) {
    root.append(h('div', { class: 'wp-sug' },
      h('div', { class: 'wp-sgt' }, icon('seedling', 12), sg.first ? 'ابدأ بهالسنّة' : 'السنّة الجاية المقترحة'),
      h('b', null, sg.x.name),
      h('small', null, sg.x.desc), h('q', null, sg.x.hadith),
      h('div', { class: 'wp-sga' },
        h('button', { type: 'button', class: 'y', onclick: () => { commitSunna(sg.x.id, true, today); haptic('success'); toast(`التزمت: ${sg.x.name} — الله يثبّتك`); } }, 'التزمها'),
        h('button', { type: 'button', onclick: () => { snoozeSuggestion(today); toast('منرجع نقترحها بعد أسبوع'); } }, 'مش هلّق'))));
  }

  const c = curCat();
  root.append(secTitle('كل السنن', { ic: 'book-open' }),
    h('div', { class: 'wp-cats' }, SUNAN_CATS.map((k) => {
      const items = SUNAN.filter((x) => x.cat === k.k);
      const on = items.filter((x) => isCommitted(x.id)).length;
      return h('button', { type: 'button', 'aria-pressed': String(c === k.k), onclick: () => { if (c !== k.k) { setCat(k.k); haptic('select'); ctx.refresh(); } } }, k.name, h('em', { class: 'num' }, `${on}/${items.length}`));
    })),
    h('div', { class: 'group wp-lib' }, SUNAN.filter((x) => x.cat === c).map((x) => libRow(x, today))));
  if (c === 'friday') root.append(h('p', { class: 'muted', style: { margin: '8px 4px 0' } }, 'سنن الجمعة بتطلع يوم الجمعة بس.'));
  return root;
}

function checkRow(x, today, ctx) {
  const ok = sunnaDone(today, x);
  const raw = x.kind === 'rawatib';
  return h('button', {
    type: 'button', class: `wp-ck${ok ? ' ok' : ''}`, 'aria-pressed': String(ok),
    onclick: () => { if (raw) { ctx.open('tracks/prayers'); return; } const on = toggleSunna(today, x); haptic(on ? 'success' : 'select'); },
  },
  h('span', { class: 'wp-cb' }, ok ? icon('check', 11) : null),
  h('span', { class: 'wp-ckm' }, h('b', null, x.name), h('small', null, raw ? `${rakaatOn(today)} من 12 ركعة — بتتعلّم من نافذة الصلاة` : x.desc)),
  raw ? h('span', { class: 'wp-go num' }, `${rakaatOn(today)}/12`) : h('span', { class: 'wp-when' }, WHEN_LABEL[x.when]));
}

function libRow(x, today) {
  const on = isCommitted(x.id);
  return h('div', { class: `wp-sn${on ? ' on' : ''}` },
    h('span', { class: 'wp-sni' }, icon(x.icon, 13)),
    h('span', { class: 'wp-snm' }, h('b', null, x.name), h('small', null, x.desc), h('q', null, x.hadith)),
    h('button', {
      type: 'button', class: `wp-tg${on ? ' on' : ''}`,
      onclick: () => {
        if (on) {
          const since = sunanCfg().on[x.id];
          commitSunna(x.id, false, today);
          haptic('select');
          toast(`شلت «${x.name}» من التزاماتك`, { action: 'تراجع', onAction: () => commitSunna(x.id, true, since) });
        } else { commitSunna(x.id, true, today); haptic('success'); toast(`التزمت: ${x.name} — الله يثبّتك`); }
      },
    }, on ? [icon('check', 10), 'ملتزم'] : 'التزم'));
}
