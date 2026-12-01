// صفحة الخشوع: متوسط الأسبوع وتطوّره، كل صلاة لحالها، والدرجات، والإعدادات. وبطاقة التذكير بصفحة المهام.
import { h, icon, toggleRow, haptic } from '../ui.js';
import { store } from '../store.js';
import { PRAYER_NAMES } from '../prayer.js';
import { secTitle } from './components.js';
import { openPrayerSheet } from './worship.js';
import { KH_PRAYERS, KH_TARGETS, KH_TEXTS, weekPct, prevWeekPct, weeksTrend, perPrayer, ratedCount, khushuLevel, khushuReminder, khushuOn, khushuSunnahOn, khushuRemindOn } from '../khushu.js';

function trendSvg(vals) {
  const W = 300, H = 120, pad = 12;
  const pts = vals.map((v, i) => (v == null ? null : [pad + (i * (W - pad * 2)) / Math.max(1, vals.length - 1), H - 10 - ((v / 100) * (H - 24))]));
  const real = pts.filter(Boolean);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none');
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  for (const y of [30, 60, 90]) svg.append(el('line', { x1: 0, y1: y, x2: W, y2: y, stroke: 'rgba(255,255,255,.06)' }));
  if (real.length >= 2) {
    const d = real.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    const grad = el('linearGradient', { id: 'khg', x1: 0, y1: 0, x2: 0, y2: 1 });
    grad.append(el('stop', { offset: 0, 'stop-color': '#35b791', 'stop-opacity': '.35' }), el('stop', { offset: 1, 'stop-color': '#35b791', 'stop-opacity': '0' }));
    const defs = el('defs', {}); defs.append(grad); svg.append(defs);
    svg.append(el('path', { d: `${d} L${real[real.length - 1][0]} ${H} L${real[0][0]} ${H} Z`, fill: 'url(#khg)' }));
    svg.append(el('path', { d, stroke: '#4fd1a1', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  }
  real.forEach((p, i) => svg.append(el('circle', { cx: p[0], cy: p[1], r: i === real.length - 1 ? 5 : 4, fill: '#4fd1a1' })));
  return svg;
}

export function renderKhushu(ctx) {
  const today = ctx.today;
  const wk = weekPct(today), pw = prevWeekPct(today);
  const per = perPrayer(today);
  const lv = khushuLevel(today);
  const n = ratedCount(today);
  const weakest = KH_PRAYERS.filter((k) => per[k] != null).sort((a, b) => per[a] - per[b])[0];
  const setS = (fn) => store.update((s) => fn(s.settings));
  return h('div', { class: 'kh-page' },
    h('div', { class: 'group kh-top' },
      h('div', { class: 'kh-big' },
        h('div', null, h('b', { class: 'num' }, wk == null ? '—' : `${wk}٪`), h('small', null, 'متوسط خشوعك هالأسبوع')),
        wk != null && pw != null ? h('span', { class: `pill ${wk >= pw ? 'good' : 'warn'}` }, icon(wk >= pw ? 'arrow-up' : 'arrow-down', 10), ` ${Math.abs(wk - pw)}٪ عن الماضي`) : null),
      h('div', { class: 'kh-chart' }, trendSvg(weeksTrend(today, 5))),
      h('div', { class: 'kh-axis' }, h('span', null, 'قبل 4 أسابيع'), h('span', null, 'هالأسبوع')),
      !n ? h('p', { class: 'muted', style: { margin: '6px 2px 0' } }, 'بعد كل صلاة، بنافذة الصلاة، قيّم خشوعك — وهون بيطلع تطوّرك.') : null),
    secTitle('حسب الصلاة', { ic: 'mosque' }),
    h('div', { class: 'group kh-per' },
      KH_PRAYERS.map((k) => h('button', { type: 'button', class: 'kh-pr', onclick: () => openPrayerSheet(today, k) },
        h('span', null, PRAYER_NAMES[k]), h('span', { class: 'kh-bar' }, h('i', { style: { width: `${per[k] ?? 0}%` } })), h('b', { class: 'num' }, per[k] == null ? '—' : `${per[k]}٪`))),
      weakest && per[weakest] < 70 ? h('p', { class: 'kh-tip' }, h('b', null, 'وين مقصّر: '), `${PRAYER_NAMES[weakest]} أقل وحدة. جرّب تستعد إلها قبل بدقايق، وتقرا التذكير قبل الأذان.`) : null),
    secTitle('درجاتك', { ic: 'stairs' }),
    h('div', { class: 'group kh-lvbox' },
      h('p', null, lv.up ? h('b', { style: { color: 'var(--good)' } }, 'طلعت درجة — بارك الله فيك! ') : null, 'هدف هالأسبوع: ', h('b', { style: { color: 'var(--gold)' } }, `${lv.target}٪`), ` — وصلته ${lv.met === 1 ? 'يوم واحد' : lv.met === 2 ? 'يومين' : `${lv.met} أيام`} من 3.`),
      h('div', { class: 'kh-steps' }, KH_TARGETS.map((t, i) => h('span', { class: i < lv.lv ? 'done' : i === lv.lv ? 'cur' : '' }, `${t}٪`)))),
    secTitle('تذكير من القرآن والسنّة', { ic: 'book-quran' }),
    h('div', { class: 'group kh-texts' }, KH_TEXTS.slice(0, 4).map((x) => h('div', { class: 'kh-tx' }, h('p', { class: x.q ? 'q' : '' }, x.t), h('small', null, x.src)))),
    secTitle('الإعدادات', { ic: 'gear' }),
    h('div', { class: 'group rows' },
      toggleRow({ ic: 'heart', title: 'اسألني عن الخشوع بعد كل صلاة', checked: khushuOn(), onChange: (v) => setS((x) => { x.khushuOff = !v; }) }),
      toggleRow({ ic: 'star', title: 'وللسنن كمان', sub: 'درجات صغيرة تحت كل سنّة بتصلّيها', checked: khushuSunnahOn(), onChange: (v) => setS((x) => { x.khushuSunnah = v; }) }),
      toggleRow({ ic: 'bell', title: 'تذكير قبل الصلاة', sub: 'بطاقة بصفحة المهام من ربع ساعة قبل الأذان: آية أو حديث وفكرة صغيرة', checked: khushuRemindOn(), onChange: (v) => setS((x) => { x.khushuRemindOff = !v; }) })));
}

// بطاقة التذكير بصفحة المهام (قبل الصلاة الجاية)
export function khushuCard(today) {
  const r = khushuReminder(today);
  if (!r) return null;
  const prevName = r.prev ? ['مشتّت', 'قليل', 'نص نص', 'منيح', 'حاضر'][r.prev.n - 1] : null;
  return h('div', { class: 'kh-rem' },
    h('div', { class: 'kh-rt' }, icon('heart-pulse', 13), h('b', null, r.mins > 0 ? `${PRAYER_NAMES[r.key]} بعد ${r.mins} د` : `وقت ${PRAYER_NAMES[r.key]}`),
      h('button', { type: 'button', class: 'link-btn', onclick: () => { haptic('select'); openPrayerSheet(today, r.key); } }, 'سجّلها')),
    r.prev ? h('small', { class: 'kh-rs' }, `${PRAYER_NAMES[r.prev.key]} كان خشوعك «${prevName}». جرّب هالمرة:`) : h('small', { class: 'kh-rs' }, 'قبل ما تكبّر، استحضر:'),
    h('p', { class: `kh-verse${r.text.q ? ' q' : ''}` }, r.text.t),
    h('small', { class: 'kh-src' }, r.text.src),
    h('p', { class: 'kh-tip' }, h('b', null, 'فكرة صغيرة: '), r.tip));
}
