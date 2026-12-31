// node scripts/og.cjs → public/og.png (link previews) and public/apple-touch-icon.png
// Re-run after changing your name or role. Needs Playwright.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const font = (f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, '../public/fonts', f)).toString('base64')})`;
(async () => {
  const { SITE } = await import('../src/site.config.mjs');
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const css = `@font-face{font-family:A;font-weight:700;src:${font('atkinson-hyperlegible-latin-700-normal.woff2')}}@font-face{font-family:S;src:${font('silkscreen-latin-400-normal.woff2')}}body{margin:0;background:#fff;color:#000}canvas{image-rendering:pixelated;position:absolute;left:0;top:0;width:1200px;height:632px}h1{position:absolute;left:72px;top:168px;margin:0;font:700 118px/.98 A;letter-spacing:-5px;width:640px}p{position:absolute;left:76px;margin:0;font:32px/1 S}`;
  await p.setContent(`<style>${css}</style><canvas width=150 height=79></canvas><h1>${SITE.name}</h1><p style="top:446px">${SITE.role}</p><p style="top:500px">${new URL(SITE.url).host}</p>`);
  await p.evaluate(async (t) => {
    await document.fonts.load('8px S'); await document.fonts.ready;
    const B = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map((v) => (v + 0.5) / 16);
    const g = document.querySelector('canvas').getContext('2d'), dot = (x, y) => g.fillRect(x, y, 1, 1);
    const X = 97, Y = 12, S = 42;
    for (let d = 7; d > 0; d--) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if ((x - d + y - d) & 1) dot(X + x - d, Y + y - d); // sides
    g.clearRect(X, Y, S, S); g.fillRect(X, Y, S, S);
    const o = document.createElement('canvas'); o.width = o.height = S; const c = o.getContext('2d', { willReadFrequently: true });
    c.font = '24px S'; c.textAlign = 'center'; c.fillText(t, S / 2 + 1, S / 2 + 8);
    const a = c.getImageData(0, 0, S, S).data; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (a[(y * S + x) * 4 + 3] > 118) g.clearRect(X + x, Y + y, 1, 1);
    for (let y = -5; y <= 5; y++) for (let x = -28; x <= 28; x++) if ((1 - (x * x) / 784 - (y * y) / 25) * 0.8 > B[((y + 8) & 3) * 4 + ((x + 32) & 3)]) dot(X + S / 2 + x, 66 + y); // shadow
  }, SITE.short);
  await p.screenshot({ path: path.join(__dirname, '../public/og.png') });
  await p.setViewportSize({ width: 180, height: 180 });
  await p.setContent(`<style>${css}body{background:#000;color:#fff}</style><p style="left:0;top:0;width:180px;line-height:176px;text-align:center;font-size:72px">${SITE.short}</p>`);
  await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(__dirname, '../public/apple-touch-icon.png') });
  await b.close();
})();
