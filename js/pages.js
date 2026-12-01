// الصفحات اللي بيعدّلها صاحب التطبيق من جوّا التطبيق (هلّق: سياسة الخصوصية).
// النص بينحفظ بجدوله (عبر السكربت) وبيوصل للكل؛ وكل جهاز بيحتفظ بآخر نسخة شافها.
// ملف خفيف بلا واجهة: بتستعمله صفحة privacy.html كمان.
import { STATS_URL } from './config.js';

export const DEFAULT_PAGES = {
  privacy: {
    title: 'سياسة الخصوصية',
    updated: '2026-12-01',
    sections: [
      { t: 'الخلاصة', b: 'كل ما تكتبه في التطبيق يبقى على جهازك، وفي درايفك إن اخترت ذلك. لا يصلنا بريدك ولا كلمة سرّك ولا شيء مما تكتبه.' },
      { t: 'أين تُحفظ بياناتك', b: 'مهامك ومكتبتك وروتينك وعباداتك وسجلّ إنجازك تُحفظ على جهازك، ولا يملك صاحب التطبيق أي وسيلة للاطّلاع عليها.\nولأنها محفوظة على الجهاز، فإن مسح بيانات المتصفح يمسحها؛ لذلك يوفّر التطبيق نسخة احتياطية في ملف، وحفظاً اختيارياً في جوجل درايف.' },
      { t: '«تابع مع جوجل» والحفظ في درايف', b: 'تختار حسابك من نافذة جوجل نفسها، ولا تكتب كلمة سرّك داخل التطبيق.\nيطلب التطبيق صلاحية واحدة فقط تتيح له إنشاء ملف نسختك الاحتياطية وتحديثه في درايفك، ولا تتيح له رؤية أي ملف آخر. ويتصل جهازك بجوجل مباشرة بلا وسيط.' },
      { t: 'ما يعرفه صاحب التطبيق', b: 'ليعرف صاحب التطبيق من يستخدمه، يصله اسمك الأول، ومدة استخدامك للتطبيق، ومدينتك تقريباً. لا شيء غير ذلك.' },
      { t: 'الموقع الجغرافي', b: 'يُستعمل موقعك لحساب أوقات الصلاة على جهازك، ولا يخرج منه إلا اسم المدينة تقريباً، لا الموقع الدقيق.' },
      { t: 'ما لا يفعله التطبيق', b: '- لا يعرض إعلانات، ولا يستخدم أدوات تتبّع إعلانية.\n- لا يشارك بياناتك مع أي طرف ثالث، ولا يبيعها.\n- لا يُلزمك بحساب: يمكنك استخدامه على هاتفك فقط.' },
      { t: 'حذف بياناتك', b: '- من الجهاز: امسح بيانات التطبيق من إعدادات المتصفح.\n- من درايف: احذف ملف النسخة الاحتياطية من درايفك.\n- سحب صلاحية جوجل: من إعدادات حسابك https://myaccount.google.com/permissions أو من داخل التطبيق: الإعدادات ← المزامنة مع جوجل درايف ← افصل الحساب.' },
    ],
  },
};

const CK = (name) => `manz:page:${name}`;
const valid = (p) => p && typeof p === 'object' && Array.isArray(p.sections);
export function currentPage(name) {
  try { const p = JSON.parse(localStorage.getItem(CK(name)) || 'null'); if (valid(p)) return p; } catch { /* */ }
  return DEFAULT_PAGES[name];
}
function remember(name, p) { try { localStorage.setItem(CK(name), JSON.stringify(p)); } catch { /* */ } }

// آخر نسخة من جدول صاحب التطبيق (إذا ما في نت، منضل على المحفوظة)
export async function fetchPage(name) {
  if (!STATS_URL) return null;
  const r = await fetch(`${STATS_URL}?page=${encodeURIComponent(name)}&t=${Date.now()}`);
  const j = await r.json();
  if (!valid(j?.page)) return null;
  remember(name, j.page);
  return j.page;
}
// حفظ ونشر (لصاحب التطبيق بس: السكربت بيتأكد من حساب جوجل)
export async function savePage(name, page, token) {
  if (!STATS_URL) throw new Error('ما ربطنا الجدول لسّا');
  const clean = {
    title: String(page.title || DEFAULT_PAGES[name]?.title || '').slice(0, 80),
    updated: new Date().toISOString().slice(0, 10),
    sections: page.sections.map((s) => ({ t: String(s.t || '').trim().slice(0, 120), b: String(s.b || '').trim().slice(0, 4000) })).filter((s) => s.t || s.b),
  };
  const r = await fetch(STATS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'page', name, page: clean, token }) });
  const j = await r.json();
  if (j.error === 'token') throw new Error('needs-signin');
  if (j.error === 'big') throw new Error('النص طويل كتير');
  if (!j.ok) throw new Error('هالشي لحساب صاحب التطبيق بس');
  remember(name, clean);
  return clean;
}

// النص لعناصر: سطر بيبلّش بـ «-» = نقطة، وسطر فاضي = فقرة جديدة، والروابط وأرقام الهاتف (واتساب) بتصير قابلة للضغط
const LINK = /(https?:\/\/[^\s،]+|\+?\d[\d\s-]{7,}\d)/g;
function inline(doc, text) {
  const frag = doc.createDocumentFragment();
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    const a = doc.createElement('a');
    const v = m[0];
    if (/^https?:/.test(v)) { a.href = v; a.textContent = v.replace(/^https?:\/\//, ''); } else { a.href = `https://wa.me/${v.replace(/\D/g, '').replace(/^00/, '')}`; a.textContent = v; a.dir = 'ltr'; }
    a.target = '_blank'; a.rel = 'noopener';
    frag.append(a);
    last = m.index + v.length;
  }
  if (last < text.length) frag.append(text.slice(last));
  return frag;
}
export function bodyNodes(text, doc = document) {
  const out = [];
  let list = null;
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) { list = null; continue; }
    if (/^[-•]\s*/.test(line)) {
      if (!list) { list = doc.createElement('ul'); out.push(list); }
      const li = doc.createElement('li'); li.append(inline(doc, line.replace(/^[-•]\s*/, ''))); list.append(li);
    } else {
      list = null;
      const p = doc.createElement('p'); p.append(inline(doc, line)); out.push(p);
    }
  }
  return out;
}
export const updatedText = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ''));
  if (!m) return '';
  const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  return `آخر تحديث: ${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
};
