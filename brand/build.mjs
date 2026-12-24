// Draws the icon and the social banner: `npm run build:brand`. PW_CHROMIUM_PATH picks a Chromium, if Playwright's isn't there.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const fast = process.argv.includes('--fast');
const inline = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const photo = (name) => inline(`site/photos/${name}.webp`, 'image/webp');

// The small icon is flat: the page, and the sheet over it.
writeFileSync(
  'site/icon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><clipPath id="c"><rect width="512" height="512" rx="116"/></clipPath><linearGradient id="b" x2="0" y2="1"><stop stop-color="#2f7fe0"/><stop offset="1" stop-color="#0c2f72"/></linearGradient><g clip-path="url(#c)"><rect width="512" height="512" fill="url(#b)"/><path d="M0 300 126 128l84 104 72-82 230 210v152H0z" fill="#0a2454" opacity=".55"/><path d="M0 512V322c0-52 36-88 88-88h336c52 0 88 36 88 88v190z" fill="#eef5ff"/><rect x="176" y="286" width="160" height="34" rx="17" fill="#2f7fe0"/></g></svg>\n`,
);

const { outputFiles } = await build({ entryPoints: ['brand/scene.js'], bundle: true, format: 'iife', write: false });
const executablePath = process.env.PW_CHROMIUM_PATH;
const browser = await chromium.launch({
  ...(executablePath && { executablePath }),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
async function shoot(width, height, scene, html, path, options = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(0);
  page.on('pageerror', (error) => console.error(error.message));
  await page.setContent(html);
  await page.addScriptTag({ content: outputFiles[0].text });
  const scale = fast ? 1 : 2;
  await page.evaluate(
    async (settings) => {
      const canvas = await window.draw(settings);
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1';
      document.body.append(canvas);
      await document.fonts.ready;
    },
    { width: width * scale, height: height * scale, passes: fast ? 4 : 32, ...scene },
  );
  await page.screenshot({ path, ...options });
  await page.close();
}
const base =
  '*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden}body{position:relative;isolation:isolate;';
const sky = 'background:radial-gradient(120% 120% at 24% 0%,#6fb1f5 0%,#2a6fd6 38%,#0d357f 78%,#08225a 100%)}';
const fjord = photo('fjord');
await shoot(
  512,
  512,
  {
    photo: fjord,
    turn: [-0.2, 0.34, 0.05],
    view: [0, 0.1, 9],
    look: [0, 0.02, 0],
    fov: 24.5,
    cards: [{ w: 2.5, h: 2.95, r: 0.46, x: -0.03, y: 0.14, rise: 0.56, bite: [0.3, 0.02, 0.52, 0.96] }],
  },
  `<style>${base}${sky}</style>`,
  'site/icon-512.png',
);
const small = await browser.newPage({ viewport: { width: 180, height: 180 } });
await small.setContent(
  `<style>${base}}img{width:100%;display:block}</style><img src="${inline('site/icon-512.png', 'image/png')}">`,
);
await small.screenshot({ path: 'site/icon-180.png' });
await small.close();
const turn = [-0.14, -0.36, 0.03];
await shoot(
  1200,
  630,
  {
    photo: fjord,
    turn,
    view: [0, 0.1, 10],
    look: [0, 0, 0],
    fov: 27,
    cards: [
      {
        photo: photo('valley'),
        w: 1.75,
        h: 2.9,
        r: 0.3,
        x: 4.15,
        y: 0.35,
        z: -1.0,
        rise: 0.36,
        bite: [0.32, 0, 0.42, 1],
      },
      {
        photo: photo('waterfall'),
        w: 1.75,
        h: 2.9,
        r: 0.3,
        x: 0.75,
        y: -0.35,
        z: -1.0,
        rise: 0.8,
        bite: [0.24, 0, 0.42, 1],
      },
      { w: 2.0, h: 3.3, r: 0.34, x: 2.35, y: 0, z: 0.25, rise: 0.55, bite: [0.32, 0, 0.42, 1] },
    ],
  },
  `<style>
@font-face{font-family:Funnel;src:url(${inline('site/fonts/funnel-display.woff2', 'font/woff2')});font-weight:300 800}
${base}color:#fff;padding:150px 0 0 66px;${sky}
h1{font:700 112px/.94 Funnel;letter-spacing:-.035em}p{font:500 34px/1.25 Funnel;margin-top:26px;max-width:12em;color:#dcebff}
</style><h1>Liquid<br>Glass<br>Sheet</h1><p>Pull it up.</p>`,
  'site/social.jpg',
  { type: 'jpeg', quality: 90 },
);
await browser.close();
