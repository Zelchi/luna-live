(() => {
    const LAYOUT_KEY = 'luna:layout';
    const compact = window.matchMedia('(max-width: 860px)');
    const isMobileDevice = () => {
        if (typeof navigator === 'undefined') return false;
        const ua = navigator.userAgent || '';
        if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
        if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
        return false;
    };
    const isMobilePlatform = () => compact.matches || isMobileDevice();
    const TILE_KINDS = ['user', 'screen', 'camera'];
    const tileKey = (id, kind) => id + ':' + kind;
    const getOrCreateTrackSet = (map, id) => {
        let set = map.get(id);
        if (!set) {
            set = new Set();
            map.set(id, set);
        }
        return set;
    };
    const LEAVE_DELAY_MS = 450;

    const SOUNDS_KEY = 'luna:sounds';

    function soundsOn() {
        try {
            return localStorage.getItem(SOUNDS_KEY) !== 'off';
        } catch (_) {
            return true;
        }
    }

    const VOICE_KEY = 'luna:voice';

    function rememberedVoice() {
        try {
            const saved = JSON.parse(localStorage.getItem(VOICE_KEY) || 'null');
            return { mic: !!(saved && saved.mic), deafened: !!(saved && saved.deafened) };
        } catch (_) {
            return { mic: false, deafened: false };
        }
    }

    let leaving = false;
    let tornDown = false;
    const { AudioMixer, captureScreen, captureStreamAudio, retuneScreen, captureCamera, captureMicrophone, stopStream, QUALITY } =
        window.LunaMedia;
    const { checkStatus: checkRoomStatus, notify: postRoomStatus, sendExit: postRoomExit } = window.LunaRoomApi;

    const $ = (id) => document.getElementById(id);
    const el = {
        gate: $('gate'),
        gateForm: $('gate-form'),
        gateLoader: $('gate-loader'),
        gateTitle: $('gate-title'),
        gateSub: $('gate-sub'),
        gateName: $('gate-name'),
        gateSubmit: $('gate-submit'),
        gateError: $('gate-error'),
        gateAvatar: $('gate-avatar'),
        gateCopyCode: $('gate-copy-code'),
        gateCodeLetters: $('gate-code-letters'),
        gateRoomCard: $('gate-room-card'),
        gateHostAvatar: $('gate-host-avatar'),
        gateHostName: $('gate-host-name'),
        gateHostCrown: $('gate-host-crown'),
        gateHostShare: $('gate-host-share'),
        gateHostMic: $('gate-host-mic'),
        gateHostDeafened: $('gate-host-deafened'),
        gateHostCamera: $('gate-host-camera'),
        gateMembersRow: $('gate-members-row'),
        gateMembersChevron: $('gate-members-chevron'),
        gateMembersList: $('gate-members-list'),
        gateMembersText: $('gate-members-text'),
        barProfile: $('bar-profile'),
        barAvatar: $('bar-avatar'),
        avatarChange: $('avatar-change'),
        avatarFile: $('avatar-file'),
        avatarClear: $('avatar-clear'),
        topbar: $('topbar'),
        stage: $('stage'),
        sidebar: $('sidebar'),
        sheetBackdrop: $('sheet-backdrop'),
        controls: $('controls'),
        grid: $('grid'),
        empty: $('empty'),
        roomCode: $('room-code'),
        copyLink: $('copy-link'),
        enableAudio: $('enable-audio'),
        people: $('people'),
        peoplePanel: $('people-panel'),
        chatPanel: $('chat-panel'),
        resizeX: $('resize-x'),
        resizeY: $('resize-y'),
        togglePeople: $('toggle-people'),
        toggleChat: $('toggle-chat'),
        toggleSettings: $('toggle-settings'),
        mobileSidebar: $('mobile-sidebar'),
        mobileSidebarToggle: $('mobile-sidebar-toggle'),
        mobileSidebarClose: $('mobile-sidebar-close'),
        mobileSidebarBackdrop: $('mobile-sidebar-backdrop'),
        mobilePeopleSlot: $('mobile-people-slot'),
        mobileSettingsBtn: $('mobile-settings-btn'),
        settingsModal: $('settings-modal'),
        settingsBackdrop: $('settings-backdrop'),
        settingsClose: $('settings-close'),
        settingsCard: document.querySelector('.settings-card'),
        settingsBack: $('settings-back'),
        settingsBarTitle: $('settings-bar-title'),
        settingsBody: $('settings-body'),
        settingsProfile: $('settings-profile'),
        settingsProfileAvatar: $('settings-profile-avatar'),
        settingsProfileName: $('settings-profile-name'),
        settingsSearch: $('settings-search'),
        settingsSearchEmpty: $('settings-search-empty'),
        micTrigger: $('mic-trigger'),
        micDropdown: $('mic-dropdown'),
        micValue: $('mic-value'),
        speakerTrigger: $('speaker-trigger'),
        speakerDropdown: $('speaker-dropdown'),
        speakerValue: $('speaker-value'),
        themePresets: document.querySelectorAll('.theme-preset'),
        outputVolume: $('output-volume'),
        outputVolumeValue: $('output-volume-value'),
        inputVolume: $('input-volume'),
        inputVolumeValue: $('input-volume-value'),
        messages: $('messages'),
        chatEmpty: $('chat-empty'),
        chatForm: $('chat-form'),
        chatInput: $('chat-input'),
        voiceGroup: $('voice-group'),
        mediaGroup: $('media-group'),
        shareGroup: $('media-group'),
        share: $('share'),
        shareLabel: $('share-label'),
        shareOptions: $('share-options'),
        shareMenu: $('share-menu'),
        cameraGroup: $('media-group'),
        cameraOptions: $('camera-options'),
        cameraMenu: $('camera-menu'),
        cameraDevicesList: $('camera-devices-list'),
        camera: $('camera'),
        cameraLabel: $('camera-label'),
        mic: $('mic'),
        micLabel: $('mic-label'),
        deafen: $('deafen'),
        deafenLabel: $('deafen-label'),
        systemAudio: $('system-audio'),
        systemAudioRow: $('system-audio-row'),
        shareAudioSourceRow: $('share-audio-source-row'),
        shareAudioDevice: $('share-audio-device'),
        shareLive: $('share-live'),
        shareStop: $('share-stop'),
        shareChange: $('share-change'),
        fluidity: $('fluidity'),
        packetPriority: $('packet-priority'),
        playoutProfile: $('playout-profile'),
        flipCamera: $('flip-camera'),
        audioOutput: $('audio-output'),
        outputMenu: $('output-menu'),
        outputList: $('output-list'),
        profileCard: $('profile-card'),
        shareConfirm: $('share-confirm'),
        shareMenuTitle: document.querySelector('#share-menu .dock-sheet-title'),
        dockSheetBackdrop: $('dock-sheet-backdrop'),
        quality: $('quality'),
        roomSounds: $('room-sounds'),
        shareQualityRow: $('share-quality-row'),
        shareQualityValue: $('share-quality-value'),
        shareModes: $('share-modes'),
        shareSetup: $('share-setup'),
        shareSetupOptions: $('share-setup-options'),
        shareSetupAudio: $('share-setup-audio'),
        shareSetupAudioDeviceWrap: $('share-setup-audio-device-wrap'),
        shareSetupAudioDevice: $('share-setup-audio-device'),
        shareAudioUnlock: $('share-audio-unlock'),
        shareSetupGo: $('share-setup-go'),
        shareSetupSummary: $('share-setup-summary'),
        status: $('status'),
        leave: $('leave'),
        closed: $('closed'),
        closedReason: $('closed-reason'),
        backToStart: $('back-to-start'),
        leaving: $('leaving'),
        reconnecting: $('reconnecting'),
        toasts: $('toasts'),
        profilePopup: $('profile-popup'),
        profilePopupBackdrop: $('profile-popup-backdrop'),
        profilePopupCard: $('profile-popup-card'),
        profilePopupClose: $('profile-popup-close'),
        profilePopupBanner: $('profile-popup-banner'),
        profilePopupAvatar: $('profile-popup-avatar'),
        profilePopupName: $('profile-popup-name'),
        profilePopupBadges: $('profile-popup-badges'),
        profilePopupVolumeSection: $('profile-popup-volume-section'),
        profilePopupVolumeVal: $('profile-popup-volume-val'),
        profilePopupVolumeMute: $('profile-popup-volume-mute'),
        profilePopupVolumeSlider: $('profile-popup-volume-slider'),
        profilePopupEditBtn: $('profile-popup-edit-btn'),
        profilePopupKickBtn: $('profile-popup-kick-btn'),
        profileView: $('profile-view'),
        profileViewBackdrop: $('profile-view-backdrop'),
        profileViewClose: $('profile-view-close'),
        profileViewBanner: $('profile-view-banner'),
        profileViewAvatar: $('profile-view-avatar'),
        profileViewName: $('profile-view-name'),
        profileViewBadges: $('profile-view-badges'),
        profileViewVolumeSection: $('profile-view-volume-section'),
        profileViewVolumeVal: $('profile-view-volume-val'),
        profileViewVolumeMute: $('profile-view-volume-mute'),
        profileViewVolumeSlider: $('profile-view-volume-slider'),
        profileViewActions: $('profile-view-actions'),
        profileViewKickBtn: $('profile-view-kick-btn'),
        profileModal: $('profile-modal'),
        profileModalBackdrop: $('profile-modal-backdrop'),
        profileModalClose: $('profile-modal-close'),
        profileModalBanner: $('profile-modal-banner'),
        bannerChangeBtn: $('banner-change-btn'),
        bannerClearBtn: $('banner-clear-btn'),
        bannerFile: $('banner-file'),
        profileModalAvatar: $('profile-modal-avatar'),
        profileAvatarChange: $('profile-avatar-change'),
        profileAvatarClear: $('profile-avatar-clear'),
        profileAvatarFile: $('profile-avatar-file'),
        profileModalName: $('profile-modal-name'),
        profileModalSave: $('profile-modal-save'),
        themeHue: $('theme-hue'),
        themeReset: $('theme-reset'),
    };

    const params = new URLSearchParams(location.search);
    const wantsCreate = params.has('create');
    const roomCode = (params.get('room') || '').trim().toUpperCase();

    if (!wantsCreate && !window.ASTRA.roomCodePattern.test(roomCode)) {
        location.replace('./index.html');
        return;
    }

    function rememberedDevice(key) {
        try {
            return localStorage.getItem(key) || null;
        } catch (_) {
            return null;
        }
    }

    function rememberDevice(key, deviceId) {
        try {
            if (deviceId) localStorage.setItem(key, deviceId);
            else localStorage.removeItem(key);
        } catch (_) {
        }
    }

    const state = {
        signal: null,
        mesh: null,
        mixer: null,
        localStream: null,
        videoStream: null,
        videoTrack: null,
        screenAudioTrack: null,
        cameraStream: null,
        cameraTrack: null,
        micStream: null,
        sharing: false,
        cameraOn: false,
        cameraDeviceId: rememberedDevice('luna:camera-device'),
        cameraFacing: 'user',
        micDeviceId: rememberedDevice('luna:mic-device') || '',
        speakerDeviceId: rememberedDevice('luna:speaker-device') || '',
        streamAudioDeviceId: rememberedDevice('luna:stream-audio-device') || '',
        micOn: false,
        deafened: false,
        remote: new Map(),
        remoteVideoTracks: new Map(),
        remoteAudioTracks: new Map(),
        peerVoiceTracks: new Map(),
        tiles: new Map(),
        audios: new Map(),
        speakingPeers: new Set(),
        peopleAvatars: new Map(),
        peopleRows: new Map(),
        peerVolumes: new Map(),
        streamVolumes: new Map(),
        peerWatching: new Map(),
        focused: null,
    };

    const TRANSPARENT_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    if (el.gateName) el.gateName.value = LunaProfile.getName();

    function paintGateProfile() {
        if (!el.barAvatar) return;
        const name = LunaProfile.getName() || 'Visitante';
        const avatar = LunaProfile.getAvatar();
        LunaProfile.paint(el.barAvatar, name, avatar);
    }
    paintGateProfile();

    if (el.barProfile) {
        el.barProfile.addEventListener('click', () => {
            if (typeof openProfileModal === 'function') openProfileModal();
        });
    }

    if (wantsCreate) {
        el.gateTitle.textContent = 'nova sala';
        if (el.gateSub) {
            el.gateSub.textContent = 'quando a sala estiver aberta, você receberá um código para compartilhá-la.';
            el.gateSub.hidden = false;
        }
        el.gateSubmit.textContent = 'criar sala';
        document.title = 'nova sala - Luna';
    } else {
        el.gateTitle.textContent = 'você está entrando na sala';
        if (el.gateSub) {
            el.gateSub.textContent = '';
            el.gateSub.hidden = true;
        }
        el.gateSubmit.textContent = 'entrar na sala \u2192';
        document.title = roomCode + ' - Luna';

        if (el.gateCopyCode && roomCode) {
            if (el.gateCodeLetters) el.gateCodeLetters.textContent = roomCode.toLowerCase();
            el.gateCopyCode.hidden = false;
        }
        if (el.gateRoomCard) {
            el.gateRoomCard.hidden = false;
            if (el.gateHostAvatar) {
                LunaProfile.paint(el.gateHostAvatar, '', null);
            }
        }
    }

    const GATE_MIC_ON_SVG =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';

    const GATE_MIC_MUTED_SVG =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><line x1="2" y1="2" x2="22" y2="22" /><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" /><path d="M5 10v2a7 7 0 0 0 10.5 6.07" /><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" /><path d="M9 9v3a3 3 0 0 0 5.12 2.12" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></svg>';

    const GATE_DEAFENED_SVG =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/><line x1="2" y1="2" x2="22" y2="22" stroke-width="2.2"/></svg>';

    let gateMembersExpanded = false;

    function applyRoomStatusToGate(status) {
        if (!status || !el.gateRoomCard) return;
        if (status.host) {
            const hostName = status.host.name || '';
            if (el.gateHostName && el.gateHostName.textContent !== hostName) {
                el.gateHostName.textContent = hostName;
            }
            if (el.gateHostAvatar) {
                const avatarKey = hostName + ':' + (status.host.avatar || '');
                if (el.gateHostAvatar.dataset.painted !== avatarKey) {
                    el.gateHostAvatar.dataset.painted = avatarKey;
                    LunaProfile.paint(el.gateHostAvatar, hostName || 'Visitante', status.host.avatar || null);
                }
            }
            if (el.gateHostShare) {
                const isSharing = !!status.host.sharing;
                if (el.gateHostShare.hidden !== !isSharing) {
                    el.gateHostShare.hidden = !isSharing;
                    el.gateHostShare.classList.toggle('is-active', isSharing);
                }
            }
            if (el.gateHostMic) {
                const isMicOn = !!status.host.mic;
                const micState = String(isMicOn);
                if (el.gateHostMic.dataset.state !== micState) {
                    el.gateHostMic.dataset.state = micState;
                    el.gateHostMic.classList.toggle('is-active', isMicOn);
                    el.gateHostMic.classList.toggle('is-muted', !isMicOn);
                    el.gateHostMic.classList.remove('is-dimmed');
                    el.gateHostMic.title = isMicOn ? 'Microfone ligado' : 'Microfone silenciado';
                    el.gateHostMic.innerHTML = isMicOn ? GATE_MIC_ON_SVG : GATE_MIC_MUTED_SVG;
                }
            }
            if (el.gateHostDeafened) {
                const isDeafened = !!status.host.deafened;
                const deafState = String(isDeafened);
                if (el.gateHostDeafened.dataset.state !== deafState) {
                    el.gateHostDeafened.dataset.state = deafState;
                    el.gateHostDeafened.hidden = !isDeafened;
                    el.gateHostDeafened.classList.toggle('is-deafened', isDeafened);
                    el.gateHostDeafened.innerHTML = GATE_DEAFENED_SVG;
                }
            }
            if (el.gateHostCamera) {
                const isCameraOn = !!status.host.camera;
                if (el.gateHostCamera.hidden !== !isCameraOn) {
                    el.gateHostCamera.hidden = !isCameraOn;
                    el.gateHostCamera.classList.toggle('is-active', isCameraOn);
                }
            }
        }
        const members = Array.isArray(status.members) ? status.members : [];
        const otherCount = members.length > 0
            ? members.length
            : Math.max(0, (typeof status.peerCount === 'number' ? status.peerCount : 1) - 1);

        if (el.gateMembersText) {
            const text = otherCount === 0
                ? 'nenhuma outra pessoa'
                : (otherCount === 1 ? '1 outra pessoa' : `${otherCount} outras pessoas`);
            if (el.gateMembersText.textContent !== text) {
                el.gateMembersText.textContent = text;
            }
        }

        if (el.gateMembersChevron && el.gateMembersChevron.hidden !== (otherCount === 0)) {
            el.gateMembersChevron.hidden = otherCount === 0;
        }

        if (el.gateMembersRow) {
            el.gateMembersRow.classList.toggle('has-members', otherCount > 0);
        }

        if (el.gateMembersList) {
            const rosterKey = members.map((m) => (m.name || '') + ':' + (m.avatar || '')).join('|');
            if (el.gateMembersList.dataset.rosterKey !== rosterKey) {
                el.gateMembersList.dataset.rosterKey = rosterKey;
                el.gateMembersList.innerHTML = '';
                if (members.length > 0) {
                    for (const member of members) {
                        const item = document.createElement('div');
                        item.className = 'gate-member-item';
                        const avatar = document.createElement('span');
                        avatar.className = 'avatar gate-member-avatar';
                        const memberName = member.name || 'Visitante';
                        LunaProfile.paint(avatar, memberName, member.avatar || null);

                        const name = document.createElement('span');
                        name.className = 'gate-member-name';
                        name.textContent = memberName;

                        item.appendChild(avatar);
                        item.appendChild(name);
                        el.gateMembersList.appendChild(item);
                    }
                }
            }
        }
    }

    if (el.gateMembersRow) {
        el.gateMembersRow.addEventListener('click', () => {
            if (!el.gateMembersRow.classList.contains('has-members') || !el.gateMembersList) return;
            gateMembersExpanded = !gateMembersExpanded;
            el.gateMembersList.hidden = !gateMembersExpanded;
            if (el.gateMembersChevron) {
                el.gateMembersChevron.classList.toggle('is-expanded', gateMembersExpanded);
            }
        });
    }

    document.documentElement.dataset.roomReady = '1';

    if (typeof Signal === 'undefined') {
        setGateLoading(false);
        el.gateSubmit.disabled = true;
        el.gateError.textContent =
            'Não foi possível carregar o cliente de sinalização. Recarregue a página e tente novamente.';
        el.gateError.hidden = false;
    }

    function getHostAndMembersInfo() {
        let hostPeer = null;
        const members = [];
        if (state.signal && state.signal.roster) {
            for (const peer of state.signal.roster.values()) {
                if (peer.host || (peer.id === state.signal.selfId && state.signal.isHub)) {
                    hostPeer = peer;
                } else {
                    members.push({
                        name: peer.name || 'Visitante',
                        avatar: peer.avatar || null,
                    });
                }
            }
        }
        const isSelfHost = state.signal && state.signal.isHub;
        const hostPeerId = isSelfHost
            ? (state.signal ? state.signal.selfId : null)
            : (hostPeer ? hostPeer.id : null);
        const hostName = isSelfHost
            ? (LunaProfile.getName() || 'Anfitrião')
            : (hostPeer ? hostPeer.name : 'Anfitrião');
        const hostAvatar = isSelfHost
            ? (LunaProfile.getAvatar() || null)
            : (hostPeer ? hostPeer.avatar : null);
        const hostSharing = isSelfHost
            ? !!state.sharing
            : (hostPeer ? !!hostPeer.sharing : false);
        const hostMic = isSelfHost
            ? !!state.micOn
            : (hostPeer ? !!hostPeer.mic : false);
        const hostCamera = isSelfHost
            ? !!state.cameraTrack
            : (hostPeer ? !!hostPeer.camera : false);
        const hostDeafened = isSelfHost
            ? !!state.deafened
            : (hostPeer ? !!hostPeer.deafened : false);

        return {
            host: {
                peerId: hostPeerId,
                name: hostName,
                avatar: hostAvatar,
                sharing: hostSharing,
                mic: hostMic,
                camera: hostCamera,
                deafened: hostDeafened,
            },
            members,
        };
    }

    function notifyRoomApi(action, code, peerCount) {
        if (!code) return;
        try {
            const count = typeof peerCount === 'number'
                ? peerCount
                : (state.signal && state.signal.roster ? state.signal.roster.size : 1);
            const payload = { action, code, peerCount: count };
            if (state.signal && state.signal.isHub) {
                const info = getHostAndMembersInfo();
                payload.host = info.host;
                if (info.host && info.host.peerId) payload.hostPeerId = info.host.peerId;
                payload.members = info.members;
            }
            postRoomStatus(payload);
        } catch (_) { }
    }

    const ROOM_HEARTBEAT_INTERVAL_MS = 2 * 60 * 1000;
    let lastRoomApiHeartbeatTime = 0;
    let pendingRoomSyncTimer = null;

    function syncHostRoomStatus(immediate = false) {
        if (tornDown || leaving || !state.signal || !state.signal.isHub || !state.signal.code || state.signal.left) {
            if (pendingRoomSyncTimer) {
                clearTimeout(pendingRoomSyncTimer);
                pendingRoomSyncTimer = null;
            }
            return;
        }

        const now = Date.now();
        const elapsed = now - lastRoomApiHeartbeatTime;

        if (immediate || elapsed >= ROOM_HEARTBEAT_INTERVAL_MS) {
            if (pendingRoomSyncTimer) {
                clearTimeout(pendingRoomSyncTimer);
                pendingRoomSyncTimer = null;
            }
            lastRoomApiHeartbeatTime = now;
            notifyRoomApi('heartbeat', state.signal.code);
            return;
        }

        if (!pendingRoomSyncTimer) {
            const delay = Math.max(2000, ROOM_HEARTBEAT_INTERVAL_MS - elapsed);
            pendingRoomSyncTimer = setTimeout(() => {
                pendingRoomSyncTimer = null;
                syncHostRoomStatus(true);
            }, delay);
        }
    }

    let roomApiHeartbeatInterval = null;

    function startRoomApiHeartbeat(code) {
        stopRoomApiHeartbeat();
        if (!state.signal || !state.signal.isHub) return;

        syncHostRoomStatus(true);

        roomApiHeartbeatInterval = setInterval(() => {
            if (tornDown || leaving || !state.signal || state.signal.left || !state.signal.isHub) {
                stopRoomApiHeartbeat();
                return;
            }
            syncHostRoomStatus();
        }, ROOM_HEARTBEAT_INTERVAL_MS);
    }

    function stopRoomApiHeartbeat() {
        if (roomApiHeartbeatInterval) {
            clearInterval(roomApiHeartbeatInterval);
            roomApiHeartbeatInterval = null;
        }
        if (pendingRoomSyncTimer) {
            clearTimeout(pendingRoomSyncTimer);
            pendingRoomSyncTimer = null;
        }
        lastRoomApiHeartbeatTime = 0;
    }

    let exitBeaconSent = false;
    function sendRoomExitBeacon() {
        if (exitBeaconSent || !state.signal || !state.signal.code) return;
        const code = state.signal.code;
        const rosterSize = state.signal.roster ? state.signal.roster.size : 1;
        if (!state.signal.isHub && rosterSize > 1) return;
        exitBeaconSent = true;
        const action = rosterSize <= 1 ? 'empty' : 'leave';
        postRoomExit({ action, code, peerCount: Math.max(0, rosterSize - 1), members: [] });
    }

    let gatePollTimer = null;
    function startGateStatusPolling() {
        if (gatePollTimer || !roomCode || wantsCreate) return;
        gatePollTimer = setInterval(async () => {
            if (state.signal || (el.gate && el.gate.hidden)) {
                stopGateStatusPolling();
                return;
            }
            const status = await checkRoomStatus(roomCode);
            if (status && !status.fallback && status.expired) {
                stopGateStatusPolling();
                location.replace('./index.html?deleted=1');
                return;
            }
            applyRoomStatusToGate(status);
        }, 1500);
    }

    function stopGateStatusPolling() {
        if (gatePollTimer) {
            clearInterval(gatePollTimer);
            gatePollTimer = null;
        }
    }

    const roomStatusPromise = roomCode && !wantsCreate ? checkRoomStatus(roomCode) : null;
    if (roomStatusPromise) {
        roomStatusPromise.then((status) => {
            if (status && !status.fallback && status.expired) {
                location.replace('./index.html?deleted=1');
                return;
            }
            applyRoomStatusToGate(status);
            startGateStatusPolling();
        });
    }

    el.gateForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const name = (el.gateName && el.gateName.value ? LunaProfile.setName(el.gateName.value) : LunaProfile.getName()) || 'Visitante';
        startSession(name);
    });

    if (el.gateCopyCode && roomCode) {
        el.gateCopyCode.addEventListener('click', async () => {
            const link = location.origin + location.pathname + '?room=' + roomCode;
            try {
                await navigator.clipboard.writeText(link);
                if (typeof toast === 'function') toast('Link copiado');
                el.gateCopyCode.style.color = 'var(--accent)';
                setTimeout(() => { el.gateCopyCode.style.color = ''; }, 1200);
            } catch (_) {
                prompt('Copie este link:', link);
            }
        });
    }

    const JOIN_WATCHDOG_MS = 35000;

    let joinWatchdog = null;
    let joinAttempt = 0;

    function stopJoinWatchdog() {
        if (joinWatchdog) {
            clearTimeout(joinWatchdog);
            joinWatchdog = null;
        }
    }

    async function startSession(name) {
        if (typeof Signal === 'undefined') return;

        el.gateSubmit.disabled = true;
        el.gateError.hidden = true;
        setGateLoading(true);
        const attempt = ++joinAttempt;

        stopJoinWatchdog();
        joinWatchdog = setTimeout(() => {
            joinWatchdog = null;
            if (state.signal) return;
            setGateLoading(false);
            el.gateError.textContent =
                'A entrada está demorando mais do que deveria. Verifique sua conexão e tente novamente.';
            el.gateError.hidden = false;
            el.gateSubmit.disabled = false;
            el.gateSubmit.textContent = wantsCreate ? 'Criar sala' : 'Entrar';
        }, JOIN_WATCHDOG_MS);

        let roomStatus = null;
        let mixer = null;
        try {
            if (!wantsCreate && roomCode) {
                roomStatus = await (roomStatusPromise || checkRoomStatus(roomCode));
                if (roomStatus && !roomStatus.fallback && roomStatus.expired) {
                    location.replace('./index.html?deleted=1');
                    return;
                }
            }

            mixer = new AudioMixer();
            state.mixer = mixer;
            const mixerReady = mixer.resume();

            let signal;
            if (wantsCreate) {
                signal = await Signal.create(name);
            } else if (roomStatus && roomStatus.needsHost) {
                signal = await Signal.reclaim(roomCode, name);
            } else {
                try {
                    signal = await Signal.join(roomCode, name);
                } catch (err) {
                    const isExpired = roomStatus && !roomStatus.fallback && roomStatus.expired;
                    if (err && err.type === 'peer-unavailable' && !isExpired) {
                        try {
                            signal = await Signal.reclaim(roomCode, name);
                        } catch (_) {
                            throw err;
                        }
                    } else {
                        throw err;
                    }
                }
            }

            if (attempt !== joinAttempt) {
                try { signal.leave(); } catch (_) { }
                try { mixer.close(); } catch (_) { }
                if (state.mixer === mixer) state.mixer = null;
                return;
            }
            state.signal = signal;

            await mixerReady;
            stopJoinWatchdog();
            enterRoom();
        } catch (err) {
            if (attempt !== joinAttempt) {
                if (mixer) {
                    try { mixer.close(); } catch (_) { }
                    if (state.mixer === mixer) state.mixer = null;
                }
                return;
            }
            stopJoinWatchdog();
            console.error(err);
            if (state.mixer) {
                state.mixer.close();
                state.mixer = null;
            }
            const msg = friendlyError(err);
            if (roomStatus && !roomStatus.fallback && roomStatus.expired) {
                location.replace('./index.html?deleted=1');
                return;
            }
            setGateLoading(false);
            el.gateError.textContent = msg;
            el.gateError.hidden = false;
            el.gateSubmit.disabled = false;
            el.gateSubmit.textContent = wantsCreate ? 'Criar sala' : 'Tentar novamente';
        }
    }

    if (document.documentElement.dataset.autostart === '1' && typeof Signal !== 'undefined') {
        setGateLoading(true);
        startSession(LunaProfile.getName() || 'Visitante');
    }

    const wakeAudio = () => {
        if (!state.mixer) return;
        state.mixer.resume();
        if (state.mixer.ctx.state === 'running') {
            document.removeEventListener('pointerdown', wakeAudio);
            document.removeEventListener('keydown', wakeAudio);
        }
    };
    document.addEventListener('pointerdown', wakeAudio);
    document.addEventListener('keydown', wakeAudio);

    function profileError(message) {
        if (state.signal) return toast(message, 'bad');
        el.gateError.textContent = message;
        el.gateError.hidden = false;
    }

    const picker = (el.gateAvatar && el.avatarChange) ? LunaProfile.mountPicker({
        nameInput: el.gateName,
        avatarEl: el.gateAvatar,
        changeBtn: el.avatarChange,
        fileInput: el.avatarFile,
        clearBtn: el.avatarClear,
        onChange: (dataUrl) => {
            paintGateProfile();
            if (!state.signal) return;
            state.signal.setState({ avatar: dataUrl });
            renderPeople();
            syncHostRoomStatus();
        },
        onError: profileError,
    }) : { repaint: () => { } };

    let openProfileModal = () => { };
    let closeProfileModal = () => { };
    let modalBanner = null;
    let modalAvatar = null;

    function setupProfileModal() {
        if (!el.profileModal) return;

        modalBanner = LunaProfile.getBanner();
        modalAvatar = LunaProfile.getAvatar();

        function renderModalPreview() {
            const name = (el.profileModalName.value || LunaProfile.getName() || 'Visitante').trim();
            LunaProfile.paintBanner(el.profileModalBanner, modalBanner, name);
            LunaProfile.paint(el.profileModalAvatar, name, modalAvatar);
            if (el.bannerClearBtn) el.bannerClearBtn.hidden = !modalBanner;
            if (el.profileAvatarClear) el.profileAvatarClear.hidden = !modalAvatar;
        }

        function openModal() {
            modalBanner = LunaProfile.getBanner();
            modalAvatar = LunaProfile.getAvatar();
            el.profileModalName.value = LunaProfile.getName();
            renderModalPreview();
            el.profileModal.hidden = false;
            document.addEventListener('keydown', handleModalKey);
            if (el.profileModalClose) el.profileModalClose.focus();
        }

        openProfileModal = openModal;
        closeProfileModal = closeModal;

        function closeModal() {
            el.profileModal.hidden = true;
            document.removeEventListener('keydown', handleModalKey);
        }

        function handleModalKey(e) {
            if (e.key === 'Escape') closeModal();
        }

        function saveChanges() {
            const newName = LunaProfile.setName(el.profileModalName.value);
            LunaProfile.setAvatar(modalAvatar);
            LunaProfile.setBanner(modalBanner);

            if (state.signal) {
                state.signal.setState({
                    name: newName,
                    avatar: modalAvatar,
                    banner: modalBanner,
                });
            }

            if (el.gateName) el.gateName.value = newName;
            if (picker && picker.repaint) picker.repaint();
            paintGateProfile();
            renderPeople();
            syncHostRoomStatus();
            closeModal();
            toast('Perfil atualizado');
        }

        el.profileModalClose.addEventListener('click', closeModal);
        el.profileModalBackdrop.addEventListener('click', closeModal);
        el.profileModalSave.addEventListener('click', saveChanges);

        el.profileModalName.addEventListener('input', renderModalPreview);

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
            } catch (err) {
                toast(err.message || 'Não foi possível carregar esse banner.', 'bad');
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
            } catch (err) {
                toast(err.message || 'Não foi possível carregar essa imagem.', 'bad');
            }
        });

        el.profileAvatarClear.addEventListener('click', () => {
            modalAvatar = null;
            renderModalPreview();
        });
    }

    setupProfileModal();

    function showReconnecting(on) {
        if (!el.reconnecting) return;
        if (isMobilePlatform()) {
            el.reconnecting.hidden = true;
            return;
        }
        if (on && (tornDown || leaving || !state.signal || el.gate.hidden === false)) return;
        el.reconnecting.hidden = !on;
    }

    function setGateLoading(on) {
        el.gate.classList.toggle('working', on);
        el.gateLoader.hidden = !on;
    }

    function friendlyError(err) {
        if (!err) return 'Ocorreu um erro inesperado.';
        if (err.type === 'browser-incompatible') return 'Este navegador não permite fazer chamadas.';
        if (err.type === 'network' || err.type === 'server-error') {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                return 'Você está sem conexão. Verifique sua conexão com a internet.';
            }
            return 'Não foi possível acessar o servidor. Tente novamente em alguns minutos.';
        }
        return err.message || String(err);
    }

    function enterRoom() {
        stopGateStatusPolling();
        const signal = state.signal;

        el.topbar.hidden = false;
        el.stage.hidden = false;
        if (compact.matches) closeSheet();
        else syncPanels();
        el.controls.hidden = false;
        el.gate.classList.add('gate-fade-out');
        setTimeout(() => {
            el.gate.hidden = true;
            el.gate.classList.remove('gate-fade-out');
            setGateLoading(false);
        }, 200);

        el.roomCode.textContent = signal.code;
        document.title = signal.code + ' - Luna';

        chime('joined');

        history.replaceState(null, '', '?room=' + encodeURIComponent(signal.code));
        if (signal.isHub) {
            notifyRoomApi('create', signal.code, signal.roster ? signal.roster.size : 1);
        }
        startRoomApiHeartbeat(signal.code);

        syncShareAvailability();
        setShareUI(false);
        setCameraUI(false);
        setMicUI(false);
        populateOutputMenu();

        state.localStream = new MediaStream([state.mixer.track]);
        state.mesh = new Mesh({
            selfId: signal.selfId,
            signal,
            iceServers: window.ASTRA.iceServers,
            fluidity: fluidityOn(),
            packetPriority: packetPriorityOn(),
            roleOf: (track) => {
                if (track === state.videoTrack) return 'screen';
                if (track === state.cameraTrack) return 'camera';
                if (track === state.screenAudioTrack) return 'screen-audio';
                if (state.mixer && track === state.mixer.track) return 'voice';
                return null;
            },
        });
        state.mesh.setLocalStream(state.localStream);
        state.mesh.setPlayoutProfile(playoutProfile());

        for (const peer of signal.others()) state.mesh.add(peer.id);
        syncScreenViewers();

        signal.addEventListener('peer-joined', (e) => {
            state.mesh.add(e.detail.peer.id);
            chime('joined');
            toast(e.detail.peer.name + ' entrou na sala');
            renderPeople();
            updateStreamViewersUI();
            syncScreenViewers();
            syncHostRoomStatus();
            state.tiles.get(tileKey(e.detail.peer.id, 'screen'))?.qualityNegotiator?.resend();
        });

        signal.addEventListener('peer-left', (e) => {
            const id = e.detail.id;
            const name = e.detail.name;
            const reason = e.detail.reason;
            chime('left');
            state.mesh.remove(id);
            dropPeerMedia(id);
            const row = state.peopleRows.get(id);
            if (row) {
                if (activePopupPeerId === id && typeof closeProfilePopup === 'function') {
                    closeProfilePopup();
                }
                if (viewedPeerId === id && typeof closeFullProfile === 'function') {
                    closeFullProfile();
                }
                row.item.remove();
                state.peopleRows.delete(id);
                state.peopleAvatars.delete(id);
            }
            vad.detach(id);
            state.peerWatching.delete(tileKey(id, 'screen'));
            state.peerWatching.delete(id);
            broadcastWatchingState();
            renderPeople();
            updateStreamViewersUI();
            syncScreenViewers();
            syncHostRoomStatus();
            if (reason === 'timeout') {
                toast((name || 'Alguém') + ' perdeu a conexão', 'bad');
            }
        });

        signal.addEventListener('signal', (e) => state.mesh.handleSignal(e.detail.from, e.detail.data));

        signal.addEventListener('peer-state', (e) => {
            renderPeople();
            if (e.detail.patch && e.detail.patch.mic === false) {
                setSpeaking(e.detail.id, false);
            }
            refreshPeerAudio(e.detail.id);
            refreshPeerTiles(e.detail.id);
            updateStreamViewersUI();
            syncScreenViewers();
            syncHostRoomStatus();
        });

        signal.addEventListener('chat', (e) => addMessage(e.detail));
        signal.addEventListener('heartbeat', () => {
            if (tornDown || leaving || !state.signal || !state.signal.isHub) return;
            const now = Date.now();
            if (now - lastRoomApiHeartbeatTime >= ROOM_HEARTBEAT_INTERVAL_MS) {
                syncHostRoomStatus(true);
            }
        });
        signal.addEventListener('reconnecting', () => showReconnecting(true));
        signal.addEventListener('reconnected', () => {
            showReconnecting(false);
            state.mesh?.refreshIce();
            for (const tile of state.tiles.values()) tile.qualityNegotiator?.resend();
        });
        signal.addEventListener('closed', (e) => showClosed(e.detail.reason));
        signal.addEventListener('kicked', (e) => showClosed(e.detail.reason || 'Você foi removido da sala pelo anfitrião.'));
        signal.addEventListener('host-changed', (e) => {
            const isSelf = e.detail.hostId === state.signal.selfId;
            toast(isSelf ? 'Você agora é o anfitrião' : (e.detail.hostName ? `${e.detail.hostName} agora é o anfitrião` : 'O anfitrião mudou'));
            renderPeople();
            if (isSelf && signal.code) {
                startRoomApiHeartbeat(signal.code);
            } else {
                stopRoomApiHeartbeat();
            }
        });
        signal.addEventListener('error', (e) => toast(friendlyError(e.detail), 'bad'));

        state.mesh.addEventListener('stream', (e) => {
            const { id, stream, track } = e.detail;
            state.remote.set(id, stream);
            if (track) {
                getOrCreateTrackSet(track.kind === 'video' ? state.remoteVideoTracks : state.remoteAudioTracks, id).add(track);
            }
            for (const t of stream.getVideoTracks()) getOrCreateTrackSet(state.remoteVideoTracks, id).add(t);
            for (const t of stream.getAudioTracks()) getOrCreateTrackSet(state.remoteAudioTracks, id).add(t);

            if (!stream.__lunaWatched) {
                stream.__lunaWatched = true;
                stream.addEventListener('addtrack', (ev) => {
                    if (ev.track) {
                        getOrCreateTrackSet(ev.track.kind === 'video' ? state.remoteVideoTracks : state.remoteAudioTracks, id).add(ev.track);
                    }
                    refreshPeerAudio(id);
                    refreshPeerTiles(id);
                });
                stream.addEventListener('removetrack', (ev) => {
                    if (ev.track) {
                        const set = (ev.track.kind === 'video' ? state.remoteVideoTracks : state.remoteAudioTracks).get(id);
                        if (set) set.delete(ev.track);
                    }
                    refreshPeerAudio(id);
                    refreshPeerTiles(id);
                });
            }
            refreshPeerAudio(id);
            refreshPeerTiles(id);
        });
        state.mesh.addEventListener('trackended', (e) => {
            const { id, track } = e.detail;
            if (!track) return;
            const set = (track.kind === 'video' ? state.remoteVideoTracks : state.remoteAudioTracks).get(id);
            if (set) set.delete(track);
            if (track.kind === 'video') {
                refreshPeerTiles(id);
            } else {
                refreshPeerAudio(id);
                refreshPeerTiles(id);
            }
        });
        state.mesh.addEventListener('trackmuted', (e) => {
            if (e.detail.track.kind === 'video') refreshPeerTiles(e.detail.id);
            if (e.detail.track.kind === 'audio') {
                refreshPeerAudio(e.detail.id);
                refreshPeerTiles(e.detail.id);
            }
        });
        state.mesh.addEventListener('trackunmuted', (e) => {
            if (e.detail.track.kind === 'video') refreshPeerTiles(e.detail.id);
            if (e.detail.track.kind === 'audio') {
                refreshPeerAudio(e.detail.id);
                refreshPeerTiles(e.detail.id);
            }
        });
        state.mesh.addEventListener('roles', (e) => {
            refreshPeerAudio(e.detail.id);
            refreshPeerTiles(e.detail.id);
        });
        state.mesh.addEventListener('reset', (e) => {
            const id = e.detail.id;
            state.remoteVideoTracks.delete(id);
            state.remoteAudioTracks.delete(id);
            state.remote.delete(id);
            refreshPeerAudio(id);
            refreshPeerTiles(id);
            state.tiles.get(tileKey(id, 'screen'))?.qualityNegotiator?.resend();
        });
        state.mesh.addEventListener('connectionstate', (e) => {
            if (e.detail.state !== 'failed') return;
            const peer = state.signal.roster.get(e.detail.id);
            toast('Reconectando com ' + (peer ? peer.name : 'alguém') + '…', 'bad');
        });

        const myAvatar = LunaProfile.getAvatar();
        const myBanner = LunaProfile.getBanner();
        if (myAvatar || myBanner) signal.setState({ avatar: myAvatar, banner: myBanner });

        renderPeople();
        updateEmptyState();
        applyLayout();
        syncSidebarLayout();
        restoreVoice();
    }

    function restoreVoice() {
        const was = rememberedVoice();
        if (was.deafened) setDeafened(true);
        else if (was.mic) toggleMic();
        syncHostRoomStatus();
    }

    function syncShareAvailability() {
        const canShare = !!(window.LunaMedia && window.LunaMedia.canShareScreen);
        if (el.share) {
            el.share.hidden = !canShare;
        }
        if (el.shareOptions && (!canShare || !state.sharing)) {
            el.shareOptions.hidden = true;
        }
        document.body.classList.toggle('no-screen-share', !canShare);
    }

    syncShareAvailability();
    window.addEventListener('load', syncShareAvailability);
    setTimeout(syncShareAvailability, 250);
    setTimeout(syncShareAvailability, 800);
    setTimeout(syncShareAvailability, 1800);

    el.share.addEventListener('click', (event) => toggleSharing(event));

    function toggleSharing(event) {
        if (el.share.disabled) return;
        if (compact.matches) {
            if (event) event.stopPropagation();
            toggleShareMenu(true);
        } else if (state.sharing) {
            stopSharing();
        } else if (usesShareSetup()) {
            openShareSetup();
        } else {
            startSharing();
        }
    }

    function usesShareSetup() {
        return !!el.shareSetup && !compact.matches;
    }

    function qualityLabel() {
        const option = el.quality.selectedOptions && el.quality.selectedOptions[0];
        return option ? option.textContent.trim() : '';
    }

    function isMonitorAudioLabel(label) {
        return /\b(monitor|loopback|stereo mix|mixagem est[eé]reo|what u hear|virtual|sink|blackhole|vb-?cable|voicemeeter|cable output|null-?sink|system audio)\b/i.test(label || '');
    }

    function syncStreamAudioDeviceUI() {
        const audioEnabled = !!(el.systemAudio && el.systemAudio.checked);
        const value = state.streamAudioDeviceId || '';
        for (const select of [el.shareAudioDevice, el.shareSetupAudioDevice]) {
            if (!select) continue;
            if ([...select.options].some((opt) => opt.value === value)) {
                select.value = value;
            } else {
                select.value = '';
            }
            select.disabled = !audioEnabled;
        }
        if (el.shareAudioSourceRow) {
            el.shareAudioSourceRow.classList.toggle('is-disabled', !audioEnabled);
        }
        if (el.shareSetupAudioDeviceWrap) {
            el.shareSetupAudioDeviceWrap.classList.toggle('is-disabled', !audioEnabled);
        }
    }

    let streamAudioDevicesPromise = null;

    async function populateStreamAudioDevices() {
        if (!el.shareAudioDevice && !el.shareSetupAudioDevice) return;
        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
            if (el.shareAudioSourceRow) el.shareAudioSourceRow.hidden = true;
            if (el.shareSetupAudioDeviceWrap) el.shareSetupAudioDeviceWrap.hidden = true;
            syncStreamAudioDeviceUI();
            return;
        }
        if (streamAudioDevicesPromise) return streamAudioDevicesPromise;

        streamAudioDevicesPromise = (async () => {
            let allInputs = [];
            try {
                const all = await navigator.mediaDevices.enumerateDevices();
                allInputs = all.filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default');
            } catch (_) {
                allInputs = [];
            } finally {
                streamAudioDevicesPromise = null;
            }

            const hasUnlabeled = allInputs.length > 0 && allInputs.every((d) => !d.label);
            const monitors = hasUnlabeled
                ? []
                : allInputs
                    .filter((d) => d.deviceId !== state.micDeviceId && isMonitorAudioLabel(d.label))
                    .sort((a, b) => (a.label || '').localeCompare(b.label || ''));

            if (!hasUnlabeled && state.streamAudioDeviceId && !monitors.some((d) => d.deviceId === state.streamAudioDeviceId)) {
                state.streamAudioDeviceId = '';
                rememberDevice('luna:stream-audio-device', '');
            }

            for (const select of [el.shareAudioDevice, el.shareSetupAudioDevice]) {
                if (!select) continue;
                select.textContent = '';
                const autoOption = document.createElement('option');
                autoOption.value = '';
                autoOption.textContent = 'Automático (navegador)';
                select.append(autoOption);

                monitors.forEach((device) => {
                    const option = document.createElement('option');
                    option.value = device.deviceId;
                    option.textContent = device.label;
                    select.append(option);
                });
            }

            const hasMonitors = monitors.length > 0;
            if (el.shareAudioSourceRow) {
                el.shareAudioSourceRow.hidden = !hasMonitors;
            }
            if (el.shareSetupAudioDeviceWrap) {
                el.shareSetupAudioDeviceWrap.hidden = !hasMonitors && !hasUnlabeled;
            }
            if (el.shareSetupAudioDevice) {
                el.shareSetupAudioDevice.hidden = !hasMonitors;
            }
            if (el.shareAudioUnlock) {
                el.shareAudioUnlock.hidden = !hasUnlabeled;
            }

            syncStreamAudioDeviceUI();
            syncShareSetupSummary();
        })();

        return streamAudioDevicesPromise;
    }

    async function unlockStreamAudioLabels() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
        if (el.shareAudioUnlock) el.shareAudioUnlock.disabled = true;
        try {
            const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            stopStream(tempStream);
            await populateStreamAudioDevices();
        } catch (_) {
            setStatus('Permita acesso ao áudio para listar os nomes dos dispositivos.', 'bad');
        } finally {
            if (el.shareAudioUnlock) el.shareAudioUnlock.disabled = false;
        }
    }

    function bindScreenAudioTrack(screenAudioTrack) {
        state.screenAudioTrack = screenAudioTrack;
        if (!screenAudioTrack) return;
        screenAudioTrack.addEventListener('ended', () => {
            if (state.screenAudioTrack === screenAudioTrack) {
                if (state.localStream && state.localStream.getTracks().includes(screenAudioTrack)) {
                    state.localStream.removeTrack(screenAudioTrack);
                }
                state.screenAudioTrack = null;
                if (state.signal) {
                    state.signal.setState({ screenAudioTrackId: null });
                }
                if (state.mesh) state.mesh.publish();
            }
        });
    }

    function replaceLiveScreenAudioTrack(newTrack) {
        const previous = state.screenAudioTrack;
        if (previous) {
            if (state.localStream && state.localStream.getTracks().includes(previous)) {
                state.localStream.removeTrack(previous);
            }
            if (state.videoStream && state.videoStream.getAudioTracks().includes(previous)) {
                state.videoStream.removeTrack(previous);
            }
            try { previous.stop(); } catch (_) { }
            state.screenAudioTrack = null;
        }
        if (newTrack) {
            if (state.videoStream) state.videoStream.addTrack(newTrack);
            bindScreenAudioTrack(newTrack);
            if (el.systemAudio.checked && state.localStream) {
                state.localStream.addTrack(newTrack);
            }
        }
        if (state.mesh) state.mesh.publish();
        if (state.signal) {
            state.signal.setState({ screenAudioTrackId: screenAudioSending() ? state.screenAudioTrack.id : null });
        }
    }

    async function selectStreamAudioDevice(deviceId) {
        const nextId = deviceId || '';
        const changed = state.streamAudioDeviceId !== nextId;
        state.streamAudioDeviceId = nextId;
        rememberDevice('luna:stream-audio-device', nextId);
        syncStreamAudioDeviceUI();
        syncShareSetupSummary();

        if (!changed || !state.sharing || !el.systemAudio.checked) return;

        if (nextId) {
            try {
                const audioStream = await captureStreamAudio(nextId);
                const track = audioStream.getAudioTracks()[0] || null;
                if (!track) throw new Error('Nenhuma faixa de áudio encontrada.');
                replaceLiveScreenAudioTrack(track);
                setStatus('Fonte de áudio da transmissão atualizada.', 'ok');
            } catch (err) {
                console.error(err);
                setStatus('Não foi possível capturar o dispositivo de áudio selecionado.', 'bad');
            }
        } else {
            await startSharing();
        }
    }

    function syncShareSetupSummary() {
        if (!el.shareSetupSummary || el.shareSetup.hidden) return;
        const parts = [qualityLabel()];
        if (!el.systemAudio.checked) {
            parts.push('sem áudio');
        } else if (state.streamAudioDeviceId && el.shareSetupAudioDevice) {
            const selected = el.shareSetupAudioDevice.selectedOptions && el.shareSetupAudioDevice.selectedOptions[0];
            if (selected && selected.value) parts.push(selected.textContent.trim());
        }
        el.shareSetupSummary.textContent = parts.join(' · ');
    }

    function openShareSetup() {
        toggleShareMenu(false);
        el.shareSetupAudio.checked = el.systemAudio.checked;
        syncQualityUI();
        syncStreamAudioDeviceUI();
        populateStreamAudioDevices();
        el.shareSetup.hidden = false;
        syncShareSetupSummary();
        el.shareSetupGo.focus();
        document.addEventListener('keydown', onShareSetupKey);
    }

    function closeShareSetup() {
        if (!el.shareSetup || el.shareSetup.hidden) return;
        el.shareSetup.hidden = true;
        document.removeEventListener('keydown', onShareSetupKey);
        el.share.focus();
    }

    function onShareSetupKey(event) {
        if (event.key === 'Escape') closeShareSetup();
    }

    if (el.shareSetup) {
        el.shareSetup.addEventListener('click', (event) => {
            if (event.target.closest('[data-close]')) closeShareSetup();
        });
        el.shareSetupAudio.addEventListener('change', () => {
            el.systemAudio.checked = el.shareSetupAudio.checked;
            syncStreamAudioDeviceUI();
            syncShareSetupSummary();
        });
        if (el.shareSetupAudioDevice) {
            el.shareSetupAudioDevice.addEventListener('change', () => {
                selectStreamAudioDevice(el.shareSetupAudioDevice.value);
            });
        }
        if (el.shareAudioUnlock) {
            el.shareAudioUnlock.addEventListener('click', () => unlockStreamAudioLabels());
        }
        el.shareSetupGo.addEventListener('click', () => {
            closeShareSetup();
            startSharing();
        });
    }

    if (el.shareAudioDevice) {
        el.shareAudioDevice.addEventListener('change', () => {
            selectStreamAudioDevice(el.shareAudioDevice.value);
        });
    }

    let shareSession = 0;

    async function startSharing() {
        if (!state.signal || !state.mesh) return;
        if (!window.LunaMedia.canShareScreen) {
            toast('O compartilhamento de tela não é compatível com este dispositivo.', 'bad');
            return;
        }
        const replacing = state.sharing;
        const session = ++shareSession;
        const stale = () => session !== shareSession || tornDown || leaving;
        el.share.disabled = true;
        let capture = null;
        try {
            if (state.mixer) await state.mixer.resume();
            if (stale()) return;
            capture = await captureScreen(el.quality.value, el.systemAudio.checked, state.streamAudioDeviceId);
            if (stale()) {
                stopStream(capture.stream);
                return;
            }
            const videoTrack = capture.stream.getVideoTracks()[0];
            if (!videoTrack) {
                stopStream(capture.stream);
                throw new Error('O seletor não retornou uma faixa de vídeo.');
            }
            if (state.videoStream && state.videoStream !== capture.stream) cleanUpCapture();

            state.videoStream = capture.stream;
            state.videoTrack = videoTrack;

            videoTrack.addEventListener('ended', () => {
                if (state.videoTrack === videoTrack) stopSharing();
            });

            state.localStream.addTrack(videoTrack);

            const screenAudioTrack = capture.stream.getAudioTracks()[0] || null;
            bindScreenAudioTrack(screenAudioTrack);
            if (screenAudioTrack) {
                if (el.systemAudio.checked) state.localStream.addTrack(screenAudioTrack);
            } else if (capture.audioError) {
                setStatus('Não foi possível capturar o dispositivo de áudio selecionado.', 'bad');
            } else if (el.systemAudio.checked) {
                setStatus('O áudio da transmissão não foi capturado.', 'bad');
            }

            const settled = await settleQuality(capture.quality);
            if (stale()) {
                if (state.videoStream === capture.stream) cleanUpCapture();
                return;
            }
            state.mesh.setMaxVideoBitrate(settled.bitrate, settled.frameRate, settled.height);
            if (!replacing) chime('share-start');
            applyFluidity();
            state.mesh.publish();

            state.sharing = true;
            if (state.signal) {
                state.signal.setState({
                    sharing: true,
                    screenTrackId: videoTrack.id,
                    screenAudioTrackId: screenAudioSending() ? screenAudioTrack.id : null,
                });
            }
            setShareUI(true);
            updateSelfTiles();
            renderPeople();
        } catch (err) {
            if (!(err && (err.name === 'NotAllowedError' || err.name === 'AbortError'))) {
                console.error(err);
                setStatus('Não foi possível compartilhar sua tela.', 'bad');
            }
            if (capture && state.videoStream === capture.stream) cleanUpCapture();
            else if (!replacing) cleanUpCapture();
        } finally {
            el.share.disabled = false;
        }
    }

    const fluidityOn = () => (el.fluidity ? el.fluidity.checked : true);

    function applyFluidity() {
        const on = fluidityOn();
        if (state.mesh) {
            state.mesh.setDegradationPreference(on ? 'maintain-framerate-and-resolution' : 'maintain-resolution');
            state.mesh.setFluidity(on);
        }
        if (state.videoTrack) state.videoTrack.contentHint = on ? 'motion' : 'detail';
    }

    const packetPriorityOn = () => {
        if (el.packetPriority) return el.packetPriority.checked;
        try {
            return localStorage.getItem('luna-packet-priority') !== 'false';
        } catch (_) {
            return true;
        }
    };

    function playoutProfile() {
        try {
            const saved = localStorage.getItem('luna:playout-profile');
            return Object.hasOwn(window.LunaQuality.playoutProfiles, saved) ? saved : 'balanced';
        } catch (_) { return 'balanced'; }
    }

    if (el.playoutProfile) {
        el.playoutProfile.value = playoutProfile();
        el.playoutProfile.addEventListener('change', () => {
            try { localStorage.setItem('luna:playout-profile', el.playoutProfile.value); } catch (_) { }
            state.mesh?.setPlayoutProfile(el.playoutProfile.value);
        });
    }

    function applyPacketPriority() {
        const on = packetPriorityOn();
        try {
            localStorage.setItem('luna-packet-priority', on ? 'true' : 'false');
        } catch (_) { }
        if (state.mesh) {
            state.mesh.setPacketPriority(on);
        }
    }

    async function settleQuality(asked) {
        const chosen = QUALITY[el.quality.value] || null;
        if (!chosen || chosen === asked || !state.videoTrack) return asked || chosen;
        const changed = await retuneScreen(state.videoTrack, el.quality.value);
        return changed ? chosen : asked || chosen;
    }

    let retuneTurn = 0;

    async function retuneShare() {
        const key = el.quality.value;
        const quality = QUALITY[key];
        if (!state.sharing || !state.videoTrack || !quality) return;
        const turn = ++retuneTurn;
        const resized = await retuneScreen(state.videoTrack, key);
        if (!state.sharing || turn !== retuneTurn) return;
        state.mesh.setMaxVideoBitrate(quality.bitrate, quality.frameRate, quality.height);
        if (!resized) setStatus('A nova resolução será aplicada no próximo compartilhamento.');
    }

    function canChangeShare() {
        return !!state.sharing && !el.share.disabled;
    }

    function syncShareLive() {
        if (!el.shareLive) return;
        el.shareLive.hidden = !state.sharing;
        el.shareChange.hidden = !canChangeShare();
    }

    if (el.shareLive) {
        el.shareStop.addEventListener('click', () => {
            toggleShareMenu(false);
            stopSharing();
        });
        el.shareChange.addEventListener('click', () => {
            toggleShareMenu(false);
            startSharing();
        });
    }

    function screenAudioSending() {
        const track = state.screenAudioTrack;
        return !!(track && state.localStream && state.localStream.getTracks().includes(track));
    }

    async function setShareAudio(on) {
        syncStreamAudioDeviceUI();
        if (!state.sharing) return;
        if (el.share.disabled) {
            el.systemAudio.checked = screenAudioSending();
            syncStreamAudioDeviceUI();
            return;
        }
        const track = state.screenAudioTrack;
        if (on && !(track && track.readyState === 'live')) {
            if (state.streamAudioDeviceId) {
                try {
                    const audioStream = await captureStreamAudio(state.streamAudioDeviceId);
                    const nextTrack = audioStream.getAudioTracks()[0] || null;
                    if (!nextTrack) throw new Error('Nenhuma faixa de áudio encontrada.');
                    replaceLiveScreenAudioTrack(nextTrack);
                    return;
                } catch (err) {
                    console.error(err);
                    setStatus('Não foi possível capturar o dispositivo de áudio selecionado.', 'bad');
                    el.systemAudio.checked = false;
                    syncStreamAudioDeviceUI();
                    return;
                }
            }
            await startSharing();
            if (!screenAudioSending()) el.systemAudio.checked = false;
            syncStreamAudioDeviceUI();
            return;
        }
        if (!track || on === screenAudioSending()) return;
        if (on) state.localStream.addTrack(track);
        else state.localStream.removeTrack(track);
        state.mesh.publish();
        state.signal.setState({ screenAudioTrackId: on ? track.id : null });
    }

    function stopSharing() {
        shareSession++;
        if (!state.sharing) return cleanUpCapture();
        chime('share-stop');
        cleanUpCapture();
        if (state.mesh) state.mesh.publish();
        state.sharing = false;
        if (state.signal) state.signal.setState({ sharing: false, screenTrackId: null, screenAudioTrackId: null });
        updateSelfTiles();
        setShareUI(false);
        renderPeople();
        updateEmptyState();
    }

    function cleanUpCapture() {
        if (state.screenAudioTrack) {
            if (state.localStream && state.localStream.getTracks().includes(state.screenAudioTrack)) {
                state.localStream.removeTrack(state.screenAudioTrack);
            }
            try { state.screenAudioTrack.stop(); } catch (_) { }
            state.screenAudioTrack = null;
        }
        if (state.videoTrack && state.localStream && state.localStream.getTracks().includes(state.videoTrack)) {
            state.localStream.removeTrack(state.videoTrack);
        }
        stopStream(state.videoStream);
        state.videoStream = null;
        state.videoTrack = null;
    }

    function setShareUI(active) {
        syncShareLive();
        const label = active ? 'Parar compartilhamento de tela' : 'Compartilhar sua tela';
        el.share.classList.toggle('is-live', active);
        el.share.title = label;
        el.shareLabel.textContent = label;
        if (el.shareOptions) {
            el.shareOptions.hidden = !active;
        }
        if (!active && el.shareMenu && !el.shareMenu.hidden && !compact.matches) {
            toggleShareMenu(false);
        }
        if (el.shareMenuTitle) {
            el.shareMenuTitle.textContent = active ? 'Compartilhando sua tela' : 'Compartilhar sua tela';
        }
        if (el.shareConfirm) {
            el.shareConfirm.textContent = active ? 'Parar compartilhamento' : 'Compartilhar tela';
            el.shareConfirm.classList.toggle('btn-primary', !active);
            el.shareConfirm.classList.toggle('btn-danger', active);
        }
        syncHostRoomStatus();
    }

    if (el.camera) {
        el.camera.addEventListener('click', () => toggleCamera());
    }

    function setCameraUI(active) {
        if (!el.camera) return;
        const label = active ? 'Turn off camera (C)' : 'Turn on camera (C)';
        el.camera.classList.toggle('is-live', active);
        el.camera.setAttribute('aria-pressed', String(active));
        el.camera.title = label;
        if (el.cameraLabel) {
            el.cameraLabel.textContent = active ? 'Câmera ligada' : 'Câmera desligada';
        }
        if (el.flipCamera) el.flipCamera.hidden = !active;
        syncHostRoomStatus();
    }

    async function startCamera() {
        if (!state.signal || !state.mesh) return;
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            toast('A câmera não é compatível com este dispositivo.', 'bad');
            return;
        }
        if (el.camera) el.camera.disabled = true;
        try {
            if (state.mixer) await state.mixer.resume();

            if (state.cameraStream) cleanUpCamera();

            const capture = await captureCamera(
                el.quality ? el.quality.value : '720',
                state.cameraFacing,
                compact.matches ? null : state.cameraDeviceId,
            );

            state.cameraStream = capture.stream;
            state.cameraTrack = capture.stream.getVideoTracks()[0];
            if (!state.cameraTrack) throw new Error('Nenhuma faixa de vídeo da câmera foi encontrada.');

            const trackSettings = state.cameraTrack.getSettings ? state.cameraTrack.getSettings() : null;
            if (trackSettings && trackSettings.deviceId) {
                state.cameraDeviceId = trackSettings.deviceId;
                rememberDevice('luna:camera-device', state.cameraDeviceId);
            }

            state.cameraTrack.addEventListener('ended', () => stopCamera());

            state.localStream.addTrack(state.cameraTrack);
            if (!state.sharing) {
                state.mesh.setMaxVideoBitrate(capture.quality.bitrate, capture.quality.frameRate);
                state.mesh.setDegradationPreference('maintain-framerate-and-resolution');
            }
            state.mesh.publish();

            state.cameraOn = true;
            chime('camera-on');
            if (state.signal) state.signal.setState({ camera: true, cameraTrackId: state.cameraTrack.id });
            setCameraUI(true);
            updateSelfTiles();
            renderPeople();
            populateCameraDevices();
        } catch (err) {
            if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
                setStatus('Acesso à câmera negado.', 'bad');
            } else {
                console.error(err);
                setStatus('Não foi possível ligar sua câmera.', 'bad');
            }
            cleanUpCamera();
            if (state.cameraOn) {
                state.cameraOn = false;
                if (state.mesh) state.mesh.publish();
                if (state.signal) state.signal.setState({ camera: false, cameraTrackId: null });
                setCameraUI(false);
                updateSelfTiles();
                renderPeople();
            }
        } finally {
            if (el.camera) el.camera.disabled = false;
        }
    }

    function stopCamera() {
        if (!state.cameraOn) return cleanUpCamera();
        cleanUpCamera();
        if (state.mesh) {
            state.mesh.publish();
        }
        state.cameraOn = false;
        chime('camera-off');
        if (state.signal) state.signal.setState({ camera: false, cameraTrackId: null });
        updateSelfTiles();
        setCameraUI(false);
        renderPeople();
        updateEmptyState();
    }

    function cleanUpCamera() {
        if (state.cameraTrack && state.localStream && state.localStream.getTracks().includes(state.cameraTrack)) {
            state.localStream.removeTrack(state.cameraTrack);
        }
        stopStream(state.cameraStream);
        state.cameraStream = null;
        state.cameraTrack = null;
    }

    function toggleCamera() {
        if (el.camera?.disabled) return;
        if (state.cameraOn) stopCamera();
        else startCamera();
    }

    let cachedCameraDevices = [];
    let cameraDevicesPromise = null;
    let cameraDeviceChangeTimer = null;

    const checkSvgTemplate = (() => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'dock-dropdown-check');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2.5');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = '<polyline points="20 6 9 17 4 12" />';
        return svg;
    })();

    function updateCameraDeviceSelection() {
        if (!el.cameraDevicesList) return;
        const items = el.cameraDevicesList.querySelectorAll('.dock-menu-item');
        items.forEach((item) => {
            const isSelected = item.dataset.deviceId === state.cameraDeviceId;
            item.classList.toggle('is-selected', isSelected);
            item.setAttribute('aria-selected', String(isSelected));
        });
    }

    async function populateCameraDevices() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
            if (el.cameraDevicesList) {
                el.cameraDevicesList.innerHTML = '<div class="dock-menu-empty">A seleção de câmera não é compatível</div>';
            }
            return;
        }

        if (cameraDevicesPromise) return cameraDevicesPromise;

        cameraDevicesPromise = (async () => {
            let devices = [];
            try {
                const allDevices = await navigator.mediaDevices.enumerateDevices();
                devices = allDevices.filter((d) => d.kind === 'videoinput');
            } catch (_) {
                devices = [];
            } finally {
                cameraDevicesPromise = null;
            }

            if (!el.cameraDevicesList) return;

            const deviceSignature = devices.map((d) => d.deviceId + ':' + d.label).join('|');
            const prevSignature = cachedCameraDevices.map((d) => d.deviceId + ':' + d.label).join('|');
            cachedCameraDevices = devices;

            if (!state.cameraDeviceId && devices.length > 0) {
                state.cameraDeviceId = devices[0].deviceId;
            }

            if (deviceSignature === prevSignature && el.cameraDevicesList.children.length > 0) {
                updateCameraDeviceSelection();
                return;
            }

            el.cameraDevicesList.textContent = '';

            if (devices.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'dock-menu-empty';
                empty.textContent = 'Nenhuma câmera encontrada';
                el.cameraDevicesList.appendChild(empty);
                return;
            }

            const fragment = document.createDocumentFragment();

            devices.forEach((device, index) => {
                const item = document.createElement('div');
                item.className = 'dock-menu-item dock-menu-action';
                item.setAttribute('role', 'button');
                item.setAttribute('tabindex', '0');
                item.dataset.deviceId = device.deviceId;

                const isSelected = state.cameraDeviceId === device.deviceId;
                if (isSelected) item.classList.add('is-selected');
                item.setAttribute('aria-selected', String(isSelected));

                const labelSpan = document.createElement('span');
                labelSpan.className = 'dock-menu-label';
                labelSpan.style.cssText = 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; font-size:13px;';
                labelSpan.textContent = device.label || ('Câmera ' + (index + 1));

                item.append(labelSpan, checkSvgTemplate.cloneNode(true));

                const choose = async (e) => {
                    e.stopPropagation();
                    await selectCameraDevice(device.deviceId);
                    toggleCameraMenu(false);
                };

                item.addEventListener('click', choose);
                item.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        choose(e);
                    }
                });

                fragment.appendChild(item);
            });

            el.cameraDevicesList.appendChild(fragment);
        })();

        return cameraDevicesPromise;
    }

    async function selectCameraDevice(deviceId) {
        if (state.cameraDeviceId === deviceId && state.cameraOn) return;
        state.cameraDeviceId = deviceId;
        rememberDevice('luna:camera-device', deviceId);
        updateCameraDeviceSelection();
        if (state.cameraOn) {
            await startCamera();
        }
    }

    function repositionCameraMenu() {
        if (!el.cameraMenu || el.cameraMenu.hidden) return;
        if (!compact.matches && el.controls && el.camera) {
            const dockRect = el.controls.getBoundingClientRect();
            const targetRect = el.camera.getBoundingClientRect();
            const leftOffset = Math.max(0, Math.min(targetRect.left + (targetRect.width / 2) - dockRect.left - 120, Math.max(0, dockRect.width - 240)));
            el.cameraMenu.style.left = leftOffset + 'px';
        } else {
            el.cameraMenu.style.left = '';
        }
    }

    function repositionShareMenu() {
        if (!el.shareMenu || el.shareMenu.hidden) return;
        if (!compact.matches && el.controls && (el.share || el.shareOptions)) {
            const dockRect = el.controls.getBoundingClientRect();
            const target = el.shareOptions && !el.shareOptions.hidden ? el.shareOptions : el.share;
            const targetRect = target.getBoundingClientRect();
            const leftOffset = Math.max(0, Math.min(targetRect.left + (targetRect.width / 2) - dockRect.left - 132, Math.max(0, dockRect.width - 264)));
            el.shareMenu.style.left = leftOffset + 'px';
        } else {
            el.shareMenu.style.left = '';
        }
    }

    function toggleCameraMenu(force) {
        if (!el.cameraMenu || !el.cameraOptions) return;
        const open = force === undefined ? el.cameraMenu.hidden : force;
        if (el.cameraMenu.hidden === !open) return;
        el.cameraMenu.hidden = !open;
        el.cameraOptions.setAttribute('aria-expanded', String(open));
        if (open) {
            toggleShareMenu(false);
            populateCameraDevices();
            repositionCameraMenu();
        }
    }

    if (el.cameraOptions) {
        el.cameraOptions.addEventListener('click', (event) => {
            event.stopPropagation();
            toggleCameraMenu();
        });
    }

    if (el.cameraMenu) {
        el.cameraMenu.addEventListener('click', (event) => event.stopPropagation());
    }

    const onDeviceChange = () => {
        if (cameraDeviceChangeTimer) clearTimeout(cameraDeviceChangeTimer);
        cameraDeviceChangeTimer = setTimeout(() => {
            cameraDeviceChangeTimer = null;
            populateCameraDevices();
            populateOutputMenu();
            populateStreamAudioDevices();
            if (el.settingsModal && !el.settingsModal.hidden) populateAudioDevices();
        }, 250);
    };

    if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
        navigator.mediaDevices.addEventListener('devicechange', onDeviceChange);
    }

    const onCameraWindowResize = () => {
        repositionCameraMenu();
        repositionShareMenu();
    };
    window.addEventListener('resize', onCameraWindowResize);

    function toggleShareMenu(force) {
        const open = force === undefined ? el.shareMenu.hidden : force;
        if (el.shareMenu.hidden === !open) return;
        el.shareMenu.hidden = !open;
        if (el.shareOptions) {
            el.shareOptions.setAttribute('aria-expanded', String(open));
        }
        if (!open) closeContextSubmenu();
        if (open && compact.matches) document.body.append(el.shareMenu);
        else if (!open && el.shareMenu.parentElement !== el.controls) {
            el.controls.append(el.shareMenu);
        }
        if (el.dockSheetBackdrop) el.dockSheetBackdrop.hidden = !open;
        if (open) {
            syncShareLive();
            syncStreamAudioDeviceUI();
            populateStreamAudioDevices();
            toggleCameraMenu(false);
            repositionShareMenu();
        }
    }

    async function flipCamera() {
        if (!state.cameraOn || el.flipCamera.disabled) return;
        el.flipCamera.disabled = true;
        state.cameraFacing = state.cameraFacing === 'user' ? 'environment' : 'user';
        try {
            await startCamera();
        } finally {
            el.flipCamera.disabled = false;
        }
    }

    if (el.flipCamera) el.flipCamera.addEventListener('click', () => flipCamera());

    function toggleOutputMenu(force) {
        if (!el.outputMenu) return;
        const open = force === undefined ? el.outputMenu.hidden : force;
        if (el.outputMenu.hidden === !open) return;
        el.outputMenu.hidden = !open;
        el.audioOutput.setAttribute('aria-expanded', String(open));
        if (el.dockSheetBackdrop) el.dockSheetBackdrop.hidden = !(open && compact.matches);
    }

    const OUTPUT_ICONS = {
        speaker: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />'
            + '<path d="M15.54 8.46a5 5 0 0 1 0 7.07" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" />',
    };

    function outputIcon(kind) {
        const paths = OUTPUT_ICONS[kind] || OUTPUT_ICONS.speaker;
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'dock-dropdown-icon');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = paths;
        return svg;
    }

    async function populateOutputMenu() {
        if (!el.outputMenu || !el.audioOutput) return;

        let outputs = [];
        if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
            try {
                const devices = await navigator.mediaDevices.enumerateDevices();
                outputs = devices.filter((device) => device.kind === 'audiooutput' && device.deviceId);
            } catch (_) {
            }
        }

        el.audioOutput.hidden = false;

        el.outputList.textContent = '';
        const entries = [{ deviceId: '', label: 'Padrão', kind: 'default' }];
        outputs.forEach((device, index) => {
            entries.push({
                deviceId: device.deviceId,
                label: device.label || 'Saída ' + (index + 1),
                kind: 'speaker',
            });
        });
        if (!outputs.some((device) => device.deviceId === state.speakerDeviceId)) {
            state.speakerDeviceId = '';
        }

        for (const entry of entries) {
            const item = document.createElement('div');
            item.className = 'dock-dropdown-item';
            item.setAttribute('role', 'option');
            item.tabIndex = 0;
            const match = entry.deviceId === state.speakerDeviceId;
            item.classList.toggle('is-selected', match);
            item.setAttribute('aria-selected', String(match));
            const lead = document.createElement('span');
            lead.className = 'dock-dropdown-lead';
            const span = document.createElement('span');
            span.textContent = entry.label;
            lead.append(outputIcon(entry.kind), span);
            item.append(lead, checkSvgTemplate.cloneNode(true));
            item.addEventListener('click', (event) => {
                event.stopPropagation();
                state.speakerDeviceId = entry.deviceId;
                rememberDevice('luna:speaker-device', entry.deviceId);
                applySpeakerDevice();
                toggleOutputMenu(false);
                populateOutputMenu();
            });
            el.outputList.append(item);
        }

        if (typeof navigator.mediaDevices?.selectAudioOutput === 'function') {
            const pickItem = document.createElement('div');
            pickItem.className = 'dock-dropdown-item';
            pickItem.style.borderTop = '1px solid rgba(255, 255, 255, 0.1)';
            pickItem.style.marginTop = '4px';
            pickItem.style.paddingTop = '6px';
            const pickSpan = document.createElement('span');
            pickSpan.textContent = 'Escolher dispositivo de saída…';
            pickItem.appendChild(pickSpan);
            pickItem.addEventListener('click', async (event) => {
                event.stopPropagation();
                try {
                    const device = await navigator.mediaDevices.selectAudioOutput();
                    if (device && device.deviceId) {
                        state.speakerDeviceId = device.deviceId;
                        rememberDevice('luna:speaker-device', device.deviceId);
                        applySpeakerDevice();
                        toggleOutputMenu(false);
                        populateOutputMenu();
                    }
                } catch (_) { }
            });
            el.outputList.append(pickItem);
        } else if (outputs.length === 0 && typeof HTMLMediaElement.prototype.setSinkId !== 'function') {
            const noteItem = document.createElement('div');
            noteItem.className = 'dock-dropdown-note';
            noteItem.style.padding = '6px 12px';
            noteItem.style.fontSize = '11px';
            noteItem.style.color = 'var(--muted)';
            noteItem.style.textAlign = 'center';
            noteItem.textContent = 'Gerenciado pelas configurações de áudio do dispositivo';
            el.outputList.append(noteItem);
        }
    }

    if (el.audioOutput) {
        el.audioOutput.addEventListener('click', (event) => {
            event.stopPropagation();
            if (el.outputMenu.hidden) populateOutputMenu();
            toggleOutputMenu();
        });
    }

    if (el.outputMenu) el.outputMenu.addEventListener('click', (event) => event.stopPropagation());

    populateOutputMenu();

    if (el.shareConfirm) {
        el.shareConfirm.addEventListener('click', (event) => {
            event.stopPropagation();
            toggleShareMenu(false);
            if (state.sharing) stopSharing();
            else startSharing();
        });
    }

    if (el.dockSheetBackdrop) {
        el.dockSheetBackdrop.addEventListener('click', () => toggleShareMenu(false));
    }

    el.shareOptions.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleShareMenu();
    });

    el.shareMenu.addEventListener('click', (event) => event.stopPropagation());
    document.addEventListener('click', () => {
        toggleShareMenu(false);
        toggleCameraMenu(false);
        toggleOutputMenu(false);
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            toggleShareMenu(false);
            toggleCameraMenu(false);
            toggleOutputMenu(false);
        }
        const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
        if (inInput || tornDown || leaving || !state.signal) return;
        if (event.key === 'd' || event.key === 'D') {
            toggleDeafen();
        }
        if (event.key === 'm' || event.key === 'M') {
            toggleMic();
        }
        if (event.key === 'c' || event.key === 'C') {
            toggleCamera();
        }
    });

    if (el.roomSounds) {
        el.roomSounds.checked = soundsOn();
        el.roomSounds.addEventListener('change', () => {
            try {
                localStorage.setItem(SOUNDS_KEY, el.roomSounds.checked ? 'on' : 'off');
            } catch (_) {
            }
            applySoundSettings();
            if (el.roomSounds.checked) chime('joined');
        });
    }

    if (el.fluidity) {
        el.fluidity.addEventListener('change', () => {
            applyFluidity();
        });
    }

    if (el.packetPriority) {
        try {
            const saved = localStorage.getItem('luna-packet-priority');
            if (saved !== null) el.packetPriority.checked = saved === 'true';
        } catch (_) { }
        el.packetPriority.addEventListener('change', () => {
            applyPacketPriority();
        });
    }

    function qualityHalves(key) {
        const quality = QUALITY[key] || QUALITY['1080'];
        return { res: quality.height ? String(quality.height) : 'max', fps: String(quality.frameRate) };
    }

    function qualityKeyFor(res, fps) {
        return Object.keys(QUALITY).find((key) => {
            const halves = qualityHalves(key);
            return halves.res === res && halves.fps === fps;
        });
    }

    const resOptions = [...document.querySelectorAll('#share-setup-options [data-res]')];
    const fpsOptions = [...document.querySelectorAll('#share-setup-options [data-fps]')];
    const modeOptions = el.shareModes ? [...el.shareModes.querySelectorAll('[data-key]')] : [];
    const PHONE_MODES = modeOptions.map((button) => button.dataset.key);

    function setChecked(button, on) {
        button.setAttribute('aria-checked', String(on));
        button.classList.toggle('is-selected', on);
    }

    function syncQualityUI() {
        const key = el.quality.value;
        const { res, fps } = qualityHalves(key);
        for (const button of resOptions) setChecked(button, button.dataset.res === res);
        for (const button of fpsOptions) setChecked(button, button.dataset.fps === fps);
        for (const button of modeOptions) setChecked(button, button.dataset.key === key);
        if (el.shareQualityValue) el.shareQualityValue.textContent = qualityLabel();
    }

    function fitQualityToLayout() {
        if (!compact.matches || state.sharing || PHONE_MODES.includes(el.quality.value)) return;
        pickQuality(PHONE_MODES[0]);
    }

    function pickQuality(key) {
        if (!QUALITY[key] || key === el.quality.value) return;
        el.quality.value = key;
        el.quality.dispatchEvent(new Event('change'));
    }

    function onQualityHalf(event) {
        const button = event.target.closest('[data-res], [data-fps]');
        if (!button) return;
        event.stopPropagation();
        const now = qualityHalves(el.quality.value);
        pickQuality(qualityKeyFor(button.dataset.res || now.res, button.dataset.fps || now.fps));
    }

    if (el.shareSetupOptions) el.shareSetupOptions.addEventListener('click', onQualityHalf);

    let qualitySubmenuCloseTimer = null;

    function cancelQualitySubmenuClose() {
        if (qualitySubmenuCloseTimer) {
            clearTimeout(qualitySubmenuCloseTimer);
            qualitySubmenuCloseTimer = null;
        }
    }

    function scheduleQualitySubmenuClose(delay = 200) {
        cancelQualitySubmenuClose();
        qualitySubmenuCloseTimer = setTimeout(() => {
            if (contextSubmenu && contextSubmenu.row === el.shareQualityRow) {
                closeContextSubmenu();
            }
            qualitySubmenuCloseTimer = null;
        }, delay);
    }

    function openQualitySubmenu() {
        cancelQualitySubmenuClose();
        if (contextSubmenu && contextSubmenu.row === el.shareQualityRow) return;
        openContextSubmenu(el.shareQualityRow, shareQualityItems(), 'right');
        if (!contextSubmenu) return;
        contextSubmenu.menu.addEventListener('click', (click) => click.stopPropagation());
        contextSubmenu.menu.addEventListener('pointerenter', cancelQualitySubmenuClose);
        contextSubmenu.menu.addEventListener('pointerleave', () => scheduleQualitySubmenuClose(200));
    }

    if (el.shareQualityRow) {
        el.shareQualityRow.addEventListener('pointerenter', openQualitySubmenu);
        el.shareQualityRow.addEventListener('pointerleave', () => scheduleQualitySubmenuClose(200));
        el.shareQualityRow.addEventListener('click', (event) => {
            cancelQualitySubmenuClose();
            if (contextSubmenu && contextSubmenu.row === el.shareQualityRow) {
                if (!event.detail) {
                    const first = contextSubmenu.menu.querySelector('button, input');
                    if (first) first.focus({ preventScroll: true });
                }
                return;
            }
            openQualitySubmenu();
            if (!event.detail && contextSubmenu) {
                const first = contextSubmenu.menu.querySelector('button, input');
                if (first) first.focus({ preventScroll: true });
            }
        });
    }

    if (el.shareMenu) {
        el.shareMenu.addEventListener('pointerenter', (event) => {
            if (contextSubmenu && contextSubmenu.row === el.shareQualityRow) {
                const item = event.target.closest('.dock-menu-item, .dock-sheet-confirm');
                if (item && item !== el.shareQualityRow) {
                    cancelQualitySubmenuClose();
                    closeContextSubmenu();
                }
            }
        }, true);
    }

    if (el.shareModes) {
        el.shareModes.addEventListener('click', (event) => {
            const button = event.target.closest('.share-mode');
            if (!button) return;
            event.stopPropagation();
            pickQuality(button.dataset.key);
        });
    }

    el.quality.addEventListener('change', () => {
        syncQualityUI();
        syncShareSetupSummary();
        retuneShare();
    });

    el.systemAudio.addEventListener('change', () => setShareAudio(el.systemAudio.checked));
    fitQualityToLayout();
    compact.addEventListener('change', fitQualityToLayout);
    syncQualityUI();

    el.mic.addEventListener('click', () => toggleMic());

    async function toggleMic() {
        if (el.mic.disabled) return;
        el.mic.disabled = true;
        try {
            await state.mixer.resume();
            if (state.micOn) {
                stopMicCapture();
                if (state.signal) {
                    state.signal.setState({ mic: false });
                }
                renderPeople();
            } else {
                if (state.deafened) {
                    setDeafened(false);
                }
                state.micStream = await captureMicrophone(state.micDeviceId);
                if (state.deafened || tornDown || leaving) {
                    stopStream(state.micStream);
                    state.micStream = null;
                    return;
                }
                state.mixer.add('mic', state.micStream);
                applyInputVolume();
                state.micOn = true;
                vad.attach('self', state.micStream);
                setMicUI(true);
                if (state.signal) {
                    state.signal.setState({ mic: true });
                }
                renderPeople();
                populateAudioDevices();
            }
        } catch (err) {
            console.error(err);
            setStatus(err && err.name === 'NotAllowedError'
                ? 'Acesso ao microfone negado.'
                : 'Não foi possível ligar seu microfone.', 'bad');
        } finally {
            el.mic.disabled = false;
            rememberVoice();
        }
    }

    function rememberVoice() {
        try {
            localStorage.setItem(VOICE_KEY, JSON.stringify({
                mic: !!state.micOn,
                deafened: !!state.deafened,
            }));
        } catch (_) {
        }
        syncHostRoomStatus();
    }

    function stopMicCapture() {
        if (state.mixer) state.mixer.remove('mic');
        stopStream(state.micStream);
        state.micStream = null;
        state.micOn = false;
        vad.detach('self');
        setMicUI(false);
    }

    function setMicUI(on) {
        const muted = !on;
        el.mic.classList.toggle('is-muted', muted);
        el.mic.classList.toggle('is-live', on);
        el.mic.setAttribute('aria-pressed', String(muted));
        el.mic.title = on ? 'Silenciar o microfone (M)' : 'Ligar o microfone (M)';
        el.micLabel.textContent = on ? 'Microfone ligado' : 'Microfone silenciado';
        syncHostRoomStatus();
    }

    if (el.deafen) {
        el.deafen.addEventListener('click', () => toggleDeafen());
    }

    function toggleDeafen() {
        setDeafened(!state.deafened);
    }

    const VOLUME_KEY = 'luna:volumes';

    const volumes = (() => {
        let stored = null;
        try {
            stored = JSON.parse(localStorage.getItem(VOLUME_KEY) || 'null');
        } catch (_) {
        }
        const clamp = (v) => (typeof v === 'number' && v >= 0 && v <= 2 ? v : 1);
        return { output: clamp(stored && stored.output), input: clamp(stored && stored.input) };
    })();

    applySoundSettings();

    function saveVolumes() {
        try {
            localStorage.setItem(VOLUME_KEY, JSON.stringify(volumes));
        } catch (_) {
        }
    }

    function setAudioVolume(element, level) {
        if (!element) return;
        if (volumes.output > 1 && state.mixer && state.mixer.amplify(element)) {
            element.volume = level;
        } else {
            element.volume = level * Math.min(1, volumes.output);
        }
    }

    function* playingAudio() {
        for (const [peerId, audio] of state.audios) {
            yield { audio, vol: getPeerVolume(peerId) };
        }
        for (const tile of state.tiles.values()) {
            if (tile.kind !== 'screen' || !tile.audio) continue;
            yield { audio: tile.audio, vol: getStreamVolume(tile.peerId) };
        }
    }

    function chime(name) {
        if (!window.LunaSounds) return;
        window.LunaSounds.play(name);
    }

    function applySoundSettings() {
        if (!window.LunaSounds) return;
        window.LunaSounds.setEnabled(soundsOn());
        window.LunaSounds.setMuted(!!state.deafened);
        window.LunaSounds.setVolume(Math.min(1, volumes.output));
        window.LunaSounds.setSinkId(state.speakerDeviceId || '');
    }

    function applyOutputVolume() {
        applySoundSettings();
        if (state.mixer) state.mixer.setOutputGain(volumes.output);
        for (const { audio, vol } of playingAudio()) {
            setAudioVolume(audio, vol.muted ? 0 : vol.volume);
        }
    }

    function applyInputVolume() {
        if (state.mixer) state.mixer.setSourceGain('mic', volumes.input);
    }

    function applySinkId(element) {
        if (!element || typeof element.setSinkId !== 'function') return;
        element.setSinkId(state.speakerDeviceId || '').catch(() => { });
    }

    function applySpeakerDevice() {
        applySoundSettings();
        for (const { audio } of playingAudio()) applySinkId(audio);
    }

    function setDeafened(on) {
        state.deafened = on;
        applySoundSettings();
        for (const { audio, vol } of playingAudio()) {
            audio.muted = on || vol.muted;
            if (!on) setAudioVolume(audio, vol.muted ? 0 : vol.volume);
        }
        if (el.deafen) {
            el.deafen.classList.toggle('is-live', on);
            el.deafen.setAttribute('aria-pressed', String(on));
            el.deafen.title = on ? 'Ativar áudio (D)' : 'Silenciar áudio (D)';
            if (el.deafenLabel) el.deafenLabel.textContent = on ? 'Áudio silenciado' : 'Áudio ativado';
        }

        const patch = { deafened: on };
        if (on && state.micOn) {
            stopMicCapture();
            patch.mic = false;
        }

        if (state.signal) {
            state.signal.setState(patch);
        }
        rememberVoice();
        renderPeople();
    }

    const VOLUME_HIGH_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />' +
        '<path d="M15.54 8.46a5 5 0 0 1 0 7.07" />' +
        '<path d="M19.07 4.93a10 10 0 0 1 0 14.14" />' +
        '</svg><span class="sr-only">Volume da transmissão</span>';

    const VOLUME_LOW_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />' +
        '<path d="M15.54 8.46a5 5 0 0 1 0 7.07" />' +
        '</svg><span class="sr-only">Volume da transmissão</span>';

    const VOLUME_MUTED_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />' +
        '<line x1="23" y1="9" x2="17" y2="15" />' +
        '<line x1="17" y1="9" x2="23" y2="15" />' +
        '</svg><span class="sr-only">Volume da transmissão</span>';

    const FOCUS_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" />' +
        '</svg><span class="sr-only">Focar tela</span>';

    const EXIT_FOCUS_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" /><line x1="14" y1="10" x2="21" y2="3" /><line x1="3" y1="21" x2="10" y2="14" />' +
        '</svg><span class="sr-only">Sair do foco</span>';

    const STOP_SHARE_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />' +
        '</svg><span class="sr-only">Parar compartilhamento de tela</span>';

    const FULLSCREEN_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />' +
        '</svg><span class="sr-only">Tela cheia</span>';

    const POP_OUT_PATHS = '<path d="M21 11V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" />'
        + '<rect x="13" y="13" width="9" height="7" rx="1.5" />';

    const VIEWERS_EYE_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />' +
        '<circle cx="12" cy="12" r="3" />' +
        '</svg>';

    const HOST_ICON_SVG =
        '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
        '<path d="M2 19h20v2H2zM3 7l5 5 4-7 4 7 5-5v10H3z" />' +
        '</svg>';

    const DEAFENED_ICON_SVG =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
        '<path d="M3 18v-6a9 9 0 0 1 18 0v6" />' +
        '<path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />' +
        '<line x1="2" y1="2" x2="22" y2="22" stroke-width="2.2" />' +
        '</svg>';

    const MUTED_ICON_SVG =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
        '<line x1="2" y1="2" x2="22" y2="22" />' +
        '<path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />' +
        '<path d="M5 10v2a7 7 0 0 0 10.5 6.07" />' +
        '<path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />' +
        '<path d="M9 9v3a3 3 0 0 0 5.12 2.12" />' +
        '<line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />' +
        '</svg>';

    function setFocusBtnState(btn, isFocused) {
        if (!btn) return;
        const focused = !!isFocused;
        if (btn.__isFocused === focused) return;
        btn.__isFocused = focused;
        const label = focused ? 'Sair do foco' : 'Focar';
        btn.title = label;
        btn.setAttribute('aria-label', label);
        btn.innerHTML = focused ? EXIT_FOCUS_ICON : FOCUS_ICON;
    }

    function getPeerVolume(id) {
        if (!state.peerVolumes.has(id)) {
            state.peerVolumes.set(id, { volume: 1.0, muted: false });
        }
        return state.peerVolumes.get(id);
    }

    function setPeerVolume(id, vol, muted) {
        const data = getPeerVolume(id);
        if (vol !== undefined) data.volume = Math.max(0, Math.min(1, vol));
        if (muted !== undefined) data.muted = muted;

        const audio = state.audios.get(id);
        if (audio) {
            setAudioVolume(audio, data.muted ? 0 : data.volume);
            audio.muted = state.deafened || data.muted;
        }

        if (activePopupPeerId === id && typeof updatePopupVolumeUI === 'function') {
            updatePopupVolumeUI(id);
        }
    }

    function getStreamVolume(id) {
        if (!state.streamVolumes.has(id)) {
            state.streamVolumes.set(id, { volume: 1.0, muted: false });
        }
        return state.streamVolumes.get(id);
    }

    function playAudio(audio) {
        audio.play().then(() => {
            setTimeout(() => {
                if (audio.srcObject && audio.paused) audioWasBlocked();
            }, 300);
        }, audioWasBlocked);
    }

    let waitingForGesture = false;
    function audioWasBlocked() {
        el.enableAudio.hidden = false;
        if (waitingForGesture) return;
        waitingForGesture = true;
        const retry = () => {
            waitingForGesture = false;
            document.removeEventListener('pointerdown', retry, true);
            resumeAllAudio();
        };
        document.addEventListener('pointerdown', retry, true);
    }

    async function resumeAllAudio() {
        if (state.mixer) await state.mixer.resume();
        let blocked = false;
        for (const { audio } of playingAudio()) {
            if (!audio.srcObject) continue;
            try {
                await audio.play();
            } catch (_) {
                blocked = true;
            }
        }
        el.enableAudio.hidden = !blocked;
        if (blocked) audioWasBlocked();
    }

    function syncTileStreamAudio(tile, isWatching) {
        if (!tile || !tile.audio) return;
        if (isWatching && tile.screenAudioTrack && tile.screenAudioTrack.readyState === 'live') {
            if (!tile.audio.srcObject || tile.audio.srcObject.getAudioTracks()[0] !== tile.screenAudioTrack) {
                tile.audio.srcObject = new MediaStream([tile.screenAudioTrack]);
            }
            const data = getStreamVolume(tile.peerId);
            setAudioVolume(tile.audio, data.muted ? 0 : data.volume);
            tile.audio.muted = state.deafened || data.muted;
            if (tile.audio.paused) playAudio(tile.audio);
        } else {
            if (!tile.audio.paused) tile.audio.pause();
            if (tile.audio.srcObject) tile.audio.srcObject = null;
        }
    }

    function setStreamVolume(id, vol, muted) {
        const data = getStreamVolume(id);
        if (vol !== undefined) data.volume = Math.max(0, Math.min(1, vol));
        if (muted !== undefined) data.muted = muted;

        const screenTile = state.tiles.get(tileKey(id, 'screen'));
        if (screenTile) {
            if (screenTile.audio) {
                setAudioVolume(screenTile.audio, data.muted ? 0 : data.volume);
                screenTile.audio.muted = state.deafened || data.muted;
            }
            if (screenTile.updateVolumeUI) {
                screenTile.updateVolumeUI();
            }
        }
    }

    function syncTileLoading(tile) {
        if (!tile || !tile.loadingOverlay) return;
        const watching = state.peerWatching.get(tile.tileKey) === true;
        const waiting = watching && !tile.video.videoWidth;
        tile.loadingOverlay.hidden = !waiting;

        if (!waiting) {
            clearTimeout(tile.stallTimer);
            tile.stallTimer = null;
            tile.stallStartedAt = 0;
            tile.stallIceRestarted = false;
            lastStallRecovery.delete(tile.peerId);
        } else if (!tile.stallTimer) {
            if (!tile.stallStartedAt) {
                tile.stallStartedAt = Date.now();
                tile.stallIceRestarted = false;
            }
            tile.stallTimer = setTimeout(() => recoverStalledTile(tile), STALL_RECOVER_MS);
        }
    }

    const STALL_RECOVER_MS = 2500;
    const STALL_RETRY_MS = 30000;
    const STALL_CONNECT_RETRY_MS = 30000;
    const lastStallRecovery = new Map();

    function recoverStalledTile(tile) {
        tile.stallTimer = null;
        if (state.tiles.get(tile.tileKey) !== tile || !state.mesh) return;
        if (state.peerWatching.get(tile.tileKey) !== true || tile.video.videoWidth) {
            tile.stallStartedAt = 0;
            tile.stallIceRestarted = false;
            return;
        }
        if (tile.qualityNegotiator?.current?.paused) {
            tile.stallStartedAt = Date.now();
            tile.stallTimer = setTimeout(() => recoverStalledTile(tile), STALL_RECOVER_MS);
            return;
        }
        const id = tile.peerId;
        const peerConnection = state.mesh.peers.get(id)?.pc;
        const now = Date.now();
        const stalledForMs = now - (tile.stallStartedAt || now);
        const recoveryAction = window.LunaQuality.stalledConnectionRecoveryAction(
            peerConnection,
            stalledForMs,
            tile.stallIceRestarted,
        );
        if (recoveryAction === 'restart-ice') {
            tile.stallIceRestarted = true;
            if (typeof peerConnection.restartIce === 'function') {
                console.warn('[luna] share from ' + id + ' has not connected; restarting ICE', {
                    connectionState: peerConnection.connectionState,
                    iceConnectionState: peerConnection.iceConnectionState,
                    iceGatheringState: peerConnection.iceGatheringState,
                });
                try {
                    peerConnection.restartIce();
                } catch (error) {
                    console.warn('[luna] ICE restart failed for ' + id, error);
                }
            }
            tile.stallTimer = setTimeout(() => recoverStalledTile(tile), STALL_RECOVER_MS);
            return;
        }
        if (recoveryAction === 'wait') {
            tile.stallTimer = setTimeout(() => recoverStalledTile(tile), STALL_RECOVER_MS);
            return;
        }
        const retryMs = window.LunaQuality.canRebuildStalledConnection(peerConnection)
            ? STALL_RETRY_MS : STALL_CONNECT_RETRY_MS;
        if (now - (lastStallRecovery.get(id) || 0) >= retryMs) {
            lastStallRecovery.set(id, now);
            console.warn('[luna] share from ' + id + ' stalled; rebuilding that connection', {
                connectionState: peerConnection?.connectionState || 'missing',
                iceConnectionState: peerConnection?.iceConnectionState || 'missing',
                iceGatheringState: peerConnection?.iceGatheringState || 'missing',
                videoReadyState: tile.video.readyState,
                videoTrackState: tile.screenTrack?.readyState || 'missing',
            });
            state.mesh.restart(id);
            tile.stallStartedAt = now;
            tile.stallIceRestarted = false;
        }
        tile.stallTimer = setTimeout(() => recoverStalledTile(tile), STALL_RECOVER_MS);
    }

    function setTileWatching(tileKey, isWatching) {
        const watching = !!isWatching;
        state.peerWatching.set(tileKey, watching);
        const tile = state.tiles.get(tileKey);
        if (!tile) return;

        tile.root.classList.toggle('is-paused', !watching);

        if (watching) {
            const track = tile.screenTrack;
            if (track && track.readyState === 'live') {
                if (!tile.video.srcObject || tile.video.srcObject.getVideoTracks()[0] !== track) {
                    tile.video.srcObject = new MediaStream([track]);
                }
                tile.video.style.visibility = '';
                if (tile.video.paused) tile.video.play().catch(() => { });
            }
        } else {
            if (tile.resetZoom) tile.resetZoom();
            if (!tile.video.paused) tile.video.pause();
            if (tile.video.srcObject) tile.video.srcObject = null;
            tile.video.style.visibility = 'hidden';
            if (state.focused === tileKey) {
                clearFocus();
            }
        }

        if (!tile.screenAudioTrack && watching) {
            const { screenAudioTrack } = resolvePeerAudioTracks(tile.peerId);
            tile.screenAudioTrack = screenAudioTrack;
        }
        syncTileStreamAudio(tile, watching);

        syncTileLoading(tile);

        if (tile.pausedOverlay) {
            tile.pausedOverlay.hidden = watching;
            if (!watching && tile.pausedAvatar && tile.pausedName) {
                const peer = state.signal?.roster.get(tile.peerId);
                const name = peer ? peer.name : (tile.peerId === state.signal?.selfId ? 'Você' : 'Visitante');
                tile.pausedName.textContent = `Transmissão de ${name}`;
                if (tile.pausedStatus) {
                    tile.pausedStatus.textContent = 'Transmissão pausada';
                }
                LunaProfile.paint(tile.pausedAvatar, name, peer ? peer.avatar : null);
            }
        }

        if (tile.volumeControl) {
            tile.volumeControl.style.display = watching ? '' : 'none';
        }
        if (tile.stopShareBtn) {
            tile.stopShareBtn.style.display = watching ? '' : 'none';
        }

        broadcastWatchingState();
        tile.qualityNegotiator?.setWatching(watching);
        tile.receiverWatch?.setWatching(watching);
    }

    let lastBroadcastedWatching = null;

    function broadcastWatchingState() {
        if (!state.signal) return;
        const watched = [];
        for (const [key, isWatching] of state.peerWatching.entries()) {
            if (isWatching && key.endsWith(':screen')) {
                const peerId = key.slice(0, -7);
                if (peerId && peerId !== state.signal.selfId) {
                    watched.push(peerId);
                }
            }
        }
        watched.sort();
        const hash = watched.join(',');
        if (lastBroadcastedWatching === hash) return;
        lastBroadcastedWatching = hash;
        state.signal.setState({ watching: watched });
    }

    function syncScreenViewers() {
        if (!state.mesh || !state.signal || !state.signal.roster) return;
        const selfId = state.signal.selfId;
        const viewers = [];
        for (const peer of state.signal.roster.values()) {
            if (peer.id === selfId) continue;
            if (!Array.isArray(peer.watching) || peer.watching.includes(selfId)) viewers.push(peer.id);
        }
        state.mesh.setScreenViewers(viewers);
    }

    function attachSelfViewersUI(tile) {
        if (!tile || !tile.label) return;
        if (tile.viewersBadge && tile.viewersBadge.isConnected &&
            tile.viewersPopover && tile.viewersPopover.isConnected) return;

        if (!tile.nameText) {
            const currentText = tile.label.textContent || '';
            tile.label.innerHTML = '';
            tile.nameText = document.createElement('span');
            tile.nameText.className = 'tile-name-text';
            tile.nameText.textContent = currentText;
            tile.label.appendChild(tile.nameText);
        }

        if (!tile.viewersBadge) {
            const viewersBadge = document.createElement('button');
            viewersBadge.type = 'button';
            viewersBadge.className = 'tile-viewers-badge';
            viewersBadge.setAttribute('aria-label', 'Pessoas assistindo à transmissão');
            viewersBadge.title = 'Ninguém está assistindo à sua transmissão';
            viewersBadge.innerHTML = VIEWERS_EYE_ICON + '<span class="tile-viewers-count">0</span>';

            viewersBadge.addEventListener('click', (event) => {
                event.stopPropagation();
                if (!tile.viewersPopover) return;
                const isOpen = tile.viewersPopover.classList.toggle('is-open');
                viewersBadge.classList.toggle('is-active', isOpen);
                if (tile.caption) tile.caption.classList.toggle('has-open-popover', isOpen);
            });

            let hideTimer = null;
            const cancelHide = () => {
                if (hideTimer) {
                    clearTimeout(hideTimer);
                    hideTimer = null;
                }
            };
            const scheduleHide = () => {
                if (!touch.matches && tile.viewersPopover) {
                    cancelHide();
                    hideTimer = setTimeout(() => {
                        tile.viewersPopover.classList.remove('is-open');
                        if (tile.viewersBadge) tile.viewersBadge.classList.remove('is-active');
                        if (tile.caption) tile.caption.classList.remove('has-open-popover');
                        hideTimer = null;
                    }, 200);
                }
            };

            viewersBadge.addEventListener('mouseenter', () => {
                if (!touch.matches && tile.viewersPopover) {
                    cancelHide();
                    tile.viewersPopover.classList.add('is-open');
                    viewersBadge.classList.add('is-active');
                    if (tile.caption) tile.caption.classList.add('has-open-popover');
                }
            });

            viewersBadge.addEventListener('mouseleave', scheduleHide);
            tile.__cancelViewersHide = cancelHide;
            tile.__scheduleViewersHide = scheduleHide;
            tile.viewersBadge = viewersBadge;
        }

        if (!tile.label.contains(tile.viewersBadge)) {
            tile.label.appendChild(tile.viewersBadge);
        }

        if (!tile.viewersPopover) {
            const viewersPopover = document.createElement('div');
            viewersPopover.className = 'tile-viewers-popover';
            viewersPopover.innerHTML =
                '<div class="tile-viewers-header">' +
                '<span class="tile-viewers-title">Assistindo à sua transmissão</span>' +
                '</div>' +
                '<div class="tile-viewers-empty">Ninguém está assistindo no momento</div>' +
                '<div class="tile-viewers-list" hidden></div>';

            viewersPopover.addEventListener('mouseenter', () => {
                if (typeof tile.__cancelViewersHide === 'function') {
                    tile.__cancelViewersHide();
                }
                if (tile.viewersBadge) tile.viewersBadge.classList.add('is-active');
                if (tile.caption) tile.caption.classList.add('has-open-popover');
            });
            viewersPopover.addEventListener('mouseleave', () => {
                if (typeof tile.__scheduleViewersHide === 'function') {
                    tile.__scheduleViewersHide();
                }
            });
            viewersPopover.addEventListener('click', (event) => {
                event.stopPropagation();
            });
            tile.viewersPopover = viewersPopover;
        }

        if (tile.root && !tile.root.contains(tile.viewersPopover)) {
            tile.root.appendChild(tile.viewersPopover);
        }
    }

    function updateStreamViewersUI() {
        if (!state.signal || !state.signal.selfId) return;
        const selfId = state.signal.selfId;
        const selfScreenKey = tileKey(selfId, 'screen');
        const selfTile = state.tiles.get(selfScreenKey);
        if (!selfTile) return;
        attachSelfViewersUI(selfTile);
        if (!selfTile.viewersBadge || !selfTile.viewersPopover) return;

        const viewers = [];
        if (state.signal.roster) {
            for (const peer of state.signal.roster.values()) {
                if (peer.id === selfId) continue;
                if (Array.isArray(peer.watching) && peer.watching.includes(selfId)) {
                    viewers.push({
                        id: peer.id,
                        name: peer.name || 'Visitante',
                        avatar: peer.avatar || null
                    });
                }
            }
        }

        viewers.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
        const viewersKey = viewers.map((v) => `${v.id}:${v.name}:${v.avatar || ''}`).join('|');
        if (selfTile.__lastViewersKey === viewersKey && selfTile.viewersBadge.isConnected) {
            return;
        }
        selfTile.__lastViewersKey = viewersKey;

        const count = viewers.length;
        const countSpan = selfTile.viewersBadge.querySelector('.tile-viewers-count');
        if (countSpan && countSpan.textContent !== String(count)) {
            countSpan.textContent = String(count);
        }

        selfTile.viewersBadge.classList.toggle('has-viewers', count > 0);

        const namesList = viewers.map((v) => v.name).join(', ');
        const tooltip =
            count === 0
                ? 'Ninguém está assistindo à sua transmissão'
                : count === 1
                    ? `Watching: ${namesList}`
                    : `Watching (${count}): ${namesList}`;
        selfTile.viewersBadge.title = tooltip;

        const emptyEl = selfTile.viewersPopover.querySelector('.tile-viewers-empty');
        const listEl = selfTile.viewersPopover.querySelector('.tile-viewers-list');

        if (count === 0) {
            if (emptyEl) emptyEl.hidden = false;
            if (listEl) {
                listEl.hidden = true;
                listEl.replaceChildren();
            }
        } else {
            if (emptyEl) emptyEl.hidden = true;
            if (listEl) {
                listEl.hidden = false;
                const frag = document.createDocumentFragment();
                for (const viewer of viewers) {
                    const item = document.createElement('div');
                    item.className = 'tile-viewers-item';

                    const avatar = document.createElement('span');
                    avatar.className = 'avatar tile-viewers-avatar';
                    if (window.LunaProfile) {
                        window.LunaProfile.paint(avatar, viewer.name, viewer.avatar);
                    }

                    const nameSpan = document.createElement('span');
                    nameSpan.className = 'tile-viewers-name';
                    nameSpan.textContent = viewer.name;

                    item.append(avatar, nameSpan);
                    frag.appendChild(item);
                }
                listEl.replaceChildren(frag);
            }
        }
    }

    function updateTileUserBadge(tile, name, isHost, isMuted, isDeafened) {
        if (!tile || !tile.badgeName) return;
        if (name && tile.badgeName.textContent !== name) {
            tile.badgeName.textContent = name;
        }
        const stateKey = `${!!isHost}|${!!isDeafened}|${!!isMuted}`;
        const prefix = tile.badgePrefixIcons || null;
        const suffix = tile.badgeIcons || null;
        if (!prefix && !suffix) return;
        if (tile.__badgeStateKey === stateKey) return;
        tile.__badgeStateKey = stateKey;

        if (prefix) prefix.innerHTML = '';
        if (suffix) suffix.innerHTML = '';

        const audioTarget = prefix || suffix;

        if (isDeafened) {
            const deafSpan = document.createElement('span');
            deafSpan.className = 'tile-user-icon is-deafened';
            deafSpan.title = 'Sem áudio';
            deafSpan.innerHTML = DEAFENED_ICON_SVG;
            audioTarget.appendChild(deafSpan);
        } else if (isMuted) {
            const muteSpan = document.createElement('span');
            muteSpan.className = 'tile-user-icon is-muted';
            muteSpan.title = 'Microfone silenciado';
            muteSpan.innerHTML = MUTED_ICON_SVG;
            audioTarget.appendChild(muteSpan);
        }

        if (isHost && suffix) {
            const hostSpan = document.createElement('span');
            hostSpan.className = 'tile-user-icon is-host';
            hostSpan.title = 'Anfitrião';
            hostSpan.innerHTML = HOST_ICON_SVG;
            suffix.appendChild(hostSpan);
        }
    }

    function rgbToHsl(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        let h = 0, s = 0, l = (max + min) / 2;
        if (max !== min) {
            const d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            switch (max) {
                case r: h = (g - b) / d + (g < b ? 6 : 0); break;
                case g: h = (b - r) / d + 2; break;
                case b: h = (r - g) / d + 4; break;
            }
            h /= 6;
        }
        return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
    }

    function hslToRgb(h, s, l) {
        h /= 360; s /= 100; l /= 100;
        let r, g, b;
        if (s === 0) {
            r = g = b = l;
        } else {
            const hue2rgb = (p, q, t) => {
                if (t < 0) t += 1;
                if (t > 1) t -= 1;
                if (t < 1 / 6) return p + (q - p) * 6 * t;
                if (t < 1 / 2) return q;
                if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
                return p;
            };
            const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            const p = 2 * l - q;
            r = hue2rgb(p, q, h + 1 / 3);
            g = hue2rgb(p, q, h);
            b = hue2rgb(p, q, h - 1 / 3);
        }
        return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
    }

    const fallbackColorCache = new Map();
    function getFallbackColor(name) {
        const key = String(name || '');
        if (fallbackColorCache.has(key)) return fallbackColorCache.get(key);
        const color = hslToRgb(LunaProfile.markHue(key), 58, 48);
        if (fallbackColorCache.size > 100) fallbackColorCache.clear();
        fallbackColorCache.set(key, color);
        return color;
    }

    const userColorCache = new Map();
    let colorCanvas = null;
    let colorCtx = null;
    function getColorCtx() {
        if (!colorCanvas) {
            colorCanvas = document.createElement('canvas');
            colorCanvas.width = 32;
            colorCanvas.height = 32;
            colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
        }
        return colorCtx;
    }

    function getUserColor(name, avatar, callback) {
        if (avatar && window.LunaProfile && window.LunaProfile.isAvatar(avatar)) {
            if (userColorCache.has(avatar)) {
                return callback(userColorCache.get(avatar));
            }
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const ctx = getColorCtx();
                    ctx.clearRect(0, 0, 32, 32);
                    ctx.drawImage(img, 0, 0, 32, 32);
                    const data = ctx.getImageData(0, 0, 32, 32).data;
                    let r = 0, g = 0, b = 0, count = 0;
                    let chromaticR = 0, chromaticG = 0, chromaticB = 0, chromaticCount = 0;

                    for (let i = 0; i < data.length; i += 4) {
                        const a = data[i + 3];
                        if (a < 64) continue;
                        const pr = data[i], pg = data[i + 1], pb = data[i + 2];
                        const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
                        const delta = max - min;
                        const lum = 0.299 * pr + 0.587 * pg + 0.114 * pb;

                        if (delta > 18 && lum > 25 && lum < 235) {
                            const satWeight = delta * 2;
                            chromaticR += pr * satWeight;
                            chromaticG += pg * satWeight;
                            chromaticB += pb * satWeight;
                            chromaticCount += satWeight;
                        } else if (lum > 20 && lum < 240) {
                            r += pr;
                            g += pg;
                            b += pb;
                            count++;
                        }
                    }

                    let color;
                    if (chromaticCount > 0) {
                        const rawR = Math.round(chromaticR / chromaticCount);
                        const rawG = Math.round(chromaticG / chromaticCount);
                        const rawB = Math.round(chromaticB / chromaticCount);
                        const [h, s, l] = rgbToHsl(rawR, rawG, rawB);
                        const tunedS = Math.min(85, Math.max(45, s));
                        const tunedL = Math.min(54, Math.max(38, l));
                        color = hslToRgb(h, tunedS, tunedL);
                    } else if (count > 0) {
                        color = {
                            r: Math.round(r / count),
                            g: Math.round(g / count),
                            b: Math.round(b / count)
                        };
                    } else {
                        color = getFallbackColor(name);
                    }
                    if (userColorCache.size > 200) userColorCache.clear();
                    userColorCache.set(avatar, color);
                    img.onload = null;
                    img.onerror = null;
                    callback(color);
                } catch (_) {
                    img.onload = null;
                    img.onerror = null;
                    callback(getFallbackColor(name));
                }
            };
            img.onerror = () => {
                img.onload = null;
                img.onerror = null;
                callback(getFallbackColor(name));
            };
            img.src = avatar;
            return;
        }
        callback(getFallbackColor(name));
    }

    function applyUserTileColor(tile, name, avatar) {
        if (!tile || !tile.root) return;
        const colorKey = `${name || ''}|${avatar || ''}`;
        if (tile.root.__colorKey === colorKey) return;
        tile.root.__colorKey = colorKey;
        getUserColor(name, avatar, (color) => {
            if (!color || !tile.root) return;
            tile.root.style.setProperty('--tile-user-color', `rgba(${color.r}, ${color.g}, ${color.b}, 0.20)`);
        });
    }

    const ZOOM_MAX = 6;

    function makeZoomable(tile) {
        const { root, video } = tile;
        let scale = 1;
        let x = 0;
        let y = 0;
        let size = { w: 0, h: 0 };

        const onControl = (event) => !!event.target.closest('button, input, .tile-volume-control');
        const onStage = () => state.focused === root.dataset.tileKey
            || state.tiles.size === 1
            || document.fullscreenElement === root;
        const canZoom = () => onStage() && video.videoWidth > 0 && !root.classList.contains('is-paused');

        const local = (clientX, clientY) => {
            const rect = root.getBoundingClientRect();
            return [
                clientX - rect.left - root.clientLeft - video.offsetLeft,
                clientY - rect.top - root.clientTop - video.offsetTop,
            ];
        };

        const apply = () => {
            const w = video.offsetWidth;
            const h = video.offsetHeight;
            size = { w, h };
            x = Math.min(0, Math.max(w - w * scale, x));
            y = Math.min(0, Math.max(h - h * scale, y));
            const zoomed = scale > 1;
            video.style.transform = zoomed ? `translate(${x}px, ${y}px) scale(${scale})` : '';
            root.classList.toggle('is-zoomed', zoomed);
        };

        const clampScale = (next) => {
            const clamped = Math.min(ZOOM_MAX, Math.max(1, next));
            return clamped < 1.02 ? 1 : clamped;
        };

        const zoomTo = (next, px, py) => {
            next = clampScale(next);
            x = px - (px - x) * (next / scale);
            y = py - (py - y) * (next / scale);
            scale = next;
            apply();
        };

        const reset = () => {
            if (scale === 1) return;
            scale = 1;
            x = 0;
            y = 0;
            apply();
        };
        tile.resetZoom = reset;

        new ResizeObserver(() => {
            if (scale === 1 || !size.w || !size.h) return;
            if (!canZoom()) {
                reset();
                return;
            }
            x *= video.offsetWidth / size.w;
            y *= video.offsetHeight / size.h;
            apply();
        }).observe(root);

        root.addEventListener('wheel', (event) => {
            if (onControl(event) || !canZoom()) return;
            const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
            const delta = event.deltaY * unit;
            if (scale === 1 && delta >= 0) return;
            event.preventDefault();
            zoomTo(scale * Math.exp(-delta * 0.0015), ...local(event.clientX, event.clientY));
        }, { passive: false });

        let drag = null;
        root.addEventListener('pointerdown', (event) => {
            if (event.pointerType !== 'mouse' || event.button !== 0 || scale === 1 || onControl(event)) return;
            drag = { id: event.pointerId, cx: event.clientX, cy: event.clientY, x, y };
            root.setPointerCapture(event.pointerId);
            root.classList.add('is-panning');
        });
        root.addEventListener('pointermove', (event) => {
            if (!drag || event.pointerId !== drag.id) return;
            x = drag.x + event.clientX - drag.cx;
            y = drag.y + event.clientY - drag.cy;
            apply();
        });
        const endDrag = (event) => {
            if (!drag || event.pointerId !== drag.id) return;
            drag = null;
            root.classList.remove('is-panning');
        };
        root.addEventListener('pointerup', endDrag);
        root.addEventListener('pointercancel', endDrag);

        root.addEventListener('click', (event) => {
            if (scale > 1 && !onControl(event)) event.stopImmediatePropagation();
        }, true);
        root.addEventListener('dblclick', (event) => {
            if (scale > 1 && !onControl(event)) reset();
        });

        let touch = null;
        let lastTap = null;
        const point = (t) => local(t.clientX, t.clientY);
        const pinchOf = (touches) => {
            const a = point(touches[0]);
            const b = point(touches[1]);
            return {
                dist: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
                mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
            };
        };

        root.addEventListener('touchstart', (event) => {
            if (onControl(event) || !canZoom()) return;
            const touches = event.touches;
            if (touches.length === 2) {
                event.preventDefault();
                touch = { mode: 'pinch', ...pinchOf(touches), from: { scale, x, y } };
            } else if (touches.length === 1 && scale > 1) {
                touch = { mode: 'pan', start: point(touches[0]), x, y, moved: false };
            }
        }, { passive: false });

        root.addEventListener('touchmove', (event) => {
            if (!touch) return;
            const touches = event.touches;
            if (touch.mode === 'pinch' && touches.length >= 2) {
                event.preventDefault();
                const now = pinchOf(touches);
                const from = touch.from;
                const cx = (touch.mid[0] - from.x) / from.scale;
                const cy = (touch.mid[1] - from.y) / from.scale;
                scale = clampScale(from.scale * (now.dist / touch.dist));
                x = now.mid[0] - cx * scale;
                y = now.mid[1] - cy * scale;
                apply();
            } else if (touch.mode === 'pan' && touches.length === 1) {
                event.preventDefault();
                const [px, py] = point(touches[0]);
                const dx = px - touch.start[0];
                const dy = py - touch.start[1];
                if (Math.hypot(dx, dy) > 8) touch.moved = true;
                x = touch.x + dx;
                y = touch.y + dy;
                apply();
            }
        }, { passive: false });

        root.addEventListener('touchend', (event) => {
            if (!touch) return;
            if (event.touches.length) {
                if (touch.mode === 'pinch' && event.touches.length === 1 && scale > 1) {
                    touch = { mode: 'pan', start: point(event.touches[0]), x, y, moved: true };
                }
                return;
            }
            if (touch.mode === 'pan' && !touch.moved) {
                const now = Date.now();
                const [px, py] = touch.start;
                if (lastTap && now - lastTap.at < 300 && Math.hypot(px - lastTap.p[0], py - lastTap.p[1]) < 30) {
                    event.preventDefault();
                    reset();
                    lastTap = null;
                } else {
                    lastTap = { at: now, p: [px, py] };
                }
            }
            touch = null;
        });
        root.addEventListener('touchcancel', () => {
            touch = null;
        });
    }

    let contextMenu = null;
    let contextSubmenu = null;

    const CONTEXT_TICK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" '
        + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8l3 3 6-6" /></svg>';
    const CONTEXT_CHEVRON = '<svg class="context-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
        + 'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>';

    function closeContextSubmenu() {
        cancelQualitySubmenuClose();
        if (!contextSubmenu) return;
        contextSubmenu.menu.remove();
        contextSubmenu.row.classList.remove('is-open');
        contextSubmenu.row.setAttribute('aria-expanded', 'false');
        contextSubmenu = null;
    }

    function closeContextMenu() {
        closeContextSubmenu();
        if (!contextMenu) return;
        contextMenu.remove();
        contextMenu = null;
    }

    function buildContextMenu(items) {
        const menu = document.createElement('div');
        menu.className = 'context-menu';
        menu.setAttribute('role', 'menu');
        for (const item of items) menu.append(contextRow(item));
        return menu;
    }

    function contextRow(item) {
        if (item.separator) {
            const line = document.createElement('div');
            line.className = 'context-menu-sep';
            line.setAttribute('role', 'separator');
            return line;
        }

        if (item.heading) {
            const heading = document.createElement('div');
            heading.className = 'context-menu-heading';
            heading.textContent = item.heading;
            return heading;
        }

        if (item.slider) {
            const { label, value, onInput } = item.slider;
            const row = document.createElement('label');
            row.className = 'context-menu-slider';
            const head = document.createElement('span');
            head.className = 'context-menu-slider-head';
            const name = document.createElement('span');
            name.textContent = label;
            const shown = document.createElement('span');
            head.append(name, shown);
            const input = document.createElement('input');
            input.type = 'range';
            input.min = '0';
            input.max = '100';
            input.value = String(Math.round(value * 100));
            input.setAttribute('aria-label', label);
            const show = () => {
                shown.textContent = input.value + '%';
            };
            show();
            input.addEventListener('input', () => {
                show();
                onInput(Number(input.value) / 100);
            });
            row.append(head, input);
            return row;
        }

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'context-menu-item' + (item.danger ? ' is-danger' : '');
        const text = document.createElement('span');
        text.textContent = item.label;
        button.append(text);
        if (item.icon) {
            button.insertAdjacentHTML('beforeend', '<svg class="context-icon" viewBox="0 0 24 24" fill="none" '
                + 'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" '
                + 'aria-hidden="true">' + item.icon + '</svg>');
        }

        button.addEventListener('pointerenter', () => {
            if (contextSubmenu && contextSubmenu.row !== button && button.parentElement !== contextSubmenu.menu) {
                closeContextSubmenu();
            }
        });

        if (item.submenu) {
            button.classList.add('has-submenu');
            button.setAttribute('role', 'menuitem');
            button.setAttribute('aria-haspopup', 'menu');
            button.setAttribute('aria-expanded', 'false');
            button.insertAdjacentHTML('beforeend', CONTEXT_CHEVRON);
            const open = () => openContextSubmenu(button, item.submenu());
            button.addEventListener('pointerenter', open);
            button.addEventListener('click', open);
            return button;
        }

        if (item.group) {
            button.setAttribute('role', 'menuitemradio');
            button.dataset.group = item.group;
            const mark = (row, on) => {
                row.classList.toggle('is-selected', on);
                row.setAttribute('aria-checked', String(on));
            };
            mark(button, !!item.selected);
            const dot = document.createElement('span');
            dot.className = 'share-radio';
            dot.setAttribute('aria-hidden', 'true');
            button.append(dot);
            button.addEventListener('click', () => {
                item.action();
                for (const row of button.parentElement.querySelectorAll('[data-group="' + item.group + '"]')) {
                    mark(row, row === button);
                }
            });
            return button;
        }

        if (item.checked) {
            button.setAttribute('role', 'menuitemcheckbox');
            const box = document.createElement('span');
            box.className = 'context-check';
            box.innerHTML = CONTEXT_TICK;
            button.append(box);
            const show = () => {
                const on = !!item.checked();
                box.classList.toggle('is-checked', on);
                button.setAttribute('aria-checked', String(on));
            };
            show();
            button.addEventListener('click', async () => {
                await item.action();
                show();
            });
            return button;
        }

        button.setAttribute('role', 'menuitem');
        button.addEventListener('click', () => {
            closeContextMenu();
            item.action();
        });
        return button;
    }

    function placeContextMenu(menu, left, top) {
        const { width, height } = menu.getBoundingClientRect();
        const edge = 8;
        menu.style.left = Math.max(edge, Math.min(left, innerWidth - width - edge)) + 'px';
        menu.style.top = Math.max(edge, Math.min(top, innerHeight - height - edge)) + 'px';
    }

    function openContextSubmenu(row, items, preferredSide = 'right') {
        if (contextSubmenu && contextSubmenu.row === row) return;
        closeContextSubmenu();
        const menu = buildContextMenu(items);
        menu.classList.add('is-submenu');
        document.body.append(menu);
        const parent = row.parentElement.getBoundingClientRect();
        const { width } = menu.getBoundingClientRect();
        let left;
        let isLeft = false;
        if (preferredSide === 'left') {
            const leftTarget = parent.left - width - 4;
            if (leftTarget >= 8) {
                left = leftTarget;
                isLeft = true;
            } else if (parent.right + 4 + width <= innerWidth - 8) {
                left = parent.right + 4;
            } else {
                left = Math.max(8, leftTarget);
                isLeft = true;
            }
        } else {
            const right = parent.right + 4;
            if (right + width <= innerWidth - 8) {
                left = right;
            } else {
                left = parent.left - width - 4;
                isLeft = true;
            }
        }
        if (isLeft) menu.classList.add('is-left');
        placeContextMenu(menu, left, row.getBoundingClientRect().top - 7);
        row.classList.add('is-open');
        row.setAttribute('aria-expanded', 'true');
        contextSubmenu = { row, menu };
    }

    function showContextMenu(event, items) {
        event.preventDefault();
        closeContextMenu();
        const menu = buildContextMenu(items);
        document.body.append(menu);

        let { clientX: left, clientY: top } = event;
        const fromKeyboard = !left && !top;
        if (fromKeyboard && event.currentTarget instanceof Element) {
            const anchor = event.currentTarget.getBoundingClientRect();
            left = anchor.left + 12;
            top = anchor.top + 12;
        }
        const { height } = menu.getBoundingClientRect();
        if (top + height > innerHeight - 8) top -= height;
        placeContextMenu(menu, left, top);

        contextMenu = menu;
        if (fromKeyboard) {
            const first = menu.querySelector('button, input');
            if (first) first.focus({ preventScroll: true });
        }
    }

    const inContextMenus = (target) => (contextMenu && contextMenu.contains(target))
        || (contextSubmenu && contextSubmenu.menu.contains(target))
        || (contextSubmenu && contextSubmenu.row.contains(target));

    document.addEventListener('pointerdown', (event) => {
        if ((contextMenu || contextSubmenu) && !inContextMenus(event.target)) closeContextMenu();
    }, true);
    document.addEventListener('keydown', (event) => {
        if (!contextMenu && !contextSubmenu) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            closeContextMenu();
            return;
        }
        const active = document.activeElement;
        if (event.key === 'ArrowRight' && active && active.classList.contains('has-submenu')) {
            event.preventDefault();
            active.click();
            const first = contextSubmenu && contextSubmenu.menu.querySelector('button, input');
            if (first) first.focus();
            return;
        }
        if (event.key === 'ArrowLeft' && contextSubmenu && contextSubmenu.menu.contains(active)) {
            event.preventDefault();
            const row = contextSubmenu.row;
            closeContextSubmenu();
            row.focus();
            return;
        }
        if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || (active && active.type === 'range')) return;
        event.preventDefault();
        const menu = (active && active.closest('.context-menu')) || contextMenu
            || contextSubmenu.menu;
        const stops = [...menu.querySelectorAll('button, input')];
        const at = stops.indexOf(active);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        stops[(at + step + stops.length) % stops.length].focus();
    });
    window.addEventListener('blur', closeContextMenu);
    window.addEventListener('resize', closeContextMenu);

    function toggleTileFullscreen(root) {
        if (document.fullscreenElement === root) document.exitFullscreen().catch(() => { });
        else if (root.requestFullscreen) root.requestFullscreen().catch(() => { });
    }

    function openPersonMenu(event, peerId) {
        const peer = state.signal && state.signal.roster.get(peerId);
        if (!peer) return;
        const items = [{ label: 'Perfil', action: () => openFullProfile(peerId) }];

        if (peerId !== state.signal.selfId) {
            const volume = getPeerVolume(peerId);
            items.push(
                { separator: true },
                { slider: { label: 'Volume da pessoa', value: volume.volume, onInput: (value) => setPeerVolume(peerId, value) } },
                { label: 'Silenciar', checked: () => volume.muted, action: () => setPeerVolume(peerId, undefined, !volume.muted) },
            );
            if (state.signal.self && state.signal.self.host) {
                items.push({ separator: true }, {
                    label: 'Remover ' + peer.name,
                    danger: true,
                    action: () => {
                        if (confirm('Remover ' + peer.name + ' da sala?')) state.signal.kick(peerId);
                    },
                });
            }
        }
        showContextMenu(event, items);
    }

    function shareQualityItems() {
        const now = qualityHalves(el.quality.value);
        const choices = (half, title) => [
            { heading: title },
            ...(half === 'res' ? resOptions : fpsOptions).map((option) => ({
                label: option.textContent.trim(),
                group: half,
                selected: now[half] === option.dataset[half],
                action: () => {
                    const halves = qualityHalves(el.quality.value);
                    halves[half] = option.dataset[half];
                    pickQuality(qualityKeyFor(halves.res, halves.fps));
                },
            })),
        ];
        return [...choices('res', 'Resolução'), { separator: true }, ...choices('fps', 'Taxa de quadros')];
    }

    const STOP_SHARE_PATHS = '<rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4M3 3l18 18" />';

    const CHANGE_SHARE_PATHS = '<rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" />'
        + '<path d="M8.5 9.5h7l-2.2-2.2M15.5 12.5h-7l2.2 2.2" />';

    async function togglePictureInPicture(key) {
        const tile = state.tiles.get(key);
        if (!tile) return;
        try {
            if (document.pictureInPictureElement === tile.video) {
                await document.exitPictureInPicture();
                return;
            }
            if (state.peerWatching.get(key) !== true) setTileWatching(key, true);
            if (tile.video.readyState < HTMLMediaElement.HAVE_METADATA) {
                await new Promise((resolve) => {
                    tile.video.addEventListener('loadedmetadata', resolve, { once: true });
                    setTimeout(resolve, 3000);
                });
            }
            await tile.video.requestPictureInPicture();
        } catch (err) {
            console.error(err);
            toast('Não foi possível abrir a janela de imagem sobre imagem.', 'bad');
        }
    }

    function openStreamMenu(event, key) {
        const tile = state.tiles.get(key);
        if (!tile) return;
        const isSelf = tile.root.classList.contains('self');
        const items = [];

        if (isSelf) {
            items.push({ label: 'Parar compartilhamento', danger: true, icon: STOP_SHARE_PATHS, action: stopSharing });
            if (canChangeShare()) {
                items.push({ label: 'Trocar transmissão', icon: CHANGE_SHARE_PATHS, action: startSharing });
            }
            items.push({ separator: true });
        } else {
            const watching = state.peerWatching.get(key) === true;
            items.push({ label: watching ? 'Parar de assistir' : 'Assistir à transmissão', action: () => setTileWatching(key, !watching) });
        }
        items.push({
            label: document.fullscreenElement === tile.root ? 'Sair da tela cheia' : 'Tela cheia',
            action: () => toggleTileFullscreen(tile.root),
        });

        if (isSelf) {
            items.push(
                { separator: true },
                { label: 'Qualidade da transmissão', submenu: shareQualityItems },
                {
                    label: el.systemAudioRow.querySelector('.dock-menu-label').textContent,
                    checked: () => el.systemAudio.checked,
                    action: () => {
                        el.systemAudio.checked = !el.systemAudio.checked;
                        return setShareAudio(el.systemAudio.checked);
                    },
                },
            );
        } else {
            const volume = getStreamVolume(tile.peerId);
            items.push(
                { separator: true },
                { slider: { label: 'Volume da transmissão', value: volume.volume, onInput: (value) => setStreamVolume(tile.peerId, value) } },
                { label: 'Silenciar transmissão', checked: () => volume.muted, action: () => setStreamVolume(tile.peerId, undefined, !volume.muted) },
            );

            if (document.pictureInPictureEnabled && !tile.video.disablePictureInPicture) {
                const popped = document.pictureInPictureElement === tile.video;
                items.push({ separator: true }, {
                    label: popped ? 'Sair da imagem sobre imagem' : 'Imagem sobre imagem',
                    icon: POP_OUT_PATHS,
                    action: () => togglePictureInPicture(key),
                });
            }
        }
        showContextMenu(event, items);
    }

    function tileFor(tileKey, name, peerId, kind) {
        let tile = state.tiles.get(tileKey);
        if (tile) {
            if (name) {
                if (tile.nameText) {
                    if (tile.nameText.textContent !== name) tile.nameText.textContent = name;
                } else if (tile.label && tile.label.textContent !== name) {
                    tile.label.textContent = name;
                }
            }
            return tile;
        }

        const actualPeerId = peerId || tileKey;
        const isSelf = actualPeerId === state.signal?.selfId;
        const actualKind = kind || 'screen';

        const slot = document.createElement('div');
        slot.className = 'slot';

        const root = document.createElement('figure');
        root.className = 'tile' + (actualKind === 'user' ? ' user-tile' : ' screen-tile') + (isSelf ? ' self' : '');
        root.dataset.peer = actualPeerId;
        root.dataset.tileKey = tileKey;
        root.dataset.kind = actualKind;

        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.poster = TRANSPARENT_POSTER;
        root.appendChild(video);

        const onVideoFrameEvent = () => {
            const isPortrait = video.videoWidth > 0 && video.videoHeight > video.videoWidth;
            root.classList.toggle('is-portrait', isPortrait);
            if (actualKind === 'screen') {
                syncTileLoading(state.tiles.get(tileKey));
            }
        };
        for (const evt of ['loadedmetadata', 'resize', 'playing', 'emptied']) {
            video.addEventListener(evt, onVideoFrameEvent);
        }

        let audio = null;
        if (actualKind === 'screen' && !isSelf) {
            audio = document.createElement('audio');
            audio.autoplay = true;
            audio.className = 'sr-only';
            const initialStreamVol = getStreamVolume(actualPeerId);
            setAudioVolume(audio, initialStreamVol.muted ? 0 : initialStreamVol.volume);
            applySinkId(audio);
            audio.muted = state.deafened || initialStreamVol.muted;
            root.appendChild(audio);
        }

        let avatarWrap = null;
        let avatar = null;
        let badge = null;
        let badgePrefixIcons = null;
        let badgeName = null;
        let badgeIcons = null;
        let pausedOverlay = null;
        let loadingOverlay = null;
        let pausedAvatar = null;
        let pausedName = null;
        let pausedStatus = null;
        let stopShareBtn = null;
        let focusBtn = null;
        let fullBtn = null;
        let volumeControl = null;
        let volumeBtn = null;
        let volumeSlider = null;
        let caption = null;
        let label = null;
        let nameText = null;

        if (actualKind === 'user') {
            avatarWrap = document.createElement('div');
            avatarWrap.className = 'tile-avatar-wrap';

            avatar = document.createElement('span');
            avatar.className = 'avatar tile-avatar';
            avatar.dataset.peer = actualPeerId;
            avatarWrap.appendChild(avatar);
            root.appendChild(avatarWrap);

            const peer = state.signal?.roster?.get(actualPeerId);
            const peerName = isSelf ? (LunaProfile.getName() || 'Você') : (peer ? peer.name : (name || 'Visitante'));
            const peerAvatar = isSelf ? LunaProfile.getAvatar() : (peer ? peer.avatar : null);
            LunaProfile.paint(avatar, peerName, peerAvatar);
            applyUserTileColor({ root }, peerName, peerAvatar);

            avatar.addEventListener('click', (event) => {
                event.stopPropagation();
                if (typeof openProfilePopup === 'function') {
                    openProfilePopup(actualPeerId, avatar);
                }
            });

            badge = document.createElement('div');
            badge.className = 'tile-user-badge';

            badgePrefixIcons = document.createElement('span');
            badgePrefixIcons.className = 'tile-user-prefix-icons';

            badgeName = document.createElement('span');
            badgeName.className = 'tile-user-name';
            badgeName.textContent = name || peerName;

            badgeIcons = document.createElement('span');
            badgeIcons.className = 'tile-user-icons';

            badge.append(badgePrefixIcons, badgeName, badgeIcons);
            root.appendChild(badge);

            label = badgeName;

            badge.addEventListener('click', (event) => {
                event.stopPropagation();
                if (typeof openProfilePopup === 'function') {
                    openProfilePopup(actualPeerId, badge);
                }
            });

            const isHost = isSelf ? !!state.signal?.self?.host : !!peer?.host;
            const isMuted = isSelf ? !state.micOn : peer?.mic === false;
            const isDeafened = isSelf ? !!state.deafened : !!peer?.deafened;
            updateTileUserBadge({ badgePrefixIcons, badgeName, badgeIcons }, name || peerName, isHost, isMuted, isDeafened);

            focusBtn = document.createElement('button');
            focusBtn.type = 'button';
            focusBtn.className = 'tile-btn tile-focus-btn';
            setFocusBtnState(focusBtn, tileKey === state.focused);
            focusBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                toggleFocus(tileKey);
            });
            root.appendChild(focusBtn);

            const resizeHandle = document.createElement('div');
            resizeHandle.className = 'tile-resize-handle';
            resizeHandle.title = 'Arraste ou use o gesto de pinça para redimensionar';
            resizeHandle.setAttribute('aria-label', 'Redimensionar câmera flutuante');
            resizeHandle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
            root.appendChild(resizeHandle);
        } else {
            if (!isSelf) {
                pausedOverlay = document.createElement('div');
                pausedOverlay.className = 'tile-paused-overlay';
                pausedOverlay.hidden = true;

                const pausedCard = document.createElement('div');
                pausedCard.className = 'tile-paused-card';

                pausedAvatar = document.createElement('span');
                pausedAvatar.className = 'avatar tile-paused-avatar';

                const pausedInfo = document.createElement('div');
                pausedInfo.className = 'tile-paused-info';

                pausedName = document.createElement('span');
                pausedName.className = 'tile-paused-name';
                pausedName.textContent = name;

                pausedStatus = document.createElement('span');
                pausedStatus.className = 'tile-paused-status';
                pausedStatus.textContent = 'Transmissão pausada';

                pausedInfo.append(pausedName, pausedStatus);

                const resumeBtn = document.createElement('button');
                resumeBtn.type = 'button';
                resumeBtn.className = 'tile-resume-btn';
                resumeBtn.innerHTML =
                    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
                    '<polygon points="5 3 19 12 5 21 5 3" /></svg>' +
                    '<span>Assistir à transmissão</span>';
                resumeBtn.addEventListener('click', (event) => {
                    event.stopPropagation();
                    setTileWatching(tileKey, true);
                });

                pausedCard.append(pausedAvatar, pausedInfo, resumeBtn);
                pausedOverlay.appendChild(pausedCard);
                root.appendChild(pausedOverlay);

                loadingOverlay = document.createElement('div');
                loadingOverlay.className = 'tile-loading';
                loadingOverlay.hidden = true;
                loadingOverlay.setAttribute('aria-label', 'Carregando transmissão');
                loadingOverlay.innerHTML = '<span class="tile-spinner"></span>';
                root.appendChild(loadingOverlay);

            }

            caption = document.createElement('figcaption');
            label = document.createElement('span');
            label.className = 'tile-name';

            nameText = document.createElement('span');
            nameText.className = 'tile-name-text';
            nameText.textContent = name;
            label.appendChild(nameText);

            const buttons = document.createElement('span');
            buttons.className = 'tile-actions';

            if (!isSelf) {
                volumeControl = document.createElement('div');
                volumeControl.className = 'tile-volume-control';

                volumeBtn = document.createElement('button');
                volumeBtn.type = 'button';
                volumeBtn.className = 'tile-btn tile-volume-btn';
                volumeBtn.title = 'Silenciar transmissão';

                const sliderWrap = document.createElement('div');
                sliderWrap.className = 'tile-volume-slider-wrap';

                volumeSlider = document.createElement('input');
                volumeSlider.type = 'range';
                volumeSlider.className = 'tile-volume-slider';
                volumeSlider.min = '0';
                volumeSlider.max = '100';
                volumeSlider.value = '100';
                volumeSlider.setAttribute('aria-label', 'Volume da transmissão');
                updateSliderFill(volumeSlider);

                sliderWrap.append(volumeSlider);
                volumeControl.append(sliderWrap, volumeBtn);

                volumeBtn.addEventListener('click', (event) => {
                    event.stopPropagation();
                    const data = getStreamVolume(actualPeerId);
                    if (data.muted) {
                        const restore = data.volume > 0 ? data.volume : 1.0;
                        setStreamVolume(actualPeerId, restore, false);
                    } else {
                        setStreamVolume(actualPeerId, data.volume, true);
                    }
                });

                volumeSlider.addEventListener('input', (event) => {
                    event.stopPropagation();
                    const val = parseFloat(volumeSlider.value) / 100;
                    setStreamVolume(actualPeerId, val, val === 0);
                });

                volumeSlider.addEventListener('click', (event) => event.stopPropagation());
                volumeSlider.addEventListener('pointerdown', (event) => event.stopPropagation());
                volumeControl.addEventListener('click', (event) => event.stopPropagation());

                buttons.appendChild(volumeControl);
            }

            const stopLabel = isSelf ? 'Parar compartilhamento de tela' : 'Parar de assistir';
            stopShareBtn = document.createElement('button');
            stopShareBtn.type = 'button';
            stopShareBtn.className = 'tile-btn tile-stop-share-btn';
            stopShareBtn.title = stopLabel;
            stopShareBtn.setAttribute('aria-label', stopLabel);
            stopShareBtn.innerHTML = STOP_SHARE_ICON;
            stopShareBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                if (isSelf) stopSharing();
                else setTileWatching(tileKey, false);
            });
            buttons.appendChild(stopShareBtn);

            focusBtn = document.createElement('button');
            focusBtn.type = 'button';
            focusBtn.className = 'tile-btn tile-focus-btn';
            setFocusBtnState(focusBtn, tileKey === state.focused);
            focusBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                toggleFocus(tileKey);
            });
            buttons.appendChild(focusBtn);

            fullBtn = document.createElement('button');
            fullBtn.className = 'tile-btn tile-full-btn';
            fullBtn.title = 'Tela cheia';
            fullBtn.innerHTML = FULLSCREEN_ICON;
            fullBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                toggleTileFullscreen(root);
            });

            buttons.appendChild(fullBtn);
            caption.append(label, buttons);
            root.appendChild(caption);
        }

        root.addEventListener('click', (event) => {
            if (event.target.closest('button, input, .tile-user-badge, .avatar, .tile-actions, .tile-resize-handle')) {
                return;
            }
            if (slot.dataset.dragged) return;

            const isScreen = actualKind === 'screen' && !isSelf;
            const isWatching = state.peerWatching.get(tileKey) === true;
            const isCamera = actualKind === 'user' && root.classList.contains('has-camera');

            if (isScreen && !isWatching) {
                setTileWatching(tileKey, true);
                if (state.tiles.size > 1 && state.focused !== tileKey) toggleFocus(tileKey);
                return;
            }

            const focuses = state.tiles.size > 1 && (!compact.matches || isCamera || actualKind === 'screen' || state.focused === tileKey);

            if (focuses) toggleFocus(tileKey);
        });

        root.addEventListener('contextmenu', (event) => {
            if (actualKind === 'screen') openStreamMenu(event, tileKey);
            else openPersonMenu(event, actualPeerId);
        });

        let isMoving = false;
        let isResizing = false;
        let isPinching = false;
        let hasMoved = false;

        let startX = 0;
        let startY = 0;
        let initLeft = 0;
        let initTop = 0;
        let initWidth = 0;
        let initHeight = 0;
        let initPinchDist = 0;
        let pinchCenterRelX = 0.5;
        let pinchCenterRelY = 0.5;
        let lastTapTime = 0;

        function getTouchDist(t1, t2) {
            return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        }

        slot.addEventListener('touchstart', (e) => {
            if (!slot.classList.contains('is-floating')) return;

            const rect = slot.getBoundingClientRect();
            initLeft = rect.left;
            initTop = rect.top;
            initWidth = rect.width;
            initHeight = rect.height;

            if (e.touches.length === 2) {
                isPinching = true;
                isMoving = false;
                isResizing = false;
                hasMoved = false;
                initPinchDist = getTouchDist(e.touches[0], e.touches[1]);
                const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
                const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
                pinchCenterRelX = Math.max(0.1, Math.min(0.9, (midX - rect.left) / rect.width));
                pinchCenterRelY = Math.max(0.1, Math.min(0.9, (midY - rect.top) / rect.height));
                slot.classList.add('has-custom-pos', 'is-dragging');
                return;
            }

            if (e.touches.length !== 1) return;
            const touch = e.touches[0];
            startX = touch.clientX;
            startY = touch.clientY;
            hasMoved = false;

            if (e.target.closest('.tile-resize-handle')) {
                isResizing = true;
                isMoving = false;
            } else {
                isMoving = true;
                isResizing = false;
            }
            slot.classList.add('has-custom-pos');
        }, { passive: true });

        slot.addEventListener('touchmove', (e) => {
            if (!slot.classList.contains('is-floating')) return;

            if (isPinching && e.touches.length === 2) {
                e.preventDefault();
                hasMoved = true;
                const dist = getTouchDist(e.touches[0], e.touches[1]);
                const scale = dist / Math.max(10, initPinchDist);
                const minW = 85;
                const maxW = Math.min(320, window.innerWidth - 24);
                const newW = Math.max(minW, Math.min(maxW, initWidth * scale));
                const newH = newW * 9 / 16;

                const curMidX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
                const curMidY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
                let newL = curMidX - (newW * pinchCenterRelX);
                let newT = curMidY - (newH * pinchCenterRelY);

                newL = Math.max(8, Math.min(window.innerWidth - newW - 8, newL));
                newT = Math.max(50, Math.min(window.innerHeight - newH - 8, newT));

                slot.style.width = newW + 'px';
                slot.style.height = newH + 'px';
                slot.style.left = newL + 'px';
                slot.style.top = newT + 'px';
                return;
            }

            if (e.touches.length !== 1) return;
            const touch = e.touches[0];
            const dx = touch.clientX - startX;
            const dy = touch.clientY - startY;

            if (!hasMoved && Math.hypot(dx, dy) > 5) {
                hasMoved = true;
                slot.classList.add('is-dragging');
            }

            if (!hasMoved) return;
            e.preventDefault();

            if (isResizing) {
                const minW = 85;
                const maxW = Math.min(320, window.innerWidth - 24);
                const newW = Math.max(minW, Math.min(maxW, initWidth - dx));
                const newH = newW * 9 / 16;
                const initRight = initLeft + initWidth;
                const initBottom = initTop + initHeight;
                let newL = initRight - newW;
                let newT = initBottom - newH;

                newL = Math.max(8, Math.min(window.innerWidth - newW - 8, newL));
                newT = Math.max(50, Math.min(window.innerHeight - newH - 8, newT));

                slot.style.width = newW + 'px';
                slot.style.height = newH + 'px';
                slot.style.left = newL + 'px';
                slot.style.top = newT + 'px';
                return;
            }

            if (isMoving) {
                const slotW = slot.offsetWidth;
                const slotH = slot.offsetHeight;
                let newL = initLeft + dx;
                let newT = initTop + dy;

                newL = Math.max(8, Math.min(window.innerWidth - slotW - 8, newL));
                newT = Math.max(50, Math.min(window.innerHeight - slotH - 8, newT));

                slot.style.left = newL + 'px';
                slot.style.top = newT + 'px';
            }
        }, { passive: false });

        slot.addEventListener('touchend', () => {
            if (!slot.classList.contains('is-floating')) return;

            slot.classList.remove('is-dragging');
            isMoving = false;
            isResizing = false;
            isPinching = false;

            if (hasMoved) {
                slot.dataset.dragged = 'true';
                setTimeout(() => { delete slot.dataset.dragged; }, 200);
            } else {
                const now = Date.now();
                if (now - lastTapTime < 320) {
                    lastTapTime = 0;
                    slot.dataset.dragged = 'true';
                    setTimeout(() => { delete slot.dataset.dragged; }, 200);
                    const curW = slot.offsetWidth;
                    const isCompact = curW < 150;
                    const targetW = isCompact ? Math.min(220, window.innerWidth - 32) : 110;
                    const targetH = targetW * 9 / 16;
                    const rect = slot.getBoundingClientRect();
                    let targetL = rect.left;
                    let targetT = rect.top;
                    targetL = Math.max(8, Math.min(window.innerWidth - targetW - 8, targetL));
                    targetT = Math.max(50, Math.min(window.innerHeight - targetH - 8, targetT));

                    slot.style.transition = 'width 0.22s ease, height 0.22s ease, left 0.22s ease, top 0.22s ease';
                    slot.style.width = targetW + 'px';
                    slot.style.height = targetH + 'px';
                    slot.style.left = targetL + 'px';
                    slot.style.top = targetT + 'px';
                    setTimeout(() => { slot.style.transition = ''; }, 240);
                } else {
                    lastTapTime = now;
                }
            }
        });

        slot.addEventListener('touchcancel', () => {
            slot.classList.remove('is-dragging');
            isMoving = false;
            isResizing = false;
            isPinching = false;
            hasMoved = false;
        });

        slot.addEventListener('mousedown', (e) => {
            if (!slot.classList.contains('is-floating')) return;
            if (e.button !== 0) return;

            const rect = slot.getBoundingClientRect();
            initLeft = rect.left;
            initTop = rect.top;
            initWidth = rect.width;
            initHeight = rect.height;
            startX = e.clientX;
            startY = e.clientY;
            hasMoved = false;

            if (e.target.closest('.tile-resize-handle')) {
                isResizing = true;
                isMoving = false;
            } else {
                isMoving = true;
                isResizing = false;
            }
            slot.classList.add('has-custom-pos');

            const onMouseMove = (ev) => {
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                if (!hasMoved && Math.hypot(dx, dy) > 4) {
                    hasMoved = true;
                    slot.classList.add('is-dragging');
                }
                if (!hasMoved) return;
                ev.preventDefault();

                if (isResizing) {
                    const minW = 85;
                    const maxW = Math.min(320, window.innerWidth - 24);
                    const newW = Math.max(minW, Math.min(maxW, initWidth - dx));
                    const newH = newW * 9 / 16;
                    let newL = (initLeft + initWidth) - newW;
                    let newT = (initTop + initHeight) - newH;
                    newL = Math.max(8, Math.min(window.innerWidth - newW - 8, newL));
                    newT = Math.max(50, Math.min(window.innerHeight - newH - 8, newT));
                    slot.style.width = newW + 'px';
                    slot.style.height = newH + 'px';
                    slot.style.left = newL + 'px';
                    slot.style.top = newT + 'px';
                } else if (isMoving) {
                    const slotW = slot.offsetWidth;
                    const slotH = slot.offsetHeight;
                    let newL = Math.max(8, Math.min(window.innerWidth - slotW - 8, initLeft + dx));
                    let newT = Math.max(50, Math.min(window.innerHeight - slotH - 8, initTop + dy));
                    slot.style.left = newL + 'px';
                    slot.style.top = newT + 'px';
                }
            };

            const onMouseUp = () => {
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', onMouseUp);
                slot.classList.remove('is-dragging');
                isMoving = false;
                isResizing = false;
                if (hasMoved) {
                    slot.dataset.dragged = 'true';
                    setTimeout(() => { delete slot.dataset.dragged; }, 200);
                }
            };

            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);
        });

        slot.appendChild(root);
        el.grid.appendChild(slot);

        tile = {
            tileKey,
            peerId: actualPeerId,
            kind: actualKind,
            slot,
            root,
            video,
            audio,
            screenTrack: null,
            screenAudioTrack: null,
            avatarWrap,
            avatar,
            badge,
            badgePrefixIcons,
            badgeName,
            badgeIcons,
            caption,
            label,
            nameText,
            viewersBadge: null,
            viewersPopover: null,
            pausedOverlay,
            loadingOverlay,
            pausedAvatar,
            pausedName,
            pausedStatus,
            stopShareBtn,
            focusBtn,
            fullBtn,
            volumeControl,
            volumeBtn,
            volumeSlider,
            updateVolumeUI: () => {
                if (!volumeBtn || !volumeSlider) return;
                const data = getStreamVolume(actualPeerId);
                const displayVol = data.muted ? 0 : Math.round(data.volume * 100);
                volumeSlider.value = String(displayVol);
                updateSliderFill(volumeSlider);

                if (data.muted || data.volume === 0) {
                    volumeBtn.innerHTML = VOLUME_MUTED_ICON;
                    volumeBtn.title = 'Ativar áudio da transmissão';
                } else if (data.volume <= 0.5) {
                    volumeBtn.innerHTML = VOLUME_LOW_ICON;
                    volumeBtn.title = 'Silenciar transmissão';
                } else {
                    volumeBtn.innerHTML = VOLUME_HIGH_ICON;
                    volumeBtn.title = 'Silenciar transmissão';
                }
            }
        };

        if (tile.updateVolumeUI) tile.updateVolumeUI();

        state.tiles.set(tileKey, tile);
        if (actualKind === 'screen') {
            makeZoomable(tile);
            if (!isSelf) {
                const initialWatching = state.peerWatching.get(tileKey) === true;
                tile.qualityNegotiator = new window.LunaQuality.QualityNegotiator(
                    video,
                    (screenQuality) => state.signal?.send(actualPeerId, { screenQuality }),
                    initialWatching,
                );
                tile.receiverWatch = new window.LunaQuality.ReceiverWatch(
                    video,
                    (track) => state.mesh?.receiverStats(actualPeerId, track),
                    (receiverQuality) => state.signal?.send(actualPeerId, { receiverQuality }),
                );
                setTileWatching(tileKey, initialWatching);
            } else {
                updateStreamViewersUI();
            }
        }
        updateEmptyState();
        return tile;
    }

    function updateSelfTiles() {
        if (!state.signal) return;
        const selfId = state.signal.selfId;
        const selfName = state.signal.self?.name || LunaProfile.getName() || 'Visitante';
        const selfLabel = `${selfName} (você)`;
        const isHost = !!state.signal.self?.host;
        const isMuted = !state.micOn;
        const isDeafened = !!state.deafened;

        const userKey = tileKey(selfId, 'user');
        const userTile = tileFor(userKey, selfLabel, selfId, 'user');
        userTile.root.classList.add('self', 'user-tile');
        const hasCamera = !!(state.cameraOn && state.cameraTrack && state.cameraTrack.readyState === 'live');
        userTile.root.classList.toggle('has-camera', hasCamera);
        const isSpeaking = state.speakingPeers.has(selfId);
        userTile.root.classList.toggle('is-speaking', isSpeaking);
        if (userTile.avatar) {
            LunaProfile.paint(userTile.avatar, selfName, LunaProfile.getAvatar());
        }
        applyUserTileColor(userTile, selfName, LunaProfile.getAvatar());
        updateTileUserBadge(userTile, selfLabel, isHost, isMuted, isDeafened);

        if (hasCamera) {
            if (!userTile.video.srcObject || userTile.video.srcObject.getVideoTracks()[0] !== state.cameraTrack) {
                userTile.video.srcObject = new MediaStream([state.cameraTrack]);
                userTile.video.play().catch(() => { });
            }
        } else {
            userTile.root.classList.remove('is-portrait');
            if (userTile.video.srcObject) {
                userTile.video.srcObject = null;
            }
        }
        if (state.focused) syncFocusLayout();

        const screenKey = tileKey(selfId, 'screen');
        if (state.sharing && state.videoTrack && state.videoTrack.readyState === 'live') {
            const screenLabel = `Tela de ${selfName} (você)`;
            const tile = tileFor(screenKey, screenLabel, selfId, 'screen');
            tile.root.classList.add('self', 'screen-tile');
            if (tile.nameText) {
                tile.nameText.textContent = screenLabel;
            } else if (tile.label) {
                tile.label.textContent = screenLabel;
            }
            attachSelfViewersUI(tile);
            updateStreamViewersUI();
            if (!tile.video.srcObject || tile.video.srcObject.getVideoTracks()[0] !== state.videoTrack) {
                tile.video.srcObject = new MediaStream([state.videoTrack]);
                tile.video.play().catch(() => { });
            }
        } else {
            removeTile(screenKey);
        }

        removeTile(tileKey(selfId, 'camera'));
        if (state.tiles.has(selfId)) removeTile(selfId);

        updateEmptyState();
    }

    const SHARE_STOP_SAMPLE_MS = 1200;
    const SHARE_STALE_FLAG_RECHECK_MS = 5000;
    const shareStopChecks = new Set();

    async function confirmShareStopped(id, track) {
        if (shareStopChecks.has(id) || !state.mesh) return;
        shareStopChecks.add(id);
        try {
            const before = await state.mesh.framesReceived(id, track);
            await new Promise((resolve) => setTimeout(resolve, SHARE_STOP_SAMPLE_MS));
            const after = state.mesh ? await state.mesh.framesReceived(id, track) : null;
            const peer = state.signal && state.signal.roster.get(id);
            if (!peer || peer.sharing) return;
            if (before !== null && after !== null && after > before) {
                setTimeout(() => {
                    if (!tornDown && !leaving) refreshPeerTiles(id);
                }, SHARE_STALE_FLAG_RECHECK_MS);
                return;
            }
            removeTile(tileKey(id, 'screen'));
        } finally {
            shareStopChecks.delete(id);
        }
    }

    function guessPeerVideoTracks(id, peer) {
        const trackSet = getOrCreateTrackSet(state.remoteVideoTracks, id);
        const stream = state.remote.get(id);
        if (stream) {
            for (const t of stream.getVideoTracks()) {
                trackSet.add(t);
            }
        }
        if (state.mesh) {
            for (const t of state.mesh.videoTracksFor(id)) trackSet.add(t);
        }

        const liveTracks = [];
        if (trackSet) {
            for (const t of trackSet) {
                if (t.readyState !== 'live') trackSet.delete(t);
                else if (!t.muted) liveTracks.push(t);
            }
        }

        const wantsSharing = !!peer.sharing;
        const wantsCamera = !!peer.camera;

        let screenTrack = null;
        let cameraTrack = null;

        if (liveTracks.length === 1) {
            const track = liveTracks[0];
            if (wantsCamera && !wantsSharing) {
                cameraTrack = track;
            } else if (wantsSharing && !wantsCamera) {
                screenTrack = track;
            } else if (peer.cameraTrackId === track.id) {
                cameraTrack = track;
            } else if (peer.screenTrackId === track.id) {
                screenTrack = track;
            } else if (wantsCamera) {
                cameraTrack = track;
            } else {
                screenTrack = track;
            }
        } else if (liveTracks.length >= 2) {
            for (const track of liveTracks) {
                if (peer.cameraTrackId && track.id === peer.cameraTrackId) {
                    cameraTrack = track;
                } else if (peer.screenTrackId && track.id === peer.screenTrackId) {
                    screenTrack = track;
                }
            }
            if (!cameraTrack && !screenTrack) {
                screenTrack = liveTracks[0];
                cameraTrack = liveTracks[1];
            } else if (!cameraTrack && screenTrack) {
                cameraTrack = liveTracks.find((t) => t !== screenTrack) || null;
            } else if (!screenTrack && cameraTrack) {
                screenTrack = liveTracks.find((t) => t !== cameraTrack) || null;
            }
        }

        return { screenTrack, cameraTrack };
    }

    function refreshPeerTiles(id) {
        if (!state.signal || id === state.signal.selfId) return;
        const peer = state.signal.roster.get(id);
        if (!peer) {
            for (const kind of TILE_KINDS) removeTile(tileKey(id, kind));
            removeTile(id);
            updateEmptyState();
            return;
        }
        const peerName = peer.name || 'Visitante';
        const isHost = !!peer.host;
        const isMuted = peer.mic === false;
        const isDeafened = !!peer.deafened;

        const userKey = tileKey(id, 'user');
        const userTile = tileFor(userKey, peerName, id, 'user');
        userTile.root.classList.add('user-tile');
        userTile.root.classList.remove('self');
        const isSpeaking = state.speakingPeers.has(id);
        userTile.root.classList.toggle('is-speaking', isSpeaking);
        if (userTile.avatar) {
            LunaProfile.paint(userTile.avatar, peerName, peer.avatar);
        }
        applyUserTileColor(userTile, peerName, peer.avatar);
        updateTileUserBadge(userTile, peerName, isHost, isMuted, isDeafened);

        const wantsSharing = !!peer.sharing;
        const wantsCamera = !!peer.camera;

        const byRole = state.mesh ? state.mesh.tracksByRole(id) : null;
        const { screenTrack, cameraTrack } = byRole
            ? { screenTrack: byRole.screen, cameraTrack: byRole.camera }
            : guessPeerVideoTracks(id, peer);

        if (cameraTrack && wantsCamera) {
            userTile.root.classList.add('has-camera');
            if (!userTile.video.srcObject || userTile.video.srcObject.getVideoTracks()[0] !== cameraTrack) {
                userTile.video.srcObject = new MediaStream([cameraTrack]);
                userTile.video.play().catch(() => { });
            }
        } else {
            userTile.root.classList.remove('has-camera', 'is-portrait');
            if (userTile.video.srcObject) {
                userTile.video.srcObject = null;
            }
        }
        if (state.focused) syncFocusLayout();

        const screenTileKey = tileKey(id, 'screen');
        if (wantsSharing) {
            const screenTitle = `Tela de ${peerName}`;
            const screenTile = tileFor(screenTileKey, screenTitle, id, 'screen');
            if (screenTile.nameText) {
                screenTile.nameText.textContent = screenTitle;
            } else if (screenTile.label) {
                screenTile.label.textContent = screenTitle;
            }
            screenTile.root.classList.remove('is-camera', 'user-tile');
            screenTile.root.classList.add('screen-tile');
            if (screenTrack) screenTile.screenTrack = screenTrack;
            const { screenAudioTrack } = resolvePeerAudioTracks(id);
            screenTile.screenAudioTrack = screenAudioTrack;
            if (screenTile.updateVolumeUI) screenTile.updateVolumeUI();
            const isWatching = state.peerWatching.get(screenTileKey) === true;
            setTileWatching(screenTileKey, isWatching);
        } else if (screenTrack && state.tiles.has(screenTileKey)) {
            confirmShareStopped(id, screenTrack);
        } else {
            removeTile(screenTileKey);
        }

        removeTile(tileKey(id, 'camera'));
        if (state.tiles.has(id)) removeTile(id);

        updateEmptyState();
    }

    function syncFocusLayout() {
        let floatingIndex = 0;
        for (const [key, tile] of state.tiles) {
            const isFoc = key === state.focused;
            tile.slot.classList.toggle('focused', isFoc);
            setFocusBtnState(tile.focusBtn, isFoc);
            if (!isFoc && tile.resetZoom) tile.resetZoom();

            const hasCam = tile.kind === 'user' && tile.root.classList.contains('has-camera');
            const isFloating = !!state.focused && !isFoc && hasCam;
            tile.slot.classList.toggle('is-floating', isFloating);
            if (isFloating) {
                tile.slot.style.setProperty('--floating-index', String(floatingIndex));
                floatingIndex++;
            } else {
                tile.slot.style.removeProperty('--floating-index');
                tile.slot.classList.remove('has-custom-pos', 'is-dragging');
                tile.slot.style.position = '';
                tile.slot.style.width = '';
                tile.slot.style.height = '';
                tile.slot.style.left = '';
                tile.slot.style.top = '';
                tile.slot.style.right = '';
                tile.slot.style.bottom = '';
                tile.slot.style.zIndex = '';
                tile.slot.style.transition = '';
            }
        }
    }

    function clearFocus() {
        if (!state.focused) return;
        state.focused = null;
        el.grid.classList.remove('has-focus');
        syncFocusLayout();
    }

    function removeTile(tileKey) {
        const tile = state.tiles.get(tileKey);
        if (!tile) return;
        tile.qualityNegotiator?.close();
        tile.receiverWatch?.close();
        if (tile.audio) {
            tile.audio.pause();
            tile.audio.srcObject = null;
            tile.audio.remove();
        }
        clearTimeout(tile.stallTimer);
        tile.video.srcObject = null;
        tile.slot.remove();
        state.tiles.delete(tileKey);
        if (state.focused === tileKey) clearFocus();
        else if (state.focused) syncFocusLayout();
        updateEmptyState();
    }

    function toggleFocus(tileKey) {
        if (state.tiles.size <= 1) {
            clearFocus();
            return;
        }
        const wasFocused = state.focused === tileKey;
        if (wasFocused) {
            clearFocus();
            return;
        }
        state.focused = tileKey;
        el.grid.classList.add('has-focus');
        syncFocusLayout();
    }

    function updateEmptyState() {
        el.empty.hidden = state.tiles.size > 0;
        el.grid.dataset.count = String(Math.min(state.tiles.size, 16));
        describePhoneGrid();
        if (state.tiles.size <= 1 && state.focused) {
            clearFocus();
        }
    }

    function describePhoneGrid() {
        let shares = 0;
        let last = null;
        for (const tile of state.tiles.values()) {
            if (tile.kind === 'screen') shares += 1;
        }
        const columns = shares === 0 ? 1 : 2;
        const inRows = shares >= 3 ? state.tiles.size : state.tiles.size - shares;
        for (const tile of state.tiles.values()) {
            if (shares >= 3 || tile.kind !== 'screen') last = tile;
        }
        const odd = columns > 1 && inRows % columns === 1;
        for (const tile of state.tiles.values()) {
            tile.slot.classList.toggle('takes-the-row', odd && tile === last);
        }
        el.grid.dataset.shares = String(Math.min(shares, 3));
        el.grid.style.setProperty('--tile-cols', String(columns));
        el.grid.style.setProperty('--tile-rows', String(Math.max(1, Math.ceil(inRows / columns))));
    }

    const vad = {
        analysers: new Map(),
        lastSpoke: new Map(),
        timer: null,

        attach(id, stream) {
            this.detach(id);
            if (!stream || !state.mixer || !state.mixer.ctx) return;
            try {
                const ctx = state.mixer.ctx;
                const tracks = stream.getAudioTracks();
                if (tracks.length === 0) return;
                const source = ctx.createMediaStreamSource(stream);
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 256;
                analyser.smoothingTimeConstant = 0.2;
                source.connect(analyser);

                const silentGain = ctx.createGain();
                silentGain.gain.value = 0;
                analyser.connect(silentGain);
                silentGain.connect(ctx.destination);

                const data = new Uint8Array(analyser.frequencyBinCount);
                this.analysers.set(id, { source, analyser, data, silentGain });
                this.start();
            } catch (err) {
                console.warn('VAD attach failed for ' + id, err);
            }
        },

        detach(id) {
            const entry = this.analysers.get(id);
            if (entry) {
                try {
                    entry.source.disconnect();
                    entry.analyser.disconnect();
                    entry.silentGain.disconnect();
                } catch (_) { }
                this.analysers.delete(id);
            }
            this.lastSpoke.delete(id);
            const actualId = id === 'self' ? state.signal?.selfId : id;
            if (actualId) setSpeaking(actualId, false);
            if (this.analysers.size === 0) this.stop();
        },

        stop() {
            if (!this.timer) return;
            clearInterval(this.timer);
            this.timer = null;
        },

        start() {
            if (this.timer) return;
            if (document.hidden) return;
            this.timer = setInterval(() => this.poll(), 100);
        },

        poll() {
            const now = Date.now();
            for (const [id, entry] of this.analysers) {
                const actualId = id === 'self' ? state.signal?.selfId : id;
                if (!actualId) continue;

                if (id === 'self') {
                    if (!state.micOn) {
                        setSpeaking(actualId, false);
                        continue;
                    }
                } else {
                    const peer = state.signal?.roster.get(actualId);
                    if (!peer || !peer.mic) {
                        setSpeaking(actualId, false);
                        continue;
                    }
                }

                entry.analyser.getByteFrequencyData(entry.data);
                let sum = 0;
                let count = 0;
                const maxBin = Math.min(entry.data.length, 64);
                for (let i = 1; i < maxBin; i++) {
                    sum += entry.data[i];
                    count++;
                }
                const avg = sum / (count || 1);
                if (avg > 14) {
                    this.lastSpoke.set(id, now);
                }

                const speaking = (now - (this.lastSpoke.get(id) || 0)) < 350;
                setSpeaking(actualId, speaking);
            }
        },

        destroy() {
            this.stop();
            for (const id of Array.from(this.analysers.keys())) {
                this.detach(id);
            }
        }
    };

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) vad.stop();
        else if (vad.analysers.size) vad.start();
    });

    function setSpeaking(peerId, speaking) {
        if (!peerId) return;
        const wasSpeaking = state.speakingPeers.has(peerId);
        if (wasSpeaking === speaking) return;
        if (speaking) {
            state.speakingPeers.add(peerId);
        } else {
            state.speakingPeers.delete(peerId);
        }
        const avatar = state.peopleAvatars.get(peerId);
        if (avatar) {
            avatar.classList.toggle('is-speaking', speaking);
            if (avatar.parentElement) {
                avatar.parentElement.classList.toggle('is-speaking', speaking);
            }
        }
        if (activePopupPeerId === peerId && el.profilePopupAvatar) {
            el.profilePopupAvatar.classList.toggle('is-speaking', speaking);
        }
        const userTile = state.tiles.get(tileKey(peerId, 'user'));
        if (userTile) {
            userTile.root.classList.toggle('is-speaking', speaking);
        }
    }

    function resolvePeerAudioTracks(id) {
        const byRole = state.mesh ? state.mesh.tracksByRole(id) : null;
        if (byRole) {
            if (byRole.voice) state.peerVoiceTracks.set(id, byRole.voice);
            else state.peerVoiceTracks.delete(id);
            return { voiceTrack: byRole.voice, screenAudioTrack: byRole['screen-audio'] };
        }

        const trackSet = getOrCreateTrackSet(state.remoteAudioTracks, id);
        const stream = state.remote.get(id);
        if (stream) {
            for (const t of stream.getAudioTracks()) {
                trackSet.add(t);
            }
        }

        const liveTracks = [];
        if (trackSet) {
            for (const t of trackSet) {
                if (t.readyState !== 'live') trackSet.delete(t);
                else liveTracks.push(t);
            }
        }

        const peer = state.signal?.roster.get(id);
        const isSharing = !!peer?.sharing;
        let screenAudioTrack = null;
        let voiceTrack = null;

        if (liveTracks.length === 0) {
            state.peerVoiceTracks.delete(id);
            return { voiceTrack: null, screenAudioTrack: null };
        }

        if (!isSharing) {
            voiceTrack = liveTracks[0];
            screenAudioTrack = null;
        } else if (liveTracks.length === 1) {
            const track = liveTracks[0];
            if (peer?.screenAudioTrackId && track.id === peer.screenAudioTrackId) {
                screenAudioTrack = track;
            } else if (state.peerVoiceTracks.get(id) === track) {
                voiceTrack = track;
            } else {
                voiceTrack = track;
            }
        } else {
            if (peer?.screenAudioTrackId) {
                screenAudioTrack = liveTracks.find((t) => t.id === peer.screenAudioTrackId) || null;
            }
            const knownVoice = state.peerVoiceTracks.get(id);
            if (knownVoice && liveTracks.includes(knownVoice) && knownVoice !== screenAudioTrack) {
                voiceTrack = knownVoice;
            } else {
                voiceTrack = liveTracks.find((t) => t !== screenAudioTrack) || null;
            }
            if (!screenAudioTrack && voiceTrack) {
                screenAudioTrack = liveTracks.find((t) => t !== voiceTrack) || null;
            }
        }

        if (voiceTrack) {
            state.peerVoiceTracks.set(id, voiceTrack);
        } else {
            state.peerVoiceTracks.delete(id);
        }

        return { voiceTrack, screenAudioTrack };
    }

    function attachAudio(id, voiceTrack) {
        let audio = state.audios.get(id);
        if (!audio) {
            audio = document.createElement('audio');
            audio.autoplay = true;
            audio.className = 'sr-only';
            applySinkId(audio);
            document.body.appendChild(audio);
            state.audios.set(id, audio);
        }
        const vol = getPeerVolume(id);
        setAudioVolume(audio, vol.muted ? 0 : vol.volume);
        audio.muted = state.deafened || vol.muted;
        if (voiceTrack && voiceTrack.readyState === 'live') {
            if (!audio.srcObject || audio.srcObject.getAudioTracks()[0] !== voiceTrack) {
                audio.srcObject = new MediaStream([voiceTrack]);
            }
            playAudio(audio);
            vad.attach(id, audio.srcObject);
        } else {
            audio.pause();
            audio.srcObject = null;
            vad.detach(id);
        }
    }

    function refreshPeerAudio(id) {
        if (!state.signal || id === state.signal.selfId) return;
        const { voiceTrack, screenAudioTrack } = resolvePeerAudioTracks(id);
        attachAudio(id, voiceTrack);

        const screenTile = state.tiles.get(tileKey(id, 'screen'));
        if (screenTile) {
            screenTile.screenAudioTrack = screenAudioTrack;
            const isWatching = state.peerWatching.get(tileKey(id, 'screen')) === true;
            syncTileStreamAudio(screenTile, isWatching);
        }
    }

    el.enableAudio.addEventListener('click', resumeAllAudio);

    function dropPeerMedia(id) {
        lastStallRecovery.delete(id);
        for (const kind of TILE_KINDS) removeTile(tileKey(id, kind));
        removeTile(id);
        state.remoteVideoTracks.delete(id);
        state.remoteAudioTracks.delete(id);
        state.peerVoiceTracks.delete(id);
        state.remote.delete(id);
        const audio = state.audios.get(id);
        if (audio) {
            audio.srcObject = null;
            audio.remove();
            state.audios.delete(id);
        }
        vad.detach(id);
        state.peerVolumes.delete(id);
        state.streamVolumes.delete(id);
        for (const kind of TILE_KINDS) state.peerWatching.delete(tileKey(id, kind));
        state.peerWatching.delete(id);
    }

    function renderPeople() {
        if (!state.signal) return;
        updateSelfTiles();
        const roster = Array.from(state.signal.roster.values());
        const seen = new Set();

        roster.forEach((peer, index) => {
            seen.add(peer.id);
            if (peer.id !== state.signal.selfId) {
                refreshPeerTiles(peer.id);
            }
            let row = state.peopleRows.get(peer.id);
            if (!row) {
                row = createPersonRow(peer);
                state.peopleRows.set(peer.id, row);
                state.peopleAvatars.set(peer.id, row.avatar);
            }
            updatePersonRow(row, peer);

            if (el.people.children[index] !== row.item) {
                el.people.insertBefore(row.item, el.people.children[index] || null);
            }
        });

        for (const [id, row] of state.peopleRows) {
            if (seen.has(id)) continue;
            if (activePopupPeerId === id && typeof closeProfilePopup === 'function') {
                closeProfilePopup();
            }
            if (viewedPeerId === id) closeFullProfile();
            row.item.remove();
            state.peopleRows.delete(id);
            state.peopleAvatars.delete(id);
            dropPeerMedia(id);
        }
    }

    const NAMEPLATE_GRADIENT =
        'linear-gradient(90deg, rgba(14, 14, 18, 0.82) 0%, rgba(14, 14, 18, 0.65) 32%, rgba(14, 14, 18, 0.28) 65%, transparent 100%)';

    function createPersonRow(peer) {
        const isSelf = peer.id === state.signal.selfId;
        const item = document.createElement('li');

        const nameplate = document.createElement('div');
        nameplate.className = 'person-nameplate';
        nameplate.setAttribute('aria-hidden', 'true');
        nameplate.hidden = true;

        const avatar = document.createElement('span');
        avatar.dataset.peer = peer.id;

        const name = document.createElement('span');
        name.className = 'person-name';

        const tags = document.createElement('span');
        tags.className = 'person-tags';

        item.append(nameplate, avatar, name, tags);

        item.addEventListener('click', (e) => {
            if (e.target.closest('.tag-danger')) return;
            if (typeof openProfilePopup === 'function') {
                openProfilePopup(peer.id, item);
            }
        });
        item.addEventListener('contextmenu', (event) => openPersonMenu(event, peer.id));

        return { item, avatar, name, tags, nameplate, isSelf, tagKey: null, bannerKey: null, hasBanner: false };
    }

    function updatePersonRow(row, peer) {
        const isSpeaking = state.speakingPeers.has(peer.id);
        const banner = (row.isSelf ? (LunaProfile.getBanner() || peer.banner) : peer.banner) || null;
        if (row.bannerKey !== banner) {
            row.bannerKey = banner;
            row.hasBanner = !!banner && LunaProfile.isBanner(banner);
            if (row.hasBanner) {
                row.nameplate.style.backgroundImage = NAMEPLATE_GRADIENT + ', url(' + banner + ')';
                row.nameplate.hidden = false;
            } else {
                row.nameplate.style.backgroundImage = '';
                row.nameplate.hidden = true;
            }
        }
        row.item.className =
            'person' + (isSpeaking ? ' is-speaking' : '') + (row.hasBanner ? ' has-banner' : '');
        row.avatar.className = 'avatar' + (isSpeaking ? ' is-speaking' : '');
        LunaProfile.paint(row.avatar, peer.name, peer.avatar);

        const label = peer.name + (row.isSelf ? ' (you)' : '');
        if (row.name.textContent !== label) row.name.textContent = label;

        const isMic = row.isSelf ? !!state.micOn : !!peer.mic;
        const isDeafened = row.isSelf ? !!state.deafened : !!peer.deafened;
        const expectedLabel = row.isSelf ? `${peer.name} (você)` : peer.name;
        for (const kind of TILE_KINDS) {
            const tile = state.tiles.get(tileKey(peer.id, kind));
            if (!tile) continue;
            if (tile.kind === 'user') {
                const currentAvatar = row.isSelf ? LunaProfile.getAvatar() : peer.avatar;
                if (tile.avatar) {
                    LunaProfile.paint(tile.avatar, peer.name, currentAvatar);
                }
                applyUserTileColor(tile, peer.name, currentAvatar);
                updateTileUserBadge(tile, expectedLabel, !!peer.host, !isMic, isDeafened);
            } else {
                if (tile.pausedOverlay && !tile.pausedOverlay.hidden) {
                    if (tile.pausedName) tile.pausedName.textContent = peer.name;
                    if (tile.pausedAvatar) LunaProfile.paint(tile.pausedAvatar, peer.name, peer.avatar);
                }
                const screenLabel = row.isSelf ? `Tela de ${peer.name} (você)` : `Tela de ${peer.name}`;
                if (tile.nameText && tile.nameText.textContent !== screenLabel) {
                    tile.nameText.textContent = screenLabel;
                } else if (tile.label && tile.label.textContent !== screenLabel) {
                    tile.label.textContent = screenLabel;
                }
            }
        }

        if (activePopupPeerId === peer.id && el.profilePopup && !el.profilePopup.hidden && typeof renderPopupContent === 'function') {
            renderPopupContent(peer.id);
        }
        if (viewedPeerId === peer.id) renderFullProfile(peer.id);

        const canKick = !row.isSelf && !!state.signal?.self?.host;
        const isSharing = row.isSelf ? !!state.sharing : !!peer.sharing;
        const isCamera = row.isSelf ? !!state.cameraOn : !!peer.camera;
        const tagKey = [peer.host, isSharing, isCamera, isDeafened, isMic, canKick, peer.name].join('|');
        if (row.tagKey === tagKey) return;
        row.tagKey = tagKey;

        row.tags.textContent = '';
        if (peer.host) row.tags.appendChild(tag('ANFITRIÃO', 'tag-host'));
        if (isSharing) row.tags.appendChild(iconTag(PEOPLE_ICONS.sharing));
        if (isCamera) row.tags.appendChild(iconTag(PEOPLE_ICONS.camera));
        if (isDeafened) row.tags.appendChild(iconTag(PEOPLE_ICONS.deafened));
        else if (!isMic) row.tags.appendChild(iconTag(PEOPLE_ICONS.micMuted));
        if (canKick) {
            const kick = document.createElement('button');
            kick.type = 'button';
            kick.className = 'tag tag-danger';
            kick.textContent = 'Remover';
            kick.title = 'Remover ' + peer.name;
            kick.addEventListener('click', () => {
                if (confirm('Remover ' + peer.name + ' da sala?')) state.signal.kick(peer.id);
            });
            row.tags.appendChild(kick);
        }
    }

    const PEOPLE_ICONS = {
        sharing: {
            cls: 'tag-sharing',
            title: 'Compartilhando a tela',
            paths:
                '<rect x="2" y="4" width="20" height="13" rx="2" />' +
                '<path d="M8 21h8M12 17v4M12 13.5V7m0 0L9.6 9.4M12 7l2.4 2.4" />',
        },
        camera: {
            cls: 'tag-camera',
            title: 'Câmera ligada',
            paths:
                '<path d="M22.5 7.5l-6 4.5 6 4.5V7.5z" />' +
                '<rect x="2.5" y="5" width="14" height="14" rx="2" ry="2" />',
        },
        micMuted: {
            cls: 'tag-mic-muted',
            title: 'Microfone silenciado',
            paths:
                '<line x1="2" y1="2" x2="22" y2="22" />' +
                '<path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />' +
                '<path d="M5 10v2a7 7 0 0 0 10.5 6.07" />' +
                '<path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />' +
                '<path d="M9 9v3a3 3 0 0 0 5.12 2.12" />' +
                '<line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />',
        },
        deafened: {
            cls: 'tag-deafened',
            title: 'Sem áudio',
            paths:
                '<path d="M3 18v-6a9 9 0 0 1 18 0v6" />' +
                '<path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />' +
                '<line x1="2" y1="2" x2="22" y2="22" stroke-width="2.2" />',
        },
    };

    function iconTag(icon) {
        const span = document.createElement('span');
        span.className = 'tag-icon ' + icon.cls;
        span.title = icon.title;
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const attrs = {
            viewBox: '0 0 24 24',
            width: '18',
            height: '18',
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': '2',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'aria-hidden': 'true',
        };
        for (const name of Object.keys(attrs)) svg.setAttribute(name, attrs[name]);
        svg.innerHTML = icon.paths;
        span.appendChild(svg);
        return span;
    }

    function tag(text, extra) {
        const span = document.createElement('span');
        span.className = 'tag' + (extra ? ' ' + extra : '');
        span.textContent = text;
        return span;
    }

    const settingsTabs = Array.from(document.querySelectorAll('.settings-tab'));

    function showSettingsSection(sectionId) {
        let title = 'Configurações';
        for (const tab of settingsTabs) {
            const active = tab.dataset.section === sectionId;
            tab.classList.toggle('is-active', active);
            const section = $(tab.dataset.section);
            if (section) section.hidden = !active;
            if (active) title = tab.textContent.trim();
        }
        if (el.settingsCard) el.settingsCard.classList.toggle('is-detail', sectionId !== null);
        if (el.settingsBarTitle) el.settingsBarTitle.textContent = title;
        if (el.settingsBack) {
            el.settingsBack.setAttribute(
                'aria-label', sectionId === null ? 'Fechar configurações' : 'Voltar às configurações',
            );
        }
        if (el.settingsBody) el.settingsBody.scrollTop = 0;
    }

    function showSettingsRoot() {
        showSettingsSection(null);
    }

    function resetSettingsView() {
        if (compact.matches) showSettingsRoot();
        else if (settingsTabs.length) showSettingsSection(settingsTabs[0].dataset.section);
    }

    function renderSettingsProfile() {
        const name = (state.signal && state.signal.self && state.signal.self.name) || LunaProfile.getName() || 'Visitante';
        if (el.settingsProfileAvatar) {
            LunaProfile.paint(el.settingsProfileAvatar, name, LunaProfile.getAvatar());
        }
        if (el.settingsProfileName) el.settingsProfileName.textContent = name;
    }

    const SETTINGS_ITEM_SELECTOR = '.settings-field, .settings-check-row';

    const searchText = (node) => (node ? node.textContent : '').replace(/\s+/g, ' ').toLowerCase();

    function filterSettings(raw) {
        const query = String(raw || '').trim().toLowerCase();
        let firstVisible = null;
        let activeVisible = false;

        for (const tab of settingsTabs) {
            const section = $(tab.dataset.section);
            if (!section) continue;
            const items = Array.from(section.querySelectorAll(SETTINGS_ITEM_SELECTOR));
            const wholeSection = !query || searchText(tab).includes(query);
            let any = wholeSection;

            const matchedGroups = new Set();
            const matches = new Set();
            for (const item of items) {
                if (wholeSection || searchText(item).includes(query)) {
                    matches.add(item);
                    if (item.dataset.searchGroup) matchedGroups.add(item.dataset.searchGroup);
                }
            }
            for (const item of items) {
                const show = matches.has(item) || matchedGroups.has(item.dataset.searchGroup);
                item.classList.toggle('is-search-hidden', !show);
                if (show) any = true;
            }

            for (const grid of section.querySelectorAll('.settings-grid')) {
                const keep = Array.from(grid.querySelectorAll(SETTINGS_ITEM_SELECTOR))
                    .some((item) => !item.classList.contains('is-search-hidden'));
                grid.classList.toggle('is-search-hidden', !keep);
            }
            let heading = null;
            let headingHasItems = false;
            const closeHeading = () => {
                if (heading) heading.classList.toggle('is-search-hidden', !headingHasItems);
            };
            for (const child of section.children) {
                if (child.classList.contains('settings-heading')) {
                    closeHeading();
                    heading = child;
                    headingHasItems = false;
                } else if (!child.classList.contains('is-search-hidden')) {
                    headingHasItems = true;
                }
            }
            closeHeading();

            tab.hidden = !any;
            if (any && !firstVisible) firstVisible = tab;
            if (any && tab.classList.contains('is-active')) activeVisible = true;
        }

        if (el.settingsSearchEmpty) el.settingsSearchEmpty.hidden = !!firstVisible;

        if (!compact.matches) {
            if (firstVisible && !activeVisible) showSettingsSection(firstVisible.dataset.section);
            const active = settingsTabs.find((tab) => tab.classList.contains('is-active'));
            if (activeVisible && active && $(active.dataset.section)) $(active.dataset.section).hidden = false;
            if (!firstVisible) {
                for (const tab of settingsTabs) {
                    const section = $(tab.dataset.section);
                    if (section) section.hidden = true;
                }
            }
        }
    }

    if (el.settingsSearch) {
        el.settingsSearch.addEventListener('input', () => filterSettings(el.settingsSearch.value));
        el.settingsSearch.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && el.settingsSearch.value) {
                event.stopPropagation();
                el.settingsSearch.value = '';
                filterSettings('');
            }
        });
    }

    if (el.settingsProfile) {
        el.settingsProfile.addEventListener('click', () => {
            closeSettings();
            openProfileModal();
        });
    }

    const AUDIO_DEVICE_PICKERS = [
        {
            kind: 'audioinput',
            field: 'micDeviceId',
            noun: 'Microfone',
            trigger: 'micTrigger',
            dropdown: 'micDropdown',
            value: 'micValue',
            choose: (deviceId) => selectMicDevice(deviceId),
        },
        {
            kind: 'audiooutput',
            field: 'speakerDeviceId',
            noun: 'Speaker',
            trigger: 'speakerTrigger',
            dropdown: 'speakerDropdown',
            value: 'speakerValue',
            choose: (deviceId) => {
                state.speakerDeviceId = deviceId;
                rememberDevice('luna:speaker-device', deviceId);
                applySpeakerDevice();
            },
        },
    ];

    function closeDevicePickers(except) {
        for (const picker of AUDIO_DEVICE_PICKERS) {
            if (picker === except) continue;
            const dropdown = el[picker.dropdown];
            if (!dropdown || dropdown.hidden) continue;
            dropdown.hidden = true;
            el[picker.trigger].setAttribute('aria-expanded', 'false');
        }
    }

    function toggleDevicePicker(picker, force) {
        const dropdown = el[picker.dropdown];
        const trigger = el[picker.trigger];
        if (!dropdown || !trigger) return;
        const open = force === undefined ? dropdown.hidden : force;
        if (dropdown.hidden === !open) return;
        if (open) closeDevicePickers(picker);
        dropdown.hidden = !open;
        trigger.setAttribute('aria-expanded', String(open));
    }

    const MIC_ICON_SVG = '<svg class="dock-dropdown-icon settings-device-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0"/><line x1="12" y1="18" x2="12" y2="22"/></svg>';

    const HEADPHONES_ICON_SVG = '<svg class="dock-dropdown-icon settings-device-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>';

    const MONITOR_ICON_SVG = '<svg class="dock-dropdown-icon settings-device-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>';

    const DISPLAY_DEVICE_REGEX = /(display|monitor|tv|hdmi|screen|fhd|uhd|qhd|4k|nvidia high definition|lg|dell|samsung|asus|acer|benq|viewsonic|msi|philips|sony)/i;

    function getDeviceIconSvg(kind, label) {
        if (kind === 'audioinput') return MIC_ICON_SVG;
        return DISPLAY_DEVICE_REGEX.test(String(label || '')) ? MONITOR_ICON_SVG : HEADPHONES_ICON_SVG;
    }

    function cleanDeviceLabel(label) {
        if (!label) return '';
        const clean = label.replace(/^Default\s*[-:]\s*/i, '').trim();
        return clean.toLowerCase() === 'default' ? '' : clean;
    }

    function getDefaultDeviceLabel(kind, devices) {
        if (!devices || !devices.length) return '';
        const defDev = devices.find((d) => d.kind === kind && d.deviceId === 'default' && d.label);
        const cleanDef = defDev ? cleanDeviceLabel(defDev.label) : '';
        if (cleanDef) return cleanDef;

        if (kind === 'audioinput' && state.micStream) {
            const track = state.micStream.getAudioTracks()[0];
            const cleanTrack = track ? cleanDeviceLabel(track.label) : '';
            if (cleanTrack) return cleanTrack;
        }

        if (defDev && defDev.groupId) {
            const physical = devices.find(
                (d) => d.kind === kind && d.deviceId !== 'default' && d.deviceId !== 'communications' && d.groupId === defDev.groupId && d.label
            );
            const cleanPhys = physical ? cleanDeviceLabel(physical.label) : '';
            if (cleanPhys) return cleanPhys;
        }

        const firstDev = devices.find(
            (d) => d.kind === kind && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications' && d.label
        );
        return firstDev ? cleanDeviceLabel(firstDev.label) : '';
    }

    function syncDevicePicker(picker) {
        const dropdown = el[picker.dropdown];
        if (!dropdown) return;
        const wanted = state[picker.field];
        let selectedItem = null;
        for (const item of dropdown.querySelectorAll('.dock-dropdown-item')) {
            const match = item.dataset.deviceId === wanted;
            item.classList.toggle('is-selected', match);
            item.setAttribute('aria-selected', String(match));
            if (match) selectedItem = item;
        }
        const valEl = el[picker.value];
        if (valEl) {
            valEl.textContent = '';
            if (selectedItem) {
                if (selectedItem.dataset.deviceId === '') {
                    valEl.append(document.createTextNode('Padrão do sistema'));
                    const sub = selectedItem.dataset.subLabel;
                    if (sub) {
                        const subSpan = document.createElement('span');
                        subSpan.className = 'settings-picker-sub';
                        subSpan.textContent = ` (${sub})`;
                        valEl.append(subSpan);
                    }
                } else {
                    valEl.textContent = selectedItem.dataset.label || selectedItem.textContent.trim();
                }
            } else {
                valEl.textContent = 'Padrão do sistema';
            }
        }
    }

    async function populateAudioDevices() {
        let devices = [];
        if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
            try {
                devices = await navigator.mediaDevices.enumerateDevices();
            } catch (_) {
            }
        }

        for (const picker of AUDIO_DEVICE_PICKERS) {
            const dropdown = el[picker.dropdown];
            if (!dropdown) continue;
            const found = devices.filter((device) => device.kind === picker.kind && device.deviceId);
            if (!found.some((device) => device.deviceId === state[picker.field])) {
                state[picker.field] = '';
            }

            const defaultName = getDefaultDeviceLabel(picker.kind, devices);

            dropdown.textContent = '';
            const entries = [{
                deviceId: '',
                label: 'Padrão do sistema',
                subLabel: defaultName,
                deviceLabel: defaultName,
                isDefault: true,
            }];

            const specificDevices = found.filter((device) => device.deviceId !== 'default');
            if (specificDevices.length > 0) {
                entries.push({ isDivider: true });
            }

            specificDevices.forEach((device, index) => {
                entries.push({
                    deviceId: device.deviceId,
                    label: device.label || (picker.noun + ' ' + (index + 1)),
                    deviceLabel: device.label,
                    subLabel: '',
                    isDefault: false,
                });
            });

            for (const entry of entries) {
                if (entry.isDivider) {
                    const div = document.createElement('div');
                    div.className = 'dock-menu-divider settings-device-divider';
                    dropdown.append(div);
                    continue;
                }

                const item = document.createElement('div');
                item.className = 'dock-dropdown-item' + (entry.isDefault ? ' is-default-item' : '');
                item.setAttribute('role', 'option');
                item.tabIndex = 0;
                item.dataset.deviceId = entry.deviceId;
                item.dataset.label = entry.label;
                if (entry.subLabel) item.dataset.subLabel = entry.subLabel;

                const lead = document.createElement('div');
                lead.className = 'dock-dropdown-lead settings-device-lead';
                lead.innerHTML = getDeviceIconSvg(picker.kind, entry.deviceLabel || entry.label);

                const textWrap = document.createElement('div');
                textWrap.className = 'settings-device-text';

                const title = document.createElement('span');
                title.className = 'settings-device-title';
                title.textContent = entry.label;
                textWrap.append(title);

                if (entry.subLabel) {
                    const desc = document.createElement('span');
                    desc.className = 'settings-device-desc';
                    desc.textContent = entry.subLabel;
                    textWrap.append(desc);
                }

                lead.append(textWrap);
                item.append(lead, checkSvgTemplate.cloneNode(true));

                const pick = (event) => {
                    event.stopPropagation();
                    toggleDevicePicker(picker, false);
                    if (state[picker.field] === entry.deviceId) return;
                    picker.choose(entry.deviceId);
                    syncDevicePicker(picker);
                };
                item.addEventListener('click', pick);
                item.addEventListener('keydown', (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        pick(event);
                    }
                });

                dropdown.append(item);
            }

            syncDevicePicker(picker);
        }
    }

    for (const picker of AUDIO_DEVICE_PICKERS) {
        const trigger = el[picker.trigger];
        if (!trigger) continue;
        trigger.addEventListener('click', (event) => {
            event.stopPropagation();
            toggleDevicePicker(picker);
        });
        trigger.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                toggleDevicePicker(picker);
            }
        });
    }

    if (el.settingsModal) {
        el.settingsModal.addEventListener('click', () => closeDevicePickers(null));
    }

    async function selectMicDevice(deviceId) {
        if (state.micDeviceId === deviceId) return;
        state.micDeviceId = deviceId;
        rememberDevice('luna:mic-device', deviceId);
        if (!state.micOn) return;
        try {
            const stream = await captureMicrophone(deviceId);
            if (!state.micOn || tornDown || leaving) {
                stopStream(stream);
                return;
            }
            stopStream(state.micStream);
            state.micStream = stream;
            state.mixer.add('mic', stream);
            applyInputVolume();
            vad.attach('self', stream);
        } catch (err) {
            console.error(err);
            setStatus('Não foi possível trocar o microfone.', 'bad');
        }
    }

    function syncThemeUI() {
        const theme = window.LunaTheme.getTheme();
        for (const preset of el.themePresets) {
            preset.setAttribute('aria-checked', String(preset.dataset.theme === theme));
        }
        const hue = window.LunaTheme.getHue();
        if (el.themeHue) el.themeHue.value = String(hue === null ? 0 : hue);
        if (el.themeReset) el.themeReset.classList.toggle('is-active', hue === null);
    }

    const updateSliderFill = window.updateSliderFill || function (slider) {
        if (!slider || slider.type !== 'range' || slider.classList.contains('theme-hue')) return;
        const min = slider.min !== '' ? parseFloat(slider.min) : 0;
        const max = slider.max !== '' ? parseFloat(slider.max) : 100;
        const val = slider.value !== '' ? parseFloat(slider.value) : min;
        const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
        slider.style.setProperty('--slider-pct', pct + '%');
    };
    window.updateSliderFill = updateSliderFill;

    const VOLUME_SLIDERS = [
        { level: 'output', slider: 'outputVolume', value: 'outputVolumeValue', apply: applyOutputVolume },
        { level: 'input', slider: 'inputVolume', value: 'inputVolumeValue', apply: applyInputVolume },
    ];

    function syncVolumeUI() {
        for (const entry of VOLUME_SLIDERS) {
            const percent = Math.round(volumes[entry.level] * 100);
            if (el[entry.slider]) {
                el[entry.slider].value = String(percent);
                updateSliderFill(el[entry.slider]);
            }
            if (el[entry.value]) el[entry.value].textContent = percent + '%';
        }
    }

    function openSettings() {
        if (!el.settingsModal) return;
        syncThemeUI();
        syncVolumeUI();
        populateAudioDevices();
        renderSettingsProfile();
        if (el.settingsSearch) el.settingsSearch.value = '';
        filterSettings('');
        el.settingsModal.hidden = false;
        resetSettingsView();
        if (el.toggleSettings) el.toggleSettings.setAttribute('aria-pressed', 'true');
        document.addEventListener('keydown', handleSettingsKey);
        const dismiss = compact.matches ? el.settingsBack : el.settingsClose;
        if (dismiss) dismiss.focus();
    }

    function closeSettings() {
        if (!el.settingsModal) return;
        el.settingsModal.hidden = true;
        if (el.toggleSettings) el.toggleSettings.setAttribute('aria-pressed', 'false');
        document.removeEventListener('keydown', handleSettingsKey);
    }

    function handleSettingsKey(event) {
        if (event.key !== 'Escape') return;
        dismissSettings();
    }

    function dismissSettings() {
        if (compact.matches && el.settingsCard.classList.contains('is-detail')) showSettingsRoot();
        else closeSettings();
    }

    if (el.toggleSettings) {
        el.toggleSettings.addEventListener('click', () => {
            if (el.settingsModal.hidden) openSettings();
            else closeSettings();
        });
    }
    if (el.settingsClose) el.settingsClose.addEventListener('click', closeSettings);

    if (el.settingsBack) {
        el.settingsBack.addEventListener('click', () => {
            if (compact.matches && el.settingsCard.classList.contains('is-detail')) showSettingsRoot();
            else closeSettings();
        });
    }

    compact.addEventListener('change', () => {
        if (el.settingsModal && !el.settingsModal.hidden) resetSettingsView();
        toggleShareMenu(false);
        toggleOutputMenu(false);
        closeShareSetup();
    });
    if (el.settingsBackdrop) el.settingsBackdrop.addEventListener('click', closeSettings);

    for (const tab of settingsTabs) {
        tab.addEventListener('click', () => showSettingsSection(tab.dataset.section));
    }

    for (const preset of el.themePresets) {
        preset.addEventListener('click', () => {
            window.LunaTheme.setTheme(preset.dataset.theme);
            syncThemeUI();
        });
    }

    if (el.themeHue) {
        el.themeHue.addEventListener('input', () => {
            window.LunaTheme.setHue(Number(el.themeHue.value));
            syncThemeUI();
        });
    }

    if (el.themeReset) {
        el.themeReset.addEventListener('click', () => {
            window.LunaTheme.setHue(null);
            syncThemeUI();
        });
    }

    for (const entry of VOLUME_SLIDERS) {
        const slider = el[entry.slider];
        if (!slider) continue;
        slider.addEventListener('input', () => {
            volumes[entry.level] = Number(slider.value) / 100;
            syncVolumeUI();
            entry.apply();
            saveVolumes();
        });
    }

    syncVolumeUI();

    function handleBack() {
        const floating = [el.micDropdown, el.speakerDropdown, el.outputMenu, el.cameraMenu];
        if (floating.some((node) => node && !node.hidden)) {
            closeDevicePickers(null);
            toggleOutputMenu(false);
            toggleCameraMenu(false);
            return true;
        }
        if (el.shareMenu && !el.shareMenu.hidden) {
            toggleShareMenu(false);
            return true;
        }
        if (el.settingsModal && !el.settingsModal.hidden) {
            dismissSettings();
            return true;
        }
        if (el.profilePopup && !el.profilePopup.hidden) {
            closeProfilePopup();
            return true;
        }
        if (el.profileModal && !el.profileModal.hidden) {
            closeProfileModal();
            return true;
        }
        if (compact.matches && el.sidebar && !el.sidebar.hidden) {
            closeSheet();
            return true;
        }
        if (state.focused) {
            clearFocus();
            return true;
        }
        return false;
    }

    el.copyLink.addEventListener('click', async () => {
        const link = location.origin + location.pathname + '?room=' + state.signal.code;
        try {
            await navigator.clipboard.writeText(link);
            toast('Link copiado');
        } catch (_) {
            prompt('Copie este link:', link);
        }
    });

    let activePopupPeerId = null;
    let activePopupAnchor = null;
    let lastPopupTagKey = null;

    function closeProfilePopup() {
        if (!el.profilePopup || el.profilePopup.hidden) return;
        el.profilePopup.hidden = true;
        activePopupPeerId = null;
        activePopupAnchor = null;
        lastPopupTagKey = null;
        document.removeEventListener('keydown', handlePopupKey);
    }

    function handlePopupKey(e) {
        if (e.key === 'Escape') closeProfilePopup();
    }

    function updatePopupVolumeUI(peerId) {
        if (!el.profilePopupVolumeSlider || !el.profilePopupVolumeVal || !el.profilePopupVolumeMute) return;
        const volData = getPeerVolume(peerId);
        const displayVol = volData.muted ? 0 : Math.round(volData.volume * 100);
        el.profilePopupVolumeSlider.value = String(displayVol);
        updateSliderFill(el.profilePopupVolumeSlider);
        el.profilePopupVolumeVal.textContent = displayVol + '%';

        if (volData.muted || volData.volume === 0) {
            el.profilePopupVolumeMute.innerHTML = VOLUME_MUTED_ICON;
            el.profilePopupVolumeMute.title = 'Ativar áudio da pessoa';
        } else if (volData.volume <= 0.5) {
            el.profilePopupVolumeMute.innerHTML = VOLUME_LOW_ICON;
            el.profilePopupVolumeMute.title = 'Silenciar pessoa';
        } else {
            el.profilePopupVolumeMute.innerHTML = VOLUME_HIGH_ICON;
            el.profilePopupVolumeMute.title = 'Silenciar pessoa';
        }
    }

    function profileDetails(peerId) {
        if (peerId === state.signal?.selfId) {
            return {
                isSelf: true,
                name: LunaProfile.getName() || 'Visitante',
                avatar: LunaProfile.getAvatar(),
                banner: LunaProfile.getBanner(),
                isHost: !!state.signal?.self?.host,
                isSharing: !!state.sharing,
                isCamera: !!state.cameraOn,
                isMic: !!state.micOn,
                isDeafened: !!state.deafened,
            };
        }
        const peer = state.signal?.roster?.get(peerId);
        if (!peer) return null;
        return {
            isSelf: false,
            name: peer.name || 'Visitante',
            avatar: peer.avatar,
            banner: peer.banner,
            isHost: !!peer.host,
            isSharing: !!peer.sharing,
            isCamera: !!peer.camera,
            isMic: !!peer.mic,
            isDeafened: !!peer.deafened,
        };
    }

    function fillStatusBadges(holder, who) {
        holder.textContent = '';
        if (who.isHost) holder.appendChild(tag('ANFITRIÃO', 'tag-host'));
        if (who.isSharing) holder.appendChild(iconTag(PEOPLE_ICONS.sharing));
        if (who.isCamera) holder.appendChild(iconTag(PEOPLE_ICONS.camera));
        if (who.isDeafened) holder.appendChild(iconTag(PEOPLE_ICONS.deafened));
        else if (!who.isMic) holder.appendChild(iconTag(PEOPLE_ICONS.micMuted));
    }

    function renderPopupContent(peerId) {
        const who = profileDetails(peerId);
        if (!who) {
            closeProfilePopup();
            return;
        }
        const {
            isSelf, name, avatar: avatarData, banner: bannerData, isHost,
            isSharing, isCamera, isMic, isDeafened,
        } = who;

        LunaProfile.paintBanner(el.profilePopupBanner, bannerData, name);
        LunaProfile.paint(el.profilePopupAvatar, name, avatarData);
        el.profilePopupAvatar.classList.toggle('is-speaking', state.speakingPeers.has(peerId));

        const nameLabel = name + (isSelf ? ' (você)' : '');
        if (el.profilePopupName.textContent !== nameLabel) {
            el.profilePopupName.textContent = nameLabel;
        }

        const tagKey = [isHost, isSharing, isCamera, isDeafened, isMic].join('|');
        if (lastPopupTagKey !== tagKey) {
            lastPopupTagKey = tagKey;
            fillStatusBadges(el.profilePopupBadges, who);
        }

        if (!isSelf) {
            el.profilePopupVolumeSection.hidden = false;
            updatePopupVolumeUI(peerId);
        } else {
            el.profilePopupVolumeSection.hidden = true;
        }

        if (isSelf) {
            el.profilePopupEditBtn.hidden = false;
            el.profilePopupKickBtn.hidden = true;
        } else {
            el.profilePopupEditBtn.hidden = true;
            const canKick = !!state.signal?.self?.host;
            el.profilePopupKickBtn.hidden = !canKick;
        }
    }

    let viewedPeerId = null;
    let viewedKey = '';

    function updateFullProfileVolumeUI(peerId) {
        if (!el.profileViewVolumeSlider || !el.profileViewVolumeVal || !el.profileViewVolumeMute) return;
        const vol = getPeerVolume(peerId);
        const displayVol = vol.muted ? 0 : Math.round(vol.volume * 100);
        el.profileViewVolumeSlider.value = String(displayVol);
        updateSliderFill(el.profileViewVolumeSlider);
        el.profileViewVolumeVal.textContent = displayVol + '%';
        if (vol.muted) {
            el.profileViewVolumeMute.innerHTML = VOLUME_MUTED_ICON;
            el.profileViewVolumeMute.title = 'Ativar áudio da pessoa';
        } else if (displayVol < 50) {
            el.profileViewVolumeMute.innerHTML = VOLUME_LOW_ICON;
            el.profileViewVolumeMute.title = 'Silenciar pessoa';
        } else {
            el.profileViewVolumeMute.innerHTML = VOLUME_HIGH_ICON;
            el.profileViewVolumeMute.title = 'Silenciar pessoa';
        }
    }

    function renderFullProfile(peerId) {
        const who = profileDetails(peerId);
        if (!who) {
            closeFullProfile();
            return;
        }
        el.profileViewAvatar.classList.toggle('is-speaking', state.speakingPeers.has(peerId));
        const key = [peerId, who.name, who.avatar, who.banner, who.isHost,
            who.isSharing, who.isCamera, who.isMic, who.isDeafened].join('|');
        if (key === viewedKey) return;
        viewedKey = key;
        LunaProfile.paintBanner(el.profileViewBanner, who.banner, who.name);
        LunaProfile.paint(el.profileViewAvatar, who.name, who.avatar);
        el.profileViewName.textContent = who.name + (who.isSelf ? ' (você)' : '');
        fillStatusBadges(el.profileViewBadges, who);

        if (!who.isSelf && el.profileViewVolumeSection) {
            el.profileViewVolumeSection.hidden = false;
            updateFullProfileVolumeUI(peerId);
        } else if (el.profileViewVolumeSection) {
            el.profileViewVolumeSection.hidden = true;
        }

        const canKick = !who.isSelf && !!state.signal?.self?.host;
        if (el.profileViewActions) el.profileViewActions.hidden = !canKick;
        if (el.profileViewKickBtn) el.profileViewKickBtn.hidden = !canKick;
    }

    function openFullProfile(peerId) {
        const isMobile = window.matchMedia('(max-width: 860px)').matches;
        const who = profileDetails(peerId);
        if (isMobile && who && who.isSelf) {
            closeProfilePopup();
            openProfileModal();
            return;
        }
        closeProfilePopup();
        viewedPeerId = peerId;
        renderFullProfile(peerId);
        if (viewedPeerId) el.profileView.hidden = false;
    }

    function closeFullProfile() {
        viewedPeerId = null;
        viewedKey = '';
        el.profileView.hidden = true;
    }

    for (const part of [el.profilePopupBanner, el.profilePopupAvatar, el.profilePopupName]) {
        part.classList.add('opens-full-profile');
        part.title = 'Ver perfil completo';
        part.addEventListener('click', () => {
            if (activePopupPeerId) openFullProfile(activePopupPeerId);
        });
    }

    if (el.profileViewVolumeSlider) {
        el.profileViewVolumeSlider.addEventListener('input', (e) => {
            e.stopPropagation();
            if (!viewedPeerId) return;
            const val = parseFloat(el.profileViewVolumeSlider.value) / 100;
            setPeerVolume(viewedPeerId, val, val === 0);
            updateFullProfileVolumeUI(viewedPeerId);
        });
    }
    if (el.profileViewVolumeMute) {
        el.profileViewVolumeMute.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!viewedPeerId) return;
            const vol = getPeerVolume(viewedPeerId);
            setPeerVolume(viewedPeerId, undefined, !vol.muted);
            updateFullProfileVolumeUI(viewedPeerId);
        });
    }
    if (el.profileViewKickBtn) {
        el.profileViewKickBtn.addEventListener('click', () => {
            if (!viewedPeerId) return;
            const peer = state.signal?.roster?.get(viewedPeerId);
            const name = peer ? peer.name : 'esta pessoa';
            if (confirm('Remover ' + name + ' da sala?')) {
                state.signal.kick(viewedPeerId);
                closeFullProfile();
            }
        });
    }

    el.profileViewClose.addEventListener('click', closeFullProfile);
    el.profileViewBackdrop.addEventListener('click', closeFullProfile);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && viewedPeerId) closeFullProfile();
    });

    function positionProfilePopup(anchorEl) {
        if (!el.profilePopupCard || !anchorEl) return;

        if (compact.matches) {
            el.profilePopupCard.style.left = '50%';
            el.profilePopupCard.style.top = '50%';
            el.profilePopupCard.style.transform = 'translate(-50%, -50%)';
            return;
        }

        const rect = anchorEl.getBoundingClientRect();
        const popupWidth = 290;
        let left = rect.left - popupWidth - 12;
        if (left < 10) left = Math.max(10, rect.right + 12);
        left = Math.min(left, window.innerWidth - popupWidth - 10);

        let top = rect.top - 20;
        const estimatedHeight = el.profilePopupCard.offsetHeight || 320;
        const maxTop = window.innerHeight - estimatedHeight - 16;
        top = Math.max(16, Math.min(top, maxTop));

        el.profilePopupCard.style.left = `${left}px`;
        el.profilePopupCard.style.top = `${top}px`;
        el.profilePopupCard.style.transform = 'none';
    }

    function openProfilePopup(peerId, anchorEl) {
        if (!anchorEl) return;
        const isMobile = window.matchMedia('(max-width: 860px)').matches;
        if (isMobile) {
            if (typeof closeProfilePopup === 'function') closeProfilePopup();
            const who = profileDetails(peerId);
            if (who && who.isSelf) {
                openProfileModal();
            } else {
                openFullProfile(peerId);
            }
            return;
        }
        if (!el.profilePopup) return;
        if (activePopupPeerId === peerId && !el.profilePopup.hidden) {
            closeProfilePopup();
            return;
        }

        if (activePopupPeerId !== peerId) {
            lastPopupTagKey = null;
        }
        activePopupPeerId = peerId;
        activePopupAnchor = anchorEl;

        renderPopupContent(peerId);
        positionProfilePopup(anchorEl);

        el.profilePopup.hidden = false;
        document.removeEventListener('keydown', handlePopupKey);
        document.addEventListener('keydown', handlePopupKey);
    }

    function setupProfilePopup() {
        if (!el.profilePopup) return;

        el.profilePopupClose.addEventListener('click', closeProfilePopup);
        el.profilePopupBackdrop.addEventListener('click', closeProfilePopup);

        el.profilePopupEditBtn.addEventListener('click', () => {
            closeProfilePopup();
            openProfileModal();
        });

        el.profilePopupKickBtn.addEventListener('click', () => {
            if (!activePopupPeerId) return;
            const peer = state.signal?.roster?.get(activePopupPeerId);
            const name = peer ? peer.name : 'esta pessoa';
            if (confirm('Remover ' + name + ' da sala?')) {
                state.signal.kick(activePopupPeerId);
                closeProfilePopup();
            }
        });

        if (el.profilePopupVolumeSlider) {
            el.profilePopupVolumeSlider.addEventListener('input', (e) => {
                e.stopPropagation();
                if (!activePopupPeerId) return;
                const val = parseFloat(el.profilePopupVolumeSlider.value) / 100;
                setPeerVolume(activePopupPeerId, val, val === 0);
                updatePopupVolumeUI(activePopupPeerId);
            });
        }

        if (el.profilePopupVolumeMute) {
            el.profilePopupVolumeMute.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!activePopupPeerId) return;
                const cur = getPeerVolume(activePopupPeerId);
                if (cur.muted) {
                    const restore = cur.volume > 0 ? cur.volume : 1.0;
                    setPeerVolume(activePopupPeerId, restore, false);
                } else {
                    setPeerVolume(activePopupPeerId, cur.volume, true);
                }
                updatePopupVolumeUI(activePopupPeerId);
            });
        }
    }

    setupProfilePopup();

    el.chatForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const text = el.chatInput.value.trim();
        if (!text) return;
        state.signal.chat(text);
        el.chatInput.value = '';
    });

    const chatTimeFormat = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
    const chatTimeFullFormat = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    const URL_REGEX = /\b((?:https?:\/\/|www\.)[^\s<]+)/gi;

    function appendTextWithLinks(parent, text) {
        const str = String(text || '');
        if (!str) return;

        if (!str.includes('://') && !str.includes('www.')) {
            parent.textContent = str;
            return;
        }

        const fragment = document.createDocumentFragment();
        let lastIndex = 0;
        let match;
        URL_REGEX.lastIndex = 0;

        while ((match = URL_REGEX.exec(str)) !== null) {
            if (match.index > lastIndex) {
                fragment.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
            }

            let url = match[1];
            let trailing = '';

            while (url.length > 0 && /[.,;:!?'"）)\]>]$/.test(url)) {
                if (url.endsWith(')')) {
                    let open = 0;
                    let close = 0;
                    for (let i = 0; i < url.length; i++) {
                        const ch = url.charCodeAt(i);
                        if (ch === 40) open++;
                        else if (ch === 41) close++;
                    }
                    if (close <= open) break;
                }
                trailing = url.slice(-1) + trailing;
                url = url.slice(0, -1);
            }

            if (url) {
                const href = (url.startsWith('http://') || url.startsWith('https://')) ? url : 'https://' + url;
                const link = document.createElement('a');
                link.className = 'message-link';
                link.href = href;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = url;
                fragment.appendChild(link);
            }

            if (trailing) {
                fragment.appendChild(document.createTextNode(trailing));
            }

            lastIndex = match.index + match[0].length;
        }

        if (lastIndex < str.length) {
            fragment.appendChild(document.createTextNode(str.slice(lastIndex)));
        }

        parent.appendChild(fragment);
    }

    function addMessage(message) {
        const isMine = message.id === state.signal.selfId;
        chime(isMine ? 'message-sent' : 'message');
        const item = document.createElement('li');
        item.className = 'message' + (isMine ? ' mine' : '');

        const avatar = document.createElement('span');
        avatar.className = 'avatar message-avatar';
        const peer = state.signal.roster.get(message.id);
        const avatarData = message.avatar || (peer ? peer.avatar : null) || (isMine ? (state.signal.self?.avatar || LunaProfile.getAvatar()) : null);
        LunaProfile.paint(avatar, message.name, avatarData);

        const content = document.createElement('div');
        content.className = 'message-content';

        const header = document.createElement('div');
        header.className = 'message-header';

        const who = document.createElement('span');
        who.className = 'message-who';
        who.textContent = message.name;
        who.title = message.name;

        const timeEl = document.createElement('time');
        timeEl.className = 'message-time';
        const date = new Date(message.at || message.time || Date.now());
        const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
        timeEl.textContent = chatTimeFormat.format(validDate);
        timeEl.title = chatTimeFullFormat.format(validDate);
        timeEl.setAttribute('datetime', validDate.toISOString());

        header.append(who, timeEl);

        const body = document.createElement('span');
        body.className = 'message-body';
        appendTextWithLinks(body, message.text);

        content.append(header, body);
        item.append(avatar, content);
        if (el.chatEmpty) el.chatEmpty.hidden = true;
        el.messages.appendChild(item);
        el.messages.scrollTop = el.messages.scrollHeight;

        if (el.chatPanel.hidden) {
            el.toggleChat.classList.add('chip-accent');
            toast(message.name + ': ' + message.text);
        }
    }

    const PANELS = [
        { panel: el.peoplePanel, button: el.togglePeople },
        { panel: el.chatPanel, button: el.toggleChat },
    ];

    const touch = window.matchMedia('(pointer: coarse)');

    el.togglePeople.addEventListener('click', () => togglePanel(el.peoplePanel, el.togglePeople));
    el.toggleChat.addEventListener('click', () => {
        if (compact.matches && el.mobileSidebar && el.mobileSidebar.classList.contains('is-open')) {
            closeMobileSidebar();
        }
        togglePanel(el.chatPanel, el.toggleChat);
        el.toggleChat.classList.remove('chip-accent');
        if (!el.chatPanel.hidden && !touch.matches) el.chatInput.focus();
    });

    function setPanel(panel, button, open) {
        panel.hidden = !open;
        button.setAttribute('aria-pressed', String(open));
    }

    function closePanels() {
        if (compact.matches) {
            setPanel(el.chatPanel, el.toggleChat, false);
        } else {
            for (const entry of PANELS) setPanel(entry.panel, entry.button, false);
        }
    }

    function togglePanel(panel, button) {
        const open = panel.hidden;
        if (open && compact.matches) closePanels();
        setPanel(panel, button, open);
        syncPanels();
    }

    function closeSheet() {
        closePanels();
        syncPanels();
    }

    el.sheetBackdrop.addEventListener('click', closeSheet);

    let mobileSidebarTimer = null;

    function openMobileSidebar() {
        if (!el.mobileSidebar) return;
        if (mobileSidebarTimer) {
            clearTimeout(mobileSidebarTimer);
            mobileSidebarTimer = null;
        }
        if (compact.matches && !el.chatPanel.hidden) {
            setPanel(el.chatPanel, el.toggleChat, false);
            syncPanels();
        }
        el.peoplePanel.hidden = false;
        el.mobileSidebar.hidden = false;
        if (el.mobileSidebarBackdrop) el.mobileSidebarBackdrop.hidden = false;
        void el.mobileSidebar.offsetWidth;
        el.mobileSidebar.classList.add('is-open');
        document.body.classList.add('mobile-sidebar-open');
        if (el.mobileSidebarToggle) el.mobileSidebarToggle.setAttribute('aria-expanded', 'true');
    }

    function closeMobileSidebar() {
        if (!el.mobileSidebar) return;
        if (mobileSidebarTimer) {
            clearTimeout(mobileSidebarTimer);
            mobileSidebarTimer = null;
        }
        el.mobileSidebar.classList.remove('is-open');
        document.body.classList.remove('mobile-sidebar-open');
        if (el.mobileSidebarToggle) el.mobileSidebarToggle.setAttribute('aria-expanded', 'false');
        mobileSidebarTimer = setTimeout(() => {
            mobileSidebarTimer = null;
            if (!el.mobileSidebar.classList.contains('is-open')) {
                el.mobileSidebar.hidden = true;
                if (el.mobileSidebarBackdrop) el.mobileSidebarBackdrop.hidden = true;
            }
        }, 260);
    }

    function toggleMobileSidebar() {
        if (el.mobileSidebar && el.mobileSidebar.classList.contains('is-open')) {
            closeMobileSidebar();
        } else {
            openMobileSidebar();
        }
    }

    function syncSidebarLayout() {
        if (!el.peoplePanel || !el.mobilePeopleSlot || !el.sidebar) return;
        if (compact.matches) {
            if (el.peoplePanel.parentElement !== el.mobilePeopleSlot) {
                el.mobilePeopleSlot.appendChild(el.peoplePanel);
            }
            el.peoplePanel.hidden = false;
            if (el.toggleChat && el.toggleChat.getAttribute('aria-pressed') !== 'true') {
                el.chatPanel.hidden = true;
            }
        } else {
            if (el.peoplePanel.parentElement !== el.sidebar) {
                el.sidebar.insertBefore(el.peoplePanel, el.resizeY || el.chatPanel);
            }
            const wasOpen = el.togglePeople ? el.togglePeople.getAttribute('aria-pressed') === 'true' : true;
            el.peoplePanel.hidden = !wasOpen;
            const wasChatOpen = el.toggleChat ? el.toggleChat.getAttribute('aria-pressed') === 'true' : true;
            el.chatPanel.hidden = !wasChatOpen;
            closeMobileSidebar();
        }
        syncPanels();
    }

    function syncPanels() {
        if (el.stage && el.stage.hidden) {
            el.sidebar.hidden = true;
            document.body.classList.remove('sheet-open');
            return;
        }
        if (compact.matches) {
            el.sidebar.hidden = el.chatPanel.hidden;
            document.body.classList.toggle('sidebar-hidden', true);
            el.resizeY.hidden = true;
            el.sidebar.classList.remove('split');
            document.body.classList.toggle('sheet-open', !el.chatPanel.hidden);
        } else {
            el.sidebar.hidden = el.peoplePanel.hidden && el.chatPanel.hidden;
            document.body.classList.toggle('sidebar-hidden', el.sidebar.hidden);
            const split = !el.peoplePanel.hidden && !el.chatPanel.hidden;
            el.resizeY.hidden = !split;
            el.sidebar.classList.toggle('split', split);
            document.body.classList.remove('sheet-open');
        }
    }

    if (el.mobileSidebarToggle) {
        el.mobileSidebarToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleMobileSidebar();
        });
    }
    if (el.mobileSidebarClose) {
        el.mobileSidebarClose.addEventListener('click', closeMobileSidebar);
    }
    if (el.mobileSidebarBackdrop) {
        el.mobileSidebarBackdrop.addEventListener('click', closeMobileSidebar);
    }
    if (el.mobileSettingsBtn) {
        el.mobileSettingsBtn.addEventListener('click', () => {
            closeMobileSidebar();
            openSettings();
        });
    }

    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;

    window.addEventListener('touchstart', (e) => {
        if (!compact.matches || e.touches.length !== 1) return;
        const target = e.target;
        if (target.closest('input, textarea, select, range') ||
            (el.profilePopup && !el.profilePopup.hidden) ||
            (el.settingsModal && !el.settingsModal.hidden) ||
            (el.profileModal && !el.profileModal.hidden)) {
            touchStartTime = 0;
            return;
        }
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
    }, { passive: true });

    window.addEventListener('touchcancel', () => {
        touchStartTime = 0;
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
        if (!compact.matches || !touchStartTime) return;
        const touchEndX = e.changedTouches[0].clientX;
        const touchEndY = e.changedTouches[0].clientY;
        const diffX = touchEndX - touchStartX;
        const diffY = touchEndY - touchStartY;
        const elapsed = Date.now() - touchStartTime;
        touchStartTime = 0;

        if (elapsed > 600 || Math.abs(diffX) < 40 || Math.abs(diffY) > Math.abs(diffX) * 0.8) return;

        const isOpen = el.mobileSidebar && el.mobileSidebar.classList.contains('is-open');
        if (!isOpen) {
            if (touchStartX >= window.innerWidth - 50 && diffX < -40) {
                openMobileSidebar();
            }
        } else {
            if (diffX > 40) {
                closeMobileSidebar();
            }
        }
    }, { passive: true });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            for (const tile of state.tiles.values()) {
                if (tile.viewersPopover && tile.viewersPopover.classList.contains('is-open')) {
                    tile.viewersPopover.classList.remove('is-open');
                    if (tile.viewersBadge) tile.viewersBadge.classList.remove('is-active');
                    if (tile.caption) tile.caption.classList.remove('has-open-popover');
                }
            }
            if (document.body.classList.contains('mobile-sidebar-open')) {
                closeMobileSidebar();
                return;
            }
            if (document.body.classList.contains('sheet-open')) closeSheet();
        }
    });

    document.addEventListener('click', (event) => {
        for (const tile of state.tiles.values()) {
            if (tile.viewersPopover && tile.viewersPopover.classList.contains('is-open')) {
                if (!tile.viewersBadge?.contains(event.target) && !tile.viewersPopover?.contains(event.target)) {
                    tile.viewersPopover.classList.remove('is-open');
                    if (tile.viewersBadge) tile.viewersBadge.classList.remove('is-active');
                    if (tile.caption) tile.caption.classList.remove('has-open-popover');
                }
            }
        }
    });

    if (compact.matches) {
        if (el.chatPanel) el.chatPanel.hidden = true;
        if (el.toggleChat) el.toggleChat.setAttribute('aria-pressed', 'false');
    }

    compact.addEventListener('change', () => syncSidebarLayout());
    syncSidebarLayout();

    function loadLayout() {
        try {
            return JSON.parse(localStorage.getItem(LAYOUT_KEY)) || {};
        } catch (_) {
            return {};
        }
    }

    function saveLayout(patch) {
        try {
            localStorage.setItem(LAYOUT_KEY, JSON.stringify(Object.assign(loadLayout(), patch)));
        } catch (_) {
        }
    }

    function clampSidebar(width) {
        const max = Math.max(240, Math.min(640, window.innerWidth - 360));
        return Math.round(Math.min(Math.max(width, 220), max));
    }

    function setPeopleShare(ratio) {
        const clamped = Math.min(Math.max(ratio, 0.15), 0.85);
        document.body.style.setProperty('--people-flex', String(clamped));
        document.body.style.setProperty('--chat-flex', String(1 - clamped));
        return clamped;
    }

    function applyLayout() {
        const saved = loadLayout();
        if (saved.sidebar) {
            document.body.style.setProperty('--sidebar-w', clampSidebar(saved.sidebar) + 'px');
        }
        if (saved.peopleShare) setPeopleShare(saved.peopleShare);
    }

    function onDrag(handle, start) {
        handle.addEventListener('pointerdown', (event) => {
            if (event.button !== 0 && event.pointerType === 'mouse') return;
            event.preventDefault();
            const move = start(event);
            if (!move) return;

            try {
                handle.setPointerCapture(event.pointerId);
            } catch (_) {
            }
            handle.classList.add('dragging');
            document.body.classList.add('resizing');
            document.body.style.setProperty(
                '--resize-cursor',
                handle === el.resizeY ? 'row-resize' : 'col-resize'
            );

            const onMove = (e) => move.drag(e);
            const onUp = () => {
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                handle.removeEventListener('pointercancel', onUp);
                handle.classList.remove('dragging');
                document.body.classList.remove('resizing');
                move.done();
            };

            handle.addEventListener('pointermove', onMove);
            handle.addEventListener('pointerup', onUp);
            handle.addEventListener('pointercancel', onUp);
        });
    }

    onDrag(el.resizeX, (event) => {
        const startX = event.clientX;
        const startWidth = el.sidebar.getBoundingClientRect().width;
        return {
            drag: (e) =>
                document.body.style.setProperty(
                    '--sidebar-w',
                    clampSidebar(startWidth - (e.clientX - startX)) + 'px'
                ),
            done: () => saveLayout({ sidebar: el.sidebar.getBoundingClientRect().width }),
        };
    });

    onDrag(el.resizeY, (event) => {
        const startY = event.clientY;
        const peopleHeight = el.peoplePanel.getBoundingClientRect().height;
        const total = peopleHeight + el.chatPanel.getBoundingClientRect().height;
        if (total <= 0) return null;
        let share = peopleHeight / total;
        return {
            drag: (e) => {
                share = setPeopleShare((peopleHeight + (e.clientY - startY)) / total);
            },
            done: () => saveLayout({ peopleShare: share }),
        };
    });

    window.addEventListener('resize', () => {
        if (compact.matches) return;
        const width = el.sidebar.getBoundingClientRect().width;
        if (width) document.body.style.setProperty('--sidebar-w', clampSidebar(width) + 'px');
        if (activePopupAnchor && el.profilePopup && !el.profilePopup.hidden) {
            positionProfilePopup(activePopupAnchor);
        }
    });

    let localOfflineTimer = null;
    const LOCAL_OFFLINE_GRACE_MS = 25000;

    function showClosed(reason) {
        showReconnecting(false);
        el.closedReason.textContent = reason || 'A sala foi encerrada.';
        el.closed.hidden = false;
        teardown();
    }

    function teardown() {
        if (tornDown) return;
        tornDown = true;
        closeProfilePopup();
        closeMobileSidebar();
        toggleShareMenu(false);
        toggleCameraMenu(false);
        if (cameraDeviceChangeTimer) {
            clearTimeout(cameraDeviceChangeTimer);
            cameraDeviceChangeTimer = null;
        }
        if (navigator.mediaDevices && typeof navigator.mediaDevices.removeEventListener === 'function') {
            navigator.mediaDevices.removeEventListener('devicechange', onDeviceChange);
        }
        window.removeEventListener('resize', onCameraWindowResize);
        if (el.profileModal) el.profileModal.hidden = true;
        if (localOfflineTimer) {
            clearTimeout(localOfflineTimer);
            localOfflineTimer = null;
        }
        if (state.mesh) state.mesh.close();
        cleanUpCapture();
        cleanUpCamera();
        stopStream(state.micStream);
        vad.destroy();
        if (state.mixer) state.mixer.close();
        for (const trackSet of state.remoteVideoTracks.values()) {
            trackSet.clear();
        }
        state.remoteVideoTracks.clear();
        for (const trackSet of state.remoteAudioTracks.values()) {
            trackSet.clear();
        }
        state.remoteAudioTracks.clear();
        state.peerVoiceTracks.clear();
        for (const tile of state.tiles.values()) {
            if (tile.audio) {
                tile.audio.pause();
                tile.audio.srcObject = null;
                tile.audio.remove();
            }
            if (tile.video) tile.video.srcObject = null;
            if (tile.slot) tile.slot.remove();
        }
        state.tiles.clear();
        for (const audio of state.audios.values()) {
            audio.srcObject = null;
            audio.remove();
        }
        state.audios.clear();
        state.remote.clear();
        state.peerWatching.clear();
        lastBroadcastedWatching = null;
        state.peerVolumes.clear();
        state.streamVolumes.clear();
        state.signal = null;
        state.mesh = null;
        state.mixer = null;
        state.localStream = null;
        state.sharing = false;
        state.cameraOn = false;
        state.micOn = false;
        stopRoomApiHeartbeat();
    }

    function leaveForLobby() {
        if (leaving) return;
        leaving = true;
        showReconnecting(false);
        chime('left');
        sendRoomExitBeacon();
        if (state.signal) state.signal.leave();
        teardown();
        el.leaving.hidden = false;
        setTimeout(() => { location.href = './index.html'; }, LEAVE_DELAY_MS);
    }

    el.leave.addEventListener('click', leaveForLobby);

    window.addEventListener('pagehide', (event) => {
        if (event && event.persisted) return;
        if (isMobileDevice() && !leaving) return;
        if (leaving) return;
        sendRoomExitBeacon();
        if (state.signal) state.signal.leave();
    });

    window.addEventListener('offline', () => {
        if (tornDown || leaving) return;
        if (document.visibilityState === 'hidden') return;
        toast('Você está sem conexão. Reconectando…', 'bad');
        if (localOfflineTimer) clearTimeout(localOfflineTimer);
        localOfflineTimer = setTimeout(() => {
            if (!navigator.onLine && !tornDown && !leaving && document.visibilityState === 'visible') {
                showClosed('Desconectado: sua conexão de rede foi perdida.');
            }
        }, LOCAL_OFFLINE_GRACE_MS);
    });

    window.addEventListener('online', () => {
        if (localOfflineTimer) {
            clearTimeout(localOfflineTimer);
            localOfflineTimer = null;
        }
        if (!tornDown && !leaving) {
            toast('Conexão restabelecida');
            if (state.signal && state.signal.peer && !state.signal.peer.destroyed && state.signal.peer.disconnected) {
                try { state.signal.peer.reconnect(); } catch (_) { }
            }
        }
    });

    const onResume = () => {
        if (document.visibilityState !== 'visible' || tornDown || leaving) return;
        if (localOfflineTimer) {
            clearTimeout(localOfflineTimer);
            localOfflineTimer = null;
        }
        if (state.signal && state.signal.isHub && state.signal.code) {
            syncHostRoomStatus();
        }
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('pageshow', onResume);

    el.backToStart.addEventListener('click', leaveForLobby);

    function setStatus(text, kind) {
        el.status.textContent = text;
        toast(text, kind);
    }

    function toast(text, kind) {
        if (!text || !el.toasts) return;

        const existing = Array.from(el.toasts.querySelectorAll('.toast:not(.out)'));
        if (existing.some((node) => node.textContent === text)) {
            return;
        }

        el.toasts.textContent = '';

        const node = document.createElement('div');
        node.className = 'toast' + (kind ? ' toast-' + kind : '');
        node.textContent = text;
        el.toasts.appendChild(node);
        setTimeout(() => node.classList.add('out'), 3200);
        setTimeout(() => node.remove(), 3600);
    }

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

        const clearSliderAdjusting = () => {
            document.querySelectorAll('input[type="range"].is-adjusting').forEach((s) => s.classList.remove('is-adjusting'));
        };
        document.addEventListener('pointerup', clearSliderAdjusting, { passive: true });
        document.addEventListener('pointercancel', clearSliderAdjusting, { passive: true });
    }

    document.querySelectorAll('input[type="range"]:not(.theme-hue)').forEach(updateSliderFill);
    populateAudioDevices();

    window.__luna = { state, setSpeaking, updateSelfTiles, refreshPeerTiles };
})();
