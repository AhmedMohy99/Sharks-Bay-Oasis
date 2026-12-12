// Extracts readable text, images and links from the archived old-site HTML
// (raw/old-site/html) into raw/old-site/extracted.json for the content inventory.
import fs from 'node:fs';
import path from 'node:path';

const dir = 'raw/old-site/html';
const out = {};
const strip = (h) => h
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>|<header[\s\S]*?<\/header>/gi, '')
  .replace(/<br\s*\/?>|<\/(p|div|h\d|li|tr|section)>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#039;|&rsquo;/g, "'").replace(/&quot;/g, '"')
  .replace(/[ \t\r]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
for (const f of fs.readdirSync(dir)) {
  const html = fs.readFileSync(path.join(dir, f), 'utf8');
  const page = '/' + f.replace(/\.html$/, '').replace(/__/g, '/').replace(/^\//, '').replace(/^index$/, '');
  const imgs = [...new Set([...html.matchAll(/(?:src|data-src|href|poster)=["']([^"']+\.(?:jpe?g|png|webp|gif|mp4)[^"']*)["']|url\(['"]?([^'")]+\.(?:jpe?g|png|webp))/gi)].map((m) => m[1] || m[2]))];
  const links = [...new Set([...html.matchAll(/href=["']([^"'#][^"']*)["']/gi)].map((m) => m[1]))];
  const title = (html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]?.trim();
  const desc = (html.match(/<meta name="description" content="([^"]*)"/i) || [])[1];
  const body = html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html;
  out[decodeURIComponent(page)] = { title, desc, imgs, links, text: strip(body).replace(/Keep in Touch[\s\S]*$|كن على اتصال[\s\S]*$/, '') };
}
fs.writeFileSync('raw/old-site/extracted.json', JSON.stringify(out, null, 2));
const only = process.argv[2];
for (const [k, v] of Object.entries(out)) if (!only || k.includes(only)) console.log(`\n### ${k} | ${v.title}\nIMGS: ${v.imgs.filter((i) => !/header|flags|payment|thumbs\/(90x80|120x80)/.test(i)).join(' ')}\n${v.text.slice(0, 5000)}`);
