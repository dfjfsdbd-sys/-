// تخزين على الجهاز: IndexedDB أساسي (يتّسع للصور والسجلات)، وlocalStorage احتياط إن لم يتوفّر
const DB_NAME = 'manzumati';
const STORE = 'kv';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('no-idb')); return; }
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => { const db = r.result; db.onclose = () => { dbp = null; }; resolve(db); };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('blocked'));
  });
  // إذا فشل الفتح مرة، ما منضل عالق عالفشل: المرة الجاية منجرّب من جديد
  dbp.catch(() => { dbp = null; });
  return dbp;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// قراءة «صارمة» لبيانات التطبيق: إذا IndexedDB ما فتح منجرّب كم مرة، وإذا ضل فاشل منرمي غلط
// (مش منرجّع «ما في شي») — حتى ما يفكّر التطبيق إنه جهاز جديد ويكتب فوق بياناتك.
export async function kvGetStrict(key, tries = 4) {
  if (!('indexedDB' in window)) {
    const raw = localStorage.getItem(`${DB_NAME}:${key}`);
    return raw === null ? undefined : JSON.parse(raw);
  }
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try {
      const db = await open();
      return await new Promise((resolve, reject) => {
        // ممكن تنلغى المعاملة حتى بعد نجاح طلب القراءة.
        const tx = db.transaction(STORE);
        const q = tx.objectStore(STORE).get(key);
        q.onerror = () => reject(q.error);
        tx.oncomplete = () => resolve(q.result);
        tx.onabort = () => reject(tx.error || new Error('read-aborted'));
      });
    } catch (e) {
      lastErr = e;
      dbp = null;
      if (i + 1 < tries) await wait(300 * (i + 1));
    }
  }
  throw lastErr || new Error('idb-failed');
}

export async function kvGet(key) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const q = db.transaction(STORE).objectStore(STORE).get(key);
      q.onsuccess = () => resolve(q.result);
      q.onerror = () => reject(q.error);
    });
  } catch {
    try { const raw = localStorage.getItem(`${DB_NAME}:${key}`); return raw ? JSON.parse(raw) : undefined; } catch { return undefined; }
  }
}

export const revisionOf = value => value === undefined ? null : value?._revision || 'legacy';

export async function kvSet(key, value, { onlyIfMissing = false, strict = false, expected, verify = false } = {}) {
  let conflict = false;
  try {
    let db;
    try { db = await open(); } catch { await wait(250); db = await open(); }
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const items = tx.objectStore(STORE);
      // على شاشة الاسترجاع يمكن تكون رجعت البيانات بتبويب تاني أثناء اختيار النسخة.
      const write = () => {
        const op = onlyIfMissing ? items.add(value, key) : items.put(value, key);
        if (verify) op.onsuccess = () => {
          const read = items.get(key);
          read.onsuccess = () => { if (JSON.stringify(read.result) !== JSON.stringify(value)) tx.abort(); };
        };
      };
      if (expected === undefined) write();
      else {
        // المقارنة والكتابة في المعاملة نفسها حتى لا يتدخّل تبويب ثانٍ بينهما.
        const read = items.get(key);
        read.onsuccess = () => {
          if (revisionOf(read.result) !== expected) { conflict = true; tx.abort(); return; }
          // قد يفشل put فورًا داخل معالج القراءة قبل إنشاء طلب الكتابة.
          try { write(); } catch (error) {
            try { tx.abort(); } catch { /* المعاملة ملغاة أصلاً */ }
            reject(error);
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch {
    // نسخة محلية جانبية ما بتعني نجاح الاسترجاع بقاعدة التطبيق.
    if (conflict) return 'conflict';
    if ((strict || onlyIfMissing || expected !== undefined) && 'indexedDB' in window) return false;
    try {
      const k = `${DB_NAME}:${key}`;
      if (onlyIfMissing && localStorage.getItem(k) !== null) return false;
      if (expected !== undefined) {
        const raw = localStorage.getItem(k);
        if (revisionOf(raw === null ? undefined : JSON.parse(raw)) !== expected) return 'conflict';
      }
      localStorage.setItem(k, JSON.stringify(value));
      return !verify || localStorage.getItem(k) === JSON.stringify(value);
    } catch { return false; }
  }
}

export async function kvDel(key) {
  try {
    const db = await open();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch { /* */ }
}
