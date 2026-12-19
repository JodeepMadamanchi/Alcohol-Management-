import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'src/**/*.{js,jsx,ts,tsx}'),
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Manrope', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      colors: {
        forest: {
          950: '#0C211A',
          900: '#133429',
          800: '#1B4332',
          700: '#245842',
          600: '#2D6A4F',
          500: '#40916C',
        },
        cream: {
          50: '#FDFBF6',
          100: '#FBF8F1',
          200: '#F3EFE6',
          300: '#E8E2D4',
        },
        sage: {
          50: '#F1F5F2',
          100: '#E3EAE4',
          200: '#C7D6CA',
          300: '#A3BAA8',
          400: '#7B9B82',
        },
        charcoal: {
          950: '#0E1311',
          900: '#151B18',
          800: '#1C2520',
          700: '#26322C',
          600: '#3B4842',
        },
        marigold: {
          300: '#F0C56E',
          400: '#E5A93C',
          500: '#D99326',
          600: '#B87716',
        },
      },
      boxShadow: {
        soft: '0 10px 30px -12px rgba(19, 52, 41, 0.12)',
        elevated: '0 24px 60px -20px rgba(12, 33, 26, 0.25)',
      },
    },
  },
  plugins: [],
};
