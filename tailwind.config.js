import defaultTheme from 'tailwindcss/defaultTheme';
import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './vendor/laravel/framework/src/Illuminate/Pagination/resources/views/*.blade.php',
        './storage/framework/views/*.php',
        './resources/views/**/*.blade.php',
        './resources/js/**/*.tsx',
    ],

    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', ...defaultTheme.fontFamily.sans],
                display: ['"Bricolage Grotesque"', 'Inter', ...defaultTheme.fontFamily.sans],
            },
            colors: {
                brand: {
                    green: '#0B3E09',
                    orange: '#DC7112',
                    // Public-site palette: deep green ink, warm cream paper,
                    // and the flag's gold/red used sparingly as accents.
                    ink: '#072A06',
                    cream: '#FBF6EC',
                    gold: '#F5B800',
                    red: '#D21034',
                }
            },
            keyframes: {
                marquee: {
                    '0%': { transform: 'translateX(0%)' },
                    '100%': { transform: 'translateX(-100%)' },
                },
                marquee2: {
                    '0%': { transform: 'translateX(100%)' },
                    '100%': { transform: 'translateX(0%)' },
                },
            },
            animation: {
                marquee: 'marquee 25s linear infinite',
                marquee2: 'marquee2 25s linear infinite',
            },
        },
    },

    plugins: [forms],
};
