/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Brand indigo — calibrated against the Figma reference screenshots
        // (sign-in CTA / hero gradient / active states all sample to the
        // same ~#3D5AFE indigo). Keep every "brand blue" in the app on this
        // scale instead of ad hoc Tailwind indigo/blue defaults.
        brand: {
          50: '#eaeeff',
          100: '#dde3ff',
          200: '#c0c9ff',
          300: '#9aa6ff',
          400: '#6b7bff',
          500: '#3d5afe',
          600: '#3d5afe',
          700: '#2a41c9',
          800: '#242f82',
          900: '#1a1f36',
        },
        // Named status tokens sampled from the Figma reference (badge
        // pills, source chips, pack-status pills). Use these everywhere
        // instead of raw emerald-/amber-/orange- Tailwind defaults so the
        // whole app stays visually consistent.
        status: {
          verified: { fg: '#1b7f4b', bg: '#e5f5ec' },
          gap: { fg: '#b45309', bg: '#fff1dc' },
          needsreview: { fg: '#2a41c9', bg: '#eaeeff' },
          draft: { fg: '#6b7280', bg: '#efede8' },
        },
      },
    },
  },
  plugins: [],
}
