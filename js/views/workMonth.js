import {pickerField,currencyField,h,icon,fill,openSheet,toast,confirmSheet} from '../ui.js';
import {store} from '../store.js';
import {LEAVES,applyLeave,balances,policyFor,saveSchedule,scheduleAt,baseShift,startFromLeave} from '../shifts.js';
import {daysBetween,monthLabel,shortDate,WEEKDAYS,parseISO,addDays,daysInMonth,time12} from '../dates.js';
import {openBag} from './bag.js';

const shift=()=>store.state.settings.shift;
const btn=(label,onclick,cls='secondary')=>h('button',{type:'button',class:'btn block '+cls,onclick},label);
const note=text=>h('p',{class:'wm-note'},text);
const field=(title,input)=>h('label',{class:'field'},h('span',{class:'field-label'},title),input);
const input=(type,value,attrs={})=>type==='date'||type==='time'
  ? pickerField(attrs.title,value,type) : h('input',{type,value,...attrs});
const switchFor=(el,label)=>h('label',{class:'wm-pay'},h('span',{},label),h('span',{class:'switch'},el,h('i')));
const warn=msg=>toast(msg,{kind:'warn'});
const grid=(...items)=>h('div',{class:'wm-grid'},...items);
const dayName=d=>WEEKDAYS[parseISO(d).getDay()];
const lastDay=m=>m+'-'+daysInMonth(+m.slice(0,4),+m.slice(5)-1);
function summary(rule){
  if(!rule?.enabled)return 'النوبات متوقفة';
  return [rule.leave?.date&&'الطلعة '+dayName(rule.leave.date)+' '+time12(rule.leave.time),
    ...rule.pattern.map(p=>p.days+(p.kind==='work'?' شغل':' بيت'))].filter(Boolean).join(' · ');
}
async function commit(change,close,refresh){
  try{await store.checkedEdit(s=>change(s.settings.shift))}
  catch{warn('تعذّر حفظ التغييرات. راجع حالة التخزين.');return}
  close();refresh?.();toast('انحفظت التغييرات');
}

export const workActions=(month,today,refresh)=>h('button',{class:'icon-btn','aria-label':'النوبات والإجازات',onclick:()=>openWorkMonth(month,today,refresh)},icon('gear',18));
export function monthWorkNote(month,today,refresh){
  const periods=shift().periods||[], a=scheduleAt(month+'-01'), b=scheduleAt(lastDay(month));
  const prior=periods.length&&b!==periods.at(-1);
  if(!prior&&a===b)return null;
  return h('button',{class:'wm-alert',onclick:()=>openWorkMonth(month,today,refresh)},
    a!==b?'تغيّر الجدول خلال الشهر · '+shortDate(b.from)+' · '+summary(b):'جدول سابق · '+summary(b));
}
const money=b=>Object.entries(b.deductions).map(([unit,n])=>n+' '+unit).join(' + ')+(b.unknown?' · '+b.unknown+' يوم بلا سعر':'');
export function openWorkMonth(month,today,refresh){
  openSheet('النوبات والإجازات',(body)=>{
    function render(){
      const sh=shift(),r=scheduleAt(lastDay(month)),b=balances(sh,month),year=month.slice(0,4);
      const reload=()=>{render();refresh?.()};
      fill(body,[h('div',{class:'wm-panel'},
        h('div',{class:'wm-banner'},h('small',{},monthLabel(month)),h('b',{},summary(r)),
          b.unpaid?note((b.unpaid===2?'يومان بلا راتب':b.unpaid+' يوم بلا راتب')+' · الخصم التقديري '+money(b)):null),
        btn('إعدادات النوبة',()=>editSchedule(month,today,reload)),
        sh.periods?.length?h('details',{},h('summary',{},'سجل جداول النوبات'),[...sh.periods].reverse().map(x=>note((x.from==='0001-01-01'?'الجدول الأصلي':'من '+x.from)+' · '+summary(x)))):null,
        h('b',{},'رصيد الإجازات · '+year),
        grid(...Object.entries(LEAVES).map(([key,name])=>{
          const cap=b.policy.limits[key],used=b.used[key];
          return h('div',{class:'wm-tile'},h('small',{},name),h('b',{},cap==null?used+' مستخدمة':(cap-used)+' متبقية'),note(cap==null?'حد مفتوح':'استُخدم '+used+' من '+cap));
        })),
        b.unclassified?note('إجازات سابقة بلا تصنيف · '+b.unclassified+' خلال السنة. عدّلها لتدخل في الرصيد.'):null,
        btn('الرصيد وأجر اليوم',()=>editPolicy(year,reload)),
        r?.enabled?btn('إجازة أو شغل إضافي',()=>openLeaveSheet(month===today.slice(0,7)?today:month+'-01',reload),''):null,
        b.days.map(x=>btn(shortDate(x.day)+' · '+(LEAVES[x.type]||'حدّد النوع')+(x.paid===false&&x.rate!=null?' · −'+x.rate+' '+x.currency:''),()=>openLeaveSheet(x.day,reload))),
        r?.enabled?btn('أغراض الشغل',()=>openBag(today)):null)]);
    }
    render();
  });
}
function editSchedule(month,today,refresh){
  const sh=shift(),r=scheduleAt(lastDay(month))||sh;
  const from=input('date',month===today.slice(0,7)?today:month+'-01',{title:'يبدأ تطبيق التغيير من'});
  const enabled=input('checkbox','1',{checked:r.enabled||(!sh.periods&&!sh.start)});
  const leave=input('date',r.leave?.date||from.value,{title:'تاريخ الطلعة'}),time=input('time',r.leave?.time||'22:30',{title:'وقت الطلعة'});
  const home=input('number',r.pattern[0].days),work=input('number',r.pattern[1].days);
  const hint=note('');
  function preview(){
    hint.textContent=enabled.checked&&leave.value&&time.value?'الطلعة '+dayName(leave.value)+' · أول يوم دوام '+shortDate(time.value>='15:00'?addDays(leave.value,1):leave.value):'تبقى الجداول السابقة محفوظة';
  }
  openSheet('إعدادات النوبة',(body,close)=>{
    body.append(h('div',{class:'wm-panel',oninput:preview},switchFor(enabled,'تفعيل النوبات'),field('يبدأ تطبيق التغيير من',from),
      note('الأيام قبل تاريخ السريان بتضل على جدولها السابق.'),
      grid(field('تاريخ الطلعة',leave),field('وقت الطلعة',time)),grid(field('أيام الشغل',work),field('أيام البيت',home)),hint,
      btn('حفظ الجدول',async()=>{
        const pattern=[{kind:'home',days:Number(home.value)},{kind:'work',days:Number(work.value)}];
        if(!from.value||!leave.value||!time.value||pattern.some(p=>!Number.isInteger(p.days)||p.days<1||p.days>30))return warn('حدّد التاريخ والوقت ومدة من ١ إلى ٣٠ يومًا');
        const rule={enabled:enabled.checked,from:from.value,pattern,leave:{date:leave.value,time:time.value},start:startFromLeave(leave.value,time.value,pattern)};
        const draft=structuredClone(sh);saveSchedule(draft,rule);
        const changed=Object.keys(sh.overrides||{}).filter(d=>baseShift(d,sh)?.kind!==baseShift(d,draft)?.kind);
        if((rule.from<today||changed.length||sh.periods?.some(p=>p.from===rule.from))&&!await confirmSheet('اعتماد الجدول من '+rule.from+'؟',changed.length?'سيتغيّر الدوام في '+changed.length+' من الأيام المعدّلة. تُحفظ السجلات وتُحتسب الإجازات على أيام الدوام فقط.':'سيتغيّر التقويم من هذا التاريخ حتى الجدول التالي.','اعتماد',{danger:false}))return;
        await commit(s=>saveSchedule(s,rule),close,refresh);
      },'')));
    preview();
  });
}
function editPolicy(year,refresh){
  const p=policyFor(shift(),year),rate=input('number',p.rate??''),currency=currencyField(p.currency);
  const limits={},paid={};
  openSheet('الإجازات والأجر · '+year,(body,close)=>{
    body.append(h('div',{class:'wm-panel'},grid(field('أجر يوم الدوام',rate),field('العملة',currency)),
      note('اترك العدد فارغًا للحد المفتوح. الأجر وحالة الدفع يُحفظان مع كل إجازة.'),
      Object.entries(LEAVES).map(([key,label])=>{
        limits[key]=input('number',p.limits[key]??'',{placeholder:'بلا حد',inputmode:'numeric'});
        paid[key]=input('checkbox','1',{checked:p.paid[key],disabled:key==='unpaid'});
        return h('div',{class:'wm-quota'},field(label,limits[key]),key==='unpaid'?h('span',{class:'wm-fixed'},icon('minus',13),'يُخصم الأجر'):switchFor(paid[key],'مدفوعة'));
      }),btn('حفظ الرصيد',async()=>{
        const policy={rate:rate.value===''?null:Number(rate.value),currency:currency.value.trim(),limits:{},paid:{}};
        if(!policy.currency||policy.rate!==null&&(!Number.isFinite(policy.rate)||policy.rate<0))return warn('راجع الأجر والعملة');
        for(const key of Object.keys(LEAVES)){
          const v=limits[key].value;
          if(v!==''&&(!Number.isInteger(+v)||+v<0||+v>366))return warn('الرصيد بين صفر و٣٦٦ يومًا');
          policy.limits[key]=v===''?null:+v;policy.paid[key]=paid[key].checked;
        }
        await commit(s=>{(s.years??={})[year]=policy},close,refresh);
      },'')));
  });
}
export function openLeaveSheet(start,onDone,suggested=''){
  const original=shift().overrides?.[start];
  let kind=original?.kind||(baseShift(start)?.kind==='home'?'work':'home');
  const type=pickerField('نوع الإجازة',original?.type||(suggested?'exam':'admin'),Object.entries(LEAVES).map(([value,label])=>({value,label})));
  const reason=input('text',original?.reason||suggested,{maxlength:80});
  const date=input('date',start,{title:'من'}),until=input('date',start,{title:'حتى'}),hint=note('');
  const days=()=>{
    const list=[];if(!date.value||!until.value||daysBetween(date.value,until.value)>365)return [];
    for(let d=date.value;d&&d<=until.value&&list.length<367;d=addDays(d,1))if(baseShift(d)&&baseShift(d).kind!==kind)list.push(d);
    return list;
  };
  const draft=()=>{
    const list=days();
    if(!list.length||list.length>366)throw Error('اختر أيامًا مناسبة للنوبة ضمن سنة واحدة');
    if(list.some(d=>d!==start&&shift().overrides?.[d]))throw Error('في يوم معدّل مسبقًا ضمن الفترة. عدّله على حدة.');
    const copy=structuredClone(shift());
    if(original)delete copy.overrides[start];
    applyLeave(copy,list,{kind,type:type.value,reason:reason.value.trim()});
    if(original&&original.type===type.value&&original.rate!=null&&typeof original.paid==='boolean'&&kind==='home'){
      Object.assign(copy.overrides[list.includes(start)?start:list[0]],{paid:original.paid,rate:original.rate,currency:original.currency});
    }
    return {list,copy};
  };
  function preview(){
    try{
      const {list,copy}=draft(),months=new Set(list.map(d=>d.slice(0,7)));
      hint.textContent=list.length+' يوم'+(kind==='work'?' شغل إضافي':' · '+[...months].map(m=>{
        const b=balances(copy,m),k=type.value,limit=b.policy.limits[k];
        return monthLabel(m)+' · '+(limit==null?'المستخدم '+b.used[k]:'المتبقي '+(limit-b.used[k]))+' · خصم الشهر '+(money(b)||'0');
      }).join(' / '));
    }catch(e){hint.textContent=e.message}
  }
  openSheet(original?'تعديل اليوم':'إجازة أو شغل إضافي',(body,close)=>{
    const save=async()=>{
      let result;try{result=draft()}catch(e){return warn(e.message)}
      const over=[...new Set(result.list.map(d=>d.slice(0,7)))].some(d=>{const b=balances(result.copy,d.slice(0,7)),cap=b.policy.limits[type.value];return cap!=null&&b.used[type.value]>cap});
      if(kind==='home'&&over&&!await confirmSheet('تجاوزت الرصيد','تسجيل الإجازة رغم تجاوز المسموح؟','تسجيل',{danger:false}))return;
      await commit(s=>{s.overrides=result.copy.overrides},close,onDone);
    };
    date.onchange=()=>{until.setValue(date.value);preview()};
    const mode=pickerField('تغيير الدوام',kind,[{value:'home',label:'إجازة'},{value:'work',label:'شغل إضافي'}],v=>{kind=v;type.disabled=kind==='work';preview()});
    type.disabled=kind==='work';
    body.append(h('div',{class:'wm-panel',oninput:preview},grid(field('تغيير الدوام',mode),field('نوع الإجازة',type)),grid(field('من',date),field('حتى',until)),
      note('تُستثنى أيام الراحة تلقائيًا من الإجازة.'),field('السبب',reason),hint,btn('حفظ',save,''),
      original?btn('إلغاء التعديل وإرجاع اليوم',async()=>{if(await confirmSheet('إرجاع اليوم لجدول النوبة؟','يعود الرصيد ويُلغى الخصم المرتبط بهذا اليوم.','إرجاع'))await commit(s=>applyLeave(s,[start],{remove:true}),close,onDone)},'danger'):null));
    preview();
  });
}
