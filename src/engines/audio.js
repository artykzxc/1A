export function createAudioEngine(storage) {
        /* ===== Звук v3: слои, фильтр, реверберация, у каждой темы свой «голос» ===== */
        const SND_KEY = "pi-sound";
        const SND_MODES = ["on", "soft", "off"];
        let soundMode = "on";
        let audioVolume = 65, hapticsEnabled = true;
        let lastEvent = -Infinity;
        try {
            const stored = storage.getItem("pi-audio-volume");
            if (stored !== null && Number.isFinite(Number(stored))) audioVolume = Math.max(0, Math.min(100, Number(stored)));
            hapticsEnabled = storage.getItem("pi-haptics") !== "0";
        } catch (_) {}
        const audioNodes = new Set();
        let idleTimer = 0;
        const voiceLimit = () => (navigator.hardwareConcurrency || 4) <= 4 ? 8 : 12;
        function scheduleIdle() {
            clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
                if (!audioNodes.size && actx?.state === 'running') actx.suspend().catch(() => {});
            }, 20000);
        }
        function suspendAudio() {
            clearTimeout(idleTimer);
            stopAudio();
            if (actx?.state === 'running') actx.suspend().catch(() => {});
        }
        document.addEventListener('visibilitychange', () => { if (document.hidden) suspendAudio(); });
        const lastSfx = new Map();
        function quietAudio() { return document.hidden || soundMode === "off" || audioVolume === 0; }
        function updateAudioGain() {
            if (master && actx) master.gain.setTargetAtTime(quietAudio() ? 0 : audioVolume / 100 * 0.65, actx.currentTime, 0.015);
        }
        function trackAudio(nodes, sources) {
            const entry = {nodes, sources}; audioNodes.add(entry);
            let remaining = sources.length;
            const cleanup = () => { if (--remaining > 0) return; nodes.forEach(n => {try {n.disconnect()} catch (_) {}}); audioNodes.delete(entry); if (!audioNodes.size) scheduleIdle(); };
            sources.forEach(n => n.addEventListener("ended", cleanup, {once:true}));
        }
        function stopAudio() {
            for (const entry of audioNodes) {entry.sources.forEach(n => {try {n.stop()} catch (_) {}}); entry.nodes.forEach(n => {try {n.disconnect()} catch (_) {}});}
            audioNodes.clear();
            scheduleIdle();
        }
        try {
            const savedSnd = storage.getItem(SND_KEY);
            if (SND_MODES.includes(savedSnd)) soundMode = savedSnd;
        } catch (_) {}

        let actx = null;
        let master = null;
        let analyser = null;
        let reverb = null;
        let noiseBuf = null;

        const VOICES = {
            almighty: { type: "triangle", detune: 5, cutoff: 1050, q: 0.65, reverb: 0.12, mul: 0.5, vol: 0.36, attack: 0.018, ring: 1.25 },
            requiem: { type: "sine", bell: true, cutoff: 4200, q: 0.55, reverb: 0.16, mul: 1, vol: 0.26, attack: 0.008, ring: 0.95 },
            transcendence: { type: "sine", detune: 9, cutoff: 2600, q: 0.65, reverb: 0.38, mul: 0.75, vol: 0.32, attack: 0.028, ring: 1.55 },
        };

        function makeImpulse(ctx, seconds, decay) {
            const len = Math.floor(ctx.sampleRate * seconds);
            const buf = ctx.createBuffer(2, len, ctx.sampleRate);
            for (let c = 0; c < 2; c++) {
                const d = buf.getChannelData(c);
                for (let i = 0; i < len; i++) {
                    d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
                }
            }
            return buf;
        }

        function getCtx() {
            if (quietAudio()) return null;
            if (!actx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                try {
                    actx = new AC();
                    master = actx.createGain();
                    master.gain.value = quietAudio() ? 0 : audioVolume / 100 * 0.65;
                    const comp = actx.createDynamicsCompressor();
                    comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.12;
                    master.connect(comp);
                    analyser = actx.createAnalyser();
                    analyser.fftSize = 256;
                    comp.connect(analyser);
                    analyser.connect(actx.destination);
                    reverb = actx.createConvolver();
                    reverb.buffer = makeImpulse(actx, 1.5, 2.8);
                    const wet = actx.createGain();
                    wet.gain.value = 0.9;
                    reverb.connect(wet);
                    wet.connect(master);
                } catch (_) {
                    if (actx) actx.close().catch(() => {});
                    actx = master = analyser = reverb = noiseBuf = null;
                    return null;
                }
            }
            if (actx.state === "suspended" || actx.state === "interrupted") { try { const r = actx.resume(); if (r && r.catch) r.catch(() => {}); } catch (_) {} }
            scheduleIdle();
            return actx;
        }

        function voice() {
            return VOICES[document.documentElement.getAttribute("data-theme")] || VOICES.almighty;
        }

        function level() {
            return soundMode === "soft" ? 0.4 : 1;
        }

        function tone(freq, at, dur, vol, slideTo) {
            if (quietAudio() || audioNodes.size >= voiceLimit()) return;
            const ctx = getCtx();
            if (!ctx) return;
            const v = voice();
            const t0 = ctx.currentTime + at + 0.005;
            const len = dur * v.ring;
            const f0 = freq * v.mul * (1 + (Math.random() - 0.5) * 0.012);
            const peak = (vol || 0.5) * v.vol * level();

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, t0);
            env.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(v.attack, len * 0.35));
            env.gain.exponentialRampToValueAtTime(0.0001, t0 + len);

            const lp = ctx.createBiquadFilter();
            lp.type = "lowpass";
            lp.frequency.value = v.cutoff;
            lp.Q.value = v.q;

            env.connect(lp);
            lp.connect(master);
            const send = ctx.createGain();
            send.gain.value = v.reverb;
            lp.connect(send);
            send.connect(reverb);

            const parts = v.bell
                ? [[1, 1, 0], [2.76, 0.35, 0], [5.4, 0.15, 0]]
                : [[1, 0.6, -v.detune], [1, 0.6, v.detune]];

            const nodes = [env, lp, send], sources = [];
            parts.forEach((part) => {
                const m = part[0];
                const osc = ctx.createOscillator();
                osc.type = v.type;
                osc.frequency.setValueAtTime(f0 * m, t0);
                if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo * v.mul * m, t0 + len);
                if (part[2]) osc.detune.value = part[2];
                const g = ctx.createGain();
                g.gain.setValueAtTime(part[1], t0);
                if (m > 1) g.gain.exponentialRampToValueAtTime(0.0001, t0 + len / m);
                osc.connect(g);
                g.connect(env);
                nodes.push(osc, g); sources.push(osc);
                osc.start(t0);
                osc.stop(t0 + len + 0.05);
            });
            trackAudio(nodes, sources);
        }

        function noise(at, dur, vol, fromHz, toHz) {
            if (quietAudio() || audioNodes.size >= voiceLimit()) return;
            const ctx = getCtx();
            if (!ctx) return;
            if (!noiseBuf) {
                noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
                const d = noiseBuf.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            }
            const t0 = ctx.currentTime + at + 0.005;
            const src = ctx.createBufferSource();
            src.buffer = noiseBuf;
            const bp = ctx.createBiquadFilter();
            bp.type = "bandpass";
            bp.Q.value = 1.2;
            bp.frequency.setValueAtTime(fromHz, t0);
            bp.frequency.exponentialRampToValueAtTime(toHz, t0 + dur);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(vol * level() * (voice().bell ? 0.18 : voice().type === "sine" ? 0.35 : 0.65), t0 + dur * 0.3);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            src.connect(bp);
            bp.connect(g);
            g.connect(master);
            const send = ctx.createGain();
            send.gain.value = voice().reverb;
            g.connect(send);
            send.connect(reverb);
            src.start(t0);
            src.stop(t0 + dur + 0.02);
            trackAudio([src,bp,g,send], [src]);
        }

        const signatures = {
            almighty: () => { tone(440, 0, 0.20, 0.45, 330); tone(660, 0.12, 0.24, 0.28); },
            requiem: () => { tone(784, 0, 0.10, 0.38); tone(1175, 0.10, 0.17, 0.25); },
            transcendence: () => { tone(440, 0, 0.30, 0.32); tone(660, 0.08, 0.34, 0.28); tone(880, 0.18, 0.38, 0.22); },
        };
        const PENTA = [523, 587, 659, 784, 880, 1047];

        const SFX = {
            'lesson-start': () => { tone(523, 0, 0.13, 0.32); tone(784, 0.13, 0.20, 0.28); },
            'lesson-end': () => { tone(784, 0, 0.13, 0.28); tone(523, 0.13, 0.22, 0.26); },
            'day-end': () => { [523,659,784,1047].forEach((f,i) => tone(f,i*0.12,0.26,0.28)); },
            accent: () => { tone(740, 0, 0.07, 0.35); tone(988, 0.045, 0.10, 0.25); },
            close: () => tone(620, 0, 0.09, 0.28, 420),
            touch: () => tone(520, 0, 0.045, 0.22),
            notification: () => { tone(660, 0, 0.14, 0.35); tone(880, 0.15, 0.18, 0.3); },
            day: (d) => {
                const f = PENTA[(((d || 1) - 1) % 6 + 6) % 6];
                tone(f, 0, 0.1, 0.55);
                tone(f * 2, 0.03, 0.07, 0.25);
                noise(0, 0.04, 0.12, 4000, 6000);
            },
            group: () => {
                tone(440, 0, 0.08, 0.55);
                tone(660, 0.07, 0.12, 0.55);
                noise(0, 0.1, 0.1, 800, 3000);
            },
            filter: () => {
                tone(600, 0, 0.06, 0.4, 480);
                noise(0, 0.03, 0.1, 3000, 5000);
            },
            done: () => {
                [660, 880, 1320, 1760].forEach((f, i) => tone(f, i * 0.07, 0.14 + i * 0.03, 0.5 - i * 0.05));
                noise(0.2, 0.25, 0.12, 5000, 9000);
            },
            undo: () => {
                tone(660, 0, 0.08, 0.5);
                tone(440, 0.07, 0.16, 0.5);
            },
            open: () => {
                noise(0, 0.16, 0.18, 500, 3500);
                tone(380, 0, 0.12, 0.45, 760);
            },
            save: () => {
                [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.18 + i * 0.04, 0.5));
            },
            clear: () => {
                noise(0, 0.18, 0.2, 3500, 400);
                tone(500, 0, 0.16, 0.45, 200);
            },
            theme: () => (signatures[document.documentElement.dataset.theme] || signatures.almighty)(),
            win: () => {
                [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.075, 0.28, 0.5));
                [523, 659, 784, 1047].forEach((f) => tone(f, 0.5, 0.6, 0.35));
                noise(0.45, 0.6, 0.15, 3000, 10000);
            },
            on: () => {
                tone(600, 0, 0.06, 0.5);
                tone(900, 0.06, 0.1, 0.5);
            },
            soft: () => tone(700, 0, 0.08, 0.5),
            focus: () => tone(900, 0, 0.03, 0.25),
            key: () => tone(1100 + Math.random() * 300, 0, 0.02, 0.15)
        };

        function sfx(name, arg, preview = false) {
            try {
                if (quietAudio() || typeof SFX[name] !== "function") return;
                const now = performance.now();
                if (!preview && now - (lastSfx.get(name) ?? -Infinity) < (name === "key" ? 85 : 100)) return;
                if (!preview && now - lastEvent < 65) return;
                lastEvent = now;
                lastSfx.set(name, now);
                SFX[name](arg);
                return true;
            } catch (_) {}
        }

        // Automatic events never unlock audio or queue sounds for later playback.
        function contextualAudio(event) {
            if (quietAudio() || actx?.state !== 'running') return;
            if (['lesson-start','lesson-end','day-end'].includes(event)) sfx(event);
            else if (event === 'restore') sfx('save');
        }

        function buzz(pattern) {
            try {
                if (hapticsEnabled && !document.hidden && navigator.vibrate) navigator.vibrate(pattern);
            } catch (_) {}
        }


    return {
        SND_KEY, SND_MODES, sfx, contextualAudio, buzz, stopAudio, updateAudioGain,
        quietAudio, getCtx,
        get analyser() { return analyser; },
        get activeVoices() { return audioNodes.size; },
        get soundMode() { return soundMode; },
        set soundMode(value) { soundMode = value; },
        get audioVolume() { return audioVolume; },
        set audioVolume(value) { audioVolume = value; },
        get hapticsEnabled() { return hapticsEnabled; },
        set hapticsEnabled(value) { hapticsEnabled = value; },
    };
}
