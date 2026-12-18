// Oyuncu ilerlemesi: XP, yıldızlar, açılan seviyeler. localStorage + claude.hot snapshot.
const KEY = 'olcek-ustasi:v1';
const listeners = new Set();

function blank() {
  return { xp: 0, levels: {}, opts: { free: false, motion: false }, claimed: {} };
}
function read() {
  try { const raw = localStorage.getItem(KEY); if (raw) return Object.assign(blank(), JSON.parse(raw)); } catch (e) {}
  return blank();
}
let S = read();

export const RANKS = [
  [0, 'Stajyer'], [300, 'Junior Geliştirici'], [900, 'Backend Mühendisi'], [1800, 'Senior Mühendis'],
  [3000, 'Staff Mühendis'], [4600, 'Principal Mühendis'], [6500, 'Baş Mimar'],
];

export function get() { return S; }
export function replace(data) { if (data && typeof data === 'object') { S = Object.assign(blank(), data); save(); } }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  listeners.forEach(f => f(S));
}
export function onChange(f) { listeners.add(f); return () => listeners.delete(f); }

export function lv(id) {
  return S.levels[id] || (S.levels[id] = { seen: [], solved: [], sim: false, quizBest: 0, quizTotal: 0 });
}

// Her ödül anahtarı yalnızca bir kez XP verir (tekrar oynamak XP çiftlemez).
export function award(key, xp) {
  if (S.claimed[key]) return 0;
  S.claimed[key] = 1; S.xp += xp; save();
  return xp;
}
export function markSeen(id, step) { const L = lv(id); if (!L.seen.includes(step)) { L.seen.push(step); save(); } }
export function markSolved(id, key) { const L = lv(id); if (!L.solved.includes(key)) { L.solved.push(key); save(); } }
export function markSim(id) { lv(id).sim = true; save(); }
export function recordQuiz(id, score, total) {
  const L = lv(id);
  if (score / total >= (L.quizBest / (L.quizTotal || 1)) || !L.quizTotal) { L.quizBest = score; L.quizTotal = total; }
  save();
}
export function stars(id) {
  const L = S.levels[id]; if (!L) return 0;
  const r = L.quizTotal ? L.quizBest / L.quizTotal : 0;
  return (r >= 0.6 ? 1 : 0) + (L.sim ? 1 : 0) + (r >= 0.9 ? 1 : 0);
}
export function passed(id) { const L = S.levels[id]; return !!L && L.quizTotal > 0 && L.quizBest / L.quizTotal >= 0.6; }
export function unlocked(id) { return id === 1 || S.opts.free || passed(id - 1); }
export function totalStars(n = 16) { let t = 0; for (let i = 1; i <= n; i++) t += stars(i); return t; }
export function rank() { let r = RANKS[0][1], next = null; for (const [x, n] of RANKS) { if (S.xp >= x) r = n; else { next = x; break; } } return { name: r, next }; }
export function setOpt(k, v) { S.opts[k] = v; save(); }
export function getAtolye() { return S.atolye || null; }
export function saveAtolye(d) { S.atolye = d; save(); }
export function reset() { S = blank(); save(); }

// Sayfa yeniden yüklense de (yeni sürüm) ilerleme kaybolmasın.
try { window.claude?.hot?.snapshot?.(() => S); } catch (e) {}
