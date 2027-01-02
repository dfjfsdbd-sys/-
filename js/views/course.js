import { pickerField,currencyField,h,icon,fill,openSheet,segmented,toast,confirmSheet,pickImage } from '../ui.js';
import { store,uid } from '../store.js';
import { parts,section,number,rounded,fieldsFor,slotLabel,breakdown,report,validateCourse,reconcile,records,belongs,recordLabel,subjectFor,putRecord,isWork } from '../academics.js';

export const box=(cls,...items)=>h('div',{class:cls},...items);
export const group=(...items)=>box('rows sheet-rows',...items);
export const head=t=>box('sheet-section',t);
export const hint=t=>h('p',{class:'hint'},t);
export const btn=(text,action,cls='btn secondary')=>h('button',{type:'button',class:cls,onclick:action},text);
export const warn=t=>toast(t,{kind:'warn'});
export const pair=(...items)=>box('two',...items);
export const choose=(options,val,fn)=>segmented(Object.entries(options).map(([value,label])=>({value,label})),val,fn);
export function row(ic,t,sub,fn,pill,cls='accent'){
  const children=[h('span',{class:'row-ic'},icon(ic,17)),h('span',{class:'row-main'},h('span',{class:'row-title wrap'},t),sub&&h('span',{class:'row-sub wrap'},sub)),
    pill!=null?h('span',{class:'pill '+cls,dir:'auto'},pill instanceof Node?pill:String(pill)):fn?icon('chevL',13):null];
  return fn?btn(children,fn,'row'):box('row',...children);
}
export function field(label,obj,key,type='text',onChange,placeholder=''){
  return h('label',{class:'field acad-field'},h('span',{class:'field-label'},label),
    type==='date'||type==='time'?pickerField(label,obj[key],type,v=>{obj[key]=v||null;onChange?.()},{allowEmpty:type==='time'||key==='registered'}):
    key==='currency'?currencyField(obj[key],v=>{obj[key]=v;onChange?.()}):
    h('input',{type,value:obj[key]??'',placeholder,'aria-label':label,oninput:ev=>{
      obj[key]=type==='number'?number(ev.target.value):ev.target.value;
      onChange?.();
    }}));
}
export const select=(label,values,value,change)=>h('label',{class:'field acad-field'},h('span',{class:'field-label'},label),
  pickerField(label,value,Object.entries(values).map(([value,label])=>{
    const subject=store.state.subjects.find(s=>s.id===value);
    return {value,label,...(subject?{icon:subject.icon||'grad',image:subject.cover||subject.image,tint:subject.color||'sky'}:{})};
  }),change));
export const actions=(close,save,title='حفظ')=>pair(btn('إلغاء',close),btn(title,save,'btn'));
export function guardDraft(d){
  const initial=JSON.stringify(d);
  return async close=>{if(!store.locked && (JSON.stringify(d)===initial || await confirmSheet('تجاهل التعديلات؟','يبقى التسجيل السابق كما هو.','تجاهل')))close()};
}
export async function commitEdit(fn,after){
  if(store.locked)return;
  try{await store.checkedEdit(fn)}
  catch(err){warn(/[\u0600-\u06ff]/.test(err.message)?err.message:'تعذّر الحفظ. بقي التسجيل السابق.');return false}
  after?.();return true;
}
export function saveRecord(d,original,after){
  return commitEdit(s=>{
    const list=isWork(d)?s.assignments:s.exams;
    const previous=list.find(e=>e.id===d.id);
    if(JSON.stringify(previous)!==JSON.stringify(original??undefined))throw Error('تغيّر السجل. افتحه من جديد.');
    putRecord(s,structuredClone(d));
  },after);
}
export function courseFields(d,sj,render,appearance){
  const c=d.course;
  const cost=box('acad-amount');
  const refresh=()=>{cost.textContent=c.credits!=null&&c.rate!=null&&Number.isFinite(c.credits*c.rate)?rounded(c.credits*c.rate)+' '+c.currency:'—'};
  refresh();
  const {theory,lab,total}=report(store.state,{id:sj?.id,course:c});
  const details=h('details',{class:'acad-details'},h('summary',{},'اللون والأيقونة والغلاف'),appearance,
    d.cover?h('img',{class:'acad-cover',src:d.cover,alt:'غلاف المادة'}):null,
    btn(d.cover?'تغيير الغلاف':'إضافة غلاف أفقي · 16:10',async()=>{const img=await pickImage({square:false,size:1280});if(img){d.cover=img;render()}},'btn secondary block'),
    d.cover?btn('إزالة الغلاف',()=>{d.cover=null;render()},'link-btn'):null);
  return [details,head('التسجيل والساعات'),pair(field('الفصل',c,'term','text',null,'الفصل الحالي'),field('تاريخ التسجيل',c,'registered','date')),
    pair(field('عدد الساعات',c,'credits','number',refresh),field('سعر الساعة',c,'rate','number',refresh)),
    pair(field('العملة',c,'currency','text',refresh),field('الطريق بالدقائق',c,'travel','number')),
    group(row('wallet','تكلفة المادة',cost),row('chart','توزيع العلامة',total==null?'حدّد النظري والعملي':(theory.cap||0)+' نظري · '+(lab.cap||0)+' عملي',()=>editSplit(sj,c,render),total??null)),
    select('صعوبة المادة', {normal:'عادية',hard:'صعبة',easy:'سهلة'},c.difficulty||'normal',v=>{c.difficulty=v})];
}
function editSplit(sj,target,after){
  const course=structuredClone(target),subject={id:sj?.id,course};
  for(const p of Object.keys(parts))course[p]??={};
  let part='theory';
  openSheet('توزيع علامة المادة',(body,close)=>{
    function render(){
      const cfg=course[part],result=box('acad-amount'),summary=hint('');
      const refresh=()=>{
        const r=breakdown(store.state,subject,part);
        result.textContent=r.final??'حدّد سقف القسم';
        const total=report(store.state,subject).total;
        summary.textContent=validateCourse(store.state,subject)||(total!=null?'مجموع المادة '+total+' · الموزّع قبل النهائي '+r.used:'يمكنك تحديد أوزان الاختبارات لاحقًا.');
      };
      const keys=fieldsFor(cfg).filter(k=>k!=='final');
      const linked=breakdown(store.state,subject,part).rows;
      const extras=linked.filter(r=>r.record?.slot==='extra');
      fill(body,[pair(field('نظري',course.theory,'cap','number',refresh),field('عملي',course.lab,'cap','number',refresh)),
        choose(parts,part,v=>{part=v;render()}),
        box('acad-grid',keys.map(k=>{
          const r=linked.find(x=>x.key===k);
          return box('',field(slotLabel(cfg,k),cfg,k,'number',refresh,r.max==null?'لاحقًا':String(r.max)),
            cfg.custom?.[k]&&!r.record?btn('إزالة البند',()=>{delete cfg.custom[k];delete cfg[k];render()},'link-btn'):null);
        })),
        group(extras.map(r=>row('list',r.label,null,null,r.max)),row('flag','الامتحان النهائي','المتبقّي من القسم',null,result)),
        summary,
        pair(btn('إضافة بند',()=>{
          const item={};
          openSheet('بند جديد',(el,done)=>fill(el,[field('اسم البند',item,'label'),field('العلامة',item,'max','number'),actions(done,()=>{
            if(!item.label?.trim())return warn('اكتب اسم البند.');
            const key=uid('weight');(cfg.custom??={})[key]=item.label.trim();cfg[key]=item.max??null;done();render();
          },'إضافة')]));
        }),btn(cfg.merged?'فصل الاختبارين':'دمج اختبارين',async()=>{
          const old=linked.filter(r=>['combined','first','second'].includes(r.key));
          const sum=rounded(old.reduce((a,r)=>a+(r.max||0),0));
          const detail=old.map(r=>r.label+' · '+(r.record?.grade??'—')+' من '+(r.max??'غير محدد')).join('، ');
          const text=detail+'\n'+(cfg.merged?'يرجع البندان السابقان.':'يصير بند واحد من '+(cfg.combined??(sum||'وزن تحدّده لاحقًا'))+'.')+' تبقى النتائج السابقة بمكانها خارج المجموع، وتقدر تربط المذاكرة بالبند الجديد.';
          if(!await confirmSheet(cfg.merged?'فصل الاختبارين؟':'دمج الاختبارين؟',text,cfg.merged?'تأكيد الفصل':'تأكيد الدمج',{danger:false}))return;
          if(!cfg.merged&&cfg.combined==null)cfg.combined=sum||null;
          cfg.merged=!cfg.merged;render();
        })),hint('يُطبّق التوزيع عند حفظ المادة.'),actions(close,()=>{
          const msg=validateCourse(store.state,subject);if(msg)return warn(msg);
          Object.assign(target,course);close();after();
        },'حفظ التوزيع')]);
      refresh();
    }
    render();
  },{guard:guardDraft(course)});
}
export async function saveSubject(d,old,close){
  if(!d.name.trim())return warn('اكتب اسم المادة.');
  const subject={...old,...d,id:old?.id||uid('sub'),name:d.name.trim()};
  const problem=validateCourse(store.state,subject);if(problem)return warn(problem);
  if(old && JSON.stringify(old.course)!==JSON.stringify(subject.course)){
    const impacted=records(store.state,old.id).filter(e=>e.grade!=null || e.prediction!=null);
    if(impacted.length){
      const a=report(store.state,old),b=report(store.state,subject);
      const info=impacted.map(e=>recordLabel(e)+' · '+(e.grade??'بانتظار النتيجة')+(belongs(e,subject.course)?'':' خارج المجموع')).join('، ');
      if(!await confirmSheet('مراجعة أثر التعديل','المحصّل من '+a.earned+' إلى '+b.earned+' من '+(b.total??'غير محدد')+'\n'+info,'حفظ المادة',{danger:false}))return;
    }
  }
  await commitEdit(s=>{
    let current=s.subjects.find(x=>x.id===subject.id);
    if(old&&!current)throw Error('تغيّرت المادة. افتحها من جديد.');
    if(!current){current={id:subject.id,lectures:[]};s.subjects.push(current)}
    Object.assign(current,structuredClone(d),{name:subject.name});reconcile(s,current);
  },close);
}
// كل تقييم يختار بندًا واحدًا. عند غياب توزيع قديم يبقى السجل منفصلًا إلى أن يربطه المستخدم.
export function assessmentFields(d,render,work=false){
  const sj=subjectFor(store.state,d);
  if(!sj)return [];
  const p=d.part||'theory',cfg=section(sj.course,p);
  const rows=breakdown(store.state,sj,p,d.id).rows;
  const choices=Object.fromEntries(rows.filter(r=>!r.record).map(r=>[r.key,r.label+(r.max!=null?' · '+r.max:'')]));
  choices.extra=work?'تكليف مستقل':'بند مستقل';
  const setSlot=k=>{
    d.slot=k;const row=rows.find(r=>r.key===k);
    d.outOf=row?.max??(d.grade!=null||d.prediction!=null?d.outOf:null);
    delete d.label;render();
  };
  const selected=rows.find(r=>r.key===d.slot);
  const locked=selected?.max!=null;
  const needsChoice=d.slot && !choices[d.slot];
  return [head('توزيع العلامة'),choose(parts,p,v=>{d.part=v;d.slot='extra';d.outOf=null;delete d.label;render()}),
    select('البند',{...(!d.slot||needsChoice?{'':'اختر بندًا'}:{}),...choices},needsChoice?'':d.slot||'',setSlot),
    d.slot==='extra'&&!work?field('اسم البند',d,'label','text',null,'مثلاً اختبار قصير'):null,
    locked?group(row('chart','من توزيع المادة',selected.label,null,selected.max+' علامة')):field('العلامة من',d,'outOf','number',null,'تتحدّد لاحقًا'),
    needsChoice?hint('البند السابق خارج التوزيع. اختر بندًا متاحًا لربطه.'):null];
}
export function prepareAssessment(d){
  if(!d.slot)return;
  d.part??='theory';
  const sj=subjectFor(store.state,d);
  const row=breakdown(store.state,sj,d.part,d.id).rows.find(r=>r.key===d.slot);
  if(d.slot!=='extra'&&(!row||row.record))throw Error('اختر بندًا متاحًا من توزيع المادة.');
  if(row?.max!=null)d.outOf=row.max;
  if(!isWork(d) && row)d.label=row.label;
}
