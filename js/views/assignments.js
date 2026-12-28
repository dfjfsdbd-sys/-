import { h,icon,fill,openSheet,confirmSheet,pickImage,toggleRow,openActions } from '../ui.js';
import { addDays,shortDate,time12 } from '../dates.js';
import { logicalToday } from '../prayer.js';
import { store,uid } from '../store.js';
import { workStates,active,subjectFor,byDate,reconcile } from '../academics.js';
import { liveSheet,openResult } from './semester.js';
import { btn,box,head,hint,field,row,pair,actions,group,select,guardDraft,saveRecord,commitEdit,warn,assessmentFields,prepareAssessment } from './course.js';
import { secTitle } from './components.js';
import { openSubjectEdit } from './study.js';
import { openShareExams } from './exams.js';

const get=id=>store.state.assignments.find(e=>e.id===id);
const list=id=>store.state.assignments.filter(e=>id?e.subjectId===id:active(store.state,e)).sort(byDate);
const due=e=>[shortDate(e.date),e.time?time12(e.time):'',e.place].filter(Boolean).join(' · ');
const workRow=e=>row('tooth',subjectFor(store.state,e)?.name,e.title+' · '+due(e),()=>openWork(e.id),workStates[e.status],['ready','sent'].includes(e.status)?'good':'warn');
export function workSection(){
  const todo=list().filter(x=>x.status!=='sent');
  return [secTitle('الأعمال والتكاليف',{ic:'clipboard-check',count:todo.length||null,
    action:h('span',{class:'sec-acts'},btn('الكل',()=>openWorks(),'link-btn'),btn([icon('plus',15),'إضافة'],()=>openWorkEdit(),'link-btn'))}),
    todo.length?box('group rows',todo.slice(0,2).map(workRow)):null];
}
export function openWorks(sid){
  liveSheet('الأعمال والتكاليف',()=>{
    const items=list(sid);
    const todo=items.filter(x=>x.status!=='sent'),sent=items.filter(x=>x.status==='sent');
    return [todo.length?group(todo.map(workRow)):hint('ما في تكاليف مفتوحة.'),
      sent.length?[head('تم التسليم'),group(sent.map(workRow))]:null,
      !store.state.subjects.find(x=>x.id===sid)?.archived?btn('إضافة تكليف',()=>openWorkEdit(null,sid),'btn block'):null];
  });
}
export function openWork(id){
  liveSheet('تفاصيل التكليف',(close)=>{
    const e=get(id);if(!e)return [hint('تم حذف التكليف.')];
    const sj=subjectFor(store.state,e),lec=sj?.lectures.find(x=>x.id===e.lectureIds[0]);
    const set=patch=>saveRecord({...e,...patch},e);
    const statusChange=async status=>{
      if(status==='sent'&&e.items.some(x=>!x.done)&&!await confirmSheet('تأكيد التسليم؟','باقي تجهيزات غير محددة.','سلّمت',{danger:false}))return;
      if(status!=='sent'&&e.grade!=null)return warn('أعد النتيجة للانتظار قبل إعادة فتح التكليف.');
      await set({status});
    };
    return [group(row('tooth',sj?.name,e.title,null,workStates[e.status]),
        row('calendar',due(e),[e.group,lec?.title].filter(Boolean).join(' · '))),
      e.description?box('acad-note',e.description):null,
      e.items.length?[head('التجهيزات'),group(e.items.map((x,i)=>row(x.done?'circle-check':'circle',x.name,null,()=>set({
        items:e.items.map((item,j)=>j===i?{...item,done:!item.done}:item),status:e.status==='todo'?'doing':e.status
      }),x.done?'جاهز':'—')))]:null,
      e.photos.map(src=>h('img',{src,alt:'صورة التكليف',class:'acad-cover'})),
      e.notes?hint('ملاحظاتي · '+e.notes):null,
      e.outOf?group(row('chart','العلامة',e.status==='sent'?'التوقّع والنتيجة':'تُسجّل بعد التسليم',e.status==='sent'?()=>openResult(e):null,(e.grade??'—')+' / '+e.outOf)):null,
      btn('تغيير الحالة',()=>openActions('حالة التكليف',Object.entries(workStates).map(([key,label])=>({label,icon:key===e.status?'check':'circle',run:()=>statusChange(key)}))),'btn secondary block'),
      e.status!=='sent'?btn(e.status==='ready'?'سجّل التسليم':'جاهز للتسليم',()=>statusChange(e.status==='ready'?'sent':'ready'),'btn block'):btn('يحتاج تعديلًا',()=>statusChange('redo'),'btn secondary block'),
      pair(btn('تعديل',()=>openWorkEdit(id)),btn('مشاركة',()=>openShareExams([id]))),
      btn('حذف التكليف',async()=>{
        if(!await confirmSheet('حذف التكليف؟','تنحذف تجهيزاته وصوره وعلامته من المادة.','احذف'))return;
        await commitEdit(s=>{s.assignments=s.assignments.filter(x=>x.id!==id);reconcile(s,subjectFor(s,e))},close);
      },'btn danger block')];
  });
}
export function openWorkEdit(id=null,sid=null){
  const old=get(id);
  const subjects=store.state.subjects.filter(x=>!x.archived||x.id===old?.subjectId);
  if(!subjects.length){warn('أضف مادة أولًا.');openSubjectEdit(null);return}
  const d=old?structuredClone(old):{id:uid('work'),recordType:'assignment',subjectId:sid||subjects[0].id,
    status:'todo',title:'',date:addDays(logicalToday(),7),time:'',part:'lab',slot:'extra',items:[],photos:[],lectureIds:[],prepare:2,carry:true};
  d.lines=d.items.map(x=>x.name).join('\n');
  openSheet(old?'تعديل التكليف':'تكليف جديد',(body,close)=>{
    function area(label,key,placeholder){
      return h('label',{class:'field acad-field'},h('span',{class:'field-label'},label),h('textarea',{rows:3,placeholder,value:d[key]||'',oninput:ev=>{d[key]=ev.target.value}}));
    }
    function render(){
      const sj=subjectFor(store.state,d);
      fill(body,[select('المادة',Object.fromEntries(subjects.map(x=>[x.id,x.name])),d.subjectId,v=>{d.subjectId=v;d.lectureIds=[];d.slot='extra';d.outOf=null;render()}),
        field('عنوان التكليف',d,'title','text',null,'رحى أولى علوية'),area('المطلوب','description','وصف العمل المطلوب'),
        select('المحاضرة',{'':'بدون ربط',...Object.fromEntries(sj.lectures.map(l=>[l.id,l.title]))},d.lectureIds[0]||'',v=>{d.lectureIds=v?[v]:[]}),
        pair(field('تاريخ التسليم',d,'date','date'),field('الساعة',d,'time','time')),pair(field('المخبر أو القاعة',d,'place'),field('الشعبة',d,'group')),
        area('التجهيزات · كل غرض بسطر','lines','عدّة النحت\nعلبة حفظ'),
        box('acad-grid',d.photos.map((src,i)=>box('',h('img',{src,alt:'صورة',class:'acad-cover'}),btn('إزالة الصورة',()=>{d.photos.splice(i,1);render()},'link-btn')))),
        btn('إضافة صورة خاصة',async()=>{const src=await pickImage({size:1280,square:false});if(src){d.photos.push(src);render()}},'btn secondary block'),
        assessmentFields(d,render,true),head('تذكيرات صفحة اليوم'),
        field('التحضير قبل التسليم بأيام',d,'prepare','number',null,'فارغ لإيقاف التذكير'),
        group(toggleRow({title:'خذ العمل معك',sub:'صباح التسليم قبل الخروج',checked:d.carry,onChange:v=>{d.carry=v}})),
        area('ملاحظاتي الخاصة','notes','ما بتظهر بالمشاركة'),actions(close,save,'حفظ التكليف')]);
    }
    async function save(){
      if(!d.title.trim()||!d.date)return warn('أدخل العنوان وموعد التسليم.');
      if(d.prepare!=null&&(!Number.isInteger(d.prepare)||d.prepare<0||d.prepare>365))return warn('تحقّق من أيام التذكير.');
      const {lines,...entry}=structuredClone(d);
      entry.items=[...new Set(lines.split('\n').map(v=>v.trim()).filter(Boolean))].map(name=>({name,done:!!d.items.find(x=>x.name===name)?.done}));
      try{prepareAssessment(entry)}catch(err){return warn(err.message)}
      await saveRecord(entry,old,close);
    }
    render();
  },{guard:guardDraft(d)});
}
