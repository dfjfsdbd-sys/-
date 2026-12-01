// الاسم بأول دخول: لازم يكون اسم حقيقي (حروف بس)، والتطبيق بيعرف لحاله شب ولا بنت من الأسماء المعروفة.
// إذا الاسم بيصير للتنين أو مش معروف، ما منختار شي والشخص بيختار.

const TASHKEEL = /[ً-ْٰـ]/g;
export const cleanName = (s) => String(s || '').replace(TASHKEEL, '').replace(/\s+/g, ' ').trim();
// مفتاح للمقارنة: الهمزات ألف، ى = ي، ة = ه
const key = (w) => w.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').toLowerCase();
const set = (s) => new Set(s.split(/\s+/).filter(Boolean).map(key));

const MALE = set(`محمد أحمد محمود مصطفى مصطفي علي عمر عثمان خالد يوسف ياسر ياسين إبراهيم ابراهيم إسماعيل اسماعيل إسحاق يعقوب موسى عيسى يحيى زكريا زكرياء سليمان داود داوود أيوب يونس نوح آدم ادم
حسن حسين حسان حسام حمزة طلحة أسامة اسامة عبيدة أبو معاذ معاوية بلال أنس عمار عمّار سعد سعيد زيد زياد طارق ماهر مازن مهند مجد باسل باسم بشار بشير جمال رامي رامز رائد راشد رضا ربيع
سامر سامي سليم شادي صالح صلاح ضياء عادل عامر عدنان عصام علاء عماد غسان فادي فارس فراس فيصل قاسم كريم كمال لؤي ليث مالك مأمون مراد مروان مصعب معتز منذر منير مهدي ناصر نبيل نزار نضال
هاني هشام همام وائل وسيم وليد يامن يزن أمجد أيمن إياد اياد أكرم أنور بكر تامر تيم جابر جعفر حازم حامد حكم خليل رياض زاهر سفيان شريف صهيب طه عبادة عروة عكرمة غياث قتيبة قصي مثنى محسن
مرهف مؤمن نادر نصر هادي يمان عبيد قيس سيف براء مجاهد حذيفة سراج أيهم كنان جواد بهاء أسعد جاد حمدي حمدان رشيد زهير سالم سلمان شاكر صبحي صفوان طلال عزام عبود عمرو غازي فؤاد فواز
كنعان لطفي ماجد محيي مختار مرتضى مجتبى منصور مهيب ميسرة نبهان نزيه نعمان هيثم وضاح ياسين يسار يزيد أنيس أويس بدر بسام ثائر جلال حبيب حمود خضر ذياب رافع رأفت رعد زكي سامح سهيل شهاب
صخر عاصم عبدو عزيز عصمت علوان عمران عوض غيث فاروق فايز فهد فهمي قتادة لبيب مأمون  معن مهيار مؤيد ناجي نجيب نديم نوفل هلال وحيد  يعرب أوس إلياس الياس حيدر`);

const FEMALE = set(`فاطمة خديجة عائشة مريم زينب سارة سارا سلمى ليلى هدى منى رهف ريم رغد رنا رشا ديما دانة دانا لانا لينا لين لمى لما جنى جنا غنى شهد روان رزان ميس مايا ميار يارا هيا هبة آية اية
إسراء اسراء آلاء الاء دعاء بتول حلا تسنيم نغم نسرين عبير كوثر سعاد سمر سماح سهى سوسن صفاء وفاء هيفاء أسماء اسماء شيماء علياء نجلاء لمياء رحاب رباب حنان حنين أمل امل أماني اماني آمنة امنة
أمينة امينة بشرى بيسان تالا تيماء جمانة جميلة حياة خلود دلال ربا رؤى رولا رنيم رندة رهام روعة ريما ريتاج زهراء زهرة سجى سدرة سناء سهير سيرين شام شذى شروق صبا ضحى عفاف علا غادة غدير
غزل فرح لبنى لجين لميس ماريا مرام مروة ملك منار مها ميساء ميرا نادين نادية ناديا نجوى ندى نسمة نهى نوال هالة هناء هند وعد ولاء يسرى يمنى ياسمين جوري لارا سيدرا سيلين آلين الين روز رانيا
هيام ابتسام انتصار اعتدال سميرة سميحة نبيلة نزيهة إيمان ايمان رقية رقيه حفصة صفية سمية سمية جويرية أروى اروى لبابة بلقيس رتاج ريتا تقى تقوى إخلاص اخلاص إسلام آمال امال بثينة بسمة
جيهان حسناء خولة دينا رحمة رفيف رزان روند ريهام سلافة سوزان شيرين صابرين عزة عهد غيداء فدوى فريال لوجين ماسة مايسة منيرة ميسون نارين هديل وسن وجدان يقين يسرا`);

// بيصيروا للتنين: ما منخمّن
const BOTH = set(`نور جهاد إحسان احسان صباح رجاء وئام وسام بيان جود سلام فرات عدي رضى عطاء زين`);

// الأسماء بالإنكليزي (متل اسم حساب جوجل)
for (const n of 'mohammad mohammed muhammad mohamed mohamad ahmad ahmed mahmoud omar umar ali yasir yaser yasser yousef youssef yusuf khaled khalid hamza osama usama ibrahim ismail hasan hassan hussein husam bilal anas ammar saad saeed zaid ziad tarek tariq maher mazen muhannad majd basel bashar rami samer sami salah adel amer adnan alaa imad ghassan fadi fares firas faisal kareem karim malek malik marwan musab moaz muath abdullah abdulrahman abdo abed louay laith yamen yazan ayman iyad tamer taim hazem jaber khalil riad sufian suhaib taha obada qusai moamen nader hadi yaman qais saif baraa huthaifa ayham kenan jawad mustafa musa issa yahya zakaria sulaiman dawood ayoub younes adam noah'.split(' ')) MALE.add(n);
for (const n of 'fatima fatma khadija aisha aysha maryam mariam zainab zeinab sara sarah salma layla laila leila huda mona muna rahaf reem raghad rana rasha dima dana lana lina leen lama jana ghina shahd rawan razan mais maya mayar yara haya hiba heba aya israa doaa batoul hala tasneem nagham nisreen abeer kawthar suad samar samah suha sawsan safaa wafaa haifa asmaa shaimaa aliaa lamia rehab hanan haneen amal amani amina bushra bisan tala joumana jamila hayat kholoud dalal ruba roaa rola raneem randa reham rima zahraa sajaa sidra sana shaza shorouk saba duha afaf ola ghada ghadeer ghazal farah lubna lujain lamees maria maram marwa malak manar maha maysaa mira nadeen nadine nadia najwa nada nesma noha nawal hala hanaa hind waad walaa yusra yumna yasmin yasmine jouri lara sedra selin rose rania ruqaya hafsa safiya sumaya arwa'.split(' ')) FEMALE.add(n);

const BAD = set(`اسم اسمي انا أنا مستخدم شخص تجربه تجربة تست لا ما بدي بلا مجهول test user name admin asd qwe abc xxx aaa hello hi`);

/** بيرجّع رسالة الغلط، أو null إذا الاسم تمام */
export function nameError(raw) {
  const s = cleanName(raw);
  if (!s) return 'اكتب اسمك';
  if (/[0-9٠-٩]/.test(s)) return 'الاسم بلا أرقام';
  if (!/^[ء-يa-zA-Z ]+$/.test(s)) return 'الاسم حروف بس — بلا رموز ولا نقاط';
  const words = s.split(' ');
  if (words.length > 3) return 'بيكفي اسمك الأول (أو اسمين)';
  if (words.some((w) => w.length < 2)) return 'اكتب الاسم كامل';
  if (/(.)\1\1/.test(s.replace(/ /g, ''))) return 'اكتب اسمك الحقيقي';
  if (BAD.has(key(words[0]))) return 'اكتب اسمك الحقيقي';
  if (/^[a-zA-Z ]+$/.test(s) && !/[aeiouyAEIOUY]/.test(s)) return 'اكتب اسمك الحقيقي';
  if (s.replace(/ /g, '').length > 30) return 'الاسم طويل كتير';
  return null;
}

/** 'male' | 'female' | null (إذا مش معروف أو بيصير للتنين) */
export function guessGender(raw) {
  const s = cleanName(raw);
  if (!s) return null;
  const words = s.split(' ');
  let first = words[0];
  const k0 = key(first);
  // عبد الله، عبد الرحمن، أبو بكر… / أم كلثوم
  if (k0 === 'عبد' || k0.startsWith('عبدال') || k0 === 'ابو' || k0 === 'ابوبكر') return 'male';
  if (k0 === 'ام' && words[1]) return 'female';
  if (words[1] && (key(words[1]) === 'الدين' || key(words[1]) === 'الهدي')) return key(words[1]) === 'الدين' ? 'male' : 'female';
  const k = key(first);
  if (BOTH.has(k)) return null;
  if (MALE.has(k)) return 'male';
  if (FEMALE.has(k)) return 'female';
  // علامات التأنيث بآخر الاسم (والمذكّر منها بالقائمة فوق)
  if (/ة$/.test(first)) return 'female';
  if (/اء$/.test(first) && first.length >= 4) return 'female';
  if (/ى$/.test(first)) return 'female';
  return null;
}
