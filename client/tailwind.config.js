/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Festive gold
        primary: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#ffd54a',
          500: '#fbbf24',
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
          950: '#451a03',
        },
        // Muted text tones tuned for the red/green festive surfaces
        gray: {
          300: '#f5efe6',
          400: '#e3dccf',
          500: '#c9c0b0',
        },
        red: {
          300: '#ffd6d6',
          400: '#ffb3b3',
        },
        // Christmas red page, pine green surfaces
        cyber: {
          dark: '#a8182a',
          surface: '#0e6338',
          card: '#117443',
          elevated: '#0b5230',
        },
        neon: {
          pink: '#e11d48',
          'pink-light': '#f43f5e',
          'pink-dark': '#be123c',
          green: '#39ff14',
          'green-light': '#7aff5c',
          'green-dark': '#2bcc10',
          purple: '#0284c7',
          'purple-light': '#0ea5e9',
          'purple-dark': '#0369a1',
          yellow: '#ffe600',
        },
        answer: {
          red: '#ff1744',
          blue: '#2979ff',
          yellow: '#ffea00',
          green: '#00e676',
          purple: '#d500f9',
          orange: '#ff6d00',
          teal: '#00e5ff',
          pink: '#ff4081',
        },
        game: {
          bg: '#a8182a',
          surface: '#0e6338',
          card: '#117443',
        },
      },
      fontFamily: {
        display: ['Montserrat', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'neon-cyan': '0 0 15px rgba(255,213,74,0.5), 0 0 30px rgba(255,213,74,0.2)',
        'neon-pink': '0 0 15px rgba(225,29,72,0.5), 0 0 30px rgba(225,29,72,0.25)',
        'neon-green': '0 0 15px rgba(57,255,20,0.5), 0 0 30px rgba(57,255,20,0.2)',
        'neon-purple': '0 0 15px rgba(14,165,233,0.5), 0 0 30px rgba(14,165,233,0.2)',
        'neon-yellow': '0 0 15px rgba(255,230,0,0.5), 0 0 30px rgba(255,230,0,0.2)',
      },
      animation: {
        'slide-in': 'slideIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'fade-in': 'fadeIn 0.3s ease-out',
        'bounce-in': 'bounceIn 0.5s ease-out',
        'pulse-slow': 'pulse 3s infinite',
        'score-pop': 'scorePop 0.6s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'slide-out-right': 'slideOutRight 0.3s ease-in forwards',
        'modal-fade-in': 'modalFadeIn 0.2s ease-out',
        'modal-fade-out': 'modalFadeOut 0.2s ease-in forwards',
        'modal-scale-in': 'modalScaleIn 0.2s ease-out',
        'modal-scale-out': 'modalScaleOut 0.2s ease-in forwards',
        'skeleton-pulse': 'skeletonPulse 1.5s ease-in-out infinite',
        snowfall: 'snowfall linear infinite',
        'reaction-float': 'reactionFloat 3s ease-out forwards',
        'reaction-tap': 'reactionTap 0.3s ease-out',
      },
      keyframes: {
        snowfall: {
          '0%': { transform: 'translate3d(0, -10vh, 0)' },
          '100%': { transform: 'translate3d(var(--snow-drift, 20px), 110vh, 0)' },
        },
        slideIn: {
          '0%': { transform: 'translateX(-100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(100%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        bounceIn: {
          '0%': { transform: 'scale(0.3)', opacity: '0' },
          '50%': { transform: 'scale(1.05)' },
          '70%': { transform: 'scale(0.9)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        scorePop: {
          '0%': { transform: 'scale(0) translateY(0)', opacity: '1' },
          '50%': { transform: 'scale(1.2) translateY(-20px)', opacity: '1' },
          '100%': { transform: 'scale(1) translateY(-40px)', opacity: '0' },
        },
        slideInRight: {
          '0%': { transform: 'translateX(100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        slideOutRight: {
          '0%': { transform: 'translateX(0)', opacity: '1' },
          '100%': { transform: 'translateX(100%)', opacity: '0' },
        },
        modalFadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        modalFadeOut: {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        modalScaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        modalScaleOut: {
          '0%': { opacity: '1', transform: 'scale(1)' },
          '100%': { opacity: '0', transform: 'scale(0.95)' },
        },
        reactionFloat: {
          '0%': { transform: 'translate3d(0, 0, 0) scale(0.4)', opacity: '0' },
          '12%': { transform: 'translate3d(0, -6vh, 0) scale(1.15)', opacity: '1' },
          '20%': { transform: 'translate3d(calc(var(--reaction-drift, 0px) * 0.2), -12vh, 0) scale(1)', opacity: '1' },
          '75%': { opacity: '1' },
          '100%': { transform: 'translate3d(var(--reaction-drift, 0px), -62vh, 0) scale(1)', opacity: '0' },
        },
        reactionTap: {
          '0%': { transform: 'scale(1)' },
          '40%': { transform: 'scale(1.45) translateY(-6px)' },
          '100%': { transform: 'scale(1)' },
        },
        skeletonPulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.4' },
        },
      },
    },
  },
  plugins: [],
};
