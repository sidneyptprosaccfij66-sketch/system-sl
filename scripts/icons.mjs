// Draws the app icons in the browser of the tests: node scripts/icons.mjs
// The same S as in src/ui/components/Mark.tsx. It fits the safe circle of Android, so one picture serves every shape.
// iPhone and the browser remember an icon by its address: a new picture needs new file names.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/npm-tools/node_modules/')('playwright');
const S = 'M158 330C170 378 210 402 260 402C318 402 358 374 358 328C358 282 318 268 258 254C200 241 160 226 160 182C160 138 200 110 254 110C302 110 338 132 350 174';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" style="display:block"><rect width="512" height="512" fill="#0a0a0a"/>
<g fill="none" stroke-width="62"><path d="${S}" pathLength="1000" stroke="#fff" stroke-dasharray="851 2000"/><path d="${S}" pathLength="1000" stroke="#e7000b" stroke-dasharray="131 2000" stroke-dashoffset="-869"/></g></svg>`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(`<body style="margin:0;background:#0a0a0a">${svg}`);
for (const size of [180, 192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.screenshot({ path: `public/icons/s-${size}.png` });
}
await browser.close();
console.log('icons ok');
