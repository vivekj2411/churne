/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FAF8F3',
        beige: '#E8DDCE',
        cream: '#FDFBF7',
        taupe: '#C7AA8B',
        mocha: '#96745A',
        espresso: '#493629',
        ink: '#2E241D',
        muted: '#7C6D60',
        sage: '#7F8C72',
        clay: '#B46A4F',
        gold: '#C9A227',
      },
      fontFamily: {
        serif: ['Fraunces Variable', 'Iowan Old Style', 'Palatino Linotype', 'Georgia', 'serif'],
        sans: ['Manrope Variable', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 12px 32px -20px rgba(73, 54, 41, 0.20)',
        card: '0 1px 2px rgba(73, 54, 41, 0.03), 0 10px 28px -24px rgba(73, 54, 41, 0.16)',
        lift: '0 20px 48px -28px rgba(73, 54, 41, 0.26)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      backgroundImage: {
        'warm-grain': 'radial-gradient(circle at 20% 10%, rgba(199,170,139,0.22), transparent 45%), radial-gradient(circle at 85% 30%, rgba(150,116,90,0.16), transparent 40%)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        marquee: 'marquee 36s linear infinite',
        shimmer: 'shimmer 2.4s linear infinite',
      },
    },
  },
  plugins: [],
}
