(() => {
    const nameInput = document.getElementById('name');
    const codeInput = document.getElementById('code');
    const createForm = document.getElementById('create-form');
    const joinForm = document.getElementById('join-form');
    const errorEl = document.getElementById('error');

    const el = {
        profileModal: document.getElementById('profile-modal'),
        profileModalBackdrop: document.getElementById('profile-modal-backdrop'),
        profileModalClose: document.getElementById('profile-modal-close'),
        profileModalBanner: document.getElementById('profile-modal-banner'),
        bannerChangeBtn: document.getElementById('banner-change-btn'),
        bannerClearBtn: document.getElementById('banner-clear-btn'),
        bannerFile: document.getElementById('banner-file'),
        profileModalAvatar: document.getElementById('profile-modal-avatar'),
        profileAvatarChange: document.getElementById('profile-avatar-change'),
        profileAvatarClear: document.getElementById('profile-avatar-clear'),
        profileAvatarFile: document.getElementById('profile-avatar-file'),
        profileModalSave: document.getElementById('profile-modal-save'),
    };

    function fail(message) {
        errorEl.textContent = message;
        errorEl.hidden = false;
    }

    const urlParams = new URLSearchParams(location.search);
    if (urlParams.has('deleted') || urlParams.has('expired')) {
        fail('Esta sala expirou ou não existe mais.');
        history.replaceState(null, '', location.pathname);
    }

    nameInput.value = LunaProfile.getName();

    function rememberName() {
        LunaProfile.setName(nameInput.value);
    }

    nameInput.addEventListener('change', rememberName);
    nameInput.addEventListener('blur', rememberName);

    const barAvatar = document.getElementById('bar-avatar');

    function paintProfile() {
        const name = nameInput.value.trim() || LunaProfile.getName() || 'Visitante';
        LunaProfile.paint(barAvatar, name, LunaProfile.getAvatar());
    }

    paintProfile();

    let modalBanner = null;
    let modalAvatar = null;

    function renderModalPreview() {
        const name = (nameInput.value || LunaProfile.getName() || 'Visitante').trim();
        LunaProfile.paintBanner(el.profileModalBanner, modalBanner, name);
        LunaProfile.paint(el.profileModalAvatar, name, modalAvatar);
        if (el.bannerClearBtn) el.bannerClearBtn.hidden = !modalBanner;
        if (el.profileAvatarClear) el.profileAvatarClear.hidden = !modalAvatar;
    }

    function openModal() {
        modalBanner = LunaProfile.getBanner();
        modalAvatar = LunaProfile.getAvatar();
        nameInput.value = LunaProfile.getName();
        renderModalPreview();
        el.profileModal.hidden = false;
        document.addEventListener('keydown', handleModalKey);
        el.profileModalClose.focus();
    }

    function closeModal() {
        el.profileModal.hidden = true;
        document.removeEventListener('keydown', handleModalKey);
    }

    function handleModalKey(event) {
        if (event.key === 'Escape') closeModal();
    }

    function saveChanges() {
        LunaProfile.setName(nameInput.value);
        LunaProfile.setAvatar(modalAvatar);
        LunaProfile.setBanner(modalBanner);
        renderModalPreview();
        paintProfile();
        closeModal();
    }

    el.profileModalClose.addEventListener('click', closeModal);
    el.profileModalBackdrop.addEventListener('click', closeModal);
    el.profileModalSave.addEventListener('click', saveChanges);
    nameInput.addEventListener('input', () => {
        renderModalPreview();
        paintProfile();
    });

    el.bannerChangeBtn.addEventListener('click', () => el.bannerFile.click());
    el.bannerFile.addEventListener('change', async () => {
        const file = el.bannerFile.files && el.bannerFile.files[0];
        el.bannerFile.value = '';
        if (!file) return;
        try {
            const cropped = await LunaProfile.editBanner(file);
            if (cropped) {
                modalBanner = cropped;
                renderModalPreview();
            }
        } catch (error) {
            fail(error.message || 'Não foi possível carregar este banner.');
        }
    });

    el.bannerClearBtn.addEventListener('click', () => {
        modalBanner = null;
        renderModalPreview();
    });

    el.profileAvatarChange.addEventListener('click', () => el.profileAvatarFile.click());
    el.profileAvatarFile.addEventListener('change', async () => {
        const file = el.profileAvatarFile.files && el.profileAvatarFile.files[0];
        el.profileAvatarFile.value = '';
        if (!file) return;
        try {
            const cropped = await LunaProfile.edit(file);
            if (cropped) {
                modalAvatar = cropped;
                renderModalPreview();
            }
        } catch (error) {
            fail(error.message || 'Não foi possível carregar esta imagem.');
        }
    });

    el.profileAvatarClear.addEventListener('click', () => {
        modalAvatar = null;
        renderModalPreview();
    });

    document.getElementById('bar-profile').addEventListener('click', openModal);

    createForm.addEventListener('submit', (event) => {
        event.preventDefault();
        rememberName();
        location.href = './room.html?create=1';
    });

    function codeInLink(text) {
        let raw = String(text || '').trim();
        const hash = raw.indexOf('#');
        if (hash !== -1) raw = raw.slice(0, hash);
        const query = raw.indexOf('?');
        if (query === -1) return null;

        let params;
        try {
            params = new URLSearchParams(raw.slice(query + 1));
        } catch (_) {
            return null;
        }
        const code = (params.get('room') || params.get('code') || '').trim().toUpperCase();
        return window.ASTRA.roomCodePattern.test(code) ? code : null;
    }

    joinForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const code = codeInput.value.trim().toUpperCase();
        if (!window.ASTRA.roomCodePattern.test(code)) return fail('O código da sala deve ter de 4 a 12 letras ou números.');
        rememberName();
        location.href = './room.html?room=' + encodeURIComponent(code) + '&go=1';
    });

    codeInput.addEventListener('input', () => {
        codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        errorEl.hidden = true;
    });

    codeInput.addEventListener('paste', (event) => {
        const clipboard = event.clipboardData || window.clipboardData;
        if (!clipboard) return;
        const code = codeInLink(clipboard.getData('text'));
        if (!code) return;
        event.preventDefault();
        codeInput.value = code;
        errorEl.hidden = true;
    });
})();
