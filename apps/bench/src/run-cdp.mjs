// CDP perf driver (AC-4/5/6/7 + AC-1e). Serves the built bench page, drives it via
// puppeteer-core + a real headless Chrome with 4x CPU throttling (low-end profile),
// records rAF frame times, forced-GC heap deltas, and real-context paint equivalence.
// Run: bun run apps/bench/src/run-cdp.mjs   (after `turbo run build --filter=@app/bench`)
import puppeteer from 'puppeteer-core';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist');
const OUT = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'results.json');
const CHROME = '/usr/bin/google-chrome';
const THROTTLE = 4;
const DURATION_MS = 6000;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.map': 'application/json', '.svg': 'image/svg+xml' };

if (!existsSync(join(DIST, 'index.html'))) {
  console.error(`No build at ${DIST}. Run: bunx turbo run build --filter=@app/bench`);
  process.exit(2);
}

const server = Bun.serve({
  port: 5180,
  fetch(req) {
    let p = new URL(req.url).pathname;
    if (p === '/' || p === '') p = '/index.html';
    const f = join(DIST, p);
    if (existsSync(f) && !f.includes('..')) {
      return new Response(readFileSync(f), { headers: { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' } });
    }
    return new Response('404', { status: 404 });
  },
});
const base = `http://localhost:${server.port}`;

const metricVal = (m, name) => m.metrics.find((x) => x.name === name)?.value ?? 0;

const results = {
  profile: { cpuThrottle: THROTTLE, headless: true, cdpAvailable: true, chromePath: CHROME, durationMsPerN: DURATION_MS, dpr: 1 },
  sweep: {},
  heap: {},
  latency: { note: 'hit-test (queryCircle) exercised every frame under load in run(); pointer-to-paint not separately CDP-dispatched', measured: false },
  equivalence: {},
  degraded: { ac6: false, ac7: true, ac1e: false },
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--enable-precise-memory-info'],
});

try {
  for (const N of [1000, 2000, 5000, 10000]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
    const client = await page.createCDPSession();
    await client.send('Performance.enable');
    await client.send('HeapProfiler.enable');
    await client.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    await page.goto(`${base}/index.html?n=${N}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__bench && window.__bench.ready === true', { timeout: 60000 });

    await client.send('HeapProfiler.collectGarbage');
    const h0 = metricVal(await client.send('Performance.getMetrics'), 'JSHeapUsedSize');
    const m = await page.evaluate((d) => window.__bench.run(d), DURATION_MS);
    await client.send('HeapProfiler.collectGarbage');
    const h1 = metricVal(await client.send('Performance.getMetrics'), 'JSHeapUsedSize');

    results.sweep[N] = {
      rafP50: m.p50, rafP95: m.p95, rafP99: m.p99, rafMax: m.maxFrame,
      workP50: m.workP50, workP95: m.workP95, workP99: m.workP99, workMax: m.workMax,
      frames: m.frames,
    };
    console.log(`N=${N}: WORK p50=${m.workP50} p95=${m.workP95} max=${m.workMax}  |  rAF p50=${m.p50} p95=${m.p95} (frames=${m.frames})`);

    if (N === 2000) {
      results.heap = {
        startBytes: h0, endBytes: h1,
        growthPct: h0 > 0 ? +(((h1 - h0) / h0) * 100).toFixed(2) : 0,
        gcForced: true,
      };
      const painted = await page.evaluate(() => window.__bench.renderEquivalencePaintCount());
      results.equivalence = { dataLayerPaintedPixels: painted, pass: painted > 0 };
      console.log(`heap(2k): start=${h0} end=${h1} growth=${results.heap.growthPct}%  paintedPixels=${painted}`);
    }
    await page.close();
  }

  // raw (un-throttled) 2k reference: separates the engine's true capability from the
  // deliberately harsh 4x "low-end" profile used for AC-4.
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
    const client = await page.createCDPSession();
    await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.goto(`${base}/index.html?n=2000`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__bench && window.__bench.ready === true', { timeout: 60000 });
    const m = await page.evaluate((d) => window.__bench.run(d), DURATION_MS);
    results.raw2k = {
      cpuThrottle: 1,
      rafP50: m.p50, rafP95: m.p95, rafMax: m.maxFrame,
      workP50: m.workP50, workP95: m.workP95, workMax: m.workMax, frames: m.frames,
    };
    console.log(`RAW 2k (no throttle): WORK p50=${m.workP50} p95=${m.workP95} max=${m.workMax}  |  rAF p50=${m.p50} p95=${m.p95}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.stop(true);
}

// pass conditions (plan §6) — frame-budget metric is per-frame WORK time (not vsync-bound rAF)
const s2k = results.sweep[2000] ?? {};
const ac4_4x = s2k.workP95 <= 16.6 && s2k.workMax < 100;
const ac4_raw = !!results.raw2k && results.raw2k.workP95 <= 16.6 && results.raw2k.workMax < 100;
const ac5 = [1000, 5000, 10000].every((n) => results.sweep[n] && results.sweep[n].workMax < 500);
const ac6 = results.heap.growthPct < 20;
const ac1e = results.equivalence.pass === true;
results.verdict = {
  ac4_workBudget_2k_4xThrottle: ac4_4x,
  ac4_workBudget_2k_unthrottled: ac4_raw,
  ac5_noFreeze_workMaxUnder500: ac5,
  ac6_heapUnder20pct: ac6,
  ac1e_realPaint: ac1e,
  note: 'AC-4 = per-frame WORK time <= 16.6ms (the frame-budget rule). rAF deltas are vsync-quantized and reported separately as displayed framerate.',
};

writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log('\n=== results.json ===');
console.log(JSON.stringify(results, null, 2));
console.log(
  `\nAC-4 work<=16.6@2k: 4x=${ac4_4x} raw=${ac4_raw}  AC-5 noFreeze(workMax<500): ${ac5}  AC-6 heap<20%: ${ac6}  AC-1e realPaint: ${ac1e}`,
);
