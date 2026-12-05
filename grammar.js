'use strict';
// Satsdelsdetektiven – the grammar: reads the sentences in data.js, moves a phrase to the front (the
// V2 rule), builds the question tests and says what a phrase is and why. No DOM here.

const ROLES = ['P', 'S', 'DO', 'IO', 'PF', 'A'];
const NAME = { S: 'subjekt', P: 'predikat', DO: 'direkt objekt', IO: 'indirekt objekt', PF: 'predikatsfyllnad', A: 'adverbial' };
const THE = { S: 'subjektet', P: 'predikatet', DO: 'det direkta objektet', IO: 'det indirekta objektet', PF: 'predikatsfyllnaden', A: 'adverbialet' };
const AN = { S: 'ett subjekt', P: 'ett predikat', DO: 'ett direkt objekt', IO: 'ett indirekt objekt', PF: 'en predikatsfyllnad', A: 'ett adverbial' };
const SHORT = { S: 'S', P: 'P', DO: 'DO', IO: 'IO', PF: 'PF', A: 'Adv' };
const ARTICLES = new Set(['en', 'ett', 'den', 'det', 'de']);
const KIND = { poss: 'possessivt pronomen', adj: 'adjektiv', gen: 'genitiv', rakn: 'räkneord', prep: 'prepositionsattribut', rel: 'relativsats (bisats)' };

const isProper = (w) => PROPER.includes(w.replace(/[.,!?]$/, ''));
const lw = (w) => (isProper(w) ? w : w.charAt(0).toLowerCase() + w.slice(1));
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const lowText = (t) => t.split(' ').map(lw).join(' ');

function parseSentence(entry, id) {
  const [line, at = [], qs = {}] = Array.isArray(entry) ? entry : [entry];
  let n = 0;
  const ph = line.split(' | ').map((raw, k) => {
    const m = raw.match(/^([\^!]?)(SA|S|P|DO|IO|PF|A)(\*?)(?:\(([^)]*)\))?:(.+)$/);
    if (!m) throw new Error(`Sentence ${id}: cannot read "${raw}"`);
    const [, flag, code, star, q, body] = m;
    let text = body, alt = null, seg = null;
    if (code === 'P' && body.includes('~')) [text, alt] = body.split('~');
    if (star) { seg = body.split('/'); text = seg.filter(Boolean).join(' '); }
    const role = code === 'SA' ? 'A' : code;
    const front = code === 'A' ? flag !== '!' : (code === 'DO' || code === 'PF') ? flag === '^' : false;
    const words = text.split(' ');
    return { k, role, sa: code === 'SA', q: q || '', text, alt, seg, bs: !!star, front, words, ids: words.map(() => n++) };
  });
  const words = ph.flatMap((p) => p.words.map((w, i) => ({ w, p: p.k, id: p.ids[i] })));
  const s = { id, ph, words, qs, raw: line };
  s.attrs = at.map(([a, head, kind, seg]) => {
    const aw = a.split(' '), start = findSeq(words, aw);
    const h = words.filter((x) => x.w === head);
    if (start < 0 || h.length !== 1) throw new Error(`Sentence ${id}: attribute "${a}" or head "${head}" not found once`);
    return { text: a, head, kind, seg: seg ? seg.split('/') : null, ids: aw.map((_, i) => words[start + i].id), headId: h[0].id,
      fram: words[start].id < h[0].id };
  });
  return s;
}
function findSeq(words, aw) {
  let found = -1, count = 0;
  for (let i = 0; i + aw.length <= words.length; i++) if (aw.every((w, j) => words[i + j].w === w)) { if (found < 0) found = i; count++; }
  return count === 1 ? found : -1;
}

// ---- word order ----
const fin = (s) => s.ph.find((p) => p.role === 'P');
const straight = (s) => s.ph.map((p) => p.k);
// The V2 rule: what is moved first takes place 1, the finite verb stays on place 2, the subject follows it
function fronted(s, k) { const f = fin(s).k; return k === 0 ? straight(s) : [k, f, 0, ...s.ph.map((p) => p.k).filter((i) => i !== k && i !== f && i !== 0)]; }
const frontables = (s) => s.ph.filter((p) => p.front && p.k !== 0).map((p) => p.k);
// The words in an order: [{w (as shown), id, p}], the first one with a capital letter
function wordsIn(s, order, { tense = false, hide = [] } = {}) {
  const out = [];
  for (const k of order) {
    if (hide.includes(k)) continue;
    const p = s.ph[k];
    const ws = tense && p.alt && p === fin(s) ? p.alt.split(' ') : p.words;
    ws.forEach((w, i) => out.push({ w: lw(w), id: p.ids[i], p: k }));
  }
  if (out.length) out[0].w = cap(out[0].w);
  return out;
}
const sentenceText = (s, order = straight(s), o) => wordsIn(s, order, o).map((x) => x.w).join(' ') + '.';
const phraseText = (s, k) => lowText(s.ph[k].text);
const idsText = (s, ids) => ids.map((id) => lw(s.words[id].w)).join(' ');

// ---- the question tests ----
function question(s, role, k) {
  if (s.qs[role]) return s.qs[role];
  const f = fin(s), S = s.ph[0], t = (p) => lowText(p.text);
  const sas = s.ph.filter((p) => p.sa).map(t), pinf = s.ph.filter((p) => p.role === 'P' && p !== f).map(t);
  const objs = s.ph.filter((p) => ['IO', 'DO', 'PF'].includes(p.role));
  const advs = s.ph.filter((p) => p.role === 'A' && !p.sa);
  let parts;
  if (role === 'S') parts = [S.q || 'vem', t(f), ...sas, ...pinf, ...objs.map(t), ...(objs.length ? [] : advs.map(t))];
  else if (role === 'DO') parts = [s.ph.find((p) => p.role === 'DO').q || 'vad', t(f), t(S), ...sas, ...pinf, ...objs.filter((p) => p.role === 'IO').map(t)];
  else if (role === 'IO') parts = [`${s.ph.find((p) => p.role === 'IO').q || 'till'} vem`, t(f), t(S), ...sas, ...pinf, ...objs.filter((p) => p.role === 'DO').map(t)];
  else if (role === 'PF') parts = [s.ph.find((p) => p.role === 'PF').q || 'vad', t(f), t(S), ...sas, ...pinf];
  else if (role === 'A') { const a = s.ph[k ?? advs[0].k]; parts = [a.q, t(f), t(S), ...sas, ...pinf, ...objs.map(t), ...(objs.length ? [] : advs.filter((x) => x !== a && !x.bs).map(t))]; }
  else return 'Vad händer? Vilket ord ändras om du byter tid?';
  return cap(parts.join(' ')) + '?';
}
// The general form of each test, for the cheat sheet
const TEST = {
  P: 'Vad händer? Det är verbet – ordet som ändras när du byter tid (i dag/i går). Det böjda verbet står på plats 2.',
  S: 'Vem eller vad + predikatet?',
  DO: 'Vem eller vad + predikatet + subjektet?',
  IO: 'Till, åt eller för vem + predikatet + subjektet + det direkta objektet?',
  PF: 'Vad, vem eller hur + är/blir/heter/verkar + subjektet?',
  A: 'När? Var? Hur? Varför? På vilket villkor?',
};

// ---- what a phrase is, and why ----
const roleOf = (s, k) => s.ph[k].role;
const hasRole = (s, r) => s.ph.some((p) => p.role === r && !p.sa);
const idsOf = (s, r) => s.ph.filter((p) => p.role === r).flatMap((p) => p.ids);
const textOf = (s, r) => s.ph.filter((p) => p.role === r).map((p) => lowText(p.text)).join(' … ');
function describe(s, k) {
  const p = s.ph[k], txt = `”${lowText(p.text)}”`, bs = p.bs ? ' Hela bisatsen är en satsdel.' : '';
  if (p.sa) return `${txt} är ett adverbial (ett satsadverbial) – det säger något om hela satsen.`;
  if (p.role === 'P') return `${txt} är ett verb – en del av predikatet, det som händer.`;
  if (p.role === 'S') return `${txt} är subjektet – det svarar på ”${question(s, 'S')}”${bs}`;
  if (p.role === 'DO') return `${txt} är det direkta objektet – det svarar på ”${question(s, 'DO')}”${bs}`;
  if (p.role === 'IO') return `${txt} är det indirekta objektet, mottagaren – det svarar på ”${question(s, 'IO')}”`;
  if (p.role === 'PF') return `${txt} är predikatsfyllnad – den säger vad eller hur subjektet är: ”${question(s, 'PF')}”`;
  return `${txt} är ett adverbial – det svarar på ”${question(s, 'A', k)}”${bs}`;
}
const findWith = (s, r) => (r === 'P' ? 'Predikatet är verbet (eller verben) – det som händer.' : `${cap(THE[r])} hittar du med frågan ”${question(s, r)}”`);

// The bisats of a sentence (a phrase written with *, or a relative clause given as attribute):
// { ids, seg, role ('A' | 'DO' | 'S' | 'attr'), k (phrase), inl, S, v } – every part as word ids
function bisatsOf(s) {
  const p = s.ph.find((x) => x.bs);
  const a = s.attrs.find((x) => x.kind === 'rel');
  const seg = p ? p.seg : a ? a.seg : null;
  if (!seg) return null;
  const ids = p ? p.ids : a.ids;
  const n0 = seg[0].split(' ').length, n1 = seg[1] ? seg[1].split(' ').length : 0;
  return { ids, seg, role: p ? p.role : 'attr', k: p ? p.k : s.words[a.ids[0]].p, head: a ? a.head : null,
    inl: ids.slice(0, n0), S: ids.slice(n0, n0 + n1), v: ids.slice(n0 + n1, n0 + n1 + 1) };
}
const segText = (seg, inte) => [seg[0], seg[1], inte ? 'inte' : '', seg[2], seg[3]].filter(Boolean).join(' ');
const segWrong = (seg) => [seg[0], seg[1], seg[2], 'inte', seg[3]].filter(Boolean).join(' ');

const BANK = BANK_RAW.map(parseSentence);

if (typeof module !== 'undefined') module.exports = { parseSentence, fronted, straight, frontables, wordsIn, sentenceText, question, bisatsOf, BANK };
