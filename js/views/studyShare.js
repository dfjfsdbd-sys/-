import { icon as subjectIcon } from '../icons.js';
import { parts,isWork } from '../academics.js';
import { parseISO,MONTHS,WEEKDAYS,countText,time12 } from '../dates.js';

const join = (...items) => items.filter(Boolean).join(' · ');

export function shareHeading(entries){
  const n=entries.length;
  if(!n)return {title:'جدول المواعيد',count:''};
  const types=new Set(entries.map(e=>e.k || (isWork(e)?'تكليف':e.kindLabel)));
  const only=kind=>types.size===1&&types.has(kind);
  if(only('تكليف'))return {title:'التكاليف',count:countText(n,['تكليف واحد','تكليفان','تكاليف','تكليف'])};
  if(only('مذاكرة'))return {title:'جدول المذاكرات',count:countText(n,['مذاكرة واحدة','مذاكرتان','مذاكرات','مذاكرة'])};
  if(types.has('مذاكرة'))return {title:'المذاكرات والاختبارات',count:countText(n,['موعد واحد','موعدان','مواعيد','موعد'])};
  const title=only('امتحان نهائي')?'الاختبارات النهائية':only('امتحان عملي')?'الاختبارات العملية':'جدول الاختبارات';
  return {title,count:countText(n,['اختبار واحد','اختباران','اختبارات','اختبار'])};
}

// قائمة السماح لكل طرق المشاركة. لا نمرّر السجل الشخصي إلى رسّام البطاقات.
export function publicDetails(e,question){
  const work=isWork(e), date=parseISO(e.date);
  return {
    kind:work?'تكليف':e.kindLabel,
    part:parts[e.part], label:work?e.title:e.label,
    date:WEEKDAYS[date.getDay()]+' '+date.getDate()+' '+MONTHS[date.getMonth()]+' '+date.getFullYear(),
    time:time12(e.time), duration:e.duration?e.duration+' دقيقة':'',
    location:join(e.place,e.group?'الشعبة '+e.group:''),
    mark:e.outOf?'العلامة من '+e.outOf:'',
    questions:join(question,e.qcount?e.qcount+' سؤال':''),
    count:e.lectures?countText(e.lectures,['محاضرة واحدة','محاضرتان','محاضرات','محاضرة']):'',
    extra:[work&&e.description,work&&e.items?.length?'المستلزمات · '+e.items.map(x=>x.name).join('، '):'',
      e.lectureList?.map(x=>x.title).join('، ')].filter(Boolean),
  };
}
export function publicLines(e,question){
  const a=publicDetails(e,question);
  return [join(a.kind,a.part,a.label),join(a.date,a.time),join(a.duration,a.location),
    join(a.mark,a.questions,a.count),...a.extra].filter(Boolean);
}
export const studyText=data=>[data.t,...data.x.map(e=>[e.s,...e.info,...e.l.flatMap(l=>l[4]?l[4].map(([name,url])=>name+' '+url):l[1]?[l[1]]:[])].join('\n'))].join('\n\n');

const font=(size,bold=false)=>(bold?'700 ':'500 ')+size+'px "IBM Plex Sans Arabic", system-ui, sans-serif';
const scale=2, width=1080, maxHeight=1920;
const textRight=776, left=84, textWidth=textRight-left;
const ink='#f1f2fa', muted='#b4b9cc', accent='#58c6df';

function box(g,x,y,w,h,r,bg,stroke){
  g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=bg;g.fill();
  if(stroke){g.strokeStyle=stroke;g.lineWidth=2;g.stroke()}
}

function icon(g,key,x,y,size,color){
  // Vector paths keep small icons sharp offline, without an external icon font.
  const paths={
    calendar:'M5 4h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M7 2v4m10-4v4M3 9h18M9 15l2 2 4-4',
    clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    place:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    leaf:'M12 21v-6C6 15 3 12 2 6c6 0 10 3 10 9C12 7 16 3 22 3c0 7-4 10-10 10'
  };
  g.save();g.translate(x,y);g.scale(size/24,size/24);
  g.strokeStyle=color;g.lineWidth=2;g.lineCap='round';g.lineJoin='round';g.stroke(new Path2D(paths[key]));g.restore();
}

function drawDate(g,section,showYear){
  const {date:d,color,y,height}=section, x=902, half=Math.min(height/2,215)-28;
  const mid=y+28+half-(showYear?19:0);
  g.save();box(g,808,y+28,188,2*half,36,'#1c1c24');
  g.globalAlpha=.13;g.fillStyle=color;g.fill();g.globalAlpha=1;
  g.textAlign='center';
  g.font=font(76,true);g.fillText(String(d.getDate()),x,mid-12);
  g.font=font(31);g.fillStyle='#c1c5d2';g.fillText(MONTHS[d.getMonth()],x,mid+37,172);
  g.font=font(29);g.fillStyle='#a2a8ba';g.fillText(WEEKDAYS[d.getDay()],x,mid+80);
  if(showYear)g.fillText(String(d.getFullYear()),x,mid+120);
  g.restore();
}

function badge(g,text,right,baseline,w,color){
  g.save();
  if(color){
    g.globalAlpha=.12;box(g,right-w,baseline-37,w,51,26,color);
    g.globalAlpha=.4;g.strokeStyle=color;g.lineWidth=2;g.stroke();g.globalAlpha=1;
  }else box(g,right-w,baseline-37,w,51,26,'#1e1f2a','#ffffff15');
  g.font=font(27,!!color);g.textAlign='center';g.fillStyle=color||'#d0d4e2';
  g.fillText(text,right-w/2,baseline,w-25);g.restore();
}

async function drawSubject(g,s,x,y,size){
  const bg=g.createLinearGradient(x,y,x+size,y+size);
  bg.addColorStop(0,s.color);bg.addColorStop(1,'#181c28');
  g.save();
  box(g,x,y,size,size,24,bg,'#ffffff29');g.clip();
  try{
    if(s.picture){
      const img=new Image();img.src=s.picture;
      await img.decode();
      const side=Math.min(img.width,img.height);
      g.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,x,y,size,size);
      return;
    }
  }catch{/* Use the subject's built-in icon if the picture cannot load. */}
  finally{g.restore()}
  const el=subjectIcon(s.ic||'grad');el.style.position='absolute';el.style.visibility='hidden';
  document.body.append(el);
  const css=getComputedStyle(el,'::before');
  const glyph=css.content?.replace(/^["']|["']$/g,''),family=css.fontFamily,weight=css.fontWeight;
  el.remove();
  const face=weight+' '+Math.round(size*.48)+'px '+family;
  let available=false;
  if(glyph&&/Awesome/.test(family)&&glyph!=='none'){
    try{available=!!(await document.fonts.load(face,glyph)).length}catch{}
  }
  g.save();g.textAlign='center';g.textBaseline='middle';g.fillStyle=ink;
  g.font=available?face:font(Math.round(size*.46),true);
  g.fillText(available?glyph:s.subject.trim().slice(0,1),x+size/2,y+size/2);
  g.restore();
}

function legibleTint(color){
  if(!/^#[a-f0-9]{6}$/i.test(color))return color;
  const rgb=color.slice(1).match(/../g).map(c=>parseInt(c,16));
  const lum=rgb[0]*.21+rgb[1]*.72+rgb[2]*.07;
  const mix=Math.max(0,(144-lum)/(256-lum));
  return 'rgb('+rgb.map(n=>Math.round(n+(255-n)*mix)).join(',')+')';
}

function compactRows(e,wrap,showIcon){
  const a=e.card, rows=[];
  const add=(text,size,color,bold=false)=>{
    if(!text)return;
    for(const line of wrap(text,size,showIcon?542:710,bold)){
      rows.push({text:line,size,bold,color,height:size+11});
    }
  };
  const subject=a.part&&!e.s.includes(a.part)?e.s+' '+a.part:e.s;
  add(subject,42,ink,true);
  add(join(a.kind,a.label),29,e.c,true);
  add(join(a.time,a.location,a.count),28,'#c4c7d2');
  add(join(a.questions,a.duration,a.mark),28,muted);
  return rows;
}

async function drawCompact(g,s,showYear,showIcon){
  const {date:d,y,height,color}=s,center=y+Math.min(height/2,170);
  g.save();
  box(g,52,y,976,height,32,'#14151b','#ffffff18');g.clip();
  g.fillStyle=color;g.fillRect(1018,y,10,height);g.restore();
  g.save();
  const half=showYear?101:85,mid=center-(showYear?16:0);
  g.globalAlpha=.17;box(g,836,center-half,152,half*2,26,color);
  g.globalAlpha=1;g.textAlign='center';
  g.font=font(66,true);g.fillStyle=color;g.fillText(String(d.getDate()),912,mid-7);
  g.font=font(26);g.fillStyle=ink;g.fillText(MONTHS[d.getMonth()],912,mid+30,143);
  g.font=font(24);g.fillStyle=muted;g.fillText(WEEKDAYS[d.getDay()],912,mid+62);
  if(showYear)g.fillText(String(d.getFullYear()),912,mid+94);
  g.restore();
  if(showIcon)await drawSubject(g,s,90,center-70,140);
  let baseline=y+s.shift+17;
  for(const row of s.block){
    baseline+=row.height;g.font=font(row.size,row.bold);g.fillStyle=row.color;
    g.fillText(row.text,802,baseline,showIcon?542:710);
  }
}

function detailedRows(e,wrap,measure,icons){
    const a=e.card, rows=[];
    const kind=join(a.kind,a.part);
    measure.font=font(27,true);
    const tagWidth=Math.min(295,Math.ceil(measure.measureText(kind).width)+40);
    const reserve=tagWidth+20;
    const headings=wrap(e.s,44,textWidth-reserve-(icons?134:0),true);
    for(const [i,text] of headings.entries()){
      rows.push({text,size:44,color:ink,bold:true,height:64,tag:i===0?kind:null,tagWidth});
    }
    function add(text,size,color,{symbol,bold=false,divider=false}={}){
      if(!text)return;
      for(const [i,line] of wrap(text,size,textWidth-(symbol?46:0)-(icons&&rows.length===1?134:0),bold).entries()){
        rows.push({text:line,size,color,bold,symbol:i===0?symbol:null,indent:symbol?46:0,
          divider:divider&&i===0,height:size+20+(divider&&i===0?28:0)});
      }
    }
    add(a.label,31,e.c);
    add(join(a.time,a.duration),34,ink,{symbol:'clock',bold:true});
    add(a.location,32,muted,{symbol:'place'});
    measure.font=font(27);
    let chips=[],used=0;
    for(const text of [a.mark,a.questions,a.count].filter(Boolean)){
      const w=Math.min(textWidth,Math.ceil(measure.measureText(text).width)+38);
      if(used+w>textWidth){rows.push({chips,height:74});chips=[];used=0}
      chips.push({text,w});used+=w+13;
    }
    if(chips.length)rows.push({chips,height:74});
    a.extra.forEach((text,i)=>add(text,30,muted,{divider:i===0}));

    return rows;
}

export async function studyPages(data){
  await document.fonts?.ready;
  const measure=document.createElement('canvas').getContext('2d');
  function wrap(text,size,max,bold=false){
    measure.font=font(size,bold);
    const lines=[];
    for(const p of String(text).split('\n')){
      let line='';
      for(const word of p.split(/\s+/)){
        if(!word)continue;
        if(line&&measure.measureText(line+' '+word).width>max){lines.push(line);line=''}
        if(measure.measureText(word).width>max){
          for(const ch of word){if(measure.measureText(line+ch).width>max){lines.push(line);line=''}line+=ch}
        }else line+=(line?' ':'')+word;
      }
      if(line)lines.push(line);
    }
    return lines;
  }
  const years=new Set(data.x.map(e=>parseISO(e.d).getFullYear()));
  const year=years.size===1?[...years][0]:null;
  const compact=!!data.compact;
  const showYear=!year||(compact&&year!==parseISO(data.u).getFullYear());
  const minHeight=compact?(showYear?248:222):(year?266:304);
  const heading=shareHeading(data.x);
  const title=wrap(String(data.t||heading.title).replace(/\s+/g,' ').trim().slice(0,120),49,818,true);
  // At 2×, even the tall layout stays below 16 million pixels.
  const top=(compact?174:130)+title.length*66, bottom=(compact?3584:maxHeight)-112, gap=compact?22:26;
  const pages=[];
  let sections=[], y=top;
  function finish(){
    if(sections.length)pages.push({sections,height:y-gap+112});
    sections=[];y=top;
  }
  for(const item of data.x){
    const e={...item,c:legibleTint(item.c)};
    const date=parseISO(e.d);
    const rows=compact?compactRows(e,wrap,data.icons):detailedRows(e,wrap,measure,data.icons);
    // Never split an ordinary card. Only oversized entries continue onto another page.
    const padding=compact?58:62;
    const total=rows.reduce((n,row)=>n+row.height,padding);
    if(y+Math.max(minHeight,total)>bottom)finish();
    let first=true;
    while(rows.length){
      const block=[];
      let height=padding;
      if(!first){
        const text=wrap(e.s,34,textWidth-265,true)[0]+' · تابع';
        block.push({text,size:34,color:e.c,bold:true,height:58});height+=58;
      }
      if(y+height+rows[0].height>bottom)throw Error('تعذّر احتواء عنوان الجدول');
      while(rows.length&&y+height+rows[0].height<=bottom){
        const row=rows.shift();block.push(row);height+=row.height;
      }
      const actual=Math.max(minHeight,height);
      sections.push({date,continued:!first,ic:e.ic,subject:e.s,color:e.c,y,height:actual,block,shift:(actual-height)/2,picture:first?e.i:null});
      first=false;y+=actual+gap;
      if(rows.length)finish();
    }
  }
  finish();
  const out=[];
  const count=heading.count;
  for(const [i,page] of pages.entries()){
    const cv=document.createElement('canvas');
    cv.width=width*scale;cv.height=page.height*scale;
    const g=cv.getContext('2d');g.scale(scale,scale);
    const bg=g.createRadialGradient(width,0,0,width,0,1000);
    bg.addColorStop(0,'#1b3342');bg.addColorStop(.74,'#101420');bg.addColorStop(1,'#0c0d13');
    g.fillStyle=bg;g.fillRect(0,0,width,page.height);g.textAlign='right';g.direction='rtl';
    if(compact){
      g.font=font(54,true);g.fillStyle=ink;
      title.forEach((line,j)=>g.fillText(line,1024,118+j*66));
      const updated=parseISO(data.u);
      const stamp=updated.getDate()+' '+MONTHS[updated.getMonth()]+' '+updated.getFullYear();
      g.font=font(29);g.fillStyle=muted;g.fillText(join(count,stamp),1024,top-70);
    }else{
    box(g,918,46,112,112,33,'#17313c','#254956');
    icon(g,'calendar',945,72,58,accent);
    g.font=font(49,true);g.fillStyle=ink;
    title.forEach((line,j)=>g.fillText(line,888,92+j*66));
    g.font=font(30);g.fillStyle=muted;g.fillText(join(count,year),888,top-52);
    }
    for(const s of page.sections){
      if(compact){await drawCompact(g,s,showYear,data.icons);continue}
      const wash=g.createLinearGradient(48,s.y,550,s.y+200);
      wash.addColorStop(0,'#1c202b');wash.addColorStop(1,'#14151d');
      g.save();box(g,48,s.y,984,s.height,46,wash,'#ffffff1b');g.clip();
      g.fillStyle=s.color;g.fillRect(1021,s.y,11,s.height);g.restore();
      drawDate(g,s,!year);
      let baseline=s.y+s.shift+17;
      if(data.icons&&!s.continued)await drawSubject(g,s,left,s.y+31,112);
      for(const row of s.block){
        baseline+=row.height;
        let right=textRight;
        if(row.chips){
          for(const chip of row.chips){badge(g,chip.text,right,baseline,chip.w);right-=chip.w+13}
          continue;
        }
        if(row.tag){badge(g,row.tag,right,baseline-4,row.tagWidth,s.color);right-=row.tagWidth+20}
        if(row.symbol)icon(g,row.symbol,right-32,baseline-28,30,s.color);
        if(row.divider){g.fillStyle='#ffffff1a';g.fillRect(left,baseline-48,textWidth,2)}
        g.font=font(row.size,row.bold);g.fillStyle=row.color;
        g.fillText(row.text,right-(row.indent||0),baseline);
      }
    }
    const footerX=compact?580:970;
    icon(g,'leaf',footerX+15,page.height-75,38,'#76dbc1');
    g.font=font(30,true);g.fillStyle='#76dbc1';g.fillText('تطبيقي',footerX,page.height-46);
    if(pages.length>1){
      g.textAlign='left';g.direction='ltr';g.fillStyle=muted;g.fillText((i+1)+' / '+pages.length,58,page.height-46);
    }
    const blob=await new Promise(resolve=>cv.toBlob(resolve,'image/png'));
    cv.width=cv.height=0; // Release the full-resolution buffer before rendering another page.
    if(!blob)throw Error('image');
    out.push(blob);
  }
  return out;
}
