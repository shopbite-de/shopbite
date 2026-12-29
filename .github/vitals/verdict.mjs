// Verdict over the vitals.json files of several runners: per page and preset the median of their values.
// One runner is up to twice as fast as the next, so a single one says little about a page near a limit.
// Usage: node verdict.mjs <dir with one folder per runner>. Exit codes as in vitals.mjs, 3 = too few results.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const NEEDED = 3;
const runs = fs
  .readdirSync(dir)
  .map((d) => path.join(dir, d, 'vitals.json'))
  .filter((f) => fs.existsSync(f))
  .map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

const bad = [...new Map(runs.flatMap((r) => r.bad).map((b) => [b.url, b])).values()];
for (const b of bad) console.log(`BAD URL ${b.url} ${b.reason}`);

const groups = Map.groupBy(runs.flatMap((r) => r.results), (r) => `${r.preset} ${r.url}`);
const results = [...groups.values()].map((g) => {
  const m = Object.fromEntries(['score', 'lcp', 'cls', 'tbt', 'bench'].map((k) => [k, median(g.map((r) => r[k]))]));
  const green = m.score >= 90 && m.lcp <= 2500 && m.cls <= 0.1 && m.tbt <= 200;
  return { url: g[0].url, preset: g[0].preset, green, ...m, runners: g.length, tbtOfRunners: g.map((r) => Math.round(r.tbt)) };
});
for (const r of results) {
  console.log(
    `${r.green ? 'GREEN' : 'RED  '} ${r.preset.padEnd(7)} score ${String(r.score).padStart(3)}  LCP ${(r.lcp / 1000).toFixed(1)} s  CLS ${r.cls.toFixed(3)}  TBT ${Math.round(r.tbt)} ms (${r.tbtOfRunners.join(', ')})  ${r.url}`,
  );
}
console.log(`target 100: ${results.filter((r) => r.score === 100).length} of ${results.length} at 100`);
fs.writeFileSync('vitals.json', JSON.stringify({ at: new Date().toISOString(), where: 'github', results, bad }, null, 1));

const complete = runs.length === NEEDED && results.every((r) => r.runners === NEEDED);
if (!complete) console.log(`NOT COUNTED: ${runs.length} of ${NEEDED} runners delivered every page`);
process.exit(bad.length ? 2 : !complete || !results.length ? 3 : results.every((r) => r.green) ? 0 : 1);
