// @ts-check
import { defineConfig } from 'astro/config';

// Static output: every page is pre-rendered HTML served from Cloudflare's edge.
// The only server-side code is the reservation enquiry endpoint in /functions.
export default defineConfig({
  site: 'https://www.sharksbayoasis.com',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'always' },
  // Locales are handled by src/i18n + a [...locale] route segment
  // (English at the root, Arabic under /ar) so one page file serves both.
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
