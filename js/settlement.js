// تُستعمل نفس القواعد في التصحيح وفي معاينة نسخة معزولة قبل الدمج.
import { PRAYERS } from './prayer.js';
import { newTask } from './tasks.js';
import { POINTS } from './rewards.js';

export const PRAYERS_REQ = '__prayers';
export const prayed = v => ['jamaah', 'ontime', 'late', 'sunnah', 'qada'].includes(v);
export function dayResult(items, threshold) {
  let sum = 0, weight = 0;
  for (const item of items) {
    const w = item.imp === 'secondary' ? 1 : 2;
    weight += w;
    sum += w * (item.score ?? Number(!!item.ok));
  }
  const pct = weight ? sum / weight : 1;
  const ok = items.every(x => x.imp === 'secondary' || x.ok);
  return { items, threshold, pct, v: ok && pct >= threshold - 1e-9 ? 'done' : 'broken' };
}

export function setPoints(s, key, p, r, d) {
  const rows = s.rewards.ledger;
  const old = rows.filter(x => x.k === key);
  if (old.length === 1 && old[0].p === p && old[0].d === d) return;
  if (old.length) s.rewards.ledger = rows.filter(x => x.k !== key);
  if (p) s.rewards.ledger.push({ k: key, p, r, d, at: Date.now() });
}

export function habitEntryScore(entry, rule) {
  if (!entry) return null;
  if (typeof entry.score === 'number') return entry.score;
  if (typeof entry.value === 'number' && rule?.limit) {
    const ratio = entry.value / rule.limit;
    return Math.max(0, Math.min(1, rule.direction === 'atLeast' ? ratio : 2 - ratio));
  }
  return Number(!!entry.done);
}

// كل ذكر مكتمل له الوزن نفسه مهما كان عدد التكرارات.
export function adhkarScore(entry) {
  if (entry?.done) return 1;
  const targets = Object.entries(entry?.targets || {});
  return targets.length ? targets.filter(([key, n]) => n > 0 && entry.counts?.[key] >= n).length / targets.length : 0;
}

// تصحيح شرط واحد لا يغيّر أوزان أو شروط بقية اليوم، حتى لو تغيّر التعهّد لاحقاً.
function correctedItem(s, day, item, threshold) {
  const id = item.id, e = s.commitLog[day];
  const log = s.prayers.log[day] || {};
  if (id === PRAYERS_REQ && PRAYERS.some(k => log[k])) {
    const n = PRAYERS.filter(k => prayed(log[k])).length;
    return { ...item, score: n / 5, ok: n === 5, detail: `${n} من 5` };
  }
  const checked = e.checks?.[id];
  let score = e.scores?.[id];
  if (typeof score !== 'number') {
    if (checked != null) score = Number(checked);
    else if (id === PRAYERS_REQ) score = 0;
    else if (item.kind === 'adhkar') score = adhkarScore(s.adhkar.log[day]?.[id.slice(7)]);
    else if (item.kind === 'quran') {
      const target = item.target || Number(item.name?.match(/\d+/)?.[0]) || s.settings.quranDaily || 10;
      score = Math.min(1, (s.quran.log[day]?.pages || 0) / target);
    } else if (item.kind === 'habit') {
      const h = item.rule || s.habits.find(x => x.id === id);
      score = habitEntryScore(s.habitLog[day]?.[id], h) ?? 0;
    } else score = 0;
  }
  return { ...item, score, ok: checked ?? (score >= (item.kind === 'habit' ? threshold : 1)),
    ...(id === PRAYERS_REQ ? { detail: score === 1 ? '5 من 5' : '0 من 5' } : {}) };
}

export function sameCommitment(s, day) {
  const c = s.commitment, cid = s.commitLog[day]?.verdict?.cid;
  return !!c?.active && day >= c.startDate && (!cid || cid === c.id);
}

export function settleDay(s, day, today) {
  const c = s.commitment, entry = s.commitLog[day], v = entry?.verdict?.v;
  if (!sameCommitment(s, day) || day >= today || !['done','broken'].includes(v)) return;
  c.closed ||= {};
  const was = c.closed[day];
  c.closed[day] = v;
  const fine = 'penalty:' + day, bonus = 'fullday:' + day;
  const linked = t => t.link?.kind === 'penalty' && t.link.day === day && (!t.link.cid || t.link.cid === c.id);
  const existing = s.tasks.filter(linked);
  const tracked = existing.length || entry.cancelledPenalties?.length || s.rewards.ledger.some(x => x.k === fine || x.k === bonus);
  // لا نولّد خصومات على الأرشيف السابق لبداية استخدام التطبيق.
  if (!tracked && day < (s.settings.appStartDay || today)) return;
  const good = v === 'done';
  setPoints(s, fine, good ? 0 : -15, 'يوم تعهّد ناقص', day);
  setPoints(s, bonus, good ? POINTS.fullDay : 0, 'يوم تعهّد كامل', day);
  if (good && existing.length) {
    entry.cancelledPenalties = existing;
    entry.cancelledAt = Date.now();
    s.tasks = s.tasks.filter(t => !linked(t));
  } else if (!good && !existing.length) {
    const previous = entry.cancelledPenalties;
    const pens = s.rewards.penalties || [];
    if (previous?.length) {
      // استعادة المهمة ذاتها عند التراجع، بما فيها تاريخ إنجازها إن نُفّذت.
      const task = previous.find(t => t.done) || previous[0];
      if (!s.tasks.some(t => t.id === task.id)) s.tasks.push(task);
      delete entry.cancelledPenalties;
      delete entry.cancelledAt;
    } else if (pens.length && was !== 'broken') {
      const pick = pens[(Object.keys(c.closed).length - 1) % pens.length];
      s.tasks.push(newTask({ title: 'عقوبة: ' + pick.title, notes: 'لأنّ يوم ' + day + ' ما كمل',
        date: today, priority: 1, link: { kind: 'penalty', day, cid: c.id } }));
    }
  }
}

export function correctDay(s, day, ids, today, { replaceCheck = false } = {}) {
  if (day >= today || !sameCommitment(s, day)) return;
  const e = s.commitLog[day], old = e?.verdict;
  if (replaceCheck && e) {
    for (const id of ids) {
      if (e.checks) delete e.checks[id];
      if (e.scores) delete e.scores[id];
    }
  }
  if (!old?.items?.length || !old.items.some(x => ids.includes(x.id))) return;
  const limit = old.threshold || s.commitment.passThreshold || s.settings.passThreshold || 0.6;
  const items = old.items.map(x => ids.includes(x.id) ? correctedItem(s, day, x, limit) : x);
  e.verdict = { ...old, ...dayResult(items, limit) };
  settleDay(s, day, today);
}

// النسخ السابقة قد تكون صحّحت النتيجة وتركت خصم اليوم. نطلب مراجعة كل تاريخ على حدة.
export function unsettledDays(s, today) {
  const closed = s.commitment?.closed || {};
  const fines = new Set(s.rewards.ledger.filter(e => e.k?.startsWith('penalty:')).map(e => e.k.slice(8)));
  for (const t of s.tasks) if (t.link?.kind === 'penalty' && (!t.link.cid || t.link.cid === s.commitment?.id)) fines.add(t.link.day);
  return Object.keys(s.commitLog).filter(d => d < today && sameCommitment(s, d)
    && s.commitLog[d]?.verdict?.v === 'done' && (closed[d] === 'broken' || fines.has(d))).sort().reverse();
}
