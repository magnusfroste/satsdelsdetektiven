'use strict';
// Satsdelsdetektiven – the engine. core.js (stations, stars, sound, result) stays as it is; data.js holds the
// sentences, grammar.js reads them, tasks.js makes the tasks and the stations. This file: a round of tasks
// with levels, hints in three steps and repetition of missed tasks (the same engine as Primtalsjakten), the
// ways to answer (choices, tap words, label phrases, put phrases in order) and the models to explore.

const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const uniq = (a) => [...new Set(a)];
const q = (t) => `”${t}”`;
// A quote that ends in ? ! or . needs no full stop after it: ”Vem kom?”. -> ”Vem kom?”
const tidy = (h) => String(h).replace(/([?!.])”\./g, '$1”');

// ---------- levels ----------
const LV = [null, ['Nivå 1', 'åk 7'], ['Nivå 2', 'åk 8'], ['Nivå 3', 'åk 9'], ['Kluring', 'extra svår']];
const lvName = (l) => `${LV[l][0]} · ${LV[l][1]}`;
const STATION_IDS = ['sp', 'obj', 'pf', 'attr', 'bis', 'quiz'];

// ---------- a sentence as words (buttons to tap or plain text) ----------
// opts: boxes (frame every phrase), tap (words are buttons), badges (place 1 and the finite verb's place 2),
// focus (a phrase to frame), mark ({id: class}), tense, hide (phrases left out)
function sentenceHTML(s, order, o = {}) {
  const ws = wordsIn(s, order, { tense: o.tense, hide: o.hide || [] });
  const f = fin(s).k; let html = '', cur = -1, first = true;
  ws.forEach((x, i) => {
    if (x.p !== cur) {
      if (cur >= 0) html += '</span>';
      const p = s.ph[x.p];
      const pos = o.badges ? (first ? '1' : x.p === f ? '2' : '') : '';
      html += `<span class="ph${o.boxes ? ' box' : ''}${p.bs ? ' bsph' : ''}${o.focus === x.p ? ' focus' : ''}" data-p="${x.p}"${pos ? ` data-pos="${pos}"` : ''}>`;
      cur = x.p; first = false;
    }
    const cls = `w${o.mark?.[x.id] ? ' ' + o.mark[x.id] : ''}${i === ws.length - 1 ? ' end' : ''}`;
    html += o.tap === false ? `${i ? ' ' : ''}<span class="${cls}" data-id="${x.id}">${x.w}</span>`
      : `<button type="button" class="${cls}" data-id="${x.id}" aria-pressed="false"><span class="wt">${x.w}</span><small class="tg"></small></button>`;
  });
  return html + (cur >= 0 ? '</span>' : '');
}
const plain = (s, order = straight(s), o = {}) => `<span class="sent plain">${sentenceHTML(s, order, { ...o, tap: false })}</span>`;
function tagWord(b, role) {
  for (const r of ROLES) b.classList.remove('r-' + r);
  if (role) b.classList.add('r-' + role);
  b.querySelector('.tg').textContent = role ? SHORT[role] : '';
  b.setAttribute('aria-label', `${b.querySelector('.wt').textContent}${role ? ' – ' + NAME[role] : ''}`);
}

// ---------- arrows from attributes to their head word ----------
const NS = 'http://www.w3.org/2000/svg';
const redraws = new Set();
window.addEventListener('resize', () => redraws.forEach((f) => f()));
function drawArrows(box, pairs) {
  box.querySelector('svg.arrows')?.remove();
  if (!pairs.length || !box.isConnected || box.offsetParent === null) return;
  const R = box.getBoundingClientRect();
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'arrows'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', R.width); svg.setAttribute('height', R.height);
  let g = '<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#8a5a12"/></marker></defs>';
  for (const { from, to } of pairs) {
    const rs = from.map((e) => e.getBoundingClientRect()), h = to.getBoundingClientRect();
    const left = Math.min(...rs.map((r) => r.left)), right = Math.max(...rs.map((r) => r.right)), top = Math.min(...rs.map((r) => r.top));
    const x1 = (left + right) / 2 - R.left, y1 = top - R.top + 2, x2 = (h.left + h.right) / 2 - R.left, y2 = h.top - R.top + 2;
    const lift = 12 + Math.min(16, Math.abs(x2 - x1) / 8);
    g += `<path d="M${x1} ${y1} C ${x1} ${y1 - lift}, ${x2} ${y2 - lift}, ${x2} ${y2}" fill="none" stroke="#8a5a12" stroke-width="2.2" marker-end="url(#ah)"/>`;
  }
  svg.innerHTML = g; box.append(svg);
}

// ---------- screens ----------
const myStore = makeStore('satsdelsdetektiven:');
const reached = myStore.get('reached', {});
const klar = myStore.get('klar', {});
for (const s of document.querySelectorAll('section.st')) {
  s.innerHTML = `<div class="head"><h2>${s.dataset.title}</h2><span class="lvl" id="${s.id}-lvl"></span></div>
    <div class="prog" id="${s.id}-prog"></div>
    <div class="split"><div class="taskbox card" id="${s.id}-task"></div>${s.classList.contains('nomodel') ? '' : `<div class="model card" id="${s.id}-model"></div>`}</div>`;
}
function showReach() {
  for (const id of STATION_IDS) {
    const el = $('reach-' + id); if (!el) continue;
    el.textContent = reached[id] ? `Högsta nivå: ${LV[reached[id]][0]}${klar[id] ? ' · klar ✓' : ''}` : '';
  }
}

// ---------- the round: explore first, then six tasks that climb ----------
function round({ sid, gens, n = 6, model = null, explore = null, learned = '' }) {
  const box = $(sid + '-task'), prog = $(sid + '-prog'), badge = $(sid + '-lvl');
  const startLevel = Math.max(1, Math.min(3, (reached[sid] || 1) - 1));
  let level = sid === 'quiz' ? Math.max(2, startLevel) : startLevel;
  let top = level, got = 0, hintsAll = 0, streak = 0, bestStreak = 0, idx = 0, extras = 0, lastGen = null, alive = true;
  const plan = Array.from({ length: n }, () => ({ scored: true, res: null }));
  G.cleanups.push(() => { alive = false; });
  const setBadge = (l) => { badge.textContent = lvName(l); badge.classList.toggle('kluring', l === 4); };
  function drawProg() {
    const sym = { first: '✓', late: '↻', shown: '–' };
    prog.innerHTML = plan.map((s, k) => {
      const cls = s.res || (k === idx ? 'cur' : 'todo');
      const label = `${s.scored ? 'Uppgift' : 'Repetition'} ${k + 1}: ${s.res === 'first' ? 'rätt på första försöket' : s.res === 'late' ? 'rätt efter flera försök' : s.res === 'shown' ? 'lösningen visades' : k === idx ? 'nu' : 'kommer'}`;
      return `<span class="dot ${cls}${s.scored ? '' : ' rep'}" role="img" aria-label="${label}">${s.res ? sym[s.res] : k === idx ? '▸' : '·'}</span>`;
    }).join('') + (streak >= 2 ? `<span class="streak">🔥 ${streak} i rad</span>` : '');
  }
  function pickGen(lv) { const list = gens[lv]; let g = pick(list); if (list.length > 1 && g === lastGen) g = pick(list.filter((x) => x !== lastGen)); return g; }

  function showTask() {
    if (!alive) return;
    const slot = plan[idx];
    if (!slot.level) slot.level = level;
    if (!slot.gen) slot.gen = pickGen(slot.level);
    lastGen = slot.gen;
    const lv = slot.level; const t = slot.gen(lv);
    top = Math.max(top, lv); setBadge(lv); drawProg();
    model?.idle();
    const no = plan.slice(0, idx + 1).filter((s) => s.scored).length;
    box.innerHTML = `<p class="kicker">${slot.scored ? `Uppgift ${no} av ${n}` : '↻ Repetition: en liknande uppgift igen (räknas inte)'}${lv === 4 ? ' · <span class="klu">Kluring</span>' : ''}</p>
      <div class="prompt">${t.prompt}</div><div class="answer"></div><div class="hints"></div>
      <p class="feedback" aria-live="polite"></p>
      <div class="row actions"><button type="button" class="ghost hintbtn"></button><button type="button" class="primary next" hidden>Nästa</button></div>`;
    const ans = box.querySelector('.answer'), fb = box.querySelector('.feedback'), hb = box.querySelector('.hintbtn'), nx = box.querySelector('.next'), hl = box.querySelector('.hints');
    let attempts = 0, hints = 0, over = false;
    const H = (h) => (typeof h === 'function' ? h() : h);
    // The solution, then why – without saying the same thing twice and with a full stop between
    const solText = (t) => {
      const why = H(t.why) || ''; let sol = (H(t.solution) || '').trim();
      const bare = sol.replace(/\.$/, '');
      if (bare && why.startsWith(bare)) sol = '';
      else if (sol && !/[.!?]”?$/.test(sol)) sol += '.';
      return `${sol} ${why}`.trim();
    };
    const hintLabel = () => { hb.textContent = `💡 Ledtråd ${hints + 1} av ${t.hints.length}`; hb.hidden = hints >= t.hints.length; };
    hintLabel();
    hb.onclick = () => { if (over) return; hl.insertAdjacentHTML('beforeend', `<p class="hint"><b>Ledtråd ${hints + 1}:</b> ${tidy(H(t.hints[hints]))}</p>`); hints++; hintsAll++; sk('hint'); hintLabel(); };
    function lockAll() { over = true; hb.hidden = true; ans.querySelectorAll('button').forEach((b) => { b.disabled = true; }); }
    function right() { if (over) return; lockAll(); G.feedback(fb, true, tidy(`<b>✓ Rätt!</b> ${H(t.why)}`)); end(attempts === 0 ? 'first' : 'late'); }
    function wrong(msg) {
      if (over) return; attempts++; sk('hint');
      if (attempts >= 2) {
        lockAll(); t.reveal?.();
        G.feedback(fb, false, tidy(`<b>✗ ${msg || 'Inte riktigt.'}</b><br><b>Lösning:</b> ${solText(t)}`));
        end('shown');
      } else G.feedback(fb, false, tidy(`<b>✗ ${msg || 'Inte riktigt.'}</b> Prova igen – eller ta en ledtråd.`));
    }
    function end(res) {
      slot.res = res;
      if (slot.scored && res === 'first') got++;
      if (res === 'first') { streak++; bestStreak = Math.max(bestStreak, streak); } else streak = 0;
      if (res === 'first' && hints <= 1) level = Math.min(4, lv + 1);
      else if (res === 'shown' || attempts >= 2) level = Math.max(1, lv - 1);
      else level = lv;
      if (slot.scored && res !== 'first' && extras < 2) { plan.push({ scored: false, level: lv, gen: slot.gen, res: null }); extras++; }
      drawProg();
      nx.hidden = false; nx.textContent = idx < plan.length - 1 ? 'Nästa uppgift →' : 'Se resultatet';
      nx.onclick = () => { idx++; if (idx < plan.length) showTask(); else done(); };
    }
    const auto = {};   // used only by the automated test run: answer right or wrong through the page itself
    if (t.kind === 'choice') {
      ans.innerHTML = '<div class="choices"></div>'; const c = ans.firstChild;
      const opts = t.options.map((o, k) => ({ ...(typeof o === 'string' ? { t: o } : o), ok: k === 0 }));
      for (const o of shuffle(opts)) {
        const b = document.createElement('button'); b.type = 'button'; b.innerHTML = o.t; b.dataset.ok = o.ok ? '1' : '';
        b.onclick = () => {
          if (over || b.classList.contains('wrong')) return;
          if (o.ok) { b.classList.add('right'); right(); } else { b.classList.add('wrong'); wrong(o.miss); if (over) c.querySelector('[data-ok="1"]').classList.add('right'); }
        };
        c.append(b);
      }
      auto.right = () => c.querySelector('[data-ok="1"]').click();
      auto.wrong = () => c.querySelector('[data-ok=""]:not(.wrong)')?.click();
    } else if (t.kind === 'tap') {
      ans.innerHTML = `<div class="sent tapsent${t.boxes ? ' boxed' : ''}">${sentenceHTML(t.s, t.order, { boxes: t.boxes, focus: t.focus, mark: t.mark })}</div>
        <p class="tip">${t.tip || 'Tryck på orden. Tryck igen för att ta bort.'}</p><button type="button" class="primary submit">Svara</button>`;
      const sent = ans.querySelector('.sent');
      const btn = (id) => sent.querySelector(`.w[data-id="${id}"]`);
      sent.addEventListener('click', (e) => { const b = e.target.closest('button.w'); if (!b || over) return; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); });
      const sel = () => [...sent.querySelectorAll('.w[aria-pressed="true"]')].map((b) => +b.dataset.id);
      ans.querySelector('.submit').onclick = () => {
        if (over) return; const v = sel();
        if (!v.length) { G.feedback(fb, false, 'Tryck på ett eller flera ord först.'); return; }
        const r = t.check(v); r === true ? right() : wrong(r);
      };
      t.reveal = () => sent.querySelectorAll('.w').forEach((b) => { const id = +b.dataset.id, inT = t.target.includes(id);
        b.classList.toggle('sol', inT); b.classList.toggle('bad', !inT && b.getAttribute('aria-pressed') === 'true'); b.setAttribute('aria-pressed', String(inT)); });
      const setSel = (ids) => { sent.querySelectorAll('.w').forEach((b) => b.setAttribute('aria-pressed', String(ids.includes(+b.dataset.id)))); ans.querySelector('.submit').click(); };
      auto.right = () => setSel(t.target);
      auto.wrong = () => setSel(t.wrongSel || t.s.words.map((w) => w.id).filter((id) => !t.target.includes(id)).slice(0, 1));
      void btn;
    } else if (t.kind === 'label') {
      const pens = t.roles;
      ans.innerHTML = `<div class="pens" role="group" aria-label="Välj satsdel">${pens.map((r) => `<button type="button" class="pen r-${r}" data-r="${r}" aria-pressed="false"><b>${SHORT[r]}</b> ${NAME[r]}</button>`).join('')}</div>
        <div class="sent labsent">${t.order.map((k) => `<button type="button" class="phb" data-p="${k}"><span class="pw">${k === t.order[0] ? cap(phraseText(t.s, k)) : phraseText(t.s, k)}${k === t.order[t.order.length - 1] ? '.' : ''}</span><small class="tg">?</small></button>`).join('')}</div>
        <p class="tip">Välj en satsdel och tryck på delarna i meningen som är det.</p><button type="button" class="primary submit">Svara</button>`;
      let pen = null; const lab = {};
      ans.querySelector('.pens').addEventListener('click', (e) => { const b = e.target.closest('.pen'); if (!b || over) return; pen = b.dataset.r;
        ans.querySelectorAll('.pen').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
      const paint = (b, r) => { const k = +b.dataset.p; lab[k] = r; for (const x of ROLES) b.classList.remove('r-' + x); if (r) b.classList.add('r-' + r); b.querySelector('.tg').textContent = r ? SHORT[r] : '?'; };
      ans.querySelector('.labsent').addEventListener('click', (e) => { const b = e.target.closest('.phb'); if (!b || over) return;
        if (!pen) { G.feedback(fb, false, 'Välj en satsdel först – knapparna ovanför meningen.'); return; }
        paint(b, lab[+b.dataset.p] === pen ? null : pen); });
      ans.querySelector('.submit').onclick = () => { if (over) return; const r = t.check(lab); r === true ? right() : wrong(r); };
      t.reveal = () => ans.querySelectorAll('.phb').forEach((b) => { const k = +b.dataset.p; const ok = lab[k] === roleOf(t.s, k); paint(b, roleOf(t.s, k)); b.classList.add(ok ? 'sol' : 'bad'); });
      const fill = (f) => { ans.querySelectorAll('.phb').forEach((b) => paint(b, f(+b.dataset.p))); ans.querySelector('.submit').click(); };
      auto.right = () => fill((k) => roleOf(t.s, k));
      auto.wrong = () => fill((k) => (k === 0 ? 'A' : roleOf(t.s, k)));
    } else if (t.kind === 'order') {
      ans.innerHTML = `<div class="built" aria-label="Din mening"></div><div class="pool" aria-label="Delar kvar"></div><p class="tip">Tryck på delarna i den ordning de ska stå. Tryck på en del i meningen för att ta tillbaka den.</p>
        <button type="button" class="primary submit" disabled>Svara</button>`;
      const built = [t.lock], bEl = ans.querySelector('.built'), pEl = ans.querySelector('.pool'), sub = ans.querySelector('.submit');
      let pool = shuffle(t.pieces.filter((k) => k !== t.lock));
      if (pool.join() === t.want.slice(1).join() && pool.length > 1) pool = [...pool.slice(1), pool[0]];
      const label = (k, first) => (first ? cap(phraseText(t.s, k)) : phraseText(t.s, k));
      const draw = () => {
        bEl.innerHTML = built.map((k, i) => `<button type="button" class="chip piece${i ? '' : ' lock'}" data-k="${k}" ${i ? '' : 'aria-disabled="true"'}><small>${i + 1}</small> ${label(k, !i)}</button>`).join('') + (pool.length ? '<span class="slot">…</span>' : '<span class="stop">.</span>');
        pEl.innerHTML = pool.map((k) => `<button type="button" class="chip piece" data-k="${k}">${label(k, false)}</button>`).join('');
        sub.disabled = pool.length > 0;
      };
      bEl.addEventListener('click', (e) => { const b = e.target.closest('.piece'); if (!b || over || b.classList.contains('lock')) return; const k = +b.dataset.k; built.splice(built.indexOf(k), 1); pool.push(k); draw(); });
      pEl.addEventListener('click', (e) => { const b = e.target.closest('.piece'); if (!b || over) return; const k = +b.dataset.k; pool = pool.filter((x) => x !== k); built.push(k); draw(); });
      sub.onclick = () => { if (over) return; const r = t.check(built); r === true ? right() : wrong(r); };
      t.reveal = () => { built.splice(0, built.length, ...t.want); pool = []; draw(); bEl.classList.add('solved'); ans.querySelectorAll('button').forEach((b) => { b.disabled = true; }); };
      draw();
      const put = (ord) => { while (built.length > 1) pool.push(built.pop()); for (const k of ord.slice(1)) { pool = pool.filter((x) => x !== k); built.push(k); } draw(); sub.click(); };
      auto.right = () => put(t.want);
      auto.wrong = () => put([t.want[0], ...t.want.slice(1).reverse()]);
    }
    window.__ssDebug = { t, auto, over: () => over, next: () => nx.hidden ? null : nx.click(), hint: () => hb.click() };
  }

  function done() {
    const bonus = hintsAll === 0 && got >= n - 2 ? 1 : 0;
    reached[sid] = Math.max(reached[sid] || 0, top); myStore.set('reached', reached);
    if (bestStreak >= 4) { klar[sid] = true; myStore.set('klar', klar); }
    badge.textContent = `Högsta nivå: ${LV[top][0]}`; drawProg();
    model?.free();
    G.finish(sid, got + bonus, n + 1, box, `stjärnor<br><span class="sub">${got} av ${n} rätt på första försöket${bonus ? ' + 1 ⭐ för att du klarade dig utan ledtrådar' : hintsAll ? ` · ${hintsAll} ${hintsAll === 1 ? 'ledtråd' : 'ledtrådar'}` : ''}. Högsta nivå: <b>${lvName(top)}</b>.${bestStreak >= 4 ? ' Stationen är klar ✓ (minst fyra rätt i rad).' : ' Fyra rätt i rad gör stationen klar.'}</span>
      <p class="learned"><b>Det här kan du nu:</b> ${learned}</p>`);
    window.__ssDebug = { done: true };
    showReach();
  }

  function startExplore() {
    model.free(); badge.textContent = 'Utforska'; badge.classList.remove('kluring'); prog.innerHTML = '';
    box.innerHTML = `<p class="kicker">Utforska först</p><div class="prompt">${explore.text}</div>
      <div class="predict"><p class="pq"><b>Gissa först:</b> ${explore.q}</p><div class="choices"></div><p class="feedback" aria-live="polite"></p></div>
      <button type="button" class="primary go">Starta uppgifterna →</button>`;
    const c = box.querySelector('.choices'), fb = box.querySelector('.feedback'); let said = false;
    explore.options.forEach((o, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.innerHTML = o; b.dataset.ok = k ? '' : '1';
      b.onclick = () => {
        if (said) return; said = true;
        c.querySelectorAll('button').forEach((x) => { x.disabled = true; if (x.dataset.ok) x.classList.add('right'); });
        if (k) b.classList.add('wrong');
        fb.className = 'feedback ' + (k ? 'no' : 'ok');
        fb.innerHTML = `${k ? '<b>Inte riktigt – men bra att du gissade först.</b>' : '<b>✓ Bra gissning!</b>'} ${explore.why}`;
      };
      c.append(b);
    });
    shuffle([...c.children]).forEach((b) => c.append(b));
    box.querySelector('.go').onclick = () => showTask();
    window.__ssDebug = { explore: true, go: () => box.querySelector('.go').click(), guess: () => c.querySelector('[data-ok="1"]').click() };
  }
  if (explore && model) startExplore(); else showTask();
}

// =========================================================================================
// The model: a sentence to mark word by word, to rearrange (V2), with the question tests
// =========================================================================================
// cfg: roles (the pens), pool (sentences), first (the sentence to start with), cheat (the rule card),
//      extra: { label, make(host) } – a second tab with the station's own machine
function SentenceModel(el, cfg) {
  el.innerHTML = `${cfg.extra ? `<div class="tabs" role="tablist"><button type="button" class="tab" role="tab" data-t="sent" aria-selected="true">Meningen</button><button type="button" class="tab" role="tab" data-t="extra" aria-selected="false">${cfg.extra.label}</button></div>` : ''}
    <div class="mp mp-sent">
      <p class="tlabel">1. Välj en penna – tryck sedan på orden</p>
      <div class="pens" role="group" aria-label="Pennor">${cfg.roles.map((r) => `<button type="button" class="pen r-${r}" data-r="${r}" aria-pressed="false"><b>${SHORT[r]}</b> ${NAME[r]}</button>`).join('')}<button type="button" class="pen erase" data-r="" aria-pressed="false">⌫ sudda</button></div>
      <div class="sent msent" aria-live="polite"></div>
      <div class="row mtools"><button type="button" class="secondary mcheck">✓ Kolla</button><button type="button" class="ghost mtests">? Frågetesten</button><button type="button" class="ghost mnew">↻ Ny mening</button></div>
      <p class="tlabel mfl">2. Flytta en del först – vad händer med verbet?</p>
      <div class="row mfront"></div>
      <div class="mnote" aria-live="polite"></div>
      <div class="tests" hidden></div>
    </div>
    <div class="mp mp-extra" hidden></div>
    <div class="cheat" hidden></div>`;
  const $q = (s) => el.querySelector(s);
  const sentEl = $q('.msent'), note = $q('.mnote'), tests = $q('.tests'), frontEl = $q('.mfront');
  let s = null, order = [], marks = new Map(), pen = null, tense = false, hide = [], arrows = false;
  const extra = cfg.extra ? cfg.extra.make($q('.mp-extra')) : null;

  function render() {
    sentEl.innerHTML = sentenceHTML(s, order, { badges: true, tense, hide });
    sentEl.querySelectorAll('.w').forEach((b) => tagWord(b, marks.get(+b.dataset.id)));
    if (cfg.attrs && arrows) {
      for (const a of s.attrs) { a.ids.forEach((id) => sentEl.querySelector(`.w[data-id="${id}"]`)?.classList.add('attr')); sentEl.querySelector(`.w[data-id="${a.headId}"]`)?.classList.add('headw'); }
      requestAnimationFrame(redrawArrows);
    } else sentEl.querySelector('svg.arrows')?.remove();
    // the buttons that change the sentence
    const f = fin(s);
    const fr = frontables(s).filter((k) => !hide.includes(k));
    frontEl.innerHTML = fr.map((k) => `<button type="button" class="chip mf${order[0] === k ? ' on' : ''}" data-k="${k}">${q(phraseText(s, k))} först</button>`).join('')
      + (order[0] !== 0 ? '<button type="button" class="chip mf" data-k="0">↺ Rak ordning</button>' : '')
      + (f.alt ? `<button type="button" class="chip mt${tense ? ' on' : ''}">⏱ Byt tid</button>` : '')
      + (cfg.ioToggle && hasRole(s, 'IO') ? `<button type="button" class="chip mh${hide.length && roleOf(s, hide[0]) === 'IO' ? ' on' : ''}" data-r="IO">Utan IO</button><button type="button" class="chip mh${hide.length && roleOf(s, hide[0]) === 'DO' ? ' on' : ''}" data-r="DO">Utan DO</button>` : '')
      + (cfg.attrs && s.attrs.length ? `<button type="button" class="chip ma${arrows ? ' on' : ''}">↷ Visa attributen</button>` : '');
    $q('.mfl').hidden = !frontEl.innerHTML;
    if (!tests.hidden) showTests();
  }
  function redrawArrows() {
    if (!arrows || !s) return;
    drawArrows(sentEl, s.attrs.map((a) => ({ from: a.ids.map((id) => sentEl.querySelector(`.w[data-id="${id}"]`)).filter(Boolean), to: sentEl.querySelector(`.w[data-id="${a.headId}"]`) })).filter((x) => x.from.length && x.to));
  }
  redraws.add(redrawArrows);
  function load(next) {
    s = next; order = straight(s); marks = new Map(); tense = false; hide = []; arrows = false;
    note.innerHTML = 'Välj en penna och markera satsdelarna. Tryck sedan <b>Kolla</b> – eller ta hjälp av <b>Frågetesten</b>.';
    tests.hidden = true; render();
  }
  function newSentence() { const list = cfg.pool.filter((x) => x !== s); load(pick(list)); }
  function showTests() {
    const rows = [];
    const roles = cfg.roles;
    if (roles.includes('P')) rows.push(['P', null, `<b>Predikat</b> – vad händer? Det är verbet. Byt tid i huvudet: vilket ord ändras?`]);
    for (const r of ['S', 'DO', 'IO', 'PF']) if (roles.includes(r) && hasRole(s, r) && !hide.some((k) => roleOf(s, k) === r)) rows.push([r, null, `<b>${cap(NAME[r])}</b> – ${q(question(s, r))}`]);
    if (roles.includes('A')) for (const p of s.ph) if (p.role === 'A' && !hide.includes(p.k)) rows.push(['A', p.k, p.sa ? `<b>Adverbial</b> – ${q(lowText(p.text))} säger något om hela satsen (satsadverbial)` : `<b>Adverbial</b> – ${q(question(s, 'A', p.k))}`]);
    tests.innerHTML = `<p class="tlabel">Frågetesten – tryck för att se svaret</p>` + rows.map(([r, k], i) => `<button type="button" class="test r-${r}" data-i="${i}">${rows[i][2]}<span class="ta"></span></button>`).join('');
    tests.querySelectorAll('.test').forEach((b) => { b.onclick = () => {
      const [r, k] = rows[+b.dataset.i];
      const ph = s.ph.filter((p) => (k !== null ? p.k === k : p.role === r && !p.sa));
      ph.forEach((p) => p.ids.forEach((id) => marks.set(id, r)));
      b.querySelector('.ta').textContent = ` → ${ph.map((p) => lowText(p.text)).join(' … ')}`;
      b.classList.add('shown');
      sentEl.querySelectorAll('.w').forEach((w) => tagWord(w, marks.get(+w.dataset.id)));
      G.tone(620, 0.06, 0.1);
    }; });
  }
  function check() {
    const lines = [], missing = [];
    for (const p of s.ph) {
      if (hide.includes(p.k)) continue;
      const truth = p.role, m = p.ids.map((id) => marks.get(id)), txt = q(lowText(p.text));
      const bad = m.find((x) => x && x !== truth);
      if (!cfg.roles.includes(truth)) { if (bad) lines.push(`✗ ${describe(s, p.k)}`); continue; }
      if (bad) lines.push(`✗ ${txt} är inte ${NAME[bad]}. ${describe(s, p.k)}`);
      else if (m.every((x) => x === truth)) lines.push(`✓ ${cap(NAME[truth])}: ${txt}`);
      else if (m.some((x) => x === truth)) lines.push(`… ${txt}: ta med alla ord som hör ihop.`);
      else missing.push(NAME[truth]);
    }
    if (missing.length) lines.push(`Kvar att hitta: ${uniq(missing).join(', ')}.`);
    const ok = lines.length && lines.every((l) => l.startsWith('✓'));
    note.innerHTML = (ok ? '<b>Allt stämmer! Prova en ny mening – eller flytta en del först.</b><br>' : '') + lines.join('<br>');
    ok ? G.right() : lines.some((l) => l.startsWith('✗')) ? G.wrong() : null;
  }
  // events
  $q('.pens').addEventListener('click', (e) => { const b = e.target.closest('.pen'); if (!b) return; pen = b.dataset.r;
    $q('.pens').querySelectorAll('.pen').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  sentEl.addEventListener('click', (e) => {
    const b = e.target.closest('button.w'); if (!b) return;
    if (pen === null) { note.textContent = 'Välj en penna först – till exempel P för predikat.'; return; }
    const id = +b.dataset.id;
    if (!pen || marks.get(id) === pen) marks.delete(id); else marks.set(id, pen);
    tagWord(b, marks.get(id)); G.tone(520, 0.05, 0.06);
  });
  $q('.mcheck').onclick = check;
  $q('.mtests').onclick = () => { tests.hidden = !tests.hidden; if (!tests.hidden) showTests(); };
  $q('.mnew').onclick = newSentence;
  frontEl.addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const f = fin(s);
    if (b.classList.contains('mf')) {
      const k = +b.dataset.k; order = fronted(s, k);
      if (k === 0) note.innerHTML = `Rak ordning: subjektet ${q(phraseText(s, 0))} först, det böjda verbet ${q(lowText(f.text))} på plats 2.`;
      else note.innerHTML = `${q(phraseText(s, k))} står nu på plats 1. Det böjda verbet ${q(lowText(tense && f.alt ? f.alt : f.text))} står <b>kvar på plats 2</b> – och subjektet ${q(phraseText(s, 0))} flyttar till efter verbet. Det är <b>V2-regeln</b>.${s.ph[k].bs ? ' Hela bisatsen räknas som en satsdel – den tar plats 1.' : ''}${roleOf(s, k) === 'DO' ? ' Det som står först är alltså inte alltid subjektet!' : ''}`;
      G.tone(440, 0.08, 0.12);
    } else if (b.classList.contains('mt')) {
      tense = !tense;
      note.innerHTML = `Du bytte tid: ${q(tense ? f.text : f.alt)} → ${q(tense ? f.alt : f.text)}. Ordet som ändras är verbet – <b>predikatet</b>.`;
    } else if (b.classList.contains('mh')) {
      const k = s.ph.find((p) => p.role === b.dataset.r).k;
      hide = hide[0] === k ? [] : [k];
      if (!hide.length) note.textContent = 'Hela meningen igen.';
      else if (b.dataset.r === 'IO') note.innerHTML = `${q(sentenceText(s, straight(s), { hide }))} – meningen håller utan indirekt objekt. Mottagaren går att ta bort.`;
      else note.innerHTML = `${q(sentenceText(s, straight(s), { hide }))} – det låter ofullständigt. Ett indirekt objekt behöver ett direkt objekt: man ger <i>någon något</i>.`;
      if (hide.length) order = straight(s);
    } else if (b.classList.contains('ma')) {
      arrows = !arrows;
      note.innerHTML = arrows ? s.attrs.map((a) => `${q(lw(a.text))} → ${q(lw(a.head))}: ${KIND[a.kind]}, ${a.fram ? 'framförställt' : 'efterställt'}`).join('<br>') + '<br>Attributen är delar av en satsdel – inga egna satsdelar.' : '';
    }
    render();
  });
  if (cfg.extra) el.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab'); if (!b) return; const t = b.dataset.t;
    el.querySelectorAll('.tab').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    $q('.mp-sent').hidden = t !== 'sent'; $q('.mp-extra').hidden = t !== 'extra';
    if (t === 'extra') extra.show(); else render();
  });
  return {
    free() {
      el.classList.remove('idle'); $q('.cheat').hidden = true; $q('.mp-sent').hidden = false; $q('.mp-extra').hidden = true;
      if (cfg.extra) { el.querySelector('.tabs').hidden = false; el.querySelectorAll('.tab').forEach((x, i) => x.setAttribute('aria-selected', String(i === 0))); }
      load(cfg.first ? cfg.pool.find(cfg.first) || pick(cfg.pool) : pick(cfg.pool));
    },
    idle() {
      el.classList.add('idle'); $q('.mp-sent').hidden = true; $q('.mp-extra').hidden = true; if (cfg.extra) el.querySelector('.tabs').hidden = true;
      const c = $q('.cheat'); c.hidden = false; c.innerHTML = `<p class="tlabel">Fusklapp</p>${cfg.cheat}`;
      sentEl.querySelector('svg.arrows')?.remove();
    },
    showExtra() { el.querySelector('.tab[data-t="extra"]')?.click(); },
    get s() { return s; },
  };
}

// ---------- extra: the agreement machine (predikatsfyllnad agrees with the subject) ----------
function KongMachine(host) {
  const SUBJ = KONG_SUBJ.filter(([w]) => ['Soppan', 'Vattnet', 'Bullarna', 'Huset', 'Proven', 'Jackan'].includes(w));
  let si = 0, ai = 0, vi = 0; const VERBS = ['är', 'var', 'blev', 'verkade'];
  const G_NAME = { en: 'ett en-ord i singular (en …)', ett: 'ett ett-ord i singular (ett …)', pl: 'plural – flera' };
  function draw() {
    const [subj, g, adjs] = SUBJ[si]; const a = adjs[ai % adjs.length]; const form = ADJ[a][g === 'en' ? 0 : g === 'ett' ? 1 : 2];
    host.innerHTML = `<p class="tlabel">Subjekt</p><div class="row kchips">${SUBJ.map(([w], i) => `<button type="button" class="chip${i === si ? ' on' : ''}" data-s="${i}">${w}</button>`).join('')}</div>
      <p class="tlabel">Verb och adjektiv</p><div class="row kchips">${VERBS.map((v, i) => `<button type="button" class="chip${i === vi ? ' on' : ''}" data-v="${i}">${v}</button>`).join('')}<span class="sep"></span>${adjs.map((x, i) => `<button type="button" class="chip${i === ai % adjs.length ? ' on' : ''}" data-a="${i}">${x}</button>`).join('')}</div>
      <div class="kong" aria-live="polite"><span class="kb r-S">${subj}<small>S</small></span><span class="kb r-P">${VERBS[vi]}<small>P</small></span><span class="kb r-PF">${form}<small>PF</small></span><span class="kdot">.</span></div>
      <p class="keq"><span class="r-S">${subj.toLowerCase()}</span> = <span class="r-PF">${form}</span></p>
      <div class="mnote"><b>${subj}</b> är ${G_NAME[g]}, så adjektivet blir <b>${form}</b>. Formerna: ${ADJ[a][0]} (en-ord) · ${ADJ[a][1]} (ett-ord) · ${ADJ[a][2]} (plural).<br>Predikatsfyllnaden säger något om subjektet – och böjs efter det.</div>`;
  }
  host.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.s) { si = +b.dataset.s; ai = 0; } else if (b.dataset.v) vi = +b.dataset.v; else if (b.dataset.a) ai = +b.dataset.a;
    G.tone(560, 0.06, 0.08); draw(); });
  return { show: draw };
}

// ---------- extra: build a noun phrase – the attributes and their head word ----------
function NPMachine(host) {
  let ni = 0, poss = -1, adj = true, post = false, first = false;
  function words() {
    const n = NPS[ni], out = [];
    if (poss >= 0) out.push({ w: n.poss[poss], k: poss === 0 ? 'poss' : 'gen' });
    else if (adj) out.push({ w: n.art, k: 'art' });
    if (adj) out.push({ w: n.adj, k: 'adj' });
    out.push({ w: poss >= 0 ? n.indef : adj ? n.def : n.def, k: 'head' });
    if (post) out.push({ w: n.post, k: 'prep' });
    return out;
  }
  function draw() {
    const n = NPS[ni], ws = words();
    const np = ws.map((x, i) => `<span class="npw k-${x.k}" data-i="${i}">${first || i ? x.w : cap(x.w)}</span>`).join(' ');
    const sent = first ? `<span class="npw">${n.front[0]}</span> <span class="npw verb">${n.front[1]}</span> <span class="np box r-S" data-tag="S">${np}</span>.`
      : `<span class="np box r-S" data-tag="S">${np}</span> <span class="npw verb">${n.rest.split(' ')[0]}</span> ${n.rest.split(' ').slice(1).join(' ')}.`;
    const labels = ws.filter((x) => !['head', 'art'].includes(x.k)).map((x) => `${q(x.w)} – ${KIND[x.k]}, ${x.k === 'prep' ? 'efterställt' : 'framförställt'}`);
    host.innerHTML = `<p class="tlabel">Substantiv</p><div class="row kchips">${NPS.map((x, i) => `<button type="button" class="chip${i === ni ? ' on' : ''}" data-n="${i}">${x.indef}</button>`).join('')}</div>
      <p class="tlabel">Lägg till attribut</p><div class="row kchips">${n.poss.map((p, i) => `<button type="button" class="chip${poss === i ? ' on' : ''}" data-p="${i}">${p}</button>`).join('')}<button type="button" class="chip${adj ? ' on' : ''}" data-a>${n.adj}</button><button type="button" class="chip${post ? ' on' : ''}" data-post>${n.post}</button></div>
      <div class="npsent" aria-live="polite">${sent}</div>
      <div class="row"><button type="button" class="chip${first ? ' on' : ''}" data-f>${q(n.front[0])} först</button></div>
      <div class="mnote">${labels.length ? labels.join('<br>') + '<br>' : 'Inga attribut – bara huvudordet. '}Huvudordet är <b>${n.indef}</b>. ${ws.some((x) => x.k === 'art') ? `${q(n.art)} är en artikel – den räknas inte som attribut här. ` : ''}Hela frasen är <b>subjektet</b> – en satsdel, hur lång den än blir. ${first ? 'Den flyttar som en enhet: verbet står kvar på plats 2.' : ''}</div>`;
    requestAnimationFrame(arrowsNow);
  }
  function arrowsNow() {
    const box = host.querySelector('.npsent'); if (!box) return;
    const head = box.querySelector('.k-head');
    drawArrows(box, [...box.querySelectorAll('.k-poss,.k-gen,.k-adj,.k-prep')].map((e) => ({ from: [e], to: head })));
  }
  redraws.add(arrowsNow);
  host.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.n) { ni = +b.dataset.n; poss = -1; adj = true; post = false; } else if (b.dataset.p !== undefined) poss = poss === +b.dataset.p ? -1 : +b.dataset.p;
    else if (b.hasAttribute('data-a')) adj = !adj; else if (b.hasAttribute('data-post')) post = !post; else if (b.hasAttribute('data-f')) first = !first;
    G.tone(560, 0.06, 0.08); draw(); });
  return { show: draw };
}

// ---------- extra: huvudsats and bisats – move the bisats, put in "inte" ----------
function BisMachine(host) {
  let bi = 0, bsFirst = false, negH = false, negB = false, alone = false;
  function draw() {
    const { hs, bs, kind, q: bq } = BIS_BASE[bi];
    const W = (t, c) => (t ? `<span class="bw ${c || ''}">${t}</span>` : '');
    const bsHTML = `<span class="clause bs${bsFirst ? ' pos1' : ''}">${W(bsFirst ? cap(bs[0]) : bs[0], 'inl')} ${W(bs[1])} ${negB ? W('inte', 'neg') : ''} ${W(bs[2], 'fv')} ${W(bs[3])}</span>`;
    const hsHTML = bsFirst
      ? `<span class="clause hs">${W(hs[1], 'fv pos2')} ${W(hs[0])} ${negH ? W('inte', 'neg') : ''} ${W(hs[2])}</span>`
      : `<span class="clause hs">${W(cap(hs[0]))} ${W(hs[1], 'fv pos2')} ${negH ? W('inte', 'neg') : ''} ${W(hs[2])}</span>`;
    const hsAlone = `${cap(hs[0])} ${hs[1]}${hs[2] ? ' ' + hs[2] : ''}.`, bsAlone = `${cap(bs[0])} ${bs[1]} ${bs[2]}${bs[3] ? ' ' + bs[3] : ''}.`;
    host.innerHTML = `<p class="tlabel">Välj mening</p><div class="row kchips">${BIS_BASE.map((x, i) => `<button type="button" class="chip${i === bi ? ' on' : ''}" data-b="${i}">${cap(x.hs.join(' ').trim())} …</button>`).join('')}</div>
      <div class="bissent" aria-live="polite">${bsFirst ? bsHTML + ' ' + hsHTML : hsHTML + ' ' + bsHTML}<span class="kdot">.</span></div>
      <p class="legend"><span class="clause hs">huvudsats</span> <span class="clause bs">bisats</span> <span class="bw inl">inleder bisatsen</span> <span class="bw fv">böjt verb</span></p>
      <div class="row kchips"><button type="button" class="chip${bsFirst ? ' on' : ''}" data-x="first">Bisatsen först</button><button type="button" class="chip${negH ? ' on' : ''}" data-x="h">+ inte i huvudsatsen</button><button type="button" class="chip${negB ? ' on' : ''}" data-x="b">+ inte i bisatsen</button><button type="button" class="chip${alone ? ' on' : ''}" data-x="alone">Kan de stå ensamma?</button></div>
      <div class="mnote">${alone ? `${q(hsAlone)} ✓ – huvudsatsen kan stå ensam.<br>${q(bsAlone)} ✗ – bisatsen känns ofullständig. Den behöver en huvudsats.<br>` : ''}
        ${negB ? `<b>Inte-testet:</b> i bisatsen står ${q('inte')} <b>före</b> det böjda verbet: ”${bs[1]} inte ${bs[2]}”. ` : ''}${negH ? `I huvudsatsen står ${q('inte')} <b>efter</b> det böjda verbet: ”${hs[1]}${bsFirst ? ' ' + hs[0] : ''} inte”. ` : ''}
        ${bsFirst ? `Bisatsen står på plats 1 – hela bisatsen är <b>en satsdel</b> (ett adverbial). Därför kommer verbet ${q(hs[1])} på plats 2 och subjektet ${q(hs[0])} efter.` : `Bisatsen ${q(bs.filter(Boolean).join(' '))} är ett adverbial i huvudsatsen – den svarar på ${q(bq)} (${kind}).`}</div>`;
  }
  host.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.b) { bi = +b.dataset.b; } else if (b.dataset.x === 'first') bsFirst = !bsFirst; else if (b.dataset.x === 'h') negH = !negH; else if (b.dataset.x === 'b') negB = !negB; else if (b.dataset.x === 'alone') alone = !alone;
    G.tone(560, 0.06, 0.08); draw(); });
  return { show: draw };
}
