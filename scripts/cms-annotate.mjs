// Post-build: gives every editable thing in the built pages a stable key so the admin's
// content editor can change it and the edge content layer (functions/_middleware.ts) can
// apply published changes to the real HTML. Runs after `astro build`, before the CSP step.
//
//   data-cms="t…"          text element (edited as limited rich text)
//   data-cms-img="i…"      <picture>/<img>/<video> (swapped for a media-library file)
//   data-cms-link="l…"     <a> (destination can be changed)
//   data-cms-section="s…"  a top-level section of <main> (hide / reorder), wrapped in markers
//   data-cms-list / -item  repeatable cards and list items (hide / reorder / duplicate)
//
// Keys are hashes of the page, the element type and its original content, plus an occurrence
// number, so they survive rebuilds as long as the original content does not change. Elements
// in the shared header, footer and phone bar use the language-wide scope ('*en' / '*ar').
// Also writes dist/admin/builtin-media.json: every built-in photo and the pages using it.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { parse, serialize } from 'parse5';

const DIST = 'dist';
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const isAdmin = (f) => /^admin(\/|\.html$)/.test(relative(DIST, f).replace(/\\/g, '/'));
const pages = walk(DIST).filter((f) => f.endsWith('.html') && !isAdmin(f));

const hash = (s) => createHash('sha1').update(s).digest('base64url').slice(0, 9).replace(/[-_]/g, 'x');
const TEXT_SKIP = new Set(['script', 'style', 'svg', 'noscript', 'template', 'select', 'option', 'textarea', 'input', 'iframe', 'video', 'picture', 'img', 'button']);
const attr = (n, k) => n.attrs?.find((a) => a.name === k)?.value;
const setAttr = (n, k, v) => { const a = n.attrs.find((x) => x.name === k); if (a) a.value = v; else n.attrs.push({ name: k, value: v }); };
const hasDirectText = (n) => n.childNodes?.some((c) => c.nodeName === '#text' && c.value.trim());
const textOf = (n) => (n.nodeName === '#text' ? n.value : (n.childNodes ?? []).map(textOf).join(''));
const comment = (data, parentNode) => ({ nodeName: '#comment', data, parentNode });
const insertAround = (node, open, close) => {
  const p = node.parentNode, i = p.childNodes.indexOf(node);
  p.childNodes.splice(i, 0, comment(open, p));
  p.childNodes.splice(i + 2, 0, comment(close, p));
};
const hasLink = (n) => (n.tagName === 'a' && !!attr(n, 'href')) || (n.childNodes ?? []).some(hasLink);
const imgName = (src) => (src ?? '').split('/').pop().split('?')[0].split('.')[0];

const builtin = new Map(); // name -> {name, src, srcset, width, height, pages:Set}
let totals = { text: 0, img: 0, link: 0, section: 0, item: 0 };

for (const file of pages) {
  const rel = '/' + relative(DIST, file).replace(/\\/g, '/').replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');
  const pagePath = rel.length > 1 ? rel.replace(/\/$/, '') : '/';
  const doc = parse(readFileSync(file, 'utf8'));
  const html = doc.childNodes.find((n) => n.nodeName === 'html');
  const locale = attr(html, 'lang') === 'ar' ? 'ar' : 'en';
  const body = html.childNodes.find((n) => n.nodeName === 'body');
  const seen = new Map();
  const key = (prefix, scope, basis) => {
    const k = prefix + hash(scope + '|' + basis);
    const n = seen.get(k) ?? 0; seen.set(k, n + 1);
    return n ? `${k}${n}` : k;
  };

  const visit = (node, scope, inText) => {
    for (const child of [...(node.childNodes ?? [])]) {
      if (!child.tagName) continue;
      const tag = child.tagName;
      if (tag === 'picture' || (tag === 'img' && node.tagName !== 'picture') || tag === 'video') {
        const img = tag === 'picture' ? child.childNodes.find((c) => c.tagName === 'img') : child;
        const name = imgName(attr(img ?? child, 'src') ?? attr(img ?? child, 'poster'));
        setAttr(child, 'data-cms-img', key('i', scope, tag + '|' + name)); totals.img++;
        if (tag === 'picture' && img) {
          const webp = child.childNodes.find((c) => c.tagName === 'source' && attr(c, 'type') === 'image/webp');
          const b = builtin.get(name) ?? { name, src: attr(img, 'src'), srcset: attr(webp, 'srcset') ?? attr(img, 'srcset') ?? '', width: Number(attr(img, 'width')) || null, height: Number(attr(img, 'height')) || null, pages: new Set() };
          if ((Number(attr(img, 'width')) || 0) > (b.width ?? 0)) Object.assign(b, { src: attr(img, 'src'), srcset: attr(webp, 'srcset') ?? b.srcset, width: Number(attr(img, 'width')), height: Number(attr(img, 'height')) });
          b.pages.add(pagePath); builtin.set(name, b);
        }
        continue;
      }
      if (tag === 'a' && attr(child, 'href')) { setAttr(child, 'data-cms-link', key('l', scope, attr(child, 'href'))); totals.link++; }
      // data-no-cms: required text the editor must not change (e.g. a licensed photo's credit).
      if (attr(child, 'data-no-cms') != null) continue;
      if (!inText && !TEXT_SKIP.has(tag) && hasDirectText(child)) {
        setAttr(child, 'data-cms', key('t', scope, tag + '|' + textOf(child).replace(/\s+/g, ' ').trim())); totals.text++;
        visit(child, scope, true); // still tag images/links inside, but not nested text
        continue;
      }
      visit(child, scope, inText);
    }
  };

  // Shared chrome (header, footer, phone bar, anything outside <main>) → language scope.
  const main = body.childNodes.find((n) => n.tagName === 'main');
  for (const top of body.childNodes) {
    if (!top.tagName || top.tagName === 'script') continue;
    visit(top === main ? { childNodes: [top] } : { childNodes: [top] }, top === main ? pagePath : '*' + locale, false);
  }
  if (main) {
    // Sections: direct element children of <main>.
    for (const sec of main.childNodes.filter((n) => n.tagName && n.tagName !== 'script')) {
      const k = key('s', pagePath, sec.tagName + '|' + (attr(sec, 'id') ?? attr(sec, 'aria-labelledby') ?? attr(sec, 'class') ?? ''));
      setAttr(sec, 'data-cms-section', k); insertAround(sec, `cms:s:${k}`, `/cms:s:${k}`); totals.section++;
    }
    // Repeatable items: lists with 2+ items that contain links (cards, rails, menus), and
    // containers whose children are all alike (e.g. the apartment <article> rows, experience blocks).
    const sig = (c) => c.tagName + (c.tagName === 'article' ? '' : '.' + (attr(c, 'class') ?? '').split(/\s+/)[0]);
    const lists = [];
    const findLists = (n) => {
      for (const c of n.childNodes ?? []) {
        if (!c.tagName) continue;
        const kids = (c.childNodes ?? []).filter((k) => k.tagName);
        const alike = kids.length >= 2 && ['article', 'div', 'section'].includes(kids[0].tagName) && kids.every((k) => sig(k) === sig(kids[0]));
        if (c.tagName === 'ul' || c.tagName === 'ol' || (c !== main && alike && kids.filter(hasLink).length >= 2)) lists.push(c);
        findLists(c);
      }
    };
    findLists(main);
    for (const list of lists) {
      const items = list.childNodes.filter((c) => (list.tagName === 'ul' || list.tagName === 'ol' ? c.tagName === 'li' : !!c.tagName));
      if (items.length < 2 || !items.some(hasLink)) continue;
      const lk = key('L', pagePath, 'list|' + (attr(list, 'class') ?? attr(list, 'id') ?? ''));
      setAttr(list, 'data-cms-list', lk);
      items.forEach((li, i) => {
        const ik = `${lk}-${i}`;
        setAttr(li, 'data-cms-item', ik); insertAround(li, `cms:i:${ik}`, `/cms:i:${ik}`); totals.item++;
      });
      list.childNodes.unshift(comment(`cms:l:${lk}`, list));
      list.childNodes.push(comment(`/cms:l:${lk}`, list));
    }
  }
  writeFileSync(file, serialize(doc));
}

mkdirSync(join(DIST, 'admin'), { recursive: true });
writeFileSync(join(DIST, 'admin', 'builtin-media.json'), JSON.stringify(
  [...builtin.values()].map((b) => ({ ...b, pages: [...b.pages].sort() })).sort((a, b) => a.name.localeCompare(b.name))));
console.log(`CMS keys: ${pages.length} pages, ${totals.text} texts, ${totals.img} images, ${totals.link} links, ${totals.section} sections, ${totals.item} list items; ${builtin.size} built-in photos.`);
