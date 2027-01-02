// المزامنة مع Google Drive
// ملف واحد بدرايفك (manzumati-backup.json). صلاحية drive.file: التطبيق ما بيشوف إلا الملفات اللي هو عملها.
// لا سيرفر ولا وسيط: البيانات بتروح من جهازك لدرايفك مباشرة. كل شي هون اختياري وبيفشل بهدوء بلا نت.
import { store, backupPayload, isBackup } from './store.js';
import { isLegacyBackup, fromLegacy } from './legacy.js';

// نفس معرّف التطبيق تبع النسخة الأولى (مربوط بعنوان موقعك على GitHub Pages)
const CLIENT_ID = '311844278883-8evjhdp65mrugf1qqvvj5qshjeqbk6nm.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FILE = 'manzumati-backup.json';
const LEGACY_FILE = 'montheoma-backup.json';
const CFG_KEY = 'manz:drive';
const TOK_KEY = 'manz:driveTok';
const AUTO_GAP = 10 * 60 * 1000;       // أقل فاصل بين رفعين تلقائيين
const DAILY_GAP = 20 * 3600 * 1000;    // النسخة اليومية

const listeners = new Set();
export const onDriveChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => { for (const fn of listeners) { try { fn(); } catch { /* */ } } };

function readCfg() {
  try {
    const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
    if (c) return c;
    // ننقل حالة الربط من النسخة الأولى: ما بتحتاج تختار حسابك من جديد
    const old = JSON.parse(localStorage.getItem('driveCfg') || 'null');
    if (old?.connected) return { connected: true, email: old.email || '', auto: old.auto !== false, lastSync: null, lastLocalChange: Date.now(), fromV1: true };
  } catch { /* */ }
  return { connected: false, email: '', auto: true, lastSync: null, lastLocalChange: null };
}
let cfg = readCfg();
const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch { /* */ } emit(); };
export const driveCfg = () => ({ ...cfg, busy: Boolean(running) });

/* ---------- رمز الوصول ---------- */
let token = null, tokenExp = 0, client = null, gisReady = false, waiters = [];
(function restoreToken() {
  for (const k of [TOK_KEY, 'driveTok']) {
    try {
      const o = JSON.parse(localStorage.getItem(k) || 'null');
      if (o?.t && Date.now() < o.e - 60000) { token = o.t; tokenExp = o.e; return; }
    } catch { /* */ }
  }
})();
const tokenValid = () => Boolean(token) && Date.now() < tokenExp - 60000;
function cacheToken(t, sec) {
  token = t; tokenExp = Date.now() + (sec || 3600) * 1000;
  try { localStorage.setItem(TOK_KEY, JSON.stringify({ t: token, e: tokenExp })); } catch { /* */ }
}
function clearToken() { token = null; tokenExp = 0; try { localStorage.removeItem(TOK_KEY); localStorage.removeItem('driveTok'); } catch { /* */ } }

function loadGIS() {
  return new Promise((res, rej) => {
    if (gisReady && window.google?.accounts) return res();
    let sc = document.getElementById('gis-script');
    if (!sc) {
      sc = document.createElement('script');
      sc.id = 'gis-script'; sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
      document.head.appendChild(sc);
    }
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (window.google?.accounts) { clearInterval(iv); gisReady = true; res(); }
      else if (Date.now() - t0 > 12000) { clearInterval(iv); rej(new Error('offline')); }
    }, 150);
    sc.onerror = () => { clearInterval(iv); sc.remove(); rej(new Error('offline')); };
  });
}
function settle(err) { const ws = waiters; waiters = []; ws.forEach((w) => (err ? w.reject(err) : w.resolve(token))); }
// منحمّل عميل جوجل مسبقاً، حتى نافذة تسجيل الدخول تنفتح جوّا ضغطتك مباشرة (وإلا المتصفح بيحجبها)
export function prepareDrive() {
  if (client) return Promise.resolve();
  return loadGIS().then(() => {
    if (client) return;
    client = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE,
      callback: (r) => { if (r?.access_token) { cacheToken(r.access_token, r.expires_in); settle(null); } else settle(new Error(r?.error || 'denied')); },
      error_callback: (e) => settle(new Error(e?.type || 'denied')),
    });
  });
}
function requestToken() {
  return new Promise((resolve, reject) => {
    if (!client) return reject(new Error('gis-not-ready'));
    waiters.push({ resolve, reject });
    const req = { prompt: '' };
    if (cfg.email) { req.login_hint = cfg.email; req.hint = cfg.email; }
    try { client.requestAccessToken(req); } catch (e) { settle(e); }
  });
}
// silent: بلا أي نافذة — إمّا رمز صالح محفوظ أو رفض
function getToken(silent) {
  if (tokenValid()) return Promise.resolve(token);
  if (silent) return Promise.reject(new Error('needs-signin'));
  return prepareDrive().then(requestToken);
}

async function dfetch(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } });
  if (r.status === 401) { clearToken(); throw new Error('expired'); }
  if (!r.ok) throw new Error(`http-${r.status}`);
  return r;
}
async function findFile(name) {
  const q = encodeURIComponent(`name='${name}' and trashed=false`);
  const j = await (await dfetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=5`)).json();
  if (!Array.isArray(j.files)) throw new Error('remote-read');
  return j.files[0] || null;
}
async function upload() {
  if (store.syncBlocked) throw new Error('store-locked');
  const file = await findFile(FILE);
  // تبويب قديم قد يكون ما زال يحمل طلب رفع مؤجلاً من قبل الدمج.
  if (store.syncBlocked || !await store.flush() || store.syncBlocked) throw new Error('store-locked');
  const meta = file ? {} : { name: FILE, description: 'نسخة احتياطية من المنظومة الإنتاجية' };
  const b = `-------manz${Date.now()}`;
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(backupPayload())}\r\n--${b}--`;
  await dfetch(file ? `https://www.googleapis.com/upload/drive/v3/files/${file.id}?uploadType=multipart` : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: file ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body,
  });
}
async function rememberEmail() {
  try {
    // الإيميل بيضل على الجهاز بس (مشان نعرف شو الحساب بالمرة الجاية)، والاسم لشاشة أول دخول
    const j = await (await dfetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)')).json();
    if (j?.user?.emailAddress) { cfg.email = j.user.emailAddress; cfg.name = j.user.displayName || cfg.name || ''; saveCfg(); }
  } catch { /* */ }
}

/* ---------- العمليات ---------- */
const ERR = {
  'remote-read': 'ما قدرنا نتحقّق من النسخة الموجودة على درايف. ما رفعنا شي.',
  'store-locked': 'الرفع متوقف. راجع نتيجة الدمج أو حالة الحفظ أولاً.',
  'restore-failed': 'ما قدرنا نحفظ اللقطة أو النسخة المسترجعة. ما بدّلنا بياناتك.',
  'needs-signin': 'لازم تفوت على حسابك مرة تانية. اضغط «ارفع هلّق».',
  expired: 'انتهى الإذن. اضغط «ارفع هلّق» مرة تانية.',
  denied: 'انلغى تسجيل الدخول.', access_denied: 'انلغى تسجيل الدخول.', popup_closed: 'انسكّرت نافذة جوجل.',
  popup_failed_to_open: 'المتصفح منع نافذة جوجل. اسمح بالنوافذ المنبثقة وجرّب.',
  offline: 'ما قدرنا نوصل لجوجل. تأكد من النت.',
};
export const driveError = (e) => ERR[String(e?.message || e)] || 'ما زبطت المزامنة. جرّب بعدين.';

export async function connectDrive() {
  if (store.syncBlocked) throw new Error('store-locked');
  if (!navigator.onLine) throw new Error('offline');
  await prepareDrive();
  await requestToken();
  await rememberEmail();
  // أول ربط: حتى النسخة الأصغر قد تحوي أياماً مفقودة. فشل القراءة لا يعني أن الملف غائب.
  const remote = await peekRemote();
  cfg.connected = true;
  cfg.remoteReview = Boolean(remote);
  saveCfg();
  if (remote) return { remote };
  await syncNow({ silent: false });
  return { remote: null };
}
export function disconnectDrive() {
  try { if (token && window.google?.accounts) google.accounts.oauth2.revoke(token, () => {}); } catch { /* */ }
  clearToken();
  cfg = { connected: false, email: '', auto: cfg.auto, lastSync: null, lastLocalChange: null };
  saveCfg();
}
export function setDriveAuto(on) { cfg.auto = Boolean(on); saveCfg(); }
export function approveRemoteReview() {
  if (cfg.remoteReview) { delete cfg.remoteReview; saveCfg(); }
}

// «وزن» البيانات: كم مهمة ومادة وأيام صلوات وتعهّد… — حتى ما نكتب نسخة صغيرة فوق نسخة كبيرة بالغلط
export function dataWeight(d) {
  if (!d) return 0;
  const n = (o) => Object.keys(o || {}).length;
  return (d.tasks?.length || 0) + (d.subjects?.length || 0) + (d.exams?.length||0) + (d.assignments?.length||0) + (d.textMemory?.length||0) + (d.series?.length || 0) + (d.books?.length || 0) + (d.habits?.length || 0)
    + n(d.prayers?.log) + n(d.commitLog) + n(d.habitLog) + n(d.quran?.log) + (d.unitLog?.length || 0);
}
let running = null;
let comparing = false;
export function pauseForComparison(active) { comparing = active; }
export function syncNow({ silent = true } = {}) {
  if (!silent && !store.locked && (store.syncBlocked || !navigator.onLine)) return Promise.reject(new Error(store.syncBlocked ? 'store-locked' : 'offline'));
  if (comparing || store.syncBlocked || !cfg.connected || !navigator.onLine || (silent && cfg.remoteReview)) return Promise.resolve(false);
  if (running) return running;
  if (silent) {
    const changed = cfg.lastLocalChange && (!cfg.lastSync || cfg.lastLocalChange > cfg.lastSync);
    const recent = cfg.lastSync && Date.now() - cfg.lastSync < AUTO_GAP;
    if (!changed || recent) return Promise.resolve(false);
    // الرفع التلقائي ما بيكتب فوق نسخة أكبر بكتير (يمكن بياناتك على الجهاز نقصت بالغلط)
    const w = dataWeight(store.state);
    if (cfg.lastWeight && w < cfg.lastWeight * 0.6 && cfg.lastWeight - w > 15) { cfg.shrinkBlocked = Date.now(); saveCfg(); return Promise.resolve(false); }
  }
  emit();
  running = getToken(silent)
    .then(upload)
    .then(() => { cfg.lastSync = Date.now(); cfg.lastWeight = dataWeight(store.state); delete cfg.remoteReview; delete cfg.shrinkBlocked; if (cfg.fromV1) delete cfg.fromV1; saveCfg(); return true; })
    .catch((e) => { if (!silent) throw e; return false; })
    .finally(() => { running = null; emit(); });
  return running;
}

// شو في على درايف: نسخة جديدة، أو نسخة النسخة الأولى
export async function peekRemote() {
  await getToken(false);
  let file = await findFile(FILE), legacy = false;
  if (!file) { file = await findFile(LEGACY_FILE); legacy = Boolean(file); }
  if (!file) return null;
  const p = await (await dfetch(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`)).json();
  let data = null;
  if (isBackup(p)) data = p.data;
  else if (isLegacyBackup(p)) data = fromLegacy(p);
  if (!data) throw new Error('remote-read');
  return {
    data, legacy, modified: file.modifiedTime,
    summary: `${data.tasks?.length || 0} مهمة · ${data.subjects?.length || 0} مادة · ${data.series?.length || 0} سلسلة`,
  };
}
export async function applyRemote(remote) {
  if (!await store.replaceAll(remote.data, { snapshot: 'قبل الاسترجاع من درايف' })) throw new Error('restore-failed');
  delete cfg.remoteReview;
  cfg.lastSync = Date.now(); cfg.lastLocalChange = null; cfg.lastWeight = dataWeight(remote.data); saveCfg();
}

// أي تعديل بالتطبيق: منسجّل إنو في تغيير، ومنرفع بصمت بعد دقيقة إذا الإذن لسّا صالح
let debounce = 0;
// التغيير المعلّق كان يخصّ البيانات السابقة، ما منرفع النسخة المسترجعة عند إعادة الفتح.
export function clearPendingSync() {
  clearTimeout(debounce);
  if (cfg.lastLocalChange) { cfg.lastLocalChange = null; saveCfg(); }
}
export function markChanged() {
  if (store.syncBlocked || !cfg.connected || !cfg.auto) return;
  cfg.lastLocalChange = Date.now();
  try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch { /* */ }
  if (!tokenValid()) return;
  clearTimeout(debounce);
  debounce = setTimeout(() => syncNow({ silent: true }), 60000);
}
/* ---------- صور المشاركة ----------
   صور المواد والمحاضرات اللي بتطلع برابط المذاكرات: بتنرفع بمجلّد لحالها بدرايفك، وكل صورة
   «أي حدا معه الرابط بيشوفها»، والرابط بيحمل رقمها بس فبيضل قصير. ما بتحتاج تكون مفعّل المزامنة. */
const SHARE_FOLDER = 'المنظومة الإنتاجية — صور المشاركة';
const PDF_FOLDER = 'المنظومة الإنتاجية — ملفات المحاضرات';
export const driveHasToken = () => tokenValid();
export const driveSignIn = () => getToken(false);
export const driveTokenSilent = () => getToken(true);
const folders = new Map();
function folderNamed(name, description) {
  if (!folders.has(name)) {
    folders.set(name, (async () => {
      const q = encodeURIComponent(`name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
      const j = await (await dfetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=1`)).json();
      if (j.files?.[0]?.id) return j.files[0].id;
      const r = await (await dfetch('https://www.googleapis.com/drive/v3/files?fields=id', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', description }),
      })).json();
      return r.id;
    })().catch((e) => { folders.delete(name); throw e; }));
  }
  return folders.get(name);
}
const shareFolder = () => folderNamed(SHARE_FOLDER, 'صور المواد والمحاضرات اللي بتطلع بروابط المذاكرات المشارَكة');
const makePublic = (id) => dfetch(`https://www.googleapis.com/drive/v3/files/${id}/permissions`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'reader', type: 'anyone' }),
});

// ملف PDF من الهاتف ← درايفك (مجلّد ملفات المحاضرات)، و«أي حدا معه الرابط بيفتحه»، وبيرجع رابطه.
// الرفع على دفعات (resumable) حتى الملفات الكبيرة تمشي، ومع نسبة التقدّم.
export async function uploadPdfToDrive(file, name, onProgress) {
  await getToken(true).catch(() => getToken(false));
  const parent = await folderNamed(PDF_FOLDER, 'ملفات PDF للمحاضرات — بتنفتح من روابط المذاكرات');
  const meta = { name, parents: [parent], mimeType: file.type || 'application/pdf' };
  const start = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': meta.mimeType, 'X-Upload-Content-Length': String(file.size) },
    body: JSON.stringify(meta),
  });
  if (start.status === 401) { clearToken(); throw new Error('expired'); }
  if (!start.ok) throw new Error(`http-${start.status}`);
  const session = start.headers.get('Location');
  let id;
  if (session) {
    id = await new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('PUT', session);
      x.setRequestHeader('Content-Type', meta.mimeType);
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
      x.onload = () => { if (x.status >= 200 && x.status < 300) { try { resolve(JSON.parse(x.responseText).id); } catch { reject(new Error('bad-response')); } } else reject(new Error(`http-${x.status}`)); };
      x.onerror = () => reject(new Error('offline'));
      x.send(file);
    });
  } else {
    // المتصفح ما سمح نقرا عنوان الجلسة: منرفعه دفعة وحدة (للملفات الصغيرة)
    if (file.size > 5 * 1024 * 1024) throw new Error('too-big');
    const b = `-------manz${Date.now()}`;
    const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`, file, `\r\n--${b}--`]);
    ({ id } = await (await dfetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body })).json());
    onProgress?.(1);
  }
  await makePublic(id);
  return `https://drive.google.com/file/d/${id}/view`;
}
// الصورة لسّا موجودة؟ (إذا انمسحت من درايف منرفعها من جديد)
export async function driveFileAlive(id) {
  try {
    const j = await (await dfetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,trashed`)).json();
    return !j.trashed;
  } catch (e) { if (e.message === 'expired') throw e; return false; }
}
export async function uploadPublicImage(blob, name) {
  const parent = await shareFolder();
  const b = `-------manz${Date.now()}${Math.random().toString(36).slice(2)}`;
  const meta = { name, parents: [parent] };
  const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${blob.type || 'image/jpeg'}\r\n\r\n`, blob, `\r\n--${b}--`]);
  const { id } = await (await dfetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body,
  })).json();
  await makePublic(id);
  return id;
}

// عند فتح التطبيق: منحضّر عميل جوجل، ومنرفع إذا صار يوم من آخر نسخة والإذن صالح
export function armDrive() {
  if (store.syncBlocked || !cfg.connected) return;
  if (navigator.onLine) prepareDrive().catch(() => {});
  const last = cfg.lastSync || 0;
  if (cfg.auto && tokenValid() && Date.now() - last > DAILY_GAP) syncNow({ silent: true });
}
// النسخة متأخرة؟ (للتذكير اللطيف بالإعدادات واليوم)
export function driveStale() {
  if (!cfg.connected) return false;
  const changed = cfg.lastLocalChange && (!cfg.lastSync || cfg.lastLocalChange > cfg.lastSync);
  return Boolean(changed) && (!cfg.lastSync || Date.now() - cfg.lastSync > 2 * 86400000);
}
