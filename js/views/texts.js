import {h,icon,bar,openSheet,fill,segmented,confirmSheet,toast,empty} from '../ui.js';
import {store,uid} from '../store.js';
import {logicalToday} from '../prayer.js';
import {shortDate,addDays} from '../dates.js';

const types={poem:'قصيدة',text:'نص'};
const button=(label,onclick,cls='btn secondary')=>h('button',{type:'button',class:cls,onclick},label);
const lines=text=>text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
const find=id=>store.state.textMemory.find(x=>x.id===id);
const count=x=>x.parts.filter(p=>p.done).length;
const label=x=>count(x)+' من '+x.parts.length+(x.type==='poem'?' بيت':' مقطع');
const hint=t=>h('p',{class:'hint'},t);
const due=(x,today)=>x.review && x.review<=today;
const step=x=>x.parts.findIndex(p=>!p.done);
async function change(id,expected,apply,after) {
  try {
    await store.checkedEdit(s=>{
      const i=s.textMemory.findIndex(x=>x.id===id);
      if(JSON.stringify(s.textMemory[i])!==JSON.stringify(expected))throw Error('changed');
      apply(s.textMemory,i);
    });
    after?.();
  }catch(e){toast(e.message==='changed'?'تغيّر النص، افتحه من جديد.':'تعذّر الحفظ. بقي تقدّمك السابق.',{kind:'warn'})}
}
export function textAdd(){
  return h('button',{class:'icon-btn','aria-label':'نص جديد',onclick:()=>editor()},icon('plus',20));
}
export function renderTexts({today}) {
  const all=[...store.state.textMemory].sort((a,b)=>Number(!!due(b,today))-Number(!!due(a,today)));
  const n=all.filter(x=>due(x,today)).length;
  return h('div',{class:'memory-list'},
    all.length?hint(n?'للمراجعة اليوم · '+n:'ابدأ بالمقطع التالي أو راجع ما حفظت.'):null,
    all.map(x=>button([h('span',{class:'memory-line'},icon(x.type==='poem'?'pen':'book-open',18),
      h('b',{},x.title),h('small',{},types[x.type])),
      bar(count(x)/x.parts.length,{color:'var(--accent)'}),
      h('span',{class:'memory-line'},label(x),h('small',{},due(x,today)?'حان وقت المراجعة':x.review?'مراجعة '+shortDate(x.review):'تابع الحفظ'))],
      ()=>practice(x.id),'memory-entry')),
    all.length?button('إضافة نص',()=>editor(),'btn block'):
      empty('book-open','احفظ قصيدة بيتًا بيتًا أو قسّم أي نص إلى مقاطع.',button('أضف قصيدة أو نصًا',()=>editor(),'btn')));
}
function editor(original){
  let type=original?.type||'poem';
  const title=h('input',{type:'text',value:original?.title||'',placeholder:'العنوان',maxlength:120});
  const content=h('textarea',{rows:8,value:original?.parts.map(p=>p.text).join('\n')||'',placeholder:'كل بيت أو مقطع بسطر'});
  const field=(name,input)=>h('label',{class:'field'},h('span',{class:'field-label'},name),input);
  const preview=hint('');
  const refresh=()=>{preview.textContent='عدد المقاطع · '+lines(content.value).length};
  content.oninput=refresh;refresh();
  const initial=[type,title.value,content.value];
  const dirty=()=>type!==initial[0]||title.value!==initial[1]||content.value!==initial[2];
  const guard=async close=>{if(!dirty()||await confirmSheet('تجاهل التعديلات؟','لن تُحفظ التغييرات الأخيرة.','تجاهل'))close()};
  openSheet(original?'تعديل النص':'إضافة للحفظ',(body,close)=>{
    const save=async()=>{
      const parts=lines(content.value);
      if(!parts.length||!title.value.trim())return toast('اكتب عنوانًا ومقطعًا واحدًا على الأقل.',{kind:'warn'});
      const old=new Map();
      for(const p of original?.parts||[]){
        if(!old.has(p.text))old.set(p.text,[]);
        old.get(p.text).push(p);
      }
      const item={id:original?.id||uid('txt'),type,title:title.value.trim(),
        parts:parts.map(text=>old.get(text)?.shift()||{text,done:false})};
      const removed=[...old.values()].flat().filter(p=>p.done).length;
      if(removed&&!await confirmSheet('تعديل مقاطع محفوظة؟','سيتغيّر أو يُحذف '+removed+' من المقاطع المحفوظة. يبقى تقدّم المقاطع المطابقة.','متابعة'))return;
      if(step(item)<0){item.review=original.review;item.reviews=original.reviews;item.lastReview=original.lastReview}
      await change(item.id,original,(list,i)=>{if(i<0)list.unshift(item);else list[i]=item},close);
    };
    const kind=h('div');
    const draw=()=>fill(kind,[segmented(Object.entries(types).map(([value,label])=>({value,label})),type,v=>{type=v;draw()})]);
    draw();
    fill(body,[kind,field('عنوان النص',title),field('كل بيت أو مقطع بسطر',content),preview,
      h('div',{class:'two'},button('إلغاء',()=>guard(close)),button('حفظ النص',save,'btn'))]);
  },{guard});
}
function practice(id){
  let index=Math.max(0,step(find(id))),hidden=false,off;
  openSheet('حفظ ومراجعة',(body,close)=>{
    function render(){
      const x=find(id);
      if(!x)return;
      index=Math.min(index,x.parts.length-1);
      const p=x.parts[index],complete=step(x)<0;
      const move=n=>{index=(index+n+x.parts.length)%x.parts.length;render()};
      const mark=()=>change(id,x,(list,i)=>{
        const item=list[i];
        item.parts[index].done=!p.done;
        item.reviews=0;item.lastReview=null;
        item.review=step(item)<0?addDays(logicalToday(),1):null;
      },()=>{if(!p.done&&step(find(id))>=0){index=step(find(id));render()}});
      const review=()=>change(id,x,(list,i)=>{
        const item=list[i];
        item.reviews=(item.reviews||0)+1;
        item.review=addDays(logicalToday(),[3,7,14,30][Math.min(3,item.reviews-1)]);
        item.lastReview=logicalToday();
      },()=>toast('سُجّلت المراجعة'));
      fill(body,[h('div',{class:'memory-line'},h('b',{},x.title),label(x)),
        bar(count(x)/x.parts.length,{color:'var(--accent)'}),
        hint('المقطع '+(index+1)+' من '+x.parts.length),
        button(hidden?'اضغط لكشف المقطع':p.text,()=>{hidden=!hidden;render()},'memory-verse'),
        h('div',{class:'memory-controls'},button('السابق',()=>move(-1)),button(hidden?'كشف':'إخفاء',()=>{hidden=!hidden;render()}),button('التالي',()=>move(1))),
        button(p.done?'تراجع عن حفظ المقطع':'حفظت المقطع',mark,'btn block'),
        complete?[hint('اكتمل الحفظ · المراجعة '+shortDate(x.review)),x.lastReview!==logicalToday()?button('راجعت النص كاملًا',review,'btn secondary block'):null]:null,
        h('div',{class:'two'},button('تعديل النص',()=>editor(x)),button('حذف النص',async()=>{
          if(await confirmSheet('حذف النص؟','ينحذف النص وتقدّم الحفظ والمراجعة.','حذف'))await change(id,x,(list,i)=>list.splice(i,1),close);
        },'btn danger'))]);
    }
    render();off=store.subscribe(render);
  },{onClose:()=>off?.()});
}
