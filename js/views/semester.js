import { h,icon,fill,openSheet,toast,confirmSheet,openActions,closeAllSheets } from '../ui.js';
import { store,uid } from '../store.js';
import { shortDate } from '../dates.js';
import { parts,report,records,active,subjectFor,recordLabel,byDate,waiting,examState,states,termOf,workStates,isWork,timeRange,rounded,scheduled,belongs } from '../academics.js';
import { btn,box,head,hint,field,row,pair,actions,group,guardDraft,commitEdit,saveRecord,select,warn } from './course.js';
import { openExam,openExamEdit,EXAM_KINDS } from './exams.js';
import { openWork } from './assignments.js';

export function liveSheet(title,build) {
  let off;
  openSheet(title,(body,close)=>{
    const render=()=>fill(body,build(close,render));
    render();off=store.subscribe(render);
  },{onClose:()=>off?.()});
}
const nameOf=e=>isWork(e)?e.title:e.label||EXAM_KINDS[e.kind]||recordLabel(e);
const show=e=>isWork(e)?openWork(e.id):openExam(e.id);
const score=(n,max)=>String(n??'—')+' / '+(max??'—');
const stat=(value,label)=>box('',h('b',{class:'num',dir:'ltr'},value),h('small',{},label));
const stats=(...items)=>box('cmh-nums acad-stats',...items);
const subjectLink=sj=>{
  window.addEventListener('popstate',()=>{location.hash='#/tracks/subject/'+sj.id},{once:true});
  closeAllSheets();
};
export function openResult(original){
  const d=structuredClone(original),work=isWork(d),sj=subjectFor(store.state,d);
  const initial=d.grade;
  openSheet(work?'نتيجة التكليف':'نتيجة المذاكرة',(body,close)=>{
    const diff=hint('');
    const change=()=>{diff.textContent=d.grade!=null&&d.prediction!=null?'الفرق عن التوقّع '+rounded(d.grade-d.prediction):'التوقّع خاص فيك. المجموع بيتغيّر بس لما تسجّل العلامة المعلنة.'};
    change();
    const save=async()=>{
      if(initial!=null && d.grade==null && !await confirmSheet('إرجاع النتيجة للانتظار؟','تنشال علامة '+initial+' من المجموع وبيضلّ توقّعك محفوظ.','إرجاع للانتظار'))return;
      if(!work)d.status='taken';
      if((d.grade!=null||d.prediction!=null)&&!(d.outOf>0))return warn('حدّد العلامة العظمى أولًا.');
      await saveRecord(d,original,close);
    };
    fill(body,[group(row('grad',sj?.name,nameOf(d)+' · '+shortDate(d.date),null,d.outOf!=null?'من '+d.outOf:null)),
      !belongs(d,sj?.course)?hint('هذا السجل خارج مجموع المادة. تقدر تربطه من التعديل.'):null,
      d.outOf==null?field('العلامة من',d,'outOf','number'):null,
      pair(field('توقّعي · اختياري',d,'prediction','number',change),field('العلامة المعلنة',d,'grade','number',change)),
      diff,actions(close,save,'حفظ النتيجة'),
      initial!=null?btn('إرجاع للانتظار',async()=>{const old=d.grade;d.grade=null;await save();d.grade=old},'btn danger block'):null]);
  },{guard:guardDraft(d)});
}
export function examLifecycle(e,close,refresh){
  const state=examState(e);
  const next=store.state.exams.filter(x=>x.id!==e.id&&scheduled(store.state,x)).sort(byDate)[0];
  const update=async status=>{
    const msg=status==='absent'?'تسجيل غياب؟':status==='cancelled'?'إلغاء المذاكرة؟':status==='taken'?'تأكيد تقديم المذاكرة؟':'إعادة المذاكرة لجدولها؟';
    if(!await confirmSheet(msg,'تبقى المحاضرات ومعلومات المذاكرة محفوظة.','تأكيد',{danger:false}))return;
    if(await saveRecord({...e,status},e))refresh();
  };
  const canMark=['pending','graded'].includes(state);
  const when=[shortDate(e.date),timeRange(e),parts[e.part],e.label,e.outOf?'من '+e.outOf:null].filter(Boolean).join(' · ');
  const edit=()=>{close();setTimeout(()=>openExamEdit(e.id),270)};
  return box('acad-life',
    group(row('clock',state==='pending'?'انتهى الموعد · بانتظار العلامة':states[state],when,null,e.grade!=null?score(e.grade,e.outOf):null),
      canMark&&next?row('grad','الأولوية التالية',subjectFor(store.state,next)?.name+' · '+shortDate(next.date),()=>openExam(next.id)):null),
    e.prediction!=null?hint('توقّعي '+e.prediction+(e.grade!=null?' · الفرق '+rounded(e.grade-e.prediction):'')):null,
    canMark?btn(state==='graded'?'تعديل النتيجة':'التوقّع وتسجيل العلامة',()=>openResult(e),'btn block'):null,
    state==='manual'?hint('ما في نهاية محدّدة. أكّد التقديم ليتسجّل الاختبار بانتظار العلامة.'):null,
    ['absent','cancelled'].includes(state)?btn('إعادة للجدول',()=>update(null),'btn secondary block'):
      state!=='graded'?box('acad-links',
        !canMark?btn('قدّمتها',()=>update('taken'),'link-btn'):null,
        e.status==='taken'?btn('تراجع عن التقديم',()=>update(null),'link-btn'):null,
        btn('تأجيل',edit,'link-btn'),btn('سجّل غياب',()=>update('absent'),'link-btn'),btn('إلغاء الموعد',()=>update('cancelled'),'link-btn')):null);
}
function resultRow(e){
  return row(isWork(e)?'tooth':'clipboard-check',nameOf(e),shortDate(e.date)+' · '+(parts[e.part]||'غير مربوط'),()=>show(e),
    e.grade!=null?score(e.grade,e.outOf):isWork(e)?workStates[e.status]:states[examState(e)],e.grade!=null?'good':'warn');
}
export function openGrades(id){
  liveSheet('علامات المادة',()=>{
    const s=store.state,sj=s.subjects.find(x=>x.id===id);
    if(!sj)return [hint('المادة غير موجودة.')];
    const r=report(s,sj);
    const section=p=>r[p].rows.some(x=>x.record||x.max>0)?[head('القسم '+(p==='theory'?'النظري':'العملي')),group(r[p].rows.filter(x=>x.record||x.max>0).map(x=>
      x.record?resultRow(x.record):row('list',x.label,'لم تسجّل بعد',sj.archived?null:()=>openExamEdit(null,{subjectId:id,part:p,slot:x.key}),score(null,x.max),'')))]:[];
    return [group(row('grad',sj.name,termOf(sj)+' · '+sj.lectures.length+' محاضرة',()=>subjectLink(sj))),
      stats(...['theory','lab'].map(p=>stat(score(r[p].marked?r[p].earned:null,r[p].cap),parts[p])),stat(score(r.marked?r.earned:null,r.total),'المحصّل')),
      ...section('theory'),...section('lab'),
      r.separate.length?[head('خارج المجموع'),hint('السجلات القديمة أو الملغاة والبنود المستبدلة محفوظة هنا.'),group(r.separate.map(resultRow))]:null,
      !r.total?hint('حدّد توزيع العلامات من تعديل المادة.'):null,
      !sj.archived?btn('إضافة تقييم أو نشاط',()=>openExamEdit(null,{subjectId:id,kind:'other'}),'btn secondary block'):null,
      btn('المحاضرات والملفات',()=>subjectLink(sj),'btn secondary block')];
  });
}
function subjectRow(sj){
  const r=report(store.state,sj),n=records(store.state,sj.id).filter(waiting).length;
  return row(sj.icon||'grad',sj.name,[termOf(sj),sj.lectures.length+' محاضرة',n?n+' بانتظار النتيجة':null].filter(Boolean).join(' · '),()=>openGrades(sj.id),score(r.marked?r.earned:null,r.total),n?'warn':'accent');
}
function openArchive(){
  let chosen;
  liveSheet('أرشيف الفصول',(close,render)=>{
    const s=store.state,archived=s.subjects.filter(x=>x.archived);
    if(!archived.length)return [hint('ما في فصول مؤرشفة بعد.')];
    const key=x=>x.archiveId||termOf(x);
    const choices=Object.fromEntries(archived.map(x=>[key(x),x.archiveName||termOf(x)]));
    if(!choices[chosen])chosen=key(archived[0]);
    const list=archived.filter(x=>key(x)===chosen);
    const pending=list.flatMap(x=>records(s,x.id)).filter(waiting).length;
    return [select('الفصل',choices,chosen,v=>{chosen=v;render()}),
      stats(stat(list.length,'مواد'),stat(list.reduce((n,x)=>n+x.lectures.length,0),'محاضرة'),stat(pending,'بانتظار النتيجة')),
      group(list.map(subjectRow)),hint('افتح المادة لعرض الملفات أو تسجيل علامة متأخّرة.'),
      btn('إعادة فتح الفصل',async()=>{
        if(!await confirmSheet('إعادة فتح الفصل؟','تعود المواد للمكتبة دون حذف مواد الفصل الحالي.','إعادة الفتح',{danger:false}))return;
        await commitEdit(st=>{for(const x of st.subjects)if(x.archived&&key(x)===chosen){x.archived=false;delete x.archiveId;delete x.archiveName}},close);
      },'btn secondary block')];
  });
}
function archive(){
  const list=store.state.subjects.filter(x=>!x.archived);
  if(!list.length)return warn('ما في مواد حالية.');
  const d={name:termOf(list[0])};
  let selected=new Set(list.filter(x=>termOf(x)===d.name).map(x=>x.id));
  openSheet('إنهاء الفصل',(body,close)=>{
    function render(){
      const included=list.filter(x=>selected.has(x.id));
      const pending=included.flatMap(x=>records(store.state,x.id)).filter(waiting).length;
      fill(body,[field('اسم الفصل في الأرشيف',d,'name'),group(list.map(x=>row(selected.has(x.id)?'circle-check':'circle',x.name,termOf(x),()=>{
        if(selected.has(x.id))selected.delete(x.id);else selected.add(x.id);render();
      },selected.has(x.id)?'محدّدة':'—'))),
      hint(included.length+' مواد · '+included.reduce((n,x)=>n+x.lectures.length,0)+' محاضرة · '+pending+' بانتظار العلامة'),
      hint('تتوقف اقتراحات الفصل. تبقى الملفات والنتائج والتكاليف محفوظة والمهام التي أضفتها بنفسك في مكانها.'),
      actions(close,async()=>{
        if(!d.name.trim()||!selected.size)return warn('حدّد المواد واسم الفصل.');
        if(!await confirmSheet('أرشفة '+d.name+'؟',included.map(x=>x.name).join('، '),'أرشفة الفصل',{danger:false}))return;
        await commitEdit(s=>{
          const id=uid('term');
          for(const sj of s.subjects)if(selected.has(sj.id))Object.assign(sj,{archived:true,archiveId:id,archiveName:d.name.trim()});
        },()=>{close();toast('انحفظ الفصل في الأرشيف')});
      },'أرشفة الفصل')]);
    }
    render();
  });
}
export function studyOptions(){
  const list=store.state.subjects.filter(x=>!x.archived);
  const pending=()=>store.state.exams.concat(store.state.assignments).filter(e=>active(store.state,e)&&waiting(e)).sort(byDate);
  openActions('خيارات الدراسة',[
    {icon:'grad',label:'علامات المواد',sub:list.length+' مواد',run:()=>liveSheet('علامات المواد',()=>list.length?[group(store.state.subjects.filter(x=>!x.archived).map(subjectRow))]:[hint('أضف مادة أو افتح الأرشيف.')])},
    {icon:'clock',label:'بانتظار العلامة',sub:pending().length+' بانتظار المتابعة',run:()=>liveSheet('بانتظار العلامة',()=>pending().length?[group(pending().map(e=>row('clock',subjectFor(store.state,e)?.name,nameOf(e)+' · '+shortDate(e.date),()=>show(e),!isWork(e)&&examState(e)==='manual'?'قدّمتها؟':'النتيجة')))]:[hint('ما في نتائج معلّقة.')])},
    {icon:'folder',label:'أرشيف الفصول',run:openArchive},
    {icon:'flag',label:'إنهاء الفصل الحالي',run:archive}
  ]);
}
