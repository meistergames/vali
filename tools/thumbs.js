/* Bina kartlarının resimlerini oyunun kendi çiziminden üretir: node tools/thumbs.js  → public/thumbs.webp
   web/ derlenmiş ve http://localhost:8765 üzerinde açık olmalı. Yeni bina eklenince ya da çizim değişince çalıştır. */
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 480, height: 300 }, deviceScaleFactor: 1 })).newPage();
  p.on('pageerror', e => console.log('HATA', e.message)); await p.goto('http://localhost:8765/'); await p.waitForTimeout(2500);
  const url = await p.evaluate(async () => {
    const VL = Vali, W = self.__vali, { THUMBS, TCOL } = W, v = W.view(), CW = 256, CH = 160, list = THUMBS, out = document.createElement('canvas'); out.width = CW * TCOL; out.height = CH * Math.ceil(list.length / TCOL);
    const cx = out.getContext('2d'); cx.imageSmoothingQuality = 'high'; document.getElementById('menu').hidden = true; W.setSpeed(0);
    const line = (g, f) => { for (let k = 30; k < 66; k++) { f(g, 48 * 96 + k); } };
    for (let n = 0; n < list.length; n++) {
      const k = list[n], d = VL.SVD[k], g = VL.newGame({ seed: 5, map: 'flat' }), N = g.N, C = 48 * N + 48; g.day = 5 * 30 + 360 * Math.max(0, (d && d.year || 1870) - 1850);
      for (let i = 0; i < N * N; i++) { g.t[i] = VL.T_GRASS; g.h[i] = 0; g.r[i] = 0; g.rl[i] = 0; g.z[i] = 0; g.sv[i] = 0; g.dep[i] = 0; g.own[i] = 1; } g.multi = []; g.tv++;
      let w = d && d.w || 1, h = d && d.h || 1;
      if (k === 'road' || k === 'roadup') { for (let q = 36; q < 60; q++) { g.r[48 * N + q] = 1; g.r[q * N + 48] = 1; } g.rq = g.r.map(x => x && k === 'roadup' ? 2 : 0); g.day = 360 * (k === 'roadup' ? 90 : 5) + 150; }
      else if (k === 'rail') line(g, (g, i) => { g.rl[i] = 1; });
      else { if (d.onWater || d.needWater || k === 'levee') for (let y = -14; y < 15; y++) for (let x = -14; x < 15; x++) if (y < (d.onWater ? 2 : 0)) g.t[C + y * N + x] = VL.T_WATER;
        if (k === 'levee') line(g, (g, i) => { g.sv[i] = d.code; });
        else if (VL.isMultiCode(d.code)) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g.sv[C + y * N + x] = d.code; g.multi.push({ k: d.code, x: 48, y: 48, w, h }); if (k === 'pstation' || k === 'fstation') for (let x = 30; x < 66; x++) g.rl[47 * N + x] = 1; }
        else g.sv[C] = d.code;
        for (let x = 36; x < 60; x++) if (!d.onWater && k !== 'levee') g.r[(48 + h) * N + x] = 1; }
      VL.touch(g); v.setGame(g); v.setTime(0.24); v.settle();
      const tall = { gas: 1.25, road: 1.5, roadup: 1.5, rail: 1.5, levee: 1.6, wind: 2.3, mill: 1.35, fire: 1.2, nuclear: 1.5, power: 1.2, kizkule: 1.5, gozcu: 1.9, vfarm: 1.9, tech: 1.1, hospital: 1.15, saray: 1, factory: 1.15, port: 1.2, dokum: 1.2 }[k] || 1; v.focus(C + ((h - 1) >> 1) * N + ((w - 1) >> 1), (w * h === 1 ? 2.75 : 1.5 + Math.max(w, h) * 1.35) * tall);
      v.camera.setViewOffset(480, 300, 0, -({ gozcu: 100, wind: 105, nuclear: 60, gas: 45, port: 35, vfarm: 85, mill: 60, kizkule: 40, fire: 60, power: 60, factory: 45 }[k] || (w * h === 1 && !/^(road|rail|levee|fountain|smallsq|pier)/.test(k) ? 38 : 12)), 480, 300); v.frame(0.01, 0); const s = document.getElementById('map'); const sw = Math.min(s.width, s.height * 1.6); cx.drawImage(s, (s.width - sw) / 2, 0, sw, sw / 1.6, (n % TCOL) * CW, Math.floor(n / TCOL) * CH, CW, CH);
      await new Promise(r => setTimeout(r));
    }
    return out.toDataURL('image/webp', 0.8);
  });
  const f = path.join(__dirname, '..', 'public', 'thumbs.webp'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(fs.statSync(f).size); await b.close();
})();
