// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• PARTE 1/3 â€” SERVIDOR: CONFIG, ESTRUCTURAS, FUNCIONES BASE â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

// ðŸ”¥ Set para no golpear 2 veces al mismo jugador en un solo Hell

const fs = require('fs');
const guardiasNPC = require('./guardias_npc');

// â•â•â• MUROS DE LA CIUDAD â•â•â•
const MUROS_CIUDAD = {
    puntos: [
        { x: 141,  y: 742  }, { x: 1191, y: 740  }, { x: 1190, y: 1235 },
        { x: 1190, y: 1475 }, { x: 1187, y: 1828 }, { x: 1183, y: 1845 },
        { x: 1062, y: 1844 }, { x: 762,  y: 1844 }, { x: 562,  y: 1844 },
        { x: 142,  y: 1843 }, { x: 141,  y: 743  }
    ],
    puertas: [2, 7],
    grosor: 4
};

function distanciaPuntoSegmento(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const len2 = dx*dx + dy*dy;
    if (len2 === 0) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t*dx), py - (ay + t*dy));
}

function colisionaConMuro(x, y, radio = 0) {
    if (typeof MUROS_CIUDAD === 'undefined') return false;
    const umbral = MUROS_CIUDAD.grosor + radio;
    for (let i = 0; i < MUROS_CIUDAD.puntos.length; i++) {
        if (MUROS_CIUDAD.puertas.includes(i)) continue;
        const a = MUROS_CIUDAD.puntos[i];
        const b = MUROS_CIUDAD.puntos[(i + 1) % MUROS_CIUDAD.puntos.length];
        if (distanciaPuntoSegmento(x, y, a.x, a.y, b.x, b.y) <= umbral) return true;
    }
    return false;
}



// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• ACADEMIA DE LA LIGA â€” CONSTANTES â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
const ACADEMIA_TECH_POR_NIVEL = {
    oro: 1,
    hp: 2,
    atkFis: 3,
    atkMag: 4,
    defFis: 5,
    defMag: 6
};

const ACADEMIA_NOMBRES = {
    oro: 'Produccion de Oro',
    hp: 'HP del Heroe',
    atkFis: 'Ataque Fisico',
    atkMag: 'Ataque Magico',
    defFis: 'Defensa Fisica',
    defMag: 'Defensa Magica'
};

const ACADEMIA_BONUS = {
    oro: 60,
    hp: 20,
    atkFis: 12,
    atkMag: 12,
    defFis: 8,
    defMag: 8
};

const ACADEMIA_MAX_NIVEL_TECH = 50;
const ACADEMIA_MAX_NIVEL = 6;

function calcularCostoAcademia(nivelActual) {
    return 50000 * Math.pow(2, nivelActual - 1);
}

function calcularCostoTech(nivelActual) {
    return (nivelActual * (nivelActual - 1) * 5) + 50;
}

const CONFIG = {
    PORT: 10000,
    DEMONLORD: { MAX_HP: 5000, RESPAWN_TIME: 50000, SPEED: 6, ATTACK_COOLDOWN: 2000, ATTACK_DAMAGE: 200, VISION_RANGE: 400, EXP: 500 },
    SKELETON: { MAX_HP: 200, RESPAWN_TIME: 5000, SPEED: 6, ATTACK_COOLDOWN: 1000, ATTACK_DAMAGE: 30, VISION_RANGE: 400, EXP: 50, DEFENSE: 0 },
    ELEMENTAL: { MAX_HP: 1300, RESPAWN_TIME: 14000, SPEED: 8, ATTACK_COOLDOWN: 1100, ATTACK_DAMAGE: 70, VISION_RANGE: 650, EXP: 260, CANTIDAD: 14, STAKE_COOLDOWN: 4200, STAKE_MIN_RANGE: 130, STAKE_DAMAGE: 60, STAKE_TRAVEL_MS: 520, ORO_MIN: 40, ORO_MAX: 95 },
    PLAYER: { MAX_HP: 500, RESPAWN_TIME: 10000, BASE_STATS: {
        barbaro: { fuerza: 18, defensaFisica: 10, defensaMagica: 0, agilidad: 7, vitalidad: 12, attackSpeed: 0.7, baseDamage: 60, mana: 50, velocidad: 100 },
        caballero: { fuerza: 12, defensaFisica: 15, defensaMagica: 0, agilidad: 6, vitalidad: 14, attackSpeed: 0.9, baseDamage: 45, mana: 60, velocidad: 90 },
        warrior: { fuerza: 10, defensaFisica: 10, defensaMagica: 0, agilidad: 8, vitalidad: 10, attackSpeed: 1.0, baseDamage: 50, mana: 60, velocidad: 110 },
        mago: { fuerza: 5, defensaFisica: 0, defensaMagica: 40, agilidad: 7, vitalidad: 8, attackSpeed: 0.7, baseDamage: 35, mana: 150, velocidad: 100 },
        necromancer: { fuerza: 5, defensaFisica: 0, defensaMagica: 40, agilidad: 7, vitalidad: 10, attackSpeed: 0.7, baseDamage: 35, mana: 150, velocidad: 100 },
        clerigo: { fuerza: 8, defensaFisica: 12, defensaMagica: 30, agilidad: 6, vitalidad: 12, attackSpeed: 0.8, baseDamage: 40, mana: 120, velocidad: 95 }
    }},
    ROCAS: { CANTIDAD_INICIAL: 20, MAX_POR_JUGADOR: 50, RESPAWN_TIME: 30000 },
    MINAS: { CANTIDAD_INICIAL: 15, RESPAWN_TIME: 60000 },
    MAPAS: { PRINCIPAL: { id: 'principal', width: 3000, height: 3000, groundTexture: 'suelo' }, NEVADO: { id: 'nevado', width: 3000, height: 800, groundTexture: 'suelo_nieve' } },
    INVOCADOR: { MAX_HP: 2500, SPEED: 5, SPEED_RUN: 9, VISION_RANGE: 600, SAFE_DISTANCE: 350, MAX_DISTANCE: 500, ATTACK_COOLDOWN: 3000, ATTACK_COOLDOWN_MELEE: 1500, ATTACK_DAMAGE: 60, MELEE_RANGE: 80, MAX_SKELETONS: 15, SUMMON_BATCH: 2, SUMMON_RADIUS: 100, FURIA_COOLDOWN: 20000, FURIA_DURATION: 10000, FURIA_MIN_SKELETONS: 5, FURIA_DAMAGE_PER_SKELETON: 0.10, FURIA_SPEED_PER_SKELETON: 0.05, HIT_THRESHOLD: 3, HIT_WINDOW: 2000, TELEPORT_MIN_DIST: 400, TELEPORT_MAX_DIST: 700, ESCAPE_RUN_DURATION: 1000, EXP: 300, DROP_ORO: { min: 20, max: 50 }, DROP_POCION_HP: 3, DROP_POCION_MANA: 3, DROP_ITEM_RARO: 0.15, DROP_BASTON_SANGRE: 0.0005, CANTIDAD: 2, RESPAWN_TIME: 60000, MAPA: 'principal' },
    // â•â•â• NUEVO: CONFIG DE PILARES Y LIGAS â•â•â•
    PILARES: {
        HP_BASE: 1000,
        HP_REGEN_POR_MINUTO: 0.01,          // +1% HP por minuto
        COOLDOWN_CONQUISTA: 5 * 60 * 1000,  // 5 minutos
        VENTANA_RECUPERACION: 24 * 60 * 60 * 1000, // 24 horas
        RADIO_ALARMA: 800,                  // rango para detectar atacantes
        INTERVALO_ALARMA: 5000,             // cada 5s se repite la alarma
        ORO_EXTRA_POR_PILAR: 0.10,          // +10% oro por pilar
        PODER_EXTRA_POR_PILAR: 50,          // +50 poder por pilar
        BUFF_BASE: {
            rojo:     { tipo: 'dano',       valor: 0.05, desc: '+5% dano (fisico o magico segun clase)' },
            azul:     { tipo: 'defFisica',  valor: 0.05, desc: '+5% defensa fisica' },
            verde:    { tipo: 'vida',       valor: 0.05, desc: '+5% vida maxima' },
            amarillo: { tipo: 'oro',        valor: 50,   desc: '+50 oro cada 30s (+50 por nivel de Buff)' }
        },
        COLORES: {
            rojo:     0xff0000,
            azul:     0x0066ff,
            verde:    0x00cc00,
            amarillo: 0xffcc00
        },
        POSICIONES: [
            { id: 'pilar_rojo',     color: 'rojo',     x: 400,  y: 400  },
            { id: 'pilar_azul',     color: 'azul',     x: 2600, y: 400  },
            { id: 'pilar_verde',    color: 'verde',    x: 400,  y: 2600 },
            { id: 'pilar_amarillo', color: 'amarillo', x: 2600, y: 2600 }
        ],
        MEJORAS: {
            vida: {
                nombre: 'Vida',
                niveles: [
                    { nivel: 1, valor: 200,  costo: { hierro: 50 } },
                    { nivel: 2, valor: 500,  costo: { hierro: 100, plata: 20 } },
                    { nivel: 3, valor: 1000, costo: { hierro: 200, plata: 50, acero: 10 } },
                    { nivel: 4, valor: 2000, costo: { hierro: 400, plata: 100, acero: 30, mithril: 5 } },
                    { nivel: 5, valor: 4000, costo: { hierro: 800, plata: 200, acero: 60, mithril: 15, titanio: 5 } }
                ]
            },
            defFisica: {
                nombre: 'Defensa Fisica',
                niveles: [
                    { nivel: 1, valor: 5,  costo: { hierro: 50 } },
                    { nivel: 2, valor: 10, costo: { hierro: 100, plata: 20 } },
                    { nivel: 3, valor: 20, costo: { hierro: 200, plata: 50, acero: 10 } },
                    { nivel: 4, valor: 35, costo: { hierro: 400, plata: 100, acero: 30, mithril: 5 } },
                    { nivel: 5, valor: 50, costo: { hierro: 800, plata: 200, acero: 60, mithril: 15, titanio: 5 } }
                ]
            },
            defMagica: {
                nombre: 'Defensa Magica',
                niveles: [
                    { nivel: 1, valor: 5,  costo: { hierro: 50 } },
                    { nivel: 2, valor: 10, costo: { hierro: 100, plata: 20 } },
                    { nivel: 3, valor: 20, costo: { hierro: 200, plata: 50, acero: 10 } },
                    { nivel: 4, valor: 35, costo: { hierro: 400, plata: 100, acero: 30, mithril: 5 } },
                    { nivel: 5, valor: 50, costo: { hierro: 800, plata: 200, acero: 60, mithril: 15, titanio: 5 } }
                ]
            },
            buff: {
                nombre: 'Buff',
                niveles: [
                    { nivel: 1, valor: 0.02, costo: { hierro: 50 } },
                    { nivel: 2, valor: 0.03, costo: { hierro: 100, plata: 20 } },
                    { nivel: 3, valor: 0.05, costo: { hierro: 200, plata: 50, acero: 10 } },
                    { nivel: 4, valor: 0.07, costo: { hierro: 400, plata: 100, acero: 30, mithril: 5 } },
                    { nivel: 5, valor: 0.10, costo: { hierro: 800, plata: 200, acero: 60, mithril: 15, titanio: 5 } }
                ]
            }
        }
    },
    LIGAS: {
        COSTO_CREACION: 5000000,
        MAX_MIEMBROS: 100,
        PENALIZACION_SALIR: 48 * 60 * 60 * 1000,
        PUNTOS_POR_PILAR: 100,
        PUNTOS_POR_KILL: 10,
        PUNTOS_POR_EXP: 0.1
    },                                   // â¬…ï¸ COMA AGREGADA
    // â•â•â• NUEVO: CONFIG DEL ÃNGEL (Clerigo) â•â•â•
    ANGEL: {
        DURACION_INMUNIDAD: 1000,       // 1s de inmunidad
        COOLDOWN_INTERNO: 5000,         // 5s entre activaciones
        PROB_POR_NIVEL: 0.0025,         // 0.25% por nivel
        PROB_MAXIMA: 0.25               // tope 25% a Nv.100
    }
};                                       // â¬…ï¸ CIERRE DE CONFIG (sin coma)

// Bloquear archivos internos/sensibles antes de servir estáticos
app.use((req, res, next) => {
    let ruta;
    try { ruta = decodeURIComponent(req.path); } catch (e) { ruta = req.path; }
    const esDotfile = /(^|\/)\.[^/]+/.test(ruta);
    const esProhibido = /^\/[^/]+\.(js|json|bak|backup|log|env)(\.[^/]*)?$/i.test(ruta)
        || /^\/node_modules(\/|$)/i.test(ruta)
        || esDotfile;
    if (esProhibido) return res.status(404).send('Not found');
    next();
});
app.use(express.static(__dirname));
app.use('/ui', express.static(path.join(__dirname, 'ui')));
app.use('/skills', express.static(path.join(__dirname, 'skills')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// ðŸ›ï¸ ZONA SEGURA (server) â€” invisible
const SAFE_ZONE = { x: 851, y: 1057, radio: 220, activa: true };

function estaEnZonaSegura(x, y) {
    if (!SAFE_ZONE.activa) return false;
    const dx = x - SAFE_ZONE.x;
    const dy = y - SAFE_ZONE.y;
    return Math.sqrt(dx*dx + dy*dy) <= SAFE_ZONE.radio;
}

function teletransportarFueraDeZona(x, y) {
    const dx = x - SAFE_ZONE.x;
    const dy = y - SAFE_ZONE.y;
    const dist = Math.sqrt(dx*dx + dy*dy) || 1;
    const factor = (SAFE_ZONE.radio + 30) / dist;
    return { x: SAFE_ZONE.x + dx * factor, y: SAFE_ZONE.y + dy * factor };
}

// Área de la ciudad donde los enemigos NO aparecen (pero sí pueden entrar
// caminando, la IA respeta los muros y deja pasar por la puerta).
const CIUDAD_SPAWN_BOUNDS = { x1: 90, y1: 690, x2: 1260, y2: 1890 };
function estaEnCiudadSpawn(x, y) {
    return x > CIUDAD_SPAWN_BOUNDS.x1 && x < CIUDAD_SPAWN_BOUNDS.x2 && y > CIUDAD_SPAWN_BOUNDS.y1 && y < CIUDAD_SPAWN_BOUNDS.y2;
}
function posicionSpawnEnemigo() {
    for (let i = 0; i < 60; i++) {
        const x = Math.random() * 2800 + 100;
        const y = Math.random() * 2800 + 100;
        if (!estaEnCiudadSpawn(x, y)) return { x, y };
    }
    // Fallback: zona sureste, siempre lejos de la ciudad
    return { x: 1500 + Math.random() * 1400, y: 1950 + Math.random() * 950 };
}

let players = {};
let ultimoAtaque = new Map();
let demonlord = { id: 'demonlord', x: 2000, y: 2600, hp: CONFIG.DEMONLORD.MAX_HP, maxHp: CONFIG.DEMONLORD.MAX_HP, isAlive: true, dir: 'Abajo', attackCooldown: 0, attackers: [], isAttacking: false, currentTarget: null, aturdido: false, mapa: 'principal' };
let esqueletos = [];
let elementales = [];
let nextElementalId = 1;
let ultimoAtaqueElemental = new Map();
let arboles = [];
let rocas = [];
let minas = [];
let cofreMalditoEvento = { activo: false, enCurso: false, x: 0, y: 0, fase: 0, total: 0, restantes: 0, bossId: null, bossMaxHp: 0, iniciador: null, nombreIniciador: null, participantes: new Set(), estado: 'inactivo', programado: null, timeoutAparicion: null, timeoutGlobal: null, _ultimaLimpieza: 0 };
const CONFIG_COFRE_MALDITO = { ESPERA_INICIAL: 180000, INTERVALO: 600000, DURACION_APARICION: 90000, DURACION_EVENTO: 300000, FASES: 3, MOBS_BASE: 8, MOBS_POR_FASE: 2, BOSS_HP_BASE: 4000, BOSS_HP_POR_JUGADOR: 1500, BOSS_ATTACK_DAMAGE: 150, BOSS_RUPTURA_CHANCE: 0.4, BOSS_RUPTURA_DURACION: 3000, BOSS_RUPTURA_RECUPERACION: 4000 };
let inventariosJugadores = {};
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: Emitir stats completos a TODOS (para Plegarias y UI) â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
function emitirStatsJugador(jugadorId) {
    const j = players[jugadorId];
    if (!j) return;
    io.emit('playerStatsUpdate', {
        id: jugadorId,
        hp: j.hp, maxHp: j.maxHp,
        mana: j.mana, maxMana: j.maxMana
    });
}

// â•â•â• NUEVO: ESTRUCTURAS DE PILARES Y LIGAS â•â•â•
let pilares = [];
let ligas = {};
let invitacionesLiga = {};
let solicitudesLiga = {};
let chatLiga = {};               // { ligaId: [ { nombre, msg, timestamp } ] }
let chatTeam = {};               // { teamId: [ { nombre, msg, timestamp } ] }
let penalizacionesLiga = {};     // { socketId: timestampFinPenalizacion }
let ultimaAlarmaPilar = {};      // { pilarId: timestampUltimaAlarma }

// â•â•â• PERSISTENCIA DE INVENTARIOS â•â•â•
const INVENTARIOS_FILE = './inventarios.json';
const PILARES_FILE = './pilares.json';
const LIGAS_FILE = './ligas.json';
const ACADEMIA_FILE = './academia_persistencia.json';
let academiaPersistencia = {};

try {
    if (fs.existsSync(INVENTARIOS_FILE)) {
        inventariosJugadores = JSON.parse(fs.readFileSync(INVENTARIOS_FILE, 'utf8'));
        console.log(`âœ… Inventarios cargados desde disco (${Object.keys(inventariosJugadores).length} jugadores)`);
    } else {
        console.log('ðŸ“‚ No hay inventarios previos, arrancando de cero');
    }
} catch(e) {
    console.log('âš ï¸ Error al cargar inventarios:', e.message);
}

try {
    if (fs.existsSync(PILARES_FILE)) {
        pilares = JSON.parse(fs.readFileSync(PILARES_FILE, 'utf8'));
        console.log(`âœ… Pilares cargados desde disco (${pilares.length} pilares)`);
    } else {
        console.log('ðŸ“‚ No hay pilares previos, se generaran al inicio');
    }
} catch(e) {
    console.log('âš ï¸ Error al cargar pilares:', e.message);
}

try {
    if (fs.existsSync(LIGAS_FILE)) {
        ligas = JSON.parse(fs.readFileSync(LIGAS_FILE, 'utf8'));
        console.log(`âœ… Ligas cargadas desde disco (${Object.keys(ligas).length} ligas)`);
        // ðŸ”¥ FIX: reparar ligas viejas sin miembrosNombres
        for (let id in ligas) {
            const l = ligas[id];
            if (!Array.isArray(l.miembrosNombres)) l.miembrosNombres = [];
            // sincronizar largo con miembros (rellenar con "???")
            while (l.miembrosNombres.length < l.miembros.length) l.miembrosNombres.push('???');
            // sincronizar largo con miembros (recortar)
            l.miembrosNombres.length = l.miembros.length;
            if (!Array.isArray(l.sublideres)) l.sublideres = [];
        }
    } else {
        console.log('ðŸ“‚ No hay ligas previas, arrancando de cero');
    }
} catch(e) {
    console.log('âš ï¸ Error al cargar ligas:', e.message);
}

try {
    if (fs.existsSync(ACADEMIA_FILE)) {
        academiaPersistencia = JSON.parse(fs.readFileSync(ACADEMIA_FILE, 'utf8'));
        console.log(`âœ… Academia cargada desde disco (${Object.keys(academiaPersistencia).length} jugadores)`);
    } else {
        console.log('ðŸ“‚ No hay academia previa, arrancando de cero');
    }
} catch(e) {
    console.log('âš ï¸ Error al cargar academia:', e.message);
}

// ðŸ”¥ FIX: MIGRACIÃ“N - asegurar que todos los pilares tengan duenoNombre guardado
pilares.forEach(p => {
    if (p.duenoId && !p.duenoNombre) {
        const jugadorConectado = players[p.duenoId];
        if (jugadorConectado) p.duenoNombre = jugadorConectado.name;
    }
    if (p.duenoOriginalId && !p.duenoOriginalNombre) {
        const origConectado = players[p.duenoOriginalId];
        if (origConectado) p.duenoOriginalNombre = origConectado.name;
    }
});
console.log(`ðŸ” [MIGRACIÃ“N] Pilares con duenoNombre: ${pilares.filter(p => p.duenoNombre).length}/${pilares.length}`);

// ================= RECOMPENSAS: LOGIN DIARIO + TIEMPO CONECTADO =================
const RECOMPENSAS_FILE = './recompensas_persistencia.json';
let recompensasJugador = {};
const RECOMPENSA_LOGIN_COOLDOWN_MS = 20 * 60 * 60 * 1000;   // 20h entre recompensas de login
const RECOMPENSA_LOGIN_RACHA_MAX = 7;
const RECOMPENSA_TIEMPO_MS = 15 * 60 * 1000;                 // recompensa cada 15 min conectado
const RECOMPENSA_LOGIN_DIAS = [
    { oro: 1000, pociones: 2, cristanite: 0 },
    { oro: 1500, pociones: 2, cristanite: 0 },
    { oro: 2000, pociones: 3, cristanite: 0 },
    { oro: 2500, pociones: 3, cristanite: 0 },
    { oro: 4000, pociones: 4, cristanite: 0 },
    { oro: 6000, pociones: 5, cristanite: 5 },
    { oro: 12000, pociones: 8, cristanite: 15 }
];

try {
    if (fs.existsSync(RECOMPENSAS_FILE)) {
        recompensasJugador = JSON.parse(fs.readFileSync(RECOMPENSAS_FILE, 'utf8')) || {};
        console.log(`Recompensas cargadas desde disco (${Object.keys(recompensasJugador).length} jugadores)`);
    }
} catch(e) {
    console.log('Error al cargar recompensas:', e.message);
}

function guardarRecompensas() {
    try { fs.writeFileSync(RECOMPENSAS_FILE, JSON.stringify(recompensasJugador, null, 2)); } catch(e) { console.log('Error al guardar recompensas:', e.message); }
}

function recompensaAgregarAlInventario(socketId, item) {
    if (!inventariosJugadores[socketId]) inventariosJugadores[socketId] = { items: [], equipamiento: {}, materiales: {} };
    const inv = inventariosJugadores[socketId];
    if (!inv.items) inv.items = [];
    const existente = inv.items.find(i => i.id === item.id && i.tipo === item.tipo);
    if (existente) {
        existente.cantidad = (existente.cantidad || 0) + item.cantidad;
        return;
    }
    const ocupados = new Set(inv.items.map(i => i.slot).filter(s => typeof s === 'number' && s >= 0));
    let slotLibre = -1;
    for (let i = 0; i < 36; i++) { if (!ocupados.has(i)) { slotLibre = i; break; } }
    inv.items.push({ id: item.id, tipo: item.tipo, nombre: item.nombre, icono: item.icono, cantidad: item.cantidad, slot: slotLibre });
}

function aplicarRecompensaJugador(socketId, rec) {
    const j = players[socketId];
    if (!j) return;
    if (rec.oro > 0) recompensaAgregarAlInventario(socketId, { id: 'oro', tipo: 'moneda', nombre: 'Oro', icono: '💰', cantidad: rec.oro });
    if (rec.pociones > 0) recompensaAgregarAlInventario(socketId, { id: 'pocion_1', tipo: 'pocion', nombre: 'Pocion de Vida', icono: 'pocion_img', cantidad: rec.pociones });
    if (rec.cristanite > 0) j.cristanite = (j.cristanite || 0) + rec.cristanite;
}

function diasRachaRecompensa(racha) {
    return RECOMPENSA_LOGIN_DIAS.map((d, i) => ({
        dia: i + 1, oro: d.oro, pociones: d.pociones, cristanite: d.cristanite,
        reclamado: (i + 1) <= racha, esHoy: (i + 1) === racha
    }));
}

function estadoRecompensasJugador(nombre) {
    const r = recompensasJugador[nombre] || {};
    const racha = r.racha || 0;
    const restanteLogin = r.ultimoLogin ? Math.max(0, (r.ultimoLogin + RECOMPENSA_LOGIN_COOLDOWN_MS) - Date.now()) : 0;
    return {
        racha: racha,
        rachaMax: RECOMPENSA_LOGIN_RACHA_MAX,
        proximoLoginSeg: Math.ceil(restanteLogin / 1000),
        dias: diasRachaRecompensa(racha)
    };
}

function estadoRecompensasSocket(socketId) {
    const j = players[socketId];
    if (!j) return null;
    const s = j._recompensaSesion || { acumulado: 0, porTiempo: 0, inicio: Date.now() };
    return Object.assign(estadoRecompensasJugador(j.name), {
        proximoRewardSeg: Math.max(0, Math.ceil((RECOMPENSA_TIEMPO_MS - (s.acumulado || 0)) / 1000)),
        intervaloSeg: Math.floor(RECOMPENSA_TIEMPO_MS / 1000),
        porTiempo: s.porTiempo || 0,
        minutosJugados: Math.max(0, Math.floor((Date.now() - (s.inicio || Date.now())) / 60000))
    });
}

function otorgarRecompensaLogin(socketId) {
    const j = players[socketId];
    if (!j || !j.name) return null;
    const ahora = Date.now();
    let r = recompensasJugador[j.name];
    if (!r) r = recompensasJugador[j.name] = { racha: 0, ultimoLogin: 0, totalReclamos: 0 };
    if (r.ultimoLogin && (ahora - r.ultimoLogin) < RECOMPENSA_LOGIN_COOLDOWN_MS) return null;
    if (r.ultimoLogin && (ahora - r.ultimoLogin) > 72 * 60 * 60 * 1000) r.racha = 0;
    r.racha = (r.racha || 0) >= RECOMPENSA_LOGIN_RACHA_MAX ? 1 : (r.racha || 0) + 1;
    const dia = RECOMPENSA_LOGIN_DIAS[r.racha - 1];
    aplicarRecompensaJugador(socketId, dia);
    r.ultimoLogin = ahora;
    r.totalReclamos = (r.totalReclamos || 0) + 1;
    guardarRecompensas();
    return Object.assign(estadoRecompensasSocket(socketId), { oro: dia.oro, pociones: dia.pociones, cristanite: dia.cristanite });
}

// Recompensa por tiempo conectado (cada 15 min de sesion)
setInterval(() => {
    const ahora = Date.now();
    for (let socketId in players) {
        const j = players[socketId];
        if (!j || !j.name) continue;
        if (!j._recompensaSesion) {
            j._recompensaSesion = { inicio: ahora, ultimoTick: ahora, acumulado: 0, porTiempo: 0 };
            continue;
        }
        const s = j._recompensaSesion;
        const delta = Math.min(Math.max(0, ahora - (s.ultimoTick || ahora)), 120000);
        s.ultimoTick = ahora;
        s.acumulado = (s.acumulado || 0) + delta;
        if (s.acumulado < RECOMPENSA_TIEMPO_MS) continue;
        s.acumulado -= RECOMPENSA_TIEMPO_MS;
        s.porTiempo = (s.porTiempo || 0) + 1;
        const n = s.porTiempo;
        const rec = {
            oro: 300 + 100 * Math.min(n - 1, 5),
            pociones: (n % 3 === 0) ? 1 : 0,
            cristanite: (n % 6 === 0) ? 1 : 0,
            numero: n,
            minutosJugados: Math.floor((ahora - (s.inicio || ahora)) / 60000)
        };
        aplicarRecompensaJugador(socketId, rec);
        io.to(socketId).emit('inventarioCompleto', inventariosJugadores[socketId]);
        io.to(socketId).emit('recompensaTiempo', rec);
        const estado = estadoRecompensasSocket(socketId);
        if (estado) io.to(socketId).emit('recompensasEstado', estado);
        console.log(`[RECOMPENSAS] ${j.name} +${rec.oro} oro por recompensa de tiempo #${n}`);
    }
}, 15000);
// ================= FIN RECOMPENSAS =================

// Guardar automaticamente cada 30 segundos
setInterval(() => {
    try {
        // â•â•â• NUEVO: volcar cristanite y academia de cada jugador conectado al archivo de persistencia â•â•â•
for (let socketId in players) {
    const j = players[socketId];
    if (!j || !j.name) continue;
const _p = academiaPersistencia[j.name] || {}; academiaPersistencia[j.name] = { cristanite: Math.max(j.cristanite||0, _p.cristanite||0), academia: j.academia || _p.academia || { oro:0,hp:0,atkFis:0,atkMag:0,defFis:0,defMag:0 }, level: Math.max(j.level||1, _p.level||1), exp: j.exp||0, stats: j.stats||_p.stats||{}, magiaElegida: j.magiaElegida || _p.magiaElegida || null };
}
        (() => { const persistirInventariosPorNombre = {}; for (let _sid in inventariosJugadores) { const _inv = inventariosJugadores[_sid]; if (_inv && _inv._nombreJugador) persistirInventariosPorNombre[_inv._nombreJugador] = _inv; } fs.writeFileSync(INVENTARIOS_FILE, JSON.stringify(persistirInventariosPorNombre, null, 2)); })();
        fs.writeFileSync(PILARES_FILE, JSON.stringify(pilares, null, 2));
        fs.writeFileSync(LIGAS_FILE, JSON.stringify(ligas, null, 2));
        fs.writeFileSync(ACADEMIA_FILE, JSON.stringify(academiaPersistencia, null, 2));
        console.log(`ðŸ’¾ Guardado: ${Object.keys(inventariosJugadores).length} inv, ${pilares.length} pilares, ${Object.keys(ligas).length} ligas, ${Object.keys(academiaPersistencia).length} academias`);
    } catch(e) {
        console.log('âš ï¸ Error al guardar datos:', e.message);
    }
}, 10000);

let nextSkeletonId = 100;
let skillCooldowns = {};
let teams = {};
let playerTeam = {};
let invitacionesPendientes = {};
let estadosAlterados = {};
let estadosCongelados = {};
let jugadoresEnMapa = {};
let esqueletosEnAuraSacrificio = {};
// ═══ COFRES POR RAREZA + LLAVES ═══
const ITEMS_LLAVE = {
    llave_comun:      { id: 'llave_comun',      tipo: 'llave', nombre: 'Llave Común',      icono: 'llavecomun_img' },
    llave_poco_comun: { id: 'llave_poco_comun', tipo: 'llave', nombre: 'Llave Poco Común', icono: 'llavepococomun_img' },
    llave_raro:       { id: 'llave_raro',       tipo: 'llave', nombre: 'Llave Rara',       icono: 'llaveraro_img' },
    llave_legendario: { id: 'llave_legendario', tipo: 'llave', nombre: 'Llave Legendaria', icono: 'llavelegendario_img' }
};
const TIPOS_COFRE = {
    comun:      { nombre: 'Cofre Común',      llave: 'llave_comun',      aura: null },
    poco_comun: { nombre: 'Cofre Poco Común', llave: 'llave_poco_comun', aura: 0x44ff55 },
    raro:       { nombre: 'Cofre Raro',       llave: 'llave_raro',       aura: 0xaa44ff },
    legendario: { nombre: 'Cofre Legendario', llave: 'llave_legendario', aura: 0xffd700 }
};
function crearCofre(tipo, x, y) {
    return { tipo: tipo, x: (x !== undefined) ? x : Math.random() * 2800 + 100, y: (y !== undefined) ? y : Math.random() * 2800 + 100, abierto: false };
}
let cofres = [ crearCofre('comun'), crearCofre('poco_comun'), crearCofre('raro'), crearCofre('legendario') ];
let sacrificioActivoServer = {};
let invocadores = [];
let nextInvocadorId = 1;

// â•â•â• NUEVO: tope de especialidades â•â•â•
const TOPE_ESPECIALIDAD = 100;

// Mueve una entidad respetando muros. Devuelve true si pudo moverse.
function moverConColision(entidad, dx, dy, radio = 12) {
    let movido = false;
    const nuevoX = entidad.x + dx;
    if (!colisionaConMuro(nuevoX, entidad.y, radio)) { entidad.x = nuevoX; movido = true; }
    const nuevoY = entidad.y + dy;
    if (!colisionaConMuro(entidad.x, nuevoY, radio)) { entidad.y = nuevoY; movido = true; }
    return movido;
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
function getDistance(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
function rectanguloColisiona(r1, r2) { return !(r1.x + r1.w < r2.x || r1.x > r2.x + r2.w || r1.y + r1.h < r2.y || r1.y > r2.y + r2.h); }

function getValorEspecialidad(jugadorId, stat) {
    const j = players[jugadorId];
    if (!j || !j.stats) return 0;
    const nivel = Math.min(TOPE_ESPECIALIDAD, j.stats[stat] || 0);
    if (nivel <= 0) return 0;

    switch (stat) {
        // â•â•â• Clerigo â•â•â•
        case 'juicio':       return nivel * 0.5;
        case 'templanza':    return nivel * 1;
        case 'fe':           return nivel * 0.005;
        case 'atqLuz':       return nivel * 1;
        case 'angel':        return nivel * 0.0025;
        case 'virtuoso':     return nivel * 1;
        case 'bendito':      return nivel * 1;

        // â•â•â• Genericas â•â•â•
        case 'corte':        return nivel * 0.005;
        case 'regeneracion': return nivel * 0.0005;
        case 'destreza':     return nivel * 0.0025;
        case 'brutalidad':   return nivel * 0.005;
        case 'actoFugaz':    return nivel * 0.0025;
        case 'sacrificio':   return nivel * 1;
        case 'furia':        return nivel * 0.005;
        case 'critico':      return nivel * 0.0025;
        case 'legion':       return nivel * 0.0025;

        // â•â•â• Elementales (ATAQUE) â€” Ã—5 por nivel â•â•â•
        case 'atqFuego':     return nivel * 5;
        case 'atqAgua':      return nivel * 5;
        case 'atqViento':    return nivel * 5;
        case 'atqTierra':    return nivel * 5;
        case 'atqOscuridad': return nivel * 5;
        // â•â•â• Elementales (DEFENSA) â€” sin cambios â•â•â•
        case 'defFuego':     return nivel * 1;
        case 'defAgua':      return nivel * 1;
        case 'defViento':    return nivel * 1;
        case 'defRayo':      return nivel * 1;
        case 'defLuz':       return nivel * 1;
        case 'defOscuridad': return nivel * 1;

        default:             return nivel;
    }
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• ACADEMIA: Bonus de stats â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
function aplicarBonusAcademia(jugadorId) {
    const j = players[jugadorId];
    if (!j || !j.academia) return { hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0, oroPorHora: 0 };
    
    const ac = j.academia;
    return {
        hp: (ac.hp || 0) * ACADEMIA_BONUS.hp,
        atkFis: (ac.atkFis || 0) * ACADEMIA_BONUS.atkFis,
        atkMag: (ac.atkMag || 0) * ACADEMIA_BONUS.atkMag,
        defFis: (ac.defFis || 0) * ACADEMIA_BONUS.defFis,
        defMag: (ac.defMag || 0) * ACADEMIA_BONUS.defMag,
        oroPorHora: (ac.oro || 0) * ACADEMIA_BONUS.oro
    };
}
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// âœ… FIX HP/MANA â€” Helper central que recalcula maxHp/maxMana
//    SIEMPRE con academia + buff de pilar. Llamarlo antes de
//    cualquier clamp, curacion o emision de stats.
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
function recalcularMaxHp(jugadorId) {
    const j = players[jugadorId];
    if (!j) return;

    const bonusAc = aplicarBonusAcademia(jugadorId);
    const hpBase = (j.className === 'BARBARO' ? 800
                  : (j.className === 'MAGO' || j.className === 'NECROMANCER' ? 300 : (j.className === 'CABALLERO' ? 1000 : 500)))
                  + ((j.stats?.vitalidad || 0) * 10)
                  + (bonusAc.hp || 0);

    const buffVida = obtenerBuffPilarJugador(jugadorId, 'vida');
    j.maxHp = Math.floor(hpBase * (1 + buffVida));
    if (j.hp > j.maxHp) j.hp = j.maxHp;

    const bs = CONFIG.PLAYER.BASE_STATS[j.class] || CONFIG.PLAYER.BASE_STATS.warrior;
    let manaBase = bs.mana || 100;
    const inv = inventariosJugadores[jugadorId];
    if (inv && j.equipamiento?.arma) {
        const arma = inv.items.find(i => i.id === j.equipamiento.arma);
        if (arma && arma.manaBonus) manaBase += arma.manaBonus;
    }
    const buffMana = obtenerBuffPilarJugador(jugadorId, 'mana');
    // FIX: sumar inteligencia (igual que el cliente)
    let manaTotal = manaBase
                  + ((j.stats?.sabiduria || 0) * 10)
                  + ((j.stats?.inteligencia || 0) * 10);
    j.maxMana = Math.floor(manaTotal * (1 + buffMana));
    if (j.mana > j.maxMana) j.mana = j.maxMana;
}

function getPlayerDefenseFisica(playerId) {
    const j = players[playerId];
    if (!j) return 0;
    const inv = inventariosJugadores[playerId];
    let def = 0;
    let claseKey = (j.className || j.class || 'warrior').toLowerCase();
    if (claseKey.includes('mago')) claseKey = 'mago';
    if (claseKey.includes('necromancer')) claseKey = 'necromancer';
    const statsBase = CONFIG.PLAYER.BASE_STATS[claseKey] || CONFIG.PLAYER.BASE_STATS.warrior;
    def += (statsBase.defensaFisica || 0);
    if (inv && inv.items) {
        const cabezaId = j.equipamiento?.cabeza; if (cabezaId) { const item = inv.items.find(i => i.id === cabezaId); if (item && item.defensaFisica) def += Math.floor(item.defensaFisica); }
        const pechoId = j.equipamiento?.pecho; if (pechoId) { const item = inv.items.find(i => i.id === pechoId); if (item && item.defensaFisica) def += Math.floor(item.defensaFisica); }
        const armaduraId = j.equipamiento?.armadura; if (armaduraId) { const item = inv.items.find(i => i.id === armaduraId); if (item && item.defensaFisica) def += Math.floor(item.defensaFisica); }
        const piernasId = j.equipamiento?.piernas; if (piernasId) { const item = inv.items.find(i => i.id === piernasId); if (item && item.defensaFisica) def += Math.floor(item.defensaFisica); }
        const piesId = j.equipamiento?.pies; if (piesId) { const item = inv.items.find(i => i.id === piesId); if (item && item.defensaFisica) def += Math.floor(item.defensaFisica); }
        const escudoId = j.equipamiento?.escudo; if (escudoId) { const item = inv.items.find(i => i.id === escudoId); if (item && item.defensaFisica) def += Math.floor(item.defensaFisica); }
    }
    // â•â•â• NUEVO: BUFF DE PILARES (defensa fisica) â•â•â•
    def += obtenerBuffPilarJugador(playerId, 'defFisica');
    
    // â•â•â• NUEVO: Templanza y Virtuoso del Clerigo â•â•â•
    if (j && j.className === 'CLERIGO') {
        def += getValorEspecialidad(playerId, 'templanza');
        def += getValorEspecialidad(playerId, 'virtuoso');
    }

    // â•â•â• NUEVO: ACADEMIA (defensa fisica) â•â•â•
    const bonusAcademiaDefFis = aplicarBonusAcademia(playerId);
    def += bonusAcademiaDefFis.defFis;

    return Math.max(0, Math.floor(def));
}

// â•â•â• NUEVO: HELPERS DEL ÃNGEL â•â•â•
function estaInmunePorAngel(jugadorId) {
    const j = players[jugadorId];
    if (!j) return false;
    return j.angelInmuneHasta && Date.now() < j.angelInmuneHasta;
}

function intentarActivarAngel(jugadorId) {
    const j = players[jugadorId];
    if (!j || !j.isAlive) return false;
    if (j.className !== 'CLERIGO') return false;
    if (!j.stats || !j.stats.angel || j.stats.angel <= 0) return false;
    const ahora = Date.now();
    if (j.angelInmuneHasta && ahora < j.angelInmuneHasta) return true;
    if (j.angelUltimoUso && ahora - j.angelUltimoUso < CONFIG.ANGEL.COOLDOWN_INTERNO) return false;
    const prob = Math.min(CONFIG.ANGEL.PROB_MAXIMA, j.stats.angel * CONFIG.ANGEL.PROB_POR_NIVEL);
    if (Math.random() < prob) {
        j.angelInmuneHasta = ahora + CONFIG.ANGEL.DURACION_INMUNIDAD;
        j.angelUltimoUso = ahora;
        io.emit('angelActivado', { jugadorId: jugadorId, duracion: CONFIG.ANGEL.DURACION_INMUNIDAD, x: j.x, y: j.y });
        io.to(jugadorId).emit('mensaje', 'ðŸ˜‡ !Ãngel Guardian! Inmune por 1s');
        return true;
    }
    return false;
}

function angelBloqueaDano(jugadorId) {
    if (estaInmunePorAngel(jugadorId)) return true;
    return intentarActivarAngel(jugadorId);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: FUNCIONES DE PILARES â•â•â•

function getPlayerDefensaMagica(playerId) {
    const j = players[playerId];
    if (!j) return 0;
    const inv = inventariosJugadores[playerId];
    let def = 0;
    let claseKey = (j.className || j.class || 'warrior').toLowerCase();
    if (claseKey.includes('mago')) claseKey = 'mago';
    if (claseKey.includes('necromancer')) claseKey = 'necromancer';
    const statsBase = CONFIG.PLAYER.BASE_STATS[claseKey] || CONFIG.PLAYER.BASE_STATS.warrior;
    def += (statsBase.defensaMagica || 0);
    def += Math.floor((j.stats?.inteligencia || 0) / 2);
    if (inv && inv.items) {
        const cabezaId = j.equipamiento?.cabeza; if (cabezaId) { const item = inv.items.find(i => i.id === cabezaId); if (item && item.defensaMagica) def += Math.floor(item.defensaMagica); }
        const pechoId = j.equipamiento?.pecho; if (pechoId) { const item = inv.items.find(i => i.id === pechoId); if (item && item.defensaMagica) def += Math.floor(item.defensaMagica); }
        const armaduraId = j.equipamiento?.armadura; if (armaduraId) { const item = inv.items.find(i => i.id === armaduraId); if (item && item.defensaMagica) def += Math.floor(item.defensaMagica); }
        const piernasId = j.equipamiento?.piernas; if (piernasId) { const item = inv.items.find(i => i.id === piernasId); if (item && item.defensaMagica) def += Math.floor(item.defensaMagica); }
        const piesId = j.equipamiento?.pies; if (piesId) { const item = inv.items.find(i => i.id === piesId); if (item && item.defensaMagica) def += Math.floor(item.defensaMagica); }
        const escudoId = j.equipamiento?.escudo; if (escudoId) { const item = inv.items.find(i => i.id === escudoId); if (item && item.defensaMagica) def += Math.floor(item.defensaMagica); }
    }
    // â•â•â• NUEVO: BUFF DE PILARES (defensa magica) â•â•â•
    def += obtenerBuffPilarJugador(playerId, 'defMagica');
    
    // â•â•â• NUEVO: Templanza y Virtuoso del Clerigo â•â•â•
    if (j && j.className === 'CLERIGO') {
        def += getValorEspecialidad(playerId, 'templanza');
        def += getValorEspecialidad(playerId, 'virtuoso');
    }
    
    // â•â•â• NUEVO: ACADEMIA (defensa magica) â•â•â•
    const bonusAcademiaDefMag = aplicarBonusAcademia(playerId);
    def += bonusAcademiaDefMag.defMag;
    
    return Math.max(0, Math.floor(def));
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: FUNCIONES DE PILARES â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function generarPilares() {
    // Solo genera si no hay pilares cargados de disco
    if (pilares.length > 0) return;
    pilares = CONFIG.PILARES.POSICIONES.map(p => ({
        id: p.id,
        color: p.color,
        x: p.x,
        y: p.y,
        hp: CONFIG.PILARES.HP_BASE,
        maxHp: CONFIG.PILARES.HP_BASE,
        nivelVida: 0,
        nivelDefFisica: 0,
        nivelDefMagica: 0,
        nivelBuff: 0,
        duenoId: null,
        duenoLigaId: null,
        duenoOriginalId: null,
        conquistadoEn: null,
        ventanaRecuperacion: null,
        recursosInvertidos: {},
        ultimoAtaque: 0
    }));
    console.log(`âœ… ${pilares.length} pilares generados`);
}

function getPilar(pilarId) {
    return pilares.find(p => p.id === pilarId);
}

function getDuenoPilar(pilar) {
    if (!pilar) return null;
    return players[pilar.duenoId] || null;
}

function esAliadoDelDueno(pilar, jugadorId) {
    if (!pilar || !pilar.duenoId) return false;
    if (pilar.duenoId === jugadorId) return true;
    // Team
    const teamDueno = playerTeam[pilar.duenoId];
    const teamJugador = playerTeam[jugadorId];
    if (teamDueno && teamJugador && teamDueno === teamJugador) return true;
    // Liga
    const ligaDueno = pilar.duenoLigaId;
    if (ligaDueno && ligas[ligaDueno]) { const _liga = ligas[ligaDueno]; if (_liga.miembros.includes(jugadorId)) return true; const _j = players[jugadorId]; if (_j && Array.isArray(_liga.miembrosNombres) && _liga.miembrosNombres.includes(_j.name)) return true; }
    return false;
}

function getLigaDeJugador(jugadorId) {
    for (let ligaId in ligas) {
        if (ligas[ligaId].miembros.includes(jugadorId)) return ligas[ligaId];
    }
    return null;
}

function esLiderOSublider(socketId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) return false;
    if (liga.lider === socketId) return true;
    if (liga.sublideres && liga.sublideres.includes(socketId)) return true;
    return false;
}

function esSublider(socketId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) return false;
    return liga.sublideres && liga.sublideres.includes(socketId);
}

function getPilaresDeJugador(jugadorId) {
    // Pilares donde el jugador es dueno O aliado (team/liga)
    return pilares.filter(p => {
        if (!p.duenoId) return false;
        if (p.duenoId === jugadorId) return true;
        const teamDueno = playerTeam[p.duenoId];
        const teamJugador = playerTeam[jugadorId];
        if (teamDueno && teamJugador && teamDueno === teamJugador) return true;
        if (p.duenoLigaId && ligas[p.duenoLigaId] && ligas[p.duenoLigaId].miembros.includes(jugadorId)) return true;
        return false;
    });
}

function obtenerBuffPilarJugador(jugadorId, tipo) {
    // tipo: 'dano', 'defFisica', 'defMagica', 'vida', 'mana'
    const pilaresJugador = getPilaresDeJugador(jugadorId);
    if (pilaresJugador.length === 0) return 0;
    let total = 0;
    pilaresJugador.forEach(p => {
        const buffBase = CONFIG.PILARES.BUFF_BASE[p.color];
        if (!buffBase) return;
        const nivelBuff = p.nivelBuff || 0;
        // Calcular valor del buff segun nivel
        let valorBuff = buffBase.valor;
        for (let i = 0; i < nivelBuff; i++) {
            valorBuff += CONFIG.PILARES.MEJORAS.buff.niveles[i].valor;
        }
        if (tipo === 'dano' && buffBase.tipo === 'dano') {
            const j = players[jugadorId];
            const claseKey = (j?.className || j?.class || '').toUpperCase();
            const esMagico = claseKey === 'MAGO' || claseKey === 'NECROMANCER';
            total += valorBuff;
        } else if (tipo === 'defFisica' && buffBase.tipo === 'defFisica') {
            total += valorBuff;
        } else if (tipo === 'defMagica' && buffBase.tipo === 'defFisica') {
            // El azul tambien da def magica (mitad)
            total += valorBuff * 0.5;
        } else if (tipo === 'vida' && buffBase.tipo === 'vida') {
            total += valorBuff;
        }
    });
    return total;
}

function aplicarOroExtra(jugadorId, oroBase) {
    const pilaresJugador = getPilaresDeJugador(jugadorId);
    const bonus = pilaresJugador.length * CONFIG.PILARES.ORO_EXTRA_POR_PILAR;
    return Math.floor(oroBase * (1 + bonus));
}

function aplicarPoderExtra(jugadorId) {
    const pilaresJugador = getPilaresDeJugador(jugadorId);
    return pilaresJugador.length * CONFIG.PILARES.PODER_EXTRA_POR_PILAR;
}

function atacarPilar(socketId, pilarId, dano) {
    const pilar = getPilar(pilarId);
    const j = players[socketId];
    if (!pilar || !j || !j.isAlive) return;
    // No podes atacar tu propio pilar
    if (esAliadoDelDueno(pilar, socketId)) return;
    // Cooldown de conquista
    if (pilar.conquistadoEn && Date.now() - pilar.conquistadoEn < CONFIG.PILARES.COOLDOWN_CONQUISTA) return;
    
    // â•â•â• NUEVO: aplicar defensa del pilar â•â•â•
    const defFisica = (pilar.nivelDefFisica || 0) * 5;
    const danoReal = Math.max(1, Math.floor(dano - defFisica));
    
    pilar.hp = Math.max(0, pilar.hp - danoReal);
    pilar.ultimoAtaque = Date.now();
    
    // Alarma al dueno y aliados
    enviarAlertaPilar(pilar, socketId, danoReal);
    
    // Notificar a todos del dano
    io.emit('pilarDañado', {
        pilarId: pilar.id,
        hp: pilar.hp,
        maxHp: pilar.maxHp,
        atacante: j.name,
        daño: danoReal
    });
    
    // Si el pilar llego a 0, se conquista
    if (pilar.hp <= 0) {
        conquistarPilar(socketId, pilar);
    }
}
function conquistarPilar(socketId, pilar) {
    const j = players[socketId];
    if (!j) return;
    
    const duenoAnterior = pilar.duenoId;
    const ligaAnterior = pilar.duenoLigaId;
    
    // Si el dueno anterior es el mismo que conquista, no hacer nada
    if (duenoAnterior === socketId) return;
    
if (!pilar.duenoOriginalId && duenoAnterior) {
    pilar.duenoOriginalId = duenoAnterior;
    pilar.duenoOriginalNombre = players[duenoAnterior]?.name || null;   // â¬…ï¸ ?Esta?
    pilar.ventanaRecuperacion = Date.now() + CONFIG.PILARES.VENTANA_RECUPERACION;
}
    
    // Si el dueno anterior esta en la ventana de recuperacion y reconquista
if (pilar.duenoOriginalId === socketId) {
    // Recupero su pilar: hereda las mejoras del nuevo dueno
    pilar.duenoOriginalId = null;
    pilar.duenoOriginalNombre = null;   // â¬…ï¸ NUEVO: limpiar nombre original
    pilar.ventanaRecuperacion = null;
        // Las mejoras se mantienen (se acumulan)
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ† ${j.name} recupero su pilar ${pilar.color.toUpperCase()} y heredo las mejoras` });
    } else {
        // Nuevo dueno
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `âš”ï¸ ${j.name} conquisto el pilar ${pilar.color.toUpperCase()}!` });
    }
    
    // Actualizar dueno
pilar.duenoId = socketId;
pilar.duenoNombre = j.name;   // â¬…ï¸ NUEVO: guardar nombre para persistencia
pilar.duenoLigaId = getLigaDeJugador(socketId)?.id || null;
    pilar.hp = Math.max(1, Math.floor(pilar.maxHp * 0.1)); // Empieza con 10% HP
    pilar.conquistadoEn = Date.now();
    pilar.ultimoAtaque = 0;
    
    // Sumar puntos a la liga
    if (pilar.duenoLigaId && ligas[pilar.duenoLigaId]) {
        ligas[pilar.duenoLigaId].puntos += CONFIG.LIGAS.PUNTOS_POR_PILAR;
    }
    // â•â•â• NUEVO: MISIONES DE LIGA â•â•â•
    const ligaConq = getLigaDeJugador(socketId); if (ligaConq) aportarProgresoMision(ligaConq, 'conquistar_pilar', 1);
    
    // Notificar a todos
    io.emit('pilarConquistado', {
        pilarId: pilar.id,
        color: pilar.color,
        x: pilar.x,
        y: pilar.y,
        nuevoDueno: j.name,
        nuevoDuenoId: socketId,
        ligaId: pilar.duenoLigaId,
        hp: pilar.hp,
        maxHp: pilar.maxHp
    });
}

function enviarAlertaPilar(pilar, atacanteId, dano) {
    const ahora = Date.now();
    const ultima = ultimaAlarmaPilar[pilar.id] || 0;
    if (ahora - ultima < CONFIG.PILARES.INTERVALO_ALARMA) return;
    ultimaAlarmaPilar[pilar.id] = ahora;
    
    const atacante = players[atacanteId];
    const dueno = players[pilar.duenoId];
    if (!dueno) return;
    
    const mensaje = {
        type: 'alarma',
        name: 'Sistema',
        msg: `âš ï¸ !Tu Pilar ${pilar.color.toUpperCase()} esta siendo atacado por ${atacante?.name || '???'}!`,
        pilarId: pilar.id,
        pilarColor: pilar.color,
        pilarX: pilar.x,
        pilarY: pilar.y,
        atacante: atacante?.name || '???',
        hp: pilar.hp,
        maxHp: pilar.maxHp,
        timestamp: ahora
    };
    
    // Al dueno siempre
    io.to(pilar.duenoId).emit('chatMessage', mensaje);
    io.to(pilar.duenoId).emit('pilarAtacado', mensaje);
    
    // Al team del dueno
    const teamId = playerTeam[pilar.duenoId];
    if (teamId && teams[teamId]) {
        teams[teamId].miembros.forEach(m => {
            if (m !== pilar.duenoId) {
                io.to(m).emit('chatMessage', { ...mensaje, chatCanal: 'team' });
                io.to(m).emit('pilarAtacado', { ...mensaje, chatCanal: 'team' });
            }
        });
    }
    
    // A la liga del dueno
    if (pilar.duenoLigaId && ligas[pilar.duenoLigaId]) {
        ligas[pilar.duenoLigaId].miembros.forEach(m => {
            if (m !== pilar.duenoId) {
                io.to(m).emit('chatMessage', { ...mensaje, chatCanal: 'liga' });
                io.to(m).emit('pilarAtacado', { ...mensaje, chatCanal: 'liga' });
            }
        });
    }
}

function mejorarPilar(socketId, pilarId, stat) {
    const pilar = getPilar(pilarId);
    const j = players[socketId];
    if (!pilar || !j) return;
    // Solo el dueno o aliados pueden mejorar
    if (!esAliadoDelDueno(pilar, socketId)) {
        io.to(socketId).emit('mensaje', 'âŒ No sos dueno ni aliado de este pilar');
        return;
    }
    const mejora = CONFIG.PILARES.MEJORAS[stat];
    if (!mejora) {
        io.to(socketId).emit('mensaje', 'âŒ Stat invalido');
        return;
    }
    const nivelActual = pilar['nivel' + stat.charAt(0).toUpperCase() + stat.slice(1)] || 0;
    if (nivelActual >= mejora.niveles.length) {
        io.to(socketId).emit('mensaje', `âŒ ${mejora.nombre} ya esta al maximo`);
        return;
    }
    const siguienteNivel = mejora.niveles[nivelActual];
    
    // â•â•â• Verificar recursos en inv.materiales â•â•â•
    const inv = inventariosJugadores[socketId];
    if (!inv || !inv.materiales) {
        io.to(socketId).emit('mensaje', 'âŒ No tenes materiales');
        return;
    }
    
    console.log(`ðŸ”¨ [mejorarPilar] ${pilarId} - ${stat} | Materiales:`, JSON.stringify(inv.materiales));
    
    for (let recurso in siguienteNivel.costo) {
        const cantidad = inv.materiales[recurso] || 0;
        console.log(`   ${recurso}: tenes ${cantidad}, necesitas ${siguienteNivel.costo[recurso]}`);
        if (cantidad < siguienteNivel.costo[recurso]) {
            io.to(socketId).emit('mensaje', `âŒ Faltan ${recurso} (tenes ${cantidad}, necesitas ${siguienteNivel.costo[recurso]})`);
            return;
        }
    }
    
    // â•â•â• Descontar recursos de inv.materiales â•â•â•
    for (let recurso in siguienteNivel.costo) {
        inv.materiales[recurso] = (inv.materiales[recurso] || 0) - siguienteNivel.costo[recurso];
    }
    
    // Aplicar mejora
    pilar['nivel' + stat.charAt(0).toUpperCase() + stat.slice(1)] = nivelActual + 1;
    if (stat === 'vida') {
        pilar.maxHp += siguienteNivel.valor;
        pilar.hp += siguienteNivel.valor;
    }
    // Guardar recursos invertidos
    if (!pilar.recursosInvertidos[stat]) pilar.recursosInvertidos[stat] = 0;
    pilar.recursosInvertidos[stat]++;
    
    io.to(socketId).emit('mensaje', `âœ… ${mejora.nombre} mejorada a Nv${nivelActual + 1}`);
    io.emit('pilarMejorado', {
        pilarId: pilar.id,
        stat: stat,
        nuevoNivel: nivelActual + 1,
        maxHp: pilar.maxHp,
        hp: pilar.hp
    });
    
    // â•â•â• Reenviar materiales actualizados al cliente â•â•â•
    io.to(socketId).emit('materialesActualizados', inv.materiales);
}

function regenerarPilares() {
    const ahora = Date.now();
    pilares.forEach(p => {
        if (p.hp < p.maxHp && ahora - (p.ultimoAtaque || 0) > 60000) {
            const regen = Math.floor(p.maxHp * CONFIG.PILARES.HP_REGEN_POR_MINUTO);
            p.hp = Math.min(p.maxHp, p.hp + regen);
        }
        // Verificar ventana de recuperacion expirada
        if (p.ventanaRecuperacion && ahora > p.ventanaRecuperacion) {
            // El dueno original perdio el progreso
            if (p.duenoOriginalId) {
                const duenoOriginal = players[p.duenoOriginalId];
                if (duenoOriginal) {
                    io.to(p.duenoOriginalId).emit('mensaje', `â° Perdiste el progreso de tu pilar ${p.color.toUpperCase()} (pasaron las 24h)`);
                }
                p.duenoOriginalId = null;
                p.duenoOriginalNombre = null;
                p.ventanaRecuperacion = null;
            }
        }
    });
}
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: MIGRAR PILARES AL RECONECTAR â•â•â•
// Si un jugador se reconecta con nuevo socket.id, reasignamos
// sus pilares (guardados por duenoNombre) al nuevo ID.
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
function migrarLigasAlReconectar(socketId) {
    const j = players[socketId];
    if (!j) return 0;
    let migrados = 0;
    for (let ligaId in ligas) {
        const liga = ligas[ligaId];
        if (!liga.miembrosNombres) continue;
        
        // Verificar si el jugador esta en la lista de nombres
        const idxNombre = liga.miembrosNombres.indexOf(j.name);
        if (idxNombre === -1) continue;
        
        // Verificar si el socket viejo ya no existe
        const socketViejo = liga.miembros[idxNombre];
        const viejoExiste = socketViejo && players[socketViejo];
        if (viejoExiste) continue;
        
        // Migrar: reemplazar el socket viejo por el nuevo
        liga.miembros[idxNombre] = socketId;
        migrados++;
        
        // Si era el lider, actualizar lider tambien
        if (liga.liderNombre === j.name) {
            liga.lider = socketId;
        }
    }
    if (migrados > 0) {
        console.log(`ðŸ”„ ${j.name}: ${migrados} liga(s) migrada(s) al nuevo socket ${socketId}`);
        io.to(socketId).emit('mensaje', `ðŸ… Recuperaste tu liga al reconectar`);
    }
    return migrados;
}
function migrarPilaresAlReconectar(socketId) {
    const j = players[socketId];
    if (!j) return 0;
    let migrados = 0;
    pilares.forEach(p => {
        // Solo migrar si el pilar tiene duenoNombre, no tiene duenoId valido, y coincide con el jugador
        if (p.duenoNombre && p.duenoNombre === j.name) {
            const duenoViejoExiste = p.duenoId && players[p.duenoId];
            if (!duenoViejoExiste) {
                p.duenoId = socketId;
                p.duenoLigaId = getLigaDeJugador(socketId)?.id || null;
                migrados++;
            }
        }
    });
    // Tambien migrar duenoOriginalId
    pilares.forEach(p => {
        if (p.duenoOriginalNombre && p.duenoOriginalNombre === j.name) {
            const origViejoExiste = p.duenoOriginalId && players[p.duenoOriginalId];
            if (!origViejoExiste) {
                p.duenoOriginalId = socketId;
            }
        }
    });
    if (migrados > 0) {
        console.log(`ðŸ”„ ${j.name}: ${migrados} pilar(es) migrado(s) al nuevo socket ${socketId}`);
        io.to(socketId).emit('mensaje', `ðŸ›ï¸ Recuperaste ${migrados} pilar(es) al reconectar`);
    }
    return migrados;
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: FUNCIONES DE LIGAS â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function crearLiga(socketId, nombre) {
    const j = players[socketId];
    if (!j) return;
    if (!nombre || nombre.trim().length < 3 || nombre.trim().length > 20) {
        io.to(socketId).emit('mensaje', 'âŒ El nombre debe tener entre 3 y 20 caracteres');
        return;
    }
    // Verificar que no exista otra liga con ese nombre
    for (let ligaId in ligas) {
        if (ligas[ligaId].nombre.toLowerCase() === nombre.trim().toLowerCase()) {
            io.to(socketId).emit('mensaje', 'âŒ Ya existe una liga con ese nombre');
            return;
        }
    }
    // Verificar que no este en otra liga
    if (getLigaDeJugador(socketId)) {
        io.to(socketId).emit('mensaje', 'âŒ Ya estas en una liga');
        return;
    }
    // Verificar penalizacion
    if (penalizacionesLiga[socketId] && Date.now() < penalizacionesLiga[socketId]) {
        const restante = Math.ceil((penalizacionesLiga[socketId] - Date.now()) / 3600000);
        io.to(socketId).emit('mensaje', `âŒ Estas penalizado por ${restante}h mas`);
        return;
    }
    // Verificar oro
    const inv = inventariosJugadores[socketId];
    if (!inv || !inv.items) {
        io.to(socketId).emit('mensaje', 'âŒ No tenes inventario');
        return;
    }
    const oroItem = inv.items.find(i => i.id === 'oro');
    const oroActual = oroItem ? oroItem.cantidad : 0;
    if (oroActual < CONFIG.LIGAS.COSTO_CREACION) {
        io.to(socketId).emit('mensaje', `âŒ Necesitas ${CONFIG.LIGAS.COSTO_CREACION.toLocaleString()} de oro (tenes ${oroActual.toLocaleString()})`);
        return;
    }
    // Descontar oro
    oroItem.cantidad -= CONFIG.LIGAS.COSTO_CREACION;
    if (oroItem.cantidad <= 0) {
        const idx = inv.items.findIndex(i => i.id === 'oro');
        if (idx !== -1) inv.items.splice(idx, 1);
    }
    // Crear liga
    const ligaId = 'liga_' + Date.now();
ligas[ligaId] = {
    id: ligaId,
    nombre: nombre.trim(),
    lider: socketId,
    liderNombre: j.name,
    miembros: [socketId],
    miembrosNombres: [j.name],
    sublideres: [],
    puntos: 0,
    pilares: [],
    fechaCreacion: Date.now(),
    oro: 0,
    exp: 0,
    nivel: 1,
    misionActual: null,
    // â•â•â• NUEVO: ACADEMIA â•â•â•
    academiaNivel: 1,
    boveda: 0
};
    chatLiga[ligaId] = [];
    asignarMision(ligas[ligaId]);   // â¬…ï¸ NUEVO
    io.to(socketId).emit('mensaje', `âœ… Liga "${nombre}" creada!`);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ… ${j.name} creo la liga "${nombre}"` });
}

function invitarLiga(socketId, nombreJugador) {
    const j = players[socketId];
    if (!j) return;
    const liga = getLigaDeJugador(socketId);
    if (!liga) {
        io.to(socketId).emit('mensaje', 'âŒ No estas en una liga');
        return;
    }
    if (!esLiderOSublider(socketId)) {
        io.to(socketId).emit('mensaje', 'âŒ Solo el lider o sublideres pueden invitar');
        return;
    }
    if (liga.miembros.length >= CONFIG.LIGAS.MAX_MIEMBROS) {
        io.to(socketId).emit('mensaje', 'âŒ Liga llena');
        return;
    }
    let targetId = null;
    for (let id in players) {
        if (players[id].name.toLowerCase() === nombreJugador.toLowerCase()) {
            targetId = id;
            break;
        }
    }
    if (!targetId) {
        io.to(socketId).emit('mensaje', 'âŒ Jugador no encontrado');
        return;
    }
    if (liga.miembros.includes(targetId)) {
        io.to(socketId).emit('mensaje', 'âŒ Ya esta en la liga');
        return;
    }
    invitacionesLiga[targetId] = {
        de: socketId,
        ligaId: liga.id,
        nombreLiga: liga.nombre,
        timestamp: Date.now()
    };
    io.to(targetId).emit('invitacionLigaRecibida', {
        de: socketId,
        nombreLider: j.name,
        ligaId: liga.id,
        nombreLiga: liga.nombre
    });
    io.to(socketId).emit('mensaje', `ðŸ“¨ Invitacion enviada a ${nombreJugador}`);
}

function aceptarInvitacionLiga(socketId, ligaId) {
    const inv = invitacionesLiga[socketId];
    if (!inv || inv.ligaId !== ligaId) {
        io.to(socketId).emit('mensaje', 'âŒ No tenes invitacion');
        return;
    }
    const liga = ligas[ligaId];
    if (!liga) {
        io.to(socketId).emit('mensaje', 'âŒ La liga ya no existe');
        delete invitacionesLiga[socketId];
        return;
    }
    if (liga.miembros.length >= CONFIG.LIGAS.MAX_MIEMBROS) {
        io.to(socketId).emit('mensaje', 'âŒ Liga llena');
        delete invitacionesLiga[socketId];
        return;
    }
    if (getLigaDeJugador(socketId)) {
        io.to(socketId).emit('mensaje', 'âŒ Ya estas en una liga');
        delete invitacionesLiga[socketId];
        return;
    }
    if (penalizacionesLiga[socketId] && Date.now() < penalizacionesLiga[socketId]) {
        const restante = Math.ceil((penalizacionesLiga[socketId] - Date.now()) / 3600000);
        io.to(socketId).emit('mensaje', `âŒ Estas penalizado por ${restante}h mas`);
        delete invitacionesLiga[socketId];
        return;
    }
    liga.miembros.push(socketId);
if (!liga.miembrosNombres) liga.miembrosNombres = [];
liga.miembrosNombres.push(players[socketId].name);
    delete invitacionesLiga[socketId];
    const j = players[socketId];
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ… ${j.name} se unio a la liga "${liga.nombre}"` });
    io.to(socketId).emit('mensaje', `âœ… Te uniste a la liga "${liga.nombre}"`);
    // Notificar a todos los miembros
    liga.miembros.forEach(m => {
        io.to(m).emit('ligaActualizada', { liga: { id: liga.id, nombre: liga.nombre, lider: liga.lider, miembros: liga.miembros.map(id => players[id]?.name || '???'), puntos: liga.puntos } });
    });
}

function salirLiga(socketId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) {
        io.to(socketId).emit('mensaje', 'âŒ No estas en una liga');
        return;
    }
    const j = players[socketId];
    if (liga.lider === socketId) {
        // Si es lider, disolver liga
        disolverLiga(socketId, liga.id);
        return;
    }
const idx = liga.miembros.indexOf(socketId);
if (idx !== -1) {
    liga.miembros.splice(idx, 1);
    if (liga.miembrosNombres) {
        const idxNombre = liga.miembrosNombres.indexOf(j.name);
        if (idxNombre !== -1) liga.miembrosNombres.splice(idxNombre, 1);
    }
}
    if (liga.sublideres) { const idxSub = liga.sublideres.indexOf(socketId); if (idxSub !== -1) liga.sublideres.splice(idxSub, 1); }
    penalizacionesLiga[socketId] = Date.now() + CONFIG.LIGAS.PENALIZACION_SALIR;
    io.to(socketId).emit('mensaje', `âŒ Saliste de la liga "${liga.nombre}". Penalizacion: 48h`);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ… ${j.name} salio de la liga "${liga.nombre}"` });
    liga.miembros.forEach(m => {
        io.to(m).emit('ligaActualizada', { liga: { id: liga.id, nombre: liga.nombre, lider: liga.lider, miembros: liga.miembros.map(id => players[id]?.name || '???'), puntos: liga.puntos } });
    });
}

function expulsarMiembro(socketId, nombreJugador) {
    const liga = getLigaDeJugador(socketId);
    if (!liga || liga.lider !== socketId) {
        io.to(socketId).emit('mensaje', 'âŒ Solo el lider puede expulsar');
        return;
    }
    let targetId = null;
    for (let id in players) {
        if (players[id].name.toLowerCase() === nombreJugador.toLowerCase()) {
            targetId = id;
            break;
        }
    }
    if (!targetId || !liga.miembros.includes(targetId)) {
        io.to(socketId).emit('mensaje', 'âŒ Jugador no esta en la liga');
        return;
    }
const idx = liga.miembros.indexOf(targetId);
if (idx !== -1) {
    liga.miembros.splice(idx, 1);
    if (liga.miembrosNombres) {
        const idxNombre = liga.miembrosNombres.indexOf(players[targetId].name);
        if (idxNombre !== -1) liga.miembrosNombres.splice(idxNombre, 1);
    }
}
    penalizacionesLiga[targetId] = Date.now() + CONFIG.LIGAS.PENALIZACION_SALIR;
    io.to(targetId).emit('mensaje', `âŒ Fuiste expulsado de la liga "${liga.nombre}"`);
    io.to(socketId).emit('mensaje', `âœ… Expulsaste a ${nombreJugador}`);
    liga.miembros.forEach(m => {
        io.to(m).emit('ligaActualizada', { liga: { id: liga.id, nombre: liga.nombre, lider: liga.lider, miembros: liga.miembros.map(id => players[id]?.name || '???'), puntos: liga.puntos } });
    });
}

function disolverLiga(socketId, ligaId) {
    const liga = ligas[ligaId];
    if (!liga) return;
    if (liga.lider !== socketId) {
        io.to(socketId).emit('mensaje', 'âŒ Solo el lider puede disolver');
        return;
    }
    liga.miembros.forEach(m => {
        if (m !== socketId) {
            penalizacionesLiga[m] = Date.now() + CONFIG.LIGAS.PENALIZACION_SALIR;
            io.to(m).emit('mensaje', `âŒ La liga "${liga.nombre}" fue disuelta`);
        }
    });
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ… La liga "${liga.nombre}" fue disuelta` });
    delete ligas[ligaId];
    delete chatLiga[ligaId];
    delete solicitudesLiga[ligaId];
    io.to(socketId).emit('mensaje', 'âœ… Liga disuelta');
}

function obtenerRankingLigas() {
    const ranking = [];
    for (let ligaId in ligas) {
        const liga = ligas[ligaId];
        ranking.push({
            id: liga.id,
            nombre: liga.nombre,
            lider: players[liga.lider]?.name || '???',
            miembros: liga.miembros.length,
            puntos: liga.puntos,
            pilares: pilares.filter(p => p.duenoLigaId === liga.id).length
        });
    }
    ranking.sort((a, b) => b.puntos - a.puntos);
    return ranking.slice(0, 20);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: MISIONES DE LIGA â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

const MISIONES_DATA = [
    // Combate
    { tipo: 'matar_esqueletos', objetivo: 25, exp: 50, oro: 500, descripcion: 'Matar 25 esqueletos' },
    { tipo: 'matar_esqueletos', objetivo: 75, exp: 150, oro: 1500, descripcion: 'Matar 75 esqueletos' },
    { tipo: 'matar_esqueletos', objetivo: 150, exp: 300, oro: 3000, descripcion: 'Matar 150 esqueletos' },
    { tipo: 'matar_invocadores', objetivo: 2, exp: 100, oro: 2000, descripcion: 'Matar 2 invocadores' },
    { tipo: 'matar_invocadores', objetivo: 5, exp: 250, oro: 5000, descripcion: 'Matar 5 invocadores' },
    { tipo: 'matar_demonlord', objetivo: 1, exp: 300, oro: 5000, descripcion: 'Matar al Demonlord 1 vez' },
    { tipo: 'matar_demonlord', objetivo: 3, exp: 900, oro: 15000, descripcion: 'Matar al Demonlord 3 veces' },
    { tipo: 'conquistar_pilar', objetivo: 1, exp: 500, oro: 10000, descripcion: 'Conquistar 1 pilar' },
    { tipo: 'conquistar_pilar', objetivo: 3, exp: 1500, oro: 30000, descripcion: 'Conquistar 3 pilares' },
    // Recoleccion
    { tipo: 'recolectar_hierro', objetivo: 50, exp: 60, oro: 600, descripcion: 'Recolectar 50 de hierro' },
    { tipo: 'recolectar_hierro', objetivo: 100, exp: 120, oro: 1200, descripcion: 'Recolectar 100 de hierro' },
    { tipo: 'recolectar_acero', objetivo: 30, exp: 100, oro: 1000, descripcion: 'Recolectar 30 de acero' },
    { tipo: 'recolectar_plata', objetivo: 20, exp: 80, oro: 800, descripcion: 'Recolectar 20 de plata' },
    { tipo: 'recolectar_mithril', objetivo: 10, exp: 150, oro: 1500, descripcion: 'Recolectar 10 de mithril' },
    // Crafteo
    { tipo: 'fundir_items', objetivo: 5, exp: 80, oro: 800, descripcion: 'Fundir 5 items' },
    { tipo: 'fundir_items', objetivo: 15, exp: 200, oro: 2000, descripcion: 'Fundir 15 items' },
    { tipo: 'fundir_items', objetivo: 50, exp: 500, oro: 5000, descripcion: 'Fundir 50 items' },
    { tipo: 'forjar_items', objetivo: 3, exp: 150, oro: 1500, descripcion: 'Forjar 3 items' },
    { tipo: 'forjar_items', objetivo: 10, exp: 400, oro: 4000, descripcion: 'Forjar 10 items' },
    { tipo: 'forjar_items', objetivo: 25, exp: 1000, oro: 10000, descripcion: 'Forjar 25 items' }
];

function generarMisionAleatoria() {
    const m = MISIONES_DATA[Math.floor(Math.random() * MISIONES_DATA.length)];
    return {
        tipo: m.tipo,
        objetivo: m.objetivo,
        progreso: 0,
        exp: m.exp,
        oro: m.oro,
        descripcion: m.descripcion
    };
}

function asignarMision(liga) {
    if (!liga) return;
    if (liga.misionActual && liga.misionActual.progreso < liga.misionActual.objetivo) return;
    liga.misionActual = generarMisionAleatoria();
    liga.miembros.forEach(m => {
        io.to(m).emit('misionAsignada', { 
            descripcion: liga.misionActual.descripcion,
            objetivo: liga.misionActual.objetivo,
            progreso: liga.misionActual.progreso,
            exp: liga.misionActual.exp,
            oro: liga.misionActual.oro
        });
    });
}

function aportarProgresoMision(liga, tipo, cantidad = 1) {
    if (!liga || !liga.misionActual) return;
    if (liga.misionActual.tipo !== tipo) return;
    if (liga.misionActual.progreso >= liga.misionActual.objetivo) return;
    liga.misionActual.progreso += cantidad;
    liga.miembros.forEach(m => {
        io.to(m).emit('misionProgreso', { 
            descripcion: liga.misionActual.descripcion,
            objetivo: liga.misionActual.objetivo,
            progreso: liga.misionActual.progreso
        });
    });
    if (liga.misionActual.progreso >= liga.misionActual.objetivo) {
        completarMision(liga);
    }
}

function completarMision(liga) {
    if (!liga || !liga.misionActual) return;
    const misionCompletada = { ...liga.misionActual };
    liga.exp = (liga.exp || 0) + misionCompletada.exp;
    liga.oro = (liga.oro || 0) + misionCompletada.oro;
    const nivelAntes = liga.nivel || 1;
    const nivelNuevo = Math.min(100, Math.floor(liga.exp / 1000) + 1);
    liga.nivel = nivelNuevo;
    liga.miembros.forEach(m => {
        io.to(m).emit('mensaje', `Mision completada: ${misionCompletada.descripcion}`);
        io.to(m).emit('mensaje', `Recompensa: +${misionCompletada.exp} EXP, +${misionCompletada.oro} oro`);
        if (nivelNuevo > nivelAntes) {
            io.to(m).emit('mensaje', `La liga subio al nivel ${nivelNuevo}!`);
        }
        // â•â•â• NUEVO: EVENTO DEDICADO â•â•â•
        io.to(m).emit('misionCompletada', {
            descripcion: misionCompletada.descripcion,
            exp: misionCompletada.exp,
            oro: misionCompletada.oro,
            nivelLiga: liga.nivel
        });
    });
    liga.misionActual = generarMisionAleatoria();
    liga.miembros.forEach(m => {
        io.to(m).emit('mensaje', `Nueva mision: ${liga.misionActual.descripcion}`);
        io.to(m).emit('misionAsignada', { 
            descripcion: liga.misionActual.descripcion,
            objetivo: liga.misionActual.objetivo,
            progreso: liga.misionActual.progreso,
            exp: liga.misionActual.exp,
            oro: liga.misionActual.oro
        });
    });
}
function enviarMensajeChatLiga(socketId, msg) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) {
        io.to(socketId).emit('mensaje', 'âŒ No estas en una liga');
        return;
    }
    const j = players[socketId];
    const mensaje = { nombre: j.name, msg: msg, timestamp: Date.now() };
    if (!chatLiga[liga.id]) chatLiga[liga.id] = [];
    chatLiga[liga.id].push(mensaje);
    if (chatLiga[liga.id].length > 50) chatLiga[liga.id].shift();
    liga.miembros.forEach(m => {
        io.to(m).emit('chatLigaMensaje', { ligaId: liga.id, nombre: j.name, msg: msg });
    });
}

function enviarMensajeChatTeam(socketId, msg) {
    const teamId = playerTeam[socketId];
    if (!teamId || !teams[teamId]) {
        io.to(socketId).emit('mensaje', 'âŒ No estas en un team');
        return;
    }
    const j = players[socketId];
    const mensaje = { nombre: j.name, msg: msg, timestamp: Date.now() };
    if (!chatTeam[teamId]) chatTeam[teamId] = [];
    chatTeam[teamId].push(mensaje);
    if (chatTeam[teamId].length > 50) chatTeam[teamId].shift();
    teams[teamId].miembros.forEach(m => {
        io.to(m).emit('chatTeamMensaje', { teamId: teamId, nombre: j.name, msg: msg });
    });
}

function calcularPoderJugador(playerId) {
    const j = players[playerId];
    if (!j) return 0;
    let ataqueFisico = j.ataqueFisico || 0;
    let ataqueMagico = 0;
    let defensaFisica = getPlayerDefenseFisica(playerId);
    let defensaMagica = getPlayerDefensaMagica(playerId);
    let hpMax = j.maxHp || 500;
    let manaMax = j.maxMana || 100;
    let velocidad = 150;
    let claseKey = (j.className || j.class || 'warrior').toLowerCase();
    if (claseKey.includes('mago')) claseKey = 'mago';
    if (claseKey.includes('necromancer')) claseKey = 'necromancer';
    const statsBase = CONFIG.PLAYER.BASE_STATS[claseKey] || CONFIG.PLAYER.BASE_STATS.warrior;
    velocidad = statsBase.velocidad || 150;
    const inv = inventariosJugadores[playerId];
    if (inv) {
        const armaId = j.equipamiento?.arma; if (armaId) { const arma = inv.items.find(i => i.id === armaId); if (arma) { ataqueFisico += arma.ataqueFisico || 0; ataqueMagico += arma.ataqueMagico || 0; velocidad += arma.velocidad || 0; if (arma.danoFuego) ataqueMagico += arma.danoFuego; if (arma.danoLuz) ataqueMagico += arma.danoLuz; if (arma.manaBonus) manaMax += arma.manaBonus; } }
        const escudoId = j.equipamiento?.escudo; if (escudoId) { const escudo = inv.items.find(i => i.id === escudoId); if (escudo) { defensaFisica += escudo.defensaFisica || 0; defensaMagica += escudo.defensaMagica || 0; velocidad += escudo.velocidad || 0; } }
        const armaduraId = j.equipamiento?.armadura; if (armaduraId) { const armadura = inv.items.find(i => i.id === armaduraId); if (armadura) { defensaFisica += armadura.defensaFisica || 0; defensaMagica += armadura.defensaMagica || 0; velocidad += armadura.velocidad || 0; } }
    }
    if (j.stats) { ataqueFisico += (j.stats.fuerza || 0) * 1.5; ataqueMagico += (j.stats.inteligencia || 0) * 1.5; hpMax += (j.stats.vitalidad || 0) * 10; manaMax += (j.stats.sabiduria || 0) * 10; velocidad += (j.stats.agilidad || 0) * 1.5; }
    const nivel = j.level || 1;
    let poder = Math.floor((ataqueFisico * 2) + (ataqueMagico * 2) + (defensaFisica * 1.5) + (defensaMagica * 1.5) + (hpMax * 0.5) + (manaMax * 0.2) + (velocidad * 0.3) + (nivel * 10));
    // â•â•â• NUEVO: PODER EXTRA POR PILARES â•â•â•
    poder += aplicarPoderExtra(playerId);
    return Math.max(1, poder);
}
// â•â•â• HELPER: Reemitir ranking a TODOS los clientes â•â•â•
function reemitirRanking() {
    const ranking = obtenerTop10();
    Object.keys(players).forEach(id => {
        io.to(id).emit('rankingTop10', { ranking });
    });
}


function obtenerTop10() {
    const ranking = [];
    for (let id in players) {
        const j = players[id];
        // ðŸ”¥ FIX: incluir a TODOS los jugadores conectados (vivos o muertos)
        if (j) {
            ranking.push({ 
                id: id, 
                nombre: j.name, 
                clase: j.className, 
                nivel: j.level || 1, 
                poder: calcularPoderJugador(id),
                isAlive: j.isAlive !== false   // â¬…ï¸ NUEVO: enviar estado al cliente
            });
        }
    }
    ranking.sort((a, b) => b.poder - a.poder);
    return ranking.slice(0, 10);
}

// ═══ RUPTURA DE DEFENSA: muchos enemigos encima rompen la guardia ═══
const DEFENSA_ROTA = {
    MIN_ENEMIGOS: 5,
    RADIO: 150,
    CHANCE_BASE: 0.35,
    CHANCE_POR_ENEMIGO_EXTRA: 0.02,
    CHANCE_MAX: 0.75,
    DURACION_MS: 2000,
    RECUPERACION_MS: 3000
};
function contarEnemigosCercanosJugador(j) {
    let n = 0;
    for (const e of esqueletos) { if (e.isAlive && !e.isAlly && e.mapa === 'principal' && getDistance(j.x, j.y, e.x, e.y) <= DEFENSA_ROTA.RADIO) n++; }
    for (const inv of invocadores) { if (inv.isAlive && inv.mapa === 'principal' && getDistance(j.x, j.y, inv.x, inv.y) <= DEFENSA_ROTA.RADIO) n++; }
    return n;
}
function factorDefensaJugador(j) {
    if (!j || !j.defensaRotaFin) return 1;
    const ahora = Date.now();
    if (ahora < j.defensaRotaFin) return 0;
    const p = (ahora - j.defensaRotaFin) / DEFENSA_ROTA.RECUPERACION_MS;
    if (p >= 1) { j.defensaRotaFin = 0; j.defensaRotaInicio = 0; return 1; }
    return p;
}
function intentarRupturaDefensaBoss(j) {
    if (!j || j.defensaRotaFin) return;
    if (Math.random() > CONFIG_COFRE_MALDITO.BOSS_RUPTURA_CHANCE) return;
    const ahora = Date.now();
    j.defensaRotaInicio = ahora;
    j.defensaRotaFin = ahora + CONFIG_COFRE_MALDITO.BOSS_RUPTURA_DURACION;
    io.to(j.id).emit('defensaRota', { duracion: CONFIG_COFRE_MALDITO.BOSS_RUPTURA_DURACION, recuperacion: CONFIG_COFRE_MALDITO.BOSS_RUPTURA_RECUPERACION, origen: 'boss' });
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `💥 ¡El Esqueleto Carmesí le rompió la defensa a ${j.name}!` });
}
function intentarRupturaDefensa(j) {
    if (!j || j.defensaRotaFin) return;
    const enemigos = contarEnemigosCercanosJugador(j);
    if (enemigos < DEFENSA_ROTA.MIN_ENEMIGOS) return;
    const chance = Math.min(DEFENSA_ROTA.CHANCE_MAX, DEFENSA_ROTA.CHANCE_BASE + (enemigos - DEFENSA_ROTA.MIN_ENEMIGOS) * DEFENSA_ROTA.CHANCE_POR_ENEMIGO_EXTRA);
    if (Math.random() > chance) return;
    const ahora = Date.now();
    j.defensaRotaInicio = ahora;
    j.defensaRotaFin = ahora + DEFENSA_ROTA.DURACION_MS;
    io.to(j.id).emit('defensaRota', { duracion: DEFENSA_ROTA.DURACION_MS, recuperacion: DEFENSA_ROTA.RECUPERACION_MS, enemigos });
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `💥 ¡${j.name} tiene la defensa rota! Rodeado por ${enemigos} enemigos` });
}

// Defensa elemental extra que aporta el collar equipado (item del inventario del jugador)
function getBonusDefensaCollar(j, statKey) {
    if (!j || !j.equipamiento || !j.equipamiento.collar) return 0;
    const inv = inventariosJugadores[j.id];
    if (!inv || !Array.isArray(inv.items)) return 0;
    const collar = inv.items.find(i => i.id === j.equipamiento.collar);
    return collar ? Math.floor(collar[statKey] || 0) : 0;
}

function calcularDanoFinal(objetivoId, danoBase, tipo = 'fisico', elemento = null) {
    const j = players[objetivoId];
    if (!j) return Math.max(1, Math.floor(danoBase));
    intentarRupturaDefensa(j);
    let dano = Math.floor(danoBase);
    if (objetivoId && players[objetivoId] && (players[objetivoId].className || '').toUpperCase() === 'CABALLERO' && sacrificioActivoServer[objetivoId] && (players[objetivoId].stats?.sacrificio || 0) > 0 && !playerTeam[objetivoId]) {
        const absorbido = Math.floor(dano * 0.15);
        if (absorbido > 0) dano = Math.max(0, dano - absorbido);
    }
    const tid = playerTeam[objetivoId];
    if (tid && teams[tid]) {
        const team = teams[tid];
        let caballeroCercano = null;
        let menorDistancia = Infinity;
        team.miembros.forEach(m => {
            if (m !== objetivoId && players[m] && players[m].className === 'CABALLERO' && players[m].isAlive) {
                const cab = players[m];
                if (cab.stats && cab.stats.sacrificio > 0 && sacrificioActivoServer[cab.id]) {
                    const rango = 50 + ((cab.stats.sacrificio || 0) * 2);
                    const dist = getDistance(j.x, j.y, cab.x, cab.y);
                    if (dist < rango && dist < menorDistancia) { menorDistancia = dist; caballeroCercano = cab; }
                }
            }
        });
        if (caballeroCercano) {
            const porcentajeAbsorcion = 0.15 + ((caballeroCercano.stats.sacrificio || 0) * 0.005);
            const danoAbsorbido = Math.floor(dano * porcentajeAbsorcion);
            if (danoAbsorbido > 0) {
caballeroCercano.hp = Math.max(0, caballeroCercano.hp - danoAbsorbido);
dano = Math.max(0, dano - danoAbsorbido);
emitirStatsJugador(caballeroCercano.id);
                io.to(caballeroCercano.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Sacrificio: absorbiste ${danoAbsorbido} de dano` });
                io.to(objetivoId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${caballeroCercano.name} absorbio ${danoAbsorbido} de dano por ti` });
            }
        }
    }
    let defensa = 0;
    if (tipo === 'fisico') {
        defensa = Math.floor(getPlayerDefenseFisica(objetivoId));
    } else if (tipo === 'magico' && elemento) {
        switch(elemento) {
            case 'fuego': defensa = Math.floor((j?.stats?.defFuego || 0) + getBonusDefensaCollar(j, 'defFuego')); break;
            case 'agua': defensa = Math.floor((j?.stats?.defAgua || 0) + getBonusDefensaCollar(j, 'defAgua')); break;
            case 'viento': defensa = Math.floor((j?.stats?.defViento || 0) + getBonusDefensaCollar(j, 'defViento')); break;
            case 'rayo': defensa = Math.floor((j?.stats?.defRayo || 0) + getBonusDefensaCollar(j, 'defRayo')); break;
            case 'luz': defensa = Math.floor((j?.stats?.defLuz || 0) + getBonusDefensaCollar(j, 'defLuz')); break;
            case 'oscuridad': defensa = Math.floor((j?.stats?.defOscuridad || 0) + getBonusDefensaCollar(j, 'defOscuridad')); break;
            default: defensa = 0;
        }
    } else if (tipo === 'magico') {
        defensa = Math.floor(getPlayerDefensaMagica(objetivoId));
    }
    if (defensa < 0) defensa = 0;
    const factorDef = factorDefensaJugador(j);
    if (factorDef < 1) defensa = Math.floor(defensa * factorDef);
    let danoFinal = Math.max(0, Math.floor(dano - defensa));
// â•â•â• NUEVO: Buff de Oracion (reduce dano) â•â•â•
if (j && j.buffs && j.buffs.oracion && Date.now() < j.buffs.oracion.fin) {
    danoFinal = Math.floor(danoFinal * (1 - j.buffs.oracion.defBonus));
}
// â•â•â• NUEVO: Buff defensa fisica â•â•â•
if (j && j.buffs && j.buffs.defFisica && Date.now() < j.buffs.defFisica.fin && tipo === 'fisico') {
    console.log(`ðŸ›¡ï¸ Buff defFisica aplicado a ${j.name}: -${Math.floor(j.buffs.defFisica.valor*100)}% dano`);
    danoFinal = Math.floor(danoFinal * (1 - j.buffs.defFisica.valor));
}
// â•â•â• NUEVO: Buff defensa magica â•â•â•
if (j && j.buffs && j.buffs.defMagica && Date.now() < j.buffs.defMagica.fin && tipo === 'magico') {
    console.log(`ðŸ”° Buff defMagica aplicado a ${j.name}: -${Math.floor(j.buffs.defMagica.valor*100)}% dano`);
    danoFinal = Math.floor(danoFinal * (1 - j.buffs.defMagica.valor));
}
    return danoFinal;
}

function darExpAJugadorYEquipo(socketId, exp) {
    const j = players[socketId];
    if (!j) return;
    if (j.level === undefined || j.level === null || isNaN(j.level)) j.level = 1;
    if (j.exp === undefined || j.exp === null || isNaN(j.exp)) j.exp = 0;
    if (!j.stats) j.stats = {};
    if (j.stats.puntosDisponibles === undefined || j.stats.puntosDisponibles === null || isNaN(j.stats.puntosDisponibles)) j.stats.puntosDisponibles = 5;
    if (j.stats.puntosEspecialidad === undefined || j.stats.puntosEspecialidad === null || isNaN(j.stats.puntosEspecialidad)) j.stats.puntosEspecialidad = 0;
    j.exp += exp;
    const expNecesaria = j.level * 100;
    while (j.exp >= expNecesaria) {
        j.exp -= expNecesaria;
        j.level += 1;
        j.stats.puntosDisponibles += 3;
        j.stats.puntosEspecialidad += 1;
        io.to(socketId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸŽ‰ !Has subido al nivel ${j.level}! (+3 puntos, +1 especialidad)` });
    }
    io.to(socketId).emit('playerExpGain', { id: socketId, exp: exp, totalExp: j.exp, level: j.level, expNecesaria: j.level * 100, puntosDisponibles: j.stats.puntosDisponibles, puntosEspecialidad: j.stats.puntosEspecialidad });
    const t = playerTeam[socketId];
    if (t && teams[t]) {
        teams[t].miembros.forEach(m => {
            if (m !== socketId && players[m]) {
                if (players[m].exp === undefined || players[m].exp === null || isNaN(players[m].exp)) players[m].exp = 0;
                players[m].exp += exp;
                io.to(m).emit('playerExpGain', { id: m, exp: exp });
            }
        });
    }
    // â•â•â• NUEVO: PUNTOS DE LIGA POR EXP â•â•â•
    const liga = getLigaDeJugador(socketId);
    if (liga) {
        liga.puntos += Math.floor(exp * CONFIG.LIGAS.PUNTOS_POR_EXP);
    }
// ðŸ”¥ FIX: Reemitir ranking cuando alguien gana EXP (puede subir de nivel/poder)
reemitirRanking();
}

function revivirJugador(socketId) {
    const j = players[socketId];
    if (!j) return;
    j.isAlive = true;
    j.muerteTimestamp = null;
    j._respawnTimerActivo = false;
    j.defensaRotaFin = 0;
    j.defensaRotaInicio = 0;

    // FIX: recalcular maxHp/maxMana con TODOS los bonus antes de llenar
    recalcularMaxHp(socketId);

    j.hp = j.maxHp || CONFIG.PLAYER.MAX_HP;
    j.mana = j.maxMana || (CONFIG.PLAYER.BASE_STATS[j.class]?.mana || 100);
    if (j.aguante !== undefined) j.aguante = j.maxAguante || 100;

    j.x = 857;
    j.y = 1197;
    jugadoresEnMapa[socketId] = 'principal';
    io.emit('playerRespawn', { id: socketId, x: 857, y: 1197 });
    emitirStatsJugador(socketId);
}

function actualizarVisibilidadJugadores(socketId) {
    const jugador = players[socketId];
    if (!jugador) return;
    const miMapa = jugadoresEnMapa[socketId] || 'principal';
    const jugadoresMismoMapa = {};
    for (let id in players) {
        if (id !== socketId && players[id] && (jugadoresEnMapa[id] || 'principal') === miMapa) {
            jugadoresMismoMapa[id] = players[id];
        }
    }
    io.to(socketId).emit('currentPlayers', jugadoresMismoMapa);
    for (let id in players) {
        if (id !== socketId && players[id] && (jugadoresEnMapa[id] || 'principal') === miMapa) {
            io.to(id).emit('newPlayer', players[socketId]);
        }
    }
}

const ITEMS_DATA = {
    armadura_3: { nombre: 'Armadura+++', tipo: 'armadura', icono: 'armadura_de_cuero_img', stats: { defensaFisica: 50, defensaMagica: 25, velocidad: -10 }, calidad: '+++', dropChance: 0.005, textoVerde: true },
    espada_3: { nombre: 'Espada+++', tipo: 'espada', icono: 'espada_img', stats: { ataqueFisico: 40, velocidad: -5 }, calidad: '+++', dropChance: 0.01, textoVerde: true },
    escudo_3: { nombre: 'Escudo+++', tipo: 'escudo', icono: 'escudo_madera_img', stats: { defensaFisica: 55, defensaMagica: 20, velocidad: -5 }, calidad: '+++', dropChance: 0.01, textoVerde: true },
    escudo_espejo_3: { nombre: 'Escudo Espejo+++', tipo: 'escudo', icono: 'escudo_espejo_img', stats: { defensaFisica: 60, defensaMagica: 25, velocidad: -5 }, calidad: '+++', dropChance: 0.01, textoVerde: true, soloCaballero: true, efectoEspecial: 'espejo', probEspejo: 0.30 },
    hachadehierro_3: { nombre: 'Hacha de Hierro+++', tipo: 'espada', icono: 'hachadehierro_img', stats: { ataqueFisico: 80, velocidad: 0 }, calidad: '+++', dropChance: 0.002, textoVerde: true },
    anillo_cura_3: { nombre: 'Anillo de Cura+++', tipo: 'anillo', icono: 'anillo_cura_img', stats: { curacion: 0.30 }, calidad: '+++', dropChance: 0.01, efectoEspecial: 'curacion' },
    armadura_2: { nombre: 'Armadura++', tipo: 'armadura', icono: 'armadura_de_cuero_img', stats: { defensaFisica: 30, defensaMagica: 15, velocidad: -15 }, calidad: '++', dropChance: 0.02, textoVerde: false },
    espada_2: { nombre: 'Espada++', tipo: 'espada', icono: 'espada_img', stats: { ataqueFisico: 25, velocidad: -10 }, calidad: '++', dropChance: 0.03, textoVerde: false },
    escudo_2: { nombre: 'Escudo++', tipo: 'escudo', icono: 'escudo_madera_img', stats: { defensaFisica: 35, defensaMagica: 12, velocidad: -10 }, calidad: '++', dropChance: 0.03, textoVerde: false },
    escudo_espejo_2: { nombre: 'Escudo Espejo++', tipo: 'escudo', icono: 'escudo_espejo_img', stats: { defensaFisica: 40, defensaMagica: 15, velocidad: -10 }, calidad: '++', dropChance: 0.02, textoVerde: false, soloCaballero: true, efectoEspecial: 'espejo', probEspejo: 0.20 },
    hachadehierro_2: { nombre: 'Hacha de Hierro++', tipo: 'espada', icono: 'hachadehierro_img', stats: { ataqueFisico: 50, velocidad: -5 }, calidad: '++', dropChance: 0.008, textoVerde: false },
    anillo_cura_2: { nombre: 'Anillo de Cura++', tipo: 'anillo', icono: 'anillo_cura_img', stats: { curacion: 0.10 }, calidad: '++', dropChance: 0.02, efectoEspecial: 'curacion' },
    armadura_1: { nombre: 'Armadura+', tipo: 'armadura', icono: 'armadura_de_cuero_img', stats: { defensaFisica: 15, defensaMagica: 5, velocidad: -20 }, calidad: '+', dropChance: 0.05, textoVerde: false },
    espada_1: { nombre: 'Espada+', tipo: 'espada', icono: 'espada_img', stats: { ataqueFisico: 15, velocidad: -15 }, calidad: '+', dropChance: 0.08, textoVerde: false },
    escudo_1: { nombre: 'Escudo+', tipo: 'escudo', icono: 'escudo_madera_img', stats: { defensaFisica: 20, defensaMagica: 5, velocidad: -15 }, calidad: '+', dropChance: 0.08, textoVerde: false },
    escudo_espejo_1: { nombre: 'Escudo Espejo+', tipo: 'escudo', icono: 'escudo_espejo_img', stats: { defensaFisica: 25, defensaMagica: 10, velocidad: -15 }, calidad: '+', dropChance: 0.05, textoVerde: false, soloCaballero: true, efectoEspecial: 'espejo', probEspejo: 0.15 },
    hachadehierro_1: { nombre: 'Hacha de Hierro+', tipo: 'espada', icono: 'hachadehierro_img', stats: { ataqueFisico: 25, velocidad: -10 }, calidad: '+', dropChance: 0.02, textoVerde: false },
    anillo_cura_1: { nombre: 'Anillo de Cura+', tipo: 'anillo', icono: 'anillo_cura_img', stats: { curacion: 0.05 }, calidad: '+', dropChance: 0.04, efectoEspecial: 'curacion' },
    hachadehierroleg: { nombre: 'Hacha Legendaria', tipo: 'espada', icono: 'hachadehierroleg_img', stats: { ataqueFisico: 250, velocidad: -50 }, calidad: 'LEGENDARIA', dropChance: 0.001, textoDorado: true, lootIndicator: 'yellow', efectoEspecial: 'contraGolpe' },
    bastondefuego: { nombre: 'Baston de Fuego', tipo: 'arma_magica', icono: 'bastondefuego_img', stats: { danoFuego: 15, manaBonus: 50, velocidad: 0 }, calidad: '', dropChance: 0.0, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastondefuego_1: { nombre: 'Baston de Fuego+', tipo: 'arma_magica', icono: 'bastondefuego_img', stats: { danoFuego: 25, manaBonus: 65, velocidad: 0 }, calidad: '+', dropChance: 0.08, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastondefuego_2: { nombre: 'Baston de Fuego++', tipo: 'arma_magica', icono: 'bastondefuego_img', stats: { danoFuego: 40, manaBonus: 85, velocidad: 0 }, calidad: '++', dropChance: 0.03, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastondefuego_3: { nombre: 'Baston de Fuego+++', tipo: 'arma_magica', icono: 'bastondefuego_img', stats: { danoFuego: 60, manaBonus: 110, velocidad: 0 }, calidad: '+++', dropChance: 0.01, textoVerde: true, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastondefuegoleg: { nombre: 'Baston de Fuego Legendario', tipo: 'arma_magica', icono: 'bastondefuegoleg_img', stats: { danoFuego: 500, manaBonus: 500, velocidad: -10 }, calidad: 'LEGENDARIA', dropChance: 0.001, textoDorado: true, lootIndicator: 'yellow', clasePermitida: ['MAGO', 'NECROMANCER'], efectoEspecial: 'quemadura' },
    bastonderayo: { nombre: 'Baston de Rayo', tipo: 'arma_magica', icono: 'bastonderayo_img', stats: { danoLuz: 15, manaBonus: 50, velocidad: 0 }, calidad: '', dropChance: 0.0, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastonderayo_1: { nombre: 'Baston de Rayo+', tipo: 'arma_magica', icono: 'bastonderayo_img', stats: { danoLuz: 25, manaBonus: 65, velocidad: 0 }, calidad: '+', dropChance: 0.08, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastonderayo_2: { nombre: 'Baston de Rayo++', tipo: 'arma_magica', icono: 'bastonderayo_img', stats: { danoLuz: 40, manaBonus: 85, velocidad: 0 }, calidad: '++', dropChance: 0.03, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastonderayo_3: { nombre: 'Baston de Rayo+++', tipo: 'arma_magica', icono: 'bastonderayo_img', stats: { danoLuz: 60, manaBonus: 110, velocidad: 0 }, calidad: '+++', dropChance: 0.01, textoVerde: true, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastonderayoleg: { nombre: 'Baston de Rayo Legendario', tipo: 'arma_magica', icono: 'bastonderayoleg_img', stats: { danoLuz: 500, manaBonus: 500, velocidad: -10 }, calidad: 'LEGENDARIA', dropChance: 0.001, textoDorado: true, lootIndicator: 'yellow', clasePermitida: ['MAGO', 'NECROMANCER'], efectoEspecial: 'aturdimiento' },
    bastondesangre: { nombre: 'Baston de Sangre', tipo: 'arma_magica', icono: 'bastondesangre_img', stats: { danoFisico: 10, danoSangre: 15, manaBonus: 30, nivelOscuridadReq: 10, velocidad: 0 }, calidad: '', dropChance: 0.0, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastondesangre_1: { nombre: 'Baston de Sangre+', tipo: 'arma_magica', icono: 'bastondesangre_img', stats: { danoFisico: 12, danoSangre: 20, manaBonus: 40, nivelOscuridadReq: 15, velocidad: 0 }, calidad: '+', dropChance: 0.08, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastondesangre_2: { nombre: 'Baston de Sangre++', tipo: 'arma_magica', icono: 'bastondesangre_img', stats: { danoFisico: 14, danoSangre: 25, manaBonus: 55, nivelOscuridadReq: 20, velocidad: 0 }, calidad: '++', dropChance: 0.03, textoVerde: false, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastondesangre_3: { nombre: 'Baston de Sangre+++', tipo: 'arma_magica', icono: 'bastondesangre_img', stats: { danoFisico: 16, danoSangre: 30, manaBonus: 75, nivelOscuridadReq: 25, velocidad: 0 }, calidad: '+++', dropChance: 0.01, textoVerde: true, clasePermitida: ['MAGO', 'NECROMANCER'] },
    bastondesangreleg: { nombre: 'Baston de Sangre Legendario', tipo: 'arma_magica', icono: 'bastondesangreleg_img', stats: { danoFisico: 20, danoSangre: 50, manaBonus: 200, nivelOscuridadReq: 30, velocidad: -5 }, calidad: 'LEGENDARIA', dropChance: 0.001, textoDorado: true, lootIndicator: 'yellow', clasePermitida: ['MAGO', 'NECROMANCER'], efectoEspecial: 'drenaje' },
    bastondehueso: { nombre: 'Baston de Hueso', tipo: 'arma_magica', icono: 'bastondehueso_img', stats: { danoFisico: 8, danoOscuridad: 12, manaBonus: 25, nivelOscuridadReq: 0, bonusEsqueletos: 1, bonusAliados: 1, velocidad: 0 }, calidad: '', dropChance: 0.0, textoVerde: false, clasePermitida: ['NECROMANCER'] },
    bastondehueso_1: { nombre: 'Baston de Hueso+', tipo: 'arma_magica', icono: 'bastondehueso_img', stats: { danoFisico: 12, danoOscuridad: 18, manaBonus: 40, nivelOscuridadReq: 10, bonusEsqueletos: 1, bonusAliados: 2, velocidad: 0 }, calidad: '+', dropChance: 0.02, textoVerde: false, clasePermitida: ['NECROMANCER'] },
    bastondehueso_2: { nombre: 'Baston de Hueso++', tipo: 'arma_magica', icono: 'bastondehueso_img', stats: { danoFisico: 16, danoOscuridad: 26, manaBonus: 60, nivelOscuridadReq: 20, bonusEsqueletos: 2, bonusAliados: 3, velocidad: 0 }, calidad: '++', dropChance: 0.01, textoVerde: false, clasePermitida: ['NECROMANCER'] },
    bastondehueso_3: { nombre: 'Baston de Hueso+++', tipo: 'arma_magica', icono: 'bastondehueso_img', stats: { danoFisico: 22, danoOscuridad: 36, manaBonus: 85, nivelOscuridadReq: 30, bonusEsqueletos: 3, bonusAliados: 4, velocidad: 0 }, calidad: '+++', dropChance: 0.003, textoVerde: true, clasePermitida: ['NECROMANCER'] },
    bastondehuesoleg: { nombre: 'Baston de Hueso Legendario', tipo: 'arma_magica', icono: 'bastondehuesoleg_img', stats: { danoFisico: 35, danoOscuridad: 75, manaBonus: 200, nivelOscuridadReq: 50, bonusEsqueletos: 10, bonusAliados: 5, velocidad: -5 }, calidad: 'LEGENDARIA', dropChance: 0.0005, textoDorado: true, lootIndicator: 'yellow', clasePermitida: ['NECROMANCER'] },
    // ═══ COLLARES DE DEFENSA ELEMENTAL (6 elementos × 3 tiers) ═══
    collar_fuego_1: { nombre: 'Collar de Fuego+', tipo: 'collar', icono: 'collar_fuego_img', stats: { defFuego: 15 }, calidad: '+', dropChance: 0.05, textoVerde: false },
    collar_fuego_2: { nombre: 'Collar de Fuego++', tipo: 'collar', icono: 'collar_fuego_img', stats: { defFuego: 30 }, calidad: '++', dropChance: 0.02, textoVerde: false },
    collar_fuego_3: { nombre: 'Collar de Fuego+++', tipo: 'collar', icono: 'collar_fuego_img', stats: { defFuego: 50 }, calidad: '+++', dropChance: 0.005, textoVerde: true },
    collar_agua_1: { nombre: 'Collar de Agua+', tipo: 'collar', icono: 'collar_agua_img', stats: { defAgua: 15 }, calidad: '+', dropChance: 0.05, textoVerde: false },
    collar_agua_2: { nombre: 'Collar de Agua++', tipo: 'collar', icono: 'collar_agua_img', stats: { defAgua: 30 }, calidad: '++', dropChance: 0.02, textoVerde: false },
    collar_agua_3: { nombre: 'Collar de Agua+++', tipo: 'collar', icono: 'collar_agua_img', stats: { defAgua: 50 }, calidad: '+++', dropChance: 0.005, textoVerde: true },
    collar_viento_1: { nombre: 'Collar de Viento+', tipo: 'collar', icono: 'collar_viento_img', stats: { defViento: 15 }, calidad: '+', dropChance: 0.05, textoVerde: false },
    collar_viento_2: { nombre: 'Collar de Viento++', tipo: 'collar', icono: 'collar_viento_img', stats: { defViento: 30 }, calidad: '++', dropChance: 0.02, textoVerde: false },
    collar_viento_3: { nombre: 'Collar de Viento+++', tipo: 'collar', icono: 'collar_viento_img', stats: { defViento: 50 }, calidad: '+++', dropChance: 0.005, textoVerde: true },
    collar_rayo_1: { nombre: 'Collar de Rayo+', tipo: 'collar', icono: 'collar_rayo_img', stats: { defRayo: 15 }, calidad: '+', dropChance: 0.05, textoVerde: false },
    collar_rayo_2: { nombre: 'Collar de Rayo++', tipo: 'collar', icono: 'collar_rayo_img', stats: { defRayo: 30 }, calidad: '++', dropChance: 0.02, textoVerde: false },
    collar_rayo_3: { nombre: 'Collar de Rayo+++', tipo: 'collar', icono: 'collar_rayo_img', stats: { defRayo: 50 }, calidad: '+++', dropChance: 0.005, textoVerde: true },
    collar_luz_1: { nombre: 'Collar de Luz+', tipo: 'collar', icono: 'collar_luz_img', stats: { defLuz: 15 }, calidad: '+', dropChance: 0.05, textoVerde: false },
    collar_luz_2: { nombre: 'Collar de Luz++', tipo: 'collar', icono: 'collar_luz_img', stats: { defLuz: 30 }, calidad: '++', dropChance: 0.02, textoVerde: false },
    collar_luz_3: { nombre: 'Collar de Luz+++', tipo: 'collar', icono: 'collar_luz_img', stats: { defLuz: 50 }, calidad: '+++', dropChance: 0.005, textoVerde: true },
    collar_oscuridad_1: { nombre: 'Collar de Oscuridad+', tipo: 'collar', icono: 'collar_oscuridad_img', stats: { defOscuridad: 15 }, calidad: '+', dropChance: 0.05, textoVerde: false },
    collar_oscuridad_2: { nombre: 'Collar de Oscuridad++', tipo: 'collar', icono: 'collar_oscuridad_img', stats: { defOscuridad: 30 }, calidad: '++', dropChance: 0.02, textoVerde: false },
    collar_oscuridad_3: { nombre: 'Collar de Oscuridad+++', tipo: 'collar', icono: 'collar_oscuridad_img', stats: { defOscuridad: 50 }, calidad: '+++', dropChance: 0.005, textoVerde: true }
};

function generarArboles() { arboles = []; for (let i = 0; i < 15; i++) { arboles.push({ id: 'arbol_' + i, x: Math.random() * 2800 + 100, y: Math.random() * 2800 + 100, activo: true, tipo: 'pino_con_nieve' }); } }
function generarRocas() { rocas = []; for (let i = 0; i < CONFIG.ROCAS.CANTIDAD_INICIAL; i++) { rocas.push({ id: 'roca_' + i, x: Math.random() * 2800 + 100, y: Math.random() * 2800 + 100, activo: true, mapa: 'principal' }); } }
function generarMinas() { minas = []; for (let i = 0; i < CONFIG.MINAS.CANTIDAD_INICIAL; i++) { minas.push({ id: 'mina_' + i, x: Math.random() * 2800 + 100, y: Math.random() * 2800 + 100, activo: true, mapa: 'principal' }); } }
function generarEsqueletosIniciales() { esqueletos = []; for (let i = 0; i < 100; i++) { const pos = posicionSpawnEnemigo(); esqueletos.push({ id: 'esqueleto_' + (nextSkeletonId++), x: pos.x, y: pos.y, hp: CONFIG.SKELETON.MAX_HP, maxHp: CONFIG.SKELETON.MAX_HP, isAlive: true, isAlly: false, ownerId: null, targetId: null, targetType: null, dir: 'Abajo', attackCooldown: 0, damageBonus: 0, baseDamage: CONFIG.SKELETON.ATTACK_DAMAGE, attackers: [], aturdido: false, mapa: 'principal' }); } return esqueletos; }
function posicionSpawnElemental() {
    for (let i = 0; i < 60; i++) {
        const x = 140 + Math.random() * 2720;
        const y = 140 + Math.random() * 2720;
        if (Math.hypot(x - 1500, y - 2700) < 760) continue;
        if (Math.hypot(x - 1500, y - 2500) < 520) continue;
        return { x, y };
    }
    return { x: 300 + Math.random() * 2400, y: 300 + Math.random() * 1700 };
}

function generarElementales() {
    elementales = [];
    for (let i = 0; i < CONFIG.ELEMENTAL.CANTIDAD; i++) {
        const pos = posicionSpawnElemental();
        elementales.push({
            id: 'elemental_' + (nextElementalId++),
            x: pos.x, y: pos.y,
            hp: CONFIG.ELEMENTAL.MAX_HP, maxHp: CONFIG.ELEMENTAL.MAX_HP,
            isAlive: true, dir: 'Abajo', isMoving: false, estado: 'idle',
            attackCooldown: 0, castCooldown: 2500 + Math.random() * 3500,
            attackers: [], ultimoAtacanteId: null, mapa: 'nevado'
        });
    }
}
function generarInvocadores() { invocadores = []; for (let i = 0; i < CONFIG.INVOCADOR.CANTIDAD; i++) { const pos = posicionSpawnEnemigo(); invocadores.push({ id: 'invocador_' + (nextInvocadorId++), x: pos.x, y: pos.y, hp: CONFIG.INVOCADOR.MAX_HP, maxHp: CONFIG.INVOCADOR.MAX_HP, isAlive: true, dir: 'Abajo', estado: 'idle', attackCooldown: 0, furiaCooldown: 0, furiaActiva: false, furiaFin: 0, golpesRecibidos: [], escapeInicio: 0, teleportDestino: null, mapa: 'principal', esInvocador: true, velActual: CONFIG.INVOCADOR.SPEED, atacandoMelee: false, ultimoAtaqueMelee: 0 }); } console.log(`âœ… ${invocadores.length} invocadores generados`); }

function buscarObjetivo(e) { const ahora = Date.now(); if (e.ultimoAtacante && e.ultimoAtacanteId && ahora - e.ultimoAtacante < 3000) { let atacante = players[e.ultimoAtacanteId] || esqueletos.find(s => s.id === e.ultimoAtacanteId) || (demonlord.id === e.ultimoAtacanteId ? demonlord : null) || invocadores.find(i => i.id === e.ultimoAtacanteId); if (atacante && atacante.isAlive !== false) { return { closest: atacante, closestDist: getDistance(e.x, e.y, atacante.x, atacante.y), closestType: 'aggro' }; } } let closest = null, closestDist = Infinity, closestType = null; for (let id in players) { let p = players[id]; if (p && p.isAlive && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') { let d = getDistance(e.x, e.y, p.x, p.y); if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = p; closestType = 'player'; } } } for (let oe of esqueletos) { if (oe.isAlive && oe.isAlly && oe.id !== e.id) { let d = getDistance(e.x, e.y, oe.x, oe.y); if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = oe; closestType = 'ally_skeleton'; } } } // NUEVO: buscar guardias como objetivo
        for (const g of guardiasNPC.guardias) {
          if (g.estado === 'DEAD') continue;
          let d = getDistance(e.x, e.y, g.x, g.y);
          if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) {
            closestDist = d;
            closest = g;
            closestType = 'guardia';
          }
        }
        if (demonlord && demonlord.isAlive) { let d = getDistance(e.x, e.y, demonlord.x, demonlord.y); if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = demonlord; closestType = 'demonlord'; } } return { closest, closestDist, closestType }; }


function buscarObjetivoAliado(e) { const ahora = Date.now(); if (e.ultimoAtacante && e.ultimoAtacanteId && ahora - e.ultimoAtacante < 3000) { let atacante = esqueletos.find(s => s.id === e.ultimoAtacanteId && !s.isAlly) || (demonlord.id === e.ultimoAtacanteId ? demonlord : null) || invocadores.find(i => i.id === e.ultimoAtacanteId); if (atacante && atacante.isAlive !== false) { return { closest: atacante, closestDist: getDistance(e.x, e.y, atacante.x, atacante.y) }; } } let closest = null, closestDist = Infinity, closestType = null; for (let oe of esqueletos) { if (oe.isAlive && !oe.isAlly && oe.id !== e.id) { let d = getDistance(e.x, e.y, oe.x, oe.y); if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = oe; } } } // NUEVO: buscar guardias como objetivo
        for (const g of guardiasNPC.guardias) {
          if (g.estado === 'DEAD') continue;
          let d = getDistance(e.x, e.y, g.x, g.y);
          if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) {
            closestDist = d;
            closest = g;
            closestType = 'guardia';
          }
        }
        if (demonlord && demonlord.isAlive) { let d = getDistance(e.x, e.y, demonlord.x, demonlord.y); if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = demonlord; } } for (let inv of invocadores) { if (inv.isAlive) { let d = getDistance(e.x, e.y, inv.x, inv.y); if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = inv; } } } return { closest, closestDist }; }

function invocarEsqueletosDelInvocador(invocadorId) { const inv = invocadores.find(i => i.id === invocadorId); if (!inv || !inv.isAlive) return; const propios = esqueletos.filter(e => e.isAlive && e.ownerId === inv.id); if (propios.length >= CONFIG.INVOCADOR.MAX_SKELETONS) return; const faltantes = CONFIG.INVOCADOR.MAX_SKELETONS - propios.length; const aInvocar = Math.min(CONFIG.INVOCADOR.SUMMON_BATCH, faltantes); for (let i = 0; i < aInvocar; i++) { const id = 'esqueleto_' + (nextSkeletonId++); let x = inv.x, y = inv.y; for (let intento = 0; intento < 12; intento++) { const angulo = Math.random() * Math.PI * 2; const dist = 40 + Math.random() * (CONFIG.INVOCADOR.SUMMON_RADIUS - 40); x = Math.min(Math.max(inv.x + Math.cos(angulo) * dist, 50), 2950); y = Math.min(Math.max(inv.y + Math.sin(angulo) * dist, 50), 2950); if (!estaEnCiudadSpawn(x, y)) break; } if (estaEnCiudadSpawn(x, y)) { const posFuera = posicionSpawnEnemigo(); x = posFuera.x; y = posFuera.y; } const nuevoEsq = { id: id, x: x, y: y, hp: CONFIG.SKELETON.MAX_HP, maxHp: CONFIG.SKELETON.MAX_HP, isAlive: true, isAlly: false, ownerId: inv.id, targetId: null, targetType: null, dir: 'Abajo', attackCooldown: 0, damageBonus: 0, baseDamage: CONFIG.SKELETON.ATTACK_DAMAGE, attackers: [], aturdido: false, mapa: 'principal', speedBonus: 0, esInvocado: true, ultimoAtacante: 0, ultimoAtacanteId: null }; esqueletos.push(nuevoEsq); io.emit('esqueletoNew', { id: id, x: x, y: y }); } io.emit('invocadorAttack', { id: inv.id, dir: inv.dir }); }

function activarFuriaInvocador(invocadorId) { const inv = invocadores.find(i => i.id === invocadorId); if (!inv || !inv.isAlive || inv.furiaActiva) return; const misEsq = esqueletos.filter(e => e.isAlive && e.ownerId === inv.id); if (misEsq.length < CONFIG.INVOCADOR.FURIA_MIN_SKELETONS) return; const ahora = Date.now(); if (ahora - inv.furiaCooldown < CONFIG.INVOCADOR.FURIA_COOLDOWN) return; inv.furiaActiva = true; inv.furiaFin = ahora + CONFIG.INVOCADOR.FURIA_DURATION; inv.furiaCooldown = ahora; const cant = misEsq.length; const bonusDano = cant * CONFIG.INVOCADOR.FURIA_DAMAGE_PER_SKELETON; const bonusVel = cant * CONFIG.INVOCADOR.FURIA_SPEED_PER_SKELETON; misEsq.forEach(e => { e.damageBonus = Math.floor(CONFIG.SKELETON.ATTACK_DAMAGE * bonusDano); e.speedBonus = bonusVel; }); io.emit('invocadorFuria', { invocadorId: inv.id, esqueletosIds: misEsq.map(e => e.id), bonusDano: bonusDano, bonusVel: bonusVel, duracion: 10 }); }

function desactivarFuriaInvocador(invocadorId) { const inv = invocadores.find(i => i.id === invocadorId); if (!inv || !inv.furiaActiva) return; inv.furiaActiva = false; esqueletos.filter(e => e.ownerId === inv.id).forEach(e => { e.damageBonus = 0; e.speedBonus = 0; }); io.emit('invocadorFuriaEnd', { invocadorId: inv.id }); }

function teletransportarInvocador(invocadorId) { const inv = invocadores.find(i => i.id === invocadorId); if (!inv || !inv.isAlive) return; const atacanteCercano = players[inv.ultimoAtacanteId]; let cx = inv.x, cy = inv.y; if (atacanteCercano && atacanteCercano.isAlive) { cx = atacanteCercano.x; cy = atacanteCercano.y; } let nuevoX, nuevoY, intentos = 0, valido = false; while (!valido && intentos < 20) { intentos++; const angulo = Math.random() * Math.PI * 2; const dist = CONFIG.INVOCADOR.TELEPORT_MIN_DIST + Math.random() * (CONFIG.INVOCADOR.TELEPORT_MAX_DIST - CONFIG.INVOCADOR.TELEPORT_MIN_DIST); nuevoX = Math.min(Math.max(cx + Math.cos(angulo) * dist, 100), 2900); nuevoY = Math.min(Math.max(cy + Math.sin(angulo) * dist, 100), 2900); if (!colisionaConObjeto(nuevoX, nuevoY, 50) && !estaEnCiudadSpawn(nuevoX, nuevoY)) valido = true; } if (!valido) { const posTele = posicionSpawnEnemigo(); nuevoX = posTele.x; nuevoY = posTele.y; } inv.x = nuevoX; inv.y = nuevoY; inv.golpesRecibidos = []; inv.ultimoAtacante = 0; inv.ultimoAtacanteId = null; inv.estado = 'reaparecer'; io.emit('invocadorTeleportEnd', { id: inv.id, x: inv.x, y: inv.y }); }

function daniarInvocador(invocadorId, danio, atacanteId) { const inv = invocadores.find(i => i.id === invocadorId); if (!inv || !inv.isAlive) return; const ahora = Date.now(); inv.golpesRecibidos.push(ahora); inv.golpesRecibidos = inv.golpesRecibidos.filter(t => ahora - t < CONFIG.INVOCADOR.HIT_WINDOW); inv.ultimoAtacante = ahora; inv.ultimoAtacanteId = atacanteId; inv.hp = Math.max(0, inv.hp - danio); io.emit('enemyDamaged', { id: inv.id, x: inv.x, y: inv.y, dmg: danio }); if (inv.hp <= 0) { inv.isAlive = false; inv.furiaActiva = false; esqueletos.filter(e => e.ownerId === inv.id).forEach(e => { e.damageBonus = 0; e.speedBonus = 0; }); const oro = CONFIG.INVOCADOR.DROP_ORO.min + Math.floor(Math.random() * (CONFIG.INVOCADOR.DROP_ORO.max - CONFIG.INVOCADOR.DROP_ORO.min + 1)); io.emit('crearMonedaServidor', { x: inv.x, y: inv.y, cantidad: aplicarOroExtra(atacanteId, oro) }); if (Math.random() < 0.5) io.emit('dropPocion', { x: inv.x + 20, y: inv.y, tipo: 'hp', cantidad: CONFIG.INVOCADOR.DROP_POCION_HP }); if (Math.random() < 0.5) io.emit('dropPocion', { x: inv.x - 20, y: inv.y, tipo: 'mana', cantidad: CONFIG.INVOCADOR.DROP_POCION_MANA }); if (Math.random() < CONFIG.INVOCADOR.DROP_ITEM_RARO) { const items = ['espada_2', 'escudo_2', 'armadura_2']; dropearItem(inv.x, inv.y + 30, items[Math.floor(Math.random() * items.length)]); } if (Math.random() < 0.0005) dropearItem(inv.x + 40, inv.y + 50, 'bastondesangreleg'); if (Math.random() < 0.25) dropearItem(inv.x - 40, inv.y + 50, 'bastondehueso'); if (Math.random() < 0.15) dropearItem(inv.x - 20, inv.y + 60, 'bastondehueso_1'); if (Math.random() < 0.08) dropearItem(inv.x, inv.y + 70, 'bastondehueso_2'); if (Math.random() < 0.04) dropearItem(inv.x + 20, inv.y + 80, 'bastondehueso_3'); if (Math.random() < 0.01) dropearItem(inv.x + 40, inv.y + 90, 'bastondehuesoleg'); darExpAJugadorYEquipo(atacanteId, CONFIG.INVOCADOR.EXP); const ligaInv = getLigaDeJugador(atacanteId); if (ligaInv) aportarProgresoMision(ligaInv, 'matar_invocadores', 1); io.emit('invocadorDeath', { id: inv.id, x: inv.x, y: inv.y }); setTimeout(() => { inv.hp = CONFIG.INVOCADOR.MAX_HP; inv.isAlive = true; const posInv = posicionSpawnEnemigo(); inv.x = posInv.x; inv.y = posInv.y; inv.golpesRecibidos = []; inv.estado = 'idle'; inv.furiaActiva = false; inv.ultimoAtacante = 0; inv.ultimoAtacanteId = null; io.emit('invocadorNew', { id: inv.id, x: inv.x, y: inv.y }); }, CONFIG.INVOCADOR.RESPAWN_TIME); return; } if (inv.golpesRecibidos.length >= CONFIG.INVOCADOR.HIT_THRESHOLD && inv.estado !== 'huir' && inv.estado !== 'escapar' && inv.estado !== 'reaparecer') { inv.estado = 'huir'; inv.escapeInicio = ahora; inv.golpesRecibidos = []; io.emit('invocadorEscape', { id: inv.id }); } }

function dropearItem(x, y, itemId) { 
    const item = ITEMS_DATA[itemId]; 
    if (!item) return; 
    // â•â•â• FIX: Si la posicion esta muy cerca de una mina, alejar el drop â•â•â•
    for (let intento = 0; intento < 5; intento++) {
        if (!colisionaConObjeto(x, y, 25)) break;  // posicion libre
        // Alejar en direccion aleatoria
        const ang = Math.random() * Math.PI * 2;
        const dist = 50 + Math.random() * 50;
        x += Math.cos(ang) * dist;
        y += Math.sin(ang) * dist;
    }
    // â•â•â• FIX: Emitir TODOS los campos (reemplaza el "..." invalido) â•â•â•
    io.emit('dropItem', { 
        x, 
        y, 
        itemId, 
        nombre: item.nombre, 
        tipo: item.tipo, 
        icono: item.icono, 
        stats: item.stats, 
        calidad: item.calidad || '', 
        textoVerde: item.textoVerde || false, 
        textoDorado: item.textoDorado || false, 
        lootIndicator: item.lootIndicator || 'white' 
    }); 
}
function generarLootCofre(tipoCofre) { const loot = []; const EL_COLLAR = ['fuego','agua','viento','rayo','luz','oscuridad']; const TABLAS = { comun: { vacio: 0.10, oroProb: 0.60, oroMin: 1000, oroMax: 8000, collar1: 0.10, collar2: 0.04, collar3: 0.015, item1: 0.30, item2: 0.12, item3: 0.03, pocion: 0.40, matMult: 1.0, cantMult: 1 }, poco_comun: { vacio: 0.02, oroProb: 0.90, oroMin: 3000, oroMax: 20000, collar1: 0.18, collar2: 0.09, collar3: 0.04, item1: 0.40, item2: 0.25, item3: 0.10, pocion: 0.60, matMult: 1.5, cantMult: 2 }, raro: { vacio: 0, oroProb: 1, oroMin: 8000, oroMax: 40000, collar1: 0.30, collar2: 0.18, collar3: 0.09, item1: 0.50, item2: 0.40, item3: 0.20, pocion: 0.80, matMult: 2.0, cantMult: 3 }, legendario: { vacio: 0, oroProb: 1, oroMin: 20000, oroMax: 100000, collar1: 0.50, collar2: 0.35, collar3: 0.20, item1: 0.60, item2: 0.55, item3: 0.45, pocion: 1, matMult: 3.0, cantMult: 4 } }; const cfg = TABLAS[tipoCofre] || TABLAS.comun; const mult = cfg.cantMult || 1; if (Math.random() < cfg.vacio) { loot.push({ tipo: 'vacio' }); return loot; } if (Math.random() < cfg.collar1) loot.push({ tipo: 'item', id: 'collar_' + EL_COLLAR[Math.floor(Math.random() * 6)] + '_1' }); if (Math.random() < cfg.collar2) loot.push({ tipo: 'item', id: 'collar_' + EL_COLLAR[Math.floor(Math.random() * 6)] + '_2' }); if (Math.random() < cfg.collar3) loot.push({ tipo: 'item', id: 'collar_' + EL_COLLAR[Math.floor(Math.random() * 6)] + '_3' }); if (Math.random() < cfg.oroProb) loot.push({ tipo: 'oro', cantidad: Math.floor(Math.random() * (cfg.oroMax - cfg.oroMin)) + cfg.oroMin }); if (Math.random() < cfg.item1) { const items = ['armadura_1', 'espada_1', 'escudo_1', 'hachadehierro_1', 'escudo_espejo_1', 'anillo_cura_1']; loot.push({ tipo: 'item', id: items[Math.floor(Math.random() * items.length)] }); } if (Math.random() < cfg.item2) { const items = ['armadura_2', 'espada_2', 'escudo_2', 'hachadehierro_2', 'escudo_espejo_2', 'anillo_cura_2']; loot.push({ tipo: 'item', id: items[Math.floor(Math.random() * items.length)] }); } if (Math.random() < cfg.item3) { const items = ['armadura_3', 'espada_3', 'escudo_3', 'hachadehierro_3', 'escudo_espejo_3', 'anillo_cura_3']; loot.push({ tipo: 'item', id: items[Math.floor(Math.random() * items.length)] }); } if (Math.random() < cfg.pocion) loot.push({ tipo: 'pocion', clase: 'hp', cantidad: (Math.floor(Math.random() * 15) + 1) * mult }); if (Math.random() < cfg.pocion) loot.push({ tipo: 'pocion', clase: 'mana', cantidad: (Math.floor(Math.random() * 15) + 1) * mult }); if (Math.random() < Math.min(1, 0.30 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'hierro', cantidad: (Math.floor(Math.random() * 16) + 5) * mult }); if (Math.random() < Math.min(1, 0.20 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'acero', cantidad: (Math.floor(Math.random() * 13) + 3) * mult }); if (Math.random() < Math.min(1, 0.35 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'cobre', cantidad: (Math.floor(Math.random() * 21) + 5) * mult }); if (Math.random() < Math.min(1, 0.25 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'plata', cantidad: (Math.floor(Math.random() * 13) + 3) * mult }); if (Math.random() < Math.min(1, 0.10 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'mithril', cantidad: (Math.floor(Math.random() * 10) + 1) * mult }); if (Math.random() < Math.min(1, 0.05 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'titanio', cantidad: (Math.floor(Math.random() * 5) + 1) * mult }); if (Math.random() < Math.min(1, 0.02 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'adamantium', cantidad: (Math.floor(Math.random() * 3) + 1) * mult }); return loot; }

function contarLlavesJugador(socketId, idLlave) {
    const inv = inventariosJugadores[socketId];
    if (!inv || !Array.isArray(inv.items)) return 0;
    return inv.items.reduce((total, it) => total + ((it && it.id === idLlave) ? (it.cantidad || 1) : 0), 0);
}
function consumirLlaveJugador(socketId, idLlave) {
    const inv = inventariosJugadores[socketId];
    if (!inv || !Array.isArray(inv.items)) return false;
    const item = inv.items.find(it => it && it.id === idLlave && (it.cantidad || 0) > 0);
    if (!item) return false;
    item.cantidad -= 1;
    if (item.cantidad <= 0) inv.items = inv.items.filter(it => it !== item);
    return true;
}

function tieneHachaLegendaria(jugador) { if (!jugador) return false; const armaId = jugador.equipamiento?.arma; if (armaId && armaId.includes('hachadehierroleg')) return true; const inventario = inventariosJugadores[jugador.id]; if (inventario && inventario.items) { const itemArma = inventario.items.find(i => i.id === armaId); if (itemArma && (itemArma.idBase === 'hachadehierroleg' || (itemArma.id && itemArma.id.includes('hachadehierroleg')) || itemArma.nombre === 'Hacha Legendaria')) return true; } return false; }

function colisionaConObjeto(x, y, radio) { 
    // â•â•â• FIX: Solo bloquear si te moves HACIA la mina, no si ya estas cerca â•â•â•
    // (evita que el server te devuelva a la posicion vieja cuando estas al lado de una mina)
    for (let mina of minas) { 
        if (!mina.activo) continue;
        const dist = getDistance(x, y, mina.x, mina.y);
        // Bloquear al entrar al radio VISIBLE de la mina (32px), no antes
        if (dist < radio + 12) {
            // Pero si el jugador ya estaba cerca y solo se mueve tangencialmente, permitir
            // (esto lo maneja el que llama, aca solo bloqueamos)
            return true;
        }
    } 
    if (colisionaConMuro(x, y, radio)) return true;
    return false; 
}

function getVelocidadEsqueleto(e) { for (let id in esqueletosEnAuraSacrificio) { if (esqueletosEnAuraSacrificio[id] && esqueletosEnAuraSacrificio[id].includes(e.id)) { return CONFIG.SKELETON.SPEED * 0.85; } } return CONFIG.SKELETON.SPEED; }

// ═══ PERF: no reemitir posicion/direccion si no cambio (evita ~1000 msgs/s de esqueletos quietos) ═══
function emitirMovEsqueleto(e, isMoving, congelado) {
    const prev = e._netMov;
    const ahora = Date.now();
    if (prev && prev.x === e.x && prev.y === e.y && prev.dir === e.dir && prev.isMoving === !!isMoving && (ahora - prev.t) < 1000) return;
    e._netMov = { x: e.x, y: e.y, dir: e.dir, isMoving: !!isMoving, t: ahora };
    const msg = { id: e.id, x: e.x, y: e.y, dir: e.dir, isMoving: !!isMoving };
    if (congelado) msg.congelado = true;
    io.emit('esqueletoMoved', msg);
}

function moverEsqueletoHaciaObjetivo(e, objetivo) {
    const dx = objetivo.x - e.x, dy = objetivo.y - e.y, dist = Math.hypot(dx, dy);
    if (dist < 35) return;
    if (estaEnZonaSegura(objetivo.x, objetivo.y)) return;
    const velE = getVelocidadEsqueleto(e);
    const moveX = (dx / dist) * velE, moveY = (dy / dist) * velE;
    let newX = Math.min(Math.max(e.x + moveX, 50), 2950), newY = Math.min(Math.max(e.y + moveY, 50), 2950);
    if (colisionaConObjeto(newX, newY, 20)) {
        newX = Math.min(Math.max(e.x + moveX, 50), 2950); newY = e.y;
        if (!colisionaConObjeto(newX, newY, 20)) { e.x = newX; e.y = newY; e.dir = dx > 0 ? 'Derecha' : 'Izquierda'; emitirMovEsqueleto(e, true); return; }
        newX = e.x; newY = Math.min(Math.max(e.y + moveY, 50), 2950);
        if (!colisionaConObjeto(newX, newY, 20)) { e.x = newX; e.y = newY; e.dir = dy > 0 ? 'Abajo' : 'Arriba'; emitirMovEsqueleto(e, true); return; }
        emitirMovEsqueleto(e, false);
        return;
    }
    e.x = newX; e.y = newY;
    if (Math.abs(dx) > Math.abs(dy)) e.dir = dx > 0 ? 'Derecha' : 'Izquierda'; else e.dir = dy > 0 ? 'Abajo' : 'Arriba';
    emitirMovEsqueleto(e, true);
}
function aplicarCongelamiento(objetivoId, duracionMs, atacanteId = null, skillId = null) {
    estadosCongelados[objetivoId] = { fin: Date.now() + duracionMs, atacanteId, skillId };
    const esqueleto = esqueletos.find(e => e.id === objetivoId && e.isAlive);
    if (esqueleto) {
        esqueleto.congelado = true;
        io.emit('esqueletoMoved', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y, dir: esqueleto.dir, isMoving: false, congelado: true });
    }
    if (objetivoId === 'demonlord' && demonlord.isAlive) {
        demonlord.congelado = true;
        io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false, congelado: true });
    }
    const inv = invocadores.find(i => i.id === objetivoId && i.isAlive);
    if (inv) {
        inv.congelado = true;
        io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle', congelado: true });
    }
    io.emit('congelamientoAplicado', { objetivoId, duracionMs, atacanteId, skillId });
}

function estaCongelado(objetivoId) {
    const e = estadosCongelados[objetivoId];
    if (!e) return false;
    if (Date.now() >= e.fin) {
        delete estadosCongelados[objetivoId];
        const esq = esqueletos.find(x => x.id === objetivoId);
        if (esq) esq.congelado = false;
        if (objetivoId === 'demonlord') demonlord.congelado = false;
        const inv = invocadores.find(i => i.id === objetivoId);
        if (inv) inv.congelado = false;
        return false;
    }
    return true;
}


function aplicarQuemadura(objetivoId, danoFuegoTotal, duracionSegundos = 5) { if (!estadosAlterados[objetivoId]) estadosAlterados[objetivoId] = {}; const danioPorTick = Math.floor(danoFuegoTotal * 0.1); estadosAlterados[objetivoId].quemadura = { danio: danioPorTick, fin: Date.now() + (duracionSegundos * 1000) }; let ox = 0, oy = 0; const obj = esqueletos.find(e => e.id === objetivoId); if (obj) { ox = obj.x; oy = obj.y; } else if (objetivoId === 'demonlord') { ox = demonlord.x; oy = demonlord.y; } io.emit('enemyDamaged', { id: objetivoId, x: ox, y: oy, dmg: danioPorTick, tipo: 'quemadura' }); }

function aplicarAturdimiento(objetivoId, duracionSegundos = 5) { if (!estadosAlterados[objetivoId]) estadosAlterados[objetivoId] = {}; estadosAlterados[objetivoId].aturdimiento = { fin: Date.now() + (duracionSegundos * 1000) }; const esqueleto = esqueletos.find(e => e.id === objetivoId && e.isAlive); if (esqueleto) { esqueleto.aturdido = true; io.emit('esqueletoMoved', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y, dir: esqueleto.dir, isMoving: false }); } if (objetivoId === 'demonlord' && demonlord.isAlive) { demonlord.aturdido = true; io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false }); } }
function registrarMuerteDemonlord() { const lista = (demonlord.attackers && demonlord.attackers.length > 0) ? demonlord.attackers : []; lista.forEach(a => { const liga = getLigaDeJugador(a); if (liga) aportarProgresoMision(liga, 'matar_demonlord', 1); }); }
function daniarEsqueleto(esqueleto, atacanteId, danio, elemento = null) { if (!esqueleto || !esqueleto.isAlive) return; esqueleto.ultimoAtacante = Date.now(); esqueleto.ultimoAtacanteId = atacanteId; const jugador = players[atacanteId]; if (esqueleto.esEvento && jugador) cofreMalditoEvento.participantes.add(atacanteId); if (jugador && elemento === 'fuego') { const armaId = jugador.equipamiento?.arma; if (armaId) { const inv = inventariosJugadores[atacanteId]; if (inv) { const arma = inv.items.find(i => i.id === armaId); if (arma && (arma.idBase === 'bastondefuegoleg' || arma.nombre === 'Baston de Fuego Legendario')) { if (Math.random() < 0.15) { const danoFuegoTotal = (jugador.stats?.atqFuego || 0) + 500; aplicarQuemadura(esqueleto.id, danoFuegoTotal, 5); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${jugador.name} aplico QUEMADURA!` }); } } } } } if (jugador && elemento === 'luz') { const armaId = jugador.equipamiento?.arma; if (armaId) { const inv = inventariosJugadores[atacanteId]; if (inv) { const arma = inv.items.find(i => i.id === armaId); if (arma && (arma.idBase === 'bastonderayoleg' || arma.nombre === 'Baston de Rayo Legendario')) { if (Math.random() < 0.15) { aplicarAturdimiento(esqueleto.id, 5); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${jugador.name} aplico ATURDIMIENTO!` }); } } } } } if (jugador && jugador.stats && jugador.stats.brutalidad > 0) { const knockback = 5 + (jugador.stats.brutalidad || 0) * 1.5; const angle = Math.atan2(esqueleto.y - jugador.y, esqueleto.x - jugador.x); esqueleto.x = Math.min(Math.max(esqueleto.x + Math.cos(angle) * knockback, 50), 2950); esqueleto.y = Math.min(Math.max(esqueleto.y + Math.sin(angle) * knockback, 50), 2950); io.emit('esqueletoMoved', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y, dir: esqueleto.dir, isMoving: true }); } if (!esqueleto.attackers) esqueleto.attackers = []; if (!esqueleto.attackers.includes(atacanteId)) esqueleto.attackers.push(atacanteId); esqueleto.hp = Math.max(0, esqueleto.hp - danio); io.emit('enemyDamaged', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y, dmg: danio, hp: esqueleto.hp, maxHp: esqueleto.maxHp || CONFIG.SKELETON.MAX_HP }); if (esqueleto.hp <= 0) { esqueleto.isAlive = false; esqueleto.yaCosechado = false; esqueletos.forEach(o => { if (o.isAlive && o.targetId === esqueleto.id) { o.targetId = null; o.targetType = null; } }); if (players[atacanteId] && players[atacanteId].className === 'BARBARO') io.emit('barbaroAsesinato', { playerId: atacanteId }); const muertePorGuardia = guardiasNPC.guardias.some(g => g.id === atacanteId); if (!muertePorGuardia) { if (Math.random() < 0.1) io.emit('dropPocion', { x: esqueleto.x, y: esqueleto.y, tipo: Math.random() < 0.5 ? 'hp' : 'mana', cantidad: 1 }); const dropRand = Math.random(); let dropObtenido = false; for (const [id, data] of Object.entries(ITEMS_DATA)) { if (id !== 'hachadehierroleg' && id !== 'bastondefuegoleg' && id !== 'bastonderayoleg' && id !== 'bastondesangreleg' && dropRand < data.dropChance && !dropObtenido) { dropearItem(esqueleto.x, esqueleto.y, id); dropObtenido = true; } } } if (!muertePorGuardia) { if (esqueleto.attackers && esqueleto.attackers.length > 0) esqueleto.attackers.forEach(a => darExpAJugadorYEquipo(a, CONFIG.SKELETON.EXP)); else darExpAJugadorYEquipo(atacanteId, CONFIG.SKELETON.EXP); } if (muertePorGuardia) esqueleto.attackers = []; io.emit('esqueletoDeath', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y, exp: muertePorGuardia ? 0 : CONFIG.SKELETON.EXP, attackers: esqueleto.attackers || [], porGuardia: muertePorGuardia, dir: esqueleto.dir || 'Abajo' }); if (!muertePorGuardia) { const atacantesEsq = (esqueleto.attackers && esqueleto.attackers.length > 0) ? esqueleto.attackers : [atacanteId]; atacantesEsq.forEach(a => { const liga = getLigaDeJugador(a); if (liga) aportarProgresoMision(liga, 'matar_esqueletos', 1); }); } setTimeout(() => { if (!esqueleto.isAlive && !esqueleto.isAlly && !esqueleto.esEvento) { esqueleto.isAlive = true; esqueleto.hp = CONFIG.SKELETON.MAX_HP; const posEsq = posicionSpawnEnemigo(); esqueleto.x = posEsq.x; esqueleto.y = posEsq.y; esqueleto.attackers = []; esqueleto.targetId = null; esqueleto.targetType = null; esqueleto.attackCooldown = 0; esqueleto.dir = 'Abajo'; esqueleto.aturdido = false; esqueleto.ultimoAtacante = 0; esqueleto.ultimoAtacanteId = null; io.emit('esqueletoNew', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y }); } }, CONFIG.SKELETON.RESPAWN_TIME); } }

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• FIN PARTE 1/3 â€” SERVIDOR â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• PARTE 2/3 â€” SERVIDOR: INICIO, INTERVALOS, IA â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

console.log("DEVILAND SERVIDOR INICIADO");
generarArboles();
generarRocas();
generarMinas();
generarEsqueletosIniciales();
generarElementales();
generarInvocadores();

generarPilares();   // â•â•â• NUEVO â•â•â•

console.log(`Mundo generado: ${arboles.length} arboles, ${rocas.length} rocas, ${minas.length} minas, ${esqueletos.length} esqueletos, ${elementales.length} elementales (Nevado)`);
console.log(`Pilares: ${pilares.length} | Ligas: ${Object.keys(ligas).length}`);

// ══════════════════════════════════════════════════════════════
// 🔮 EVENTO: COFRE MALDITO (100% servidor)
// ══════════════════════════════════════════════════════════════
function cofreMalditoProgramarAparecer(ms) {
    const ev = cofreMalditoEvento;
    if (ev.programado) clearTimeout(ev.programado);
    ev.programado = setTimeout(() => { ev.programado = null; cofreMalditoAparecer(); }, Math.max(5000, ms));
}

function cofreMalditoAparecer() {
    const ev = cofreMalditoEvento;
    if (ev.activo || ev.enCurso) return;
    let pos = posicionSpawnEnemigo();
    for (let i = 0; i < 40; i++) {
        if (!estaEnZonaSegura(pos.x, pos.y) && !estaEnCiudadSpawn(pos.x, pos.y) && getDistance(pos.x, pos.y, demonlord.x, demonlord.y) > 450) break;
        pos = posicionSpawnEnemigo();
    }
    ev.activo = true; ev.enCurso = false; ev.estado = 'aparicion';
    ev.x = Math.round(pos.x); ev.y = Math.round(pos.y);
    ev.fase = 0; ev.total = 0; ev.restantes = 0; ev.bossId = null; ev.bossMaxHp = 0;
    ev.iniciador = null; ev.nombreIniciador = null; ev.participantes = new Set();
    io.emit('cofreMalditoAparece', { x: ev.x, y: ev.y });
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: '🔮 Un Cofre Maldito ha aparecido en el mundo! Buscalo fuera de la ciudad.' });
    if (ev.timeoutAparicion) clearTimeout(ev.timeoutAparicion);
    ev.timeoutAparicion = setTimeout(() => {
        if (ev.activo && !ev.enCurso) {
            ev.activo = false; ev.estado = 'inactivo';
            io.emit('cofreMalditoDesaparece');
            io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'El Cofre Maldito se desvanecio sin ser abierto...' });
            cofreMalditoProgramarAparecer(CONFIG_COFRE_MALDITO.INTERVALO);
        }
    }, CONFIG_COFRE_MALDITO.DURACION_APARICION);
}

function cofreMalditoCrearEsqueleto(x, y, fase, esBoss, hpBoss) {
    const maxHp = esBoss ? Math.max(1, Math.floor(hpBoss || 1)) : CONFIG.SKELETON.MAX_HP;
    const e = {
        id: (esBoss ? 'cofre_maldito_boss_' : 'cofre_maldito_esq_') + (nextSkeletonId++),
        x: Math.min(2900, Math.max(100, x)), y: Math.min(2900, Math.max(100, y)),
        hp: maxHp, maxHp: maxHp,
        isAlive: true, isAlly: false, ownerId: null,
        targetId: null, targetType: null, dir: 'Abajo',
        attackCooldown: 0, damageBonus: 0, baseDamage: CONFIG.SKELETON.ATTACK_DAMAGE,
        attackers: [], aturdido: false, mapa: 'principal',
        esEvento: true, esEventoFase: fase, esBossEvento: !!esBoss, muerteTs: 0
    };
    esqueletos.push(e);
    if (!esBoss) io.emit('esqueletoNew', { id: e.id, x: e.x, y: e.y });
    return e;
}

function cofreMalditoSpawnFase() {
    const ev = cofreMalditoEvento;
    if (!ev.enCurso) return;
    const cfg = CONFIG_COFRE_MALDITO;
    ev.fase += 1;
    ev.estado = 'fase';
    ev.total = cfg.MOBS_BASE + (ev.fase - 1) * cfg.MOBS_POR_FASE;
    ev.restantes = ev.total;
    for (let i = 0; i < ev.total; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 150 + Math.random() * 230;
        cofreMalditoCrearEsqueleto(ev.x + Math.cos(ang) * dist, ev.y + Math.sin(ang) * dist, ev.fase, false);
    }
    io.emit('cofreMalditoFase', { fase: ev.fase, restantes: ev.restantes, total: ev.total });
}

function cofreMalditoSpawnBoss() {
    const ev = cofreMalditoEvento;
    if (!ev.enCurso) return;
    const n = Math.max(1, ev.participantes.size + (ev.iniciador ? 1 : 0));
    const hp = CONFIG_COFRE_MALDITO.BOSS_HP_BASE + (n - 1) * CONFIG_COFRE_MALDITO.BOSS_HP_POR_JUGADOR;
    const boss = cofreMalditoCrearEsqueleto(ev.x + 90, ev.y + 40, CONFIG_COFRE_MALDITO.FASES + 1, true, hp);
    ev.estado = 'boss'; ev.bossId = boss.id; ev.bossMaxHp = hp; ev._ultimoHpBoss = -1;
    io.emit('cofreMalditoBossSpawn', { id: boss.id, x: boss.x, y: boss.y, hpMax: hp, hpActual: hp });
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: '🔴 EL ESQUELETO CARMESI HA APARECIDO!' });
}

function cofreMalditoDarRecompensas() {
    const ev = cofreMalditoEvento;
    const ids = new Set(ev.participantes);
    if (ev.iniciador) ids.add(ev.iniciador);
    ids.forEach(id => {
        const p = players[id];
        if (!p) return;
        const loot = [
            { tipo: 'oro', cantidad: 250 + Math.floor(Math.random() * 251) },
            { tipo: 'material', nombre: 'hierro', cantidad: 15 },
            { tipo: 'material', nombre: 'acero', cantidad: 5 },
            { tipo: 'pocion', cantidad: 2 }
        ];
        if (Math.random() < 0.5) loot.push({ tipo: 'material', nombre: 'plata', cantidad: 6 });
        if (Math.random() < 0.35) loot.push({ tipo: 'material', nombre: 'mithril', cantidad: 2 });
        io.to(id).emit('cofreMalditoRecompensa', { loot, x: ev.x, y: ev.y });
    });
}

function cofreMalditoFinalizar(cancelado) {
    const ev = cofreMalditoEvento;
    if (!ev.enCurso) return;
    ev.enCurso = false; ev.activo = false; ev.estado = 'inactivo';
    if (ev.timeoutGlobal) { clearTimeout(ev.timeoutGlobal); ev.timeoutGlobal = null; }
    const ex = ev.x, ey = ev.y;
    esqueletos.forEach(e => {
        if (!e.esEvento || !e.isAlive) return;
        e.isAlive = false; e.muerteTs = Date.now();
        io.emit('esqueletoDestroy', { id: e.id });
    });
    if (cancelado) {
        io.emit('cofreMalditoCancelado', {});
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'El Cofre Maldito se cerro. El evento fue cancelado.' });
    } else {
        io.emit('cofreMalditoBossMuerto', { x: ex, y: ey });
        io.emit('cofreMalditoPurificado', { x: ex, y: ey });
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: '✨ El Cofre Maldito fue purificado. Recompensas entregadas a los participantes.' });
        cofreMalditoDarRecompensas();
    }
    setTimeout(() => io.emit('cofreMalditoDesaparece'), 2500);
    ev.fase = 0; ev.total = 0; ev.restantes = 0; ev.bossId = null; ev.bossMaxHp = 0;
    ev.iniciador = null; ev.nombreIniciador = null; ev.participantes = new Set();
    cofreMalditoProgramarAparecer(CONFIG_COFRE_MALDITO.INTERVALO);
}

function cofreMalditoIniciar(jugador) {
    const ev = cofreMalditoEvento;
    if (!jugador || !jugador.isAlive) return false;
    if (!ev.activo || ev.enCurso) return false;
    if (getDistance(jugador.x, jugador.y, ev.x, ev.y) > 120) return false;
    ev.enCurso = true; ev.estado = 'preparando'; ev.fase = 0;
    ev.iniciador = jugador.id; ev.nombreIniciador = jugador.name;
    ev.participantes = new Set([jugador.id]);
    io.emit('cofreMalditoIniciado', { iniciador: jugador.name });
    io.emit('cofreMalditoMultiplicador', { jugadores: 1, multiplicador: 1 });
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `🔮 ${jugador.name} activo el Cofre Maldito!` });
    if (ev.timeoutGlobal) clearTimeout(ev.timeoutGlobal);
    ev.timeoutGlobal = setTimeout(() => cofreMalditoFinalizar(true), CONFIG_COFRE_MALDITO.DURACION_EVENTO);
    setTimeout(() => { if (ev.enCurso && ev.estado === 'preparando') cofreMalditoSpawnFase(); }, 1500);
    return true;
}

function cofreMalditoTick() {
    const ev = cofreMalditoEvento;
    const ahora = Date.now();
    let hayLimpiables = false;
    esqueletos.forEach(e => {
        if (!e.esEvento || e.isAlive) return;
        if (!e.muerteTs) e.muerteTs = ahora;
        if (!e._limpiado && ahora - e.muerteTs > 8000) { e._limpiado = true; io.emit('esqueletoDestroy', { id: e.id }); }
        if (e._limpiado) hayLimpiables = true;
    });
    if (hayLimpiables && ahora - (ev._ultimaLimpieza || 0) > 2000) {
        ev._ultimaLimpieza = ahora;
        esqueletos = esqueletos.filter(e => !(e.esEvento && e._limpiado));
    }
    if (!ev.enCurso) return;
    if (ev.estado === 'fase') {
        const vivos = esqueletos.filter(e => e.esEvento && e.esEventoFase === ev.fase && e.isAlive).length;
        if (vivos !== ev.restantes) {
            ev.restantes = vivos;
            io.emit('cofreMalditoFase', { fase: ev.fase, restantes: vivos, total: ev.total });
        }
        if (vivos === 0) {
            ev.estado = 'transicion';
            setTimeout(() => {
                if (!ev.enCurso) return;
                if (ev.fase < CONFIG_COFRE_MALDITO.FASES) cofreMalditoSpawnFase();
                else cofreMalditoSpawnBoss();
            }, 2000);
        }
    } else if (ev.estado === 'boss') {
        const boss = ev.bossId ? esqueletos.find(e => e.id === ev.bossId) : null;
        if (boss) {
            const hpActual = Math.max(0, Math.floor(boss.hp));
            if (ev._ultimoHpBoss !== hpActual) {
                ev._ultimoHpBoss = hpActual;
                io.emit('cofreMalditoBossHp', { hpMax: boss.maxHp, hpActual: hpActual });
            }
            if (!boss.isAlive) cofreMalditoFinalizar(false);
        } else {
            cofreMalditoFinalizar(false);
        }
    }
}

setInterval(cofreMalditoTick, 1000);
cofreMalditoProgramarAparecer(CONFIG_COFRE_MALDITO.ESPERA_INICIAL);

setInterval(() => { esqueletos.forEach(e => { if (!e.isAlly) e.damageBonus = 0; 

}); }, 1000);

setInterval(() => {
    const ahora = Date.now();
    for (let id in estadosAlterados) {
        const estados = estadosAlterados[id];
        if (!estados) { delete estadosAlterados[id]; continue; }
        if (estados.quemadura && estados.quemadura.fin > ahora) {
            let objetivo = esqueletos.find(e => e.id === id && e.isAlive);
            let esDemonlord = false;
            if (!objetivo && id === 'demonlord' && demonlord.isAlive) { objetivo = demonlord; esDemonlord = true; }
            if (objetivo) {
                objetivo.hp = Math.max(0, objetivo.hp - estados.quemadura.danio);
                io.emit('enemyDamaged', { id: id, x: objetivo.x, y: objetivo.y, dmg: estados.quemadura.danio, tipo: 'quemadura' });
                if (objetivo.hp <= 0) {
                    if (esDemonlord) {
                        demonlord.isAlive = false; demonlord.hp = 0; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; registrarMuerteDemonlord();

                        io.emit('demonlordDeath', { x: demonlord.x, y: demonlord.y, attackers: demonlord.attackers || [] });
                        setTimeout(() => {
                            demonlord.hp = CONFIG.DEMONLORD.MAX_HP;
                            demonlord.isAlive = true;
                            demonlord.x = 2000; demonlord.y = 2600;
                            demonlord.attackers = [];
                            io.emit('demonlordRespawn', { x: demonlord.x, y: demonlord.y });
                        }, CONFIG.DEMONLORD.RESPAWN_TIME);
                    } else {
                        objetivo.isAlive = false; objetivo.aturdido = false;
                        const muertePorGuardiaQuem = guardiasNPC.guardias.some(g => g.id === objetivo.ultimoAtacanteId);
                        if (muertePorGuardiaQuem) objetivo.attackers = [];
                        io.emit('esqueletoDeath', { id: objetivo.id, x: objetivo.x, y: objetivo.y, exp: muertePorGuardiaQuem ? 0 : CONFIG.SKELETON.EXP, attackers: objetivo.attackers || [], porGuardia: muertePorGuardiaQuem, dir: objetivo.dir || 'Abajo' });
                        const atacantesQuem = muertePorGuardiaQuem ? [] : ((objetivo.attackers && objetivo.attackers.length > 0) ? objetivo.attackers : []);
                        atacantesQuem.forEach(a => {
                            const liga = getLigaDeJugador(a);
                            if (liga) aportarProgresoMision(liga, 'matar_esqueletos', 1);
                        });
                        setTimeout(() => {
                            if (!objetivo.isAlive && !objetivo.isAlly && !objetivo.esEvento) {
                                objetivo.isAlive = true;
                                objetivo.hp = CONFIG.SKELETON.MAX_HP;
                                const posResp = posicionSpawnEnemigo();
                                objetivo.x = posResp.x;
                                objetivo.y = posResp.y;
                                objetivo.attackers = [];
                                objetivo.targetId = null;
                                objetivo.targetType = null;
                                objetivo.attackCooldown = 0;
                                objetivo.dir = 'Abajo';
                                io.emit('esqueletoNew', { id: objetivo.id, x: objetivo.x, y: objetivo.y });
                            }
                        }, CONFIG.SKELETON.RESPAWN_TIME);
                    }
                    delete estadosAlterados[id];
                }
            } else {
                delete estadosAlterados[id];
            }
        } else if (estados.quemadura) {
            delete estados.quemadura;
        }
        if (estados.aturdimiento && estados.aturdimiento.fin <= ahora) {
            const esqueleto = esqueletos.find(e => e.id === id);
            if (esqueleto) esqueleto.aturdido = false;
            if (id === 'demonlord') demonlord.aturdido = false;
            delete estados.aturdimiento;
            io.emit('estadoTerminado', { id: id, tipo: 'aturdimiento' });
        }
        if (Object.keys(estados).length === 0) {
            delete estadosAlterados[id];
        }
    }
}, 1000);

setInterval(() => {
    const ahora = Date.now();
    for (let id in estadosCongelados) {
        if (estadosCongelados[id].fin <= ahora) {
            delete estadosCongelados[id];
            io.emit('congelamientoTerminado', { objetivoId: id });
        }
    }
}, 500);

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: INTERVALO DE REGENERACIÃ“N Y VENTANA DE PILARES â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    regenerarPilares();
}, 60000);
// â•â•â• NUEVO: Limpiar buffs expirados â•â•â•
setInterval(() => {
    const ahora = Date.now();
    for (let id in players) {
        const p = players[id];
        if (!p || !p.buffs) continue;
        for (let buffName in p.buffs) {
            if (p.buffs[buffName].fin && ahora > p.buffs[buffName].fin) {
                delete p.buffs[buffName];
                io.to(id).emit('buffExpirado', { buff: buffName });
            }
        }
    }
}, 1000);
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// ðŸ’° PRODUCCIÃ“N PASIVA DE ORO POR PILAR AMARILLO
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    pilares.forEach(p => {
        // Solo pilares amarillos con dueno
        if (p.color !== 'amarillo' || !p.duenoId) return;
        // â•â•â• NUEVO: No generar si el pilar esta destruido â•â•â•
        if (p.hp <= 0) return;
        const dueno = players[p.duenoId];
        if (!dueno || !dueno.isAlive) return;
        // Base: 50 oro cada 30 segundos
        // +50 oro por cada nivel de buff (nivelBuff)
        const nivelBuff = p.nivelBuff || 0;
        const oroBase = 50 + (nivelBuff * 50);
        // Bonus por liga (+10% si el pilar tiene liga)
        const bonusLiga = p.duenoLigaId ? 1.10 : 1.00;
        const oroFinal = Math.floor(oroBase * bonusLiga);
        // Sumar al inventario
if (!inventariosJugadores[p.duenoId]) inventariosJugadores[p.duenoId] = { items: [], equipamiento: {} };
const inv = inventariosJugadores[p.duenoId];
if (!inv.items) inv.items = [];
const oroItem = inv.items.find(i => i.id === 'oro');
if (oroItem) {
    oroItem.cantidad += oroFinal;
} else {
    // â•â•â• NUEVO: Buscar el primer slot libre (0-35) â•â•â•
    const slotsOcupados = new Set(inv.items.map(i => i.slot).filter(s => typeof s === 'number' && s >= 0));
    let slotLibre = -1;
    for (let i = 0; i < 36; i++) {
        if (!slotsOcupados.has(i)) { slotLibre = i; break; }
    }
    if (slotLibre === -1) {
        // Inventario lleno: igual guardamos el oro sin slot (no se mostrara pero no se pierde)
        console.log(`âš ï¸ Inventario lleno para ${p.duenoId}, oro guardado sin slot`);
        inv.items.push({ id: 'oro', tipo: 'moneda', nombre: 'Oro', icono: 'ðŸ’°', cantidad: oroFinal, slot: -1 });
    } else {
        inv.items.push({ id: 'oro', tipo: 'moneda', nombre: 'Oro', icono: 'ðŸ’°', cantidad: oroFinal, slot: slotLibre });
    }
}
        // Notificar al dueno (SOLO con oroPilarGenerado, el cliente suma el oro localmente)
        io.to(p.duenoId).emit('oroPilarGenerado', {
            pilarId: p.id,
            cantidad: oroFinal,
            nivelBuff: nivelBuff,
            bonusLiga: p.duenoLigaId ? 10 : 0,
            totalOro: oroItem ? oroItem.cantidad : oroFinal
        });
    io.to(p.duenoId).emit('inventarioCompleto', inventariosJugadores[p.duenoId]);
        });
}, 30000);   // cada 30 segundos
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: INTERVALO DE BUFF DE PILARES A JUGADORES â•â•â•
// Aplica el buff de vida/mana a los jugadores que tienen pilares
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    for (let socketId in players) {
        const j = players[socketId];
        if (!j || !j.isAlive) continue;
        recalcularMaxHp(socketId);
    }
}, 5000);

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• IA DEL DEMONLORD (sin cambios) â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; return; }
    if (demonlord.aturdido) { io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false }); return; }
    if (estaCongelado('demonlord')) { io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false, congelado: true }); return; }

    // ðŸ”¥ HECHIZO DE FUEGO
    if (!demonlord.hechizoCooldown) demonlord.hechizoCooldown = 0;
    if (!demonlord.casteandoHechizo) demonlord.casteandoHechizo = false;

    if (!demonlord.casteandoHechizo && demonlord.hechizoCooldown <= 0) {
        // â•â•â• FIX: primero contar acorraladores (esqueletos + jugadores en 250px) â•â•â•
        let acorraladores = [];
        for (let e of esqueletos) {
            if (e.isAlive && !estaEnZonaSegura(e.x, e.y) && getDistance(demonlord.x, demonlord.y, e.x, e.y) < 250) {
                acorraladores.push({ obj: e, dist: getDistance(demonlord.x, demonlord.y, e.x, e.y), tipo: 'esqueleto' });
            }
        }
        for (let id in players) {
            const p = players[id];
            if (p && p.isAlive && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal' && getDistance(demonlord.x, demonlord.y, p.x, p.y) < 250) {
                acorraladores.push({ obj: p, dist: getDistance(demonlord.x, demonlord.y, p.x, p.y), tipo: 'jugador' });
            }
        }

        // â•â•â• FIX: si lo acorralan 3+, apuntar a uno de los acorraladores (ignora al lejano) â•â•â•
        let objetivoHechizo = null;
        let menorDistHechizo = 400;
        let objetivoEsAcorralador = false;

        if (acorraladores.length >= 3) {
            // Se desquita: apunta al acorralador mas cercano (esqueleto o jugador)
            acorraladores.sort((a, b) => a.dist - b.dist);
            objetivoHechizo = acorraladores[0].obj;
            objetivoEsAcorralador = true;
            console.log(`ðŸ˜ˆ [Demonlord] Acorralado por ${acorraladores.length} enemigos. Apuntando a ${acorraladores[0].tipo} cercano.`);
        } else {
            // Comportamiento normal: buscar jugador mas cercano en 400px
            for (let id in players) {
                const p = players[id];
                if (p && p.isAlive && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') {
                    const d = getDistance(demonlord.x, demonlord.y, p.x, p.y);
                    if (d < menorDistHechizo) { menorDistHechizo = d; objetivoHechizo = p; }
                }
            }
        }
        if (objetivoHechizo) {
            // â•â•â• NUEVO: HELL IN THE EARTH escala con el HP del Demonlord â•â•â•
            // â•â•â• FIX: contar enemigos que acorralan al Demonlord (esqueletos + jugadores) â•â•â•
            let cantidadCerca = 0;
            for (let e of esqueletos) {
                if (e.isAlive && getDistance(demonlord.x, demonlord.y, e.x, e.y) < 250) cantidadCerca++;
            }
            for (let idJ in players) {
                const pJ = players[idJ];
                if (pJ && pJ.isAlive && getDistance(demonlord.x, demonlord.y, pJ.x, pJ.y) < 250) cantidadCerca++;
            }

            // â•â•â• FIX: escalar probabilidad y cooldown segun cantidad de acorraladores â•â•â•
            const hpPct = demonlord.hp / demonlord.maxHp;
            let probHell = 0.01;
            let cooldownHechizo = 15000;

            // Base: HP del Demonlord (igual que antes)
            if (hpPct < 0.50) probHell = 0.10;
            if (hpPct < 0.25) probHell = 1.0;

            // NUEVO: si lo acorralan (3+), se enoja al toque
            if (cantidadCerca >= 3) {
                probHell = 1.0;         // 100%: se desquita siempre
                cooldownHechizo = 2000; // 2s entre hechizos
            }

            const esHellInTheEarth = Math.random() < probHell;



            demonlord.casteandoHechizo = true;
            demonlord.hechizoCooldown = (hpPct < 0.25) ? 8000 : 15000;
            demonlord.hechizoX = objetivoHechizo.x;
            demonlord.hechizoY = objetivoHechizo.y;
            demonlord.hechizoTargetId = objetivoHechizo.id;

            io.emit('demonlordHechizoCasteo', {
                x: demonlord.x,
                y: demonlord.y,
                targetX: objetivoHechizo.x,
                targetY: objetivoHechizo.y,
                targetId: objetivoHechizo.id,
                hpPct: hpPct,
                esHell: esHellInTheEarth
            });

            console.log(`ðŸ”¥ [Demonlord] Casteando ${esHellInTheEarth ? 'HELL IN THE EARTH' : 'hechizo'} | HP=${Math.floor(hpPct*100)}% | probHell=${probHell}`);

            setTimeout(() => {
                if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; return; }

                const radio = 80;
                const danoHechizo = 300;

                if (esHellInTheEarth) {
                    console.log(`ðŸ”¥ðŸ”¥ [Demonlord] HELL IN THE EARTH! 10 flamas`);

                    const radioGrande = 400;
                    const flamas = [];
                    for (let i = 0; i < 15; i++) {
                        const angulo = Math.random() * Math.PI * 2;
                        const dist = 50 + Math.random() * radioGrande;
                        const fx = Math.min(Math.max(demonlord.x + Math.cos(angulo) * dist, 50), 2950);
                        const fy = Math.min(Math.max(demonlord.y + Math.sin(angulo) * dist, 50), 2950);
                        flamas.push({ x: fx, y: fy });
                    }

                    demonlord.casteandoHechizo = true;
    demonlord._hellActivo = true;
    setTimeout(() => {
        if (demonlord && demonlord._hellActivo) {
            demonlord._hellActivo = false;
            demonlord.casteandoHechizo = false;
        }
    }, 3500);
    io.emit('demonlordHellInTheEarthMarcas', { flamas: flamas, radio: radio });

                    setTimeout(() => { if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; return; } const radioDano = 80;
                            const golpeadosEsteHell = new Set();
                            
                            flamas.forEach((flama) => {
                                // â”€â”€â”€ JUGADORES â”€â”€â”€
                                for (let id in players) {
                                    const p = players[id];
                                    if (p && p.isAlive && !golpeadosEsteHell.has(id)) {
                                        const d = getDistance(flama.x, flama.y, p.x, p.y);
                                        if (d <= radioDano) {
                                            golpeadosEsteHell.add(id);
                                            let danoFinal = calcularDanoFinal(id, danoHechizo, 'magico', 'fuego');
                                            if (Math.random() < 0.02) danoFinal = Math.floor(danoFinal * 3);
                                            p.hp = Math.max(0, p.hp - danoFinal);
                                            emitirStatsJugador(id);
                                            io.to(id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ”¥ Hell in the Earth: -${danoFinal} HP` });
                                            if (p.hp <= 0) {
                                                p.isAlive = false; if (p.muerteTimestamp === undefined || p.muerteTimestamp === null) p.muerteTimestamp = Date.now();
                                                io.emit('playerDeath', { id: p.id, name: p.name, asesinoDemonlord: true });
                                                demonlord._estaRiendoServer = true;
                                                // [FIX RISA] io.emit('demonlordRisa', { x: demonlord.x, y: demonlord.y, asesinoDemonlord: true });  â€” Risa SOLO en melee directo, no en Hell
                                                setTimeout(() => { demonlord._estaRiendoServer = false; }, 2500);
                                                setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME);
                                            }
                                        }
                                    }
                                }
                                
                                // â”€â”€â”€ ESQUELETOS ENEMIGOS â”€â”€â”€
                                esqueletos.forEach(e => {
                                    if (!e.isAlive || e.isAlly) return;
                                    if (golpeadosEsteHell.has(e.id)) return;
                                    const d = getDistance(flama.x, flama.y, e.x, e.y);
                                    if (d <= 200) console.log('ðŸ”¥ [HELL DEBUG] Esqueleto ' + e.id + ' a ' + Math.floor(d) + 'px de flama (radio=' + radioDano + ')');
                                    if (d <= radioDano) {
                                        golpeadosEsteHell.add(e.id);
                                        let danoEsq = danoHechizo;
                                        if (Math.random() < 0.01) danoEsq = Math.floor(danoEsq * 3);
                                        daniarEsqueleto(e, 'demonlord', danoEsq, 'fuego');
                                    }
                                });
                                
                                // â”€â”€â”€ INVOCADORES â”€â”€â”€
                                invocadores.forEach(inv => {
                                    if (!inv.isAlive) return;
                                    if (golpeadosEsteHell.has(inv.id)) return;
                                    const d = getDistance(flama.x, flama.y, inv.x, inv.y);
                                    if (d <= radioDano) {
                                        golpeadosEsteHell.add(inv.id);
                                        let danoInv = danoHechizo;
                                        if (Math.random() < 0.01) danoInv = Math.floor(danoInv * 3);
                                        daniarInvocador(inv.id, danoInv, 'demonlord');
                                    }
                                });
                                
                                // â”€â”€â”€ DEMONLORD â”€â”€â”€
                                if (demonlord.isAlive && demonlord.hp > 0 && !golpeadosEsteHell.has('demonlord')) {
                                    const d = getDistance(flama.x, flama.y, demonlord.x, demonlord.y);
                                    if (d <= radioDano + 20) {
                                        golpeadosEsteHell.add('demonlord');
                                        let danoDl = danoHechizo;
                                        if (Math.random() < 0.01) danoDl = Math.floor(danoDl * 3);
                                        demonlord.hp = Math.max(0, demonlord.hp - danoDl);
                                        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoDl, tipo: 'fuego' });
                                    }
                                }
                            });
                        io.emit('demonlordHellInTheEarthExplosion', { flamas: flamas, radio: radio, dano: danoHechizo });
                        // ðŸ”¥ NO liberar casteandoHechizo aca: se libera en el setTimeout de 3500ms
                    }, 1000);
                    return;
                }

                const targetX = demonlord.hechizoX;
                const targetY = demonlord.hechizoY;

                for (let id in players) {
                    const p = players[id];
                    if (p && p.isAlive) {
                        const d = getDistance(targetX, targetY, p.x, p.y);
                        if (d <= 80) {
                            let danoFinal = calcularDanoFinal(id, danoHechizo, 'magico', 'fuego');
                            let esCritico = false;
                            if (Math.random() < 0.02) { danoFinal = Math.floor(danoFinal * 3); esCritico = true; }
                            p.hp = Math.max(0, p.hp - danoFinal);
                            emitirStatsJugador(id);
                            if (esCritico) {
                                io.to(id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ’¥ !CRÃTICO! ${danoFinal} dano (x3)` });
                                io.to(id).emit('criticoDemonlord', { x: targetX, y: targetY, damage: danoFinal });
                            } else {
                                io.to(id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ”¥ Hechizo del Demonlord: ${danoFinal} dano` });
                            }
                            if (p.hp <= 0) {
                                p.isAlive = false; if (p.muerteTimestamp === undefined || p.muerteTimestamp === null) p.muerteTimestamp = Date.now();
                                io.emit('playerDeath', { id: p.id, name: p.name });
                                setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME);
                            }
                        }
                    }
                }

                                esqueletos.forEach(e => {
                    if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
                    const d = getDistance(targetX, targetY, e.x, e.y);
                    if (d <= 80) { daniarEsqueleto(e, 'demonlord', danoHechizo, 'fuego'); }
                });
                invocadores.forEach(inv => {
                    if (!inv.isAlive) return;
                    const d = getDistance(targetX, targetY, inv.x, inv.y);
                    if (d <= 80) { daniarInvocador(inv.id, danoHechizo, 'demonlord'); }
                });
                if (demonlord.isAlive && demonlord.hp > 0) {
                    const d = getDistance(targetX, targetY, demonlord.x, demonlord.y);
                    if (d <= 130) {
                        demonlord.hp = Math.max(0, demonlord.hp - danoHechizo);
                        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoHechizo, tipo: 'fuego' });
                    }
                }
                
                io.emit('demonlordHechizoExplosion', { x: targetX, y: targetY, radio: radio, dano: danoHechizo });
                demonlord.casteandoHechizo = false;
            }, 1000);

            return;
        }
    }

    // ðŸ”¥ RESTAR COOLDOWN DEL HECHIZO
    if (demonlord.hechizoCooldown > 0) demonlord.hechizoCooldown -= 100;

    // ... (resto de la IA del Demonlord: moverse, atacar) ...
    let closest = null, closestDist = Infinity;
    for (let id in players) { let p = players[id]; if (p && p.isAlive && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') { let d = getDistance(demonlord.x, demonlord.y, p.x, p.y); if (d < closestDist) { closestDist = d; closest = p; } } }
    if (!closest) { for (let e of esqueletos) { if (e.isAlive && e.mapa === 'principal') { let d = getDistance(demonlord.x, demonlord.y, e.x, e.y); if (d < closestDist) { closestDist = d; closest = e; } } } }
    if (!closest) return;
    const dx = closest.x - demonlord.x, dy = closest.y - demonlord.y, dist = Math.hypot(dx, dy);
    if (Math.abs(dx) > Math.abs(dy)) demonlord.dir = dx > 0 ? 'Derecha' : 'Izquierda'; else demonlord.dir = dy > 0 ? 'Abajo' : 'Arriba';

    // ðŸ›¡ï¸ FIX: no mover al Demonlord mientras esta ocupado (casteando, riendo, atacando)
    const demonlordOcupado = demonlord.casteandoHechizo || demonlord._estaRiendoServer || demonlord._atacandoServer || demonlord._hellActivo;
    if (demonlordOcupado) {
        io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
        if (demonlord.attackCooldown > 0) demonlord.attackCooldown -= 100;
        return;
    }


    if (dist < 400) {
        if (dist > 70) { const moveX = (dx/dist)*CONFIG.DEMONLORD.SPEED, moveY = (dy/dist)*CONFIG.DEMONLORD.SPEED; const newX = Math.min(Math.max(demonlord.x+moveX,50),2950), newY = Math.min(Math.max(demonlord.y+moveY,50),2950); if (!estaEnZonaSegura(newX, newY) && !colisionaConObjeto(newX,newY,50) && !colisionaConMuro(newX,newY,50)) { demonlord.x = newX; demonlord.y = newY; } io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: true }); } else { io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false }); }
        if (demonlord.attackCooldown <= 0 && dist < 70) {
            demonlord._atacandoServer = true;
            demonlord.attackCooldown = CONFIG.DEMONLORD.ATTACK_COOLDOWN;
            let hitbox = { x: demonlord.x - 25, y: demonlord.y + 10, w: 50, h: 30 };
            switch(demonlord.dir) { case 'Derecha': hitbox = { x: demonlord.x + 25, y: demonlord.y - 15, w: 45, h: 30 }; break; case 'Izquierda': hitbox = { x: demonlord.x - 70, y: demonlord.y - 15, w: 45, h: 30 }; break; case 'Arriba': hitbox = { x: demonlord.x - 25, y: demonlord.y - 60, w: 50, h: 30 }; break; case 'Abajo': hitbox = { x: demonlord.x - 25, y: demonlord.y + 10, w: 50, h: 30 }; break; }
                        io.emit('demonlordAtkVisual', { dir: demonlord.dir, tipoAtaque: 1 });
            io.emit('demonlordAttack',{targetId:closest.id,damage:0,x:demonlord.x,y:demonlord.y,dir:demonlord.dir,hitbox:hitbox});
            const closestRef = closest, hitboxRef = hitbox;
            setTimeout(() => {
                if (!demonlord.isAlive || !closestRef) { demonlord._atacandoServer = false; return; }
                if (players[closestRef.id] && closestRef.hp <= 0) { demonlord._atacandoServer = false; return; }
                if (!players[closestRef.id] && !closestRef.isAlive) { demonlord._atacandoServer = false; return; }
                let objetivoBody;
                if (players[closestRef.id]) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; } else { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                if (rectanguloColisiona(hitboxRef, objetivoBody)) {
                    if (players[closestRef.id]) {
                        const jugadorObj = players[closestRef.id];
                        if (jugadorObj && jugadorObj.stats && jugadorObj.stats.destreza > 0) { const esquivaChance = 5 + (jugadorObj.stats.destreza||0); if (Math.random()*100 < esquivaChance) { io.to(closestRef.id).emit('chatMessage', { type:'system', name:'Sistema', msg:'Esquivaste el ataque del Demonlord!' }); io.emit('demonlordAttackMiss', { targetId: closestRef.id }); demonlord._atacandoServer = false; return; } }
                        let damage = calcularDanoFinal(closestRef.id, CONFIG.DEMONLORD.ATTACK_DAMAGE, 'fisico'); damage = Math.max(0, damage);
                        const j = players[closestRef.id];
                        if (j && tieneHachaLegendaria(j)) { j.contraGolpeContador = (j.contraGolpeContador||0)+1; j.contraGolpeDanioAcumulado = (j.contraGolpeDanioAcumulado||0)+damage; if (j.contraGolpeContador >= 10) { j.contraGolpeBonus = Math.floor(j.contraGolpeDanioAcumulado*0.15); j.contraGolpeCargado = true; io.emit('contraGolpeCargado', { playerId: j.id }); j.contraGolpeContador = 0; j.contraGolpeDanioAcumulado = 0; io.to(j.id).emit('chatMessage', { type:'system', name:'Sistema', msg:`Contra-golpe listo! +${j.contraGolpeBonus} de dano.` }); } }
                        let danoReflejado = false;
                        if (j && j.className === 'CABALLERO') { const inv = inventariosJugadores[closestRef.id]; const escId = j.equipamiento?.escudo; if (escId && inv && inv.items) { const esc = inv.items.find(i => i.id === escId); if (esc && esc.nombre && esc.nombre.includes('Escudo Espejo')) { const prob = esc.nombre.includes('+++') ? 0.30 : (esc.nombre.includes('++') ? 0.20 : 0.15); if (Math.random() < prob) { demonlord.hp = Math.max(0, demonlord.hp - damage); io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: damage }); danoReflejado = true; } } } }
                        if (!danoReflejado) { if (angelBloqueaDano(closestRef.id)) { io.emit('angelAbsorbe', { jugadorId: closestRef.id, x: closestRef.x, y: closestRef.y }); demonlord._atacandoServer = false; return; } closestRef.hp = Math.max(0, closestRef.hp - damage); emitirStatsJugador(closestRef.id); }
                        io.emit('demonlordAttackHit', { targetId: closestRef.id, damage: danoReflejado ? 0 : Math.max(0, Math.floor(damage)), golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
                        if (closestRef.hp <= 0) {
                            closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now();
                            io.emit('playerDeath', { id: closestRef.id, name: closestRef.name });
                            demonlord._estaRiendoServer = true;
                            io.emit('demonlordRisa', { x: demonlord.x, y: demonlord.y });
                            setTimeout(() => { demonlord._estaRiendoServer = false; }, 2500);
                            setTimeout(() => revivirJugador(closestRef.id), CONFIG.PLAYER.RESPAWN_TIME);
                        }
                    } else {
                        io.emit('demonlordAttackMiss', { targetId: closestRef.id });
                    }
                } else {
                    io.emit('demonlordAttackMiss', { targetId: closestRef.id });
                }
                demonlord._atacandoServer = false;
            }, 400);
        }
    } else {
        io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
    }
    // ðŸ”¥ NUEVO: Casteo a distancia extendido (400-600px) con cooldown mas largo
    if (!demonlord.flamaExtCooldown) demonlord.flamaExtCooldown = 0;
    if (demonlord.flamaExtCooldown > 0) demonlord.flamaExtCooldown -= 100;
    
    if (demonlord.flamaExtCooldown <= 0 && !demonlord.casteandoHechizo && demonlord.isAlive) {
        let objetivoFlamaExt = null;
        let menorDistFlamaExt = 600;
        for (let id in players) {
            const p = players[id];
            if (p && p.isAlive && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') {
                const d = getDistance(demonlord.x, demonlord.y, p.x, p.y);
                if (d >= 400 && d < menorDistFlamaExt) {
                    menorDistFlamaExt = d;
                    objetivoFlamaExt = p;
                }
            }
        }
        if (objetivoFlamaExt) {
            demonlord.casteandoHechizo = true;
            demonlord.hechizoCooldown = 12000;
            demonlord.hechizoX = objetivoFlamaExt.x;
            demonlord.hechizoY = objetivoFlamaExt.y;
            demonlord.hechizoTargetId = objetivoFlamaExt.id;
            io.emit('demonlordHechizoCasteo', { x: demonlord.x, y: demonlord.y, targetX: objetivoFlamaExt.x, targetY: objetivoFlamaExt.y, targetId: objetivoFlamaExt.id });
            console.log('ðŸ”¥ [Demonlord] Casteando hechizo a distancia EXTENDIDA (' + Math.floor(menorDistFlamaExt) + 'px)');
            setTimeout(() => {
                if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; return; }
                const radio = 80;
                const danoHechizo = 300;
                const targetX = demonlord.hechizoX;
                const targetY = demonlord.hechizoY;
                for (let id in players) {
                    const p = players[id];
                    if (p && p.isAlive) {
                        const d = getDistance(targetX, targetY, p.x, p.y);
                        if (d <= 80) {
                            let danoFinal = calcularDanoFinal(id, danoHechizo, 'magico', 'fuego');
                            p.hp = Math.max(0, p.hp - danoFinal);
                            emitirStatsJugador(id);
                            if (p.hp <= 0) { p.isAlive = false; io.emit('playerDeath', { id: p.id, name: p.name }); setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME); }
                        }
                    }
                }
                esqueletos.forEach(e => {
                    if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
                    const d = getDistance(targetX, targetY, e.x, e.y);
                    if (d <= 80) { daniarEsqueleto(e, 'demonlord', danoHechizo, 'fuego'); }
                });
                invocadores.forEach(inv => {
                    if (!inv.isAlive) return;
                    const d = getDistance(targetX, targetY, inv.x, inv.y);
                    if (d <= 80) { daniarInvocador(inv.id, danoHechizo, 'demonlord'); }
                });
                                esqueletos.forEach(e => {
                    if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
                    const d = getDistance(targetX, targetY, e.x, e.y);
                    if (d <= 80) { daniarEsqueleto(e, 'demonlord', danoHechizo, 'fuego'); }
                });
                invocadores.forEach(inv => {
                    if (!inv.isAlive) return;
                    const d = getDistance(targetX, targetY, inv.x, inv.y);
                    if (d <= 80) { daniarInvocador(inv.id, danoHechizo, 'demonlord'); }
                });
                if (demonlord.isAlive && demonlord.hp > 0) {
                    const d = getDistance(targetX, targetY, demonlord.x, demonlord.y);
                    if (d <= 130) {
                        demonlord.hp = Math.max(0, demonlord.hp - danoHechizo);
                        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoHechizo, tipo: 'fuego' });
                    }
                }
                
                io.emit('demonlordHechizoExplosion', { x: targetX, y: targetY, radio: radio, dano: danoHechizo });
                demonlord.casteandoHechizo = false;
            }, 1000);
            demonlord.flamaExtCooldown = 12000;
        }
    }

    if (demonlord.flamaCooldown <= 0 && !demonlord.casteandoHechizo && demonlord.isAlive) {
        let objetivoFlama = null;
        let menorDistFlama = 400;
        for (let id in players) {
            const p = players[id];
            if (p && p.isAlive && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') {
                const d = getDistance(demonlord.x, demonlord.y, p.x, p.y);
                if (d >= 150 && d < menorDistFlama) { menorDistFlama = d; objetivoFlama = p; }
            }
        }
        if (!objetivoFlama) {
            for (let inv of invocadores) {
                if (inv.isAlive) {
                    const d = getDistance(demonlord.x, demonlord.y, inv.x, inv.y);
                    if (d >= 150 && d < menorDistFlama) { menorDistFlama = d; objetivoFlama = inv; }
                }
            }
        }
        if (objetivoFlama) {
            demonlord.casteandoHechizo = true;
            demonlord.hechizoCooldown = 8000;
            demonlord.hechizoX = objetivoFlama.x;
            demonlord.hechizoY = objetivoFlama.y;
            demonlord.hechizoTargetId = objetivoFlama.id;
            io.emit('demonlordHechizoCasteo', { x: demonlord.x, y: demonlord.y, targetX: objetivoFlama.x, targetY: objetivoFlama.y, targetId: objetivoFlama.id });
            console.log('ðŸ”¥ [Demonlord] Casteando hechizo a distancia (' + Math.floor(menorDistFlama) + 'px)');
            setTimeout(() => {
                if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; return; }
                const radio = 80;
                const danoHechizo = 300;
                const targetX = demonlord.hechizoX;
                const targetY = demonlord.hechizoY;
                for (let id in players) {
                    const p = players[id];
                    if (p && p.isAlive) {
                        const d = getDistance(targetX, targetY, p.x, p.y);
                        if (d <= 80) {
                            let danoFinal = calcularDanoFinal(id, danoHechizo, 'magico', 'fuego');
                            p.hp = Math.max(0, p.hp - danoFinal);
                            emitirStatsJugador(id);
                            if (p.hp <= 0) { p.isAlive = false; io.emit('playerDeath', { id: p.id, name: p.name }); setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME); }
                        }
                    }
                }
                esqueletos.forEach(e => {
                    if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
                    const d = getDistance(targetX, targetY, e.x, e.y);
                    if (d <= 80) { daniarEsqueleto(e, 'demonlord', danoHechizo, 'fuego'); }
                });
                invocadores.forEach(inv => {
                    if (!inv.isAlive) return;
                    const d = getDistance(targetX, targetY, inv.x, inv.y);
                    if (d <= 80) { daniarInvocador(inv.id, danoHechizo, 'demonlord'); }
                });
                                esqueletos.forEach(e => {
                    if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
                    const d = getDistance(targetX, targetY, e.x, e.y);
                    if (d <= 80) { daniarEsqueleto(e, 'demonlord', danoHechizo, 'fuego'); }
                });
                invocadores.forEach(inv => {
                    if (!inv.isAlive) return;
                    const d = getDistance(targetX, targetY, inv.x, inv.y);
                    if (d <= 80) { daniarInvocador(inv.id, danoHechizo, 'demonlord'); }
                });
                if (demonlord.isAlive && demonlord.hp > 0) {
                    const d = getDistance(targetX, targetY, demonlord.x, demonlord.y);
                    if (d <= 130) {
                        demonlord.hp = Math.max(0, demonlord.hp - danoHechizo);
                        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoHechizo, tipo: 'fuego' });
                    }
                }
                
                io.emit('demonlordHechizoExplosion', { x: targetX, y: targetY, radio: radio, dano: danoHechizo });
                demonlord.casteandoHechizo = false;
            }, 1000);
            demonlord.flamaCooldown = 8000;
        }
    }


        if(demonlord.attackCooldown>0)demonlord.attackCooldown-=100;
}, 100);
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• IA DE ESQUELETOS (sin cambios) â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    esqueletos.forEach(e => {
        if (!e.isAlive) return;
        // ðŸ›ï¸ ZONA SEGURA: teletransportar esqueletos que esten dentro
        if (estaEnZonaSegura(e.x, e.y)) {
            // ðŸ›ï¸ ZONA SEGURA: esqueletos HUYEN hacia afuera
            const dxHuida = e.x - SAFE_ZONE.x;
            const dyHuida = e.y - SAFE_ZONE.y;
            const distHuida = Math.sqrt(dxHuida*dxHuida + dyHuida*dyHuida) || 1;
            const velHuida = CONFIG.SKELETON.SPEED * 1.5;
            const moveXHuida = (dxHuida / distHuida) * velHuida;
            const moveYHuida = (dyHuida / distHuida) * velHuida;
            const _nxHuida = Math.min(Math.max(e.x + moveXHuida, 50), 2950);
        const _nyHuida = Math.min(Math.max(e.y + moveYHuida, 50), 2950);
        if (!colisionaConMuro(_nxHuida, e.y, 20)) e.x = _nxHuida;
        if (!colisionaConMuro(e.x, _nyHuida, 20)) e.y = _nyHuida;
            if (Math.abs(dxHuida) > Math.abs(dyHuida)) e.dir = dxHuida > 0 ? 'Derecha' : 'Izquierda';
            else e.dir = dyHuida > 0 ? 'Abajo' : 'Arriba';
            emitirMovEsqueleto(e, true);
            return;
        }
        if (estaCongelado(e.id)) { emitirMovEsqueleto(e, false, true); return; }
        if (e.reviviendoHasta && Date.now() < e.reviviendoHasta) { emitirMovEsqueleto(e, false); return; }
        if (e.reviviendoHasta && Date.now() >= e.reviviendoHasta) { e.reviviendoHasta = null; }
        if (e.aturdido) { emitirMovEsqueleto(e, false); return; }
        if (e.isAlly) {
            const objAliado = buscarObjetivoAliado(e);
            let closest = objAliado.closest;
            let closestDist = objAliado.closestDist;
            if (!closest) {
                const owner = players[e.ownerId];
                if (owner && owner.isAlive) {
                    const d = getDistance(e.x, e.y, owner.x, owner.y);
                    if (d > 80) {
                        const dx = owner.x - e.x, dy = owner.y - e.y;
                        const velE = getVelocidadEsqueleto(e);
                        const moveX = (dx/d)*velE, moveY = (dy/d)*velE;
                        const newX = Math.min(Math.max(e.x+moveX,50),2950), newY = Math.min(Math.max(e.y+moveY,50),2950);
                        if (!colisionaConObjeto(newX,newY,20)) { e.x = newX; e.y = newY; }
                        if (Math.abs(dx)>Math.abs(dy)) e.dir = dx>0?'Derecha':'Izquierda'; else e.dir = dy>0?'Abajo':'Arriba';
                        emitirMovEsqueleto(e, true);
                    } else { emitirMovEsqueleto(e, false); }
                } else { emitirMovEsqueleto(e, false); }
                return;
            }
            const dx = closest.x - e.x, dy = closest.y - e.y, dist = Math.hypot(dx, dy);
            if (dist > 35) { moverEsqueletoHaciaObjetivo(e, closest); } else { emitirMovEsqueleto(e, false); }
            if (e.attackCooldown <= 0 && closestDist < 45) {
                e.attackCooldown = CONFIG.SKELETON.ATTACK_COOLDOWN;
                let hitbox = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 };
                switch(e.dir) { case 'Derecha': hitbox = { x: e.x + 15, y: e.y - 10, w: 25, h: 20 }; break; case 'Izquierda': hitbox = { x: e.x - 40, y: e.y - 10, w: 25, h: 20 }; break; case 'Arriba': hitbox = { x: e.x - 15, y: e.y - 35, w: 30, h: 20 }; break; case 'Abajo': hitbox = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 }; break; }
                io.emit('esqueletoAttackAnim', { id: e.id, targetId: closest.id, damage: 0, x: e.x, y: e.y, dir: e.dir, hitbox: hitbox });
                const esqueletoRef = e, closestRef = closest, hitboxRef = hitbox;
                setTimeout(() => {
                    if (!esqueletoRef.isAlive) return;
                    const esInvocador = closestRef.id && invocadores.find(i => i.id === closestRef.id);
                    let objetivoBody;
                    if (closestRef.id === 'demonlord') { objetivoBody = { x: demonlord.x - 25, y: demonlord.y - 40, w: 50, h: 80 }; }
                    else if (esInvocador) { objetivoBody = { x: closestRef.x - 5, y: closestRef.y + 15, w: 10, h: 10 }; }
                    else if (closestRef.isAlive) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                    else { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); return; }
                    if (rectanguloColisiona(hitboxRef, objetivoBody)) {
                        let damage = Math.max(0, CONFIG.SKELETON.ATTACK_DAMAGE + (esqueletoRef.damageBonus || 0));
                        if (closestRef.id === 'demonlord') {
                            // Los esqueletos NO le hacen daño al Demonlord
                            io.emit('esqueletoAttackHit', { id: esqueletoRef.id, targetId: closestRef.id, damage: 0, espadaX: hitboxRef.x + hitboxRef.w/2, espadaY: hitboxRef.y + hitboxRef.h/2 });
                        } else if (esInvocador) {
                            daniarInvocador(closestRef.id, Math.max(0, Math.floor(damage)), esqueletoRef.ownerId);
                            io.emit('esqueletoAttackHit', { id: esqueletoRef.id, targetId: closestRef.id, damage: Math.max(0, Math.floor(damage)), espadaX: hitboxRef.x + hitboxRef.w/2, espadaY: hitboxRef.y + hitboxRef.h/2 });
                        } else if (closestRef.isAlive && !closestRef.isAlly) {
                            closestRef.hp = Math.max(0, closestRef.hp - damage);
                            io.emit('enemyDamaged', { id: closestRef.id, x: closestRef.x, y: closestRef.y, dmg: Math.max(0, Math.floor(damage)) });
                            io.emit('esqueletoAttackHit', { id: esqueletoRef.id, targetId: closestRef.id, damage: Math.max(0, Math.floor(damage)), espadaX: hitboxRef.x + hitboxRef.w/2, espadaY: hitboxRef.y + hitboxRef.h/2 });
                            if (closestRef.hp <= 0) { closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now(); io.emit('esqueletoDeath', { id: closestRef.id, x: closestRef.x, y: closestRef.y, exp: CONFIG.SKELETON.EXP, attackers: [esqueletoRef.ownerId].filter(Boolean), dir: closestRef.dir || 'Abajo' }); if (esqueletoRef.ownerId) darExpAJugadorYEquipo(esqueletoRef.ownerId, CONFIG.SKELETON.EXP); }
                        }
                    } else { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); }
                }, 400);
            }
            if (e.attackCooldown > 0) e.attackCooldown -= 100;
            return;
        }
        const obj = buscarObjetivo(e);
        let closest = obj.closest;
        let closestDist = obj.closestDist;
        if (!closest) { emitirMovEsqueleto(e, false); return; }
        const dx = closest.x - e.x, dy = closest.y - e.y, dist = Math.hypot(dx, dy);
        if (dist > 35) { moverEsqueletoHaciaObjetivo(e, closest); } else { emitirMovEsqueleto(e, false); }
        if (e.attackCooldown <= 0 && closestDist < 45) {
            e.attackCooldown = CONFIG.SKELETON.ATTACK_COOLDOWN;
            let hitbox = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 };
            switch(e.dir) { case 'Derecha': hitbox = { x: e.x + 15, y: e.y - 10, w: 25, h: 20 }; break; case 'Izquierda': hitbox = { x: e.x - 40, y: e.y - 10, w: 25, h: 20 }; break; case 'Arriba': hitbox = { x: e.x - 15, y: e.y - 35, w: 30, h: 20 }; break; case 'Abajo': hitbox = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 }; break; }
            io.emit('esqueletoAttackAnim', { id: e.id, targetId: closest.id, damage: 0, x: e.x, y: e.y, dir: e.dir, hitbox: hitbox });
            const esqueletoRef = e, closestRef = closest, hitboxRef = hitbox;
            setTimeout(() => {
                if (!esqueletoRef.isAlive) return;
                let objetivoBody;
                if (players[closestRef.id]) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                else if (closestRef.id === 'demonlord') { objetivoBody = { x: demonlord.x - 25, y: demonlord.y - 40, w: 50, h: 80 }; }
                else if (closestRef.isAlly) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                else if (invocadores.find(i => i.id === closestRef.id)) { objetivoBody = { x: closestRef.x - 25, y: closestRef.y + 15, w: 10, h: 10 }; } else if (guardiasNPC.guardias.find(function(g){ return g.id === closestRef.id; })) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                else { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); return; }
                if (rectanguloColisiona(hitboxRef, objetivoBody)) {
                    let danioBase = Math.max(0, esqueletoRef.esBossEvento ? CONFIG_COFRE_MALDITO.BOSS_ATTACK_DAMAGE : CONFIG.SKELETON.ATTACK_DAMAGE), damage;
                    if (players[closestRef.id]) {
                        const j = players[closestRef.id];
                        if (esqueletoRef.esBossEvento) intentarRupturaDefensaBoss(j);
                        damage = Math.max(0, Math.floor(calcularDanoFinal(closestRef.id, danioBase, 'fisico')));
                        if (j && tieneHachaLegendaria(j)) { j.contraGolpeContador = (j.contraGolpeContador||0)+1; j.contraGolpeDanioAcumulado = (j.contraGolpeDanioAcumulado||0)+damage; if (j.contraGolpeContador >= 10) { j.contraGolpeBonus = Math.floor(j.contraGolpeDanioAcumulado*0.15); j.contraGolpeCargado = true; io.emit('contraGolpeCargado', { playerId: j.id }); j.contraGolpeContador = 0; j.contraGolpeDanioAcumulado = 0; io.to(j.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Contra-golpe listo! +${j.contraGolpeBonus} de dano.` }); } }
                        if (angelBloqueaDano(closestRef.id)) { io.emit('angelAbsorbe', { jugadorId: closestRef.id, x: closestRef.x, y: closestRef.y }); return; } closestRef.hp = Math.max(0, closestRef.hp - damage); emitirStatsJugador(closestRef.id);
                        if (j && j.className === 'CABALLERO') { const inv = inventariosJugadores[closestRef.id]; const escId = j.equipamiento?.escudo; if (escId && inv && inv.items) { const esc = inv.items.find(i => i.id === escId); if (esc && esc.nombre && esc.nombre.includes('Escudo Espejo')) { const prob = esc.nombre.includes('+++') ? 0.30 : (esc.nombre.includes('++') ? 0.20 : 0.15); if (Math.random() < prob) { const ese = esqueletos.find(e => e.id === esqueletoRef.id); if (ese) { ese.hp = Math.max(0, ese.hp - damage); io.emit('enemyDamaged', { id: ese.id, x: ese.x, y: ese.y, dmg: damage }); } } } } }
                    } else if (closestRef.id === 'demonlord') { damage = 0; io.emit('esqueletoAttackHit', { id: esqueletoRef.id, targetId: closestRef.id, damage: 0, espadaX: hitboxRef.x + hitboxRef.w/2, espadaY: hitboxRef.y + hitboxRef.h/2 }); return; }
                    else if (closestRef.isAlly) { damage = danioBase; closestRef.hp = Math.max(0, closestRef.hp - damage); io.emit('enemyDamaged', { id: closestRef.id, x: closestRef.x, y: closestRef.y, dmg: Math.max(0, Math.floor(damage)) }); if (closestRef.hp <= 0) { closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now(); io.emit('esqueletoDeath', { id: closestRef.id, x: closestRef.x, y: closestRef.y, exp: 0, attackers: [], dir: closestRef.dir || 'Abajo' }); } }
                    else if (invocadores.find(i => i.id === closestRef.id)) { damage = danioBase; daniarInvocador(closestRef.id, damage, esqueletoRef.ownerId); } else if (closestRef.tipo === 'guardia' || guardiasNPC.guardias.find(function(g){ return g.id === closestRef.id; })) { damage = danioBase; guardiasNPC.danarGuardia(closestRef, damage, esqueletoRef.ownerId); }
                    io.emit('esqueletoAttackHit', { id: esqueletoRef.id, targetId: closestRef.id, damage: Math.max(0, Math.floor(damage)), espadaX: hitboxRef.x + hitboxRef.w/2, espadaY: hitboxRef.y + hitboxRef.h/2 });
                    if (closestRef.hp <= 0) {

                        if (closestRef.id === 'demonlord') { closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now(); io.emit('demonlordDeath', { x: closestRef.x, y: closestRef.y }); setTimeout(() => { demonlord.hp = CONFIG.DEMONLORD.MAX_HP; demonlord.isAlive = true; demonlord.x = 2000; demonlord.y = 2600; io.emit('demonlordRespawn', { x: demonlord.x, y: demonlord.y }); }, CONFIG.DEMONLORD.RESPAWN_TIME); }
                        else if (players[closestRef.id]) { closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now(); io.emit('playerDeath', { id: closestRef.id, name: closestRef.name });
                            demonlord._estaRiendoServer = true;
                            // [FIX RISA] io.emit('demonlordRisa', { x: demonlord.x, y: demonlord.y });
                            setTimeout(() => { demonlord._estaRiendoServer = false; }, 2500);
                        }
                    }
                } else { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); }
            }, 400);
        }
        if (e.attackCooldown > 0) e.attackCooldown -= 100;
    });
}, 150);
setInterval(() => {
  const enemigosVivos = esqueletos.filter(e => e.isAlive && !e.isAlly).length;
  const aliadosVivos  = esqueletos.filter(e => e.isAlive && e.isAlly).length;
  console.log(`Esqueletos vivos: ${enemigosVivos} enemigos + ${aliadosVivos} aliados (total ${enemigosVivos + aliadosVivos})`);
}, 10000);
setInterval(() => { if (demonlord.isAlive && Math.random() < 0.3) io.emit('demonlordAtkVisual', { dir: demonlord.dir, esFuerte: Math.random() < 0.3 }); }, 2000);
setInterval(() => {
    // Sincronizar vida de esqueletos con los clientes (cualquier fuente de daño)
    const cambiosHP = [];
    esqueletos.forEach(e => {
        e.damageBonus = 0;
        const maxHp = e.maxHp || CONFIG.SKELETON.MAX_HP;
        if (e.isAlive && e._hpEnviada !== e.hp) { e._hpEnviada = e.hp; cambiosHP.push({ id: e.id, hp: e.hp, maxHp: maxHp }); }
    });
    if (cambiosHP.length) io.emit('esqueletosHP', cambiosHP);
}, 1000);

// ══════════════════════════════════════════════════════════════
// ❄️ ELEMENTALES DE HIELO — SOLO CIUDAD NEVADA
// ══════════════════════════════════════════════════════════════
function emitirMovElemental(e, isMoving) {
    const prev = e._netMov;
    const ahora = Date.now();
    if (prev && prev.x === e.x && prev.y === e.y && prev.dir === e.dir && prev.isMoving === !!isMoving && (ahora - prev.t) < 1000) return;
    e._netMov = { x: e.x, y: e.y, dir: e.dir, isMoving: !!isMoving, t: ahora };
    io.emit('elementalMoved', { id: e.id, x: Math.round(e.x), y: Math.round(e.y), dir: e.dir, isMoving: !!isMoving });
}

function hayJugadorEnNevado() {
    for (let id in players) {
        if (players[id] && players[id].isAlive && (jugadoresEnMapa[id] || 'principal') === 'nevado') return true;
    }
    return false;
}

function dirHaciaElemental(dx, dy) {
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Derecha' : 'Izquierda') : (dy > 0 ? 'Abajo' : 'Arriba');
}

function buscarObjetivoElemental(e) {
    let mejor = null, mejorId = null, mejorDist = Infinity;
    for (let id in players) {
        const p = players[id];
        if (!p || !p.isAlive) continue;
        if ((jugadoresEnMapa[id] || 'principal') !== 'nevado') continue;
        if (p.nevadoX === undefined || p.nevadoY === undefined) continue;
        const d = getDistance(e.x, e.y, p.nevadoX, p.nevadoY);
        if (d < mejorDist && d <= CONFIG.ELEMENTAL.VISION_RANGE) { mejorDist = d; mejor = p; mejorId = id; }
    }
    return mejor ? { jugador: mejor, id: mejorId, dist: mejorDist } : null;
}

function matarJugadorEnNevado(jugadorId) {
    const p = players[jugadorId];
    if (!p || !p.isAlive) return;
    p.isAlive = false;
    p.hp = 0;
    p.muerteTimestamp = Date.now();
    emitirStatsJugador(jugadorId);
    io.emit('playerDeath', { id: jugadorId, name: p.name, nevado: true });
    esqueletos.forEach(e => { if (e.targetId === jugadorId) { e.targetId = null; e.targetType = null; } });
    // Igual que en el mapa principal: esperar y revivir en el pueblo, salvo que un clerigo lo reviva antes
    setTimeout(() => {
        const jj = players[jugadorId];
        if (jj && !jj.isAlive) revivirJugador(jugadorId);
    }, CONFIG.PLAYER.RESPAWN_TIME);
}

function daniarJugadorElemental(jugadorId, danio, tipo, x, y) {
    const p = players[jugadorId];
    if (!p || !p.isAlive) return 0;
    const dmg = Math.max(0, Math.floor(calcularDanoFinal(jugadorId, danio, tipo)));
    if (dmg <= 0) return 0;
    if (p.hp - dmg <= 0) {
        matarJugadorEnNevado(jugadorId);
        return dmg;
    }
    p.hp = Math.max(0, p.hp - dmg);
    emitirStatsJugador(jugadorId);
    return dmg;
}

function matarElemental(el, socketId) {
    el.isAlive = false;
    el.estado = 'idle';
    const oroBase = CONFIG.ELEMENTAL.ORO_MIN + Math.floor(Math.random() * (CONFIG.ELEMENTAL.ORO_MAX - CONFIG.ELEMENTAL.ORO_MIN + 1));
    const oro = aplicarOroExtra(socketId, oroBase);
    io.emit('elementalDeath', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), dir: el.dir, oro: oro, exp: CONFIG.ELEMENTAL.EXP });
    darExpAJugadorYEquipo(socketId, CONFIG.ELEMENTAL.EXP);
    setTimeout(() => {
        if (el.isAlive) return;
        const pos = posicionSpawnElemental();
        el.x = pos.x; el.y = pos.y;
        el.hp = CONFIG.ELEMENTAL.MAX_HP;
        el.isAlive = true; el.dir = 'Abajo'; el.estado = 'idle';
        el.attackCooldown = 0; el.castCooldown = 2500;
        el.attackers = []; el.ultimoAtacanteId = null; el._netMov = null;
        io.emit('elementalNew', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), hp: el.hp, maxHp: el.maxHp, dir: el.dir });
    }, CONFIG.ELEMENTAL.RESPAWN_TIME);
}

setInterval(() => {
    if (!hayJugadorEnNevado()) return;
    for (const el of elementales) {
        if (!el.isAlive) continue;
        if (el.attackCooldown > 0) el.attackCooldown -= 150;
        if (el.castCooldown > 0) el.castCooldown -= 150;
        if (el.estado === 'cast') { emitirMovElemental(el, false); continue; }
        const obj = buscarObjetivoElemental(el);
        if (!obj) { emitirMovElemental(el, false); continue; }
        const p = obj.jugador;
        const dx = p.nevadoX - el.x, dy = p.nevadoY - el.y, dist = Math.hypot(dx, dy);
        el.dir = dirHaciaElemental(dx, dy);
        // A los "perdidos" (jugadores lejos) les lanza una estaca de hielo
        if (dist > CONFIG.ELEMENTAL.STAKE_MIN_RANGE && el.castCooldown <= 0) {
            el.castCooldown = CONFIG.ELEMENTAL.STAKE_COOLDOWN;
            el.estado = 'cast';
            const objetivoId = obj.id;
            io.emit('elementalCast', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), dir: el.dir, targetId: objetivoId });
            emitirMovElemental(el, false);
            setTimeout(() => {
                el.estado = 'idle';
                if (!el.isAlive) return;
                const p2 = players[objetivoId];
                if (!p2 || !p2.isAlive || (jugadoresEnMapa[objetivoId] || 'principal') !== 'nevado' || p2.nevadoX === undefined) return;
                const origenX = el.x, origenY = el.y;
                const destinoX = p2.nevadoX, destinoY = p2.nevadoY;
                el.dir = dirHaciaElemental(destinoX - origenX, destinoY - origenY);
                io.emit('elementalStake', { id: el.id, x: Math.round(origenX), y: Math.round(origenY), toX: Math.round(destinoX), toY: Math.round(destinoY), dir: el.dir, duracion: CONFIG.ELEMENTAL.STAKE_TRAVEL_MS });
                setTimeout(() => {
                    const p3 = players[objetivoId];
                    if (!p3 || !p3.isAlive || (jugadoresEnMapa[objetivoId] || 'principal') !== 'nevado' || p3.nevadoX === undefined) return;
                    if (getDistance(p3.nevadoX, p3.nevadoY, destinoX, destinoY) > 85) {
                        io.emit('elementalStakeMiss', { targetId: objetivoId, x: Math.round(destinoX), y: Math.round(destinoY) });
                        return;
                    }
                    const dmgReal = daniarJugadorElemental(objetivoId, CONFIG.ELEMENTAL.STAKE_DAMAGE, 'magico', destinoX, destinoY);
                    io.emit('elementalStakeHit', { targetId: objetivoId, x: Math.round(destinoX), y: Math.round(destinoY), damage: dmgReal });
                }, CONFIG.ELEMENTAL.STAKE_TRAVEL_MS);
            }, 420);
            continue;
        }
        if (dist > 46) {
            const vel = CONFIG.ELEMENTAL.SPEED;
            el.x = Math.min(Math.max(el.x + (dx / dist) * vel, 60), 2940);
            el.y = Math.min(Math.max(el.y + (dy / dist) * vel, 60), 2940);
            emitirMovElemental(el, true);
            continue;
        }
        emitirMovElemental(el, false);
        // Cuerpo a cuerpo exacto al esqueleto
        if (el.attackCooldown <= 0) {
            el.attackCooldown = CONFIG.ELEMENTAL.ATTACK_COOLDOWN;
            const objetivoId = obj.id;
            io.emit('elementalAttackAnim', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), dir: el.dir, targetId: objetivoId });
            setTimeout(() => {
                if (!el.isAlive) return;
                const p2 = players[objetivoId];
                if (!p2 || !p2.isAlive || (jugadoresEnMapa[objetivoId] || 'principal') !== 'nevado' || p2.nevadoX === undefined) return;
                if (getDistance(el.x, el.y, p2.nevadoX, p2.nevadoY) > 80) {
                    io.emit('elementalAttackMiss', { id: el.id, targetId: objetivoId, x: Math.round(el.x), y: Math.round(el.y) });
                    return;
                }
                const dmgReal = daniarJugadorElemental(objetivoId, CONFIG.ELEMENTAL.ATTACK_DAMAGE, 'fisico', el.x, el.y);
                io.emit('elementalAttackHit', { id: el.id, targetId: objetivoId, x: Math.round(el.x), y: Math.round(el.y), damage: dmgReal });
            }, 280);
        }
    }
}, 150);

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• DRENAJE PASIVO DEL BASTÃ“N DE SANGRE (sin cambios) â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    const ahora = Date.now();
    for (let socketId in players) {
        const j = players[socketId];
        if (!j || !j.isAlive) continue;
        const armaId = j.equipamiento?.arma;
        if (!armaId) continue;
        const inv = inventariosJugadores[socketId];
        if (!inv || !inv.items) continue;
        const arma = inv.items.find(i => i.id === armaId);
        if (!arma || !arma.idBase || !arma.idBase.includes('bastondesangre')) continue;
        const nivelOscuridadJugador = j.stats?.atqOscuridad || 0;
        const nivelRequerido = arma.nivelOscuridadReq || 10;
        if (nivelOscuridadJugador < nivelRequerido) continue;
        if (!j.ultimoDrenajeSangre) j.ultimoDrenajeSangre = 0;
        if (ahora - j.ultimoDrenajeSangre < 10000) continue;
        let objetivoDrenaje = null;
        let menorDistancia = 200;
        for (let e of esqueletos) { if (e.isAlive && !e.isAlly) { const dist = getDistance(j.x, j.y, e.x, e.y); if (dist < menorDistancia) { menorDistancia = dist; objetivoDrenaje = e; } } }
        if (demonlord.isAlive && demonlord.hp > 0) { const dist = getDistance(j.x, j.y, demonlord.x, demonlord.y); if (dist < menorDistancia) { menorDistancia = dist; objetivoDrenaje = demonlord; } }
        if (!objetivoDrenaje) continue;
        const porcentajeDrenaje = arma.danoSangre || 15;
        const vidaEnemigo = objetivoDrenaje.hp;
        const drenaje = Math.floor(vidaEnemigo * (porcentajeDrenaje / 100));
        objetivoDrenaje.hp = Math.max(0, objetivoDrenaje.hp - drenaje);
j.hp = Math.min(j.maxHp, j.hp + drenaje);
j.ultimoDrenajeSangre = ahora;
const idObjetivo = objetivoDrenaje.id || 'demonlord';
io.emit('enemyDamaged', { id: idObjetivo, x: objetivoDrenaje.x, y: objetivoDrenaje.y, dmg: drenaje, tipo: 'sangre' });
emitirStatsJugador(socketId);
        io.to(socketId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ©¸ Drenaste ${drenaje} HP (${porcentajeDrenaje}%)` });
        if (objetivoDrenaje.hp <= 0 && idObjetivo !== 'demonlord') {
            objetivoDrenaje.isAlive = false;
            io.emit('esqueletoDeath', { id: objetivoDrenaje.id, x: objetivoDrenaje.x, y: objetivoDrenaje.y, exp: CONFIG.SKELETON.EXP, attackers: [socketId], dir: objetivoDrenaje.dir || 'Abajo' });
            setTimeout(() => { if (!objetivoDrenaje.isAlive && !objetivoDrenaje.isAlly) { objetivoDrenaje.isAlive = true; objetivoDrenaje.hp = CONFIG.SKELETON.MAX_HP; const posDren = posicionSpawnEnemigo(); objetivoDrenaje.x = posDren.x; objetivoDrenaje.y = posDren.y; io.emit('esqueletoNew', { id: objetivoDrenaje.id, x: objetivoDrenaje.x, y: objetivoDrenaje.y }); } }, CONFIG.SKELETON.RESPAWN_TIME);
        }
    }
}, 10000);

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• IA DE INVOCADORES (sin cambios) â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    const ahora = Date.now();
    invocadores.forEach(inv => {
        if (!inv.isAlive) return;
        if (estaEnZonaSegura(inv.x, inv.y)) {
            // ðŸ›ï¸ ZONA SEGURA: invocadores HUYEN hacia afuera
            const dxHuida = inv.x - SAFE_ZONE.x;
            const dyHuida = inv.y - SAFE_ZONE.y;
            const distHuida = Math.sqrt(dxHuida*dxHuida + dyHuida*dyHuida) || 1;
            const velHuida = CONFIG.INVOCADOR.SPEED_RUN || 9;
            const moveXHuida = (dxHuida / distHuida) * velHuida;
            const moveYHuida = (dyHuida / distHuida) * velHuida;
            const _nxH = Math.min(Math.max(inv.x + moveXHuida, 50), 2950);
        const _nyH = Math.min(Math.max(inv.y + moveYHuida, 50), 2950);
        if (!colisionaConMuro(_nxH, inv.y, 30)) inv.x = _nxH;
        if (!colisionaConMuro(inv.x, _nyH, 30)) inv.y = _nyH;
            if (Math.abs(dxHuida) > Math.abs(dyHuida)) inv.dir = dxHuida > 0 ? 'right' : 'left';
            else inv.dir = dyHuida > 0 ? 'down' : 'up';
            io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: true, estado: 'huir' });
            return;
        }
        if (estaCongelado(inv.id)) { io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle', congelado: true }); return; }
        if (inv.estado === 'reaparecer') { if (ahora - inv.escapeInicio > 300) { inv.estado = 'idle'; io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle' }); } return; }
        if (inv.estado === 'huir') {
            const tiempoHuyendo = ahora - inv.escapeInicio;
            if (tiempoHuyendo > CONFIG.INVOCADOR.ESCAPE_RUN_DURATION) { inv.estado = 'escapar'; io.emit('invocadorTeleportStart', { id: inv.id, dir: inv.dir }); setTimeout(() => { teletransportarInvocador(inv.id); }, 800); return; }
            const atacante = players[inv.ultimoAtacanteId];
            if (atacante && atacante.isAlive) {
                const dx = inv.x - atacante.x, dy = inv.y - atacante.y, dist = Math.hypot(dx, dy) || 1;
                const moveX = (dx / dist) * CONFIG.INVOCADOR.SPEED_RUN, moveY = (dy / dist) * CONFIG.INVOCADOR.SPEED_RUN;
                const newX = Math.min(Math.max(inv.x + moveX, 50), 2950), newY = Math.min(Math.max(inv.y + moveY, 50), 2950);
                if (!colisionaConObjeto(newX, newY, 30)) { inv.x = newX; inv.y = newY; }
                if (Math.abs(dx) > Math.abs(dy)) inv.dir = dx > 0 ? 'right' : 'left'; else inv.dir = dy > 0 ? 'down' : 'up';
                io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: true, estado: 'huir' });
            } else { inv.estado = 'idle'; }
            return;
        }
        let jugadorCercano = null;
        let menorDist = Infinity;
        for (let id in players) { const p = players[id]; if (p && p.isAlive && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') { const d = getDistance(inv.x, inv.y, p.x, p.y); if (d < menorDist) { menorDist = d; jugadorCercano = p; } } }
        if (!jugadorCercano || menorDist > CONFIG.INVOCADOR.VISION_RANGE) { io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle' }); return; }
        const dx = jugadorCercano.x - inv.x, dy = jugadorCercano.y - inv.y, dist = Math.hypot(dx, dy);
        if (dist < CONFIG.INVOCADOR.SAFE_DISTANCE) {
            if (dist < CONFIG.INVOCADOR.MELEE_RANGE && !inv.atacandoMelee && ahora - (inv.ultimoAtaqueMelee || 0) > CONFIG.INVOCADOR.ATTACK_COOLDOWN_MELEE) {
                inv.ultimoAtaqueMelee = ahora;
                inv.atacandoMelee = true;
                if (Math.abs(dx) > Math.abs(dy)) inv.dir = dx > 0 ? 'right' : 'left'; else inv.dir = dy > 0 ? 'down' : 'up';
                io.emit('invocadorAttackMelee', { id: inv.id, dir: inv.dir });
                const jugadorRef = jugadorCercano;
                setTimeout(() => {
                    if (!inv.isAlive || !jugadorRef || !jugadorRef.isAlive) { inv.atacandoMelee = false; return; }
                    const distAhora = getDistance(inv.x, inv.y, jugadorRef.x, jugadorRef.y);
                    if (distAhora < CONFIG.INVOCADOR.MELEE_RANGE + 20) {
                        const jObj = players[jugadorRef.id];
                        if (jObj && jObj.stats && jObj.stats.destreza > 0) { const esquiva = 5 + (jObj.stats.destreza || 0); if (Math.random() * 100 < esquiva) { io.to(jugadorRef.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'âš¡ Esquivaste el ataque del invocador!' }); inv.atacandoMelee = false; return; } }
                        const damage = CONFIG.INVOCADOR.ATTACK_DAMAGE;
                        const danoFinal = calcularDanoFinal(jugadorRef.id, damage, 'fisico');
                        if (angelBloqueaDano(jugadorRef.id)) { io.emit('angelAbsorbe', { jugadorId: jugadorRef.id, x: jugadorRef.x, y: jugadorRef.y }); inv.atacandoMelee = false; return; }
jugadorRef.hp = Math.max(0, jugadorRef.hp - danoFinal);
emitirStatsJugador(jugadorRef.id);
io.emit('invocadorAttackHit', { targetId: jugadorRef.id, damage: danoFinal, x: jugadorRef.x, y: jugadorRef.y });
                        if (jugadorRef.hp <= 0) { jugadorRef.isAlive = false; io.emit('playerDeath', { id: jugadorRef.id, name: jugadorRef.name }); setTimeout(() => revivirJugador(jugadorRef.id), CONFIG.PLAYER.RESPAWN_TIME); }
                    }
                    inv.atacandoMelee = false;
                }, 400);
            }
            const moveX = -(dx / dist) * CONFIG.INVOCADOR.SPEED, moveY = -(dy / dist) * CONFIG.INVOCADOR.SPEED;
            const newX = Math.min(Math.max(inv.x + moveX, 50), 2950), newY = Math.min(Math.max(inv.y + moveY, 50), 2950);
            if (!colisionaConObjeto(newX, newY, 30)) { inv.x = newX; inv.y = newY; }
            if (Math.abs(dx) > Math.abs(dy)) inv.dir = dx > 0 ? 'left' : 'right'; else inv.dir = dy > 0 ? 'up' : 'down';
            if (!inv.atacandoMelee) io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: true, estado: 'alejarse' });
        } else if (dist > CONFIG.INVOCADOR.MAX_DISTANCE) {
            const moveX = (dx / dist) * CONFIG.INVOCADOR.SPEED, moveY = (dy / dist) * CONFIG.INVOCADOR.SPEED;
            const newX = Math.min(Math.max(inv.x + moveX, 50), 2950), newY = Math.min(Math.max(inv.y + moveY, 50), 2950);
            if (!colisionaConObjeto(newX, newY, 30)) { inv.x = newX; inv.y = newY; }
            if (Math.abs(dx) > Math.abs(dy)) inv.dir = dx > 0 ? 'right' : 'left'; else inv.dir = dy > 0 ? 'down' : 'up';
            io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: true, estado: 'acercarse' });
        } else {
            if (Math.abs(dx) > Math.abs(dy)) inv.dir = dx > 0 ? 'right' : 'left'; else inv.dir = dy > 0 ? 'down' : 'up';
            if (!inv.atacandoMelee) io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle' });
        }
        if (!inv.furiaActiva && ahora - inv.furiaCooldown > CONFIG.INVOCADOR.FURIA_COOLDOWN) { const misEsq = esqueletos.filter(e => e.isAlive && e.ownerId === inv.id); if (misEsq.length >= CONFIG.INVOCADOR.FURIA_MIN_SKELETONS) { activarFuriaInvocador(inv.id); return; } }
        if (ahora - inv.attackCooldown > CONFIG.INVOCADOR.ATTACK_COOLDOWN) { const propios = esqueletos.filter(e => e.isAlive && e.ownerId === inv.id); if (propios.length < CONFIG.INVOCADOR.MAX_SKELETONS) { inv.attackCooldown = ahora; io.emit('invocadorAttack', { id: inv.id, dir: inv.dir }); setTimeout(() => { invocarEsqueletosDelInvocador(inv.id); }, 700); } }
        if (inv.furiaActiva && ahora >= inv.furiaFin) { desactivarFuriaInvocador(inv.id); }
    });
}, 150);

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• NUEVO: INTERVALO DE DETECCIÃ“N DE ATAQUES A PILARES â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    // Este intervalo sirve para que los pilares se regeneren y las ventanas de 24h expiren
    // (la regeneracion real esta en regenerarPilares(), llamada cada 60s)
    // Aca solo verificamos si algun pilar esta siendo atacado por jugadores cercanos
    // y mandamos la alarma correspondiente.
    pilares.forEach(p => {
        if (!p.duenoId) return;
        const ahora = Date.now();
        // Verificar si hay jugadores enemigos cerca (dentro del radio de alarma)
        for (let socketId in players) {
            const j = players[socketId];
            if (!j || !j.isAlive) continue;
            if (esAliadoDelDueno(p, socketId)) continue;
            const dist = getDistance(j.x, j.y, p.x, p.y);
            if (dist < CONFIG.PILARES.RADIO_ALARMA && (ahora - (p.ultimoAtaque || 0) < 10000)) {
                // Hay un enemigo cerca Y el pilar fue atacado hace poco: mandar alarma
                enviarAlertaPilar(p, socketId, 0);
                break;
            }
        }
    });
}, 5000);

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• FIN PARTE 2/3 â€” SERVIDOR â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• PARTE 3/3 â€” SERVIDOR: CONEXIONES, EVENTOS, CIERRE â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

io.on('connection', (socket) => {
    console.log('Cliente conectado:', socket.id);
    skillCooldowns[socket.id] = { furiaNecrotica: 0 };
    jugadoresEnMapa[socket.id] = 'principal';

    // â•â•â• Sincronizar nivel cliente â†’ server â•â•â•
    socket.on('sincronizarNivel', (data) => {
        const j = players[socket.id];
        if (!j) return;

        const nivelCliente = parseInt(data.level) || 1;
        const nivelServer = parseInt(j.level) || 1;

        // Solo actualizar si el cliente tiene un nivel MÃS ALTO
        if (nivelCliente > nivelServer) {
            j.level = nivelCliente;
            j.exp = parseInt(data.exp) || 0;
        }

        // Sincronizar stats (puntosDisponibles, puntosEspecialidad, especialidades, academia, etc.)
        if (data.stats && typeof data.stats === 'object') {
            const statsRecibidos = data.stats;
            for (let k in statsRecibidos) {
                const val = statsRecibidos[k];

                // â”€â”€â”€ Campos numericos simples (puntos, especialidades, atributos) â”€â”€â”€
                if (typeof val === 'number' && !isNaN(val)) {
                    j.stats[k] = Math.max(j.stats[k] || 0, val);
                }

                // â”€â”€â”€ Academia (objeto anidado) â”€â”€â”€
                else if (k === 'academia' && val && typeof val === 'object') {
                    if (!j.academia) j.academia = { oro: 0, hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0 };
                    for (let tech in val) {
                        if (typeof val[tech] === 'number' && !isNaN(val[tech])) {
                            j.academia[tech] = Math.max(j.academia[tech] || 0, val[tech]);
                        }
                    }
                }
            }
        }

        // Forzar refresh del ranking para todos
        reemitirRanking();
    });

    // â•â•â• Sincronizar especialidades cliente â†’ server â•â•â•
    socket.on('sincronizarEspecialidades', (data) => {
        const j = players[socket.id];
        if (!j) {
            console.log('âŒ [sincronizarEspecialidades] Jugador NO existe:', socket.id);
            return;
        }
        if (!j.stats) j.stats = {};

        const especialidades = ['fe', 'juicio', 'plegarias', 'templanza', 'angel', 'atqLuz', 'bendito',
                                'corte', 'regeneracion', 'destreza', 'virtuoso', 'brutalidad', 'actoFugaz',
                                'sacrificio', 'furia', 'critico', 'legion',
                                'atqFuego', 'atqAgua', 'atqViento', 'atqTierra', 'atqOscuridad',
                                'defFuego', 'defAgua', 'defViento', 'defRayo', 'defLuz', 'defOscuridad'];

        especialidades.forEach(stat => {
            if (data[stat] !== undefined) {
                j.stats[stat] = Math.max(0, parseInt(data[stat]) || 0);
            }
        });

        console.log('âœ… [sincronizarEspecialidades] Stats actualizados:', {
            fe: j.stats.fe, juicio: j.stats.juicio, plegarias: j.stats.plegarias
        });
    });

    // â•â•â• Sincronizar mana cliente â†’ server â•â•â•
    socket.on('sincronizarMana', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const manaCliente = parseInt(data.mana);
        if (isNaN(manaCliente)) return;
        // El cliente es la fuente de verdad del GASTO de mana (skills que se pagan locales)
        j.mana = Math.max(0, Math.min(j.maxMana || 100, manaCliente));
    });

    // â•â•â• Sincronizar aguante (skills que lo consumen en el cliente) â•â•â•
    socket.on('sincronizarAguante', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const aguanteCliente = parseInt(data.aguante);
        if (!isNaN(aguanteCliente)) {
            j.aguante = Math.max(0, Math.min(j.maxAguante || 100, aguanteCliente));
        }
    });

    // â•â•â• BUFFS: pedir buffs activos â•â•â•
    socket.on('solicitarBuffsActivos', () => {
        const j = players[socket.id];
        if (!j || !j.buffs) { socket.emit('buffsActivos', {}); return; }
        const ahora = Date.now();
        const activos = {};
        for (let nombre in j.buffs) {
            const b = j.buffs[nombre];
            if (b && b.fin && ahora < b.fin) {
                activos[nombre] = {
                    valor: b.valor || b.danoBonus || 0,
                    defBonus: b.defBonus || 0,
                    restante: b.fin - ahora
                };
            }
        }
        console.log(`ðŸ“¤ Buffs activos de ${j.name}:`, JSON.stringify(activos));
        socket.emit('buffsActivos', activos);
    });

    // â•â•â• EMISIONES INICIALES â•â•â•

    // â•â•â• BUFFS: pedir buffs activos â•â•â•
    socket.on('solicitarBuffsActivos', () => {
        const j = players[socket.id];
        if (!j || !j.buffs) { socket.emit('buffsActivos', {}); return; }
        const ahora = Date.now();
        const activos = {};
        for (let nombre in j.buffs) {
            const b = j.buffs[nombre];
            if (b && b.fin && ahora < b.fin) {
                activos[nombre] = {
                    valor: b.valor || b.danoBonus || 0,
                    defBonus: b.defBonus || 0,
                    restante: b.fin - ahora
                };
            }
        }
        console.log(`ðŸ“¤ Buffs activos de ${j.name}:`, JSON.stringify(activos));
        socket.emit('buffsActivos', activos);
    });

    // â•â•â• EMISIONES INICIALES â•â•â•
    socket.emit('arbolesIniciales', arboles);
    socket.emit('rocasIniciales', rocas);
    socket.emit('minasIniciales', minas);
    socket.emit('esqueletosIniciales', esqueletos.filter(e => e.isAlive === true));
    socket.emit('currentPlayers', players);
    // âœ… Snapshot completo de todos los jugadores ya conectados
Object.keys(players).forEach(id => {
    if (id !== socket.id) {
        socket.emit('playerSnapshot', {
            id: id,
            x: players[id].x,
            y: players[id].y,
            dir: players[id].dir || 'Abajo',
            isMoving: false,
            hp: players[id].hp,
            maxHp: players[id].maxHp,
            mana: players[id].mana,
            maxMana: players[id].maxMana,
            className: players[id].className,
            name: players[id].name,
            isAlive: players[id].isAlive
        });
    }
});
    socket.emit('demonlordState', { hp: demonlord.hp, isAlive: demonlord.isAlive, x: demonlord.x, y: demonlord.y, dir: demonlord.dir });
    cofres.forEach(cf => socket.emit('cofreEstado', { tipo: cf.tipo, x: cf.x, y: cf.y, abierto: cf.abierto }));
    socket.emit('invocadoresIniciales', invocadores);
    // â•â•â• NUEVO: EMISIONES DE LIGAS â•â•â•
    // (los pilares se envian dentro de newPlayer, despues de crear el jugador)
    socket.emit('ligasIniciales', { ligas: obtenerRankingLigas() });

    socket.on('newPlayer', (d) => { console.log('ðŸ“¥ [SERVER newPlayer] esPartidaNueva =', d.esPartidaNueva, '| nombre =', d.name);
    const bs = CONFIG.PLAYER.BASE_STATS[d.class] || CONFIG.PLAYER.BASE_STATS.warrior;
    let atq = 15, hpInicial = 500;
    if (d.className === 'BARBARO') { atq = 80; hpInicial = 800; }
    else if (d.className === 'CABALLERO') { atq = 50; hpInicial = 500; }
    else if (d.className === 'WARRIOR') { atq = 50; hpInicial = 500; }
    else if (d.className === 'MAGO') { atq = 15; hpInicial = 300; }
    else if (d.className === 'NECROMANCER') { atq = 15; hpInicial = 300; }
    else if (d.className === 'CLERIGO') { atq = 40; hpInicial = 500; }

    // âœ… FIX: sumar bonus de academia al HP inicial (SOLO si NO es partida nueva)
    if (!d.esPartidaNueva && academiaPersistencia[d.name] && academiaPersistencia[d.name].academia) {
        const ac = academiaPersistencia[d.name].academia;
        hpInicial += (ac.hp || 0) * ACADEMIA_BONUS.hp;
    }

    players[socket.id] = {
        id: socket.id, x: 857, y: 1197, class: (d.class || 'warrior').toLowerCase(), name: d.name, className: d.className,
        hp: hpInicial, maxHp: hpInicial, isAlive: true, deathCount: 0, deathPosition: null,
        team: 'Sin Team', level: 1, exp: 0, dir: 'Abajo', mapa: 'principal',
        stats: {
            fuerza: bs.fuerza, defensaFisica: bs.defensaFisica, defensaMagica: bs.defensaMagica,
            agilidad: bs.agilidad, vitalidad: bs.vitalidad, puntosDisponibles: 5, puntosEspecialidad: 0,
            defFuego: 0, defAgua: 0, defViento: 0, defRayo: 0, defLuz: 0, defOscuridad: 0,
            corte: 0, regeneracion: 0, destreza: 0, virtuoso: 0, brutalidad: 0, actoFugaz: 0,
            bendito: 0, sacrificio: 0, furia: 0, critico: 0,
            atqFuego: 0, atqAgua: 0, atqViento: 0, atqTierra: 0, atqLuz: 0, atqOscuridad: 0, juicio: 0, templanza: 0, fe: 0, angel: 0, plegarias: 0,
        },
        minerales: {},
        equipamiento: { cabeza: null, pecho: null, piernas: null, pies: null, arma: null, escudo: null, ring1: null, ring2: null, collar: null },
        mana: bs.mana || 100, maxMana: bs.mana || 100,
        esqueletosSummon: 0,
        skillsEquipadas: d.className === 'NECROMANCER' ? ['levantar_muerto', 'furia_necrotica', 'ataque_distancia'] : (d.className === 'MAGO' ? ['fireball'] : []),
        attackSpeedModifier: bs.attackSpeed || 1.0,
        baseDamage: bs.baseDamage || 50,
        ataqueFisico: atq,
contraGolpeContador: 0, contraGolpeDanioAcumulado: 0, contraGolpeCargado: false, contraGolpeBonus: 0,
// â•â•â• NUEVO: estado del Ãngel â•â•â•
angelInmuneHasta: 0,
angelUltimoUso: 0,
    // â•â•â• NUEVO: ACADEMIA â•â•â•
    cristanite: 0,
    academia: {
        oro: 0,
        hp: 0,
        atkFis: 0,
        atkMag: 0,
        defFis: 0,
        defMag: 0
    },
    magiaElegida: null
};
    jugadoresEnMapa[socket.id] = 'principal';

    // â•â•â• FIX INVENTARIO: migrar inventario huerfano por nombre â•â•â•
    let inventarioMigrado = null;
    if (!d.esPartidaNueva && !inventariosJugadores[socket.id]) {
        for (let viejoId in inventariosJugadores) {
            const inv = inventariosJugadores[viejoId];
            if (!inv || !inv.items) continue;
            if (players[viejoId]) continue;
            if (inv._nombreJugador && inv._nombreJugador.toLowerCase() === d.name.toLowerCase()) {
                inventarioMigrado = inv;
                delete inventariosJugadores[viejoId];
                console.log(`Inventario migrado de ${viejoId} a ${socket.id} (${d.name})`);
                break;
            }
        }
    }
    if (inventarioMigrado) {
        inventariosJugadores[socket.id] = inventarioMigrado;
        inventariosJugadores[socket.id]._nombreJugador = d.name;
    } else if (!inventariosJugadores[socket.id]) {
        inventariosJugadores[socket.id] = { items: [], equipamiento: {}, materiales: {}, _nombreJugador: d.name };
        inventariosJugadores[socket.id].items.push({ id: 'pocion_1', tipo: 'pocion', nombre: 'Pocion de Vida', icono: 'pocion_img', cantidad: 2, slot: 0 });


    } else {
        inventariosJugadores[socket.id]._nombreJugador = d.name;
    }
    // ═══ REENVIO_GUARDIAS_NEWPLAYER ═══
    // Al conectarse el jugador, reenviar los guardias existentes del server
    try {
        if (typeof guardiasNPC !== "undefined" && guardiasNPC.guardias) {
            var _guardiasReenv = guardiasNPC.guardias;
            for (var _gi = 0; _gi < _guardiasReenv.length; _gi++) {
                var _g = _guardiasReenv[_gi];
                socket.emit("guardiaNew", {
                    id: _g.id,
                    tipo: _g.tipo,
                    x: Math.round(_g.x),
                    y: Math.round(_g.y),
                    dir: _g.dir || "down"
                });
            }
            console.log("[GUARDIAS] Reenviados " + _guardiasReenv.length + " guardias a " + socket.id);
        } else {
            console.log("[GUARDIAS] No se encontró guardiasNPC.guardias");
        }
    } catch (_e) {
        console.error("[GUARDIAS] Error reenviando:", _e.message);
    }
    // ═══ FIN REENVIO_GUARDIAS_NEWPLAYER ═══

    if (!inventariosJugadores[socket.id].materiales) {
        inventariosJugadores[socket.id].materiales = {};
    }
    socket.emit('inventarioCompleto', inventariosJugadores[socket.id]);

    // â•â•â• FIX: emitir newPlayer UNA sola vez â•â•â•
    io.emit('newPlayer', players[socket.id]);

    // ðŸ”¥ FIX: Reemitir ranking a todos cuando alguien se conecta
    reemitirRanking();

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // âœ… SNAPSHOT COMPLETO del jugador recien creado para todos
    //    (garantiza que los demas lo vean en su posicion real)
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    io.emit('playerSnapshot', {
        id: socket.id,
        x: players[socket.id].x,
        y: players[socket.id].y,
        dir: players[socket.id].dir || 'Abajo',
        isMoving: false,
        hp: players[socket.id].hp,
        maxHp: players[socket.id].maxHp,
        mana: players[socket.id].mana,
        maxMana: players[socket.id].maxMana,
        className: players[socket.id].className,
        name: players[socket.id].name,
        isAlive: players[socket.id].isAlive
    });

    // â•â•â• FIX: enviar pilares DESPUÃ‰S de crear el jugador â•â•â•
    socket.emit('pilaresIniciales', pilares.map(p => ({
        id: p.id, color: p.color, x: p.x, y: p.y,
        hp: p.hp, maxHp: p.maxHp,
        nivelVida: p.nivelVida, nivelDefFisica: p.nivelDefFisica,
        nivelDefMagica: p.nivelDefMagica, nivelBuff: p.nivelBuff,
        duenoId: p.duenoId, duenoLigaId: p.duenoLigaId,
        dueno: p.duenoId, duenoLiga: p.duenoLigaId,
        duenoNombre: p.duenoNombre || (p.duenoId && players[p.duenoId] ? players[p.duenoId].name : null)
    })));

    // â•â•â• FIX: migrar pilares y ligas DESPUÃ‰S de crear el jugador (SOLO si NO es partida nueva) â•â•â•
    if (!d.esPartidaNueva) setTimeout(() => {
        const migrados = migrarPilaresAlReconectar(socket.id);
        if (migrados > 0) {
            // Reenviar pilares actualizados a TODOS
            const pilaresSnapshot = pilares.map(p => ({
                id: p.id, color: p.color, x: p.x, y: p.y,
                hp: p.hp, maxHp: p.maxHp,
                nivelVida: p.nivelVida, nivelDefFisica: p.nivelDefFisica,
                nivelDefMagica: p.nivelDefMagica, nivelBuff: p.nivelBuff,
                duenoId: p.duenoId, duenoLigaId: p.duenoLigaId,
                duenoNombre: p.duenoNombre || (p.duenoId && players[p.duenoId] ? players[p.duenoId].name : null)
            }));
            io.emit('pilaresIniciales', pilaresSnapshot);
        }
    }, 1200);
// â•â•â• NUEVO: restaurar cristanite, academia, level, exp y stats desde disco â•â•â•
if (!d.esPartidaNueva && academiaPersistencia[d.name]) {
    const guardado = academiaPersistencia[d.name];
    players[socket.id].cristanite = guardado.cristanite || 0;
    players[socket.id].academia = guardado.academia || { oro: 0, hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0 };
    players[socket.id].magiaElegida = guardado.magiaElegida || null;

    // â¬‡ï¸ NUEVO: restaurar nivel y exp
    if (guardado.level && guardado.level > 1) {
        players[socket.id].level = guardado.level;
        players[socket.id].exp = guardado.exp || 0;
    }
    // â¬‡ï¸ NUEVO: restaurar stats (puntosDisponibles, puntosEspecialidad, especialidades, etc.)
    if (guardado.stats) {
        for (let k in guardado.stats) {
            if (guardado.stats[k] !== undefined && !isNaN(guardado.stats[k])) {
                players[socket.id].stats[k] = Math.max(players[socket.id].stats[k] || 0, parseInt(guardado.stats[k]) || 0);
            }
        }
    }

    console.log(`ðŸŽ“ Progreso restaurado para ${d.name}: level=${players[socket.id].level}, cristanite=${players[socket.id].cristanite}, techs=`, players[socket.id].academia);

// Recalcular maxHp con bonus de academia (sin importar si hp tech es 0)
    const bonusAc = aplicarBonusAcademia(socket.id);
    players[socket.id].maxHp = (players[socket.id].className === 'BARBARO' ? 800 : (players[socket.id].className === 'MAGO' || players[socket.id].className === 'NECROMANCER' ? 300 : (players[socket.id].className === 'CABALLERO' ? 1000 : 500)))
        + ((players[socket.id].stats.vitalidad || 0) * 10)
        + bonusAc.hp;
    if (players[socket.id].hp > players[socket.id].maxHp) players[socket.id].hp = players[socket.id].maxHp;

    emitirStatsJugador(socket.id);
}

// RECOMPENSAS: recompensa diaria al iniciar sesion + estado del panel
try {
    if (!players[socket.id]._recompensaSesion) {
        players[socket.id]._recompensaSesion = { inicio: Date.now(), ultimoTick: Date.now(), acumulado: 0, porTiempo: 0 };
    }
    const recLogin = otorgarRecompensaLogin(socket.id);
    if (recLogin) {
        socket.emit('inventarioCompleto', inventariosJugadores[socket.id]);
        socket.emit('recompensaLogin', recLogin);
        console.log(`[RECOMPENSAS] Login de ${d.name}: dia ${recLogin.racha}, +${recLogin.oro} oro, +${recLogin.pociones} pociones, +${recLogin.cristanite} cristanite`);
    }
    const estadoRec = estadoRecompensasSocket(socket.id);
    if (estadoRec) socket.emit('recompensasEstado', estadoRec);
} catch(e) {
    console.log('Error al otorgar recompensa de login:', e.message);
}

// â•â•â• NUEVO: enviar stats completos al cliente (SIEMPRE, con o sin persistencia) â•â•â•
socket.emit('playerStatsCompletos', {
    stats: players[socket.id].stats,
    academia: players[socket.id].academia,
    cristanite: players[socket.id].cristanite,
    level: players[socket.id].level,
    exp: players[socket.id].exp,
    maxHp: players[socket.id].maxHp,
    maxMana: players[socket.id].maxMana,
    hp: players[socket.id].hp,
    mana: players[socket.id].mana,
    magiaElegida: players[socket.id].magiaElegida
});

    setTimeout(() => {
        migrarLigasAlReconectar(socket.id);
    }, 1500);

    cofres.forEach(cf => socket.emit('cofreEstado', { tipo: cf.tipo, x: cf.x, y: cf.y, abierto: cf.abierto }));
});
socket.on('guardarMateriales', (data) => {
    console.log(`ðŸ“¦ [guardarMateriales] Recibido de ${socket.id}:`, JSON.stringify(data && data.materiales));
    if (!data || !data.materiales) return;
    const j = players[socket.id];
    if (!j) {
        console.log(`âš ï¸ [guardarMateriales] No existe el jugador ${socket.id}`);
        return;
    }
    if (!inventariosJugadores[socket.id]) inventariosJugadores[socket.id] = { items: [], equipamiento: {}, materiales: {} };
    const inv = inventariosJugadores[socket.id];
    // Guardar los materiales en un campo aparte (no en items)
    inv.materiales = {};
    for (let mat in data.materiales) {
        const cantidad = data.materiales[mat];
        if (cantidad > 0) inv.materiales[mat] = cantidad;
    }
    console.log(`âœ… [guardarMateriales] Guardado. Materiales:`, JSON.stringify(inv.materiales));
});


    socket.on('solicitarInventarioCompleto', () => {
        if (inventariosJugadores[socket.id]) socket.emit('inventarioCompleto', inventariosJugadores[socket.id]);
        else {
            inventariosJugadores[socket.id] = { items: [{ id: 'pocion_1', tipo: 'pocion', nombre: 'Pocion de Vida', icono: 'pocion_img', cantidad: 2, slot: 0 }], equipamiento: {} };
            socket.emit('inventarioCompleto', inventariosJugadores[socket.id]);
        }
    });

    socket.on('solicitarRecompensas', () => {
        const estado = estadoRecompensasSocket(socket.id);
        if (estado) socket.emit('recompensasEstado', estado);
    });

socket.on('actualizarInventario', (data) => {
    const j = players[socket.id];
    if (!j) return;
    if (data.inventarioSlots) {
        inventariosJugadores[socket.id].items = [];
        for (let i = 0; i < data.inventarioSlots.length; i++) {
            if (data.inventarioSlots[i]) inventariosJugadores[socket.id].items.push({ ...data.inventarioSlots[i], slot: i });
        }
        console.log(`ðŸ”„ [actualizarInventario] Materiales conservados:`, JSON.stringify(inventariosJugadores[socket.id].materiales || {}));
        inventariosJugadores[socket.id]._nombreJugador = j.name;
    }
    if (data.equipamiento) inventariosJugadores[socket.id].equipamiento = data.equipamiento;
    if (data.equipamiento) j.equipamiento = data.equipamiento;
    if (data.playerStats) {
        const stats = data.playerStats;
        if (stats.puntosEspecialidad !== undefined) j.stats.puntosEspecialidad = Math.max(0, Number(stats.puntosEspecialidad) || 0);
        if (stats.puntosDisponibles !== undefined) j.stats.puntosDisponibles = Math.max(0, Number(stats.puntosDisponibles) || 0);
        j.stats.vitalidad = Math.max(0, stats.vitalidad || 0);
        j.stats.fuerza = Math.max(0, stats.fuerza || 0);
        j.stats.inteligencia = Math.max(0, stats.inteligencia || 0);
        j.stats.agilidad = Math.max(0, stats.agilidad || 0);
        j.stats.sabiduria = Math.max(0, stats.sabiduria || 0);
        j.stats.corte = Math.max(0, stats.corte || 0);
        j.stats.regeneracion = Math.max(0, stats.regeneracion || 0);
        j.stats.destreza = Math.max(0, stats.destreza || 0);
        j.stats.virtuoso = Math.max(0, stats.virtuoso || 0);
        j.stats.brutalidad = Math.max(0, stats.brutalidad || 0);
        j.stats.actoFugaz = Math.max(0, stats.actoFugaz || 0);
        j.stats.bendito = Math.max(0, stats.bendito || 0);
        j.stats.sacrificio = Math.max(0, stats.sacrificio || 0);
        j.stats.furia = Math.max(0, stats.furia || 0);
        j.stats.critico = Math.max(0, stats.critico || 0);
        j.stats.atqFuego = Math.max(0, stats.atqFuego || 0);
        j.stats.atqAgua = Math.max(0, stats.atqAgua || 0);
        j.stats.atqViento = Math.max(0, stats.atqViento || 0);
        j.stats.atqTierra = Math.max(0, stats.atqTierra || 0);
        j.stats.atqLuz = Math.max(0, stats.atqLuz || 0);
        j.stats.atqOscuridad = Math.max(0, stats.atqOscuridad || 0);
        j.stats.juicio = Math.max(0, stats.juicio || 0);
        j.stats.templanza = Math.max(0, stats.templanza || 0);
        j.stats.fe = Math.max(0, stats.fe || 0);
        j.stats.angel = Math.max(0, stats.angel || 0);

        // âœ… FIX: recalcular maxHp/maxMana con academia y pilar
        recalcularMaxHp(socket.id);
    }
    // ðŸ”¥ FIX: Reemitir ranking cuando cambia el equipamiento/stats (afecta poder)
    reemitirRanking();
});
    socket.on('asignarPuntoStat', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (!j.stats) j.stats = {};
        if (isNaN(j.stats.puntosDisponibles)) j.stats.puntosDisponibles = 5;
        if (isNaN(j.stats.puntosEspecialidad)) j.stats.puntosEspecialidad = 0;
        const stat = data.stat;
        const tipo = data.tipo;
        if (j.stats[stat] === undefined || isNaN(j.stats[stat])) j.stats[stat] = 0;
        if (tipo === 'basico') {
            if (j.stats.puntosDisponibles <= 0) { socket.emit('mensaje', 'âŒ No tienes puntos disponibles'); return; }
            if (j.stats[stat] >= 100) { socket.emit('mensaje', 'âŒ Maximo alcanzado'); return; }
            j.stats.puntosDisponibles--; j.stats[stat]++;
} else if (tipo === 'especialidad') {
    if (j.stats.puntosEspecialidad <= 0) { socket.emit('mensaje', 'âŒ No tienes puntos de especialidad'); return; }
    if (j.stats[stat] >= TOPE_ESPECIALIDAD) { socket.emit('mensaje', 'âŒ Maximo alcanzado (100)'); return; }
    j.stats.puntosEspecialidad--; j.stats[stat]++;
}
if (stat === 'vitalidad') {
    const bonusAcVida = aplicarBonusAcademia(socket.id);  // â¬…ï¸ NUEVO
    if (j.className === 'BARBARO') j.maxHp = 800 + (j.stats.vitalidad * 10) + bonusAcVida.hp;
    else if (j.className === 'MAGO' || j.className === 'NECROMANCER') j.maxHp = 300 + (j.stats.vitalidad * 10) + bonusAcVida.hp;
    else if (j.className === 'CLERIGO') j.maxHp = 500 + (j.stats.vitalidad * 10) + bonusAcVida.hp;
    else j.maxHp = 500 + (j.stats.vitalidad * 10) + bonusAcVida.hp;
    j.hp = Math.min(j.hp, j.maxHp);
}
        if (stat === 'inteligencia') {
            const bs2 = CONFIG.PLAYER.BASE_STATS[j.class] || CONFIG.PLAYER.BASE_STATS.warrior;
            let manaBase = bs2.mana || 100;
            const inv2 = inventariosJugadores[socket.id];
            if (inv2 && j.equipamiento?.arma) { const arma2 = inv2.items.find(i => i.id === j.equipamiento.arma); if (arma2 && arma2.manaBonus) manaBase += arma2.manaBonus; }
            j.maxMana = manaBase + ((j.stats.sabiduria || 0) * 10) + ((j.stats.inteligencia || 0) * 10);
            j.mana = Math.min(j.mana, j.maxMana);
        }
        emitirStatsJugador(socket.id);
    });

socket.on('usarPocion', (data) => {
    const j = players[socket.id];
    if (!j) return;
    recalcularMaxHp(socket.id);
    if (data.hpActual !== undefined) j.hp = Math.min(j.maxHp, data.hpActual);
    j.hp = Math.min(j.maxHp, j.hp + (data.curacion || 50));
    io.emit('playerStatsUpdate', {
        id: socket.id,
        hp: j.hp, maxHp: j.maxHp,
        mana: j.mana, maxMana: j.maxMana
    });
});

socket.on('usarPocionMana', (data) => {
    const j = players[socket.id];
    if (!j) return;
    recalcularMaxHp(socket.id);
    if (data.manaActual !== undefined) j.mana = Math.min(j.maxMana, data.manaActual);
    j.mana = Math.min(j.maxMana, j.mana + (data.restauracion || 30));
    io.emit('playerStatsUpdate', {
        id: socket.id,
        hp: j.hp, maxHp: j.maxHp,
        mana: j.mana, maxMana: j.maxMana
    });
});

socket.on('playerMovement', (data) => {
    let p = players[socket.id];
    if (!p || !p.isAlive) return;
    
    let bloqueado = false;
    const yaEstabaCerca = colisionaConObjeto(p.x, p.y, 20);
    const nuevaPosicionChoca = colisionaConObjeto(data.x, data.y, 20);
    
    if (nuevaPosicionChoca && !yaEstabaCerca) {
        bloqueado = true;
        socket.emit('playerMovementBlocked', { x: p.x, y: p.y });
    } else {
        p.x = data.x; 
        p.y = data.y; 
        p.dir = data.dir; 
        p.isMoving = data.isMoving;
    }
    
    // âœ… broadcast: NO re-enviar al que se movio
    socket.broadcast.emit('playerMoved', { 
        id: socket.id, 
        x: p.x, 
        y: p.y, 
        dir: p.dir || data.dir, 
        isMoving: bloqueado ? false : data.isMoving, 
        hp: p.hp, 
        maxHp: p.maxHp,
        mana: p.mana,
        maxMana: p.maxMana,
        timestamp: data.timestamp, 
        auraVisible: data.auraVisible || false,
        bloqueado: bloqueado
    });
});
    socket.on('truenoRemoto', (data) => { socket.broadcast.emit('truenoVisual', data); });

    // ❄️ CIUDAD NEVADA (mapa separado del lado del cliente)
    socket.on('cambiarMapa', (data) => {
        const p = players[socket.id];
        if (!p) return;
        const mapa = (data && data.mapa === 'nevado') ? 'nevado' : 'principal';
        jugadoresEnMapa[socket.id] = mapa;
        if (mapa === 'nevado') {
            if (p.nevadoX === undefined || p.nevadoY === undefined) { p.nevadoX = 1500; p.nevadoY = 2700; }
            socket.emit('elementalesIniciales', elementales.filter(e => e.isAlive).map(e => ({ id: e.id, x: Math.round(e.x), y: Math.round(e.y), hp: e.hp, maxHp: e.maxHp, dir: e.dir })));
        } else {
            p.nevadoX = undefined; p.nevadoY = undefined; p.nevadoDir = undefined;
        }
    });

    socket.on('nevadoPos', (data) => {
        const p = players[socket.id];
        if (!p || !data) return;
        if ((jugadoresEnMapa[socket.id] || 'principal') !== 'nevado') return;
        const x = Number(data.x), y = Number(data.y);
        if (!isFinite(x) || !isFinite(y)) return;
        p.nevadoX = Math.min(Math.max(x, 0), 3000);
        p.nevadoY = Math.min(Math.max(y, 0), 3000);
        p.nevadoDir = data.dir || 'Abajo';
    });

    socket.on('atacarElemental', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || !data) return;
        if ((jugadoresEnMapa[socket.id] || 'principal') !== 'nevado') return;
        const el = elementales.find(e => e.id === data.id && e.isAlive);
        if (!el) return;
        const ahora = Date.now();
        if (ahora - (ultimoAtaqueElemental.get(socket.id) || 0) < 300) return;
        ultimoAtaqueElemental.set(socket.id, ahora);
        const px = (j.nevadoX !== undefined) ? j.nevadoX : Number(data.x);
        const py = (j.nevadoY !== undefined) ? j.nevadoY : Number(data.y);
        if (!isFinite(px) || !isFinite(py)) return;
        if (getDistance(el.x, el.y, px, py) > 130) return;
        let dano = Math.max(1, Math.floor(Number(data.damageBonus) || j.ataqueFisico || 50));
        if (data.esCritico) dano = Math.floor(dano * 1.5);
        if (data.esSuperCritico) dano = Math.floor(dano * 3);
        el.hp = Math.max(0, el.hp - dano);
        el.ultimoAtacanteId = socket.id;
        if (!el.attackers) el.attackers = [];
        if (!el.attackers.includes(socket.id)) el.attackers.push(socket.id);
        io.emit('elementalDamaged', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), dmg: dano, hp: el.hp, maxHp: el.maxHp });
        if (el.hp <= 0) matarElemental(el, socket.id);
    });

    socket.on('playerAttack', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.equipamiento?.ring1 || j.equipamiento?.ring2) {
            const inv = inventariosJugadores[socket.id];
            const anilloId = j.equipamiento?.ring1 || j.equipamiento?.ring2;
            if (anilloId && inv && inv.items) {
                const anillo = inv.items.find(i => i.id === anilloId);
                if (anillo && (anillo.idBase && anillo.idBase.includes('anillo_cura')) && Math.random() < 0.15) {
                    const curacion = Math.floor(j.maxHp * (anillo.idBase === 'anillo_cura_3' ? 0.30 : anillo.idBase === 'anillo_cura_2' ? 0.20 : 0.05));
                    if (curacion > 0) {
                        j.hp = Math.min(j.maxHp, j.hp + curacion);
                        emitirStatsJugador(socket.id);
                        io.to(socket.id).emit('mostrarTextoCuracion', { x: j.x, y: j.y - 50, texto: `+${curacion}`, color: '#88ff88', size: '20px' });
                    }
                }
            }
        }
        const ahora = Date.now();
        if (ultimoAtaque.get(socket.id) && ahora - ultimoAtaque.get(socket.id) < 100) return;
        ultimoAtaque.set(socket.id, ahora);
        socket.broadcast.emit('playerAttacked', { id: socket.id, dir: j.dir, class: j.class });
let danoTotal = data.damageBonus || j.ataqueFisico;

// â•â•â• NUEVO: ACADEMIA (ataque) â•â•â•
const bonusAcademiaAtk = aplicarBonusAcademia(socket.id);
danoTotal += bonusAcademiaAtk.atkFis;  // para ataques fisicos
// â•â•â• NUEVO: Juicio del Clerigo â•â•â•
if (j.className === 'CLERIGO') {
    danoTotal += getValorEspecialidad(socket.id, 'juicio');
}
// â•â•â• NUEVO: Buff de Oracion â•â•â•
if (j.buffs && j.buffs.oracion && Date.now() < j.buffs.oracion.fin) {
    danoTotal = Math.floor(danoTotal * (1 + j.buffs.oracion.danoBonus));
    console.log(`ðŸ™ Oracion aplicada a ${j.name}: +${Math.floor(j.buffs.oracion.danoBonus*100)}% dano`);
}
// â•â•â• NUEVO: Buff ataque fisico â•â•â•
if (j.buffs && j.buffs.atkFisico && Date.now() < j.buffs.atkFisico.fin) {
    danoTotal = Math.floor(danoTotal * (1 + j.buffs.atkFisico.valor));
    console.log(`âš”ï¸ Buff atkFisico aplicado a ${j.name}: +${Math.floor(j.buffs.atkFisico.valor*100)}% dano â†’ ${danoTotal}`);
}
// â•â•â• NUEVO: Buff ataque magico â•â•â•
if (j.buffs && j.buffs.atkMagico && Date.now() < j.buffs.atkMagico.fin) {
    danoTotal = Math.floor(danoTotal * (1 + j.buffs.atkMagico.valor));
    console.log(`ðŸ”® Buff atkMagico aplicado a ${j.name}: +${Math.floor(j.buffs.atkMagico.valor*100)}% dano â†’ ${danoTotal}`);
}
        if (j.contraGolpeCargado && j.contraGolpeBonus > 0) {
            danoTotal += j.contraGolpeBonus;
            io.emit('contraGolpeActivado', { playerId: socket.id, x: j.x, y: j.y, bonus: j.contraGolpeBonus });
            io.emit('contraGolpeUsado', { playerId: socket.id });
            j.contraGolpeCargado = false; j.contraGolpeBonus = 0;
        }
        let hitbox = data.hitbox || { x: j.x - 5, y: j.y - 10, w: 10, h: 22 };
        let golpeo = false;
        // â•â•â• NUEVO: ATAQUE A PILARES â•â•â•
        for (let p of pilares) {
            if (p.hp <= 0) continue;
            if (esAliadoDelDueno(p, socket.id)) continue;
            const pBody = { x: p.x - 40, y: p.y - 55, w: 80, h: 110 };
            if (rectanguloColisiona(hitbox, pBody)) {
                atacarPilar(socket.id, p.id, Math.floor(Math.max(1, danoTotal)));
                golpeo = true;
                break;
            }
        }
        if (demonlord.isAlive && demonlord.hp > 0) {
            const dlBody = { x: demonlord.x - 25, y: demonlord.y - 40, w: 50, h: 80 };
            if (rectanguloColisiona(hitbox, dlBody)) {
                let dmg = Math.floor(Math.max(1, danoTotal));
                if (data.esCritico) dmg *= 2;
                demonlord.hp = Math.max(0, demonlord.hp - dmg);
                if (!demonlord.attackers) demonlord.attackers = [];
                if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
                io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: dmg, hp: demonlord.hp });
                io.emit('playerAttackHit', { playerId: socket.id, targetId: 'demonlord', hitbox: hitbox, damage: dmg });
                golpeo = true;
                if (demonlord.hp <= 0) {
                    demonlord.isAlive = false; demonlord.hp = 0; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; registrarMuerteDemonlord();
                    if (Math.random() < 0.15) dropearItem(demonlord.x, demonlord.y, 'hachadehierroleg');
                    if (demonlord.attackers && demonlord.attackers.length > 0) demonlord.attackers.forEach(a => darExpAJugadorYEquipo(a, CONFIG.DEMONLORD.EXP));
                    else darExpAJugadorYEquipo(socket.id, CONFIG.DEMONLORD.EXP);
                    for (let i = 0; i < 20; i++) { const ang = (i/20)*Math.PI*2; const dist = 60 + Math.random()*80; io.emit('crearMonedaServidor', { x: demonlord.x + Math.cos(ang)*dist, y: demonlord.y + Math.sin(ang)*dist, cantidad: aplicarOroExtra(socket.id, Math.floor(Math.random()*50)+20) }); }
                    if (Math.random() < 0.3) { const rand = Math.random(); if (rand < 0.03) dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_3'); else if (rand < 0.15) dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_2'); else dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_1'); }

                    io.emit('demonlordDeath', { x: demonlord.x, y: demonlord.y, attackers: demonlord.attackers || [] });
                    setTimeout(() => { demonlord.hp = CONFIG.DEMONLORD.MAX_HP; demonlord.isAlive = true; demonlord.x = 2000; demonlord.y = 2600; demonlord.attackers = []; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; demonlord.hechizoCooldown = 0; demonlord.flamaCooldown = 0; demonlord.flamaExtCooldown = 0; demonlord.aturdido = false; io.emit('demonlordRespawn', { x: demonlord.x, y: demonlord.y }); }, CONFIG.DEMONLORD.RESPAWN_TIME);
                }
            }
        }
        if (!golpeo) {
            for (let e of esqueletos) {
                if (e.isAlive && !e.isAlly) {
                    const eBody = { x: e.x - 20, y: e.y - 20, w: 40, h: 40 };
                    if (rectanguloColisiona(hitbox, eBody)) {
                        daniarEsqueleto(e, socket.id, Math.floor(Math.max(1, danoTotal)));
                        io.emit('playerAttackHit', { playerId: socket.id, targetId: e.id, hitbox: hitbox, damage: Math.floor(Math.max(1, danoTotal)) });
                        golpeo = true;
                        break;
                    }
                }
            }
        }
        if (!golpeo) {
            for (let inv of invocadores) {
                if (inv.isAlive) {
                    const invBody = { x: inv.x - 5, y: inv.y + 15, w: 10, h: 10 };
                    if (rectanguloColisiona(hitbox, invBody)) {
                        let dmgInv = Math.floor(Math.max(1, danoTotal));
                        if (data.esCritico) dmgInv *= 2;
                        daniarInvocador(inv.id, dmgInv, socket.id);
                        io.emit('playerAttackHit', { playerId: socket.id, targetId: inv.id, hitbox: hitbox, damage: dmgInv });
                        golpeo = true;
                        break;
                    }
                }
            }
        }
        if (!golpeo) { io.emit('playerAttackHit', { playerId: socket.id, targetId: null, hitbox: hitbox, damage: 0 }); }
    });

    socket.on('esqueletoHit', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        let danoTotal = data.damageBonus || 0;
        if (j.contraGolpeCargado && j.contraGolpeBonus > 0) {
            danoTotal += j.contraGolpeBonus;
            io.emit('contraGolpeActivado', { playerId: socket.id, x: j.x, y: j.y, bonus: j.contraGolpeBonus });
            io.emit('contraGolpeUsado', { playerId: socket.id });
            j.contraGolpeCargado = false; j.contraGolpeBonus = 0;
        }
        // â•â•â• NUEVO: ATAQUE A PILARES â•â•â•
        if (data.id && data.id.startsWith('pilar_')) {
            atacarPilar(socket.id, data.id, Math.floor(Math.max(1, danoTotal)));
            return;
        }
        let e = esqueletos.find(e => e.id === data.id && e.isAlive);
        if (e) { daniarEsqueleto(e, socket.id, Math.floor(Math.max(1, danoTotal)), data.elemento || null); return; }
        let inv = invocadores.find(i => i.id === data.id && i.isAlive);
        if (inv) { daniarInvocador(inv.id, Math.floor(Math.max(1, danoTotal)), socket.id); }
    });

socket.on('playerMurio', (data) => {
    const j = players[data.id];
    if (j && j.isAlive) {
        j.isAlive = false; j.hp = 0; if (!j.muerteTimestamp) j.muerteTimestamp = Date.now(); if (!j._respawnTimerActivo) { j._respawnTimerActivo = true; console.log(`â±ï¸ [RESPAWN] Timer arrancado para ${j.name} (${CONFIG.PLAYER.RESPAWN_TIME/1000}s)`); setTimeout(() => { const jj = players[j.id]; if (jj) { jj._respawnTimerActivo = false; if (!jj.isAlive) { console.log(`âœ¨ [RESPAWN] Reviviendo a ${jj.name}`); revivirJugador(jj.id); } } }, CONFIG.PLAYER.RESPAWN_TIME); }
        io.emit('playerDeath', { id: data.id, name: j.name });
        emitirStatsJugador(data.id);   // â¬…ï¸ SOLO AGREGAR ESTA LÃNEA
        esqueletos.forEach(e => { if (e.targetId === data.id) { e.targetId = null; e.targetType = null; } });
        // ðŸ”¥ FIX: arrancar timer de respawn del lado servidor
        setTimeout(() => {
            const jj = players[data.id];
            if (jj && !jj.isAlive) revivirJugador(data.id);
        }, CONFIG.PLAYER.RESPAWN_TIME);
    }
});

    socket.on('playerRespawn', (data) => { if (data.id === socket.id) revivirJugador(socket.id); });

    socket.on('demonlordHit', (data) => {
        if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; return; }
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (!demonlord.attackers) demonlord.attackers = [];
        if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
        let dmg = Math.floor(data.damageBonus || j.ataqueFisico);
        if (data.esCritico) dmg *= 2;
        demonlord.hp = Math.max(0, demonlord.hp - dmg);
        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: dmg, hp: demonlord.hp });
        if (j && data.elemento === 'fuego') {
            const armaId = j.equipamiento?.arma;
            if (armaId) { const inv = inventariosJugadores[socket.id]; if (inv) { const arma = inv.items.find(i => i.id === armaId); if (arma && (arma.idBase === 'bastondefuegoleg' || arma.nombre === 'Baston de Fuego Legendario')) { if (Math.random() < 0.15) { const danoFuegoTotal = (j.stats?.atqFuego || 0) + 500; aplicarQuemadura('demonlord', danoFuegoTotal, 5); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} aplico QUEMADURA al Demonlord!` }); } } } }
        }
        if (j && data.elemento === 'luz') {
            const armaId = j.equipamiento?.arma;
            if (armaId) { const inv = inventariosJugadores[socket.id]; if (inv) { const arma = inv.items.find(i => i.id === armaId); if (arma && (arma.idBase === 'bastonderayoleg' || arma.nombre === 'Baston de Rayo Legendario')) { if (Math.random() < 0.15) { aplicarAturdimiento('demonlord', 5); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} aplico ATURDIMIENTO al Demonlord!` }); } } } }
        }
        if (demonlord.hp <= 0) {
            demonlord.isAlive = false; demonlord.hp = 0; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; registrarMuerteDemonlord();
            if (Math.random() < 0.15) dropearItem(demonlord.x, demonlord.y, 'hachadehierroleg');
            if (demonlord.attackers && demonlord.attackers.length > 0) demonlord.attackers.forEach(a => darExpAJugadorYEquipo(a, CONFIG.DEMONLORD.EXP));
            else darExpAJugadorYEquipo(socket.id, CONFIG.DEMONLORD.EXP);
            for (let i = 0; i < 20; i++) { const ang = (i/20)*Math.PI*2; const dist = 60 + Math.random()*80; io.emit('crearMonedaServidor', { x: demonlord.x + Math.cos(ang)*dist, y: demonlord.y + Math.sin(ang)*dist, cantidad: aplicarOroExtra(socket.id, Math.floor(Math.random()*50)+20) }); }
            if (Math.random() < 0.3) { const rand = Math.random(); if (rand < 0.03) dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_3'); else if (rand < 0.15) dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_2'); else dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_1'); }

            io.emit('demonlordDeath', { x: demonlord.x, y: demonlord.y, attackers: demonlord.attackers || [] });
            setTimeout(() => { demonlord.hp = CONFIG.DEMONLORD.MAX_HP; demonlord.isAlive = true; demonlord.x = 2000; demonlord.y = 2600; demonlord.attackers = []; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; demonlord.hechizoCooldown = 0; demonlord.flamaCooldown = 0; demonlord.flamaExtCooldown = 0; demonlord.aturdido = false; io.emit('demonlordRespawn', { x: demonlord.x, y: demonlord.y }); }, CONFIG.DEMONLORD.RESPAWN_TIME);
        }
    });

    socket.on('solicitarDemonlordHP', () => {
        const j = players[socket.id];
        if (!j) return;
        const dist = getDistance(demonlord.x, demonlord.y, j.x, j.y);
        if (dist < CONFIG.DEMONLORD.VISION_RANGE + 100) socket.emit('demonlordHPResponse', { hp: demonlord.hp, maxHp: demonlord.maxHp, visible: true });
        else socket.emit('demonlordHPResponse', { visible: false });
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // â•â•â• NUEVO: EVENTOS DE PILARES â•â•â•
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    socket.on('solicitarPilares', () => {
        socket.emit('pilaresIniciales', pilares.map(p => ({
            id: p.id, color: p.color, x: p.x, y: p.y,
            hp: p.hp, maxHp: p.maxHp,
            nivelVida: p.nivelVida, nivelDefFisica: p.nivelDefFisica,
            nivelDefMagica: p.nivelDefMagica, nivelBuff: p.nivelBuff,
            duenoId: p.duenoId, duenoLigaId: p.duenoLigaId,
            dueno: p.duenoId, duenoLiga: p.duenoLigaId,
            duenoNombre: p.duenoNombre || (p.duenoId && players[p.duenoId] ? players[p.duenoId].name : null)
        })));
    });

    socket.on('atacarPilar', (data) => {
        if (!data.pilarId || !data.dano) return;
        atacarPilar(socket.id, data.pilarId, data.dano);
    });

    socket.on('mejorarPilar', (data) => {
        if (!data.pilarId || !data.stat) return;
        mejorarPilar(socket.id, data.pilarId, data.stat);
    });

    socket.on('solicitarInfoPilar', (data) => {
        const pilar = getPilar(data.pilarId);
        if (!pilar) return;
        socket.emit('infoPilar', {
            id: pilar.id, color: pilar.color, x: pilar.x, y: pilar.y,
            hp: pilar.hp, maxHp: pilar.maxHp,
            nivelVida: pilar.nivelVida, nivelDefFisica: pilar.nivelDefFisica,
            nivelDefMagica: pilar.nivelDefMagica, nivelBuff: pilar.nivelBuff,
            duenoId: pilar.duenoId, duenoLigaId: pilar.duenoLigaId,
            dueno: pilar.duenoId, duenoLiga: pilar.duenoLigaId,
            duenoNombre: pilar.duenoNombre || (pilar.duenoId && players[pilar.duenoId] ? players[pilar.duenoId].name : null),
            ventanaRecuperacion: pilar.ventanaRecuperacion,
            duenoOriginalId: pilar.duenoOriginalId
        });
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // â•â•â• NUEVO: EVENTOS DE LIGAS â•â•â•
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    socket.on('crearLiga', (data) => {
        if (!data.nombre) return;
        crearLiga(socket.id, data.nombre);
    });

    socket.on('solicitarUnirseLiga', (data) => {
        if (!data || !data.nombreLiga) return;
        solicitarUnirseLiga(socket.id, data.nombreLiga);
    });

    socket.on('solicitarUnirseLigaPorId', (data) => {
        if (!data || !data.ligaId) return;
        solicitarUnirseLigaPorId(socket.id, data.ligaId);
    });

    socket.on('aceptarSolicitudLiga', (data) => {
        if (!data || !data.solicitanteId) return;
        aceptarSolicitudLiga(socket.id, data.solicitanteId);
    });

    socket.on('rechazarSolicitudLiga', (data) => {
        if (!data || !data.solicitanteId) return;
        rechazarSolicitudLiga(socket.id, data.solicitanteId);
    });

    socket.on('solicitarListaSolicitudes', () => {
        const liga = getLigaDeJugador(socket.id);
        if (!liga) return;
        if (!esLiderOSublider(socket.id)) return;
        socket.emit('listaSolicitudesLiga', { solicitudes: solicitudesLiga[liga.id] || [] });
    });

    socket.on('nombrarSublider', (data) => {
        if (!data || !data.nombreJugador) return;
        nombrarSublider(socket.id, data.nombreJugador);
    });

    socket.on('quitarSublider', (data) => {
        if (!data || !data.socketId) return;
        quitarSublider(socket.id, data.socketId);
    });

    socket.on('invitarLiga', (data) => {
        if (!data.nombre) return;
        invitarLiga(socket.id, data.nombre);
    });

    socket.on('aceptarInvitacionLiga', (data) => {
        if (!data.ligaId) return;
        aceptarInvitacionLiga(socket.id, data.ligaId);
    });

    socket.on('rechazarInvitacionLiga', () => {
        delete invitacionesLiga[socket.id];
        socket.emit('mensaje', 'âŒ Invitacion rechazada');
    });

    socket.on('salirLiga', () => {
        salirLiga(socket.id);
    });
socket.on('donarOroLiga', (data) => {
    const j = players[socket.id];
    if (!j) return;
    
    const liga = getLigaDeJugador(socket.id);
    if (!liga) {
        socket.emit('mensaje', 'âŒ No estas en una liga');
        return;
    }
    
    const cantidad = Math.floor(parseInt(data.cantidad) || 0);
    if (cantidad <= 0) {
        socket.emit('mensaje', 'âŒ Cantidad invalida');
        return;
    }
    
    // Verificar que tenga el oro
    const inv = inventariosJugadores[socket.id];
    if (!inv || !inv.items) {
        socket.emit('mensaje', 'âŒ No tenes inventario');
        return;
    }
    
    const oroItem = inv.items.find(i => i.id === 'oro');
    const oroActual = oroItem ? oroItem.cantidad : 0;
    if (oroActual < cantidad) {
        socket.emit('mensaje', 'âŒ No tenes suficiente oro (tenes ' + oroActual + ')');
        return;
    }
    
    // Descontar del jugador
    if (oroItem) {
        oroItem.cantidad -= cantidad;
        if (oroItem.cantidad <= 0) {
            const idx = inv.items.findIndex(i => i.id === 'oro');
            if (idx !== -1) inv.items.splice(idx, 1);
        }
    }
    
    // Sumar a la liga
    liga.boveda = (liga.boveda || 0) + cantidad;
    liga.oro = liga.boveda;
    
    // Avisar a todos los miembros
    liga.miembros.forEach(m => {
        io.to(m).emit('mensaje', `ðŸ“¨ ${j.name} dono ${cantidad} de oro a la liga`);
        io.to(m).emit('ligaActualizada', { 
            liga: { 
                id: liga.id, 
                nombre: liga.nombre, 
                lider: liga.lider, 
                miembros: liga.miembros.map(id => players[id]?.name || '???'), 
                puntos: liga.puntos,
                oro: liga.oro,
                exp: liga.exp || 0,
                nivel: liga.nivel || 1
            } 
        });
    });
});

    socket.on('expulsarMiembro', (data) => {
        if (!data.nombre) return;
        expulsarMiembro(socket.id, data.nombre);
    });

    socket.on('disolverLiga', () => {
        const liga = getLigaDeJugador(socket.id);
        if (liga) disolverLiga(socket.id, liga.id);
    });

    // â•â•â• NUEVO: SOLICITAR MISIÃ“N DE LIGA â•â•â•
    socket.on('solicitarMisionLiga', () => {
        const liga = getLigaDeJugador(socket.id);
        if (!liga || !liga.misionActual) {
            socket.emit('misionAsignada', { sinMision: true });
            return;
        }
        socket.emit('misionAsignada', {
            descripcion: liga.misionActual.descripcion,
            objetivo: liga.misionActual.objetivo,
            progreso: liga.misionActual.progreso,
            exp: liga.misionActual.exp,
            oro: liga.misionActual.oro
        });
    });

socket.on('solicitarInfoLiga', () => {
    const liga = getLigaDeJugador(socket.id);
    if (!liga) { 
        socket.emit('infoLiga', { enLiga: false }); 
        return; 
    }
    socket.emit('infoLiga', {
        enLiga: true,
        id: liga.id, nombre: liga.nombre, lider: liga.lider,
        liderNombre: players[liga.lider]?.name || '???',
        miembros: liga.miembros.map(id => ({ id: id, nombre: players[id]?.name || '???' })),
    puntos: liga.puntos,
    oro: liga.boveda || 0,
    pilares: pilares.filter(p => p.duenoLigaId === liga.id).map(p => ({ id: p.id, color: p.color })),
        esLider: liga.lider === socket.id,
        esSublider: liga.sublideres && liga.sublideres.includes(socket.id),
        sublideres: (liga.sublideres || []).map(id => ({ socketId: id, nombre: players[id]?.name || '???' })),
        solicitudes: (esLiderOSublider(socket.id) ? (solicitudesLiga[liga.id] || []) : [])
    });
});

    socket.on('solicitarRankingLigas', () => {
        socket.emit('rankingLigas', { ranking: obtenerRankingLigas() });
    });
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // ðŸŽ“ ACADEMIA â€” EVENTOS DEL SERVIDOR
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

    socket.on('solicitarAcademia', () => {
        const j = players[socket.id];
        if (!j) return;
        const liga = getLigaDeJugador(socket.id);
        if (!liga) {
            socket.emit('academiaInfo', {
                enLiga: false, liga: null, techs: {},
                cristanite: j.cristanite || 0, academia: j.academia || null, esLider: false
            });
            return;
        }
        if (!liga.academiaNivel) liga.academiaNivel = 1;
        if (!liga.boveda) liga.boveda = 0;
        if (!j.cristanite) j.cristanite = 0;
        if (!j.academia) j.academia = { oro: 0, hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0 };

        socket.emit('academiaInfo', {
            enLiga: true,
            esLider: (liga.lider === socket.id),
            liga: {
                id: liga.id,
                nombre: liga.nombre,
                academiaNivel: liga.academiaNivel,
                boveda: liga.boveda
            },
            techs: j.academia,
            cristanite: j.cristanite,
            maxTechPorNivel: (liga.academiaNivel || 1) * 10
        });
    });

    socket.on('subirAcademia', () => {
        const j = players[socket.id];
        if (!j) return;
        const liga = getLigaDeJugador(socket.id);
        if (!liga) { socket.emit('mensaje', 'âŒ No estas en una liga'); return; }
        if (liga.lider !== socket.id) { socket.emit('mensaje', 'âŒ Solo el lider puede subir la academia'); return; }
        if (!liga.academiaNivel) liga.academiaNivel = 1;
        if (liga.academiaNivel >= ACADEMIA_MAX_NIVEL) {
            socket.emit('academiaActualizada', { mensaje: 'âŒ Academia al nivel maximo' });
            return;
        }
        const costo = calcularCostoAcademia(liga.academiaNivel);
        if ((liga.boveda || 0) < costo) {
            socket.emit('academiaActualizada', { mensaje: `âŒ Faltan ${(costo - liga.boveda).toLocaleString()} oro en boveda` });
            return;
        }
        liga.boveda -= costo;
        liga.academiaNivel += 1;

        liga.miembros.forEach(m => {
            io.to(m).emit('mensaje', `ðŸŽ“ Academia de la liga subida a Nivel ${liga.academiaNivel}`);
            io.to(m).emit('academiaActualizada', { mensaje: `âœ… Academia Nivel ${liga.academiaNivel}` });
            emitirStatsJugador(m);
        });
    });

    socket.on('mejorarTechAcademia', (data) => {
        const j = players[socket.id];
        if (!j) return;
        const liga = getLigaDeJugador(socket.id);
        if (!liga) { socket.emit('mensaje', 'âŒ No estas en una liga'); return; }
        const tech = data.tech;
        if (!ACADEMIA_TECH_POR_NIVEL[tech]) { socket.emit('mensaje', 'âŒ Tech invalida'); return; }
        if (!j.academia) j.academia = { oro: 0, hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0 };
        if (!j.cristanite) j.cristanite = 0;

        const nivelActual = j.academia[tech] || 0;
        const maxTech = Math.min(ACADEMIA_MAX_NIVEL_TECH, (liga.academiaNivel || 1) * 10);
        if (nivelActual >= ACADEMIA_MAX_NIVEL_TECH) { socket.emit('mensaje', 'âŒ Tech al maximo (50)'); return; }
        if (nivelActual >= maxTech) {
            socket.emit('mensaje', `âŒ Necesitas subir la academia a Nivel ${Math.ceil((nivelActual + 1) / 10)}`);
            return;
        }
        const costo = calcularCostoTech(nivelActual + 1);
        if (j.cristanite < costo) {
            socket.emit('academiaActualizada', { mensaje: `âŒ Faltan ${costo - j.cristanite} cristanite` });
            return;
        }
        j.cristanite -= costo;
        j.academia[tech] = nivelActual + 1;

        // â•â•â• FIX 2: recalcular maxHp si la tech es HP â•â•â•
        if (tech === 'hp') {
            const bonusAc = aplicarBonusAcademia(socket.id);
            j.maxHp = (j.className === 'BARBARO' ? 800 : (j.className === 'MAGO' || j.className === 'NECROMANCER' ? 300 : (j.className === 'CABALLERO' ? 1000 : 500)))
                    + ((j.stats.vitalidad || 0) * 10)
                    + bonusAc.hp;
            if (j.hp > j.maxHp) j.hp = j.maxHp;
        }

        emitirStatsJugador(socket.id);
        socket.emit('academiaActualizada', { mensaje: `âœ… ${ACADEMIA_NOMBRES[tech]} Nv.${j.academia[tech]}` });
    });

    socket.on('convertirOroCristanite', (data) => {
        const j = players[socket.id];
        if (!j) return;
        const cantidadOro = Math.floor(parseInt(data.oro) || 0);
        if (cantidadOro <= 0) { socket.emit('mensaje', 'âŒ Cantidad invalida'); return; }

        const inv = inventariosJugadores[socket.id];
        if (!inv || !inv.items) { socket.emit('mensaje', 'âŒ Sin inventario'); return; }
        const oroItem = inv.items.find(i => i.id === 'oro');
        if (!oroItem || oroItem.cantidad < cantidadOro) {
            socket.emit('mensaje', `âŒ Oro insuficiente (tenes ${oroItem ? oroItem.cantidad : 0})`);
            return;
        }
        oroItem.cantidad -= cantidadOro;
        if (oroItem.cantidad <= 0) {
            const idx = inv.items.findIndex(i => i.id === 'oro');
            if (idx !== -1) inv.items.splice(idx, 1);
        }
        const cristaniteGanado = Math.floor(cantidadOro / 10);
        if (!j.cristanite) j.cristanite = 0;
        j.cristanite += cristaniteGanado;

        socket.emit('academiaActualizada', { mensaje: `âœ… +${cristaniteGanado} cristanite (âˆ’${cantidadOro} oro)` });
    });
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

    socket.on('chatLigaMensaje', (data) => {
        if (!data.msg) return;
        enviarMensajeChatLiga(socket.id, data.msg);
    });

    socket.on('chatTeamMensaje', (data) => {
        if (!data.msg) return;
        enviarMensajeChatTeam(socket.id, data.msg);
    });

    socket.on('solicitarHistorialLiga', () => {
        const liga = getLigaDeJugador(socket.id);
        if (!liga) return;
        socket.emit('historialLiga', { ligaId: liga.id, mensajes: chatLiga[liga.id] || [] });
    });

    socket.on('solicitarHistorialTeam', () => {
        const teamId = playerTeam[socket.id];
        if (!teamId) return;
        socket.emit('historialTeam', { teamId: teamId, mensajes: chatTeam[teamId] || [] });
    });

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // â•â•â• EVENTOS DE SKILLS (sin cambios) â•â•â•
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    socket.on('levantarEsqueleto', (data) => {
        const j = players[socket.id];
        if (!j || j.className !== 'NECROMANCER') { socket.emit('mensaje', 'Solo Necromancer'); return; }
        let cadaver = esqueletos.find(e => e.id === data.id && !e.isAlive && !e.isAlly);
        if (!cadaver) { socket.emit('mensaje', 'No hay cadaver'); return; }
        if (getDistance(j.x, j.y, cadaver.x, cadaver.y) > 100) { socket.emit('mensaje', 'Muy lejos'); return; }
        let bonusEsqueletos = 0;
        const armaId = j.equipamiento?.arma;
        if (armaId) {
            const inv = inventariosJugadores[socket.id];
            if (inv && inv.items) {
                const arma = inv.items.find(i => i.id === armaId);
                if (arma && arma.idBase && arma.idBase.includes('bastondehueso')) {
                    const nivelOscuridad = j.stats?.atqOscuridad || 0;
                    const itemData = ITEMS_DATA[arma.idBase];
                    const nivelRequerido = (itemData && itemData.stats && itemData.stats.nivelOscuridadReq) || 0;
                    if (nivelOscuridad >= nivelRequerido) { bonusEsqueletos = (itemData && itemData.stats && itemData.stats.bonusEsqueletos) || 0; }
                    else { socket.emit('mensaje', `âš ï¸ Pasiva inactiva: necesitas ${nivelRequerido} de Oscuridad (tenes ${nivelOscuridad})`); }
                }
            }
        }
        const todosLosCadaveres = [cadaver];
        if (bonusEsqueletos > 0) {
            const cadaversCercanos = esqueletos.filter(e => e.id !== cadaver.id && !e.isAlive && !e.isAlly && getDistance(cadaver.x, cadaver.y, e.x, e.y) < 200);
            const extra = cadaversCercanos.slice(0, bonusEsqueletos);
            extra.forEach(c => todosLosCadaveres.push(c));
        }
        if (data.esLegion && data.cantidad && data.cantidad > 1) {
            const yaIncluidos = new Set(todosLosCadaveres.map(c => c.id));
            const cadaversLegion = esqueletos.filter(e => !yaIncluidos.has(e.id) && !e.isAlive && !e.isAlly && getDistance(cadaver.x, cadaver.y, e.x, e.y) < 250);
            const extraLegion = cadaversLegion.slice(0, data.cantidad - 1);
            extraLegion.forEach(c => todosLosCadaveres.push(c));
        }
        const esqueletosAliadosActuales = esqueletos.filter(e => e.isAlive && e.isAlly && e.ownerId === socket.id).length;
        let maxAliados = 15;
        if (armaId) {
            const invLegion = inventariosJugadores[socket.id];
            if (invLegion && invLegion.items) {
                const armaLegion = invLegion.items.find(i => i.id === armaId);
                if (armaLegion && armaLegion.idBase && armaLegion.idBase.includes('bastondehueso')) {
                    const itemDataLegion = ITEMS_DATA[armaLegion.idBase];
                    if (itemDataLegion && itemDataLegion.stats && itemDataLegion.stats.bonusAliados) { maxAliados += itemDataLegion.stats.bonusAliados; }
                }
            }
        }
        const espacioDisponible = maxAliados - esqueletosAliadosActuales;
        if (espacioDisponible <= 0) { socket.emit('mensaje', `âŒ Ya tenes el maximo de esqueletos aliados (${maxAliados})`); return; }
        if (!data.esLegion) {
            const vidaEnemigo = 200;
            if (j.hp < vidaEnemigo) { socket.emit('mensaje', 'Vida insuficiente'); return; }
            j.hp = j.hp - vidaEnemigo;
            emitirStatsJugador(socket.id);
        }
        const cadaveresFinales = todosLosCadaveres.slice(0, espacioDisponible);
        let levantados = 0;
        cadaveresFinales.forEach(c => {
            if (!c || c.isAlive === true) return;
            c.isAlive = true; c.isAlly = true; c.ownerId = socket.id;
            c.hp = c.maxHp;
            c.x = j.x + (Math.random()*100-50);
            c.y = j.y + (Math.random()*100-50);
            c.attackers = []; c.aturdido = false;
            c.reviviendoHasta = Date.now() + 1000;
            j.esqueletosSummon = (j.esqueletosSummon||0)+1;
            io.emit('esqueletoRevive', { id: c.id, x: c.x, y: c.y, ownerId: socket.id });
            levantados++;
        });
emitirStatsJugador(socket.id);
if (levantados > 1) socket.emit('mensaje', `ðŸ’€ !Pasiva activada! Levantaste ${levantados} esqueletos`);
    });

    socket.on('cosechaOsea', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.className !== 'NECROMANCER') { socket.emit('mensaje', 'âŒ Solo Necromancer'); return; }
        const nivelOsc = j.stats?.atqOscuridad || 0;
        if (nivelOsc < 10) { socket.emit('mensaje', 'âŒ Necesitas nivel 10 de Oscuridad'); return; }
        const costoVida = data.costoVida || 150;
        if (j.hp <= costoVida) { socket.emit('mensaje', 'âŒ Vida insuficiente'); return; }
j.hp = Math.max(1, j.hp - costoVida);
emitirStatsJugador(socket.id);
        let cosechados = 0;
        if (data.ids && Array.isArray(data.ids)) {
            data.ids.forEach(id => {
                const cadaver = esqueletos.find(e => e.id === id && !e.isAlive);
                if (cadaver && !cadaver.yaCosechado) {
                    cadaver.isAlive = true; cadaver.isAlly = true; cadaver.ownerId = socket.id;
                    cadaver.hp = cadaver.maxHp;
                    cadaver.x = j.x + (Math.random() - 0.5) * 100;
                    cadaver.y = j.y + (Math.random() - 0.5) * 100;
                    cadaver.attackers = []; cadaver.aturdido = false;
                    cadaver.yaCosechado = true; cadaver.esCosechado = true;
                    cadaver.reviviendoHasta = Date.now() + 1000;
                    j.esqueletosSummon = (j.esqueletosSummon || 0) + 1;
                    io.emit('esqueletoRevive', { id: cadaver.id, x: cadaver.x, y: cadaver.y, ownerId: socket.id, esCosechado: true });
                    cosechados++;
                    setTimeout(() => {
                        if (cadaver && cadaver.isAlive && cadaver.esCosechado) {
                            cadaver.isAlive = false; cadaver.esCosechado = false; cadaver.yaCosechado = true;
                            io.emit('esqueletoDeath', { id: cadaver.id, x: cadaver.x, y: cadaver.y, exp: 0, attackers: [], dir: cadaver.dir || 'Abajo' });
                            setTimeout(() => {
                                if (cadaver) {
                                    io.emit('esqueletoDestroy', { id: cadaver.id });
                                    setTimeout(() => {
                                        if (cadaver) {
                                            cadaver.isAlive = true; cadaver.isAlly = false; cadaver.ownerId = null;
                                            cadaver.hp = cadaver.maxHp;
                                            const posCadaver = posicionSpawnEnemigo();
                                            cadaver.x = posCadaver.x;
                                            cadaver.y = posCadaver.y;
                                            cadaver.yaCosechado = false; cadaver.esCosechado = false;
                                            cadaver.attackers = []; cadaver.targetId = null; cadaver.targetType = null;
                                            cadaver.attackCooldown = 0;
                                            io.emit('esqueletoNew', { id: cadaver.id, x: cadaver.x, y: cadaver.y });
                                        }
                                    }, 1000);
                                }
                            }, 10000);
                        }
                    }, 60000);
                }
            });
        }
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ’€ Cosechaste ${cosechados} esqueletos (-${costoVida} HP, duran 60s)` });
    });
socket.on('elegirMagia', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') { socket.emit('mensaje', 'âŒ Solo Mago'); return; }
    if (j.magiaElegida) {
        const nombreActual = j.magiaElegida === 'fuego' ? 'Meteoro (Fuego)' : 'Absoluto (Agua)';
        socket.emit('mensaje', `âŒ Ya elegiste tu camino: ${nombreActual}`);
        return;
    }
    const camino = data.camino;
    if (camino !== 'fuego' && camino !== 'agua') { socket.emit('mensaje', 'âŒ Camino invalido'); return; }
    const nivelFuego = j.stats?.atqFuego || 0;
    const nivelAgua = j.stats?.atqAgua || 0;
    if (camino === 'fuego' && nivelFuego < 30) { socket.emit('mensaje', `âŒ Necesitas Nv.30 de Fuego (tenes ${nivelFuego})`); return; }
    if (camino === 'agua' && nivelAgua < 30) { socket.emit('mensaje', `âŒ Necesitas Nv.30 de Agua (tenes ${nivelAgua})`); return; }
    j.magiaElegida = camino;
    academiaPersistencia[j.name] = academiaPersistencia[j.name] || {};
    academiaPersistencia[j.name].magiaElegida = camino;
    const skillDesbloqueada = camino === 'fuego' ? 'Meteoro' : 'Absoluto';
    socket.emit('magiaElegidaExito', { camino, skillDesbloqueada });
    socket.emit('mensaje', `âœ¨ !Camino de ${camino === 'fuego' ? 'Fuego ðŸ”¥' : 'Agua ðŸ§Š'} elegido! Desbloqueaste ${skillDesbloqueada}`);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `âœ¨ ${j.name} eligio el camino de ${camino === 'fuego' ? 'Fuego ðŸ”¥ (Meteoro)' : 'Agua ðŸ§Š (Absoluto)'}` });
});

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // â•â•â• NUEVO: SKILLS DEL CLÃ‰RIGO â•â•â•
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    socket.on('clerigoCura', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'âŒ Solo Clerigo'); return; }
        if (j.mana < 40) { socket.emit('mensaje', 'âŒ Mana insuficiente (40)'); return; }
        const ahora = Date.now();
        if (!j.cooldownCura) j.cooldownCura = 0;
        if (ahora - j.cooldownCura < 8000) { socket.emit('mensaje', `â³ Cura en cooldown (${Math.ceil((8000 - (ahora - j.cooldownCura)) / 1000)}s)`); return; }
        const targetId = data.targetId;
        const target = players[targetId];
        if (!target || !target.isAlive) { socket.emit('mensaje', 'âŒ Target invalido'); return; }
        if (getDistance(j.x, j.y, target.x, target.y) > 200) { socket.emit('mensaje', 'âŒ Muy lejos (max 200px)'); return; }
j.mana -= 40;
j.cooldownCura = ahora;
recalcularMaxHp(targetId); 
const feBonusPct = getValorEspecialidad(socket.id, 'fe'); // 0..0.5 (Nv.100 â†’ +50%)
const curacion = Math.floor(target.maxHp * (0.30 + feBonusPct));
        target.hp = Math.min(target.maxHp, target.hp + curacion);
        io.emit('clerigoCuraEffect', { curadorId: socket.id, curadorNombre: j.name, targetId: targetId, targetNombre: target.name, curacion: curacion, x: target.x, y: target.y });
        emitirStatsJugador(socket.id);
        emitirStatsJugador(targetId);
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `âœ¨ Curaste a ${target.name} por ${curacion} HP` });
        io.to(targetId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `âœ¨ ${j.name} te curo por ${curacion} HP` });
    });

socket.on('clerigoOracion', () => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'âŒ Solo Clerigo'); return; }
    if (j.mana < 60) { socket.emit('mensaje', 'âŒ Mana insuficiente (60)'); return; }
    const ahora = Date.now();
    if (!j.cooldownOracion) j.cooldownOracion = 0;
    if (ahora - j.cooldownOracion < 30000) { socket.emit('mensaje', `â³ Oracion en cooldown (${Math.ceil((30000 - (ahora - j.cooldownOracion)) / 1000)}s)`); return; }

    // â•â•â• NUEVO: buscar aliados ANTES de descontar mana â•â•â•
    const radio = 200;
    const afectados = [];
    for (let id in players) {
        const p = players[id];
        if (!p || !p.isAlive) continue;
        if (getDistance(j.x, j.y, p.x, p.y) > radio) continue;
        if (p.id !== j.id) {
            const teamJ = playerTeam[j.id]; const teamP = playerTeam[p.id];
            if (!teamJ || !teamP || teamJ !== teamP) continue;
        }
        afectados.push(id);
    }

    // â•â•â• NUEVO: si no hay aliados, NO descontar nada (ni mana ni cooldown) â•â•â•
    if (afectados.length === 0) {
        socket.emit('mensaje', 'âŒ No hay aliados en rango (no se desconto mana)');
        return;
    }

    // â•â•â• Recien ahora descontamos â•â•â•
    j.mana -= 60;
    j.cooldownOracion = ahora;

    // Aplicar buff a los afectados
    afectados.forEach(id => {
        const p = players[id];
        if (!p.buffs) p.buffs = {};
        p.buffs.oracion = { fin: ahora + 10000, danoBonus: 0.20, defBonus: 0.15 };
    });

    io.emit('clerigoOracionEffect', { curadorId: socket.id, curadorNombre: j.name, afectados: afectados, x: j.x, y: j.y, duracion: 10000 });
    emitirStatsJugador(socket.id);
    afectados.forEach(id => { io.to(id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Oracion de ${j.name}: +20% dano y +15% defensa por 10s` }); });
});

socket.on('clerigoPurificar', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'âŒ Solo Clerigo'); return; }
    if ((j.stats?.fe || 0) < 5) { socket.emit('mensaje', 'Requiere Fe Nv.5 para Purificar'); return; }
    if (j.mana < 30) { socket.emit('mensaje', 'âŒ Mana insuficiente (30)'); return; }
    const ahora = Date.now();
    if (!j.cooldownPurificar) j.cooldownPurificar = 0;
    if (ahora - j.cooldownPurificar < 15000) { socket.emit('mensaje', `â³ Purificar en cooldown (${Math.ceil((15000 - (ahora - j.cooldownPurificar)) / 1000)}s)`); return; }
    const targetId = data.targetId;
    const target = players[targetId];
    if (!target || !target.isAlive) { socket.emit('mensaje', 'âŒ Target invalido'); return; }
    if (getDistance(j.x, j.y, target.x, target.y) > 300) { socket.emit('mensaje', 'âŒ Muy lejos (max 300px)'); return; }
    j.mana -= 30;
    j.cooldownPurificar = ahora;
    if (estadosAlterados[targetId]) { delete estadosAlterados[targetId]; io.emit('estadoTerminado', { id: targetId, tipo: 'todos' }); }
    recalcularMaxHp(targetId);                              // â¬…ï¸ LÃNEA NUEVA
    const curacion = Math.floor(target.maxHp * 0.10);
    target.hp = Math.min(target.maxHp, target.hp + curacion);
    io.emit('clerigoPurificarEffect', { curadorId: socket.id, curadorNombre: j.name, targetId: targetId, targetNombre: target.name, curacion: curacion, x: target.x, y: target.y });
    emitirStatsJugador(socket.id);
    emitirStatsJugador(targetId);
    io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ•Šï¸ Purificaste a ${target.name} (+${curacion} HP)` });
});

    socket.on('clerigoResurreccion', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'âŒ Solo Clerigo'); return; }
        if ((j.stats?.fe || 0) < 30) { socket.emit('mensaje', 'Requiere Fe Nv.30 para Resurreccion'); return; }
        if (j.mana < 100) { socket.emit('mensaje', 'âŒ Mana insuficiente (100)'); return; }
        const ahora = Date.now();
        if (!j.cooldownResurreccion) j.cooldownResurreccion = 0;
        if (ahora - j.cooldownResurreccion < 120000) { socket.emit('mensaje', `â³ Resurreccion en cooldown (${Math.ceil((120000 - (ahora - j.cooldownResurreccion)) / 1000)}s)`); return; }
        const targetId = data.targetId;
        const target = players[targetId];
        if (!target) { socket.emit('mensaje', 'âŒ Target invalido'); return; }
        if (target.isAlive) { socket.emit('mensaje', 'âŒ Ese jugador esta vivo'); return; }
        // ðŸ”“ SIN validacion de aliado: podes revivir a CUALQUIER jugador
        if (getDistance(j.x, j.y, target.x, target.y) > 200) { socket.emit('mensaje', 'âŒ Muy lejos'); return; }
        const targetEnNevado = (jugadoresEnMapa[targetId] || 'principal') === 'nevado' && target.nevadoX !== undefined;
        const curadorEnNevado = (jugadoresEnMapa[socket.id] || 'principal') === 'nevado' && j.nevadoX !== undefined;
        if (targetEnNevado && curadorEnNevado && getDistance(j.nevadoX, j.nevadoY, target.nevadoX, target.nevadoY) > 200) { socket.emit('mensaje', '❌ Muy lejos'); return; }
        j.mana -= 100;
        j.cooldownResurreccion = ahora;
        
        // ðŸ”¥ FIX: capturar la posicion del CADÃVER antes de moverlo
        const cadaverX = targetEnNevado ? target.nevadoX : target.x;
        const cadaverY = targetEnNevado ? target.nevadoY : target.y;
        
        // Calcular HP y mana (pero NO mover todavia al target)
        const feBonus = getValorEspecialidad(socket.id, 'fe') * 5;
        target.hp = Math.floor(target.maxHp * 0.50) + Math.floor(feBonus);
        target.mana = Math.floor((target.maxMana || 100) * 0.30);
        
        // ðŸŽ¬ Emitir el efecto VISUAL en la posicion del CADÃVER
        io.emit('clerigoResurreccionEffect', { 
            curadorId: socket.id, 
            curadorNombre: j.name, 
            targetId: targetId, 
            targetNombre: target.name, 
            hp: target.hp, 
            x: Math.round(cadaverX), 
            y: Math.round(cadaverY),
            mapa: targetEnNevado ? 'nevado' : 'principal'
        });
        
        // â±ï¸ Esperar a que la pluma toque el suelo (2.5s) ANTES de revivir
        setTimeout(() => {
            const t = players[targetId];
            if (!t || t.isAlive) return;
            const sigueEnNevado = (jugadoresEnMapa[targetId] || 'principal') === 'nevado' && t.nevadoX !== undefined;
            t.isAlive = true;
            t.muerteTimestamp = null;
            t._respawnTimerActivo = false;
            // ðŸ”¥ FIX: revivir EN LA POSICIÃ“N DEL CADÃVER (donde cayo la pluma)
            if (!sigueEnNevado) {
                t.x = cadaverX;
                t.y = cadaverY;
            }
            
io.emit('playerRespawn', sigueEnNevado
    ? { id: targetId, x: Math.round(t.nevadoX), y: Math.round(t.nevadoY), mapa: 'nevado', hp: t.hp, mana: t.mana }
    : { id: targetId, x: t.x, y: t.y });
emitirStatsJugador(socket.id);
emitirStatsJugador(targetId);
            io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `âœ¨ ${j.name} revivio a ${target.name} con ${t.hp} HP` });
            
            // â¬‡ï¸ NUEVO: Confirmar al Clerigo que la resurreccion fue exitosa
            // Solo aca se marca el cooldown en el cliente
            io.to(socket.id).emit('clerigoResurreccionExito', { targetId: targetId });
        }, 2500); // 2500ms = lo que dura la caida de la pluma
    });

socket.on('absolutoHit', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') return;
    if (j.magiaElegida !== 'agua') { socket.emit('mensaje', 'â„ï¸ Necesitas el Camino del Agua'); return; }
// El cliente ya desconto el mana localmente y sincronizo via 'sincronizarMana'.
// No volver a cobrar aca para evitar doble cobro.
    emitirStatsJugador(socket.id);
    const targetX = data.targetX;
    const targetY = data.targetY;
    const RADIO = data.radio || 80;
    const danoBase = data.dano || 100;
    const afectados = [];
    esqueletos.forEach(e => { if (e.isAlive && !e.isAlly && getDistance(targetX, targetY, e.x, e.y) <= RADIO) afectados.push({ tipo: 'esqueleto', obj: e }); });
    if (demonlord.isAlive && demonlord.hp > 0 && getDistance(targetX, targetY, demonlord.x, demonlord.y) <= RADIO + 30) afectados.push({ tipo: 'demonlord', obj: demonlord });
    invocadores.forEach(inv => { if (inv.isAlive && getDistance(targetX, targetY, inv.x, inv.y) <= RADIO) afectados.push({ tipo: 'invocador', obj: inv }); });
    afectados.forEach(a => {
        if (a.tipo === 'esqueleto') {
            daniarEsqueleto(a.obj, socket.id, danoBase, 'agua');
            const ang = Math.atan2(a.obj.y - targetY, a.obj.x - targetX);
            a.obj.x = Math.min(Math.max(a.obj.x + Math.cos(ang) * 25, 50), 2950);
            a.obj.y = Math.min(Math.max(a.obj.y + Math.sin(ang) * 25, 50), 2950);
            io.emit('esqueletoMoved', { id: a.obj.id, x: a.obj.x, y: a.obj.y, dir: a.obj.dir, isMoving: false });
            aplicarCongelamiento(a.obj.id, 5000, socket.id, 'absoluto');
        } else if (a.tipo === 'demonlord') {
            demonlord.hp = Math.max(0, demonlord.hp - danoBase);
            if (!demonlord.attackers) demonlord.attackers = [];
            if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoBase, tipo: 'hielo' });
            aplicarCongelamiento('demonlord', 5000, socket.id, 'absoluto');
            if (demonlord.hp <= 0) {
                demonlord.isAlive = false; demonlord.hp = 0; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; registrarMuerteDemonlord();

                io.emit('demonlordDeath', { x: demonlord.x, y: demonlord.y, attackers: demonlord.attackers || [] });
                setTimeout(() => { demonlord.hp = CONFIG.DEMONLORD.MAX_HP; demonlord.isAlive = true; demonlord.x = 2000; demonlord.y = 2600; demonlord.attackers = []; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; demonlord.hechizoCooldown = 0; demonlord.flamaCooldown = 0; demonlord.flamaExtCooldown = 0; demonlord.congelado = false; io.emit('demonlordRespawn', { x: demonlord.x, y: demonlord.y }); }, CONFIG.DEMONLORD.RESPAWN_TIME);
            }
        } else if (a.tipo === 'invocador') {
            daniarInvocador(a.obj.id, danoBase, socket.id);
            aplicarCongelamiento(a.obj.id, 5000, socket.id, 'absoluto');
        }
    });
});

socket.on('meteoroHit', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') return;
    if (j.magiaElegida !== 'fuego') { socket.emit('mensaje', 'ðŸ”¥ Necesitas el Camino del Fuego'); return; }
// El cliente ya desconto el mana localmente y sincronizo via 'sincronizarMana'.
// No volver a cobrar aca para evitar doble cobro.
    const centroX = data.targetX;
    const centroY = data.targetY;
    const danoBase = data.dano || 100;
    const RADIO = data.radio || 90;
    let danoFuegoTotal = (j.stats?.atqFuego || 0);
    const inv = inventariosJugadores[socket.id];
    if (inv && j.equipamiento?.arma) {
        const arma = inv.items.find(i => i.id === j.equipamiento.arma);
        if (arma && arma.danoFuego) danoFuegoTotal += arma.danoFuego;
    }
    const quemaduraBase = danoBase + danoFuegoTotal * 2;
    const afectados = [];
    esqueletos.forEach(e => { if (e.isAlive && !e.isAlly && getDistance(centroX, centroY, e.x, e.y) <= RADIO) afectados.push({ tipo: 'esqueleto', obj: e, dist: getDistance(centroX, centroY, e.x, e.y) }); });
    if (demonlord.isAlive && demonlord.hp > 0 && getDistance(centroX, centroY, demonlord.x, demonlord.y) <= RADIO + 30) afectados.push({ tipo: 'demonlord', obj: demonlord, dist: getDistance(centroX, centroY, demonlord.x, demonlord.y) });
    invocadores.forEach(i2 => { if (i2.isAlive && getDistance(centroX, centroY, i2.x, i2.y) <= RADIO) afectados.push({ tipo: 'invocador', obj: i2, dist: getDistance(centroX, centroY, i2.x, i2.y) }); });
    afectados.forEach(a => {
        const danoFinal = Math.floor(danoBase * (1 - (a.dist / RADIO) * 0.3));
        if (a.tipo === 'esqueleto') { daniarEsqueleto(a.obj, socket.id, danoFinal, 'fuego'); aplicarQuemadura(a.obj.id, quemaduraBase, 5); }
        else if (a.tipo === 'demonlord') {
            demonlord.hp = Math.max(0, demonlord.hp - danoFinal);
            if (!demonlord.attackers) demonlord.attackers = [];
            if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoFinal, tipo: 'fuego' });
            aplicarQuemadura('demonlord', quemaduraBase, 5);
            if (demonlord.hp <= 0) {
                demonlord.isAlive = false; demonlord.hp = 0; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; registrarMuerteDemonlord();

                io.emit('demonlordDeath', { x: demonlord.x, y: demonlord.y, attackers: demonlord.attackers || [] });
                setTimeout(() => { demonlord.hp = CONFIG.DEMONLORD.MAX_HP; demonlord.isAlive = true; demonlord.x = 2000; demonlord.y = 2600; demonlord.attackers = []; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; demonlord.hechizoCooldown = 0; demonlord.flamaCooldown = 0; demonlord.flamaExtCooldown = 0; io.emit('demonlordRespawn', { x: demonlord.x, y: demonlord.y }); }, CONFIG.DEMONLORD.RESPAWN_TIME);
            }
        }
        else if (a.tipo === 'invocador') { daniarInvocador(a.obj.id, danoFinal, socket.id); aplicarQuemadura(a.obj.id, quemaduraBase, 5); }
    });
    // ðŸ†• Avisar a los DEMÃS jugadores que cayo un meteoro (para que vean el efecto)
    socket.broadcast.emit('meteoroVisualRemoto', {
        targetX: centroX,
        targetY: centroY,
        radio: RADIO
    });
});


    socket.on('clerigoPhoton', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'âŒ Solo Clerigo'); return; }
        if (j.mana < 20) { socket.emit('mensaje', 'âŒ Mana insuficiente (20)'); return; }
        const ahora = Date.now();
        if (!j.cooldownPhoton) j.cooldownPhoton = 0;
        if (ahora - j.cooldownPhoton < 2000) { socket.emit('mensaje', `â³ Photon en cooldown (${Math.ceil((2000 - (ahora - j.cooldownPhoton)) / 1000)}s)`); return; }

        // â•â•â• FIX: buscar el enemigo MÃS CERCANO para el origen del rayo
        // (igual que trueno, pero DESPUÃ‰S danamos a TODOS en el radio de explosion)
        const enNevado = (jugadoresEnMapa[socket.id] || 'principal') === 'nevado';
        let objetivoCentro = null, menorDist = 400, tipoCentro = null, idCentro = null;
        if (enNevado) {
            const px = (j.nevadoX !== undefined) ? j.nevadoX : 1500;
            const py = (j.nevadoY !== undefined) ? j.nevadoY : 2700;
            for (const el of elementales) {
                if (!el.isAlive) continue;
                const d = getDistance(px, py, el.x, el.y);
                if (d < menorDist) { menorDist = d; objetivoCentro = el; tipoCentro = 'elemental'; idCentro = el.id; }
            }
        } else {
            for (let e of esqueletos) {
                if (e.isAlive && !e.isAlly && e.mapa === 'principal') {
                    const d = getDistance(j.x, j.y, e.x, e.y);
                    if (d < menorDist) { menorDist = d; objetivoCentro = e; tipoCentro = 'esqueleto'; idCentro = e.id; }
                }
            }
            for (let inv of invocadores) {
                if (inv.isAlive) {
                    const d = getDistance(j.x, j.y, inv.x, inv.y);
                    if (d < menorDist) { menorDist = d; objetivoCentro = inv; tipoCentro = 'invocador'; idCentro = inv.id; }
                }
            }
            if (demonlord.isAlive && demonlord.hp > 0) {
                const d = getDistance(j.x, j.y, demonlord.x, demonlord.y);
                if (d < menorDist) { menorDist = d; objetivoCentro = demonlord; tipoCentro = 'demonlord'; idCentro = 'demonlord'; }
            }
        }
        if (!objetivoCentro) { socket.emit('mensaje', 'âŒ No hay enemigos en rango (400px)'); return; }

        // â•â•â• Pagar el costo ANTES de aplicar el dano â•â•â•
        j.mana -= 20;
        j.cooldownPhoton = ahora;

        // â•â•â• Calcular dano base (igual que antes) â•â•â•
        const bs = CONFIG.PLAYER.BASE_STATS[j.class] || CONFIG.PLAYER.BASE_STATS.clerigo;
        let atqMagicoBase = (bs.baseDamage || 40) + ((j.stats?.inteligencia || 0) * 1.5);
        const luzBonus = getValorEspecialidad(socket.id, 'atqLuz');
        const juicioBonus = getValorEspecialidad(socket.id, 'juicio');
        let danoBase = Math.floor(atqMagicoBase * 0.6) + luzBonus + juicioBonus;
        if (j.buffs && j.buffs.oracion && Date.now() < j.buffs.oracion.fin) {
            danoBase = Math.floor(danoBase * (1 + j.buffs.oracion.danoBonus));
        }

        // â•â•â• Radio de explosion (igual que en el cliente: RADIO_EXPLOSION = 45) â•â•â•
        const RADIO_EXPLOSION = 60;   // un poco mas grande que el visual (45) para que se sienta bien
        const cx = objetivoCentro.x;
        const cy = objetivoCentro.y;

        // â•â•â• Golpear a TODOS los esqueletos enemigos dentro del radio â•â•â•
        let impactos = 0;
        if (enNevado) {
            elementales.forEach(el => {
                if (!el.isAlive) return;
                if (getDistance(cx, cy, el.x, el.y) > RADIO_EXPLOSION) return;
                el.hp = Math.max(0, el.hp - danoBase);
                el.ultimoAtacanteId = socket.id;
                if (!el.attackers) el.attackers = [];
                if (!el.attackers.includes(socket.id)) el.attackers.push(socket.id);
                io.emit('elementalDamaged', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), dmg: danoBase, hp: el.hp, maxHp: el.maxHp });
                impactos++;
                if (el.hp <= 0) matarElemental(el, socket.id);
            });
        } else {
        esqueletos.forEach(e => {
            if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
            const dist = getDistance(cx, cy, e.x, e.y);
            if (dist <= RADIO_EXPLOSION) {
                daniarEsqueleto(e, socket.id, danoBase, 'luz');
                impactos++;
            }
        });

        // â•â•â• Golpear a TODOS los invocadores dentro del radio â•â•â•
        invocadores.forEach(inv => {
            if (!inv.isAlive) return;
            const dist = getDistance(cx, cy, inv.x, inv.y);
            if (dist <= RADIO_EXPLOSION) {
                daniarInvocador(inv.id, danoBase, socket.id);
                impactos++;
            }
        });

        // â•â•â• Golpear al Demonlord si esta dentro del radio â•â•â•
        if (demonlord.isAlive && demonlord.hp > 0) {
            const dist = getDistance(cx, cy, demonlord.x, demonlord.y);
            if (dist <= RADIO_EXPLOSION + 20) {   // +20 porque el Demonlord es grande
                demonlord.hp = Math.max(0, demonlord.hp - danoBase);
                if (!demonlord.attackers) demonlord.attackers = [];
                if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
                io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoBase, hp: demonlord.hp });
                impactos++;
                if (demonlord.hp <= 0) {
                    demonlord.isAlive = false; demonlord.hp = 0; demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord._hellActivo = false; registrarMuerteDemonlord();

                    io.emit('demonlordDeath', { x: demonlord.x, y: demonlord.y, attackers: demonlord.attackers || [] });
                    setTimeout(() => {
                        demonlord.hp = CONFIG.DEMONLORD.MAX_HP;
                        demonlord.isAlive = true;
                        demonlord.x = 2000; demonlord.y = 2600;
                        demonlord.attackers = []; demonlord.aturdido = false;
                        io.emit('demonlordRespawn', { x: demonlord.x, y: demonlord.y });
                    }, CONFIG.DEMONLORD.RESPAWN_TIME);
                }
            }
        }

        }

        // â•â•â• Efecto visual en el punto de impacto â•â•â•
        io.emit('clerigoPhotonEffect', {
            curadorId: socket.id,
            curadorNombre: j.name,
            targetId: idCentro,
            targetType: tipoCentro,
            targetX: cx,
            targetY: cy,
            mapa: enNevado ? 'nevado' : 'principal',
            dano: danoBase,
            impactos: impactos
        });
        emitirStatsJugador(socket.id);

        if (impactos === 0) {
            socket.emit('mensaje', `âœ¨ Photon detono pero no golpeo a nadie`);
        } else {
            socket.emit('mensaje', `âœ¨ Photon golpeo a ${impactos} enemigo(s) por ${danoBase} de dano c/u`);
        }
    });
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // â•â•â• NUEVO: BUFFS DEL CLÃ‰RIGO â•â•â•
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    function aplicarBuffClerigo(socketId, data, tipoBuff, valorBuff, targetId) {
        const j = players[socketId];
        if (!j || !j.isAlive) return;
        if (j.className !== 'CLERIGO') { io.to(socketId).emit('mensaje', 'âŒ Solo Clerigo'); return; }
        if ((j.stats?.fe || 0) < 10) { io.to(socketId).emit('mensaje', 'Requiere Fe Nv.10 para los buffs'); return; }
        if (j.mana < 30) { io.to(socketId).emit('mensaje', 'âŒ Mana insuficiente (30)'); return; }
        const ahora = Date.now();
        const campoCooldown = 'cooldown' + tipoBuff.charAt(0).toUpperCase() + tipoBuff.slice(1);
        if (!j[campoCooldown]) j[campoCooldown] = 0;
        if (ahora - j[campoCooldown] < 20000) { io.to(socketId).emit('mensaje', `â³ Buff en cooldown (${Math.ceil((20000 - (ahora - j[campoCooldown])) / 1000)}s)`); return; }
        const target = players[targetId];
        if (!target || !target.isAlive) { io.to(socketId).emit('mensaje', 'âŒ Target invalido'); return; }
        if (getDistance(j.x, j.y, target.x, target.y) > 200) { io.to(socketId).emit('mensaje', 'âŒ Muy lejos (max 200px)'); return; }
        j.mana -= 30;
        j[campoCooldown] = ahora;
        if (!target.buffs) target.buffs = {};
        target.buffs[tipoBuff] = { fin: ahora + 15000, valor: valorBuff };
io.emit('clerigoBuffEffect', { curadorId: socketId, curadorNombre: j.name, targetId: targetId, targetNombre: target.name, tipoBuff: tipoBuff, valor: valorBuff, x: target.x, y: target.y });
emitirStatsJugador(socketId);
        io.to(socketId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `âœ¨ Buff ${tipoBuff} aplicado a ${target.name} por 15s` });
        io.to(targetId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `âœ¨ ${j.name} te aplico Buff ${tipoBuff} por 15s` });
    }
    socket.on('clerigoBuffAtkFisico', (data) => { aplicarBuffClerigo(socket.id, data, 'atkFisico', 0.25, data.targetId); });
    socket.on('clerigoBuffAtkMagico', (data) => { aplicarBuffClerigo(socket.id, data, 'atkMagico', 0.25, data.targetId); });
    socket.on('clerigoBuffDefFisica', (data) => { aplicarBuffClerigo(socket.id, data, 'defFisica', 0.20, data.targetId); });
    socket.on('clerigoBuffDefMagica', (data) => { aplicarBuffClerigo(socket.id, data, 'defMagica', 0.20, data.targetId); });

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• PLEGARIAS â€” Ayuda divina automatica del Clerigo â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
socket.on('plegariasAyuda', (data) => {
    console.log('ðŸ” [TEST PLEGARIA] Handler ejecutado. data:', JSON.stringify(data));

    const j = players[socket.id];
    if (!j || !j.isAlive) { console.log('ðŸ” [TEST PLEGARIA] Corto: j no existe o no esta vivo'); return; }
    if (j.className !== 'CLERIGO') { console.log('ðŸ” [TEST PLEGARIA] Corto: no es CLERIGO'); return; }

    // ðŸ”’ Desbloqueo: Fe >= 5 y Juicio >= 5
    const nivelFe = j.stats?.fe || 0;
    const nivelJuicio = j.stats?.juicio || 0;
    if (nivelFe < 5 || nivelJuicio < 5) { console.log(`ðŸ” [TEST PLEGARIA] Corto: fe=${nivelFe} juicio=${nivelJuicio} (necesita >=5)`); return; }

    // ðŸ”¥ FIX: usar el nivelPlegarias que viene del CLIENTE (data), no el del server
    const nivelPlegarias = j.stats?.plegarias || 0;
    if (nivelPlegarias <= 0) { console.log('ðŸ” [TEST PLEGARIA] Corto: plegarias<=0 (data=' + data.nivelPlegarias + ', server=' + (j.stats?.plegarias || 0) + ')'); return; }

    const targetId = data.targetId;
    const target = players[targetId];
    if (!target || !target.isAlive) { console.log('ðŸ” [TEST PLEGARIA] Corto: target invalido'); return; }

    console.log(`ðŸ™ [SERVER PLAGARIA] ${j.name} â†’ ${target.name} | tipo=${data.tipoAyuda} | nivel=${nivelPlegarias}`);

    // â•â•â• Efecto visual para TODOS â•â•â•
    io.emit('plegariaEfecto', {
        x: target.x,
        y: target.y,
        tipoAyuda: data.tipoAyuda,
        curadorId: socket.id,
        curadorNombre: j.name,
        targetId: targetId,
        targetNombre: target.name
    });
    console.log('ðŸ” [TEST PLEGARIA] EMIT EJECUTADO');

    const porcentaje = Math.min(1.0, nivelPlegarias * 0.02);
    const tipoAyuda = data.tipoAyuda;

    // â”€â”€â”€ Curacion â”€â”€â”€
    if (tipoAyuda === 'vida') {
        const curacion = Math.floor(target.maxHp * porcentaje);
        const hpAntes = target.hp;
        target.hp = Math.min(target.maxHp, target.hp + curacion);
        console.log(`ðŸ’š [SERVER PLAGARIA VIDA] ${target.name}: ${hpAntes} â†’ ${target.hp}/${target.maxHp} (+${curacion})`);
        emitirStatsJugador(targetId);
        io.to(targetId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria te curo ${curacion} HP` });
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria curo a ${target.name} (+${curacion} HP)` });
    }
    // â”€â”€â”€ Restauracion de mana â”€â”€â”€
    else if (tipoAyuda === 'mana') {
        const restauracion = Math.floor((target.maxMana || 100) * porcentaje);
        const manaAntes = target.mana;
        target.mana = Math.min(target.maxMana || 100, target.mana + restauracion);
        console.log(`ðŸ’™ [SERVER PLAGARIA MANA] ${target.name}: ${manaAntes} â†’ ${target.mana}/${target.maxMana} (+${restauracion})`);
        io.to(targetId).emit('plegariasMana', {
            mana: target.mana,
            maxMana: target.maxMana || 100,
            restaurado: target.mana - manaAntes
        });
        emitirStatsJugador(targetId);
        io.to(targetId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria te restauro ${restauracion} mana` });
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria restauro mana a ${target.name} (+${restauracion})` });
    }
    // â”€â”€â”€ Restauracion de aguante â”€â”€â”€
    else if (tipoAyuda === 'aguante') {
        io.to(targetId).emit('plegariasAguante', { cantidad: porcentaje });
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria restauro aguante a ${target.name}` });
    }
    // â”€â”€â”€ Buff de ataque fisico â”€â”€â”€
    else if (tipoAyuda === 'buff_atk') {
        if (!target.buffs) target.buffs = {};
        target.buffs.atkFisico = { fin: Date.now() + 10000, valor: porcentaje };
        io.emit('clerigoBuffEffect', {
            curadorId: socket.id, curadorNombre: j.name,
            targetId: targetId, targetNombre: target.name,
            tipoBuff: 'atkFisico', valor: porcentaje,
            x: target.x, y: target.y
        });
        io.to(targetId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria: +${Math.floor(porcentaje*100)}% dano fisico por 10s` });
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria bendijo a ${target.name} (+${Math.floor(porcentaje*100)}% ATQ fisico)` });
    }
    // â”€â”€â”€ Buff de defensa fisica â”€â”€â”€
    else if (tipoAyuda === 'buff_def') {
        if (!target.buffs) target.buffs = {};
        target.buffs.defFisica = { fin: Date.now() + 10000, valor: porcentaje };
        io.emit('clerigoBuffEffect', {
            curadorId: socket.id, curadorNombre: j.name,
            targetId: targetId, targetNombre: target.name,
            tipoBuff: 'defFisica', valor: porcentaje,
            x: target.x, y: target.y
        });
        io.to(targetId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria: +${Math.floor(porcentaje*100)}% defensa fisica por 10s` });
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria protegio a ${target.name} (+${Math.floor(porcentaje*100)}% DEF fisica)` });
    }
    // â”€â”€â”€ Purificar â”€â”€â”€
    else if (tipoAyuda === 'purificar') {
        if (estadosAlterados[targetId]) {
            delete estadosAlterados[targetId];
            io.emit('estadoTerminado', { id: targetId, tipo: 'todos' });
        }
        const curacion = Math.floor(target.maxHp * 0.05);
        target.hp = Math.min(target.maxHp, target.hp + curacion);
        emitirStatsJugador(targetId);
        io.to(targetId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria te purifico (+${curacion} HP)` });
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ™ Plegaria purifico a ${target.name}` });
    }
});
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // â•â•â• FIN SKILLS DEL CLÃ‰RIGO â•â•â•
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

    socket.on('furiaNecrotica', () => {
        const j = players[socket.id];
        if (!j || j.className !== 'NECROMANCER') { socket.emit('mensaje', 'Solo Necromancer'); return; }
        const now = Date.now();
        const last = skillCooldowns[socket.id].furiaNecrotica;
        if (last > 0 && now - last < 120000) { socket.emit('mensaje', 'Cooldown'); return; }
        const aliados = esqueletos.filter(e => e.isAlly === true && e.ownerId === socket.id && e.isAlive === true);
        const cant = aliados.length;
        if (cant === 0) { socket.emit('mensaje', 'Sin esqueletos'); return; }
        const cost = cant * 10;
        if (j.mana < cost) { socket.emit('mensaje', `Necesitas ${cost} mana`); return; }
        j.mana -= cost;
        emitirStatsJugador(socket.id);
        const bonus = cant * 0.07;
        const bonusDamage = Math.floor(CONFIG.SKELETON.ATTACK_DAMAGE * bonus);
        const ids = [];
        aliados.forEach(e => { e.damageBonus = bonusDamage; ids.push(e.id); });
        skillCooldowns[socket.id].furiaNecrotica = now;
        io.emit('furiaNecroticaEffect', { playerId: socket.id, duracion: 10, esqueletosIds: ids, bonusPorcentaje: bonus });
        setTimeout(() => {
            esqueletos.filter(e => e.isAlly && e.ownerId === socket.id && e.isAlive).forEach(e => e.damageBonus = 0);
            io.emit('furiaNecroticaEnd', { playerId: socket.id });
        }, 10000);
    });

    socket.on('crearProyectil', (data) => socket.broadcast.emit('proyectilCreado', data));
socket.on('solicitarEsqueletos', () => { if (players[socket.id]) socket.emit('esqueletosIniciales', esqueletos.filter(e => e.isAlive === true)); });
socket.on('solicitarJugadoresActuales', () => {
    const jugadoresMismoMapa = {};
    const miMapa = jugadoresEnMapa[socket.id] || 'principal';
    for (let id in players) {
        if (id !== socket.id && players[id] && (jugadoresEnMapa[id] || 'principal') === miMapa) {
            jugadoresMismoMapa[id] = players[id];
        }
    }
    socket.emit('currentPlayers', jugadoresMismoMapa);
});
    socket.on('solicitarRanking', () => { const ranking = obtenerTop10(); socket.emit('rankingTop10', { ranking: ranking }); });
    socket.on('solicitarInfoTeam', () => {
        const tid = playerTeam[socket.id];
        if (tid && teams[tid]) {
            const team = teams[tid];
            socket.emit('infoTeamRecibida', { enTeam: true, lider: players[team.lider]?.name || '???', miembros: team.miembros.map(m => players[m]?.name || '???') });
        } else { socket.emit('infoTeamRecibida', { enTeam: false }); }
    });
    socket.on('invitarPorNombre', (data) => {
        const nombre = data.nombre;
        let targetId = null;
        for (let id in players) { if (players[id].name === nombre) { targetId = id; break; } }
        if (!targetId) { socket.emit('mensaje', 'âŒ Jugador no encontrado'); return; }
        if (targetId === socket.id) { socket.emit('mensaje', 'âŒ No puedes invitarte a ti mismo'); return; }
        invitacionesPendientes[targetId] = { de: socket.id, nombre: players[socket.id].name, timestamp: Date.now() };
        io.to(targetId).emit('invitacionRecibida', { de: socket.id, nombre: players[socket.id].name });
        socket.emit('mensaje', `ðŸ“¨ Invitacion enviada a ${nombre}`);
    });
    socket.on('solicitarPoder', () => { if (players[socket.id]) { const poder = calcularPoderJugador(socket.id); socket.emit('poderJugador', { poder: poder }); } });
    socket.on('actualizarAuraCaballero', (data) => { socket.broadcast.emit('auraCaballeroUpdate', { id: socket.id, visible: data.visible, x: data.x, y: data.y, scale: data.scale, alpha: data.alpha }); });
    socket.on('esqueletosEnAura', (data) => { esqueletosEnAuraSacrificio[socket.id] = data.ids; });
    socket.on('activarSacrificio', () => {
        const tid = playerTeam[socket.id];
        if (tid && teams[tid]) {
            let yaHayAura = false;
            teams[tid].miembros.forEach(m => { if (m !== socket.id && sacrificioActivoServer[m]) { yaHayAura = true; } });
            if (yaHayAura) { socket.emit('mensaje', 'âŒ Ya hay un aura de sacrificio activa en tu equipo'); return; }
        }
        sacrificioActivoServer[socket.id] = true;
    });
    socket.on('desactivarSacrificio', () => { sacrificioActivoServer[socket.id] = false; });

    socket.on('chatMessage', (msg) => {
        const j = players[socket.id];
        if (!j) return;
        if (msg === '/hacha') { dropearItem(j.x, j.y, 'hachadehierroleg'); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} invoco el Hacha Legendaria` }); return; }
        if (msg === '/bastonfuego') { dropearItem(j.x, j.y, 'bastondefuegoleg'); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} invoco el Baston de Fuego Legendario` }); return; }
        if (msg === '/bastonrayo') { dropearItem(j.x, j.y, 'bastonderayoleg'); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} invoco el Baston de Rayo Legendario` }); return; }
        if (msg === '/bastonsangre') { dropearItem(j.x, j.y, 'bastondesangreleg'); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} invoco el Baston de Sangre Legendario` }); return; }
        if (msg === '/escudoespejo') { dropearItem(j.x + 50, j.y, 'escudo_espejo_1'); dropearItem(j.x - 50, j.y, 'escudo_espejo_2'); dropearItem(j.x, j.y + 50, 'escudo_espejo_3'); return; }
        if (msg === '/cofre') {
            cofres.forEach(cf => {
                const t = TIPOS_COFRE[cf.tipo];
                socket.emit('mensaje', `${t.nombre} en X: ${Math.floor(cf.x)}, Y: ${Math.floor(cf.y)} | ${cf.abierto ? 'ABIERTO' : 'DISPONIBLE'} | Llave: ${ITEMS_LLAVE[t.llave].nombre}`);
                socket.emit('cofreEstado', { tipo: cf.tipo, x: cf.x, y: cf.y, abierto: cf.abierto });
            });
            return;
        }
        if (msg === '/cofreMaldito' || msg === '/cofremaldito') {
            if (cofreMalditoEvento.activo || cofreMalditoEvento.enCurso) { socket.emit('mensaje', 'Ya hay un Cofre Maldito activo'); return; }
            cofreMalditoAparecer();
            if (cofreMalditoEvento.activo) socket.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Cofre Maldito invocado en X: ${cofreMalditoEvento.x}, Y: ${cofreMalditoEvento.y}` });
            return;
        }
        if (msg.startsWith('/dropearitem ')) { const parts = msg.split(' '); const itemId = parts[1]; const dx = parseFloat(parts[2]); const dy = parseFloat(parts[3]); dropearItem(dx, dy, itemId); return; }
        if (msg.startsWith('/dropearpocion ')) { const parts = msg.split(' '); const tipo = parts[1]; const dx = parseFloat(parts[2]); const dy = parseFloat(parts[3]); const cant = parseInt(parts[4]) || 1; io.emit('dropPocion', { x: dx, y: dy, tipo: tipo, cantidad: cant }); return; }
        if (msg === '/resetcofre') {
            cofres.forEach((cf, i) => {
                cf.abierto = false;
                cf.x = j.x + 100 + i * 70;
                cf.y = j.y;
                io.emit('cofreNuevo', { tipo: cf.tipo, x: cf.x, y: cf.y });
            });
            return;
        }
        if (msg === '/anillo') { dropearItem(j.x, j.y, 'anillo_cura_3'); return; }
        if (msg === '/collar') { ['fuego','agua','viento','rayo','luz','oscuridad'].forEach((el, i) => { dropearItem(j.x + (i - 2.5) * 45, j.y, 'collar_' + el + '_3'); }); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} invoco los 6 Collares Elementales +++` }); return; }
        if (msg.startsWith('/collar ')) { const parts = msg.split(' '); const el = (parts[1] || '').toLowerCase(); const t = parseInt(parts[2]) || 1; if (['fuego','agua','viento','rayo','luz','oscuridad'].includes(el) && t >= 1 && t <= 3) { dropearItem(j.x, j.y, 'collar_' + el + '_' + t); } else { socket.emit('mensaje', 'Uso: /collar <fuego|agua|viento|rayo|luz|oscuridad> [1-3]'); } return; }
        if (msg === '/ranking' || msg === '/top') { const ranking = obtenerTop10(); socket.emit('rankingTop10', { ranking: ranking }); return; }
        if (msg === '/poder' || msg === '/power') { const poder = calcularPoderJugador(socket.id); socket.emit('mensaje', `Tu poder de combate: ${poder}`); return; }
        if (msg.startsWith('/poder ')) { const nombre = msg.split(' ')[1]; for (let id in players) { if (players[id].name.toLowerCase() === nombre.toLowerCase()) { const poder = calcularPoderJugador(id); socket.emit('mensaje', `Poder de ${players[id].name}: ${poder}`); return; } } socket.emit('mensaje', 'Jugador no encontrado'); return; }
        if (msg.startsWith('/invitar ')) { const nombre = msg.split(' ').slice(1).join(' '); for (let id in players) { if (players[id].name.toLowerCase() === nombre.toLowerCase() && id !== socket.id) { invitacionesPendientes[id] = { de: socket.id, nombre: j.name, timestamp: Date.now() }; io.to(id).emit('chatMessage', { type: 'invitacion', name: j.name, msg: `${j.name} te invita a su team. Escribe /aceptar para unirte` }); socket.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Invitacion enviada a ${players[id].name}` }); return; } } socket.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'Jugador no encontrado' }); return; }
        if (msg === '/stats') { const j2 = players[socket.id]; if (j2) { if (isNaN(j2.stats?.puntosDisponibles)) { if (!j2.stats) j2.stats = {}; j2.stats.puntosDisponibles = 5; } if (isNaN(j2.stats?.puntosEspecialidad)) { if (!j2.stats) j2.stats = {}; j2.stats.puntosEspecialidad = 0; } socket.emit('mensaje', `ðŸ“Š Nivel: ${j2.level || 1} | Puntos: ${j2.stats?.puntosDisponibles || 0} | Especialidad: ${j2.stats?.puntosEspecialidad || 0}`); } return; }
        if (msg === '/aceptar') {
            const inv = invitacionesPendientes[socket.id];
            if (inv) {
                const lider = players[inv.de];
                if (lider) {
                    let teamId = playerTeam[inv.de];
                    if (!teamId || !teams[teamId]) { teamId = 'team_' + Date.now(); teams[teamId] = { lider: inv.de, miembros: [inv.de], nombre: `Team de ${lider.name}` }; playerTeam[inv.de] = teamId; }
                    if (!teams[teamId].miembros.includes(socket.id)) teams[teamId].miembros.push(socket.id);
                    playerTeam[socket.id] = teamId;
                    players[socket.id].team = teams[teamId].nombre;
                    players[inv.de].team = teams[teamId].nombre;
                    delete invitacionesPendientes[socket.id];
                    const team = teams[teamId];
                    if (team) {
                        team.miembros.forEach(m => { io.to(m).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${players[socket.id].name} se unio al team` }); });
                        io.to(socket.id).emit('infoTeamRecibida', { enTeam: true, lider: players[team.lider]?.name || '???', miembros: team.miembros.map(m => players[m]?.name || '???') });
                        io.to(inv.de).emit('infoTeamRecibida', { enTeam: true, lider: players[team.lider]?.name || '???', miembros: team.miembros.map(m => players[m]?.name || '???') });
                    }
                }
            } else { socket.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'No tenes invitaciones pendientes' }); }
            return;
        }
        // â•â•â• NUEVO: COMANDOS DE LIGA Y PILARES â•â•â•
        if (msg === '/liga') {
            const liga = getLigaDeJugador(socket.id);
            if (!liga) { socket.emit('mensaje', 'âŒ No estas en una liga'); return; }
            socket.emit('infoLiga', {
                enLiga: true,
                id: liga.id, nombre: liga.nombre, lider: liga.lider,
                liderNombre: players[liga.lider]?.name || '???',
                miembros: liga.miembros.map(id => ({ id: id, nombre: players[id]?.name || '???' })),
                puntos: liga.puntos,
                oro: liga.oro || 0,
                pilares: pilares.filter(p => p.duenoLigaId === liga.id).map(p => ({ id: p.id, color: p.color }))
            });
            return;
        }
        if (msg === '/pilares') {
            socket.emit('pilaresIniciales', pilares.map(p => ({
                id: p.id, color: p.color, x: p.x, y: p.y,
                hp: p.hp, maxHp: p.maxHp,
                nivelVida: p.nivelVida, nivelDefFisica: p.nivelDefFisica,
                nivelDefMagica: p.nivelDefMagica, nivelBuff: p.nivelBuff,
                duenoId: p.duenoId, duenoLigaId: p.duenoLigaId,
                dueno: p.duenoId, duenoLiga: p.duenoLigaId,
                duenoNombre: p.duenoNombre || (p.duenoId && players[p.duenoId] ? players[p.duenoId].name : null)
            })));
            return;
        }
        if (msg === '/rankingligas') { socket.emit('rankingLigas', { ranking: obtenerRankingLigas() }); return; }
        io.emit('chatMessage', { type: 'user', name: j.name, msg: msg });
    });

    socket.on('invitarJugador', (data) => {
        const j = players[socket.id];
        const objetivo = players[data.playerId];
        if (!j || !objetivo) { socket.emit('mensaje', 'Jugador no encontrado'); return; }
        if (!objetivo.isAlive) { socket.emit('mensaje', 'El jugador esta muerto'); return; }
        invitacionesPendientes[data.playerId] = { de: socket.id, nombre: j.name, timestamp: Date.now() };
        io.to(data.playerId).emit('invitacionRecibida', { de: socket.id, nombre: j.name });
        socket.emit('mensaje', `Invitacion enviada a ${objetivo.name}`);
    });

    socket.on('aceptarInvitacion', (data) => {
        const invitacion = invitacionesPendientes[socket.id];
        if (!invitacion) { socket.emit('mensaje', 'No tenes invitaciones pendientes'); return; }
        const lider = players[invitacion.de];
        if (!lider) { socket.emit('mensaje', 'El jugador que te invito ya no esta'); delete invitacionesPendientes[socket.id]; return; }
        let teamId = playerTeam[invitacion.de];
        if (!teamId || !teams[teamId]) { teamId = 'team_' + Date.now(); teams[teamId] = { lider: invitacion.de, miembros: [invitacion.de], nombre: `Equipo de ${lider.name}` }; playerTeam[invitacion.de] = teamId; }
        if (!teams[teamId].miembros.includes(socket.id)) teams[teamId].miembros.push(socket.id);
        playerTeam[socket.id] = teamId;
        players[socket.id].team = teams[teamId].nombre;
        players[invitacion.de].team = teams[teamId].nombre;
        delete invitacionesPendientes[socket.id];
        const team = teams[teamId];
        if (team) {
            team.miembros.forEach(m => { io.to(m).emit('mensaje', `${players[socket.id].name} se unio al equipo`); });
            io.to(socket.id).emit('infoTeamRecibida', { enTeam: true, lider: players[team.lider]?.name || '???', miembros: team.miembros.map(m => players[m]?.name || '???') });
            io.to(invitacion.de).emit('infoTeamRecibida', { enTeam: true, lider: players[team.lider]?.name || '???', miembros: team.miembros.map(m => players[m]?.name || '???') });
        }
    });

    socket.on('rechazarInvitacion', () => {
        delete invitacionesPendientes[socket.id];
    });

    socket.on('salirEquipo', () => {
        const tid = playerTeam[socket.id];
        if (!tid || !teams[tid]) { socket.emit('mensaje', 'No estas en equipo'); return; }
        const team = teams[tid];
        const idx = team.miembros.indexOf(socket.id);
        if (idx !== -1) team.miembros.splice(idx, 1);
        delete playerTeam[socket.id];
        players[socket.id].team = 'Sin Team';
        if (team.miembros.length === 0) delete teams[tid];
        else if (team.lider === socket.id) team.lider = team.miembros[0];
        socket.emit('mensaje', 'Saliste del equipo');
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${players[socket.id].name} salio del equipo` });
        socket.emit('infoTeamRecibida', { enTeam: false });
        if (team && team.miembros) {
            team.miembros.forEach(m => { if (players[m]) { io.to(m).emit('infoTeamRecibida', { enTeam: team.miembros.length > 0, lider: players[team.lider]?.name || '???', miembros: team.miembros.map(mi => players[mi]?.name || '???') }); } });
        }
    });

    socket.on('talarArbol', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const arbol = arboles.find(a => a.activo && getDistance(data.x, data.y, a.x, a.y) < 80);
        if (!arbol) return;
        if (getDistance(j.x, j.y, arbol.x, arbol.y) > 100) { socket.emit('mensaje', 'Muy lejos'); return; }
        arbol.activo = false;
        io.emit('arbolDesaparece', { id: arbol.id, x: arbol.x, y: arbol.y });
        setTimeout(() => { arbol.x = Math.random()*2800+100; arbol.y = Math.random()*2800+100; arbol.activo = true; io.emit('arbolRespawn', { id: arbol.id, x: arbol.x, y: arbol.y }); }, 15000);
    });

    socket.on('recogerRoca', (data) => {
        let j = players[socket.id];
        if (!j || !j.isAlive) return;
        let roca = rocas.find(r => r.activo && getDistance(data.x, data.y, r.x, r.y) < 50);
        if (!roca) return;
        if (getDistance(j.x, j.y, roca.x, roca.y) > 70) { socket.emit('mensaje', 'Muy lejos'); return; }
        roca.activo = false;
        io.emit('rocaDesaparece', { id: roca.id, x: roca.x, y: roca.y });
        socket.emit('rocaObtenida');
        io.emit('rocaRecogida', { id: roca.id, recolectadoPor: j.name });
        setTimeout(() => { const idx = rocas.findIndex(r => r.id === roca.id); if (idx !== -1) { rocas[idx].activo = true; rocas[idx].x = Math.random()*2800+100; rocas[idx].y = Math.random()*2800+100; io.emit('rocaRespawn', { id: rocas[idx].id, x: rocas[idx].x, y: rocas[idx].y }); } }, CONFIG.ROCAS.RESPAWN_TIME);
    });

    socket.on('picarMina', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const mina = minas.find(m => m.activo && getDistance(data.x, data.y, m.x, m.y) < 60);
        if (!mina) return;
        if (getDistance(j.x, j.y, mina.x, mina.y) > 80) { socket.emit('mensaje', 'Muy lejos'); return; }
        mina.activo = false;
        io.emit('minaDesaparece', { id: mina.id, x: mina.x, y: mina.y });
        socket.emit('minaPicada');
        setTimeout(() => { const idx = minas.findIndex(m => m.id === mina.id); if (idx !== -1) { minas[idx].activo = true; minas[idx].x = Math.random()*2800+100; minas[idx].y = Math.random()*2800+100; io.emit('minaRespawn', { id: minas[idx].id, x: minas[idx].x, y: minas[idx].y }); } }, CONFIG.MINAS.RESPAWN_TIME);
    });

    socket.on('abrirCofre', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const cf = cofres.find(c => !c.abierto && getDistance(data.x, data.y, c.x, c.y) < 50);
        if (!cf) return;
        const tipoCfg = TIPOS_COFRE[cf.tipo];
        const llave = ITEMS_LLAVE[tipoCfg.llave];
        if (contarLlavesJugador(socket.id, llave.id) <= 0) {
            socket.emit('mensaje', `🔑 Necesitás una ${llave.nombre} para abrir el ${tipoCfg.nombre}`);
            socket.emit('cofreSinLlave', { tipo: cf.tipo });
            return;
        }
        consumirLlaveJugador(socket.id, llave.id);
        socket.emit('llaveConsumida', { llaveId: llave.id, tipoCofre: cf.tipo });
        cf.abierto = true;
        const loot = generarLootCofre(cf.tipo);
        io.emit('cofreAbierto', { tipo: cf.tipo, x: cf.x, y: cf.y });
        socket.emit('cofreLoot', { tipo: cf.tipo, loot: loot });
        // ═══ NUEVO: MISIONES DE LIGA (materiales del cofre) ═══
        const ligaCofre = getLigaDeJugador(socket.id);
        if (ligaCofre) {
            loot.forEach(item => {
                if (item.tipo === 'material' && item.nombre) {
                    aportarProgresoMision(ligaCofre, 'recolectar_' + item.nombre, item.cantidad);
                }
            });
        }
        setTimeout(() => { if (cf.abierto) { cf.abierto = false; cf.x = Math.random() * 2800 + 100; cf.y = Math.random() * 2800 + 100; io.emit('cofreNuevo', { tipo: cf.tipo, x: cf.x, y: cf.y }); } }, 180000);
    });

    socket.on('clickCofreMaldito', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const ev = cofreMalditoEvento;
        if (!ev.activo || ev.enCurso) { socket.emit('mensaje', 'El Cofre Maldito ya no esta disponible'); return; }
        if (getDistance(j.x, j.y, ev.x, ev.y) > 120) { socket.emit('mensaje', 'Muy lejos'); return; }
        socket.emit('cofreMalditoPopup', { x: ev.x, y: ev.y });
    });

    socket.on('aceptarCofreMaldito', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const ev = cofreMalditoEvento;
        if (!ev.activo || ev.enCurso) { socket.emit('mensaje', 'El evento ya inicio o no esta disponible'); return; }
        if (getDistance(j.x, j.y, ev.x, ev.y) > 120) { socket.emit('mensaje', 'Muy lejos'); return; }
        cofreMalditoIniciar(j);
    });

    socket.on('solicitarDropItem', (data) => { dropearItem(data.x, data.y, data.id); });
    socket.on('solicitarDropPocion', (data) => { io.emit('dropPocion', { x: data.x, y: data.y, tipo: data.tipo, cantidad: data.cantidad }); });
    // â•â•â• NUEVO: MISIONES DE LIGA - Acciones del mercado (fundir/forjar) â•â•â•
    socket.on('accionMisionMercado', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const liga = getLigaDeJugador(socket.id);
        if (!liga) return;
        if (data && data.tipo) aportarProgresoMision(liga, data.tipo, data.cantidad || 1);
    });

    socket.on('equiparHachaLegendaria', () => {
        const j = players[socket.id];
        if (j) { j.contraGolpeContador = 0; j.contraGolpeDanioAcumulado = 0; j.contraGolpeCargado = false; j.contraGolpeBonus = 0; io.emit('contraGolpeUsado', { playerId: socket.id }); }
    });

    socket.on('desequiparHachaLegendaria', () => {
        const j = players[socket.id];
        if (j) { j.contraGolpeCargado = false; j.contraGolpeBonus = 0; io.emit('contraGolpeUsado', { playerId: socket.id }); }
    });

    // â„ï¸ Congelar enemigos en el radio de Absoluto (fase 1)
    socket.on('absolutoCongelar', (data) => {
        if (!data || !data.targetX || !data.targetY) return;
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const radio = data.radio || 80;
        const ahora = Date.now();

        // Congelar esqueletos
        esqueletos.forEach(e => {
            if (!e.isAlive || e.isAlly) return;
            const dist = getDistance(data.targetX, data.targetY, e.x, e.y);
            if (dist <= radio) {
                estadosCongelados[e.id] = { fin: ahora + 7000, atacanteId: socket.id, skillId: 'absoluto' };
                e.congelado = true;
                io.emit('esqueletoMoved', { id: e.id, x: e.x, y: e.y, dir: e.dir, isMoving: false, congelado: true });
            }
        });

        // Congelar invocadores
        invocadores.forEach(inv => {
            if (!inv.isAlive) return;
            const dist = getDistance(data.targetX, data.targetY, inv.x, inv.y);
            if (dist <= radio) {
                estadosCongelados[inv.id] = { fin: ahora + 7000, atacanteId: socket.id, skillId: 'absoluto' };
                inv.congelado = true;
                io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle', congelado: true });
            }
        });

        // Congelar Demonlord
        if (demonlord.isAlive) {
            const dist = getDistance(data.targetX, data.targetY, demonlord.x, demonlord.y);
            if (dist <= radio + 20) {
                estadosCongelados['demonlord'] = { fin: ahora + 7000, atacanteId: socket.id, skillId: 'absoluto' };
                demonlord.congelado = true;
                io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false, congelado: true });
            }
        }
    });

    // â•â•â• DESCONEXIÃ“N â•â•â•// â•â•â• DESCONEXIÃ“N â•â•â•
socket.on('disconnect', () => {
    try { (() => { const persistirInventariosPorNombre = {}; for (let _sid in inventariosJugadores) { const _inv = inventariosJugadores[_sid]; if (_inv && _inv._nombreJugador) persistirInventariosPorNombre[_inv._nombreJugador] = _inv; } fs.writeFileSync(INVENTARIOS_FILE, JSON.stringify(persistirInventariosPorNombre, null, 2)); })(); } catch(e) {}
    try { fs.writeFileSync(PILARES_FILE, JSON.stringify(pilares, null, 2)); } catch(e) {}
    try { fs.writeFileSync(LIGAS_FILE, JSON.stringify(ligas, null, 2)); } catch(e) {}

    // â•â•â• NUEVO: guardar cristanite y academia del jugador que se desconecta â•â•â•
const jugadorDesconectado = players[socket.id];
if (jugadorDesconectado && inventariosJugadores[socket.id]) {
    inventariosJugadores[socket.id]._nombreJugador = jugadorDesconectado.name;
}
if (jugadorDesconectado && jugadorDesconectado.name) {
academiaPersistencia[jugadorDesconectado.name] = {
    cristanite: jugadorDesconectado.cristanite || 0,
    academia: jugadorDesconectado.academia || { oro: 0, hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0 },
    level: jugadorDesconectado.level || 1,
    exp: jugadorDesconectado.exp || 0,
    stats: jugadorDesconectado.stats || {},
    magiaElegida: jugadorDesconectado.magiaElegida || null
};
    try { fs.writeFileSync(ACADEMIA_FILE, JSON.stringify(academiaPersistencia, null, 2)); } catch(e) {}
}

    const tid = playerTeam[socket.id];
    // ...
        if (tid && teams[tid]) {
            const team = teams[tid];
            const idx = team.miembros.indexOf(socket.id);
            if (idx !== -1) team.miembros.splice(idx, 1);
            if (team.miembros.length === 0) delete teams[tid];
            else if (team.lider === socket.id) team.lider = team.miembros[0];
        }
        delete playerTeam[socket.id];
        delete players[socket.id];
        delete skillCooldowns[socket.id];
        delete jugadoresEnMapa[socket.id];
        delete sacrificioActivoServer[socket.id];
        delete esqueletosEnAuraSacrificio[socket.id];
        // ðŸ”¥ FIX: Reemitir ranking a todos cuando alguien se desconecta
        Object.keys(players).forEach(id => {
            io.to(id).emit('rankingTop10', { ranking: obtenerTop10() });
        });
 io.emit('playerDisconnected', socket.id);
    });      // â† cierra socket.on('disconnect')

    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    // ðŸ—‘ï¸ BORRAR PERSISTENCIA POR NOMBRE (para "Nuevo Juego")
    // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
    socket.on('borrarPersistenciaNombre', (data, callback) => { console.log('ðŸ“¥ [SERVER borrarPersistenciaNombre] nombre =', data?.nombre);
        if (!data || !data.nombre) return;
        const nombre = String(data.nombre).trim();
        if (nombre.length < 2) return;
        console.log(`ðŸ—‘ï¸ [BORRAR PERSISTENCIA] Solicitado para: "${nombre}"`);

        const nombreLower = nombre.toLowerCase();
        let hubo = false;

        for (let key in academiaPersistencia) {
            if (key.toLowerCase() === nombreLower) {
                delete academiaPersistencia[key];
                console.log(`   âœ… academiaPersistencia["${key}"] borrada`);
                hubo = true;
            }
        }

        for (let sid in inventariosJugadores) {
            const inv = inventariosJugadores[sid];
            if (inv && inv._nombreJugador && inv._nombreJugador.toLowerCase() === nombreLower) {
                delete inventariosJugadores[sid];
                console.log(`   âœ… inventario de "${nombre}" borrado`);
                hubo = true;
            }
        }

        for (let lid in ligas) {
            const liga = ligas[lid];
            if (!liga || !Array.isArray(liga.miembrosNombres)) continue;
            const idx = liga.miembrosNombres.findIndex(n => n && n.toLowerCase() === nombreLower);
            if (idx !== -1) {
                const eraLider = liga.liderNombre && liga.liderNombre.toLowerCase() === nombreLower;
                if (eraLider) {
                    delete ligas[lid];
                    console.log(`   âœ… liga "${liga.nombre}" disuelta (era lider "${nombre}")`);
                } else {
                    liga.miembros.splice(idx, 1);
                    liga.miembrosNombres.splice(idx, 1);
                    console.log(`   âœ… "${nombre}" removido de liga "${liga.nombre}"`);
                }
                hubo = true;
            }
        }

        pilares.forEach(p => {
            if (p.duenoNombre && p.duenoNombre.toLowerCase() === nombreLower) {
                p.duenoId = null;
                p.duenoNombre = null;
                p.duenoLigaId = null;
                p.hp = p.maxHp;
                p.ventanaRecuperacion = null;
                p.duenoOriginalId = null;
                p.duenoOriginalNombre = null;
                console.log(`   âœ… pilar ${p.color} liberado (era de "${nombre}")`);
                hubo = true;
            } else if (p.duenoOriginalNombre && p.duenoOriginalNombre.toLowerCase() === nombreLower) {
                p.duenoOriginalId = null;
                p.duenoOriginalNombre = null;
            }
        });

        try {
            fs.writeFileSync(ACADEMIA_FILE, JSON.stringify(academiaPersistencia, null, 2));
            (() => { const persistirInventariosPorNombre = {}; for (let _sid in inventariosJugadores) { const _inv = inventariosJugadores[_sid]; if (_inv && _inv._nombreJugador) persistirInventariosPorNombre[_inv._nombreJugador] = _inv; } fs.writeFileSync(INVENTARIOS_FILE, JSON.stringify(persistirInventariosPorNombre, null, 2)); })();
            fs.writeFileSync(LIGAS_FILE, JSON.stringify(ligas, null, 2));
            fs.writeFileSync(PILARES_FILE, JSON.stringify(pilares, null, 2));
            console.log(`   ðŸ’¾ Persistencia guardada a disco`);
        } catch(e) {
            console.log(`   âš ï¸ Error al guardar: ${e.message}`);
        }

        // ðŸ”¥ FIX FINAL: reemitir pilares a TODOS los clientes
        const pilaresSnapshotPostBorrado = pilares.map(p => ({
            id: p.id, color: p.color, x: p.x, y: p.y,
            hp: p.hp, maxHp: p.maxHp,
            nivelVida: p.nivelVida, nivelDefFisica: p.nivelDefFisica,
            nivelDefMagica: p.nivelDefMagica, nivelBuff: p.nivelBuff,
            duenoId: p.duenoId, duenoLigaId: p.duenoLigaId,
            dueno: p.duenoId, duenoLiga: p.duenoLigaId,
            duenoNombre: p.duenoNombre || (p.duenoId && players[p.duenoId] ? players[p.duenoId].name : null)
        }));
        if (!hubo) console.log(`   â„¹ï¸ No habia persistencia para "${nombre}" (nombre nuevo, todo OK)`);
        socket.emit('persistenciaBorrada', { nombre });

        const pilaresSnapshotFinal = pilares.map(p => ({
            id: p.id, color: p.color, x: p.x, y: p.y,
            hp: p.hp, maxHp: p.maxHp,
            nivelVida: p.nivelVida, nivelDefFisica: p.nivelDefFisica,
            nivelDefMagica: p.nivelDefMagica, nivelBuff: p.nivelBuff,
            duenoId: p.duenoId, duenoLigaId: p.duenoLigaId,
            dueno: p.duenoId, duenoLiga: p.duenoLigaId,
            duenoNombre: p.duenoNombre || (p.duenoId && players[p.duenoId] ? players[p.duenoId].name : null)
        }));
        io.emit('pilaresIniciales', pilaresSnapshotFinal);
        console.log('ðŸ”„ [PILARES] Reemitidos a todos los clientes despues del borrado');
        if (typeof callback === 'function') callback({ ok: true, nombre });

    });

});          
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• INTERVALOS GLOBALES DE LIGAS Y PILARES â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// Expiracion de invitaciones de team
setInterval(() => {
    const ahora = Date.now();
    for (let id in invitacionesPendientes) {
        if (ahora - invitacionesPendientes[id].timestamp > 30000) {
            io.to(id).emit('mensaje', 'La invitacion expiro');
            delete invitacionesPendientes[id];
        }
    }
    // Expiracion de invitaciones de liga
    for (let id in invitacionesLiga) {
        if (ahora - invitacionesLiga[id].timestamp > 120000) {
            io.to(id).emit('mensaje', 'La invitacion a la liga expiro');
            delete invitacionesLiga[id];
        }
    }
}, 30000);

// Ranking en consola
setInterval(() => {
    const ranking = obtenerTop10();
    console.log('TOP 10 JUGADORES:');
    ranking.forEach((j, i) => { console.log(`  ${i+1}. ${j.nombre} (${j.clase}) - Nivel ${j.nivel} - Poder: ${j.poder}`); });
}, 60000);
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// âœ… HEARTBEAT: reenviar posicion de todos los jugadores cada 2s
//    Garantiza que un cliente que se perdio un paquete se resincronice
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    Object.keys(players).forEach(id => {
        const p = players[id];
        if (!p || !p.isAlive) return;
        io.emit('playerHeartbeat', {
            id: id,
            x: p.x,
            y: p.y,
            dir: p.dir || 'Abajo',
            isMoving: p.isMoving || false,
            hp: p.hp,
            maxHp: p.maxHp,
            mana: p.mana,
            maxMana: p.maxMana
        });
    });
}, 2000);
process.on('SIGINT', () => {
    try { guardarRecompensas(); } catch(e) {}
    console.log('ðŸ’¾ Guardando antes de salir...');
    try {
        (() => { const persistirInventariosPorNombre = {}; for (let _sid in inventariosJugadores) { const _inv = inventariosJugadores[_sid]; if (_inv && _inv._nombreJugador) persistirInventariosPorNombre[_inv._nombreJugador] = _inv; } fs.writeFileSync(INVENTARIOS_FILE, JSON.stringify(persistirInventariosPorNombre, null, 2)); })();
        fs.writeFileSync(PILARES_FILE, JSON.stringify(pilares, null, 2));
        fs.writeFileSync(LIGAS_FILE, JSON.stringify(ligas, null, 2));
        console.log('âœ… Guardado exitoso. Saliendo...');
    } catch(e) {
        console.log('âš ï¸ Error al guardar:', e.message);
    }
    process.exit(0);
});
// â•â•â• DEBUG + REFRESH AUTOMÃTICO DEL RANKING â•â•â•
setInterval(() => {
    console.log('--- RANKING DEBUG ---');
    const ids = Object.keys(players);
    if (ids.length === 0) {
        console.log('  (no hay jugadores conectados)');
    } else {
        ids.forEach(id => {
            const j = players[id];
            if (j) {
                const poder = calcularPoderJugador(id);
                console.log(`  ${j.name}: Nv${j.level || 1} | Poder ${poder} | HP ${j.hp || 0}/${j.maxHp || 0}`);
            }
        });
    }
    console.log('---------------------');
    
    // ðŸ”„ Forzar refresh del ranking a TODOS los clientes
    ids.forEach(id => {
        io.to(id).emit('rankingTop10', { ranking: obtenerTop10() });
    });
}, 15000);
// ðŸ”„ Reasignar mision a ligas huerfanas despues de cargar todo
setTimeout(() => {
    Object.values(ligas).forEach(liga => {
        if (!liga.misionActual || liga.misionActual.progreso >= liga.misionActual.objetivo) {
            asignarMision(liga);
            console.log(`ðŸŽ¯ Mision reasignada a liga "${liga.nombre}"`);
        }
    });
}, 1000);

// â•â•â• FIX: migrar oro viejo â†’ boveda para ligas existentes â•â•â•
Object.values(ligas).forEach(liga => {
    if ((!liga.boveda || liga.boveda === 0) && liga.oro && liga.oro > 0) {
        liga.boveda = liga.oro;
        console.log(`ðŸ”§ Liga "${liga.nombre}": migrado ${liga.oro} oro a boveda`);
    }
    if (!liga.boveda) liga.boveda = 0;
    if (!liga.oro) liga.oro = liga.boveda;
});

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â• SISTEMA DE SOLICITUDES DE LIGA (estilo Wartune) â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function solicitarUnirseLiga(socketId, nombreLiga) {
    const j = players[socketId];
    if (!j) return;
    if (getLigaDeJugador(socketId)) {
        io.to(socketId).emit('mensaje', 'âŒ Ya estas en una liga');
        return;
    }
    if (penalizacionesLiga[socketId] && Date.now() < penalizacionesLiga[socketId]) {
        const restante = Math.ceil((penalizacionesLiga[socketId] - Date.now()) / 3600000);
        io.to(socketId).emit('mensaje', `âŒ Estas penalizado por ${restante}h mas`);
        return;
    }
    let ligaEncontrada = null;
    for (let ligaId in ligas) {
        if (ligas[ligaId].nombre.toLowerCase() === nombreLiga.toLowerCase()) {
            ligaEncontrada = ligas[ligaId];
            break;
        }
    }
    if (!ligaEncontrada) {
        io.to(socketId).emit('mensaje', 'âŒ No existe una liga con ese nombre');
        return;
    }
    _procesarSolicitud(socketId, ligaEncontrada, j);
}

function solicitarUnirseLigaPorId(socketId, ligaId) {
    const j = players[socketId];
    if (!j) return;
    if (getLigaDeJugador(socketId)) {
        io.to(socketId).emit('mensaje', 'âŒ Ya estas en una liga');
        return;
    }
    if (penalizacionesLiga[socketId] && Date.now() < penalizacionesLiga[socketId]) {
        const restante = Math.ceil((penalizacionesLiga[socketId] - Date.now()) / 3600000);
        io.to(socketId).emit('mensaje', `âŒ Estas penalizado por ${restante}h mas`);
        return;
    }
    const liga = ligas[ligaId];
    if (!liga) {
        io.to(socketId).emit('mensaje', 'âŒ Esa liga ya no existe');
        return;
    }
    _procesarSolicitud(socketId, liga, j);
}

function _procesarSolicitud(socketId, liga, jugador) {
    if (liga.miembros.length >= CONFIG.LIGAS.MAX_MIEMBROS) {
        io.to(socketId).emit('mensaje', 'âŒ La liga esta llena');
        return;
    }
    if (liga.miembros.includes(socketId)) {
        io.to(socketId).emit('mensaje', 'âŒ Ya estas en esa liga');
        return;
    }
    if (!solicitudesLiga[liga.id]) solicitudesLiga[liga.id] = [];
    const yaExiste = solicitudesLiga[liga.id].find(s => s.socketId === socketId);
    if (yaExiste) {
        io.to(socketId).emit('mensaje', 'â³ Ya enviaste una solicitud a esa liga');
        return;
    }
    solicitudesLiga[liga.id].push({
        socketId: socketId,
        nombre: jugador.name,
        nivel: jugador.level || 1,
        timestamp: Date.now()
    });
    io.to(socketId).emit('mensaje', `ðŸ“¨ Solicitud enviada a la liga "${liga.nombre}". Espera a que el lider o sublider la acepte.`);
    const destinatarios = [liga.lider, ...(liga.sublideres || [])];
    destinatarios.forEach(destId => {
        io.to(destId).emit('nuevaSolicitudLiga', {
            ligaId: liga.id,
            ligaNombre: liga.nombre,
            solicitante: { socketId, nombre: jugador.name, nivel: jugador.level || 1 }
        });
        io.to(destId).emit('mensaje', `ðŸ“¨ ${jugador.name} quiere unirse a tu liga "${liga.nombre}"`);
    });
}

function aceptarSolicitudLiga(socketId, solicitanteId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) { io.to(socketId).emit('mensaje', 'âŒ No estas en una liga'); return; }
    if (!esLiderOSublider(socketId)) {
        io.to(socketId).emit('mensaje', 'âŒ Solo el lider o sublideres pueden aceptar');
        return;
    }
    if (!solicitudesLiga[liga.id]) solicitudesLiga[liga.id] = [];
    const idx = solicitudesLiga[liga.id].findIndex(s => s.socketId === solicitanteId);
    if (idx === -1) { io.to(socketId).emit('mensaje', 'âŒ Esa solicitud ya no existe'); return; }
    const sol = solicitudesLiga[liga.id][idx];
    const jugador = players[solicitanteId];
    if (!jugador || !jugador.isAlive) {
        solicitudesLiga[liga.id].splice(idx, 1);
        io.to(socketId).emit('mensaje', 'âŒ El jugador ya no esta conectado');
        return;
    }
    if (getLigaDeJugador(solicitanteId)) {
        solicitudesLiga[liga.id].splice(idx, 1);
        io.to(socketId).emit('mensaje', 'âŒ El jugador ya esta en otra liga');
        return;
    }
    if (liga.miembros.length >= CONFIG.LIGAS.MAX_MIEMBROS) {
        io.to(socketId).emit('mensaje', 'âŒ Liga llena');
        return;
    }
    liga.miembros.push(solicitanteId);
    if (!liga.miembrosNombres) liga.miembrosNombres = [];
    liga.miembrosNombres.push(jugador.name);
    solicitudesLiga[liga.id].splice(idx, 1);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `ðŸ… ${jugador.name} se unio a la liga "${liga.nombre}"` });
    io.to(solicitanteId).emit('mensaje', `âœ… !Fuiste aceptado en la liga "${liga.nombre}"!`);
    io.to(socketId).emit('mensaje', `âœ… Aceptaste a ${jugador.name}`);
    liga.miembros.forEach(m => {
        io.to(m).emit('ligaActualizada', {
            liga: {
                id: liga.id,
                nombre: liga.nombre,
                lider: liga.lider,
                miembros: liga.miembros.map(id => players[id]?.name || '???'),
                puntos: liga.puntos
            }
        });
    });
    _emitirSolicitudesActualizadas(liga);
}

function rechazarSolicitudLiga(socketId, solicitanteId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) return;
    if (!esLiderOSublider(socketId)) return;
    if (!solicitudesLiga[liga.id]) return;
    const idx = solicitudesLiga[liga.id].findIndex(s => s.socketId === solicitanteId);
    if (idx === -1) return;
    const sol = solicitudesLiga[liga.id][idx];
    solicitudesLiga[liga.id].splice(idx, 1);
    io.to(socketId).emit('mensaje', `âŒ Rechazaste a ${sol.nombre}`);
    io.to(solicitanteId).emit('mensaje', `âŒ Tu solicitud a la liga "${liga.nombre}" fue rechazada`);
    _emitirSolicitudesActualizadas(liga);
}

function _emitirSolicitudesActualizadas(liga) {
    const destinatarios = [liga.lider, ...(liga.sublideres || [])];
    destinatarios.forEach(destId => {
        io.to(destId).emit('solicitudesLigaActualizadas', {
            ligaId: liga.id,
            solicitudes: solicitudesLiga[liga.id] || []
        });
    });
}

function nombrarSublider(socketId, nombreJugador) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) return;
    if (liga.lider !== socketId) {
        io.to(socketId).emit('mensaje', 'âŒ Solo el lider puede nombrar sublideres');
        return;
    }
    if (!liga.sublideres) liga.sublideres = [];
    if (liga.sublideres.length >= 3) {
        io.to(socketId).emit('mensaje', 'âŒ Ya tenes 3 sublideres (maximo)');
        return;
    }
    let targetId = null;
    for (let id in players) {
        if (players[id].name.toLowerCase() === nombreJugador.toLowerCase()) {
            targetId = id;
            break;
        }
    }
    if (!targetId) { io.to(socketId).emit('mensaje', 'âŒ Jugador no encontrado'); return; }
    if (!liga.miembros.includes(targetId)) {
        io.to(socketId).emit('mensaje', 'âŒ Ese jugador no esta en tu liga');
        return;
    }
    if (liga.sublideres.includes(targetId)) {
        io.to(socketId).emit('mensaje', 'âŒ Ya es sublider');
        return;
    }
    liga.sublideres.push(targetId);
    io.to(socketId).emit('mensaje', `âœ… ${players[targetId].name} es ahora sublider`);
    io.to(targetId).emit('mensaje', `â­ !El lider te nombro sublider de "${liga.nombre}"!`);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `â­ ${players[targetId].name} es ahora sublider de "${liga.nombre}"` });
    io.to(socketId).emit('sublideresActualizados', { sublideres: liga.sublideres.map(id => ({ socketId: id, nombre: players[id]?.name || '???' })) });
}

function quitarSublider(socketId, targetSocketId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) return;
    if (liga.lider !== socketId) {
        io.to(socketId).emit('mensaje', 'âŒ Solo el lider puede quitar sublideres');
        return;
    }
    if (!liga.sublideres) return;
    const idx = liga.sublideres.indexOf(targetSocketId);
    if (idx === -1) return;
    liga.sublideres.splice(idx, 1);
    io.to(socketId).emit('mensaje', `âœ… Sublider removido`);
    io.to(targetSocketId).emit('mensaje', `âŒ Ya no sos sublider de "${liga.nombre}"`);
    io.to(socketId).emit('sublideresActualizados', { sublideres: liga.sublideres.map(id => ({ socketId: id, nombre: players[id]?.name || '???' })) });
}
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// ðŸ”¥ NUEVOS LISTENERS GLOBALES (agregados por fix de respawn)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// ðŸ”¥ RED DE SEGURIDAD: revivir jugadores muertos automaticamente
//    Cada 5s revisa si algun jugador lleva mas de RESPAWN_TIME muerto
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
setInterval(() => {
    const ahora = Date.now();
    for (let id in players) {
        const j = players[id];
        if (!j || j.isAlive) continue;
        // Marcar timestamp si no existe
        if (!j.muerteTimestamp) {
            j.muerteTimestamp = ahora;
            continue;
        }
        // Si lleva mas de RESPAWN_TIME + 2s muerto, revivirlo
        if (ahora - j.muerteTimestamp > CONFIG.PLAYER.RESPAWN_TIME + 2000) {
            console.log(`ðŸ”„ [RESPAWN SEGURIDAD] Reviviendo a ${j.name} (llevaba ${Math.floor((ahora - j.muerteTimestamp)/1000)}s muerto)`);
            j._respawnTimerActivo = false;
            j.muerteTimestamp = null;
            revivirJugador(id);
        }
    }
}, 5000);

guardiasNPC.init(io, {
  players: players,
  esqueletos: esqueletos,
  invocadores: invocadores,
  demonlord: demonlord,
  SAFE_ZONE: SAFE_ZONE,
  MUROS_CIUDAD: MUROS_CIUDAD,
  estaEnZonaSegura: estaEnZonaSegura,
  daniarEsqueleto: daniarEsqueleto,
  daniarInvocador: daniarInvocador
});
setInterval(() => guardiasNPC.update(100), 100);
const PORT = process.env.PORT || 10000;
http.listen(PORT, '0.0.0.0', () => console.log(`DEVILAND - Puerto ${PORT}`));


