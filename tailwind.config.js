/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fredoka"', '"Baloo 2"', 'system-ui', 'sans-serif'],
        sans: ['"Nunito"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          bg: 'var(--color-bg)',
          surface: 'var(--color-surface)',
          surfaceAlt: 'var(--color-surface-alt)',
          ink: 'var(--color-ink)',
          muted: 'var(--color-muted)',
          primary: 'var(--color-primary)',
          primaryDark: 'var(--color-primary-dark)',
          accent: 'var(--color-accent)',
          danger: 'var(--color-danger)',
          success: 'var(--color-success)',
        },
      },
    },
  },
  plugins: [],
};
