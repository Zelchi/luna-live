window.LunaSounds = (() => {
    const BELL = [[1, 1, 1], [2.01, 0.30, 0.55], [3.02, 0.11, 0.32]];
    const WOOD = [[1, 1, 1], [1.5, 0.34, 0.6], [2.98, 0.12, 0.28]];
    const SOFT = [[1, 1, 1], [2, 0.18, 0.5]];

    const VOICES = {
        'share-start': { steps: [[392, 0], [587.33, 0.075]], partials: WOOD, decay: 0.36, level: 0.26, open: [2600, 700] },
        'share-stop': { steps: [[587.33, 0], [392, 0.075]], partials: WOOD, decay: 0.36, level: 0.23, open: [2200, 600] },

        joined: { steps: [[659.25, 0], [987.77, 0.07]], partials: BELL, decay: 0.30, level: 0.22, open: [5000, 1400] },
        left: { steps: [[987.77, 0], [659.25, 0.07]], partials: BELL, decay: 0.30, level: 0.19, open: [4200, 1100] },

        'camera-on': { steps: [[493.88, 0]], glide: 1.5, partials: SOFT, decay: 0.26, level: 0.21, open: [3400, 1000] },
        'camera-off': { steps: [[740, 0]], glide: 0.667, partials: SOFT, decay: 0.26, level: 0.19, open: [3000, 900] },

        message: { steps: [[880, 0]], partials: BELL, decay: 0.26, level: 0.20, open: [5200, 1500] },
        'message-sent': { steps: [[1318.51, 0]], partials: SOFT, decay: 0.13, level: 0.09, open: [5200, 2000] },
    };

    const REPEAT_GAP_MS = 140;

    const ATTACK = 0.006;

    let ctx = null;
    let master = null;
    let enabled = true;
    let muted = false;
    let volume = 1;
    let sinkId = '';
    const lastPlayed = new Map();

    function engine() {
        if (ctx) return ctx;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        try {
            ctx = new Ctx();
            master = ctx.createGain();
            master.gain.value = volume;
            master.connect(ctx.destination);
            applySink();
        } catch (_) {
            ctx = null;
            master = null;
        }
        return ctx;
    }

    function applySink() {
        if (!ctx || typeof ctx.setSinkId !== 'function') return;
        try {
            ctx.setSinkId(sinkId || '').catch(() => { });
        } catch (_) {
        }
    }

    function partial(out, at, frequency, glide, ratio, loudness, decay, level) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(frequency * ratio, at);
        if (glide && glide !== 1) {
            osc.frequency.exponentialRampToValueAtTime(frequency * ratio * glide, at + decay * 0.34);
        }
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(level * loudness, at + ATTACK);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
        osc.connect(gain).connect(out);
        osc.start(at);
        osc.stop(at + decay + 0.02);
    }

    function play(name) {
        if (!enabled || muted || volume <= 0) return;
        const voice = VOICES[name];
        if (!voice) return;

        const now = Date.now();
        if (now - (lastPlayed.get(name) || 0) < REPEAT_GAP_MS) return;
        lastPlayed.set(name, now);

        const audio = engine();
        if (!audio || !master) return;

        const start = () => {
            if (!enabled || muted || ctx !== audio || !master) return;
            try {
                const at = audio.currentTime + 0.01;
                const span = voice.decay + (voice.steps[voice.steps.length - 1][1] || 0);

                const tone = audio.createBiquadFilter();
                tone.type = 'lowpass';
                tone.Q.value = 0.7;
                tone.frequency.setValueAtTime(voice.open[0], at);
                tone.frequency.exponentialRampToValueAtTime(voice.open[1], at + span);
                tone.connect(master);

                for (const [frequency, offset] of voice.steps) {
                    for (const [ratio, loudness, decayScale] of voice.partials) {
                        partial(tone, at + offset, frequency, voice.glide, ratio, loudness,
                            voice.decay * decayScale, voice.level);
                    }
                }
            } catch (_) {
                ctx = null;
                master = null;
            }
        };

        if (audio.state === 'suspended') {
            audio.resume().then(start).catch(() => { });
            return;
        }
        start();
    }

    function setEnabled(on) {
        enabled = !!on;
    }

    function setMuted(on) {
        muted = !!on;
    }

    function setVolume(value) {
        volume = Math.max(0, Math.min(1, Number(value) || 0));
        if (master) master.gain.value = volume;
    }

    function setSinkId(id) {
        sinkId = id || '';
        applySink();
    }

    return { play, setEnabled, setMuted, setVolume, setSinkId, names: Object.keys(VOICES) };
})();
