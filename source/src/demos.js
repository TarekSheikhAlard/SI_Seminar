/* Live demos. Each one draws a simulation from sims.js on the canvas of its slide.
   Only the demo of the current slide runs. Text inside a canvas is numbers only,
   so the pictures work in English and in Arabic. */
(function () {
  'use strict';
  var Deck = window.Deck, SIM = window.SIM, T = Deck.T, doc = document, TAU = Math.PI * 2;
  var C = { blue: '#85d5ff', sky: '#0babff', slate: '#8071ec', lav: '#c0b8f6', pink: '#edb8ff', hot: '#ff6b9d', white: '#ffffff', ink: '#0f0823', bg: '#160d33' };
  var demos = [];

  function $(id) { return doc.getElementById(id); }
  function put(el, v) { if (el.textContent !== v) el.textContent = v; }
  function unitDir(el) { el.style.direction = Deck.lang === 'ar' ? 'rtl' : 'ltr'; }   // a number with an Arabic unit reads right to left

  var byId = {};
  function setPressed(id, v) { $(id).setAttribute('aria-pressed', v ? 'true' : 'false'); }
  function live() { return !!(Deck.net && Deck.net.live()); }
  // A control was used. In a synced session the server hears it first, so that every screen does the same at the same moment.
  function route(id, name, v) { if (live()) Deck.net.act(id, name, v); else byId[id].act(name, v); }
  function bindTog(btn, id, name) {
    $(btn).addEventListener('click', function () { route(id, name, $(btn).getAttribute('aria-pressed') !== 'true'); });
  }
  function bindBtn(btn, id, name) { $(btn).addEventListener('click', function () { route(id, name); }); }

  function mix(a, b, t) {
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }

  function dart(ctx, x, y, a, len, wid) {
    var hx = Math.cos(a) * len, hy = Math.sin(a) * len, px = -Math.sin(a) * wid / 2, py = Math.cos(a) * wid / 2;
    ctx.beginPath();
    ctx.moveTo(x + hx * 0.6, y + hy * 0.6);
    ctx.lineTo(x - hx * 0.4 + px, y - hy * 0.4 + py);
    ctx.lineTo(x - hx * 0.18, y - hy * 0.18);
    ctx.lineTo(x - hx * 0.4 - px, y - hy * 0.4 - py);
    ctx.closePath();
    ctx.fill();
  }

  function box(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* One demo = one canvas, one simulation and one Play / Pause button.
     o: slide, canvas, play, w, h, sps (simulation steps per second), step(), draw(ctx, f), text()
     A demo that has an id can be kept in step in many browsers (sync.js). Then it also has:
       reset()    build the simulation again, as it is at the start, with the controls in their first position
       actions    what each control does: name -> function (value); returns true when the simulation starts again
       state()    the simulation state (only used to compare two browsers) */
  function make(o) {
    var cv = $(o.canvas), ctx = cv.getContext('2d'), btn = o.play ? $(o.play) : null;
    var d = { o: o, on: !Deck.reduce, acc: 0, k: 0, dirty: true };
    d.fit = function () {                       // sharp pixels at every window size
      var k = (window.devicePixelRatio || 1) * Deck.scale;
      k = Math.ceil(Math.max(0.5, Math.min(o.maxK || 3, k)) * 4) / 4;
      if (k !== d.k) { d.k = k; cv.width = Math.round(o.w * k); cv.height = Math.round(o.h * k); }
      d.dirty = true;
    };
    d.paint = function () {
      ctx.setTransform(d.k, 0, 0, d.k, 0, 0);
      ctx.clearRect(0, 0, o.w, o.h);
      o.draw(ctx, d.acc);                       // d.acc = the part of the next step that has already passed
      d.dirty = false;
    };
    d.label = function () {
      if (btn) put(btn.firstElementChild, d.on ? T('ui.pause') : T('ui.play'));
      if (o.text) o.text();
    };
    d.touch = function () { d.dirty = true; if (o.text) o.text(); };
    // start a paused demo (it starts paused when the computer asks for less motion)
    d.play = function () { if (!d.on) { d.on = true; d.label(); d.dirty = true; } };
    d.act = function (name, v) { return o.actions && o.actions[name] ? !!o.actions[name](v) : false; };
    d.reset = function () { d.on = true; d.acc = 0; if (o.reset) o.reset(); d.label(); d.dirty = true; };
    if (btn) btn.addEventListener('click', function () {
      if (o.id && live()) Deck.net.play(o.id, !d.on);
      else { d.on = !d.on; d.label(); d.dirty = true; }
    });
    if (o.id) byId[o.id] = d;
    d.fit(); d.label(); d.paint();
    demos.push(d);
    return d;
  }

  /* ---------- slide 1: a flock behind the title ---------- */
  (function () {
    var W = 1280, H = 720, K = 1.5, s = SIM.flockInit({ seed: 21, n: 120, w: W, h: H }), i;
    for (i = 0; i < 260; i++) SIM.flockStep(s);
    make({ slide: 1, canvas: 'cv-title', w: 1920, h: 1080, maxK: 1, sps: 36,
      step: function () { SIM.flockStep(s); },
      draw: function (ctx, f) {
        var b = s.b, n = b.length, x = [], y = [], i, j, dx, dy;
        for (i = 0; i < n; i++) { x.push((b[i].x + b[i].vx * f) * K); y.push((b[i].y + b[i].vy * f) * K); }
        ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(192,184,246,.3)';
        ctx.beginPath();
        for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
          dx = x[j] - x[i]; dy = y[j] - y[i];
          if (dx * dx + dy * dy < 12100) { ctx.moveTo(x[i], y[i]); ctx.lineTo(x[j], y[j]); }
        }
        ctx.stroke();
        for (i = 0; i < n; i++) {
          ctx.fillStyle = i % 3 === 0 ? C.pink : (i % 3 === 1 ? C.blue : C.lav);
          dart(ctx, x[i], y[i], b[i].a, 24, 14);
        }
      } });
  })();

  /* ---------- slide 2: three rules make a flock ---------- */
  (function () {
    var W = 856, H = 400, TR = 14, s, ord, tr, el = $('f-order');
    function build() {
      s = SIM.flockInit({ seed: 7, n: 70, w: W, h: H });
      ord = SIM.flockOrder(s);
      tr = s.b.map(function (p) { return [p.x, p.y]; });
    }
    build();
    var BTN = { coh: 'f-coh', sep: 'f-sep', ali: 'f-ali' };
    function rule(k) { return function (v) { s.rules[k] = v; setPressed(BTN[k], v); return false; }; }
    make({ slide: 2, canvas: 'cv-flock', id: 'flock', play: 'f-play', w: W, h: H, sps: 60,
      reset: function () { build(); setPressed('f-coh', true); setPressed('f-sep', true); setPressed('f-ali', true); },
      actions: { coh: rule('coh'), sep: rule('sep'), ali: rule('ali') },
      state: function () { return s; },
      step: function () {
        SIM.flockStep(s);
        for (var i = 0; i < s.b.length; i++) {
          tr[i].push(s.b[i].x, s.b[i].y);
          if (tr[i].length > TR * 2) tr[i].splice(0, 2);
        }
        ord += (SIM.flockOrder(s) - ord) * 0.08;
      },
      draw: function (ctx, f) {
        var b = s.b, n = b.length, a, i, t, q, x0, y0, x1, y1;
        ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (a = 0; a < TR - 1; a++) {            // tails: the newest part is the brightest
          ctx.beginPath();
          for (i = 0; i < n; i++) {
            t = tr[i]; q = t.length / 2 - 2 - a;
            if (q < 0) continue;
            x0 = t[q * 2]; y0 = t[q * 2 + 1]; x1 = t[q * 2 + 2]; y1 = t[q * 2 + 3];
            if (Math.abs(x1 - x0) > 40 || Math.abs(y1 - y0) > 40) continue;   // the bird left on one side and came back on the other
            ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          }
          ctx.strokeStyle = 'rgba(133,213,255,' + (0.4 * (1 - a / (TR - 1))).toFixed(3) + ')';
          ctx.stroke();
        }
        ctx.fillStyle = C.blue;
        for (i = 0; i < n; i++) dart(ctx, b[i].x + b[i].vx * f, b[i].y + b[i].vy * f, b[i].a, 17, 10);
      },
      text: function () { put(el, Math.round(ord * 100) + '%'); } });
    bindTog('f-coh', 'flock', 'coh');
    bindTog('f-sep', 'flock', 'sep');
    bindTog('f-ali', 'flock', 'ali');
  })();

  /* ---------- slide 3: one agent sees only its neighbours ---------- */
  (function () {
    var W = SIM.VIEW.w, H = SIM.VIEW.h, R = SIM.FLOCK.R, s = SIM.viewInit();   // the settings that test_sims.mjs checks
    make({ slide: 3, canvas: 'cv-view', id: 'view', play: 'v-play', w: W, h: H, sps: 40,
      reset: function () { s = SIM.viewInit(); },
      state: function () { return s; },
      step: function () { SIM.flockStep(s); },
      draw: function (ctx, f) {
        var b = s.b, n = b.length, me = b[0], mx = me.x + me.vx * f, my = me.y + me.vy * f;
        var nb = [], near = [], k, p, dx, dy, ox, oy, x, y;
        for (k = 1; k < n; k++) {
          p = b[k]; dx = p.x + p.vx * f - mx; dy = p.y + p.vy * f - my;
          if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W;
          if (dy > H / 2) dy -= H; else if (dy < -H / 2) dy += H;
          near[k] = dx * dx + dy * dy < R * R;
          if (near[k]) nb.push(dx, dy, p.a);
        }
        ctx.fillStyle = 'rgba(192,184,246,.4)';
        for (k = 1; k < n; k++) if (!near[k]) { p = b[k]; dart(ctx, p.x + p.vx * f, p.y + p.vy * f, p.a, 16, 10); }
        // The world has no edges: an agent that leaves on one side comes back on the other. So the circle can show twice.
        for (ox = -W; ox <= W; ox += W) for (oy = -H; oy <= H; oy += H) {
          x = mx + ox; y = my + oy;
          if (x < -R - 20 || x > W + R + 20 || y < -R - 20 || y > H + R + 20) continue;
          ctx.beginPath(); ctx.arc(x, y, R, 0, TAU);
          ctx.fillStyle = 'rgba(237,184,255,.1)'; ctx.fill();
          ctx.setLineDash([7, 7]); ctx.strokeStyle = 'rgba(237,184,255,.85)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath();
          for (k = 0; k < nb.length; k += 3) { ctx.moveTo(x, y); ctx.lineTo(x + nb[k], y + nb[k + 1]); }
          ctx.strokeStyle = 'rgba(133,213,255,.75)'; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = C.blue;
          for (k = 0; k < nb.length; k += 3) dart(ctx, x + nb[k], y + nb[k + 1], nb[k + 2], 16, 10);
          ctx.fillStyle = C.pink; dart(ctx, x, y, me.a, 24, 14);
        }
      } });
  })();

  /* ---------- slide 6: speed-limit signs as agents ---------- */
  (function () {
    // A part of a US-style highway, seen from above, with curves. Our cars drive left to right in the lower
    // carriageway. The signs stand on the right side of our carriageway, as on a real road.
    var P = SIM.ROAD, V = SIM.ROAD_VIEW, W = 856, H = 400, OPP = -56, SIGN = 70;
    var SLOW = [128, 113, 236], FAST = [184, 236, 255], ASPH = '#2a1f5c', EDGE = 'rgba(192,184,246,.22)';
    var YEL = 'rgba(255,214,102,.75)', WHT = 'rgba(255,255,255,.6)', DIM = 'rgba(192,184,246,.4)';
    var s, i, spd, base = 0;
    function build() {
      s = SIM.roadInit({ seed: 1, agents: false, n: 28 }); base = 0;
      for (i = 0; i < 2500; i++) SIM.roadStep(s);          // start with the traffic jam that the slow zone makes
      s.crash = true; s.nextBlind = s.tick + 80;           // from now on a driver now and then does not watch the road
      spd = SIM.roadMeanSpeed(s);
    }
    build();
    var elHard = $('r-hard'), elSpeed = $('r-speed'), elCrash = $('r-crash');
    var AMBER = '#ffd666', WRECK_S = SIM.ROAD.WRECK_TICKS * P.DT;

    function rnd(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }   // the same "random" number for the same n
    // One crushed car, seen from above: a short, bent body with a broken outline and cracks.
    function crushed(ctx, x, y, a, seed) {
      var pts = [[-6.5, -5], [-1, -6.8], [3, -5.2], [6, -6.2], [7.2, -1], [5.4, 3], [6.6, 6.2], [1, 5.4], [-3, 6.8], [-6.6, 5], [-5.4, 0]], k;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(1.9, 1.9);
      ctx.beginPath();
      for (k = 0; k < pts.length; k++) {
        var px = pts[k][0] + (rnd(seed + k) - 0.5) * 2.2, py = pts[k][1] + (rnd(seed + k + 40) - 0.5) * 2.2;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fillStyle = '#3a2a55'; ctx.fill(); ctx.strokeStyle = C.hot; ctx.lineWidth = 1.2; ctx.lineJoin = 'miter'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(-1, 0); ctx.lineTo(-3.5, 3); ctx.lineTo(2, 5.5);
      ctx.moveTo(1, -5.5); ctx.lineTo(3, -1); ctx.lineTo(6, 1);
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.restore();
    }
    // The crash of two cars: spark ring, the two crushed cars, bits of metal, smoke and a tag with the speed of the hit.
    function wreck(ctx, rec, age) {
      var p = at(rec.x, 0), q = at(rec.x - SIM.ROAD.LEN, 0), n = 0, k, j, u, r, fade = Math.max(0, Math.min(1, (WRECK_S - age) / 1.2));
      var sd = Math.round(rec.t * 10) % 997;
      ctx.save(); ctx.globalAlpha = fade;
      for (k = 0; k < 7; k++) {                                        // bits of metal and glass on the road
        r = 10 + rnd(sd + k) * 22; u = rnd(sd + k + 9) * TAU;
        ctx.fillStyle = k % 2 ? C.hot : C.lav;
        ctx.save(); ctx.translate((p.x + q.x) / 2 + Math.cos(u) * r, (p.y + q.y) / 2 + Math.sin(u) * r); ctx.rotate(u * 3);
        ctx.fillRect(-3, -2, 6, 4); ctx.restore();
      }
      crushed(ctx, p.x + 4, p.y + 2, p.a + (rnd(sd) - 0.5) * 0.8, sd);
      crushed(ctx, q.x - 5, q.y - 4, q.a + (rnd(sd + 5) - 0.5) * 0.8, sd + 70);
      if (Math.floor(age * 2) % 2 === 0) { dot(ctx, p.x + 9, p.y - 9, 3, AMBER); dot(ctx, q.x - 9, q.y + 9, 3, AMBER); }   // hazard lights
      for (j = 0; j < 4; j++) {                                        // smoke goes up
        u = Math.max(0, age - 0.4 - j * 0.35); if (u <= 0) continue;
        ctx.beginPath(); ctx.arc(p.x + Math.sin(u * 1.3 + j * 2) * 4 + (j - 1.5) * 3, p.y - 12 - u * 9 - j * 6, 7 + u * 3.2, 0, TAU);
        ctx.fillStyle = 'rgba(192,184,246,' + (0.42 * Math.max(0, 1 - u / 8)).toFixed(3) + ')'; ctx.fill();
      }
      if (age < 0.7) {                                                 // the hit: a ring and sparks
        u = age / 0.7;
        ctx.beginPath(); ctx.arc(p.x, p.y, 10 + u * 48, 0, TAU); ctx.strokeStyle = 'rgba(255,107,157,' + (0.85 * (1 - u)).toFixed(2) + ')'; ctx.lineWidth = 3; ctx.stroke();
        ctx.beginPath();
        for (k = 0; k < 10; k++) { r = k * TAU / 10 + rnd(sd) * 2; ctx.moveTo(p.x + Math.cos(r) * (8 + u * 28), p.y + Math.sin(r) * (8 + u * 28)); ctx.lineTo(p.x + Math.cos(r) * (16 + u * 38), p.y + Math.sin(r) * (16 + u * 38)); }
        ctx.strokeStyle = 'rgba(255,214,102,' + (1 - u).toFixed(2) + ')'; ctx.lineWidth = 3; ctx.stroke();
      }
      if (age < 6) {                                                   // the speed of the hit (a number only, so it reads in both languages)
        var tg = at(rec.x, -76), a0 = at(rec.x, -14), a1 = at(rec.x, -60);
        ctx.globalAlpha = Math.min(1, (6 - age) / 1) * fade;
        ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.strokeStyle = C.hot; ctx.lineWidth = 2; ctx.stroke();
        box(ctx, tg.x - 32, tg.y - 17, 64, 34, 10); ctx.fillStyle = C.hot; ctx.fill();
        ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 22px Inter, system-ui, sans-serif';
        ctx.fillText(String(Math.round(rec.kmh / 10) * 10), tg.x, tg.y + 1);   // to the nearest 10, like the numbers on the signs
      }
      ctx.restore();
    }

    function at(m, o) {                                     // point o pixels to the right of the road centre at metre m
      var p = SIM.roadView(Math.max(V.M0, Math.min(V.M1, m)));
      return { x: p.x - Math.sin(p.a) * (o || 0), y: p.y + Math.cos(p.a) * (o || 0), a: p.a };
    }
    function along(ctx, o, m0, m1) {                        // a line beside the road, from metre m0 to metre m1
      ctx.beginPath();
      for (var m = m0, p; m <= m1 + 0.01; m += 3) { p = at(Math.min(m, m1), o); if (m === m0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }
    }
    function stroke(ctx, col, w, dash) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]); }
    function car(ctx, x, y, a, col) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      box(ctx, -7.5, -5.5, 15, 11, 3); ctx.fillStyle = col; ctx.fill();
      ctx.restore();
    }
    function dot(ctx, x, y, r, col) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = col; ctx.fill(); }

    var d = make({ slide: 6, canvas: 'cv-road', id: 'road', play: 'r-play', w: W, h: H, sps: 40,
      reset: function () { build(); setPressed('r-agents', false); },
      actions: { agents: function (v) { s.agents = v; if (v) d.play(); base = s.crashTotal; setPressed('r-agents', v); d.touch(); return false; } },   // the numbers change only while the demo runs
      state: function () { return s; },
      step: function () { SIM.roadStep(s); spd += (SIM.roadMeanSpeed(s) - spd) * 0.02; },
      draw: function (ctx, f) {
        var k, c, m, p, q, low, edge = s.agents ? C.pink : 'rgba(192,184,246,.55)', t = s.t + P.DT * f;
        ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
        // the two carriageways and the median
        along(ctx, OPP, V.M0, V.M1); stroke(ctx, EDGE, 40);
        along(ctx, OPP, V.M0, V.M1); stroke(ctx, ASPH, 36);
        along(ctx, 0, V.M0, V.M1); stroke(ctx, EDGE, 44);
        along(ctx, 0, V.M0, V.M1); stroke(ctx, ASPH, 40);
        along(ctx, OPP / 2, V.M0, V.M1); stroke(ctx, 'rgba(192,184,246,.55)', 3);       // the barrier in the median
        along(ctx, -17, V.M0, V.M1); stroke(ctx, YEL, 2);                                 // US roads: yellow line on the left
        along(ctx, 17, V.M0, V.M1); stroke(ctx, WHT, 2);                                  // and white on the right
        along(ctx, OPP + 15, V.M0, V.M1); stroke(ctx, YEL, 2);
        along(ctx, OPP - 15, V.M0, V.M1); stroke(ctx, WHT, 2);
        // the slow zone: road works on our carriageway
        along(ctx, 0, P.ZONE_A, P.ZONE_B); stroke(ctx, 'rgba(255,107,157,.34)', 40);
        for (m = P.ZONE_A; m <= P.ZONE_B; m += 10) {
          p = at(m, -14); dot(ctx, p.x, p.y, 3.5, C.hot);
          p = at(m, 14); dot(ctx, p.x, p.y, 3.5, C.hot);
        }
        // the other direction: right to left at about 100 km/h, decoration only
        for (k = 0; k < 11; k++) {
          m = V.M1 + 20 - (k * 53 + t * 27) % (V.M1 - V.M0 + 40);
          if (m < V.M0 || m > V.M1) continue;
          p = at(m, OPP); car(ctx, p.x, p.y, p.a + Math.PI, DIM);
        }
        // the speed-limit signs: each one stands at the start of the 125 m of road it controls
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '600 24px Inter, system-ui, sans-serif';
        for (k = 0; k < P.NSIGN; k++) {
          m = k * P.L / P.NSIGN;
          if (!SIM.roadView(m)) continue;
          low = s.agents && s.lim[k] < P.VMAX - 0.5;
          p = at(m, 22); q = at(m, SIGN);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); stroke(ctx, edge, 3);
          box(ctx, q.x - 34, q.y - 24, 68, 48, 10);
          ctx.fillStyle = low ? C.pink : C.bg; ctx.fill();
          stroke(ctx, edge, 3);
          ctx.fillStyle = low ? C.ink : (s.agents ? C.white : C.lav);
          ctx.fillText(String(Math.round(s.lim[k] * 3.6 / 10) * 10), q.x, q.y + 1);
        }
        // a US interstate shield with the number of the road in the study (I-24)
        ctx.save(); ctx.translate(800, 56);
        ctx.beginPath(); ctx.moveTo(-24, -22); ctx.quadraticCurveTo(0, -30, 24, -22); ctx.lineTo(24, 4); ctx.quadraticCurveTo(22, 22, 0, 30); ctx.quadraticCurveTo(-22, 22, -24, 4); ctx.closePath();
        ctx.fillStyle = '#3a6fd8'; ctx.fill(); ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = C.white; ctx.font = '700 22px Inter, system-ui, sans-serif'; ctx.fillText('24', 0, 4);
        ctx.restore();
        // our cars: they come in at the left and leave at the right (the rest of the road is outside the picture)
        for (k = 0; k < s.cars.length; k++) {
          c = s.cars[k]; m = ((c.x + c.v * P.DT * f) % P.L + P.L) % P.L;
          if (c.wreck > 0 || !SIM.roadView(m)) continue;                 // a crushed car is drawn below
          p = at(m, 0);
          if (c.flash > 0) dot(ctx, p.x, p.y, 16, 'rgba(255,107,157,' + (0.2 + 0.5 * c.flash / 16).toFixed(2) + ')');
          if (c.blind) {                                                  // the driver who does not watch the road: amber car, pulsing ring
            ctx.beginPath(); ctx.arc(p.x, p.y, 14 + 3 * Math.sin(t * 12), 0, TAU); ctx.strokeStyle = AMBER; ctx.lineWidth = 2.5; ctx.stroke();
          }
          car(ctx, p.x, p.y, p.a, c.blind ? AMBER : (c.flash > 0 ? C.hot : mix(SLOW, FAST, Math.min(1, c.v / P.VMAX))));
        }
        for (k = 0; k < s.crashes.length; k++) {
          m = t - s.crashes[k].t;
          if (m >= 0 && m < WRECK_S && SIM.roadView(s.crashes[k].x)) wreck(ctx, s.crashes[k], m);
        }
      },
      text: function () {
        var n = 0, k;
        for (k = 0; k < s.brakes.length; k++) if (s.brakes[k] > s.t - 20) n++;
        put(elHard, String(n * 3));                        // hard brakes in the last 20 seconds, as a number per minute
        put(elCrash, String(s.crashTotal - base));         // crashes since the agents were last switched on or off
        unitDir(elSpeed);
        put(elSpeed, Math.round(spd * 3.6) + ' ' + T('s6.kmh'));
      } });
    bindTog('r-agents', 'road', 'agents');
  })();

  /* ---------- slide 7: drones search a forest ---------- */
  (function () {
    var W = 856, H = 400, CELL = SIM.SEARCH.CELL, SENSE = SIM.SEARCH.SENSE, TREE = ['#1c1545', '#221a55', '#192250'];
    var seed = 1, n = 6, s, hold = 0, trees = [], r = SIM.rng(99), i;
    for (i = 0; i < 170; i++) trees.push({ x: r() * W, y: r() * H, r: 14 + r() * 22, c: i % 3 });
    var elTime = $('d-time'), elState = $('d-state'), bOne = $('d-one'), bSix = $('d-six');
    function init() { s = SIM.searchInit({ seed: seed, n: n, w: W, h: H }); hold = 0; }
    init();

    function drone(ctx, x, y) {
      var k;
      ctx.strokeStyle = C.white; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 7, y - 7); ctx.lineTo(x + 7, y + 7); ctx.moveTo(x + 7, y - 7); ctx.lineTo(x - 7, y + 7); ctx.stroke();
      ctx.fillStyle = C.white;
      for (k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x + (k % 2 ? 7 : -7), y + (k < 2 ? 7 : -7), 3.6, 0, TAU); ctx.fill(); }
    }

    var d = make({ slide: 7, canvas: 'cv-search', id: 'search', play: 'd-play', w: W, h: H, sps: 60,
      reset: function () { seed = 1; n = 6; init(); setPressed('d-one', false); setPressed('d-six', true); },
      actions: {
        one: function () { mode(1); return true; },
        six: function () { mode(6); return true; },
        fresh: function () { seed++; init(); d.touch(); return true; }
      },
      state: function () { return s; },
      step: function () {
        if (!s.found) { SIM.searchStep(s); return; }
        if (++hold > 270) { seed++; init(); }              // show the result for some seconds, then start a new search
      },
      draw: function (ctx, f) {
        var k, p, x, y, g, rad;
        for (k = 0; k < trees.length; k++) {
          p = trees[k];
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fillStyle = TREE[p.c]; ctx.fill();
        }
        ctx.fillStyle = 'rgba(133,213,255,.17)';           // parts that a drone has searched
        for (k = 0; k < s.seen.length; k++) {
          if (s.seen[k]) ctx.fillRect((k % s.cols) * CELL + 2, Math.floor(k / s.cols) * CELL + 2, CELL - 4, CELL - 4);
        }
        g = ctx.createRadialGradient(s.tx, s.ty, 0, s.tx, s.ty, 30);   // the hidden person, as a heat camera sees it
        g.addColorStop(0, 'rgba(255,107,157,.75)'); g.addColorStop(1, 'rgba(255,107,157,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.tx, s.ty, 30, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(s.tx, s.ty, 6, 0, TAU); ctx.fillStyle = C.hot; ctx.fill();
        if (s.call) {                                      // one drone senses something and calls the others
          ctx.setLineDash([5, 7]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(133,213,255,.6)';
          ctx.beginPath();
          for (k = 0; k < s.d.length; k++) { ctx.moveTo(s.d[k].x, s.d[k].y); ctx.lineTo(s.call.x, s.call.y); }
          ctx.stroke(); ctx.setLineDash([]);
        }
        for (k = 0; k < s.d.length; k++) {
          p = s.d[k]; x = s.found ? p.x : p.x + p.vx * f; y = s.found ? p.y : p.y + p.vy * f;
          ctx.beginPath(); ctx.arc(x, y, SENSE, 0, TAU);   // a drone senses only inside this circle
          ctx.fillStyle = p.sig > 0 ? 'rgba(237,184,255,.09)' : 'rgba(255,255,255,.035)'; ctx.fill();
          ctx.strokeStyle = p.sig > 0 ? 'rgba(237,184,255,.6)' : 'rgba(255,255,255,.17)'; ctx.lineWidth = 1.5; ctx.stroke();
          drone(ctx, x, y);
        }
        if (s.found) {
          for (k = 0; k < 3; k++) {
            rad = 12 + (hold * 0.7 + k * 20) % 60;
            ctx.beginPath(); ctx.arc(s.tx, s.ty, rad, 0, TAU);
            ctx.strokeStyle = 'rgba(255,107,157,' + (1 - (rad - 12) / 60).toFixed(2) + ')'; ctx.lineWidth = 3; ctx.stroke();
          }
        }
      },
      text: function () {
        put(elState, s.found ? T('s7.found') : T('s7.searching'));
        unitDir(elTime);
        put(elTime, (s.steps / 60).toFixed(1) + ' ' + T('s7.sec'));
      } });

    function mode(k) {
      n = k;
      bOne.setAttribute('aria-pressed', k === 1 ? 'true' : 'false');
      bSix.setAttribute('aria-pressed', k === 6 ? 'true' : 'false');
      init(); d.touch();                                   // the same hidden person, so the two runs can be compared
    }
    bindBtn('d-one', 'search', 'one');
    bindBtn('d-six', 'search', 'six');
    bindBtn('d-new', 'search', 'fresh');
  })();

  /* ---------- slide 8: an epidemic, and people who stay home ---------- */
  (function () {
    var W = 856, HW = 292, Y0 = 306, Y1 = 394, NP = 220, COL = [C.blue, C.hot, '#7a70b8'];
    var s, prev = null, home = 0;
    var elPeak = $('e-peak'), elTotal = $('e-total'), rng = $('e-home'), out = $('e-home-out');
    function init() {
      if (s && s.hist.length > 25) prev = s.hist.slice();  // keep the last run, so two settings can be compared
      s = SIM.epiInit({ seed: 5, home: home, n: NP, w: W, h: HW });
    }
    init();
    function curve(ctx, h, xmax, close) {
      var k, x = 0;
      ctx.beginPath();
      for (k = 0; k < h.length; k++) {
        x = k / xmax * W;
        if (k) ctx.lineTo(x, Y1 - h[k] / NP * (Y1 - Y0)); else ctx.moveTo(x, Y1 - h[k] / NP * (Y1 - Y0));
      }
      if (close) { ctx.lineTo(x, Y1); ctx.lineTo(0, Y1); ctx.closePath(); }
    }
    var d = make({ slide: 8, canvas: 'cv-epi', id: 'epi', play: 'e-play', w: W, h: 400, sps: 120,
      reset: function () { s = null; prev = null; home = 0; rng.value = '0'; init(); },
      actions: {
        home: function (v) { home = v / 100; rng.value = String(v); init(); d.touch(); return true; },
        restart: function () { init(); d.touch(); return true; }
      },
      state: function () { return s; },
      step: function () { SIM.epiStep(s); },
      draw: function (ctx) {
        var k, p, pass, xmax = Math.max(520, s.hist.length, prev ? prev.length : 0);
        ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(192,184,246,.4)';
        for (k = 0; k < s.d.length; k++) { p = s.d[k]; if (p.home) ctx.strokeRect(p.x - 7.5, p.y - 7.5, 15, 15); }   // a box = this person stays home
        for (pass = 0; pass < 2; pass++) {                 // sick people are drawn last, on top
          for (k = 0; k < s.d.length; k++) {
            p = s.d[k];
            if ((p.st === 1) !== (pass === 1)) continue;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.st === 1 ? 5.5 : 4.5, 0, TAU);
            ctx.fillStyle = COL[p.st]; ctx.fill();
          }
        }
        ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(0, HW + 6, W, 400 - HW - 6);   // chart: sick people over time
        if (prev) {
          curve(ctx, prev, xmax, false);
          ctx.setLineDash([7, 6]); ctx.strokeStyle = C.lav; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
        }
        curve(ctx, s.hist, xmax, true); ctx.fillStyle = 'rgba(255,107,157,.35)'; ctx.fill();
        curve(ctx, s.hist, xmax, false); ctx.strokeStyle = C.hot; ctx.lineWidth = 2.5; ctx.stroke();
      },
      text: function () { put(elPeak, String(s.peak)); put(elTotal, String(s.total)); put(out, rng.value + '%'); } });
    rng.addEventListener('input', function () { route('epi', 'home', +rng.value); });
    bindBtn('e-restart', 'epi', 'restart');
  })();

  /* ---------- slide 10: a rumour and a swarm of fake accounts ---------- */
  (function () {
    var W = 856, HP = 372, bots = false, s, elShare = $('u-share');
    function init() { s = SIM.rumourInit({ seed: 2, bots: bots, w: W, h: HP }); }
    init();
    var d = make({ slide: 10, canvas: 'cv-rumour', id: 'rumour', play: 'u-play', w: W, h: 400, sps: 30,
      reset: function () { bots = false; setPressed('u-bots', false); init(); },
      actions: {
        bots: function (v) { bots = v; setPressed('u-bots', v); init(); d.touch(); return true; },
        restart: function () { init(); d.touch(); return true; }
      },
      state: function () { return s; },
      step: function () { SIM.rumourStep(s); },
      draw: function (ctx) {
        var p = s.p, n = p.length, k, j, a, b, age, pass;
        ctx.lineWidth = 1.5;
        for (pass = 0; pass < 2; pass++) {                 // contacts; a line between two believers is pink
          ctx.beginPath();
          for (k = 0; k < n; k++) for (j = 0; j < p[k].nb.length; j++) {
            b = p[k].nb[j];
            if (b <= k || (p[k].bel && p[b].bel) !== (pass === 1)) continue;
            ctx.moveTo(p[k].x, p[k].y); ctx.lineTo(p[b].x, p[b].y);
          }
          ctx.strokeStyle = pass ? 'rgba(237,184,255,.65)' : 'rgba(192,184,246,.28)'; ctx.stroke();
        }
        if (s.bots.length) {                               // every fake account talks to many people
          ctx.setLineDash([3, 6]); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,107,157,.34)';
          ctx.beginPath();
          for (k = 0; k < s.bots.length; k++) for (j = 0; j < s.bots[k].to.length; j++) {
            a = p[s.bots[k].to[j]];
            ctx.moveTo(s.bots[k].x, s.bots[k].y); ctx.lineTo(a.x, a.y);
          }
          ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = C.hot;
          for (k = 0; k < s.bots.length; k++) { box(ctx, s.bots[k].x - 11, s.bots[k].y - 11, 22, 22, 5); ctx.fill(); }
        }
        for (k = 0; k < n; k++) {
          a = p[k];
          if (a.bel) {
            age = s.steps - a.t;
            if (a.t > 0 && age < 24) {                     // a short ring when a person starts to believe it
              ctx.beginPath(); ctx.arc(a.x, a.y, 10 + age * 0.6, 0, TAU);
              ctx.strokeStyle = 'rgba(237,184,255,' + (1 - age / 24).toFixed(2) + ')'; ctx.lineWidth = 2; ctx.stroke();
            }
            ctx.beginPath(); ctx.arc(a.x, a.y, 9.5, 0, TAU); ctx.fillStyle = C.pink; ctx.fill();
          } else {
            ctx.beginPath(); ctx.arc(a.x, a.y, 8, 0, TAU);
            ctx.fillStyle = C.bg; ctx.fill(); ctx.strokeStyle = C.blue; ctx.lineWidth = 3; ctx.stroke();
          }
        }
      },
      text: function () { put(elShare, Math.round(SIM.rumourShare(s) * 100) + '%'); } });
    bindTog('u-bots', 'rumour', 'bots');
    bindBtn('u-restart', 'rumour', 'restart');
  })();

  /* ---------- one loop for all demos ---------- */
  var last = 0;
  function frame(now) {
    window.requestAnimationFrame(frame);
    var dt = (now - last) / 1000, i, d, n, cap;
    last = now;
    if (!(dt > 0) || dt > 0.25) dt = 1 / 60;
    var synced = live();
    if (synced) Deck.net.tick();                           // the shared clock moves the demos that have an id
    for (i = 0; i < demos.length; i++) {
      d = demos[i];
      if (d.o.slide !== Deck.cur + 1) continue;
      if (d.on && !(synced && d.o.id)) {
        d.acc += dt * d.o.sps;
        n = Math.floor(d.acc); d.acc -= n;
        cap = Math.ceil(d.o.sps / 6);                      // after a pause of the browser, do not try to catch up
        if (n > cap) n = cap;
        while (n-- > 0) d.o.step();
        d.dirty = true;
      }
      if (d.dirty) { d.paint(); if (d.o.text) d.o.text(); }
    }
  }
  window.requestAnimationFrame(frame);
  Deck.demos = demos; Deck.byId = byId;

  Deck.on('scale', function () { demos.forEach(function (d) { d.fit(); d.paint(); }); });
  Deck.on('lang', function () { demos.forEach(function (d) { d.label(); }); });
})();
