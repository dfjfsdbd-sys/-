// لكل (يوم منطقي، قائمة) عدّادات مستقلة وأهداف لا تتغيّر عند تعديل الإعدادات.
import { store } from './store.js';
import { ADHKAR_LISTS, ADHKAR_ORDER } from './data/adhkar.js';
import { addDays } from './dates.js';
import { logicalToday } from './prayer.js';
import { adhkarScore, correctDay, setPoints } from './settlement.js';
import { POINTS } from './rewards.js';
import { validDay } from './qada.js';

export function adhkarSettings(id) {
  const st = store.state.adhkar.lists?.[id] || {};
  const def = { enabled: id === 'morning' || id === 'evening' || id === 'sleep', core: false };
  return { ...def, ...st };
}
function baseList(id) {
  const base = ADHKAR_LISTS[id];
  if (!base) {
    const c = (store.state.adhkar.custom || []).find((x) => x.id === id);
    return c ? { ...c, custom: true } : null;
  }
  const edits = store.state.adhkar.edits?.[id] || {};
  const items = base.items.filter((x) => !edits.hidden?.includes(x.id)).map((x) => ({ ...x, count: edits.counts?.[x.id] ?? x.count }))
    .concat(edits.extra || []);
  return { ...base, items, image: adhkarSettings(id).image || null };
}
export function allAdhkarLists() {
  return [...ADHKAR_ORDER.map((id) => adhkarList(id)), ...(store.state.adhkar.custom || []).map((c) => ({ ...c, custom: true }))];
}

const entry = (day,id) => store.state.adhkar.log?.[day]?.[id];
const positive = v => Number.isSafeInteger(v) && v > 0;
function itemsFor(id, day, base) {
  const targets = entry(day,id)?.targets;
  const versions = store.state.adhkar.edits?.[id]?.versions || {};
  const effective = Object.keys(versions).filter(d => d <= day).sort().pop();
  const counts = versions[effective] || {};
  return base.map(item => {
    const n = targets?.[item.id] ?? counts[item.id] ?? item.count;
    return { ...item, count: positive(n) ? n : 1 };
  });
}
export function adhkarList(id, day = logicalToday()) {
  const list = baseList(id);
  if (!list) return null;
  return { ...list, items: itemsFor(id,day,list.items || []) };
}
export function setAdhkarTarget(id, key, n) {
  if (!positive(n) || n > 9999) throw new Error('invalid-count');
  const tomorrow = addDays(logicalToday(),1);
  const list = adhkarList(id,tomorrow);
  if (!list?.items.some(x=>x.id===key)) throw new Error('unknown');
  return store.checkedEdit(s=>{
    const edits = (s.adhkar.edits ||= {})[id] ||= {};
    (edits.versions ||= {})[tomorrow] = Object.fromEntries(list.items.map(x=>[x.id,x.id===key?n:x.count]));
  });
}

export const adhkarDone = (day,id) => !!entry(day,id)?.done;
export function loadAdhkarSession(day,id) {
  const e = entry(day,id);
  if (!e?.done) return { ...e?.counts };
  return Object.fromEntries(adhkarList(id,day).items.map(x=>[x.id,x.count]));
}
export function adhkarProgress(day,id) {
  const e = entry(day,id), list = adhkarList(id,day);
  const counts = e?.counts || {};
  const total = Object.keys(e?.targets || {}).length || list?.items.length || 0;
  const fraction = adhkarScore(e);
  const completed = Math.round(fraction * total);
  const started = !!e?.done || Object.values(counts).some(n=>n>0);
  const next = !e?.done && list?.items.find(x=>(counts[x.id]||0)<x.count);
  const current = next && counts[next.id] || 0;
  const detail = completed+' من '+total;
  return { total,completed,started,done:!!e?.done, fraction, next, current, detail,
    state: e?.done?'كامل':started?'جزئي':'لم يبدأ',
    resume: next && current ? 'تابع من '+current+' من '+next.count : 'باقي '+(total-completed) };
}
export function adhkarWeek(day,id) {
  const days = Array.from({length:7},(_,i)=>addDays(day,-i)).map(d=>({day:d,...adhkarProgress(d,id)}));
  const full = days.filter(x=>x.done).length;
  const partial = days.filter(x=>x.started&&!x.done).length;
  return {days,full,partial,empty:7-full-partial,average:Math.round(100*days.reduce((n,x)=>n+x.fraction,0)/7)};
}

function buildEntry(day,id,counts,history) {
  const list = adhkarList(id,day);
  if (!list?.items.length || !validDay(day) || day > logicalToday()) throw new Error('invalid-list');
  const targets = Object.fromEntries(list.items.map(x=>[x.id,x.count]));
  const clean = {};
  for (const [key,n] of Object.entries(targets)) {
    if (positive(counts[key])) clean[key] = Math.min(counts[key],n);
  }
  const done = Object.keys(targets).every(k=>clean[k]===targets[k]);
  return { targets,counts:clean,history,done,at:Date.now() };
}
function put(s,day,id,value) {
  const key = 'adhkar:'+id, e = s.commitLog[day];
  (s.adhkar.log[day] ||= {})[id] = value;
  if (e?.checks) delete e.checks[key];
  if (e?.scores) delete e.scores[key];
  if (s.dayMarks?.[day]) delete s.dayMarks[day][key];
  setPoints(s,'adhkar:'+day+':'+id,value.done?POINTS.adhkar:0,baseList(id)?.name || 'أذكار',day);
  correctDay(s,day,[key],logicalToday());
}
// النقر السريع يحدّث السجل فوراً. نجمع تحديث الصفحات خلف القارئ، ونكتب خلال الجلسة الطويلة.
let refreshTimer, lastWrite = 0;
export function finishAdhkarSession() {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
    if (!store.locked) store.update(()=>{});
  }
  return store.flush();
}
export function saveAdhkarSession(day,id,counts,lastKey) {
  const old=entry(day,id), history = lastKey ? [...(old?.history || [])] : [];
  if (lastKey) {
    const tail = history.at(-1);
    if (tail?.id===lastKey) history[history.length-1]={id:lastKey,n:tail.n+1};
    else history.push({id:lastKey,n:1});
  }
  const value = buildEntry(day,id,counts,history.slice(-150));
  const silent = !!lastKey && !value.done && day===logicalToday();
  if (store.locked) return false;
  store.update(s=>put(s,day,id,value),{silent});
  clearTimeout(refreshTimer);
  refreshTimer=null;
  if (silent) {
    refreshTimer=setTimeout(finishAdhkarSession,200);
    if (Date.now()-lastWrite>=900) { lastWrite=Date.now(); store.flush(); }
  } else store.flush();
  return true;
}
export function setAdhkarDone(day,id,done=true) {
  const counts = done ? Object.fromEntries(adhkarList(id,day).items.map(x=>[x.id,x.count])) : {};
  return saveAdhkarSession(day,id,counts);
}
export function lastAdhkarTap(day,id) {
  const e=entry(day,id);
  const key=e?.history?.at(-1)?.id;
  if(!key || !e.counts?.[key]) return null;
  return {key,count:e.counts[key],target:e.targets[key]};
}
export function undoAdhkarTap(day,id) {
  const tap=lastAdhkarTap(day,id);
  if (!tap) return;
  const {key,count}=tap;
  const history=structuredClone(entry(day,id).history);
  if (--history.at(-1).n<=0) history.pop();
  const value=buildEntry(day,id,{...loadAdhkarSession(day,id),[key]:count-1},history);
  return store.checkedEdit(s=>put(s,day,id,value));
}
// إتمام يدوي لمن قرأ خارج القارئ والتصفير، مع استرجاع الأعداد الأصلية عند التراجع.
export async function replaceSession(day,id,complete=false) {
  const previous=structuredClone(entry(day,id));
  const counts=complete ? Object.fromEntries(adhkarList(id,day).items.map(it=>[it.id,it.count])) : {};
  const replacement=buildEntry(day,id,counts,[]);
  await store.checkedEdit(s=>put(s,day,id,replacement));
  return async()=>{
    if (JSON.stringify(entry(day,id))!==JSON.stringify(replacement)) throw new Error('changed');
    await store.checkedEdit(s=>put(s,day,id,previous || buildEntry(day,id,{},[])));
  };
}

export const resetAdhkar=(day,id)=>replaceSession(day,id,false);

// التوافق مع الجلسة الوحيدة في 3.2.0. لا نكتب فوق أي إدخال محفوظ ولا نحذف النسخة القديمة.
export async function importLastSession() {
  let session;
  try { session=JSON.parse(localStorage.getItem('manz:adhkarSession')); } catch { return; }
  if (!session || store.state.adhkar.legacySessionImported) return;
  const {day,id,counts}=session;
  if (typeof day!=='string'||!validDay(day)||day>logicalToday()||typeof id!=='string'||!counts||
      (!Object.hasOwn(ADHKAR_LISTS,id) && !store.state.adhkar.custom?.some(x=>x.id===id)) || entry(day,id)) return;
  const value=buildEntry(day,id,counts,[]);
  if (!Object.keys(value.counts).length) return;
  await store.checkedEdit(s=>{put(s,day,id,value);s.adhkar.legacySessionImported=true});
}
