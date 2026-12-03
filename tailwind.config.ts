import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        kipita: {
          red: 'hsl(var(--kipita-red))',
          'red-dk': 'hsl(var(--kipita-red-dk))',
          'red-lt': 'hsl(var(--kipita-red-lt))',
          navy: 'hsl(var(--kipita-navy))',
          'navy-card': 'hsl(var(--kipita-navy-card))',
          green: 'hsl(var(--kipita-green))',
          teal: 'hsl(var(--kipita-teal))',
          warning: 'hsl(var(--kipita-warning))',
          blue: 'hsl(var(--kipita-blue))',
          btc: 'hsl(var(--kipita-btc))',
        },
        w: {
          secondary: 'hsl(var(--w-secondary))',
          accent: 'hsl(var(--w-accent))',
          danger: 'hsl(var(--w-danger))',
          success: 'hsl(var(--w-success))',
          warning: 'hsl(var(--w-warning))',
          bar: 'hsl(var(--w-bar))',
          'bar-fg': 'hsl(var(--w-bar-fg))',
          places: 'hsl(var(--w-tab-places))',
          advisory: 'hsl(var(--w-tab-advisory))',
          perks: 'hsl(var(--w-tab-perks))',
        },
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: 'hsl(var(--card))',
        'card-foreground': 'hsl(var(--card-foreground))',
        border: 'hsl(var(--border))',
        muted: 'hsl(var(--muted))',
        'muted-foreground': 'hsl(var(--muted-foreground))',
        primary: 'hsl(var(--primary))',
        'primary-foreground': 'hsl(var(--primary-foreground))',
      },
      fontFamily: {
        sans: ['Montserrat', 'sans-serif'],
      },
      boxShadow: { card: 'var(--w-shadow-card)' },
      borderRadius: {
        kipita: '18px',
        'kipita-sm': '10px',
        'kipita-lg': '24px',
      },
    },
  },
  plugins: [require('@tailwindcss/container-queries')],
} satisfies Config;
