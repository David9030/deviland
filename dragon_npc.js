// ═══════════════════════════════════════════════════════════
// DRAGÓN BEBÉ — Mascota permanente del jugador.
// Nace de incubar el "Huevo de Dragón" (24h online, pausa al desconectar).
// IA épica: sigue al dueño, caza enemigos, ataque cuerpo a cuerpo
// y aliento de fuego en área. Servidor autoritativo.
// ═══════════════════════════════════════════════════════════

let _ctx = null;
const dragones = new Map();   // id -> dragon
const _bajasPropias = new Set(); // ownerIds cuyo daño está resolviendo el propio dragón (evita doble EXP)
let _nextDragonId = 1;

const CONFIG_DRAGON = {
    ESCALA_HP: 1.2,        // fracción del maxHp del dueño
    ESCALA_DANO_FIS: 0.55, // fracción del ataque físico del dueño
    ESCALA_DANO_MAG: 0.35, // fracción del ataque mágico del dueño (aliento)
    ESCALA_DEF: 0.65,      // fracción de las defensas del dueño
    VELOCIDAD_BASE: 120,
    RANGO_DETECCION: 430,
    RANGO_AUTONOMO: 480,   // solo auto-objetivos dentro de este radio (sin entrar a la zona)
    RANGO_ATAQUE: 60,
    RANGO_FUEGO: 300,
    RANGO_FUEGO_MIN: 130,
    RADIO_FUEGO: 85,
    COOLDOWN_ATAQUE: 750,  // mas activo
    COOLDOWN_FUEGO: 6000,  // mas activo
    FUEGO_DELAY_MS: 450,
    ATAQUE_DELAY_MS: 300,
    SEGUIMIENTO: 74,       // distancia a la que flanquea al dueño
    TELEPORT_DIST: 1500,
    VISION_OWNER: 950,     // no persigue enemigos más lejos que esto del dueño
    RESPAWN: 45000,
    // ═══ CRECIMIENTO POR NIVEL ═══
    ESCALA_BASE: 0.30,     // dragón chiquito al nacer (~77px)
    ESCALA_POR_NIVEL: 0.024, // +2.4% de sprite por nivel — crece notable con los niveles
    ESCALA_MAX: 1.35,
    STAT_POR_NIVEL: 0.10,  // +5% stats por nivel (tope x3)
    STAT_MAX_MULT: 5,
    HP_POR_NIVEL: 50,      // +50 de vida máxima por cada nivel
    // Stats propios del dragón (independientes del jugador): base de recién nacido
    STATS_BASE: { maxHp: 500, ataqueFisico: 18, ataqueMagico: 12, defensaFisica: 9, defensaMagica: 7 },
    // ═══ Habilidades por nivel ═══
    NIVEL_ATTACK2: 5,      // aprende el segundo ataque cuerpo a cuerpo
    NIVEL_FIREBALL: 10,    // aprende fireball (proyectil de fuego)
    NIVEL_FLAMA: 20,       // aprende el aliento de fuego en área
    // ═══ GRAND FIREBALL: fireball mejorado (nivel 20+, de vez en cuando, daño x2 en área) ═══
    NIVEL_GRANDFIREBALL: 20,
    GRANDFIREBALL_CHANCE: 0.35,  // probabilidad de que un fireball salga grand
    GRANDFIREBALL_RADIO: 90,     // radio de la explosión (no muy grande)
    GRANDFIREBALL_DELAY_MS: 750, // el proyectil grand vuela más lento
    // ═══ LANZA DE LLAMAS: lluvia de fuego en área (se aprende en nivel 30) ═══
    NIVEL_LANZA: 30,
    LANZA_COOLDOWN: 16000,
    LANZA_CHANCE: 0.15,    // probabilidad por ventana de ataque (de vez en cuando)
    LANZA_RANGO: 430,
    LANZA_PROYECTILES: 14,  // cuántos dardos de fuego lanza (cono lleno)
    LANZA_RADIO: 140,      // radio visual del estallido final
    LANZA_DARDO_RADIO: 60, // radio de daño de CADA dardo (hiere a quien está justo donde cae)
    LANZA_DARDO_MULT: 0.16,// daño por dardo (varios dardos pueden pegarle al mismo)
    LANZA_VUELO_MS: 700,   // vuelo estimado del dardo hasta impactar (el daño llega ~con el visual)
    LANZA_DELAY_MS: 4400,  // la lluvia y el rugido (~5s) terminan juntos: estallido casi al final
    LANZA_DURACION_MS: 5000, // el casteo dura lo que dura el sonido dragonreturn (~5.06s)
    // Efectos extra por elemento al impactar cada dardo de la lluvia
    LANZA_CONGELAR_MS: 3000, // agua: granizo que congela al enemigo
    LANZA_EMPUJE: 200,       // tierra: rocas de montaña que empujan al enemigo
    HABILIDAD_EMPUJE: 160,   // tierra: empujón de las habilidades (nockear)
    // ═══ CONO DE FUEGO: aliento de dragón en cono continuo (nivel 40) ═══
    NIVEL_CONO: 35,
    CONO_COOLDOWN: 14000,
    CONO_CHANCE: 0.15,       // probabilidad por ventana de combate (de vez en cuando)
    CONO_DURACION: 2600,     // ms que dura el aliento
    CONO_LARGO: 350,         // alcance del cono
    CONO_DANO_MULT: 0.38,    // daño de fuego por tick de 250ms
    COOLDOWN_FIREBALL: 3000,  // mas activo
    FIREBALL_DELAY_MS: 420,
    // ═══ PARABOLA: maniobra de flanqueo con daño doble ═══
    PARABOLA_CHANCE: 0.05,        // probabilidad al estar en rango de ataque
    // ═══ LEVANTAR: agarra un enemigo, lo alza al cielo y lo suelta — muere al caer ═══
    NIVEL_LEVANTAR: 15,        // se aprende al llegar a nivel 15
    LEVANTAR_CHANCE: 0.10,       // probabilidad por golpe en rango
    LEVANTAR_COOLDOWN: 20000,
    LEVANTAR_DUR_SUBIR: 1100,    // ms de ascenso del enemigo
    LEVANTAR_DUR_ALTO: 500,      // ms en la cima
    LEVANTAR_DUR_BAJAR: 350,     // ms de caída rápida (muere al tocar suelo)
    LEVANTAR_ALTURA_PX: 300,     // qué tan alto se eleva visualmente
    // Peso mínimo de escala del dragón para levantar cada tipo de enemigo
    LEVANTAR_PESO: { esqueleto: 0.28, elemental: 0.35, invocador: 0.50 },
    PARABOLA_COOLDOWN: 30000,
    PARABOLA_DURACION: 900,      // ms de vuelo (ligero y rápido)
    PARABOLA_ARCO: 80,           // altura visual del arco
    PARABOLA_DANO_MULT: 2,
    PARABOLA_VELOCIDAD_ANIM: 2.4,// aleteo más rápido durante el vuelo
    PARABOLA_DIST_ATRAS: 55,     // qué tan atrás del enemigo aterriza
    // ═══ DASH: attack2 puede lanzarse desde lejos volando rápido ═══
    DASH_RANGO: 420,             // distancia máxima para el dash
    DASH_PROB: 0.08,             // probabilidad de dash al perseguir con attack2 listo
    DASH_COOLDOWN: 10000,        // el dash no puede repetirse antes de 10s
    // FREEZE (dragón de agua): se planta como el cono/lanza y proyecta una
    // línea de picos de hielo que crecen de a uno hacia adelante; golpean
    // y congelan, y el último estalla en hielo.
    FREEZE_NIVEL: 5,             // nivel mínimo del dragón para usarlo
    FREEZE_RANGO: 360,           // largo máximo de la línea de picos
    FREEZE_DIST_MIN: 110,        // distancia mínima: no se usa a quemarropa
    FREEZE_PROB: 0.22,           // probabilidad al perseguir
    FREEZE_COOLDOWN: 8000,
    FREEZE_RADIO: 85,            // radio de impacto de cada pico
    FREEZE_SEG: 6,               // cantidad de picos en la línea
    FREEZE_DELAY_MS: 300,        // espera antes del primer pico
    FREEZE_STEP_MS: 140,         // separación temporal entre picos
    FREEZE_DURACION_MS: 1300,    // duración del casteo (anim 'fire')
    FREEZE_DANO_MULT: 1.2,       // multiplicador de daño por pico
    // TERREMOTO (dragón de tierra): se planta y la tierra tiembla en radio.
    // Enemigos paralizados y levantados; en PvP también afecta jugadores rivales.
    // Desde el aire puede lanzarse en picado (meteoro) y estallar al tocar suelo.
    TERREMOTO_NIVEL: 10,         // nivel mínimo del dragón para usarlo
    TERREMOTO_RADIO: 420,        // radio del terremoto
    TERREMOTO_DURACION_MS: 2100, // duración del casteo/temblor
    TERREMOTO_COOLDOWN: 30000,
    TERREMOTO_PROB: 0.12,        // probabilidad al perseguir en el suelo
    TERREMOTO_AIRE_PROB: 0.12,   // probabilidad por tick estando en el aire (picado)
    TERREMOTO_TICK_MS: 600,      // cada cuánto golpea el terremoto
    TERREMOTO_DANO_MULT: 0.7,    // multiplicador de daño por tick
    KNOCKBACK_DIST: 240,         // cuánto empuja attack2 al enemigo
    ATTACK2_EMPUJE_CHANCE: 0.15, // attack2 solo empuja el 15% de las veces
    KNOCKBACK_MIN_NIVEL: 25,     // demonlord solo cede con dragón grande/nivel alto
    KNOCKBACK_MIN_ESCALA: 0.85,
    // ═══ VUELO ═══
    VUELO_COOLDOWN_MIN: 20000,
    VUELO_COOLDOWN_VAR: 15000,
    VUELO_DUR_SUBIR: 2200,
    VUELO_DUR_ALTO: 2000,
    VUELO_DUR_BAJAR: 2400,
    VUELO_ALTURA_PX: 300,  // qué tan alto "sube" (en coords del mapa)
    VUELO_CRECE: 0.18,     // +18% de tamaño visual en el punto más alto
    EXP_SHARE_JUGADOR: 0.4, // el jugador comparte el 40% de su EXP con su dragón
    // Punto de aparición: plaza central de la ciudad (junto a Aldric)
    SPAWN_CIUDAD: { x: 720, y: 1150 },
    // Elementos posibles al eclosionar el huevo (sorteo aleatorio, se guarda en datosDragon)
    ELEMENTOS_DRAGON: ['fuego', 'tierra', 'agua'],
    NOMBRE_ELEMENTO: { fuego: 'Fuego', tierra: 'Tierra', agua: 'Agua' }
};

// Elemento del dragón ('fuego'|'tierra'|'agua') y su nombre de daño elemental
function elementoDragon(d) { return (d && d.elemento) || 'fuego'; }
// 'agua' se reporta como 'hielo' (elemento que el sistema de daño reconoce)
const ELEM_DANIO_MAP = { fuego: 'fuego', tierra: 'tierra', agua: 'hielo' };
function elemDanioDragon(d) { return ELEM_DANIO_MAP[elementoDragon(d)] || 'fuego'; }

function escalaDragonPorNivel(nivel) {
    return Math.min(CONFIG_DRAGON.ESCALA_MAX, CONFIG_DRAGON.ESCALA_BASE + Math.max(0, (nivel || 1) - 1) * CONFIG_DRAGON.ESCALA_POR_NIVEL);
}

function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
function dirEspanol(dx, dy) {
    if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? 'Derecha' : 'Izquierda';
    return dy >= 0 ? 'Abajo' : 'Arriba';
}

// ── Init ──
function init(io, ctx) {
    _ctx = { io, ...ctx, dragones: dragones };
    setInterval(() => actualizarDragones(150), 150);
}

// ── Stats: escalan con el dueño + puntos por nivel ──
// Crecimiento recomendado por nivel: la vida es lo que más crece (mascota tanque),
// luego el daño, y las defensas un poco menos. Todo con tope ×3.
function multNivelDragon(d, stat) {
    const porNivel = stat === 'hp' ? 0.07 : 0.05;
    return Math.min(CONFIG_DRAGON.STAT_MAX_MULT, 1 + Math.max(0, (d.nivel || 1) - 1) * porNivel);
}

function actualizarStatsDragon(d) {
    // Stats 100% propios del dragón: base de cría + crecimiento por nivel.
    // Ya no dependen de los stats del jugador.
    const C = CONFIG_DRAGON;
    const base = C.STATS_BASE;
    const multAtk = multNivelDragon(d, 'ataque');
    const multDef = multNivelDragon(d, 'defensa');
    const anteriorMaxHp = d.maxHp;
    // Vida: +50 plana por nivel (independiente del multiplicador porcentual)
    d.maxHp = Math.max(50, base.maxHp + Math.max(0, (d.nivel || 1) - 1) * C.HP_POR_NIVEL);
    if (!d.stats) d.stats = {};
    Object.assign(d.stats, {
        ataqueFisico: Math.max(1, Math.floor(base.ataqueFisico * multAtk)),
        ataqueMagico: Math.max(1, Math.floor(base.ataqueMagico * multAtk)),
        defensaFisica: Math.max(0, Math.floor(base.defensaFisica * multDef)),
        defensaMagica: Math.max(0, Math.floor(base.defensaMagica * multDef)),
        velocidad: C.VELOCIDAD_BASE
    });
    if (!d.isAlive) { d.hp = 0; return; }
    if (!d.hp || d.maxHp > anteriorMaxHp) d.hp += Math.max(0, d.maxHp - anteriorMaxHp);
    d.hp = Math.min(d.hp, d.maxHp);
}

// ═══ EXP del dragón: misma curva estilo Diablo que el jugador ═══
function expNecesariaDragon(d) {
    const lv = Math.max(1, (d.nivel || 1) | 0);
    if (lv <= 15) return lv * 100;
    return Math.floor(1500 * Math.pow(lv / 15, 2.2));
}

function nivelSubioDragon(d) {
    actualizarStatsDragon(d);
    // Persistir progreso en el inventario del dueño
    try {
        const inv = _ctx.getInventario ? _ctx.getInventario(d.ownerId) : null;
        if (inv) { inv.datosDragon = { nivel: d.nivel, exp: d.exp }; }
    } catch (e) {}
    _ctx.io.emit('dragonLevelUp', {
        id: d.id, ownerId: d.ownerId, nivel: d.nivel,
        x: Math.round(d.x), y: Math.round(d.y), mapa: d.mapa,
        exp: d.exp, expNecesaria: expNecesariaDragon(d),
        escala: escalaDragonPorNivel(d.nivel)
    });
    _ctx.io.to(d.ownerId).emit('mensaje', `¡Tu dragón bebé subió al nivel ${d.nivel}! Creció un poquito.`);
    _ctx.io.to(d.ownerId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `¡${d.nombre} subió al nivel ${d.nivel}!` });
}

// EXP que vale cada baja según el tipo de enemigo (misma escala que la del jugador)
function expBajaDragon(objetivo) {
    const C = (_ctx && _ctx.CONFIG) || {};
    const mz = (x, y, mapa) => (_ctx.multZonaDificultad ? _ctx.multZonaDificultad(x, y, mapa || 'principal') : 1);
    const x = objetivo.x || 0, y = objetivo.y || 0;
    if (objetivo.id === 'demonlord') {
        return Math.floor(((C.DEMONLORD && C.DEMONLORD.EXP) || 500) * mz(x, y, 'principal'));
    }
    if (getInvocadores().some(i => i.id === objetivo.id)) {
        return Math.floor(((C.INVOCADOR && C.INVOCADOR.EXP) || 300) * mz(x, y, 'principal'));
    }
    if (objetivo.mapa === 'nevado' || getElementales().some(e => e.id === objetivo.id)) {
        return Math.floor(((C.ELEMENTAL && C.ELEMENTAL.EXP) || 260) * mz(x, y, 'nevado'));
    }
    // Esqueleto (u otro enemigo del mapa principal)
    return Math.floor(((C.SKELETON && C.SKELETON.EXP) || 50) * mz(x, y, objetivo.mapa || 'principal'));
}

function sumarExpDragon(d, exp) {
    if (!d || !d.isAlive || !exp || exp <= 0) return;
    d.exp = (d.exp || 0) + Math.floor(exp);
    while (d.exp >= expNecesariaDragon(d)) {
        d.exp -= expNecesariaDragon(d);
        d.nivel = (d.nivel || 1) + 1;
        nivelSubioDragon(d);
        emitirDragon(d, 'dragonState'); // refrescar nivel/exp en el HUD
    }
}

function datosDragon(d) {
    return {
        id: d.id, ownerId: d.ownerId, nombre: d.nombre,
        elemento: d.elemento || 'fuego',
        x: Math.round(d.x), y: Math.round(d.y), dir: d.dir, isMoving: !!d.isMoving,
        anim: d.anim || 'idle',
        hp: Math.round(d.hp), maxHp: d.maxHp, isAlive: d.isAlive, mapa: d.mapa,
        escala: escalaDragonPorNivel(d.nivel),
        nivel: d.nivel || 1, exp: d.exp || 0, expNecesaria: expNecesariaDragon(d),
        atkFisico: Math.round(d.stats?.ataqueFisico || 0),
        atkMagico: Math.round(d.stats?.ataqueMagico || 0),
        defFisica: Math.round(d.stats?.defensaFisica || 0),
        defMagica: Math.round(d.stats?.defensaMagica || 0),
        vueloAltura: d.volando ? d.volando.altura : (d.montura ? (d.montura.altura || 0) : (d._aterrizaje ? Math.max(0, 1 - (Date.now() - d._aterrizaje.t) / 600) : 0)),
        vueloOculto: !!(d.volando && d.volando.oculto),
        levanteAltura: d.levanteAltura || 0,
        montura: d.montura ? { jugadorId: d.montura.jugadorId, aire: !!d.montura.aire } : null,
        enParabola: !!d.enParabola,
        enRetirada: !!d.enRetirada,
        cooldown: d.isAlive ? 0 : Math.max(0, Math.ceil(((d.respawnAt || 0) - Date.now()) / 1000))
    };
}

function emitirDragon(d, evento = 'dragonNew', destino = null) {
    const datos = datosDragon(d);
    if (destino) _ctx.io.to(destino).emit(evento, datos);
    else _ctx.io.emit(evento, datos);
}

// ── Crear / eliminar ──
function crearDragon(ownerId, opciones = null) {
    const j = _ctx.players[ownerId];
    if (!j) return null;
    const esDebug = !!(opciones && opciones.debug);
    if (!esDebug) eliminarDragonesDeJugador(ownerId);
    const pos = _ctx.posicionDeJugador(ownerId);
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return null;
    const elForzado = (opciones && CONFIG_DRAGON.ELEMENTOS_DRAGON.includes(opciones.elemento)) ? opciones.elemento : null;
    const d = {
        id: `dragon_${ownerId}${esDebug && opciones.sufijo ? '_' + opciones.sufijo : ''}`,
        ownerId,
        esDragon: true,
        nombre: `Dragón Bebé de ${j.name}${esDebug && elForzado ? ` (${CONFIG_DRAGON.NOMBRE_ELEMENTO[elForzado] || elForzado})` : ''}`,
        elemento: elForzado || 'fuego',
        x: CONFIG_DRAGON.SPAWN_CIUDAD.x, y: CONFIG_DRAGON.SPAWN_CIUDAD.y,
        mapa: 'principal',
        dir: 'Abajo',
        hp: 1, maxHp: 1, isAlive: true, isMoving: false,
        anim: 'idle',
        stats: {}, buffs: {},
        attackCooldown: 0, fireCooldown: 4000, fireballCooldown: 0, attackVariant: 1,
        velocidadAnim: 1,
        parabolaCooldown: 0, enParabola: null,
        enDash: null, freezeCooldown: 0, terremotoCooldown: 0,
        respawnAt: 0, respawnTimer: null,
        targetId: null,
        nivel: 1, exp: 0,
        volando: null, proximoVuelo: Date.now() + 15000 + Math.random() * 15000,
        esDebug: esDebug,
        _ultimoEnvio: 0, _estadoEnviado: '', _hpEnviada: -1,
        _proximoIdle: 0
    };
    // Restaurar nivel/exp/elemento persistidos del dueño (en debug no se persiste nada)
    try {
        const inv = _ctx.getInventario ? _ctx.getInventario(ownerId) : null;
        const dd = inv && inv.datosDragon;
        if (dd && Number.isFinite(dd.nivel)) { d.nivel = Math.max(1, dd.nivel | 0); d.exp = Math.max(0, dd.exp | 0); }
        if (esDebug) {
            // Elemento ya forzado; solo hereda nivel/exp
        } else if (dd && CONFIG_DRAGON.ELEMENTOS_DRAGON.includes(dd.elemento)) {
            d.elemento = dd.elemento;
        } else {
            // Sin elemento guardado: sorteo aleatorio y persistir para que no cambie
            d.elemento = CONFIG_DRAGON.ELEMENTOS_DRAGON[Math.floor(Math.random() * CONFIG_DRAGON.ELEMENTOS_DRAGON.length)];
            if (inv) {
                inv.datosDragon = Object.assign({}, dd || {}, { nivel: d.nivel, exp: d.exp, elemento: d.elemento });
            }
        }
    } catch (e) {}
    dragones.set(d.id, d);
    actualizarStatsDragon(d);
    d.hp = d.maxHp;
    emitirDragon(d);
    _ctx.io.emit('dragonInvocado', { id: d.id, ownerId, x: Math.round(d.x), y: Math.round(d.y), mapa: d.mapa, elemento: d.elemento || 'fuego' });
    return d;
}

function eliminarDragon(id) {
    const d = dragones.get(id);
    if (!d) return;
    clearTimeout(d.respawnTimer);
    dragones.delete(id);
    _ctx.io.emit('dragonDestroy', { id: d.id, ownerId: d.ownerId });
}

function eliminarDragonesDeJugador(ownerId) {
    for (const d of [...dragones.values()]) if (d.ownerId === ownerId) eliminarDragon(d.id);
}

// Solo los dragones debug (los del comando debugTodosDragones), sin tocar el real.
function eliminarDragonesDebugDeJugador(ownerId) {
    for (const d of [...dragones.values()]) if (d.ownerId === ownerId && d.esDebug) eliminarDragon(d.id);
}

function encontrarDragon(id) { return dragones.get(id) || null; }

// DEBUG: un dragón de cada elemento a la vez (no borra los existentes ni persiste)
function crearDragonesDebug(ownerId) {
    const out = [];
    for (const el of CONFIG_DRAGON.ELEMENTOS_DRAGON) {
        const d = crearDragon(ownerId, { debug: true, sufijo: el, elemento: el });
        if (d) out.push(d);
    }
    return out;
}
// 0 = en el suelo, 1 = en la cima. El melee enemigo solo conecta cerca del suelo.
function alturaVueloDragon(id) {
    const d = dragones.get(id);
    return d && d.volando ? (d.volando.altura || 0) : 0;
}

// Todos los dragones vivos del dueño (soporta el modo debug multi-dragón).
function dragonesVivosDeJugador(ownerId) {
    return [...dragones.values()].filter(x => x.ownerId === ownerId && x.isAlive);
}

// Limpia TODOS los estados aéreos y devuelve el dragón al suelo con su tamaño
// normal (levanteAltura=0). Si estaba en levante, suelta al enemigo agarrado.
function limpiarEstadosAereosDragon(d) {
    if (d.enLevante) {
        const objetivo = enemigosParaDragon(d).find(e => e.id === d.enLevante.objetivoId);
        if (objetivo) objetivo.agarradoPorDragon = false;
    }
    d.volando = null; d.enParabola = null; d.enDash = null; d.enPicado = null;
    d.enLevante = null; d._flotando = null; d._regreso = null; d._picadoOrigen = null;
    d.levanteAltura = 0;
}

// Retirada bajo orden del dueño (click derecho): TODOS los dragones del dueño
// entran/salen de retirada juntos — sin combate, pegados al dueño.
function retirarDragon(ownerId) {
    const propios = dragonesVivosDeJugador(ownerId);
    if (!propios.length) return false;
    const nuevoEstado = !propios[0].enRetirada;
    for (const d of propios) {
        d.enRetirada = nuevoEstado;
        if (d.enRetirada) {
            limpiarEstadosAereosDragon(d);
            d.targetId = null; d.ordenAtacarId = null; d._idleDestino = null;
            d.anim = 'idle';
        }
        emitirDragon(d, 'dragonState');
    }
    return nuevoEstado;
}

// Orden de ataque del dueño (click derecho sobre un enemigo): TODOS los dragones
// salen de retirada y atacan ese objetivo.
function ordenarAtaqueDragon(ownerId, targetId) {
    const propios = dragonesVivosDeJugador(ownerId);
    if (!propios.length || targetId == null) return false;
    // Solo enemigos reales: nunca mascotas/aliados del jugador (esqueletos
    // de necromancer, lobos, elementales invocados) ni otros dragones/jugadores
    const idsValidos = new Set();
    for (const d of propios) for (const e of enemigosParaDragon(d)) idsValidos.add(e.id);
    if (!idsValidos.has(targetId)) return false;
    for (const d of propios) {
        d.enRetirada = false;
        d.ordenAtacarId = targetId;
        d.targetId = targetId;
        limpiarEstadosAereosDragon(d);
        emitirDragon(d, 'dragonState');
    }
    return true;
}

// ── Montura: el dueño cabalga el dragón (solo transporte, sin combate) ──
function dragonDeJugador(ownerId) {
    return [...dragones.values()].find(x => x.ownerId === ownerId);
}

function montarDragon(jugadorId, dragonId) {
    const d = dragones.get(dragonId) || dragonDeJugador(jugadorId);
    if (!d || !d.isAlive || d.ownerId !== jugadorId) return false;
    if (d.volando || d.enParabola || d.enDash || d.enPicado || d.enLevante || d.casteandoFireball) return false;
    // Un dragón solo lleva a un jugador; si otro ya estaba, se baja primero
    for (const o of dragones.values()) {
        if (o.montura && o.montura.jugadorId !== jugadorId) { o.montura = null; }
    }
    d.enRetirada = false; d.targetId = null; d.ordenAtacarId = null; d._idleDestino = null;
    limpiarEstadosAereosDragon(d);
    const pos = _ctx.posicionDeJugador(jugadorId) || { x: d.x, y: d.y };
    d.montura = {
        jugadorId,
        tx: d.x, ty: d.y,
        sueloX: d.x, sueloY: d.y,
        aire: false, rapido: false, altura: 0
    };
    d.anim = 'idle'; d.isMoving = false;
    emitirMovimientoDragon(d, true);
    emitirDragon(d, 'dragonState');
    _ctx.io.emit('dragonMontura', { id: d.id, jugadorId, activo: true });
    return true;
}

function desmontarDragon(jugadorId) {
    const d = dragonDeJugador(jugadorId);
    if (!d || !d.montura) return false;
    const m = d.montura;
    // Si estaba en el aire, aterriza en suave descenso (~600ms) en vez de snap
    if ((m.altura || 0) > 0.05) {
        d._aterrizaje = { y0: d.y, y1: m.sueloY, t: Date.now() };
    } else {
        d.y = m.sueloY;
    }
    d.x = m.sueloX;
    d.montura = null;
    d.anim = 'idle'; d.isMoving = false;
    emitirMovimientoDragon(d, true);
    emitirDragon(d, 'dragonState');
    _ctx.io.emit('dragonMontura', { id: d.id, jugadorId, activo: false });
    return true;
}

// Órdenes del jugador montado: click izq = caminar al punto, click der = subir,
// doble click = muy rápido. `aire` fija la altura objetivo; `rapido` la velocidad.
function ordenarMonturaDragon(jugadorId, orden) {
    const d = dragonDeJugador(jugadorId);
    if (!d || !d.montura || !orden) return false;
    const m = d.montura;
    if (Number.isFinite(orden.x) && Number.isFinite(orden.y)) { m.tx = orden.x; m.ty = orden.y; }
    if (orden.aire !== undefined) m.aire = !!orden.aire;
    if (orden.rapido !== undefined) m.rapido = !!orden.rapido;
    return true;
}

// ¿Está este jugador cabalgando un dragón en el aire? (>50% de altura)
// Los enemigos no lo pueden targetear ni dañar por contacto — solo proyectiles/skills.
function jugadorVolandoEnMontura(jugadorId) {
    const d = dragonDeJugador(jugadorId);
    return !!(d && d.montura && (d.montura.altura || 0) > 0.5);
}

// Tick de la montura: mueve el dragón por el mapa (en suelo o en el aire) sin IA.
function actualizarMonturaDragon(d, ahora, delta) {
    const C = CONFIG_DRAGON;
    const m = d.montura;
    if (!m) return;
    const owner = _ctx.players[m.jugadorId];
    if (!owner || owner.isAlive === false) { desmontarDragon(m.jugadorId); return; }
    // Altura de vuelo manual: sube/baja suave (~1.1s el recorrido completo)
    const objAlt = m.aire ? 1 : 0;
    const pasoAlt = (delta / 1000) * 0.9;
    if (m.altura < objAlt) m.altura = Math.min(objAlt, m.altura + pasoAlt);
    else m.altura = Math.max(objAlt, m.altura - pasoAlt);
    // Caminar hacia el destino en coordenadas de SUELO (el aire solo cambia la altura visual)
    const dx = m.tx - m.sueloX, dy = m.ty - m.sueloY;
    const dd = Math.hypot(dx, dy);
    const vel = (m.rapido ? C.VELOCIDAD_BASE * 2.6 : C.VELOCIDAD_BASE * 1.25);
    let movio = false;
    if (dd > 10) {
        const paso = Math.min(dd, vel * delta / 1000);
        m.sueloX += dx / dd * paso;
        m.sueloY += dy / dd * paso;
        movio = true;
        d.dir = dirEspanol(dx, dy);
    }
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    m.sueloX = Math.min(Math.max(m.sueloX, 45), 2955);
    m.sueloY = Math.min(Math.max(m.sueloY, 45), maxY);
    d.x = m.sueloX;
    d.y = m.sueloY - m.altura * C.VUELO_ALTURA_PX; // en el aire sube de verdad (visual + depth)
    d.isMoving = movio;
    d.anim = movio ? 'walk' : 'idle';
    d.velocidadAnim = m.rapido ? 1.8 : (movio ? 1.1 : 0.8);
    // El jugador montado acompaña: su posición servidor = la del dragón en el suelo
    const p = _ctx.players[m.jugadorId];
    if (p && p.isAlive) {
        p.x = m.sueloX; p.y = m.sueloY;
        p.isMoving = movio;
        if (p.dir !== d.dir) p.dir = d.dir;
        // Reenviar posición a los demás para que vean al jugador cabalgando
        if (ahora - (d._ultimoMoveRider || 0) > 100) {
            d._ultimoMoveRider = ahora;
            _ctx.io.emit('playerMoved', {
                id: m.jugadorId, x: Math.round(m.sueloX), y: Math.round(m.sueloY),
                dir: p.dir, isMoving: movio, hp: p.hp, maxHp: p.maxHp,
                mana: p.mana, maxMana: p.maxMana, timestamp: ahora
            });
        }
    }
}

// ── Curar / buff (Clérigo) ──
function curarDragon(id, curacion) {
    const d = dragones.get(id);
    if (!d || !d.isAlive) return 0;
    const antes = d.hp;
    d.hp = Math.min(d.maxHp, d.hp + Math.max(0, Math.floor(curacion)));
    const real = d.hp - antes;
    emitirDragon(d, 'dragonState');
    return real;
}

function aplicarBuffDragon(id, tipo, datosBuff) {
    const d = dragones.get(id);
    if (!d || !d.isAlive) return false;
    if (!d.buffs) d.buffs = {};
    d.buffs[tipo] = datosBuff;
    emitirDragon(d, 'dragonState');
    return true;
}

// El jugador comparte una fracción de su EXP con su dragón (llamado desde darExpAJugadorYEquipo).
// Si la EXP viene de una baja del propio dragón, se ignora: esa ya suma el 100% aparte.
function ganarExpDragon(ownerId, exp) {
    if (_bajasPropias.has(ownerId)) return;
    const d = [...dragones.values()].find(x => x.ownerId === ownerId && x.isAlive);
    if (!d) return;
    sumarExpDragon(d, Math.floor(exp * CONFIG_DRAGON.EXP_SHARE_JUGADOR));
}

// ── Daño recibido ──
function daniarDragon(id, dano, tipo = 'fisico', elemento = null, atacanteId = null, esCritico = false) {
    const d = dragones.get(id);
    if (!d || !d.isAlive) return 0;
    
    // SACRIFICIO: Buscar caballero con sacrificio activo del mismo owner o team cercano
    let caballeroCercano = null;
    let menorDistancia = Infinity;
    
    for (const [pid, pj] of Object.entries(_ctx.players || {})) {
        if (!pj || !pj.isAlive || pj.className !== 'CABALLERO') continue;
        if (!pj.stats?.sacrificio || pj.stats.sacrificio <= 0) continue;
        if (!_ctx.sacrificioActivoServer || !_ctx.sacrificioActivoServer[pid]) continue;
        const mapaDragon = d.mapa;
        const mapaCab = _ctx.mapaDeJugador ? _ctx.mapaDeJugador(pid) : 'principal';
        if (mapaCab !== mapaDragon) continue;
        // Solo si el caballero es del mismo team o es el owner del dragón
        const tidDragon = _ctx.playerTeam ? _ctx.playerTeam[d.ownerId] : null;
        const tidCab = _ctx.playerTeam ? _ctx.playerTeam[pid] : null;
        if (d.ownerId !== pid && (!tidDragon || !tidCab || tidDragon !== tidCab)) continue;
        
        const rango = 50 + ((pj.stats.sacrificio || 0) * 2);
        const posCaballero = _ctx.posicionDeJugador ? _ctx.posicionDeJugador(pid) : null;
        if (!posCaballero) continue;
        const dist = Math.hypot(d.x - posCaballero.x, d.y - posCaballero.y);
        if (dist < rango && dist < menorDistancia) {
            menorDistancia = dist;
            caballeroCercano = pj;
        }
    }
    
    if (caballeroCercano) {
        const porcentajeAbsorcion = 0.15 + ((caballeroCercano.stats.sacrificio || 0) * 0.005);
        const danoAbsorbido = Math.floor(dano * porcentajeAbsorcion);
        if (danoAbsorbido > 0) {
            caballeroCercano.hp = Math.max(0, caballeroCercano.hp - danoAbsorbido);
            dano = Math.max(0, dano - danoAbsorbido);
            if (caballeroCercano.hp <= 0 && _ctx.mapaDeJugador && _ctx.mapaDeJugador(caballeroCercano.id) === 'nevado') {
                if (_ctx.matarJugadorEnNevado) _ctx.matarJugadorEnNevado(caballeroCercano.id);
            } else if (_ctx.emitirStatsJugador) {
                _ctx.emitirStatsJugador(caballeroCercano.id);
            }
            _ctx.io.to(d.ownerId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${caballeroCercano.name} absorbio ${danoAbsorbido} de dano de tu dragon` });
            _ctx.io.to(caballeroCercano.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Sacrificio: absorbiste ${danoAbsorbido} de dano (dragon)` });
            // Efecto visual de absorción
            _ctx.io.emit('sacrificioAbsorbEffect', { caballeroId: caballeroCercano.id, objetivoId: d.id, objetivoX: d.x, objetivoY: d.y, danoAbsorbido, tipo: 'dragon' });
        }
    }
    
    // Inmunidad: el dragón es inmune al daño de su propio elemento
    // (dragón de fuego inmune a fuego, de agua a agua/hielo, de tierra a tierra)
    if (elemento && elemento !== 'fisico' && elemento !== 'corte') {
        const norm = e => (e === 'hielo') ? 'agua' : e;
        if (norm(elemento) === norm(elementoDragon(d))) {
            _ctx.io.emit('impactoInmune', { id: d.id, x: Math.round(d.x), y: Math.round(d.y), mapa: d.mapa, elemento });
            return 0;
        }
    }
    let real = Math.max(0, Math.floor(dano - (d.stats.defensaFisica || 0)));
    if (tipo === 'magico') real = Math.max(0, Math.floor(dano - (d.stats.defensaMagica || 0)));
    const bdef = _ctx.buffActivo ? _ctx.buffActivo(d, tipo === 'magico' ? 'defMagica' : 'defFisica') : null;
    if (bdef) real = Math.floor(real * (1 - bdef.valor));
    const bor = _ctx.buffActivo ? _ctx.buffActivo(d, 'oracion') : null;
    if (bor) real = Math.floor(real * (1 - (bor.defBonus || 0)));
    d.hp = Math.max(0, d.hp - real);
    if (atacanteId) { d.ultimoAtacanteId = atacanteId; d._ultimoDanioEn = Date.now(); }
    _ctx.io.emit('dragonDamaged', { id: d.id, ownerId: d.ownerId, hp: Math.round(d.hp), maxHp: d.maxHp, dmg: real, x: Math.round(d.x), y: Math.round(d.y), mapa: d.mapa, esCritico: !!esCritico });
    if (d.hp <= 0) {
        d.isAlive = false;
        d.isMoving = false;
        d.anim = 'dead';
        if (d.montura) { const mj = d.montura.jugadorId; d.montura = null; _ctx.io.emit('dragonMontura', { id: d.id, jugadorId: mj, activo: false }); }
        if (d.enLevante) { // soltar al enemigo si el dragón muere a mitad del levante
            const lv = d.enLevante; d.enLevante = null; d.levanteAltura = 0;
            const eo = enemigosParaDragon(d).find(e => e.id === lv.objetivoId);
            if (eo) eo.agarradoPorDragon = false;
        }
        d.respawnAt = Date.now() + CONFIG_DRAGON.RESPAWN;
        _ctx.io.emit('dragonDeath', { id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y), mapa: d.mapa });
        clearTimeout(d.respawnTimer);
        const intentarRevivirDragon = () => {
            if (dragones.get(d.id) !== d || d.isAlive) return;
            const owner = _ctx.players[d.ownerId];
            if (!owner || !owner.isAlive) { d.respawnTimer = setTimeout(intentarRevivirDragon, 5000); return; } // reintentar hasta que el dueño reviva
            const pos = _ctx.posicionDeJugador(d.ownerId);
            if (!pos) { d.respawnTimer = setTimeout(intentarRevivirDragon, 5000); return; }
            d.x = CONFIG_DRAGON.SPAWN_CIUDAD.x; d.y = CONFIG_DRAGON.SPAWN_CIUDAD.y; d.mapa = 'principal';
            d.isAlive = true; d.isMoving = false; d.buffs = {}; d.targetId = null;
            d.attackCooldown = 0; d.fireCooldown = 3000; d.anim = 'idle';
            d.casteandoFireball = false; // por si murió a mitad de una habilidad
            actualizarStatsDragon(d);
            d.hp = d.maxHp;
            emitirDragon(d);
            emitirDragon(d, 'dragonReturn');
            _ctx.io.to(d.ownerId).emit('mensaje', 'Tu dragón bebé se ha recuperado.');
        };
        d.respawnTimer = setTimeout(intentarRevivirDragon, CONFIG_DRAGON.RESPAWN);
    }
    return real;
}

// ── Enemigos ──
// Colecciones del server (algunas se reasignan: usar siempre getters)
function getEsqueletos() { return (_ctx.getEsqueletos ? _ctx.getEsqueletos() : _ctx.esqueletos) || []; }
function getInvocadores() { return (_ctx.getInvocadores ? _ctx.getInvocadores() : _ctx.invocadores) || []; }
function getDemonlord() { return _ctx.getDemonlord ? _ctx.getDemonlord() : _ctx.demonlord; }
function getElementales() { return (_ctx.getElementales ? _ctx.getElementales() : _ctx.elementales) || []; }

function enemigosParaDragon(d) {
    const enemigos = [];
    if (d.mapa === 'principal') {
        getEsqueletos().forEach(e => { if (e.isAlive && !e.isAlly) enemigos.push(e); });
        getInvocadores().forEach(i => { if (i && i.isAlive) enemigos.push(i); });
        const dl = getDemonlord();
        if (dl && dl.isAlive) enemigos.push(dl);
    } else if (d.mapa === 'nevado') {
        getElementales().forEach(e => { if (e.isAlive) enemigos.push(e); });
    }
    return enemigos;
}

function posicionEnemigoDragon(o) {
    if (o && o.id === 'demonlord') { const dl = getDemonlord(); return dl ? { x: dl.x, y: dl.y } : null; }
    if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) return { x: o.x, y: o.y };
    return null;
}

function esEnemigoDragonValido(e) {
    if (!e || e.isAlive === false) return false;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x, e.y)) return false;
    return true;
}

// Zonas de dificultad (roja/naranja/amarilla): el dragón NO entra por iniciativa
// propia — solo cruza el borde si el dueño ordenó atacar (o está en represalia).
function enZonaDificultadDragon(d, x, y) {
    return (_ctx.multZonaDificultad ? _ctx.multZonaDificultad(x, y, d.mapa || 'principal') : 1) > 1.0001;
}
function zonaBloqueaDragon(d, x, y) {
    // Bloquea solo si el dragón está AFUERA, el destino cae DENTRO de una zona
    // y el JUGADOR también está afuera. Si el jugador entró a la zona, el dragón lo sigue.
    if (enZonaDificultadDragon(d, d.x, d.y)) return false;
    if (!enZonaDificultadDragon(d, x, y)) return false;
    const op = _ctx.posicionDeJugador ? _ctx.posicionDeJugador(d.ownerId) : null;
    if (op && enZonaDificultadDragon(d, op.x, op.y)) return false;
    return true;
}

// ── Daño del dragón a enemigos ──
function aplicarDanioDragonAEnemigo(d, objetivo, elemento, esFuego, multDano = 1) {
    if (!objetivo || objetivo.isAlive === false) return 0;
    let dano;
    if (esFuego) {
        dano = Math.max(1, Math.floor((d.stats.ataqueMagico || 10) * 1.6 * multDano));
        const batk = _ctx.buffActivo ? _ctx.buffActivo(d, 'atkMagico') : null;
        if (batk) dano = Math.floor(dano * (1 + batk.valor));
        const borF = _ctx.buffActivo ? _ctx.buffActivo(d, 'oracion') : null;
        if (borF) dano = Math.floor(dano * (1 + (borF.danoBonus || 0)));
    } else {
        dano = Math.max(1, Math.floor((d.stats.ataqueFisico || 1) * multDano));
        const batk = _ctx.buffActivo ? _ctx.buffActivo(d, 'atkFisico') : null;
        if (batk) dano = Math.floor(dano * (1 + batk.valor));
        const bor = _ctx.buffActivo ? _ctx.buffActivo(d, 'oracion') : null;
        if (bor) dano = Math.floor(dano * (1 + (bor.danoBonus || 0)));
    }
    // CRITICO DEL DRAGON: 15% de chance de dano x2 (fuego y fisico)
    const esCriticoDragon = Math.random() < 0.15;
    if (esCriticoDragon) {
        dano = Math.floor(dano * 2);
        if (_ctx.io) _ctx.io.emit('dragonCriticoFuego', { x: objetivo.x, y: objetivo.y, dano: dano, id: objetivo.id, mapa: d.mapa, tipo: esFuego ? elementoDragon(d) : 'fisico', elemento: esFuego ? elementoDragon(d) : null });
    }
    const ownerId = d.ownerId;
    const estabaVivo = objetivo.isAlive !== false;
    // Marcar que el daño en curso es del dragón: si esto mata, el owner no debe
    // compartir además el 40% de EXP de jugador por la misma baja.
    _bajasPropias.add(ownerId);
    if (objetivo.id === 'demonlord') {
        _ctx.daniarDemonlord(dano, ownerId, 'mascota', esCriticoDragon, elemento);
    } else if (getInvocadores().some(i => i.id === objetivo.id)) {
        _ctx.daniarInvocador(objetivo.id, dano, ownerId, 'mascota');
    } else if (d.mapa === 'nevado') {
        // Elemental de la ciudad nevada
        if (_ctx.daniarElementalNevado) _ctx.daniarElementalNevado(objetivo.id, dano, esFuego ? 'magico' : 'fisico', elemento, ownerId);
    } else {
        _ctx.daniarEsqueleto(objetivo, ownerId, dano, elemento, 'mascota');
        // El enemigo golpeado devuelve el golpe al dragón (atacante cercano), no al dueño.
        if (objetivo.isAlive) { objetivo.ultimoAtacante = Date.now(); objetivo.ultimoAtacanteId = d.id; }
    }
    _bajasPropias.delete(ownerId);
    // El dragón gana su propia EXP con cada baja que consigue él
    if (estabaVivo && objetivo.isAlive === false) {
        sumarExpDragon(d, expBajaDragon(objetivo));
        _ctx.io.emit('dragonExpGain', { id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y) - 140, mapa: d.mapa, exp: expBajaDragon(objetivo), nivel: d.nivel });
    }
    return dano;
}

// ── Efectos de estado de las habilidades del dragón según su elemento ──
// Fuego → quemadura · Agua → congelamiento · Tierra → empujón (nockear).
// La probabilidad crece con el daño que causó el golpe: a más daño, más chance.
function probEstadoDragonHabilidad(dano) {
    return Math.min(0.8, 0.15 + Math.max(0, dano || 0) * 0.0005);
}
// Empujón de habilidad de tierra: aleja al enemigo del punto de origen del golpe.
function empujarPorHabilidadTierra(d, e, desdeX, desdeY) {
    if (!e || e.isAlive === false) return;
    if (e.id === 'demonlord' && ((d.nivel || 1) < CONFIG_DRAGON.KNOCKBACK_MIN_NIVEL || escalaDragonPorNivel(d.nivel) < CONFIG_DRAGON.KNOCKBACK_MIN_ESCALA)) return;
    const p = posicionEnemigoDragon(e);
    if (!p) return;
    const dx = p.x - desdeX, dy = p.y - desdeY;
    const dd = Math.hypot(dx, dy) || 1;
    const push = CONFIG_DRAGON.HABILIDAD_EMPUJE;
    const nx = Math.min(Math.max(p.x + (dx / dd) * push, 45), 2955);
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    const ny = Math.min(Math.max(p.y + (dy / dd) * push, 45), maxY);
    if (getEsqueletos().includes(e)) {
        e.empuje = { tx: nx, ty: ny, hasta: Date.now() + 1200 };
    } else {
        e.x = nx; e.y = ny;
    }
    _ctx.io.emit('dragonEmpuje', { id: d.id, x: Math.round(nx), y: Math.round(ny), dirX: dx / dd, dirY: dy / dd, mapa: d.mapa, targetId: e.id });
}
// Aplica el efecto elemental de la habilidad al enemigo golpeado.
// dano = daño real que acaba de recibir (define la probabilidad).
// desdeX/desdeY = origen del empujón para tierra (por defecto, el dragón).
function aplicarEstadoDragonHabilidad(d, e, dano, desdeX, desdeY) {
    if (!d || !e || e.isAlive === false) return;
    const el = elementoDragon(d);
    if (el !== 'fuego' && el !== 'agua' && el !== 'tierra') return;
    if (Math.random() >= probEstadoDragonHabilidad(dano)) return;
    if (el === 'fuego' && _ctx.aplicarQuemadura) {
        _ctx.aplicarQuemadura(e.id, Math.max(80, Math.floor((dano || 100) * 0.6)), 4, d.ownerId);
    } else if (el === 'agua' && _ctx.aplicarCongelamiento) {
        _ctx.aplicarCongelamiento(e.id, CONFIG_DRAGON.LANZA_CONGELAR_MS, d.ownerId, 'dragon_hielo');
    } else if (el === 'tierra') {
        empujarPorHabilidadTierra(d, e, desdeX != null ? desdeX : d.x, desdeY != null ? desdeY : d.y);
    }
}

// ── Empuje de attack2: rechaza al enemigo lejos del dragón ──
// Ahora empuja a TODOS los enemigos que estén en el camino (línea recta desde el dragón)
function empujarEnemigoDragon(d, objetivo) {
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return null;
    // El demonlord es demasiado pesado: solo cede ante un dragón grande de nivel alto
    if (objetivo.id === 'demonlord' && ((d.nivel || 1) < CONFIG_DRAGON.KNOCKBACK_MIN_NIVEL || escalaDragonPorNivel(d.nivel) < CONFIG_DRAGON.KNOCKBACK_MIN_ESCALA)) return null;
    const dx = pos.x - d.x, dy = pos.y - d.y;
    const dd = Math.hypot(dx, dy) || 1;
    const ux = dx / dd, uy = dy / dd; // vector unitario hacia el objetivo
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    let empujados = 0;
    const empujadosIds = [];
    // Empujar a todos los enemigos en el camino (cono de ~30° hacia el objetivo)
    for (const e of enemigosParaDragon(d)) {
        if (!esEnemigoDragonValido(e)) continue;
        const p = posicionEnemigoDragon(e);
        if (!p) continue;
        // Calcular distancia del enemigo a la línea del empuje
        const ex = p.x - d.x, ey = p.y - d.y;
        const distLinea = Math.abs(ex * uy - ey * ux); // distancia perpendicular a la línea
        const distProyeccion = ex * ux + ey * uy; // proyección sobre la línea
        // Solo empujar si está en el camino (dentro de ~80px de la línea y antes del objetivo)
        if (distLinea < 80 && distProyeccion > 0 && distProyeccion <= dd + 50) {
            // No empujar al demonlord si el dragón no es grande
            if (e.id === 'demonlord' && ((d.nivel || 1) < CONFIG_DRAGON.KNOCKBACK_MIN_NIVEL || escalaDragonPorNivel(d.nivel) < CONFIG_DRAGON.KNOCKBACK_MIN_ESCALA)) continue;
            // Calcular nueva posición (empujar en la misma dirección)
            const pushDist = CONFIG_DRAGON.KNOCKBACK_DIST;
            const nx = Math.min(Math.max(p.x + ux * pushDist, 45), 2955);
            const ny = Math.min(Math.max(p.y + uy * pushDist, 45), maxY);
            // Esqueletos: CAMINAN hasta el punto de expulsión
            if (_ctx.getEsqueletos && _ctx.getEsqueletos().includes(e)) {
                e.empuje = { tx: nx, ty: ny, hasta: Date.now() + 1600 };
            } else {
                e.x = nx; e.y = ny;
            }
            empujados++;
            empujadosIds.push(e.id);
        }
    }
    // Marcar que el dragón tiene enemigos enfrentados: aumenta chance de cono
    if (empujados > 0) {
        d._enemigosEnfrentados = true;
        d._timerEnfrentados = Date.now() + 3000; // 3 segundos de bonus
    }
    // Retornar la posición del último enemigo empujado (para el efecto visual)
    const ultimoEmpujado = empujadosIds.length > 0 ? {
        x: Math.min(Math.max(pos.x + ux * CONFIG_DRAGON.KNOCKBACK_DIST, 45), 2955),
        y: Math.min(Math.max(pos.y + uy * CONFIG_DRAGON.KNOCKBACK_DIST, 45), maxY),
        dirX: ux, dirY: uy
    } : null;
    return { ...ultimoEmpujado, empujados, ids: empujadosIds };
}

// ── Ataque cuerpo a cuerpo ──
function atacarDragon(d, objetivo) {
    if (!d.isAlive || !objetivo || objetivo.isAlive === false) return;
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return;
    d.dir = dirEspanol(pos.x - d.x, pos.y - d.y);
    // Recién nacido: solo attack. A partir del nivel 5 alterna con attack2.
    d.attackVariant = ((d.nivel || 1) >= CONFIG_DRAGON.NIVEL_ATTACK2 && d.attackVariant === 1) ? 2 : 1;
    const variante = d.attackVariant;
    _ctx.io.emit('dragonAttack', {
        id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y), dir: d.dir,
        targetId: objetivo.id, variante, mapa: d.mapa
    });
    emitirMovimientoDragon(d, true);
    const objetivoId = objetivo.id;
    setTimeout(() => {
        if (!d.isAlive || dragones.get(d.id) !== d) return;
        const objetivoActual = enemigosParaDragon(d).find(e => e.id === objetivoId);
        if (!objetivoActual || objetivoActual.isAlive === false) return;
        const posActual = posicionEnemigoDragon(objetivoActual);
        if (!posActual) return;
        if (getDist(d.x, d.y, posActual.x, posActual.y) > CONFIG_DRAGON.RANGO_ATAQUE + 50) {
            _ctx.io.emit('dragonMiss', { id: d.id, targetId: objetivoId, x: Math.round(posActual.x), y: Math.round(posActual.y), mapa: d.mapa });
            return;
        }
        aplicarDanioDragonAEnemigo(d, objetivoActual, null, false);
        // attack2 a veces expulsa al enemigo lejos (menos demonlord, salvo dragón grande)
        if (variante === 2 && Math.random() < CONFIG_DRAGON.ATTACK2_EMPUJE_CHANCE) {
            const empuje = empujarEnemigoDragon(d, objetivoActual);
            if (empuje) {
                // Emitir evento para cada enemigo empujado
                for (const idEmpujado of empuje.ids || []) {
                    const eEmpujado = enemigosParaDragon(d).find(e => e.id === idEmpujado);
                    if (eEmpujado) {
                        const p = posicionEnemigoDragon(eEmpujado);
                        if (p) {
                            _ctx.io.emit('dragonEmpuje', { id: d.id, x: Math.round(p.x), y: Math.round(p.y), dirX: empuje.dirX, dirY: empuje.dirY, mapa: d.mapa, targetId: idEmpujado });
                        }
                    }
                }
            }
        }
        _ctx.io.emit('dragonHit', { id: d.id, targetId: objetivoId, x: Math.round(posActual.x), y: Math.round(posActual.y), mapa: d.mapa });
    }, CONFIG_DRAGON.ATAQUE_DELAY_MS);
}

// ── Levantar enemigo: lo alza al cielo y lo suelta — muere al tocar el suelo ──
function pesoEnemigoLevante(o) {
    if (!o || o.id === 'demonlord') return 999;                 // el demonlord no se puede levantar
    if (getElementales().includes(o)) return CONFIG_DRAGON.LEVANTAR_PESO.elemental;
    if (getInvocadores().includes(o)) return CONFIG_DRAGON.LEVANTAR_PESO.invocador;
    return CONFIG_DRAGON.LEVANTAR_PESO.esqueleto;
}

function puedeLevantarDragon(d, objetivo) {
    return !!objetivo && objetivo.isAlive !== false
        && objetivo.id !== 'demonlord'
        && escalaDragonPorNivel(d.nivel) >= pesoEnemigoLevante(objetivo);
}

function iniciarLevanteDragon(d, objetivo) {
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return false;
    const C = CONFIG_DRAGON;
    d.enLevante = {
        inicio: Date.now(), objetivoId: objetivo.id,
        x0: d.x, y0: d.y, sueloX: pos.x, sueloY: pos.y,
        dropEmitido: false
    };
    objetivo.agarradoPorDragon = d.id; // no puede hacer nada hasta que muera
    d.levanteCooldown = C.LEVANTAR_COOLDOWN;
    d.isMoving = false; d.anim = 'idle'; d.targetId = null;
    _ctx.io.emit('dragonLevante', {
        id: d.id, ownerId: d.ownerId, targetId: objetivo.id,
        x: Math.round(d.x), y: Math.round(d.y), dir: d.dir, mapa: d.mapa
    });
    emitirMovimientoDragon(d, true);
    return true;
}

function actualizarLevanteDragon(d, ahora) {
    const C = CONFIG_DRAGON;
    const L = d.enLevante;
    const tSubir = C.LEVANTAR_DUR_SUBIR, tAlto = tSubir + C.LEVANTAR_DUR_ALTO;
    const tTotal = tAlto + C.LEVANTAR_DUR_BAJAR;
    const t = ahora - L.inicio;

    // Altura del enemigo (misma formula que el cliente en actualizarLevantesDragones)
    let alturaLev, levanteAltura;
    if (t <= tSubir) {
        const p = t / tSubir;
        const e = p * p * (3 - 2 * p);
        alturaLev = C.LEVANTAR_ALTURA_PX * e;
        levanteAltura = e;
    } else if (t <= tAlto) {
        alturaLev = C.LEVANTAR_ALTURA_PX;
        levanteAltura = 1;
    } else {
        // Fase de caída: el ENEMIGO baja solo (el cliente lo anima con la
        // misma fórmula) — el dragón NO lo acompaña: se queda arriba.
        alturaLev = C.LEVANTAR_ALTURA_PX;
        levanteAltura = 1;
    }

    // Dragon SIEMPRE en la misma posicion que el enemigo levantado
    d.x = L.sueloX;
    d.y = L.sueloY - alturaLev;
    d.levanteAltura = levanteAltura;

    emitirMovimientoDragon(d, true);

    // En el momento de soltar: el enemigo cae rapido y muere al tocar el suelo
    if (t >= tAlto && !L.dropEmitido) {
        L.dropEmitido = true;
        _ctx.io.emit('dragonLevanteDrop', { id: d.id, targetId: L.objetivoId, x: Math.round(L.sueloX), y: Math.round(L.sueloY), mapa: d.mapa });
    }
    if (t >= tTotal) {
        d.enLevante = null;
        d.isMoving = false; d.anim = 'idle';
        d.levanteAltura = 0;
        const objetivo = enemigosParaDragon(d).find(e => e.id === L.objetivoId);
        if (objetivo) objetivo.agarradoPorDragon = false;
        if (objetivo && objetivo.isAlive !== false) {
            // Dano letal: al tocar el suelo el enemigo muere automaticamente
            aplicarDanioDragonAEnemigo(d, objetivo, null, false, 99999);
        }
        // El dragón NO baja con el enemigo: se queda en el aire planeando
        // y luego su IA decide si retoma el vuelo o aterriza.
        d._flotando = { inicio: ahora, duracion: 2400 + Math.random() * 1600, fase: 'hover' };
        d.levanteAltura = 1;
        d.isMoving = false; d.anim = 'idle';
        emitirMovimientoDragon(d, true);
    }
}
function getDist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }

// ── Aliento de fuego (AoE) ──
function respirarFuegoDragon(d, objetivo) {
    if (!d.isAlive || !objetivo || objetivo.isAlive === false) return;
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return;
    d.dir = dirEspanol(pos.x - d.x, pos.y - d.y);
    d.anim = 'fire';
    d.casteandoFireball = true; // habilidad en curso: no se interrumpe
    _ctx.io.emit('dragonFire', {
        id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y),
        targetX: Math.round(pos.x), targetY: Math.round(pos.y), dir: d.dir, mapa: d.mapa,
        elemento: elementoDragon(d)
    });
    emitirMovimientoDragon(d, true);
    const objetivoId = objetivo.id;
    const tx = pos.x, ty = pos.y;
    setTimeout(() => {
        d.casteandoFireball = false; // liberar siempre, aunque haya muerto a mitad del casteo
        if (!d.isAlive || dragones.get(d.id) !== d) return;
        // Impacto visual siempre (aunque el objetivo se haya movido)
        _ctx.io.emit('dragonFireImpact', { x: Math.round(tx), y: Math.round(ty), mapa: d.mapa, elemento: elementoDragon(d) });
        let impactos = 0;
        for (const e of enemigosParaDragon(d)) {
            if (!esEnemigoDragonValido(e)) continue;
            const p = posicionEnemigoDragon(e);
            if (!p) continue;
            if (dist(tx, ty, p.x, p.y) <= CONFIG_DRAGON.RADIO_FUEGO) {
                const danoAliento = aplicarDanioDragonAEnemigo(d, e, elemDanioDragon(d), true);
                aplicarEstadoDragonHabilidad(d, e, danoAliento, tx, ty);
                impactos++;
            }
        }
        if (!d.isMoving) d.anim = 'idle';
        d.casteandoFireball = false;
    }, CONFIG_DRAGON.FUEGO_DELAY_MS);
}

// ── Fireball (proyectil de fuego, se aprende en nivel 10) ──
// A partir del nivel 20, ~35% de los fireballs salen como GRAND FIREBALL:
// proyectil más grande y lento, explota en área y hace daño x2 a todos en el radio.
function lanzarFireballDragon(d, objetivo, extra = {}) {
    if (!d.isAlive || !objetivo || objetivo.isAlive === false) return;
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return;
    const esGrand = (d.nivel || 1) >= CONFIG_DRAGON.NIVEL_GRANDFIREBALL && Math.random() < CONFIG_DRAGON.GRANDFIREBALL_CHANCE;
    d.dir = dirEspanol(pos.x - d.x, pos.y - d.y);
    d.casteandoFireball = true; d.anim = 'fire'; emitirMovimientoDragon(d, true); _ctx.io.emit('dragonFireball', Object.assign({
        id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y),
        targetX: Math.round(pos.x), targetY: Math.round(pos.y), dir: d.dir, mapa: d.mapa,
        grand: esGrand, elemento: elementoDragon(d), escala: escalaDragonPorNivel(d.nivel)
    }, extra)); setTimeout(() => { d.casteandoFireball = false; d.anim = 'idle'; emitirMovimientoDragon(d, true);  }, esGrand ? 750 : 600);
    emitirMovimientoDragon(d, true);
    const objetivoId = objetivo.id;
    const delayImpacto = esGrand ? CONFIG_DRAGON.GRANDFIREBALL_DELAY_MS : CONFIG_DRAGON.FIREBALL_DELAY_MS;
    setTimeout(() => {
        if (!d.isAlive || dragones.get(d.id) !== d) return;
        const objetivoActual = enemigosParaDragon(d).find(e => e.id === objetivoId);
        if (!objetivoActual || objetivoActual.isAlive === false) return;
        const posActual = posicionEnemigoDragon(objetivoActual);
        const yRef = extra.sueloY != null ? extra.sueloY : d.y; // en vuelo la distancia se mide proyectada al suelo
        if (!posActual || getDist(d.x, yRef, posActual.x, posActual.y) > CONFIG_DRAGON.RANGO_FUEGO + 140) {
            _ctx.io.emit('dragonFireballMiss', { id: d.id, targetId: objetivoId, x: Math.round(posActual ? posActual.x : d.x), y: Math.round(posActual ? posActual.y : d.y), mapa: d.mapa, elemento: elementoDragon(d) });
            return;
        }
        if (esGrand) {
            // GRAN FIREBALL: explota en área — daño x2 a todos los enemigos en el radio
            _ctx.io.emit('dragonFireballHit', { id: d.id, targetId: objetivoId, x: Math.round(posActual.x), y: Math.round(posActual.y), mapa: d.mapa, grand: true, radio: CONFIG_DRAGON.GRANDFIREBALL_RADIO, elemento: elementoDragon(d) });
            for (const e of enemigosParaDragon(d)) {
                if (!esEnemigoDragonValido(e)) continue;
                const p = posicionEnemigoDragon(e);
                if (!p) continue;
                if (dist(posActual.x, posActual.y, p.x, p.y) <= CONFIG_DRAGON.GRANDFIREBALL_RADIO) {
                    const danoGrand = aplicarDanioDragonAEnemigo(d, e, elemDanioDragon(d), true, 2);
                    aplicarEstadoDragonHabilidad(d, e, danoGrand, d.x, d.y);
                }
            }
        } else {
            const danoBola = aplicarDanioDragonAEnemigo(d, objetivoActual, elemDanioDragon(d), true);
            aplicarEstadoDragonHabilidad(d, objetivoActual, danoBola, d.x, d.y);
            _ctx.io.emit('dragonFireballHit', { id: d.id, targetId: objetivoId, x: Math.round(posActual.x), y: Math.round(posActual.y), mapa: d.mapa, elemento: elementoDragon(d) });
        }
        // FLAMA en impacto (25% chance, solo dragón de fuego): explosion area + 50% quemar
        if (elementoDragon(d) === 'fuego' && Math.random() < 0.25) {
            console.log('[DRAGON] ' + d.nombre + ' FLAMA en impacto del fireball');
            const _radioFlama = CONFIG_DRAGON.RADIO_FUEGO;
            _ctx.io.emit('demonlordHechizoExplosion', { x: Math.round(posActual.x), y: Math.round(posActual.y), radio: _radioFlama, dano: 0, hipnotizado: false, esDragon: true });
            for (const _e of enemigosParaDragon(d)) {
                if (!esEnemigoDragonValido(_e)) continue;
                const _p = posicionEnemigoDragon(_e);
                if (!_p) continue;
                if (dist(posActual.x, posActual.y, _p.x, _p.y) <= _radioFlama) {
                    aplicarDanioDragonAEnemigo(d, _e, elemDanioDragon(d), true);
                    if (Math.random() < 0.5 && _ctx.aplicarQuemadura) {
                        _ctx.aplicarQuemadura(_e.id, 500, 5, d.ownerId);
                    }
                }
            }
        }
    }, delayImpacto);
}

// ── Lanza de Llamas: lluvia de proyectiles de fuego que explotan en área ═══
function lanzarLlamasDragon(d, objetivo) {
    if (!d.isAlive || !objetivo || objetivo.isAlive === false) return false;
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return false;
    d.dir = dirEspanol(pos.x - d.x, pos.y - d.y);
    d.casteandoFireball = true; d.anim = 'fire';
    d.lanzaCooldown = CONFIG_DRAGON.LANZA_COOLDOWN;
    emitirMovimientoDragon(d, true);
    const enCielo = !!(d.volando && (d.volando.altura || 0) > 0.4);
    // Punto de impacto de CADA dardo — el cliente los usa tal cual para que
    // el visual caiga justo donde el server aplica el daño
    const n = CONFIG_DRAGON.LANZA_PROYECTILES;
    const puntos = [];
    for (let i = 0; i < n; i++) {
        puntos.push({
            x: Math.round(pos.x + (Math.random() - 0.5) * 55),
            y: Math.round(pos.y - 15 + (Math.random() - 0.5) * 35 - (enCielo ? Math.random() * 60 : 0))
        });
    }
    _ctx.io.emit('dragonLanza', {
        id: d.id, ownerId: d.ownerId,
        x: Math.round(d.x), y: Math.round(d.y),
        targetX: Math.round(pos.x), targetY: Math.round(pos.y),
        dir: d.dir, mapa: d.mapa,
        proyectiles: n, puntos: puntos,
        desdeCielo: enCielo, altura: d.volando ? d.volando.altura : 0,
        escala: escalaDragonPorNivel(d.nivel),
        elemento: elementoDragon(d)
    });
    setTimeout(() => { d.casteandoFireball = false; if (d.isAlive) { if (!d.volando) d.anim = 'idle'; emitirMovimientoDragon(d, true); } }, CONFIG_DRAGON.LANZA_DURACION_MS);
    // Daño POR PROYECTIL: cada dardo impacta en su punto y hiere a quien esté justo ahí.
    // El escalonado replica el del cliente (~4.2s) + vuelo estimado del dardo.
    const staggerMs = 4200 / n;
    for (let i = 0; i < n; i++) {
        const pt = puntos[i];
        setTimeout(() => {
            if (!d.isAlive || dragones.get(d.id) !== d) return;
            // Flash visual del impacto del dardo (el cliente ya dibuja su estallido;
            // esto es para que TODOS los jugadores vean el golpe en el punto exacto)
            _ctx.io.emit('dragonLanzaDardoHit', { x: pt.x, y: pt.y, mapa: d.mapa, elemento: elementoDragon(d) });
            for (const e of enemigosParaDragon(d)) {
                if (!esEnemigoDragonValido(e)) continue;
                const p = posicionEnemigoDragon(e);
                if (!p) continue;
                if (dist(pt.x, pt.y, p.x, p.y) <= CONFIG_DRAGON.LANZA_DARDO_RADIO) {
                    const danoDardo = aplicarDanioDragonAEnemigo(d, e, elemDanioDragon(d), true, CONFIG_DRAGON.LANZA_DARDO_MULT);
                    // Efecto elemental del dardo: fuego=quemar, agua=congelar, tierra=empujar
                    if (elementoDragon(d) === 'tierra') {
                        empujarPorImpactoRoca(d, e, pt);
                    } else {
                        aplicarEstadoDragonHabilidad(d, e, danoDardo, pt.x, pt.y);
                    }
                }
            }
        }, i * staggerMs + CONFIG_DRAGON.LANZA_VUELO_MS);
    }
    // Estallido grande final sobre la zona (solo visual — el daño ya es por dardo)
    setTimeout(() => {
        if (!d.isAlive || dragones.get(d.id) !== d) return;
        _ctx.io.emit('dragonLanzaImpact', { x: Math.round(pos.x), y: Math.round(pos.y - 15), radio: CONFIG_DRAGON.LANZA_RADIO, mapa: d.mapa, elemento: elementoDragon(d) });
    }, CONFIG_DRAGON.LANZA_DELAY_MS);
    return true;
}

// ── Roca de la lluvia de tierra: empuja al enemigo lejos del punto de impacto ──
function empujarPorImpactoRoca(d, e, pt) {
    if (!e || e.isAlive === false) return;
    // El demonlord es demasiado pesado: solo cede ante un dragón grande de nivel alto
    if (e.id === 'demonlord' && ((d.nivel || 1) < CONFIG_DRAGON.KNOCKBACK_MIN_NIVEL || escalaDragonPorNivel(d.nivel) < CONFIG_DRAGON.KNOCKBACK_MIN_ESCALA)) return;
    const p = posicionEnemigoDragon(e);
    if (!p) return;
    const dx = p.x - pt.x, dy = p.y - pt.y;
    const dd = Math.hypot(dx, dy) || 1;
    const push = CONFIG_DRAGON.LANZA_EMPUJE;
    const nx = Math.min(Math.max(p.x + (dx / dd) * push, 45), 2955);
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    const ny = Math.min(Math.max(p.y + (dy / dd) * push, 45), maxY);
    if (getEsqueletos().includes(e)) {
        e.empuje = { tx: nx, ty: ny, hasta: Date.now() + 1200 };
    } else {
        e.x = nx; e.y = ny;
    }
    _ctx.io.emit('dragonEmpuje', { id: d.id, x: Math.round(nx), y: Math.round(ny), dirX: dx / dd, dirY: dy / dd, mapa: d.mapa, targetId: e.id });
}

// Devuelve true si consumió la acción (cooldown propio + chance baja = de vez en cuando)
function intentarLanzaDragon(d, objetivo, dd) {
    const C = CONFIG_DRAGON;
    if ((d.nivel || 1) < C.NIVEL_LANZA) return false;
    if ((d.lanzaCooldown || 0) > 0) return false;
    if (dd > C.LANZA_RANGO || dd < 50) return false;
    if (Math.random() >= C.LANZA_CHANCE) return false;
    return lanzarLlamasDragon(d, objetivo);
}

// ── Cono de Fuego: aliento de dragón en cono continuo (nivel 40) ═══
// Enemigos dentro del cono que sale del dragón hacia el punto de puntería
function enemigosEnConoFuegoDragon(d, tx, ty) {
    const C = CONFIG_DRAGON;
    const bx = d.x, by = d.y;
    const ang = Math.atan2(ty - by, tx - bx);
    const resultado = [];
    for (const e of enemigosParaDragon(d)) {
        if (!esEnemigoDragonValido(e)) continue;
        const p = posicionEnemigoDragon(e);
        if (!p) continue;
        const dx = p.x - bx, dy = p.y - by;
        const dd = Math.hypot(dx, dy);
        if (dd > C.CONO_LARGO || dd < 20) continue;
        let dif = Math.atan2(dy, dx) - ang;
        while (dif > Math.PI) dif -= 2 * Math.PI;
        while (dif < -Math.PI) dif += 2 * Math.PI;
        if (Math.abs(dif) <= 0.52) resultado.push(e); // cono ~±30° (más ancho para asegurar hits)
    }
    return resultado;
}

// Punto de puntería del cono SNAP a cardinal: el fuego solo sale en
// arriba / abajo / izquierda / derecha — nunca en diagonal.
function puntoAimConoCardinal(d, tx, ty) {
    const cardinal = { 'Derecha': [1, 0], 'Izquierda': [-1, 0], 'Arriba': [0, -1], 'Abajo': [0, 1] }[d.dir] || [0, 1];
    const dd = Math.max(120, Math.hypot(tx - d.x, ty - d.y));
    return { x: d.x + cardinal[0] * dd, y: d.y + cardinal[1] * dd };
}

function lanzarConoFuegoDragon(d, objetivo) {
    if (elementoDragon(d) !== 'fuego') return false; // cono exclusivo del dragón de fuego
    if (!d.isAlive || !objetivo || objetivo.isAlive === false) return false;
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return false;
    const C = CONFIG_DRAGON;
    d.dir = dirEspanol(pos.x - d.x, pos.y - d.y);
    const aim0 = puntoAimConoCardinal(d, pos.x, pos.y);
    d.casteandoFireball = true; d.anim = 'fire';
    d.conoCooldown = C.CONO_COOLDOWN;
    const enCielo = !!(d.volando && (d.volando.altura || 0) > 0.4);
    emitirMovimientoDragon(d, true);
    // El cono sube su posición Y solo cuando el dragón mira a la derecha o izquierda
    const offsetConoY = (d.dir === 'Derecha' || d.dir === 'Izquierda') ? -20 : 0;
    _ctx.io.emit('dragonConoFuego', {
        id: d.id, ownerId: d.ownerId,
        x: Math.round(d.x), y: Math.round(d.y + offsetConoY),
        targetX: Math.round(aim0.x), targetY: Math.round(aim0.y + offsetConoY),
        dir: d.dir, mapa: d.mapa, desdeCielo: enCielo,
        altura: d.volando ? d.volando.altura : 0,
        escala: escalaDragonPorNivel(d.nivel),
        duracion: C.CONO_DURACION,
        elemento: elementoDragon(d)
    });
    // Daño por ticks durante todo el aliento (re-apunta al objetivo si se mueve)
    const objetivoId = objetivo.id;
    const totalTicks = Math.floor(C.CONO_DURACION / 250);
    for (let i = 1; i <= totalTicks; i++) {
        setTimeout(() => {
            if (!d.isAlive || dragones.get(d.id) !== d) return;
            const obj = enemigosParaDragon(d).find(e => e.id === objetivoId);
            const pBase = (obj && esEnemigoDragonValido(obj)) ? posicionEnemigoDragon(obj) : pos;
            if (!pBase) return;
            // Dirección CONGELADA durante todo el aliento: el cono no gira ni cambia de lado.
            // El punto de puntería se recalcula sobre la MISMA radial cardinal (solo varía el largo).
            const pAim = puntoAimConoCardinal(d, pBase.x, pBase.y);
            // Re-apuntar el chorro visual al punto cardinal actual del cono con el offset de Y
            _ctx.io.emit('dragonConoAim', { id: d.id, x: Math.round(pAim.x), y: Math.round(pAim.y + offsetConoY), mapa: d.mapa });
            for (const e of enemigosEnConoFuegoDragon(d, pAim.x, pAim.y)) {
                const danoTick = aplicarDanioDragonAEnemigo(d, e, elemDanioDragon(d), true, C.CONO_DANO_MULT);
                aplicarEstadoDragonHabilidad(d, e, danoTick, d.x, d.y);
            }
        }, i * 250);
    }
    setTimeout(() => { d.casteandoFireball = false; if (d.isAlive) { if (!d.volando) d.anim = 'idle'; emitirMovimientoDragon(d, true); } }, C.CONO_DURACION);
    return true;
}

function intentarConoFuegoDragon(d, objetivo, dd) {
    const C = CONFIG_DRAGON;
    // El cono de fuego es exclusivo del dragón de fuego (por ahora)
    if (elementoDragon(d) !== 'fuego') return false;
    if ((d.nivel || 1) < C.NIVEL_CONO) return false;
    // El cono de fuego SOLO se usa en el suelo — nunca desde el cielo/parábola/dash
    if (d.volando || d.enParabola || d.enDash || d.enLevante) return false;
    if ((d.conoCooldown || 0) > 0) return false;
    // El cono solo se usa con distancia adecuada
    if (dd > C.CONO_LARGO + 60 || dd < C.RANGO_FUEGO_MIN) return false;
    // Si está muy cerca (menos del mínimo + margen), usar parábola para posicionarse al frente
    if (dd < C.RANGO_FUEGO_MIN * 2 && (d.parabolaCooldown || 0) <= 0 && Math.random() < 0.4) {
        // Usar parábola especial que aterriza AL FRENTE del enemigo a distancia óptima
        iniciarParabolaConoDragon(d, objetivo);
        d._usarConoDespuesParabola = true;
        return false; // No usar cono ahora, esperar a la parábola
    }
    // Chance aumentada si hay enemigos enfrentados (después de un empuje)
    let chanceCono = C.CONO_CHANCE;
    if (d._enemigosEnfrentados && Date.now() < (d._timerEnfrentados || 0)) {
        chanceCono *= 3; // Triple chance cuando tiene enemigos enfrentados
    }
    if (Math.random() >= chanceCono) return false;
    return lanzarConoFuegoDragon(d, objetivo);
}

// ── Dash: attack2 puede lanzarse desde lejos volando rápido hacia el enemigo ──
function iniciarDashDragon(d, objetivo, dd) {
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return false;
    const ux = (pos.x - d.x) / (dd || 1), uy = (pos.y - d.y) / (dd || 1);
    const stop = Math.max(0, dd - CONFIG_DRAGON.RANGO_ATAQUE * 0.8);
    d.enDash = {
        inicio: Date.now(),
        duracion: Math.max(240, Math.min(650, dd / 1.1)),
        x0: d.x, y0: d.y,
        tx: d.x + ux * stop, ty: d.y + uy * stop,
        objetivoId: objetivo.id
    };
    d.isMoving = true; d.anim = 'walk';
    d.velocidadAnim = 2.0;
    d.dashCooldown = CONFIG_DRAGON.DASH_COOLDOWN;
    d.targetId = objetivo.id;
    d.attackCooldown = CONFIG_DRAGON.COOLDOWN_ATAQUE;
    _ctx.io.emit('dragonDash', { id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y), dir: d.dir, mapa: d.mapa });
    emitirMovimientoDragon(d, true);
    return true;
}

function actualizarDashDragon(d, ahora) {
    const p = d.enDash;
    const t = Math.min(1, (ahora - p.inicio) / p.duracion);
    d.x = p.x0 + (p.tx - p.x0) * t;
    d.y = p.y0 + (p.ty - p.y0) * t;
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    d.x = Math.min(Math.max(d.x, 45), 2955);
    d.y = Math.min(Math.max(d.y, 45), maxY);
    d.dir = dirEspanol(p.tx - p.x0, p.ty - p.y0);
    d.isMoving = true; d.anim = 'walk';
    d.velocidadAnim = 2.0;
    if (t >= 1) {
        const objetivoId = p.objetivoId;
        d.enDash = null;
        d.velocidadAnim = 1;
        const objetivo = enemigosParaDragon(d).find(e => e.id === objetivoId);
        if (objetivo && objetivo.isAlive !== false) {
            d.attackVariant = 1; // fuerza attack2 en el remate
            atacarDragon(d, objetivo);
        }
    }
}

// ── Freeze (dragón de agua): línea de picos de hielo en el suelo ──
// El dragón se planta (anim 'fire', como el cono/lanza) y los picos crecen
// de a uno en línea recta hacia el objetivo; cada uno golpea y congela.
function tierFreezeDragon(d) {
    return (d.nivel || 1) >= 30 ? 2 : ((d.nivel || 1) >= 15 ? 1 : 0);
}

function intentarFreezeDragon(d, objetivo, dd) {
    const C = CONFIG_DRAGON;
    if (elementoDragon(d) !== 'agua') return false;
    if ((d.nivel || 1) < C.FREEZE_NIVEL) return false;
    // Solo en el suelo: nunca desde vuelo, parábola, dash, levante, flote u otro casteo
    if (d.volando || d.enParabola || d.enDash || d.enPicado || d.enLevante || d.casteandoFireball || d._flotando || d._regreso || (d.levanteAltura || 0) > 0) return false;
    if ((d.freezeCooldown || 0) > 0) return false;
    if (dd > C.FREEZE_RANGO || dd < C.FREEZE_DIST_MIN) return false;
    if (Math.random() >= C.FREEZE_PROB) return false;
    return lanzarFreezeDragon(d, objetivo, dd);
}

function lanzarFreezeDragon(d, objetivo, dd) {
    if (!d.isAlive || !objetivo || objetivo.isAlive === false) return false;
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return false;
    const dx = pos.x - d.x, dy = pos.y - d.y;
    const largo = Math.min(dd, CONFIG_DRAGON.FREEZE_RANGO);
    const ux = dx / (dd || 1), uy = dy / (dd || 1);
    const tx = d.x + ux * largo, ty = d.y + uy * largo;
    d.dir = dirEspanol(dx, dy);
    d.casteandoFireball = true; d.anim = 'fire';
    d.isMoving = false; d.velocidadAnim = 1;
    d.freezeCooldown = CONFIG_DRAGON.FREEZE_COOLDOWN;
    d.attackCooldown = CONFIG_DRAGON.COOLDOWN_ATAQUE;
    emitirMovimientoDragon(d, true);
    const C = CONFIG_DRAGON;
    const tier = tierFreezeDragon(d);
    const segmentos = C.FREEZE_SEG;
    _ctx.io.emit('dragonFreeze', {
        id: d.id, ownerId: d.ownerId,
        x: Math.round(d.x), y: Math.round(d.y),
        tx: Math.round(tx), ty: Math.round(ty),
        dir: d.dir, mapa: d.mapa, tier, segmentos,
        elemento: elementoDragon(d), escala: escalaDragonPorNivel(d.nivel)
    });
    setTimeout(() => {
        d.casteandoFireball = false;
        if (d.isAlive && !d.volando) d.anim = 'idle';
        emitirMovimientoDragon(d, true);
    }, C.FREEZE_DURACION_MS);

    // Impactos escalonados: cada pico golpea y congela lo que tenga cerca.
    // El tier aumenta el daño (fila 2 = dragón crecido, fila 3 = nv.30+).
    const mult = C.FREEZE_DANO_MULT * (1 + tier * 0.4);
    const impactados = new Set();
    for (let i = 0; i < segmentos; i++) {
        const f = segmentos === 1 ? 1 : i / (segmentos - 1);
        const sx = d.x + ux * largo * f, sy = d.y + uy * largo * f;
        setTimeout(() => {
            if (!d.isAlive || dragones.get(d.id) !== d) return;
            _ctx.io.emit('dragonFreezeHitPoint', {
                x: Math.round(sx), y: Math.round(sy), mapa: d.mapa, tier, elemento: elementoDragon(d)
            });
            for (const e of enemigosParaDragon(d)) {
                if (!esEnemigoDragonValido(e) || impactados.has(e.id)) continue;
                const p = posicionEnemigoDragon(e);
                if (!p) continue;
                if (dist(sx, sy, p.x, p.y) <= C.FREEZE_RADIO) {
                    impactados.add(e.id);
                    aplicarDanioDragonAEnemigo(d, e, elemDanioDragon(d), true, mult);
                    if (_ctx.aplicarCongelamiento) _ctx.aplicarCongelamiento(e.id, C.LANZA_CONGELAR_MS, d.ownerId, 'dragon_hielo');
                    _ctx.io.emit('dragonFreezeHit', {
                        id: d.id, targetId: e.id, x: Math.round(p.x), y: Math.round(p.y),
                        mapa: d.mapa, tier, elemento: elementoDragon(d)
                    });
                }
            }
        }, C.FREEZE_DELAY_MS + i * C.FREEZE_STEP_MS);
    }
    // Estallido de hielo en el último pico
    setTimeout(() => {
        _ctx.io.emit('dragonFreezeFin', {
            id: d.id, ownerId: d.ownerId,
            x: Math.round(tx), y: Math.round(ty),
            mapa: d.mapa, tier, elemento: elementoDragon(d)
        });
    }, C.FREEZE_DELAY_MS + (segmentos - 1) * C.FREEZE_STEP_MS + 160);
    return true;
}

// ── Terremoto (dragón de tierra): temblor en radio, enemigos paralizados
// y levantados; en PvP también golpea/paraliza jugadores rivales del duelo.
function tierTerremotoDragon(d) {
    return (d.nivel || 1) >= 30 ? 2 : ((d.nivel || 1) >= 15 ? 1 : 0);
}

// Objetivos dentro del radio: enemigos del dragón + jugadores rivales en duelo.
function objetivosTerremoto(d, radio) {
    const lista = [];
    const xd = d.x, yd = d.y;
    for (const e of enemigosParaDragon(d)) {
        if (!esEnemigoDragonValido(e)) continue;
        const p = posicionEnemigoDragon(e);
        if (!p || dist(xd, yd, p.x, p.y) > radio) continue;
        let tipo = 'esqueleto';
        if (e.id === 'demonlord') tipo = 'demonlord';
        else if (_ctx.getInvocadores && _ctx.getInvocadores().includes(e)) tipo = 'invocador';
        else if (_ctx.getElementales && _ctx.getElementales().includes(e)) tipo = 'elemental';
        lista.push({ id: e.id, tipo, x: p.x, y: p.y });
    }
    // Jugadores rivales en duelo (PvP): mismo mapa, vivos, dentro del radio
    if (_ctx.esRivalEnDuelo && _ctx.players) {
        for (const pid in _ctx.players) {
            const pl = _ctx.players[pid];
            if (!pl || pl.isAlive === false || pid === d.ownerId) continue;
            if (_ctx.mapaDeJugador && _ctx.mapaDeJugador(pid) !== d.mapa) continue;
            if (typeof pl.x !== 'number' || dist(xd, yd, pl.x, pl.y) > radio) continue;
            if (!_ctx.esRivalEnDuelo(d.ownerId, pid)) continue;
            lista.push({ id: pid, tipo: 'player', x: pl.x, y: pl.y });
        }
    }
    return lista;
}

function intentarTerremotoDragon(d, objetivo, dd) {
    const C = CONFIG_DRAGON;
    if (elementoDragon(d) !== 'tierra') return false;
    if ((d.nivel || 1) < C.TERREMOTO_NIVEL) return false;
    // Solo en el suelo: nunca desde vuelo, parábola, dash, picado, levante u otro casteo
    if (d.volando || d.enParabola || d.enDash || d.enPicado || d.enLevante || d.casteandoFireball || d._flotando || d._regreso || (d.levanteAltura || 0) > 0) return false;
    if ((d.terremotoCooldown || 0) > 0) return false;
    if (dd > C.TERREMOTO_RADIO) return false;
    if (Math.random() >= C.TERREMOTO_PROB) return false;
    return lanzarTerremotoDragon(d);
}

function lanzarTerremotoDragon(d) {
    if (!d.isAlive) return false;
    const C = CONFIG_DRAGON;
    const tier = tierTerremotoDragon(d);
    const radio = Math.round(C.TERREMOTO_RADIO * (1 + tier * 0.25));
    const duracion = C.TERREMOTO_DURACION_MS;
    const fin = Date.now() + duracion;
    // Se planta y castea (anim 'fire' — el cliente lo mantiene en el frame de brillo)
    d.casteandoFireball = true; d.anim = 'fire';
    d.isMoving = false; d.velocidadAnim = 1;
    d.terremotoCooldown = C.TERREMOTO_COOLDOWN;
    d.attackCooldown = C.COOLDOWN_ATAQUE;
    d._terremoto = { fin, proximoTick: Date.now() + 350, radio };
    const afectados = objetivosTerremoto(d, radio);
    // Los jugadores rivales quedan paralizados durante todo el terremoto
    for (const a of afectados) {
        if (a.tipo === 'player' && _ctx.players[a.id]) _ctx.players[a.id].terremotoParalizadoHasta = fin;
    }
    _ctx.io.emit('dragonTerremoto', {
        id: d.id, ownerId: d.ownerId,
        x: Math.round(d.x), y: Math.round(d.y),
        mapa: d.mapa, radio, duracion, tier,
        elemento: elementoDragon(d), afectados
    });
    for (const a of afectados) {
        _ctx.io.emit('terremotoLevantar', { id: a.id, tipo: a.tipo, x: Math.round(a.x), y: Math.round(a.y), mapa: d.mapa });
    }
    emitirMovimientoDragon(d, true);
    setTimeout(() => {
        d._terremoto = null;
        d.casteandoFireball = false;
        if (d.isAlive && !d.volando) d.anim = 'idle';
        for (const a of afectados) {
            if (a.tipo === 'player' && _ctx.players[a.id]) _ctx.players[a.id].terremotoParalizadoHasta = 0;
        }
        _ctx.io.emit('dragonTerremotoFin', { id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y), mapa: d.mapa });
        _ctx.io.emit('terremotoBajar', { mapa: d.mapa });
        // Si el terremoto vino de un picado, el dragón vuela de regreso a su
        // posición original (no queda girado ni en el lugar del impacto)
        if (d._picadoOrigen && d.isAlive) {
            const o = d._picadoOrigen; d._picadoOrigen = null;
            d._regreso = { inicio: Date.now(), duracion: 850, x0: d.x, y0: d.y, tx: o.x, ty: o.y };
            d.anim = 'idle'; d.isMoving = true;
        }
        emitirMovimientoDragon(d, true);
    }, duracion);
    return true;
}

// Ticks del terremoto: daño + paralizado (congelamiento) a lo que siga en radio
function actualizarTerremotoDragon(d, ahora) {
    const q = d._terremoto;
    if (!q || ahora >= q.fin || ahora < q.proximoTick) return;
    q.proximoTick = ahora + CONFIG_DRAGON.TERREMOTO_TICK_MS;
    const C = CONFIG_DRAGON;
    for (const e of enemigosParaDragon(d)) {
        if (!esEnemigoDragonValido(e)) continue;
        const p = posicionEnemigoDragon(e);
        if (!p || dist(d.x, d.y, p.x, p.y) > q.radio) continue;
        aplicarDanioDragonAEnemigo(d, e, 'tierra', false, C.TERREMOTO_DANO_MULT);
        // Paralizado: el congelamiento lo inmoviliza durante el temblor
        if (_ctx.aplicarCongelamiento) _ctx.aplicarCongelamiento(e.id, C.TERREMOTO_TICK_MS + 500, d.ownerId, 'dragon_terremoto');
    }
    // Jugadores rivales en duelo dentro del radio
    if (_ctx.esRivalEnDuelo && _ctx.aplicarDanoDueloJugador && _ctx.players) {
        for (const pid in _ctx.players) {
            const pl = _ctx.players[pid];
            if (!pl || pl.isAlive === false || pid === d.ownerId) continue;
            if (_ctx.mapaDeJugador && _ctx.mapaDeJugador(pid) !== d.mapa) continue;
            if (typeof pl.x !== 'number' || dist(d.x, d.y, pl.x, pl.y) > q.radio) continue;
            if (!_ctx.esRivalEnDuelo(d.ownerId, pid)) continue;
            const dano = Math.max(1, Math.floor((d.stats.ataqueFisico || 10) * C.TERREMOTO_DANO_MULT));
            _ctx.aplicarDanoDueloJugador(d.ownerId, pid, dano, 'tierra', 'tierra');
            pl.terremotoParalizadoHasta = q.fin;
            _ctx.io.emit('terremotoJugador', { id: pid, x: Math.round(pl.x), y: Math.round(pl.y), mapa: d.mapa });
        }
    }
    // Sacudida visual extra en cada tick (polvo en el radio)
    _ctx.io.emit('terremotoTick', { x: Math.round(d.x), y: Math.round(d.y), radio: q.radio, mapa: d.mapa });
}

// ── Picado de meteoro (dragón de tierra en el aire) ──
// En la sima se lanza rápido en picado con anim attack2; al tocar el suelo
// pasa a idle un instante y dispara el terremoto (anim fire / frame de brillo).
function intentarPicadoTerremoto(d) {
    const C = CONFIG_DRAGON;
    if (elementoDragon(d) !== 'tierra') return false;
    if ((d.nivel || 1) < C.TERREMOTO_NIVEL) return false;
    if ((d.terremotoCooldown || 0) > 0) return false;
    if (!(d.volando && (d.volando.altura || 0) > 0.55)) return false;
    let mejor = null, md = Infinity;
    for (const e of enemigosParaDragon(d)) {
        if (!esEnemigoDragonValido(e)) continue;
        const p = posicionEnemigoDragon(e);
        if (!p) continue;
        const dd = dist(d.x, d.y, p.x, p.y);
        if (dd < md) { md = dd; mejor = { e, p }; }
    }
    if (!mejor || md > 750) return false;
    if (Math.random() >= C.TERREMOTO_AIRE_PROB) return false;
    d.enPicado = {
        inicio: Date.now(),
        duracion: Math.max(320, Math.min(850, md / 1.6)),
        x0: d.x, y0: d.y,
        tx: mejor.p.x, ty: mejor.p.y,
        objetivoId: mejor.e.id
    };
    d.volando = null; d.oculto = false;
    d.isMoving = true; d.anim = 'attack2'; d.velocidadAnim = 2.2;
    d.targetId = mejor.e.id;
    _ctx.io.emit('dragonPicado', {
        id: d.id, ownerId: d.ownerId,
        x: Math.round(d.x), y: Math.round(d.y),
        tx: Math.round(mejor.p.x), ty: Math.round(mejor.p.y),
        dir: d.dir, mapa: d.mapa
    });
    emitirMovimientoDragon(d, true);
    return true;
}

function actualizarPicadoDragon(d, ahora) {
    const p = d.enPicado;
    const t = Math.min(1, (ahora - p.inicio) / p.duracion);
    d.x = p.x0 + (p.tx - p.x0) * t;
    d.y = p.y0 + (p.ty - p.y0) * t;
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    d.x = Math.min(Math.max(d.x, 45), 2955);
    d.y = Math.min(Math.max(d.y, 45), maxY);
    d.dir = dirEspanol(p.tx - p.x0, p.ty - p.y0);
    d.isMoving = true; d.anim = 'attack2'; d.velocidadAnim = 2.2;
    if (t >= 1) {
        d.enPicado = null; d._flotando = null; d._regreso = null; d._picadoOrigen = null;
        d.isMoving = false; d.anim = 'idle'; d.velocidadAnim = 1;
        // Guardar el origen: al terminar el terremoto vuelve a su posición
        d._picadoOrigen = { x: p.x0, y: p.y0 };
        // Impacto del meteoro: daño fuerte al objetivo del picado
        const objetivo = enemigosParaDragon(d).find(e => e.id === p.objetivoId);
        if (objetivo && objetivo.isAlive !== false) {
            aplicarDanioDragonAEnemigo(d, objetivo, 'tierra', false, 1.6);
        }
        emitirMovimientoDragon(d, true);
        // Idle un instante y al toque el terremoto (anim fire sostenida)
        setTimeout(() => {
            if (d.isAlive && dragones.get(d.id) === d && !d.volando && !d.enPicado) {
                lanzarTerremotoDragon(d);
            }
        }, 180);
    }
}

// ── Parabola: vuelo en arco rápido para flanquear y golpear con daño doble ──
function iniciarParabolaDragon(d, objetivo) {
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return false;
    const dx = pos.x - d.x, dy = pos.y - d.y;
    const dd = Math.hypot(dx, dy) || 1;
    // Aterriza "detrás" del enemigo: del lado opuesto a donde venía el dragón
    const tx = pos.x + (dx / dd) * CONFIG_DRAGON.PARABOLA_DIST_ATRAS;
    const ty = pos.y + (dy / dd) * CONFIG_DRAGON.PARABOLA_DIST_ATRAS;
    d.enParabola = { inicio: Date.now(), duracion: CONFIG_DRAGON.PARABOLA_DURACION, x0: d.x, y0: d.y, tx, ty, objetivoId: objetivo.id };
    d.parabolaCooldown = CONFIG_DRAGON.PARABOLA_COOLDOWN;
    d.isMoving = true; d.anim = 'walk';
    d.velocidadAnim = CONFIG_DRAGON.PARABOLA_VELOCIDAD_ANIM;
    d.targetId = objetivo.id;
    _ctx.io.emit('dragonParabola', { id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y), dir: d.dir, mapa: d.mapa });
    emitirMovimientoDragon(d, true);
    return true;
}

// Parábola especial para el cono de fuego: aterriza AL FRENTE del enemigo a distancia óptima
function iniciarParabolaConoDragon(d, objetivo) {
    const pos = posicionEnemigoDragon(objetivo);
    if (!pos) return false;
    const dx = pos.x - d.x, dy = pos.y - d.y;
    const dd = Math.hypot(dx, dy) || 1;
    // Dirección desde el dragón hacia el enemigo
    const ux = dx / dd, uy = dy / dd;
    // Aterriza AL FRENTE del enemigo: a RANGO_FUEGO_MIN del enemigo, en la dirección del dragón
    const distOptima = CONFIG_DRAGON.RANGO_FUEGO_MIN + 50; // un poco más que el mínimo
    const tx = pos.x - ux * distOptima;
    const ty = pos.y - uy * distOptima;
    d.enParabola = { inicio: Date.now(), duracion: CONFIG_DRAGON.PARABOLA_DURACION, x0: d.x, y0: d.y, tx, ty, objetivoId: objetivo.id, esParaCono: true };
    d.parabolaCooldown = CONFIG_DRAGON.PARABOLA_COOLDOWN;
    d.isMoving = true; d.anim = 'walk';
    d.velocidadAnim = CONFIG_DRAGON.PARABOLA_VELOCIDAD_ANIM;
    d.targetId = objetivo.id;
    _ctx.io.emit('dragonParabola', { id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y), dir: d.dir, mapa: d.mapa });
    emitirMovimientoDragon(d, true);
    return true;
}

function actualizarParabolaDragon(d, ahora) {
    const p = d.enParabola;
    const t = Math.min(1, (ahora - p.inicio) / p.duracion);
    d.x = p.x0 + (p.tx - p.x0) * t;
    const arco = Math.sin(Math.PI * t) * CONFIG_DRAGON.PARABOLA_ARCO;
    d.y = p.y0 + (p.ty - p.y0) * t - arco;
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    d.x = Math.min(Math.max(d.x, 45), 2955);
    d.y = Math.min(Math.max(d.y, 45), maxY);
    d.dir = dirEspanol(p.tx - p.x0, p.ty - p.y0);
    d.isMoving = true; d.anim = 'walk';
    d.velocidadAnim = CONFIG_DRAGON.PARABOLA_VELOCIDAD_ANIM;
    if (t >= 1) {
        const objetivoId = p.objetivoId;
        d.enParabola = null;
        d.velocidadAnim = 1;
        // Si había planeado usar cono después de la parábola, intentarlo ahora
        if (d._usarConoDespuesParabola) {
            d._usarConoDespuesParabola = false;
            const objetivo = enemigosParaDragon(d).find(e => e.id === objetivoId);
            if (objetivo && esEnemigoDragonValido(objetivo)) {
                const posObj = posicionEnemigoDragon(objetivo);
                if (posObj) {
                    const dd = getDist(d.x, d.y, posObj.x, posObj.y);
                    // Verificar que esté en rango óptimo para el cono
                    if (dd >= CONFIG_DRAGON.RANGO_FUEGO_MIN && dd <= CONFIG_DRAGON.CONO_LARGO + 60 && (d.conoCooldown || 0) <= 0) {
                        // Asegurar que el dragón mire hacia el enemigo
                        d.dir = dirEspanol(posObj.x - d.x, posObj.y - d.y);
                        lanzarConoFuegoDragon(d, objetivo);
                        return; // No hacer el remate normal si usamos el cono
                    }
                }
            }
        }
        remateParabolaDragon(d, objetivoId);
    }
}

function remateParabolaDragon(d, objetivoId) {
    if (!d.isAlive) return;
    d.attackVariant = d.attackVariant === 1 ? 2 : 1;
    d.dir = dirEspanol(0, 1);
    _ctx.io.emit('dragonAttack', {
        id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y), dir: d.dir,
        targetId: objetivoId, variante: d.attackVariant, mapa: d.mapa, parabola: true
    });
    emitirMovimientoDragon(d, true);
    setTimeout(() => {
        if (!d.isAlive || dragones.get(d.id) !== d) return;
        const objetivo = enemigosParaDragon(d).find(e => e.id === objetivoId);
        if (!objetivo || objetivo.isAlive === false) return;
        const pos = posicionEnemigoDragon(objetivo);
        if (!pos || getDist(d.x, d.y, pos.x, pos.y) > CONFIG_DRAGON.RANGO_ATAQUE + 60) {
            _ctx.io.emit('dragonMiss', { id: d.id, targetId: objetivoId, x: Math.round(pos ? pos.x : d.x), y: Math.round(pos ? pos.y : d.y), mapa: d.mapa });
            return;
        }
        aplicarDanioDragonAEnemigo(d, objetivo, null, false, CONFIG_DRAGON.PARABOLA_DANO_MULT);
        _ctx.io.emit('dragonHit', { id: d.id, targetId: objetivoId, x: Math.round(pos.x), y: Math.round(pos.y), mapa: d.mapa, parabola: true });
    }, CONFIG_DRAGON.ATAQUE_DELAY_MS);
}

// ── Movimiento / sync ──
function emitirMovimientoDragon(d, forzar = false) {
    const ahora = Date.now();
    if (!forzar && ahora - d._ultimoEnvio < 110) return;
    d._ultimoEnvio = ahora;
    _ctx.io.emit('dragonMoved', {
        id: d.id, ownerId: d.ownerId, x: Math.round(d.x), y: Math.round(d.y),
        dir: d.dir, isMoving: !!d.isMoving, anim: d.anim || 'idle', mapa: d.mapa,
        velocidadAnim: d.velocidadAnim || 1,
        vueloAltura: d.volando ? d.volando.altura : (d.montura ? (d.montura.altura || 0) : (d._aterrizaje ? Math.max(0, 1 - (Date.now() - d._aterrizaje.t) / 600) : 0)),
        vueloOculto: !!(d.volando && d.volando.oculto),
        levanteAltura: d.levanteAltura || 0,
        montura: d.montura ? { jugadorId: d.montura.jugadorId, aire: !!d.montura.aire, altura: d.montura.altura || 0 } : null
    });
}

function moverDragonHacia(d, destinoX, destinoY, velocidad, delta) {
    const dx = destinoX - d.x, dy = destinoY - d.y;
    const dd = Math.hypot(dx, dy);
    if (dd < 2) return false;
    const paso = Math.min(dd, velocidad * delta / 1000);
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    d.x = Math.min(Math.max(d.x + dx / dd * paso, 45), 2955);
    d.y = Math.min(Math.max(d.y + dy / dd * paso, 45), maxY);
    d.dir = dirEspanol(dx, dy);
    d.isMoving = true;
    return true;
}

function posicionSeguimientoDragon(owner, posOwner) {
    // Flanquea detrás del dueño según su dirección (posOwner ya viene de posicionDeJugador → correcto en Nevada)
    const px = posOwner ? posOwner.x : owner.x;
    const py = posOwner ? posOwner.y : owner.y;
    const distancia = CONFIG_DRAGON.SEGUIMIENTO + 14;
    switch (owner.dir) {
        case 'Derecha': return { x: px - distancia, y: py + 10 };
        case 'Izquierda': return { x: px + distancia, y: py + 10 };
        case 'Arriba': return { x: px, y: py + distancia };
        default: return { x: px, y: py + distancia };
    }
}

// ── Vuelo: sube alto, "desaparece" y baja de nuevo ──
function iniciarVueloDragon(d, ahora) {
    const C = CONFIG_DRAGON;
    // La cima es una exploración: vuela LEJOS por el cielo, no solo encima del dueño
    const dirVuelo = Math.random() < 0.5 ? -1 : 1;
    const alcance = 50 + Math.random() * 100;  // escape cerca
    d.volando = {
        inicio: ahora,
        x0: d.x, y0: d.y,
        tx: Math.min(Math.max(d.x + dirVuelo * alcance, 60), 2940),
        apexY: Math.max(80, d.y - C.VUELO_ALTURA_PX),
        altura: 0, oculto: false,
        durAlto: 5000 + Math.random() * 4000,  // 5-9s de exploración en la cima
        scout: null, visto: null
    };
    d.isMoving = true;
    d.anim = 'idle';
    d.targetId = null;
    emitirMovimientoDragon(d, true);
    _ctx.io.to(d.ownerId).emit('mensaje', `${d.nombre} vuela alto...`);
}

function actualizarVueloDragon(d, ahora, delta) {
    const C = CONFIG_DRAGON;
    const v = d.volando;
    const t = ahora - v.inicio;
    let animVuelo = 'walk'; // walk por defecto; 'idle' cuando planea quieto en la cima
    // Los dragones grandes vuelan más lento y majestuosos (sutil: hasta ~+35% duración, velocidad ÷factor)
    const escalaActual = escalaDragonPorNivel(d.nivel);
    const factorTam = Math.min(1.35, 1 + Math.max(0, escalaActual - 0.30) * 0.28);
    const tSubir = C.VUELO_DUR_SUBIR * factorTam, tAlto = tSubir + (v.durAlto || C.VUELO_DUR_ALTO) * factorTam, tTotal = tAlto + C.VUELO_DUR_BAJAR * factorTam;
    // Canalizando habilidad en el cielo: se QUEDA quieto en anim fire hasta terminar
    if (d.casteandoFireball) {
        d.isMoving = false; d.anim = 'fire'; d.velocidadAnim = 0.6;
        return;
    }
    if (t <= tSubir) {
        const p = t / tSubir;
        const e = p * p * (3 - 2 * p); // smoothstep
        v.altura = e;
        d.y = v.y0 + (v.apexY - v.y0) * e;
        // Deriva suave hacia el rumbo de exploración mientras sube
        d.x += (v.tx - v.x0) * 0.0004 * delta * Math.sign(v.tx - v.x0 || 1) / factorTam;
        d.oculto = false;
        d.velocidadAnim = 1;
    } else if (t <= tAlto) {
        // ═══ CIMA / EXPLORACIÓN: vuela por el cielo con ritmo variable y pausas ═══
        v.altura = 1;
        d.oculto = false;
        d.y = v.apexY + Math.sin(t / 300) * 6; // flotación sutil
        if (d.casteandoFireball) {
            // Canalizando habilidad en el cielo: SOLO anim fire — no se mueve
            // ni lanza nada más hasta que termine el casteo
            d.isMoving = false;
        } else {
        if (!v.scout) v.scout = { proxCambio: 0, proxScan: 0, velMult: 1, pausaHasta: 0 };
        const sc = v.scout;
        if (ahora >= sc.pausaHasta) {
            d.isMoving = true;
            // Cambia de ritmo cada ~0.7-1.6s: lento, rápido, o pausa para planear
            if (ahora >= sc.proxCambio) {
                sc.proxCambio = ahora + 700 + Math.random() * 900;
                sc.velMult = 0.4 + Math.random() * 0.95;   // ×0.4 lento → ×1.35 rápido
                if (Math.random() < 0.3) sc.pausaHasta = ahora + 500 + Math.random() * 1200;
            }
            // Avanza hacia tx; al llegar elige otro rumbo lejano (recorre el cielo)
            if (Math.abs(v.tx - d.x) < 40) {
                const dirX = Math.random() < 0.5 ? -1 : 1;
                v.tx = Math.min(Math.max(v.x0 + dirX * (50 + Math.random() * 100), 60), 2940);  // anclado a x0
            }
            const pasoX = C.VELOCIDAD_BASE * sc.velMult * (delta / 1000) / factorTam;
            const restX = v.tx - d.x;
            d.x += Math.sign(restX) * Math.min(Math.abs(restX), pasoX);
            d.velocidadAnim = sc.velMult > 0.95 ? 1.5 : 0.85; // walk rápido o lento
        } else {
            d.velocidadAnim = 0.55; animVuelo = 'idle'; // planeando quieto → idle en el cielo
        }
        // ═══ Explorar: busca enemigos cerca para ir a atacarlos al bajar ═══
        if (!v.visto && ahora >= sc.proxScan) {
            sc.proxScan = ahora + 400;
            let mejor = null, md = 700;
            for (const e of enemigosParaDragon(d)) {
                const p = posicionEnemigoDragon(e);
                if (!p || !esEnemigoDragonValido(e)) continue;
                const dd = dist(d.x, v.y0, p.x, p.y); // proyecta la posición al suelo
                if (dd < md) { md = dd; mejor = e; }
            }
            if (mejor) v.visto = mejor.id;
        }
        if (v.visto && (d.nivel || 1) >= C.NIVEL_FIREBALL && d.fireballCooldown <= 0) {
            const objetivoCielo = enemigosParaDragon(d).find(e => e.id === v.visto);
            if (objetivoCielo && esEnemigoDragonValido(objetivoCielo)) {
                const posCielo = posicionEnemigoDragon(objetivoCielo);
                if (posCielo) {
                    const ddCielo = dist(d.x, v.y0, posCielo.x, posCielo.y);
                    if (ddCielo >= C.RANGO_FUEGO_MIN && ddCielo <= C.LANZA_RANGO) {
                        if (intentarConoFuegoDragon(d, objetivoCielo, ddCielo)) { /* cono de fuego desde el cielo */ }
                        else if (intentarLanzaDragon(d, objetivoCielo, ddCielo)) { /* lanza de llamas desde el cielo */ }
                        else if (elementoDragon(d) !== 'tierra' && ddCielo <= C.RANGO_FUEGO) {
                        d.fireballCooldown = (d.volando ? 2000 : CONFIG_DRAGON.COOLDOWN_FIREBALL);  // mas rapido en vuelo
                        lanzarFireballDragon(d, objetivoCielo, { desdeCielo: true, altura: v.altura, escala: d.escala, sueloY: v.y0 });
                        }
                    }
                }
            }
        }
    
        // FALLBACK: si v.visto no estaba en rango, buscar cualquier enemigo en rango
        if ((d.nivel || 1) >= C.NIVEL_FIREBALL && d.fireballCooldown <= 0 && elementoDragon(d) !== 'tierra') {
            for (const e of enemigosParaDragon(d)) {
                if (!esEnemigoDragonValido(e)) continue;
                const p = posicionEnemigoDragon(e);
                if (!p) continue;
                const dd = dist(d.x, v.y0, p.x, p.y);
                if (dd >= C.RANGO_FUEGO_MIN && dd <= C.LANZA_RANGO) {
                    if (intentarConoFuegoDragon(d, e, dd)) { v.visto = e.id; continue; }
                    if (intentarLanzaDragon(d, e, dd)) { v.visto = e.id; continue; }
                    if (dd > C.RANGO_FUEGO) continue;
                    d.fireballCooldown = d.volando ? 2000 : C.COOLDOWN_FIREBALL;
                    lanzarFireballDragon(d, e, { desdeCielo: true, altura: v.altura, escala: d.escala, sueloY: v.y0 });
                    v.visto = e.id;
                    break;
                }
            }
        }
        }} else {
        const p = Math.min(1, (t - tAlto) / C.VUELO_DUR_BAJAR);
        const e = p * p * (3 - 2 * p);
        v.altura = 1 - e;
        d.oculto = false;
        d.y = v.apexY + (v.y0 - v.apexY) * e;
        // Al bajar sigue derivando suave hacia el último rumbo
        d.x += (v.tx - d.x) * 0.0006 * delta;
        d.velocidadAnim = 1;
    }
    d.x = Math.min(Math.max(d.x, 45), 2955);
    d.y = Math.min(Math.max(d.y, 45), 2955);
    // Dirección solo si se movió de verdad (el bob de la cima no debe cambiarla)
    const fdx = d.x - (v._prevX ?? d.x), fdy = d.y - (v._prevY ?? d.y);
    if (Math.abs(fdx) > 1.5 || Math.abs(fdy) > 1.5) d.dir = dirEspanol(fdx, fdy);
    v._prevX = d.x; v._prevY = d.y;
    // Animación en el cielo (mismos comportamientos que en el suelo):
    // fireball > idle (planeando en pausa) > walk (volando, rápido o lento según velocidadAnim)
    if (d.casteandoFireball) d.anim = 'fire';
    else d.anim = animVuelo;
    d.isMoving = d.anim !== 'idle';
    if (t >= tTotal) {
        // Si avistó un enemigo en el cielo, va directo a atacarlo al aterrizar
        if (v.visto) { d.ordenAtacarId = v.visto; d.targetId = v.visto; }
        d.volando = null;
        d.isMoving = false;
        d.anim = 'idle';
        // Si venía planeando tras un levante, desciende suave en vez de cortar en seco
        if (d.levanteAltura > 0) d._flotando = { inicio: ahora, duracion: 800, fase: 'bajar' };
        else d.levanteAltura = 0;
        d.proximoVuelo = ahora + C.VUELO_COOLDOWN_MIN + Math.random() * C.VUELO_COOLDOWN_VAR;
        emitirMovimientoDragon(d, true);
        emitirDragon(d, 'dragonState');
    }
}

// ── Regreso tras picado+terremoto: vuela de vuelta al punto original ──
function actualizarRegresoDragon(d, ahora) {
    const r = d._regreso;
    const t = Math.min(1, (ahora - r.inicio) / r.duracion);
    const e = t * t * (3 - 2 * t);
    d.x = r.x0 + (r.tx - r.x0) * e;
    d.y = r.y0 + (r.ty - r.y0) * e;
    const maxY = d.mapa === 'nevado' ? (_ctx.CONFIG && _ctx.CONFIG.MAPAS && _ctx.CONFIG.MAPAS.NEVADO ? _ctx.CONFIG.MAPAS.NEVADO.height : 2955) - 45 : 2955;
    d.x = Math.min(Math.max(d.x, 45), 2955);
    d.y = Math.min(Math.max(d.y, 45), maxY);
    d.dir = dirEspanol(r.tx - r.x0, r.ty - r.y0);
    d.levanteAltura = 1; // viaja "en el aire" de regreso
    d.anim = 'idle'; d.isMoving = true;
    if (t >= 1) {
        d._regreso = null;
        // Ya en el aire: flote corto y la IA decide (volar o bajar)
        d._flotando = { inicio: ahora, duracion: 1400 + Math.random() * 1000, fase: 'hover' };
    }
    emitirMovimientoDragon(d, true);
}

// ── Flote tras el levante: el dragón queda en el aire y luego decide ──
function actualizarFlotandoDragon(d, ahora) {
    const f = d._flotando;
    if (!f) return;
    const t = Math.min(1, (ahora - f.inicio) / f.duracion);
    const e = t * t * (3 - 2 * t);
    if (f.fase === 'hover') {
        // Planeo quieto en el aire con las alas (idle)
        d.levanteAltura = 1;
        d.anim = 'idle'; d.isMoving = false;
        if (t < 1) { emitirMovimientoDragon(d, true); return; }
        d._flotando = null;
        // La IA decide: ~60% retoma el vuelo, ~40% aterriza donde está
        if (Math.random() < 0.6) { iniciarVueloDragon(d, ahora); return; }
        d._flotando = { inicio: ahora, duracion: 700, fase: 'bajar' };
        emitirMovimientoDragon(d, true);
        return;
    }
    // Fase 'bajar': desciende suavemente hasta el suelo
    d.levanteAltura = Math.max(0, 1 - e);
    d.anim = 'idle'; d.isMoving = false;
    if (t >= 1) {
        d._flotando = null;
        d.levanteAltura = 0;
        d.proximoVuelo = ahora + CONFIG_DRAGON.VUELO_COOLDOWN_MIN + Math.random() * CONFIG_DRAGON.VUELO_COOLDOWN_VAR;
    }
    emitirMovimientoDragon(d, true);
}

// ── IA principal ──
function actualizarDragones(delta) {
    if (!_ctx) return;
    const ahora = Date.now();
    for (const d of [...dragones.values()]) {
        if (!d.isAlive) {
            if (ahora - (d._ultimoEnvio || 0) > 1000) { d._ultimoEnvio = ahora; emitirDragon(d, 'dragonState'); }
            continue;
        }
        const owner = _ctx.players[d.ownerId];
        if (!owner) { eliminarDragon(d.id); continue; }   // dueño offline → el dragón se retira
        d.mapa = _ctx.mapaDeJugador(d.ownerId);
        if (!d._proxStats || ahora - d._proxStats > 10000) { d._proxStats = ahora; actualizarStatsDragon(d); }
        d.velocidadAnim = 1;
        if (d.attackCooldown > 0) d.attackCooldown -= delta;
        if (d.fireCooldown > 0) d.fireCooldown -= delta;
        if (d.fireballCooldown > 0) d.fireballCooldown -= delta;
        if (d.lanzaCooldown > 0) d.lanzaCooldown -= delta;
        if (d.conoCooldown > 0) d.conoCooldown -= delta;
        if (d.parabolaCooldown > 0) d.parabolaCooldown -= delta;
        if (d.dashCooldown > 0) d.dashCooldown -= delta;
        if (d.freezeCooldown > 0) d.freezeCooldown -= delta;
        if (d.terremotoCooldown > 0) d.terremotoCooldown -= delta;
        if (d.levanteCooldown > 0) d.levanteCooldown -= delta;
        if (d.fireCooldown > 0) d.fireCooldown -= delta;
        if (d.escapeCooldown > 0) d.escapeCooldown -= delta;

        // Aterrizaje tras desmontar en el aire: baja suave a la posición de suelo
        if (d._aterrizaje) {
            const k = Math.min(1, (ahora - d._aterrizaje.t) / 600);
            const e = k * k * (3 - 2 * k);
            d.y = d._aterrizaje.y0 + (d._aterrizaje.y1 - d._aterrizaje.y0) * e;
            if (k >= 1) d._aterrizaje = null;
        }

        // Montura activa: el jugador pilota — sin IA de combate, sin vuelo automático
        if (d.montura) {
            actualizarMonturaDragon(d, ahora, delta);
            emitirMovimientoDragon(d);
            continue;
        }

        // Terremoto en curso: ticks de daño/paralizado aunque esté casteando
        actualizarTerremotoDragon(d, ahora);

        // En pleno vuelo alto: solo actualizar altura/posición, sin IA de combate
        if (d.volando) {
            // Dragón de tierra en la sima: a veces se lanza en picado (meteoro)
            if (intentarPicadoTerremoto(d)) { emitirMovimientoDragon(d); continue; }
            actualizarVueloDragon(d, ahora, delta);
            emitirMovimientoDragon(d);
            continue;
        }

        // En picado de meteoro (tierra): caída rápida → idle → terremoto
        if (d.enPicado) {
            actualizarPicadoDragon(d, ahora);
            emitirMovimientoDragon(d);
            continue;
        }

        // En parabola de flanqueo: volando en arco hacia atrás del enemigo
        if (d.enParabola) {
            actualizarParabolaDragon(d, ahora);
            emitirMovimientoDragon(d);
            continue;
        }

        // En dash de attack2: vuelo recto rápido hacia el enemigo
        if (d.enDash) {
            actualizarDashDragon(d, ahora);
            emitirMovimientoDragon(d);
            continue;
        }

        // Regreso en vuelo a la posición original tras picado+terremoto
        if (d._regreso) {
            actualizarRegresoDragon(d, ahora);
            continue;
        }

        // Planeando en el aire tras soltar al enemigo del levante
        if (d._flotando) {
            actualizarFlotandoDragon(d, ahora);
            continue;
        }

        // Levantando un enemigo al cielo
        if (d.enLevante) {
            actualizarLevanteDragon(d, ahora);
            emitirMovimientoDragon(d);
            continue;
        }

        // Casteando habilidad (fireball/lanza/flama): NO se interrumpe —
        // termina la animación de fuego y recién ahí retoma su IA normal
        if (d.casteandoFireball) {
            d.isMoving = false;
            d.anim = 'fire';
            emitirMovimientoDragon(d);
            continue;
        }

        const posOwner = _ctx.posicionDeJugador(d.ownerId);
        if (!posOwner || !Number.isFinite(posOwner.x) || !Number.isFinite(posOwner.y)) {
            d.isMoving = false;
            emitirMovimientoDragon(d, true);
            continue;
        }
        let distOwner = dist(d.x, d.y, posOwner.x, posOwner.y);
        if (distOwner > CONFIG_DRAGON.TELEPORT_DIST) {
            d.x = posOwner.x; d.y = posOwner.y + 70; d.mapa = _ctx.mapaDeJugador(d.ownerId);
            distOwner = 70;
            emitirMovimientoDragon(d, true);
        }

        // RETIRADA: el dueño ordenó volver — sin combates ni vuelo, pegado al dueño.
        // Histéresis: solo retoma caminar si el dueño se aleja de verdad (>80px);
        // si ya está quieto cerca, queda en idle aunque el dueño se mueva un poco.
        if (d.enRetirada) {
            d.targetId = null;
            const debeAcercarse = distOwner > (d.isMoving ? 45 : 80);
            if (debeAcercarse) {
                d.anim = 'walk';
                d.velocidadAnim = distOwner > 340 ? 1.3 : 1;
                moverDragonHacia(d, posOwner.x, posOwner.y + 40, (d.stats.velocidad || CONFIG_DRAGON.VELOCIDAD_BASE) * 0.9, delta);
            } else {
                d.isMoving = false;
                d.anim = 'idle';
                d.dir = dirEspanol(posOwner.x - d.x, posOwner.y - d.y);
            }
            if (d.isMoving) { d._estadoEnviado = 'moving'; emitirMovimientoDragon(d); }
            else if (d._estadoEnviado !== 'idle' || ahora - d._ultimoEnvio > 1000) { d._estadoEnviado = 'idle'; emitirMovimientoDragon(d, true); }
            if (d._hpEnviada !== Math.round(d.hp) || ahora - d._ultimoEnvio > 900) { d._hpEnviada = Math.round(d.hp); emitirDragon(d, 'dragonState'); }
            continue;
        }

        // Buscar objetivo: enemigo cercano al dragón y no demasiado lejos del dueño.
        // Si el dueño ordenó atacar uno específico (click derecho sobre él), se
        // persigue aunque esté fuera del rango de detección normal.
        let objetivo = null;
        if (d.ordenAtacarId != null) {
            objetivo = enemigosParaDragon(d).find(e => String(e.id) === String(d.ordenAtacarId) && esEnemigoDragonValido(e));
            if (!objetivo) d.ordenAtacarId = null;   // el objetivo ya no existe
        }
        if (!objetivo) objetivo = enemigosParaDragon(d).find(e => e.id === d.targetId && esEnemigoDragonValido(e));
        // Represalia: si lo golpearon hace poco, se defiende del agresor
        if (!objetivo && d.ultimoAtacanteId && (ahora - (d._ultimoDanioEn || 0)) < 8000) {
            objetivo = enemigosParaDragon(d).find(e => String(e.id) === String(d.ultimoAtacanteId) && esEnemigoDragonValido(e));
        }
        const valido = cand => {
            const p = posicionEnemigoDragon(cand);
            return p && esEnemigoDragonValido(cand)
                && dist(d.x, d.y, p.x, p.y) <= CONFIG_DRAGON.RANGO_DETECCION + 140
                && dist(posOwner.x, posOwner.y, p.x, p.y) < CONFIG_DRAGON.VISION_OWNER;
        };
        if (objetivo && d.ordenAtacarId == null && !valido(objetivo)) objetivo = null;
        // Auto-combate LIMITADO: solo ve enemigos cercanos (sin entrar a la zona).
        // Si están lejos no camina hacia ellos — los espera o los bombardea a distancia.
        let esAutonomo = false;
        if (!objetivo) {
            let mejor = CONFIG_DRAGON.RANGO_AUTONOMO;
            for (const cand of enemigosParaDragon(d)) {
                const p = posicionEnemigoDragon(cand);
                if (!p || !esEnemigoDragonValido(cand)) continue;
                const dd = dist(d.x, d.y, p.x, p.y);
                if (dd < mejor && dist(posOwner.x, posOwner.y, p.x, p.y) < CONFIG_DRAGON.VISION_OWNER) { objetivo = cand; mejor = dd; esAutonomo = true; }
            }
        }
        // Represalia u orden no son "autónomos"
        if (objetivo && (d.ordenAtacarId != null || (d.ultimoAtacanteId && String(objetivo.id) === String(d.ultimoAtacanteId) && (ahora - (d._ultimoDanioEn || 0)) < 8000))) esAutonomo = false;
        d.targetId = objetivo ? objetivo.id : null;
        d.isMoving = false;

        if (!d.volando && (d.escapeCooldown || 0) <= 0 && (d.nivel || 1) >= CONFIG_DRAGON.NIVEL_FIREBALL) {
            let esqueletosCerca = 0;
            for (const e of enemigosParaDragon(d)) {
                const p = posicionEnemigoDragon(e);
                if (!p || !esEnemigoDragonValido(e)) continue;
                if (dist(d.x, d.y, p.x, p.y) < 150) esqueletosCerca++;
            }
            if (esqueletosCerca >= 5 && Math.random() < ((d.hp < (d.maxHp * 0.4)) ? 0.65 : 0.35)) {
                d.escapeCooldown = 45000;
                iniciarVueloDragon(d, ahora);
                return;
            }
        }
        if (objetivo) {
            const p = posicionEnemigoDragon(objetivo);
            const dd = dist(d.x, d.y, p.x, p.y);
            if (dd > CONFIG_DRAGON.RANGO_ATAQUE) {
                if (esAutonomo) {
                    // Auto-combate a distancia: NO camina hacia la zona del enemigo.
                    // Solo usa sus skills de rango si el objetivo está al alcance;
                    // si no, se queda quieto junto al dueño esperándolo.
                    d.anim = 'idle';
                    d.dir = dirEspanol(p.x - d.x, p.y - d.y);
                    if (intentarConoFuegoDragon(d, objetivo, dd)) { /* cono de fuego */ }
                    else if (intentarLanzaDragon(d, objetivo, dd)) { /* lanza de llamas */ }
                    else if (elementoDragon(d) !== 'tierra' && (d.nivel || 1) >= CONFIG_DRAGON.NIVEL_FIREBALL && d.fireballCooldown <= 0 && dd >= CONFIG_DRAGON.RANGO_FUEGO_MIN && dd <= CONFIG_DRAGON.RANGO_FUEGO) {
                        d.fireballCooldown = (d.volando ? 2000 : CONFIG_DRAGON.COOLDOWN_FIREBALL);  // mas rapido en vuelo
                        lanzarFireballDragon(d, objetivo);
                    } else if ((d.nivel || 1) >= CONFIG_DRAGON.NIVEL_FLAMA && d.fireCooldown <= 0 && dd <= CONFIG_DRAGON.RANGO_FUEGO) {
                        d.fireCooldown = CONFIG_DRAGON.COOLDOWN_FUEGO;
                        respirarFuegoDragon(d, objetivo);
                    }
                } else if (zonaBloqueaDragon(d, p.x, p.y)) {
                    // Zona de dificultad: el dragón se detiene en el borde y solo
                    // ataca a distancia desde ahí (no entra si el jugador no entró)
                    d.anim = 'idle';
                    d.dir = dirEspanol(p.x - d.x, p.y - d.y);
                    if (intentarConoFuegoDragon(d, objetivo, dd)) { /* cono de fuego */ }
                    else if (intentarLanzaDragon(d, objetivo, dd)) { /* lanza de llamas */ }
                    else if (elementoDragon(d) !== 'tierra' && (d.nivel || 1) >= CONFIG_DRAGON.NIVEL_FIREBALL && d.fireballCooldown <= 0 && dd >= CONFIG_DRAGON.RANGO_FUEGO_MIN && dd <= CONFIG_DRAGON.RANGO_FUEGO) {
                        d.fireballCooldown = (d.volando ? 2000 : CONFIG_DRAGON.COOLDOWN_FIREBALL);  // mas rapido en vuelo
                        lanzarFireballDragon(d, objetivo);
                    } else if ((d.nivel || 1) >= CONFIG_DRAGON.NIVEL_FLAMA && d.fireCooldown <= 0 && dd <= CONFIG_DRAGON.RANGO_FUEGO) {
                        d.fireCooldown = CONFIG_DRAGON.COOLDOWN_FUEGO;
                        respirarFuegoDragon(d, objetivo);
                    }
                } else {
                // Perseguir: el dragón de agua a veces lanza picos de hielo en línea
                if (intentarFreezeDragon(d, objetivo, dd)) continue;
                // Perseguir: el dragón de tierra a veces abre un terremoto en el suelo
                if (intentarTerremotoDragon(d, objetivo, dd)) continue;
                // Perseguir: si ya sabe attack2, a veces hace dash rápido desde lejos
                if ((d.nivel || 1) >= CONFIG_DRAGON.NIVEL_ATTACK2 && d.attackCooldown <= 0 && (d.dashCooldown || 0) <= 0 && dd <= CONFIG_DRAGON.DASH_RANGO && Math.random() < CONFIG_DRAGON.DASH_PROB) {
                    if (iniciarDashDragon(d, objetivo, dd)) continue;
                }
                // Cono de fuego / Lanza de llamas: se detiene un momento y lanza fuego sobre el objetivo
                if (intentarConoFuegoDragon(d, objetivo, dd)) {
                    d.anim = 'idle';
                    d.dir = dirEspanol(p.x - d.x, p.y - d.y);
                } else if (intentarLanzaDragon(d, objetivo, dd)) {
                    d.anim = 'idle';
                    d.dir = dirEspanol(p.x - d.x, p.y - d.y);
                } else {
                // Perseguir: camina lento; la velocidad alta es solo para el dash de attack2
                d.anim = 'walk';
                d.velocidadAnim = 1.0;
                moverDragonHacia(d, p.x, p.y, (d.stats.velocidad || CONFIG_DRAGON.VELOCIDAD_BASE) * 0.4, delta);
                }
                }
            } else {
                // En rango: a veces hace parabola de flanqueo (daño doble al aterrizar).
                // El chequeo va dentro del ataque: una tirada por golpe, no por tick.
                d.anim = 'idle';
                d.dir = dirEspanol(p.x - d.x, p.y - d.y);
                if (d.attackCooldown <= 0) {
                    d.attackCooldown = CONFIG_DRAGON.COOLDOWN_ATAQUE;
                    // Levantar enemigo al cielo (10%): si el dragón es lo bastante grande
                    if ((d.nivel || 1) >= CONFIG_DRAGON.NIVEL_LEVANTAR && (d.levanteCooldown || 0) <= 0 && Math.random() < CONFIG_DRAGON.LEVANTAR_CHANCE && puedeLevantarDragon(d, objetivo)) {
                        if (iniciarLevanteDragon(d, objetivo)) continue;
                    }
                    if (d.parabolaCooldown <= 0 && Math.random() < CONFIG_DRAGON.PARABOLA_CHANCE) {
                        if (iniciarParabolaDragon(d, objetivo)) continue;
                    }
                    atacarDragon(d, objetivo);
                }
                if (intentarConoFuegoDragon(d, objetivo, dd)) { /* cono de fuego */ }
                else if (intentarLanzaDragon(d, objetivo, dd)) { /* lanza de llamas */ }
                else if (elementoDragon(d) !== 'tierra' && (d.nivel || 1) >= CONFIG_DRAGON.NIVEL_FIREBALL && d.fireballCooldown <= 0 && dd >= CONFIG_DRAGON.RANGO_FUEGO_MIN && dd <= CONFIG_DRAGON.RANGO_FUEGO) {
                    d.fireballCooldown = (d.volando ? 2000 : CONFIG_DRAGON.COOLDOWN_FIREBALL);  // mas rapido en vuelo
                    lanzarFireballDragon(d, objetivo);
                }
                if ((d.nivel || 1) >= CONFIG_DRAGON.NIVEL_FLAMA && d.fireCooldown <= 0 && dd <= CONFIG_DRAGON.RANGO_FUEGO) {
                    d.fireCooldown = CONFIG_DRAGON.COOLDOWN_FUEGO;
                    respirarFuegoDragon(d, objetivo);
                }
            }
        } else {
            // Sin enemigos: seguir al dueño. El dragón puede despegar libremente
            // cuando está en cooldown de vuelo, sin importar su tamaño/nivel.
            const destino = posicionSeguimientoDragon(owner, posOwner);
            if (ahora >= (d.proximoVuelo || 0)) {
                iniciarVueloDragon(d, ahora);
                emitirMovimientoDragon(d);
                continue;
            }
            if (distOwner > CONFIG_DRAGON.SEGUIMIENTO + 12) {
                if (zonaBloqueaDragon(d, destino.x, destino.y)) {
                    // El dueño va hacia una zona de dificultad: el dragón espera en el borde
                    d.anim = 'idle';
                    d.dir = dirEspanol(posOwner.x - d.x, posOwner.y - d.y);
                } else {
                d.anim = 'walk';
                d.velocidadAnim = distOwner > 340 ? 1.1 : 1; // alcanza al dueño un poco más rápido si está lejos
                moverDragonHacia(d, destino.x, destino.y, (d.stats.velocidad || CONFIG_DRAGON.VELOCIDAD_BASE) * (distOwner > 340 ? 1.0 : 0.75), delta);
                }
            } else {
                // Idle tranquilo con algún paso corto de vez en cuando
                if (ahora >= (d._proximoIdle || 0)) {
                    d._proximoIdle = ahora + 9000 + Math.random() * 12000;
                    const ang = Math.random() * Math.PI * 2;
                    const radio = 20 + Math.random() * 40;
                    d._idleDestino = { x: d.x + Math.cos(ang) * radio, y: d.y + Math.sin(ang) * radio, fin: ahora + 1400 + Math.random() * 1400 };
                }
                if (d._idleDestino && ahora < d._idleDestino.fin) {
                    if (zonaBloqueaDragon(d, d._idleDestino.x, d._idleDestino.y)) { d._idleDestino = null; d.anim = 'idle'; }
                    else {
                        d.anim = 'walk';
                        if (!moverDragonHacia(d, d._idleDestino.x, d._idleDestino.y, (d.stats.velocidad || 120) * 0.45, delta)) d._idleDestino = null;
                    }
                } else {
                    d.anim = 'idle';
                    d._idleDestino = null;
                }
            }
        }

        if (d.isMoving) {
            d._estadoEnviado = 'moving';
            emitirMovimientoDragon(d);
        } else if (d._estadoEnviado !== 'idle' || ahora - d._ultimoEnvio > 1000) {
            d._estadoEnviado = 'idle';
            emitirMovimientoDragon(d, true);
        }
        if (d._hpEnviada !== Math.round(d.hp) || ahora - d._ultimoEnvio > 900) {
            d._hpEnviada = Math.round(d.hp);
            emitirDragon(d, 'dragonState');
        }
    }
}

module.exports = {
    init, actualizarDragones, dragones, CONFIG_DRAGON,
    crearDragon, eliminarDragon, eliminarDragonesDeJugador,
    encontrarDragon, alturaVueloDragon, actualizarStatsDragon, datosDragon, retirarDragon, ordenarAtaqueDragon,
    crearDragonesDebug, eliminarDragonesDebugDeJugador,
    montarDragon, desmontarDragon, ordenarMonturaDragon, jugadorVolandoEnMontura,
    daniarDragon, curarDragon, aplicarBuffDragon, sumarExpDragon, ganarExpDragon
};
