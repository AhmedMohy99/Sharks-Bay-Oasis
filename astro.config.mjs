// @ts-check
import { defineConfig } from 'astro/config';

// Static output: every page is pre-rendered HTML served from Cloudflare's edge.
// The only server-side code is the reservation enquiry endpoint in /functions.
export default defineConfig({
  site: 'https://sharksbayoasis.com',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'always' },
  // The homepages are explicit static routes: / from src/pages/index.astro
  // and /ar from src/pages/ar/index.astro. Other public routes are generated
  // by src/pages/[...slug].astro. Keep file format + no trailing slash so
  // Cloudflare Pages clean URLs map /about to /about.html.
  image: {
    responsiveStyles: false,
  },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  devToolbar: { enabled: false },
  vite: {
    // Keep logical paths: on Windows app-container folders (redirected AppData)
    // the real path differs, which otherwise breaks CSS and font resolution.
    resolve: { preserveSymlinks: true },
  },
});
