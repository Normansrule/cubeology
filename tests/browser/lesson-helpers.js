// Opening a lesson and waiting until everything in it that takes time has arrived.
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '../../web/lessons');
const LESSONS = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));

async function open(page, id) {
  await page.goto('/#lessons/' + id);
  await drawn(page, id);
}
async function drawn(page, id) {
  await page.waitForFunction((want) => window.Explainer.lesson && window.Explainer.lesson.id === want && window.Explainer.answer && document.querySelector('#explain-lines .katex'), id);
  await page.evaluate(() => document.fonts.ready);
}
// go to a step by its number, and wait for the player to stop there
async function step(page, k) {
  await page.evaluate((n) => { const t = window.Explainer.timeline; window.Explainer.player.seek(t.startOf(t.segments[n])); }, k);
  await page.waitForFunction((n) => { const E = window.Explainer, t = E.timeline; return E.player.mode === 'rest' && E.player.pos === t.startOf(t.segments[n]); }, k);
}
module.exports = { LESSONS, open, drawn, step };
