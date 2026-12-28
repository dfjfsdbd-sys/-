import { h, icon, bar, fill, segmented, openSheet, toggleRow, toast, confirmSheet } from '../ui.js';
import { store } from '../store.js';
import { logicalToday } from '../prayer.js';
import { addDays, shortDate, WEEKDAYS, parseISO } from '../dates.js';
import { adhkarList,adhkarSettings,adhkarProgress,replaceSession,adhkarWeek,loadAdhkarSession,lastAdhkarTap,undoAdhkarTap,setAdhkarTarget,saveAdhkarSession } from '../adhkar.js';
import { secTitle } from './components.js';

const box=(cls,...c)=>h('div',{class:cls},...c);
const title=t=>h('span',{class:'row-title'},t);
const sub=t=>h('span',{class:'row-sub wrap'},t);
const hint=t=>h('p',{class:'hint'},t);
const action=(text,fn,cls='link-btn')=>h('button',{class:cls,type:'button',onclick:fn},text);
const err=()=>toast('تعذّر الحفظ، جرّب مرة تانية.',{kind:'warn'});
function link(ic,label,note,fn){
  return action([h('span',{class:'row-ic'},icon(ic,16)),h('span',{class:'row-main'},title(label),sub(note)),icon('chevL',14)],fn,'row');
}
const lists=['morning','evening'];
function summary(w) {
  return 'كامل '+w.full+' · جزئي '+w.partial+' · لم يبدأ '+w.empty;
}
export function weekBlock(today,openReader){
  return [secTitle('آخر 7 أيام',{ic:'chart',action:action('التفاصيل',()=>openWeek(today,'morning',openReader))}),
    box('group rows',lists.map(id=>{
      const w=adhkarWeek(today,id);
      return link(id==='morning'?'sunrise':'sunset',adhkarList(id).name,summary(w)+' · '+w.average+'%',()=>openWeek(today,id,openReader));
    }))];
}
function openWeek(today,id,openReader){
  let unsub;
  openSheet('الأذكار خلال أسبوع',body=>{
    function draw(){
      const w=adhkarWeek(today,id);
      fill(body,[
        segmented(lists.map(value=>({value,label:adhkarList(value).name})),id,v=>{id=v;draw()},'القائمة'),
        box('rows sheet-rows',box('row',h('span',{class:'row-main'},title('متوسط الإنجاز'),sub(summary(w))),h('b',{class:'num az-average'},w.average+'%'))),
        box('rows sheet-rows',w.days.map(d=>action([
          h('span',{class:'row-main'},title(d.day===today?'اليوم':WEEKDAYS[parseISO(d.day).getDay()]+' '+shortDate(d.day)),bar(d.fraction,{cls:d.done?'thin good':'thin'})),
          h('span',{class:'num az-detail'},d.detail),h('span',{class:'pill '+(d.done?'good':d.started?'warn':'')},d.state),icon('chevL',12)
        ],()=>openReader(id,d.day),'row'))),
        hint('كل ذكر مكتمل يُحسب مرة واحدة مهما كان عدد تكراراته.')
      ]);
    }
    draw();unsub=store.subscribe(draw);
  },{onClose:()=>unsub?.()});
}

function editNumber(text,value,max,save,editToday=false){
  openSheet(editToday?'تصحيح العدد':'عدد التكرارات',(body,close)=>{
    const field=h('input',{type:'number',inputmode:'numeric',min:editToday?0:1,max,step:1,value,'aria-label':'العدد'});
    const ok=action('حفظ',async()=>{
      const n=field.valueAsNumber;
      if(!Number.isInteger(n)||!field.checkValidity())return toast('تأكّد من العدد');
      ok.disabled=true;
      try {await save(n);close()} catch {ok.disabled=false;err()}
    },'btn');
    body.append(h('label',{class:'field'},h('span',{class:'field-label'},text),field),
      hint(editToday?'بيتحدّث التقدّم والتعهّد لهاليوم فقط.':'بيبدأ التعديل من بكرة. الأيام السابقة بتحتفظ بأعدادها.'),
      box('two',action('إلغاء',close,'btn secondary'),ok));
  });
}
function openIndex(day,list,jump){
  const counts=loadAdhkarSession(day,list.id);
  const p=adhkarProgress(day,list.id);
  openSheet('فهرس '+list.name,body=>{
    const rows=list.items.map((it,i)=>{
      const n=counts[it.id]||0, full=n>=it.count;
      const label=it.title||it.text.slice(0,60);
      const go=action([h('span',{style:{color:full?'var(--good)':n?'var(--accent)':'var(--ink3)'}},icon(full?'checkCircle':n?'clock':'minus',15)),
        h('span',{class:'row-main'},h('span',{class:'row-title az-mini'},label),sub(full?'مكتمل':n?n+' من '+it.count+' · تابع من هون':'لم يبدأ')),icon('chevL',12)],()=>jump(i),'row-tap');
      return box('row',go,day<logicalToday()?action('تصحيح',()=>editNumber(label,n,it.count,v=>{
        const current=loadAdhkarSession(day,list.id);
        current[it.id]=v;
        if(!saveAdhkarSession(day,list.id,current))throw new Error('busy');
        jump(i);
      },true)):null);
    });
    fill(body,[box('sheet-section',p.detail+' · '+shortDate(day)),box('rows sheet-rows',rows),action('العودة للقراءة',()=>jump(),'btn secondary block')]);
    requestAnimationFrame(()=>rows.find((el,i)=>list.items[i].id===p.next?.id)?.scrollIntoView({block:'center'}));
  });
}

export function settings(list,day,go) {
  const id=list.id;
  openSheet(list.name,(body,close)=>{
    const jump=i=>{close();go(i)};
    function draw(){
      const st=adhkarSettings(id);
      const p=adhkarProgress(day,id),last=lastAdhkarTap(day,id);
      const set=patch=>{store.update(s=>{s.adhkar.lists[id]={...s.adhkar.lists[id],...patch}});draw()};
      const tomorrow=adhkarList(id,addDays(logicalToday(),1));
      const countRows=tomorrow.items.map(it=>{
        const label=it.title||it.text.slice(0,60);
        return action([h('span',{class:'row-main'},h('span',{class:'row-title az-mini'},label)),h('span',{class:'pill'},'×'+it.count)],
          ()=>editNumber(label,it.count,9999,async n=>{
            await setAdhkarTarget(id,it.id,n);draw();toast('بيبدأ العدد الجديد من بكرة');
          }),'row');
      });
      const next=p.next;
      fill(body,[
        box('rows sheet-rows',
          link('list','فهرس الأذكار',p.detail+(next?' · '+(next.title||next.text.slice(0,32)):''),()=>openIndex(day,list,jump)),
          last?link('undo','التراجع عن آخر عدّة',last.count+' من '+last.target+' · ترجع إلى '+(last.count-1),async()=>{
            if(p.done&&!await confirmSheet('تراجع عن آخر عدّة؟','بترجع القائمة جزئية وبيتحدّث التعهّد.','تراجع'))return;
            try {await undoAdhkarTap(day,id);jump(list.items.findIndex(it=>it.id===last.key))}catch{err()}
          }):null),
        box('rows sheet-rows',
          toggleRow({title:'بصفحة اليوم',sub:'بطاقة صغيرة بتذكّرك بوقتها',checked:st.enabled,onChange:v=>set({enabled:v})}),
          toggleRow({title:'من شروط التعهّد',sub:'اليوم ما بيكمل إلا فيها (إذا أساسية)',checked:st.core,onChange:v=>set({core:v,enabled:v||st.enabled})})),
        st.core?[segmented([{value:'essential',label:'أساسية'},{value:'secondary',label:'ثانوية'}],st.level||'essential',v=>set({level:v}),'الأهمية'),
          hint('كل ذكر مكتمل بيرفع نسبة اليوم. إذا الأذكار أساسية، لازم تكمّل القائمة.')]:null,
        hint('تعديل عدد التكرارات يبدأ من بكرة. الأيام السابقة بتحتفظ بأعدادها.'),
        !p.done?action('قرأت القائمة كاملة خارج التطبيق',async()=>{
          if(!await confirmSheet('تسجيل القائمة كاملة؟',list.name+' · '+shortDate(day)+'، منحتسب كل الأذكار لهاليوم فقط.','تسجيل',{danger:false}))return;
          try{
            const undo=await replaceSession(day,id,true);
            jump();
            toast('انحفظت القائمة كاملة',{action:'تراجع',onAction:async()=>{
              try{await undo()}catch{toast('تغيّر التقدّم، ما قدرنا نتراجع.')}
            }});
          }catch{err()}
        },'btn secondary block'):null,
        box('sheet-section','الأذكار وعدد مرات كل واحد'),box('rows sheet-rows',countRows)
      ]);
    }
    draw();
  });
}
