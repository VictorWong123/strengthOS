import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'app-border': '#e1e5eb',
        overlay: 'rgba(23, 29, 48, 0.32)',
        surface: {
          page: '#ffffff',
          card: '#ffffff',
          input: '#f2f4f8',
          elevated: '#e9ecf3',
          pressed: '#e0e5ef',
          blue: '#eef4ff',
          success: '#e9f8f0',
          warning: '#fff6de',
          danger: '#fff0ef',
        },
        accent: {
          blue: '#214fda',
          pressed: '#193cc9',
          done: '#08764f',
          warning: '#975800',
          danger: '#c52e34',
        },
        text: {
          primary: '#151b28',
          secondary: '#545b6b',
          muted: '#606879',
        },
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'SF Pro Display', 'sans-serif'],
      },
      boxShadow: {
        panel: '0 8px 32px rgba(25, 36, 65, 0.12), 0 2px 8px rgba(25, 36, 65, 0.04)',
      },
      borderRadius: {
        card: '12px',
        button: '10px',
        input: '8px',
        modal: '18px',
      },
      maxWidth: {
        app: '760px',
      },
      spacing: {
        nav: 'calc(64px + max(4px, env(safe-area-inset-bottom)))',
        safe: 'max(16px, env(safe-area-inset-top))',
        'safe-bottom': 'env(safe-area-inset-bottom)',
      },
    },
  },
  plugins: [],
} satisfies Config
