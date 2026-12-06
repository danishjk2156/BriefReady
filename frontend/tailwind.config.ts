import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'ABC Diatype',
          'var(--font-sans)',
          'Instrument Sans',
          'var(--font-tamil)',
          'var(--font-devanagari)',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        display: [
          'ABC Diatype',
          'var(--font-sans)',
          'Instrument Sans',
          'var(--font-tamil)',
          'var(--font-devanagari)',
          'system-ui',
          'sans-serif',
        ],
        editorial: [
          'Calvino Grande Variable',
          'Calvino Grande',
          'Calvino',
          'var(--font-editorial)',
          'Cormorant Garamond',
          'Georgia',
          'serif',
        ],
        serif: [
          'Calvino Grande Variable',
          'Calvino Grande',
          'Calvino',
          'var(--font-editorial)',
          'Cormorant Garamond',
          'Georgia',
          'serif',
        ],
        mono: [
          'var(--font-mono)',
          'IBM Plex Mono',
          'ui-monospace',
          'SFMono-Regular',
          'monospace',
        ],
      },
      colors: {
        app: 'var(--bg-app)',
        surface: 'var(--bg-surface)',
        subtle: 'var(--bg-subtle)',
        'text-primary': 'var(--text-primary)',
        'text-secondary': 'var(--text-secondary)',
        'text-muted': 'var(--text-muted)',
        border: 'var(--border)',
        brand: {
          DEFAULT: 'var(--brand)',
          hover: 'var(--brand-hover)',
          soft: 'var(--brand-soft)',
        },
      },
      boxShadow: {
        subtle: '0 4px 12px rgba(21, 34, 31, 0.07)',
      },
    },
  },
  plugins: [],
};

export default config;
