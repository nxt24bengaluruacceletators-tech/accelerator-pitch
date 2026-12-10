/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          app: '#F6F4F0',
          surface: '#FFFFFF',
          subtle: '#F1EFEA',
          muted: '#E7E4DD',
        },
        border: {
          DEFAULT: '#E3E0D8',
          strong: '#C9C5BC',
        },
        text: {
          primary: '#19181A',
          secondary: '#6B675F',
          tertiary: '#9A958B',
          inverse: '#FFFFFF',
        },
        brand: {
          ink: '#15141A',
          accent: '#3D5AFE',
          'accent-strong': '#2B3FC0',
          'accent-subtle': '#E5E9FF',
        },
        status: {
          'verified-fg': '#1C7D4D',
          'verified-bg': '#E3F3E8',
          'gap-fg': '#B5530A',
          'gap-bg': '#FBE9D7',
          'risk-fg': '#B3261E',
          'risk-bg': '#FBE3E1',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        display: ['2.25rem', { lineHeight: '1.15', fontWeight: '700' }],
        h1: ['1.75rem', { lineHeight: '1.2', fontWeight: '700' }],
        h2: ['1.25rem', { lineHeight: '1.3', fontWeight: '700' }],
        h3: ['1.05rem', { lineHeight: '1.35', fontWeight: '600' }],
        body: ['0.9rem', { lineHeight: '1.5', fontWeight: '400' }],
        'body-medium': ['0.9rem', { lineHeight: '1.5', fontWeight: '500' }],
        small: ['0.8rem', { lineHeight: '1.4', fontWeight: '400' }],
        'small-medium': ['0.8rem', { lineHeight: '1.4', fontWeight: '500' }],
        caption: ['0.75rem', { lineHeight: '1.3', fontWeight: '400' }],
        overline: ['0.7rem', { lineHeight: '1.2', fontWeight: '600', letterSpacing: '0.06em' }],
      },
      borderRadius: {
        card: '12px',
        chip: '6px',
      },
    },
  },
  plugins: [],
}
