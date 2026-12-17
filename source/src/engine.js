/* Deck engine: language, scaling, navigation, click steps, keyboard and the control bar. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement, I18N = window.I18N, KEY = 'swarm-deck-lang';
  function $(id) { return doc.getElementById(id); }

  var deck = $('deck');
  var slides = Array.prototype.slice.call(deck.querySelectorAll('.slide'));
  var N = slides.length;
  var step = slides.map(function () { return 0; });
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var subs = { lang: [], slide: [], scale: [] };
  var Deck = window.Deck = { lang: 'en', cur: -1, scale: 0, reduce: !!(mq && mq.matches), count: N };

  function emit(type) { subs[type].forEach(function (fn) { fn(); }); }
  Deck.on = function (type, fn) { subs[type].push(fn); };
  Deck.T = function (key) {
    var d = I18N[Deck.lang];
    return d && key in d ? d[key] : I18N.en[key];
  };

  /* ---------- language ---------- */

  function setLang(l) {
    if (!I18N[l]) l = 'en';
    Deck.lang = l;
    var dir = l === 'ar' ? 'rtl' : 'ltr', els, i, v;
    root.lang = l; root.dir = dir;
    els = doc.querySelectorAll('[data-t]');
    for (i = 0; i < els.length; i++) els[i].innerHTML = Deck.T(els[i].getAttribute('data-t'));
    els = doc.querySelectorAll('.num');                 // a big number with an Arabic word reads right to left
    for (i = 0; i < els.length; i++) els[i].style.direction = /[؀-ۿ]/.test(els[i].textContent) ? 'rtl' : 'ltr';
    els = doc.querySelectorAll('[data-t-label]');
    for (i = 0; i < els.length; i++) {
      v = Deck.T(els[i].getAttribute('data-t-label'));
      els[i].setAttribute('aria-label', v);
      if (els[i].tagName === 'BUTTON') els[i].title = v;
    }
    for (i = 0; i < N; i++) slides[i].firstElementChild.dir = dir;   // the deck scrolls left to right in both languages
    labelPips();
    try { localStorage.setItem(KEY, l); } catch (e) { /* storage can be blocked */ }
    emit('lang');
  }
  Deck.setLang = setLang;

  /* ---------- scaling: the 1920x1080 stage fits the window ---------- */

  function fit() {
    var w = deck.clientWidth, h = deck.clientHeight;
    if (!w || !h) return;
    var s = Math.min(w / 1920, h / 1080);
    if (Math.abs(s - Deck.scale) > 0.0004) {
      Deck.scale = s;
      root.style.setProperty('--s', s.toFixed(4));
      emit('scale');
    }
    if (Deck.cur >= 0) deck.scrollLeft = Deck.cur * w;
  }

  /* ---------- slides and click steps ---------- */

  var count = $('count'), bPrev = $('bPrev'), bNext = $('bNext'), pipBox = $('pips'), pips = [];
  var lock = 0, settleTimer = 0;

  function stepsOf(i) { return +slides[i].getAttribute('data-steps') || 0; }

  // Every step can always be read. A step only gets a mark when the speaker reaches it.
  function paintSteps(i) {
    var els = slides[i].querySelectorAll('[data-step]'), k, q;
    for (k = 0; k < els.length; k++) {
      q = +els[k].getAttribute('data-step');
      els[k].classList.toggle('is-on', q <= step[i]);
      els[k].classList.toggle('is-now', q === step[i]);
    }
  }

  function paintBar() {
    var i = Deck.cur, k;
    count.textContent = (i + 1) + ' / ' + N;
    for (k = 0; k < N; k++) pips[k].setAttribute('aria-current', k === i ? 'true' : 'false');
    bPrev.disabled = i === 0 && step[0] === 0;
    bNext.disabled = i === N - 1 && step[i] >= stepsOf(i);
  }

  function setCur(i) {
    if (i === Deck.cur) return;
    Deck.cur = i;
    for (var k = 0; k < N; k++) {
      slides[k].classList.toggle('is-cur', k === i);
      if (k === i) slides[k].removeAttribute('inert'); else slides[k].setAttribute('inert', '');
    }
    paintBar();
    emit('slide');
  }

  function go(i) {
    i = Math.max(0, Math.min(N - 1, i));
    var far = Math.abs(i - Deck.cur) > 1, left = i * deck.clientWidth;
    setCur(i);
    lock = Date.now() + 700;
    if (far || Deck.reduce || !deck.scrollTo) deck.scrollLeft = left;
    else deck.scrollTo({ left: left, behavior: 'smooth' });
  }

  /* When the deck is open in more than one browser, every move goes through the server first (see sync.js),
     so that all the screens move together. Without the server, a move happens at once. */
  function live() { return !!(Deck.net && Deck.net.live()); }
  function applyNav(st, instant) {
    var k;
    for (k = 0; k < N; k++) { step[k] = Math.max(0, Math.min(stepsOf(k), st.step[k] | 0)); paintSteps(k); }
    if (st.cur === Deck.cur) { paintBar(); return; }
    if (instant) { setCur(st.cur); deck.scrollLeft = st.cur * deck.clientWidth; lock = Date.now() + 700; }
    else go(st.cur);
  }
  function propose(i, st) {
    i = Math.max(0, Math.min(N - 1, i));
    if (live()) Deck.net.nav({ cur: i, step: st }); else applyNav({ cur: i, step: st });
  }

  function next() {
    var i = Deck.cur, st = step.slice();
    if (st[i] < stepsOf(i)) { st[i]++; propose(i, st); return; }
    if (i < N - 1) propose(i + 1, st);
  }

  function prev() {
    var i = Deck.cur, st = step.slice();
    if (st[i] > 0) { st[i]--; propose(i, st); return; }
    if (i > 0) propose(i - 1, st);
  }

  function restart() { propose(0, step.map(function () { return 0; })); }
  function jump(i) { propose(i, step.slice()); }

  // A swipe or a touchpad moves the deck without a button. Find the slide when the movement ends.
  function settle() {
    var w = deck.clientWidth;
    if (!w) return;
    var i = Math.max(0, Math.min(N - 1, Math.round(deck.scrollLeft / w)));
    if (i === Deck.cur) return;
    if (Date.now() < lock) { settleTimer = setTimeout(settle, 150); return; }
    if (live()) propose(i, step.slice()); else setCur(i);
  }
  deck.addEventListener('scroll', function () {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 120);
  }, { passive: true });

  Deck.go = jump; Deck.next = next; Deck.prev = prev; Deck.applyNav = applyNav;

  /* ---------- control bar ---------- */

  slides.forEach(function (s, k) {
    var b = doc.createElement('button');
    b.type = 'button'; b.className = 'pip';
    b.addEventListener('click', function () { jump(k); });
    pipBox.appendChild(b); pips.push(b);
  });
  function labelPips() {
    pips.forEach(function (b, k) {
      var v = Deck.T('ui.slide') + ' ' + (k + 1);
      b.setAttribute('aria-label', v); b.title = v;
    });
  }

  bPrev.addEventListener('click', prev);
  bNext.addEventListener('click', next);

  var bTimer = $('bTimer'), tMs = 0, tOn = false, tLast = 0;
  function paintTimer() {
    var s = Math.floor(tMs / 1000), m = Math.floor(s / 60), txt;
    s -= m * 60;
    txt = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    if (bTimer.textContent !== txt) bTimer.textContent = txt;
    bTimer.classList.toggle('on', tOn);
    bTimer.classList.toggle('over', tMs >= 15 * 60000);       // the talk is planned for 15 minutes
    bTimer.setAttribute('aria-pressed', tOn ? 'true' : 'false');
  }
  function timerMs() { return tOn ? tMs + (Date.now() - tLast) : tMs; }
  function applyTimer(st, at) { tMs = st.ms; tOn = !!st.on; tLast = at || Date.now(); paintTimer(); }
  function proposeTimer(on, ms) { if (live()) Deck.net.timer({ on: on, ms: ms }); else applyTimer({ on: on, ms: ms }); }
  function toggleTimer() { proposeTimer(!tOn, timerMs()); }
  Deck.applyTimer = applyTimer;
  setInterval(function () {
    if (!tOn) return;
    var now = Date.now();
    tMs += now - tLast; tLast = now; paintTimer();
  }, 250);
  bTimer.addEventListener('click', toggleTimer);
  $('bReset').addEventListener('click', function () { proposeTimer(tOn, 0); });

  function toggleLang() { setLang(Deck.lang === 'ar' ? 'en' : 'ar'); }
  $('bLang').addEventListener('click', toggleLang);

  var bFull = $('bFull'), canFull = !!(doc.fullscreenEnabled && root.requestFullscreen);
  function toggleFull() {
    if (!canFull) return;
    try {
      if (doc.fullscreenElement) doc.exitFullscreen();
      else {
        var p = root.requestFullscreen();
        if (p && p.catch) p.catch(function () { /* the frame may refuse full screen */ });
      }
    } catch (e) { /* the frame may refuse full screen */ }
  }
  if (canFull) bFull.addEventListener('click', toggleFull); else bFull.hidden = true;

  var bHelp = $('bHelp'), help = $('help');
  function setHelp(open) { help.hidden = !open; bHelp.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  bHelp.addEventListener('click', function (e) { e.stopPropagation(); setHelp(help.hidden); });
  doc.addEventListener('click', function (e) { if (!help.hidden && !help.contains(e.target)) setHelp(false); });

  // After a mouse click the button gives the focus back, so Space and the arrow keys move the slides again.
  doc.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (b && e.detail > 0) b.blur();
  }, true);
  doc.addEventListener('pointerup', function (e) {
    if (e.target && e.target.type === 'range') e.target.blur();
  }, true);

  /* ---------- keyboard ---------- */

  doc.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target, tag = t && t.tagName, k = e.key;
    var inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    var onButton = tag === 'BUTTON' || tag === 'A';
    if (k === 'PageDown') { e.preventDefault(); next(); }
    else if (k === 'PageUp') { e.preventDefault(); prev(); }
    else if (k === 'ArrowRight' || k === 'ArrowDown') { if (inField) return; e.preventDefault(); next(); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp') { if (inField) return; e.preventDefault(); prev(); }
    else if (k === ' ' || k === 'Spacebar') { if (inField || onButton) return; e.preventDefault(); if (e.shiftKey) prev(); else next(); }
    else if (k === 'Home') { if (inField) return; e.preventDefault(); restart(); }
    else if (k === 'End') { if (inField) return; e.preventDefault(); jump(N - 1); }
    else if (k === 'Escape') setHelp(false);
    else if (e.code === 'KeyL') toggleLang();
    else if (e.code === 'KeyF') toggleFull();
    else if (e.code === 'KeyT') toggleTimer();
  });

  /* ---------- start ---------- */

  var first = 'en';
  try { first = localStorage.getItem(KEY) || 'en'; } catch (e) { /* storage can be blocked */ }
  var hash = (location.hash || '').slice(1);
  if (hash === 'ar' || hash === 'en') first = hash;
  setLang(first);
  setCur(0);
  deck.scrollLeft = 0;
  paintTimer();
  fit();
  window.addEventListener('resize', fit);
  if (window.ResizeObserver) new ResizeObserver(function () { fit(); }).observe(deck);
})();
