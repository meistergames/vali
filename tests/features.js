/* Yeni özelliklerin işlevsel testi: üretim, hizmet kapsaması, görev akışı, eski kayıt taşıma. */
const V = require('../src/engine.js');
const assert = (c, m) => { if (!c) { console.error('HATA: ' + m); process.exit(1); } };
const G = V.newGame({ seed: 11 }); G.own.fill(1);
const N = G.N, I = (x, y) => y * N + x, ry = G.entry.y;
// Valilik ve dış yola bağlantı
let gx = 12; const land = (x, y) => G.t[I(x, y)] === 0 || G.t[I(x, y)] === 2;
while (![[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => land(gx + a, ry - 2 + b))) gx++;
assert(V.apply(G, 'gov', [I(gx, ry - 2)]).done, 'valilik');
const road = []; for (let x = 5; x < gx + 3; x++) road.push(I(x, ry)); V.apply(G, 'road', road);
assert(V.cache(G).outside, 'dış yol bağlantısı');
// Yatak sayısı
const coal = G.dep.filter(d => d === V.D_COAL).length, iron = G.dep.filter(d => d === V.D_IRON).length;
assert(coal >= 4 && iron >= 3, 'yataklar: ' + coal + '/' + iron);
// Bir yatağa yol çek: BFS ile karadan bir kömür yatağının yanına
function pathTo(target) {
  const prev = new Map([[I(gx + 2, ry), -1]]), q = [I(gx + 2, ry)];
  while (q.length) { const i = q.shift(); if (V.neigh4(G, i).some(j => target(j))) { const p = []; let k = i; while (k !== -1) { p.push(k); k = prev.get(k); } return p; }
    for (const j of V.neigh4(G, i)) if (!prev.has(j) && G.t[j] !== V.T_ROCK && G.t[j] !== V.T_WATER || (!prev.has(j) && G.t[j] === V.T_WATER)) { if (G.t[j] === V.T_ROCK) continue; prev.set(j, i); q.push(j); } }
  return null;
}
G.money = 1e6;
const p = pathTo(j => G.dep[j] === V.D_COAL);
assert(p, 'kömüre yol bulunmalı');
V.apply(G, 'road', p.filter(i => !G.r[i]));
const end = p[0], spot = V.neigh4(G, end).find(j => G.t[j] !== V.T_ROCK && G.t[j] !== V.T_WATER && !G.r[j] && V.resourceFactor(G, j, 'coal') > 0)
  || [end - N - 1, end - N + 1, end + N - 1, end + N + 1].find(j => j >= 0 && G.t[j] !== V.T_ROCK && G.t[j] !== V.T_WATER && !G.r[j] && V.resourceFactor(G, j, 'coal') > 0);
assert(spot != null, 'kömür ocağı yeri');
const r = V.apply(G, 'coal', [spot]); assert(r.done, 'kömür ocağı kurulmalı: ' + JSON.stringify(V.quote(G, 'coal', [spot])));
// Yerleşim: işçi gelsin
const res = []; for (let y = ry - 3; y <= ry + 3; y++) for (const x of [gx - 2, gx - 3]) if (y !== ry) res.push(I(x, y));
const side = []; for (let y = ry - 4; y <= ry + 4; y++) if (y !== ry) side.push(I(gx - 1, y), I(gx - 4, y));
V.apply(G, 'road', side); V.apply(G, 'res', res);
for (let d = 0; d < 30 * 14; d++) V.step(G);
assert(G.res.komur > 0, 'kömür üretilmeli: ' + JSON.stringify(G.made));
assert(G.proj && V.PROJECTS[G.proj.i].id === 'aqueduct', '1851 görevi başlamalı');
// Karakol kapsaması memnuniyete girer
assert('safety' in G.hf.i, 'asayiş etkeni');
// Şantiye ve teslimat
let s2 = -1; for (let i = 0; i < N * N && s2 < 0; i++) { const q = V.quote(G, 'site', [i]); if (!q.bad.length && q.ok.length === 4 && q.ok.some(j => V.cache(G).served[j])) s2 = i; }
assert(s2 >= 0, 'şantiye yeri');
assert(V.apply(G, 'site', [s2]).done, 'şantiye kurulmalı');
G.money = 1e6;
for (let d = 0; d < 30 * 16; d++) { if (d % 30 === 0) { G.res.tas = 600; G.res.kereste = 600; } V.step(G); }
assert(G.done.length === 1 && G.fx.aqueduct, 'su kemeri bitmeli: ' + JSON.stringify(G.proj));
assert(G.sv[s2] === V.S_LANDMARK, 'anıt yerinde');
// Anıt çalışır: iş verir ve sağlık kapsaması sağlar
{ const c = V.cache(G); assert(c.svcJobs >= V.LANDMARK.aqueduct.jobs && c.clinic[s2], 'su idaresi iş ve sağlık vermeli'); }
// Kayıt: eski sürüm taşınır
const old = JSON.parse(V.serialize(G)); old.v = 1; delete old.dep; delete old.res; delete old.multi; delete old.proj; delete old.projNext; delete old.done; delete old.itibar; delete old.fx;
const up = V.deserialize(JSON.stringify(old));
assert(up && up.v === V.VERSION && Array.isArray(up.dep) && up.res && up.multi && up.projNext === 0, 'v1 kayıt taşınmalı');
for (let d = 0; d < 60; d++) V.step(up);
assert(up.proj, 'taşınan kayıtta görev başlamalı');
// --- 0.3: büyük yapılar, afetler, orman, demiryolu ---
{
  const H = V.newGame({ seed: 5 }); H.own.fill(1); const N2 = H.N, J = (x, y) => y * N2 + x, ry2 = H.entry.y;
  let g2 = 12; while (![[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => H.t[J(g2 + a, ry2 - 2 + b)] === 0)) g2++;
  V.apply(H, 'gov', [J(g2, ry2 - 2)]); const rr = []; for (let x = 5; x < g2 + 14; x++) rr.push(J(x, ry2)); V.apply(H, 'road', rr);
  H.money = 1e6;
  // Nüfus şartı: 300 kişi olmadan yuvarlak meydan yok
  const q0 = V.quote(H, 'bigsq', [J(g2 + 4, ry2 + 1)]);
  assert(!q0.ok.length && /300/.test(q0.err), 'yuvarlak meydan nüfus şartı: ' + q0.err);
  // Konut ve tarla ile nüfusu büyüt
  const side = []; for (let y = ry2 - 8; y <= ry2 + 8; y++) if (y !== ry2) for (const x of [g2 + 3, g2 + 8, g2 - 2]) side.push(J(x, y));
  V.apply(H, 'road', side);
  const resZ = [], farmZ = [];
  for (let y = ry2 - 8; y <= ry2 + 8; y++) if (y !== ry2) for (const x of [g2 + 2, g2 + 4, g2 + 7, g2 + 9]) (Math.abs(y - ry2) < 6 ? resZ : farmZ).push(J(x, y));
  for (let y = ry2 - 8; y <= ry2 + 8; y++) if (y !== ry2) for (const x of [g2 - 3, g2 - 1]) farmZ.push(J(x, y));
  V.apply(H, 'res', resZ); V.apply(H, 'farm', farmZ);
  for (const i of resZ.filter((_, k) => k % 9 === 4)) { const n = V.neigh4(H, i).find(j => !H.z[j] && !H.r[j] && H.t[j] !== 1); }
  // Çeşmeler
  for (let y = ry2 - 5; y <= ry2 + 5; y += 5) V.apply(H, 'fountain', [J(g2 + 5, y === ry2 ? y + 1 : y)]);
  for (let d = 0; d < 30 * 36; d++) V.step(H);
  const P2 = V.totals(H).P;
  assert(P2 > 200, '3 yılda nüfus: ' + P2);
  // Değirmen kurulursa kişi başı verim artar
  const y0 = V.totals(H).yieldPP;
  const millSpot = farmZ.map(i => V.neigh4(H, i).find(j => V.quote(H, 'mill', [j]).ok.length)).find(j => j != null);
  assert(millSpot != null && V.apply(H, 'mill', [millSpot]).done, 'değirmen kurulmalı');
  assert(V.totals(H).yieldPP > y0 * 1.1, 'değirmen verimi belirgin artırmalı');
  // Yangın: itfaiye yokken yayılır
  const before = H.lv.filter(Boolean).length;
  V.disasters(H, V.totals(H), V.cache(H), 'fire');
  assert(Object.values(H.mark).some(m => m.k === 'burn') && H.lv.filter(Boolean).length < before, 'yangın bina yakmalı');
  // Salgın nüfusu azaltır
  const p0 = V.totals(H).P; V.disasters(H, V.totals(H), V.cache(H), 'plague'); assert(V.totals(H).P < p0, 'salgın');
  // Risk göstergesi
  V.riskOf(H, V.totals(H), V.cache(H)); assert(H.risk && H.risk.fire >= 0 && 'flood' in H.risk, 'risk');
  // Orman kendini yeniler
  { let k = 0; for (let i = 0; i < N2 * N2 && k < 40; i++) if (H.t[i] === V.T_FOREST && !H.z[i] && V.neigh4(H, i).filter(j => H.t[j] === V.T_FOREST).length >= 2) { H.t[i] = V.T_GRASS; k++; } }   // ormanı kes
  const f0 = H.t.filter(t => t === V.T_FOREST).length; for (let d = 0; d < 30 * 12; d++) V.step(H);
  assert(H.t.filter(t => t === V.T_FOREST).length > f0, 'orman yenilenmeli');
  // Hipodrom bilet geliri ve mayıs yarışı
  { H.grp.i += 700; const keep = H.pop.slice(), kl = H.lv.slice(), kp = H.pg.slice();
    for (const i of V.cache(H).zones[1]) { H.lv[i] = 3; H.pg[i] = 1; H.pop[i] = 28; } V.touch(H);
    let hp = -1; for (let i = 0; i < N2 * N2 && hp < 0; i++) { const q = V.quote(H, 'hippo', [i]); if (q.ok.length === 12 && q.ok.some(j => V.cache(H).served[j])) hp = i; }
    if (hp >= 0 && V.apply(H, 'hippo', [hp]).done) {
      for (let d = 0; d < 30 * 13; d++) V.step(H);
      assert(H.last.inc.tickets > 0, 'hipodrom bilet geliri'); assert(H.raceUntil > 0, 'yarış günü olmalı');
      console.log('hipodrom bileti/ay', Math.round(H.last.inc.tickets));
    } else assert(false, 'hipodrom kurulamadı');
    H.grp.i -= 700; }
  // Kışla bütün haritada asayiş sağlar
  H.grp.i += 400; for (const i of resZ) H.pop[i] += 0;   // nüfus şartını zorla
  let bk = -1; for (let i = 0; i < N2 * N2 && bk < 0; i++) { const q = V.quote(H, 'barracks', [i]); if (q.ok.length === 6 && !q.bad.length) bk = i; }
  if (V.totals(H).P >= 500) { assert(bk >= 0 && V.apply(H, 'barracks', [bk]).done, 'kışla'); assert(V.cache(H).police.every(Boolean), 'kışla asayişi'); }
  // Demiryolu: görev bitince ray ve ana hat
  H.projNext = 1; H.proj = null; H.day = Math.max(H.day, (1861 - 1850) * 360);
  for (let d = 0; d < 60; d++) V.step(H);
  assert(H.proj && V.PROJECTS[H.proj.i].id === 'rail', 'demiryolu görevi');
  let st = -1; for (let i = 0; i < N2 * N2 && st < 0; i++) { const q = V.quote(H, 'site', [i]); if (q.ok.length === 4 && q.ok.some(j => V.cache(H).served[j])) st = i; }
  V.apply(H, 'site', [st]);
  for (let d = 0; d < 30 * 14; d++) { if (d % 30 === 0) { H.res.demir = 600; H.res.kereste = 600; H.res.komur = 600; H.money = 1e6; } V.step(H); }
  assert(H.fx.rail && H.railEntry && H.rl.some(r => r === 2), 'ana hat');
  assert(V.quote(H, 'rail', [J(g2 + 5, ry2 + 1)]).err !== 'Demiryolu görevi bitince açılır', 'ray aracı açılmalı');
  // İstasyondan ana hatta ray: BFS (kaya dışı)
  const m = H.multi.find(q => q.pid === 'rail'), tiles = V.multiTiles(H, m), goal = J(H.railEntry.x + 4, H.railEntry.y);
  const prev = new Map(), q = []; for (const t of tiles) for (const j of V.neigh4(H, t)) if (!prev.has(j) && !H.sv[j]) { prev.set(j, -1); q.push(j); }
  let hitI = -1; while (q.length && hitI < 0) { const i = q.shift(); if (V.neigh4(H, i).includes(goal) || i === goal) { hitI = i; break; } for (const j of V.neigh4(H, i)) if (!prev.has(j) && H.t[j] !== V.T_ROCK && !H.sv[j] && !(H.z[j] && H.lv[j] > 0) && !H.rl[j]) { prev.set(j, i); q.push(j); } }
  const path = []; for (let k = hitI; k !== -1 && k != null; k = prev.get(k)) path.push(k);
  const rr2 = V.apply(H, 'rail', path.filter(i => !H.rl[i])); assert(rr2.done, 'ray döşenmeli');
  assert(V.cache(H).railOut, 'istasyon ana hatta bağlı');
  assert(V.cache(H).transit.some(Boolean) && V.cache(H).freight.some(Boolean), 'gar ulaşım ve yük kapsaması vermeli');
  // 0.4: yolcu ve yük istasyonu raya yanaşır, liman kıyıya, iskele suya
  const tryAll = (k) => { for (let i = 0; i < N2 * N2; i++) { const q = V.quote(H, k, [i]); if (q.ok.length && !q.bad.length) return V.apply(H, k, [i]).done; } return false; };
  assert(tryAll('pstation'), 'yolcu istasyonu');
  assert(tryAll('fstation'), 'yük istasyonu');
  assert(V.cache(H).transit.some(Boolean) && V.cache(H).freight.some(Boolean), 'istasyon kapsamaları');
  assert(!tryAll('pier'), 'limansız iskele olmaz');
  if (V.totals(H).P >= 250) {
    assert(tryAll('port'), 'nehir limanı');
    const f0 = V.totals(H).fish; assert(tryAll('pier') && V.totals(H).fish > f0, 'iskele balık verir');
  }
}
// v2 kaydı v3'e taşınır
{
  const o = JSON.parse(V.serialize(G)); o.v = 2; for (const k of ['rl', 'mark', 'opt', 'tv', 'ev', 'risk']) delete o[k];
  const u = V.deserialize(JSON.stringify(o)); assert(u.v === V.VERSION && Array.isArray(u.rl) && u.opt.disasters, 'v2 → güncel');
  for (let d = 0; d < 40; d++) V.step(u);
}
// Arazi: başlangıçta orta sıra şehrin, gerisi satın alınır; eski 64'lük kayıt 96'ya büyür
{ const L = V.newGame({ seed: 9 }), N3 = L.N; assert(N3 === 96 && L.own.filter(Boolean).length === 96 * 32, 'başlangıç arazisi');
  L.gov = { x: 10, y: 40 }; L.money = 1e5; const q = V.quote(L, 'road', [5 * N3 + 5]); assert(!q.ok.length && /satın/.test(q.err), 'sahipsiz araziye yapılamaz');
  const p0 = V.landPrice(L); assert(V.apply(L, 'buy', [5 * N3 + 5]).done && L.own[5 * N3 + 5] && V.landPrice(L) > p0, 'arazi satın alma');
  const o = JSON.parse(V.serialize(G)); const S = 64, sm = (a) => { const r = []; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) r.push(a[(y + 16) * 96 + x]); return r; };
  const old = Object.assign({}, o, { v: 3, N: 64 }); for (const k of ['t', 'h', 'r', 'z', 'lv', 'pg', 'pop', 'sv', 'dep', 'rl']) old[k] = sm(o[k]); delete old.own; delete old.areas;
  old.gov = { x: o.gov.x, y: o.gov.y - 16 }; old.multi = []; old.entry = { x: 0, y: o.entry.y - 16 }; delete old.railEntry;
  const u = V.deserialize(JSON.stringify(old)); assert(u.N === 96 && u.v === V.VERSION && u.own.filter(Boolean).length === 64 * 64 && u.gov.y === o.gov.y, '64 → 96 taşıma');
  for (let d = 0; d < 40; d++) V.step(u); }
// Tarım yöntemi: verim, gider ve yıkınca sıfırlanma
{ const F = V.newGame({ seed: 5, map: 'flat' }), N = F.N, i = 48 * N + 40; F.own.fill(1); F.money = 1e5; const at = [i, i + 1, i + 2, i + N + 1, i + 9]; for (const k of at) { F.t[k] = V.T_GRASS; F.sv[k] = F.r[k] = 0; F.z[k] = 2; F.lv[k] = 2; F.pg[k] = 1; } V.touch(F);
  const y0 = V.totals(F).yieldPP, u = V.farmUp(F, i); assert(u.total === 4 && u.n === 4, 'bitişik tarlalar'); const m0 = F.money; V.farmUp(F, i, true); assert(m0 - F.money === u.cost && V.totals(F).yieldPP > y0 && Math.abs(V.totals(F).farmUp - 1.2) < 1e-9, 'sulama verimi ve gideri');
  assert(V.farmUp(F).total === 1, 'kalan tarla'); V.farmUp(F, null, true); assert(V.farmUp(F).year === 1900 && V.farmUp(F, null, true).n === 0, 'gübre 1900 öncesi kapalı'); F.day = 360 * 115; assert(V.farmUp(F, null, true).n === 5 && V.farmUp(F, null, true).n === 5 && V.farmUp(F) === null, 'modern tarıma kadar');
  F.money = 100; F.up = {}; V.touch(F); const p = V.farmUp(F, null, true); assert(p.n > 0 && p.n < 5 && F.money >= 0, 'para yettiği kadar'); F.money = 1e4; F.gov = { x: 10, y: 48 }; V.apply(F, 'bulldoze', at); assert(!Object.keys(F.up).length, 'yıkınca yöntem sıfırlanır'); }
// Hile kodları
{ const H2 = V.deserialize(V.serialize(G)), m0 = H2.money; assert(V.cheat(H2, ' hazine ').done && H2.money === m0 + 1e5, 'HAZINE'); assert(V.cheat(H2, 'yokboyle').err && V.cheat(H2, 'toString').err, 'yanlış kod');
  assert(V.cheat(H2, 'Padişah').done && H2.money === 1e7, 'PADISAH'); assert(V.cheat(H2, 'mimar').done && V.lockYear(H2) === 9999, 'MIMAR'); assert(V.cheat(H2, 'bayram').done && V.avgHap(H2) === 100, 'BAYRAM'); V.cheat(H2, 'ARAZİ'); assert(H2.own.every(Boolean), 'ARAZI'); V.cheat(H2, 'ambar');
  const y = V.yearOf(H2); assert(V.cheat(H2, 'zaman').done && V.yearOf(H2) === y + 10, 'ZAMAN'); V.cheat(H2, 'nazar'); H2.money = 0; for (let d = 0; d < 65; d++) V.step(H2); assert(H2.money >= 1e7 && V.avgHap(H2) === 100, 'kalıcı hileler');
  V.cheat(H2, 'padisah'); V.cheat(H2, 'mimar'); assert(!H2.cheat.money && V.lockYear(H2) === V.yearOf(H2), 'hile kapanır'); const u = V.deserialize(V.serialize(H2)); assert(u && u.hile === H2.hile, 'kayıt'); }
// Büyüdükçe denge: ilk yıllar kolay, merkez payı kazancı hiçbir zaman tersine çevirmez, görünen fiyat ödenen fiyattır
{ const E = V.newGame({ seed: 5 }); E.day = 360 * 4; assert(V.tight(E, 5000) === 0 && V.priceOf(E, 300) === 300, 'kolay başlangıç'); E.day = 360 * 40; assert(V.tight(E, 8000) === 1 && V.centerCut(E, 8000, -50) === 0, 'tam denge');
  let last = 0; for (let s = 50; s < 40000; s *= 1.3) { const net = s - V.centerCut(E, 8000, s); assert(net > last, 'çok kazanan daha çok elinde tutar'); last = net; }
  E.pl = 1.5; E.gov = { x: 10, y: 48 }; E.own.fill(1); const i = [...E.t.keys()].find(k => E.t[k] === V.T_GRASS && !E.r[k] && k % 96 > 20); const m = E.money; assert(V.apply(E, 'police', [i]).done && m - E.money === V.priceOf(E, V.SVD.police.cost), 'fiyat düzeyi'); }
// Fermanlar, mahalleler, eskime
{ const Q = V.deserialize(V.serialize(G)); Q.ferman = {}; Q.itibar = 60; Q.opt.disasters = false; for (let d = 0; d < 30; d++) V.step(Q);
  assert(V.ferman(Q, 'bekci').on && V.ferman(Q, 'pazar').on && V.ferman(Q, 'tohum').err, 'itibara göre ferman sayısı'); assert(V.ferman(Q, 'yesil').err, 'yılı gelmemiş ferman'); for (let d = 0; d < 30; d++) V.step(Q);
  assert(Q.last.exp.ferman > 0 && Q.hf.e.ferman === 13, 'ferman gideri ve etkisi'); const it = Q.itibar; V.ferman(Q, 'pazar'); assert(Q.itibar === it - 3 && !V.has(Q, 'pazar'), 'erken vazgeçme');
  const P = V.totals(Q).P, L = V.quarters(Q); assert(L.reduce((a, q) => a + q.P, 0) === P, 'mahallelerin toplamı şehrin nüfusu'); for (const g of V.GRP) assert(L.reduce((a, q) => a + (q.g[g] ? q.g[g].n : 0), 0) === Q.grp[g], 'grup toplamı ' + g);
  assert(Math.abs(L.reduce((a, q) => a + q.P * q.hap, 0) / P - V.avgHap(Q)) < 3, 'mahalle memnuniyetinin ortalaması');
  assert(!V.wornList(Q).length || Q.day > 360 * 15, 'yeni bina eski değil'); for (const k in Q.yb) Q.yb[k] = Q.day - 360 * 70; V.touch(Q); const w = V.wornList(Q), u0 = V.cache(Q).upExtra; assert(w.length > 0 && V.cache(Q).worn === w.length, 'eskiyen binalar'); Q.money = 1e6;
  const r = V.renew(Q, null, true); assert(r.n === w.length && Q.money === 1e6 - r.cost && !V.wornList(Q).length && V.cache(Q).upExtra <= u0, 'yenileme'); assert(V.deserialize(V.serialize(Q)).yb, 'kayıt'); }
console.log('özellik testleri tamam · kömür', Math.round(G.res.komur), '· itibar', G.itibar);
