/* Simulation cores for the seminar demos.
   Pure logic: no DOM and no timers. The page and test_sims.mjs both use this file.
   Every model here is a simple illustration. None of them reproduces the data of a study. */
(function (root) {
  'use strict';

  // Small random generator with a seed, so a run can be repeated.
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    var u = 1 - r(), v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* ---------- 1. Flock (slide 2): three local rules, no leader ---------- */

  var FLOCK = { R: 90, SEP: 22, SPEED: 2.5, TURN: 0.13, NOISE: 0.38, COH: 0.35, SEPW: 1.8 };

  function flockInit(o) {
    o = o || {};
    var r = rng(o.seed || 7), n = o.n || 70, w = o.w || 856, h = o.h || 420, b = [], i, a;
    for (i = 0; i < n; i++) {
      a = r() * Math.PI * 2;
      b.push({ x: r() * w, y: r() * h, a: a, vx: Math.cos(a) * FLOCK.SPEED, vy: Math.sin(a) * FLOCK.SPEED });
    }
    return { w: w, h: h, b: b, r: r, rules: { coh: true, sep: true, ali: true } };
  }

  // Each bird has a heading. In every step it turns a little towards the direction that its rules give.
  function flockStep(s) {
    var b = s.b, n = b.length, w = s.w, h = s.h, R2 = FLOCK.R * FLOCK.R, SEP = FLOCK.SEP, i, j, p, q;
    var na = new Array(n);
    for (i = 0; i < n; i++) {
      p = b[i];
      var cx = 0, cy = 0, hx = 0, hy = 0, sx = 0, sy = 0, c = 0;
      for (j = 0; j < n; j++) {
        if (j === i) continue;
        q = b[j];
        var dx = q.x - p.x, dy = q.y - p.y;
        if (dx > w / 2) dx -= w; else if (dx < -w / 2) dx += w;
        if (dy > h / 2) dy -= h; else if (dy < -h / 2) dy += h;
        var d2 = dx * dx + dy * dy;
        if (d2 < R2) {                                  // a bird looks only at its neighbours
          c++; cx += dx; cy += dy; hx += Math.cos(q.a); hy += Math.sin(q.a);
          if (d2 < SEP * SEP && d2 > 1e-6) {
            var d = Math.sqrt(d2);
            sx -= dx / d * (SEP - d) / SEP; sy -= dy / d * (SEP - d) / SEP;
          }
        }
      }
      var Dx = 0, Dy = 0, m;
      if (c) {
        if (s.rules.ali) { m = Math.sqrt(hx * hx + hy * hy) || 1; Dx += hx / m; Dy += hy / m; }       // rule: fly the same way
        if (s.rules.coh) {                                                                           // rule: stay close
          m = Math.sqrt(cx * cx + cy * cy) / c;
          if (m > 1e-6) { var k = FLOCK.COH * Math.min(1, m / 45); Dx += cx / c / m * k; Dy += cy / c / m * k; }
        }
        if (s.rules.sep) { Dx += sx * FLOCK.SEPW; Dy += sy * FLOCK.SEPW; }                           // rule: keep a distance
      }
      var ang = p.a;
      if (Dx * Dx + Dy * Dy > 1e-9) {
        var diff = Math.atan2(Dy, Dx) - ang;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        ang += diff > FLOCK.TURN ? FLOCK.TURN : (diff < -FLOCK.TURN ? -FLOCK.TURN : diff);
      }
      na[i] = ang + (s.r() - 0.5) * FLOCK.NOISE;        // every bird also turns a little by chance
    }
    for (i = 0; i < n; i++) {
      p = b[i];
      p.a = na[i]; p.vx = Math.cos(p.a) * FLOCK.SPEED; p.vy = Math.sin(p.a) * FLOCK.SPEED;
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x += w; else if (p.x >= w) p.x -= w;
      if (p.y < 0) p.y += h; else if (p.y >= h) p.y -= h;
    }
  }

  // 1 = all birds fly in the same direction, 0 = no common direction.
  function flockOrder(s) {
    var x = 0, y = 0, i, p, sp;
    for (i = 0; i < s.b.length; i++) {
      p = s.b[i]; sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
      x += p.vx / sp; y += p.vy / sp;
    }
    return Math.sqrt(x * x + y * y) / s.b.length;
  }

  // Slide 3: agent 0 and the circle it can see. The demo and the tests use these same settings.
  // "Stay close" is off here: with it, the flock packs together and the circle holds most of the group,
  // which hides the point of the slide (each agent sees only a small part).
  var VIEW = { seed: 12, n: 44, w: 856, h: 400, warm: 160, coh: false };
  function viewInit() {
    var s = flockInit({ seed: VIEW.seed, n: VIEW.n, w: VIEW.w, h: VIEW.h }), i;
    s.rules.coh = VIEW.coh;
    for (i = 0; i < VIEW.warm; i++) flockStep(s);
    return s;
  }
  // Share of the other agents inside the circle of agent 0. The world has no edges, so distances wrap.
  function viewShare(s) {
    var b = s.b, me = b[0], R2 = FLOCK.R * FLOCK.R, c = 0, k, dx, dy;
    for (k = 1; k < b.length; k++) {
      dx = b[k].x - me.x; dy = b[k].y - me.y;
      if (dx > s.w / 2) dx -= s.w; else if (dx < -s.w / 2) dx += s.w;
      if (dy > s.h / 2) dy -= s.h; else if (dy < -s.h / 2) dy += s.h;
      if (dx * dx + dy * dy < R2) c++;
    }
    return c / (b.length - 1);
  }

  /* ---------- 2. Road (slide 6): speed-limit signs as agents on a 1000 m loop of road ---------- */

  var ROAD = { L: 1000, NSIGN: 8, VMAX: 110 / 3.6, VZONE: 5, ZONE_A: 800, ZONE_B: 860, DT: 0.1, LEN: 5, HARD: 3.5, CRASH_KMH: 40, WRECK_TICKS: 90 };
  var R_A = 1.4, R_B = 2.0, R_T = 1.1, R_S0 = 2, R_LOOK = 55, R_BMAX = 8, R_STEP = 5, R_CHAIN = 6.5, R_JAM = 6, R_SLOW = 15, R_MIN = 30 / 3.6;

  function roadInit(o) {
    o = o || {};
    var r = rng(o.seed || 3), n = o.n || 26, cars = [], lim = [], i;
    for (i = 0; i < n; i++) cars.push({ x: (i * ROAD.L / n + r() * 6) % ROAD.L, v: 10 + r() * 4, a: 0, cool: false, flash: 0, blind: false, wreck: 0 });
    for (i = 0; i < ROAD.NSIGN; i++) lim.push(ROAD.VMAX);
    return { cars: cars, lim: lim, agents: !!o.agents, t: 0, tick: 0, hardTotal: 0, brakes: [], r: r, crash: !!o.crash, nextBlind: 0, crashes: [], crashTotal: 0 };
  }

  // Each sign is one agent. It uses local facts only:
  //  1. how many cars are in its own part of the road and in the next part, and how fast they drive;
  //  2. the limit that its neighbour (the next sign down the road) shows.
  // Many slow cars mean a jam. The agent then shows a limit a little above the speed of the jam,
  // and each agent further back shows one step more. So drivers slow down in steps before they reach the jam.
  function roadAgents(s) {
    var P = ROAD, seg = P.L / P.NSIGN, sum = [], cnt = [], i, k;
    for (i = 0; i < P.NSIGN; i++) { sum.push(0); cnt.push(0); }
    for (i = 0; i < s.cars.length; i++) {
      k = Math.floor(s.cars[i].x / seg) % P.NSIGN;
      sum[k] += s.cars[i].v; cnt[k]++;
    }
    var z = Math.floor(P.ZONE_A / seg);                 // start with the agent at the slow zone, then go back up the road
    for (k = 0; k < P.NSIGN; k++) {
      i = (z - k + P.NSIGN) % P.NSIGN;
      var nx = (i + 1) % P.NSIGN, target = P.VMAX;
      if (cnt[nx] >= R_JAM && sum[nx] / cnt[nx] < R_SLOW) target = Math.min(target, sum[nx] / cnt[nx] + R_STEP);
      if (cnt[i] >= R_JAM && sum[i] / cnt[i] < R_SLOW) target = Math.min(target, sum[i] / cnt[i] + R_STEP);
      if (k > 0) target = Math.min(target, s.lim[nx] + R_CHAIN);
      target = Math.max(R_MIN, Math.round(target * 3.6 / 10) * 10 / 3.6);
      var cur = s.lim[i], st = 10 / 3.6;
      s.lim[i] = target > cur ? Math.min(target, cur + st) : Math.max(target, cur - 2 * st);
    }
  }

  // Optional (s.crash = true): now and then one driver stops watching the road. This driver sees the signs,
  // but not the slow zone and not the cars ahead, so the car keeps the speed of the sign. At the tail of the jam
  // it hits the car in front. A hit at 40 km/h or more makes two crushed cars. They block the road for some
  // seconds, and the cars behind them queue. A slower hit is only a hard brake. It is off by default, so the
  // numbers of the other tests do not change.
  function roadBlind(s) {
    var P = ROAD, c = s.cars, n = c.length, i, dz, k;
    for (i = 0; i < n; i++) if (c[i].wreck > 0 || c[i].blind) return;     // one event at a time
    for (k = 0; k < n; k++) {
      i = (k + Math.floor(s.r() * n)) % n;
      dz = P.ZONE_A - c[i].x; if (dz < 0) dz += P.L;
      if (dz > 260 && dz < 330) { c[i].blind = true; s.nextBlind = s.tick + 120 + Math.floor(s.r() * 100); return; }
    }
  }

  function roadCollide(s) {
    var P = ROAD, c = s.cars, n = c.length, i, me, ld, kmh;
    for (i = 0; i < n; i++) {
      me = c[i]; if (!me.blind) continue;
      ld = c[(i + 1) % n];
      if (roadGap(s, i) > 0) continue;
      kmh = (me.v - ld.v) * 3.6;
      me.blind = false;
      me.x = ld.x - P.LEN - (kmh >= P.CRASH_KMH ? 0 : 0.5); if (me.x < 0) me.x += P.L;
      if (kmh >= P.CRASH_KMH) {
        s.crashes.push({ x: ld.x, t: s.t, kmh: Math.round(me.v * 3.6), a: i, b: (i + 1) % n });
        s.crashTotal++;
        me.v = ld.v = 0; me.a = ld.a = 0; me.wreck = ld.wreck = P.WRECK_TICKS;
      } else {
        me.v = Math.min(me.v, ld.v);
        if (!me.cool) { me.cool = true; me.flash = 16; s.hardTotal++; s.brakes.push(s.t); }
      }
    }
  }

  function roadGap(s, i) {
    var c = s.cars, g = c[(i + 1) % c.length].x - c[i].x;
    if (g <= 0) g += ROAD.L;
    return g - ROAD.LEN;
  }

  function roadStep(s) {
    var P = ROAD, c = s.cars, n = c.length, dt = P.DT, seg = P.L / P.NSIGN, i, me, a;
    s.tick++; s.t += dt;
    if (s.crash && s.tick >= s.nextBlind) roadBlind(s);
    if (s.tick % 10 === 0) {
      if (s.agents) roadAgents(s);
      else for (i = 0; i < P.NSIGN; i++) s.lim[i] = P.VMAX;
    }
    var acc = new Array(n);
    for (i = 0; i < n; i++) {
      me = c[i];
      if (me.wreck > 0) { acc[i] = 0; continue; }                 // a crushed car does not move
      if (me.blind) {                                             // only the sign counts for this driver
        var vb = s.lim[Math.floor(me.x / seg) % P.NSIGN];
        acc[i] = me.v <= vb ? R_A * (1 - Math.pow(me.v / vb, 4)) : -Math.min(R_B, (me.v - vb) / dt);
        continue;
      }
      var ld = c[(i + 1) % n], gap = roadGap(s, i);
      var inZone = me.x >= P.ZONE_A && me.x < P.ZONE_B;
      var v0 = inZone ? P.VZONE : s.lim[Math.floor(me.x / seg) % P.NSIGN];
      if (me.v <= v0) a = R_A * (1 - Math.pow(me.v / v0, 4));     // free road: speed up to the limit
      else a = -Math.min(R_B, (me.v - v0) / dt);                  // above the limit: slow down gently
      if (!inZone) {                                              // drivers see the slow zone early and slow down gently
        var dz = P.ZONE_A - me.x; if (dz < 0) dz += P.L;
        if (dz < 240 && me.v > P.VZONE) {
          var need = (me.v * me.v - P.VZONE * P.VZONE) / (2 * Math.max(dz, 1));
          if (need > 1) a = Math.min(a, -Math.min(need, 2.6));
        }
      }
      if (gap < R_LOOK) {                                         // drivers react to the car ahead only when it is close
        var dv = me.v - ld.v;
        var ss = R_S0 + Math.max(0, me.v * R_T + me.v * dv / (2 * Math.sqrt(R_A * R_B)));
        var g = Math.max(gap, 0.3), ai = -R_A * (ss / g) * (ss / g);
        a = me.v > v0 ? Math.min(a, ai) : a + ai;     // a driver who already slows down for a sign does not brake twice
      }
      acc[i] = a < -R_BMAX ? -R_BMAX : a;
    }
    for (i = 0; i < n; i++) {
      me = c[i];
      if (me.wreck > 0) { me.v = 0; me.a = 0; me.wreck--; continue; }
      var v = me.v + acc[i] * dt; if (v < 0) v = 0;
      me.x += (me.v + v) / 2 * dt; if (me.x >= P.L) me.x -= P.L;
      me.a = (v - me.v) / dt; me.v = v;
      if (me.a < -P.HARD) {
        if (!me.cool) { me.cool = true; me.flash = 16; s.hardTotal++; s.brakes.push(s.t); }
      } else if (me.a > -1.2) me.cool = false;
      if (me.flash > 0) me.flash--;
    }
    if (s.crash) roadCollide(s);
    while (s.brakes.length && s.brakes[0] < s.t - 60) s.brakes.shift();
    while (s.crashes.length && s.crashes[0].t < s.t - 14) s.crashes.shift();
  }

  function roadMinGap(s) {
    var m = 1e9, i;
    for (i = 0; i < s.cars.length; i++) m = Math.min(m, roadGap(s, i));
    return m;
  }
  function roadMeanSpeed(s) {
    var v = 0, i;
    for (i = 0; i < s.cars.length; i++) v += s.cars[i].v;
    return v / s.cars.length;
  }

  // The picture on slide 6 is one part of the highway: from metre 450 to metre 960, with curves like a real road.
  // It holds four signs, the 240 m where drivers slow down, the slow zone, and free road after it.
  // The rest of the 1000 m loop is off the picture, so cars leave at the right and come back at the left.
  // PTS are points the road passes through (canvas 856 x 400); the road is a smooth curve through them.
  var ROAD_VIEW = { M0: 450, M1: 960, PXM: 0, PTS: [[-30, 250], [110, 262], [250, 232], [390, 168], [530, 150], [660, 178], [780, 226], [886, 232]] };
  var ROAD_LINE = (function () {
    var P = ROAD_VIEW.PTS, xs = [], ys = [], cum = [0], i, j, t, a, b, c, d, x, y;
    for (i = 0; i < P.length - 1; i++) {
      a = P[Math.max(0, i - 1)]; b = P[i]; c = P[i + 1]; d = P[Math.min(P.length - 1, i + 2)];
      for (j = i === 0 ? 0 : 1; j <= 40; j++) {          // Catmull-Rom curve between b and c
        t = j / 40;
        x = 0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t * t + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t * t * t);
        y = 0.5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t * t + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t * t * t);
        if (xs.length) cum.push(cum[cum.length - 1] + Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]));
        xs.push(x); ys.push(y);
      }
    }
    ROAD_VIEW.PXM = cum[cum.length - 1] / (ROAD_VIEW.M1 - ROAD_VIEW.M0);   // pixels per metre
    return { xs: xs, ys: ys, cum: cum };
  })();
  function roadView(m) {
    var v = ROAD_VIEW, L = ROAD_LINE, d, lo = 0, hi = L.cum.length - 1, mid, t;
    if (!(m >= v.M0 && m <= v.M1)) return null;
    d = (m - v.M0) * v.PXM;
    while (hi - lo > 1) { mid = (lo + hi) >> 1; if (L.cum[mid] <= d) lo = mid; else hi = mid; }
    t = (d - L.cum[lo]) / ((L.cum[hi] - L.cum[lo]) || 1);
    return { x: L.xs[lo] + (L.xs[hi] - L.xs[lo]) * t, y: L.ys[lo] + (L.ys[hi] - L.ys[lo]) * t, a: Math.atan2(L.ys[hi] - L.ys[lo], L.xs[hi] - L.xs[lo]) };
  }

  /* ---------- 3. Drone search (slide 7): spread out, then call the others ---------- */

  var SEARCH = { SENSE: 105, CELL: 107, SPEED: 2.6, HIT: 14 };

  function searchInit(o) {
    o = o || {};
    var seed = o.seed || 11, r = rng(seed), w = o.w || 856, h = o.h || 420, n = o.n || 6, i;
    var bx = 46, by = h - 44, tx, ty;
    do {                                                 // the target depends only on the seed
      tx = 70 + r() * (w - 140); ty = 50 + r() * (h - 100);
    } while (Math.sqrt((tx - bx) * (tx - bx) + (ty - by) * (ty - by)) < 360);
    var cols = Math.ceil(w / SEARCH.CELL), rows = Math.ceil(h / SEARCH.CELL), seen = [], d = [];
    for (i = 0; i < cols * rows; i++) seen.push(0);
    var r2 = rng(seed * 7919 + n);
    for (i = 0; i < n; i++) d.push({ x: bx + r2() * 24, y: by - r2() * 24, vx: 0, vy: 0, goal: -1, sig: 0, best: null });
    return { w: w, h: h, tx: tx, ty: ty, bx: bx, by: by, d: d, cols: cols, rows: rows, seen: seen, r: r2, call: null, found: false, finder: -1, steps: 0 };
  }

  function cellXY(s, k) {
    return {
      x: Math.min(s.w - 16, (k % s.cols + 0.5) * SEARCH.CELL),
      y: Math.min(s.h - 16, (Math.floor(k / s.cols) + 0.5) * SEARCH.CELL)
    };
  }

  // Rule 1: go to the nearest place that nobody has searched and nobody else is flying to.
  function pickCell(s, me) {
    var best = -1, bd = 1e18, k, i, taken, c, d2, pass;
    for (pass = 0; pass < 3 && best < 0; pass++) {
      for (k = 0; k < s.seen.length; k++) {
        if (s.seen[k]) continue;
        taken = false;
        if (pass === 0) for (i = 0; i < s.d.length; i++) if (i !== me && s.d[i].goal === k) taken = true;
        if (taken) continue;
        c = cellXY(s, k);
        d2 = (c.x - s.d[me].x) * (c.x - s.d[me].x) + (c.y - s.d[me].y) * (c.y - s.d[me].y) + s.r();
        if (d2 < bd) { bd = d2; best = k; }
      }
      if (best < 0 && pass === 1) for (k = 0; k < s.seen.length; k++) s.seen[k] = 0;   // everything searched: start again
    }
    return best;
  }

  function searchStep(s) {
    if (s.found) return;
    s.steps++;
    var d = s.d, n = d.length, i, p, dist, dx, dy, dd;
    for (i = 0; i < n; i++) {
      p = d[i];
      dist = Math.sqrt((p.x - s.tx) * (p.x - s.tx) + (p.y - s.ty) * (p.y - s.ty));
      p.sig = dist < SEARCH.SENSE ? 1 - dist / SEARCH.SENSE : 0;
      if (dist < SEARCH.HIT) { s.found = true; s.finder = i; }
      if (p.sig > 0 && (!p.best || p.sig > p.best.sig)) p.best = { x: p.x, y: p.y, sig: p.sig };
      if (p.sig > 0 && (!s.call || p.sig > s.call.sig)) s.call = { x: p.x, y: p.y, sig: p.sig };   // Rule 2: tell the others
    }
    if (s.found) return;
    var top = SEARCH.SPEED * 1.25;
    for (i = 0; i < n; i++) {
      p = d[i];
      if (s.call) {                                      // Rule 3: fly to the best signal that the swarm knows
        var bx = p.best ? p.best.x : s.call.x, by = p.best ? p.best.y : s.call.y;
        p.vx = 0.78 * p.vx + 0.07 * s.r() * (bx - p.x) + 0.09 * s.r() * (s.call.x - p.x) + gauss(s.r) * 0.55;
        p.vy = 0.78 * p.vy + 0.07 * s.r() * (by - p.y) + 0.09 * s.r() * (s.call.y - p.y) + gauss(s.r) * 0.55;
        dd = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (dd > top) { p.vx = p.vx / dd * top; p.vy = p.vy / dd * top; }
      } else {
        if (p.goal < 0 || s.seen[p.goal]) p.goal = pickCell(s, i);
        var c = cellXY(s, p.goal);
        dx = c.x - p.x; dy = c.y - p.y; dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < 6) { s.seen[p.goal] = 1; p.goal = -1; p.vx *= 0.5; p.vy *= 0.5; }
        else { p.vx = dx / dd * SEARCH.SPEED; p.vy = dy / dd * SEARCH.SPEED; }
      }
      p.x += p.vx; p.y += p.vy;
      if (p.x < 8) p.x = 8; else if (p.x > s.w - 8) p.x = s.w - 8;
      if (p.y < 8) p.y = 8; else if (p.y > s.h - 8) p.y = s.h - 8;
    }
  }

  /* ---------- 4. Epidemic (slide 8): moving people, some stay home ---------- */

  var EPI = { RAD: 12, P: 0.06, P_HOME: 0.012, T_SICK: 280, SPEED: 1.5 };

  function epiInit(o) {
    o = o || {};
    var r = rng(o.seed || 5), n = o.n || 220, w = o.w || 856, h = o.h || 300, home = o.home || 0, d = [], i, a;
    var nh = Math.min(n - 3, Math.round(n * home));
    for (i = 0; i < n; i++) {
      a = r() * Math.PI * 2;
      d.push({ x: 8 + r() * (w - 16), y: 8 + r() * (h - 16), vx: Math.cos(a) * EPI.SPEED, vy: Math.sin(a) * EPI.SPEED, st: 0, t: 0, home: i < nh });
    }
    for (i = 0; i < 3; i++) d[n - 1 - i].st = 1;          // three people who move are sick at the start
    return { w: w, h: h, d: d, r: r, home: home, steps: 0, sick: 3, peak: 3, total: 3, hist: [3], done: false };
  }

  // st: 0 = healthy, 1 = sick, 2 = recovered
  function epiStep(s) {
    if (s.done) return;
    var d = s.d, n = d.length, i, j, p, q, sp, dx, dy, R2 = EPI.RAD * EPI.RAD;
    s.steps++;
    for (i = 0; i < n; i++) {
      p = d[i];
      if (p.home) continue;
      p.vx += (s.r() - 0.5) * 0.3; p.vy += (s.r() - 0.5) * 0.3;
      sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
      p.vx = p.vx / sp * EPI.SPEED; p.vy = p.vy / sp * EPI.SPEED;
      p.x += p.vx; p.y += p.vy;
      if (p.x < 6) { p.x = 6; p.vx = -p.vx; } else if (p.x > s.w - 6) { p.x = s.w - 6; p.vx = -p.vx; }
      if (p.y < 6) { p.y = 6; p.vy = -p.vy; } else if (p.y > s.h - 6) { p.y = s.h - 6; p.vy = -p.vy; }
    }
    var fresh = [];
    for (i = 0; i < n; i++) {
      p = d[i];
      if (p.st !== 1) continue;
      for (j = 0; j < n; j++) {
        q = d[j];
        if (q.st !== 0) continue;
        dx = q.x - p.x; dy = q.y - p.y;
        if (dx * dx + dy * dy < R2 && s.r() < ((p.home || q.home) ? EPI.P_HOME : EPI.P)) fresh.push(q);
      }
      if (++p.t > EPI.T_SICK) p.st = 2;
    }
    for (i = 0; i < fresh.length; i++) if (fresh[i].st === 0) { fresh[i].st = 1; s.total++; }
    var sick = 0;
    for (i = 0; i < n; i++) if (d[i].st === 1) sick++;
    s.sick = sick;
    if (sick > s.peak) s.peak = sick;
    if (s.steps % 4 === 0) s.hist.push(sick);
    if (sick === 0) { s.done = true; s.hist.push(0); }
  }

  /* ---------- 5. Rumour (slide 9): people believe what enough contacts say ---------- */

  var RUMOUR = { N: 90, K: 4, THRESH: 0.3, BOTS: 10, LINKS: 12 };

  function rumourInit(o) {
    o = o || {};
    var r = rng(o.seed || 2), w = o.w || 856, h = o.h || 420, n = RUMOUR.N, p = [], i, j, k;
    for (i = 0; i < n; i++) {
      p.push({
        x: 50 + (i % 15) * ((w - 100) / 14) + (r() - 0.5) * 30,
        y: 100 + Math.floor(i / 15) * ((h - 134) / 5) + (r() - 0.5) * 26,
        nb: [], bots: 0, bel: false, seed: false, t: -1
      });
    }
    function link(a, b) { if (p[a].nb.indexOf(b) < 0) { p[a].nb.push(b); p[b].nb.push(a); } }
    for (i = 0; i < n; i++) {                              // contacts: the four nearest people
      var ds = [];
      for (j = 0; j < n; j++) if (j !== i) ds.push([(p[i].x - p[j].x) * (p[i].x - p[j].x) + (p[i].y - p[j].y) * (p[i].y - p[j].y), j]);
      ds.sort(function (a, b) { return a[0] - b[0]; });
      for (j = 0; j < RUMOUR.K; j++) link(i, ds[j][1]);
    }
    var seeds = [], tries = 0;                             // three people start the rumour, far from each other
    while (seeds.length < 3 && tries++ < 5000) {
      k = Math.floor(r() * n);
      var ok = seeds.indexOf(k) < 0;
      for (i = 0; ok && i < seeds.length; i++) {
        var a = p[seeds[i]];
        if (Math.abs(a.x - p[k].x) + Math.abs(a.y - p[k].y) < 260) ok = false;
      }
      if (ok) seeds.push(k);
    }
    for (i = 0; i < seeds.length; i++) { p[seeds[i]].bel = true; p[seeds[i]].seed = true; p[seeds[i]].t = 0; }
    var bots = [];
    if (o.bots) {                                          // a swarm of fake accounts: each one talks to many people
      for (i = 0; i < RUMOUR.BOTS; i++) {
        var b = { x: 113 + i * ((w - 226) / (RUMOUR.BOTS - 1)), y: 34, to: [] };
        while (b.to.length < RUMOUR.LINKS) {
          k = Math.floor(r() * n);
          if (b.to.indexOf(k) < 0) { b.to.push(k); p[k].bots++; }
        }
        bots.push(b);
      }
    }
    return { w: w, h: h, p: p, bots: bots, r: r, steps: 0 };
  }

  function rumourStep(s) {
    s.steps++;
    var p = s.p, n = p.length, k, j, q, yes, all;
    for (k = 0; k < 2; k++) {
      q = p[Math.floor(s.r() * n)];
      if (q.bel) continue;
      yes = q.bots; all = q.nb.length + q.bots;
      for (j = 0; j < q.nb.length; j++) if (p[q.nb[j]].bel) yes++;
      if (yes / all >= RUMOUR.THRESH && s.r() < 0.6) { q.bel = true; q.t = s.steps; }
    }
  }

  function rumourShare(s) {
    var c = 0, i;
    for (i = 0; i < s.p.length; i++) if (s.p[i].bel) c++;
    return c / s.p.length;
  }

  /* ---------- 6. Norms (slide 10): 24 agents, memory of 5 meetings, a committed group ---------- */

  var NORMS = { N: 24, MEM: 5, MAX: 12 };

  function normsInit(o) {
    o = o || {};
    var r = rng(o.seed || 9), c = Math.max(0, Math.min(NORMS.MAX, o.committed || 0)), a = [], i, m;
    for (i = 0; i < NORMS.N; i++) {
      m = []; while (m.length < NORMS.MEM) m.push(0);
      a.push({ say: 0, mem: m, com: false });              // 0 = old norm, 1 = new norm
    }
    for (i = 0; i < c; i++) {
      var k = Math.floor(i * NORMS.N / c + NORMS.N / (2 * c)) % NORMS.N;
      a[k].com = true; a[k].say = 1;                       // committed agents always use the new norm
    }
    return { a: a, r: r, committed: c, steps: 0, last: [-1, -1], ok: true };
  }

  function hear(x, word) {
    if (x.com) return;
    x.mem.push(word); x.mem.shift();
    var k = 0, i;
    for (i = 0; i < x.mem.length; i++) k += x.mem[i];
    x.say = k * 2 > x.mem.length ? 1 : 0;                  // an agent says what it heard most often
  }

  function normsStep(s) {
    var a = s.a, N = a.length, i = Math.floor(s.r() * N), j = Math.floor(s.r() * (N - 1));
    if (j >= i) j++;
    var wi = a[i].say, wj = a[j].say;                      // two agents meet, each says its norm
    hear(a[i], wj); hear(a[j], wi);
    s.last = [i, j]; s.ok = wi === wj; s.steps++;
  }

  // Share of agents that use the new norm. freeOnly = count only the agents that can change.
  function normsShare(s, freeOnly) {
    var c = 0, t = 0, i;
    for (i = 0; i < s.a.length; i++) {
      if (freeOnly && s.a[i].com) continue;
      t++; if (s.a[i].say === 1) c++;
    }
    return t ? c / t : 0;
  }

  /* ---------- Slide 13: the three questions ---------- */

  // ans: three answers, each 'yes', 'no' or null. Returns 0..3 for the texts s13.v0..s13.v3.
  function verdict(ans) {
    var yes = 0, done = 0, k;
    for (k = 0; k < 3; k++) { if (ans[k]) done++; if (ans[k] === 'yes') yes++; }
    if (done < 3) return 0;
    if (ans[0] === 'no') return 1;      // a job that cannot be split cannot be "fixed": use one agent instead
    return yes === 3 ? 3 : (yes === 2 ? 2 : 1);
  }

  root.SIM = {
    rng: rng, FLOCK: FLOCK,
    flockInit: flockInit, flockStep: flockStep, flockOrder: flockOrder,
    VIEW: VIEW, viewInit: viewInit, viewShare: viewShare,
    ROAD: ROAD, roadInit: roadInit, roadStep: roadStep, roadMinGap: roadMinGap, roadMeanSpeed: roadMeanSpeed, ROAD_VIEW: ROAD_VIEW, roadView: roadView,
    SEARCH: SEARCH, searchInit: searchInit, searchStep: searchStep, searchCell: cellXY,
    EPI: EPI, epiInit: epiInit, epiStep: epiStep,
    RUMOUR: RUMOUR, rumourInit: rumourInit, rumourStep: rumourStep, rumourShare: rumourShare,
    NORMS: NORMS, normsInit: normsInit, normsStep: normsStep, normsShare: normsShare,
    verdict: verdict
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
