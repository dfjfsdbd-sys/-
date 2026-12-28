import { active,examTime,examState,preparing,byDate,subjectFor } from './academics.js';
import { busyBlocks,sleepTimes } from './sleep.js';
import { periodsFor } from './prayer.js';
import { parseISO,toMin,time12 } from './dates.js';
// اقتراحات للفراغ: من مكتبتك، مرتّبة حسب الأهم (المذاكرة القريبة، الحفظ، السلاسل، الكتب، التمرين، الورد)
import { store } from './store.js';
import { daysBetween, inDaysText, countText } from './dates.js';
import { tintHex } from './icons.js';
import { makeLink } from './libitems.js';
import { tasksOn } from './tasks.js';
import { hifzToday, pagesLabel } from './hifz.js';
import { plannedWorkout, workoutsOn } from './sport.js';
import { wirdToday } from './worship.js';
import { qada, QADA_PRAYERS, qadaPrayersTotal } from './fasting.js';
import { PRAYER_NAMES } from './prayer.js';

const EXAM_NAMES = { quiz: 'المذاكرة', final: 'الامتحان', practical: 'العملي', pop: 'الكويز', oral: 'الشفهي' };

// أول فراغ متصل بعد استبعاد الطريق والعمل والمواعيد.
export function studyWindow(day,k,from,budget){
  const s=store.state,period=periodsFor(day)[k];
  let start=Math.max(period.from,from??period.from),end=period.to;
  if(k==='isha'&&sleepTimes(day).bed>start)end=Math.min(end,sleepTimes(day).bed);
  const blocks=busyBlocks(day);
  for(const e of [...s.exams,...s.assignments]){
    if(e.date!==day||!e.time||!active(s,e)||['sent','cancelled','absent','taken'].includes(e.status)||e.grade!=null)continue;
    const t=toMin(e.time),travel=subjectFor(s,e)?.course?.travel||0;
    blocks.push({from:t-travel,to:t+(e.duration||0)});
  }
  for(const task of tasksOn(day))if(task.time&&!task.done)blocks.push({from:toMin(task.time),to:toMin(task.time)+Math.max(1,task.estimate||0)});
  for(const b of blocks.sort((a,b)=>a.from-b.from)){
    if(b.to<=start)continue;
    if(b.from-start>=5){end=Math.min(end,b.from);break}
    start=Math.max(start,b.to);
  }
  const date=parseISO(day);date.setHours(0,start,0,0);
  return {start:date.getTime(),minutes:Math.max(0,Math.min(budget,end-start)),later:start>(from??period.from)};
}
export function studySuggestions(s,day,minutes,start,planned=new Set()){
  if(minutes<5)return [];
  const exams=s.exams.filter(e=>preparing(s,e,start)).sort(byDate);
  const nearby=exams.filter(e=>daysBetween(day,e.date)<=10);
  const candidates=[],seen=new Set(planned);
  function add(sj,l,e){
    if(!l||seen.has(l.id))return;
    const available=e?Math.min(minutes,Math.floor((examTime(e)-start)/60000)-(sj.course?.travel||0)):minutes;
    if(available<5)return;
    const review=!e;
    const target=review?20:Math.max(5,Math.ceil((l.estimate||l.minutes||45)*(l.mastery>=50?0.65:1))-(l.resumeMinutes||0));
    const est=Math.min(target,available,45),questions=est>=20?5:0;
    const verb=review?'راجع':l.resumeMinutes||l.mastery?'كمّل':'ادرس';
    const title=verb+' '+sj.name+' · '+l.title;
    const why=review?'مراجعة بعد الاختبارات':(EXAM_NAMES[e.kind]||'اختبار')+' '+inDaysText(daysBetween(day,e.date))+(e.time?' · '+time12(e.time):'');
    const key='l:'+l.id;
    const sub=(est-questions)+' د '+(review?'مراجعة':'دراسة')+(questions?' + 5 د أسئلة':'');
    const task={title,tag:'study',estimate:est,studyBlock:{examId:e?.id||null,questions,review},link:makeLink('study',sj.id,l.id)};
    candidates.push({key,kind:'study',title,sub,why,est,task,c:tintHex(sj.color||'sky'),ic:sj.icon||'grad'});
    seen.add(l.id);
  }
  const difficulty=sj=>({hard:2,normal:1,easy:0})[sj.course?.difficulty]??1;
  const subject=e=>subjectFor(s,e);
  const rank=l=>l.resumeMinutes?2:l.mastery>0?1:0;
  for(const e of nearby.sort((a,b)=>byDate(a,b)||difficulty(subject(b))-difficulty(subject(a)))){
    const sj=subject(e);
    const pending=sj.lectures.filter(l=>e.lectureIds?.includes(l.id)&&(l.mastery||0)<75).sort((a,b)=>rank(b)-rank(a));
    for(const l of pending)add(sj,l,e);
  }
  if(!exams.length && !s.exams.some(e=>active(s,e)&&examState(e,start)==='running')){
    const review=[];
    for(const e of s.exams.filter(e=>active(s,e)&&['graded','pending'].includes(examState(e,start)))){
      for(const l of subject(e).lectures)if(e.lectureIds?.includes(l.id)&&l.last!==day)review.push([subject(e),l]);
    }
    review.sort((a,b)=>(a[1].mastery||0)-(b[1].mastery||0)||difficulty(b[0])-difficulty(a[0]));
    for(const [sj,l] of review)add(sj,l,null);
  }
  return candidates.filter(x=>(s.settings.studyLater?.[x.key]||0)<=Date.now());
}
export function suggestionsFor(day,minutes=45,start=Date.now()) {
  const s = store.state;
  const out = [];
  const planned = new Set(s.tasks.filter((t) => t.link?.unitId && !t.done && (!t.date || t.date >= day)).map((t) => t.link.unitId));
  const todayTasks = tasksOn(day);
  // 0. القضاء: إذا عليك صلوات، أول شي (صلاتين بالكتير بكل مرة)
  const qTotal = qadaPrayersTotal();
  if (qTotal && s.settings.qadaSuggest !== false) {
    const qp = qada().prayers;
    const picks = [];
    for (const k of QADA_PRAYERS) for (let i = 0; i < (qp[k] || 0) && picks.length < 2; i++) picks.push(k);
    const names = [...new Set(picks)].map((k) => PRAYER_NAMES[k]);
    const title = picks.length === 1 ? `قضاء صلاة ${names[0]}` : names.length === 1 ? `قضاء صلاتين ${names[0]}` : `قضاء صلاتين: ${names.join(' و')}`;
    out.push({ key: 'qada', c: '#f08a8a', ic: 'rotate-left', title, sub: `عليك ${countText(qTotal, ['صلاة', 'صلاتين', 'صلوات', 'صلاة'])} · ${picks.length * 5} د`, est: picks.length * 5, go: 'qada' });
  }
  const study=studySuggestions(s,day,minutes,start,planned);
  out.unshift(...study.filter(x=>!x.task.studyBlock.review));
  out.push(...study.filter(x=>x.task.studyBlock.review));
  // 2. الحفظ المستحق
  const hz = hifzToday(day);
  if (hz && !hz.done) {
    const pages = !hz.log.new && hz.portion ? hz.portion.pages : !hz.log.near && hz.near.length ? hz.near : hz.far;
    if (pages?.length) out.push({ key: 'hifz', c: '#35b791', ic: 'brain', title: !hz.log.new && hz.portion ? 'الحفظ الجديد' : 'مراجعة الحفظ', sub: `${pagesLabel(pages).names} · ${!hz.log.new && hz.portion ? 20 : 10} د`, est: !hz.log.new && hz.portion ? 20 : 10, go: '#/tracks/hifz' });
  }
  // 3. فقه النفس والسلاسل: الحلقة الجاية
  for (const x of [...(s.series || [])].sort((a, b) => (a.kind === 'self' ? -1 : 0) - (b.kind === 'self' ? -1 : 0))) {
    const ep = (x.episodes || []).find((e) => !e.done && !e.listenOnly && !planned.has(e.id));
    if (!ep || out.filter((o) => o.kind === 'series').length >= 2) continue;
    const mins = ep.duration ? Math.max(10, Math.round(ep.duration / 60)) : 30;
    out.push({ key: `e:${ep.id}`, kind: 'series', c: tintHex(x.color || (x.kind === 'self' ? 'violet' : 'rose')), ic: x.kind === 'self' ? 'spa' : 'clapper', title: `${x.name}: ${ep.title}`, sub: `حلقة · ${mins} د`, est: mins, task: { title: `${x.name}: ${ep.title}`, tag: x.kind === 'self' ? 'self' : 'series', link: makeLink(x.kind === 'self' ? 'self' : 'series', x.id, ep.id), estimate: mins } });
  }
  // 4. كتاب بالصفحات
  const bk = (s.books || []).find((b) => b.mode === 'pages' && (!b.totalPages || (b.pagesRead || 0) < b.totalPages) && !todayTasks.some((t) => t.link?.itemId === b.id));
  if (bk) out.push({ key: `b:${bk.id}`, c: tintHex(bk.color || 'brown'), ic: 'book', title: `${bk.name}: 15 صفحة`, sub: 'قراءة · 20 د', est: 20, task: { title: `${bk.name}: 15 صفحة`, tag: 'book', link: makeLink('book', bk.id), pages: 15, estimate: 20 } });
  // 5. تمرين اليوم
  const pw = plannedWorkout(day);
  if (pw && !workoutsOn(day).length) out.push({ key: 'workout', c: '#e0705f', ic: 'dumbbell', title: `تمرين: ${pw.day.name}`, sub: `${countText(pw.day.exercises.length, ['تمرين', 'تمرينين', 'تمارين', 'تمرين'])} · 35 د`, est: 35, go: '#/tracks/sport' });
  // 6. الورد الباقي
  const w = wirdToday(day);
  if ((s.quran.plan || s.quran.core) && !w.done) { const left = Math.max(1, w.target - w.read); out.push({ key: 'wird', c: '#35b791', ic: 'quran', title: `ورد القرآن: ${left} صفحة`, sub: `ص ${w.from + w.read} ← ${w.to} · ${Math.round(left * 1.5)} د`, est: Math.round(left * 1.5), go: 'khatma' }); }
  return out;
}

// «عبّيلي الفراغ»: اللي بيوسع بالوقت من الاقتراحات اللي بتصير مهام
export function fillPlan(list, freeMin) {
  const out = [];
  let left = freeMin;
  for (const x of list) { if (!x.task) continue; if (x.est <= left) { out.push(x); left -= x.est; } }
  return out;
}
