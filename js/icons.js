// الأيقونات: Font Awesome الممتلئة، نفس أسلوب النسخة الأولى من التطبيق
// كل اسم داخلي بيقابله اسم من Font Awesome. أي اسم مش موجود هون منعتبره اسم Font Awesome مباشرة.
const FA = {
  // واجهة
  home: 'house', today: 'list-check', list: 'list-ul', listCheck: 'list-check', plan: 'chart-line', calendar: 'calendar',
  calCheck: 'calendar-check', calDays: 'calendar-days', calWeek: 'calendar-week', tracks: 'book', library: 'book', grid: 'table-cells-large',
  trophy: 'trophy', stats: 'chart-simple', routine: 'sitemap', plus: 'plus', minus: 'minus', close: 'xmark', chevR: 'chevron-right',
  chevL: 'chevron-left', chevD: 'chevron-down', chevU: 'chevron-up', arrowR: 'arrow-right', sliders: 'sliders', settings: 'gear',
  search: 'magnifying-glass', trash: 'trash', edit: 'pen', refresh: 'rotate', undo: 'rotate-left', check: 'check',
  checkCircle: 'circle-check', circle: 'circle', chart: 'chart-simple', trend: 'chart-line', target: 'bullseye',
  flag: 'flag', bell: 'bell', bellOff: 'bell-slash', clock: 'clock', alarm: 'clock', timer: 'stopwatch', repeat: 'repeat',
  inbox: 'inbox', info: 'circle-info', alert: 'triangle-exclamation', more: 'ellipsis', drag: 'grip-vertical',
  download: 'download', upload: 'upload', link: 'link', external: 'arrow-up-right-from-square', image: 'image',
  camera: 'camera', note: 'note-sticky', mic: 'microphone', send: 'paper-plane', sparkle: 'wand-magic-sparkles',
  star: 'star', shield: 'shield-halved', lock: 'lock', eye: 'eye', user: 'user', play: 'play', pause: 'pause',
  stop: 'stop', skip: 'forward-step', expand: 'expand', compress: 'compress', rotate: 'rotate', layers: 'layer-group', move: 'up-down-left-right',
  copy: 'copy', pin: 'location-dot', sun: 'sun', sunrise: 'cloud-sun', sunset: 'cloud-moon', moon: 'moon',
  cloud: 'cloud-arrow-up', flame: 'fire', bolt: 'bolt', gift: 'gift', heart: 'heart', medal: 'medal', coins: 'coins',
  route: 'route', eraser: 'eraser', wand: 'wand-magic-sparkles',
  // المسارات
  mosque: 'mosque', quran: 'book-quran', beads: 'hands-praying', hands: 'hands-praying', book: 'book', bookOpen: 'book-open',
  grad: 'graduation-cap', video: 'video', youtube: 'youtube', dumbbell: 'dumbbell', run: 'person-running',
  scale: 'weight-scale', apple: 'apple-whole', food: 'utensils', droplet: 'droplet', habit: 'compass', phone: 'mobile-screen',
  briefcase: 'briefcase', house: 'house', bag: 'bag-shopping', ring: 'ring', pill: 'pills', tooth: 'tooth', brain: 'brain',
  leaf: 'leaf', feather: 'feather', compass: 'compass', bulb: 'lightbulb', people: 'users', car: 'car', cart: 'cart-shopping',
  box: 'box', tag: 'tag', kaaba: 'kaaba', wifiOff: 'wifi', spa: 'spa', clapper: 'clapperboard', mug: 'mug-hot', pen: 'pen',
  microscope: 'microscope', flask: 'flask', fire: 'fire', seedling: 'seedling',
};
const BRANDS = new Set(['youtube', 'google']);
const REGULAR = new Set(['circle']);

export const ICONS = FA;
// رسومات محلية للأزرار الأساسية تعمل أيضًا قبل تحميل خط الأيقونات.
const paths={
  listCheck:'M3 6L5 8L8 4M3 13L5 15L8 11M3 20L5 22L8 18M11 6H21M11 13H21M11 20H21',
  stats:'M4 20V12H7V20ZM11 20V4H14V20ZM18 20V9H21V20Z',
  library:'M3 4H7V20H3ZM10 6H13V20H10ZM16 5L19 4L22 19L19 20Z',
  plan:'M3 3V21H21M6 15L10 10L14 13L21 6M16 6H21V11',
  routine:'M9 3H15V8H9ZM3 16H9V21H3ZM15 16H21V21H15ZM12 8V12M6 16V12H18V16',
  dumbbell:'M2 10V14M22 10V14M5 6H8V18H5ZM16 6H19V18H16ZM8 12H16',
  spa:'M12 20C5 19 3 16 2 10Q10 10 12 20Q14 10 22 10C21 16 19 19 12 20ZM8 11Q8 7 12 3Q16 7 16 11',
  book:'M6 3H20V21H6A3 3 0 0 1 3 18V6Q3 3 6 3ZM3 18Q3 15 6 15H20M15 3V10L12 8L9 10V3',
  clapper:'M3 9H21V21H3ZM3 9L2 5L20 2L21 6ZM7 5L10 8M14 4L17 7M10 13L15 15L10 18Z',
  compass:'M12 2A10 10 0 1 1 11.99 2M7 17L10 10L17 7L14 14Z',
  brain:'M12 5Q8 0 6 6Q1 7 4 12Q1 16 6 18Q8 24 12 19Q16 24 18 18Q23 16 20 12Q23 7 18 6Q16 0 12 5V19M6 6L8 9M18 6L16 9M6 18L8 15M18 18L16 15',
  moon:'M14 3A9 9 0 1 0 21 15A9 9 0 0 1 14 3Z',
  quran:'M6 3H20V21H6A3 3 0 0 1 3 18V6Q3 3 6 3ZM3 18Q3 15 6 15H20M12 6L15 9L12 12L9 9Z',
  'rotate-left':'M3 11A9 9 0 1 1 5 18M3 4V11H10M12 7V12L15 15',
  'arrow-down-up-across-line':'M6 3V21M3 18L6 21L9 18M18 21V3M15 6L18 3L21 6',
  calCheck:'M5 5H19Q21 5 21 7V19Q21 21 19 21H5Q3 21 3 19V7Q3 5 5 5ZM7 3V7M17 3V7M3 10H21M8 15L11 18L16 13',
  'clipboard-check':'M8 5H6Q4 5 4 7V20Q4 22 6 22H18Q20 22 20 20V7Q20 5 18 5H16M8 4Q8 2 10 2H14Q16 2 16 4V7H8ZM8 14L11 17L16 12',
  beads:'M12 3a7 7 0 1 1-.01 0M12 17V19M10 22L12 19L14 22',
  'hands-praying':'M2 12L6 7Q8 6 8 9L6 13L10 11Q12 10 12 13V16L8 21H3M22 12L18 7Q16 6 16 9L18 13L14 11Q12 10 12 13M12 16L16 21H21M12 2V5M6 2L7 4M18 2L17 4',
  plus:'M5 12H19M12 5V19',minus:'M5 12H19',close:'M5 5L19 19M5 19L19 5',check:'M4 12L10 18L20 6',
  chevL:'M15 5L8 12L15 19',chevR:'M9 5L16 12L9 19',chevD:'M5 9L12 16L19 9',chevU:'M5 15L12 8L19 15',
  clock:'M12 3A9 9 0 1 1 11.99 3M12 7V12L16 14',more:'M5 12h.1M12 12h.1M19 12h.1',
  mosque:'M4 21H20M3 21V9L5 6L7 9V21M7 13H21V21M9 13Q6 9 14 4Q22 9 19 13M12 21V18Q14 15 16 18V21',
  grad:'M2 9L12 4L22 9L12 14ZM6 12V17Q12 21 18 17V12M22 9V16',
  pen:'M4 16L17 3L21 7L8 20L3 21ZM14 6L18 10',
  'suitcase-rolling':'M6 6H18Q20 6 20 8V18Q20 20 18 20H6Q4 20 4 18V8Q4 6 6 6ZM9 6V2H15V6M8 10V16M16 10V16M7 20V22M17 20V22',
  'basket-shopping':'M2 9H22L19 20H5ZM6 9L10 3M18 9L14 3M9 13V16M15 13V16',
  star:'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',
  'share-nodes':'M6 10L16 5M6 14L16 19M3 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0'
};
function localIcon(name,size){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('icon');
  svg.style.width=svg.style.height=size+'px';
  p.setAttribute('d',paths[name]);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');
  p.setAttribute('stroke-width',name==='more'?'4':name==='beads'?'3':'2');
  p.setAttribute('stroke-linejoin','round');p.setAttribute('stroke-linecap','round');
  if(name==='beads')p.setAttribute('stroke-dasharray','0.5 4');
  svg.append(p);
  return svg;
}


export function icon(name, size = 22, { fill } = {}) {
  if (Object.hasOwn(paths,name) && (['beads','calCheck','clipboard-check','hands-praying'].includes(name) ||
      !document.fonts || ![...document.fonts].some(f=>f.family.includes('Font Awesome')&&f.status==='loaded'))) return localIcon(name,size);
  const fa = FA[name] || (/^[a-z0-9-]+$/.test(String(name || '')) ? name : 'tag');
  const el = document.createElement('i');
  let style = 'fa-solid';
  if (BRANDS.has(fa)) style = 'fa-brands';
  else if (REGULAR.has(name) || (name === 'star' && fill === 'none')) style = 'fa-regular';
  el.className = `${style} fa-${fa} icon`;
  el.setAttribute('aria-hidden', 'true');
  el.style.fontSize = `${Math.max(9, Math.round(size * 0.7))}px`;
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  return el;
}

// ألوان التصنيفات من النسخة الأولى
export const TINTS = {
  dawn: '#4cb8d4',   // لون التطبيق
  sky: '#4a9ee0',    // دراسة
  mint: '#35b791',   // عبادات
  sage: '#7bc39a',   // استراحة
  gold: '#e8c46a',   // نقاط ومكافآت
  amber: '#e0a04a',  // شغل
  coral: '#e0705f',  // رياضة
  rose: '#e06a9e',   // سلاسل
  violet: '#a682e8', // فقه النفس
  blue: '#3f7cc4',
  brown: '#c08a4e',  // كتب
  slate: '#8a8a99',  // عامة
};
export const TINT_KEYS = Object.keys(TINTS);
// الألوان القديمة كانت hex أو متغيّرات CSS؛ نقبل الاثنين
const VARS = { '--cat-god': '#35b791', '--cat-study': '#4a9ee0', '--cat-series': '#a682e8', '--cat-sport': '#e0705f', '--cat-work': '#e0a04a', '--cat-break': '#7bc39a', '--cat-book': '#c08a4e', '--cat-newseries': '#e06a9e', '--accent-color': '#4cb8d4' };
export const tintHex = (key) => {
  if (!key) return TINTS.slate;
  if (TINTS[key]) return TINTS[key];
  if (/^#[0-9a-f]{3,8}$/i.test(key)) return key;
  const m = String(key).match(/var\((--[a-z-]+)\)/);
  if (m && VARS[m[1]]) return VARS[m[1]];
  return TINTS.slate;
};

export const ITEM_ICON_CHOICES = [
  'book', 'bookOpen', 'grad', 'quran', 'mosque', 'beads', 'spa', 'video', 'clapper', 'brain', 'microscope', 'flask', 'tooth', 'pill',
  'dumbbell', 'run', 'scale', 'apple', 'heart', 'star', 'leaf', 'feather', 'compass', 'bulb', 'shield', 'phone',
  'ring', 'house', 'briefcase', 'people', 'kaaba', 'flame', 'sun', 'moon', 'target', 'trophy',
];

// مربّع ملوّن فيه أيقونة، أو صورة إن وُجدت
export function badge(name, tint = 'slate', size = 40, image = null) {
  const el = document.createElement('span');
  el.className = image ? 'badge has-img' : 'badge';
  el.style.setProperty('--tint', tintHex(tint));
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.setAttribute('aria-hidden', 'true');
  if (image) {
    const img = document.createElement('img');
    img.src = image; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    el.append(img);
  } else {
    el.append(icon(name || 'tag', Math.round(size * 0.62)));
  }
  return el;
}
