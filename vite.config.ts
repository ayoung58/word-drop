import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the build works from any folder or address: a sub-path on a web
  // host, an itch.io upload, or inside a Capacitor app, none of which serve from the site root.
  base: './',
  // An explicit empty plugins array prevents Cloudflare's setup scripts from erroring when they
  // try to inject their Vite plugin. Plugins are added here if ever needed (e.g. M7 Capacitor).
  plugins: [],
});
