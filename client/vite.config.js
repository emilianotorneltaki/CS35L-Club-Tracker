import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// XSS hardening: a Content-Security-Policy for production builds only, as a
// <meta> tag in index.html. It allows only what the app really loads, so an
// injected script can't load more code or send data to other sites.
// `npm run dev` is left alone: Vite's dev server needs inline scripts for hot reload.
// frame-ancestors (no framing by other sites) is ignored in a <meta> tag, so the
// host serving the built files must send it as a header (see README).
function contentSecurityPolicy(env) {
  // Club logos and description images come from Supabase Storage.
  const supabase = env.VITE_SUPABASE_URL
    ? new URL(env.VITE_SUPABASE_URL).origin
    : 'https://*.supabase.co'
  // The description editor and club signup call the API directly.
  const api = new URL(env.VITE_API_URL ?? 'http://localhost:4000').origin

  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    `img-src 'self' ${supabase} blob:`, // blob: = previews of images being uploaded
    `connect-src 'self' ${api}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')

  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend', // before anything it applies to
        },
      ]
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), contentSecurityPolicy(loadEnv(mode, process.cwd()))],
  server: {
    proxy: { '/api': 'http://localhost:4000' },
  },
}))
