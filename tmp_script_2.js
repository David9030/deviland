
(function () {
    const COSTOS_ILUSIONISTA = {
        acorde_espejo: 30, salto_de_cuerda: 20, estallido_de_notas: 40, eco_evasivo: 0,
        nana_profunda: 32, nota_falsa: 36, acorde_de_miedo: 34, eco_mental: 0,
        cuerda_psiquica: 22, bestia_nocturna: 48, requiem_oscuro: 65, herida_sonora: 0,
        sordina: 28, voz_falsa: 26, corte_velado: 22, paso_mudo: 0,
        muro_sonoro: 32, trampa_oculta: 30, pulso_vivo: 38, sala_de_ecos: 0, espejismo_sonoro: 200
    };
    // Si es una magia más potente, tarda más en castear/tocar el arpa y suelta más notas
    const CAST_ILUSIONISTA = {
        salto_de_cuerda:    { ms: 500,  notas: 1, color: '#aaddff', escala: [523.25], glyph: ['♪'] },
        sordina:            { ms: 600,  notas: 1, color: '#ccccff', escala: [329.63], glyph: ['♩'] },
        corte_velado:       { ms: 500,  notas: 1, color: '#ff88ff', escala: [587.33], glyph: ['♪'] },
        cuerda_psiquica:    { ms: 900,  notas: 2, color: '#d899ff', escala: [440.00, 554.37], glyph: ['♪', '♫'] },
        acorde_espejo:      { ms: 1100, notas: 2, color: '#bbddff', escala: [392.00, 493.88], glyph: ['♪', '♫'] },
        acorde_de_miedo:    { ms: 1200, notas: 2, color: '#aa66ff', escala: [311.13, 277.18], glyph: ['♫', '♬'] },
        voz_falsa:          { ms: 1000, notas: 2, color: '#ddaaff', escala: [349.23, 415.30], glyph: ['♪', '♫'] },
        muro_sonoro:        { ms: 1300, notas: 2, color: '#88eeff', escala: [261.63, 392.00], glyph: ['♪', '♫'] },
        trampa_oculta:      { ms: 1200, notas: 2, color: '#99ffcc', escala: [293.66, 369.99], glyph: ['♪', '♫'] },
        nana_profunda:      { ms: 1400, notas: 3, color: '#99ccff', escala: [392.00, 349.23, 329.63], glyph: ['♪', '♫', '♪'] },
        nota_falsa:         { ms: 1500, notas: 3, color: '#ff99ff', escala: [440.00, 415.30, 311.13], glyph: ['♪', '♬', '♫'] },
        estallido_de_notas: { ms: 1600, notas: 3, color: '#fff2aa', escala: [523.25, 659.25, 783.99], glyph: ['♪', '♫', '♬'] },
        pulso_vivo:         { ms: 1400, notas: 3, color: '#ffe077', escala: [392.00, 493.88, 587.33], glyph: ['♪', '♫', '♬'] },
        bestia_nocturna:    { ms: 2100, notas: 4, color: '#c066ff', escala: [220.00, 261.63, 311.13, 293.66], glyph: ['♩', '♪', '♫', '♬'] },
        requiem_oscuro:     { ms: 2800, notas: 5, color: '#ff55cc', escala: [220.00, 246.94, 261.63, 329.63, 440.00], glyph: ['♩', '♪', '♫', '♬', '♫'] },
        espejismo_sonoro:   { ms: 3000, notas: 6, color: '#ff88cc', escala: [220.00, 261.63, 329.63, 415.30, 523.25, 659.25], glyph: ['♩', '♪', '♫', '♬', '♪', '♩'] }
    };

    let _harpCtx = null;
    function obtenerHarpCtx() {
        try {
            if (!_harpCtx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (AC) _harpCtx = new AC();
            }
            if (_harpCtx && _harpCtx.state === 'suspended') _harpCtx.resume();
            return _harpCtx;
        } catch (e) { return null; }
    }
    window.reproducirNotaArpa = function (freq = 440, volBase = 0.22, dur = 0.65) {
        const ctx = obtenerHarpCtx();
        if (!ctx) return;
        const fx = (window.volumenFX !== undefined ? window.volumenFX : 1.0);
        const vol = Math.max(0, Math.min(1.0, volBase * fx * 4));
        if (vol <= 0.001) return;
        const t = ctx.currentTime;
        try {
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const filter = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            osc1.type = 'triangle';
            osc1.frequency.setValueAtTime(freq, t);
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(freq * 2, t);
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(Math.min(2800, freq * 5), t);
            filter.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.4), t + dur);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(vol, t + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            const g2 = ctx.createGain();
            g2.gain.value = 0.22;
            osc1.connect(filter);
            osc2.connect(g2);
            g2.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            osc1.start(t);
            osc2.start(t);
            osc1.stop(t + dur + 0.04);
            osc2.stop(t + dur + 0.04);
        } catch (e) {}
    };

    // Arpa del Espejo: sonido de "espejo roto" sintetizado (no hay mp3 de vidrio en el proyecto).
    window.reproducirSonidoEspejoRoto = function () {
        const ctx = obtenerHarpCtx();
        if (!ctx) return;
        const fx = (window.volumenFX !== undefined ? window.volumenFX : 1.0);
        const vol = Math.max(0, Math.min(1.0, fx));
        if (vol <= 0.001) return;
        const t = ctx.currentTime;
        try {
            // Ráfaga de ruido (cristal) filtrada en agudos con caída rápida.
            const dur = 0.42;
            const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) {
                const decay = Math.pow(1 - i / data.length, 2.2);
                data[i] = (Math.random() * 2 - 1) * decay;
            }
            const src = ctx.createBufferSource(); src.buffer = buffer;
            const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
            const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4200; bp.Q.value = 0.7;
            const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(ctx.destination);
            src.start(t);
            // Esquirlas agudas para dar sensación de vidrio quebrándose.
            [2400, 3100, 3800].forEach((f, i) => {
                const o = ctx.createOscillator(); const go = ctx.createGain();
                o.type = 'triangle'; o.frequency.setValueAtTime(f, t + i * 0.02);
                go.gain.setValueAtTime(0.0001, t + i * 0.02);
                go.gain.linearRampToValueAtTime(vol, t + i * 0.02 + 0.005);
                go.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.02 + 0.18);
                o.connect(go); go.connect(ctx.destination);
                o.start(t + i * 0.02); o.stop(t + i * 0.02 + 0.2);
            });
        } catch (e) {}
    };

    window.emitirNotaMusicalFlotante = function (escena, entidad, notaTexto = '♪', color = '#d8b4ff') {
        if (!escena || !escena.add || !entidad) return;
        const baseX = (entidad.x || 0) + (Math.random() - 0.5) * 18;
        const baseY = (entidad.y || 0) - 34;
        const txt = escena.add.text(baseX, baseY, notaTexto, {
            fontSize: notaTexto === '♬' ? '22px' : '19px',
            fill: color,
            fontFamily: 'serif',
            fontStyle: 'bold',
            stroke: '#1a0a2e',
            strokeThickness: 3
        }).setOrigin(0.5).setDepth(250000);
        const driftX = (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 14);
        escena.tweens.add({
            targets: txt,
            x: baseX + driftX,
            y: baseY - (44 + Math.random() * 18),
            alpha: 0,
            scale: 1.25,
            duration: 950,
            ease: 'Sine.easeOut',
            onComplete: () => { if (txt && txt.destroy) txt.destroy(); }
        });
    };

    function escenaActivaIlus(mapa = null) {
        const esNev = mapa ? mapa === 'nevado' : !!enMapaNevado;
        if (esNev && currentScene && currentScene.scene) {
            const nev = currentScene.scene.get('nevado');
            if (nev && nev.scene && nev.scene.isActive()) return nev;
        }
        return currentScene;
    }

    function avatarLocalIlus() {
        const esc = escenaCombateActual();
        return (esc && esc.avatar) ? esc.avatar : player;
    }

    let _ilusCastTimers = [];
    let _ilusCastEndTimer = null;
    const _ilusPilaresEspejismo = window._ilusPilaresEspejismo || (window._ilusPilaresEspejismo = new Map()); // id -> { pilares: [{index, x, y, sprite}], fijoX, fijoY, radio } (global: lo usa update())

    window.interrumpirCasteoIlusionista = function (razon, silencioso) {
        // Si no había ningún casteo en curso, no hacer nada (evita avisos duplicados).
        if (!casteandoActivo && !_ilusCastEndTimer) return;
        _ilusCastTimers.forEach(t => clearTimeout(t));
        _ilusCastTimers = [];
        if (_ilusCastEndTimer) { clearTimeout(_ilusCastEndTimer); _ilusCastEndTimer = null; }
        if (window._castBarInterval) { clearInterval(window._castBarInterval); window._castBarInterval = null; }
        if (typeof destruirBarraCasteoUI === 'function') destruirBarraCasteoUI();
        casteandoActivo = false;
        castSkillPendiente = null;
        window.ataqueEnProceso = false;
        _destruirAuraCasteoIlus();
        // Muerte / limpieza silenciosa: la escena ya se encarga de la animación.
        if (silencioso) return;
        // IMPORTANTE: el maná NO se descuenta acá. Solo se paga si el casteo termina completo.
        const esc = escenaCombateActual();
        const av = avatarLocalIlus();
        if (av && av.active) {
            av.attacking = false;
            const idleKey = 'ilusionista_idle_' + (av.lastDir || 'Abajo');
            if (esc && esc.anims && esc.anims.exists(idleKey)) av.play(idleKey, true);
            // Igual que el Mago cuando le cortan el casteo: tint rojo + aviso flotante.
            const tintPrevio = (av.tintTopLeft !== undefined) ? av.tintTopLeft : 0xffffff;
            av.setTint(0xff4444);
            setTimeout(() => {
                if (!av || !av.active) return;
                if (tintPrevio === 0xffffff) av.clearTint();
                else av.setTint(tintPrevio);
            }, 200);
        }
        mostrarMensaje('Casteo interrumpido (no se gastó maná)', 'error');
        if (esc && esc.add) {
            const pos = posicionCombateActual();
            const textoInt = esc.add.text(pos.x, pos.y - 50, 'INTERRUMPIDO', {
                fontSize: '14px', fill: '#ff4444', fontFamily: 'monospace', stroke: '#000', strokeThickness: 3
            }).setOrigin(0.5).setDepth(999999);
            esc.tweens.add({
                targets: textoInt, y: pos.y - 90, alpha: 0, duration: 1200, ease: 'Cubic.easeOut',
                onComplete: () => { if (textoInt && textoInt.active) textoInt.destroy(); }
            });
        }
    };

    function ejecutarSkillServidor(skillId, dir) {
        if (!socket || !socket.connected) return;
        const pos = (typeof posicionCombateActual === 'function') ? posicionCombateActual() : { x: player.x, y: player.y, dir: player.lastDir || 'Abajo' };
        const d = dir || pos.dir || 'Abajo';
        const offX = d === 'Derecha' ? 65 : (d === 'Izquierda' ? -65 : 0);
        const offY = d === 'Abajo' ? 65 : (d === 'Arriba' ? -65 : 0);
        switch (skillId) {
            case 'acorde_espejo':      socket.emit('ilusionistaAcordeEspejo', { x: pos.x + offX, y: pos.y + offY }); break;
            case 'salto_de_cuerda':    socket.emit('ilusionistaSaltoCuerda'); break;
            case 'estallido_de_notas': socket.emit('ilusionistaEstallidoNotas'); break;
            case 'nana_profunda':      socket.emit('ilusionistaNanaProfunda', {}); break;
            case 'nota_falsa':         socket.emit('ilusionistaNotaFalsa', {}); break;
            case 'acorde_de_miedo':    socket.emit('ilusionistaAcordeMiedo', { dir: d }); break;
            case 'cuerda_psiquica':    socket.emit('ilusionistaCuerdaPsiquica', {}); break;
            case 'bestia_nocturna':    socket.emit('ilusionistaBestiaNocturna', {}); break;
            case 'requiem_oscuro':     socket.emit('ilusionistaRequiemOscuro'); break;
            case 'sordina':            socket.emit('ilusionistaSordina'); break;
            case 'voz_falsa':          socket.emit('ilusionistaVozFalsa'); break;
            case 'corte_velado':       socket.emit('ilusionistaCorteVelado'); break;
            case 'muro_sonoro':        socket.emit('ilusionistaMuroSonoro', { x: pos.x + offX, y: pos.y + offY, dir: d }); break;
            case 'trampa_oculta':      socket.emit('ilusionistaTrampaOculta', { x: pos.x, y: pos.y }); break;
            case 'pulso_vivo':         socket.emit('ilusionistaPulsoVivo'); break;
            case 'espejismo_sonoro':   socket.emit('ilusionistaEspejismoSonoro'); break;
        }
    }

    function iniciarCasteoIlusionista(skillId) {
        if (casteandoActivo) { mostrarMensaje('Ya estás tocando una melodía', 'error'); return; }
        const cfg = CAST_ILUSIONISTA[skillId];
        if (!cfg) return;
        const costo = COSTOS_ILUSIONISTA[skillId] || 0;
        if (playerMana < costo) { mostrarMensaje(`Maná insuficiente (${costo})`, 'error'); return; }

        const esc = escenaCombateActual();
        const av = avatarLocalIlus();
        if (!av || !av.active) return;

        casteandoActivo = true;
        castSkillPendiente = skillId;
        window.ataqueEnProceso = false;
        av.attacking = true;
        if (av.setVelocity) av.setVelocity(0, 0);
        const dir = av.lastDir || 'Abajo';
        const castKey = 'ilusionista_cast_' + dir;
        if (esc && esc.anims && esc.anims.exists(castKey)) av.play(castKey, true);
        _crearAuraCasteoIlus(esc, av, cfg.color);

        if (typeof crearBarraCasteoUI === 'function') crearBarraCasteoUI(cfg.ms, skillId);
        const inicio = Date.now();
        if (window._castBarInterval) clearInterval(window._castBarInterval);
        window._castBarInterval = setInterval(() => {
            if (!castBarraUI) { clearInterval(window._castBarInterval); window._castBarInterval = null; return; }
            const prog = Math.min(1, (Date.now() - inicio) / cfg.ms);
            castBarraUI.progreso = prog;
            if (typeof dibujarBarraCasteo === 'function') dibujarBarraCasteo(prog);
            if (prog >= 1) { clearInterval(window._castBarInterval); window._castBarInterval = null; }
        }, 30);

        _ilusCastTimers.forEach(t => clearTimeout(t));
        _ilusCastTimers = [];
        for (let i = 0; i < cfg.notas; i++) {
            const delay = cfg.notas === 1 ? 40 : Math.floor((i * (cfg.ms * 0.78)) / (cfg.notas - 1));
            const nota = cfg.glyph[i % cfg.glyph.length];
            const freq = cfg.escala[i % cfg.escala.length];
            const tid = setTimeout(() => {
                if (!casteandoActivo || castSkillPendiente !== skillId) return;
                const a = avatarLocalIlus();
                const e = escenaCombateActual();
                if (a && a.active) {
                    emitirNotaMusicalFlotante(e, a, nota, cfg.color);
                    reproducirNotaArpa(freq, 0.25, 0.7);
                    if (e && e.add) _ilusAnillo(e, a.x, a.y + 25, 6, 26, _ilusHexANum(cfg.color), { alpha: 0.3, dur: 480, scaleY: 0.5, depth: a.y - 1 });
                    if (socket && socket.connected) {
                        socket.emit('ilusionistaNotaCasteo', { nota, color: cfg.color, freq });
                    }
                }
            }, delay);
            _ilusCastTimers.push(tid);
        }

        _ilusCastEndTimer = setTimeout(() => {
            _ilusCastTimers = [];
            _ilusCastEndTimer = null;
            // Seguridad: si el casteo fue cancelado/interrumpido (muerte, daño, movimiento),
            // no se ejecuta la skill y NO se descuenta maná.
            if (!casteandoActivo || castSkillPendiente !== skillId) return;
            if (window._castBarInterval) { clearInterval(window._castBarInterval); window._castBarInterval = null; }
            if (typeof destruirBarraCasteoUI === 'function') destruirBarraCasteoUI();
            casteandoActivo = false;
            castSkillPendiente = null;
            _destruirAuraCasteoIlus();
            const a = avatarLocalIlus();
            const e = escenaCombateActual();
            if (a && a.active) {
                a.attacking = false;
                const idleKey = 'ilusionista_idle_' + (a.lastDir || dir);
                if (e && e.anims && e.anims.exists(idleKey)) a.play(idleKey, true);
            }
            if (playerMana < costo) { mostrarMensaje(`Maná insuficiente (${costo})`, 'error'); return; }
            playerMana = Math.max(0, playerMana - costo);
            actualizarStatsUI();
            if (socket && socket.connected) socket.emit('sincronizarMana', { mana: playerMana });
            ejecutarSkillServidor(skillId, dir);
            const cd = COOLDOWNS_SKILLS[skillId];
            if (cd) iniciarCooldownSkill(skillId, cd);
        }, cfg.ms);
    }

    window.usarSkillIlusionista = function (skillId) {
        const def = SKILLS_DATA[skillId];
        if (!def) return;
        if (def.esPasiva) {
            mostrarMensaje(`[PASIVA] ${def.nombre}: ${def.descripcion}`, 'info');
            return;
        }
        iniciarCasteoIlusionista(skillId);
    };

    const clonesSprites = new Map();
    const bestiasSprites = new Map();
    const murosSprites = new Map();
    const trampasSprites = new Map();
    let _ilusCastAura = null;
    let _pulsoVivoAuraCleanup = null;
    let _sordinaTween = null;
    let _sordinaTimeout = null;
    let _sordinaFin = 0;

    // ═══ VFX ILUSIONISTA: épico y sutil (cristales, notas, ondas, reflejos) ═══
    const ILUS = {
        lila: 0xd8b4ff, violeta: 0xb388ff, profundo: 0x7a4dff,
        celeste: 0x88ddff, hielo: 0xbfeaff, dorado: 0xffe077, ambar: 0xffc966,
        rosa: 0xff88cc, magenta: 0xff55cc, blanco: 0xffffff,
        azul: 0x99ccff, verde: 0x88ffcc, sombra: 0x2a0a3a
    };
    const ILUS_NOTAS = ['♪', '♫', '♬', '♩'];
    const ILUS_COLORES_TEXTO = ['#d8b4ff', '#b388ff', '#88ddff', '#ffe077', '#ff88cc', '#ffffff'];

    function _ilusBlend(obj) {
        try { if (obj && obj.setBlendMode && typeof Phaser !== 'undefined' && Phaser.BlendModes) obj.setBlendMode(Phaser.BlendModes.ADD); } catch (e) {}
        return obj;
    }
    function _ilusKillTweens(obj) {
        try { if (obj && obj.scene && obj.scene.tweens) obj.scene.tweens.killTweensOf(obj); } catch (e) {}
    }
    function _ilusDestruirContainer(cont) {
        if (!cont) return;
        try { _ilusKillTweens(cont); } catch (e) {}
        try { if (cont.list && cont.list.length) cont.list.forEach(hijo => _ilusKillTweens(hijo)); } catch (e) {}
        try { if (cont.active !== false && cont.destroy) cont.destroy(); } catch (e) {}
    }
    function _ilusAnillo(esc, x, y, r0, r1, color, opts = {}) {
        if (!esc || !esc.add) return null;
        const dur = opts.dur || 520;
        const alpha = opts.alpha != null ? opts.alpha : 0.5;
        const delay = opts.delay || 0;
        const ring = esc.add.circle(x, y, r0, color, 0);
        ring.setStrokeStyle(opts.grosor || 2, color, alpha);
        ring.setDepth(opts.depth != null ? opts.depth : y + 1);
        if (opts.blend !== false) _ilusBlend(ring);
        if (opts.scaleY) ring.setScale(1, opts.scaleY);
        const sx = r1 / r0;
        const sy = sx * (opts.scaleY || 1);
        esc.tweens.add({
            targets: ring, scaleX: sx, scaleY: sy, alpha: 0,
            duration: dur, delay, ease: opts.ease || 'Cubic.easeOut',
            onComplete: () => { try { ring.destroy(); } catch (e) {} }
        });
        return ring;
    }
    function _ilusFlash(esc, x, y, r, color, alpha = 0.35, dur = 300, scaleTo = 2.2, opts = {}) {
        if (!esc || !esc.add) return null;
        const c = esc.add.circle(x, y, r, color, alpha);
        c.setDepth(opts.depth != null ? opts.depth : y + 2);
        if (opts.blend !== false) _ilusBlend(c);
        esc.tweens.add({
            targets: c, scale: scaleTo, alpha: 0,
            duration: dur, ease: 'Cubic.easeOut',
            onComplete: () => { try { c.destroy(); } catch (e) {} }
        });
        return c;
    }
    function _ilusNota(esc, x, y, glyph, color, opts = {}) {
        if (!esc || !esc.add) return null;
        const txt = esc.add.text(x, y, glyph || '♪', {
            fontSize: opts.fontSize || '16px',
            fill: color || '#d8b4ff',
            fontFamily: 'serif',
            fontStyle: 'bold',
            stroke: opts.stroke || '#16061f',
            strokeThickness: opts.strokeThickness != null ? opts.strokeThickness : 2
        }).setOrigin(0.5).setDepth(opts.depth != null ? opts.depth : y + 40);
        if (opts.blend !== false) _ilusBlend(txt);
        txt.setAlpha(opts.alphaIn != null ? opts.alphaIn : 0.85);
        if (opts.scaleIn) txt.setScale(opts.scaleIn);
        esc.tweens.add({
            targets: txt,
            x: x + (opts.dx || 0),
            y: y + (opts.dy != null ? opts.dy : -34),
            alpha: 0,
            scale: opts.scaleOut || 1.15,
            angle: opts.angle != null ? opts.angle : (Math.random() - 0.5) * 18,
            duration: opts.dur || 720,
            delay: opts.delay || 0,
            ease: opts.ease || 'Sine.easeOut',
            onComplete: () => { try { txt.destroy(); } catch (e) {} }
        });
        return txt;
    }
    function _ilusNotas(esc, x, y, cantidad, radio, opts = {}) {
        if (!esc || !esc.add) return;
        const colores = opts.colores || ILUS_COLORES_TEXTO;
        const glyphs = opts.glyphs || ILUS_NOTAS;
        const baseAng = opts.angulo != null ? opts.angulo : -Math.PI / 2;
        const spread = opts.spread != null ? opts.spread : Math.PI * 2;
        for (let i = 0; i < cantidad; i++) {
            const ang = opts.radial === false
                ? baseAng + (i - (cantidad - 1) / 2) * (opts.separacion != null ? opts.separacion : 0.28)
                : baseAng + (i / Math.max(1, cantidad)) * spread + (Math.random() - 0.5) * 0.35;
            const dist = radio * (0.55 + Math.random() * 0.45);
            const dx = Math.cos(ang) * dist;
            const dy = Math.sin(ang) * dist * (opts.vertical || 1) - (opts.rise || 0);
            _ilusNota(esc, x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 6, glyphs[i % glyphs.length], colores[i % colores.length], {
                dx, dy,
                dur: (opts.dur || 760) + Math.random() * 220,
                delay: (opts.delay || 0) + i * (opts.stagger != null ? opts.stagger : 28),
                fontSize: opts.fontSize || (i % 3 === 0 ? '18px' : '14px'),
                depth: opts.depth,
                alphaIn: opts.alphaIn
            });
        }
    }
    function _ilusChispas(esc, x, y, cantidad, radio, color, opts = {}) {
        if (!esc || !esc.add) return;
        for (let i = 0; i < cantidad; i++) {
            const ang = Math.random() * Math.PI * 2;
            const dist = radio * (0.5 + Math.random() * 0.6);
            const r = 1.4 + Math.random() * 1.8;
            const c = esc.add.circle(x, y, r, color, opts.alpha != null ? opts.alpha : 0.75);
            c.setDepth(opts.depth != null ? opts.depth : y + 30);
            _ilusBlend(c);
            esc.tweens.add({
                targets: c,
                x: x + Math.cos(ang) * dist,
                y: y + Math.sin(ang) * dist - (opts.rise || 0),
                alpha: 0, scale: 0.4,
                duration: (opts.dur || 520) + Math.random() * 220,
                delay: (opts.delay || 0) + Math.random() * 120,
                ease: 'Cubic.easeOut',
                onComplete: () => { try { c.destroy(); } catch (e) {} }
            });
        }
    }
    function _ilusHalo(esc, x, y, rx, ry, color, alpha, opts = {}) {
        if (!esc || !esc.add) return null;
        const h = esc.add.ellipse(x, y, rx * 2, ry * 2, color, alpha);
        h.setDepth(opts.depth != null ? opts.depth : y - 1);
        if (opts.blend !== false) _ilusBlend(h);
        if (opts.pulso) {
            esc.tweens.add({ targets: h, alpha: alpha * 0.45, scale: 1.06, duration: opts.pulso, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
        return h;
    }
    function _ilusPuff(esc, x, y, cantidad, radio, color, opts = {}) {
        if (!esc || !esc.add) return;
        for (let i = 0; i < cantidad; i++) {
            const ang = (i / Math.max(1, cantidad)) * Math.PI * 2 + Math.random() * 0.5;
            const dist = radio * (0.6 + Math.random() * 0.4);
            const c = esc.add.circle(x + (Math.random() - 0.5) * 8, y - 8 + (Math.random() - 0.5) * 8, opts.r0 || 5, color, opts.alpha != null ? opts.alpha : 0.35);
            c.setDepth(opts.depth != null ? opts.depth : y + 12);
            if (opts.blend !== false) _ilusBlend(c);
            esc.tweens.add({
                targets: c,
                x: x + Math.cos(ang) * dist,
                y: y - 8 + Math.sin(ang) * dist * 0.7 - (opts.rise || 8),
                scale: opts.scaleTo || 1.9, alpha: 0,
                duration: (opts.dur || 520) + Math.random() * 160,
                ease: 'Cubic.easeOut',
                onComplete: () => { try { c.destroy(); } catch (e) {} }
            });
        }
    }
    function _ilusDirAngulo(dir) {
        return dir === 'Derecha' ? 0 : (dir === 'Izquierda' ? Math.PI : (dir === 'Arriba' ? -Math.PI / 2 : Math.PI / 2));
    }
    function _ilusDirVec(dir) {
        return dir === 'Derecha' ? { x: 1, y: 0 } : (dir === 'Izquierda' ? { x: -1, y: 0 } : (dir === 'Arriba' ? { x: 0, y: -1 } : { x: 0, y: 1 }));
    }
    function _ilusHexANum(hex) {
        const n = parseInt(String(hex || '#d8b4ff').replace('#', ''), 16);
        return isNaN(n) ? ILUS.lila : n;
    }
    function _crearAuraCasteoIlus(esc, av, colorHex) {
        _destruirAuraCasteoIlus();
        if (!esc || !esc.add || !av) return;
        const col = _ilusHexANum(colorHex);
        // Elipse del casteo: a la altura EXACTA de los pies (los frames del clérigo/ilusionista
        // tienen los pies en la fila ~100 de 128 y el origen es 0.6, así que quedan en y + ~24).
        const aura = esc.add.ellipse(av.x, av.y + 25, 66, 26, col, 0.16);
        aura.setDepth(av.y - 2);
        _ilusBlend(aura);
        _ilusCastAura = aura;
        if (esc.tweens) {
            esc.tweens.add({ targets: aura, alpha: 0.3, scaleX: 1.12, scaleY: 1.12, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
    }
    function _destruirAuraCasteoIlus() {
        if (!_ilusCastAura) return;
        _ilusKillTweens(_ilusCastAura);
        try { if (_ilusCastAura.active) _ilusCastAura.destroy(); } catch (e) {}
        _ilusCastAura = null;
    }

    // Ataque básico: arco de onda sonora + notas (sutil, no tapa la acción)
    window.vfxAtaqueBasicoIlusionista = function (esc, entidad, dir) {
        if (!esc || !esc.add || !entidad) return;
        const d = dir || entidad.lastDir || 'Abajo';
        const ang = _ilusDirAngulo(d);
        const v = _ilusDirVec(d);
        const ox = entidad.x, oy = entidad.y - 10;
        for (let k = 0; k < 2; k++) {
            const g = esc.add.graphics().setPosition(ox, oy).setDepth(oy + 45);
            g.lineStyle(k === 0 ? 3 : 1.5, k === 0 ? ILUS.celeste : ILUS.lila, k === 0 ? 0.22 : 0.55);
            g.beginPath();
            g.arc(0, 0, 26 + k * 7, ang - 0.62, ang + 0.62, false);
            g.strokePath();
            _ilusBlend(g);
            esc.tweens.add({
                targets: g, scale: 1.35 + k * 0.1, alpha: 0,
                duration: 230 + k * 70, ease: 'Cubic.easeOut',
                onComplete: () => { try { g.destroy(); } catch (e) {} }
            });
        }
        _ilusFlash(esc, ox + v.x * 30, oy + v.y * 30, 5, ILUS.lila, 0.35, 220, 2.0);
        _ilusNotas(esc, ox + v.x * 26, oy + v.y * 26, 2, 26, {
            radial: false, angulo: ang, separacion: 0.34, rise: 8,
            colores: ['#d8b4ff', '#88ddff', '#ffffff'], dur: 430, stagger: 40, fontSize: '15px'
        });
    };
    window.vfxImpactoIlusionista = function (esc, x, y) {
        if (!esc || !esc.add) return;
        _ilusAnillo(esc, x, y, 6, 26, ILUS.lila, { alpha: 0.55, dur: 300, grosor: 1.5, depth: y + 46 });
        _ilusNotas(esc, x, y - 6, 2, 20, { radial: true, colores: ['#ffffff', '#d8b4ff'], dur: 430, fontSize: '13px' });
    };

    function registrarHandlersIlusionista() {
        if (typeof socket === 'undefined' || !socket) { setTimeout(registrarHandlersIlusionista, 300); return; }

        socket.on('ilusionistaNotaCasteo', (data) => {
            if (!data || data.id === socket.id) return;
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            let entidad = { x: data.x, y: data.y };
            if (typeof otherPlayers !== 'undefined' && otherPlayers) {
                const o = otherPlayers.getChildren().find(x => x.id === data.id);
                if (o) entidad = o;
            }
            emitirNotaMusicalFlotante(esc, entidad, data.nota || '♪', data.color || '#d8b4ff');
            if (esc.add) _ilusAnillo(esc, entidad.x, entidad.y + 4, 6, 22, _ilusHexANum(data.color), { alpha: 0.3, dur: 420, scaleY: 0.5, depth: entidad.y - 1 });
            const av = avatarLocalIlus();
            if (av) {
                const d = Math.hypot(entidad.x - av.x, entidad.y - av.y);
                if (d < 500) reproducirNotaArpa(data.freq || 523.25, 0.14 * Math.max(0.2, 1 - d / 500), 0.55);
            }
        });

        socket.on('ilusionistaTexto', (data) => {
            const esc = escenaActivaIlus(data && data.mapa);
            if (!esc || !data) return;
            const t = esc.add.text(data.x, data.y, data.texto, {
                fontSize: '13px', fill: data.color || '#ffffff', fontFamily: 'monospace',
                fontStyle: 'bold', stroke: '#000', strokeThickness: 3
            }).setOrigin(0.5).setDepth(260000).setScale(0.82);
            esc.tweens.add({ targets: t, y: data.y - 34, alpha: 0, scale: 1, duration: 1050, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
            if (/CORTE VELADO/i.test(String(data.texto || ''))) {
                // Tajo velado: dos líneas finas cruzadas + destello rosa + notas
                for (let i = 0; i < 2; i++) {
                    const g = esc.add.graphics().setPosition(data.x, data.y + 10).setDepth(260001);
                    g.lineStyle(i === 0 ? 4 : 1.5, i === 0 ? ILUS.rosa : ILUS.blanco, i === 0 ? 0.32 : 0.85);
                    const a = i === 0 ? -0.62 : 0.62;
                    g.lineBetween(Math.cos(a) * -32, Math.sin(a) * -32, Math.cos(a) * 32, Math.sin(a) * 32);
                    _ilusBlend(g);
                    esc.tweens.add({ targets: g, scale: 1.25, alpha: 0, duration: 320, ease: 'Cubic.easeOut', onComplete: () => { try { g.destroy(); } catch (e) {} } });
                }
                _ilusAnillo(esc, data.x, data.y + 10, 8, 42, ILUS.magenta, { alpha: 0.5, dur: 380, depth: data.y + 30 });
                _ilusNotas(esc, data.x, data.y + 2, 3, 28, { colores: ['#ff88cc', '#ffd6ff', '#d8b4ff'], dur: 560, fontSize: '14px' });
            }
        });

        socket.on('ilusionistaClonSpawn', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const dirMap = { Arriba: 'up', Abajo: 'down', Izquierda: 'left', Derecha: 'right' };
            const key = `ilusionista_idle_${dirMap[data.dir] || 'down'}_1`;
            // Reflejo al aparecer: columna tenue, ondas de espejo y notas
            const col = esc.add.rectangle(data.x, data.y - 24, 26, 64, 0xbbddff, 0.16).setDepth(data.y + 2);
            _ilusBlend(col);
            esc.tweens.add({ targets: col, scaleX: 0.35, alpha: 0, duration: 620, ease: 'Cubic.easeOut', onComplete: () => { try { col.destroy(); } catch (e) {} } });
            _ilusAnillo(esc, data.x, data.y + 6, 10, 44, ILUS.celeste, { alpha: 0.55, dur: 520, scaleY: 0.42, depth: data.y - 1 });
            _ilusAnillo(esc, data.x, data.y + 6, 6, 32, ILUS.lila, { alpha: 0.45, dur: 460, delay: 90, scaleY: 0.42, depth: data.y - 1 });
            _ilusNotas(esc, data.x, data.y - 16, 3, 30, { radial: true, colores: ['#bbddff', '#d8b4ff', '#ffffff'], dur: 760, rise: 12 });
            _ilusChispas(esc, data.x, data.y - 10, 5, 30, ILUS.celeste, { dur: 480 });
            const aura = _ilusHalo(esc, data.x, data.y + 8, 24, 10, 0xaaddff, 0.2, { pulso: 900, depth: data.y - 2 });
            const avL = avatarLocalIlus();
            const clonScX = (avL && avL.scaleX) ? avL.scaleX : 1.2;
            const clonScY = (avL && avL.scaleY) ? avL.scaleY : 1.0;
            const sp = esc.add.sprite(data.x, data.y, esc.textures.exists(key) ? key : 'ilusionista_idle_down_1')
                .setScale(clonScX, clonScY).setOrigin(0.5, 0.6).setAlpha(0.68).setTint(0xaaddff).setDepth(data.y);
            if (esc.anims && esc.anims.exists('ilusionista_idle_' + (data.dir || 'Abajo'))) sp.play('ilusionista_idle_' + (data.dir || 'Abajo'), true);
            const lbl = esc.add.text(data.x, data.y - 46, '♪ Clon', { fontSize: '9px', fill: '#bbddff', fontFamily: 'monospace', stroke: '#000', strokeThickness: 2 }).setOrigin(0.5).setDepth(data.y + 5);
            esc.tweens.add({ targets: sp, alpha: 0.45, duration: 600, yoyo: true, repeat: -1 });
            clonesSprites.set(data.id, { sp, lbl, aura, mapa: data.mapa });
        });

        socket.on('ilusionistaClonDano', (data) => {
            const c = clonesSprites.get(data.id);
            if (c && c.sp && c.sp.active) {
                c.sp.setTint(0xffffff);
                setTimeout(() => { if (c.sp && c.sp.active) c.sp.setTint(0xaaddff); }, 120);
                const esc = escenaActivaIlus((data && data.mapa) || c.mapa);
                if (esc && esc.add) _ilusChispas(esc, c.sp.x, c.sp.y - 8, 4, 22, ILUS.celeste, { dur: 360, alpha: 0.8 });
            }
        });

        socket.on('ilusionistaClonDestroy', (data) => {
            const c = clonesSprites.get(data.id);
            const esc = escenaActivaIlus((data && data.mapa) || (c && c.mapa));
            let cx = data && data.x, cy = data && data.y;
            if (c) {
                if (c.sp && c.sp.active) { cx = c.sp.x; cy = c.sp.y; }
                clonesSprites.delete(data.id);
                if (c.aura) { _ilusKillTweens(c.aura); try { if (c.aura.active) c.aura.destroy(); } catch (e) {} }
                if (c.sp) { _ilusKillTweens(c.sp); try { if (c.sp.active) c.sp.destroy(); } catch (e) {} }
                if (c.lbl && c.lbl.active) c.lbl.destroy();
            }
            if (esc && cx != null) {
                const razon = (data && data.razon) || 'expira';
                const col = razon === 'estallido' ? ILUS.dorado : (razon === 'requiem' ? ILUS.magenta : (razon === 'roto' ? ILUS.celeste : ILUS.lila));
                const cssCol = razon === 'estallido' ? '#ffe077' : (razon === 'requiem' ? '#ff88cc' : (razon === 'roto' ? '#88ddff' : '#d8b4ff'));
                _ilusAnillo(esc, cx, cy + 6, 8, 34, col, { alpha: 0.5, dur: 420, scaleY: 0.6, depth: cy - 1 });
                _ilusPuff(esc, cx, cy - 6, 4, 24, col, { dur: 420, alpha: 0.25, r0: 4 });
                _ilusNotas(esc, cx, cy - 14, 2, 22, { colores: [cssCol, '#ffffff'], dur: 600, fontSize: '14px' });
            }
        });

        socket.on('ilusionistaSaltoExec', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            const av = avatarLocalIlus();
            if (data.playerId === socket.id) {
                if (av && av.active) av.setPosition(data.playerX, data.playerY);
            }
            const c = clonesSprites.get(data.clonId);
            if (c && c.sp && c.sp.active) {
                c.sp.setPosition(data.clonX, data.clonY).setDepth(data.clonY);
                if (c.lbl && c.lbl.active) c.lbl.setPosition(data.clonX, data.clonY - 46).setDepth(data.clonY + 5);
                if (c.aura && c.aura.active) c.aura.setPosition(data.clonX, data.clonY + 8).setDepth(data.clonY - 2);
            }
            if (!esc || !esc.add) return;
            const x1 = data.playerX, y1 = data.playerY, x2 = data.clonX, y2 = data.clonY;
            // Hilo de luz entre origen y destino
            const g = esc.add.graphics().setDepth(Math.max(y1, y2) + 30);
            g.lineStyle(6, ILUS.celeste, 0.10); g.lineBetween(x1, y1 - 6, x2, y2 - 6);
            g.lineStyle(2, ILUS.lila, 0.45); g.lineBetween(x1, y1 - 6, x2, y2 - 6);
            g.lineStyle(1, ILUS.blanco, 0.7); g.lineBetween(x1, y1 - 6, x2, y2 - 6);
            _ilusBlend(g);
            esc.tweens.add({ targets: g, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => { try { g.destroy(); } catch (e) {} } });
            // Anillos, destellos y chispas en ambos extremos
            [{ x: x1, y: y1 }, { x: x2, y: y2 }].forEach((pt, i) => {
                _ilusAnillo(esc, pt.x, pt.y + 6, 8, 38, ILUS.celeste, { alpha: 0.55, dur: 460, delay: i * 70, scaleY: 0.5, depth: pt.y - 1 });
                _ilusFlash(esc, pt.x, pt.y - 8, 10, ILUS.lila, 0.32, 320, 2.0);
                _ilusChispas(esc, pt.x, pt.y - 10, 4, 26, ILUS.celeste, { dur: 420 });
            });
            // Notas viajando de un punto al otro
            const dx = x2 - x1, dy = y2 - y1;
            const dist = Math.hypot(dx, dy) || 1;
            const nx = -dy / dist, ny = dx / dist;
            for (let i = 0; i < 5; i++) {
                const t = i / 4;
                _ilusNota(esc, x1 + dx * t, y1 + dy * t - 8, ILUS_NOTAS[i % ILUS_NOTAS.length], i % 2 ? '#88ddff' : '#d8b4ff', {
                    dx: dx * 0.22 + nx * (i % 2 ? 10 : -10), dy: dy * 0.22 + ny * (i % 2 ? 10 : -10) - 6,
                    dur: 620, delay: i * 45, fontSize: '14px', alphaIn: 0.7
                });
            }
            // Fantasmas tenues del avatar en origen y destino
            const texKey = (av && av.texture && av.texture.key) ? av.texture.key : 'ilusionista_idle_down_1';
            if (esc.textures && esc.textures.exists(texKey)) {
                [{ x: x1, y: y1 }, { x: x2, y: y2 }].forEach((pt, i) => {
                    const gScX = (av && av.scaleX) ? av.scaleX : 1.2;
                    const gScY = (av && av.scaleY) ? av.scaleY : 1.0;
                    const ghost = esc.add.image(pt.x, pt.y, texKey).setScale(gScX, gScY).setOrigin(0.5, 0.6).setAlpha(0.32).setTint(0xaaddff).setDepth(pt.y - 1);
                    _ilusBlend(ghost);
                    esc.tweens.add({ targets: ghost, scaleX: gScX * 1.06, scaleY: gScY * 1.06, alpha: 0, duration: 380, delay: i * 60, onComplete: () => { try { ghost.destroy(); } catch (e) {} } });
                });
            }
        });

        socket.on('ilusionistaOndaCegadora', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const r = data.radio || 180;
            // Onda de choque en capas doradas y lilas
            _ilusAnillo(esc, data.x, data.y + 4, 14, r, ILUS.dorado, { alpha: 0.55, dur: 560, grosor: 3, depth: data.y - 1 });
            _ilusAnillo(esc, data.x, data.y + 4, 10, r * 0.82, ILUS.blanco, { alpha: 0.45, dur: 480, delay: 70, grosor: 2, depth: data.y - 1 });
            _ilusAnillo(esc, data.x, data.y + 4, 8, r * 0.62, ILUS.lila, { alpha: 0.5, dur: 440, delay: 130, grosor: 2, depth: data.y - 1 });
            _ilusFlash(esc, data.x, data.y - 8, 16, 0xfff2aa, 0.35, 360, 2.6);
            _ilusPuff(esc, data.x, data.y - 8, 5, r * 0.32, ILUS.dorado, { dur: 500, alpha: 0.22, r0: 6 });
            _ilusNotas(esc, data.x, data.y - 14, 10, r * 0.72, { colores: ['#fff2aa', '#ffe077', '#d8b4ff', '#ffffff'], dur: 820, stagger: 22 });
            _ilusChispas(esc, data.x, data.y - 8, 10, r * 0.6, ILUS.dorado, { dur: 620, alpha: 0.8 });
        });

        socket.on('ilusionistaConoMiedo', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const ang = _ilusDirAngulo(data.dir);
            const rango = data.rango || 220;
            const g = esc.add.graphics().setPosition(data.x, data.y).setDepth(data.y + 12);
            // Capas del cono: relleno tenue, aristas finas y arcos internos
            g.fillStyle(0xaa66ff, 0.10);
            g.slice(0, 0, rango, ang - 0.65, ang + 0.65, false); g.fillPath();
            g.fillStyle(0xc9a0ff, 0.07);
            g.slice(0, 0, rango * 0.72, ang - 0.65, ang + 0.65, false); g.fillPath();
            g.lineStyle(2, 0xd8b4ff, 0.5);
            g.beginPath(); g.arc(0, 0, rango, ang - 0.65, ang + 0.65, false); g.strokePath();
            g.lineStyle(1.2, 0xaa66ff, 0.35);
            g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(ang - 0.65) * rango, Math.sin(ang - 0.65) * rango); g.strokePath();
            g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(ang + 0.65) * rango, Math.sin(ang + 0.65) * rango); g.strokePath();
            g.beginPath(); g.arc(0, 0, rango * 0.62, ang - 0.65, ang + 0.65, false); g.strokePath();
            g.beginPath(); g.arc(0, 0, rango * 0.34, ang - 0.65, ang + 0.65, false); g.strokePath();
            _ilusBlend(g);
            g.setScale(0.82); g.setAlpha(0.95);
            esc.tweens.add({ targets: g, scale: 1.04, alpha: 0, duration: 560, ease: 'Cubic.easeOut', onComplete: () => { try { g.destroy(); } catch (e) {} } });
            // Notas fantasma que huyen por el cono
            const vx = Math.cos(ang), vy = Math.sin(ang);
            _ilusNotas(esc, data.x + vx * 30, data.y + vy * 30 - 8, 6, rango * 0.62, {
                radial: false, angulo: ang, separacion: 0.2, vertical: 0.8, rise: 6,
                colores: ['#c9a0ff', '#aa66ff', '#d8b4ff', '#ffffff'], dur: 760, stagger: 35, fontSize: '15px'
            });
            _ilusChispas(esc, data.x + vx * 26, data.y + vy * 26 - 8, 5, 34, ILUS.violeta, { dur: 480 });
        });

        socket.on('ilusionistaHiloPsiquico', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const x1 = data.x1, y1 = data.y1, x2 = data.x2, y2 = data.y2;
            const dx = x2 - x1, dy = y2 - y1;
            const dist = Math.hypot(dx, dy) || 1;
            const nx = -dy / dist, ny = dx / dist;
            const segs = 10;
            const g = esc.add.graphics().setDepth(Math.max(y1, y2) + 40);
            const dibujar = (amp, ancho, color, alpha) => {
                g.lineStyle(ancho, color, alpha);
                g.beginPath();
                for (let i = 0; i <= segs; i++) {
                    const t = i / segs;
                    const off = Math.sin(t * Math.PI) * amp * Math.sin(t * Math.PI * 3);
                    const px = x1 + dx * t + nx * off;
                    const py = y1 + dy * t + ny * off;
                    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
                }
                g.strokePath();
            };
            dibujar(7, 7, 0xd899ff, 0.10);
            dibujar(5, 3, 0xe088ff, 0.42);
            dibujar(3, 1.2, 0xffffff, 0.85);
            _ilusBlend(g);
            esc.tweens.add({ targets: g, alpha: 0, duration: 480, ease: 'Cubic.easeOut', onComplete: () => { try { g.destroy(); } catch (e) {} } });
            // Pulso viajando por el hilo
            for (let k = 0; k < 3; k++) {
                const dot = esc.add.circle(x1, y1, 3.2, 0xffffff, 0.85).setDepth(Math.max(y1, y2) + 41);
                _ilusBlend(dot);
                esc.tweens.add({
                    targets: dot, x: x2, y: y2, alpha: 0.2, scale: 1.8,
                    duration: 300 + k * 40, delay: k * 70, ease: 'Sine.easeIn',
                    onComplete: () => { try { dot.destroy(); } catch (e) {} }
                });
            }
            // Impacto en el objetivo
            _ilusAnillo(esc, x2, y2, 6, 26, ILUS.lila, { alpha: 0.6, dur: 340, delay: 240, grosor: 1.5, depth: y2 + 42 });
            _ilusNotas(esc, x2, y2 - 8, 3, 24, { colores: ['#ffffff', '#e088ff', '#d8b4ff'], dur: 520, delay: 220, fontSize: '14px' });
        });

        socket.on('ilusionistaBestiaSpawn', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            _ilusAnillo(esc, data.x, data.y + 6, 8, 34, 0xc066ff, { alpha: 0.5, dur: 520, scaleY: 0.45, depth: data.y - 1 });
            _ilusPuff(esc, data.x, data.y - 4, 5, 26, 0x220033, { dur: 600, alpha: 0.4, r0: 7, blend: false });
            _ilusChispas(esc, data.x, data.y - 6, 4, 22, 0xc066ff, { dur: 520 });
            const aura = _ilusHalo(esc, data.x, data.y + 6, 20, 9, 0xc066ff, 0.28, { pulso: 700, depth: data.y - 2 });
            const c = esc.add.circle(data.x, data.y, 16, 0x1a0528, 0.9).setDepth(data.y);
            c.setStrokeStyle(2.5, 0xc066ff, 0.9);
            const ojoL = esc.add.circle(data.x - 5, data.y - 3, 2, 0xe6c8ff, 0.9).setDepth(data.y + 1);
            const ojoR = esc.add.circle(data.x + 5, data.y - 3, 2, 0xe6c8ff, 0.9).setDepth(data.y + 1);
            _ilusBlend(ojoL); _ilusBlend(ojoR);
            const lbl = esc.add.text(data.x, data.y - 26, 'Sombra', { fontSize: '9px', fill: '#dd99ff', fontFamily: 'monospace', stroke: '#000', strokeThickness: 2 }).setOrigin(0.5).setDepth(data.y + 5);
            esc.tweens.add({ targets: c, scale: 1.16, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
            bestiasSprites.set(data.id, { c, aura, lbl, ojoL, ojoR, mapa: data.mapa, lastTrail: 0 });
        });

        socket.on('ilusionistaBestiaMoved', (data) => {
            const b = bestiasSprites.get(data.id);
            if (!b || !b.c || !b.c.active) return;
            const esc = escenaActivaIlus(data.mapa || b.mapa);
            const ahora = Date.now();
            if (esc && esc.add && ahora - (b.lastTrail || 0) > 110) {
                b.lastTrail = ahora;
                const w = esc.add.circle(b.c.x, b.c.y, 8, 0x2a0a3a, 0.32).setDepth(b.c.y - 2);
                esc.tweens.add({ targets: w, scale: 0.3, alpha: 0, duration: 420, onComplete: () => { try { w.destroy(); } catch (e) {} } });
            }
            b.c.setPosition(data.x, data.y).setDepth(data.y);
            if (b.aura && b.aura.active) b.aura.setPosition(data.x, data.y + 6).setDepth(data.y - 2);
            if (b.lbl && b.lbl.active) b.lbl.setPosition(data.x, data.y - 26).setDepth(data.y + 5);
            if (b.ojoL && b.ojoL.active) b.ojoL.setPosition(data.x - 5, data.y - 3).setDepth(data.y + 1);
            if (b.ojoR && b.ojoR.active) b.ojoR.setPosition(data.x + 5, data.y - 3).setDepth(data.y + 1);
        });

        socket.on('ilusionistaBestiaBite', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const tx = data.targetX, ty = data.targetY;
            // Zarpazo: tres trazos finos
            const g = esc.add.graphics().setDepth(ty + 46);
            for (let i = 0; i < 3; i++) {
                g.lineStyle(i === 1 ? 3 : 1.5, i === 1 ? 0xe6c8ff : 0xc066ff, i === 1 ? 0.75 : 0.5);
                g.beginPath();
                const off = (i - 1) * 9;
                g.moveTo(tx - 18 + off, ty - 16);
                g.lineTo(tx - 4 + off, ty);
                g.lineTo(tx - 14 + off, ty + 16);
                g.strokePath();
            }
            _ilusBlend(g);
            esc.tweens.add({ targets: g, alpha: 0, duration: 280, ease: 'Cubic.easeOut', onComplete: () => { try { g.destroy(); } catch (e) {} } });
            _ilusAnillo(esc, tx, ty, 6, 22, 0xc066ff, { alpha: 0.5, dur: 300, grosor: 1.5, depth: ty + 44 });
            _ilusChispas(esc, tx, ty - 4, 3, 20, 0xdd99ff, { dur: 360 });
        });

        socket.on('ilusionistaBestiaDestroy', (data) => {
            const b = bestiasSprites.get(data.id);
            if (b) {
                bestiasSprites.delete(data.id);
                const esc = escenaActivaIlus((data && data.mapa) || b.mapa);
                if (esc && esc.add && b.c && b.c.active) {
                    _ilusPuff(esc, b.c.x, b.c.y - 4, 4, 22, 0x2a0a3a, { dur: 460, alpha: 0.35, r0: 6, blend: false });
                    _ilusAnillo(esc, b.c.x, b.c.y + 4, 6, 26, 0xc066ff, { alpha: 0.4, dur: 380, scaleY: 0.5, depth: b.c.y - 1 });
                }
                if (b.aura) { _ilusKillTweens(b.aura); try { if (b.aura.active) b.aura.destroy(); } catch (e) {} }
                if (b.c) { _ilusKillTweens(b.c); try { if (b.c.active) b.c.destroy(); } catch (e) {} }
                if (b.ojoL && b.ojoL.active) b.ojoL.destroy();
                if (b.ojoR && b.ojoR.active) b.ojoR.destroy();
                if (b.lbl && b.lbl.active) b.lbl.destroy();
            }
        });

        socket.on('ilusionistaRequiemBoom', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const x = data.x, y = data.y, r = data.radio || 190;
            // Eclipse oscuro que se expande + ondas de luz rosadas/violetas
            const eclipse = esc.add.circle(x, y + 4, 20, 0x16031f, 0.5).setDepth(y - 2);
            esc.tweens.add({ targets: eclipse, scale: r / 20, alpha: 0, duration: 680, ease: 'Cubic.easeOut', onComplete: () => { try { eclipse.destroy(); } catch (e) {} } });
            _ilusAnillo(esc, x, y + 4, 16, r, ILUS.magenta, { alpha: 0.55, dur: 640, grosor: 3, depth: y - 1 });
            _ilusAnillo(esc, x, y + 4, 12, r * 0.8, ILUS.violeta, { alpha: 0.45, dur: 560, delay: 90, grosor: 2, depth: y - 1 });
            _ilusAnillo(esc, x, y + 4, 8, r * 0.55, 0xffd6ff, { alpha: 0.4, dur: 480, delay: 170, grosor: 2, depth: y - 1 });
            // Columna de luz tenue
            const col = esc.add.rectangle(x, y - 44, 22, 110, 0xff88dd, 0.16).setDepth(y + 40);
            _ilusBlend(col);
            esc.tweens.add({ targets: col, scaleX: 0.35, scaleY: 1.25, alpha: 0, duration: 560, ease: 'Cubic.easeOut', onComplete: () => { try { col.destroy(); } catch (e) {} } });
            _ilusFlash(esc, x, y - 8, 18, 0xff88dd, 0.34, 380, 2.8);
            // Notas ascendentes alrededor
            _ilusNotas(esc, x, y - 12, 10, r * 0.62, { colores: ['#ff55cc', '#d8b4ff', '#aa66ff', '#ffd6ff', '#ffffff'], dur: 980, stagger: 28, rise: 34 });
            _ilusChispas(esc, x, y - 8, 12, r * 0.55, 0xff88dd, { dur: 720, alpha: 0.8 });
            try { if (esc.cameras && esc.cameras.main) esc.cameras.main.shake(160, 0.0018); } catch (e) {}
        });

        socket.on('ilusionistaOndaEspejos', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc || !data) return;
            const x = data.x, y = data.y, r = data.radio || 200;
            // Explosión sutil y breve: pasado el destello no queda ningún efecto, solo los espejos.
            _ilusAnillo(esc, x, y + 4, 10, r * 0.7, ILUS.lila, { alpha: 0.35, dur: 420, grosor: 2, depth: y - 1 });
            _ilusFlash(esc, x, y - 8, 16, 0xf3e8ff, 0.25, 280, 2.2);
            try { if (esc.cameras && esc.cameras.main) esc.cameras.main.shake(140, 0.0012); } catch (e) {}
        });


        function _ilusDirJuego(dir) {
            return { Arriba: 'up', Abajo: 'down', Izquierda: 'left', Derecha: 'right', up: 'up', down: 'down', left: 'left', right: 'right' }[dir] || 'down';
        }

        function _ilusObjetivoPorId(id) {
            if (id === 'demonlord' && demonlord_sprite && demonlord_sprite.active) return demonlord_sprite;
            if (window.esqueletosGrupo) {
                const esq = window.esqueletosGrupo.getChildren().find(e => e.esqueletoId === id && e.active && !e.estaMuerto);
                if (esq) return esq;
            }
            if (window.invocadoresGrupo) {
                const inv = window.invocadoresGrupo.getChildren().find(i => i.invocadorId === id && i.active && !i.estaMuerto);
                if (inv) return inv;
            }
            if (id === socket.id && player && player.active) return player;
            if (otherPlayers) {
                const o = otherPlayers.getChildren().find(o => o.id === id && o.active && !o.isDead);
                if (o) return o;
            }
            return null;
        }

        function _ilusIdlePara(sp, dir) {
            const d = dir || sp.currentDir || sp.lastDir || 'Abajo';
            if (sp === demonlord_sprite) return `dl_idle_${d}`;
            if (sp.esqueletoId !== undefined) return `ns_idle_${dirALetra(d)}`;
            if (sp.invocadorId !== undefined) return `mago_enemigo_idle_${dirALetraMagoCliente(d)}`;
            if (sp.texture && sp.texture.key && sp.texture.key.startsWith('ele_')) return `ele_idle_${_ilusDirJuego(d)}`;
            const prefijo = (sp.pClass === 'clerigo' || sp.pClass === 'necromancer_sprite') ? 'clerigo' : (sp.pClass || pClass);
            return `${prefijo}_idle_${_ilusDirJuego(d)}`;
        }

        function _ilusAtaquePorId(id, dir) {
            const sp = _ilusObjetivoPorId(id);
            if (!sp || !sp.active) return;
            const d = dir || sp.currentDir || sp.lastDir || 'Abajo';
            let anim = null, idle = null;
            if (sp === demonlord_sprite) {
                anim = `dl_ataque1_${d}`; idle = `dl_idle_${d}`;
            } else if (sp.esqueletoId !== undefined) {
                anim = `ns_atk_${dirALetra(d)}`; idle = `ns_idle_${dirALetra(d)}`;
            } else if (sp.invocadorId !== undefined) {
                const l = dirALetraMagoCliente(d);
                anim = `mago_enemigo_attack_${l}`; idle = `mago_enemigo_idle_${l}`;
            } else if (sp.texture && sp.texture.key && sp.texture.key.startsWith('ele_')) {
                const l = _ilusDirJuego(d);
                anim = `ele_atk_${l}`; idle = `ele_idle_${l}`;
            } else {
                const prefijo = (sp.pClass === 'clerigo' || sp.pClass === 'necromancer_sprite') ? 'clerigo' : (sp.pClass || pClass);
                const l = _ilusDirJuego(d);
                anim = `${prefijo}_atk_${l}`; idle = `${prefijo}_idle_${l}`;
            }
            if (!currentScene || !currentScene.anims) return;
            if (!currentScene.anims.exists(anim)) {
                const prefijo = (sp.pClass === 'clerigo' || sp.pClass === 'necromancer_sprite') ? 'clerigo' : (sp.pClass || pClass);
                anim = `${prefijo}_atk_Abajo`; idle = `${prefijo}_idle_Abajo`;
            }
            if (!currentScene.anims.exists(anim)) return;
            sp.setVelocity(0, 0);
            sp.removeAllListeners('animationcomplete');
            sp.once('animationcomplete', () => {
                if (!sp.active || sp.estaMuerto || sp.isDead) return;
                if (sp.estaAtacando !== undefined) sp.estaAtacando = false;
                const idleFin = _ilusIdlePara(sp, d);
                if (currentScene && currentScene.anims.exists(idleFin)) sp.play(idleFin, true);
            });
            if (sp.estaAtacando !== undefined) sp.estaAtacando = true;
            sp.play(anim, true);
        }

        socket.on('ilusionistaEspejismoRodeo', (data) => {
            const esc = escenaActivaIlus(data && data.mapa);
            if (!esc || !esc.add || !data) return;
            _ilusAnillo(esc, data.x, data.y + 4, 12, 46, ILUS.magenta, { alpha: 0.32, dur: 1400, scaleY: 0.5, depth: data.y - 1 });
            _ilusAnillo(esc, data.x, data.y + 4, 8, 30, ILUS.lila, { alpha: 0.24, dur: 1200, delay: 150, scaleY: 0.5, depth: data.y - 1 });
            const c = esc.add.container(data.x, data.y + 4).setDepth(data.y + 6).setAlpha(0.7);
            for (let i = 0; i < 3; i++) {
                const a = (i / 3) * Math.PI * 2;
                c.add(esc.add.circle(Math.cos(a) * 30, Math.sin(a) * 11, 2.6, 0xd8b4ff, 0.65));
            }
            esc.tweens.add({ targets: c, angle: 360, duration: 3200, ease: 'Linear', onComplete: () => { try { c.destroy(); } catch (e) {} } });
        });

        // Arpa del Espejismo Legendaria: al recibir daño brota un espejo sutil delante del jugador
        // (mirando al agresor) y refleja el golpe. Efecto breve y discreto.
        socket.on('ilusionistaEspejoReflect', (data) => {
            if (!data) return;
            const esc = escenaActivaIlus(data.mapa) || currentScene;
            if (!esc || !esc.add) return;
            const mx = (typeof data.mx === 'number') ? data.mx : ((data.x || 0) + 24);
            const my = (typeof data.my === 'number') ? data.my : (data.y || 0);
            const spr = esc.add.image(mx, my, 'espejo_ilus').setOrigin(0.5, 1).setScale(0.68).setAlpha(0.7).setDepth(my + 2);
            try { if (typeof data.ang === 'number') spr.setFlipX(Math.cos(data.ang) < 0); } catch (e) {}
            _ilusFlash(esc, mx, my - 26, 10, 0xf3e8ff, 0.22, 260, 2.0);
            esc.tweens.add({ targets: spr, alpha: 0, scaleY: 0.4, duration: 380, ease: 'Cubic.easeOut', onComplete: () => { try { spr.destroy(); } catch (e) {} } });
        });

        // ═══ ARPA DEL ESPEJO: espejo-muro canalizado (mantener apretado el ataque básico) ═══
        // Alza un espejo delante del Ilusionista. Absorbe golpes a cambio de maná (cada golpe cuesta
        // un % mayor). Si se queda sin maná, se rompe (sonido de espejo roto). Bloquea la visión enemiga.
        const _ilosEspejosMuro = (window._ilusEspejosMuro = window._ilusEspejosMuro || new Map());
        // El espejo-muro se dibuja unos píxeles más abajo para que quede "parado" delante del
        // Ilusionista (origen en la base) en vez de taparle la cabeza.
        const ESPEJO_MURO_DY = 16;
        // De costado (derecha/izquierda) el espejo se ve de canto: más delgado que de frente.
        const ESPEJO_MURO_ESCALA_Y = 0.96;
        const ESPEJO_MURO_ESCALA_X_LATERAL = 0.5;
        const escalaXEspejoMuro = (dir) => (dir === 'Derecha' || dir === 'Izquierda') ? ESPEJO_MURO_ESCALA_X_LATERAL : ESPEJO_MURO_ESCALA_Y;
        const _ilosEspejoMuroQuitar = (jid) => {
            const e = _ilosEspejosMuro.get(jid);
            if (e && e.sprite && e.sprite.active) { try { e.sprite.destroy(); } catch (er) {} }
            _ilosEspejosMuro.delete(jid);
        };
        socket.on('ilusionistaEspejoMuroSpawn', (data) => {
            if (!data) return;
            const esc = escenaActivaIlus(data.mapa) || currentScene;
            if (!esc || !esc.add) return;
            _ilosEspejoMuroQuitar(data.jugadorId);
            const iy = data.y + ESPEJO_MURO_DY;
            const spr = esc.add.image(data.x, iy, 'espejo_ilus').setOrigin(0.5, 1).setScale(escalaXEspejoMuro(data.dir), ESPEJO_MURO_ESCALA_Y).setAlpha(0.9).setDepth(iy + 3);
            try { spr.setFlipX(data.dir === 'Izquierda'); } catch (er) {}
            _ilusFlash(esc, data.x, iy - 30, 12, 0xf3e8ff, 0.25, 260, 2.0);
            _ilosEspejosMuro.set(data.jugadorId, { sprite: spr, x: data.x, y: iy, dir: data.dir });
        });
        socket.on('ilusionistaEspejoMuroMover', (data) => {
            if (!data) return;
            const e = _ilosEspejosMuro.get(data.jugadorId);
            if (!e || !e.sprite || !e.sprite.active) return;
            const iy = data.y + ESPEJO_MURO_DY;
            e.sprite.setPosition(data.x, iy);
            e.sprite.setDepth(iy + 3);
            e.sprite.setScale(escalaXEspejoMuro(data.dir), ESPEJO_MURO_ESCALA_Y);
            try { e.sprite.setFlipX(data.dir === 'Izquierda'); } catch (er) {}
            e.x = data.x; e.y = iy; e.dir = data.dir;
        });
        socket.on('ilusionistaEspejoMuroBloqueo', (data) => {
            if (!data) return;
            const esc = escenaActivaIlus(data.mapa) || currentScene;
            if (!esc || !esc.add) return;
            const iy = data.y + ESPEJO_MURO_DY;
            _ilusFlash(esc, data.x, iy - 30, 14, 0xbfeaff, 0.3, 300, 2.4);
            _ilusAnillo(esc, data.x, iy - 4, 8, 30, 0x88ddff, { alpha: 0.35, dur: 360, grosor: 2, depth: iy + 2 });
            const e = _ilosEspejosMuro.get(data.jugadorId);
            if (e && e.sprite && e.sprite.active) esc.tweens.add({ targets: e.sprite, alpha: 0.5, duration: 70, yoyo: true });
        });
        socket.on('ilusionistaEspejoMuroSinMana', (data) => {
            if (data && data.jugadorId && data.jugadorId !== (socket && socket.id)) return;
            const costo = data && data.costo ? data.costo : 0;
            mostrarMensaje(costo ? `Maná insuficiente (${costo})` : 'Maná insuficiente', 'error');
            if (window._espejoMuroActivo && window.terminarCanalEspejoMuro) window.terminarCanalEspejoMuro();
        });
        socket.on('ilusionistaEspejoMuroRoto', (data) => {
            if (!data) return;
            const esc = escenaActivaIlus(data.mapa) || currentScene;
            const e = _ilosEspejosMuro.get(data.jugadorId);
            const mx = e ? e.x : data.x, my = e ? e.y : data.y;
            if (esc && esc.add) {
                _ilusFlash(esc, mx, my - 30, 16, 0xffffff, 0.3, 300, 2.2);
                _ilusChispas(esc, mx, my - 26, 6, 34, 0xbfeaff, { dur: 380 });
            }
            if (data.razon !== 'fin' && typeof window.reproducirSonidoEspejoRoto === 'function') window.reproducirSonidoEspejoRoto();
            if (e && e.sprite && e.sprite.active && esc) {
                esc.tweens.add({ targets: e.sprite, alpha: 0, scaleY: 0.4, angle: (Math.random() < 0.5 ? -12 : 12), duration: 260, ease: 'Cubic.easeOut', onComplete: () => { try { e.sprite.destroy(); } catch (er) {} } });
            }
            _ilosEspejosMuro.delete(data.jugadorId);
            // Si al propio Ilusionista se le rompió el espejo, cortar la canalización (deja de tocar).
            if (data.jugadorId === (socket && socket.id)) window._espejoMuroActivo = false;
        });

        socket.on('ilusionistaEspejismoLoco', (data) => {
            if (!data) return;
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            _ilusAtaquePorId(data.id, 'Abajo');
            if (data.inicio) {
                _ilusAnillo(esc, data.x, data.y + 4, 12, 50, 0xff4444, { alpha: 0.5, dur: 620, grosor: 3, depth: data.y - 1 });
                _ilusFlash(esc, data.x, data.y - 8, 14, 0xff6666, 0.35, 320, 2.2);
            }
            if (data.autodano) {
                _ilusFlash(esc, data.x, data.y - 8, 12, 0xff8888, 0.3, 260, 1.8);
                _ilusChispas(esc, data.x, data.y - 12, 4, 24, 0xff4444, { dur: 320 });
            }
        });

        socket.on('ilusionistaEspejismoNoLoco', (data) => {
            if (!data) return;
            const sp = _ilusObjetivoPorId(data.id);
            const esc = escenaActivaIlus(data.mapa);
            if (sp && sp.active) {
                const idle = _ilusIdlePara(sp, data.dir || sp.currentDir || sp.lastDir || 'Abajo');
                if (currentScene && currentScene.anims.exists(idle)) sp.play(idle, true);
            }
            if (esc) _ilusAnillo(esc, data.x, data.y + 4, 10, 38, 0x88ffaa, { alpha: 0.4, dur: 420, scaleY: 0.5, depth: data.y - 1 });
        });

        socket.on('ilusionistaEspejismoFin', (data) => {
            if (!data) return;
            const sp = _ilusObjetivoPorId(data.id);
            if (!sp || !sp.active) return;
            const idle = _ilusIdlePara(sp, data.dir || sp.currentDir || sp.lastDir || 'Abajo');
            if (currentScene && currentScene.anims.exists(idle)) sp.play(idle, true);
            // Limpiar pilares
            const pd = _ilusPilaresEspejismo.get(data.id);
            if (pd) {
                pd.pilares.forEach(pr => { try { if (pr.sprite && pr.sprite.active) pr.sprite.destroy(); } catch(e) {} });
                _ilusPilaresEspejismo.delete(data.id);
            }
        });

        socket.on('ilusionistaEspejismoPilares', (data) => {
            if (!data || !data.pilares) return;
            let esc = escenaActivaIlus(data.mapa);
            if (!esc || !esc.add) esc = currentScene; // fallback: dibujar igual aunque el mapa no esté activo
            if (!esc || !esc.add) return;
            const pilares = [];
            // Todos los espejos se ven idénticos: hay que golpearlos para descubrir cuál libera.
            // Espejos finos "parados" (imagen), origen en la base y depth según su y: los de adelante
            // (más abajo) tapan al enemigo y los de arriba quedan por debajo de él.
            const baseY = (typeof data.y === 'number') ? data.y : null;
            for (const p of data.pilares) {
                const sprite = esc.add.image(p.x, p.y, 'espejo_ilus');
                sprite.setOrigin(0.5, 1);
                sprite.setDepth(baseY == null ? p.y : (p.y <= baseY ? p.y - 2 : p.y + 2));
                sprite.setScale(0.86);
                sprite.setAlpha(0.82);
                pilares.push({ index: p.index, x: p.x, y: p.y, sprite });
            }
            _ilusPilaresEspejismo.set(data.id, { pilares, fijoX: data.x, fijoY: data.y, radio: data.radio || 56 });
        });

        socket.on('ilusionistaEspejismoGolpe', (data) => {
            if (!data) return;
            const esc = escenaActivaIlus(data.mapa);
            const sp = _ilusObjetivoPorId(data.id);
            if (!esc || !sp) return;
            const color = data.correcto ? 0x00ff00 : 0xff4444;
            _ilusFlash(esc, sp.x, sp.y - 8, 16, color, 0.4, 400, 2.6);
            if (data.correcto) {
                _ilusAnillo(esc, sp.x, sp.y + 4, 10, 38, 0x00ff00, { alpha: 0.5, dur: 500, scaleY: 0.5, depth: sp.y - 1 });
            } else {
                _ilusAnillo(esc, sp.x, sp.y + 4, 10, 38, 0xff4444, { alpha: 0.5, dur: 500, scaleY: 0.5, depth: sp.y - 1 });
            }
        });

        socket.on('ilusionistaSordinaOk', (data) => {
            const av = avatarLocalIlus();
            const esc = escenaCombateActual();
            const dur = (data && data.duracion) || 6000;
            if (esc && esc.add && av) {
                _ilusPuff(esc, av.x, av.y - 6, 6, 34, 0x9a7bd0, { dur: 560, alpha: 0.26, r0: 5 });
                _ilusAnillo(esc, av.x, av.y + 6, 10, 46, ILUS.lila, { alpha: 0.45, dur: 480, scaleY: 0.45, depth: av.y - 1 });
                _ilusNota(esc, av.x, av.y - 36, '♪', '#ccccff', { dx: 6, dy: -26, dur: 780, fontSize: '17px', alphaIn: 0.6 });
            }
            if (av && av.active) {
                if (_sordinaTween) { try { _sordinaTween.stop(); } catch (e) {} _sordinaTween = null; }
                av.setAlpha(0.28);
                if (av.scene && av.scene.tweens) {
                    _sordinaTween = av.scene.tweens.add({ targets: av, alpha: 0.22, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
                }
            }
            mostrarMensaje('Sordina activa: invisible', 'exito');
            _sordinaFin = Date.now() + dur;
            if (_sordinaTimeout) clearTimeout(_sordinaTimeout);
            _sordinaTimeout = setTimeout(() => {
                _sordinaTimeout = null;
                if (Date.now() < _sordinaFin) return;
                const a = avatarLocalIlus();
                const e2 = escenaCombateActual();
                if (_sordinaTween) { try { _sordinaTween.stop(); } catch (err) {} _sordinaTween = null; }
                if (a && a.active) {
                    a.setAlpha(1);
                    if (e2 && e2.add) {
                        _ilusPuff(e2, a.x, a.y - 6, 5, 28, 0x9a7bd0, { dur: 480, alpha: 0.22, r0: 4 });
                        _ilusAnillo(e2, a.x, a.y + 6, 8, 34, ILUS.lila, { alpha: 0.4, dur: 400, scaleY: 0.45, depth: a.y - 1 });
                    }
                }
                if (socket && socket.connected) socket.emit('desactivarSigilo');
            }, dur);
        });

        // Si el sigilo se rompe antes (p. ej. Corte Velado), restaurar la opacidad local
        socket.on('jugadorSigilo', (data) => {
            if (!data || data.id !== socket.id || data.activo) return;
            if (_sordinaTween) { try { _sordinaTween.stop(); } catch (e) {} _sordinaTween = null; }
            if (_sordinaTimeout) { clearTimeout(_sordinaTimeout); _sordinaTimeout = null; }
            const av = avatarLocalIlus();
            if (av && av.active) av.setAlpha(1);
        });

        socket.on('ilusionistaDisfraz', (data) => {
            if (!data || !data.objetivo) return;
            const esc = escenaActivaIlus(data.mapa);
            if (data.id === socket.id) {
                const av = avatarLocalIlus();
                if (av && av.active) {
                    av.setTint(0xcc99ff);
                    setTimeout(() => { if (av && av.active) av.clearTint(); }, data.duracion || 12000);
                    if (esc && esc.add) {
                        _ilusAnillo(esc, av.x, av.y + 6, 10, 42, ILUS.celeste, { alpha: 0.5, dur: 520, scaleY: 0.5, depth: av.y - 1 });
                        _ilusAnillo(esc, av.x, av.y + 6, 6, 30, ILUS.lila, { alpha: 0.45, dur: 460, delay: 90, scaleY: 0.5, depth: av.y - 1 });
                        _ilusNota(esc, av.x + 14, av.y - 40, '♪', '#ddaaff', { dx: 8, dy: -24, dur: 780, fontSize: '16px' });
                        _ilusChispas(esc, av.x, av.y - 12, 5, 28, ILUS.lila, { dur: 480 });
                    }
                }
                mostrarMensaje(`Voz Falsa: imitando a ${data.objetivo.nombre}`, 'exito');
            } else if (esc && esc.add) {
                // Otros jugadores ven un breve reflejo en el lugar del disfrazado
                let ox = data.x, oy = data.y;
                if (typeof otherPlayers !== 'undefined' && otherPlayers) {
                    const o = otherPlayers.getChildren().find(x => x.id === data.id);
                    if (o) { ox = o.x; oy = o.y; }
                }
                if (ox != null) {
                    _ilusAnillo(esc, ox, oy + 6, 8, 34, ILUS.celeste, { alpha: 0.4, dur: 460, scaleY: 0.5, depth: oy - 1 });
                    _ilusNota(esc, ox, oy - 36, '♪', '#ddaaff', { dx: 0, dy: -22, dur: 720, fontSize: '14px', alphaIn: 0.6 });
                }
            }
        });

        socket.on('ilusionistaCorteVeladoOk', (data) => {
            const av = avatarLocalIlus();
            const esc = escenaCombateActual();
            if (av && av.active) {
                av.setTint(0xff66ff);
                setTimeout(() => { if (av && av.active) av.clearTint(); }, 900);
                if (esc && esc.add) {
                    const d = av.lastDir || 'Abajo';
                    const ang = _ilusDirAngulo(d);
                    const v = _ilusDirVec(d);
                    const g = esc.add.graphics().setPosition(av.x, av.y - 10).setDepth(av.y + 46);
                    g.lineStyle(3, 0xff88ff, 0.55);
                    g.beginPath(); g.arc(0, 0, 30, ang - 0.7, ang + 0.7, false); g.strokePath();
                    g.lineStyle(1.2, 0xffffff, 0.85);
                    g.beginPath(); g.arc(0, 0, 34, ang - 0.5, ang + 0.5, false); g.strokePath();
                    _ilusBlend(g);
                    esc.tweens.add({ targets: g, scale: 1.2, alpha: 0, duration: 340, ease: 'Cubic.easeOut', onComplete: () => { try { g.destroy(); } catch (e) {} } });
                    _ilusFlash(esc, av.x + v.x * 26, av.y - 10 + v.y * 26, 6, 0xff88ff, 0.4, 280, 2.0);
                    _ilusNota(esc, av.x + v.x * 20, av.y - 34 + v.y * 10, '♪', '#ffd6ff', { dx: v.x * 14, dy: -22, dur: 620, fontSize: '15px' });
                }
            }
            mostrarMensaje(data && data.desdeInvis ? '¡Corte Velado listo (CRÍTICO x2.5)!' : 'Corte Velado preparado', 'exito');
        });

        socket.on('ilusionistaMuroSpawn', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const horiz = data.dir === 'Arriba' || data.dir === 'Abajo';
            const largo = (data.radio || 68) * 1.9;
            const grosor = 20;
            const w = horiz ? largo : grosor;
            const h = horiz ? grosor : largo;
            const cont = esc.add.container(data.x, data.y).setDepth(data.y + 4);
            const base = esc.add.rectangle(0, 0, w, h, 0x66ddff, 0.16);
            base.setStrokeStyle(1.5, 0xd8f6ff, 0.55);
            cont.add(base);
            // Líneas de pentagrama tenues dentro del muro
            const lineas = esc.add.graphics();
            lineas.lineStyle(1, 0xd8b4ff, 0.4);
            for (let i = -1; i <= 1; i++) {
                if (horiz) {
                    const yy = i * 5.5;
                    lineas.beginPath(); lineas.moveTo(-largo * 0.42, yy); lineas.lineTo(largo * 0.42, yy); lineas.strokePath();
                } else {
                    const xx = i * 5.5;
                    lineas.beginPath(); lineas.moveTo(xx, -largo * 0.42); lineas.lineTo(xx, largo * 0.42); lineas.strokePath();
                }
            }
            _ilusBlend(lineas);
            cont.add(lineas);
            // Notas flotando en el muro
            for (let i = 0; i < 3; i++) {
                const off = (i - 1) * largo * 0.28;
                const nota = esc.add.text(horiz ? off : (Math.random() - 0.5) * 8, horiz ? -4 : off, ILUS_NOTAS[i % ILUS_NOTAS.length], {
                    fontSize: '13px', fill: i % 2 ? '#88eeff' : '#d8b4ff', fontFamily: 'serif', fontStyle: 'bold', stroke: '#06131f', strokeThickness: 2
                }).setOrigin(0.5).setAlpha(0.7);
                _ilusBlend(nota);
                cont.add(nota);
                esc.tweens.add({ targets: nota, y: nota.y - 16, alpha: 0, duration: 1500, delay: i * 220, ease: 'Sine.easeOut', onComplete: () => { try { nota.destroy(); } catch (e) {} } });
            }
            cont.setAlpha(0);
            if (horiz) cont.setScale(1, 0.4); else cont.setScale(0.4, 1);
            esc.tweens.add({ targets: cont, alpha: 1, scaleX: 1, scaleY: 1, duration: 280, ease: 'Cubic.easeOut' });
            const pulso = esc.tweens.add({ targets: base, alpha: 0.26, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 300 });
            _ilusAnillo(esc, data.x, data.y, 8, Math.max(w, h) * 0.6, ILUS.celeste, { alpha: 0.4, dur: 420, scaleY: horiz ? 0.35 : 1, depth: data.y + 2 });
            murosSprites.set(data.id, { cont, base, pulso, mapa: data.mapa });
        });

        socket.on('ilusionistaMuroDestroy', (data) => {
            const m = murosSprites.get(data.id);
            if (!m) return;
            murosSprites.delete(data.id);
            try { if (m.pulso) m.pulso.stop(); } catch (e) {}
            if (m.cont && m.cont.active) {
                const esc = m.cont.scene;
                try { if (esc && esc.tweens) esc.tweens.killTweensOf(m.cont); } catch (e) {}
                if (esc && esc.tweens) {
                    esc.tweens.add({ targets: m.cont, alpha: 0, scaleY: 0.5, duration: 220, onComplete: () => _ilusDestruirContainer(m.cont) });
                } else { _ilusDestruirContainer(m.cont); }
            }
        });

        socket.on('ilusionistaTrampaSpawn', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const esDueno = data.ownerId === socket.id;
            const r = data.radio || 58;
            const cont = esc.add.container(data.x, data.y).setDepth(2);
            // Runas sutiles (solo el dueño las ve; los demás ven una brizna casi invisible)
            const anillo = esc.add.ellipse(0, 0, r * 2, r * 0.9, 0x88ffaa, esDueno ? 0.08 : 0.0);
            anillo.setStrokeStyle(1.5, 0x88ffaa, esDueno ? 0.45 : 0.0);
            _ilusBlend(anillo);
            cont.add(anillo);
            if (esDueno) {
                const runas = esc.add.graphics();
                runas.lineStyle(1.2, 0x9cffd0, 0.5);
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * Math.PI * 2;
                    const x1 = Math.cos(a) * r * 0.86, y1 = Math.sin(a) * r * 0.86 * 0.45;
                    const x2 = Math.cos(a) * r * 0.72, y2 = Math.sin(a) * r * 0.72 * 0.45;
                    runas.beginPath(); runas.moveTo(x1, y1); runas.lineTo(x2, y2); runas.strokePath();
                }
                _ilusBlend(runas);
                cont.add(runas);
                const centro = esc.add.text(0, 0, '♪', { fontSize: '14px', fill: '#9cffd0', fontFamily: 'serif', fontStyle: 'bold', stroke: '#04140c', strokeThickness: 2 }).setOrigin(0.5).setAlpha(0.35);
                _ilusBlend(centro);
                cont.add(centro);
                esc.tweens.add({ targets: cont, alpha: 0.65, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
                esc.tweens.add({ targets: runas, angle: 360, duration: 18000, repeat: -1 });
                esc.tweens.add({ targets: centro, angle: -360, duration: 12000, repeat: -1 });
            }
            trampasSprites.set(data.id, { cont, anillo, esDueno, mapa: data.mapa });
        });

        socket.on('ilusionistaTrampaDetonar', (data) => {
            const t = trampasSprites.get(data.id);
            if (t) {
                trampasSprites.delete(data.id);
                if (t.cont && t.cont.active) _ilusDestruirContainer(t.cont);
            }
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const r = data.radio || 80;
            _ilusAnillo(esc, data.x, data.y, 12, r, ILUS.verde, { alpha: 0.55, dur: 480, grosor: 2.5, depth: data.y - 1 });
            _ilusAnillo(esc, data.x, data.y, 8, r * 0.7, ILUS.blanco, { alpha: 0.45, dur: 400, delay: 70, grosor: 1.5, depth: data.y - 1 });
            _ilusFlash(esc, data.x, data.y - 4, 12, 0x88ffcc, 0.32, 320, 2.2);
            _ilusNotas(esc, data.x, data.y - 8, 7, r * 0.7, { colores: ['#88ffcc', '#b6ffe0', '#d8b4ff', '#ffffff'], dur: 700, stagger: 26 });
            _ilusChispas(esc, data.x, data.y - 4, 8, r * 0.6, ILUS.verde, { dur: 520 });
        });

        socket.on('ilusionistaTrampaDestroy', (data) => {
            const t = trampasSprites.get(data.id);
            if (!t) return;
            trampasSprites.delete(data.id);
            if (t.cont && t.cont.active) {
                const esc = t.cont.scene;
                try {
                    if (esc && esc.tweens) {
                        esc.tweens.killTweensOf(t.cont);
                        esc.tweens.add({ targets: t.cont, alpha: 0, duration: 200, onComplete: () => _ilusDestruirContainer(t.cont) });
                        return;
                    }
                } catch (e) {}
                _ilusDestruirContainer(t.cont);
            }
        });

        socket.on('ilusionistaPulsoBuff', (data) => {
            const dur = (data && data.duracion) || 8000;
            window._pulsoVivoFin = Date.now() + dur;
            window._pulsoVivoVelMult = (data && data.velMult) || 1.35;
            window._pulsoVivoAtkMult = (data && data.atkMult) || 1.35;
            mostrarMensaje('¡Pulso Vivo! +Velocidad y Ataque', 'exito');
            // Aura dorada sutil siguiendo al jugador mientras dura el buff
            const esc = escenaCombateActual();
            const av = avatarLocalIlus();
            try { if (typeof _pulsoVivoAuraCleanup === 'function') _pulsoVivoAuraCleanup(); } catch (e) {}
            if (esc && esc.add && av) {
                const aura = esc.add.ellipse(av.x, av.y + 8, 62, 24, ILUS.dorado, 0.16).setDepth(av.y - 2);
                _ilusBlend(aura);
                const tPulso = esc.tweens.add({ targets: aura, alpha: 0.28, scaleX: 1.08, scaleY: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
                const onUpd = () => {
                    if (!aura || !aura.active) return;
                    const a = avatarLocalIlus();
                    if (a && a.active) { aura.setPosition(a.x, a.y + 8).setDepth(a.y - 2); }
                };
                esc.events.on('update', onUpd);
                const notasTimer = esc.time.addEvent({
                    delay: 1300, repeat: Math.max(0, Math.floor(dur / 1300) - 1),
                    callback: () => {
                        const a = avatarLocalIlus();
                        if (a && a.active && aura && aura.active) _ilusNota(esc, a.x + (Math.random() - 0.5) * 26, a.y - 26, '♪', '#ffe077', { dx: (Math.random() - 0.5) * 12, dy: -22, dur: 700, fontSize: '13px', alphaIn: 0.55 });
                    }
                });
                let miCleanup = null;
                miCleanup = () => {
                    try { esc.events.off('update', onUpd); } catch (e) {}
                    try { tPulso.stop(); } catch (e) {}
                    try { notasTimer.remove(); } catch (e) {}
                    try { if (aura && aura.active) aura.destroy(); } catch (e) {}
                    if (_pulsoVivoAuraCleanup === miCleanup) _pulsoVivoAuraCleanup = null;
                };
                _pulsoVivoAuraCleanup = miCleanup;
                esc.time.delayedCall(dur, () => { if (_pulsoVivoAuraCleanup === miCleanup) miCleanup(); });
            }
        });

        socket.on('ilusionistaPulsoAura', (data) => {
            const esc = escenaActivaIlus(data.mapa);
            if (!esc) return;
            const r = data.radio || 200;
            _ilusAnillo(esc, data.x, data.y + 4, 16, r, ILUS.dorado, { alpha: 0.5, dur: 640, grosor: 2.5, depth: data.y - 1 });
            _ilusAnillo(esc, data.x, data.y + 4, 12, r * 0.78, 0xfff2aa, { alpha: 0.4, dur: 560, delay: 90, grosor: 2, depth: data.y - 1 });
            _ilusAnillo(esc, data.x, data.y + 4, 8, r * 0.5, ILUS.ambar, { alpha: 0.4, dur: 480, delay: 170, grosor: 1.5, depth: data.y - 1 });
            _ilusFlash(esc, data.x, data.y - 8, 14, 0xffee99, 0.3, 340, 2.4);
            _ilusNotas(esc, data.x, data.y - 14, 8, r * 0.62, { colores: ['#ffe077', '#fff2aa', '#ffc966', '#ffffff'], dur: 860, stagger: 30 });
            _ilusChispas(esc, data.x, data.y - 8, 8, r * 0.5, ILUS.dorado, { dur: 620 });
        });

        socket.on('ilusionistaEstado', (data) => {
            const esc = escenaActivaIlus(data && data.mapa);
            if (!esc || !data || !data.activo || data.x == null) return;
            const dur = Math.max(600, data.duracion || 1200);
            const x = data.x, y = data.y;
            const estado = data.estado;
            const cfg = estado === 'sueno'
                ? { col: ILUS.azul, col2: 0x6ea8ff, css: '#cfe4ff', glyph: '☾', marca: 'Zzz', anilloY: 0.42 }
                : estado === 'confusion'
                ? { col: ILUS.rosa, col2: 0xd86bff, css: '#ff99ff', glyph: '?', marca: '¿?', anilloY: 0.55 }
                : estado === 'miedo'
                ? { col: ILUS.violeta, col2: 0x7a3dff, css: '#c9a0ff', glyph: '!', marca: '♪', anilloY: 0.5 }
                : estado === 'hipnosis'
                ? { col: ILUS.rosa, col2: 0xffe077, css: '#ffd7ff', glyph: '✧', marca: '✦ HIPNOTIZADO ✦', anilloY: 0.5 }
                : { col: ILUS.dorado, col2: 0xfff2aa, css: '#fff2aa', glyph: '✦', marca: '✦', anilloY: 0.5 };
            // Aura suave + anillos en el suelo
            _ilusAnillo(esc, x, y + 4, 10, 40, cfg.col, { alpha: 0.55, dur: Math.min(900, dur), scaleY: cfg.anilloY, depth: y - 1 });
            _ilusAnillo(esc, x, y + 4, 6, 30, cfg.col2, { alpha: 0.4, dur: Math.min(760, dur), delay: 80, scaleY: cfg.anilloY, depth: y - 1 });
            const halo = esc.add.circle(x, y - 10, 22, cfg.col, 0.26).setDepth(y + 12);
            _ilusBlend(halo);
            esc.tweens.add({ targets: halo, scale: 1.55, alpha: 0, duration: Math.min(1600, dur), ease: 'Cubic.easeOut', onComplete: () => { try { halo.destroy(); } catch (e) {} } });
            // Icono de estado flotante durante la duración
            const marca = esc.add.text(x, y - 48, cfg.marca, {
                fontSize: '15px', fill: cfg.css, fontFamily: 'serif', fontStyle: 'bold',
                stroke: '#12051c', strokeThickness: 3
            }).setOrigin(0.5).setDepth(y + 80).setAlpha(0);
            _ilusBlend(marca);
            esc.tweens.add({ targets: marca, alpha: 0.9, y: y - 54, duration: 260, ease: 'Sine.easeOut' });
            esc.tweens.add({ targets: marca, y: y - 60, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
            esc.time.delayedCall(dur, () => {
                if (!marca || !marca.active) return;
                esc.tweens.add({ targets: marca, alpha: 0, duration: 320, onComplete: () => { try { marca.destroy(); } catch (e) {} } });
            });
            if (estado === 'sueno') {
                // Luna creciente + Zzz subiendo
                const luna = esc.add.text(x + 16, y - 44, '☾', { fontSize: '22px', fill: '#cfe4ff', fontFamily: 'serif', fontStyle: 'bold', stroke: '#0a1830', strokeThickness: 3 }).setOrigin(0.5).setDepth(y + 82);
                _ilusBlend(luna);
                esc.tweens.add({ targets: luna, alpha: 0, y: y - 76, duration: 1400, ease: 'Sine.easeOut', onComplete: () => { try { luna.destroy(); } catch (e) {} } });
                for (let i = 0; i < 4; i++) {
                    const z = esc.add.text(x - 14 + i * 6, y - 38 - i * 4, i % 2 ? 'z' : 'Z', { fontSize: (12 + i * 3) + 'px', fill: '#bfe0ff', fontFamily: 'serif', fontStyle: 'bold', stroke: '#0a1830', strokeThickness: 2 }).setOrigin(0.5).setDepth(y + 81);
                    _ilusBlend(z);
                    esc.tweens.add({ targets: z, x: z.x + 16 + i * 4, y: z.y - 26, alpha: 0, duration: 1300, delay: 120 + i * 150, ease: 'Sine.easeOut', onComplete: () => { try { z.destroy(); } catch (e) {} } });
                }
                _ilusNotas(esc, x, y - 26, 2, 26, { colores: ['#bfe0ff', '#88aaff'], glyphs: ['♪', '♫'], dur: 900, delay: 120 });
            } else if (estado === 'confusion') {
                // Espiral de notas y signos rosas
                for (let i = 0; i < 4; i++) {
                    const ang = (i / 4) * Math.PI * 2;
                    const q = esc.add.text(x + Math.cos(ang) * 20, y - 34 + Math.sin(ang) * 8, i % 2 ? '?' : '♪', { fontSize: '15px', fill: '#ff99ff', fontFamily: 'serif', fontStyle: 'bold', stroke: '#2a0620', strokeThickness: 2 }).setOrigin(0.5).setDepth(y + 81);
                    _ilusBlend(q);
                    esc.tweens.add({ targets: q, x: x + Math.cos(ang + 1.8) * 34, y: y - 46 + Math.sin(ang + 1.8) * 14, alpha: 0, duration: 980, delay: i * 90, ease: 'Sine.easeOut', onComplete: () => { try { q.destroy(); } catch (e) {} } });
                }
                _ilusAnillo(esc, x, y - 18, 14, 44, ILUS.rosa, { alpha: 0.35, dur: 700, grosor: 1.5, depth: y + 14 });
            } else if (estado === 'miedo') {
                _ilusPuff(esc, x, y - 12, 4, 30, ILUS.violeta, { dur: 600, alpha: 0.24, r0: 5 });
                _ilusNotas(esc, x, y - 20, 3, 32, { colores: ['#c9a0ff', '#8f6bff', '#ffffff'], glyphs: ['♫', '♬', '♪'], dur: 800, rise: 16 });
            } else if (estado === 'hipnosis') {
                // Espiral hipnótica rosa/dorada con notas flotantes
                _ilusAnillo(esc, x, y - 24, 12, 54, 0xffe077, { alpha: 0.4, dur: 900, grosor: 2, depth: y + 14 });
                _ilusAnillo(esc, x, y - 24, 8, 38, ILUS.rosa, { alpha: 0.45, dur: 760, delay: 120, grosor: 2, depth: y + 14 });
                _ilusNotas(esc, x, y - 30, 5, 44, { colores: ['#ffd7ff', '#ffe077', '#ff99ff', '#ffffff'], glyphs: ['♪', '✧', '♫', '✦'], dur: 1100, stagger: 40 });
                _ilusChispas(esc, x, y - 22, 8, 42, 0xffe077, { dur: 760, alpha: 0.85 });
                _ilusFlash(esc, x, y - 18, 12, 0xffd7ff, 0.3, 460, 2.2);
            } else {
                // Ceguera: destello dorado tenue y chispas
                _ilusChispas(esc, x, y - 12, 6, 30, ILUS.dorado, { dur: 560, alpha: 0.8 });
                _ilusFlash(esc, x, y - 10, 10, 0xfff2aa, 0.28, 420, 2.0);
            }
        });
    }
    registrarHandlersIlusionista();
})();
