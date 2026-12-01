// السنن: بتختار شو بدك تلتزم منها، واللي التزمته بينزل مهمة يومية.
// when: وين بتطلع — prayer (بنافذة الصلاة)، morning، isha، sleep، all (طول اليوم)، friday (يوم الجمعة بس)
// slot: السنن اللي إلها مكان بسجلّ السنن اليومي (state.sunnah) متل الضحى والوتر والقبليات

export const SUNAN_CATS = [
  { k: 'prayer', name: 'الصلاة', icon: 'mosque' },
  { k: 'wudu', name: 'الوضوء', icon: 'hand-holding-droplet' },
  { k: 'food', name: 'الطعام والشراب', icon: 'utensils' },
  { k: 'sleep', name: 'النوم', icon: 'bed' },
  { k: 'friday', name: 'الجمعة', icon: 'calendar-day' },
  { k: 'daily', name: 'اليوم والليلة', icon: 'sun' },
];

export const SUNAN = [
  // الصلاة
  { id: 'rawatib', cat: 'prayer', kind: 'rawatib', when: 'prayer', icon: 'mosque', name: 'السنن الرواتب', desc: '12 ركعة: ركعتين قبل الفجر، 4 قبل الظهر وركعتين بعده، ركعتين بعد المغرب، وركعتين بعد العشاء.', hadith: '«من صلّى اثنتي عشرة ركعة في يوم وليلة بُني له بهنّ بيت في الجنة» — رواه مسلم' },
  { id: 'asr_b', cat: 'prayer', slot: 'asr_b', when: 'prayer', icon: 'cloud-sun', name: '4 ركعات قبل العصر', desc: 'بتطلع بنافذة صلاة العصر قبل الفرض.', hadith: '«رحم الله امرأً صلّى قبل العصر أربعاً» — رواه أبو داود والترمذي' },
  { id: 'maghrib_b', cat: 'prayer', slot: 'maghrib_b', when: 'prayer', icon: 'moon', name: 'ركعتين قبل المغرب', desc: 'بين الأذان والإقامة. بتطلع بنافذة صلاة المغرب.', hadith: '«صلّوا قبل صلاة المغرب» — رواه البخاري' },
  { id: 'isha_b', cat: 'prayer', slot: 'isha_b', when: 'prayer', icon: 'star', name: 'ركعتين قبل العشاء', desc: 'بين الأذان والإقامة. بتطلع بنافذة صلاة العشاء.', hadith: '«بين كل أذانين صلاة» — متفق عليه' },
  { id: 'duha', cat: 'prayer', slot: 'duha', when: 'morning', icon: 'sun', name: 'صلاة الضحى', desc: 'ركعتين أو أكتر، من بعد الشروق بربع ساعة لقبل الظهر بشوي.', hadith: '«ويُجزئ من ذلك ركعتان يركعهما من الضحى» — رواه مسلم' },
  { id: 'witr', cat: 'prayer', slot: 'witr', when: 'isha', icon: 'moon', name: 'الوتر', desc: 'ولو ركعة وحدة، آخر صلاة بالليل.', hadith: '«اجعلوا آخر صلاتكم بالليل وتراً» — متفق عليه' },
  { id: 'qiyam', cat: 'prayer', slot: 'qiyam', when: 'isha', icon: 'star', name: 'قيام الليل', desc: 'ولو ركعتين قبل النوم أو قبل الفجر.', hadith: '«أفضل الصلاة بعد الفريضة صلاة الليل» — رواه مسلم' },
  { id: 'tahiyya', cat: 'prayer', when: 'all', icon: 'door-open', name: 'تحية المسجد', desc: 'ركعتين أول ما تفوت عالجامع وقبل ما تقعد.', hadith: '«إذا دخل أحدكم المسجد فلا يجلس حتى يصلّي ركعتين» — متفق عليه' },
  { id: 'wudu_rak', cat: 'prayer', when: 'all', icon: 'hand-holding-droplet', name: 'ركعتين سنّة الوضوء', desc: 'بعد الوضوء ركعتين بقلب حاضر.', hadith: '«ما من مسلم يتوضأ فيحسن وضوءه ثم يقوم فيصلي ركعتين مقبلٌ عليهما بقلبه ووجهه إلا وجبت له الجنة» — رواه مسلم' },
  // الوضوء
  { id: 'siwak', cat: 'wudu', when: 'all', icon: 'tooth', name: 'السواك', desc: 'عند الوضوء والصلاة، وأول ما تفيق.', hadith: '«لولا أن أشقّ على أمتي لأمرتهم بالسواك عند كل صلاة» — متفق عليه' },
  { id: 'wudu_bism', cat: 'wudu', when: 'all', icon: 'hand-holding-droplet', name: 'التسمية قبل الوضوء', desc: '«بسم الله» قبل ما تبلّش.', hadith: '«لا وضوء لمن لم يذكر اسم الله عليه» — رواه أبو داود والترمذي' },
  { id: 'wudu_right', cat: 'wudu', when: 'all', icon: 'hands', name: 'البدء باليمين', desc: 'باليد اليمين والرجل اليمين، وكل عضو تلات مرات.', hadith: '«كان النبي ﷺ يعجبه التيمّن في تنعّله وترجّله وطهوره» — متفق عليه' },
  { id: 'wudu_dua', cat: 'wudu', when: 'all', icon: 'hands-praying', name: 'الدعاء بعد الوضوء', desc: '«أشهد أن لا إله إلا الله وحده لا شريك له، وأشهد أن محمداً عبده ورسوله».', hadith: '«…إلا فُتحت له أبواب الجنة الثمانية يدخل من أيّها شاء» — رواه مسلم' },
  // الطعام والشراب
  { id: 'food_bism', cat: 'food', when: 'all', icon: 'utensils', name: 'التسمية، والأكل باليمين ومما يليك', desc: 'قبل الأكل «بسم الله»، وإذا نسيت «بسم الله أوله وآخره».', hadith: '«يا غلام، سمِّ الله، وكل بيمينك، وكل مما يليك» — متفق عليه' },
  { id: 'food_hamd', cat: 'food', when: 'all', icon: 'hands', name: 'الحمد بعد الأكل', desc: '«الحمد لله الذي أطعمني هذا ورزقنيه من غير حولٍ مني ولا قوة».', hadith: '«…غُفر له ما تقدّم من ذنبه» — رواه أبو داود والترمذي' },
  { id: 'drink', cat: 'food', when: 'all', icon: 'glass-water', name: 'الشرب قاعد وعلى 3 أنفاس', desc: 'وباليمين، وبالتسمية.', hadith: '«كان النبي ﷺ يتنفّس في الشراب ثلاثاً» — متفق عليه' },
  { id: 'food_less', cat: 'food', when: 'all', icon: 'scale-balanced', name: 'ما تملا معدتك', desc: 'تلت للأكل وتلت للشرب وتلت للنفَس.', hadith: '«فثلثٌ لطعامه، وثلثٌ لشرابه، وثلثٌ لنفَسه» — رواه الترمذي' },
  { id: 'food_noblame', cat: 'food', when: 'all', icon: 'heart', name: 'ما تعيب أكل', desc: 'إذا عجبك كلته، وإذا ما عجبك تركته.', hadith: '«ما عاب النبي ﷺ طعاماً قطّ، إن اشتهاه أكله وإلا تركه» — متفق عليه' },
  // النوم
  { id: 'sleep_wudu', cat: 'sleep', when: 'sleep', icon: 'hand-holding-droplet', name: 'الوضوء قبل النوم', desc: 'متل وضوء الصلاة.', hadith: '«إذا أتيت مضجعك فتوضأ وضوءك للصلاة» — متفق عليه' },
  { id: 'sleep_right', cat: 'sleep', when: 'sleep', icon: 'bed', name: 'النوم على الشق الأيمن', desc: 'بعد الوضوء وأذكار النوم.', hadith: '«…ثم اضطجع على شقّك الأيمن» — متفق عليه' },
  { id: 'sleep_dust', cat: 'sleep', when: 'sleep', icon: 'wind', name: 'نفض الفراش قبل النوم', desc: 'تلات مرات، وقول «باسمك ربي وضعت جنبي».', hadith: '«إذا أوى أحدكم إلى فراشه فلينفض فراشه…» — متفق عليه' },
  { id: 'sleep_early', cat: 'sleep', when: 'sleep', icon: 'clock', name: 'النوم بكير بعد العشاء', desc: 'وبلا سهر على الهاتف.', hadith: '«كان يكره النوم قبلها والحديث بعدها» — متفق عليه' },
  // الجمعة
  { id: 'fri_ghusl', cat: 'friday', when: 'friday', icon: 'shower', name: 'غُسل الجمعة', desc: 'قبل الصلاة، مع الطيب وأحسن تيابك.', hadith: '«إذا جاء أحدكم الجمعة فليغتسل» — متفق عليه' },
  { id: 'fri_kahf', cat: 'friday', when: 'friday', icon: 'book-quran', name: 'سورة الكهف', desc: 'من مغرب الخميس لمغرب الجمعة.', hadith: '«من قرأ سورة الكهف يوم الجمعة أضاء له من النور ما بين الجمعتين» — رواه الحاكم والبيهقي' },
  { id: 'fri_salawat', cat: 'friday', when: 'friday', icon: 'heart', name: 'الإكثار من الصلاة على النبي ﷺ', desc: 'طول اليوم.', hadith: '«إن من أفضل أيامكم يوم الجمعة… فأكثروا عليّ من الصلاة فيه» — رواه أبو داود' },
  { id: 'fri_early', cat: 'friday', when: 'friday', icon: 'person-walking', name: 'التبكير للجمعة', desc: 'كل ما بكّرت أجرك أكبر.', hadith: '«من اغتسل يوم الجمعة… ثم راح في الساعة الأولى فكأنما قرّب بدنة» — متفق عليه' },
  { id: 'fri_hour', cat: 'friday', when: 'friday', icon: 'hands-praying', name: 'الدعاء بساعة الإجابة', desc: 'آخر ساعة قبل المغرب.', hadith: '«فيه ساعة لا يوافقها عبد مسلم وهو قائم يصلي يسأل الله شيئاً إلا أعطاه إياه» — متفق عليه' },
  // اليوم والليلة
  { id: 'salam', cat: 'daily', when: 'all', icon: 'handshake', name: 'إفشاء السلام', desc: 'على اللي بتعرفه واللي ما بتعرفه.', hadith: '«أوَلا أدلّكم على شيء إذا فعلتموه تحاببتم؟ أفشوا السلام بينكم» — رواه مسلم' },
  { id: 'smile', cat: 'daily', when: 'all', icon: 'face-smile', name: 'التبسّم بوجه الناس', desc: 'صدقة ما بتكلّف شي.', hadith: '«تبسّمك في وجه أخيك لك صدقة» — رواه الترمذي' },
  { id: 'home_out', cat: 'daily', when: 'all', icon: 'door-open', name: 'دعاء الخروج من البيت', desc: '«بسم الله، توكلت على الله، ولا حول ولا قوة إلا بالله».', hadith: '«…يُقال له: هُديت وكُفيت ووُقيت» — رواه أبو داود والترمذي' },
  { id: 'home_in', cat: 'daily', when: 'all', icon: 'house', name: 'ذكر الله عند دخول البيت', desc: '«بسم الله» والسلام على أهلك.', hadith: '«إذا دخل الرجل بيته فذكر الله عند دخوله وعند طعامه قال الشيطان: لا مبيت لكم ولا عشاء» — رواه مسلم' },
  { id: 'masjid_in', cat: 'daily', when: 'all', icon: 'mosque', name: 'دخول المسجد باليمين ودعاؤه', desc: '«اللهم افتح لي أبواب رحمتك»، وبالخروج «اللهم إني أسألك من فضلك».', hadith: '«إذا دخل أحدكم المسجد فليقل: اللهم افتح لي أبواب رحمتك» — رواه مسلم' },
  { id: 'istighfar', cat: 'daily', when: 'all', icon: 'rotate-left', name: 'الاستغفار 100 مرة', desc: 'موزّعة على اليوم، ولو بالطريق.', hadith: '«يا أيها الناس توبوا إلى الله، فإني أتوب في اليوم إليه مئة مرة» — رواه مسلم' },
];

// ترتيب الاقتراح بالتدريج: من الأسهل والأثبت للأصعب
export const SUNAN_ORDER = ['rawatib', 'witr', 'siwak', 'food_bism', 'duha', 'sleep_right', 'wudu_dua', 'home_out', 'wudu_rak', 'tahiyya', 'fri_kahf', 'fri_ghusl', 'salam', 'istighfar', 'sleep_wudu', 'food_hamd', 'drink', 'asr_b', 'qiyam', 'fri_salawat', 'masjid_in', 'home_in', 'smile', 'wudu_bism', 'wudu_right', 'sleep_dust', 'food_less', 'food_noblame', 'maghrib_b', 'isha_b', 'fri_early', 'fri_hour', 'sleep_early'];

export const WHEN_LABEL = { prayer: 'مع الصلاة', morning: 'فترة الصباح', isha: 'بعد العشاء', sleep: 'النوم', all: 'طول اليوم', friday: 'الجمعة' };
