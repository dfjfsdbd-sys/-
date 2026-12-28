import {h,icon,openSheet,fill,toast} from '../ui.js';
import {store} from '../store.js';
import {time12,addDays,calendarToday} from '../dates.js';
import {adhanFor,logicalToday} from '../prayer.js';
import {eventsOn} from '../events.js';
import {tasksOn,isDoneOn} from '../tasks.js';
import {sleepCfg,isWorkDay} from '../sleep.js';
import {isAndroid,phoneAlarmUrl} from '../alarm.js';

const pad=n=>String(n).padStart(2,'0');
const hhmm=ms=>{const d=new Date(ms);return pad(d.getHours())+':'+pad(d.getMinutes())};
const action=(label,onclick,style='')=>h('button',{class:'btn block '+style,type:'button',onclick},label);
const note=t=>h('p',{class:'wm-note'},t);
const minutes=ms=>Math.round(ms/60000);
const fmt=n=>n<60?n+' د':Math.floor(n/60)+' س'+(n%60?' و'+(n%60)+' د':'');
function upcoming(now){
 const list=[],cfg=sleepCfg();
 for(const day of [calendarToday(),addDays(calendarToday(),1)]){
   const push=(title,time)=>{
     if(!/^\d\d:\d\d$/.test(time))return;
     const at=new Date(day+'T'+time+':00').getTime();
     if(at>now)list.push({at,title,time});
   };
   const a=adhanFor(day);
   for(const [k,label] of Object.entries({fajr:'الفجر',dhuhr:'الظهر',asr:'العصر',maghrib:'المغرب',isha:'العشاء'}))push(label,a[k]);
   if(isWorkDay(day)&&cfg.work.on)push('الدوام',cfg.work.from);
   for(const e of eventsOn(day))push(e.title,e.time);
   for(const t of tasksOn(day))if(t.time&&!isDoneOn(t,day))push(t.title,t.time);
 }
 return list.sort((a,b)=>a.at-b.at)[0];
}
export function napButton(){
 const current=store.state.napSession;
 return h('button',{type:'button',class:'wm-alert',onclick:openNap},icon('moon',16),current?'القيلولة · '+time12(hhmm(current.end))+' · تسجيل الاستيقاظ':'أنام هلّق · قيلولة');
}
export function openNap(){
 const day=logicalToday(),cfg=sleepCfg();
 const logged=store.state.restLog?.[day]||{};
 const actual=logged.night??null;
 const extra=(logged.naps||[]).reduce((n,r)=>n+r.minutes,0);
 let delay=0;
 const next=upcoming(Date.now());
 const available=next?minutes(next.at-Date.now())-5:180;
 const target=Math.round(cfg.hours*60);
 let length=actual!=null&&target-actual-extra>=90&&available>=90?90:actual!=null&&target-actual-extra>=45&&available>=45?45:20;
 const hours=h('input',{type:'number',value:actual==null?'':+(actual/60).toFixed(2),placeholder:'مثلاً 6.5','aria-label':'ساعات نوم الليلة الماضية'});
 const custom=h('input',{type:'number',value:length,'aria-label':'مدة القيلولة'});
 const buffer=h('input',{type:'number',value:0,'aria-label':'مهلة النوم'});
 const label=(title,input)=>h('label',{class:'field'},title,input);
 openSheet('قيلولة',(body,close)=>{
   const face=h('div',{class:'wm-banner'}),choices=h('div',{class:'chips'});
   function preview(){
     length=Number(custom.value);delay=Number(buffer.value);
     fill(choices,[20,45,90].map(n=>h('button',{class:'chip small','aria-pressed':String(n===length),onclick:()=>{custom.value=n;preview()}},n+' دقيقة')));
     const end=Date.now()+(length+delay)*60000;if(!Number.isFinite(end)){fill(face,[note("راجع المدة")]);return}
     fill(face,[h('small',{},'وقت الاستيقاظ'),h('b',{},time12(hhmm(end))),next?note('التالي · '+next.title+' · '+time12(next.time)):null,
       next&&end>=next.at?h('strong',{style:{color:'var(--warn)'}},'القيلولة بتتعارض مع الموعد'):null]);
   }
   async function change(fn){
     try{await store.checkedEdit(fn);return true}catch{toast('ما انحفظ التغيير. راجع حالة التخزين.',{kind:'warn'});return false}
   }
   function alarm(r){
     if(r.end<=Date.now())return toast('انتهى وقت القيلولة');
     if(isAndroid())location.href=phoneAlarmUrl(hhmm(r.end),'تطبيقي · قيلولة');
     else toast('اضبط المنبّه على '+time12(hhmm(r.end)));
   }
   function draw(){
     const r=store.state.napSession;
     if(r){
       const finish=async save=>{
         if(save&&Date.now()-r.start>86400000)return toast('مرّ أكثر من يوم، ألغِ المؤقت القديم.');
         if(await change(s=>{
           if(!s.napSession||s.napSession.start!==r.start)throw Error();
           if(save){
             const log=(s.restLog??={})[r.day]??={};
             (log.naps??=[]).push({start:r.start,wake:Date.now(),minutes:Math.max(0,minutes(Date.now()-r.start)-r.delay)});
           }
           delete s.napSession;
         }))close();
       };
       fill(body,[h('div',{class:'wm-panel'},h('div',{class:'wm-banner'},h('small',{},'موعد الاستيقاظ'),h('b',{},time12(hhmm(r.end))),note('بداية القيلولة '+time12(hhmm(r.start)))),
         r.end>Date.now()?action(isAndroid()?'افتح منبّه الهاتف':'عرض وقت المنبّه',()=>alarm(r)):null,
         note('تأكّد من حفظ المنبّه في تطبيق الساعة. إلغاء القيلولة هون ما بيلغي منبّه الهاتف.'),
         action('صحيت الآن',()=>finish(true),'secondary'),action('إلغاء القيلولة',()=>finish(false),'secondary'))]);
       return;
     }
     hours.oninput=()=>{const missing=target-Math.round(Number(hours.value)*60)-extra;custom.value=hours.value&&missing>=90&&available>=90?90:hours.value&&missing>=45&&available>=45?45:20;preview()};
     custom.oninput=buffer.oninput=preview;
     fill(body,[h('div',{class:'wm-panel'},face,label('نوم الليلة الماضية بالساعات · اختياري',hours),
       note('هدف روتينك '+fmt(target)+' · قيلولات مسجّلة '+fmt(extra)),choices,
       h('div',{class:'wm-grid'},label('المدة بالدقائق',custom),label('مهلة النوم بالدقائق',buffer)),
       action('ابدأ القيلولة',async()=>{
         if(!Number.isInteger(length)||length<1||length>240||!Number.isInteger(delay)||delay<0||delay>60)return toast('المدة ١–٢٤٠ دقيقة والمهلة حتى ٦٠ دقيقة');
         const night=hours.value===''?null:Math.round(Number(hours.value)*60);
         if(night!=null&&(!Number.isFinite(night)||night<0||night>1440))return toast('راجع عدد ساعات النوم');
         const start=Date.now(),end=start+(delay+length)*60000;
         if(await change(s=>{
           if(s.napSession)throw Error();
           const log=(s.restLog??={})[day]??={};log.night=night;s.napSession={start,end,delay,day};
         }))draw();
       }),note('بعد البدء اضبط المنبّه في تطبيق الساعة.'))]);
     preview();
   }
   draw();
 });
}
