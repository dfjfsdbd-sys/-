// أول دخول: ترحيب ← «تابع مع جوجل» (أو بلا حساب) ← اسمك وشب/بنت ← لشو بدك التطبيق ← أوقات الصلاة.
// المستخدم القديم (عنده بيانات من قبل) بيبلّش من الاسم مباشرة.
import { h, icon, fill, toast, haptic } from '../ui.js';
import { store, uid } from '../store.js';
import { connectDrive, prepareDrive, driveCfg, driveError, applyRemote } from '../drive.js';
import { locate, hasLocation, adhanFor, logicalToday } from '../prayer.js';
import { time12 } from '../dates.js';
import { nameError, guessGender, cleanName } from '../names.js';
import { lastActiveDay } from './recovery.js';
import { shortDate } from '../dates.js';
import { openPrivacy } from './privacy.js';

export const PURPOSES = [
  { k: 'day', name: 'تنظيم يومي', icon: 'list-check', c: '#4cb8d4' },
  { k: 'study', name: 'الدراسة والمذاكرات', icon: 'graduation-cap', c: '#4a9ee0' },
  { k: 'worship', name: 'العبادات والقرآن', icon: 'mosque', c: '#35b791' },
  { k: 'series', name: 'سلاسل ودروس يوتيوب', icon: 'youtube', c: '#e06a9e' },
  { k: 'books', name: 'الكتب', icon: 'book', c: '#c08a4e' },
  { k: 'sport', name: 'الرياضة والصحة', icon: 'dumbbell', c: '#e0705f' },
];
const hasData = () => { const s = store.state; return Boolean(s.tasks.length || s.subjects.length || s.habits.length || s.books.length || s.series.length); };
export const needsWelcome = () => !store.state.settings.welcomed;

export function openWelcome(onDone) {
  prepareDrive().catch(() => {});
  const root = h('div', { class: 'wl', role: 'dialog', 'aria-modal': 'true' });
  document.body.append(root);
  document.body.classList.add('wl-lock');
  const s0 = store.state.settings;
  const st = { step: hasData() ? 1 : 0, name: s0.name || '', gender: s0.gender || null, purposes: new Set(s0.purposes || []), signin: null, busy: false, locMsg: null };
  const steps = () => (hasLocation() && st.step < 3 ? 3 : 4);

  function finish() {
    store.update((s) => {
      s.settings.name = cleanName(st.name);
      if (st.gender) { s.settings.gender = st.gender; s.sport.profile = { ...(s.sport.profile || {}), sex: st.gender }; }
      s.settings.purposes = [...st.purposes];
      s.settings.signin = st.signin || (driveCfg().connected ? 'google' : 'local');
      s.settings.statsId = s.settings.statsId || uid('u');
      s.settings.welcomed = true;
      s.settings.tipsSeen = s.settings.tipsSeen || {};
    });
    root.classList.add('out');
    setTimeout(() => { root.remove(); document.body.classList.remove('wl-lock'); onDone?.(); }, 240);
  }
  async function google() {
    if (st.busy) return;
    st.busy = true; render();
    try {
      const r = await connectDrive();
      st.signin = 'google';
      const nm = driveCfg().name;
      if (nm && !st.name) st.name = nm;
      // لقينا نسخة على درايف: منفرجيك تاريخها وشو فيها، وإنت بتقرّر (ما منرجّع شي لحالنا)
      if (r.remote) { st.remote = r.remote; st.step = 'remote'; st.busy = false; render(); return; }
      st.step = 1;
    } catch (e) { toast(driveError(e), { kind: 'warn' }); }
    st.busy = false;
    render();
  }
  async function useRemote() {
    if (st.busy) return;
    st.busy = true; render();
    try {
      await applyRemote(st.remote);
      store.update((s) => { s.settings.welcomed = true; s.settings.signin = 'google'; s.settings.statsId = s.settings.statsId || uid('u'); if (!s.settings.name && st.name) s.settings.name = st.name; });
      root.remove(); document.body.classList.remove('wl-lock');
      toast(`أهلين من جديد${st.name ? ` يا ${st.name.split(' ')[0]}` : ''} — رجعت معلوماتك`, { kind: 'gold', duration: 6000 });
      onDone?.();
    } catch (e) { st.busy = false; toast(driveError(e), { kind: 'warn' }); render(); }
  }
  async function askLocation() {
    if (st.busy) return;
    st.busy = true; render();
    const ok = await locate().catch(() => false);
    st.busy = false;
    if (ok) { const a = adhanFor(logicalToday()); st.locMsg = `تمام — الفجر ${time12(a.fajr)} · الظهر ${time12(a.dhuhr)}`; haptic('success'); render(); setTimeout(finish, 1200); return; }
    st.locMsg = 'ما زبط — فيك تسمح بعدين من الإعدادات، والأوقات هلّق تقريبية.';
    render();
  }
  const dots = (i) => h('div', { class: 'wl-dots' }, Array.from({ length: steps() }, (_, k) => h('i', { class: k === i - 1 ? 'on' : '' })));
  const privacy = () => h('button', { type: 'button', class: 'wl-priv', onclick: () => openPrivacy() }, 'سياسة الخصوصية');

  function render() {
    let view;
    if (st.step === 0) {
      view = [
        h('img', { class: 'wl-logo', src: 'icon-192.png', alt: '' }),
        h('div', { class: 'wl-app' }, 'تطبيقي'),
        h('div', { class: 'wl-tag' }, 'يومك، عبادتك، ودراستك — بمكان واحد'),
        h('div', { class: 'wl-feat' },
          h('span', { style: { '--c': '#4cb8d4' } }, icon('list-check', 15), 'مهام يومك بالفترات'),
          h('span', { style: { '--c': '#35b791' } }, icon('mosque', 15), 'صلاة وسنن وقرآن'),
          h('span', { style: { '--c': '#4a9ee0' } }, icon('graduation-cap', 15), 'مواد ومذاكرات')),
        h('div', { class: 'wl-sp' }),
        h('button', { type: 'button', class: 'wl-g', disabled: st.busy ? true : null, onclick: google }, h('span', { class: 'gg' }), st.busy ? 'لحظة…' : 'تابع مع جوجل'),
        h('button', { type: 'button', class: 'wl-alt', onclick: () => { st.signin = 'local'; st.step = 1; render(); } }, 'بلا حساب — على هالهاتف بس'),
        h('p', { class: 'wl-note' }, icon('shield-halved', 11), ' بتختار حسابك من اللي على هاتفك، بلا كلمة سر. ما بيوصلنا إيميلك ولا كلمة السر — جوجل بس بيحفظلك معلوماتك بدرايفك، وبترجع كلها إذا غيّرت هاتفك.'),
        privacy(),
      ];
    } else if (st.step === 'remote') {
      // شو لقينا على درايف: التاريخ وشو فيها، وإذا هي من التطبيق القديم منحذّرك
      const rm = st.remote;
      const when = rm.modified ? new Date(rm.modified).toLocaleDateString('ar-SY', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      const last = lastActiveDay(rm.data);
      view = [
        h('div', { class: 'wl-loc' }, icon('cloud', 26)),
        h('div', { class: 'wl-h', style: { textAlign: 'center' } }, 'لقينا نسخة على درايف'),
        h('div', { class: 'wl-hs', style: { textAlign: 'center' } }, rm.legacy ? 'هي من التطبيق القديم (النسخة الأولى) — يمكن تكون قديمة.' : 'شوف إذا هي نسختك الأخيرة قبل ما ترجّعها.'),
        h('div', { class: 'wl-locmsg' }, [when ? `انحفظت: ${when}` : null, rm.summary, last ? `آخر نشاط فيها: ${shortDate(last)}` : null].filter(Boolean).join('\n')),
        h('div', { class: 'wl-sp' }),
        h('button', { type: 'button', class: 'wl-next', disabled: st.busy ? true : null, onclick: useRemote }, icon('rotate-left', 15), st.busy ? 'لحظة…' : 'رجّعها'),
        h('button', { type: 'button', class: 'wl-alt', onclick: () => { st.remote = null; st.step = 1; render(); } }, 'لا — ابدأ بلاها'),
      ];
    } else if (st.step === 1) {
      // الاسم لازم يكون حقيقي، وشب/بنت بينختار لحاله من الاسم (وبيضل فيك تغيّره)
      const err = h('div', { class: 'wl-err' });
      const nextBtn = h('button', { type: 'button', class: 'wl-next', onclick: () => { if (nameError(st.name) || !st.gender) return; st.name = cleanName(st.name); st.step = 2; render(); } }, 'التالي');
      const cards = {};
      let errT = 0;
      const paint = (showNow) => {
        for (const [g, el] of Object.entries(cards)) el.classList.toggle('on', st.gender === g);
        const e = nameError(st.name);
        nextBtn.disabled = Boolean(e) || !st.gender;
        clearTimeout(errT);
        if (!e || !st.name.trim()) err.textContent = '';
        else if (showNow) err.textContent = e;
        else errT = setTimeout(() => { err.textContent = nameError(st.name) || ''; }, 800);
      };
      const guess = () => { if (!st.genderPicked) { const g = guessGender(st.name); if (g) st.gender = g; } };
      const input = h('input', { type: 'text', class: 'wl-inp', value: st.name, placeholder: 'اسمك', maxlength: '40', autocomplete: 'given-name',
        oninput: (e) => { st.name = e.target.value; guess(); paint(false); }, onblur: () => paint(true) });
      const card = (g, ic, title, lines) => (cards[g] = h('button', { type: 'button', class: `wl-gc ${g === 'male' ? 'm' : 'f'}`, onclick: () => { st.gender = g; st.genderPicked = true; haptic('select'); paint(false); } },
        h('span', { class: 'wl-gi' }, icon(ic, 17)), h('b', null, title), h('ul', null, lines.map((l) => h('li', null, l)))));
      guess();
      view = [
        dots(1),
        h('div', { class: 'wl-h' }, 'أهلين! شو اسمك؟'),
        h('div', { class: 'wl-hs' }, 'اسمك الأول بيكفي — منناديك فيه بالتطبيق'),
        input,
        err,
        h('div', { class: 'wl-h sm' }, 'شب ولا بنت؟'),
        h('div', { class: 'wl-hs' }, 'بيغيّر شوي شغلات:'),
        h('div', { class: 'wl-gen' },
          card('male', 'person', 'شب', ['السعرات والرياضة على حساب الشباب', 'ثيم التطبيق الأزرق']),
          card('female', 'person-dress', 'بنت', ['قسم العناية: روتين البشرة، الحمّام، الجلسات، المنتجات', 'السعرات على حساب البنات'])),
        h('div', { class: 'wl-sp' }),
        nextBtn,
      ];
      paint(Boolean(st.name.trim()));
    } else if (st.step === 2) {
      view = [
        dots(2),
        h('div', { class: 'wl-h' }, 'شو أهم شي إلك؟'),
        h('div', { class: 'wl-hs' }, 'اختار قد ما بدك — منبلّش الشرح من اللي اخترته'),
        h('div', { class: 'wl-pur' }, PURPOSES.map((p) => h('button', { type: 'button', class: st.purposes.has(p.k) ? 'on' : '', style: { '--c': p.c }, onclick: () => { if (st.purposes.has(p.k)) st.purposes.delete(p.k); else st.purposes.add(p.k); haptic('select'); render(); } }, h('i', null, icon(p.icon, 13)), p.name))),
        h('div', { class: 'wl-sp' }),
        h('button', { type: 'button', class: 'wl-next', onclick: () => { if (hasLocation()) finish(); else { st.step = 3; render(); } } }, hasLocation() ? 'يلا نبلّش' : 'التالي'),
      ];
    } else {
      view = [
        dots(3),
        h('div', { class: 'wl-loc' }, icon('location-dot', 26)),
        h('div', { class: 'wl-h', style: { textAlign: 'center' } }, 'أوقات الصلاة على مدينتك'),
        h('div', { class: 'wl-hs', style: { textAlign: 'center' } }, 'منحتاج موقعك لنحسب أوقات الصلاة والفترات بدقّة'),
        st.locMsg ? h('div', { class: 'wl-locmsg' }, st.locMsg) : null,
        h('div', { class: 'wl-sp' }),
        h('button', { type: 'button', class: 'wl-next', disabled: st.busy ? true : null, onclick: askLocation }, icon('location-crosshairs', 15), st.busy ? 'عم نحدد…' : 'اسمح بالموقع'),
        h('button', { type: 'button', class: 'wl-alt', onclick: finish }, 'بعدين'),
      ];
    }
    // الحركة بس لما تتغيّر الخطوة (مش مع كل اختيار)
    fill(root, [h('div', { class: `wl-in${st.step !== lastStep ? ' go' : ''}` }, view)]);
    lastStep = st.step;
  }
  let lastStep = -1;
  render();
}
