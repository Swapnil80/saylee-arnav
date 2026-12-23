/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FAF8F5',
        cream: '#F3EFE9',
        sand: '#E8E1D6',
        charcoal: '#2C2A29',
        taupe: '#6F6862',
        champagne: '#C8A97E',
        'champagne-dark': '#A68657',
        'champagne-soft': '#EFE6D7',
        roseclay: '#B76E64',
        sage: '#6E7F6B',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        editorial: '0 12px 36px -16px rgba(44, 42, 41, 0.14)',
        soft: '0 4px 20px -8px rgba(44, 42, 41, 0.10)',
        float: '0 10px 30px -6px rgba(44, 42, 41, 0.22)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.8s ease-in-out infinite',
        'fade-up': 'fadeUp 0.35s ease-out both',
        'fade-in': 'fadeIn 0.2s ease-out both',
        'scale-in': 'scaleIn 0.22s ease-out both',
      },
    },
  },
  plugins: [],
};

