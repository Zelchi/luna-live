(() => {
    const QUALITY = {
        '720': { height: 720, frameRate: 30, bitrate: 4000000 },
        '720-60': { height: 720, frameRate: 60, bitrate: 6000000 },
        '1080': { height: 1080, frameRate: 30, bitrate: 8000000 },
        '1080-60': { height: 1080, frameRate: 60, bitrate: 12000000 },
        'max-30': { height: null, frameRate: 30, bitrate: 24000000 },
        max: { height: null, frameRate: 60, bitrate: 36000000 },
    };

    function canShareScreen() {
        return !!(navigator.mediaDevices
            && typeof navigator.mediaDevices.getDisplayMedia === 'function');
    }

    class AudioMixer {
        constructor() {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) throw new Error('Web Audio indisponível neste navegador.');
            this.ctx = new Ctx();
            this.destination = this.ctx.createMediaStreamDestination();
            this.sources = new Map();

            this.ctx.addEventListener('statechange', () => {
                if (this.ctx.state === 'suspended') this.resume();
            });
        }

        get track() {
            return this.destination.stream.getAudioTracks()[0];
        }

        resume() {
            if (this.ctx && this.ctx.state === 'suspended') {
                return this.ctx.resume().catch(() => { });
            }
            return Promise.resolve();
        }

        add(key, stream) {
            if (!stream || stream.getAudioTracks().length === 0) return false;
            this.remove(key);
            const node = this.ctx.createMediaStreamSource(stream);
            const gain = this.ctx.createGain();
            node.connect(gain).connect(this.destination);
            this.sources.set(key, { node, gain, stream });
            return true;
        }

        setSourceGain(key, value) {
            const source = this.sources.get(key);
            if (source) source.gain.gain.value = value;
        }

        amplify(el) {
            if (el.__lunaAmplified) return true;
            if (!this.outputGain) {
                this.outputGain = this.ctx.createGain();
                this.outputGain.connect(this.ctx.destination);
            }
            try {
                this.ctx.createMediaElementSource(el).connect(this.outputGain);
                el.__lunaAmplified = true;
                return true;
            } catch (_) {
                return false;
            }
        }

        setOutputGain(value) {
            if (this.outputGain) this.outputGain.gain.value = value;
        }

        remove(key) {
            const source = this.sources.get(key);
            if (!source) return;
            try {
                source.node.disconnect();
                source.gain.disconnect();
            } catch (_) { }
            this.sources.delete(key);
        }

        close() {
            for (const key of Array.from(this.sources.keys())) this.remove(key);
            this.ctx.close().catch(() => { });
        }
    }

    async function captureStreamAudio(deviceId) {
        const audio = {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
        };
        if (deviceId) audio.deviceId = { exact: deviceId };
        const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
        return hintAudio(stream);
    }

    async function captureScreen(qualityKey, systemAudio, audioDeviceId = '') {
        const quality = QUALITY[qualityKey] || QUALITY['1080'];
        const useCustomAudio = Boolean(systemAudio && audioDeviceId);
        const video = { frameRate: { ideal: quality.frameRate, max: quality.frameRate } };

        const request = {
            video,
            audio: (systemAudio && !useCustomAudio) ? {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                suppressLocalAudioPlayback: false,
                restrictOwnAudio: true,
            } : false,
        };
        if (systemAudio && !useCustomAudio) {
            request.systemAudio = 'include';
            request.windowAudio = 'window';
            request.audioSelection = 'preferred';
        }

        let stream;
        try {
            stream = await navigator.mediaDevices.getDisplayMedia(request);
        } catch (err) {
            if (!systemAudio
                || useCustomAudio
                || !err
                || err.name !== 'NotReadableError'
                || /video source/i.test(err.message || '')) {
                throw err;
            }
            stream = await navigator.mediaDevices.getDisplayMedia({ video, audio: false });
        }

        let audioError = null;
        if (useCustomAudio) {
            try {
                const audioStream = await captureStreamAudio(audioDeviceId);
                for (const track of audioStream.getAudioTracks()) {
                    stream.addTrack(track);
                }
            } catch (err) {
                audioError = err;
            }
        }

        return { stream: hintAudio(stream), quality, audioError };
    }

    async function retuneScreen(track, qualityKey) {
        const quality = QUALITY[qualityKey];
        if (!quality || !track) return false;
        const wanted = { frameRate: { ideal: quality.frameRate, max: quality.frameRate } };
        try {
            await track.applyConstraints(wanted);
            return true;
        } catch (err) {
            console.warn('[luna] could not change the share quality', err);
            return false;
        }
    }

    function hintAudio(stream) {
        for (const audio of stream.getAudioTracks()) {
            if ('contentHint' in audio) audio.contentHint = 'music';
        }
        return stream;
    }

    function unusableDevice(err) {
        if (!err) return false;
        return err.name === 'OverconstrainedError'
            || err.name === 'NotFoundError'
            || err.name === 'NotReadableError';
    }

    async function captureCamera(qualityKey, facingMode = 'user', deviceId = null) {
        const quality = QUALITY[qualityKey] || QUALITY['720'];
        const video = {
            frameRate: { ideal: quality.frameRate || 30 },
        };
        if (deviceId) {
            video.deviceId = { exact: deviceId };
        } else if (facingMode) {
            video.facingMode = { ideal: facingMode };
        }
        if (quality.height) video.height = { ideal: quality.height };

        let stream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        } catch (err) {
            if (!deviceId || !unusableDevice(err)) throw err;
            delete video.deviceId;
            if (facingMode) video.facingMode = { ideal: facingMode };
            stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        }

        const track = stream.getVideoTracks()[0];
        if (track && 'contentHint' in track) track.contentHint = 'motion';
        return { stream, quality };
    }

    function captureMicrophone(deviceId) {
        const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
        if (deviceId) audio.deviceId = { ideal: deviceId };
        return navigator.mediaDevices.getUserMedia({ audio, video: false });
    }

    function stopStream(stream) {
        if (!stream) return;
        for (const track of stream.getTracks()) track.stop();
    }

    window.LunaMedia = {
        QUALITY,
        AudioMixer,
        captureScreen,
        captureStreamAudio,
        retuneScreen,
        captureCamera,
        captureMicrophone,
        stopStream,
    };
    Object.defineProperty(window.LunaMedia, 'canShareScreen', {
        get: canShareScreen,
        configurable: true,
        enumerable: true,
    });
})();
