(() => {
    const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const JOIN_TIMEOUT_MS = 20000;
    const HEARTBEAT_INTERVAL_MS = 3000;
    const HEARTBEAT_TIMEOUT_MS = 25000;
    const REJOIN_GRACE_MS = 3500;
    const BROKER_GIVE_UP_MS = 5 * 60 * 1000;
    const WAKE_GRACE_MS = 10000;
    const WS_PING_MS = 5000;
    const CHUNK_SIZE = 15000;
    const MAX_BUFFERED_AMOUNT = 4 * 1024 * 1024;
    const WAKE_EVENTS = [[document, 'visibilitychange'], [window, 'online'], [window, 'pageshow']];
    const BROKER_TROUBLE = ['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'];
    const RECONNECT_DELAYS_MS = [250, 1000, 3000, 8000, 20000];
    const PEER_FLAGS = ['sharing', 'camera', 'mic', 'deafened'];

    function randomCode(length = 6) {
        const bytes = new Uint32Array(length);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
    }

    function cleanName(name) {
        return String(name || '').trim().slice(0, 32) || 'Visitante';
    }

    function newMember(id, name, host) {
        const member = {
            id,
            name: cleanName(name),
            avatar: null,
            banner: null,
            host: !!host,
            screenTrackId: null,
            cameraTrackId: null,
            screenAudioTrackId: null,
            watching: [],
        };
        for (const flag of PEER_FLAGS) member[flag] = false;
        return member;
    }

    function statePatch(patch) {
        const out = {};
        if (!patch) return out;
        for (const flag of PEER_FLAGS) {
            if (typeof patch[flag] === 'boolean') out[flag] = patch[flag];
        }
        if ('name' in patch && patch.name) {
            out.name = cleanName(patch.name);
        }
        if ('avatar' in patch) {
            out.avatar = window.LunaProfile && window.LunaProfile.isAvatar(patch.avatar) ? patch.avatar : null;
        }
        if ('banner' in patch) {
            out.banner = window.LunaProfile && window.LunaProfile.isBanner(patch.banner) ? patch.banner : null;
        }
        if ('screenTrackId' in patch) {
            out.screenTrackId = typeof patch.screenTrackId === 'string' ? patch.screenTrackId : null;
        }
        if ('cameraTrackId' in patch) {
            out.cameraTrackId = typeof patch.cameraTrackId === 'string' ? patch.cameraTrackId : null;
        }
        if ('screenAudioTrackId' in patch) {
            out.screenAudioTrackId = typeof patch.screenAudioTrackId === 'string' ? patch.screenAudioTrackId : null;
        }
        if ('watching' in patch) {
            out.watching = Array.isArray(patch.watching)
                ? patch.watching.filter((id) => typeof id === 'string').slice(0, 50)
                : [];
        }
        return out;
    }

    function checkedPeer(p) {
        if (!window.LunaProfile || !window.LunaProfile.isAvatar(p.avatar)) p.avatar = null;
        if (!window.LunaProfile || !window.LunaProfile.isBanner(p.banner)) p.banner = null;
        if (!Array.isArray(p.watching)) p.watching = [];
        return p;
    }

    function signalError(type, message) {
        return Object.assign(new Error(message || 'Falha no servidor de sinalização.'), { type });
    }

    function brokerUrl(id, token) {
        const cfg = (window.ASTRA && window.ASTRA.peerServer) || {};
        const secure = cfg.secure !== false;
        const host = cfg.host || '0.peerjs.com';
        const port = cfg.port || (secure ? 443 : 80);
        let basePath = cfg.path || '/';
        if (!basePath.startsWith('/')) basePath = '/' + basePath;
        if (!basePath.endsWith('/')) basePath += '/';
        const key = cfg.key || 'peerjs';
        const protocol = secure ? 'wss://' : 'ws://';
        return `${protocol}${host}:${port}${basePath}peerjs?key=${encodeURIComponent(key)}&id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}&version=1.5.5`;
    }

    class DataLink {
        constructor(owner, peerId, connectionId, metadata = {}) {
            this.owner = owner;
            this.peer = peerId;
            this.connectionId = connectionId;
            this.metadata = metadata;
            this.open = false;
            this.closed = false;
            this._listeners = new Map();
            this._pendingCandidates = [];
            this._sendQueue = [];
            this._drainTimer = null;
            this._chunkSeq = 0;
            this._chunks = new Map();
            this.dc = null;
            this.pc = new RTCPeerConnection({
                iceServers: (window.ASTRA && window.ASTRA.iceServers) || [],
            });
            this._bindPeerConnection();
        }

        on(type, listener) {
            if (!this._listeners.has(type)) this._listeners.set(type, new Set());
            this._listeners.get(type).add(listener);
            if (type === 'open' && this.open) queueMicrotask(() => listener());
            return this;
        }

        removeAllListeners(type) {
            if (type) this._listeners.delete(type);
            else this._listeners.clear();
            return this;
        }

        _emit(type, value) {
            for (const listener of [...(this._listeners.get(type) || [])]) {
                try { listener(value); } catch (error) { console.error(error); }
            }
        }

        _bindPeerConnection() {
            this.pc.onicecandidate = (event) => {
                if (this.closed || !event.candidate || !event.candidate.candidate) return;
                const candidate = typeof event.candidate.toJSON === 'function'
                    ? event.candidate.toJSON()
                    : {
                        candidate: event.candidate.candidate,
                        sdpMid: event.candidate.sdpMid,
                        sdpMLineIndex: event.candidate.sdpMLineIndex,
                        usernameFragment: event.candidate.usernameFragment,
                    };
                this.owner._send({
                    type: 'CANDIDATE',
                    dst: this.peer,
                    payload: {
                        candidate,
                        type: 'data',
                        connectionId: this.connectionId,
                    },
                });
            };

            this.pc.ondatachannel = (event) => {
                if (this.closed || !event.channel) return;
                this._attachChannel(event.channel);
            };

            this.pc.onconnectionstatechange = () => {
                if (this.closed) return;
                const state = this.pc.connectionState;
                if (state === 'failed' || state === 'closed') this._finishClose('failed');
            };

            this.pc.oniceconnectionstatechange = () => {
                if (this.closed) return;
                const state = this.pc.iceConnectionState;
                if (state === 'failed' || state === 'closed') this._finishClose('failed');
            };
        }

        _attachChannel(channel) {
            this.dc = channel;
            try { channel.bufferedAmountLowThreshold = 256 * 1024; } catch (_) { }

            const onOpen = () => {
                if (this.closed || this.open) return;
                this.open = true;
                this._emit('open');
                this._drainQueue();
            };

            channel.onopen = onOpen;
            channel.onbufferedamountlow = () => this._drainQueue();
            channel.onmessage = (event) => this._handleRawMessage(event.data);
            channel.onclose = () => this._finishClose('closed');
            channel.onerror = (err) => {
                if (!this.closed) this._emit('error', err);
            };

            if (channel.readyState === 'open') queueMicrotask(onOpen);
        }

        async startOffer() {
            if (this.closed) return;
            try {
                const channel = this.pc.createDataChannel(this.connectionId, { ordered: true });
                this._attachChannel(channel);
                const offer = await this.pc.createOffer();
                if (this.closed) return;
                await this.pc.setLocalDescription(offer);
                if (this.closed) return;
                this.owner._send({
                    type: 'OFFER',
                    dst: this.peer,
                    payload: {
                        sdp: { type: offer.type, sdp: offer.sdp },
                        type: 'data',
                        connectionId: this.connectionId,
                        label: this.connectionId,
                        metadata: this.metadata,
                        reliable: true,
                        serialization: 'json',
                    },
                });
            } catch (err) {
                this._emit('error', err);
                this._finishClose('error');
            }
        }

        async handleOffer(payload) {
            if (this.closed || !payload || !payload.sdp) return;
            try {
                await this.pc.setRemoteDescription(payload.sdp);
                if (this.closed) return;
                await this._flushCandidates();
                const answer = await this.pc.createAnswer();
                if (this.closed) return;
                await this.pc.setLocalDescription(answer);
                if (this.closed) return;
                this.owner._send({
                    type: 'ANSWER',
                    dst: this.peer,
                    payload: {
                        sdp: { type: answer.type, sdp: answer.sdp },
                        type: 'data',
                        connectionId: this.connectionId,
                    },
                });
            } catch (err) {
                this._emit('error', err);
                this._finishClose('error');
            }
        }

        async handleAnswer(payload) {
            if (this.closed || !payload || !payload.sdp) return;
            try {
                await this.pc.setRemoteDescription(payload.sdp);
                if (this.closed) return;
                await this._flushCandidates();
            } catch (err) {
                this._emit('error', err);
            }
        }

        async handleCandidate(payload) {
            if (this.closed || !payload || !payload.candidate) return;
            if (!this.pc.remoteDescription) {
                this._pendingCandidates.push(payload.candidate);
                return;
            }
            try {
                await this.pc.addIceCandidate(payload.candidate);
            } catch (_) { }
        }

        async _flushCandidates() {
            const list = this._pendingCandidates.splice(0);
            for (const candidate of list) {
                if (this.closed) return;
                try {
                    await this.pc.addIceCandidate(candidate);
                } catch (_) { }
            }
        }

        _handleRawMessage(raw) {
            if (this.closed || typeof raw !== 'string') return;
            let parsed;
            try {
                parsed = JSON.parse(raw);
            } catch (_) {
                return;
            }
            if (parsed && typeof parsed === 'object' && parsed.__lunaChunk != null) {
                const key = parsed.__lunaChunk;
                let entry = this._chunks.get(key);
                if (!entry) {
                    if (this._chunks.size > 64) this._chunks.clear();
                    entry = { total: parsed.total, count: 0, parts: new Array(parsed.total) };
                    this._chunks.set(key, entry);
                }
                if (typeof parsed.i === 'number' && parsed.i >= 0 && parsed.i < entry.total && entry.parts[parsed.i] === undefined) {
                    entry.parts[parsed.i] = parsed.data;
                    entry.count += 1;
                }
                if (entry.count === entry.total) {
                    this._chunks.delete(key);
                    try {
                        this._emit('data', JSON.parse(entry.parts.join('')));
                    } catch (_) { }
                }
                return;
            }
            this._emit('data', parsed);
        }

        _drainQueue() {
            clearTimeout(this._drainTimer);
            this._drainTimer = null;
            if (this.closed || !this.dc || this.dc.readyState !== 'open') return;
            while (this._sendQueue.length > 0) {
                if ((this.dc.bufferedAmount || 0) >= MAX_BUFFERED_AMOUNT) {
                    this._drainTimer = setTimeout(() => this._drainQueue(), 50);
                    return;
                }
                const frame = this._sendQueue.shift();
                try {
                    this.dc.send(frame);
                } catch (_) {
                    this._finishClose('error');
                    return;
                }
            }
        }

        send(data) {
            if (this.closed || !this.open || !this.dc || this.dc.readyState !== 'open') {
                throw new Error('A conexão de sinalização está fechada.');
            }
            const encoded = JSON.stringify(data);
            if (encoded.length <= CHUNK_SIZE) {
                this._sendQueue.push(encoded);
            } else {
                const chunkId = ++this._chunkSeq;
                const total = Math.ceil(encoded.length / CHUNK_SIZE);
                for (let i = 0; i < total; i++) {
                    const slice = encoded.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
                    this._sendQueue.push(JSON.stringify({ __lunaChunk: chunkId, i, total, data: slice }));
                }
            }
            this._drainQueue();
        }

        _finishClose(reason = 'closed') {
            if (this.closed) return;
            this.closed = true;
            this.open = false;
            clearTimeout(this._drainTimer);
            this._drainTimer = null;
            this._sendQueue.length = 0;
            this._chunks.clear();
            this._pendingCandidates.length = 0;
            this.owner._removeLink(this);
            if (this.dc) {
                this.dc.onopen = this.dc.onmessage = this.dc.onclose = this.dc.onerror = this.dc.onbufferedamountlow = null;
                try { this.dc.close(); } catch (_) { }
                this.dc = null;
            }
            if (this.pc) {
                this.pc.onicecandidate = this.pc.ondatachannel = this.pc.onconnectionstatechange = this.pc.oniceconnectionstatechange = null;
                try { this.pc.close(); } catch (_) { }
            }
            this._emit('close', { reason });
        }

        close() {
            this._finishClose('closed');
        }
    }

    class BrokerPeer {
        constructor(id) {
            this.id = id;
            this.destroyed = false;
            this.disconnected = true;
            this._token = randomCode(16);
            this._socket = null;
            this._pingTimer = null;
            this._listeners = new Map();
            this._links = new Map();
            this._lostMessages = new Map();
            this._queuedOutbound = [];
            this._openOnce = false;
            this._connect();
        }

        on(type, listener) {
            if (!this._listeners.has(type)) this._listeners.set(type, new Set());
            this._listeners.get(type).add(listener);
            return this;
        }

        _emit(type, value) {
            for (const listener of [...(this._listeners.get(type) || [])]) {
                try { listener(value); } catch (error) { console.error(error); }
            }
        }

        _connect() {
            if (
                this.destroyed
                || (this._socket && (
                    this._socket.readyState === WebSocket.CONNECTING
                    || this._socket.readyState === WebSocket.OPEN
                ))
            ) return;

            let socket;
            try {
                socket = new WebSocket(brokerUrl(this.id, this._token));
            } catch (err) {
                this._emit('error', signalError('network', err.message));
                return;
            }
            this._socket = socket;

            socket.addEventListener('open', () => {
                if (this._socket !== socket || this.destroyed) return;
                this._schedulePing();
                const queued = this._queuedOutbound.splice(0);
                for (const message of queued) this._send(message);
            });

            socket.addEventListener('message', (event) => {
                if (this._socket === socket && !this.destroyed) this._onMessage(event.data);
            });

            socket.addEventListener('error', () => {
                if (this._socket === socket && !this.destroyed) {
                    this._emit('error', signalError('socket-error', 'Falha na conexão com o servidor de sinalização.'));
                }
            });

            socket.addEventListener('close', () => {
                if (this._socket !== socket) return;
                this._socket = null;
                clearTimeout(this._pingTimer);
                this._pingTimer = null;
                const wasConnected = !this.disconnected;
                this.disconnected = true;
                if (!this.destroyed) {
                    if (wasConnected || this._openOnce) this._emit('disconnected');
                    else this._emit('error', signalError('socket-closed', 'A conexão com o servidor de sinalização foi fechada.'));
                }
            });
        }

        _schedulePing() {
            clearTimeout(this._pingTimer);
            this._pingTimer = setTimeout(() => {
                if (this.destroyed || !this._socket || this._socket.readyState !== WebSocket.OPEN) return;
                try {
                    this._socket.send(JSON.stringify({ type: 'HEARTBEAT' }));
                } catch (_) {
                    return;
                }
                this._schedulePing();
            }, WS_PING_MS);
        }

        _send(message) {
            if (this.destroyed) return false;
            if (!this._socket || this._socket.readyState !== WebSocket.OPEN) {
                if (!this.disconnected || (this._socket && this._socket.readyState === WebSocket.CONNECTING)) {
                    this._queuedOutbound.push(message);
                }
                return false;
            }
            try {
                this._socket.send(JSON.stringify(message));
                return true;
            } catch (_) {
                return false;
            }
        }

        _onMessage(raw) {
            let message;
            try {
                message = JSON.parse(String(raw));
            } catch (_) {
                return;
            }
            const type = message.type;
            const payload = message.payload;
            const peerId = message.src;

            switch (type) {
                case 'OPEN':
                    this.disconnected = false;
                    this._openOnce = true;
                    this._emit('open', this.id);
                    break;
                case 'HEARTBEAT':
                    break;
                case 'ID-TAKEN':
                    this._emit('error', signalError('unavailable-id', `O identificador "${this.id}" já está em uso.`));
                    this._closeSocket();
                    break;
                case 'INVALID-KEY':
                    this._emit('error', signalError('invalid-key', 'Chave do servidor de sinalização inválida.'));
                    this._closeSocket();
                    break;
                case 'ERROR':
                    this._emit('error', signalError('server-error', payload && payload.msg ? payload.msg : 'Erro no servidor de sinalização.'));
                    break;
                case 'EXPIRE':
                    for (const link of [...this._links.values()]) {
                        if (link.peer === peerId && !link.open) link.close();
                    }
                    this._emit('error', signalError('peer-unavailable', `Não foi possível conectar ao par ${peerId}.`));
                    break;
                case 'LEAVE':
                    for (const link of [...this._links.values()]) {
                        if (link.peer === peerId && !link.open) link.close();
                    }
                    break;
                case 'OFFER': {
                    if (!payload || payload.type !== 'data' || !payload.connectionId) break;
                    const existing = this._links.get(payload.connectionId);
                    if (existing) existing.close();
                    const link = new DataLink(this, peerId, payload.connectionId, payload.metadata || {});
                    this._links.set(link.connectionId, link);
                    this._emit('connection', link);
                    void link.handleOffer(payload).then(() => {
                        const lost = this._lostMessages.get(link.connectionId);
                        if (lost) {
                            this._lostMessages.delete(link.connectionId);
                            for (const item of lost) this._dispatchLinkMessage(link, item);
                        }
                    });
                    break;
                }
                case 'ANSWER':
                case 'CANDIDATE': {
                    if (!payload || !payload.connectionId) break;
                    const link = this._links.get(payload.connectionId);
                    if (link) {
                        this._dispatchLinkMessage(link, message);
                    } else {
                        if (!this._lostMessages.has(payload.connectionId)) {
                            this._lostMessages.set(payload.connectionId, []);
                        }
                        this._lostMessages.get(payload.connectionId).push(message);
                    }
                    break;
                }
            }
        }

        _dispatchLinkMessage(link, message) {
            if (message.type === 'ANSWER') void link.handleAnswer(message.payload);
            else if (message.type === 'CANDIDATE') void link.handleCandidate(message.payload);
        }

        _removeLink(link) {
            if (this._links.get(link.connectionId) === link) {
                this._links.delete(link.connectionId);
            }
            this._lostMessages.delete(link.connectionId);
        }

        connect(targetId, options = {}) {
            const connectionId = 'dc_' + randomCode(16);
            const link = new DataLink(this, targetId, connectionId, options.metadata || {});
            this._links.set(connectionId, link);
            void link.startOffer();
            return link;
        }

        reconnect() {
            if (this.destroyed) return;
            this._connect();
        }

        _closeSocket() {
            clearTimeout(this._pingTimer);
            this._pingTimer = null;
            const socket = this._socket;
            this._socket = null;
            this.disconnected = true;
            if (socket && socket.readyState < WebSocket.CLOSING) {
                try { socket.close(); } catch (_) { }
            }
        }

        destroy() {
            if (this.destroyed) return;
            this.destroyed = true;
            this._queuedOutbound.length = 0;
            this._lostMessages.clear();
            for (const link of [...this._links.values()]) link.close();
            this._links.clear();
            this._closeSocket();
            this._emit('close');
        }
    }

    class Signal extends EventTarget {
        constructor() {
            super();
            this.code = null;
            this.selfId = null;
            this.hostId = null;
            this.isHub = false;
            this.roster = new Map();
            this.conns = new Map();
            this.left = false;
            this._hubListening = false;
            this._heartbeatInterval = null;
            this._memberLastSeen = new Map();
            this._rejoinTimers = new Map();
            this._hostLastSeen = 0;
            this._brokerGiveUpTimer = null;
            this._reconnectTimer = null;
            this._reconnectAttempts = 0;
            this._waitingForOnline = false;
            this._reconnecting = false;
        }

        _watchBroker(peer) {
            if (peer.__lunaWatched) return;
            peer.__lunaWatched = true;
            peer.on('disconnected', () => {
                if (this.left) return;
                this._scheduleReconnect(peer);
                this._armBrokerGiveUp(peer);
            });

            if (!this._onWake) {
                this._onWake = () => this._wake();
                for (const [target, type] of WAKE_EVENTS) target.addEventListener(type, this._onWake);
            }
        }

        _unwatchWake() {
            if (!this._onWake) return;
            for (const [target, type] of WAKE_EVENTS) target.removeEventListener(type, this._onWake);
            this._onWake = null;
        }

        _stopAll() {
            this.left = true;
            this._stopHeartbeat();
            this._cancelRejoinTimers();
            this._clearBrokerGiveUp();
            this._clearReconnectTimer();
            this._unwatchWake();
            if (this._onlineHandler) {
                window.removeEventListener('online', this._onlineHandler);
                this._onlineHandler = null;
            }
            this._waitingForOnline = false;
        }

        _destroyPeer() {
            const peer = this.peer;
            this.peer = null;
            if (peer) {
                try { peer.destroy(); } catch (_) { }
            }
        }

        _wake() {
            if (this.left || document.visibilityState === 'hidden') return;
            const now = Date.now();
            if (now - (this._lastWake || 0) < 1000) return;
            this._lastWake = now;
            const floor = now - HEARTBEAT_TIMEOUT_MS + WAKE_GRACE_MS;

            if (this.isHub) {
                for (const [id, seen] of this._memberLastSeen) {
                    if (seen < floor) this._memberLastSeen.set(id, floor);
                }
            } else if (this._hostLastSeen && this._hostLastSeen < floor) {
                this._hostLastSeen = floor;
            }
            this._checkHeartbeat();

            const peer = this.peer;
            if (peer && peer.disconnected && !peer.destroyed) {
                this._clearReconnectTimer();
                this._reconnectAttempts = 0;
                try {
                    peer.reconnect();
                } catch (_) {
                    this._scheduleReconnect(peer);
                }
            }
        }

        _clearReconnectTimer() {
            clearTimeout(this._reconnectTimer);
            this._reconnectTimer = null;
        }

        _clearBrokerGiveUp() {
            clearTimeout(this._brokerGiveUpTimer);
            this._brokerGiveUpTimer = null;
        }

        _roomLinkAlive() {
            if (this.isHub) {
                for (const conn of this.conns.values()) if (conn && conn.open) return true;
                return false;
            }
            return !!(this.conn && this.conn.open);
        }

        _armBrokerGiveUp(peer) {
            if (this._brokerGiveUpTimer) return;
            this._brokerGiveUpTimer = setTimeout(() => {
                this._brokerGiveUpTimer = null;
                if (this.left || !peer.disconnected || peer.destroyed) return;
                if (this._roomLinkAlive() || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) {
                    this._armBrokerGiveUp(peer);
                    return;
                }
                this._stopAll();
                this._destroyPeer();
                this.emit('closed', { reason: 'Desconectado: a conexão com o servidor de sinalização foi perdida.' });
            }, BROKER_GIVE_UP_MS);
        }

        _scheduleReconnect(peer) {
            if (this.left || this._reconnectTimer) return;

            if (!this._reconnecting && !this._roomLinkAlive()) {
                this._reconnecting = true;
                this.emit('reconnecting', {});
            }

            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                if (this._waitingForOnline) return;
                this._waitingForOnline = true;
                this._onlineHandler = () => {
                    this._onlineHandler = null;
                    this._waitingForOnline = false;
                    this._reconnectAttempts = 0;
                    this._scheduleReconnect(peer);
                };
                window.addEventListener('online', this._onlineHandler, { once: true });
                return;
            }

            const step = Math.min(this._reconnectAttempts, RECONNECT_DELAYS_MS.length - 1);
            const base = RECONNECT_DELAYS_MS[step];
            this._reconnectTimer = setTimeout(() => {
                this._reconnectTimer = null;
                if (this.left || peer.destroyed || !peer.disconnected) return;
                this._reconnectAttempts += 1;
                try {
                    peer.reconnect();
                } catch (_) {
                }
            }, base + Math.random() * base * 0.3);
        }

        _reconnected() {
            this._reconnectAttempts = 0;
            this._clearBrokerGiveUp();
            this._clearReconnectTimer();
            if (this._reconnecting) {
                this._reconnecting = false;
                this.emit('reconnected', {});
            }
        }

        emit(type, detail) {
            this.dispatchEvent(new CustomEvent(type, { detail }));
        }

        _reportError(err) {
            const brokerTrouble = err && BROKER_TROUBLE.includes(err.type);
            if (brokerTrouble && this.peer && this.peer.disconnected && !this.left) return;
            this.emit('error', err);
        }

        get self() {
            return this.roster.get(this.selfId);
        }

        others() {
            return Array.from(this.roster.values()).filter((p) => p.id !== this.selfId);
        }

        static async create(name) {
            let lastError = null;
            for (let attempt = 0; attempt < 5; attempt++) {
                const signal = new Signal();
                try {
                    return await signal._openHub(randomCode(), cleanName(name));
                } catch (err) {
                    lastError = err;
                    if (err && err.type === 'unavailable-id') continue;
                    if (attempt < 4 && err && (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed')) {
                        await new Promise((r) => setTimeout(r, 600));
                        continue;
                    }
                    throw err;
                }
            }
            throw lastError || new Error('Não foi possível criar a sala. Tente novamente.');
        }

        static async reclaim(code, name) {
            const roomCode = String(code || '').trim().toUpperCase();
            let lastError = null;
            for (let attempt = 0; attempt < 3; attempt++) {
                const signal = new Signal();
                try {
                    return await signal._openHub(roomCode, cleanName(name));
                } catch (err) {
                    lastError = err;
                    if (err && err.type === 'unavailable-id') {
                        return await Signal.join(roomCode, name);
                    }
                    if (attempt < 2 && err && (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed')) {
                        await new Promise((r) => setTimeout(r, 600));
                        continue;
                    }
                    throw err;
                }
            }
            throw lastError || new Error('Não foi possível recuperar a sala. Tente novamente.');
        }

        _openHub(code, name) {
            return new Promise((resolve, reject) => {
                const peer = new BrokerPeer(window.ASTRA.idPrefix + code);
                let settled = false;
                const timer = setTimeout(() => {
                    if (settled) return;
                    settled = true;
                    peer.destroy();
                    reject(new Error('O servidor de sinalização não respondeu.'));
                }, JOIN_TIMEOUT_MS);

                peer.on('open', (assignedId) => {
                    if (this._hubListening) {
                        this._reconnected();
                        return;
                    }
                    settled = true;
                    clearTimeout(timer);
                    const id = assignedId || peer.id;
                    this.peer = peer;
                    this.isHub = true;
                    this.code = code;
                    this.selfId = id;
                    this.hostId = id;
                    this.roster.set(id, {
                        id,
                        name,
                        sharing: false,
                        camera: false,
                        mic: false,
                        deafened: false,
                        avatar: window.LunaProfile ? window.LunaProfile.getAvatar() : null,
                        banner: window.LunaProfile ? window.LunaProfile.getBanner() : null,
                        host: true,
                        watching: [],
                    });
                    this._hubListening = true;
                    peer.on('connection', (conn) => this._acceptMember(conn));
                    this._watchBroker(peer);
                    peer.on('close', () => {
                        if (!this.left) this._handleHostLoss();
                    });
                    this._startHeartbeat();
                    resolve(this);
                });

                peer.on('error', (err) => {
                    if (settled) return this._reportError(err);
                    settled = true;
                    clearTimeout(timer);
                    peer.destroy();
                    reject(err);
                });
            });
        }

        _acceptMember(conn) {
            let opened = false;
            const onOpen = () => {
                if (opened || this.left) return;
                opened = true;
                const metadata = conn.metadata || {};
                const isRejoin = Boolean(metadata.rejoin && this.roster.has(conn.peer));

                if (!isRejoin && this.roster.size >= window.ASTRA.maxPeers) {
                    try { conn.send({ t: 'denied', reason: 'A sala está cheia.' }); } catch (_) { }
                    setTimeout(() => {
                        try { conn.close(); } catch (_) { }
                    }, 500);
                    return;
                }

                let member;
                if (isRejoin) {
                    member = this.roster.get(conn.peer);
                    if (metadata.name) member.name = cleanName(metadata.name);
                    Object.assign(member, statePatch(metadata));
                } else {
                    member = newMember(conn.peer, metadata.name, false);
                    Object.assign(member, statePatch(metadata));
                }

                this._cancelRejoinTimer(member.id);
                this.conns.set(member.id, conn);
                this.roster.set(member.id, member);
                this._memberLastSeen.set(member.id, Date.now());

                try {
                    conn.send({
                        t: 'welcome',
                        selfId: conn.peer,
                        hostId: this.selfId,
                        code: this.code,
                        peers: Array.from(this.roster.values()),
                    });
                } catch (_) { }

                if (!isRejoin) {
                    this._fanout({ t: 'joined', peer: member }, member.id);
                    this.emit('peer-joined', { peer: member });
                }
            };

            if (conn.open) queueMicrotask(onOpen);
            else conn.on('open', onOpen);

            conn.on('data', (msg) => this._onHubData(conn, msg));
            conn.on('close', () => this._memberConnectionLost(conn));
            conn.on('error', () => this._memberConnectionLost(conn));
        }

        _memberConnectionLost(conn) {
            const id = conn.peer;
            if (this.left || this.conns.get(id) !== conn || this._rejoinTimers.has(id)) return;
            this._rejoinTimers.set(id, setTimeout(() => {
                this._rejoinTimers.delete(id);
                if (this.conns.get(id) === conn) this._dropMember(id);
            }, REJOIN_GRACE_MS));
        }

        _cancelRejoinTimer(id) {
            clearTimeout(this._rejoinTimers.get(id));
            this._rejoinTimers.delete(id);
        }

        _cancelRejoinTimers() {
            for (const timer of this._rejoinTimers.values()) clearTimeout(timer);
            this._rejoinTimers.clear();
        }

        kick(targetId) {
            if (!this.isHub || !this.self?.host) {
                console.warn('[signal] Somente o anfitrião pode remover pessoas.');
                return;
            }
            if (!targetId || targetId === this.selfId) return;

            const target = this.roster.get(targetId);
            if (!target) return;

            const conn = this.conns.get(targetId);
            if (conn && conn.open) {
                try { conn.send({ t: 'kicked', reason: 'Você foi removido da sala pelo anfitrião.' }); } catch (_) { }
                setTimeout(() => {
                    try { conn.close(); } catch (_) { }
                }, 100);
            }

            this._dropMember(targetId);
        }

        _onHubData(conn, msg) {
            if (!msg || !this.roster.has(conn.peer)) return;
            this._memberLastSeen.set(conn.peer, Date.now());

            if (msg.t === 'ping') {
                if (conn && conn.open) {
                    try { conn.send({ t: 'pong' }); } catch (_) { }
                }
                return;
            }
            if (msg.t === 'pong') {
                return;
            }

            switch (msg.t) {
                case 'leave':
                    this._dropMember(conn.peer, 'left');
                    try { conn.close(); } catch (_) { }
                    break;
                case 'signal':
                    if (msg.to === this.selfId) this.emit('signal', { from: conn.peer, data: msg.data });
                    else this._sendTo(msg.to, { t: 'signal', from: conn.peer, data: msg.data });
                    break;
                case 'state': {
                    const patch = statePatch(msg.patch);
                    Object.assign(this.roster.get(conn.peer), patch);
                    this._fanout({ t: 'state', id: conn.peer, patch }, conn.peer);
                    this.emit('peer-state', { id: conn.peer, patch });
                    break;
                }
                case 'chat': {
                    const text = String(msg.text || '').slice(0, 500);
                    if (!text.trim()) break;
                    const member = this.roster.get(conn.peer);
                    const message = {
                        t: 'chat',
                        id: conn.peer,
                        name: member ? member.name : 'Visitante',
                        avatar: member ? member.avatar : null,
                        text,
                        at: Date.now(),
                    };
                    this._fanout(message);
                    this.emit('chat', message);
                    break;
                }
            }
        }

        _dropMember(id, reason = 'left') {
            this._cancelRejoinTimer(id);
            if (!this.conns.has(id) && !this.roster.has(id)) return;
            const member = this.roster.get(id);
            const name = member ? member.name : 'Uma pessoa';
            const conn = this.conns.get(id);
            this.conns.delete(id);
            if (conn) {
                try { conn.close(); } catch (_) { }
            }
            this.roster.delete(id);
            this._memberLastSeen.delete(id);
            this._fanout({ t: 'left', id, name, reason });
            this.emit('peer-left', { id, name, reason });
        }

        _sendTo(id, msg) {
            const conn = this.conns.get(id);
            if (conn && conn.open) {
                try { conn.send(msg); } catch (_) { }
            }
        }

        _fanout(msg, exceptId) {
            for (const [id, conn] of this.conns) {
                if (id !== exceptId && conn.open) {
                    try { conn.send(msg); } catch (_) { }
                }
            }
        }

        static join(code, name, attempts = 0) {
            const signal = new Signal();
            const roomCode = String(code || '').trim().toUpperCase();

            return new Promise((resolve, reject) => {
                const clientId = 'c-' + randomCode(16);
                const peer = new BrokerPeer(clientId);
                let settled = false;

                const settle = (fn, arg) => {
                    if (settled) return false;
                    settled = true;
                    clearTimeout(timer);
                    fn(arg);
                    return true;
                };

                const timer = setTimeout(() => {
                    if (settle(reject, new Error('A sala não respondeu. Confira o código e tente novamente.'))) {
                        peer.destroy();
                    }
                }, JOIN_TIMEOUT_MS);

                const hostId = window.ASTRA.idPrefix + roomCode;
                let opened = false;
                let currentConn = null;

                peer.on('open', () => {
                    if (opened) {
                        signal._reconnected();
                        return;
                    }
                    opened = true;
                    signal._watchBroker(peer);

                    const conn = peer.connect(hostId, {
                        metadata: {
                            name: cleanName(name),
                        },
                        reliable: true,
                    });

                    conn.on('data', (msg) => {
                        if (!msg || (!settled && conn !== currentConn)) return;
                        if (!settled && msg.t === 'welcome') {
                            signal._setupMember(peer, conn, msg, cleanName(name));
                            settle(resolve, signal);
                            return;
                        }
                        if (!settled && msg.t === 'denied') {
                            if (settle(reject, new Error(msg.reason || 'A sala recusou a conexão.'))) {
                                peer.destroy();
                            }
                            return;
                        }
                        signal._onMemberData(msg);
                    });

                    conn.on('close', () => {
                        if (conn !== currentConn) return;
                        const unavailable = Object.assign(
                            new Error('Não há uma sala com esse código ou o anfitrião a encerrou.'),
                            { type: 'peer-unavailable' },
                        );
                        const wasJoining = settle(reject, unavailable);
                        if (wasJoining) {
                            peer.destroy();
                        } else if (!signal.left) {
                            signal._handleHostLoss();
                        }
                    });

                    conn.on('error', (err) => {
                        if (conn !== currentConn) return;
                        if (!settled) {
                            if (settle(reject, err || new Error('Não foi possível conectar à sala.'))) {
                                peer.destroy();
                            }
                        } else if (!signal.left) {
                            signal._handleHostLoss();
                        }
                    });

                    currentConn = conn;
                });

                peer.on('error', (err) => {
                    if (settled) {
                        if (err && err.type === 'peer-unavailable' && signal._reachingFor) {
                            signal._reachingFor = null;
                            signal._handleHostLoss('unreachable');
                            return;
                        }
                        return signal._reportError(err);
                    }
                    if (
                        attempts < 2 &&
                        err &&
                        (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed')
                    ) {
                        settle(() => { }, null);
                        try { peer.destroy(); } catch (_) { }
                        setTimeout(() => {
                            Signal.join(code, name, attempts + 1).then(resolve, reject);
                        }, 600);
                        return;
                    }
                    const friendly =
                        err && err.type === 'peer-unavailable'
                            ? Object.assign(new Error('Não há uma sala com esse código. Ela pode ter expirado.'), { type: 'peer-unavailable' })
                            : err;
                    if (settle(reject, friendly)) peer.destroy();
                    else signal.emit('error', err);
                });
            });
        }

        _setupMember(peer, conn, welcome, name) {
            this.peer = peer;
            this.conn = conn;
            this.isHub = false;
            this.code = welcome.code;
            this.selfId = welcome.selfId;
            this.hostId = welcome.hostId;
            for (const p of welcome.peers) this.roster.set(p.id, checkedPeer(p));
            this.roster.set(this.selfId, newMember(this.selfId, name, false));
            this._hostLastSeen = Date.now();
            this._startHeartbeat();
            this._hubListening = true;
            peer.on('connection', (c) => this._acceptMember(c));
            this._watchBroker(peer);
        }

        _onMemberData(msg) {
            this._hostLastSeen = Date.now();

            if (msg.t === 'ping') {
                if (this.conn && this.conn.open) {
                    try { this.conn.send({ t: 'pong' }); } catch (_) { }
                }
                return;
            }
            if (msg.t === 'pong') {
                return;
            }

            switch (msg.t) {
                case 'joined':
                    this.roster.set(msg.peer.id, msg.peer);
                    this.emit('peer-joined', { peer: msg.peer });
                    break;
                case 'left': {
                    const leftMember = this.roster.get(msg.id);
                    const leftName = msg.name || (leftMember ? leftMember.name : 'Uma pessoa');
                    this.roster.delete(msg.id);
                    this.emit('peer-left', { id: msg.id, name: leftName, reason: msg.reason || 'left' });
                    break;
                }
                case 'signal':
                    this.emit('signal', { from: msg.from, data: msg.data });
                    break;
                case 'state': {
                    const peer = this.roster.get(msg.id);
                    const patch = statePatch(msg.patch);
                    if (peer) Object.assign(peer, patch);
                    this.emit('peer-state', { id: msg.id, patch });
                    break;
                }
                case 'chat':
                    this.emit('chat', msg);
                    break;
                case 'closed':
                    this._stopAll();
                    this._destroyPeer();
                    this.emit('closed', { reason: msg.reason || 'O anfitrião encerrou a sala.' });
                    break;
                case 'kicked':
                    this._stopAll();
                    this.emit('kicked', { reason: msg.reason || 'Você foi removido da sala pelo anfitrião.' });
                    if (this.conn) {
                        try { this.conn.close(); } catch (_) { }
                        this.conn = null;
                    }
                    if (this.peer) {
                        try { this.peer.destroy(); } catch (_) { }
                        this.peer = null;
                    }
                    break;
                case 'migrate-host':
                    this._handleHostMigration(msg.newHostId, msg.oldHostId);
                    break;
                case 'welcome':
                    this._applyWelcome(msg);
                    break;
            }
        }

        _applyWelcome(msg) {
            if (msg.hostId) this.hostId = msg.hostId;
            const incoming = new Map();
            for (const p of Array.isArray(msg.peers) ? msg.peers : []) {
                if (!p || typeof p.id !== 'string' || p.id === this.selfId) continue;
                incoming.set(p.id, checkedPeer(p));
            }

            for (const [id, member] of Array.from(this.roster)) {
                if (id === this.selfId || incoming.has(id)) continue;
                this.roster.delete(id);
                this.emit('peer-left', { id, name: member.name, reason: 'left' });
            }

            for (const [id, p] of incoming) {
                const known = this.roster.get(id);
                if (known) {
                    Object.assign(known, p);
                    this.emit('peer-state', { id, patch: p });
                } else {
                    this.roster.set(id, p);
                    this.emit('peer-joined', { peer: p });
                }
            }
        }

        _handleHostLoss(reason = 'left') {
            if (this.left || this.isHub) return;

            const oldHostId = this.hostId;
            if (oldHostId === this.selfId) return;

            if (!this.roster.has(this.selfId)) {
                this.roster.set(this.selfId, newMember(this.selfId, 'Visitante', false));
            }

            if (this._findingHost) return;
            this._findingHost = true;
            try {
                this._dropOldHost(oldHostId, reason);
                this._electFromRoster(oldHostId);
            } finally {
                this._findingHost = false;
            }
        }

        _dropOldHost(oldHostId, reason) {
            if (!oldHostId || oldHostId === this.selfId || !this.roster.has(oldHostId)) return;
            const oldHost = this.roster.get(oldHostId);
            this.roster.delete(oldHostId);
            this.emit('peer-left', { id: oldHostId, name: oldHost ? oldHost.name : 'O anfitrião', reason });
        }

        _electFromRoster(oldHostId) {
            const remaining = Array.from(this.roster.values()).filter((peer) => peer.id !== oldHostId);
            if (remaining.length === 0) {
                this._stopAll();
                this._destroyPeer();
                this.emit('closed', { reason: 'Todas as pessoas saíram da sala.' });
                return;
            }
            const candidates = remaining.slice().sort((a, b) => a.id.localeCompare(b.id));
            this._handleHostMigration(candidates[0].id, oldHostId);
        }

        _handleHostMigration(newHostId, oldHostId) {
            if (this.left) return;

            if (oldHostId && oldHostId !== this.selfId && this.roster.has(oldHostId)) {
                const oldHost = this.roster.get(oldHostId);
                const oldHostName = oldHost ? oldHost.name : 'O anfitrião';
                this.roster.delete(oldHostId);
                this.emit('peer-left', { id: oldHostId, name: oldHostName, reason: 'host-migration' });
            }

            if (this.conn) {
                const oldConn = this.conn;
                this.conn = null;
                try {
                    if (typeof oldConn.removeAllListeners === 'function') {
                        oldConn.removeAllListeners('close');
                        oldConn.removeAllListeners('error');
                    }
                    oldConn.onclose = null;
                    oldConn.onerror = null;
                    oldConn.close();
                } catch (_) { }
            }

            if (newHostId === this.selfId) {
                this._promoteToHub();
            } else {
                this._reconnectToNewHost(newHostId);
            }
        }

        _promoteToHub() {
            if (this.isHub) return;
            this.isHub = true;
            this.hostId = this.selfId;
            this._hostLastSeen = 0;

            const now = Date.now();
            for (const [id, peer] of this.roster) {
                peer.host = (id === this.selfId);
                if (id !== this.selfId) {
                    this._memberLastSeen.set(id, now);
                }
            }

            if (this.conn) {
                const oldConn = this.conn;
                this.conn = null;
                try {
                    if (typeof oldConn.removeAllListeners === 'function') {
                        oldConn.removeAllListeners('close');
                        oldConn.removeAllListeners('error');
                    }
                    oldConn.onclose = null;
                    oldConn.onerror = null;
                    oldConn.close();
                } catch (_) { }
            }

            if (this.peer && !this._hubListening) {
                this._hubListening = true;
                this.peer.on('connection', (conn) => this._acceptMember(conn));
            }

            this._startHeartbeat();

            const me = this.roster.get(this.selfId);
            this.emit('host-changed', { hostId: this.selfId, hostName: me ? me.name : 'Você' });
        }

        _reconnectToNewHost(newHostId, { quiet = false } = {}) {
            this.isHub = false;
            this.hostId = newHostId;
            this._reachingFor = newHostId;
            this._hostLastSeen = Date.now();
            this._startHeartbeat();

            for (const [id, peer] of this.roster) {
                peer.host = (id === newHostId);
            }

            if (this.conn) {
                try { this.conn.close(); } catch (_) { }
                this.conn = null;
            }

            const me = this.roster.get(this.selfId);

            const connectToHost = () => {
                if (this.left || this.isHub || !this.peer || this.peer.destroyed) return;
                const conn = this.peer.connect(newHostId, {
                    metadata: {
                        name: me ? me.name : 'Visitante',
                        rejoin: true,
                        sharing: me ? me.sharing : false,
                        mic: me ? me.mic : false,
                        deafened: me ? me.deafened : false,
                    },
                    reliable: true,
                });

                let opened = false;
                const onOpen = () => {
                    if (opened || this.left || this.isHub) return;
                    opened = true;
                    this.conn = conn;
                    this._reachingFor = null;
                    if (me) {
                        this.setState({
                            avatar: me.avatar || null,
                            banner: me.banner || null,
                            camera: !!me.camera,
                            screenTrackId: me.screenTrackId || null,
                            cameraTrackId: me.cameraTrackId || null,
                            screenAudioTrackId: me.screenAudioTrackId || null,
                            watching: Array.isArray(me.watching) ? me.watching : [],
                        });
                    }
                };

                if (conn.open) queueMicrotask(onOpen);
                else conn.on('open', onOpen);

                conn.on('data', (msg) => {
                    if (!msg) return;
                    this._onMemberData(msg);
                });

                conn.on('close', () => {
                    if (!this.left && this.hostId === newHostId) {
                        this._handleHostLoss();
                    }
                });

                conn.on('error', (err) => {
                    console.warn('[signal] reconnect to host error', err);
                });
            };

            setTimeout(connectToHost, 350);

            if (quiet) return;
            const newHost = this.roster.get(newHostId);
            this.emit('host-changed', { hostId: newHostId, hostName: newHost ? newHost.name : 'Participante' });
        }

        _startHeartbeat() {
            this._stopHeartbeat();
            const check = () => this._checkHeartbeat();
            try {
                if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
                    const blob = new Blob([
                        `let t; self.onmessage = (e) => { if (e.data === 'start') t = setInterval(() => self.postMessage(1), ${HEARTBEAT_INTERVAL_MS}); else if (t) clearInterval(t); };`,
                    ], { type: 'application/javascript' });
                    const url = URL.createObjectURL(blob);
                    const worker = new Worker(url);
                    URL.revokeObjectURL(url);
                    worker.onmessage = () => check();
                    worker.postMessage('start');
                    this._heartbeatWorker = worker;
                    return;
                }
            } catch (_) { }
            this._heartbeatInterval = setInterval(check, HEARTBEAT_INTERVAL_MS);
        }

        _stopHeartbeat() {
            if (this._heartbeatWorker) {
                try {
                    this._heartbeatWorker.postMessage('stop');
                    this._heartbeatWorker.terminate();
                } catch (_) { }
                this._heartbeatWorker = null;
            }
            if (this._heartbeatInterval) {
                clearInterval(this._heartbeatInterval);
                this._heartbeatInterval = null;
            }
        }

        _checkHeartbeat() {
            if (this.left) {
                this._stopHeartbeat();
                return;
            }

            const now = Date.now();
            if (this.isHub) {
                for (const [id, conn] of this.conns) {
                    if (id === this.selfId) continue;
                    const isOpen = conn && conn.open;
                    if (isOpen) {
                        try { conn.send({ t: 'ping' }); } catch (_) { }
                    }
                    const elapsed = now - (this._memberLastSeen.get(id) || now);
                    if (!isOpen && elapsed > REJOIN_GRACE_MS) {
                        console.warn(`[signal] Member ${id} timed out (open: ${isOpen}, elapsed: ${elapsed}ms)`);
                        try { conn.close(); } catch (_) { }
                        this._dropMember(id, 'timeout');
                    }
                }
                for (const [id] of this.roster) {
                    if (id === this.selfId) continue;
                    if (!this.conns.has(id)) {
                        const lastSeen = this._memberLastSeen.get(id) || 0;
                        if (!lastSeen || now - lastSeen > REJOIN_GRACE_MS) {
                            console.warn(`[signal] Member ${id} in roster without active connection timed out`);
                            this._dropMember(id, 'timeout');
                        }
                    }
                }
            } else {
                const isHostOpen = this.conn && this.conn.open;
                if (isHostOpen) {
                    try { this.conn.send({ t: 'ping' }); } catch (_) { }
                }
                const hostElapsed = this._hostLastSeen ? now - this._hostLastSeen : 0;
                if (hostElapsed > HEARTBEAT_TIMEOUT_MS && !isHostOpen) {
                    console.warn(`[signal] Host ${this.hostId} timed out after ${hostElapsed}ms (open: ${isHostOpen})`);
                    this._handleHostLoss('timeout');
                }
            }
            this.emit('heartbeat', { now });
        }

        send(to, data) {
            if (this.isHub) this._sendTo(to, { t: 'signal', from: this.selfId, data });
            else if (this.conn && this.conn.open) {
                try { this.conn.send({ t: 'signal', to, data }); } catch (_) { }
            }
        }

        setState(patch) {
            const clean = statePatch(patch);
            const me = this.roster.get(this.selfId);
            if (me) Object.assign(me, clean);
            if (this.isHub) this._fanout({ t: 'state', id: this.selfId, patch: clean });
            else if (this.conn && this.conn.open) {
                try { this.conn.send({ t: 'state', patch: clean }); } catch (_) { }
            }
        }

        chat(text) {
            const body = String(text || '').slice(0, 500);
            if (!body.trim()) return;
            if (this.isHub) {
                const me = this.self || { name: 'Anfitrião' };
                const message = {
                    t: 'chat',
                    id: this.selfId,
                    name: me.name,
                    avatar: me.avatar || null,
                    text: body,
                    at: Date.now(),
                };
                this._fanout(message);
                this.emit('chat', message);
            } else if (this.conn && this.conn.open) {
                try { this.conn.send({ t: 'chat', text: body }); } catch (_) { }
            }
        }

        leave() {
            this._stopAll();
            if (this.isHub) {
                const others = this.others();
                if (others.length === 0) {
                    this._fanout({ t: 'closed', reason: 'A sala foi encerrada.' });
                } else {
                    const candidates = others.slice().sort((a, b) => a.id.localeCompare(b.id));
                    const nextHost = candidates[0];
                    this._fanout({ t: 'migrate-host', newHostId: nextHost.id, oldHostId: this.selfId });
                }
            } else if (this.conn && this.conn.open) {
                try {
                    this.conn.send({ t: 'leave' });
                } catch (_) { }
            }
            if (this.conn) {
                try { this.conn.close(); } catch (_) { }
                this.conn = null;
            }
            const p = this.peer;
            this.peer = null;
            if (p) {
                setTimeout(() => {
                    try { p.destroy(); } catch (_) { }
                }, 150);
            }
        }
    }

    window.Signal = Signal;
})();
