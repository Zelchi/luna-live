(() => {
    const TIERS = Object.freeze([
        [576, 15, 600], [576, 30, 1000], [576, 60, 1700],
        [720, 15, 900], [720, 30, 1500], [720, 60, 2500], [720, 120, 4500],
        [1080, 15, 1800], [1080, 30, 3000], [1080, 60, 5000], [1080, 120, 9000],
        [1440, 15, 3200], [1440, 30, 5500], [1440, 60, 9000], [1440, 120, 16000],
        [2160, 15, 6500], [2160, 30, 11000], [2160, 60, 18000], [2160, 120, 32000],
    ].map(([height, frameRate, baseKbps]) => Object.freeze({ height, frameRate, baseKbps })));
    const HEIGHTS = [...new Set(TIERS.map((tier) => tier.height))];
    const STALLED_ICE_RESTART_AFTER_MS = 2500;
    const STALLED_CONNECTION_REBUILD_AFTER_MS = 5000;
    const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

    function tierAt(height, maxFps = 120) {
        const h = HEIGHTS.filter((value) => value <= height).pop() || HEIGHTS[0];
        return TIERS.filter((tier) => tier.height === h && tier.frameRate <= maxFps + 0.5).pop()
            || TIERS.find((tier) => tier.height === h);
    }

    function tierForRenderedSize(width, height, dpr = 1, maxFps = 120, aspect = 16 / 9) {
        const fittedHeight = Math.min(Math.max(0, height), Math.max(0, width) / Math.max(0.01, aspect));
        const shortEdge = fittedHeight * Math.min(1, aspect) * clamp(Number(dpr) || 1, 1, 3);
        return tierAt(HEIGHTS.find((value) => value >= shortEdge) || HEIGHTS.at(-1), maxFps);
    }

    function encoderCeiling(tier, dial) {
        const base = tier.baseKbps * 1000;
        return Math.round(Math.min(dial, Math.max(base * 2, dial * tier.baseKbps / 9000)));
    }

    function videoCost(height, frameRate) {
        const reference = HEIGHTS.find((value) => value >= height) || HEIGHTS.at(-1);
        const levels = TIERS.filter((tier) => tier.height === reference);
        const upper = levels.find((tier) => tier.frameRate >= frameRate) || levels.at(-1);
        const lower = levels.filter((tier) => tier.frameRate <= frameRate).pop() || levels[0];
        const mix = upper.frameRate === lower.frameRate ? 0
            : clamp((frameRate - lower.frameRate) / (upper.frameRate - lower.frameRate), 0, 1);
        const base = lower.baseKbps + (upper.baseKbps - lower.baseKbps) * mix;
        return {
            height, frameRate,
            baseKbps: base * (height / reference) ** 2 * Math.min(1, frameRate / levels[0].frameRate),
        };
    }

    function fitVideoPlan(plan, ceiling) {
        const next = { ...plan, bitrate: Math.max(1, Math.round(Math.min(plan.bitrate, ceiling))) };
        for (let i = 0; i < 12 && videoCost(next.height, next.frameRate).baseKbps * 1100 > ceiling; i++) {
            if ((next.profile === 'text' || next.height <= 576) && next.frameRate > 15) {
                next.frameRate = next.frameRate > 30 ? 30 : 15;
            } else if (next.height > 576) {
                next.height = lowerHeight(next.height);
            } else break;
        }
        next.scale = plan.scale * plan.height / next.height;
        return next;
    }

    function lowerHeight(height, steps = 1) {
        const index = Math.max(0, HEIGHTS.findLastIndex((value) => value < height) - steps + 1);
        return HEIGHTS[index];
    }

    function higherHeight(height) {
        return HEIGHTS.find((value) => value > height) || Infinity;
    }

    function checkedDemand(value) {
        if (!value || value.version !== 1 || typeof value.paused !== 'boolean'
            || !HEIGHTS.includes(value.height) || !Number.isFinite(value.frameRate)) return null;
        return {
            version: 1,
            paused: value.paused,
            height: value.height,
            frameRate: clamp(Math.round(value.frameRate), 1, 120),
        };
    }

    function canRebuildStalledConnection(pc) {
        return !!pc && pc.connectionState === 'connected'
            && ['connected', 'completed'].includes(pc.iceConnectionState);
    }

    function stalledConnectionRecoveryAction(pc, stalledForMs, iceRestarted = false) {
        if (!pc) return 'wait';
        if (stalledForMs >= STALLED_ICE_RESTART_AFTER_MS
            && !iceRestarted && ['new', 'checking'].includes(pc.iceConnectionState)) {
            return 'restart-ice';
        }
        if (stalledForMs >= STALLED_CONNECTION_REBUILD_AFTER_MS) return 'rebuild';
        return 'wait';
    }

    function choosesCodecPerConnection() {
        if (navigator.userAgentData?.mobile !== false || typeof RTCRtpSender === 'undefined') return false;
        return RTCRtpSender.getCapabilities?.('video')?.codecs?.some((codec) => /^video\/AV1$/i.test(codec.mimeType)) || false;
    }

    class QualityNegotiator {
        constructor(video, send, watching = false) {
            this.video = video;
            this.send = send;
            this.watching = watching;
            this.intersects = true;
            this.current = null;
            this.pendingKey = null;
            this.timer = null;
            this.closed = false;
            this.pipWindow = null;
            this.refresh = () => this.update();
            this.enterPip = (event) => {
                this.pipWindow = event.pictureInPictureWindow;
                this.pipWindow?.addEventListener('resize', this.refresh);
                this.update();
            };
            this.leavePip = () => {
                this.pipWindow?.removeEventListener('resize', this.refresh);
                this.pipWindow = null;
                this.update();
            };
            this.resize = typeof ResizeObserver === 'function' ? new ResizeObserver(this.refresh) : null;
            this.resize?.observe(video);
            this.intersection = typeof IntersectionObserver === 'function'
                ? new IntersectionObserver((entries) => {
                    this.intersects = entries[0].isIntersecting;
                    this.update();
                }) : null;
            this.intersection?.observe(video);
            for (const type of ['loadedmetadata', 'resize']) video.addEventListener(type, this.refresh);
            video.addEventListener('enterpictureinpicture', this.enterPip);
            video.addEventListener('leavepictureinpicture', this.leavePip);
            document.addEventListener('visibilitychange', this.refresh);
            document.addEventListener('fullscreenchange', this.refresh);
            window.addEventListener('resize', this.refresh);
            this.heartbeat = setInterval(() => {
                this.update();
                if (this.current) this.send(this.current);
            }, 20000);
            this.update();
        }

        setWatching(watching) {
            this.watching = watching;
            this.update();
        }

        resend() {
            if (this.current) this.send(this.current);
            this.update();
        }

        update() {
            if (this.closed) return;
            const box = this.video.getBoundingClientRect();
            const pip = document.pictureInPictureElement === this.video;
            const visible = pip || (document.visibilityState !== 'hidden'
                && this.intersects && box.width > 0 && box.height > 0);
            const tier = tierForRenderedSize(
                pip ? (this.pipWindow?.width || box.width) : box.width,
                pip ? (this.pipWindow?.height || box.height) : box.height,
                window.devicePixelRatio, 120,
                this.video.videoWidth && this.video.videoHeight
                    ? this.video.videoWidth / this.video.videoHeight : 16 / 9,
            );
            const next = { version: 1, paused: !this.watching || !visible, height: tier.height, frameRate: tier.frameRate };
            const key = JSON.stringify(next);
            if (key === JSON.stringify(this.current)) {
                clearTimeout(this.timer);
                this.pendingKey = null;
                return;
            }
            if (this.pendingKey === key) return;
            clearTimeout(this.timer);
            this.pendingKey = key;
            const delay = !this.watching ? 0 : next.paused ? 8000
                : !this.current || this.current.paused || next.height > this.current.height ? 120 : 6000;
            this.timer = setTimeout(() => {
                this.timer = null;
                this.pendingKey = null;
                this.current = next;
                this.send(next);
            }, delay);
        }

        close() {
            this.closed = true;
            clearTimeout(this.timer);
            clearInterval(this.heartbeat);
            this.resize?.disconnect();
            this.intersection?.disconnect();
            this.pipWindow?.removeEventListener('resize', this.refresh);
            for (const type of ['loadedmetadata', 'resize']) this.video.removeEventListener(type, this.refresh);
            this.video.removeEventListener('enterpictureinpicture', this.enterPip);
            this.video.removeEventListener('leavepictureinpicture', this.leavePip);
            document.removeEventListener('visibilitychange', this.refresh);
            document.removeEventListener('fullscreenchange', this.refresh);
            window.removeEventListener('resize', this.refresh);
        }
    }

    async function senderSample(sender, previous, pc, connectionStats) {
        if (typeof sender.getStats !== 'function') return null;
        const stats = await sender.getStats();
        const outbound = [...stats.values()].find((report) => report.type === 'outbound-rtp'
            && (report.kind || report.mediaType) === 'video' && !report.isRemote);
        if (!outbound) return null;
        let transport = stats.get(outbound.transportId);
        let pair = stats.get(transport?.selectedCandidatePairId)
            || [...stats.values()].find((report) => report.type === 'candidate-pair'
                && report.state === 'succeeded' && report.nominated);
        if (!pair && pc && typeof pc.getStats === 'function') {
            const connection = connectionStats || await pc.getStats();
            transport = connection.get(outbound.transportId);
            pair = connection.get(transport?.selectedCandidatePairId)
                || [...connection.values()].find((report) => report.type === 'candidate-pair'
                    && report.state === 'succeeded' && report.nominated);
        }
        const remote = stats.get(outbound.remoteId) || connectionStats?.get(outbound.remoteId);
        const codec = (stats.get(outbound.codecId) || connectionStats?.get(outbound.codecId))?.mimeType || '';
        const current = {
            id: outbound.id, codec, timestamp: outbound.timestamp,
            frames: outbound.framesEncoded, bytes: outbound.bytesSent,
            encodeTime: outbound.totalEncodeTime, qp: outbound.qpSum,
            cpuDuration: outbound.qualityLimitationDurations?.cpu,
            remoteTimestamp: remote?.timestamp,
            packetDelay: outbound.totalPacketSendDelay,
            packets: outbound.packetsSent,
        };
        const comparable = previous && previous.id === current.id && previous.codec === codec
            && current.timestamp > previous.timestamp
            && (!Number.isFinite(current.frames) || !Number.isFinite(previous.frames) || current.frames >= previous.frames)
            && (!Number.isFinite(current.bytes) || !Number.isFinite(previous.bytes) || current.bytes >= previous.bytes);
        const seconds = comparable ? (current.timestamp - previous.timestamp) / 1000 : 0;
        const frames = comparable && Number.isFinite(current.frames) && Number.isFinite(previous.frames)
            ? current.frames - previous.frames : null;
        const encodeSeconds = comparable && Number.isFinite(current.encodeTime) && Number.isFinite(previous.encodeTime)
            ? Math.max(0, current.encodeTime - previous.encodeTime) : null;
        const cpuFraction = seconds && Number.isFinite(current.cpuDuration) && Number.isFinite(previous.cpuDuration)
            ? clamp((current.cpuDuration - previous.cpuDuration) / seconds, 0, 1) : null;
        const packetDelta = comparable && Number.isFinite(current.packets) && Number.isFinite(previous.packets)
            ? current.packets - previous.packets : 0;
        return {
            current, fresh: !!comparable,
            fps: Number.isFinite(outbound.framesPerSecond) ? outbound.framesPerSecond
                : seconds && frames !== null ? frames / seconds : null,
            bitrate: seconds && Number.isFinite(current.bytes) && Number.isFinite(previous.bytes)
                ? (current.bytes - previous.bytes) * 8 / seconds : null,
            encodeMs: frames > 0 && encodeSeconds !== null ? encodeSeconds * 1000 / frames : null,
            encodeLoad: seconds && encodeSeconds !== null ? encodeSeconds / seconds : null,
            qp: frames > 0 && Number.isFinite(current.qp) && Number.isFinite(previous.qp)
                ? (current.qp - previous.qp) / frames : null,
            available: Number.isFinite(pair?.availableOutgoingBitrate) ? pair.availableOutgoingBitrate : null,
            lossFresh: !!remote && remote.timestamp !== previous?.remoteTimestamp,
            loss: Number.isFinite(remote?.fractionLost) ? remote.fractionLost : null,
            cpuFraction,
            sourceFps: (stats.get(outbound.mediaSourceId) || connectionStats?.get(outbound.mediaSourceId))?.framesPerSecond ?? null,
            queueMs: packetDelta > 0 && Number.isFinite(current.packetDelay) && Number.isFinite(previous.packetDelay)
                ? Math.max(0, current.packetDelay - previous.packetDelay) * 1000 / packetDelta : null,
            rtt: remote?.roundTripTime ?? pair?.currentRoundTripTime ?? null,
            reason: outbound.qualityLimitationReason || null,
            width: outbound.frameWidth, height: outbound.frameHeight, codec,
            encoder: outbound.encoderImplementation || '',
            hardware: outbound.powerEfficientEncoder === true,
        };
    }

    function diagnose(sample, plan) {
        if (!sample?.fresh) return { known: false };
        const base = videoCost(plan.height, plan.frameRate).baseKbps * 1000;
        const lowFps = sample.fps > 0 && sample.fps < plan.frameRate * 0.75;
        const busy = sample.fps > 5 || sample.sourceFps > 5 || sample.bitrate > base * 0.3;
        const encodeDuty = sample.encodeMs !== null && sample.fps !== null ? sample.encodeMs * sample.fps / 1000 : 0;
        const cpu = (sample.reason === 'cpu' && (sample.cpuFraction > 0.25 || (busy && lowFps)))
            || (busy && lowFps && encodeDuty > 0.85 && sample.sourceFps > sample.fps * 1.2);
        const codecQpLimit = /\/H264$/i.test(sample.codec) ? 38
            : /\/VP8$/i.test(sample.codec) ? 48 : /\/(?:VP9|AV1)$/i.test(sample.codec) ? 160 : Infinity;
        const qpLimit = codecQpLimit * (plan.profile === 'text' ? 0.85 : 1);
        const poorPicture = sample.qp !== null && sample.qp > qpLimit;
        const saturated = sample.available !== null && sample.bitrate !== null
            && sample.bitrate > sample.available * 0.85;
        const nearEncoderCeiling = sample.bitrate > 0 && sample.bitrate >= plan.bitrate * 0.85;
        const compressionPressure = !cpu && busy && poorPicture
            && (saturated || nearEncoderCeiling || sample.queueMs > 15
                || (sample.lossFresh === true && sample.loss > 0.02));
        const network = !cpu && (sample.reason === 'bandwidth'
            || (sample.lossFresh && sample.loss > 0.05 && sample.bitrate > base * 0.5)
            || (sample.available !== null && sample.available < base * 0.65 && saturated)
            || (poorPicture && lowFps && ((sample.lossFresh && sample.loss > 0.02) || saturated)));
        const severe = network && (sample.loss > 0.15
            || (sample.available !== null && sample.available < base * 0.25));
        const healthy = !cpu && !network && (!sample.reason || sample.reason === 'none')
            && (sample.loss === null || sample.loss < 0.02) && !poorPicture;
        const moving = sample.bitrate !== null && sample.bitrate > base * 0.45
            && (sample.fps === null || sample.fps > plan.frameRate * 0.65);
        return { known: true, cpu, network, severe, healthy, moving, poorPicture, compressionPressure };
    }

    class LinkAdapter {
        constructor() {
            this.height = Infinity;
            this.frameRate = Infinity;
            this.bad = 0;
            this.compressed = 0;
            this.good = 0;
            this.recoverAfter = 0;
        }

        update(health, sample, plan, requestedHeight, now = Date.now()) {
            if (!health.known) {
                this.compressed = 0;
                return;
            }
            this.bad = health.network ? this.bad + 1 : 0;
            this.compressed = health.compressionPressure ? this.compressed + 1 : 0;
            const recoveringFps = this.frameRate < 30 ? 30 : this.frameRate < 60 ? 60 : plan.frameRate;
            const recoveringTier = tierAt(Math.min(requestedHeight, higherHeight(this.height)), recoveringFps);
            const roomToRecover = sample.available === null
                || sample.available > recoveringTier.baseKbps * 1000 * 1.3;
            this.good = health.healthy && roomToRecover ? this.good + 1 : 0;
            if (this.bad >= 2 || this.compressed >= 3) {
                if (plan.profile === 'text' && plan.frameRate > 15) {
                    this.frameRate = plan.frameRate > 30 ? 30 : 15;
                } else {
                    this.height = lowerHeight(Math.min(plan.height, this.height), health.severe ? 2 : 1);
                }
                if (plan.height <= HEIGHTS[0]) {
                    this.frameRate = plan.frameRate > 30 ? 30 : 15;
                }
                this.recoverAfter = Math.max(this.recoverAfter, now + (this.compressed >= 3 ? 20000 : 10000));
                this.bad = this.compressed = this.good = 0;
            } else if ((this.height !== Infinity || this.frameRate !== Infinity)
                && this.good >= 5 && now >= this.recoverAfter) {
                this.height = higherHeight(this.height);
                this.frameRate = this.frameRate < 30 ? 30 : this.frameRate < 60 ? 60 : Infinity;
                this.recoverAfter = now + 10000;
                this.good = 0;
            }
        }
    }

    class MachineGovernor {
        constructor() {
            this.height = Infinity;
            this.frameRate = 120;
            this.bad = 0;
            this.good = 0;
            this.pressured = false;
            this.sharpAllowance = 1;
            this.lastPressure = 0;
        }

        update(entries) {
            const known = entries.filter((entry) => entry.health.known);
            if (!known.length) return;
            const affected = known.filter((entry) => entry.health.cpu).length;
            const pressured = affected >= Math.max(1, Math.ceil(known.length * 0.6));
            if (affected) {
                this.lastPressure = Date.now();
                this.sharpAllowance = Math.max(0, this.sharpAllowance - 1);
            }
            this.bad = pressured ? this.bad + 1 : 0;
            this.good = !pressured ? this.good + 1 : 0;
            if (this.bad >= 3) {
                const top = Math.max(...known.map((entry) => entry.plan.height));
                this.height = lowerHeight(Math.min(this.height, top));
                if (this.height <= 720) this.frameRate = this.frameRate > 30 ? 30 : 15;
                this.pressured = true;
                this.bad = this.good = 0;
            } else if (this.good >= 10) {
                this.height = higherHeight(this.height);
                this.frameRate = this.frameRate < 30 ? 30 : this.frameRate < 60 ? 60 : 120;
                this.pressured = this.height !== Infinity || this.frameRate < 120;
                this.sharpAllowance = Math.min(Math.max(1, known.length), this.sharpAllowance + 1);
                this.good = 0;
            }
        }

        sharpBudget() {
            if (this.pressured || Date.now() - this.lastPressure < 20000
                || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '')) return 0;
            return this.sharpAllowance;
        }
    }

    class SenderController {
        constructor(sender) {
            this.sender = sender;
            this.desired = null;
            this.appliedKey = null;
            this.applied = null;
            this.failedKey = null;
            this.generation = 0;
            this.running = false;
            this.closed = false;
            this.qos = true;
            this.codecControl = true;
            this.managedCodec = false;
            this.preferenceFallback = false;
            this.retryTimer = null;
            this.retryResolve = null;
            this.failedUntil = 0;
            this.failures = 0;
        }

        request(plan) {
            if (this.closed) return;
            this.desired = { ...plan };
            if (!this.running) void this.drain();
        }

        invalidate() {
            this.appliedKey = null;
            this.failedKey = null;
            this.generation++;
            this.failedUntil = 0;
            this.failures = 0;
        }

        key(plan) {
            return `${this.generation}:${JSON.stringify(plan)}`;
        }

        async applyWith(plan, features) {
            if (this.closed) throw new Error('Sender controller is closed.');
            const params = this.sender.getParameters();
            if (!params.encodings?.length) throw new Error('Sender has not negotiated an encoding yet.');
            const encoding = params.encodings[0];
            encoding.active = plan.active;
            encoding.priority = plan.priority;
            if (features.qos && plan.qos) encoding.networkPriority = 'high';
            else delete encoding.networkPriority;
            if (plan.kind === 'video') {
                encoding.maxBitrate = plan.bitrate;
                encoding.maxFramerate = plan.frameRate;
                encoding.scaleResolutionDownBy = plan.scale;
                if (features.preference) params.degradationPreference = plan.preference;
                else delete params.degradationPreference;
                if (features.codec && ('codec' in encoding || choosesCodecPerConnection()) && plan.codec) {
                    const order = plan.codec === 'video/AV1' ? ['video/AV1']
                        : plan.codec === 'video/VP8' ? ['video/VP8', 'video/VP9', 'video/H264']
                            : ['video/H264', 'video/VP8', 'video/VP9'];
                    const codec = order.map((mime) => params.codecs?.find((item) => item.mimeType.toLowerCase() === mime.toLowerCase()
                        && (mime !== 'video/H264' || /packetization-mode=1/.test(item.sdpFmtpLine || '')))).find(Boolean);
                    if (codec) {
                        const { mimeType, clockRate, channels, sdpFmtpLine } = codec;
                        encoding.codec = { mimeType, clockRate };
                        if (channels !== undefined) encoding.codec.channels = channels;
                        if (sdpFmtpLine !== undefined) encoding.codec.sdpFmtpLine = sdpFmtpLine;
                        this.managedCodec = true;
                    }
                } else if (!features.codec && this.managedCodec) {
                    delete encoding.codec;
                }
            }
            await this.sender.setParameters(params);
        }

        async apply(plan) {
            const features = { codec: this.codecControl, qos: this.qos, preference: !this.preferenceFallback };
            try {
                await this.applyWith(plan, features);
                return;
            } catch (err) {
                if (this.closed) throw err;
                if (!['TypeError', 'InvalidModificationError', 'OperationError', 'NotSupportedError'].includes(err.name)) throw err;
                for (const feature of ['qos', 'preference', 'codec']) {
                    if (!features[feature]) continue;
                    try {
                        await this.applyWith(plan, { ...features, [feature]: false });
                        if (feature === 'qos') this.qos = false;
                        if (feature === 'codec') this.codecControl = false;
                        if (feature === 'preference') this.preferenceFallback = true;
                        return;
                    } catch (_) { }
                }
                await this.applyWith(plan, { codec: false, qos: false, preference: false });
                this.codecControl = this.qos = false;
                this.preferenceFallback = true;
            }
        }

        async drain() {
            this.running = true;
            try {
                while (!this.closed && this.desired) {
                    const plan = this.desired;
                    const key = this.key(plan);
                    if (key === this.appliedKey || (key === this.failedKey && Date.now() < this.failedUntil)) break;
                    let applied = false;
                    for (let attempt = 0; attempt <= 3 && !this.closed; attempt++) {
                        if (this.key(this.desired) !== key) break;
                        try {
                            await this.apply(plan);
                            applied = true;
                            break;
                        } catch (err) {
                            if (this.closed) break;
                            if (attempt === 3) {
                                console.warn('[quality] could not configure sender after 3 retries', err);
                                break;
                            }
                            await new Promise((resolve) => {
                                this.retryResolve = resolve;
                                this.retryTimer = setTimeout(resolve, 500);
                            });
                            this.retryResolve = null;
                            this.retryTimer = null;
                        }
                    }
                    if (applied && !this.closed) {
                        this.appliedKey = key;
                        this.applied = plan;
                        this.failures = 0;
                    } else if (this.key(this.desired) === key) {
                        this.failedKey = key;
                        this.failedUntil = Date.now() + Math.min(30000, 5000 * 2 ** this.failures++);
                        break;
                    }
                }
            } finally {
                this.running = false;
                if (!this.closed && this.desired) {
                    const key = this.key(this.desired);
                    const blocked = key === this.failedKey && Date.now() < this.failedUntil;
                    if (key !== this.appliedKey && !blocked) void this.drain();
                }
            }
        }

        close() {
            this.closed = true;
            this.desired = null;
            clearTimeout(this.retryTimer);
            this.retryResolve?.();
        }
    }

    window.LunaQuality = {
        TIERS, HEIGHTS, tierAt, videoCost, fitVideoPlan, tierForRenderedSize, encoderCeiling, checkedDemand,
        canRebuildStalledConnection, stalledConnectionRecoveryAction, choosesCodecPerConnection,
        QualityNegotiator, senderSample, diagnose, LinkAdapter, MachineGovernor, SenderController,
    };
})();
