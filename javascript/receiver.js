(() => {
    const Q = window.LunaQuality;
    const lower = (height) => Q.HEIGHTS.filter((value) => value < height).pop() || 576;
    const higher = (height) => Q.HEIGHTS.find((value) => value > height) || Infinity;
    const profiles = Object.freeze({ balanced: null, interactive: 40, smooth: 120 });
    const finite = (value) => Number.isFinite(value) ? value : null;

    function checkedReceiverReport(value) {
        if (!value || value.version !== 1 || typeof value.id !== 'string' || value.id.length > 128
            || !Number.isSafeInteger(value.seq) || value.seq < 0) return null;
        const out = { version: 1, id: value.id, seq: value.seq };
        for (const [key, max] of Object.entries({
            fps: 240, presentedFps: 240, decodeMs: 10000, dropRatio: 1,
            freezeMs: 60000, jitterMs: 10000, callbackMissRatio: 1,
        })) {
            if (value[key] === null || value[key] === undefined) out[key] = null;
            else if (!Number.isFinite(value[key]) || value[key] < 0 || value[key] > max) return null;
            else out[key] = value[key];
        }
        return out;
    }

    class ReceiverWatch {
        constructor(video, collect, send) {
            this.video = video;
            this.collect = collect;
            this.send = send;
            this.watching = false;
            this.previous = null;
            this.seq = 0;
            this.closed = false;
            this.running = false;
            this.presented = 0;
            this.callbacks = 0;
            this.frame = () => {
                if (this.closed || !this.active()) { this.frameId = null; return; }
                this.frameId = video.requestVideoFrameCallback((_, metadata) => {
                    this.presented = metadata.presentedFrames;
                    this.callbacks++;
                    this.frame();
                });
            };
            this.refresh = () => {
                this.previous = null;
                if (this.active() && this.frameId == null && video.requestVideoFrameCallback) this.frame();
            };
            document.addEventListener('visibilitychange', this.refresh);
            for (const event of ['playing', 'enterpictureinpicture', 'leavepictureinpicture']) video.addEventListener(event, this.refresh);
            this.timer = setInterval(() => void this.sample(), 2000);
        }

        active() {
            return this.watching && !this.video.paused
                && (document.visibilityState !== 'hidden' || document.pictureInPictureElement === this.video);
        }

        setWatching(on) {
            if (this.watching === on) return;
            this.watching = on;
            this.refresh();
        }

        async sample() {
            if (!this.active() || this.closed || this.running) { this.previous = null; return; }
            const track = this.video.srcObject?.getVideoTracks()[0];
            if (!track) return;
            this.running = true;
            try {
                const stats = await this.collect(track);
                if (!stats || this.closed || !this.active() || this.video.srcObject?.getVideoTracks()[0] !== track) return;
                const playback = this.video.getVideoPlaybackQuality?.();
                const current = {
                    id: track.id, stamp: stats.timestamp,
                    decoded: stats.framesDecoded, dropped: stats.framesDropped ?? playback?.droppedVideoFrames,
                    decode: stats.totalDecodeTime, freezes: stats.totalFreezesDuration,
                    jitter: stats.jitterBufferDelay, emitted: stats.jitterBufferEmittedCount,
                    presented: this.presented, callbacks: this.callbacks,
                };
                const previous = this.previous;
                this.previous = current;
                if (!previous || previous.id !== current.id || current.stamp <= previous.stamp) return;
                const seconds = (current.stamp - previous.stamp) / 1000;
                const delta = (key) => Number.isFinite(current[key]) && Number.isFinite(previous[key])
                    && current[key] >= previous[key] ? current[key] - previous[key] : null;
                const decoded = delta('decoded');
                const dropped = delta('dropped');
                const emitted = delta('emitted');
                const presented = delta('presented');
                const callbacks = delta('callbacks');
                this.send({
                    version: 1, id: track.id, seq: ++this.seq,
                    fps: finite(stats.framesPerSecond ?? (decoded !== null ? decoded / seconds : null)),
                    presentedFps: this.video.requestVideoFrameCallback && presented !== null ? presented / seconds : null,
                    decodeMs: decoded > 0 && delta('decode') !== null ? delta('decode') * 1000 / decoded : null,
                    dropRatio: dropped !== null && decoded !== null ? dropped / Math.max(1, decoded + dropped) : null,
                    freezeMs: delta('freezes') !== null ? delta('freezes') * 1000 : null,
                    jitterMs: emitted > 0 && delta('jitter') !== null ? delta('jitter') * 1000 / emitted : null,
                    callbackMissRatio: presented > 0 && callbacks !== null ? Math.max(0, 1 - callbacks / presented) : null,
                });
            } catch (err) {
                console.debug('[quality] receiver statistics unavailable', err);
            } finally {
                this.running = false;
            }
        }

        close() {
            this.closed = true;
            clearInterval(this.timer);
            if (this.frameId != null) this.video.cancelVideoFrameCallback?.(this.frameId);
            document.removeEventListener('visibilitychange', this.refresh);
            for (const event of ['playing', 'enterpictureinpicture', 'leavepictureinpicture']) this.video.removeEventListener(event, this.refresh);
        }
    }

    class PressureAdapter {
        constructor() { this.height = Infinity; this.frameRate = Infinity; this.bad = 0; this.good = 0; this.changedAt = 0; }

        update(bad, healthy, plan, now = Date.now()) {
            this.bad = bad ? this.bad + 1 : 0;
            this.good = healthy && !bad ? this.good + 1 : 0;
            if (this.bad >= 3) {
                if (plan.profile === 'text' && plan.frameRate > 15) this.frameRate = plan.frameRate > 30 ? 30 : 15;
                else if (plan.height > 576) this.height = lower(plan.height);
                else this.frameRate = plan.frameRate > 30 ? 30 : 15;
                this.changedAt = now;
                this.bad = this.good = 0;
            } else if (this.good >= 6 && now - this.changedAt >= 12000) {
                this.height = higher(this.height);
                this.frameRate = this.frameRate < 30 ? 30 : this.frameRate < 60 ? 60 : Infinity;
                this.changedAt = now;
                this.good = 0;
            }
        }
    }

    class TransportBudget {
        constructor(limit = 25000000) { this.limit = limit; this.ceiling = Infinity; this.estimate = null; this.good = 0; this.stamp = 0; }

        update(sample, reason, now = Date.now()) {
            if (!sample?.fresh || now - this.stamp < 1500) return;
            this.stamp = now;
            if (sample.available > 0) this.estimate = this.estimate === null ? sample.available : this.estimate * 0.7 + sample.available * 0.3;
            const congested = reason === 'bandwidth' || (sample.lossFresh && sample.loss > 0.05)
                || (sample.queueMs > 80 && sample.rtt > 0.25);
            if (congested) {
                const cap = this.estimate || (sample.bitrate > 0 ? sample.bitrate : null);
                if (cap) this.ceiling = Math.max(128000, Math.min(this.ceiling * 0.85, cap * 0.85));
                this.good = 0;
            } else if (++this.good >= 3 && this.ceiling !== Infinity) {
                this.ceiling = Math.min(this.limit, this.ceiling * 1.2);
            }
        }

        videoCeiling(hardLimit, audioReserve = 192000) {
            return Math.max(10000, Math.min(hardLimit, this.ceiling - audioReserve));
        }
    }

    function applyPlayout(receiver, profile) {
        if (!receiver || !('jitterBufferTarget' in receiver)) return;
        try { receiver.jitterBufferTarget = profiles[profile] ?? null; } catch (_) { }
    }

    Object.assign(Q, { ReceiverWatch, PressureAdapter, TransportBudget, checkedReceiverReport, applyPlayout, playoutProfiles: profiles });
})();
