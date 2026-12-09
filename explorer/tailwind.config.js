/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class', // unused: Light theme only
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: 'rgb(var(--ink-900) / <alpha-value>)',
          900: 'rgb(var(--ink-900) / <alpha-value>)',
          800: 'rgb(var(--ink-800) / <alpha-value>)',
          700: 'rgb(var(--ink-700) / <alpha-value>)',
          600: 'rgb(var(--ink-600) / <alpha-value>)',
          500: 'rgb(var(--ink-500) / <alpha-value>)',
        },
        paper: 'rgb(var(--paper) / <alpha-value>)',
        mist: 'rgb(var(--mist) / <alpha-value>)',
        fog: 'rgb(var(--fog) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        // Hardware = color (calibration-swatch triad). Used consistently everywhere.
        azure: {
          DEFAULT: 'rgb(var(--azure) / <alpha-value>)',
          dim: 'rgb(var(--azure-dim) / <alpha-value>)',
          soft: 'rgb(var(--azure-soft) / <alpha-value>)',
        },
        agx: {
          DEFAULT: 'rgb(var(--agx) / <alpha-value>)',
          dim: 'rgb(var(--agx-dim) / <alpha-value>)',
          soft: 'rgb(var(--agx-soft) / <alpha-value>)',
        },
        nano: {
          DEFAULT: 'rgb(var(--nano) / <alpha-value>)',
          dim: 'rgb(var(--nano-dim) / <alpha-value>)',
          soft: 'rgb(var(--nano-soft) / <alpha-value>)',
        },
        signal: {
          DEFAULT: 'rgb(var(--signal) / <alpha-value>)',
          dim: 'rgb(var(--signal-dim) / <alpha-value>)',
        },
        warn: 'rgb(var(--warn) / <alpha-value>)',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        body: ['"Inter"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      backgroundImage: {
        'grid-fine':
          'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
      },
      backgroundSize: {
        'grid-24': '24px 24px',
      },
      maxWidth: {
        prose: '68ch',
      },
      boxShadow: {
        panel: '0 1px 0 0 rgb(var(--panel-highlight) / 0.35) inset, 0 20px 60px -20px rgb(var(--panel-shadow) / 0.35)',
      },
      keyframes: {
        pulseDot: {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.35 },
        },
        floaty: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
      animation: {
        pulseDot: 'pulseDot 2.4s ease-in-out infinite',
        floaty: 'floaty 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
