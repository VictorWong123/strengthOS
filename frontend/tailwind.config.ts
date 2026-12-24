import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'app-border': '#e5e7ed',
        overlay: 'rgba(23, 29, 48, 0.32)',
        surface: {
          page: '#f6f7f9',
          card: '#ffffff',
          input: '#f2f4f8',
          elevated: '#e9ecf3',
          pressed: '#e0e5ef',
          blue: '#edf2ff',
          success: '#e9f8f0',
          warning: '#fff6de',
          danger: '#fff0ef',
        },
        accent: {
          blue: '#244ff2',
          pressed: '#193cc9',
          done: '#08764f',
          warning: '#975800',
          danger: '#c52e34',
        },
        text: {
          primary: '#191c24',
          secondary: '#545b6b',
          muted: '#656d7d',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'SF Pro Display', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 8px rgba(25, 36, 65, 0.04)',
        panel: '0 8px 32px rgba(25, 36, 65, 0.12), 0 2px 8px rgba(25, 36, 65, 0.04)',
      },
      borderRadius: {
        card: '18px',
        button: '14px',
        input: '12px',
        modal: '22px',
      },
      maxWidth: {
        app: '760px',
      },
      spacing: {
        nav: 'calc(76px + max(12px, env(safe-area-inset-bottom)))',
        safe: 'max(16px, env(safe-area-inset-top))',
        'safe-bottom': 'env(safe-area-inset-bottom)',
      },
    },
  },
  plugins: [],
} satisfies Config
