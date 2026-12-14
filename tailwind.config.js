/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        arabic: ['"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: {
          950: '#090E1A',
          900: '#0F172A',
          800: '#1E293B',
          700: '#334155',
          600: '#475569',
        },
        we: {
          950: '#0F172A',
          900: '#1E293B',
          800: '#1E293B',
          700: '#334155',
          600: '#5C2D91',
          500: '#6D28D9',
          100: '#F1F5F9',
          50: '#F8FAFC',
        },
        brand: {
          purple: '#5C2D91',
          purpleDark: '#472074',
          purpleSoft: '#F3EDF9',
        },
      },
    },
  },
  plugins: [],
};
