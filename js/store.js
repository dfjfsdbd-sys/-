// الحالة وحفظها على الجهاز
import { kvSet, kvGetStrict, revisionOf } from './db.js';

export const APP_VERSION = '3.5.1';
export const DATA_VERSION = 1;
const KEY = 'state';
// علامة إنو هالجهاز إله بيانات بالنسخة الجديدة: إذا انوجدت، عمرنا ما منرجع ننقل بيانات النسخة الأولى لحالنا
export const INIT_KEY = 'manz:v2init';
// نسخة احتياطية جانبية، تُعرض للاختيار فقط إذا تأكدنا أن المفتاح الأساسي غائب.
export function localBackup() {
  try {
    const data = JSON.parse(localStorage.getItem('manzumati:state'));
    return Array.isArray(data?.tasks) ? data : null;
  } catch { return null; }
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function defaultState() {
  return {
    version: DATA_VERSION,
    createdAt: new Date().toISOString(),
    settings: {
      name: '',
      onboarded: false,
      lastBackupAt: null,
      migratedFromV1: false,
      prayer: { method: 'mwl', asrMadhab: 'standard', lat: null, lng: null, duration: 30, tuning: 0, tune: {}, lastLocCheck: null },
      // بداية كل فترة بعد أذانها (بالدقائق)، مثلاً الصباح بعد الشروق بساعتين
      periodOffsets: {},
      // النوبات: أيام بالبيت وأيام بالشغل بالتناوب
      shift: { enabled: false, start: null, pattern: [{ kind: 'home', days: 7 }, { kind: 'work', days: 7 }] },
      notify: { enabled: false, tasks: true, prayers: false, adhkar: true },
      passThreshold: 0.6,
      ytKey: '',
      quranDaily: 10,
      // الروتين الثابت: النوم بينحسب من الفجر، والقيلولة، ودوام الشغل بأيام الشغل
      sleep: { hours: 7, wakeBefore: 15, nap: { on: false, period: 'dhuhr', minutes: 40 }, work: { on: true, from: '07:00', to: '15:00' }, remind: true },
      // العناصر التلقائية اللي شلتها من مهام اليوم (بترجّعها من الإعدادات)
      todayOff: {},
    },
    // المهام: كل مهمة إلها تاريخ (أو بلا تاريخ = صندوق الوارد)، والمتكرّرة إنجازها بسجلّ حسب اليوم
    tasks: [],
    goals: [],
    checklists: [],
    // المكتبة
    subjects: [],
    // المذاكرات والامتحانات: مادة، نوع، تاريخ، والمحاضرات الداخلة فيها
    exams: [],
    assignments: [],
    textMemory: [],
    books: [],
    series: [],
    // العبادات
    quran: { page: 1, log: {}, khatmas: [], hifz: [], core: false },
    adhkar: { lists: {}, custom: [], edits: {}, log: {}, tasbeeh: 0 },
    // كل تقدّم بوحدة (محاضرة، حلقة، درس) بتاريخه — منه تنحسب الحصص الأسبوعية والمنحنيات
    unitLog: [],
    prayers: { log: {} },
    // العادات والتعهّد
    habits: [],
    habitLog: {},
    commitment: null,
    commitLog: {},
    // الرياضة
    sport: { profile: {}, weights: [], foodLog: {}, customFoods: [], workouts: [], programs: [], water: {} },
    // التحفيز
    rewards: { ledger: [], items: [], penalties: [], redeemed: [] },
    focusLog: [],
    dayNotes: {},
    muhasaba: {},
    events: [],
    reviews: {},
    projects: [],
    fasting: { monThu: false, white: true, special: true, log: {} },
    qada: { prayers: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, fasts: 0, log: [] },
    sunnah: {},
    // السنن اللي التزمتها: on (سنّة ← من إيمتى)، log (يوم ← سنّة ← عملتها)، وإعدادات بطاقتها بصفحة المهام
    sunan: { on: {}, log: {}, snooze: null, place: 'morning', hideDay: null },
    dhikr: { counts: {}, targets: {} },
    duas: { custom: [], favs: [] },
    badges: {},
    care: null,
    // صور المشاركة على درايف: بصمة الصورة ← رقم ملفها (حتى ما تنرفع كل مرة)
    shareImgs: {},
    // علامات اليوم للعناصر التلقائية (الورد، الصيام، المحاسبة…): يوم ← مفتاح العنصر ← 'done' أو 'skip'
    dayMarks: {},
    // «وين مقصّر»: النقاط اللي خبّيتها، لكل أسبوع
    weakOff: {},
    // المشتريات: [{ id, text, where: home|work|any, done, doneDay }]
    shopping: [],
    // خطة الشهر من المكتبة: شهر ← [{ id, type, itemId }] (المهام نفسها بالمهام وإلها planId)
    monthPlan: {},
    routines: { home: [], work: [] },
    routineApplied: {},
    sleepLog: {},
  };
}

function deepDefaults(base, d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return d === undefined ? base : d;
  const out = { ...base };
  for (const k of Object.keys(d)) {
    const bv = base[k];
    out[k] = (bv && typeof bv === 'object' && !Array.isArray(bv)) ? deepDefaults(bv, d[k]) : d[k];
  }
  return out;
}

export function migrate(d) {
  const base = defaultState();
  if (!d || typeof d !== 'object') return base;
  const out = deepDefaults(base, d);
  for (const k of ['tasks', 'goals', 'checklists', 'subjects', 'exams', 'assignments', 'textMemory', 'books', 'series', 'habits', 'focusLog', 'unitLog', 'events', 'projects', 'shopping']) {
    if (!Array.isArray(out[k])) out[k] = [];
  }
  for (const k of ['home', 'work']) if (!Array.isArray(out.routines?.[k])) out.routines[k] = [];
  // العصر على قول الجمهور دايماً
  if (out.settings?.prayer) out.settings.prayer.asrMadhab = 'standard';
  out.version = DATA_VERSION;
  return out;
}

function checkedState(data) {
  if (!Array.isArray(data?.tasks)) throw new Error('invalid-state');
  const next = migrate(data);
  if (!next.settings || typeof next.settings !== 'object' || Array.isArray(next.settings)) throw new Error('invalid-settings');
  return next;
}

let state = defaultState();
let version = 0;
const subs = new Set();
let saveTimer = 0;
let persistAsked = false;
// الكتابة والمزامنة مسموحتين فقط بعد قراءة سليمة وانتهاء قرار الاسترجاع.
let phase = 'loading';
let revision = null;
let writing = Promise.resolve();
let failedSave = false;
function writeState(data, verify = false) {
  const op = writing.then(async () => {
    if (phase === 'error') return false;
    const next = uid('rev');
    const ok = await kvSet(KEY, { ...data, _revision: next }, { strict: true, expected: revision, verify });
    if (ok === 'conflict') {
      phase = 'error';
      window.dispatchEvent(new CustomEvent('store-conflict'));
      return false;
    }
    if (ok !== true) return false;
    revision = next;
    if (verify) {
      try {
        const saved = await kvGetStrict(KEY);
        if (revisionOf(saved) !== next) throw new Error('changed');
      } catch {
        phase = 'error';
        window.dispatchEvent(new CustomEvent('store-conflict'));
        return false;
      }
    }
    failedSave = false;
    return true;
  });
  writing = op.catch(() => false);
  return writing;
}
let initMarked = false;
function markInitialized() {
  try {
    // بس الجهاز اللي بدأ أصلاً بلا IndexedDB بيعتمد نسخة المتصفح كبيانات أساسية.
    const prefix = 'indexedDB' in window ? '' : 'local:';
    localStorage.setItem(INIT_KEY, prefix + (state.createdAt || '1'));
    initMarked = true;
  } catch { /* */ }
}
export function hasContent(s) {
  return [s.tasks, s.subjects, s.habits, s.books, s.series, s.goals, s.projects, s.exams, s.assignments, s.textMemory, s.unitLog,
    s.focusLog, s.events, s.shopping, s.checklists, s.quran?.hifz, s.sport?.weights, s.sport?.workouts].some(a => a?.length)
    || [s.prayers?.log, s.commitLog, s.habitLog, s.quran?.log, s.dayMarks, s.sleepLog, s.restLog, s.napSession, s.settings?.shift?.years, s.settings?.shift?.overrides, s.settings?.shift?.periods, s.fasting?.log,
      s.adhkar?.log, s.dayNotes, s.muhasaba, s.sport?.foodLog].some(log => Object.keys(log || {}).length);
}
async function persist() {
  if (phase !== 'ready') return;
  const ok = await writeState(state);
  if (ok && !initMarked && (hasContent(state) || !('indexedDB' in window))) markInitialized();
  if (!ok) {
    failedSave = true;
    if (phase !== 'error') window.dispatchEvent(new CustomEvent('store-error'));
  }
  if (!persistAsked && navigator.storage?.persist) {
    persistAsked = true;
    navigator.storage.persist().catch(() => {});
  }
  return ok;
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 250);
}
function emit() { for (const fn of subs) fn(); }

// الحفظ قبل إغلاق الصفحة حتى لا يضيع آخر تعديل
window.addEventListener('pagehide', () => store.flush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') store.flush(); });

export const store = {
  get state() { return state; },
  get version() { return version; },
  // القراءة الفاشلة غير القراءة السليمة اللي رجعت بلا بيانات.
  async init({ priorSync = false } = {}) {
    phase = 'loading';
    clearTimeout(saveTimer);
    try {
      if (!('indexedDB' in window)) {
        const marker = localStorage.getItem(INIT_KEY);
        if ((marker || priorSync) && !marker?.startsWith('local:')) throw new Error('idb-unavailable');
      }
      const saved = await kvGetStrict(KEY);
      const fresh = saved === undefined;
      if (fresh && (priorSync || localStorage.getItem(INIT_KEY) || localBackup()
          || (await listSnapshots()).some(s => s?.data && hasContent(s.data)))) {
        phase = 'recovery';
        return 'recovery';
      }
      state = fresh ? defaultState() : checkedState(saved);
      revision = revisionOf(saved);
      delete state._revision;
      if (!fresh && hasContent(state)) markInitialized();
      phase = 'ready';
      return fresh;
    } catch {
      phase = 'error';
      return 'error';
    }
  },
  get locked() { return phase !== 'ready'; },
  get syncBlocked() { return phase !== 'ready' || failedSave || Boolean(state.mergeReview); },
  // تعديل حساس: حضّر نسخة مستقلة وتحقق من الحفظ قبل عرض النتيجة أو إشعار المزامنة.
  async checkedEdit(change, { beforeWrite } = {}) {
    if (phase !== 'ready') throw new Error('busy');
    phase = 'editing';
    clearTimeout(saveTimer);
    let result;
    try {
      const next = structuredClone(state);
      result = change(next);
      if (beforeWrite) await beforeWrite(state);
      if (!await writeState(next, true)) throw new Error('write-failed');
      state = next;
      version++;
      markInitialized();
    } catch (err) {
      if (phase !== 'error') { phase = 'ready'; scheduleSave(); }
      throw err;
    }
    phase = 'ready';
    emit();
    return result;
  },
  // استرجاع صريح بعد قراءة ناجحة لمفتاح غائب. القفل بيضل لحد إعادة الفتح وقراءة النسخة.
  async restoreMissing(data) {
    if (phase !== 'recovery') return false;
    phase = 'restoring';
    try {
      const next = checkedState(data);
      delete next.mergeReview;
      delete next.mergeHistory;
      if (await kvSet(KEY, { ...next, _revision: uid('rev') }, { onlyIfMissing: true })) return true;
    } catch { /* النسخة غير صالحة */ }
    phase = 'recovery';
    return false;
  },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  update(mutator, { silent = false } = {}) {
    if (phase !== 'ready') return;
    const r = mutator(state);
    version += 1;
    scheduleSave();
    if (!silent) emit();
    return r;
  },
  // الإعدادات ودرايف: ما منبدّل الحالة المعروضة قبل ما تنحفظ اللقطة والنسخة المطلوبة.
  async replaceAll(data, { snapshot, initial = false } = {}) {
    if (phase !== 'ready' || state.mergeReview) return false;
    if (snapshot) {
      try { await saveManualSnapshot(snapshot); } catch { return false; }
      if (phase !== 'ready') return false;
    }
    phase = 'restoring';
    try {
      const next = checkedState(data);
      delete next._revision;
      delete next.mergeReview;
      next.mergeHistory = state.mergeHistory || [];
      if (!await writeState(next, true)) throw new Error('restore-failed');
      state = next;
    } catch {
      if (phase !== 'error') phase = initial ? 'error' : 'ready';
      return false;
    }
    clearTimeout(saveTimer);
    phase = 'ready';
    version += 1;
    markInitialized();
    emit();
    return true;
  },
  flush() { clearTimeout(saveTimer); return persist(); },
};

export function backupPayload() {
  const { mergeReview, mergeHistory, ...data } = state;
  return { app: 'manzumati', version: DATA_VERSION, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), data };
}
export function isBackup(p) {
  return Boolean(p && p.app === 'manzumati' && p.data && Array.isArray(p.data.tasks));
}

// لقطة يومية على الجهاز (آخر 10) للرجوع عن أي خطأ
export async function dailySnapshot(day) {
  if (store.locked) return;
  try {
    const list = await listSnapshots();
    if (store.locked || list.some((s) => s.day === day)) return;
    list.unshift({ day, at: Date.now(), data: JSON.parse(JSON.stringify(state)) });
    await kvSet('snapshots', list.slice(0, 10), { strict: true });
  } catch { /* */ }
}
export async function listSnapshots() {
  const list = await kvGetStrict('snapshots');
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new Error('invalid-snapshots');
  return list;
}
export async function saveManualSnapshot(label) {
  if (store.locked) return;
  const list = await listSnapshots();
  if (store.locked) return;
  list.unshift({ day: label, at: Date.now(), manual: true, data: JSON.parse(JSON.stringify(state)) });
  if (!await kvSet('snapshots', list.slice(0, 12), { strict: true })) throw new Error('snapshot-failed');
}
