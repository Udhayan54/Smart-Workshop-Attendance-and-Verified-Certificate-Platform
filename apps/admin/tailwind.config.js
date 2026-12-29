/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        sidebar: '#013230',
        primary: {
          DEFAULT: '#FF6A1F',
          hover: '#E55A14',
        },
        canvas: '#F3EBDD',
        surface: '#FFFFFF',
        'table-header': '#F9F5EE',
        ink: '#092F2D',
        muted: '#4A6866',
        border: '#E8EAE7',
        'badge-bg': '#EDF4F3',
        'badge-text': '#013230',
      },
    },
  },
  plugins: [],
};
