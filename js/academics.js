// بيانات الفصل اختيارية. تبقى نتائج الإصدارات القديمة محفوظة حتى يربطها صاحبها ببند.
import { toMin, fromMin, parseISO, time12, addDays } from './dates.js';

export const parts = { theory:'نظري', lab:'عملي' };
export const slots = { first:'الاختبار الأول', second:'الاختبار الثاني', combined:'الاختبار الأول والثاني', activity:'نشاط', final:'الامتحان النهائي', extra:'بند إضافي' };
export const states = { upcoming:'قادمة', running:'جارية', manual:'تأكيد التقديم', pending:'بانتظار العلامة', graded:'صدرت النتيجة', absent:'غياب', cancelled:'ملغاة' };
export const workStates = { todo:'مطلوب', doing:'قيد التنفيذ', ready:'جاهز', sent:'سُلّم', redo:'يحتاج تعديلًا' };
export const rounded = n => Math.round(n * 10000) / 10000;
export const number = v => v == null || String(v).trim() === '' ? null : Number(v);
export const courseOf = s => s?.course || {};
export const termOf = s => courseOf(s).term || 'الفصل الحالي';
export const section = (course,part) => course?.[part] || {};
export const subjectFor = (s,e) => s.subjects.find(x => x.id === e.subjectId);
export function replaced(e,course){
  return section(course,e.part).merged ? ['first','second'].includes(e.slot) : e.slot==='combined';
}
export function active(s,e){
  const sj=subjectFor(s,e);
  return !!sj&&!sj.archived&&!replaced(e,sj.course);
}
export const isWork = e => e.recordType === 'assignment';
export const recordLabel = e => isWork(e) ? e.title : e.label || slots[e.slot] || 'مذاكرة';
export const examTime = e => {
  const d=parseISO(e.date);
  d.setHours(0,0,0,0);
  d.setMinutes(e.time ? toMin(e.time) : 1440);
  return d.getTime();
};
export const endTime = e => e.time && e.duration > 0 ? fromMin(toMin(e.time)+Number(e.duration)) : '';
export const timeRange = e => e.time ? [time12(e.time),endTime(e) && time12(endTime(e))].filter(Boolean).join(' – ') : '';
export const byDate = (a,b) => examTime(a)-examTime(b);
export function examState(e,now=Date.now()) {
  if (e.status === 'cancelled' || e.status === 'absent') return e.status;
  if (number(e.grade) != null) return 'graded';
  if (e.status === 'taken') return 'pending';
  const start=examTime(e);
  if (now < start) return 'upcoming';
  if (!e.time || !(e.duration > 0)) return 'manual';
  return now < start+e.duration*60000 ? 'running' : 'pending';
}
export const preparing = (s,e,now) => active(s,e) && examState(e,now)==='upcoming';
export const scheduled = (s,e,now) => active(s,e) && ['upcoming','running'].includes(examState(e,now));
export const records = (s,id) => [...s.exams,...(s.assignments||[])].filter(e=>e.subjectId===id);
export const waiting = e => isWork(e) ? e.status==='sent' && e.outOf>0 && number(e.grade)==null : ['manual','pending'].includes(examState(e));
export const cancelled = e => !isWork(e) && ['cancelled','absent'].includes(e.status);
export function belongs(e,course) {
  if (!parts[e.part] || !e.slot || cancelled(e)) return false;
  return !replaced(e,course);
}
export function fieldsFor(cfg) {
  return [...(cfg.merged ? ['combined'] : ['first','second']), 'activity', ...Object.keys(cfg.custom||{}), 'final'];
}
export const slotLabel = (cfg,key) => cfg.custom?.[key] || slots[key] || 'بند';
export function breakdown(s,sj,part,exclude=null) {
  const cfg=section(sj.course,part), cap=number(cfg.cap);
  const entries=records(s,sj.id).filter(e=>e.id!==exclude && e.part===part && belongs(e,sj.course));
  const rows=fieldsFor(cfg).map(key=>{
    const record=entries.find(e=>e.slot===key);
    return {key,label:slotLabel(cfg,key),record,max:number(cfg[key]) ?? number(record?.outOf)};
  });
  for(const record of entries.filter(e=>e.slot==='extra')) rows.push({key:record.id,record,label:recordLabel(record),max:number(record.outOf)});
  const used=rounded(rows.filter(x=>x.key!=='final').reduce((n,x)=>n+(x.max||0),0));
  const final=rows.find(x=>x.key==='final');
  if(cap!=null) final.max=rounded(cap-used);
  const earned=rounded(entries.reduce((a,e)=>a+(number(e.grade)||0),0));
  const marked=entries.filter(e=>number(e.grade)!=null).length;
  return {rows,cap,used,earned,marked,final:final.max};
}
export function report(s,sj) {
  const theory=breakdown(s,sj,'theory'),lab=breakdown(s,sj,'lab');
  return {theory,lab,earned:rounded(theory.earned+lab.earned),marked:theory.marked+lab.marked,
    total:theory.cap==null && lab.cap==null ? null : rounded((theory.cap||0)+(lab.cap||0)),
    separate:records(s,sj.id).filter(e=>!belongs(e,sj.course))};
}
export function validateCourse(s,sj) {
  const c=courseOf(sj);
  for(const n of [c.credits,c.rate,c.travel]) if(n!=null && (!Number.isFinite(n)||n<0)) return 'تحقّق من الساعات والسعر ودقائق الطريق.';
  for(const part of Object.keys(parts)){
    const cfg=section(c,part), r=breakdown(s,sj,part);
    if(r.cap!=null && (!Number.isFinite(r.cap)||r.cap<0)) return 'تحقّق من سقف '+parts[part]+'.';
    if(r.cap!=null && r.used>r.cap) return 'توزيع '+parts[part]+' يتجاوز السقف بمقدار '+rounded(r.used-r.cap)+'.';
    const entries=records(s,sj.id).filter(e=>e.part===part && belongs(e,c));
    const ids=new Set();
    for(const e of entries){
      if(e.slot!=='extra' && ids.has(e.slot)) return 'البند مربوط بسجل آخر. اختر بندًا مختلفًا.';
      ids.add(e.slot);
    }
    for(const row of r.rows){
      if(row.max!=null && (!Number.isFinite(row.max)||row.max<0)) return 'تحقّق من علامة '+row.label+'.';
      const e=row.record;
      if(!e) continue;
      if(row.max===0) return 'لم تتبقَّ علامة لبند '+row.label+'.';
      for(const v of [number(e.grade),number(e.prediction)]) if(v!=null && (!Number.isFinite(v)||v<0||row.max==null||v>row.max)) return 'تحقّق من النتيجة والتوقّع لبند '+row.label+'.';
    }
  }
  return '';
}
// مرجع الحد الأعلى هو توزيع المادة. نحدّث النسخة المعروضة بالمذاكرة كي تتطابق المشاركة معه.
export function reconcile(s,sj) {
  const err=validateCourse(s,sj);
  if(err) throw new Error(err);
  for(const part of Object.keys(parts)) for(const row of breakdown(s,sj,part).rows){
    if(row.record && row.max!=null) row.record.outOf=row.max;
  }
}
export function putRecord(s,e) {
  const sj=subjectFor(s,e);
  if(!sj) throw new Error('تعذّر العثور على المادة.');
  const list=isWork(e)?s.assignments:s.exams;
  const i=list.findIndex(x=>x.id===e.id),before=list[i];
  if(e.slot && !['extra',...fieldsFor(section(sj.course,e.part))].includes(e.slot) && !replaced(e,sj.course)) throw new Error('البند غير موجود في توزيع المادة.');
  if(!e.date || !Number.isFinite(examTime(e))) throw new Error('حدّد التاريخ.');
  if(e.outOf!=null && (!Number.isFinite(e.outOf)||e.outOf<=0)) throw new Error('العلامة العظمى لازم تكون موجبة.');
  for(const v of [e.grade,e.prediction]) if(v!=null && (!Number.isFinite(Number(v))||v<0||e.outOf==null||+v>e.outOf)) throw new Error('العلامة والتوقّع بين صفر والحد الأعلى.');
  if(i<0) list.push(e);else list[i]=e;
  if(before && before.subjectId!==e.subjectId){
    const prev=subjectFor(s,before);
    if(prev) reconcile(s,prev);
  }
  reconcile(s,sj);
}
export function workAlerts(s,day) {
  return (s.assignments||[]).filter(e=>active(s,e)&&e.status!=='sent').sort(byDate).flatMap(e=>{
    if(day>e.date)return [{e,label:'تأخّر التسليم'}];
    if(day===e.date)return [{e,label:e.carry?'خذه معك':'تسليم اليوم'}];
    if(e.prepare!=null && e.status!=='ready' && day>=addDays(e.date,-e.prepare))return [{e,label:'حضّر التكليف'}];
    return [];
  });
}
