import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        midnight: { bg: '#07070d', navy: '#0b1020', card: '#10162e', line: '#1e2745' },
        brand: { DEFAULT: '#9d4edd', soft: '#c77dff', dim: '#5a189a' },
      },
      boxShadow: { glow: '0 0 24px rgba(157,78,221,0.45)' },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: { 'fade-up': 'fade-up 0.45s ease-out both' },
    },
  },
  plugins: [],
};
export default config;
