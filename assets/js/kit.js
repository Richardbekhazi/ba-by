/**
 * ba-by.ca toy kit: shared sound, voice, screens, celebrations and effects for every game.
 * Load after site-lang.js. Everything lives on window.Kit.
 *
 *   Kit.topbar()                 home + back + sound + EN/FR buttons
 *   Kit.show(screen)             switch screens (cancels that screen's timers and speech)
 *   Kit.later(fn, ms)            a timer that is dropped when the screen changes
 *   Kit.say(en, fr)              speak in the site language
 *   Kit.sfx.pop() / boing(f) …   friendly synth sounds
 *   Kit.burst(x, y, colors, n)   sparkles, Kit.confetti(), Kit.cheer(text)
 */
(function () {
    'use strict';
    const lang = window.BabyLang;
    const T = (en, fr) => lang.t(en, fr);
    const $ = (sel, root) => (root || document).querySelector(sel);
    const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---------- Storage that never throws ----------
    const store = {
        get(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (e) { return fallback; } },
        set(key, value) { try { localStorage.setItem(key, String(value)); } catch (e) { /* not saved */ } },
        json(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; } },
        setJson(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* not saved */ } }
    };
    // A saved level number between 0 and max - 1.
    function levelStore(key, max) {
        return {
            get() { const n = Number(store.get(key, 0)); return Number.isInteger(n) && n >= 0 && n < max ? n : 0; },
            set(n) { store.set(key, Math.max(0, Math.min(max - 1, n))); }
        };
    }

    // ---------- Sound ----------
    let ac = null, out = null;
    let muted = store.get('baby-muted', '0') === '1';
    const muteListeners = [];
    function audio() {
        if (muted) return null;
        try {
            if (!ac) {
                ac = new (window.AudioContext || window.webkitAudioContext)();
                // Every sound goes through one soft bus: a gentle treble cut and a limiter,
                // so stacked beeps never sound harsh or clip.
                const soften = ac.createBiquadFilter();
                soften.type = 'lowpass';
                soften.frequency.value = 3200;
                const limit = ac.createDynamicsCompressor();
                limit.threshold.value = -18;
                limit.ratio.value = 6;
                const master = ac.createGain();
                master.gain.value = 0.8;
                soften.connect(limit).connect(master).connect(ac.destination);
                out = soften;
            }
            if (ac.state === 'suspended') ac.resume();
            return ac;
        } catch (e) { return null; }
    }
    function tone(freq, opts) {
        const a = audio();
        if (!a) return;
        const o = Object.assign({ at: 0, dur: 0.3, vol: 0.16, type: 'sine', to: null, vibrato: 0 }, opts);
        const t0 = a.currentTime + o.at;
        const osc = a.createOscillator();
        const gain = a.createGain();
        osc.type = o.type;
        osc.frequency.setValueAtTime(freq, t0);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
        if (o.vibrato) {
            const lfo = a.createOscillator();
            const depth = a.createGain();
            lfo.frequency.value = 6;
            depth.gain.value = o.vibrato;
            lfo.connect(depth).connect(osc.frequency);
            lfo.start(t0);
            lfo.stop(t0 + o.dur + 0.05);
        }
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(o.vol, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
        osc.connect(gain).connect(out);
        osc.start(t0);
        osc.stop(t0 + o.dur + 0.05);
    }
    // Soft noise burst for splashes, whooshes and drums.
    function noise(opts) {
        const a = audio();
        if (!a) return;
        const o = Object.assign({ at: 0, dur: 0.25, vol: 0.12, freq: 1200, q: 0.8, type: 'bandpass' }, opts);
        const t0 = a.currentTime + o.at;
        const len = Math.ceil(a.sampleRate * o.dur);
        const buffer = a.createBuffer(1, len, a.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = a.createBufferSource();
        src.buffer = buffer;
        const filter = a.createBiquadFilter();
        filter.type = o.type;
        filter.frequency.value = o.freq;
        filter.Q.value = o.q;
        const gain = a.createGain();
        gain.gain.value = o.vol;
        src.connect(filter).connect(gain).connect(out);
        src.start(t0);
    }
    const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const note = i => PENTA[((i % PENTA.length) + PENTA.length) % PENTA.length];
    const sfx = {
        pop: () => { tone(520, { to: 1040, dur: 0.12, vol: 0.18 }); tone(1560, { at: 0.03, dur: 0.06, vol: 0.05, type: 'triangle' }); },
        boing: (f = 440) => { tone(f, { dur: 0.32, vol: 0.18 }); tone(f / 2, { to: f, dur: 0.16, vol: 0.12, type: 'triangle' }); },
        plink: i => tone(note(i), { dur: 0.22, vol: 0.13, type: 'triangle' }),
        cheer: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { at: i * 0.08, dur: 0.32, vol: 0.12 })),
        fanfare: () => [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.34, vol: 0.11 })),
        oops: () => tone(300, { to: 220, dur: 0.18, vol: 0.1, type: 'triangle' }),
        whoosh: () => noise({ dur: 0.35, freq: 900, q: 0.6, vol: 0.1 }),
        splash: () => { noise({ dur: 0.4, freq: 1800, q: 0.5, vol: 0.12 }); tone(380, { to: 520, dur: 0.15, vol: 0.06 }); },
        sparkle: () => [1568, 2093, 2637].forEach((f, i) => tone(f, { at: i * 0.06, dur: 0.18, vol: 0.06 })),
        drum: (f = 110) => { tone(f, { to: f / 2, dur: 0.25, vol: 0.3 }); noise({ dur: 0.08, freq: 3000, vol: 0.05 }); },
        click: () => tone(900, { dur: 0.05, vol: 0.06, type: 'square' }),
        munch: () => [0, 0.12, 0.24].forEach(at => noise({ at, dur: 0.07, freq: 700, q: 1.5, vol: 0.12 })),
        honk: () => { tone(392, { dur: 0.16, vol: 0.07, type: 'square' }); tone(494, { dur: 0.16, vol: 0.06, type: 'square' }); tone(392, { at: 0.2, dur: 0.2, vol: 0.07, type: 'square' }); tone(494, { at: 0.2, dur: 0.2, vol: 0.06, type: 'square' }); },
        squeak: () => { tone(1300, { to: 1900, dur: 0.09, vol: 0.08, type: 'triangle' }); tone(1500, { at: 0.1, to: 2100, dur: 0.09, vol: 0.08, type: 'triangle' }); },
        grow: () => [0, 2, 4, 5, 7].forEach((n, i) => tone(note(n + 3), { at: i * 0.07, dur: 0.2, vol: 0.08 }))
    };
    function setMuted(v) {
        muted = v;
        store.set('baby-muted', v ? '1' : '0');
        if (v) hush();
        muteListeners.forEach(fn => fn(v));
    }

    // ---------- Voice ----------
    function say(en, fr, opts) {
        if (muted) return null;
        return lang.speak(en, fr, Object.assign({ pitch: 1.1, rate: 0.92 }, opts));
    }
    function hush() { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); }

    // ---------- Timers tied to the current screen ----------
    let session = 0;
    function later(fn, ms) {
        const mine = session;
        return setTimeout(() => { if (mine === session) fn(); }, ms);
    }
    function newSession() { session++; }

    // ---------- Top bar ----------
    const HOME_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="23" fill="#FF7A45"/><path d="M2 26 A22 22 0 0 0 46 26 A23 20 0 0 1 2 26 Z" fill="#E85A28" opacity="0.55"/><path d="M24 12.5 L35.5 22 V33.5 a2.5 2.5 0 0 1 -2.5 2.5 H28 V29 a4 4 0 0 0 -8 0 V36 H15 a2.5 2.5 0 0 1 -2.5 -2.5 V22 Z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
    const BACK_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="23" fill="#3D9BF0"/><path d="M2 26 A22 22 0 0 0 46 26 A23 20 0 0 1 2 26 Z" fill="#2177C9" opacity="0.55"/><path d="M25 14 L15 24 L25 34 M16 24 H34" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    let topEl = null;
    let backBtn = null;
    let onBack = null;
    function topbar(options) {
        const opts = Object.assign({ sound: true, lang: true }, options);
        onBack = opts.onBack || null;
        const bar = document.createElement('nav');
        topEl = bar;
        bar.className = 'kit-top';
        bar.setAttribute('aria-label', T('Game buttons', 'Boutons du jeu'));
        bar.innerHTML = `<a class="kit-round" href="/" aria-label="${T('Back to games', 'Retour aux jeux')}">${HOME_SVG}</a>`
            + `<button type="button" class="kit-round" id="kit-back" hidden aria-label="${T('Back', 'Retour')}">${BACK_SVG}</button>`
            + '<span class="kit-spacer"></span>'
            + (opts.sound ? '<button type="button" class="kit-round" id="kit-sound"></button>' : '')
            + (opts.lang ? '<span id="kit-lang"></span>' : '');
        document.body.prepend(bar);
        backBtn = $('#kit-back', bar);
        backBtn.addEventListener('click', () => { sfx.click(); if (onBack) onBack(); });
        const soundBtn = $('#kit-sound', bar);
        if (soundBtn) {
            const paint = () => {
                soundBtn.textContent = muted ? '🔇' : '🔊';
                soundBtn.setAttribute('aria-label', muted ? T('Turn sound on', 'Activer le son') : T('Turn sound off', 'Couper le son'));
                soundBtn.setAttribute('aria-pressed', String(!muted));
            };
            soundBtn.addEventListener('click', () => { setMuted(!muted); paint(); if (!muted) sfx.pop(); });
            paint();
            lang.onChange(paint);
        }
        if (opts.lang) lang.mountToggle($('#kit-lang', bar));
        lang.onChange(() => {
            bar.querySelector('a').setAttribute('aria-label', T('Back to games', 'Retour aux jeux'));
            backBtn.setAttribute('aria-label', T('Back', 'Retour'));
        });
        return bar;
    }
    function setBack(fn) { onBack = fn; }

    // Compact 1-tap mode switcher mounted in the top bar (so games can open straight into play).
    function modes(list) {
        if (!topEl) topbar();
        const wrap = document.createElement('div');
        wrap.className = 'kit-tabs';
        wrap.setAttribute('role', 'group');
        wrap.setAttribute('aria-label', T('Game modes', 'Modes de jeu'));
        let activeId = null;
        function renderTabs() {
            wrap.setAttribute('aria-label', T('Game modes', 'Modes de jeu'));
            wrap.innerHTML = list.map(m => {
                const label = T(m.en, m.fr);
                return `<button type="button" class="kit-tab" data-id="${m.id}" style="--c:${m.color || 'var(--pink)'}" aria-pressed="${m.id === activeId}" aria-label="${label}" title="${label}"><span class="ico" aria-hidden="true">${m.ico}</span><span class="lbl">${label}</span></button>`;
            }).join('');
        }
        function set(id) {
            activeId = id;
            wrap.querySelectorAll('.kit-tab').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
        }
        wrap.addEventListener('click', e => {
            const btn = e.target.closest('.kit-tab');
            if (!btn) return;
            const item = list.find(m => m.id === btn.dataset.id);
            if (!item || item.id === activeId) return;
            sfx.pop();
            set(item.id);
            if (item.onSelect) item.onSelect();
        });
        renderTabs();
        lang.onChange(renderTabs);
        const spacer = topEl.querySelector('.kit-spacer');
        const rightSpacer = document.createElement('span');
        rightSpacer.className = 'kit-spacer';
        spacer.after(wrap, rightSpacer);
        return { set, el: wrap };
    }

    // ---------- Screens ----------
    const leaveHooks = new Map();
    let current = null;
    function show(screen, options) {
        const opts = Object.assign({ back: true }, options);
        if (current && current !== screen && leaveHooks.has(current)) leaveHooks.get(current)();
        newSession();
        hush();
        document.querySelectorAll('.kit-screen').forEach(s => { s.hidden = s !== screen; });
        current = screen;
        if (backBtn) backBtn.hidden = !opts.back;
        window.scrollTo(0, 0);
    }
    function onLeave(screen, fn) { leaveHooks.set(screen, fn); }

    // ---------- Little helpers ----------
    const shuffle = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
    const pick = list => list[Math.floor(Math.random() * list.length)];
    function bounce(el, cls) {
        if (!el) return;
        el.classList.remove('squish', 'wobble', 'dance');
        void el.offsetWidth;
        el.classList.add(cls || 'squish');
        el.addEventListener('animationend', () => el.classList.remove(cls || 'squish'), { once: true });
    }
    function centerOf(el) {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
    }
    function tint(color) { document.documentElement.style.setProperty('--tint', color); }
    function stars(el, total, won, popIndex) {
        el.innerHTML = Array.from({ length: total }, (_, i) => `<span class="${i < won ? '' : 'off'}${i === popIndex ? ' pop' : ''}">⭐</span>`).join('');
        el.setAttribute('aria-label', T(`${won} of ${total} stars`, `${won} étoiles sur ${total}`));
    }
    let cheerEl = null, cheerTimer = 0;
    function cheer(text, ms) {
        if (!cheerEl) {
            cheerEl = document.createElement('div');
            cheerEl.className = 'kit-cheer';
            cheerEl.setAttribute('role', 'status');
            document.body.appendChild(cheerEl);
        }
        cheerEl.textContent = text;
        cheerEl.classList.add('show');
        clearTimeout(cheerTimer);
        cheerTimer = setTimeout(() => cheerEl.classList.remove('show'), ms || 1600);
    }
    function hideCheer() { if (cheerEl) cheerEl.classList.remove('show'); }

    // A numbered level grid: open(n) says if it can be picked, onPick(n) starts it.
    function picker(container, opts) {
        const colors = ['#FF7A7A', '#FF9F2E', '#F5C518', '#4CC26A', '#2EC4B6', '#4DA3F2', '#8C6CF0', '#F06CB4'];
        container.classList.add('kit-picker');
        container.innerHTML = Array.from({ length: opts.count }, (_, n) => {
            const open = opts.open(n);
            return `<button type="button" class="kit-tile${open ? '' : ' locked'}" data-n="${n}" style="--c:${colors[n % colors.length]};animation-delay:${n * 0.03}s"
                aria-label="${T(`Level ${n + 1}`, `Niveau ${n + 1}`)}${open ? '' : ', ' + T('locked', 'verrouillé')}">${n + 1}</button>`;
        }).join('');
        container.onclick = event => {
            const tile = event.target.closest('.kit-tile');
            if (!tile) return;
            const n = Number(tile.dataset.n);
            if (!opts.open(n)) { bounce(tile, 'wobble'); sfx.oops(); return; }
            sfx.pop();
            opts.onPick(n);
        };
    }

    // ---------- Effects canvas ----------
    let fx = null, fxCtx = null, parts = [], running = false, lastT = 0;
    function ensureFx() {
        if (fx) return;
        fx = document.createElement('canvas');
        fx.id = 'kit-fx';
        fx.setAttribute('aria-hidden', 'true');
        document.body.appendChild(fx);
        fxCtx = fx.getContext('2d');
        const resize = () => {
            const d = Math.min(window.devicePixelRatio || 1, 2);
            fx.width = Math.round(innerWidth * d);
            fx.height = Math.round(innerHeight * d);
            fxCtx.setTransform(d, 0, 0, d, 0, 0);
        };
        window.addEventListener('resize', resize);
        resize();
    }
    const COLORS = ['#FF6B8B', '#FFD54A', '#3FC9C0', '#A66BFF', '#4FB8FF', '#FF9F43', '#4CC26A'];
    function addPart(p) {
        if (parts.length > 420) return;
        parts.push(p);
        if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(tickFx); }
    }
    function burst(x, y, colors, n, power) {
        if (reduceMotion()) return;
        ensureFx();
        const list = colors && colors.length ? colors : COLORS;
        const pw = power || 1;
        for (let i = 0; i < (n || 24); i++) {
            const a = Math.random() * Math.PI * 2, s = (2 + Math.random() * 6) * pw;
            addPart({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2.5 * pw, g: 0.22, life: 1, decay: 0.018 + Math.random() * 0.012,
                r: 4 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
                shape: Math.random() < 0.45 ? 'star' : 'dot', color: list[i % list.length] });
        }
    }
    function burstFrom(el, colors, n, power) { const [x, y] = centerOf(el); burst(x, y, colors, n, power); }
    function confetti(n) {
        if (reduceMotion()) return;
        ensureFx();
        for (let i = 0; i < (n || 120); i++) {
            addPart({ x: Math.random() * innerWidth, y: -20 - Math.random() * 120, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3,
                g: 0.05, life: 1.6, decay: 0.006, r: 5 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.25,
                shape: Math.random() < 0.3 ? 'star' : 'paper', color: COLORS[i % COLORS.length] });
        }
    }
    function starPath(c, r) {
        c.beginPath();
        for (let i = 0; i < 10; i++) {
            const rr = i % 2 ? r * 0.45 : r, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
            c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        c.closePath();
    }
    function tickFx(now) {
        const k = Math.min(3, (now - lastT) / 16.67);
        lastT = now;
        fxCtx.clearRect(0, 0, innerWidth, innerHeight);
        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.vy += p.g * k; p.x += p.vx * k; p.y += p.vy * k; p.rot += p.vr * k;
            p.vx *= Math.pow(0.985, k);
            p.life -= p.decay * k;
            if (p.life <= 0 || p.y > innerHeight + 40) { parts.splice(i, 1); continue; }
            fxCtx.globalAlpha = Math.min(1, p.life * 1.4);
            fxCtx.fillStyle = p.color;
            fxCtx.save();
            fxCtx.translate(p.x, p.y);
            fxCtx.rotate(p.rot);
            if (p.shape === 'star') { starPath(fxCtx, p.r); fxCtx.fill(); }
            else if (p.shape === 'paper') fxCtx.fillRect(-p.r, -p.r * 0.35, p.r * 2, p.r * 0.7);
            else { fxCtx.beginPath(); fxCtx.arc(0, 0, p.r * 0.7, 0, Math.PI * 2); fxCtx.fill(); }
            fxCtx.restore();
        }
        fxCtx.globalAlpha = 1;
        if (parts.length) requestAnimationFrame(tickFx);
        else { running = false; fxCtx.clearRect(0, 0, innerWidth, innerHeight); }
    }

    // An emoji (or any text) hops from one element to another, then done() runs.
    function flyTo(text, fromEl, toEl, options) {
        const opts = Object.assign({ size: 64, ms: 650, arc: 90, done: null }, options);
        const [fx0, fy0] = centerOf(fromEl);
        const [tx, ty] = centerOf(toEl);
        if (reduceMotion()) { if (opts.done) opts.done(); return; }
        const el = document.createElement('div');
        el.className = 'kit-flyer';
        if (text.startsWith('<img')) el.innerHTML = text; else el.textContent = text;
        el.style.fontSize = opts.size + 'px';
        el.style.left = fx0 + 'px';
        el.style.top = fy0 + 'px';
        document.body.appendChild(el);
        const dx = tx - fx0, dy = ty - fy0;
        const anim = el.animate([
            { transform: 'translate(-50%, -50%) scale(1)' },
            { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - opts.arc}px)) scale(1.2) rotate(-12deg)`, offset: 0.5 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${opts.endScale || 1}) rotate(6deg)` }
        ], { duration: opts.ms, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'forwards' });
        anim.onfinish = () => { el.remove(); if (opts.done) opts.done(); };
    }

    // ---------- Waving cloth (flags, finished puzzle pictures) ----------
    // A picture waves like cloth on a <canvas>, drawn in thin strips moved by a wave, with light and
    // shadow on the folds. With HTML-in-Canvas (Chrome/Edge 157+) the canvas's drawable child element
    // is drawn live; every other browser draws the same picture from an SVG image, so all look alike.
    const htmlInCanvas = (() => {
        try {
            const cv = document.createElement('canvas');
            cv.setAttribute('content', 'drawable');
            return cv.content === 'drawable' && 'drawElementImage' in CanvasRenderingContext2D.prototype && 'requestPaint' in cv;
        } catch (e) { return false; }
    })();
    function wave(cv, options) {
        const o = Object.assign({ element: null, svg: '', aspect: 1.5, pole: false, amp: 0.07, radius: 10 }, options);
        const ctx = cv.getContext('2d');
        const useEl = !!(o.element && htmlInCanvas);
        const calm = reduceMotion();
        let W = 0, H = 0, dpr = 1, x0 = 0, y0 = 0, fw = 0, fh = 0, A = 0, pw = 0, off = null, img = null, stopped = false;
        if (!useEl) {
            img = new Image();
            img.onload = () => { fit(); kick(); };
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.svg);
        }
        function fit() {
            dpr = Math.min(window.devicePixelRatio || 1, 2.5); W = cv.clientWidth; H = cv.clientHeight;
            if (!W || !H) return;
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
            pw = o.pole ? Math.max(5, W * 0.03) : 0;
            const left = o.pole ? pw * 1.9 : 4;
            fw = W - left - 6; fh = fw / o.aspect;
            const maxH = H * (o.pole ? 0.8 : 1) - (o.pole ? 0 : fh * o.amp * 2 + 6);
            if (fh > maxH) { fh = maxH; fw = fh * o.aspect; }
            A = fh * o.amp;
            x0 = o.pole ? left : (W - fw) / 2;
            y0 = (H - fh) / 2 + (o.pole ? 4 : 0);
            if (useEl) { o.element.style.width = fw + 'px'; o.element.style.height = fh + 'px'; return; }
            if (!img.complete || !img.naturalWidth) return;
            off = document.createElement('canvas');
            off.width = Math.round(fw * dpr); off.height = Math.round(fh * dpr);
            const c = off.getContext('2d');
            c.scale(dpr, dpr);
            c.beginPath(); c.roundRect(0, 0, fw, fh, o.radius); c.clip();
            c.drawImage(img, 0, 0, fw, fh);
            c.strokeStyle = 'rgba(61,53,81,0.16)'; c.lineWidth = 4;
            c.beginPath(); c.roundRect(0, 0, fw, fh, o.radius); c.stroke();
        }
        const t0 = performance.now();
        function frame() {
            if (stopped || !cv.isConnected) { stopped = true; return; }
            if (!W || (!useEl && !off)) return;
            const t = calm ? 0.6 : (performance.now() - t0) / 1000;
            // With a pole the cloth is still at the pole and moves most at the free edge.
            const shift = x => { const f = x / fw; return A * (o.pole ? f : 0.55 + 0.45 * f) * Math.sin(f * Math.PI * 2.2 - t * 4.2); };
            ctx.reset();
            ctx.scale(dpr, dpr);
            const N = 90, sw = fw / N;
            try {
                for (let i = 0; i < N; i++) {
                    const x = i * sw, dy = shift(x + sw / 2);
                    if (useEl) {
                        ctx.save();
                        ctx.beginPath(); ctx.rect(x0 + x - 0.4, 0, sw + 0.8, H); ctx.clip();
                        ctx.drawElementImage(o.element, x0, y0 + dy, fw, fh, { preserveElementGeometry: true });
                        ctx.restore();
                    } else {
                        ctx.drawImage(off, x * dpr, 0, sw * dpr + 1, off.height, x0 + x, y0 + dy, sw + 0.5, fh);
                    }
                }
                // Light on folds facing up, shadow on folds facing down (only on the cloth itself).
                ctx.globalCompositeOperation = 'source-atop';
                const g = ctx.createLinearGradient(x0, 0, x0 + fw, 0);
                for (let k = 0; k <= 32; k++) {
                    const x = k / 32 * fw, slope = (shift(x + 1) - shift(x - 1)) / 2;
                    const a = Math.max(-0.26, Math.min(0.26, slope * 2.2));
                    g.addColorStop(k / 32, a > 0 ? `rgba(0,0,0,${a.toFixed(3)})` : `rgba(255,255,255,${(-a * 0.8).toFixed(3)})`);
                }
                ctx.fillStyle = g;
                ctx.fillRect(x0 - 1, 0, fw + 2, H);
                ctx.globalCompositeOperation = 'source-over';
            } catch (e) { /* the element's snapshot is not ready yet: the next paint draws it */ }
            if (o.pole) {
                const px = pw * 0.45;
                ctx.fillStyle = '#9B7653';
                ctx.beginPath(); ctx.roundRect(px, pw * 0.9, pw, H - pw * 0.9 - 2, pw / 2); ctx.fill();
                ctx.fillStyle = '#FFC93C';
                ctx.beginPath(); ctx.arc(px + pw / 2, pw, pw * 0.85, 0, Math.PI * 2); ctx.fill();
            }
        }
        let rafOn = false;
        function kick() {
            if (useEl) { cv.requestPaint(); return; }
            if (rafOn) return;
            rafOn = true;
            const loop = () => { frame(); if (!calm && !stopped) requestAnimationFrame(loop); else rafOn = false; };
            requestAnimationFrame(loop);
        }
        if (useEl) cv.addEventListener('paint', () => { frame(); if (!calm && !stopped) cv.requestPaint(); });
        new ResizeObserver(() => { fit(); if (calm || useEl) kick(); }).observe(cv);
        fit();
        kick();
        return { stop() { stopped = true; }, live: useEl };
    }

    // Prevent long-press browser menus while little fingers hold buttons or canvas.
    document.addEventListener('contextmenu', e => {
        if (!e.target.closest('input, textarea')) e.preventDefault();
    });

    // Warm up the voice list so the first spoken word uses a nice voice.
    if ('speechSynthesis' in window) { try { window.speechSynthesis.getVoices(); } catch (e) { /* ignore */ } }

    window.Kit = {
        T, $, lang, store, levelStore, reduceMotion,
        tone, noise, note, sfx, say, hush,
        get muted() { return muted; }, setMuted, onMute: fn => muteListeners.push(fn),
        later, newSession,
        topbar, setBack, modes, show, onLeave,
        shuffle, randInt, pick, bounce, centerOf, tint, stars, cheer, hideCheer, picker,
        burst, burstFrom, confetti, flyTo, wave, htmlInCanvas,
        onLang: fn => lang.onChange(fn)
    };
}());
