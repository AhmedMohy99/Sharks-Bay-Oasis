// Summarises Lighthouse JSON reports in reports/lighthouse/ into a Markdown table.
import fs from 'node:fs';
const dir = 'reports/lighthouse';
const rows = [];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const r = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
  const a = r.audits, c = r.categories, s = (k) => Math.round(c[k].score * 100);
  rows.push(`| ${f.replace('.json', '')} | ${s('performance')} | ${s('accessibility')} | ${s('best-practices')} | ${s('seo')} | ${a['largest-contentful-paint'].displayValue} | ${a['cumulative-layout-shift'].displayValue} | ${a['total-blocking-time'].displayValue} | ${a['first-contentful-paint'].displayValue} | ${a['server-response-time'].displayValue.replace('Root document took ', '')} | ${Math.round(a['total-byte-weight'].numericValue / 1024)} KB |`);
  const fails = Object.values(a).filter((x) => x.score !== null && x.score < 0.9 && ['binary', 'numeric'].includes(x.scoreDisplayMode)).map((x) => x.id);
  if (fails.length) rows.push(`|  ↳ below 90: ${fails.join(', ')} ||||||||||`);
}
console.log('| Page | Perf | A11y | Best pr. | SEO | LCP | CLS | TBT | FCP | TTFB | Weight |\n|---|---|---|---|---|---|---|---|---|---|---|\n' + rows.join('\n'));
