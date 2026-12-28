import { h, icon, openSheet, confirmSheet, fill, toast, haptic, toggleRow, segmented } from '../ui.js';
import { logicalToday } from '../prayer.js';
import { shortDate, addDays, WEEKDAYS, parseISO } from '../dates.js';
import { fastRecord, fastInfo, saveFast, qada, FAST_TYPES, FAST_STATES } from '../fasting.js';

const box=(cls,...c)=>h('div',{class:cls},...c);
const btn=(label,fn,cls='btn',disabled=false)=>h('button',{type:'button',class:cls,onclick:fn,disabled},label);
const hint=t=>h('p',{class:'hint'},t);
const head=t=>h('div',{class:'fast-question'},t);
const dateText=d=>WEEKDAYS[parseISO(d).getDay()]+' '+shortDate(d);
const seg=(options,value,change,label)=>segmented(Object.entries(options).map(([value,label])=>({value,label})),value,change,label);
const warn=err=>toast(err?.message==='changed'?'تغيّر السجل. افتح اليوم من جديد.':err?.message==='balance'?'راجع رصيد قضاء الصيام.':'تعذّر الحفظ، بقي السجل السابق.',{kind:'warn'});
const guardFor=(changed,busy)=>async close=>{
  if(busy())return;
  if(!changed() || await confirmSheet('تجاهل التعديلات؟','إذا طلعت هلّق بتروح التعديلات وبيضلّ تسجيلك السابق متل ما هو.','تجاهل'))close();
};
function row(ic,title,sub,fn){
  return btn([h('span',{class:'row-ic'},icon(ic,17)),h('span',{class:'row-main'},h('span',{class:'row-title'},title),h('span',{class:'row-sub wrap'},sub)),icon('chevL',14)],fn,'row');
}
export function fastingLabel(day) {
  const e=fastRecord(day);
  return e ? FAST_STATES[e.status] + (e.status==='active'?' · تابع بعد الإفطار':' · تعديل التسجيل') : 'اضغط لتسجيل صيامك';
}
function defaultType(day){
  return fastInfo(day).hijri?.month===9?'ramadan':'voluntary';
}
function decideDebit(balance) {
  return new Promise(resolve=>{
    let result=null;
    openSheet('قضاء الصيام',(body,close)=>{
      function choose(v){result=v;close()}
      body.append(h('p',{class:'confirm-msg'},'تخصم يوم من رصيد القضاء؟'),
        box('rows sheet-rows',box('row',icon('rotate-left',16),h('span',{class:'row-main'},'عليك '+balance),h('span',{class:'pill good'},'بيبقى '+(balance-1)))),
        btn('احفظ واخصم يوم',()=>choose(true),'btn block'),
        btn('احفظ بدون خصم',()=>choose(false),'btn secondary block fast-gap'),
        btn('رجوع للتعديل',close,'link-btn fast-return'));
    },{nested:true,onClose:()=>resolve(result)});
  });
}
async function persist(day,previous,draft,close){
  const next=draft && structuredClone(draft);
  const eligible=next?.type==='qada' && next.status==='done';
  const balance=qada().fasts;
  if(next)next.debited=!!(eligible&&previous?.debited);
  if(eligible && !previous?.debited && balance>0){
    const result=await decideDebit(balance);
    if(result===null)return;
    next.debited=result;
  }
  const refund=previous?.debited && !eligible;
  if(!next || refund){
    const message=(!next?'رح ينحذف تسجيل '+dateText(day)+' وملاحظتك. ':'بتضلّ باقي بيانات اليوم محفوظة. ')+(refund?'منرجّع يوم للقضاء وبيصير الرصيد '+(balance+1)+'.':'');
    if(!await confirmSheet(next?'إرجاع يوم للقضاء؟':'حذف تسجيل الصيام؟',message,next?'تعديل وإرجاع يوم':'احذف التسجيل'))return;
  }
  if(qada().fasts!==balance && (refund||next?.debited))throw new Error('changed');
  const undo=await saveFast(day,next,previous);
  close();haptic('success');
  const msg=!next?'انحذف تسجيل الصيام':next.status==='planned'?'انحفظت النيّة':next.status==='done'?'تقبّل الله صيامك':'انحفظت حالة الصيام';
  toast(msg+(refund?' · رجع يوم للقضاء':next?.debited&&!previous?.debited?' · خُصم يوم قضاء':''),{
    action:'تراجع',onAction:async()=>{try{await undo();toast('تم التراجع')}catch(e){warn(e)}}
  });
}

// اختيار النوع محصور بصفحة الصيام. من سجل سابق يمكن إرجاع الاختيار كمسودة قبل حفظ التعديل.
export function openFastType(day,{onPick,selected,onSaved}={}){
  const prev=fastRecord(day),future=day>logicalToday();
  if(fastInfo(day).forbidden){toast(fastInfo(day).why,{kind:'warn'});return}
  const initial=selected||prev?.type||defaultType(day);
  let type=initial,busy=false;
  const guard=guardFor(()=>type!==initial,()=>busy);
  openSheet('نوع الصيام',(body,close)=>{
    const finish=()=>{close();onSaved?.()};
    async function save(remove=false){
      if(busy)return;
      if(onPick){onPick(type);close();return}
      busy=true;
      try{await persist(day,prev,remove?null:{...prev,type,automatic:false,status:prev?.status||'planned'},finish)}
      catch(e){warn(e)}finally{busy=false}
    }
    function draw(){
      const refund=prev?.debited && type!=='qada';
      fill(body,[
        box('rows sheet-rows',box('row',icon('calendar',16),h('span',{class:'row-main'},dateText(day)))),
        seg(FAST_TYPES,type,v=>{type=v;draw()},'نوع الصيام'),
        hint(refund?'بعد تأكيد التعديل منرجّع يوم للقضاء، وبيضلّ تقييمك محفوظ.':
          future?'بتظهر مهمة الصيام في موعدها.':type==='qada'?'الخصم بعد تأكيد إتمام الصيام فقط.':'بيتحدّث نوع الصيام لنفس اليوم.'),
        box('two',btn('إلغاء',()=>guard(close),'btn secondary'),btn(onPick?'اختيار':future?'حفظ النيّة':'حفظ النوع',()=>save())),
        !onPick && prev?.status==='planned'?btn('حذف النيّة',()=>save(true),'btn danger block fast-gap'):null
      ]);
    }
    draw();
  },{guard,nested:true});
}

const questions=[
  ['speech','حفظت لساني وجوارحي عن المحرّمات؟','اللسان والجوارح'],
  ['prayers','حافظت على صلواتي؟','الصلوات'],
  ['quran','قرأت من القرآن؟','القرآن'],
  ['worship','اهتممت بباقي العبادات؟','باقي العبادات']
];
function evaluation(answers) {
  const complete=questions.filter(([id])=>answers[id]==='yes').length;
  const partial=questions.filter(([id])=>answers[id]==='part').length;
  const misses=questions.filter(([id])=>answers[id]==='no').length;
  const focus=questions.filter(([id])=>['part','no'].includes(answers[id])).map(x=>x[2]);
  const count=complete+partial+misses;
  if(!count)return null;
  const line=[complete?'مكتمل '+complete:'',partial?'جزئي '+partial:'',misses?'لم يتحقّق '+misses:'',count<4?'بلا إجابة '+(4-count):''].filter(Boolean).join(' · ');
  return box('rows sheet-rows',box('row',h('span',{class:'row-ic'},icon('chart',16)),
    h('span',{class:'row-main'},h('span',{class:'row-title'},'تقييمك اليوم'),h('span',{class:'row-sub wrap'},line),
      focus.length>1?h('span',{class:'row-sub wrap'},'اهتمام أكثر بـ '+focus.join('، ')):null),
    focus.length===1?h('span',{class:'pill warn'},focus[0]):null));
}

export function openFast(day=logicalToday(),{library=false,initialType,onSaved}={}) {
  const today=logicalToday(),fi=fastInfo(day),prev=fastRecord(day);
  if(fi.forbidden){toast(fi.why,{kind:'warn'});return}
  if(day>today){if(library)openFastType(day);else toast('سجّل الصيام بيومه');return}
  const past=day<today;
  const edit=prev && prev.status!=='planned';
  let type=initialType||prev?.type||defaultType(day);
  let automatic=!initialType && !library && (!prev?.type || !!prev.automatic);
  let status=edit?prev.status:null,only=!!prev?.only,note=prev?.note||'',busy=false;
  const review={...prev?.review};
  const identity=()=>JSON.stringify([type,status,only,note,review]);
  const original=identity();
  const guard=guardFor(()=>identity()!==original,()=>busy);
  const name=initialType?FAST_TYPES[type]:fi.reasons.map(r=>r.name).join(' و')||'اليوم';
  openSheet((edit?'تعديل ':'')+'صيام '+(past?dateText(day):name),(body,close)=>{
    async function save(remove=false){
      if(busy||(!status&&!remove))return;
      const done=status==='done';
      busy=true;
      try{
        await persist(day,prev,remove?null:{type,automatic,status,only:done&&only,
          review:done&&!only?review:{},note:note.trim()},()=>{close();onSaved?.()});
      }catch(e){warn(e)}finally{busy=false}
    }
    function draw(){
      const done=status==='done', showReview=done||!status;
      const states=past&&status!=='active'?{done:'نعم',missed:'لم أصم',stopped:'لم أكمل'}:{done:'نعم',active:'صائم الآن',missed:'لم أصم',stopped:'لم أكمل'};
      fill(body,[
        library||edit?box('fast-edit-bar',
          library?btn([icon('moon',14),FAST_TYPES[type]+(prev?.debited&&type==='qada'?' · خُصم يوم من الرصيد':''),icon('chevL',12)],
            ()=>openFastType(day,{selected:type,onPick:v=>{type=v;automatic=false;draw()}}),'chip'):h('span'),
          prev?btn([icon('trash',13),'حذف التسجيل'],()=>save(true),'link-btn fast-delete'):null):null,
        head(past?'هل صمت هذا اليوم؟':'هل صمت اليوم؟'),
        seg(states,status,v=>{status=v;draw()},'حالة الصيام'),
        showReview?head('هل أعطيت الصيام حقّه؟'):null,
        showReview?box('rows sheet-rows',toggleRow({title:'الطعام والشراب فقط',checked:only,onChange:v=>{only=v;draw()}}),
          only?null:questions.map(([id,label])=>box('fast-answer',h('span',{class:'row-title wrap'},label),
            h('div',{class:'chips',role:'group','aria-label':label},[['yes','نعم'],['part','جزئيًا'],['no','لا']].map(([value,t])=>
              h('button',{class:'chip small',type:'button','aria-pressed':String(review[id]===value),onclick:()=>{
                if(review[id]===value)delete review[id];else review[id]=value;
                draw();
              }},t)))))):null,
        done&&!only?evaluation(review):null,
        status&&status!=='active'?h('label',{class:'field'},h('span',{class:'field-label'},icon('lock',11),' ملاحظة خاصة · اختياري'),
          h('textarea',{rows:1,value:note,placeholder:done?'شو بتحب تحسّن؟':'اكتب ملاحظة…',oninput:e=>{note=e.target.value},style:{minHeight:'43px',height:'43px'}})):null,
        !status?hint('المراجعة اختيارية، وما بتغيّر سجلّ الصلاة.'):status==='active'?hint('بتضلّ المهمة مفتوحة لحتى تسجّل إتمام الصيام.'):
        !done?hint('منحفظ الحالة بدون احتساب يوم صيام أو خصم من القضاء.'):
        type==='qada'&&!prev?.debited?hint(qada().fasts?'قبل خصم يوم قضاء، منطلب تأكيدك.':'ما في رصيد قضاء للخصم.'):null,
        box('two',btn('إلغاء',()=>guard(close),'btn secondary'),btn(edit?'حفظ التعديل':done&&type==='qada'&&qada().fasts?'متابعة':'حفظ',()=>save(),undefined,!status))
      ]);
    }
    draw();
  },{guard,nested:true,cls:'fast-log'});
}

export function fastWeek(today,details=false) {
  const days=Array.from({length:7},(_,i)=>addDays(today,-i)).filter(day=>fastRecord(day));
  const done=days.filter(d=>fastRecord(d).status==='done').length;
  const unfinished=days.filter(d=>['stopped','missed'].includes(fastRecord(d).status)).length;
  const description='صمت '+done+' · ما اكتمل '+unfinished+' · قضاء متبقّي '+qada().fasts;
  if(!details)return box('group rows fast-gap',row('chart','آخر 7 أيام',description,()=>fastWeek(today,true)));
  openSheet('صيام آخر 7 أيام',(body,close)=>{
    body.append(hint(description),box('rows sheet-rows',days.map(day=>{
      const rec=fastRecord(day);
      return row('moon',dateText(day),[FAST_TYPES[rec.type],FAST_STATES[rec.status]].filter(Boolean).join(' · '),
        ()=>openFast(day,{library:true,onSaved:close}));
    })),hint(days.length?'بتشوف مراجعتك الخاصة لما تفتح اليوم.':'ما في تسجيلات هالأسبوع.'),btn('تمّ',close,'btn block'));
  });
}
