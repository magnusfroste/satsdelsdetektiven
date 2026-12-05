'use strict';
// Satsdelsdetektiven – the tasks. Every task is made from the analysed sentences in data.js, so the answer,
// the hints and the explanation always come from the same analysis. Levels: 1 = åk 7, 2 = åk 8,
// 3 = åk 9, 4 = Kluring. Each generator returns { kind, prompt, hints[3], why, solution, … }.

const nP = (s) => s.ph.filter((p) => p.role === 'P').length;
const plainS = (s) => !s.ph.some((p) => p.bs) && !s.attrs.some((a) => a.kind === 'rel');
const B = BANK;
const recent = [];
function pickS(list) {
  const fresh = list.filter((s) => !recent.includes(s.id));
  const s = pick(fresh.length ? fresh : list);
  recent.push(s.id); if (recent.length > 14) recent.shift();
  return s;
}
const orderOf = (s, chance, only) => {
  const fr = frontables(s).filter((k) => !only || only(s.ph[k]));
  return fr.length && Math.random() < chance ? fronted(s, pick(fr)) : straight(s);
};
const firstWord = (s, ids) => lw(s.words[ids[0]].w);
const wordsN = (n) => `${n} ${n === 1 ? 'ord' : 'ord'}`;

// ---- checking a tap answer: the same words, or an explanation of exactly that mistake ----
function tapCheck(s, role, target, sel, extra = {}) {
  const T = new Set(target), S = new Set(sel);
  if (T.size === S.size && [...T].every((id) => S.has(id))) return true;
  const miss = target.filter((id) => !S.has(id)), more = sel.filter((id) => !T.has(id));
  const morePh = uniq(more.map((id) => s.words[id].p));
  if (extra.custom) { const r = extra.custom(miss, more, morePh); if (r) return r; }
  if (!more.length) {
    if (role === 'P' && nP(s) > 1) return `Predikatet är <b>alla</b> verb i satsen – både det böjda verbet ${q(lowText(fin(s).text))} och verben längre fram. Du har bara tagit en del.`;
    return `Nästan – du har bara tagit en del av ${THE[role]}. Ta med alla ord som hör ihop.`;
  }
  if (!miss.length) return `Du har tagit med för mycket: ${q(idsText(s, more))} hör inte till ${THE[role]}. ${describe(s, morePh[0])}`;
  const wholeOther = morePh.length === 1 && s.ph[morePh[0]].ids.every((id) => S.has(id));
  if (wholeOther && !sel.some((id) => T.has(id))) return `${describe(s, morePh[0])} ${findWith(s, role)}`;
  return `Inte riktigt. ${describe(s, morePh[0])} ${findWith(s, role)}`;
}

// ---- tap a satsdel ----
const HINT1 = {
  S: 'Hitta först predikatet (verbet). Fråga sedan: <b>Vem eller vad</b> + predikatet?',
  P: 'Predikatet är verbet – det som händer. Byt tid i huvudet (i dag/i går): vilket ord ändras?',
  DO: 'Hitta predikatet och subjektet först. Fråga sedan: <b>Vem eller vad</b> + predikatet + subjektet?',
  IO: 'Det indirekta objektet är <b>mottagaren</b> – den som får något. Det står före det direkta objektet.',
  PF: 'Predikatsfyllnad kommer efter verb som <b>är, var, blev, heter, verkar</b>. Den säger något om subjektet.',
};
function tapRole(role, lv, pool, { boxes = lv <= 1, front = lv >= 2 ? 0.6 : 0, only } = {}) {
  const s = pickS(pool), order = orderOf(s, front, only), target = idsOf(s, role);
  const txt = textOf(s, role), n = target.length;
  const flipped = order[0] !== 0;
  return { kind: 'tap', s, order, boxes, target,
    prompt: `Tryck på <b>${THE[role]}</b>${role === 'P' && nP(s) > 1 ? ' – alla verb som hör till det' : ''}.${boxes ? ' <span class="small">Ramarna visar var satsdelarna går.</span>' : ''}`,
    check: (sel) => tapCheck(s, role, target, sel),
    wrongSel: s.ph.find((p) => p.role !== role && !p.sa && p.role !== 'P')?.ids || s.ph.find((p) => p.role !== role).ids,
    hints: [HINT1[role],
      role === 'P' ? `I en huvudsats står det böjda verbet alltid på <b>plats 2</b>.${nP(s) > 1 ? ' Finns det fler verb längre fram? De hör också till predikatet.' : ''}` : `Fråga: ${q(question(s, role))}`,
      role === 'P' ? `Predikatet har ${nP(s)} verb. Det första är ${q(lowText(fin(s).text))}.` : `${cap(THE[role])} börjar med ${q(firstWord(s, target))} och har ${wordsN(n)}.`],
    solution: `${cap(THE[role])} är ${q(txt)}.`,
    why: role === 'P' ? `${q(txt)} – ${COPULA.includes(fin(s).text) ? 'verbet, det som säger hur det är' : 'verbet, det som händer'}. ${nP(s) > 1 ? 'Det böjda verbet och de andra verben bildar tillsammans predikatet.' : 'Det böjda verbet står på plats 2.'}`
      : `${q(question(s, role))} – ${q(txt)}.${flipped && role === 'S' ? ` Här står ${q(phraseText(s, order[0]))} först, så subjektet kommer efter verbet.` : ''}${flipped && role !== 'S' && order[0] !== 0 && roleOf(s, order[0]) === role ? ' Det som står först är inte alltid subjektet!' : ''}` };
}

// ---- choose the right question / does the sentence have …? ----
function gWhichQ(role) {
  return () => {
    const s = pickS(B.filter((x) => plainS(x) && hasRole(x, role) && x.ph.some((p) => p.role !== role && p.role !== 'P' && !p.sa)));
    const others = s.ph.filter((p) => p.role !== role && p.role !== 'P' && !p.sa);
    const opts = [question(s, role), ...others.map((p) => ({ t: p.role === 'A' ? question(s, 'A', p.k) : question(s, p.role), miss: `Den frågan ger ${p.role === 'A' ? 'ett adverbial' : THE[p.role]}: ${q(lowText(p.text))}.` }))];
    if (role !== 'P') opts.push({ t: 'Vad händer?', miss: `Den frågan ger predikatet: ${q(textOf(s, 'P'))}.` });
    const o = [opts[0], ...shuffle(opts.slice(1)).slice(0, 3)];
    return { kind: 'choice', prompt: `${plain(s)}<br>Vilken fråga hittar <b>${THE[role]}</b>?`, options: o,
      hints: [`Testet för ${NAME[role]}: ${TEST[role]}`, 'Sätt in meningens egna ord i testet.', `Svaret ska bli ${q(textOf(s, role))}.`],
      solution: q(question(s, role)), why: `${q(question(s, role))} – ${q(textOf(s, role))}. Testet: ${TEST[role]}` };
  };
}
function gTense() {
  const s = pickS(B.filter((x) => fin(x).alt && plainS(x)));
  const f = fin(s), others = shuffle(s.words.filter((w) => w.p !== f.k && !ARTICLES.has(w.w.toLowerCase()))).slice(0, 3);
  return { kind: 'choice', prompt: `${plain(s)}<br>Du byter tid i meningen. Vilket ord <b>ändras</b>?`,
    options: [q(lowText(f.text)), ...others.map((w) => ({ t: q(lw(w.w)), miss: `${q(lw(w.w))} ändras inte när tiden byts. Det är verbet som visar tid.` }))],
    hints: ['Prova att börja meningen med ”I går …” eller ”I dag …”.', 'Det är verbet – det som händer – som visar när något händer.', `Prova: ${q(sentenceText(s, straight(s), { tense: true }))}`],
    solution: `${q(f.text)} → ${q(f.alt)}.`, why: `${q(f.text)} blir ${q(f.alt)}. Ordet som visar tid är det böjda verbet – predikatet.` };
}
// ---- the V2 rule: build the sentence with another part first ----
function orderCheck(s, k, built) {
  const want = fronted(s, k), f = fin(s), sa = s.ph.find((p) => p.sa);
  if (built[1] !== f.k) return `Det böjda verbet ${q(lowText(f.text))} ska stå på <b>plats 2</b>, direkt efter ${q(phraseText(s, k))}. Det är V2-regeln: i en huvudsats är det böjda verbet alltid den andra satsdelen.`;
  if (built[2] !== 0) return `Subjektet ${q(phraseText(s, 0))} ska stå direkt efter verbet när något annat står först.`;
  if (sa && built.indexOf(sa.k) !== want.indexOf(sa.k)) return `${q(sa.text)} står efter subjektet: ”… ${lowText(f.text)} ${phraseText(s, 0)} ${sa.text} …”.`;
  if (built.join() !== want.join()) return 'Nästan! Det böjda verbet och subjektet stämmer – men resten ska stå i samma ordning som förut.';
  return true;
}
function gOrder(lv, which = 'A') {
  const ok = (p) => (which === 'bs' ? p.bs : which === 'DO' ? p.role === 'DO' : p.role === 'A' && !p.bs);
  const s = pickS(B.filter((x) => x.ph.length >= 3 && frontables(x).some((k) => ok(x.ph[k]))));
  const k = pick(frontables(s).filter((i) => ok(s.ph[i]))), want = fronted(s, k), f = fin(s);
  return { kind: 'order', s, lock: k, pieces: straight(s), want,
    prompt: `${plain(s)}<br>Skriv om meningen så att den börjar med <b>${q(phraseText(s, k))}</b>.`,
    check: (b) => orderCheck(s, k, b),
    hints: ['V2-regeln: i en huvudsats står det böjda verbet alltid på <b>plats 2</b> – vad som än står först.', `Plats 2: ${q(lowText(f.text))}. Vem eller vad gör det? Det kommer direkt efter.`, `Början: ”${cap(phraseText(s, k))} ${lowText(f.text)} ${phraseText(s, 0)} …”`],
    solution: q(sentenceText(s, want)),
    why: `${q(sentenceText(s, want))} – ${q(phraseText(s, k))} på plats 1, det böjda verbet ${q(lowText(f.text))} på plats 2 och subjektet ${q(phraseText(s, 0))} direkt efter.${s.ph[k].bs ? ' Hela bisatsen är en satsdel.' : ''}` };
}
// ---- place 2: the finite verb, counted in satsdelar ----
function gPlace2() {
  const s = pickS(B.filter((x) => nP(x) > 1 && frontables(x).length));
  const k = pick(frontables(s)), order = fronted(s, k), f = fin(s), target = f.ids;
  return { kind: 'tap', s, order, boxes: false, target,
    prompt: 'Vilket ord står på <b>plats 2</b> – det böjda verbet? Tryck på det.',
    check: (sel) => tapCheck(s, 'P', target, sel, { custom: (miss, more) => {
      if (!miss.length && more.every((id) => roleOf(s, s.words[id].p) === 'P')) return `Bara det <b>böjda</b> verbet står på plats 2: ${q(lowText(f.text))}. De andra verben hör till predikatet men står längre bak.`;
      if (more.length && s.words[more[0]].p === k) return `${q(phraseText(s, k))} är en enda satsdel – den har plats 1. Platserna räknas i satsdelar, inte i ord.`;
      return null; } }),
    wrongSel: s.ph[k].ids,
    hints: ['Platserna räknas i <b>satsdelar</b>, inte i ord.', `${q(phraseText(s, k))} är satsdelen på plats 1.`, 'Det böjda verbet är det som visar tid (har/hade, ska/skulle, kan/kunde …).'],
    solution: `${q(lowText(f.text))}.`, why: `${q(phraseText(s, k))} har plats 1 och det böjda verbet ${q(lowText(f.text))} plats 2. Resten av predikatet står längre bak: ${q(textOf(s, 'P'))}.` };
}
const SP_MC = [
  { q: 'Varför är det lätt att hitta det böjda verbet i en huvudsats?', o: ['Det står alltid som satsdel nummer två', { t: 'Det står alltid sist', miss: 'Verbet står inte sist i svenska huvudsatser: ”Vi spelar match i dag.”' }, { t: 'Det står alltid först', miss: 'Först står ofta subjektet – eller ett adverbial: ”I dag spelar vi match.”' }, { t: 'Det har alltid ändelsen -ar', miss: 'Verb har olika former: sov, åt, blev, kan.' }],
    h: ['Jämför: ”Vi spelar match i dag” och ”I dag spelar vi match”.', 'Var står ”spelar” i båda meningarna – räknat i satsdelar?'], why: 'V2-regeln: i en huvudsats står det böjda verbet alltid på plats 2, räknat i satsdelar.' },
  { q: '”Katten jagade hunden.” Vem är det som jagar?', o: ['Katten – den står före verbet, i subjektets plats', { t: 'Hunden – den står närmast efter verbet', miss: 'Det som står direkt efter verbet i en rak mening är objektet – den som blir jagad.' }, { t: 'Det går inte att avgöra', miss: 'Ordföljden avgör: i rak ordning står subjektet före verbet.' }],
    h: ['Vilket ord står före verbet?', 'I rak ordning: subjekt – verb – objekt.'], why: 'Katten är subjekt (den som gör något) och hunden direkt objekt. Byt plats – ”Hunden jagade katten” – så byter de roller.' },
  { q: 'Vilken mening har <b>omvänd ordföljd</b> – subjektet efter verbet?', o: ['I morgon har vi prov.', { t: 'Vi har prov i morgon.', miss: 'Här står subjektet ”vi” först – rak ordning.' }, { t: 'Min syster har prov i morgon.', miss: 'Subjektet ”min syster” står först – rak ordning.' }, { t: 'Läraren har rättat proven.', miss: 'Subjektet ”läraren” står först – rak ordning.' }],
    h: ['Hitta subjektet och verbet i varje mening.', 'Vilken mening börjar med något annat än subjektet?'], why: '”I morgon” står först, så verbet ”har” kommer på plats 2 och subjektet ”vi” efter: omvänd ordföljd.' },
];
const mc = (item) => () => ({ kind: 'choice', prompt: item.q, options: item.o, hints: [...item.h, 'Läs alternativen en gång till – vilket stämmer med regeln?'].slice(0, 3), why: item.why, solution: '' });

// =========================================================================================
// Station 2: Objekten
// =========================================================================================
function gHasDO(lv) {
  const s = pickS(B.filter((x) => !hasRole(x, 'PF') && !hasRole(x, 'IO') && plainS(x) && x.ph.some((p) => p.role === 'A' && !p.sa) && (lv >= 3 || !x.ph.some((p) => p.role === 'DO' && p.bs))));
  const d = s.ph.find((p) => p.role === 'DO'), a = pick(s.ph.filter((p) => p.role === 'A' && !p.sa));
  const subj = s.ph[0];
  const opts = d ? [`Ja: ${q(lowText(d.text))}`, { t: `Ja: ${q(lowText(a.text))}`, miss: `${describe(s, a.k)}` }, { t: 'Nej, det finns inget objekt', miss: `Fråga ${q(question(s, 'DO'))} – det finns ett svar.` }]
    : ['Nej, det finns inget objekt', { t: `Ja: ${q(lowText(a.text))}`, miss: `${describe(s, a.k)} Ett adverbial är inget objekt.` }, { t: `Ja: ${q(lowText(subj.text))}`, miss: `${describe(s, 0)}` }];
  return { kind: 'choice', prompt: `${plain(s)}<br>Har meningen ett <b>direkt objekt</b>?`, options: opts,
    hints: ['Testet: Vem eller vad + predikatet + subjektet?', `Fråga: ”Vad ${lowText(fin(s).text)} ${lowText(subj.text)}${nP(s) > 1 ? ' ' + s.ph.filter((p) => p.role === 'P').slice(1).map((p) => p.text).join(' ') : ''}?” – finns det ett svar i meningen?`, 'Ord som svarar på när, var, hur eller hur länge är adverbial – inte objekt.'],
    solution: d ? `Ja: ${q(lowText(d.text))}.` : 'Nej.', why: d ? `${q(question(s, 'DO'))} – ${q(lowText(d.text))}. ${describe(s, a.k)}` : `Ingenting svarar på frågan om objekt. ${describe(s, a.k)}` };
}
function gDoOrIo() {
  const s = pickS(B.filter((x) => hasRole(x, 'IO')));
  const p = pick(s.ph.filter((x) => x.role === 'DO' || x.role === 'IO'));
  const r = p.role, other = r === 'DO' ? 'IO' : 'DO';
  return { kind: 'choice', prompt: `${plain(s, straight(s), { mark: Object.fromEntries(p.ids.map((id) => [id, 'hl'])) })}<br>Vad är ${q(lowText(p.text))}?`,
    options: [cap(NAME[r]), { t: cap(NAME[other]), miss: `${q(lowText(p.text))} svarar inte på ${q(question(s, other))}. ${describe(s, p.k)}` }, { t: 'Subjekt', miss: `Subjektet är ${q(phraseText(s, 0))}: ${q(question(s, 'S'))}` }, { t: 'Adverbial', miss: 'Ett adverbial svarar på när, var, hur eller varför.' }],
    hints: ['Det direkta objektet är saken – det som ges, skickas eller visas. Det indirekta objektet är mottagaren.', `Fråga: ${q(question(s, 'DO'))} och ${q(question(s, 'IO'))}`, 'Det indirekta objektet står före det direkta.'],
    solution: cap(NAME[r]) + '.', why: describe(s, p.k) };
}
function gPron(lv) {
  const [sent, rightW, wrongW, role] = pick(PRON);
  const obj = role !== 'S';
  return { kind: 'choice', prompt: `Vilket ord passar? ”${sent.replace('___', '<span class="gap">___</span>')}”`,
    options: [rightW, { t: wrongW, miss: obj ? `${q(wrongW)} är subjektsform. Här är ordet ${role === 'IO' ? 'ett indirekt' : 'ett direkt'} objekt – då blir det objektsform.` : `${q(wrongW)} är objektsform. Här är ordet subjekt – det som gör något.` }],
    hints: ['Subjektsform: jag, du, han, hon, vi, ni, de. Objektsform: mig, dig, honom, henne, oss, er, dem.', 'Byt mot vi/oss: låter det rätt med ”vi” är det subjektsform, med ”oss” objektsform.', obj ? 'Ordet är objekt i meningen.' : 'Ordet är subjekt – i en bisats eller i omvänd ordföljd också.'],
    solution: q(sent.replace('___', rightW)), why: `${q(sent.replace('___', rightW))} – ${obj ? `${role === 'IO' ? 'indirekt' : 'direkt'} objekt, alltså objektsform` : 'subjekt, alltså subjektsform'}. Testa med vi/oss: ”${sent.replace('___', obj ? 'oss' : (rightW[0] === rightW[0].toUpperCase() ? 'Vi' : 'vi'))}”` };
}
function gLabel(roles, lv) {
  const set = new Set(roles);
  return () => {
    const s = pickS(B.filter((x) => x.ph.every((p) => set.has(p.role)) && x.ph.length >= 3 && (lv >= 4 || plainS(x)) && x.ph.some((p) => roles.slice(2).includes(p.role) && p.role !== 'A')));
    const order = orderOf(s, lv >= 3 ? 0.5 : 0);
    return { kind: 'label', s, order, roles,
      prompt: 'Analysera hela meningen: ge varje del en satsdel.',
      check: (lab) => {
        const un = order.filter((k) => !lab[k]);
        if (un.length) return `Alla delar ska ha en satsdel – ${q(phraseText(s, un[0]))} saknar.`;
        const bad = order.find((k) => lab[k] !== roleOf(s, k));
        if (bad === undefined) return true;
        return `${q(phraseText(s, bad))} är inte ${NAME[lab[bad]]}. ${describe(s, bad)}`;
      },
      hints: ['Börja med predikatet (verbet) och subjektet: Vem eller vad + predikatet?', 'Ställ sedan frågorna för objekt, predikatsfyllnad och adverbial.', `Predikatet: ${q(textOf(s, 'P'))}. Subjektet: ${q(phraseText(s, 0))}.`],
      solution: order.filter((k) => roleOf(s, k) !== 'P' || k === order.find((j) => roleOf(s, j) === 'P')).map((k) => `${q(roleOf(s, k) === 'P' ? textOf(s, 'P') : phraseText(s, k))} = ${NAME[roleOf(s, k)]}`).join(' · ') + '.', why: 'Varje del har sin satsdel – frågetesten avgör.' };
  };
}

// =========================================================================================
// Station 3: Predikatsfyllnad
// =========================================================================================
const COPULA = ['är', 'var', 'blev', 'heter', 'verkade', 'har', 'varit', 'blivit'];
function gPfOrAdv() {
  const pool = B.filter((x) => plainS(x) && ['är', 'var'].includes(fin(x).text) && x.ph.some((p) => (p.role === 'PF' || (p.role === 'A' && !p.sa)) && p.k === 2));
  const s = pickS(pool), p = s.ph[2], isPF = p.role === 'PF';
  return { kind: 'choice', prompt: `${plain(s, straight(s), { mark: Object.fromEntries(p.ids.map((id) => [id, 'hl'])) })}<br>Vad är ${q(lowText(p.text))}?`,
    options: isPF ? ['Predikatsfyllnad', { t: 'Adverbial', miss: `${q(lowText(p.text))} säger inte var eller när – det säger ${p.q === 'hur' ? 'hur' : 'vad'} subjektet är.` }, { t: 'Direkt objekt', miss: 'Efter är/var finns inget objekt – ordet säger något om subjektet.' }]
      : ['Adverbial', { t: 'Predikatsfyllnad', miss: `${q(lowText(p.text))} svarar på ${q(p.q + '?')} – en plats eller en tid är ett adverbial, även efter ”${fin(s).text}”.` }, { t: 'Direkt objekt', miss: 'Efter är/var finns inget objekt.' }],
    hints: ['Predikatsfyllnad svarar på <b>vad, vem eller hur</b> subjektet är.', 'Svarar ordet på <b>var</b> eller <b>när</b>? Då är det ett adverbial.', isPF ? `Fråga: ${q(question(s, 'PF'))}` : `Fråga: ${q(question(s, 'A', p.k))}`],
    solution: isPF ? 'Predikatsfyllnad.' : 'Adverbial.', why: isPF ? `${q(question(s, 'PF'))} – ${q(lowText(p.text))}: predikatsfyllnad.` : `${q(question(s, 'A', p.k))} – ${q(lowText(p.text))}: ett adverbial. Predikatsfyllnad säger vad eller hur subjektet är, inte var.` };
}
function gPfOrDo() {
  const [sent, phrase, role] = pick(PF_DO);
  const isPF = role === 'PF';
  return { kind: 'choice', prompt: `”${sent.replace(phrase, `<span class="hl">${phrase}</span>`)}”<br>Vad är ${q(phrase)}?`,
    options: isPF ? ['Predikatsfyllnad', { t: 'Direkt objekt', miss: `Efter ”${sent.split(' ').find((w) => COPULA.includes(w))}” säger ordet något om subjektet – samma person eller sak. Det är inget objekt.` }, { t: 'Adverbial', miss: 'Det svarar inte på när, var eller hur.' }]
      : ['Direkt objekt', { t: 'Predikatsfyllnad', miss: `Subjektet och ${q(phrase)} är två olika personer eller saker – och verbet är inget av är, blev, heter, verkar. Då är det ett objekt.` }, { t: 'Adverbial', miss: 'Det svarar inte på när, var eller hur.' }],
    hints: ['Är subjektet och ordet <b>samma</b> person eller sak? Då är det predikatsfyllnad.', 'Predikatsfyllnad kommer efter är, blev, heter, verkar. Objekt kommer efter verb som gör något med någon.', isPF ? 'Subjektet = ordet.' : 'Subjektet gör något med ordet.'],
    solution: isPF ? 'Predikatsfyllnad.' : 'Direkt objekt.', why: isPF ? `Subjektet och ${q(phrase)} är samma: ${lowText(sent.slice(0, sent.indexOf(' ' + sent.split(' ').find((w) => COPULA.includes(w)) + ' ')))} = ${phrase}. Det är predikatsfyllnad.` : `${q(phrase)} är någon eller något som subjektet gör något med – ett direkt objekt.` };
}
function adjForm(a, g) { return ADJ[a][g === 'en' ? 0 : g === 'ett' ? 1 : 2]; }
const G_SAY = { en: 'ett en-ord i singular', ett: 'ett ett-ord i singular', pl: 'plural (flera)' };
function gAgree() {
  const [subj, g, adjs] = pick(KONG_SUBJ), a = pick(adjs), v = pick(['är', 'var', 'blev', 'verkade']);
  const right = adjForm(a, g);
  const forms = ADJ[a];
  const missFor = (f) => (f === forms[0] ? `${q(f)} passar ett en-ord i singular – men ${subj.toLowerCase()} är ${G_SAY[g]}.` : f === forms[1] ? `${q(f)} passar ett ett-ord – men ${subj.toLowerCase()} är ${G_SAY[g]}.` : `${q(f)} är plural – men ${subj.toLowerCase()} är ${G_SAY[g]}.`);
  return { kind: 'choice', prompt: `Välj rätt form: ”${subj} ${v} <span class="gap">___</span>.” (${a})`,
    options: [right, ...forms.filter((f) => f !== right).map((f) => ({ t: f, miss: missFor(f) }))],
    hints: ['Predikatsfyllnaden böjs efter subjektet.', 'Är subjektet ett en-ord, ett ett-ord eller plural?', `${subj} är ${G_SAY[g]}.`],
    solution: `”${subj} ${v} ${right}.”`, why: `${subj} är ${G_SAY[g]}, så det blir ${q(right)}. Predikatsfyllnaden böjs efter subjektet.` };
}
function gAgreeDef() {
  const [noun, g, a1, a2] = pick(DEF_PAIRS), art = g === 'en' ? 'den' : g === 'ett' ? 'det' : 'de';
  const right = `${ADJ_DEF[a1]} … ${adjForm(a2, g)}`;
  const cands = [[ADJ[a1][0], adjForm(a2, g), `Efter ${q(art)} har adjektivet bestämd form: ${q(ADJ_DEF[a1])}.`],
    [ADJ_DEF[a1], ADJ[a2][2], `Predikatsfyllnaden böjs efter subjektet – ${noun} är ${G_SAY[g]}: ${q(adjForm(a2, g))}.`],
    [ADJ[a1][1], ADJ[a2][1], `Efter ${q(art)} har adjektivet bestämd form (${q(ADJ_DEF[a1])}), och predikatsfyllnaden böjs efter subjektet (${q(adjForm(a2, g))}).`],
    [ADJ_DEF[a1], ADJ[a2][1], `${noun} är ${G_SAY[g]}: ${q(adjForm(a2, g))}.`], [ADJ_DEF[a1], ADJ[a2][0], `${noun} är ${G_SAY[g]}: ${q(adjForm(a2, g))}.`]];
  const seen = new Set([right]); const wrongs = [];
  for (const [x, y, m] of cands) { const t = `${x} … ${y}`; if (!seen.has(t)) { seen.add(t); wrongs.push({ t, miss: m }); } }
  return { kind: 'choice', prompt: `Fyll i båda luckorna: ”${cap(art)} <span class="gap">___</span> ${noun} var <span class="gap">___</span>.” (${a1}, ${a2})`,
    options: [right, ...wrongs.slice(0, 3)],
    hints: ['Den första luckan är ett attribut – inne i frasen, framför substantivet. Den andra är predikatsfyllnad.', `Efter den/det/de har attributet bestämd form: den varma soppan, det varma vattnet, de varma bullarna.`, `Predikatsfyllnaden böjs efter subjektet: ${noun} är ${G_SAY[g]}.`],
    solution: `”${cap(art)} ${ADJ_DEF[a1]} ${noun} var ${adjForm(a2, g)}.”`, why: `”${cap(art)} ${ADJ_DEF[a1]} ${noun} var ${adjForm(a2, g)}.” – ${q(ADJ_DEF[a1])} är ett attribut i bestämd form, ${q(adjForm(a2, g))} är predikatsfyllnad som böjs efter subjektet.` };
}
function gHasPF() {
  const pf = pickS(B.filter((x) => hasRole(x, 'PF') && plainS(x) && x.ph.length <= 4));
  const adv = pick(B.filter((x) => plainS(x) && ['är', 'var'].includes(fin(x).text) && !hasRole(x, 'PF')));
  const obj = pick(B.filter((x) => plainS(x) && hasRole(x, 'DO') && !hasRole(x, 'IO') && x.ph.length <= 4));
  const intr = pick(B.filter((x) => plainS(x) && !hasRole(x, 'DO') && !hasRole(x, 'PF') && !['är', 'var'].includes(fin(x).text) && x.ph.length <= 3));
  const a = adv.ph.find((p) => p.role === 'A' && !p.sa), d = obj.ph.find((p) => p.role === 'DO');
  return { kind: 'choice', prompt: 'Vilken mening har en <b>predikatsfyllnad</b>?',
    options: [sentenceText(pf), { t: sentenceText(adv), miss: `${describe(adv, a.k)} Ett adverbial är ingen predikatsfyllnad – även efter ”${fin(adv).text}”.` },
      { t: sentenceText(obj), miss: describe(obj, d.k) }, { t: sentenceText(intr), miss: 'Här finns bara subjekt, predikat och adverbial.' }],
    hints: ['Leta efter verben är, var, blev, heter, verkar.', 'Säger ordet efter verbet vad eller hur subjektet är? Eller var och när?', 'Predikatsfyllnad: subjektet = ordet.'],
    solution: q(sentenceText(pf)), why: `${describe(pf, pf.ph.find((p) => p.role === 'PF').k)}` };
}

// =========================================================================================
// Station 4: Attribut
// =========================================================================================
const AT = B.filter((s) => s.attrs.length);
const contentWords = (s, not) => s.words.filter((w) => !ARTICLES.has(w.w.toLowerCase()) && !not.includes(w.id));
function gHead(lv) {
  const s = pickS(AT.filter((x) => x.attrs.some((a) => (lv <= 1 ? a.fram : lv >= 4 ? a.kind === 'rel' : true))));
  const a = pick(s.attrs.filter((x) => (lv <= 1 ? x.fram : lv >= 4 ? x.kind === 'rel' : true)));
  const others = shuffle(contentWords(s, [...a.ids, a.headId]).filter((w) => !s.attrs.some((x) => x.ids.includes(w.id)))).slice(0, 3);
  return { kind: 'choice', prompt: `${plain(s, straight(s), { mark: Object.fromEntries(a.ids.map((id) => [id, 'hl'])) })}<br>Attributet ${q(lw(a.text))} beskriver ett annat ord. Vilket?`,
    options: [q(lw(a.head)), ...others.map((w) => ({ t: q(lw(w.w)), miss: `${q(lw(a.text))} säger inget om ${q(lw(w.w))}. Ett attribut beskriver ett substantiv – oftast det som står ${a.fram ? 'närmast efter' : 'närmast före'}.` }))],
    hints: ['Ett attribut beskriver ett <b>substantiv</b> (huvudordet) och hör till samma satsdel.', a.fram ? 'Attributet står framför sitt huvudord.' : 'Attributet står efter sitt huvudord.', `Fråga: vilken eller vems …? – ${q(lw(a.text))} …`],
    solution: q(lw(a.head)), why: `${q(lw(a.text))} beskriver ${q(lw(a.head))} – ${KIND[a.kind]}, ${a.fram ? 'framförställt' : 'efterställt'}.` };
}
function attrTap(lv, all) {
  const pool = AT.filter((x) => (all ? x.attrs.length >= 2 || lv >= 4 : true) && (lv >= 4 ? true : !x.attrs.some((a) => a.kind === 'rel')));
  const s = pickS(pool);
  const head = all ? null : pick(s.attrs).headId;
  const list = s.attrs.filter((a) => all || a.headId === head);
  const target = list.flatMap((a) => a.ids);
  const neutral = s.words.filter((w) => ARTICLES.has(w.w.toLowerCase())).map((w) => w.id);
  const heads = s.attrs.map((a) => a.headId);
  const pfIds = idsOf(s, 'PF');
  return { kind: 'tap', s, order: straight(s), boxes: false, target,
    mark: head !== null ? { [head]: 'headw' } : {},
    prompt: all ? 'Tryck på <b>alla attribut</b> i meningen. <span class="small">Artiklarna en, ett, den, det, de räknas inte.</span>' : `Tryck på alla attribut som hör till ordet <b>${q(lw(s.words[head].w))}</b>.`,
    tip: 'Tryck på orden. Ett attribut kan vara flera ord.',
    check: (sel0) => {
      const sel = sel0.filter((id) => !neutral.includes(id));
      if (!sel.length) return 'Artiklarna en, ett, den, det och de räknas inte – leta efter ord som beskriver.';
      const more = sel.filter((id) => !target.includes(id)), miss = target.filter((id) => !sel.includes(id));
      if (!more.length && !miss.length) return true;
      const h = more.find((id) => heads.includes(id));
      if (h !== undefined) return `${q(lw(s.words[h].w))} är ett <b>huvudord</b> – attributen är orden som beskriver det.`;
      const pf = more.find((id) => pfIds.includes(id));
      if (pf !== undefined) return `${q(textOf(s, 'PF'))} är predikatsfyllnad – den står efter verbet och säger hur subjektet är. Ett attribut står inne i frasen, intill sitt substantiv.`;
      const other = more.find((id) => !s.attrs.some((a) => a.ids.includes(id)));
      if (other !== undefined) return `${q(lw(s.words[other].w))} beskriver inget substantiv här. ${describe(s, s.words[other].p)}`;
      if (more.length) { const a = s.attrs.find((x) => x.ids.includes(more[0])); return `${q(lw(a.text))} är ett attribut – men till ${q(lw(a.head))}, inte till ${q(lw(s.words[head].w))}.`; }
      const am = s.attrs.find((a) => a.ids.some((id) => miss.includes(id)));
      if (am.ids.some((id) => sel.includes(id))) return `Ta med hela attributet – ${am.kind === 'prep' ? 'prepositionen och ordet efter' : 'alla ord i bisatsen'}.`;
      return `Det finns fler attribut – titta både ${all ? 'före och efter substantiven' : `före och efter ${q(lw(s.words[head].w))}`}.`;
    },
    wrongSel: all ? heads.slice(0, 1) : [head],
    hints: ['Ett attribut beskriver ett substantiv: adjektiv (gamla), genitiv (Omars), räkneord (tre), possessivt pronomen (min), en fras som börjar med preposition (från farfar) eller en bisats med som.',
      all ? `Huvudorden i meningen: ${uniq(s.attrs.map((a) => q(lw(a.head)))).join(', ')}. Vilka ord beskriver dem?` : `Titta både före och efter ${q(lw(s.words[head].w))}.`,
      `Det finns ${list.length} ${list.length === 1 ? 'attribut' : 'attribut'}${list.length ? `; det första börjar med ${q(lw(list[0].text.split(' ')[0]))}` : ''}.`],
    solution: list.map((a) => q(lw(a.text))).join(', ') + '.',
    why: list.map((a) => `${q(lw(a.text))} → ${q(lw(a.head))} (${KIND[a.kind]})`).join(', ') + '.' };
}
function gAttrType(lv) {
  const s = pickS(AT.filter((x) => lv >= 3 || !x.attrs.every((a) => a.kind === 'rel')));
  const a = pick(s.attrs.filter((x) => lv >= 3 || x.kind !== 'rel'));
  const DEF = { poss: 'ett possessivt pronomen säger vems: min, din, hans, hennes, vår, deras', adj: 'ett adjektiv säger hurdan: gammal, röd, ny', gen: 'en genitiv är ett ord med -s som säger vems: Omars, skolans', rakn: 'ett räkneord säger hur många eller i vilken ordning: tre, två, första', prep: 'ett prepositionsattribut börjar med en preposition och står efter: från farfar, vid sjön', rel: 'en relativsats är en bisats som börjar med som och står efter: som vi såg' };
  const kinds = shuffle(Object.keys(KIND).filter((k) => k !== a.kind)).slice(0, 3);
  return { kind: 'choice', prompt: `${plain(s, straight(s), { mark: Object.fromEntries(a.ids.map((id) => [id, 'hl'])) })}<br>Vilken sorts attribut är ${q(lw(a.text))}?`,
    options: [cap(KIND[a.kind]), ...kinds.map((k) => ({ t: cap(KIND[k]), miss: `Nej – ${DEF[k]}.` }))],
    hints: ['Står attributet före eller efter sitt huvudord?', 'Säger det vems, hurdan, hur många – eller börjar det med en preposition eller med som?', `Det beskriver ${q(lw(a.head))}.`],
    solution: cap(KIND[a.kind]) + '.', why: `${q(lw(a.text))} är ${KIND[a.kind] === 'genitiv' ? 'en genitiv' : KIND[a.kind].startsWith('relativsats') ? 'en relativsats' : (a.kind === 'prep' ? 'ett ' : 'ett ') + KIND[a.kind]}: ${DEF[a.kind]}.` };
}
function gFramEfter() {
  const s = pickS(AT); const a = pick(s.attrs);
  return { kind: 'choice', prompt: `${plain(s, straight(s), { mark: Object.fromEntries([...a.ids.map((id) => [id, 'hl']), [a.headId, 'headw']]) })}<br>${q(lw(a.text))} är ett attribut till ${q(lw(a.head))}. Står det framför eller efter?`,
    options: a.fram ? ['Framförställt', { t: 'Efterställt', miss: `${q(lw(a.text))} står före ${q(lw(a.head))}.` }] : ['Efterställt', { t: 'Framförställt', miss: `${q(lw(a.text))} står efter ${q(lw(a.head))}.` }],
    hints: ['Hitta huvudordet (det understrukna).', 'Står attributet till vänster eller höger om det?', a.fram ? 'Adjektiv, genitiv, räkneord och possessiva pronomen står framför.' : 'Prepositionsattribut och relativsatser står efter.'],
    solution: a.fram ? 'Framförställt.' : 'Efterställt.', why: `${q(lw(a.text))} står ${a.fram ? 'framför' : 'efter'} ${q(lw(a.head))}: ${a.fram ? 'framförställt' : 'efterställt'} attribut (${KIND[a.kind]}).` };
}
function gAttrOrAdv() {
  const [sent, pp, kind, info] = pick(ATTR_ADV); const isA = kind === 'attr';
  return { kind: 'choice', prompt: `”${sent.replace(pp, `<span class="hl">${pp}</span>`)}”<br>Är ${q(pp)} ett attribut eller ett adverbial?`,
    options: isA ? ['Attribut', { t: 'Adverbial', miss: `${q(pp)} beskriver ${q(info)} – det hör till ${q(info)} och är en del av samma satsdel.` }] : ['Adverbial', { t: 'Attribut', miss: `${q(pp)} beskriver inget substantiv här – det svarar på ${q(info)}.` }],
    hints: ['Ett attribut står direkt efter ett substantiv och säger vilket.', 'Ett adverbial är en egen satsdel – det svarar på var, när, hur.', isA ? `Beskriver ${q(pp)} ordet ${q(info)}?` : `Fråga: ${q(info)}`],
    solution: isA ? 'Attribut.' : 'Adverbial.', why: isA ? `${q(pp)} beskriver ${q(info)} och står direkt efter det. Ett attribut, inne i satsdelen.` : `${q(pp)} svarar på ${q(info)} – ett adverbial, en egen satsdel.` };
}
function gAttrOrPF() {
  const s = pickS(AT.filter((x) => hasRole(x, 'PF') && x.attrs.some((a) => !a.text.includes(' ')) && !x.ph.find((p) => p.role === 'PF').text.includes(' ')));
  const a = pick(s.attrs.filter((x) => !x.text.includes(' '))), pf = s.ph.find((p) => p.role === 'PF');
  return { kind: 'choice', prompt: `${plain(s)}<br>Vilket ord är ett <b>attribut</b>?`,
    options: [q(lw(a.text)), { t: q(lowText(pf.text)), miss: `${q(lowText(pf.text))} är predikatsfyllnad – den står efter verbet och säger hur subjektet är.` }, { t: q(lw(a.head)), miss: `${q(lw(a.head))} är huvudordet – det som attributet beskriver.` }, { t: q(lowText(fin(s).text)), miss: `${q(lowText(fin(s).text))} är verbet – predikatet.` }],
    hints: ['Ett attribut står inne i frasen, intill sitt substantiv.', 'Predikatsfyllnad står efter verbet (är, var, blev) och säger något om hela subjektet.', `Titta på subjektet ${q(phraseText(s, 0))}.`],
    solution: q(lw(a.text)), why: `${q(lw(a.text))} är ett attribut till ${q(lw(a.head))}. ${q(lowText(pf.text))} är predikatsfyllnad – samma slags ord, men en egen satsdel efter verbet.` };
}
function gAttrSatsdel() {
  const s = pickS(AT); const a = pick(s.attrs); const k = s.words[a.headId].p, r = roleOf(s, k);
  const others = shuffle(['S', 'DO', 'PF', 'A'].filter((x) => x !== r)).slice(0, 3);
  return { kind: 'choice', prompt: `${plain(s, straight(s), { mark: Object.fromEntries(a.ids.map((id) => [id, 'hl'])) })}<br>Attributet ${q(lw(a.text))} är en del av en satsdel. Vilken?`,
    options: [cap(THE[r]), ...others.map((x) => ({ t: cap(THE[x]), miss: `${q(lw(a.text))} beskriver ${q(lw(a.head))} – och ${q(lw(a.head))} hör till ${THE[r]}, ${q(phraseText(s, k))}.` }))],
    hints: ['Ett attribut är aldrig en egen satsdel – det följer med sitt huvudord.', `Huvudordet är ${q(lw(a.head))}.`, `Vilken satsdel hör ${q(lw(a.head))} till?`],
    solution: cap(THE[r]) + '.', why: `${q(lw(a.text))} beskriver ${q(lw(a.head))}, som hör till ${THE[r]}: ${q(phraseText(s, k))}. Attributet är en del av den satsdelen.` };
}

// =========================================================================================
// Station 5: Huvudsats och bisats
// =========================================================================================
const BS = B.filter((s) => bisatsOf(s));
const bsText = (s, b) => idsText(s, b.ids);
const BS_ROLE = { A: 'Adverbial', DO: 'Direkt objekt', S: 'Subjekt', attr: 'Attribut' };
function gTapBis(lv) {
  const pool = BS.filter((s) => { const b = bisatsOf(s); return lv <= 1 ? b.role === 'A' || b.role === 'DO' : lv === 2 ? b.role === 'A' && frontables(s).includes(b.k) : lv === 3 ? b.role === 'attr' || b.role === 'DO' : true; });
  const s = pickS(pool), b = bisatsOf(s);
  const order = lv === 2 ? fronted(s, b.k) : straight(s);
  return { kind: 'tap', s, order, boxes: false, target: b.ids,
    prompt: 'Tryck på hela <b>bisatsen</b>.',
    check: (sel) => tapCheck(s, 'A', b.ids, sel, { custom: (miss, more) => {
      if (!more.length) return `Bisatsen fortsätter – ta med alla ord från ${q(idsText(s, b.inl))} till bisatsens slut.`;
      if (!miss.length) return `Du har tagit med ord från huvudsatsen: ${q(idsText(s, more))}. Bisatsen börjar med ${q(idsText(s, b.inl))}.`;
      return `Det är huvudsatsen – den kan stå ensam. Bisatsen börjar med ${q(idsText(s, b.inl))} och kan inte stå ensam.`; } }),
    wrongSel: s.ph[0].bs ? s.ph[1].ids : s.ph[0].ids,
    hints: ['En bisats börjar ofta med en subjunktion (att, när, om, eftersom, trots att …), med som eller med ett frågeord.', 'En bisats har ett eget subjekt och ett eget verb – men kan inte stå ensam.', `Bisatsen börjar med ${q(idsText(s, b.inl))}.`],
    solution: q(bsText(s, b)), why: `${q(bsText(s, b))} är bisatsen: den börjar med ${q(idsText(s, b.inl))} och kan inte stå ensam. Den är ${BS_ROLE[b.role].toLowerCase()} i huvudsatsen.` };
}
function gTapInl() {
  const s = pickS(BS), b = bisatsOf(s);
  return { kind: 'tap', s, order: straight(s), boxes: false, target: b.inl,
    prompt: 'Tryck på ordet (eller orden) som <b>inleder bisatsen</b>.',
    check: (sel) => tapCheck(s, 'A', b.inl, sel, { custom: (miss, more) => {
      if (!more.length) return 'Inledaren är två ord här – ta med båda.';
      if (b.S.includes(more[0])) return `${q(idsText(s, b.S))} är bisatsens subjekt. Bisatsen inleds av ordet före.`;
      if (!b.ids.includes(more[0])) return `${q(idsText(s, more))} hör till huvudsatsen. Hitta först bisatsen – den del som inte kan stå ensam.`;
      return `${q(idsText(s, more))} står inne i bisatsen. Inledaren är det första ordet.`; } }),
    wrongSel: b.S.length ? b.S : s.ph[0].ids,
    hints: ['Vanliga bisatsinledare: att, när, om, eftersom, medan, innan, tills, trots att, som, varför.', 'Hitta först bisatsen – den del av meningen som inte kan stå ensam.', 'Inledaren är bisatsens första ord.'],
    solution: q(idsText(s, b.inl)), why: `${q(idsText(s, b.inl))} inleder bisatsen ${q(bsText(s, b))}.${b.role === 'attr' ? ' En bisats som börjar med ”som” och beskriver ett substantiv är en relativsats.' : ''}` };
}
function gInte(lv) {
  if (lv >= 3 && Math.random() < 0.4) {   // the main clause: "inte" after the finite verb
    const s = pickS(B.filter((x) => plainS(x) && nP(x) === 1 && !x.ph.some((p) => p.sa) && x.ph.length >= 3 && !hasRole(x, 'PF')));
    const ws = wordsIn(s, straight(s)), f = fin(s), at = ws.findIndex((w) => w.p === f.k);
    const good = [...ws.slice(0, at + 1).map((w) => w.w), 'inte', ...ws.slice(at + 1).map((w) => w.w)].join(' ') + '.';
    const bad = [...ws.slice(0, at).map((w) => w.w), 'inte', ...ws.slice(at).map((w) => w.w)].join(' ') + '.';
    return { kind: 'choice', prompt: `Sätt in <b>inte</b> i huvudsatsen ${q(sentenceText(s))}`,
      options: [good, { t: bad, miss: 'I en huvudsats står inte <b>efter</b> det böjda verbet. Före verbet är bisatsens ordning.' }],
      hints: ['Huvudsats eller bisats?', 'I en huvudsats står inte efter det böjda verbet.', `Det böjda verbet är ${q(lowText(f.text))}.`],
      solution: q(good), why: `${q(good)} – i en huvudsats står inte efter det böjda verbet. I en bisats står det före (”… att jag inte ${lowText(f.text)}”).` };
  }
  const s = pickS(BS.filter((x) => bisatsOf(x).seg)), b = bisatsOf(s);
  const good = segText(b.seg, true), bad = segWrong(b.seg);
  return { kind: 'choice', prompt: `Gör inte-testet. Var ska <b>inte</b> stå i bisatsen ${q(segText(b.seg, false))}?`,
    options: [`… ${good}`, { t: `… ${bad}`, miss: 'Så står inte i en huvudsats. I en bisats står inte <b>före</b> det böjda verbet.' }],
    hints: ['Inte-testet: i en bisats står inte (och aldrig, alltid, kanske) före det böjda verbet.', 'Minnesregel: BIFF – i Bisatser står Inte Före Finita verbet.', `Det böjda verbet i bisatsen är ${q(b.seg[2])}.`],
    solution: q(good), why: `${q(good)} – i en bisats står inte före det böjda verbet ${q(b.seg[2])}. I en huvudsats står det efter.` };
}
function gHsOrBs() {
  if (Math.random() < 0.5) {
    const s = pickS(BS.filter((x) => bisatsOf(x).seg)), b = bisatsOf(s), neg = Math.random() < 0.5;
    const cl = segText(b.seg, neg);
    return { kind: 'choice', prompt: `Är det här en huvudsats eller en bisats? ”${cl} …”`,
      options: ['Bisats', { t: 'Huvudsats', miss: `${q(cl)} kan inte stå ensam – den inleds med ${q(b.seg[0])}.` }],
      hints: ['Kan delen stå ensam som en hel mening?', 'Börjar den med en subjunktion, som eller ett frågeord?', neg ? 'Var står inte – före eller efter det böjda verbet?' : 'Gör inte-testet: sätt in inte. Hamnar det före verbet?'],
      solution: 'Bisats.', why: `${q(cl)} är en bisats: den inleds med ${q(b.seg[0])} och kan inte stå ensam.${neg ? ' Inte står före det böjda verbet – bisatsens ordning.' : ` Med inte: ${q(segText(b.seg, true))}.`}` };
  }
  const s = pickS(B.filter((x) => plainS(x) && nP(x) === 1 && x.ph.length <= 4 && !hasRole(x, 'IO')));
  const ws = wordsIn(s, straight(s)), f = fin(s), at = ws.findIndex((w) => w.p === f.k), neg = !s.ph.some((p) => p.sa) && Math.random() < 0.5;
  const cl = (neg ? [...ws.slice(0, at + 1).map((w) => w.w), 'inte', ...ws.slice(at + 1).map((w) => w.w)] : ws.map((w) => w.w)).join(' ');
  return { kind: 'choice', prompt: `Är det här en huvudsats eller en bisats? ”${cl}”`,
    options: ['Huvudsats', { t: 'Bisats', miss: `${q(cl)} kan stå ensam som en hel mening – och den börjar inte med någon bisatsinledare.` }],
    hints: ['Kan delen stå ensam som en hel mening?', 'Börjar den med en subjunktion, som eller ett frågeord?', 'Var står inte – före eller efter det böjda verbet?'],
    solution: 'Huvudsats.', why: `${q(cl)} kan stå ensam: en huvudsats.${neg ? ' Inte står efter det böjda verbet – huvudsatsens ordning.' : ''}` };
}
function gBisRole(lv) {
  const s = pickS(BS.filter((x) => lv >= 4 || bisatsOf(x).role !== 'S')), b = bisatsOf(s);
  const WHY = { A: () => `Den svarar på ${q(question(s, 'A', b.k))} – ett adverbial.`, DO: () => `Den svarar på ${q(question(s, 'DO'))} – hela bisatsen är det direkta objektet.`,
    S: () => `Den svarar på ${q(question(s, 'S'))} – hela bisatsen är subjektet.`, attr: () => `Den beskriver ${q(lw(b.head))} – en relativsats är ett attribut.` };
  const opts = Object.keys(BS_ROLE).filter((r) => r !== b.role).map((r) => ({ t: BS_ROLE[r], miss: `Nej. ${WHY[b.role]()}` }));
  return { kind: 'choice', prompt: `${plain(s, straight(s), { mark: Object.fromEntries(b.ids.map((id) => [id, 'hl'])) })}<br>Vilken satsdel är bisatsen?`,
    options: [BS_ROLE[b.role], ...opts],
    hints: ['En bisats kan vara en hel satsdel – ställ samma frågor som annars.', 'Säger den när, varför, på vilket villkor? Svarar den på vad + predikat + subjekt? Börjar den med som efter ett substantiv?', b.role === 'attr' ? `Den står direkt efter ${q(lw(b.head))}.` : `Testa: ${q(b.role === 'A' ? question(s, 'A', b.k) : question(s, b.role))}`],
    solution: BS_ROLE[b.role] + '.', why: WHY[b.role]() };
}
function gBisSubj() {
  const s = pickS(BS.filter((x) => bisatsOf(x).S.length)), b = bisatsOf(s);
  return { kind: 'tap', s, order: straight(s), boxes: false, target: b.S,
    prompt: 'Bisatsen har ett eget subjekt. Tryck på <b>bisatsens subjekt</b>.',
    check: (sel) => tapCheck(s, 'S', b.S, sel, { custom: (miss, more) => {
      if (!more.length) return 'Ta med hela subjektet.';
      if (more.some((id) => s.ph[0].ids.includes(id)) && !s.ph[0].bs) return `${q(phraseText(s, 0))} är <b>huvudsatsens</b> subjekt. Bisatsen har ett eget: vem eller vad + ${q(b.seg[2])}?`;
      if (more.some((id) => b.inl.includes(id))) return `${q(idsText(s, b.inl))} inleder bisatsen – det är inget subjekt.`;
      return `Fråga inne i bisatsen: vem eller vad ${b.seg[2]}?`; } }),
    wrongSel: s.ph[0].bs ? b.inl : s.ph[0].ids,
    hints: ['Hitta bisatsen först.', `Bisatsens böjda verb är ${q(b.seg[2])}.`, `Fråga: vem eller vad ${b.seg[2]}?`],
    solution: q(idsText(s, b.S)), why: `Vem eller vad ${b.seg[2]}? – ${q(idsText(s, b.S))}. Det är bisatsens subjekt; huvudsatsens är ${q(phraseText(s, 0))}.` };
}

// =========================================================================================
// The stations
// =========================================================================================
const LGR = '(SV.7-9.1.6, SVA.7-9.1.6)';
const LEARN = {
  sp: `hitta predikatet och subjektet med frågetestet, också när subjektet står efter verbet, och förklara V2-regeln – det böjda verbet på plats 2 ${LGR}.`,
  obj: `skilja direkt och indirekt objekt åt med frågetesten, se att adverbial inte är objekt och välja objektsform (dem, honom, oss) ${LGR}.`,
  pf: `hitta predikatsfyllnad efter är, blev, heter och verkar, skilja den från objekt och adverbial och böja den efter subjektet ${LGR}.`,
  attr: `hitta attribut och deras huvudord, skilja fram- och efterställda attribut och se att ett attribut är en del av en satsdel ${LGR}.`,
  bis: `skilja huvudsats från bisats, hitta bisatsinledaren, göra inte-testet och se att en bisats kan vara en hel satsdel ${LGR}.`,
  quiz: `använda allt om satsdelar, attribut och bisatser i blandade uppgifter – som på ett läxförhör ${LGR}.`,
};
const CHEAT = {
  sp: `<dl><dt class="r-P">P · predikat</dt><dd>${TEST.P}</dd><dt class="r-S">S · subjekt</dt><dd>${TEST.S}</dd></dl><p class="rule"><b>V2-regeln:</b> i en huvudsats står det böjda verbet alltid som satsdel nummer två. Står något annat först kommer subjektet efter verbet.</p>`,
  obj: `<dl><dt class="r-DO">DO · direkt objekt</dt><dd>${TEST.DO} Saken: <i>gav <b>en teckning</b></i>.</dd><dt class="r-IO">IO · indirekt objekt</dt><dd>${TEST.IO} Mottagaren, före DO: <i>gav <b>mormor</b> en teckning</i>.</dd><dt class="r-A">Adv · adverbial</dt><dd>${TEST.A} Inget objekt!</dd></dl><p class="rule"><b>Objektsform:</b> mig, dig, honom, henne, oss, er, dem.</p>`,
  pf: `<dl><dt class="r-PF">PF · predikatsfyllnad</dt><dd>Efter är, var, blev, heter, verkar. ${TEST.PF}</dd><dt class="r-A">Adv · adverbial</dt><dd>Var? När? – även efter är: <i>Han är <b>hemma</b></i>.</dd><dt class="r-DO">DO · objekt</dt><dd>Två olika: <i>Elin träffade en läkare</i>. PF = samma: <i>Elin blev läkare</i>.</dd></dl><p class="rule"><b>Kongruens:</b> PF böjs efter subjektet – soppan är varm, vattnet är varmt, bullarna är varma.</p>`,
  attr: `<dl><dt>Framförställda</dt><dd>min (possessivt pronomen) · gamla (adjektiv) · tre (räkneord) · Omars (genitiv)</dd><dt>Efterställda</dt><dd>från farfar (prepositionsattribut) · som vi såg (relativsats)</dd></dl><p class="rule">Ett attribut beskriver ett substantiv – <b>huvudordet</b> – och är en del av samma satsdel. Artiklarna en, ett, den, det, de räknas inte här.</p>`,
  bis: `<dl><dt>Huvudsats</dt><dd>Kan stå ensam. Inte <b>efter</b> det böjda verbet: <i>hon kommer inte</i>.</dd><dt>Bisats</dt><dd>Inleds av att, när, om, eftersom, trots att, som, varför … Kan inte stå ensam. Inte <b>före</b> det böjda verbet: <i>att hon inte kommer</i> (BIFF).</dd></dl><p class="rule">En bisats kan vara en hel satsdel: adverbial (när det regnar), objekt (att du har rätt), subjekt (att vi vann) – eller ett attribut (som jag läser).</p>`,
};
const M = {};
const G = game({ id: 'satsdelsdetektiven', stations: [
  { id: 'sp', max: 7, start: () => round({ sid: 'sp', model: M.sp, learned: LEARN.sp,
    gens: { 1: [(lv) => tapRole('S', lv, B.filter((s) => nP(s) === 1 && plainS(s))), (lv) => tapRole('P', lv, B.filter((s) => nP(s) === 1 && plainS(s))), gTense],
      2: [(lv) => tapRole('S', lv, B.filter((s) => plainS(s) && frontables(s).length), { front: 0.8 }), (lv) => tapRole('P', lv, B.filter((s) => nP(s) === 1 && plainS(s))), gWhichQ('S'), gOrder],
      3: [(lv) => tapRole('P', lv, B.filter((s) => nP(s) > 1), { front: 0.6 }), (lv) => tapRole('S', lv, B.filter((s) => frontables(s).length), { front: 0.8 }), gOrder, mc(SP_MC[0]), mc(SP_MC[2])],
      4: [(lv) => tapRole('S', lv, B.filter((s) => s.ph.some((p) => p.front && p.role === 'DO') || s.ph[0].bs || s.ph[0].words.length >= 4), { front: 0.9, only: (p) => p.role === 'DO' || p.bs || p.role === 'A' }), gPlace2, (lv) => gOrder(lv, 'DO'), mc(SP_MC[1])] },
    explore: { text: 'Modellen är en mening du kan undersöka. <b>1.</b> Välj pennan <b>P</b> och tryck på verbet, välj <b>S</b> och tryck på subjektet – tryck sedan <b>Kolla</b>. <b>2.</b> Öppna <b>Frågetesten</b>. <b>3.</b> Flytta en annan del först och titta på siffrorna <b>1</b> och <b>2</b> ovanför meningen.',
      q: 'Du börjar meningen ”Min kompis spelar fotboll på torsdagar” med ”På torsdagar”. Vilken blir rätt?', options: ['På torsdagar spelar min kompis fotboll.', 'På torsdagar min kompis spelar fotboll.', 'På torsdagar fotboll spelar min kompis.'],
      why: 'Det böjda verbet ”spelar” står kvar på plats 2 – och subjektet ”min kompis” hamnar efter verbet. Det är V2-regeln. Prova själv i modellen: tryck ”på torsdagar” först.' } }) },
  { id: 'obj', max: 7, start: () => round({ sid: 'obj', model: M.obj, learned: LEARN.obj,
    gens: { 1: [(lv) => tapRole('DO', lv, B.filter((s) => hasRole(s, 'DO') && plainS(s) && !hasRole(s, 'IO'))), gWhichQ('DO'), gHasDO],
      2: [(lv) => tapRole('DO', lv, B.filter((s) => hasRole(s, 'DO') && plainS(s)), { front: 0.5 }), (lv) => tapRole('IO', 1, B.filter((s) => hasRole(s, 'IO'))), gPron, gDoOrIo],
      3: [(lv) => tapRole('IO', lv, B.filter((s) => hasRole(s, 'IO')), { front: 0.5 }), (lv) => tapRole('DO', lv, B.filter((s) => hasRole(s, 'DO') && !s.ph.some((p) => p.role === 'DO' && p.bs)), { front: 0.7 }), gLabel(['P', 'S', 'IO', 'DO', 'A'], 3), gPron, gHasDO],
      4: [(lv) => tapRole('DO', lv, B.filter((s) => s.ph.some((p) => p.role === 'DO' && (p.front || p.bs))), { front: 0.9, only: (p) => p.role === 'DO' }), (lv) => tapRole('IO', lv, B.filter((s) => hasRole(s, 'IO') && frontables(s).length), { front: 1 }), gLabel(['P', 'S', 'IO', 'DO', 'A'], 4), gPron] },
    explore: { text: 'Markera <b>P</b>, <b>S</b>, <b>DO</b> och <b>IO</b> med pennorna och tryck <b>Kolla</b>. Har meningen ett indirekt objekt kan du ta bort det – eller ta bort det direkta objektet och höra vad som händer.',
      q: 'Elin skickade sin kusin ett vykort. Vilket är det <b>indirekta</b> objektet?', options: ['sin kusin', 'ett vykort', 'Elin'],
      why: 'Det indirekta objektet är mottagaren: ”Till vem skickade Elin ett vykort?” – sin kusin. Det direkta objektet är saken: ”Vad skickade Elin?” – ett vykort.' } }) },
  { id: 'pf', max: 7, start: () => round({ sid: 'pf', model: M.pf, learned: LEARN.pf,
    gens: { 1: [(lv) => tapRole('PF', lv, B.filter((s) => hasRole(s, 'PF') && plainS(s) && nP(s) === 1)), gAgree, gPfOrDo],
      2: [(lv) => tapRole('PF', lv, B.filter((s) => hasRole(s, 'PF') && plainS(s))), gPfOrAdv, gPfOrDo, gAgree],
      3: [(lv) => tapRole('PF', lv, B.filter((s) => hasRole(s, 'PF') && !s.ph[0].bs), { front: 0.7 }), gLabel(['P', 'S', 'PF', 'A'], 3), gHasPF, gPfOrAdv],
      4: [gAgreeDef, (lv) => tapRole('PF', lv, B.filter((s) => hasRole(s, 'PF') && (nP(s) > 1 || s.ph.find((p) => p.role === 'PF').words.length > 1 || s.ph.some((p) => p.bs))), { front: 0.7 }), gLabel(['P', 'S', 'PF', 'A'], 4), gHasPF] },
    explore: { text: 'Markera satsdelarna och ställ frågetesten. Byt sedan till fliken <b>Kongruens</b>: välj subjekt och adjektiv och se hur predikatsfyllnaden böjs.',
      q: 'Vilket ord blir rätt? ”Rummen var ___.”', options: ['stora', 'stort', 'stor'],
      why: 'Predikatsfyllnaden böjs efter subjektet. ”Rummen” är plural, så det blir ”stora”: rummet är stort, rummen är stora.' } }) },
  { id: 'attr', max: 7, start: () => round({ sid: 'attr', model: M.attr, learned: LEARN.attr,
    gens: { 1: [gHead, (lv) => attrTap(lv, false), gFramEfter], 2: [gHead, gAttrType, gAttrOrAdv, (lv) => attrTap(lv, false)],
      3: [(lv) => attrTap(lv, true), gAttrOrPF, gAttrSatsdel, gAttrType, gAttrOrAdv], 4: [(lv) => attrTap(lv, true), gHead, gAttrSatsdel, gAttrOrPF] },
    explore: { text: 'Tryck <b>Visa attributen</b> i meningen – pilarna går från attributen till huvudordet. Byt sedan till fliken <b>Bygg frasen</b>: lägg till och ta bort attribut och se vad som händer med meningen.',
      q: '”Min gamla cykel från farfar står i garaget.” Hur många satsdelar är ”min gamla cykel från farfar”?', options: ['En – hela frasen är subjektet', 'Tre', 'Fyra'],
      why: 'Attributen ”min”, ”gamla” och ”från farfar” beskriver huvudordet ”cykel”. De är delar av subjektet – inga egna satsdelar. Flytta ”i garaget” först: hela frasen följer med.' } }) },
  { id: 'bis', max: 7, start: () => round({ sid: 'bis', model: M.bis, learned: LEARN.bis,
    gens: { 1: [gTapBis, gTapInl, gInte], 2: [gTapBis, gHsOrBs, gInte, (lv) => gOrder(lv, 'bs')],
      3: [gBisRole, gBisSubj, gTapBis, (lv) => gOrder(lv, 'bs'), gInte], 4: [gBisRole, gBisSubj, gTapBis, gInte] },
    explore: { text: 'I meningen är bisatsen understruken med streck. Flytta den först och se var verbet hamnar. Byt sedan till fliken <b>Bisatsen</b>: sätt in <b>inte</b> i huvudsatsen och i bisatsen.',
      q: 'Var hamnar <b>inte</b> i bisatsen ”om du kommer”?', options: ['om du inte kommer', 'om du kommer inte'],
      why: 'I en bisats står inte <b>före</b> det böjda verbet – BIFF: Bisats, Inte Före Finit verb. I en huvudsats står det efter: ”Du kommer inte.”' } }) },
  { id: 'quiz', max: 9, start: () => round({ sid: 'quiz', n: 8, learned: LEARN.quiz,
    gens: { 1: [(lv) => tapRole('S', 2, B.filter(plainS)), (lv) => tapRole('DO', 2, B.filter((s) => hasRole(s, 'DO') && plainS(s))), gAgree, gHead],
      2: [(lv) => tapRole('S', lv, B.filter((s) => frontables(s).length), { front: 0.8 }), (lv) => tapRole('P', 3, B.filter((s) => nP(s) > 1), { front: 0.5 }), (lv) => tapRole('IO', lv, B.filter((s) => hasRole(s, 'IO'))), gPfOrAdv, gPron, gHead, gTapBis, gInte, gOrder, gAgree],
      3: [gLabel(['P', 'S', 'IO', 'DO', 'A'], 3), gLabel(['P', 'S', 'PF', 'A'], 3), gPfOrDo, (lv) => attrTap(lv, true), gAttrOrAdv, gBisRole, gBisSubj, gHsOrBs, gHasDO, (lv) => gOrder(lv, 'bs')],
      4: [gPlace2, gAgreeDef, (lv) => tapRole('DO', lv, B.filter((s) => s.ph.some((p) => p.role === 'DO' && (p.front || p.bs))), { front: 0.9, only: (p) => p.role === 'DO' }), gAttrSatsdel, gBisRole, gLabel(['P', 'S', 'IO', 'DO', 'A'], 4), gAttrOrPF] } }) },
] });
M.sp = SentenceModel($('sp-model'), { roles: ['P', 'S'], pool: B.filter((s) => !s.ph[0].bs), first: (s) => s.raw.startsWith('S(vem):Min kompis'), cheat: CHEAT.sp });
M.obj = SentenceModel($('obj-model'), { roles: ['P', 'S', 'DO', 'IO', 'A'], pool: B.filter((s) => (hasRole(s, 'DO') || hasRole(s, 'IO')) && !hasRole(s, 'PF') && !s.ph.some((p) => p.role === 'DO' && p.bs)), first: (s) => s.raw.startsWith('S(vem):Min lillebror'), ioToggle: true, cheat: CHEAT.obj });
M.pf = SentenceModel($('pf-model'), { roles: ['P', 'S', 'PF', 'A'], pool: B.filter((s) => (hasRole(s, 'PF') || ['är', 'var'].includes(fin(s).text)) && !hasRole(s, 'DO') && !s.ph[0].bs), first: (s) => s.raw.startsWith('S(vilka):Alla | P:verkade'), cheat: CHEAT.pf, extra: { label: 'Kongruens', make: KongMachine } });
M.attr = SentenceModel($('attr-model'), { roles: ['P', 'S', 'DO', 'PF', 'A'], pool: AT, first: (s) => s.raw.startsWith('S(vad):Min gamla cykel'), attrs: true, cheat: CHEAT.attr, extra: { label: 'Bygg frasen', make: NPMachine } });
M.bis = SentenceModel($('bis-model'), { roles: ['P', 'S', 'DO', 'PF', 'A'], pool: BS.filter((s) => s.ph.some((p) => p.bs)), first: (s) => s.raw.startsWith('S(vem):Jag | P:tände'), cheat: CHEAT.bis, extra: { label: 'Bisatsen', make: BisMachine } });
showReach();
