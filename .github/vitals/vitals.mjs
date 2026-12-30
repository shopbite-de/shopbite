// Core Web Vitals gate (Lighthouse, lab): node vitals.mjs <url...>, needs lighthouse and CHROME_PATH.
// Writes vitals.json to $OUT_DIR. Exit 0 = all green, 1 = a red page, 2 = an URL that is no page.
// Per URL and preset: one warm-up run (dropped), then RUNS runs; reports the medians.
import fs from 'node:fs';
import lighthouse from 'lighthouse';
import defaultConfig from 'lighthouse/core/config/default-config.js';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import * as chromeLauncher from 'chrome-launcher';

const RUNS = 3;
// Lighthouse now and then ends a run without all metrics. Such a run is repeated; a page that keeps failing stops the script.
const SPARE_RUNS = 3;
// Lighthouse slows the CPU down by a fixed factor (phone: 4), so a slower machine measures a slower page.
// With REFERENCE_CPU (a benchmarkIndex) the factor is adapted to the machine, as measured in the warm-up run.
const REFERENCE_CPU = Number(process.env.REFERENCE_CPU ?? 0);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const METRICS = ['largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time'];
const missingMetrics = (lhr) => METRICS.filter((id) => !Number.isFinite(lhr.audits[id]?.numericValue));
const results = [];
const bad = [];
const urls = [];

// Measure the page a redirect leads to (the hop would count into LCP), and name an URL that is no page.
async function resolvePage(asked) {
  try {
    const r = await fetch(asked, { headers: { accept: 'text/html' }, signal: AbortSignal.timeout(30000) });
    await r.body?.cancel();
    if (r.status !== 200) return { reason: `answers ${r.status}` };
    const type = r.headers.get('content-type') ?? 'no content type';
    if (!type.startsWith('text/html')) return { reason: `is no page (${type})` };
    return { url: r.url };
  } catch (e) {
    return { reason: `not reachable (${e.cause?.code ?? e.message})` };
  }
}

for (const asked of process.argv.slice(2)) {
  const { url, reason } = await resolvePage(asked);
  if (reason) {
    bad.push({ url: asked, reason });
    console.log(`BAD URL ${asked} ${reason}, not measured`);
    continue;
  }
  if (url !== new URL(asked).href) console.log(`REDIRECT ${asked} -> ${url}, measuring the target`);
  if (!urls.includes(url)) urls.push(url);
}

for (const url of urls) {
  for (const preset of ['mobile', 'desktop']) {
    const samples = [];
    const config = preset === 'desktop' ? desktopConfig : undefined;
    const throttling = preset === 'desktop' ? desktopConfig.settings.throttling : defaultConfig.settings.throttling;
    let cpuSlowdownMultiplier = throttling.cpuSlowdownMultiplier;
    // a measurement is not a visit: the analytics script loads as for a guest, but it reports nothing
    const blockedUrlPatterns = ['*matomo.php*'];
    let spare = SPARE_RUNS;
    for (let i = 0; i <= RUNS; i++) {
      const chrome = await chromeLauncher.launch({
        chromePath: process.env.CHROME_PATH,
        chromeFlags: ['--headless=new', '--no-sandbox'],
      });
      try {
        const r = await lighthouse(
          url,
          { port: chrome.port, onlyCategories: ['performance'], logLevel: 'error', throttling: { ...throttling, cpuSlowdownMultiplier }, blockedUrlPatterns },
          config,
        );
        const missing = missingMetrics(r.lhr);
        if (missing.length) {
          const reason = r.lhr.runtimeError?.code ?? r.lhr.audits[missing[0]]?.errorMessage ?? 'no reason given';
          console.log(`INCOMPLETE ${preset} ${url}: no ${missing.join(', ')} (${reason})`);
          if (spare-- === 0) throw new Error(`${preset} ${url}: Lighthouse gave no complete result`);
          i--;
          continue;
        }
        if (i === 0 && REFERENCE_CPU) {
          cpuSlowdownMultiplier = Math.max(1, (throttling.cpuSlowdownMultiplier * r.lhr.environment.benchmarkIndex) / REFERENCE_CPU);
        }
        const a = r.lhr.audits;
        if (i > 0) {
          samples.push({
            score: Math.round(r.lhr.categories.performance.score * 100),
            lcp: a['largest-contentful-paint'].numericValue,
            cls: a['cumulative-layout-shift'].numericValue,
            tbt: a['total-blocking-time'].numericValue,
            bench: r.lhr.environment.benchmarkIndex,
            shifts: (a['layout-shifts']?.details?.items ?? []).slice(0, 3).map((x) => `${(x.score ?? 0).toFixed(3)} ${x.node?.selector ?? '?'} (${(x.node?.nodeLabel ?? '').slice(0, 60)})`),
          });
        }
      } finally {
        await chrome.kill();
      }
    }
    const m = Object.fromEntries(['score', 'lcp', 'cls', 'tbt', 'bench'].map((k) => [k, median(samples.map((s) => s[k]))]));
    const green = m.score >= 90 && m.lcp <= 2500 && m.cls <= 0.1 && m.tbt <= 200;
    results.push({ url, preset, green, ...m, cpuSlowdownMultiplier, samples });
    console.log(
      `${green ? 'GREEN' : 'RED  '} ${preset.padEnd(7)} score ${String(m.score).padStart(3)}  LCP ${(m.lcp / 1000).toFixed(1)} s  CLS ${m.cls.toFixed(3)}  TBT ${Math.round(m.tbt)} ms  CPU ${Math.round(m.bench)} x${cpuSlowdownMultiplier.toFixed(1)}  ${url}`,
    );
    // which elements moved: a shift may show on the runners only
    if (m.cls > 0.1) for (const shift of samples.find((x) => x.cls === m.cls).shifts) console.log(`      shift ${shift}`);
  }
}

const at100 = results.filter((r) => r.score === 100).length;
console.log(`target 100: ${at100} of ${results.length} at 100`);
fs.writeFileSync(`${process.env.OUT_DIR ?? '/out'}/vitals.json`, JSON.stringify({ at: new Date().toISOString(), results, bad }, null, 1));
process.exit(bad.length ? 2 : results.every((r) => r.green) ? 0 : 1);
