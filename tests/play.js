/* Uzun oyun denemesi: şehri gerçek bir oyuncu gibi büyüten bot. Dönem dönem tablo basar.
   Kullanım: node tests/play.js [bitiş yılı] [harita] [tohum] [başlangıç yılı] */
const V = require('../src/engine.js');
function play(opts) {
  const G = V.newGame({ seed: opts.seed || 7, map: opts.map || 'river', year: opts.start || 1850 });
  const N = G.N, I = (x, y) => y * N + x, ry = G.entry.y, X = (i) => i % N, Y = (i) => (i / N) | 0;
  const land = (i) => (G.t[i] === V.T_GRASS || G.t[i] === V.T_FOREST) && G.own[i];
  const free = (i) => land(i) && !G.r[i] && !G.rl[i] && !G.sv[i] && !G.z[i];
  let gx = 12; while (!V.apply(G, 'gov', [I(gx, ry - 2)]).done && gx < 40) gx++;
  const cx = gx + 8, cy = ry, dist = (i) => Math.abs(X(i) - cx) + Math.abs(Y(i) - cy);
  // Yol ızgarası: yatay sokaklar 3 sırada bir, dikeyler 12 sütunda bir; şehir büyüdükçe genişler
  let R = 0;
  const grow = () => {
    R += 3; const cells = [];
    for (let y = cy - R; y <= cy + R; y += 3) for (let x = Math.max(5, cx - 8 - R); x <= Math.min(N - 2, cx + 6 + R); x++) if (y > 0 && y < N) cells.push(I(x, y));
    for (let x = cx - 6; x <= Math.min(N - 2, cx + 6 + R); x += 12) for (let y = Math.max(1, cy - R); y <= Math.min(N - 2, cy + R); y++) cells.push(I(x, y));
    for (let x = cx - 18; x >= Math.max(5, cx - 8 - R); x -= 12) for (let y = Math.max(1, cy - R); y <= Math.min(N - 2, cy + R); y++) cells.push(I(x, y));
    const want = [...new Set(cells)].filter(i => !G.r[i] && land(i) && !G.sv[i] && !(G.z[i] && G.lv[i]) && !G.rl[i]);
    if (!want.length) return 0;
    if (V.quote(G, 'road', want).cost > G.money * 0.7) { R -= 3; return -1; }      // para birikince
    V.apply(G, 'road', want); return want.length;
  };
  V.apply(G, 'road', Array.from({ length: 34 }, (_, k) => I(5 + k, ry)).filter(i => land(i))); grow();
  const lots = () => { const c = V.cache(G), r = []; for (let i = 0; i < N * N; i++) if (c.served[i] && free(i)) r.push(i); return r; };
  const put = (k, score, tries = 400) => {      // en iyi yere kur
    const d = V.SVD[k], big = (d.w || 1) * (d.h || 1) > 1; let L = lots().map(i => [score ? score(i) : -dist(i), i]).sort((a, b) => b[0] - a[0]).slice(0, tries);
    for (const [, i] of L) { const xs = big ? [i, i - (d.w - 1), i - N * (d.h - 1), i - (d.w - 1) - N * (d.h - 1)] : [i]; for (const j of xs) { if (j < 0) continue; const q = V.quote(G, k, [j]); if (!q.err && q.ok.length && !q.bad.length && q.ok.some(t => V.cache(G).served[t])) { if (q.cost > G.money) return false; return !!V.apply(G, k, [j]).done; } } }
    return false;
  };
  // Kaynağa yol: en yakın uygun kareye karadan en kısa yolu çek ve ocağı kur
  const mine = (k) => {
    const d = V.SVD[k], c = V.cache(G), prev = new Int32Array(N * N).fill(-2), q = [];
    for (let i = 0; i < N * N; i++) if (c.net[i]) { prev[i] = -1; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h]; for (const j of V.neigh4(G, i)) if (prev[j] === -2 && free(j)) {
      prev[j] = i; if (V.resourceFactor(G, j, d.need) >= 0.6) { const path = []; let t = i; while (prev[t] !== -1) { path.push(t); t = prev[t]; } const cost = path.length * 20 + d.cost; if (path.length > 22 || cost > G.money) return false; if (path.length) V.apply(G, 'road', path); return !!V.apply(G, k, [j]).done; }
      q.push(j); } }
    return false;
  };
  const year = () => V.yearOf(G), rows = [], events = []; let taskLog = [];
  const has = (k) => V.cache(G).cnt[k] || 0, act = (k) => V.cache(G).act[k] || 0;
  const cover = (key) => { const f = V.SVD[key].cover, r = V.SVD[key].radius || 6; return (i) => { const c = V.cache(G); let s = 0; const x0 = X(i), y0 = Y(i); for (let y = Math.max(0, y0 - r); y <= Math.min(N - 1, y0 + r); y++) for (let x = Math.max(0, x0 - r); x <= Math.min(N - 1, x0 + r); x++) if (G.pop[I(x, y)] && !c[f][I(x, y)]) s += G.pop[I(x, y)]; return s; }; };
  // Yer kalmadıysa düşük değerli bir blok yıkılıp yerine kurulur (oyuncunun yapacağı kentsel dönüşüm)
  const must = (k, score) => {
    if (put(k, score, 600)) return true; const d = V.SVD[k], w = d.w || 1, h = d.h || 1; if (G.money < d.cost + 300) return false;
    let best = null, bs = 1e9;
    for (let y = 1; y < N - h; y++) for (let x = 1; x < N - w; x++) { let v = 0, ok = true, sv = false; for (let b = y; b < y + h && ok; b++) for (let a = x; a < x + w; a++) { const i = I(a, b), code = G.sv[i], kk = V.CODE2KEY[code]; if (!land(i) || G.r[i] || G.rl[i] || (code && !['fayton', 'atolye', 'marangoz', 'dokum', 'lumber'].includes(kk))) { ok = false; break; } v += G.z[i] === 1 ? G.pop[i] * 2 : G.z[i] ? 12 : code ? 15 : 0; if (V.cache(G).served[i]) sv = true; } if (ok && sv && v - (score ? Math.min(20, score(I(x, y)) / 40) : 0) < bs) { bs = v - (score ? Math.min(20, score(I(x, y)) / 40) : 0); best = [x, y]; } }
    if (!best) return false; const cells = []; for (let b = best[1]; b < best[1] + h; b++) for (let a = best[0]; a < best[0] + w; a++) if (!free(I(a, b))) cells.push(I(a, b));
    if (cells.length) V.apply(G, 'bulldoze', cells); return !!V.apply(G, k, [I(best[0], best[1])]).done;
  };
  const upAll = (keys, keep) => { for (const k of keys) { for (let i = 0; i < N * N; i++) if (G.sv[i] && V.CODE2KEY[G.sv[i]] === k) { const u = V.upInfo(G, i); if (u && u.lv < u.max && G.money > u.cost + keep) { if (V.upgrade(G, i).done) return true; } } } return false; };
  let prevDone = 0;
  for (let m = 0; year() < opts.end; m++) {
    for (let d = 0; d < 30; d++) V.step(G);
    for (const e of G.msgs) if (['fire', 'flood', 'plague', 'late', 'projDone', 'debt', 'nocoal'].includes(e.k)) events.push([year(), e.k, e.text.slice(0, 60)]);
    G.msgs = [];
    let T = V.totals(G), c = V.cache(G); const keep = 300 + T.P * 0.3;
    if (T.P > 40 || m > 6 || m < 3) {
      const L = lots().sort((a, b) => dist(a) - dist(b));
      const emptyZ = (z) => c.zones[z].filter(i => c.served[i] && !G.lv[i]).length;
      const n = Math.ceil(4 + T.P / 60);
      const clean = L.filter(i => !c.dirt[i]);
      if (T.dRes > 0 && emptyZ(1) < n) V.apply(G, 'res', clean.slice(0, Math.min(n, G.money / 6 | 0)));
      const L2 = lots().sort((a, b) => dist(b) - dist(a));
      if (T.dFarm > 0 && emptyZ(2) < n && !(T.P >= 300 && G.money > 2500 + keep)) V.apply(G, 'farm', L2.slice(0, Math.min(n, G.money / 6 | 0)));
      if (T.dFarm > 60 && T.P >= 300 && G.money > 2500 + keep) put('ranch', i => dist(i));
      const L3 = lots().filter(i => !c.dirt[i]).sort((a, b) => dist(a) - dist(b));
      if (T.dCom > 0 && emptyZ(3) < 2 + n / 4) V.apply(G, 'com', L3.slice(0, 2 + n / 4 | 0));
      if (lots().length < 14 + T.P / 80 && G.money > 600) { if (grow() === 0) { if (G.money > V.landPrice(G) + keep) { const a = G.areas.filter(a => !a.own).sort((p, q) => Math.hypot(p.x + 16 - cx, p.y + 16 - cy) - Math.hypot(q.x + 16 - cx, q.y + 16 - cy))[0]; if (a && V.apply(G, 'buy', [I(a.x + 1, a.y + 1)]).done) R = Math.max(0, R - 21); } } }
    }
    T = V.totals(G); c = V.cache(G);
    const need = [['fountain', 'water', 25, .9], ['police', 'police', 180, .85], ['school', 'school', 220, .85], ['clinic', 'clinic', 300, .85], ['fire', 'fire', 250, .85], ['square', 'square', 150, .8], ['tiyatro', 'fun', 450, .6]];
    for (const [k, f, p, lim] of need) if (T.P > p && T.cov[f] < lim && G.money > V.SVD[k].cost + keep * 0.6) put(k, cover(k), 30);
    const yr = year();
    if (yr >= 1932 && T.P > 3000 && G.money > 1e4) { if (T.cov.clinic < 0.92) must('hospital', cover('hospital')); if (T.cov.school < 0.92) must('lyceum', cover('lyceum')); }
    const farms = c.zones[2].filter(i => !c.mill[i] && G.lv[i] > 0); if (farms.length > 14 && G.money > 240 + keep * 0.4) put('mill', (i) => farms.reduce((a, j) => a + ((X(i) - X(j)) ** 2 + (Y(i) - Y(j)) ** 2 <= 26 ? 1 : 0), 0), 9999);
    if (T.P > 300 && T.cov.transit < 0.75 && G.money > 2000 + keep) { const k = yr >= 1975 && G.money > 8000 ? 'metro' : yr >= 1930 ? 'bus' : yr >= 1895 ? 'tram' : 'fayton'; if (k === 'metro') must(k, cover(k)); else put(k, (i) => { let mn = 99; for (let j = 0; j < N * N; j++) if (G.sv[j] === V.SVD[k].code) mn = Math.min(mn, Math.abs(X(i) - X(j)) + Math.abs(Y(i) - Y(j))); return mn === 99 ? -dist(i) : mn > V.SVD[k].route ? -999 : cover('metro')(i) + (mn > 6 ? 50 : 0); }, 40); }
    // iş: boş konut varken ve işsiz yokken yeni işyeri
    const opts2 = [['quarry', 0], ['lumber', 0], ['coal', 0], ['iron', 0], ['atolye', 150], ['marangoz', 250], ['dokum', 300], ['factory', 600], ['sanayi', 2500], ['tech', 3000], ['lojistik', 4000], ['cement', 500]];
    if (T.unAll < T.P * 0.03 && T.vac.i < 20 + T.P * 0.03) {
      const cand = opts2.filter(([k, p]) => T.P >= p && (!V.SVD[k].year || yr >= V.SVD[k].year) && G.money > V.SVD[k].cost + keep).sort((a, b) => (has(a[0]) / 1) - (has(b[0]) / 1));
      for (const [k] of cand.slice(0, 4)) if (V.SVD[k].need ? mine(k) : (['factory', 'sanayi', 'tech', 'lojistik', 'cement'].includes(k) ? must(k) : put(k, (i) => dist(i) * 0.5, 600))) break;
    }
    if (yr >= 1890 && T.power < 0.98 && T.P > 200) { const k = yr >= 2060 && G.money > 7e4 ? 'fusion' : yr >= 1975 && T.puse > 5000 && G.money > 2e4 ? 'nuclear' : yr >= 1955 && G.money > 6000 ? 'gas' : 'power'; if (G.money > V.SVD[k].cost + keep) must(k); }
    if (yr >= 1898 && T.waste < 0.98 && T.P > 200) { const k = yr >= 1985 && G.money > 7000 ? 'recycle' : 'dump'; if (G.money > V.SVD[k].cost + keep) must(k); }
    for (const k of ['han', 'gozcu', 'tapinak', 'saha', 'hippo', 'avm']) if (!has(k) && T.P >= (V.SVD[k].minP || 0) * 1.2 && yr >= (V.SVD[k].year || 0) && G.money > V.SVD[k].cost * 1.5 + keep) { put(k); break; }
    G.buy = G.buy || {}; const p = V.projOf(G);
    for (const k of V.RES) { const u = { komur: act('factory') * 8 + act('dokum') * 4 + act('power') * 20, demir: act('factory') * 8 + act('dokum') * 3, kereste: act('marangoz') * 6 }[k] || 0; const short = p && p.needs[k] ? Math.max(0, p.needs[k] - G.proj.got[k]) : 0; const made = G.made[k] || 0; G.buy[k] = G.money > 1500 + keep ? Math.max(0, Math.round(u - made + Math.min(short, Math.max(0, G.money - 2000) / 40))) : 0; }
    if (G.proj && !G.proj.site && must('site')) taskLog.push([p.id, yr]);
    if (G.proj && G.proj.site && G.money > keep) { for (const k in p.needs) if (k !== 'para') V.invest(G, k); if (G.proj && G.money > p.needs.para * 0.3 + keep) V.invest(G, 'para'); }
    if (G.money > 6000 + keep * 3) { for (let k = 0; k < 3; k++) upAll(['school', 'clinic', 'police', 'fire', 'fountain', 'square', 'factory', 'atolye', 'dokum', 'marangoz', 'tram', 'bus', 'tech', 'sanayi', 'quarry', 'iron', 'coal', 'power', 'dump', 'ranch'], 5000 + keep * 3); }
    if (G.tr && G.tr.pen > 0.1 && G.money > 4000 + keep) { const cc = V.cache(G); if (!cc.jam) V.traffic(G, cc); const bad = []; for (let i = 0; i < N * N; i++) if (cc.jam[i] > 0.9) bad.push(i); const q = V.quote(G, 'roadup', bad); if (q.ok.length && q.cost < G.money * 0.5) V.apply(G, 'roadup', q.ok); else if (q.ok.length) V.apply(G, 'roadup', q.ok.slice(0, Math.max(1, G.money * 0.3 / 170 | 0))); }
    { const u = !process.env.NOFARM && V.farmUp(G); if (u && u.n && u.full < G.money * 0.35 - keep) V.farmUp(G, null, true); }
    G.opt.renew = 1;      // eskiyen binalar kendiliğinden yenilensin
    if (G.money < 200 && G.taxRate < 14) G.taxRate++; else if (G.money > 2500 + keep && G.taxRate > 10) G.taxRate--;
    if (opts.hook) opts.hook(G, m);
    if (year() % (opts.every || 10) === 0 && V.dateOf(G).month === 0) {
      const L = G.last, s = (o, ...ks) => Math.round(ks.reduce((a, k) => a + (o[k] || 0), 0));
      rows.push({ yil: year(), nufus: T.P, mutlu: Math.round(V.avgHap(G)), hazine: Math.round(G.money), net: Math.round(L.net), vergi: s(L.inc, 'taxC', 'taxI', 'taxE', 'taxO', 'taxV', 'taxCom'), gida: s(L.inc, 'trade'), satis: s(L.inc, 'sales'), turizm: s(L.inc, 'tourism', 'tickets'), fabrika: s(L.inc, 'factory'), gider: s(L.exp, 'roads', 'bridges', 'gov', 'services'), bolge: Math.round(G.reg), issiz: T.unAll, dR: T.dRes, dF: T.dFarm, dC: T.dCom, trafik: G.tr ? G.tr.pen : 0, arazi: G.bought, gorev: G.done.length });
    }
  }
  return { G, rows, events, taskLog };
}
module.exports = { play };
if (require.main === module) {
  const [end, map, seed, start] = process.argv.slice(2);
  const fs = require('fs'), snaps = (process.env.SNAP || '').split(',').filter(Boolean).map(Number), hook = (G) => { const y = V.yearOf(G); if (snaps.includes(y) && V.dateOf(G).month === 5) fs.writeFileSync((process.env.SNAPDIR || '.') + '/' + (map || 'river') + y + '.txt', V.serialize(G)); };
  const t0 = Date.now(), r = play({ hook, every: +(process.env.EVERY || 10), end: +(end || 1950), map, seed: +(seed || 7), start: +(start || 1850) });
  console.table(r.rows); if (process.env.DBG) console.log(r.events.slice(0, 40));
  console.log('görevler:', r.G.done.map(d => d.id + ' ' + d.year + (d.late ? ' GEÇ' : '')).join(', '));
  const cnt = {}; for (const e of r.events) cnt[e[1]] = (cnt[e[1]] || 0) + 1; console.log('olaylar:', JSON.stringify(cnt), 'süre', ((Date.now() - t0) / 1000).toFixed(0) + ' sn');
  const T = V.totals(r.G); console.log('gruplar', r.G.grp, 'kapsam', Object.fromEntries(Object.entries(T.cov).map(([k, v]) => [k, +v.toFixed(2)])), 'güç', T.power, 'çöp', T.waste);
  console.log('etkenler (esnaf)', JSON.stringify(r.G.hf.e)); console.log('bina', JSON.stringify(V.cache(r.G).cnt));
}
