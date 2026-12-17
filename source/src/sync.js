/* Keeps every open copy of the deck in step: the same slide, the same click step, the same timer,
   and the same picture in every demo, frame for frame.

   How it works (only when the deck is opened from serve.mjs; a plain file works alone, as before):
   - Whatever the speaker does is not done at once. It is sent to the server as an event.
   - The server puts a time on it (a moment a little later) and sends it to every browser, this one too.
   - Every browser measures the difference between its clock and the server clock.
   - Every demo is a simulation that always gives the same result for the same settings (seeded, no Math.random).
     So its picture depends on only two things: the events, and how many steps have passed on the shared clock.
     Every browser counts the same steps and applies each event between the same two steps.
   - A browser that opens late, or hears an event too late, builds the whole session again from the list of events. */
(function () {
  'use strict';
  var Deck = window.Deck;
  if (!Deck || !/^https?:$/.test(location.protocol) || !window.EventSource || !window.fetch) return;

  var net = Deck.net = {};
  var on = false;            // connected, and the session is built
  var offset = 0;            // server clock minus this computer's clock, in ms
  var log = [], next = 0;    // all events of the session, and the index of the next one to apply
  var cur = 0;               // the slide that the shared timeline shows (a number from 0)
  var tl = {};               // for each demo with an id: S = ms that it has run, runStart = when it started to run now, steps
  var Tw = 0;                // the server time up to which the demos have been moved
  var built = false, catching = false;

  function local() { return Date.now(); }
  function now() { return local() + offset; }
  net.live = function () { return on; };
  net.localAt = function (t) { return t - offset; };

  /* ---------- the clock ---------- */

  function ping(cb) {
    var t1 = local();
    fetch('/sync/time', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      var t2 = local();
      cb(j.t + (t2 - t1) / 2 - t2, t2 - t1);           // the server read its clock about half way between our two readings
    }).catch(function () { cb(null, 0); });
  }
  function calibrate(done) {                           // eight pings; the fastest one is the most exact
    var best = null, n = 0;
    (function one() {
      ping(function (o, rtt) {
        if (o !== null && (!best || rtt < best.rtt)) best = { o: o, rtt: rtt };
        if (++n < 8) setTimeout(one, 40);
        else { if (best) offset = best.o; if (done) done(!!best); }
      });
    })();
  }

  /* ---------- the shared timeline of the demos ---------- */

  function each(fn) { Deck.demos.forEach(function (d) { if (d.o.id) fn(d, tl[d.o.id]); }); }
  function running(d) { return d.on && cur + 1 === d.o.slide; }
  function ms(t, T) { return t.S + (t.runStart === null ? 0 : T - t.runStart); }
  function target(d, t, T) { return Math.floor(ms(t, T) * d.o.sps / 1000 + 1e-9); }
  function refresh(d, t, T) {                          // a demo runs only when its slide is shown and it is not paused
    var r = running(d);
    if (r && t.runStart === null) t.runStart = T;
    else if (!r && t.runStart !== null) { t.S += T - t.runStart; t.runStart = null; }
  }

  // Move every demo to the step that belongs to the server time T. False when the step budget ended first.
  function advance(T, budget) {
    var ok = true;
    each(function (d, t) {
      var k = target(d, t, T);
      while (t.steps < k) {
        if (budget.n-- <= 0) { ok = false; return; }
        d.o.step(); t.steps++; d.dirty = true;
      }
    });
    return ok;
  }

  function apply(e, instant) {
    var d, t;
    if (e.type === 'nav') {
      cur = e.cur;
      each(function (dd, tt) { refresh(dd, tt, e.t); });
      Deck.applyNav({ cur: e.cur, step: e.step }, instant);
    } else if (e.type === 'play') {
      d = Deck.byId[e.demo]; t = tl[e.demo];
      if (!d) return;
      d.on = !!e.on; d.label(); refresh(d, t, e.t);
    } else if (e.type === 'act') {
      d = Deck.byId[e.demo]; t = tl[e.demo];
      if (!d) return;
      if (d.act(e.name, e.v)) { t.S = 0; t.steps = 0; t.runStart = null; }   // the simulation starts again
      refresh(d, t, e.t);
      d.touch();
    } else if (e.type === 'timer') {
      Deck.applyTimer({ on: e.on, ms: e.ms }, net.localAt(e.t));
    }
    each(function (dd) { dd.dirty = true; });
  }

  // Called by the demo loop once per frame.
  net.tick = function () {
    if (!built) return;
    var T = now(), budget = { n: 4000 }, e;
    while (next < log.length && log[next].t <= T) {
      e = log[next];
      if (!advance(e.t, budget)) return;               // out of budget: go on in the next frame
      apply(e, catching && e.t < T - 1500);
      next++;
    }
    if (!advance(T, budget)) return;
    Tw = T; catching = false;
    each(function (d, t) {                             // the part of the next step that has already passed
      var x = ms(t, T) * d.o.sps / 1000;
      d.acc = x - Math.floor(x + 1e-9);
      if (running(d)) d.dirty = true;
    });
  };

  // Build the whole session again from the list of events.
  function rebuild() {
    cur = 0; next = 0; Tw = 0; built = false; catching = true;
    each(function (d) { d.reset(); });
    tl = {};
    each(function (d) { tl[d.o.id] = { S: 0, runStart: null, steps: 0 }; });
    var zero = []; for (var i = 0; i < Deck.count; i++) zero.push(0);
    Deck.applyNav({ cur: 0, step: zero }, true);
    Deck.applyTimer({ on: false, ms: 0 }, local());
    built = true;
  }

  /* ---------- the server ---------- */

  function send(e, fallback) {
    fetch('/sync/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(e) })
      .then(function (r) { if (!r.ok) throw new Error('send'); })
      .catch(function () { on = false; if (fallback) fallback(); });   // the server is gone: work alone
  }
  net.nav = function (st) { send({ type: 'nav', cur: st.cur, step: st.step }, function () { Deck.applyNav(st); }); };
  net.timer = function (st) { send({ type: 'timer', on: st.on, ms: st.ms }, function () { Deck.applyTimer(st); }); };
  net.play = function (id, v) { send({ type: 'play', demo: id, on: v }, function () { var d = Deck.byId[id]; d.on = v; d.label(); d.dirty = true; }); };
  net.act = function (id, name, v) { send({ type: 'act', demo: id, name: name, v: v === undefined ? null : v }, function () { Deck.byId[id].act(name, v); }); };

  function hash(str) { var h = 5381, i; for (i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(16); }
  net.debug = function () {                            // to compare two browsers: the same numbers mean the same picture
    var o = { slide: cur + 1, events: log.length, now: Math.round(now()) };
    each(function (d, t) {
      var str; try { str = JSON.stringify(d.o.state ? d.o.state() : null); } catch (x) { str = '?'; }
      o[d.o.id] = { steps: t.steps, on: d.on, hash: hash(str) };
    });
    return o;
  };

  function open() {
    var es = new EventSource('/sync/stream');
    es.onmessage = function (ev) {
      var m;
      try { m = JSON.parse(ev.data); } catch (x) { return; }
      if (m.type === 'hello') {
        log = m.log; rebuild(); on = true;
      } else if (m.type === 'event') {
        log.push(m.e);
        if (m.e.t <= Tw) rebuild();                    // it came too late for the steps that were already done
      }
    };
    es.onerror = function () { on = false; };          // until the connection is back, every browser works alone
  }

  calibrate(function (ok) {
    if (!ok) return;                                   // no server of ours here
    open();
    setInterval(function () { calibrate(); }, 30000);
  });
})();
