/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        emi: {
          red: '#FE1E2E',
          'red-hover': '#D61826',
          'red-dark': '#B91420',
          'red-soft': 'rgba(254, 30, 46, 0.08)',
          'red-badge': 'rgba(254, 30, 46, 0.15)',
          gray: '#717171',
          'gray-dark': '#58595B',
          dark: '#1A1D20',
          black: '#0C0E10',
        }
      }
    },
  },
  plugins: [],
}
