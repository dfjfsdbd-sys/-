// الشرح بكل صفحة: أول مرة بتفوت على صفحة، بطاقة فوق فيها 3 نقاط. «فهمت» بتسكّرها للأبد،
// و«الشرح التالي» بتاخدك للصفحة الجاية. الترتيب حسب اللي اخترته بأول دخول.
import { h, icon, haptic } from '../ui.js';
import { store } from '../store.js';

export const TIPS = {
  today: { icon: 'list-check', title: 'هاي مهام يومك', points: [
    ['sun', 'اليوم مقسوم فترات حسب الصلوات: بعد الفجر، الصباح، بعد الظهر…'],
    ['hand-pointer', 'اسحب المهمة يسار لتخلص، يمين لبكرة، واضغط مطوّل لخياراتها.'],
    ['plus', 'الزر + تحت لتضيف مهمة، أو محاضرة، أو مشتريات.']] },
  tracks: { icon: 'book', title: 'هون كل شي بتتابعه', points: [
    ['graduation-cap', 'ضيف موادك ومحاضراتها، والمذاكرات بمواعيدها.'],
    ['book-quran', 'العبادات، الكتب، السلاسل، الرياضة… كل قسم إله صفحته.'],
    ['share-nodes', 'بتشارك المذاكرات مع رفقاتك برابط قصير.']] },
  'tracks/worship': { icon: 'mosque', title: 'عباداتك', points: [
    ['mosque', 'اضغط على أي صلاة لتسجّلها مع سننها، و«فاتتني» بتروح للقضاء لحالها.'],
    ['book-quran', 'القرآن: وردك وختماتك وحفظك بمكان واحد.'],
    ['star', 'من «السنن» اختار شو بدك تلتزم، وبتطلعلك بمهام اليوم.']] },
  plan: { icon: 'chart-line', title: 'خطّط لشهرك وأسبوعك', points: [
    ['book-open', '«خطة الشهر»: اختار من المكتبة شو بدك تخلّص، وبينزل بالصندوق.'],
    ['wand-magic-sparkles', 'وزّع من الصندوق على الأسابيع والأيام، أو خلّي التطبيق يوزّع حسب فراغك.'],
    ['layer-group', 'افتح أي يوم بالفترات لتشوف وين فاضي ووين مشغول.']] },
  progress: { icon: 'chart-simple', title: 'إنجازك', points: [
    ['seedling', 'التعهّد: شروطك اليومية، وكل يوم بيكمل بيكبّر سلسلتك.'],
    ['chart-simple', 'أرقام أسبوعك وشهرك، و«وين مقصّر» بيقلّك شو بدّه انتباه.'],
    ['medal', 'الأوسمة والمكافآت بتجيك لحالها مع الإنجاز.']] },
  settings: { icon: 'sitemap', title: 'روتيني', points: [
    ['house', 'وين إنت بالنوبة (بيت أو شغل)، ونومك ودوراتك الليلة.'],
    ['repeat', 'اعمل روتين البيت والشغل مرة، والتطبيق بيوزّعه لحاله.'],
    ['gear', 'الإعدادات (الصلاة، النسخ، درايف) من زر ⚙ فوق.']] },
};

function sequence() {
  const p = store.state.settings.purposes || [];
  const lib = p.includes('worship') && !p.includes('study') ? 'tracks/worship' : 'tracks';
  return ['today', lib, 'plan', 'progress', 'settings'];
}
const seen = (k) => Boolean(store.state.settings.tipsSeen?.[k]);
function markSeen(k) { store.update((s) => { s.settings.tipsSeen = { ...(s.settings.tipsSeen || {}), [k]: true }; }); }
export function resetTips() { store.update((s) => { s.settings.tipsSeen = {}; }); }

export function tipFor(key, ctx) {
  const t = TIPS[key];
  if (!t || !store.state.settings.welcomed || seen(key)) return null;
  const seq = sequence();
  const i = seq.indexOf(key);
  const next = seq.slice(i + 1).find((k) => !seen(k)) || null;
  const n = i >= 0 ? i + 1 : null;
  return h('div', { class: 'tip3' },
    h('div', { class: 'tip3-h' }, h('span', { class: 'tip3-ic' }, icon(t.icon, 15)), h('b', null, t.title), n ? h('em', null, `${n} من ${seq.length}`) : null),
    h('ul', null, t.points.map(([ic, txt]) => h('li', null, icon(ic, 11), h('span', null, txt)))),
    h('div', { class: 'tip3-a' },
      next ? h('button', { type: 'button', onclick: () => { markSeen(key); haptic('select'); ctx.go(next); } }, 'الشرح التالي') : null,
      h('button', { type: 'button', class: 'y', onclick: () => { markSeen(key); haptic('select'); } }, 'فهمت')));
}
