const THEME_STORAGE_KEY = 'audience-theme';
let themePreference = null;

function systemPrefersDark() {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

function getEffectiveDarkMode() {
    const root = document.documentElement;
    if (root.classList.contains('theme-dark')) {
        return true;
    }
    if (root.classList.contains('theme-light')) {
        return false;
    }
    return systemPrefersDark();
}

function applyDarkMode(isDark) {
    const root = document.documentElement;
    root.classList.toggle('theme-dark', isDark);
    root.classList.toggle('theme-light', !isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
}

function applyThemeFromStorage() {
    try {
        const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
        themePreference = savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : null;
    } catch (_) {
        themePreference = null;
    }

    const isDark = themePreference === null ? systemPrefersDark() : themePreference === 'dark';
    applyDarkMode(isDark);
    return isDark;
}

// Anime l'icône du bouton de thème (la barre de navigation) sans bouger le bouton lui-même :
// son infobulle est un élément enfant et tournerait avec lui.
function animateThemeIcon(button, keyframes, options) {
    const icon = button.querySelector('i');
    if (!icon || typeof icon.animate !== 'function') {
        return;
    }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }
    icon.animate(keyframes, options);
}

function updateThemeToggleLabel(button, isDark) {
    if (!button) {
        return;
    }
    const label = isDark ? 'Activer le mode clair' : 'Activer le mode sombre';
    button.innerHTML = isDark
        ? '<i class="fa-solid fa-sun" aria-hidden="true"></i>'
        : '<i class="fa-solid fa-moon" aria-hidden="true"></i>';
    button.setAttribute('aria-label', label);
    if (button.hasAttribute('data-tooltip')) {
        button.setAttribute('data-tooltip', label);
        button.removeAttribute('title');
    } else {
        button.setAttribute('title', label);
    }
}

document.addEventListener('DOMContentLoaded', function() {
    const button = document.getElementById('themeToggle');
    const isDark = applyThemeFromStorage();

    updateThemeToggleLabel(button, isDark);

    if (window.matchMedia) {
        const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
        darkMedia.addEventListener('change', function() {
            // The classes describe the active theme; only a manual choice overrides the system.
            if (themePreference !== null) {
                return;
            }
            const autoDark = darkMedia.matches;
            applyDarkMode(autoDark);

            updateThemeToggleLabel(button, autoDark);
        });
    }

    if (!button) {
        return;
    }

    button.addEventListener('click', function() {
        const currentlyDark = getEffectiveDarkMode();
        const nextDark = !currentlyDark;
        themePreference = nextDark ? 'dark' : 'light';

        // Le bouton de la barre de navigation porte une infobulle : seule l'icône tourne.
        const iconOnly = button.hasAttribute('data-tooltip');
        if (iconOnly) {
            animateThemeIcon(button, [
                { transform: 'rotate(0deg) scale(1)', opacity: 1 },
                { transform: 'rotate(120deg) scale(0.4)', opacity: 0 }
            ], { duration: 200, easing: 'ease-in', fill: 'forwards' });
        } else {
            button.style.transition = 'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)';
            button.style.transform = 'rotate(360deg) scale(0.85)';
        }

        setTimeout(function() {
            applyDarkMode(nextDark);

            try {
                localStorage.setItem(THEME_STORAGE_KEY, themePreference);
            } catch (_) {
                // ignore storage issues
            }


            updateThemeToggleLabel(button, nextDark);

            if (iconOnly) {
                animateThemeIcon(button, [
                    { transform: 'rotate(-120deg) scale(0.4)', opacity: 0 },
                    { transform: 'rotate(0deg) scale(1)', opacity: 1 }
                ], { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
            } else {
                button.style.transform = 'rotate(0deg) scale(1)';
            }
        }, 200);
    });
});
