// Tests for the simulation cores (src/sims.js). Run: node test_sims.mjs
// The demos are illustrations. These tests check that each demo shows the effect that the slide explains.
import './src/sims.js';

const S = globalThis.SIM;
let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '   [' + detail + ']' : ''));
  if (!ok) failed++;
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const fx = (a) => a.map((x) => x.toFixed(2)).join(' ');

if (!S) {
  console.log('FAIL  src/sims.js does not define SIM');
  process.exit(1);
}

// 1. Flock (slide 2)
{
  const seeds = [1, 2, 3];
  const ordered = seeds.map((seed) => {
    const f = S.flockInit({ seed });
    for (let i = 0; i < 700; i++) S.flockStep(f);
    return S.flockOrder(f);
  });
  check('flock: the three rules give an ordered group', Math.min(...ordered) > 0.8, 'order ' + fx(ordered));

  const noRules = seeds.map((seed) => {
    const f = S.flockInit({ seed });
    for (let i = 0; i < 700; i++) S.flockStep(f);
    f.rules.coh = f.rules.sep = f.rules.ali = false;
    for (let i = 0; i < 500; i++) S.flockStep(f);
    return S.flockOrder(f);
  });
  check('flock: with all rules off, the order is lost', Math.max(...noRules) < 0.5, 'order ' + fx(noRules));

  const noAlign = seeds.map((seed) => {
    const f = S.flockInit({ seed });
    for (let i = 0; i < 700; i++) S.flockStep(f);
    f.rules.ali = false;
    for (let i = 0; i < 500; i++) S.flockStep(f);
    return S.flockOrder(f);
  });
  check('flock: without "fly the same way", the order is lost', Math.max(...noAlign) < 0.5, 'order ' + fx(noAlign));

  const f = S.flockInit({ seed: 4 });
  for (let i = 0; i < 300; i++) S.flockStep(f);
  check('flock: every bird stays inside the world', f.b.every((p) => p.x >= 0 && p.x <= f.w && p.y >= 0 && p.y <= f.h));
}

// 2. Road (slide 6)
{
  function run(agents, seed) {
    const r = S.roadInit({ seed, agents });
    for (let i = 0; i < 2500; i++) S.roadStep(r);
    const h0 = r.hardTotal;
    let minGap = 1e9, v = 0, k = 0, lowered = false;
    for (let i = 0; i < 7000; i++) {
      S.roadStep(r);
      minGap = Math.min(minGap, S.roadMinGap(r));
      if (i % 10 === 0) { v += S.roadMeanSpeed(r); k++; }
      if (r.lim.some((x) => x < S.ROAD.VMAX - 0.1)) lowered = true;
    }
    return { hard: r.hardTotal - h0, minGap, speed: v / k, lowered };
  }
  const off = [1, 2, 3].map((s) => run(false, s));
  const on = [1, 2, 3].map((s) => run(true, s));
  const hOff = mean(off.map((x) => x.hard)), hOn = mean(on.map((x) => x.hard));
  check('road: without agents, drivers brake hard often', Math.min(...off.map((x) => x.hard)) >= 15, 'hard brakes ' + off.map((x) => x.hard));
  check('road: with agents, hard brakes fall by more than 40%', hOn < 0.6 * hOff, 'off ' + hOff.toFixed(1) + ' on ' + hOn.toFixed(1));
  check('road: no car hits another car', off.concat(on).every((x) => x.minGap > 0), 'min gap ' + fx(off.concat(on).map((x) => x.minGap)));
  check('road: agents lower some speed limits', on.every((x) => x.lowered));
  check('road: with agents off, all signs keep the top limit', off.every((x) => !x.lowered));
  check('road: traffic keeps moving in both cases', off.concat(on).every((x) => x.speed > 4), 'mean speed m/s ' + fx(off.concat(on).map((x) => x.speed)));
}

// 2a. Crushed cars (slide 6): a driver who does not watch the road hits the jam. Same warm-up as the demo.
{
  const run = (agents, seed) => {
    const r = S.roadInit({ seed, agents, n: 28 });
    for (let i = 0; i < 2500; i++) S.roadStep(r);
    r.crash = true; r.nextBlind = r.tick + 80;
    const speeds = []; let stopped = 0, wrecked = 0, before = 0;
    for (let i = 0; i < 6000; i++) {
      S.roadStep(r);
      if (r.crashTotal > before) { speeds.push(r.crashes[r.crashes.length - 1].kmh); before = r.crashTotal; }
      if (r.cars.some((c) => c.wreck > 0)) wrecked++;
      stopped = Math.max(stopped, r.cars.filter((c) => c.wreck > 0).length);
    }
    return { crashes: r.crashTotal, speeds, wrecked, maxWreck: stopped, minGap: S.roadMinGap(r) };
  };
  const off = [1, 2, 3].map((sd) => run(false, sd)), on = [1, 2, 3].map((sd) => run(true, sd));
  check('crash: without agents, cars crash in 10 minutes', off.every((x) => x.crashes >= 5), 'crashes ' + off.map((x) => x.crashes));
  check('crash: the first hits happen at about 110 km/h', off.every((x) => Math.max(...x.speeds) >= 105), 'top speeds ' + off.map((x) => Math.max(...x.speeds)));
  check('crash: with agents, there are no crashes', on.every((x) => x.crashes === 0), 'crashes ' + on.map((x) => x.crashes));
  check('crash: each crash makes exactly two crushed cars', off.every((x) => x.maxWreck === 2), 'max ' + off.map((x) => x.maxWreck));
  check('crash: the wrecks are removed again (traffic is not blocked for ever)', off.every((x) => x.wrecked < 6000 * 0.8), 'share ' + off.map((x) => (x.wrecked / 6000).toFixed(2)));
  const plain = S.roadInit({ seed: 1, agents: false, n: 28 });
  for (let i = 0; i < 6000; i++) S.roadStep(plain);
  check('crash: it is off by default (no crashes, no change for the other tests)', plain.crashTotal === 0 && !plain.cars.some((c) => c.blind || c.wreck > 0));
}

// 2b. The road picture (slide 6): a part of a highway with curves, not a ring.
// SIM.roadView(metre) gives the point {x, y, a} of that metre on the 856x400 canvas (a = driving direction),
// or null when the metre is outside the picture.
{
  const ok = typeof S.roadView === 'function';
  check('road view: the helper exists', ok);
  if (ok) {
    const P = S.ROAD, W = 856, H = 400, pts = [];
    for (let m = 0; m < P.L; m += 5) pts.push(S.roadView(m));
    const vis = pts.filter(Boolean);
    check('road view: the visible road stays on the canvas (it may start and end just outside the edges)',
      vis.every((p) => p.x >= -40 && p.x <= W + 40 && p.y >= 10 && p.y <= H - 10));
    check('road view: the picture shows one part of the road, so cars enter at the left and leave at the right',
      vis.length > 0.3 * pts.length && vis.length < pts.length && vis[0].x < 0 && vis[vis.length - 1].x > W);
    let mono = true, cont = true, dirOk = true;
    for (let m = 5; m < P.L; m += 5) {
      const a = S.roadView(m - 5), b = S.roadView(m);
      if (!a || !b) continue;
      if (b.x <= a.x) mono = false;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (Math.abs(d - 5 * S.ROAD_VIEW.PXM) > 0.15 * 5 * S.ROAD_VIEW.PXM) cont = false;
      let da = Math.atan2(b.y - a.y, b.x - a.x) - b.a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 0.12) dirOk = false;
    }
    check('road view: cars go from left to right and never turn back', mono);
    check('road view: one metre is the same length everywhere on the picture (no jumps)', cont);
    check('road view: the direction a of each point follows the road', dirOk);
    const ys = vis.map((p) => p.y), as = vis.map((p) => p.a);
    check('road view: the road curves (it goes up and down, its direction changes)',
      Math.max(...ys) - Math.min(...ys) > 60 && Math.max(...as) - Math.min(...as) > 0.5,
      'y ' + Math.round(Math.min(...ys)) + '..' + Math.round(Math.max(...ys)));
    check('road view: the slow zone and the 240 m before it are visible', [P.ZONE_A - 240, P.ZONE_A, P.ZONE_B].every((m) => S.roadView(m)));
    const signs = [];
    for (let k = 0; k < P.NSIGN; k++) { const p = S.roadView(k * P.L / P.NSIGN); if (p && p.x > 40 && p.x < W - 40) signs.push(k); }
    check('road view: at least 4 sign agents stand inside the picture', signs.length >= 4, 'signs ' + signs.join(','));
    check('road view: the sign just before the slow zone is visible', signs.includes(Math.floor(P.ZONE_A / (P.L / P.NSIGN))));
  }
}

// 3. Drone search (slide 7)
{
  const six = [], one = [];
  let found6 = 0, sameTarget = true;
  for (let seed = 1; seed <= 40; seed++) {
    const a = S.searchInit({ seed, n: 6 });
    let i = 0;
    while (!a.found && i < 2000) { S.searchStep(a); i++; }
    if (a.found) found6++;
    six.push(i);
    const b = S.searchInit({ seed, n: 1 });
    if (a.tx !== b.tx || a.ty !== b.ty) sameTarget = false;
    i = 0;
    while (!b.found && i < 8000) { S.searchStep(b); i++; }
    one.push(i);
  }
  check('search: six drones find the target in at least 90% of runs', found6 >= 36, found6 + ' of 40');
  check('search: six drones need less than half the time of one drone', median(six) < 0.5 * median(one), 'median steps: six ' + median(six) + ', one ' + median(one));
  check('search: the same seed hides the target in the same place', sameTarget);
}

// 4. Epidemic (slide 8)
{
  function run(home, seed) {
    const e = S.epiInit({ seed, home });
    let i = 0;
    while (!e.done && i < 8000) { S.epiStep(e); i++; }
    return e;
  }
  const seeds = [1, 2, 3, 4, 5];
  const r0 = seeds.map((s) => run(0, s)), r6 = seeds.map((s) => run(0.6, s));
  const p0 = mean(r0.map((e) => e.peak)), p6 = mean(r6.map((e) => e.peak));
  const n = r0[0].d.length;
  check('epidemic: with nobody at home, many are sick at the same time', p0 > 0.3 * n, 'peak ' + p0.toFixed(0) + ' of ' + n);
  check('epidemic: 60% at home lowers the peak by more than 30%', p6 < 0.7 * p0, 'peak ' + p6.toFixed(0) + ' against ' + p0.toFixed(0));
  check('epidemic: every run ends', r0.concat(r6).every((e) => e.done));
  check('epidemic: the total is never below the peak', r0.concat(r6).every((e) => e.total >= e.peak));
}

// 5. Rumour (slide 9)
{
  const without = [], withBots = [];
  for (let seed = 1; seed <= 6; seed++) {
    const a = S.rumourInit({ seed, bots: false });
    for (let i = 0; i < 2500; i++) S.rumourStep(a);
    without.push(S.rumourShare(a));
    const b = S.rumourInit({ seed, bots: true });
    for (let i = 0; i < 2500; i++) S.rumourStep(b);
    withBots.push(S.rumourShare(b));
  }
  check('rumour: without fake accounts it stays with a few people', Math.max(...without) <= 0.1, 'share ' + fx(without));
  check('rumour: with fake accounts most real people believe it', Math.min(...withBots) >= 0.6, 'share ' + fx(withBots));
  const c = S.rumourInit({ seed: 1, bots: true });
  check('rumour: fake accounts are not counted as real people', c.p.length === S.rumourInit({ seed: 1, bots: false }).p.length && c.bots.length > 0);
}

// 6. Norms (slide 10)
{
  function run(committed, seed) {
    const s = S.normsInit({ seed, committed });
    for (let i = 0; i < 6000; i++) S.normsStep(s);
    return S.normsShare(s, true);
  }
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const none = seeds.map((s) => run(0, s)), low = seeds.map((s) => run(2, s)), high = seeds.map((s) => run(10, s));
  check('norms: with no committed agents, the old norm stays', Math.max(...none) === 0);
  check('norms: 2 of 24 committed agents (8%) do not flip the group', Math.max(...low) < 0.2, 'share ' + fx(low));
  check('norms: 10 of 24 committed agents (42%) flip the group', Math.min(...high) > 0.9, 'share ' + fx(high));
  const s = S.normsInit({ seed: 1, committed: 6 });
  check('norms: the group has 24 agents and 6 are committed', s.a.length === 24 && s.a.filter((x) => x.com).length === 6);
}

// 7. One agent's view (slide 3). The demo uses SIM.viewInit, so this test checks what the audience sees.
// The slide says "each agent sees only a small part", so the circle must hold a small part of the group.
{
  const ok = typeof S.viewInit === 'function' && typeof S.viewShare === 'function';
  check('view: the demo helpers exist', ok);
  if (ok) {
    const s = S.viewInit(), shares = [];
    for (let t = 1; t <= 4800; t++) { S.flockStep(s); if (t % 40 === 0) shares.push(S.viewShare(s)); }   // 120 s at 40 steps a second
    check('view: the agent sees under 30% of the others on average (120 s, demo settings)', mean(shares) < 0.3, 'mean share ' + mean(shares).toFixed(2));
    check('view: the agent is not alone most of the time (it has neighbours to talk to)', shares.filter((x) => x > 0).length > 0.5 * shares.length, shares.filter((x) => x > 0).length + ' of ' + shares.length + ' seconds');
  }
}

// 8. The three questions (slide 13). Result 0..3 picks the text s13.v0..s13.v3:
// 0 = not all answered, 1 = do not use a swarm, 2 = not yet (fix the missing point), 3 = good candidate.
{
  const ok = typeof S.verdict === 'function';
  check('verdict: the helper exists', ok);
  if (ok) {
    check('verdict: an open question gives "answer the three questions"', S.verdict(['yes', null, 'yes']) === 0);
    check('verdict: three times yes gives "good candidate"', S.verdict(['yes', 'yes', 'yes']) === 3);
    check('verdict: no measure, the rest yes, gives "not yet"', S.verdict(['yes', 'no', 'yes']) === 2);
    check('verdict: no responsible person, the rest yes, gives "not yet"', S.verdict(['yes', 'yes', 'no']) === 2);
    check('verdict: the contract example (no, no, yes) gives "do not use a swarm"', S.verdict(['no', 'no', 'yes']) === 1);
    check('verdict: a job that cannot be split gives "do not use a swarm", even with two yes', S.verdict(['no', 'yes', 'yes']) === 1, 'got ' + S.verdict(['no', 'yes', 'yes']));
  }
}

console.log(failed ? '\n' + failed + ' TEST(S) FAILED' : '\nALL SIM TESTS PASSED');
process.exit(failed ? 1 : 0);
