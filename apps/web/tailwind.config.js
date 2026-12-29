/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx,js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#edf4f3',
          100: '#d8e7e5',
          200: '#b5d1ce',
          300: '#8ab5b0',
          400: '#5b928c',
          500: '#35736d',
          600: '#0a524f',
          700: '#013230',
          800: '#092F2D',
          900: '#012422',
          950: '#011817',
        },
        teal: {
          deep: '#013230',
          dark: '#092F2D',
          muted: '#4A6866',
          tint: '#EDF4F3',
        },
        primary: {
          DEFAULT: '#013230',
          dark: '#092F2D',
          light: '#0A524F',
        },
        cream: {
          DEFAULT: '#F3EBDD',
          light: '#F9F5EE',
          warm: '#E8DCC8',
        },
        accent: {
          DEFAULT: '#FF6A1F',
          hover: '#E55A14',
          soft: '#FFF1E8',
          border: '#FFD4BC',
        },
        surface: {
          white: '#FFFFFF',
          gray: '#E8EAE7',
        },
      },
      fontFamily: {
        sans: [
          '"Inter"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 2px 8px rgba(1, 50, 48, 0.04), 0 8px 24px rgba(1, 50, 48, 0.03)',
        'card-hover': '0 6px 18px rgba(1, 50, 48, 0.08), 0 14px 32px rgba(1, 50, 48, 0.05)',
        fluid: '0 10px 30px -8px rgba(255, 106, 31, 0.35)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'fluid-blob': {
          '0%, 100%': {
            borderRadius: '44% 56% 62% 38% / 48% 42% 58% 52%',
            transform: 'translate(0px, 0px) scale(1)',
          },
          '33%': {
            borderRadius: '58% 42% 46% 54% / 38% 58% 42% 62%',
            transform: 'translate(14px, -12px) scale(1.03)',
          },
          '66%': {
            borderRadius: '38% 62% 54% 46% / 56% 44% 56% 44%',
            transform: 'translate(-10px, 10px) scale(0.98)',
          },
        },
        'fluid-float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        'scale-in': 'scale-in 240ms cubic-bezier(0.22, 1, 0.36, 1)',
        'fluid-blob': 'fluid-blob 13s ease-in-out infinite',
        'fluid-blob-slow': 'fluid-blob 15s ease-in-out infinite reverse',
        'fluid-float': 'fluid-float 11s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
