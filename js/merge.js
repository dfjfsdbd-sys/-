import { applyFast, FAST_STATES, FAST_TYPES } from './fasting.js';
// مقارنة انتقائية. البيانات العامة والإعدادات والحسابات لا تنتقل من النسخة المستوردة.
import { store, uid, isBackup, backupPayload } from './store.js';
import { kvGetStrict, kvSet } from './db.js';
import { PRAYERS, PRAYER_NAMES, logicalToday } from './prayer.js';
import { correctDay, settleDay, setPoints, habitEntryScore, PRAYERS_REQ } from './settlement.js';
import { changePrayer, received, validDay, prayerBalance } from './qada.js';
import { clearPendingSync, driveCfg, approveRemoteReview } from './drive.js';
import { POINTS } from './rewards.js';

const keyOf = (type, day, id) => JSON.stringify([type, day, id]);
const safe = k => typeof k === 'string' && k && !Object.hasOwn(Object.prototype, k) && k !== 'prototype';
const tags = { jamaah:'جماعة', ontime:'بوقتها', sunnah:'بوقتها', late:'متأخرة', missed:'فاتتني', qada:'قُضيت' };
const textOf = x => x === true ? 'تمّ' : x === false ? 'لم يتم' : x == null ? '—' : String(x);
function equal(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
}
function index(s) {
  if (!Array.isArray(s?.tasks)) throw new Error('invalid');
  const map = new Map();
  function add(type, day, id, title, data, label) {
    if (!safe(id) || (day && !validDay(day))) throw new Error('invalid');
    const key = keyOf(type, day, id);
    if (map.has(key)) throw new Error('duplicate');
    map.set(key, { key, type, day, id, title, data, label });
  }
  for (const [day, row] of Object.entries(s.prayers?.log || {})) {
    for (const id of PRAYERS) {
      const status = row?.[id];
      if (!status) continue;
      if (!Object.hasOwn(tags, status)) throw new Error('invalid');
      const payment = status === 'qada' && s.qada ? received(s, id, day) : null;
      add('prayer', day, id, 'صلاة ' + PRAYER_NAMES[id], { status, paidDay: payment?.paidDay, at: payment?.at },
        tags[status] + (payment?.paidDay ? ' · ' + payment.paidDay : ''));
    }
  }
  for (const [day, e] of Object.entries(s.commitLog || {})) {
    const cid = e.verdict?.cid || (day >= s.commitment?.startDate ? s.commitment.id : null);
    const items = e.verdict?.items || [];
    const ids = new Set(['checks', 'scores', 'values'].flatMap(k => Object.keys(e[k] || {})));
    for (const id of ids) {
      const data = { cid };
      for (const k of ['checks','scores','values']) if (Object.hasOwn(e[k] || {}, id)) data[k] = e[k][id];
      const name = items.find(x => x.id === id)?.name || s.habits?.find(h => h.id === id)?.name || (id === PRAYERS_REQ ? 'الصلوات' : id);
      add('commit', day, id, 'التعهّد · ' + name, data,
        [textOf(data.checks), data.scores != null ? Math.round(data.scores * 100) + '٪' : '', textOf(data.values)].filter(x => x && x !== '—').join(' · ') || 'مسجّل');
    }
    if (items.length) add('rules', day, 'verdict', 'شروط اليوم ونتيجته', e.verdict,
      (e.verdict.v === 'done' ? 'مكتمل' : 'ناقص') + ' · ' + items.map(x => x.name + (x.ok ? ' ✓' : ' −')).join('، '));
  }
  for (const [day, entries] of Object.entries(s.habitLog || {})) {
    for (const [id, e] of Object.entries(entries)) if (e) add('habit', day, id, 'عادة · ' + (s.habits?.find(h => h.id === id)?.name || id),
      e, textOf(e.value ?? (e.score != null ? Math.round(100 * e.score) + '٪' : e.done)));
  }
  for (const [day, entries] of Object.entries(s.adhkar?.log || {})) {
    for (const [id, e] of Object.entries(entries)) if (e) add('adhkar', day, id, 'أذكار · ' + ({ morning:'الصباح', evening:'المساء' }[id] || id), e, e.targets ? Object.entries(e.targets).filter(([k,n])=>e.counts?.[k]>=n).length+' من '+Object.keys(e.targets).length+' · '+Object.values(e.counts||{}).reduce((sum,v)=>sum+Number(v),0)+' تكرار' : textOf(e.done));
  }
  for (const [day, e] of Object.entries(s.quran?.log || {})) if (e) add('quran', day, 'quran', 'ورد القرآن', e, (e.pages || 0) + ' صفحة');
  for (const [day, e] of Object.entries(s.fasting?.log || {})) add('fast', day, 'fast', 'الصيام', e, typeof e==='object' && e ? [FAST_TYPES[e.type],FAST_STATES[e.status],e.debited?'خصم يوم قضاء':''].filter(Boolean).join(' · ') : e ? 'صمت' : 'لم أصم');
  for (const [day, e] of Object.entries(s.dayNotes || {})) add('note', day, 'note', 'ملاحظة اليوم', e, textOf(e));
  for (const t of s.tasks) {
    if (t?.link?.kind === 'penalty') continue; // مشتقّة من حكم اليوم
    if (!t || typeof t.title !== 'string') throw new Error('invalid');
    const { log, skip, ...fields } = t;
    add('task', '', t.id, 'مهمة · ' + t.title, fields,
      [t.title, t.date || 'بلا موعد', t.time, t.done ? 'منجزة' : 'مفتوحة', t.notes].filter(Boolean).join(' · '));
    for (const day of new Set([...Object.keys(log || {}), ...Object.keys(skip || {})])) {
      add('repeat', day, t.id, 'تكرار · ' + t.title, { log: log?.[day], skip: skip?.[day] }, log?.[day]?.done ? 'تمّت' : 'تخطّي');
    }
  }
  return map;
}

export function compareRecords(here, there) {
  const a = index(here), b = index(there);
  const rows = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(key), y = b.get(key), r = y || x;
    let group = !x ? 'missing' : !y ? 'local' : equal(x.data, y.data) ? 'same' : 'conflict';
    let blocked = '';
    if (y && ['commit','rules'].includes(r.type)) {
      const cid = here.commitLog?.[r.day]?.verdict?.cid || here.commitment?.id;
      if (!cid || (y.data.cid || there.commitment?.id) !== cid || r.day < here.commitment?.startDate)
        blocked = 'تعهّد آخر أو غير معروف';
      else if (r.type === 'rules' && x) blocked = 'نحتفظ بشروط الجهاز ونحسب النتيجة من البنود المختارة';
      else if (r.type === 'rules' && (!['done','broken'].includes(y.data.v) || y.data.items.some(i => !safe(i?.id)))) blocked = 'شروط غير مكتملة';
      else if (r.type === 'commit' && r.id === PRAYERS_REQ && PRAYERS.some(k => here.prayers.log[r.day]?.[k])) blocked = 'اختر الصلوات فرادى';
    }
    if (r.type === 'habit' && !here.habits.some(h => h.id === r.id)) blocked = 'العادة غير موجودة على الجهاز';
    if (r.type === 'prayer' && y?.data.status === 'qada' && (!validDay(y.data.paidDay) || y.data.paidDay < r.day
      || y.data.paidDay > logicalToday() || !Number.isFinite(y.data.at))) blocked = 'قضاء بلا سجل موثوق';
    if (r.type==='fast' && y?.data?.debited && !x?.data?.debited && !here.qada?.fasts) blocked='لا يوجد يوم قضاء متاح للخصم';
    if (r.type !== 'task' && r.type !== 'repeat' && !(r.type==='fast' && y?.data?.status==='planned') && r.day > logicalToday()) blocked = 'تاريخ مستقبلي';
    rows.push({ ...r, group, blocked, here: x?.label, there: y?.label, before: x?.data });
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day));
}

function importPrayer(s, r, today) {
  const { day, id, data } = r;
  if (data.status !== 'qada') return changePrayer(s, day, id, data.status, today);
  const payment = received(s, id, day);
  if (payment) {
    payment.at = data.at; payment.paidDay = data.paidDay;
    setPoints(s, 'qada:' + payment.id, 2, 'قضاء', data.paidDay);
    return;
  }
  // القضاء المنقول قديم، فلا نخصم من الرصيد اليدوي غير المؤرخ على هذا الجهاز.
  const auto = !!s.qada.auto?.[day + ':' + id], prev = s.prayers.log[day]?.[id] || null;
  changePrayer(s, day, id, 'qada', today);
  const pid = uid('qp');
  (s.qada.payments ||= {})[pid] = { id: pid, kind:id, day, prev, auto, debit:auto, at:data.at, paidDay:data.paidDay };
  setPoints(s, 'qada:' + pid, 2, 'قضاء', data.paidDay);
}

function applyRows(s, rows, today) {
  const touched = new Map();
  function touch(day, key) {
    if (!touched.has(day)) touched.set(day, new Set());
    touched.get(day).add(key);
  }
  for (const r of rows) {
    const { type, day, id } = r;
    const value = structuredClone(r.data);
    if (type === 'task') {
      const i = s.tasks.findIndex(t => t.id === id);
      if (s.tasks[i]?.link?.kind === 'penalty') throw new Error('duplicate');
      const t = { ...value, log: s.tasks[i]?.log || {}, skip: s.tasks[i]?.skip || {} };
      if (i < 0) s.tasks.push(t); else s.tasks[i] = t;
      if (!t.recur) setPoints(s, 'task:' + id, t.done ? t.priority ? POINTS.taskImportant : POINTS.task : 0, t.title, t.doneDay || t.date || today);
    } else if (type === 'prayer') {
      importPrayer(s, r, today);
      touch(day, PRAYERS_REQ);
    } else if (type === 'rules') {
      const e = (s.commitLog[day] ||= {});
      e.verdict = value;
      for (const item of value.items) touch(day, item.id);
    } else if (type === 'commit') {
      const e = (s.commitLog[day] ||= {});
      for (const name of ['checks','scores','values']) {
        e[name] ||= {};
        if (Object.hasOwn(value, name)) e[name][id] = value[name]; else delete e[name][id];
      }
      touch(day, id);
    } else if (type === 'habit') {
      (s.habitLog[day] ||= {})[id] = value;
      const habit = s.habits.find(h => h.id === id);
      const threshold = s.commitment?.passThreshold || s.settings.passThreshold || 0.6;
      setPoints(s, 'habit:' + day + ':' + id, habitEntryScore(value, habit) >= threshold ? POINTS.habit : 0, habit.name, day);
      touch(day, id);
    } else if (type === 'adhkar') {
      (s.adhkar.log[day] ||= {})[id] = value;
      if (s.dayMarks?.[day]) delete s.dayMarks[day]['adhkar:'+id];
      for (const k of ['checks','scores']) if(s.commitLog[day]?.[k]) delete s.commitLog[day][k]['adhkar:'+id];
      setPoints(s, 'adhkar:' + day + ':' + id, value.done ? POINTS.adhkar : 0, 'أذكار', day);
      touch(day, 'adhkar:' + id);
    } else if (type === 'quran') {
      if (!Number.isSafeInteger(value?.pages) || value.pages < 0) throw new Error('invalid');
      s.quran.log[day] = value;
      const prefix = 'quran:' + day + ':';
      s.rewards.ledger = s.rewards.ledger.filter(x => !x.k?.startsWith(prefix));
      setPoints(s, prefix + (value.to || 'merged'), value.pages * POINTS.quranPage, 'ورد القرآن', day);
      touch(day, id);
    } else if (type === 'fast') {
      applyFast(s,day,value);
    } else if (type === 'note') s.dayNotes[day] = value;
  }
  for (const r of rows.filter(x => x.type === 'repeat')) {
    const t = s.tasks.find(x => x.id === r.id);
    if (!t?.recur) throw new Error('parent');
    for (const k of ['log','skip']) {
      t[k] ||= {};
      if (r.data[k] != null) t[k][r.day] = structuredClone(r.data[k]); else delete t[k][r.day];
    }
    setPoints(s, 'task:' + t.id + ':' + r.day, r.data.log?.done ? t.priority ? POINTS.taskImportant : POINTS.task : 0, t.title, r.day);
  }
  for (const [day, ids] of touched) {
    correctDay(s, day, [...ids], today);
    if (s.commitLog[day]?.verdict) settleDay(s, day, today);
  }
}

function totals(s) {
  return {
    days: new Set([...Object.keys(s.commitLog), ...Object.keys(s.prayers.log), ...Object.keys(s.habitLog), ...Object.keys(s.adhkar.log),
      ...Object.keys(s.quran.log), ...Object.keys(s.fasting.log), ...Object.keys(s.dayNotes)]).size,
    complete: Object.values(s.commitment?.closed || {}).filter(x => x === 'done').length,
    points: s.rewards.ledger.reduce((n, x) => n + x.p, 0),
    penalties: s.tasks.filter(t => t.link?.kind === 'penalty' && !t.done).length,
    tasks: s.tasks.filter(t => t.link?.kind !== 'penalty').length,
    fasts: s.qada.fasts || 0,
    qada: Object.values(prayerBalance(s,logicalToday()).prayers).reduce((a,b) => a + b, 0),
  };
}

export function previewMerge(source, selected) {
  if (!isBackup(source)) throw new Error('invalid');
  const current = store.state;
  const rows = compareRecords(current, source.data).filter(r => selected.has(r.key));
  if (!rows.length || rows.length !== selected.size || rows.some(r => r.blocked || !['missing','conflict'].includes(r.group))) throw new Error('changed');
  const next = structuredClone(current), day = logicalToday();
  applyRows(next, rows, day);
  return { before: totals(current), after: totals(next), rows, next, day, version: store.version };
}

// نسختا الرجوع مستقلتان عن قائمة اللقطات اليومية التي تدور تلقائياً.
async function keepPair(id, current, source) {
  const key = 'merge:' + id;
  const pair = { current, source };
  if (await kvSet(key, pair, { onlyIfMissing: true, verify: true }) !== true) throw new Error('snapshot');
  const check = await kvGetStrict(key);
  if (JSON.stringify(check) !== JSON.stringify(pair)) throw new Error('snapshot');
}
export async function originals(id) {
  const pair = await kvGetStrict('merge:' + id);
  if (!isBackup(pair?.current) || !isBackup(pair?.source)) throw new Error('snapshot');
  return pair;
}
export async function commitMerge(source, preview) {
  if (store.state.mergeReview || driveCfg().busy || store.version !== preview.version || logicalToday() !== preview.day) throw new Error('changed');
  const id = uid('merge'), current = backupPayload();
  await store.checkedEdit(s => {
    Object.assign(s, preview.next);
    s.mergeReview = { id, at: Date.now(), count: preview.rows.length };
    s.mergeHistory = [...(s.mergeHistory || []), s.mergeReview];
  }, { beforeWrite: () => keepPair(id, current, source) });
  clearPendingSync();
}
export async function finishReview(undo) {
  const review = store.state.mergeReview;
  if (!review) throw new Error('changed');
  if (!undo) {
    await store.checkedEdit(s => { delete s.mergeReview; });
    approveRemoteReview();
    return;
  }
  const pair = await originals(review.id);
  if (store.state.mergeReview?.id !== review.id) throw new Error('changed');
  const id = uid('undo'), current = backupPayload();
  await store.checkedEdit(s => {
    const history = [...s.mergeHistory, { id, at: Date.now(), undo: true }];
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, structuredClone(pair.current.data), { mergeHistory: history, mergeReview: { id, at: Date.now(), undo: true } });
  }, { beforeWrite: () => keepPair(id, current, pair.source) });
  clearPendingSync();
}
