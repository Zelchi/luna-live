(() => {
    const Q = window.LunaQuality;
    const VIDEO_CODEC = /^a=rtpmap:(\d+) (VP8|VP9|AV1|H264|H265)\/90000/i;

    function withStartBitrate(sdp, kbps) {
        if (!kbps) return sdp;
        const eol = sdp.indexOf('\r\n') === -1 ? '\n' : '\r\n';
        const lines = sdp.split(/\r?\n/);

        let inVideo = false;
        const videoPayloads = new Map();
        const hasFmtp = new Set();
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].startsWith('m=')) inVideo = lines[i].startsWith('m=video');
            if (!inVideo) continue;
            const codec = lines[i].match(VIDEO_CODEC);
            if (codec) videoPayloads.set(codec[1], i);
            const fmtp = lines[i].match(/^a=fmtp:(\d+) /);
            if (fmtp) hasFmtp.add(fmtp[1]);
        }
        if (!videoPayloads.size) return sdp;

        const param = 'x-google-start-bitrate=' + Math.round(kbps);
        const out = [];
        for (const line of lines) {
            const fmtp = line.match(/^a=fmtp:(\d+) /);
            if (fmtp && videoPayloads.has(fmtp[1]) && line.indexOf('x-google-start-bitrate') === -1) {
                out.push(line + ';' + param);
                continue;
            }
            out.push(line);
            const codec = line.match(VIDEO_CODEC);
            if (codec && !hasFmtp.has(codec[1])) out.push('a=fmtp:' + codec[1] + ' ' + param);
        }
        return out.join(eol);
    }

    function plainDescription(description, startKbps) {
        return { type: description.type, sdp: withStartBitrate(description.sdp, startKbps) };
    }

    function fingerprintOf(sdp) {
        const match = /^a=fingerprint:(.+)$/m.exec(sdp || '');
        return match ? match[1].trim() : null;
    }

    function plainCandidate(candidate) {
        if (typeof candidate.toJSON === 'function') return candidate.toJSON();
        return {
            candidate: candidate.candidate,
            sdpMid: candidate.sdpMid,
            sdpMLineIndex: candidate.sdpMLineIndex,
            usernameFragment: candidate.usernameFragment,
        };
    }

    const DISCONNECT_GRACE_MS = 4000;

    const ADAPTATION_INTERVAL_MS = 2000;

    function getTrackShortEdge(track) {
        const s = track && typeof track.getSettings === 'function' ? track.getSettings() : null;
        if (s && s.height && s.width) return Math.min(s.height, s.width);
        return (s && s.height) || 0;
    }

    const VIDEO_CODEC_ORDER = ['video/H264', 'video/VP8', 'video/VP9', 'video/AV1'];

    let orderedCodecs;
    function preferredCodecs() {
        if (orderedCodecs !== undefined) return orderedCodecs;
        const caps = window.RTCRtpSender && RTCRtpSender.getCapabilities
            ? RTCRtpSender.getCapabilities('video')
            : null;
        if (!caps || !caps.codecs) return (orderedCodecs = null);
        const rank = (codec) => {
            const i = VIDEO_CODEC_ORDER.indexOf(codec.mimeType);
            return i === -1 ? VIDEO_CODEC_ORDER.length : i;
        };
        orderedCodecs = caps.codecs
            .map((codec, index) => ({ codec, index }))
            .sort((a, b) => rank(a.codec) - rank(b.codec) || a.index - b.index)
            .map((entry) => entry.codec);
        return orderedCodecs;
    }

    function preferCodecs(transceiver) {
        const codecs = preferredCodecs();
        if (!codecs || !transceiver || typeof transceiver.setCodecPreferences !== 'function') return;
        try {
            transceiver.setCodecPreferences(codecs);
        } catch (_) {
        }
    }

    function sameIds(a, b) {
        if (a === b) return true;
        if (!a || !b || a.size !== b.size) return false;
        for (const id of a) if (!b.has(id)) return false;
        return true;
    }

    function iceServerKey(servers) {
        return JSON.stringify((Array.isArray(servers) ? servers : [])
            .map((server) => ({
                urls: [...new Set((Array.isArray(server?.urls) ? server.urls : [server?.urls])
                    .filter((url) => typeof url === 'string'))].sort(),
                username: server?.username || '',
                credential: server?.credential || '',
                credentialType: server?.credentialType || 'password',
            }))
            .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
    }

    function sameIceServers(left, right) {
        return iceServerKey(left) === iceServerKey(right);
    }

    const ROLES = ['screen', 'camera', 'screen-audio', 'voice'];

    class Mesh extends EventTarget {
        constructor({ selfId, signal, iceServers, roleOf, fluidity = true, packetPriority = true }) {
            super();
            this.selfId = selfId;
            this.roleOf = typeof roleOf === 'function' ? roleOf : () => null;
            this.signal = signal;
            this.iceServers = iceServers;
            this.peers = new Map();
            this.signalQueues = new Map();
            this.localStream = null;
            this.maxVideoBitrate = 3500000;
            this.maxVideoFramerate = 30;
            this.maxVideoHeight = Infinity;
            this.degradationPreference = 'maintain-framerate-and-resolution';
            this.fluidity = Boolean(fluidity);
            this.packetPriority = Boolean(packetPriority);
            this._adaptationTimer = null;
            this._adapting = false;
            this.screenViewers = null;
            this.governor = new Q.MachineGovernor();
            this._staticFloors = new WeakMap();
            this.playoutProfile = 'balanced';
            this.closing = false;
            this._iceTimer = null;
            void this._refreshIce();
        }

        emit(type, detail) {
            this.dispatchEvent(new CustomEvent(type, { detail }));
        }

        add(id) {
            if (this.peers.has(id)) return this.peers.get(id);

            const pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' });
            const peer = {
                id,
                pc,
                polite: this.selfId < id,
                makingOffer: false,
                ignoreOffer: false,
                settingRemoteAnswer: false,
                slots: [],
                boundTracks: new WeakSet(),
                recoverTimer: null,
                closed: false,
                sentRoles: null,
                remoteRoles: null,
                rolesPending: false,
                pendingCandidates: [],
                screenDemand: null,
                receiverReport: null,
                receivePressure: new Q.PressureAdapter(),
                transportBudget: new Q.TransportBudget(window.ASTRA.maxUploadBitrate),
                receiveOverloaded: false,
                audioPrevious: new Map(),
                audioReserve: 192000,
            };
            this.peers.set(id, peer);
            this._reapplyEncoding();

            pc.onnegotiationneeded = async () => {
                try {
                    peer.makingOffer = true;
                    await pc.setLocalDescription();
                    if (this.closing || peer.closed || this.peers.get(id) !== peer) return;
                    this.signal.send(id, { description: plainDescription(pc.localDescription, 1500) });
                    this._announceRoles(peer);
                } catch (err) {
                    console.warn('[mesh] negotiation failed', err);
                } finally {
                    peer.makingOffer = false;
                }
            };

            pc.onicecandidate = ({ candidate }) => {
                if (candidate) this.signal.send(id, { candidate: plainCandidate(candidate) });
            };

            pc.ontrack = ({ track, streams }) => {
                const stream = streams[0];
                if (!stream) return;
                this._applyPlayout();
                this.emit('stream', { id, stream, track });
                if (peer.boundTracks.has(track)) return;
                peer.boundTracks.add(track);
                track.addEventListener('ended', () => this.emit('trackended', { id, track }));
                track.addEventListener('mute', () => this.emit('trackmuted', { id, track }));
                track.addEventListener('unmute', () => this.emit('trackunmuted', { id, track }));
            };

            pc.onconnectionstatechange = () => {
                if (peer.closed) return;
                const state = pc.connectionState;
                this.emit('connectionstate', { id, state });
                clearTimeout(peer.recoverTimer);
                if (state === 'failed') {
                    pc.restartIce();
                } else if (state === 'connected') {
                    for (const slot of peer.slots) slot.controller.invalidate();
                    this._reapplyEncoding();
                } else if (state === 'disconnected') {
                    peer.recoverTimer = setTimeout(() => {
                        if (!peer.closed && pc.connectionState === 'disconnected') pc.restartIce();
                    }, DISCONNECT_GRACE_MS);
                }
            };

            this._sync(peer);
            return peer;
        }

        remove(id) {
            const peer = this.peers.get(id);
            if (!peer) return;
            peer.closed = true;
            clearTimeout(peer.recoverTimer);
            for (const slot of peer.slots) {
                slot.controller.close();
                clearTimeout(slot.warmupTimer);
                if (slot.sendTrack && slot.sendTrack !== slot.track) slot.sendTrack.stop();
            }
            try {
                peer.pc.close();
            } catch (_) {
            }
            this.peers.delete(id);
            this._reapplyEncoding();
            this._checkAdaptationState();
        }

        close() {
            this.closing = true;
            this._stopAdaptation();
            clearTimeout(this._iceTimer);
            for (const id of Array.from(this.peers.keys())) this.remove(id);
            this.signalQueues.clear();
        }

        videoTracksFor(id) {
            const peer = this.peers.get(id);
            if (!peer) return [];
            return peer.pc
                .getReceivers()
                .map((receiver) => receiver.track)
                .filter((track) => track && track.kind === 'video' && track.readyState === 'live');
        }

        tracksByRole(id) {
            const peer = this.peers.get(id);
            if (!peer || !peer.remoteRoles) return null;
            const out = { screen: null, camera: null, voice: null, 'screen-audio': null };
            for (const transceiver of peer.pc.getTransceivers()) {
                const role = transceiver.mid && peer.remoteRoles[transceiver.mid];
                const track = role && transceiver.receiver.track;
                if (track && track.readyState === 'live') out[role] = track;
            }
            return out;
        }

        restart(id) {
            if (!this.peers.has(id)) return;
            const demand = this.peers.get(id).screenDemand;
            this.remove(id);
            this.add(id).screenDemand = demand;
            this._reapplyEncoding();
            this.emit('reset', { id });
        }

        async framesReceived(id, track) {
            const peer = this.peers.get(id);
            if (!peer || !track) return null;
            const receiver = peer.pc.getReceivers().find((r) => r.track === track);
            if (!receiver) return null;
            try {
                for (const report of (await receiver.getStats()).values()) {
                    if (report.type === 'inbound-rtp' && report.kind === 'video') {
                        return typeof report.framesReceived === 'number' ? report.framesReceived : null;
                    }
                }
            } catch (_) {
            }
            return null;
        }

        async receiverStats(id, track) {
            const peer = this.peers.get(id);
            const receiver = peer?.pc.getReceivers().find((item) => item.track === track);
            if (!receiver) return null;
            for (const report of (await receiver.getStats()).values()) {
                if (report.type === 'inbound-rtp' && (report.kind || report.mediaType) === 'video') return report;
            }
            return null;
        }

        setPlayoutProfile(profile) {
            this.playoutProfile = Object.hasOwn(Q.playoutProfiles, profile) ? profile : 'balanced';
            this._applyPlayout();
        }

        _applyPlayout() {
            for (const peer of this.peers.values()) {
                for (const transceiver of peer.pc.getTransceivers()) {
                    if (['screen', 'screen-audio'].includes(peer.remoteRoles?.[transceiver.mid])) {
                        Q.applyPlayout(transceiver.receiver, this.playoutProfile);
                    }
                }
            }
        }

        setIceServers(iceServers) {
            if (!Array.isArray(iceServers) || sameIceServers(this.iceServers, iceServers)) return false;
            this.iceServers = iceServers;
            for (const peer of this.peers.values()) {
                try {
                    peer.pc.setConfiguration({ ...peer.pc.getConfiguration(), iceServers });
                    if (['new', 'checking', 'failed'].includes(peer.pc.iceConnectionState)) peer.pc.restartIce();
                } catch (_) { }
            }
            return true;
        }

        async _refreshIce() {
            if (this.closing || this._iceRefreshing || !this.signal.peer?.mediaConfigAvailable) return;
            this._iceRefreshing = true;
            let refresh = true;
            let delay = 30000;
            try {
                const config = await this.signal.peer.mediaConfig();
                if (this.closing) return;
                if (Array.isArray(config?.iceServers)) this.setIceServers(config.iceServers);
                if (config?.expiresAt) delay = Math.max(30000, config.expiresAt - Date.now() - 600000);
                else refresh = false;
                this._iceFailures = 0;
            } catch (err) {
                if (!this._iceFailures) {
                    console.warn('[media] ICE configuration unavailable; using configured defaults:', err.message);
                }
                this._iceFailures = (this._iceFailures || 0) + 1;
                delay = Math.min(30000, 1000 * 2 ** Math.min(5, this._iceFailures));
            } finally {
                this._iceRefreshing = false;
            }
            if (!this.closing && refresh) this._iceTimer = setTimeout(() => void this._refreshIce(), delay);
        }

        refreshIce() {
            clearTimeout(this._iceTimer);
            void this._refreshIce();
        }

        setLocalStream(stream) {
            this.localStream = stream;
            this.publish();
        }

        publish() {
            for (const peer of this.peers.values()) this._sync(peer);
            this._checkAdaptationState();
        }

        setMaxVideoBitrate(bitrate, maxFramerate, maxHeight = null) {
            this.maxVideoBitrate = bitrate;
            if (maxFramerate) this.maxVideoFramerate = maxFramerate;
            this.maxVideoHeight = maxHeight || Infinity;
            this._staticFloors = new WeakMap();
            this._reapplyEncoding();
        }

        setDegradationPreference(preference) {
            this.degradationPreference = preference;
            this._reapplyEncoding();
        }

        setFluidity(fluidity) {
            const on = Boolean(fluidity);
            if (this.fluidity === on) return;
            this.fluidity = on;
            this._reapplyEncoding();
            this._checkAdaptationState();
        }

        setPacketPriority(packetPriority) {
            const on = Boolean(packetPriority);
            if (this.packetPriority === on) return;
            this.packetPriority = on;
            this._reapplyAllEncodings();
        }

        _reapplyAllEncodings() {
            this._reapplyEncoding();
        }

        _hasActiveScreenTrack() {
            if (!this.localStream) return false;
            return this.localStream.getVideoTracks().some((t) => this.roleOf(t) === 'screen');
        }

        _checkAdaptationState() {
            if (this.closing || !this._hasActiveScreenTrack() || !this.peers.size) {
                if (!this._hasActiveScreenTrack()) this.governor = new Q.MachineGovernor();
                this._stopAdaptation();
            } else {
                this._startAdaptation();
            }
        }

        _startAdaptation() {
            if (this._adaptationTimer || this.closing) return;
            this._adaptationTimer = setInterval(() => {
                this._runAdaptationPass();
            }, ADAPTATION_INTERVAL_MS);
        }

        _stopAdaptation() {
            if (this._adaptationTimer) {
                clearInterval(this._adaptationTimer);
                this._adaptationTimer = null;
            }
        }

        async _runAdaptationPass() {
            if (this.closing || this._adapting) return;
            this._adapting = true;
            try {
                const slots = [];
                for (const peer of this.peers.values()) {
                    if (peer.closed) continue;
                    for (const slot of peer.slots) {
                        if (slot.track && this.roleOf(slot.track) === 'screen' && slot.plan?.active && !slot.replacing) {
                            slots.push(slot);
                        }
                    }
                }
                const samples = [];
                const connections = new Map();
                await Promise.all([...this.peers.values()].map(async (peer) => {
                    try {
                        const stats = await peer.pc.getStats();
                        connections.set(peer.id, stats);
                        let audioRate = 0;
                        let comparable = false;
                        const currentIds = new Set();
                        for (const report of stats.values()) {
                            if (report.type !== 'outbound-rtp' || (report.kind || report.mediaType) !== 'audio') continue;
                            const bytes = report.bytesSent + (report.headerBytesSent || 0);
                            const previous = peer.audioPrevious.get(report.id);
                            currentIds.add(report.id);
                            if (previous && report.timestamp > previous.timestamp && bytes >= previous.bytes) {
                                audioRate += (bytes - previous.bytes) * 8000 / (report.timestamp - previous.timestamp);
                                comparable = true;
                            }
                            peer.audioPrevious.set(report.id, { timestamp: report.timestamp, bytes });
                        }
                        for (const id of peer.audioPrevious.keys()) if (!currentIds.has(id)) peer.audioPrevious.delete(id);
                        if (comparable) peer.audioReserve = Math.max(96000, Math.round(audioRate * 1.2));
                    } catch (_) { }
                }));
                await Promise.all(slots.map(async (slot) => {
                    const track = slot.track;
                    try {
                        const peer = this.peers.get(slot.peerId);
                        if (peer !== slot.owner || peer.closed) return;
                        const sample = await Q.senderSample(slot.sender, slot.previousSample, peer?.pc, connections.get(slot.peerId));
                        if (!sample || this.closing || peer !== this.peers.get(slot.peerId) || peer.closed || track !== slot.track || !slot.plan?.active) return;
                        slot.previousSample = sample.current;
                        const plan = slot.controller.applied || slot.plan;
                        const health = Q.diagnose(sample, plan);
                        health.receiverPressure = peer?.receiveOverloaded && Date.now() - (peer.receiverReport?.receivedAt || 0) < 10000;
                        slot.sample = sample;
                        slot.health = health;
                        const readyForSharp = health.healthy && !health.receiverPressure && (!this.fluidity || !health.moving);
                        slot.sharpReady = readyForSharp ? (slot.sharpReady || 0) + 1 : 0;
                        if (slot.sharp && sample.codec && !/^video\/AV1$/i.test(sample.codec)
                            && Date.now() - slot.codecChangedAt > 6000) {
                            slot.controller.codecControl = false;
                        }
                        slot.link.update(health, sample, plan, slot.requestedHeight);
                        slot.encodePressure.update(health.cpu && !slot.sharp, health.healthy, plan);
                        peer?.transportBudget.update(sample, sample.reason);
                        samples.push({ sample, health, plan });
                        if (/AMD|AMF/i.test(sample.encoder)) this._applyStaticFloor(slot);
                        this.emit('quality-stats', { peerId: slot.peerId, sample, health, plan });
                    } catch (err) {
                        console.debug('[quality] sender statistics unavailable', err);
                    }
                }));
                if (this.closing) return;
                if (samples.length) this.governor.update(samples.filter((entry) => entry.health.known));
                this._reapplyEncoding();
            } finally {
                this._adapting = false;
            }
        }

        _applyStaticFloor({ track, sendTrack }) {
            if (!sendTrack || sendTrack === track || this._staticFloors.has(sendTrack)
                || typeof sendTrack.applyConstraints !== 'function') return;
            this._staticFloors.set(sendTrack, true);
            const constraints = sendTrack.getConstraints?.() || {};
            const frameRate = typeof constraints.frameRate === 'object' && constraints.frameRate
                ? constraints.frameRate : {};
            const limit = Math.min(this.maxVideoFramerate, frameRate.max ?? Infinity);
            void sendTrack.applyConstraints({
                ...constraints,
                frameRate: {
                    ...frameRate,
                    min: Math.min(limit, Math.max(5, Math.ceil(this.maxVideoBitrate / 3000000))),
                    ideal: limit,
                },
            }).catch(() => { });
        }

        setScreenViewers(ids) {
            const next = ids ? new Set(ids) : null;
            if (sameIds(this.screenViewers, next)) return;
            this.screenViewers = next;
            this._reapplyEncoding();
        }

        _sendsScreenTo(id) {
            return !this.screenViewers || this.screenViewers.has(id);
        }

        _reapplyEncoding() {
            if (this.closing) return;
            const videoSlots = [];
            for (const peer of this.peers.values()) {
                for (const slot of peer.slots) {
                    if (!slot.track || slot.replacing) continue;
                    const role = this.roleOf(slot.track);
                    const isScreen = role === 'screen';
                    const settings = slot.track.getSettings?.() || {};
                    const sourceHeight = getTrackShortEdge(slot.track)
                        || (Number.isFinite(this.maxVideoHeight) ? this.maxVideoHeight : 1080);
                    const demand = peer.screenDemand;
                    const active = !isScreen || (this._sendsScreenTo(peer.id) && !demand?.paused);
                    if (slot.kind === 'audio') {
                        slot.controller.request({
                            kind: 'audio', active: true, priority: this.packetPriority ? 'high' : 'medium',
                            qos: this.packetPriority,
                        });
                        continue;
                    }
                    const requestedHeight = isScreen
                        ? Math.min(sourceHeight, this.maxVideoHeight, demand?.height || sourceHeight)
                        : sourceHeight;
                    slot.requestedHeight = requestedHeight;
                    const height = isScreen
                        ? Math.min(requestedHeight, slot.link.height, slot.encodePressure.height,
                            peer.receivePressure.height, this.governor.height) : requestedHeight;
                    const frameRate = Math.max(1, Math.min(
                        isScreen ? this.maxVideoFramerate : (settings.frameRate || 30), settings.frameRate || 120,
                        isScreen ? (demand?.frameRate || 120) : 120,
                        isScreen ? slot.link.frameRate : 120,
                        isScreen ? slot.encodePressure.frameRate : 120,
                        isScreen ? peer.receivePressure.frameRate : 120,
                        isScreen ? this.governor.frameRate : 120,
                    ));
                    const tier = Q.videoCost(height, frameRate);
                    const targetHeight = height;
                    const heldCeiling = Q.encoderCeiling(tier, this.maxVideoBitrate)
                        * Math.min(1, targetHeight / tier.height) ** 2
                        * Math.min(1, frameRate / tier.frameRate);
                    const bitrate = isScreen ? Math.max(1, Math.round(heldCeiling))
                        : Q.encoderCeiling(tier, Math.min(this.maxVideoBitrate, 4000000));
                    slot.plan = {
                        kind: 'video', active, height: targetHeight,
                        frameRate,
                        scale: Math.max(1, sourceHeight / targetHeight),
                        bitrate, preference: isScreen ? this.degradationPreference : 'balanced',
                        profile: isScreen && !this.fluidity ? 'text' : 'balanced',
                        priority: this.packetPriority ? (isScreen ? 'high' : 'medium') : 'low',
                        qos: this.packetPriority, codec: 'video/H264',
                    };
                    slot.isScreen = isScreen;
                    videoSlots.push(slot);
                }
            }
            const audioReserve = [...this.peers.values()].reduce((sum, peer) => sum + peer.audioReserve, 0);
            const budget = Math.max(10000, window.ASTRA.maxUploadBitrate - audioReserve);
            const total = videoSlots.reduce((sum, slot) => sum + (slot.plan.active ? slot.plan.bitrate : 0), 0);
            const peerTotals = new Map();
            for (const slot of videoSlots) {
                if (slot.plan.active) peerTotals.set(slot.peerId, (peerTotals.get(slot.peerId) || 0) + slot.plan.bitrate);
            }
            for (const slot of videoSlots) {
                if (!slot.plan.active) continue;
                const peer = this.peers.get(slot.peerId);
                const share = slot.plan.bitrate / peerTotals.get(slot.peerId);
                const ceiling = Math.min(slot.plan.bitrate * Math.min(1, budget / Math.max(1, total)),
                    peer.transportBudget.videoCeiling(peerTotals.get(slot.peerId), peer.audioReserve) * share);
                slot.plan = Q.fitVideoPlan(slot.plan, ceiling);
            }
            const candidates = videoSlots.filter((slot) => slot.isScreen && slot.plan.active)
                .sort((a, b) => b.plan.height - a.plan.height);
            let sharpBudget = this.governor.sharpBudget();
            const now = Date.now();
            for (const slot of candidates) {
                const params = slot.sender.getParameters();
                const codecSupported = slot.controller.codecControl && params.encodings?.[0]
                    && ('codec' in params.encodings[0] || Q.choosesCodecPerConnection())
                    && params.codecs?.some((codec) => /^video\/AV1$/i.test(codec.mimeType));
                const cost = slot.sample?.hardware && /^video\/AV1$/i.test(slot.sample.codec) ? 0.5
                    : Math.max(1, (slot.plan.height / 1080) ** 2 * slot.plan.frameRate / 30);
                const canUpgrade = !slot.codecChangedAt || now - slot.codecChangedAt >= 10000;
                const eligible = codecSupported && slot.health?.known && !slot.health.network && !slot.health.cpu
                    && (slot.sharp || (canUpgrade && slot.sharpReady >= 5))
                    && !slot.health?.receiverPressure
                    && (!this.fluidity || !slot.health?.moving) && sharpBudget >= cost;
                const hold = slot.sharp && !this.governor.pressured && !slot.health?.network && !slot.health?.cpu
                    && !slot.health?.receiverPressure
                    && now - slot.codecChangedAt < 10000;
                const sharp = (eligible || (hold && codecSupported && sharpBudget >= cost));
                if (sharp) {
                    sharpBudget -= cost;
                }
                if (slot.sharp !== sharp) {
                    slot.codecChangedAt = now;
                    slot.sharpReady = 0;
                    slot.startedAt = 0;
                    clearTimeout(slot.warmupTimer);
                }
                slot.sharp = sharp;
                slot.plan.codec = sharp ? 'video/AV1' : 'video/H264';
            }
            for (const slot of videoSlots) {
                if (slot.plan.active && slot.isScreen && slot.plan.codec === 'video/H264') {
                    if (!slot.startedAt && this.peers.get(slot.peerId)?.pc.connectionState === 'connected') {
                        slot.startedAt = now;
                        slot.warmupTimer = setTimeout(() => this._reapplyEncoding(), 1500);
                    }
                    if (!slot.startedAt || now - slot.startedAt < 1500) {
                        slot.plan.bitrate = Math.min(1500000, slot.plan.bitrate);
                    }
                } else if (!slot.plan.active) {
                    slot.startedAt = 0;
                    clearTimeout(slot.warmupTimer);
                }
                slot.controller.request(slot.plan);
                if (slot.isScreen && slot.sendTrack !== slot.track) {
                    const hint = slot.sharp && !slot.health?.moving ? 'detail' : 'motion';
                    if (slot.sendTrack.contentHint !== hint) slot.sendTrack.contentHint = hint;
                }
            }
            const screens = videoSlots.filter((slot) => slot.isScreen && slot.plan.active);
            const hint = !this.fluidity || (screens.length && screens.every((slot) => slot.sharp && slot.health?.known && !slot.health.moving))
                ? 'detail' : 'motion';
            for (const track of this.localStream?.getVideoTracks() || []) {
                if (this.roleOf(track) === 'screen' && videoSlots.some((slot) => slot.sendTrack === track)
                    && track.contentHint !== hint) track.contentHint = hint;
            }
        }

        _sync(peer) {
            if (peer.closed) return;
            const missing = new Set(this.localStream ? this.localStream.getTracks() : []);

            for (const slot of peer.slots) {
                if (missing.delete(slot.track)) continue;
                if (slot.track) this._carry(slot, null);
            }

            for (const track of missing) {
                const spare = peer.slots.find((slot) => !slot.track && slot.kind === track.kind);
                if (spare) {
                    this._carry(spare, track);
                    continue;
                }
                let sendTrack = track;
                try {
                    if (this.roleOf(track) === 'screen' && typeof track.clone === 'function') sendTrack = track.clone();
                    const sender = peer.pc.addTrack(sendTrack, this.localStream);
                    if (track.kind === 'video') {
                        preferCodecs(peer.pc.getTransceivers().find((t) => t.sender === sender));
                    }
                    const slot = {
                        sender,
                        track,
                        sendTrack,
                        kind: track.kind,
                        peerId: peer.id,
                        owner: peer,
                        controller: new Q.SenderController(sender),
                        link: new Q.LinkAdapter(),
                        encodePressure: new Q.PressureAdapter(),
                        previousSample: null,
                        sample: null,
                        health: null,
                        startedAt: 0,
                        warmupTimer: null,
                    };
                    peer.slots.push(slot);
                } catch (err) {
                    if (sendTrack !== track) sendTrack.stop();
                    console.warn('[mesh] could not publish track', err);
                }
            }
            this._announceRoles(peer);
            this._reapplyEncoding();
            this._checkAdaptationState();
        }

        _announceRoles(peer) {
            if (peer.closed) return;
            const bySender = new Map(peer.slots.map((slot) => [slot.sender, slot]));
            const roles = {};
            for (const transceiver of peer.pc.getTransceivers()) {
                const slot = transceiver.mid && bySender.get(transceiver.sender);
                const role = slot && slot.track ? this.roleOf(slot.track) : null;
                if (role) roles[transceiver.mid] = role;
            }
            const text = JSON.stringify(roles);
            if (text === peer.sentRoles) return;
            peer.sentRoles = text;
            this.signal.send(peer.id, { roles });
        }

        _carry(slot, track) {
            const previousTrack = slot.track;
            const previousSendTrack = slot.sendTrack;
            if (slot.track !== track) {
                slot.link = new Q.LinkAdapter();
                slot.encodePressure = new Q.PressureAdapter();
                slot.previousSample = slot.sample = slot.health = null;
                slot.startedAt = 0;
                slot.sharp = false;
                slot.codecChangedAt = 0;
                slot.sharpReady = 0;
                clearTimeout(slot.warmupTimer);
            }
            slot.track = track;
            const sendTrack = track && this.roleOf(track) === 'screen' && typeof track.clone === 'function' ? track.clone() : track;
            slot.sendTrack = sendTrack;
            slot.replacing = true;
            slot.controller.close();
            const owner = this.peers.get(slot.peerId);
            const revision = slot.revision = (slot.revision || 0) + 1;
            slot.replacement = (slot.replacement || Promise.resolve()).then(() => {
                if (this.closing || owner.closed || this.peers.get(slot.peerId) !== owner) return;
                return slot.sender.replaceTrack(sendTrack);
            }).catch((err) => {
                if (!track || this.closing || owner.closed || this.peers.get(slot.peerId) !== owner) return;
                try {
                    owner.pc.removeTrack(slot.sender);
                    slot.sender = owner.pc.addTrack(sendTrack, this.localStream);
                    if (slot.kind === 'video') {
                        preferCodecs(owner.pc.getTransceivers().find((t) => t.sender === slot.sender));
                    }
                    this._announceRoles(owner);
                } catch (replacementError) {
                    console.warn('[mesh] could not replace or renegotiate track', err, replacementError);
                    if (sendTrack && sendTrack !== track) sendTrack.stop();
                }
            }).finally(() => {
                if (previousSendTrack && previousSendTrack !== previousTrack) previousSendTrack.stop();
                if (this.closing || owner.closed || this.peers.get(slot.peerId) !== owner) {
                    if (sendTrack && sendTrack !== track) sendTrack.stop();
                    return;
                }
                if (slot.revision !== revision) return;
                slot.controller = new Q.SenderController(slot.sender);
                slot.replacing = false;
                this._reapplyEncoding();
            });
            this._checkAdaptationState();
        }

        qualitySnapshot() {
            return {
                machine: { height: this.governor.height, frameRate: this.governor.frameRate, pressured: this.governor.pressured },
                peers: [...this.peers.values()].map((peer) => ({
                    id: peer.id,
                    demand: peer.screenDemand,
                    senders: peer.slots.filter((slot) => slot.isScreen && slot.track).map((slot) => ({
                        requested: slot.plan, applied: slot.controller.applied,
                        sample: slot.sample, health: slot.health,
                        networkHeight: slot.link.height, networkFrameRate: slot.link.frameRate,
                        encoderHeight: slot.encodePressure.height, encoderFrameRate: slot.encodePressure.frameRate,
                        receiverHeight: peer.receivePressure.height, receiverFrameRate: peer.receivePressure.frameRate,
                        receiverReport: peer.receiverReport, transportCeiling: peer.transportBudget.ceiling,
                        audioReserve: peer.audioReserve, playoutProfile: this.playoutProfile,
                    })),
                })),
            };
        }

        handleSignal(from, data) {
            if (!data || this.closing) return Promise.resolve();
            const previous = this.signalQueues.get(from) || Promise.resolve();
            const queued = previous.catch(() => { }).then(() => {
                if (!this.closing) return this._handleSignal(from, data);
            }).catch((err) => {
                console.warn('[mesh] signalling error', err);
            });
            this.signalQueues.set(from, queued);
            void queued.then(() => {
                if (this.signalQueues.get(from) === queued) this.signalQueues.delete(from);
            });
            return queued;
        }

        async _handleSignal(from, data) {
            if (this.closing) return;
            let peer = this.peers.get(from) || this.add(from);

            if (data.receiverQuality) {
                const report = Q.checkedReceiverReport(data.receiverQuality);
                if (!report || (peer.receiverReport?.id === report.id && report.seq <= peer.receiverReport.seq)) return;
                peer.receiverReport = { ...report, receivedAt: Date.now() };
                const slot = peer.slots.find((item) => item.track && this.roleOf(item.track) === 'screen' && item.plan?.active);
                if (slot) {
                    const decoderPressure = report.decodeMs !== null && report.fps > 5
                        && report.decodeMs * report.fps > 800 && report.dropRatio > 0.03;
                    const displayPressure = report.fps > 10 && report.presentedFps !== null
                        && report.presentedFps < report.fps * 0.7 && report.callbackMissRatio < 0.2;
                    peer.receivePressure.update(decoderPressure || displayPressure,
                        !decoderPressure && !displayPressure && !(report.freezeMs > 250),
                        displayPressure && !decoderPressure ? { ...slot.plan, profile: 'text' } : slot.plan);
                    peer.receiveOverloaded = decoderPressure || displayPressure;
                    if (slot.health) slot.health.receiverPressure = decoderPressure || displayPressure;
                }
                this._reapplyEncoding();
                return;
            }

            if (data.screenQuality) {
                const demand = Q.checkedDemand(data.screenQuality);
                if (demand) {
                    peer.screenDemand = demand;
                    this._reapplyEncoding();
                }
                return;
            }

            if (data.roles && typeof data.roles === 'object') {
                const roles = {};
                for (const [mid, role] of Object.entries(data.roles)) {
                    if (ROLES.includes(role)) roles[mid] = role;
                }
                peer.remoteRoles = roles;
                this._applyPlayout();
                const mids = new Set(peer.pc.getTransceivers().map((t) => t.mid));
                peer.rolesPending = Object.keys(roles).some((mid) => !mids.has(mid));
                this.emit('roles', { id: from });
                return;
            }

            if (data.description && data.description.type === 'offer' && peer.pc.remoteDescription) {
                const incoming = fingerprintOf(data.description.sdp);
                const known = fingerprintOf(peer.pc.remoteDescription.sdp);
                if (incoming && known && incoming !== known) {
                    const demand = peer.screenDemand;
                    this.remove(from);
                    peer = this.add(from);
                    peer.screenDemand = demand;
                    this.emit('reset', { id: from });
                }
            }
            const { pc } = peer;

            try {
                if (data.description) {
                    const description = data.description;
                    const readyForOffer =
                        !peer.makingOffer && (pc.signalingState === 'stable' || peer.settingRemoteAnswer);
                    const offerCollision = description.type === 'offer' && !readyForOffer;

                    peer.ignoreOffer = !peer.polite && offerCollision;
                    if (peer.ignoreOffer) {
                        peer.pendingCandidates.length = 0;
                        return;
                    }

                    peer.settingRemoteAnswer = description.type === 'answer';
                    try {
                        await pc.setRemoteDescription(description);
                    } finally {
                        peer.settingRemoteAnswer = false;
                    }
                    for (const candidate of peer.pendingCandidates.splice(0)) {
                        try {
                            await pc.addIceCandidate(candidate);
                        } catch (err) {
                            if (!peer.ignoreOffer) console.warn('[mesh] ICE candidate rejected', err);
                        }
                    }

                    if (description.type === 'offer') {
                        await pc.setLocalDescription();
                        this.signal.send(from, { description: plainDescription(pc.localDescription, 1500) });
                    }
                    this._announceRoles(peer);
                    if (pc.signalingState === 'stable') {
                        for (const slot of peer.slots) slot.controller.invalidate();
                        this._reapplyEncoding();
                    }
                    if (peer.rolesPending) {
                        peer.rolesPending = false;
                        this.emit('roles', { id: from });
                    }
                } else if (data.candidate) {
                    if (peer.ignoreOffer) return;
                    if (!pc.remoteDescription) {
                        peer.pendingCandidates.push(data.candidate);
                        return;
                    }
                    try {
                        await pc.addIceCandidate(data.candidate);
                    } catch (err) {
                        if (!peer.ignoreOffer) throw err;
                    }
                }
            } catch (err) {
                console.warn('[mesh] signalling error', err);
            }
        }
    }

    window.Mesh = Mesh;
})();
