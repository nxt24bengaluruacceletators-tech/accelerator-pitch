/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef0ff',
          100: '#dfe2ff',
          200: '#c3c8ff',
          300: '#a0a6ff',
          400: '#7a7ff5',
          500: '#5b5fe8',
          600: '#4648d6',
          700: '#3a3bb8',
          800: '#2c2d8c',
          900: '#1f2066',
        },
      },
    },
  },
  plugins: [],
}
