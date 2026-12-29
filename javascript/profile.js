(() => {
    const NAME_KEY = 'luna:name';
    const AVATAR_KEY = 'luna:avatar';
    const SIZE = 256;
    const PREVIEW = 240;
    const MASK_INSET = 12;
    const CIRCLE = PREVIEW - MASK_INSET * 2;
    const MAX_LENGTH = 45000;

    try {
        for (const key of Object.keys(localStorage)) {
            if (key.startsWith('luna:discord')) localStorage.removeItem(key);
        }
    } catch (_) { }

    const updateSliderFill = window.updateSliderFill || function (slider) {
        if (!slider || slider.type !== 'range' || slider.classList.contains('theme-hue')) return;
        const min = slider.min !== '' ? parseFloat(slider.min) : 0;
        const max = slider.max !== '' ? parseFloat(slider.max) : 100;
        const val = slider.value !== '' ? parseFloat(slider.value) : min;
        const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
        slider.style.setProperty('--slider-pct', pct + '%');
    };
    window.updateSliderFill = updateSliderFill;

    if (!window.__lunaSliderListenerAttached) {
        window.__lunaSliderListenerAttached = true;
        document.addEventListener('input', (e) => {
            if (e.target && e.target.type === 'range') updateSliderFill(e.target);
        }, { passive: true });
        document.addEventListener('pointerdown', (e) => {
            if (e.target && e.target.type === 'range') {
                e.target.classList.add('is-adjusting');
                updateSliderFill(e.target);
            }
        }, { passive: true });
        const clear = () => {
            document.querySelectorAll('input[type="range"].is-adjusting').forEach((s) => s.classList.remove('is-adjusting'));
        };
        document.addEventListener('pointerup', clear, { passive: true });
        document.addEventListener('pointercancel', clear, { passive: true });
    }

    function getName() {
        try {
            return localStorage.getItem(NAME_KEY) || '';
        } catch (_) {
            return '';
        }
    }

    function setName(name) {
        const clean = String(name || '').trim().slice(0, 32);
        try {
            if (clean) localStorage.setItem(NAME_KEY, clean);
            else localStorage.removeItem(NAME_KEY);
        } catch (_) {
        }
        return clean;
    }

    function getAvatar() {
        try {
            const stored = localStorage.getItem(AVATAR_KEY);
            return isAvatar(stored) ? stored : null;
        } catch (_) {
            return null;
        }
    }

    function setAvatar(dataUrl) {
        try {
            if (dataUrl) localStorage.setItem(AVATAR_KEY, dataUrl);
            else localStorage.removeItem(AVATAR_KEY);
        } catch (_) {
        }
        return dataUrl || null;
    }

    function isAvatar(value) {
        return (
            typeof value === 'string' &&
            value.length <= MAX_LENGTH &&
            /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)
        );
    }

    const BANNER_KEY = 'luna:banner';
    const BANNER_WIDTH = 480;
    const BANNER_HEIGHT = 160;
    const BANNER_PREVIEW_W = 300;
    const BANNER_PREVIEW_H = 100;
    const BANNER_MAX_LENGTH = 45000;

    function getBanner() {
        try {
            const stored = localStorage.getItem(BANNER_KEY);
            return isBanner(stored) ? stored : null;
        } catch (_) {
            return null;
        }
    }

    function setBanner(dataUrl) {
        try {
            if (dataUrl) localStorage.setItem(BANNER_KEY, dataUrl);
            else localStorage.removeItem(BANNER_KEY);
        } catch (_) { }
        return dataUrl || null;
    }

    function isBanner(value) {
        return (
            typeof value === 'string' &&
            value.length <= BANNER_MAX_LENGTH &&
            /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)
        );
    }

    function coverScale(pictureW, pictureH, frameW, frameH, rotation) {
        const radians = (rotation * Math.PI) / 180;
        const cos = Math.abs(Math.cos(radians));
        const sin = Math.abs(Math.sin(radians));
        return Math.max(
            (cos * frameW + sin * frameH) / pictureW,
            (sin * frameW + cos * frameH) / pictureH
        );
    }

    function clampCircleOffset(view, pictureW, pictureH, diameter) {
        const radians = (view.rotation * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);
        const radius = diameter / 2;
        const maxU = Math.max(0, pictureW / 2 - radius);
        const maxV = Math.max(0, pictureH / 2 - radius);
        const u = Math.max(-maxU, Math.min(maxU, view.x * cos + view.y * sin));
        const v = Math.max(-maxV, Math.min(maxV, -view.x * sin + view.y * cos));
        view.x = u * cos - v * sin;
        view.y = u * sin + v * cos;
    }

    function clampOffset(view, pictureW, pictureH, frameW, frameH) {
        const radians = (view.rotation * Math.PI) / 180;
        const cos = Math.abs(Math.cos(radians));
        const sin = Math.abs(Math.sin(radians));
        const fw = frameW / 2;
        const fh = frameH / 2;
        const pw = pictureW / 2;
        const ph = pictureH / 2;
        const FLAT = 1e-6;

        const maxX = (absY) => {
            let limit = Infinity;
            if (cos > FLAT) limit = Math.min(limit, (pw - sin * (fh + absY)) / cos - fw);
            if (sin > FLAT) limit = Math.min(limit, (ph - cos * (fh + absY)) / sin - fw);
            return Math.max(0, limit);
        };
        const maxY = (absX) => {
            let limit = Infinity;
            if (sin > FLAT) limit = Math.min(limit, (pw - cos * (fw + absX)) / sin - fh);
            if (cos > FLAT) limit = Math.min(limit, (ph - sin * (fw + absX)) / cos - fh);
            return Math.max(0, limit);
        };

        const pin = (value, max) => Math.max(-max, Math.min(max, value));
        view.x = pin(view.x, maxX(Math.abs(view.y)));
        view.y = pin(view.y, maxY(Math.abs(view.x)));
    }

    async function edit(file) {
        if (!file || !/^image\//.test(file.type)) throw new Error('O arquivo não é uma imagem.');
        const bitmap = await createImageBitmap(file);

        const view = { zoom: 1, rotation: 0, x: 0, y: 0 };
        const baseScale = () => CIRCLE / Math.min(bitmap.width, bitmap.height);

        const ui = buildEditor();
        const ctx = ui.canvas.getContext('2d');

        function draw(target, size, span) {
            const k = size / span;
            target.clearRect(0, 0, size, size);
            target.fillStyle = '#161616';
            target.fillRect(0, 0, size, size);
            target.save();
            target.imageSmoothingEnabled = true;
            target.imageSmoothingQuality = 'high';
            target.translate(size / 2 + view.x * k, size / 2 + view.y * k);
            target.rotate((view.rotation * Math.PI) / 180);
            const scale = baseScale() * view.zoom * k;
            const w = bitmap.width * scale;
            const h = bitmap.height * scale;
            target.drawImage(bitmap, -w / 2, -h / 2, w, h);
            target.restore();
        }

        const render = () => {
            const scale = baseScale() * view.zoom;
            clampCircleOffset(view, bitmap.width * scale, bitmap.height * scale, CIRCLE);
            draw(ctx, PREVIEW, PREVIEW);
        };
        render();

        return new Promise((resolve) => {
            const close = (value) => {
                document.removeEventListener('keydown', onKey);
                ui.root.remove();
                if (bitmap.close) bitmap.close();
                resolve(value);
            };

            const onKey = (event) => {
                if (event.key === 'Escape') close(null);
            };
            document.addEventListener('keydown', onKey);

            ui.zoom.addEventListener('input', () => {
                view.zoom = Number(ui.zoom.value);
                render();
            });

            ui.rotation.addEventListener('input', () => {
                view.rotation = Number(ui.rotation.value);
                render();
            });

            ui.reset.addEventListener('click', () => {
                view.zoom = 1;
                view.rotation = 0;
                view.x = 0;
                view.y = 0;
                ui.zoom.value = '1';
                ui.rotation.value = '0';
                ui.zoom.dispatchEvent(new Event('input', { bubbles: true }));
                ui.rotation.dispatchEvent(new Event('input', { bubbles: true }));
                render();
            });

            ui.canvas.addEventListener('pointerdown', (event) => {
                event.preventDefault();
                const startX = event.clientX - view.x;
                const startY = event.clientY - view.y;
                const move = (e) => {
                    view.x = e.clientX - startX;
                    view.y = e.clientY - startY;
                    render();
                };
                const up = () => {
                    ui.canvas.removeEventListener('pointermove', move);
                    ui.canvas.removeEventListener('pointerup', up);
                    ui.canvas.removeEventListener('pointercancel', up);
                };
                try {
                    ui.canvas.setPointerCapture(event.pointerId);
                } catch (_) {
                }
                ui.canvas.addEventListener('pointermove', move);
                ui.canvas.addEventListener('pointerup', up);
                ui.canvas.addEventListener('pointercancel', up);
            });

            ui.cancel.addEventListener('click', () => close(null));
            ui.root.addEventListener('click', (event) => {
                if (event.target === ui.root) close(null);
            });

            ui.save.addEventListener('click', () => {
                const out = document.createElement('canvas');
                out.width = SIZE;
                out.height = SIZE;
                draw(out.getContext('2d'), SIZE, CIRCLE);
                const url = encode(out);
                if (url) return close(url);
                ui.error.textContent = 'Esta imagem não pode ser reduzida o suficiente. Tente outra.';
                ui.error.hidden = false;
            });
        });
    }

    function encode(canvas) {
        try {
            for (const quality of [0.90, 0.82, 0.72, 0.60, 0.50]) {
                const url = canvas.toDataURL('image/webp', quality);
                if (url && url.startsWith('data:image/webp') && url.length <= MAX_LENGTH) return url;
            }
        } catch (_) { }
        try {
            for (const quality of [0.85, 0.75, 0.65, 0.50, 0.40]) {
                const url = canvas.toDataURL('image/jpeg', quality);
                if (url && url.length <= MAX_LENGTH) return url;
            }
        } catch (_) { }
        return null;
    }

    function buildEditor() {
        const root = document.createElement('div');
        root.className = 'editor';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Ajustar sua imagem');
        root.innerHTML =
            '<div class="editor-card">' +
            '<h2>Ajustar sua imagem</h2>' +
            '<div class="editor-stage">' +
            '<canvas width="' + PREVIEW + '" height="' + PREVIEW + '"></canvas>' +
            '<div class="editor-mask" style="inset: ' + MASK_INSET + 'px"></div>' +
            '</div>' +
            '<label class="menu-row"><span>Tamanho</span>' +
            '<input class="editor-zoom" type="range" min="1" max="4" step="0.01" value="1" style="--slider-pct: 0%;" /></label>' +
            '<label class="menu-row"><span>Rotação</span>' +
            '<input class="editor-rotation" type="range" min="-180" max="180" step="1" value="0" style="--slider-pct: 50%;" /></label>' +
            '<div class="editor-actions">' +
            '<button type="button" class="btn btn-small editor-reset">Redefinir</button>' +
            '<span class="editor-spacer"></span>' +
            '<button type="button" class="btn btn-small editor-cancel">Cancelar</button>' +
            '<button type="button" class="btn btn-small btn-primary editor-save">Salvar</button>' +
            '</div>' +
            '<p class="error editor-error" role="alert" hidden></p>' +
            '</div>';

        document.body.appendChild(root);
        return {
            root,
            canvas: root.querySelector('canvas'),
            zoom: root.querySelector('.editor-zoom'),
            rotation: root.querySelector('.editor-rotation'),
            reset: root.querySelector('.editor-reset'),
            cancel: root.querySelector('.editor-cancel'),
            save: root.querySelector('.editor-save'),
            error: root.querySelector('.editor-error'),
        };
    }

    function mountPicker(options) {
        const nameInput = options.nameInput;
        const avatarEl = options.avatarEl;
        const fileInput = options.fileInput;
        const onChange = options.onChange || function () { };
        const onError = options.onError || function () { };

        function repaint() {
            const avatar = getAvatar();
            paint(avatarEl, (nameInput && nameInput.value) || 'Visitante', avatar);
            if (options.clearBtn) options.clearBtn.hidden = !avatar;
        }

        function apply(dataUrl) {
            setAvatar(dataUrl);
            repaint();
            onChange(dataUrl);
        }

        if (nameInput) nameInput.addEventListener('input', repaint);
        if (options.changeBtn) options.changeBtn.addEventListener('click', () => fileInput.click());
        if (options.clearBtn) options.clearBtn.addEventListener('click', () => apply(null));

        fileInput.addEventListener('change', async () => {
            const file = fileInput.files && fileInput.files[0];
            fileInput.value = '';
            if (!file) return;
            try {
                const picture = await edit(file);
                if (picture) apply(picture);
            } catch (err) {
                console.error(err);
                onError(err.message || 'Não foi possível ler essa imagem.');
            }
        });

        repaint();
        return { repaint, open: () => fileInput.click() };
    }

    const MARK_URL = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src)
        ? new URL('../assets/moon.svg', document.currentScript.src).href
        : './assets/moon.svg';

    function markHue(name) {
        let hash = 0;
        for (const char of String(name || '')) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
        return hash % 360;
    }

    function markColor(name) {
        return 'hsl(' + markHue(name) + ' 58% 48%)';
    }

    function paint(element, name, avatar) {
        if (!element) return;
        const paintedName = String(name || '');
        const paintedAvatar = avatar || '';
        if (element.__lunaName === paintedName && element.__lunaAvatar === paintedAvatar) return;
        element.__lunaName = paintedName;
        element.__lunaAvatar = paintedAvatar;

        element.textContent = '';
        if (isAvatar(avatar)) {
            const img = document.createElement('img');
            img.src = avatar;
            img.alt = '';
            element.style.background = 'none';
            element.classList.remove('avatar-mark');
            element.appendChild(img);
            return;
        }
        element.style.background = '';
        element.style.backgroundColor = markColor(paintedName);
        element.classList.add('avatar-mark');
    }

    let markImage = null;
    function loadMark() {
        if (!markImage) {
            markImage = new Promise((resolve) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = () => resolve(null);
                img.src = MARK_URL;
            });
        }
        return markImage;
    }

    async function drawMark(ink, name, cx, cy, radius) {
        const mark = await loadMark();
        ink.fillStyle = markColor(name);
        ink.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        if (!mark) return;
        const size = radius * MARK_SCALE * 2;
        ink.drawImage(mark, cx - size / 2, cy - size / 2, size, size);
    }

    const MARK_SCALE = 0.56;

    const bannerTintCache = new Map();
    function tintBanner(seed) {
        const key = String(seed || '');
        if (bannerTintCache.has(key)) return bannerTintCache.get(key);
        let hash = 0;
        for (const char of key) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
        const hue = hash % 360;
        const color = 'hsl(' + hue + ' 35% 20%)';
        if (bannerTintCache.size > 100) bannerTintCache.clear();
        bannerTintCache.set(key, color);
        return color;
    }

    function paintBanner(element, banner, fallbackSeed) {
        if (!element) return;
        const painted = banner || '';
        const seed = fallbackSeed || '';
        if (element.__lunaBanner === painted && element.__lunaBannerSeed === seed) return;
        element.__lunaBanner = painted;
        element.__lunaBannerSeed = seed;

        if (isBanner(banner)) {
            element.style.backgroundImage = 'url(' + banner + ')';
            element.style.backgroundSize = 'cover';
            element.style.backgroundPosition = 'center';
            element.classList.add('has-image');
        } else {
            element.style.backgroundImage = 'none';
            element.style.background = tintBanner(fallbackSeed);
            element.classList.remove('has-image');
        }
    }

    function encodeBanner(canvas) {
        for (const quality of [0.82, 0.72, 0.58, 0.45, 0.35]) {
            const url = canvas.toDataURL('image/jpeg', quality);
            if (url.length <= BANNER_MAX_LENGTH) return url;
        }
        return null;
    }

    function buildBannerEditor() {
        const root = document.createElement('div');
        root.className = 'editor banner-editor-modal';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Ajustar seu banner');
        root.innerHTML =
            '<div class="editor-card banner-editor-card">' +
            '<h2>Ajustar seu banner</h2>' +
            '<div class="editor-stage banner-stage">' +
            '<canvas width="' + BANNER_PREVIEW_W + '" height="' + BANNER_PREVIEW_H + '"></canvas>' +
            '<div class="banner-editor-mask"></div>' +
            '</div>' +
            '<label class="menu-row"><span>Tamanho</span>' +
            '<input class="editor-zoom" type="range" min="1" max="4" step="0.01" value="1" style="--slider-pct: 0%;" /></label>' +
            '<label class="menu-row"><span>Rotação</span>' +
            '<input class="editor-rotation" type="range" min="-180" max="180" step="1" value="0" style="--slider-pct: 50%;" /></label>' +
            '<div class="editor-actions">' +
            '<button type="button" class="btn btn-small editor-reset">Redefinir</button>' +
            '<span class="editor-spacer"></span>' +
            '<button type="button" class="btn btn-small editor-cancel">Cancelar</button>' +
            '<button type="button" class="btn btn-small btn-primary editor-save">Salvar</button>' +
            '</div>' +
            '<p class="error editor-error" role="alert" hidden></p>' +
            '</div>';

        document.body.appendChild(root);
        return {
            root,
            canvas: root.querySelector('canvas'),
            zoom: root.querySelector('.editor-zoom'),
            rotation: root.querySelector('.editor-rotation'),
            reset: root.querySelector('.editor-reset'),
            cancel: root.querySelector('.editor-cancel'),
            save: root.querySelector('.editor-save'),
            error: root.querySelector('.editor-error'),
        };
    }

    async function editBanner(file) {
        if (!file || !/^image\//.test(file.type)) throw new Error('Esse arquivo não é uma imagem.');
        const bitmap = await createImageBitmap(file);

        const view = { zoom: 1, rotation: 0, x: 0, y: 0 };
        const baseScale = () =>
            coverScale(bitmap.width, bitmap.height, BANNER_PREVIEW_W, BANNER_PREVIEW_H, view.rotation);

        const ui = buildBannerEditor();
        const ctx = ui.canvas.getContext('2d');

        function draw(target, w, h) {
            const kw = w / BANNER_PREVIEW_W;
            const kh = h / BANNER_PREVIEW_H;
            target.clearRect(0, 0, w, h);
            target.fillStyle = '#161616';
            target.fillRect(0, 0, w, h);
            target.save();
            target.translate(w / 2 + view.x * kw, h / 2 + view.y * kh);
            target.rotate((view.rotation * Math.PI) / 180);
            const scale = baseScale() * view.zoom * kw;
            const bw = bitmap.width * scale;
            const bh = bitmap.height * scale;
            target.drawImage(bitmap, -bw / 2, -bh / 2, bw, bh);
            target.restore();
        }

        const render = () => {
            const scale = baseScale() * view.zoom;
            clampOffset(view, bitmap.width * scale, bitmap.height * scale,
                BANNER_PREVIEW_W, BANNER_PREVIEW_H);
            draw(ctx, BANNER_PREVIEW_W, BANNER_PREVIEW_H);
        };
        render();

        return new Promise((resolve) => {
            const close = (value) => {
                document.removeEventListener('keydown', onKey);
                ui.root.remove();
                if (bitmap.close) bitmap.close();
                resolve(value);
            };

            const onKey = (event) => {
                if (event.key === 'Escape') close(null);
            };
            document.addEventListener('keydown', onKey);

            ui.zoom.addEventListener('input', () => {
                view.zoom = Number(ui.zoom.value);
                render();
            });

            ui.rotation.addEventListener('input', () => {
                view.rotation = Number(ui.rotation.value);
                render();
            });

            ui.reset.addEventListener('click', () => {
                view.zoom = 1;
                view.rotation = 0;
                view.x = 0;
                view.y = 0;
                ui.zoom.value = '1';
                ui.rotation.value = '0';
                ui.zoom.dispatchEvent(new Event('input', { bubbles: true }));
                ui.rotation.dispatchEvent(new Event('input', { bubbles: true }));
                render();
            });

            ui.canvas.addEventListener('pointerdown', (event) => {
                event.preventDefault();
                const startX = event.clientX - view.x;
                const startY = event.clientY - view.y;
                const move = (e) => {
                    view.x = e.clientX - startX;
                    view.y = e.clientY - startY;
                    render();
                };
                const up = () => {
                    ui.canvas.removeEventListener('pointermove', move);
                    ui.canvas.removeEventListener('pointerup', up);
                    ui.canvas.removeEventListener('pointercancel', up);
                };
                try {
                    ui.canvas.setPointerCapture(event.pointerId);
                } catch (_) { }
                ui.canvas.addEventListener('pointermove', move);
                ui.canvas.addEventListener('pointerup', up);
                ui.canvas.addEventListener('pointercancel', up);
            });

            ui.cancel.addEventListener('click', () => close(null));
            ui.root.addEventListener('click', (event) => {
                if (event.target === ui.root) close(null);
            });

            ui.save.addEventListener('click', () => {
                const out = document.createElement('canvas');
                out.width = BANNER_WIDTH;
                out.height = BANNER_HEIGHT;
                draw(out.getContext('2d'), BANNER_WIDTH, BANNER_HEIGHT);
                const url = encodeBanner(out);
                if (url) return close(url);
                ui.error.textContent = 'Não foi possível reduzir o tamanho desse banner o suficiente. Tente outro.';
                ui.error.hidden = false;
            });
        });
    }

    window.LunaProfile = {
        getName,
        setName,
        getAvatar,
        setAvatar,
        isAvatar,
        getBanner,
        setBanner,
        isBanner,
        edit,
        editBanner,
        encode,
        encodeBanner,
        paint,
        paintBanner,
        markColor,
        markHue,
        drawMark,
        mountPicker,
        SIZE,
        MAX_LENGTH,
        BANNER_WIDTH,
        BANNER_HEIGHT,
        BANNER_MAX_LENGTH,
    };
})();
