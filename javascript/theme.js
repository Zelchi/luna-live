(() => {
    const HUE_KEY = 'luna:tint-hue';
    const THEME_KEY = 'luna:theme';

    const SATURATION = 35;

    const THEMES = ['dark', 'light', 'oled', 'system'];
    const DEFAULT_THEME = 'dark';

    const prefersLight = window.matchMedia('(prefers-color-scheme: light)');

    function read(key) {
        try {
            return localStorage.getItem(key);
        } catch (_) {
            return null;
        }
    }

    function write(key, value) {
        try {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        } catch (_) {
        }
    }

    function getHue() {
        const stored = read(HUE_KEY);
        if (stored === null) return null;
        const hue = Number(stored);
        if (!Number.isFinite(hue)) return null;
        return ((Math.round(hue) % 360) + 360) % 360;
    }

    function setHue(hue) {
        write(HUE_KEY, hue === null ? null : String(hue));
        paint();
    }

    function getTheme() {
        const stored = read(THEME_KEY);
        return THEMES.indexOf(stored) === -1 ? DEFAULT_THEME : stored;
    }

    function setTheme(theme) {
        write(THEME_KEY, THEMES.indexOf(theme) === -1 ? null : theme);
        paint();
    }

    function resolveTheme() {
        const theme = getTheme();
        if (theme !== 'system') return theme;
        return prefersLight.matches ? 'light' : 'dark';
    }

    function paint() {
        const root = document.documentElement;
        const theme = resolveTheme();
        if (theme === DEFAULT_THEME) root.removeAttribute('data-theme');
        else root.setAttribute('data-theme', theme);

        const hue = getHue();
        if (hue === null) {
            root.style.removeProperty('--tint-h');
            root.style.removeProperty('--tint-s');
            return;
        }
        root.style.setProperty('--tint-h', String(hue));
        root.style.setProperty('--tint-s', SATURATION + '%');
    }

    paint();

    prefersLight.addEventListener('change', paint);

    window.LunaTheme = { getHue, setHue, getTheme, setTheme };

    document.addEventListener('dragstart', (event) => {
        if (event.target instanceof Element && event.target.closest('img, video, canvas')) {
            event.preventDefault();
        }
    });
})();