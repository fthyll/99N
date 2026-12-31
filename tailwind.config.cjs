/**
 * Tailwind build config. Replaces the Play CDN's inline tailwind.config from
 * index.html; same tokens so the utility classes resolve identically.
 * content covers every file that can emit a utility class: index.html plus the
 * JS render modules (literal class strings in template literals are scanned as-is).
 */
module.exports = {
    content: ['./index.html', './js/**/*.js'],
    theme: {
        extend: {
            colors: {
                white: 'rgb(var(--t-white) / <alpha-value>)',
                gold: {
                    DEFAULT: 'rgb(var(--gold) / <alpha-value>)',
                    bright: 'rgb(var(--gold-bright) / <alpha-value>)',
                    deep: 'rgb(var(--gold-deep) / <alpha-value>)',
                },
                gray: {
                    300: 'rgb(var(--g300) / <alpha-value>)',
                    400: 'rgb(var(--g400) / <alpha-value>)',
                    500: 'rgb(var(--g500) / <alpha-value>)',
                    600: 'rgb(var(--g600) / <alpha-value>)',
                    700: 'rgb(var(--g700) / <alpha-value>)',
                    800: 'rgb(var(--g800) / <alpha-value>)',
                    900: 'rgb(var(--g900) / <alpha-value>)',
                },
                inset: 'rgb(var(--s-inset))',
                card: 'rgb(var(--s-card))',
                raise: 'rgb(var(--s-hover))',
            },
            fontFamily: {
                sans: ['Clash', 'system-ui', 'sans-serif'],
                body: ['Clash', 'system-ui', 'sans-serif'],
                display: ['Clash', 'system-ui', 'sans-serif'],
            },
        },
    },
    // Classes toggled at runtime or built from variables the scanner can't see.
    // ponytail: keep empty; add a string here only when a real class is missing.
    safelist: [],
};
