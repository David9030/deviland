// ═══════════════════════════════════════════════════════════════
// ═══ PARTE 1/3 — SERVIDOR: CONFIG, ESTRUCTURAS, FUNCIONES BASE ═══
// ═══════════════════════════════════════════════════════════════

const express = require('express');
const compression = require('compression');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

// Set para no golpear 2 veces al mismo jugador en un solo Hell

const fs = require('fs');
const guardiasNPC = require('./guardias_npc');
const dragonNPC = require('./dragon_npc');

// Dragón volando: por debajo de esta altura el melee enemigo aún conecta; por encima solo le pegan proyectiles
const ALTURA_DRAGON_SIN_MELEE = 0.35;
const dragonEnElAire = (id) => (dragonNPC.alturaVueloDragon ? dragonNPC.alturaVueloDragon(id) : 0) > ALTURA_DRAGON_SIN_MELEE;

// ═══ MUROS DE LA CIUDAD ═══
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

// ═══ VASIJAS DE LA CIUDAD ═══
// Obstáculos sólidos: jugadores, NPCs y enemigos deben rodearlas.
// Coordenadas IDÉNTICAS al cliente (index.html → VASIJAS_CIUDAD_CLIENTE).
const VASIJAS_CIUDAD = [
    { x: 640,  y: 792  }, { x: 800,  y: 793  }, { x: 822,  y: 795  },
    { x: 1005, y: 792  }, { x: 1024, y: 794  },
    { x: 198,  y: 1050 }, { x: 200,  y: 1072 }, { x: 201,  y: 1250 },
    { x: 197,  y: 1500 }, { x: 199,  y: 1522 },
    { x: 1172, y: 950  }, { x: 1174, y: 972  }, { x: 1171, y: 1180 },
    { x: 1173, y: 1560 }, { x: 1175, y: 1582 },
    { x: 350,  y: 1766 }, { x: 418,  y: 1764 }, { x: 438,  y: 1767 },
    { x: 456,  y: 1763 }, { x: 975,  y: 1766 }, { x: 994,  y: 1764 }
];
// ═══ BAÚL ESTÁTICO DE LA CIUDAD ═══
// Coordenadas IDÉNTICAS al cliente (index.html → BAUL_CIUDAD).
const BAUL_CIUDAD = { x: 213, y: 1360, radio: 28 };
function colisionaConBaul(x, y, radio = 0) {
    return Math.hypot(BAUL_CIUDAD.x - x, BAUL_CIUDAD.y - y) <= (BAUL_CIUDAD.radio + radio);
}

const VASIJAS_CIUDAD_RADIO = 22;
function colisionaConVasija(x, y) {
    for (let i = 0; i < VASIJAS_CIUDAD.length; i++) {
        const v = VASIJAS_CIUDAD[i];
        if (Math.hypot(v.x - x, v.y - y) <= VASIJAS_CIUDAD_RADIO) return true;
    }
    return false;
}

function distanciaPuntoSegmento(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const len2 = dx*dx + dy*dy;
    if (len2 === 0) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t*dx), py - (ay + t*dy));
}

function colisionaConMuro(x, y, radio = 0) {
    if (colisionaConBaul(x, y, radio)) return true;
    if (colisionaConVasija(x, y)) return true;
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



// ═══════════════════════════════════════════════════════════════
// ═══ ACADEMIA DE LA LIGA — CONSTANTES ═══
// ═══════════════════════════════════════════════════════════════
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
    DEMONLORD: { MAX_HP: 50000, RESPAWN_TIME: 50000, SPEED: 5, SPEED_RUN: 13, ATTACK_COOLDOWN: 2000, ATTACK_DAMAGE: 840, SPELL_DAMAGE: 1040, VISION_RANGE: 450, EXP: 1000, RISA_MS: 3344 }, // ×2 stats: prueba de boss mundial
    SKELETON: { MAX_HP: 200, RESPAWN_TIME: 5000, SPEED: 6, ATTACK_COOLDOWN: 1000, ATTACK_DAMAGE: 30, VISION_RANGE: 400, EXP: 50, DEFENSE: 0, ALLY_CHASE_RANGE: 500, ALLY_LEASH_RANGE: 650, ALLY_RETURN_DISTANCE: 100, ALLY_RETURN_SPEED_MULTIPLIER: 3 },
    NECROMANCER: { FURIA_DURATION: 2000, FURIA_MULTIPLIER: 2 },
    ELEMENTAL: { MAX_HP: 3900, RESPAWN_TIME: 14000, SPEED: 8, ATTACK_COOLDOWN: 1100, ATTACK_DAMAGE: 210, VISION_RANGE: 650, EXP: 260, CANTIDAD: 14, STAKE_COOLDOWN: 4200, STAKE_MIN_RANGE: 130, STAKE_DAMAGE: 180, STAKE_TRAVEL_MS: 520, STAKE_HIT_RADIUS: 28, ORO_MIN: 40, ORO_MAX: 95 },
    PLAYER: { MAX_HP: 500, RESPAWN_TIME: 10000, BASE_STATS: {
        barbaro: { fuerza: 18, defensaFisica: 10, defensaMagica: 0, agilidad: 7, vitalidad: 12, attackSpeed: 0.7, baseDamage: 60, mana: 50, velocidad: 100 },
        caballero: { fuerza: 12, defensaFisica: 15, defensaMagica: 0, agilidad: 6, vitalidad: 14, attackSpeed: 0.9, baseDamage: 45, mana: 60, velocidad: 90 },
        warrior: { fuerza: 10, defensaFisica: 10, defensaMagica: 0, agilidad: 8, vitalidad: 10, attackSpeed: 1.0, baseDamage: 50, mana: 60, velocidad: 110 },
        cazador: { fuerza: 10, defensaFisica: 0, defensaMagica: 0, agilidad: 8, vitalidad: 10, attackSpeed: 1.0, baseDamage: 50, mana: 60, velocidad: 110 },
        mago: { fuerza: 5, defensaFisica: 0, defensaMagica: 40, agilidad: 7, vitalidad: 8, attackSpeed: 0.7, baseDamage: 35, mana: 150, velocidad: 100 },
        necromancer: { fuerza: 5, defensaFisica: 0, defensaMagica: 40, agilidad: 7, vitalidad: 10, attackSpeed: 0.7, baseDamage: 35, mana: 150, velocidad: 100 },
        clerigo: { fuerza: 8, defensaFisica: 0, defensaMagica: 30, agilidad: 6, vitalidad: 12, attackSpeed: 0.8, baseDamage: 40, mana: 120, velocidad: 95 },
        ilusionista: { fuerza: 5, defensaFisica: 4, defensaMagica: 32, agilidad: 10, vitalidad: 9, attackSpeed: 0.9, baseDamage: 22, mana: 160, velocidad: 112 }
    }},
    ELEMENTAL_ALIADO: { ESCALA: 0.15, RESPAWN: 45000, RANGO: 650, ALCANCE: 360, CUERPO_A_CUERPO: 65, VELOCIDAD: 110, COOLDOWN: 1300 },
    // Lobo mascota del Cazador (sincronizado por servidor)
    // Escala con el "daño de mascotas" y "defensa de mascotas" de la especialidad Artemisa.
    LOBO_ALIADO: { ESCALA_HP: 0.55, ESCALA_DANO: 0.45, ESCALA_DEF: 0.6, ESCALA_VEL: 1.15, RANGO_DETECCION: 330, RANGO_ATAQUE: 46, CUERPO_A_CUERPO: 42, COOLDOWN: 850, VELOCIDAD_MIN: 90, COOLDOWN_AULLIDO: 120000, DURACION_AYUDANTE: 10000, DEMORA_AYUDANTE: 5000, APARICION_OFFSET: 1000, RESPAWN: 30000, AYUDANTE: { hp: 1.9, dano: 3.2, def: 1.5, velocidad: 1.25, escala: 1.3 } },
    ROCAS: { CANTIDAD_INICIAL: 20, MAX_POR_JUGADOR: 50, RESPAWN_TIME: 30000 },
    MINAS: { CANTIDAD_INICIAL: 15, RESPAWN_TIME: 60000, MATERIALES_POR_MINA: 6 },
    MAPAS: { PRINCIPAL: { id: 'principal', width: 3000, height: 3000, groundTexture: 'suelo' }, NEVADO: { id: 'nevado', width: 3000, height: 800, groundTexture: 'suelo_nieve' } },
    INVOCADOR: { MAX_HP: 2500, SPEED: 5, SPEED_RUN: 9, VISION_RANGE: 600, SAFE_DISTANCE: 110, CAST_RANGE: 300, MAX_DISTANCE: 500, ATTACK_COOLDOWN: 3000, ATTACK_COOLDOWN_MELEE: 1500, ATTACK_DAMAGE: 60, MELEE_RANGE: 35, MELEE_HALF_ANGLE: 50 * Math.PI / 180, MAX_SKELETONS: 15, SUMMON_BATCH: 2, SUMMON_RADIUS: 100, FURIA_COOLDOWN: 20000, FURIA_COOLDOWN_AMENAZA: 4000, FURIA_DURATION: 2500, FURIA_MIN_SKELETONS: 5, FURIA_MIN_SKELETONS_AMENAZA: 2, FURIA_MULTIPLIER: 2, FURIA_SPEED_MULTIPLIER: 2.5, HIT_THRESHOLD: 3, HIT_WINDOW: 2000, TELEPORT_MIN_DIST: 400, TELEPORT_MAX_DIST: 700, ESCAPE_RUN_DURATION: 1000, EXP: 300, DROP_ORO: { min: 20, max: 50 }, DROP_POCION_HP: 3, DROP_POCION_MANA: 3, DROP_ITEM_RARO: 0.15, DROP_BASTON_SANGRE: 0.0005, CANTIDAD: 2, RESPAWN_TIME: 60000, MAPA: 'principal' },
    // ═══ NUEVO: CONFIG DE PILARES Y LIGAS ═══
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
        // ═══ MEJORAS: 50 niveles por stat (generadas). Nv1-5 conservan los valores originales,
        // y del Nv6 al Nv50 continuan la progresion. Costo crece ~12% por nivel.
        MEJORAS: (() => {
            const MAX = 50;
            const costo = (n) => {
                const c = { hierro: Math.round(50 * Math.pow(1.12, n - 1)) };
                if (n >= 2) c.plata   = Math.round(20 * Math.pow(1.12, n - 2));
                if (n >= 3) c.acero   = Math.round(10 * Math.pow(1.12, n - 3));
                if (n >= 4) c.mithril = Math.round(5  * Math.pow(1.12, n - 4));
                if (n >= 5) c.titanio = Math.round(5  * Math.pow(1.12, n - 5));
                return c;
            };
            const baseVida = [200, 500, 1000, 2000, 4000];
            const baseDef  = [5, 10, 20, 35, 50];
            const baseBuff = [0.02, 0.03, 0.05, 0.07, 0.10];
            const valVida = (n) => n <= 5 ? baseVida[n - 1] : Math.round(4000 + 200 * (n - 6));
            const valDef  = (n) => n <= 5 ? baseDef[n - 1]  : Math.round(50 + 5 * (n - 6));
            const valBuff = (n) => n <= 5 ? baseBuff[n - 1] : Math.round((0.025 + 0.0008 * (n - 6)) * 10000) / 10000;
            const gen = (val) => {
                const arr = [];
                for (let n = 1; n <= MAX; n++) arr.push({ nivel: n, valor: val(n), costo: costo(n) });
                return arr;
            };
            return {
                vida:      { nombre: 'Vida',           niveles: gen(valVida) },
                defFisica: { nombre: 'Defensa Fisica', niveles: gen(valDef)  },
                defMagica: { nombre: 'Defensa Magica', niveles: gen(valDef)  },
                buff:      { nombre: 'Buff',           niveles: gen(valBuff) }
            };
        })(),
    },
    LIGAS: {
        COSTO_CREACION: 5000000,
        MAX_MIEMBROS: 100,
        PENALIZACION_SALIR: 48 * 60 * 60 * 1000,
        PUNTOS_POR_PILAR: 100,
        PUNTOS_POR_KILL: 10,
        PUNTOS_POR_EXP: 0.1
    },                                   // COMA AGREGADA
    // ═══ NUEVO: CONFIG DEL ÁNGEL (Clerigo) ═══
    ANGEL: {
        DURACION_INMUNIDAD: 1000,       // 1s de inmunidad
        COOLDOWN_INTERNO: 5000,         // 5s entre activaciones
        PROB_POR_NIVEL: 0.0025,         // 0.25% por nivel
        PROB_MAXIMA: 0.25               // tope 25% a Nv.100
    }
};                                       // CIERRE DE CONFIG (sin coma)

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
app.use(compression()); // gzip/brotli para index.html y JSON (los png/mp3 ya están comprimidos)
app.use(express.static(__dirname));
app.use('/ui', express.static(path.join(__dirname, 'ui')));
app.use('/skills', express.static(path.join(__dirname, 'skills')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// ZONA SEGURA (server) — invisible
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

// ═══ ZONAS DE DIFICULTAD NÓMADAS (círculos que se pasean por cada mapa) ═══
// rojo: +1000% stats enemigos (área grande) | naranja: +500% | amarillo: +250%
const CONFIG_ZONAS_DIFICULTAD = {
    tam: 3000,
    tipos: {
        rojo:     { bonus: 10.00, radio: 500, velocidad: 4 },
        naranja:  { bonus: 5.00, radio: 360, velocidad: 5 },
        amarillo: { bonus: 2.50, radio: 250, velocidad: 6 }
    },
    cantidad: { rojo: 1, naranja: 2, amarillo: 2 }
};
function zonaDificultadPuntoValido(mapa, x, y, radio) {
    const tam = CONFIG_ZONAS_DIFICULTAD.tam;
    const m = radio * 0.5;
    if (x < m || y < m || x > tam - m || y > tam - m) return false;
    if (mapa === 'principal') {
        const b = CIUDAD_SPAWN_BOUNDS;
        const holgura = radio * 1.5; // Aumentado de 0.55 a 1.5 para que las zonas se mantengan lejos de la ciudad
        if (x > b.x1 - holgura && x < b.x2 + holgura && y > b.y1 - holgura && y < b.y2 + holgura) return false;
        if (Math.hypot(x - SAFE_ZONE.x, y - SAFE_ZONE.y) < SAFE_ZONE.radio + 200 + radio * 0.5) return false; // Aumentado el radio seguro
    } else {
        if (Math.hypot(x - 1500, y - 2700) < 520 + radio * 0.8) return false;
    }
    return true;
}
function zonaDificultadNuevoDestino(mapa, radio, desde) {
    const tam = CONFIG_ZONAS_DIFICULTAD.tam;
    const m = radio * 0.6;
    let mejor = null, mejorDist = -1;
    const considerar = (x, y) => {
        if (!zonaDificultadPuntoValido(mapa, x, y, radio)) return;
        const d = desde ? Math.hypot(x - desde.x, y - desde.y) : Math.random();
        if (d > mejorDist) { mejorDist = d; mejor = { x, y }; }
    };
    // DE PUNTA A PUNTA: candidatos sobre los bordes del mapa → la zona cruza
    // de un extremo al otro. Se elige el borde válido MÁS lejano del actual.
    for (let i = 0; i < 60; i++) {
        const lado = Math.floor(Math.random() * 4);
        if (lado === 0) considerar(m + Math.random() * (tam - 2 * m), m);
        else if (lado === 1) considerar(m + Math.random() * (tam - 2 * m), tam - m);
        else if (lado === 2) considerar(m, m + Math.random() * (tam - 2 * m));
        else considerar(tam - m, m + Math.random() * (tam - 2 * m));
    }
    if (mejor) return mejor;
    // Respaldo: puntos interiores, igual priorizando los más lejanos
    for (let i = 0; i < 80; i++) considerar(Math.random() * tam, Math.random() * tam);
    if (mejor) return mejor;
    return { x: m + Math.random() * (tam - 2 * m), y: m + Math.random() * (tam - 2 * m) };
}
function crearZonasDificultadMapa(mapa) {
    const zonas = [];
    let n = 0;
    let ultimo = null;
    for (const tipo of ['rojo', 'naranja', 'amarillo']) {
        const cfg = CONFIG_ZONAS_DIFICULTAD.tipos[tipo];
        const cantidad = CONFIG_ZONAS_DIFICULTAD.cantidad[tipo] || 0;
        for (let i = 0; i < cantidad; i++) {
            const inicio = zonaDificultadNuevoDestino(mapa, cfg.radio, ultimo);
            const destino = zonaDificultadNuevoDestino(mapa, cfg.radio, inicio);
            ultimo = inicio;
            zonas.push({
                id: mapa + '_zona_' + (n++), mapa, tipo,
                bonus: cfg.bonus, mult: 1 + cfg.bonus, radio: cfg.radio,
                x: inicio.x, y: inicio.y, tx: destino.x, ty: destino.y,
                velocidad: cfg.velocidad,
                arranque: Date.now() + Math.random() * 150000, // arranque escalonado: no todas juntas
                cambiarEn: Date.now() + 60000 + Math.random() * 240000 // retarget desincronizado (1-5 min)
            });
        }
    }
    return zonas;
}
const zonasDificultad = {
    principal: crearZonasDificultadMapa('principal'),
    nevado: crearZonasDificultadMapa('nevado')
};
function resumenZonasDificultad() {
    const salida = { principal: [], nevado: [] };
    for (const mapa of ['principal', 'nevado']) {
        salida[mapa] = zonasDificultad[mapa].map(z => ({
            id: z.id, tipo: z.tipo, x: Math.round(z.x), y: Math.round(z.y),
            radio: z.radio, mult: z.mult, bonus: z.bonus
        }));
    }
    return salida;
}
function multZonaDificultad(x, y, mapa = 'principal') {
    if (!isFinite(x) || !isFinite(y)) return 1;
    const zonas = zonasDificultad[mapa] || zonasDificultad.principal;
    let mult = 1;
    for (const z of zonas) {
        if (Math.hypot(x - z.x, y - z.y) <= z.radio && z.mult > mult) mult = z.mult;
    }
    return mult;
}

// Obtener el tipo de zona en una posición (para Furia Necrotica)
function tipoZonaDificultad(x, y, mapa = 'principal') {
    if (!isFinite(x) || !isFinite(y)) return null;
    const zonas = zonasDificultad[mapa] || zonasDificultad.principal;
    let zonaActual = null;
    let maxMult = 1;
    for (const z of zonas) {
        if (Math.hypot(x - z.x, y - z.y) <= z.radio && z.mult > maxMult) {
            maxMult = z.mult;
            zonaActual = z;
        }
    }
    return zonaActual;
}
function moverZonasDificultad(deltaMs) {
    const ahora = Date.now();
    for (const mapa of ['principal', 'nevado']) {
        for (const z of zonasDificultad[mapa]) {
            if (ahora < (z.arranque || 0)) continue; // aún no arranca su recorrido
            const dx = z.tx - z.x, dy = z.ty - z.y;
            const dist = Math.hypot(dx, dy);
            const paso = z.velocidad * (deltaMs / 1000);
            if (dist <= paso + 4 || ahora >= z.cambiarEn) {
                // Nuevo destino solo al llegar (o como red de seguridad cada ~1-5 min):
                // siempre al borde del mapa, lejos de la posición actual.
                const destino = zonaDificultadNuevoDestino(mapa, z.radio, { x: z.x, y: z.y });
                z.tx = destino.x; z.ty = destino.y;
                z.cambiarEn = ahora + 60000 + Math.random() * 240000;
            } else if (dist > 0.001) {
                z.x += (dx / dist) * paso; z.y += (dy / dist) * paso;
            }
        }
    }
}
setInterval(() => moverZonasDificultad(200), 200);
setInterval(() => {
    if (Object.keys(players).length > 0) io.emit('zonasDificultad', { zonas: resumenZonasDificultad() });
}, 1000);

// ═══ ZONAS DE DIFICULTAD: vida máxima de enemigos escalada dentro del área ═══
// Daño de salida y defensa se aplican en el momento del golpe; aquí se reescala
// maxHp/hp al entrar/salir de una zona (los clientes ven la barra de vida más larga).
function escalaZonaStatsEnemigo(e, mapa) {
    if (!e.isAlive || !(e.hp > 0)) return;
    const m = multZonaDificultad(e.x, e.y, mapa);
    if (!e._baseZona) e._baseZona = { maxHp: e.maxHp };
    if (m === e._multZona) return;
    const prev = e._multZona || 1;
    e._multZona = m;
    if (!e._baseZona.maxHp) return;
    const nuevoMax = Math.floor(e._baseZona.maxHp * m);
    const ratio = m / prev;
    e.hp = Math.max(1, Math.min(nuevoMax, Math.floor(e.hp * ratio)));
    e.maxHp = nuevoMax;
}
setInterval(() => {
    esqueletos.forEach(e => { if (e.isAlive && !e.isAlly) escalaZonaStatsEnemigo(e, e.mapa || 'principal'); });
    invocadores.forEach(i => { if (i.isAlive) escalaZonaStatsEnemigo(i, 'principal'); });
    elementales.forEach(el => { if (el.isAlive) escalaZonaStatsEnemigo(el, 'nevado'); });
    if (!(demonlord.hp > 0)) morirDemonlord();
    if (demonlord.isAlive && demonlord.hp > 0) escalaZonaStatsEnemigo(demonlord, 'principal');
}, 500);

let players = {};
let ultimoAtaque = new Map();
let demonlord = { id: 'demonlord', x: 2000, y: 2600, hp: CONFIG.DEMONLORD.MAX_HP, maxHp: CONFIG.DEMONLORD.MAX_HP, isAlive: true, dir: 'Abajo', attackCooldown: 0, attackers: [], isAttacking: false, currentTarget: null, aturdido: false, mapa: 'principal' };
let esqueletos = [];
let elementales = [];
const elementalesInvocados = new Map();
let nextElementalInvocadoId = 1;
let nextElementalId = 1;
let ultimoAtaqueElemental = new Map();
// ═══ AGUJEROS NEGROS del elemental de sombra ═══
let agujerosNegros = [];
let contadorAgujeroNegro = 0;
// Flecha Potente (nevado): evita golpear al MISMO enemigo repetidamente, pero
// permite atravesar y dañar a varios enemigos distintos casi al mismo tiempo.
let ultimoHitPerforanteNevado = new Map();
// Lobos del Cazador (mascota principal + lobos ayudantes temporales).
// Todo el estado vive en el servidor (autoritativo) y se sincroniza al cliente.
const lobosAliados = new Map();   // id -> lobo
let nextLoboId = 1;
let rocas = [];
let minas = [];
let cofreMalditoEvento = { activo: false, enCurso: false, x: 0, y: 0, fase: 0, total: 0, restantes: 0, bossId: null, bossMaxHp: 0, iniciador: null, nombreIniciador: null, participantes: new Set(), estado: 'inactivo', programado: null, timeoutAparicion: null, timeoutGlobal: null, _ultimaLimpieza: 0 };
const CONFIG_COFRE_MALDITO = { ESPERA_INICIAL: 180000, INTERVALO: 600000, DURACION_APARICION: 90000, DURACION_EVENTO: 300000, FASES: 3, MOBS_BASE: 8, MOBS_POR_FASE: 2, BOSS_HP_BASE: 4000, BOSS_HP_POR_JUGADOR: 1500, BOSS_ATTACK_DAMAGE: 150, BOSS_RUPTURA_CHANCE: 0.4, BOSS_RUPTURA_DURACION: 3000, BOSS_RUPTURA_RECUPERACION: 4000,
    // ═══ ESCALADO POR NIVEL: a mayor nivel del jugador, más enemigos (vida/daño hasta duplicar) y mejor recompensa ═══
    ESCALA_NIVEL_STAT: 0.02,      // +2% vida/daño por nivel del jugador de referencia
    ESCALA_NIVEL_MAX: 2.0,        // tope del multiplicador de vida/daño de los enemigos (2.0 = el doble)
    ESCALA_NIVEL_VEL: 0.5,        // la velocidad escala este % de lo que escalan vida/daño
    MOBS_EXTRA_POR_NIVEL: 0.1,    // +1 enemigo por cada 10 niveles (por fase)
    ORO_BASE_MIN: 500,            // oro base mínimo por jugador (antes 250)
    ORO_BASE_MAX: 1000,           // oro base máximo por jugador (antes 500)
    ESCALA_NIVEL_ORO: 0.05,       // +5% oro/materiaes por nivel del jugador de referencia
    ESCALA_NIVEL_ORO_MAX: 3.0     // tope del multiplicador de recompensa
};
let inventariosJugadores = {};
// ═══════════════════════════════════════════════════════════════
// ═══ NUEVO: Emitir stats completos a TODOS (para Plegarias y UI) ═══
// ═══════════════════════════════════════════════════════════════
function emitirStatsJugador(jugadorId) {
    const j = players[jugadorId];
    if (!j) return;
    io.emit('playerStatsUpdate', {
        id: jugadorId,
        hp: j.hp, maxHp: j.maxHp,
        mana: j.mana, maxMana: j.maxMana
    });
}

// ═══ NUEVO: ESTRUCTURAS DE PILARES Y LIGAS ═══
let pilares = [];
let ligas = {};
let invitacionesLiga = {};
let solicitudesLiga = {};
let chatLiga = {};               // { ligaId: [ { nombre, msg, timestamp } ] }
let chatTeam = {};               // { teamId: [ { nombre, msg, timestamp } ] }
let penalizacionesLiga = {};     // { socketId: timestampFinPenalizacion }
let ultimaAlarmaPilar = {};      // { pilarId: timestampUltimaAlarma }

// ═══ PERSISTENCIA DE INVENTARIOS ═══
const INVENTARIOS_FILE = './inventarios.json';
const BAULES_FILE = './baules.json';
const PILARES_FILE = './pilares.json';
const LIGAS_FILE = './ligas.json';
const ACADEMIA_FILE = './academia_persistencia.json';
let academiaPersistencia = {};
let baulesJugadores = {};

const BAUL_SLOTS_INICIALES = 18;
const BAUL_SLOTS_EXTRA = 18;
const BAUL_SLOTS_MAX = 36;
const BAUL_COSTO_DESBLOQUEO = 20000000;
const BAUL_MAX_STACK = 99999999;

function normalizarClaveBaul(nombre) {
    return String(nombre || '').trim().toLowerCase();
}

// ═══ PERSISTENCIA EN MONGODB ATLAS (con fallback a archivos locales) ═══
// Si existe la variable de entorno MONGO_URI, todo se guarda/lee de MongoDB Atlas.
// Si no existe, se sigue usando los archivos .json locales (desarrollo).
const MONGO_URI = process.env.MONGO_URI || '';
const MONGO_DB_NAME = process.env.MONGO_DB || 'deviland';
const USAR_MONGO = !!MONGO_URI;
let _mongoClient = null;
let _mongoColEstado = null;   // colección 'estado': { _id: clave, data: {...} }
const MONGO_CLAVE_POR_RUTA = {
    './inventarios.json': 'inventarios',
    './baules.json': 'baules',
    './pilares.json': 'pilares',
    './ligas.json': 'ligas',
    './academia_persistencia.json': 'academia',
    './recompensas_persistencia.json': 'recompensas',
    './navidad_evento.json': 'navidad',
    './premios_semanales.json': 'premios_semanales'
};

async function conectarMongo() {
    if (!USAR_MONGO) return;
    const { MongoClient } = require('mongodb');   // se carga solo si se usa Mongo
    _mongoClient = new MongoClient(MONGO_URI);
    await _mongoClient.connect();
    _mongoColEstado = _mongoClient.db(MONGO_DB_NAME).collection('estado');
    console.log('[MONGO] Conectado a MongoDB Atlas (' + MONGO_DB_NAME + ')');
}

async function mongoCargarEstado(clave) {
    if (!_mongoColEstado) return null;
    try {
        const doc = await _mongoColEstado.findOne({ _id: clave });
        return doc ? doc.data : null;
    } catch (e) {
        console.log('[MONGO] Error al cargar "' + clave + '":', e.message);
        return null;
    }
}

// Guardado fire-and-forget: la verdad vive en memoria; esto solo la respalda en Atlas.
function mongoGuardarEstado(clave, datosObj) {
    if (!_mongoColEstado) return;
    _mongoColEstado.updateOne(
        { _id: clave },
        { $set: { data: datosObj, actualizado: new Date() } },
        { upsert: true }
    ).catch(e => console.log('[MONGO] Error al guardar "' + clave + '":', e.message));
}

function escribirJsonAtomico(ruta, datosObj) {
    if (USAR_MONGO) {
        const clave = MONGO_CLAVE_POR_RUTA[ruta];
        if (clave) { mongoGuardarEstado(clave, datosObj); return; }
    }
    const tmp = ruta + '.tmp';
    const contenido = JSON.stringify(datosObj, null, 2);
    try {
        fs.writeFileSync(tmp, contenido);
        fs.renameSync(tmp, ruta);
    } catch (err) {
        fs.writeFileSync(ruta, contenido);
        try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (_) {}
    }
}

function guardarBaules() {
    try {
        escribirJsonAtomico(BAULES_FILE, baulesJugadores);
    } catch (e) {
        console.log('Error al guardar baúles:', e.message);
    }
}

function guardarInventariosAtomico() {
    const persistirInventariosPorNombre = {};
    for (let _sid in inventariosJugadores) {
        const _inv = inventariosJugadores[_sid];
        if (_inv && _inv._nombreJugador) persistirInventariosPorNombre[_inv._nombreJugador] = _inv;
    }
    escribirJsonAtomico(INVENTARIOS_FILE, persistirInventariosPorNombre);
}

function obtenerBaulJugador(nombre) {
    const clave = normalizarClaveBaul(nombre);
    if (!clave) return null;
    if (!baulesJugadores[clave]) {
        baulesJugadores[clave] = {
            nombre: String(nombre).trim(),
            slotsDesbloqueados: BAUL_SLOTS_INICIALES,
            items: []
        };
    }
    const b = baulesJugadores[clave];
    if (!Number.isInteger(b.slotsDesbloqueados) || b.slotsDesbloqueados < BAUL_SLOTS_INICIALES) {
        b.slotsDesbloqueados = BAUL_SLOTS_INICIALES;
    }
    if (b.slotsDesbloqueados > BAUL_SLOTS_MAX) b.slotsDesbloqueados = BAUL_SLOTS_MAX;
    if (!Array.isArray(b.items)) b.items = [];
    return b;
}

function obtenerEstadoBaulParaCliente(nombre) {
    const b = obtenerBaulJugador(nombre);
    if (!b) {
        return {
            slotsDesbloqueados: BAUL_SLOTS_INICIALES,
            slotsMax: BAUL_SLOTS_MAX,
            costoDesbloqueo: BAUL_COSTO_DESBLOQUEO,
            items: []
        };
    }
    return {
        slotsDesbloqueados: b.slotsDesbloqueados,
        slotsMax: BAUL_SLOTS_MAX,
        costoDesbloqueo: BAUL_COSTO_DESBLOQUEO,
        items: b.items
    };
}

function esItemApilableBaul(item) {
    if (!item) return false;
    return item.id === 'oro' || item.tipo === 'moneda' || item.tipo === 'pocion' ||
        item.tipo === 'pocion_mana' || item.tipo === 'pocion_aguante' || item.tipo === 'llave';
}

function clonarItemParaSlot(item, nuevoSlot) {
    const copia = JSON.parse(JSON.stringify(item));
    delete copia.slotIndex;
    copia.slot = nuevoSlot;
    return copia;
}

function primerSlotLibreEn(items, maxSlots) {
    const ocupados = new Set((items || []).map(i => i && i.slot).filter(n => Number.isInteger(n) && n >= 0 && n < maxSlots));
    for (let i = 0; i < maxSlots; i++) if (!ocupados.has(i)) return i;
    return -1;
}

function itemEquipadoEnJugador(j, itemId) {
    if (!j || !j.equipamiento || !itemId) return false;
    return Object.values(j.equipamiento).includes(itemId);
}

function aplicarBaulesCargados(rawBaules) {
    if (!rawBaules || typeof rawBaules !== 'object') return;
    for (const k in rawBaules) {
        const entry = rawBaules[k];
        if (!entry || typeof entry !== 'object') continue;
        const clave = normalizarClaveBaul(entry.nombre || k);
        if (!clave) continue;
        const slots = Number.isInteger(entry.slotsDesbloqueados)
            ? Math.max(BAUL_SLOTS_INICIALES, Math.min(BAUL_SLOTS_MAX, entry.slotsDesbloqueados))
            : BAUL_SLOTS_INICIALES;
        const items = Array.isArray(entry.items)
            ? entry.items.filter(it => it && Number.isInteger(it.slot) && it.slot >= 0 && it.slot < BAUL_SLOTS_MAX)
            : [];
        baulesJugadores[clave] = { nombre: entry.nombre || k, slotsDesbloqueados: slots, items };
    }
}

try {
    if (!USAR_MONGO && fs.existsSync(BAULES_FILE)) {
        aplicarBaulesCargados(JSON.parse(fs.readFileSync(BAULES_FILE, 'utf8')));
        console.log(`Baúles cargados desde disco (${Object.keys(baulesJugadores).length} jugadores)`);
    } else if (!USAR_MONGO) {
        console.log('No hay baúles previos, arrancando de cero');
    }
} catch(e) {
    console.log('Error al cargar baúles:', e.message);
}

// Limpia items de tier maximo (_5) que quedaron marcados como legendarios (textoDorado)
// por error. Los legendarios reales terminan en 'leg' o tienen nombre 'legendari'.
function limpiarTierMaxLegendarios(invObj) {
    if (!invObj || typeof invObj !== 'object') return;
    for (const k in invObj) {
        const inv = invObj[k];
        if (!inv || !Array.isArray(inv.items)) continue;
        for (const it of inv.items) {
            if (!it || !it.textoDorado) continue;
            const id = String(it.idBase || it.id || '').toLowerCase();
            const nombre = String(it.nombre || '').toLowerCase();
            const esTierMax = /_5$/.test(id); // tier maximo = TIER_MAX_MEJORA (5)
            const esLegendarioReal = /leg$/.test(id) || nombre.includes('legendari');
            if (esTierMax && !esLegendarioReal) it.textoDorado = false;
        }
    }
}
try {
    if (!USAR_MONGO && fs.existsSync(INVENTARIOS_FILE)) {
        inventariosJugadores = JSON.parse(fs.readFileSync(INVENTARIOS_FILE, 'utf8'));
        limpiarTierMaxLegendarios(inventariosJugadores);
        console.log(`Inventarios cargados desde disco (${Object.keys(inventariosJugadores).length} jugadores)`);
    } else if (!USAR_MONGO) {
        console.log('No hay inventarios previos, arrancando de cero');
    }
} catch(e) {
    console.log('Error al cargar inventarios:', e.message);
}

try {
    if (!USAR_MONGO && fs.existsSync(PILARES_FILE)) {
        pilares = JSON.parse(fs.readFileSync(PILARES_FILE, 'utf8'));
        console.log(`Pilares cargados desde disco (${pilares.length} pilares)`);
    } else if (!USAR_MONGO) {
        console.log('No hay pilares previos, se generaran al inicio');
    }
} catch(e) {
    console.log('Error al cargar pilares:', e.message);
}

function repararLigasCargadas() {
    // FIX: reparar ligas viejas sin miembrosNombres
    for (let id in ligas) {
        const l = ligas[id];
        if (!Array.isArray(l.miembrosNombres)) l.miembrosNombres = [];
        // sincronizar largo con miembros (rellenar con "???")
        while (l.miembrosNombres.length < l.miembros.length) l.miembrosNombres.push('???');
        // sincronizar largo con miembros (recortar)
        l.miembrosNombres.length = l.miembros.length;
        if (!Array.isArray(l.sublideres)) l.sublideres = [];
    }
}

try {
    if (!USAR_MONGO && fs.existsSync(LIGAS_FILE)) {
        ligas = JSON.parse(fs.readFileSync(LIGAS_FILE, 'utf8'));
        console.log(`Ligas cargadas desde disco (${Object.keys(ligas).length} ligas)`);
        repararLigasCargadas();
    } else if (!USAR_MONGO) {
        console.log('No hay ligas previas, arrancando de cero');
    }
} catch(e) {
    console.log('Error al cargar ligas:', e.message);
}

try {
    if (!USAR_MONGO && fs.existsSync(ACADEMIA_FILE)) {
        academiaPersistencia = JSON.parse(fs.readFileSync(ACADEMIA_FILE, 'utf8'));
        console.log(`Academia cargada desde disco (${Object.keys(academiaPersistencia).length} jugadores)`);
    } else if (!USAR_MONGO) {
        console.log('No hay academia previa, arrancando de cero');
    }
} catch(e) {
    console.log('Error al cargar academia:', e.message);
}

// FIX: MIGRACIÓN - asegurar que todos los pilares tengan duenoNombre guardado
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
console.log(`[MIGRACIÓN] Pilares con duenoNombre: ${pilares.filter(p => p.duenoNombre).length}/${pilares.length}`);

// ================= RECOMPENSAS: LOGIN DIARIO + TIEMPO CONECTADO =================
// Los "días" del juego se articulan con los días reales en hora de Argentina (UTC-3).
const TZ_ARGENTINA = 'America/Argentina/Buenos_Aires';
function fechaArgentina(ms) {
    // Devuelve la fecha real de Argentina como 'YYYY-MM-DD'
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: TZ_ARGENTINA, year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date(ms == null ? Date.now() : ms));
}
function segundosHastaMedianocheArgentina() {
    const partes = new Intl.DateTimeFormat('en-GB', {
        timeZone: TZ_ARGENTINA, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(new Date());
    const val = (t) => parseInt((partes.find(p => p.type === t) || {}).value || '0', 10);
    const transcurridos = (val('hour') % 24) * 3600 + val('minute') * 60 + val('second');
    return 86400 - transcurridos;
}
const RECOMPENSAS_FILE = './recompensas_persistencia.json';
let recompensasJugador = {};
const RECOMPENSA_LOGIN_RACHA_MAX = 7;
const RECOMPENSA_TIEMPO_MS = 15 * 60 * 1000;                 // recompensa cada 15 min conectado
const RECOMPENSA_LOGIN_DIAS = [
    { oro: 1000, pociones: 2, cristanite: 0, caramelos: 10 },
    { oro: 1500, pociones: 2, cristanite: 0, caramelos: 15 },
    { oro: 2000, pociones: 3, cristanite: 0, caramelos: 20 },
    { oro: 2500, pociones: 3, cristanite: 0, caramelos: 25 },
    { oro: 4000, pociones: 4, cristanite: 0, caramelos: 30 },
    { oro: 6000, pociones: 5, cristanite: 5, caramelos: 40 },
    { oro: 12000, pociones: 8, cristanite: 15, caramelos: 50 }
];

try {
    if (!USAR_MONGO && fs.existsSync(RECOMPENSAS_FILE)) {
        recompensasJugador = JSON.parse(fs.readFileSync(RECOMPENSAS_FILE, 'utf8')) || {};
        console.log(`Recompensas cargadas desde disco (${Object.keys(recompensasJugador).length} jugadores)`);
    }
} catch(e) {
    console.log('Error al cargar recompensas:', e.message);
}

function guardarRecompensas() {
    try { escribirJsonAtomico(RECOMPENSAS_FILE, recompensasJugador); } catch(e) { console.log('Error al guardar recompensas:', e.message); }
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
    if (slotLibre === -1) return false;
    inv.items.push({ id: item.id, tipo: item.tipo, nombre: item.nombre, icono: item.icono, cantidad: item.cantidad, slot: slotLibre });
    return true;
}

function inventarioPuedeRecibirRecompensa(socketId, rec) {
    const inv = inventariosJugadores[socketId];
    const items = inv?.items || [];
    const ocupados = new Set(items.map(i => i.slot).filter(s => typeof s === 'number' && s >= 0));
    let slotsLibres = Math.max(0, 36 - ocupados.size);
    const recompensas = [
        { id: 'oro', tipo: 'moneda', cantidad: rec.oro || 0 },
        { id: 'pocion_1', tipo: 'pocion', cantidad: rec.pociones || 0 }
    ];
    for (const premio of recompensas) {
        let restante = premio.cantidad;
        for (const item of items) {
            if (item.id === premio.id && item.tipo === premio.tipo) {
                restante -= Math.min(restante, 99999999 - (item.cantidad || 0));
            }
        }
        while (restante > 0 && slotsLibres > 0) {
            restante -= Math.min(restante, 99999999);
            slotsLibres--;
        }
        if (restante > 0) return false;
    }
    return true;
}

function aplicarRecompensaJugador(socketId, rec) {
    const j = players[socketId];
    if (!j) return;
    if (rec.oro > 0) recompensaAgregarAlInventario(socketId, { id: 'oro', tipo: 'moneda', nombre: 'Oro', icono: '', cantidad: rec.oro });
    if (rec.pociones > 0) recompensaAgregarAlInventario(socketId, { id: 'pocion_1', tipo: 'pocion', nombre: 'Pocion de Vida', icono: 'pocion_img', cantidad: rec.pociones });
    if (rec.cristanite > 0) j.cristanite = (j.cristanite || 0) + rec.cristanite;
    // Caramelos del evento navideño entregados por la recompensa de inicio de sesión
    if (rec.caramelos > 0 && j.name && navidadActiva()) {
        const d = navidadObtener(j.name);
        if (d) { d.caramelos += rec.caramelos; guardarNavidad(); }
    }
}

function diasRachaRecompensa(racha, pendiente) {
    return RECOMPENSA_LOGIN_DIAS.map((d, i) => ({
        dia: i + 1, oro: d.oro, pociones: d.pociones, cristanite: d.cristanite, caramelos: d.caramelos || 0,
        reclamado: (i + 1) <= racha,
        esHoy: (i + 1) === (pendiente?.dia || racha),
        disponible: (i + 1) === pendiente?.dia
    }));
}

function estadoRecompensasJugador(nombre) {
    const r = recompensasJugador[nombre] || {};
    const racha = r.racha || 0;
    const pendiente = r.pendiente || null;
    const hoy = fechaArgentina();
    const ultimoDia = r.ultimoDia || (r.ultimoLogin ? fechaArgentina(r.ultimoLogin) : '');
    // Si ya reclamó hoy (día real de Argentina), cuenta atrás hasta la próxima medianoche.
    const restanteLogin = pendiente ? 0 : (ultimoDia === hoy ? segundosHastaMedianocheArgentina() * 1000 : 0);
    return {
        racha: racha,
        rachaMax: RECOMPENSA_LOGIN_RACHA_MAX,
        proximoLoginSeg: Math.ceil(restanteLogin / 1000),
        pendiente: pendiente,
        dias: diasRachaRecompensa(racha, pendiente)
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

function prepararRecompensaLogin(socketId) {
    const j = players[socketId];
    if (!j || !j.name) return null;
    let r = recompensasJugador[j.name];
    if (!r) r = recompensasJugador[j.name] = { racha: 0, ultimoLogin: 0, ultimoDia: '', totalReclamos: 0, pendiente: null };
    if (r.pendiente) return r.pendiente;
    const hoy = fechaArgentina();
    if (!r.ultimoDia && r.ultimoLogin) r.ultimoDia = fechaArgentina(r.ultimoLogin);   // migración
    if (r.ultimoDia === hoy) return null;   // ya reclamó hoy (día real de Argentina)
    const ayer = fechaArgentina(Date.now() - 86400000);
    let dia;
    if (r.ultimoDia === ayer) {
        // Reclamó ayer → continúa la racha (vuelve a 1 al superar el máximo)
        dia = (r.racha || 0) >= RECOMPENSA_LOGIN_RACHA_MAX ? 1 : (r.racha || 0) + 1;
    } else {
        dia = 1;   // primer login o se saltó al menos un día → racha reiniciada
    }
    r.pendiente = Object.assign({ dia: dia }, RECOMPENSA_LOGIN_DIAS[dia - 1]);
    guardarRecompensas();
    return r.pendiente;
}

function reclamarRecompensaLogin(socketId) {
    const j = players[socketId];
    const r = j && recompensasJugador[j.name];
    const pendiente = r?.pendiente;
    if (!pendiente) return { error: 'no_disponible' };
    if (!inventarioPuedeRecibirRecompensa(socketId, pendiente)) return { error: 'inventario_lleno' };
    aplicarRecompensaJugador(socketId, pendiente);
    r.racha = pendiente.dia;
    r.ultimoLogin = Date.now();
    r.ultimoDia = fechaArgentina();
    r.totalReclamos = (r.totalReclamos || 0) + 1;
    r.pendiente = null;
    guardarRecompensas();
    // 24 de diciembre: recompensa final (último cofre navideño + 3 legendarias)
    let navidadFinal = null;
    if (esDiaNavidadFinal()) navidadFinal = recompensaNavidadFinal(socketId);
    return Object.assign(estadoRecompensasSocket(socketId), {
        oro: pendiente.oro,
        pociones: pendiente.pociones,
        cristanite: pendiente.cristanite,
        caramelos: pendiente.caramelos || 0,
        navidadFinal: navidadFinal
    });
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

// ================= EVENTO NAVIDAD (caramelos + cofre navideño + set) =================
const NAVIDAD_FILE = './navidad_evento.json';
let navidadDatos = {};
try {
    if (!USAR_MONGO && fs.existsSync(NAVIDAD_FILE)) {
        navidadDatos = JSON.parse(fs.readFileSync(NAVIDAD_FILE, 'utf8')) || {};
        console.log(`Navidad cargada desde disco (${Object.keys(navidadDatos).length} jugadores)`);
    }
} catch(e) {
    console.log('Error al cargar navidad:', e.message);
}
function guardarNavidad() {
    try { escribirJsonAtomico(NAVIDAD_FILE, navidadDatos); } catch(e) { console.log('Error al guardar navidad:', e.message); }
}

const NAVIDAD_CONFIG = {
    CARAMELOS_MIN: 18,
    CARAMELOS_MAX: 40,
    CARAMELOS_POR_PIEZA: 20,   // Canje: 20 caramelos = 1 pieza (gorro, guante o calcetín)
    CARAMELOS_A_ORO: 100,      // Conversión al terminar evento: 1 caramelo = 100 oro
    PIEZAS: ['gorro', 'guante', 'calcetin'],
    PIEZAS_POR_COFRE_MIN: 1,
    PIEZAS_POR_COFRE_MAX: 2,
    CANTIDAD_COFRES: 2,
    RESPAWN_MS: 90000,
    // Cada regalo se compra gastando esa cantidad de CADA pieza.
    REGALOS: [
        { id: 'gris',    nombre: 'Regalo Gris',    piezas: 10,  loot: 'comun',      legChance: 0.005 },
        { id: 'verde',   nombre: 'Regalo Verde',   piezas: 20,  loot: 'poco_comun', legChance: 0.02 },
        { id: 'violeta', nombre: 'Regalo Violeta', piezas: 50,  loot: 'raro',       legChance: 0.08 },
        { id: 'dorado',  nombre: 'Regalo Dorado',  piezas: 200, loot: 'legendario', legChance: 1 }
    ]
};

// El evento de Navidad está activo todo diciembre (hora real de Argentina, UTC-3).
// Se desactiva el 1 de enero y se reactiva el 1 de diciembre del año siguiente.
let navidadActivaAnterior = null;
function navidadActiva() {
    return fechaArgentina().slice(5, 7) === '12';
}

// Convierte caramelos no usados en oro cuando el evento termina (31 de diciembre -> 1 de enero)
function procesarFinEventoNavidad() {
    const activaAhora = navidadActiva();
    if (navidadActivaAnterior === null) {
        navidadActivaAnterior = activaAhora;
        return;
    }
    if (navidadActivaAnterior && !activaAhora) {
        // El evento acaba de terminar (diciembre -> enero)
        console.log('[NAVIDAD] Evento terminado. Convirtiendo caramelos a oro y eliminando elementos navideños...');
        let totalCaramelos = 0;
        let totalOro = 0;
        for (const nombre in navidadDatos) {
            const d = navidadDatos[nombre];
            if (d && d.caramelos > 0) {
                const caramelos = d.caramelos;
                const oro = caramelos * NAVIDAD_CONFIG.CARAMELOS_A_ORO;
                totalCaramelos += caramelos;
                totalOro += oro;
                d.caramelos = 0;
                d.piezas = navidadPiezasVacias();
                d.regalosAbiertos = 0;
                // Agregar oro al inventario del jugador
                if (inventariosJugadores && inventariosJugadores[nombre]) {
                    if (!inventariosJugadores[nombre].oro) inventariosJugadores[nombre].oro = 0;
                    inventariosJugadores[nombre].oro += oro;
                }
                console.log(`[NAVIDAD] ${nombre}: ${caramelos} caramelos -> ${oro} oro`);
            }
        }
        // Eliminar cofres navideños
        const cofresEliminados = cofres.filter(c => c.tipo === 'navideno').length;
        cofres = cofres.filter(c => c.tipo !== 'navideno');
        console.log(`[NAVIDAD] ${cofresEliminados} cofres navideños eliminados`);
        
        guardarNavidad();
        guardarInventariosAtomico();
        console.log(`[NAVIDAD] Total convertido: ${totalCaramelos} caramelos -> ${totalOro} oro`);
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `🎄 El evento de Navidad ha terminado. ${totalCaramelos} caramelos fueron convertidos en ${totalOro} oro.` });
        io.emit('navidadTerminado', { activo: false });
    } else if (!navidadActivaAnterior && activaAhora) {
        // El evento acaba de empezar (enero -> diciembre)
        console.log('[NAVIDAD] Evento iniciado. Generando cofres navideños...');
        generarCofresNavidad();
        io.emit('navidadIniciado', { activo: true });
    }
    navidadActivaAnterior = activaAhora;
}
function navidadPiezasVacias() {
    return { gorro: 0, guante: 0, calcetin: 0 };
}
function navidadObtener(nombre) {
    if (!nombre) return null;
    if (!navidadDatos[nombre]) navidadDatos[nombre] = { caramelos: 0, piezas: navidadPiezasVacias(), regalosAbiertos: 0 };
    const d = navidadDatos[nombre];
    if (typeof d.caramelos !== 'number') d.caramelos = 0;
    if (!d.piezas || typeof d.piezas !== 'object') {
        d.piezas = navidadPiezasVacias();
        if (d.set && typeof d.set === 'object') {
            NAVIDAD_CONFIG.PIEZAS.forEach(p => {
                if (d.set[p] === true) d.piezas[p] = 1;
                else if (typeof d.set[p] === 'number' && d.set[p] > 0) d.piezas[p] = Math.floor(d.set[p]);
            });
        }
        delete d.set;
        delete d.setReclamado;
    }
    NAVIDAD_CONFIG.PIEZAS.forEach(p => {
        const n = Math.floor(Number(d.piezas[p]) || 0);
        d.piezas[p] = n > 0 ? n : 0;
    });
    return d;
}
function navidadRegaloPorId(id) {
    return NAVIDAD_CONFIG.REGALOS.find(r => r.id === id) || null;
}
function navidadPuedeComprar(d, regalo) {
    return NAVIDAD_CONFIG.PIEZAS.every(p => d.piezas[p] >= regalo.piezas);
}
function estadoNavidadJugador(nombre) {
    const d = navidadObtener(nombre);
    if (!d) return null;
    return {
        activo: navidadActiva(),
        caramelos: d.caramelos,
        piezas: { gorro: d.piezas.gorro, guante: d.piezas.guante, calcetin: d.piezas.calcetin },
        caramelosPorPieza: NAVIDAD_CONFIG.CARAMELOS_POR_PIEZA,
        puedeCanjear: d.caramelos >= NAVIDAD_CONFIG.CARAMELOS_POR_PIEZA,
        regalosAbiertos: d.regalosAbiertos || 0,
        regalos: NAVIDAD_CONFIG.REGALOS.map(r => ({
            id: r.id,
            nombre: r.nombre,
            piezas: r.piezas,
            loot: r.loot,
            puede: navidadPuedeComprar(d, r)
        }))
    };
}
function estadoNavidadSocket(socketId) {
    const j = players[socketId];
    if (!j) return null;
    return estadoNavidadJugador(j.name);
}
// Cada cofre suelta caramelos y 1 o 2 piezas al azar (gorro, guante o calcetín).
function abrirCofreNavidad(socketId) {
    const j = players[socketId];
    if (!j) return null;
    const d = navidadObtener(j.name);
    const caramelos = NAVIDAD_CONFIG.CARAMELOS_MIN + Math.floor(Math.random() * (NAVIDAD_CONFIG.CARAMELOS_MAX - NAVIDAD_CONFIG.CARAMELOS_MIN + 1));
    d.caramelos += caramelos;
    const ganadas = navidadPiezasVacias();
    const cantidad = NAVIDAD_CONFIG.PIEZAS_POR_COFRE_MIN + Math.floor(Math.random() * (NAVIDAD_CONFIG.PIEZAS_POR_COFRE_MAX - NAVIDAD_CONFIG.PIEZAS_POR_COFRE_MIN + 1));
    for (let i = 0; i < cantidad; i++) {
        const pieza = NAVIDAD_CONFIG.PIEZAS[Math.floor(Math.random() * NAVIDAD_CONFIG.PIEZAS.length)];
        d.piezas[pieza] += 1;
        ganadas[pieza] += 1;
    }
    guardarNavidad();
    return { caramelos, piezas: ganadas };
}
// Recompensa final del 24 de diciembre: último cofre navideño + 3 legendarias
//    (2 al azar del pool general + 1 exclusiva de la clase del jugador).
const NAVIDAD_FINAL_LEGENDARIAS = { AL_AZAR: 2, DE_CLASE: 1 };
function esDiaNavidadFinal() {
    // El 24 de diciembre, en hora real de Argentina (UTC-3)
    return fechaArgentina().slice(5) === '12-24';
}
function navidadLegendariasTodas() {
    const set = new Set();
    Object.values(LEGENDARIOS_POR_CLASE).forEach(pool => (pool || []).forEach(id => set.add(id)));
    return Array.from(set);
}
function recompensaNavidadFinal(socketId) {
    const j = players[socketId];
    if (!j) return null;
    // 1) El último cofre navideño (caramelos + 1-2 piezas)
    const cofre = abrirCofreNavidad(socketId);
    // 2) Elegir legendarias: N al azar del pool general + M exclusivas de la clase
    const elegidas = [];
    const todas = navidadLegendariasTodas();
    const tomar = (arr) => {
        if (!arr || !arr.length) return null;
        const disp = arr.filter(id => !elegidas.includes(id));
        const base = disp.length ? disp : arr;
        return base[Math.floor(Math.random() * base.length)];
    };
    for (let i = 0; i < NAVIDAD_FINAL_LEGENDARIAS.AL_AZAR; i++) {
        const id = tomar(todas);
        if (id) elegidas.push(id);
    }
    const poolClase = legendarioPoolDeClase(socketId);
    for (let i = 0; i < NAVIDAD_FINAL_LEGENDARIAS.DE_CLASE; i++) {
        const id = tomar(poolClase);
        if (id) elegidas.push(id);
    }
    // 3) Armar el payload de cada legendaria para entregarla al inventario del jugador
    const legendarios = elegidas.map(idBase => {
        const def = ITEMS_DATA[idBase];
        if (!def) return null;
        return {
            idBase: idBase,
            tipo: def.tipo,
            nombre: def.nombre,
            icono: def.icono,
            stats: Object.assign({}, def.stats || {}, {
                calidad: def.calidad || '',
                textoDorado: def.textoDorado || false,
                textoVerde: def.textoVerde || false,
                clasePermitida: def.clasePermitida || null
            })
        };
    }).filter(Boolean);
    guardarNavidad();
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} recibio la recompensa final de Navidad: cofre navideño + ${legendarios.length} legendarias` });
    return { caramelos: cofre ? cofre.caramelos : 0, piezas: cofre ? cofre.piezas : navidadPiezasVacias(), legendarios: legendarios };
}
// ================= FIN EVENTO NAVIDAD =================

// ═══════════════════════════════════════════════════════════════
// ═══ BORRADO TOTAL DE PERSISTENCIA POR NOMBRE ═══
// ═══════════════════════════════════════════════════════════════
// Elimina TODO rastro de un personaje (nombre, items, oro, progreso,
// ligas, pilares y eventos) de todas las estructuras persistentes.
// Se usa al ELIMINAR un personaje y al INICIAR una partida nueva, para
// garantizar que nunca queden registros sueltos ni se herede nada.
function guardarPersistenciaPorNombre() {
    try {
        escribirJsonAtomico(ACADEMIA_FILE, academiaPersistencia);
        const porNombre = {};
        for (let _sid in inventariosJugadores) {
            const _inv = inventariosJugadores[_sid];
            if (_inv && _inv._nombreJugador) porNombre[_inv._nombreJugador] = _inv;
        }
        escribirJsonAtomico(INVENTARIOS_FILE, porNombre);
        escribirJsonAtomico(LIGAS_FILE, ligas);
        escribirJsonAtomico(PILARES_FILE, pilares);
        guardarBaules();
        guardarRecompensas();
        guardarNavidad();
    } catch (e) {
        console.log('Error al guardar persistencia tras purga:', e.message);
    }
}

function purgarPersistenciaNombre(nombre, persistir) {
    if (!nombre) return false;
    const nombreLower = String(nombre).trim().toLowerCase();
    if (!nombreLower) return false;
    let hubo = false;

    // Academia: nivel, exp, stats, cristanite, oro de academia, magia
    for (let key in academiaPersistencia) {
        if (key.toLowerCase() === nombreLower) { delete academiaPersistencia[key]; hubo = true; }
    }
    // Baúl personal (items y oro guardados)
    for (let key in baulesJugadores) {
        if (key.toLowerCase() === nombreLower) { delete baulesJugadores[key]; hubo = true; }
    }
    // Inventario: items, equipamiento, materiales, oro (como item moneda)
    for (let sid in inventariosJugadores) {
        const inv = inventariosJugadores[sid];
        if (inv && inv._nombreJugador && inv._nombreJugador.toLowerCase() === nombreLower) {
            delete inventariosJugadores[sid]; hubo = true;
        }
    }
    // Ligas: quitar al miembro o disolver la liga si era el líder
    for (let lid in ligas) {
        const liga = ligas[lid];
        if (!liga || !Array.isArray(liga.miembrosNombres)) continue;
        const idx = liga.miembrosNombres.findIndex(n => n && n.toLowerCase() === nombreLower);
        if (idx !== -1) {
            const eraLider = liga.liderNombre && liga.liderNombre.toLowerCase() === nombreLower;
            if (eraLider) { delete ligas[lid]; }
            else { liga.miembros.splice(idx, 1); liga.miembrosNombres.splice(idx, 1); }
            hubo = true;
        }
    }
    // Pilares: liberar los que pertenecían al personaje
    pilares.forEach(p => {
        if (p.duenoNombre && p.duenoNombre.toLowerCase() === nombreLower) {
            p.duenoId = null; p.duenoNombre = null; p.duenoLigaId = null;
            p.hp = p.maxHp; p.ventanaRecuperacion = null;
            p.duenoOriginalId = null; p.duenoOriginalNombre = null;
            hubo = true;
        } else if (p.duenoOriginalNombre && p.duenoOriginalNombre.toLowerCase() === nombreLower) {
            p.duenoOriginalId = null; p.duenoOriginalNombre = null;
        }
    });
    // Recompensas diarias: racha, oro reclamado y pendientes
    for (let key in recompensasJugador) {
        if (key.toLowerCase() === nombreLower) { delete recompensasJugador[key]; hubo = true; }
    }
    // Evento Navidad: caramelos, piezas y regalos abiertos
    for (let key in navidadDatos) {
        if (key.toLowerCase() === nombreLower) { delete navidadDatos[key]; hubo = true; }
    }
    // Premios semanales pendientes
    if (premiosSemanales.pendientes && premiosSemanales.pendientes[nombreLower]) {
        delete premiosSemanales.pendientes[nombreLower]; hubo = true;
        guardarPremiosSemanales();
    }

    if (persistir !== false) guardarPersistenciaPorNombre();
    return hubo;
}

// Verificar fin del evento de navidad (cada hora)
setInterval(procesarFinEventoNavidad, 3600000);

// Guardar automaticamente cada 30 segundos
setInterval(() => {
    try {
        // ═══ NUEVO: volcar cristanite y academia de cada jugador conectado al archivo de persistencia ═══
for (let socketId in players) {
    const j = players[socketId];
    if (!j || !j.name) continue;
const _p = academiaPersistencia[j.name] || {}; academiaPersistencia[j.name] = { cristanite: Math.max(j.cristanite||0, _p.cristanite||0), academia: j.academia || _p.academia || { oro:0,hp:0,atkFis:0,atkMag:0,defFis:0,defMag:0 }, level: j.level||1, exp: j.exp||0, stats: j.stats||_p.stats||{}, magiaElegida: j.magiaElegida || _p.magiaElegida || null, honor: Math.max(j.honor||0, _p.honor||0), esqueletosMatados: Math.max(j.esqueletosMatados||0, _p.esqueletosMatados||0), clase: j.className || _p.clase || 'WARRIOR', poder: calcularPoderJugador(socketId) };
}
        (() => { const persistirInventariosPorNombre = {}; for (let _sid in inventariosJugadores) { const _inv = inventariosJugadores[_sid]; if (_inv && _inv._nombreJugador) persistirInventariosPorNombre[_inv._nombreJugador] = _inv; } escribirJsonAtomico(INVENTARIOS_FILE, persistirInventariosPorNombre); })();
        escribirJsonAtomico(PILARES_FILE, pilares);
        escribirJsonAtomico(LIGAS_FILE, ligas);
        escribirJsonAtomico(ACADEMIA_FILE, academiaPersistencia);
        guardarNavidad();
        guardarBaules();
        console.log('Guardado: ' + Object.keys(inventariosJugadores).length + ' inv, ' + pilares.length + ' pilares, ' + Object.keys(ligas).length + ' ligas, ' + Object.keys(academiaPersistencia).length + ' academias, ' + Object.keys(navidadDatos).length + ' navidad');
    } catch(e) {
        console.log('âšï¸ Error al guardar datos:', e.message);
    }
}, 10000);

let nextSkeletonId = 100;
let skillCooldowns = {};
let teams = {};
let playerTeam = {};
let invitacionesPendientes = {};
// ═══ SISTEMA DE DUELOS PVP ═══
let duelosPendientes = {};   // objetivoId -> { de: id, timestamp }
let duelosActivos = {};      // duelId -> { a: Set<playerId>, b: Set<playerId> }
let jugadorDuelo = {};       // playerId -> duelId
let contadorDuelo = 0;
let estadosAlterados = {};
let estadosCongelados = {};
let jugadoresEnMapa = {};
let esqueletosEnAuraSacrificio = {};

function mapaDeJugador(jugadorId) {
    return jugadoresEnMapa[jugadorId] || 'principal';
}

// ?ngel (Cl?rigo): probabilidad de ignorar un golpe (inmunidad breve) seg?n nivel de especialidad.
function angelBloqueaDano(jugadorId) {
    const j = players[jugadorId];
    if (!j || !j.isAlive) return false;
    const nivelAngel = Number(j.stats && j.stats.angel) || 0;
    if (nivelAngel <= 0) return false;
    const cfg = CONFIG.ANGEL || { DURACION_INMUNIDAD: 1000, COOLDOWN_INTERNO: 5000, PROB_POR_NIVEL: 0.0025, PROB_MAXIMA: 0.25 };
    const ahora = Date.now();
    if (j.angelInmuneHasta && ahora < j.angelInmuneHasta) return true; // ya est? absorbido durante la ventana de inmunidad
    if (j.angelUltimoUso && (ahora - j.angelUltimoUso) < cfg.COOLDOWN_INTERNO) return false;
    const prob = Math.min(cfg.PROB_MAXIMA, nivelAngel * cfg.PROB_POR_NIVEL);
    if (prob <= 0 || Math.random() >= prob) return false;
    j.angelUltimoUso = ahora;
    j.angelInmuneHasta = ahora + cfg.DURACION_INMUNIDAD;
    const pos = posicionDeJugador(jugadorId);
    io.to(jugadorId).emit('angelActivado', { jugadorId, x: pos.x, y: pos.y, mapa: mapaDeJugador(jugadorId), duracion: cfg.DURACION_INMUNIDAD });
    return true;
}

function posicionDeJugador(jugadorId, alternativa = null) {
    const j = players[jugadorId];
    if (!j) return alternativa;
    if (mapaDeJugador(jugadorId) === 'nevado') {
        return {
            x: Number.isFinite(j.nevadoX) ? j.nevadoX : (alternativa?.x ?? 1500),
            y: Number.isFinite(j.nevadoY) ? j.nevadoY : (alternativa?.y ?? 2700)
        };
    }
    return { x: j.x, y: j.y };
}

// ¿El jugador lleva un FAROL en el inventario? Se usa para que su luz nocturna
// se vea también en las pantallas de los demás jugadores (en cualquier mapa).
function jugadorTieneFarolServer(id) {
    const inv = inventariosJugadores[id];
    if (!inv || !Array.isArray(inv.items)) return false;
    return inv.items.some(it => it && it.tipo === 'farol');
}

// Recorre un mapa { idJugador: jugador } y le pega el campo `farol` a cada uno
// para que se transmita junto al resto de sus datos (currentPlayers, etc.).
function anotarFarolJugadores(mapaJugadores) {
    if (!mapaJugadores) return mapaJugadores;
    for (const id in mapaJugadores) {
        if (mapaJugadores[id]) mapaJugadores[id].farol = jugadorTieneFarolServer(id);
    }
    return mapaJugadores;
}

function estadoJugadorNevado(j) {
    const pos = posicionDeJugador(j.id);
    return {
        id: j.id,
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        dir: j.nevadoDir || 'Abajo',
        isMoving: false,
        hp: j.hp,
        maxHp: j.maxHp,
        mana: j.mana,
        maxMana: j.maxMana,
        className: j.className,
        class: j.class,
        name: j.name,
        isAlive: j.isAlive,
        armadura: (j.equipamiento && j.equipamiento.armadura) || null,
        auraVisible: j.className === 'CABALLERO' && !!sacrificioActivoServer[j.id],
        farol: jugadorTieneFarolServer(j.id),
        mapa: 'nevado'
    };
}

function cargarContraGolpe(jugador, dano) {
    if (!jugador || !tieneHachaLegendaria(jugador) || dano <= 0) return;
    jugador.contraGolpeContador = (jugador.contraGolpeContador || 0) + 1;
    jugador.contraGolpeDanioAcumulado = (jugador.contraGolpeDanioAcumulado || 0) + dano;
    if (jugador.contraGolpeContador >= 10) {
        jugador.contraGolpeBonus = Math.floor(jugador.contraGolpeDanioAcumulado * 0.15);
        jugador.contraGolpeCargado = true;
        io.emit('contraGolpeCargado', { playerId: jugador.id, mapa: mapaDeJugador(jugador.id) });
        jugador.contraGolpeContador = 0;
        jugador.contraGolpeDanioAcumulado = 0;
// [SPAM-ELIMINADO]         /* [SPAM] io.to(jugador.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Contra-golpe listo! +${jugador.contraGolpeBonus} de dano.` }); */
    }
}
// ═══ COFRES POR RAREZA + LLAVES ═══
const ITEMS_LLAVE = {
    llave_comun:      { id: 'llave_comun',      tipo: 'llave', nombre: 'Llave Común',      icono: 'llavecomun_img' },
    llave_poco_comun: { id: 'llave_poco_comun', tipo: 'llave', nombre: 'Llave Poco Común', icono: 'llavepococomun_img' },
    llave_raro:       { id: 'llave_raro',       tipo: 'llave', nombre: 'Llave Rara',       icono: 'llaveraro_img' },
    llave_legendario: { id: 'llave_legendario', tipo: 'llave', nombre: 'Llave Legendaria', icono: 'llavelegendario_img' }
};
const TIPOS_COFRE = {
    comun:      { nombre: 'Cofre Común',      llave: 'llave_comun',      aura: null,     peso: 70 },
    poco_comun: { nombre: 'Cofre Poco Común', llave: 'llave_poco_comun', aura: 0x44ff55, peso: 22 },
    raro:       { nombre: 'Cofre Raro',       llave: 'llave_raro',       aura: 0xaa44ff, peso: 6 },
    legendario: { nombre: 'Cofre Legendario', llave: 'llave_legendario', aura: 0xffd700, peso: 2 },
    navideno:   { nombre: 'Cofre Navideño',   llave: null,               aura: 0x33cc66, peso: 0 }
};
const CONFIG_COFRES = {
    CANTIDAD: { principal: 3, nevado: 2 },
    DISTANCIA_MINIMA: { principal: 850, nevado: 750 },
    MARGEN: 180,
    INTENTOS: 240,
    RESPAWN_TIME: 180000
};
function sortearTipoCofre() {
    const total = Object.values(TIPOS_COFRE).reduce((suma, tipo) => suma + tipo.peso, 0);
    let tirada = Math.random() * total;
    for (const [tipo, config] of Object.entries(TIPOS_COFRE)) {
        tirada -= config.peso;
        if (tirada < 0) return tipo;
    }
    return 'comun';
}
let nextCofreId = 1;
let cofres = [];
function elegirPosicionCofre(mapa, idIgnorar = null) {
    const distanciaMinima = CONFIG_COFRES.DISTANCIA_MINIMA[mapa] || CONFIG_COFRES.DISTANCIA_MINIMA.principal;
    const margen = CONFIG_COFRES.MARGEN;
    const posicionLibre = (x, y) => !cofres.some(cf =>
        cf.id !== idIgnorar && (cf.mapa || 'principal') === mapa &&
        Math.hypot(cf.x - x, cf.y - y) < distanciaMinima
    );
    for (let intento = 0; intento < CONFIG_COFRES.INTENTOS; intento++) {
        const x = margen + Math.random() * (3000 - margen * 2);
        const y = margen + Math.random() * (3000 - margen * 2);
        if (posicionLibre(x, y)) return { x, y };
    }
    for (let y = 200; y <= 2800; y += 200) {
        for (let x = 200; x <= 2800; x += 200) {
            if (posicionLibre(x, y)) return { x, y };
        }
    }
    return null;
}
function crearCofre(mapa, tipo, x, y) {
    return { id: `cofre_${nextCofreId++}`, tipo, x, y, abierto: false, mapa };
}
function generarCofresIniciales() {
    for (const mapa of ['principal', 'nevado']) {
        const cantidad = CONFIG_COFRES.CANTIDAD[mapa];
        for (let i = 0; i < cantidad; i++) {
            const pos = elegirPosicionCofre(mapa);
            if (pos) cofres.push(crearCofre(mapa, sortearTipoCofre(), pos.x, pos.y));
        }
    }
}
function datosCofre(cf) {
    return { id: cf.id, tipo: cf.tipo, x: cf.x, y: cf.y, abierto: cf.abierto, mapa: cf.mapa || 'principal' };
}
function reubicarCofre(cf) {
    const pos = elegirPosicionCofre(cf.mapa || 'principal', cf.id);
    if (pos) { cf.x = pos.x; cf.y = pos.y; }
}
generarCofresIniciales();
// Cofres navideños exclusivos del nevado (no entren al sorteo por rareza)
function generarCofresNavidad() {
    if (!navidadActiva()) return;
    for (let i = 0; i < NAVIDAD_CONFIG.CANTIDAD_COFRES; i++) {
        const pos = elegirPosicionCofre('nevado');
        if (pos) cofres.push(crearCofre('nevado', 'navideno', pos.x, pos.y));
    }
}
// Solo generar cofres navideños si el evento está activo al iniciar el servidor
if (navidadActiva()) {
    generarCofresNavidad();
} else {
    // Eliminar cofres navideños existentes si el evento no está activo
    const cofresEliminados = cofres.filter(c => c.tipo === 'navideno').length;
    if (cofresEliminados > 0) {
        cofres = cofres.filter(c => c.tipo !== 'navideno');
        console.log(`[NAVIDAD] ${cofresEliminados} cofres navideños eliminados al iniciar servidor (evento inactivo)`);
    }
}
let sacrificioActivoServer = {};
let cubrirseEscudoActivoServer = {}; // playerId -> true cuando está cubriéndose con escudo
let invocadores = [];
let nextInvocadorId = 1;

// ═══ NUEVO: tope de especialidades ═══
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

// ═══════════════════════════════════════════════════════════════
function getDistance(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
function rectanguloColisiona(r1, r2) { return !(r1.x + r1.w < r2.x || r1.x > r2.x + r2.w || r1.y + r1.h < r2.y || r1.y > r2.y + r2.h); }

function getValorEspecialidad(jugadorId, stat) {
    const j = players[jugadorId];
    if (!j || !j.stats) return 0;
    const nivel = nivelEspecialidadJugador(jugadorId, stat);
    if (nivel <= 0) return 0;

    switch (stat) {
        // ═══ Clerigo ═══
        case 'juicio':       return nivel * 0.5;
        case 'templanza':    return nivel * 1;
        case 'fe':           return nivel * 0.005;
        case 'atqLuz':       return nivel * 1;
        case 'atqRayo':      return nivel * 1;
        case 'angel':        return nivel * 0.0025;
        case 'virtuoso':     return nivel * 1;
        case 'bendito':      return nivel * 1;

        // ═══ Genericas ═══
        case 'corte':        return nivel * 0.005;
        case 'regeneracion': return nivel * 0.0005;
        case 'destreza':     return nivel * 0.0025;
        case 'brutalidad':   return nivel * 0.005;
        case 'actoFugaz':    return nivel * 0.0025;
        case 'sacrificio':   return nivel * 1;
        case 'furia':        return nivel * 0.005;
        case 'critico':      return nivel * 0.0025;
        case 'legion':       return nivel * 0.0025;

        // ═══ Ilusionista ═══
        case 'maestroSenuelos':      return nivel;
        case 'hipnotizador':         return nivel;
        case 'tejedorSombras':       return nivel;
        case 'embaucador':           return nivel;
        case 'arquitectoEspejismos': return nivel;

        // ═══ Elementales (ATAQUE) — ×5 por nivel ═══
        case 'atqFuego':     return nivel * 5;
        case 'atqAgua':      return nivel * 5;
        case 'atqViento':    return nivel * 5;
        case 'atqTierra':    return nivel * 5;
        case 'atqOscuridad': return nivel * 5;
        // ═══ Elementales (DEFENSA) — sin cambios ═══
        case 'defFuego':     return nivel * 1;
        case 'defAgua':      return nivel * 1;
        case 'defViento':    return nivel * 1;
        case 'defRayo':      return nivel * 1;
        case 'defLuz':       return nivel * 1;
        case 'defOscuridad': return nivel * 1;

        default:             return nivel;
    }
}

// ═══════════════════════════════════════════════════════════════
// ═══ ACADEMIA: Bonus de stats ═══
// ═══════════════════════════════════════════════════════════════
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
// ═══════════════════════════════════════════════════════════════
// FIX HP/MANA — Helper central que recalcula maxHp/maxMana
//    SIEMPRE con academia + buff de pilar. Llamarlo antes de
//    cualquier clamp, curacion o emision de stats.
// ═══════════════════════════════════════════════════════════════
function recalcularMaxHp(jugadorId) {
    const j = players[jugadorId];
    if (!j) return;

    const bonusAc = aplicarBonusAcademia(jugadorId);
    const bonusTitulo = aplicarBonusTitulo(jugadorId);
    const hpBase = (j.className === 'BARBARO' ? 800
                  : (j.className === 'MAGO' || j.className === 'NECROMANCER' ? 300 : (j.className === 'CABALLERO' ? 1000 : (j.className === 'ILUSIONISTA' ? 420 : 500))))
                  + ((j.stats?.vitalidad || 0) * 10)
                  + (bonusAc.hp || 0)
                  + (bonusTitulo.hp || 0);

    const buffVida = obtenerBuffPilarJugador(jugadorId, 'vida');
    j.maxHp = Math.floor(hpBase * (1 + buffVida));
    if (j.hp > j.maxHp) j.hp = j.maxHp;

    // FIX: j.class para MAGO/NECRO es 'mago_sprite'/'necromancer_sprite' (claves inexistentes).
    // Probar primero j.class, luego j.className.toLowerCase(), luego warrior.
    const claseKeyBs = (j.className || '').toLowerCase();
    const bs = CONFIG.PLAYER.BASE_STATS[j.class] || CONFIG.PLAYER.BASE_STATS[claseKeyBs] || CONFIG.PLAYER.BASE_STATS.warrior;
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

// ═══════════════════════════════════════════════════════════════
// SETS DE ARMADURA (Grupo 1) — bonus autoritativos del servidor.
// El cliente ya valida la clase; acá solo se agregan los bonus de 3 piezas
// y se marca qué sets están completos (pasivas).
// ═══════════════════════════════════════════════════════════════
const SETS_BONUS_SERVIDOR = {
    underflame:        { atkMagicoPct: 15, defMagicaPct: 15, defFuego: 80, defRayo: 80, defAgua: -80 },
    sobrehuesos:       { atkOscuridadPct: 15, defMagicaPct: 15, defOscuridad: 80, defAgua: 50, defLuz: -80 },
    jardindelinocente: { hpPct: 15, manaPct: 15 },
    manosligeras:      { criticoPct: 15, velAtaquePct: 10, esquivarPct: 15 },
    frenesi:           { defFisicaPct: 15, atkFisicoPct: 15, defMagicaPct: -15, danoCortePct: 15 },
    armaduraconpinches:{ hpPct: 15, defMagicaPct: 10, aguantePct: 5 },
    reflectmomentum:   { defMagicaPct: 15, defFisicaPct: 15, defElementalesPct: 5, hpPct: 20 }
};
const SETS_SLOTS_SERVIDOR = ['cabeza', 'pecho', 'guantes', 'piernas', 'pies'];
const SETS_TIPO_POR_SLOT_SERVIDOR = { cabeza: 'cabeza', pecho: 'armadura', guantes: 'guantes', piernas: 'piernas', pies: 'pies' };

function bonusSetsJugador(playerId) {
    const j = players[playerId];
    const inv = inventariosJugadores[playerId];
    const acc = { atkFisicoPct: 0, atkMagicoPct: 0, atkOscuridadPct: 0, defFisicaPct: 0, defMagicaPct: 0, hpPct: 0, manaPct: 0, aguantePct: 0, defElementalesPct: 0,
        defFuego: 0, defAgua: 0, defViento: 0, defRayo: 0, defLuz: 0, defOscuridad: 0, pasivasSet: [] };
    if (!j || !inv || !inv.items) return acc;
    const cuenta = {};
    SETS_SLOTS_SERVIDOR.forEach(slotKey => {
        const tipo = SETS_TIPO_POR_SLOT_SERVIDOR[slotKey];
        const idItem = j.equipamiento && j.equipamiento[tipo];
        if (!idItem) return;
        const it = inv.items.find(i => i.id === idItem);
        if (!it) return;
        const idBase = it.idBase || it.id || '';
        if (idBase.indexOf('set_') !== 0) return;
        const info = /^set_([a-zA-Z]+)_([a-z]+)_([a-z]+)$/.exec(idBase);
        if (!info) return;
        const key = info[1] + '|' + info[2];
        if (!cuenta[key]) cuenta[key] = { setId: info[1], n: 0 };
        cuenta[key].n++;
    });
    for (const k in cuenta) {
        const c = cuenta[k];
        if (c.n < 3) continue;
        const b = SETS_BONUS_SERVIDOR[c.setId];
        if (!b) continue;
        for (const p in b) { if (p in acc) acc[p] += b[p]; }
        if (c.n >= 5) acc.pasivasSet.push(c.setId);
    }
    return acc;
}

// ═══════════════════════════════════════════════════════════════
// PASIVAS DE SET — GRUPO 1 (activación automática por proc)
// ═══════════════════════════════════════════════════════════════
const SETS_PASIVA_ID_POR_SETID = {
    underflame: 'alientoDemoniaco',
    sobrehuesos: 'alimentoDePila',
    jardindelinocente: 'jardinDelInocente',
    manosligeras: 'manosLigeras',
    frenesi: 'frenesi',
    armaduraconpinches: 'armaduraConPinches',
    reflectmomentum: 'reflectMomentum'
};
const SETS_PASIVA_NOMBRE = {
    alientoDemoniaco: 'Aliento Demoníaco', alimentoDePila: 'Alimento de Pila', jardinDelInocente: 'Jardín del Inocente',
    manosLigeras: 'Manos Ligeras', frenesi: 'Frenesí', armaduraConPinches: 'Armadura con Pinches', reflectMomentum: 'Reflect Momentum'
};
const setsPasivasEstado = {};      // playerId -> estado temporal de las pasivas
let aurasFrioNecro = [];           // auras de Alimento de Pila activas {x, y}

function estadoPasivas(id) {
    if (!setsPasivasEstado[id]) setsPasivasEstado[id] = {
        frenesiFin: 0, frenesiCd: 0, manosFin: 0, manosCd: 0,
        reflectCarga: 0, reflectFin: 0, reflectCd: 0, reflectUltimoHechizo: null,
        jardinFin: 0, jardinCurados: null,
        alimentoFin: 0, alimentoCd: 0
    };
    return setsPasivasEstado[id];
}
function pasivaSetActiva(playerId, pasivaId) {
    const bs = bonusSetsJugador(playerId);
    if (!bs || !bs.pasivasSet || !bs.pasivasSet.length) return false;
    return bs.pasivasSet.some(sid => SETS_PASIVA_ID_POR_SETID[sid] === pasivaId);
}
function anunciarPasiva(playerId, pasivaId, durMs, extra) {
    const j = players[playerId];
    if (!j) return;
    const est = estadoPasivas(playerId);
    const ahora = Date.now();
    const avisoKey = '_av_' + pasivaId;
    if (ahora - (est[avisoKey] || 0) > 1200) {
        est[avisoKey] = ahora;
        const nombre = SETS_PASIVA_NOMBRE[pasivaId] || pasivaId;
        io.to(playerId).emit('chatMessage', { type: 'system', name: 'Set', msg: `${nombre}${durMs ? ` (${Math.round(durMs / 1000)}s)` : ''}` });
    }
    io.emit('pasivaSetActivada', Object.assign({ jugadorId: playerId, pasiva: pasivaId, nombre: SETS_PASIVA_NOMBRE[pasivaId] || pasivaId, durMs: durMs || 0, x: j.x, y: j.y, mapa: mapaDeJugador(playerId) }, extra || {}));
}
// Aplica daño devuelto a un atacante (esqueleto/invocador/demonlord/jugador).
function aplicarDanoReflejado(atacanteId, dano, victimaId) {
    dano = Math.floor(dano);
    if (dano <= 0 || !atacanteId) return;
    if (atacanteId === 'demonlord') {
        if (demonlord && demonlord.isAlive) { if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - dano); io.emit('enemyDamaged', { id: 'demonlord', x: Math.round(demonlord.x), y: Math.round(demonlord.y), dmg: dano, hp: demonlord.hp, maxHp: demonlord.maxHp }); morirDemonlord(victimaId); }
        return;
    }
    const esq = esqueletos.find(e => e.id === atacanteId && e.isAlive);
    if (esq) { daniarEsqueleto(esq, victimaId, dano, 'fuego'); return; }
    const ele = elementales.find(e => e.id === atacanteId && e.isAlive);
    if (ele) {
        ele.hp = Math.max(0, ele.hp - dano);
        io.emit('elementalDamaged', { id: ele.id, x: Math.round(ele.x), y: Math.round(ele.y), dmg: dano, hp: ele.hp, maxHp: ele.maxHp, mapa: mapaEstadoElemental(ele) });
        if (ele.hp <= 0) matarElemental(ele, victimaId);
        return;
    }
    const inv = invocadores.find(i => i.id === atacanteId && i.isAlive);
    if (inv) { daniarInvocador(inv.id, dano, victimaId); return; }
    const p = players[atacanteId];
    if (p && p.isAlive) {
        p.hp = Math.max(0, p.hp - dano); emitirStatsJugador(atacanteId);
        if (p.hp <= 0) {
            p.isAlive = false;
            emitirPlayerDeath(atacanteId, p, { asesinoId: victimaId });
            if (victimaId && players[victimaId] && victimaId !== atacanteId) sumarHonorJugador(victimaId, HONOR_POR_PVP);
            setTimeout(() => revivirJugador(atacanteId), CONFIG.PLAYER.RESPAWN_TIME);
        }
    }
}

// Probabilidad de que una muerte letal/crítica sea una explosión (debe coincidir con PROB_EXPLOSION_MUERTE del cliente)
const PROB_EXPLOSION_MUERTE_SERVER = 0.35;
// Función helper para emitir playerDeath con información de letalidad/crítico.
// esExplosion se decide UNA vez aquí en el servidor para que todos los clientes vean el mismo tipo de muerte.
function emitirPlayerDeath(jugadorId, jugador, opciones = {}) {
    const esLetalOCritica = opciones.esCritico || opciones.letal || false;
    const esExplosion = esLetalOCritica && Math.random() < PROB_EXPLOSION_MUERTE_SERVER;
    const modoMuerte = opciones.modoMuerte || null; // 'incinerado', 'explotar', 'arrastrar'
    io.emit('playerDeath', {
        id: jugadorId,
        name: jugador.name,
        esLetalOCritica: esLetalOCritica,
        esExplosion: esExplosion,
        modoMuerte: modoMuerte,
        asesinoId: opciones.asesinoId || null,
        asesinoDemonlord: opciones.asesinoDemonlord || false,
        nevado: opciones.nevado || false,
        mapa: opciones.mapa || 'principal'
    });
}
// ¿El jugador tiene equipada el Arpa del Espejismo Legendaria (arpaleg)?
function tieneArpaEspejismoLegendaria(jugadorId) {
    const j = players[jugadorId];
    if (!j || !j.equipamiento || !j.equipamiento.arma) return false;
    const inv = inventariosJugadores[jugadorId];
    if (!inv || !Array.isArray(inv.items)) return false;
    const arma = inv.items.find(i => i.id === j.equipamiento.arma);
    return !!(arma && (arma.idBase === 'arpaleg' || (arma.tipo === 'arpa' && /leg/i.test(arma.idBase || arma.id || ''))));
}
// Punto donde brota el espejo reflejado: justo delante del jugador, mirando al agresor.
function puntoEspejoReflejo(jugadorId, atacanteId) {
    const jp = posicionDeJugador(jugadorId);
    if (!jp) return null;
    let ap = players[atacanteId] ? posicionDeJugador(atacanteId) : posicionEnemigoPorId(atacanteId);
    if (!ap || (ap.x === 0 && ap.y === 0)) return null;
    const ang = Math.atan2(ap.y - jp.y, ap.x - jp.x);
    return { mx: Math.round(jp.x + Math.cos(ang) * 26), my: Math.round(jp.y + Math.sin(ang) * 26), ang: ang };
}
// ═══ ARPA DEL ESPEJO LEGENDARIA: espejo-muro canalizado (mantener apretado el ataque básico) ═══
// El Ilusionista alza un espejo delante suyo que absorbe los golpes a cambio de maná. Cada golpe
// cubierto cuesta un % MAYOR del maná máximo (escala exagerada). Si no le alcanza el maná, el espejo
// se rompe. Los enemigos SIEMPRE ven al Ilusionista: se acercan hasta el espejo, no lo atraviesan y
// lo golpean (el espejo absorbe el golpe gastando maná).
const ESPEJO_MURO_COSTO_BASE = 0.12;   // 12% del maná máximo por el primer golpe cubierto
const ESPEJO_MURO_COSTO_ESCALA = 1.8;  // cada golpe extra cuesta 1.8x del anterior (escala exagerada)
const ESPEJO_MURO_RADIO = 15;          // radio de choque físico del espejo (los enemigos se le pegan, no lo atraviesan)
const ESPEJO_MURO_DIST = 30;           // distancia del espejo por delante del jugador
function dirVectorEspejo(dir) {
    switch (dir) {
        case 'Derecha': return { x: 1, y: 0 };
        case 'Izquierda': return { x: -1, y: 0 };
        case 'Arriba': return { x: 0, y: -1 };
        default: return { x: 0, y: 1 };
    }
}
function crearEspejoMuro(jugadorId, dir) {
    const j = players[jugadorId];
    if (!j || !j.isAlive) return false;
    if (j.className !== 'ILUSIONISTA' || !tieneArpaEspejismoLegendaria(jugadorId)) return false;
    // Sin maná para cubrir al menos el primer golpe, el espejo no puede alzarse.
    const costoInicial = Math.max(1, Math.floor((j.maxMana || 100) * ESPEJO_MURO_COSTO_BASE));
    if ((j.mana || 0) < costoInicial) {
        io.to(jugadorId).emit('ilusionistaEspejoMuroSinMana', { jugadorId: jugadorId, costo: costoInicial });
        return false;
    }
    const d = dir || j.dir || 'Abajo';
    const v = dirVectorEspejo(d);
    const pos = posicionDeJugador(jugadorId);
    const x = Math.round(pos.x + v.x * ESPEJO_MURO_DIST);
    const y = Math.round(pos.y + v.y * ESPEJO_MURO_DIST);
    j.espejoMuro = { activo: true, x, y, dir: d, golpes: 0, mapa: mapaDeJugador(jugadorId) };
    io.emit('ilusionistaEspejoMuroSpawn', { jugadorId: jugadorId, x, y, dir: d, mapa: j.espejoMuro.mapa });
    return true;
}
function romperEspejoMuro(jugadorId, razon) {
    const j = players[jugadorId];
    if (!j || !j.espejoMuro) return;
    const em = j.espejoMuro;
    j.espejoMuro = null;
    io.emit('ilusionistaEspejoMuroRoto', { jugadorId: jugadorId, x: em.x, y: em.y, dir: em.dir, mapa: em.mapa, razon: razon || 'roto' });
}
// Intenta bloquear un golpe entrante con el espejo-muro. Devuelve true si lo absorbió (sin daño).
function intentarBloqueoEspejoMuro(jugadorId) {
    const j = players[jugadorId];
    if (!j || !j.isAlive) return false;
    const em = j.espejoMuro;
    if (!em || !em.activo) return false;
    const maxMana = j.maxMana || 100;
    const pct = ESPEJO_MURO_COSTO_BASE * Math.pow(ESPEJO_MURO_COSTO_ESCALA, em.golpes);
    const costo = Math.max(1, Math.floor(maxMana * pct));
    if ((j.mana || 0) < costo) { romperEspejoMuro(jugadorId, 'sinMana'); return false; }
    j.mana = Math.max(0, j.mana - costo);
    em.golpes++;
    emitirStatsJugador(jugadorId);
    io.emit('ilusionistaEspejoMuroBloqueo', { jugadorId: jugadorId, x: em.x, y: em.y, dir: em.dir, golpes: em.golpes, costo: costo, pct: Math.round(pct * 100), mapa: em.mapa });
    return true;
}
// ¿La posición (x,y) choca con algún espejo-muro activo? (barrera física: los enemigos se acercan pero no pasan)
function colisionaConEspejoMuro(x, y, radio = 0, mapa = 'principal') {
    for (const id in players) {
        const em = players[id] && players[id].espejoMuro;
        if (em && em.activo && (em.mapa || 'principal') === mapa) {
            if (Math.hypot(em.x - x, em.y - y) <= ESPEJO_MURO_RADIO + radio) return true;
        }
    }
    return false;
}
// Devuelve el espejo-muro cercano a un enemigo si está "cortándole el paso" hacia su objetivo
// (el espejo queda entre el enemigo y el jugador). Solo para enemigos hostiles.
function espejoMuroCercaDeEnemigo(e, radio = 60, objetivoId = null) {
    if (!e || e.isAlly) return null;
    const mapa = e.mapa || 'principal';
    let mejor = null;
    for (const id in players) {
        const em = players[id] && players[id].espejoMuro;
        if (!em || !em.activo || (em.mapa || 'principal') !== mapa) continue;
        const d = Math.hypot(em.x - e.x, em.y - e.y);
        if (d > radio) continue;
        // El espejo solo frena si está antes que el jugador objetivo (es decir, entre ambos).
        if (objetivoId && players[objetivoId]) {
            const pj = players[objetivoId];
            if (d >= Math.hypot(pj.x - e.x, pj.y - e.y)) continue;
        }
        if (!mejor || d < mejor.dist) mejor = { jugadorId: id, em: em, dist: d };
    }
    return mejor;
}
// Pasivas defensivas: se aplican al recibir daño. Devuelve el daño (posiblemente reducido).
function aplicarPasivasDefensivasSet(jugadorId, atacanteId, dano, tipo) {
    const j = players[jugadorId];
    if (!j || dano <= 0) return dano;
    const est = estadoPasivas(jugadorId);
    const ahora = Date.now();
    // Bárbaro/Caballero — Reflect Momentum: absorbe hechizos y los devuelve.
    if (tipo === 'magico' && (j.className === 'BARBARO' || j.className === 'CABALLERO') && pasivaSetActiva(jugadorId, 'reflectMomentum')) {
        // Activar el estado de Reflect Momentum si no está activo y cooldown terminó
        if (ahora >= est.reflectFin && ahora >= est.reflectCd) {
            est.reflectFin = ahora + 10000; // 10 segundos de duración
            est.reflectCd = ahora + 25000; // 15 segundos de cooldown (10s activo + 15s espera)
            est.reflectUltimoHechizo = null;
            anunciarPasiva(jugadorId, 'reflectMomentum', 10000);
            io.emit('reflectMomentumActivado', { jugadorId: jugadorId, x: j.x, y: j.y, mapa: mapaDeJugador(jugadorId) });
        }
        // Si está activo, absorber el hechizo y devolverlo
        if (ahora < est.reflectFin) {
            // Guardar información del hechizo para devolverlo
            est.reflectUltimoHechizo = {
                dano: dano,
                atacanteId: atacanteId,
                elemento: 'magico' // Por defecto, se podría expandir con más info del hechizo
            };
            // Absorber todo el daño
            dano = 0;
            // Efecto visual de absorción
            io.emit('reflectMomentumAbsorber', { jugadorId: jugadorId, atacanteId: atacanteId });
            // Devolver el hechizo inmediatamente al atacante
            if (atacanteId) {
                // Efecto visual de expulsión
                io.emit('reflectMomentumExpulsar', { jugadorId: jugadorId, atacanteId: atacanteId, dano: est.reflectUltimoHechizo.dano });
                // Aplicar daño al atacante
                aplicarDanoReflejado(atacanteId, est.reflectUltimoHechizo.dano, jugadorId);
                anunciarPasiva(jugadorId, 'reflectMomentum', 0, { devuelto: est.reflectUltimoHechizo.dano });
            }
        }
    }
    // Mago — Aliento Demoníaco: 10% prob. absorbe parte y devuelve fuego al atacante.
    if (pasivaSetActiva(jugadorId, 'alientoDemoniaco') && Math.random() < 0.10) {
        const absorbe = Math.max(1, Math.floor(dano * 0.4));
        dano = Math.max(0, dano - absorbe);
        if (atacanteId) aplicarDanoReflejado(atacanteId, absorbe, jugadorId);
        anunciarPasiva(jugadorId, 'alientoDemoniaco', 0, { absorbe: absorbe });
    }
    // Caballero — Armadura con Pinches: el atacante cuerpo a cuerpo recibe 15%.
    if (tipo === 'fisico' && atacanteId && pasivaSetActiva(jugadorId, 'armaduraConPinches')) {
        const pinchos = Math.floor(dano * 0.15);
        if (pinchos > 0) { aplicarDanoReflejado(atacanteId, pinchos, jugadorId); anunciarPasiva(jugadorId, 'armaduraConPinches', 0, { pinchos: pinchos }); }
    }
    // Clérigo — Jardín del Inocente: 15% prob. al recibir daño genera el área de luz.
    if (pasivaSetActiva(jugadorId, 'jardinDelInocente') && ahora >= est.jardinFin && Math.random() < 0.15) {
        activarJardinDelInocente(jugadorId);
    }
    // Ilusionista — Arpa del Espejismo Legendaria: 10% al recibir daño brota un espejo sutil
    // delante del jugador (mirando al agresor) y le devuelve (refleja) el daño.
    if (atacanteId && atacanteId !== jugadorId && Math.random() < 0.10 && tieneArpaEspejismoLegendaria(jugadorId)) {
        const devuelto = Math.max(1, Math.floor(dano));
        aplicarDanoReflejado(atacanteId, devuelto, jugadorId);
        const p = puntoEspejoReflejo(jugadorId, atacanteId);
        io.emit('ilusionistaEspejoReflect', Object.assign({
            jugadorId: jugadorId, atacanteId: atacanteId, x: j.x, y: j.y, dano: devuelto, mapa: mapaDeJugador(jugadorId)
        }, p || {}));
    }
    return dano;
}
// Pasivas ofensivas: se aplican al atacar. Devuelve el daño (posiblemente aumentado).
function aplicarPasivasOfensivasSet(atacanteId, dano) {
    const j = players[atacanteId];
    if (!j) return dano;
    const est = estadoPasivas(atacanteId);
    const ahora = Date.now();
    // Guerrero — Frenesí: proc al atacar, 10s de +daño y velocidad a cambio de defensa.
    if ((j.className === 'WARRIOR' || j.className === 'BARBARO') && pasivaSetActiva(atacanteId, 'frenesi')) {
        if (ahora >= est.frenesiFin && ahora >= est.frenesiCd) { est.frenesiFin = ahora + 10000; est.frenesiCd = ahora + 25000; anunciarPasiva(atacanteId, 'frenesi', 10000); }
        if (ahora < est.frenesiFin) dano = Math.floor(dano * 1.5);
    }
    // Cazador — Manos Ligeras: proc al atacar, 10s de +50% velocidad de ataque básico.
    if (j.className === 'CAZADOR' && pasivaSetActiva(atacanteId, 'manosLigeras')) {
        if (ahora >= est.manosFin && ahora >= est.manosCd) { est.manosFin = ahora + 10000; est.manosCd = ahora + 20000; anunciarPasiva(atacanteId, 'manosLigeras', 10000); }
    }
    // Reflect Momentum ya no usa la parte ofensiva (se absorbe y devuelve al recibir daño)
    return dano;
}
// Clérigo — Jardín del Inocente: activa el área de luz 10s.
function activarJardinDelInocente(jugadorId) {
    const j = players[jugadorId];
    if (!j) return;
    const est = estadoPasivas(jugadorId);
    const durMs = 10000, radio = 180;
    est.jardinFin = Date.now() + durMs;
    est.jardinCurados = new Set();
    anunciarPasiva(jugadorId, 'jardinDelInocente', durMs, { radio: radio });
    setTimeout(() => {
        const pos = posicionDeJugador(jugadorId);
        const teamId = playerTeam[jugadorId];
        const miembros = (teamId && teams[teamId]) ? teams[teamId].miembros.slice() : [jugadorId];
        if (!miembros.includes(jugadorId)) miembros.push(jugadorId);
        miembros.forEach(m => {
            const pm = players[m];
            if (!pm || !pm.isAlive || mapaDeJugador(m) !== mapaDeJugador(jugadorId)) return;
            const ppos = posicionDeJugador(m);
            if (getDistance(pos.x, pos.y, ppos.x, ppos.y) <= radio) {
                const cura = Math.floor((pm.maxHp || 500) * 0.15);
                pm.hp = Math.min(pm.maxHp, pm.hp + cura); emitirStatsJugador(m);
                // Emitir a todos para que todos vean el texto de curación del Jardín del Inocente
                io.emit('mostrarTextoCuracion', { x: ppos.x, y: ppos.y - 50, texto: `+${cura}`, color: '#ffe680', size: '22px' });
            }
        });
        io.emit('jardinInocenteFin', { jugadorId: jugadorId });
    }, durMs);
}
// Tick periódico (1s): activa Alimento de Pila y revive aliados con Jardín del Inocente.
function tickPasivasSet() {
    const ahora = Date.now();
    // Registrar esqueletos muertos recientes como "pila" (30s).
    esqueletos.forEach(e => {
        if (!e.isAlive && !(e._muertoHasta > ahora)) { e._muertoHasta = ahora + 30000; e._muertoX = e.x; e._muertoY = e.y; }
        else if (e.isAlive) e._muertoHasta = 0;
    });
    // Alimento de Pila: necro con 5+ muertos cerca genera aura de frío.
    aurasFrioNecro = [];
    Object.keys(players).forEach(pid => {
        const j = players[pid];
        if (!j || j.className !== 'NECROMANCER' || !j.isAlive) return;
        const est = estadoPasivas(pid);
        if (ahora < est.alimentoFin) aurasFrioNecro.push(posicionDeJugador(pid));
        if (!pasivaSetActiva(pid, 'alimentoDePila') || ahora < est.alimentoFin || ahora < est.alimentoCd) return;
        const pos = posicionDeJugador(pid);
        let n = 0;
        esqueletos.forEach(e => { if (e._muertoHasta > ahora && getDistance(pos.x, pos.y, e._muertoX, e._muertoY) <= 220) n++; });
        if (n >= 5) { est.alimentoFin = ahora + 10000; est.alimentoCd = ahora + 30000; aurasFrioNecro.push(pos); anunciarPasiva(pid, 'alimentoDePila', 10000, { radio: 220 }); }
    });
    // Jardín del Inocente: revive (1 vez) a los aliados caídos dentro del área activa.
    Object.keys(setsPasivasEstado).forEach(pid => {
        const est = setsPasivasEstado[pid];
        if (!est || !est.jardinCurados || ahora >= est.jardinFin) return;
        const j = players[pid];
        if (!j || mapaDeJugador(pid) !== 'principal') return;
        const pos = posicionDeJugador(pid);
        const teamId = playerTeam[pid];
        const miembros = (teamId && teams[teamId]) ? teams[teamId].miembros.slice() : [pid];
        if (!miembros.includes(pid)) miembros.push(pid);
        miembros.forEach(m => {
            const pm = players[m];
            if (!pm || pm.isAlive || est.jardinCurados.has(m) || mapaDeJugador(m) !== 'principal') return;
            const ppos = posicionDeJugador(m);
            if (getDistance(pos.x, pos.y, ppos.x, ppos.y) <= 180) {
                est.jardinCurados.add(m);
                pm.isAlive = true; pm.hp = Math.max(1, Math.floor((pm.maxHp || 500) * 0.5)); emitirStatsJugador(m);

                // FIX: Cancelar sacrificio al revivir por Jardin del Inocente
                if (sacrificioActivoServer[m]) {
                    sacrificioActivoServer[m] = false;
                    io.emit('auraCaballeroUpdate', { id: m, visible: false, x: ppos.x, y: ppos.y, scale: 1.5, alpha: 0.7, mapa: mapaDeJugador(m) });
                }

                io.emit('jardinRevive', { jugadorId: pid, reviveId: m, x: ppos.x, y: ppos.y, mapa: mapaDeJugador(m) });
// [SPAM-ELIMINADO]                 /* [SPAM] io.to(m).emit('chatMessage', { type: 'system', name: 'Set', msg: 'Jardín del Inocente: reviviste dentro del área' }); */
            }
        });
    });
}
setInterval(tickPasivasSet, 1000);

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
        const slotsDef = ['cabeza', 'pecho', 'armadura', 'piernas', 'pies', 'guantes', 'escudo', 'arma'];
        for (const slotKey of slotsDef) {
            const idEq = j.equipamiento?.[slotKey];
            if (!idEq) continue;
            const item = inv.items.find(it => it.id === idEq);
            if (!item) continue;
            if (item.defensaFisica) def += Math.floor(item.defensaFisica);
            def += bonusGemasItem(item, 'defensaFisica');
        }
    }
    // Bonus de pilar: defFisica
    const pilarDef = obtenerBuffPilarJugador(playerId, 'defFisica');
    def = Math.floor(def * (1 + pilarDef));
    // Maldicion (Demon Lord): aumenta la defensa del objetivo
    const malDef = buffActivo(j, 'maldicion');
    if (malDef && malDef.defBonus) def = Math.floor(def * (1 + malDef.defBonus));
    // Buff de defFisica del clerigo
    const buffDefFis = buffActivo(j, 'defFisica');
    if (buffDefFis) def = Math.floor(def * (1 + buffDefFis.valor));
    // Bonus de set (% defensa fisica)
    const bs = bonusSetsJugador(playerId);
    if (bs && bs.defFisicaPct) def = Math.floor(def * (1 + bs.defFisicaPct / 100));
    // Templanza/Virtuoso/Academia/Cazador (mantener compat con logica existente)
    if (j && j.className === 'CLERIGO') {
        def += getValorEspecialidad(playerId, 'templanza');
        def += getValorEspecialidad(playerId, 'virtuoso');
    }
    const bonusAcademiaDef = aplicarBonusAcademia(playerId);
    def += bonusAcademiaDef.defFis;
    def += (aplicarBonusTitulo(playerId).pdef || 0);
    if (j && j.className === 'CAZADOR') { const lvlArt = nivelEspecialidadJugador(playerId, 'artemisa'); if (lvlArt > 0) def = Math.floor(def * (1 + lvlArt * 0.01)); }
    return Math.max(0, Math.floor(def));
}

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
        const slotsDef = ['cabeza', 'pecho', 'armadura', 'piernas', 'pies', 'guantes', 'escudo', 'arma'];
        for (const slotKey of slotsDef) {
            const idEq = j.equipamiento?.[slotKey];
            if (!idEq) continue;
            const item = inv.items.find(it => it.id === idEq);
            if (!item) continue;
            if (item.defensaMagica) def += Math.floor(item.defensaMagica);
            def += bonusGemasItem(item, 'defensaMagica');
        }
    }
    // ═══ NUEVO: BUFF DE PILARES (defensa magica) ═══
    def += obtenerBuffPilarJugador(playerId, 'defMagica');
    
    // ═══ NUEVO: Templanza y Virtuoso del Clerigo ═══
    if (j && j.className === 'CLERIGO') {
        def += getValorEspecialidad(playerId, 'templanza');
        def += getValorEspecialidad(playerId, 'virtuoso');
    }
    
    // ═══ NUEVO: ACADEMIA (defensa magica) ═══
    const bonusAcademiaDefMag = aplicarBonusAcademia(playerId);
    def += bonusAcademiaDefMag.defMag;
    def += (aplicarBonusTitulo(playerId).mdef || 0);
    
    // ═══ NUEVO: Cazador — Artemisa (+1% defensas por nivel) ═══
    if (j && j.className === 'CAZADOR') { const lvlArt = nivelEspecialidadJugador(playerId, 'artemisa'); if (lvlArt > 0) def = Math.floor(def * (1 + lvlArt * 0.01)); }

    // Bonus de set (% defensa mágica).
    const bsMag = bonusSetsJugador(playerId);
    if (bsMag.defMagicaPct) def = def * (1 + bsMag.defMagicaPct / 100);

    return Math.max(0, Math.floor(def));
}

// ═══════════════════════════════════════════════════════════════
// ═══ NUEVO: FUNCIONES DE PILARES ═══
// ═══════════════════════════════════════════════════════════════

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
    console.log(`${pilares.length} pilares generados`);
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
    
    // ═══ NUEVO: aplicar defensa del pilar ═══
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
    pilar.duenoOriginalNombre = players[duenoAnterior]?.name || null;   // ?Esta?
    pilar.ventanaRecuperacion = Date.now() + CONFIG.PILARES.VENTANA_RECUPERACION;
}
    
    // Si el dueno anterior esta en la ventana de recuperacion y reconquista
if (pilar.duenoOriginalId === socketId) {
    // Recupero su pilar: hereda las mejoras del nuevo dueno
    pilar.duenoOriginalId = null;
    pilar.duenoOriginalNombre = null;   // NUEVO: limpiar nombre original
    pilar.ventanaRecuperacion = null;
        // Las mejoras se mantienen (se acumulan)
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} recupero su pilar ${pilar.color.toUpperCase()} y heredo las mejoras` });
    } else {
        // Nuevo dueno
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} conquisto el pilar ${pilar.color.toUpperCase()}!` });
    }
    
    // Actualizar dueno
pilar.duenoId = socketId;
pilar.duenoNombre = j.name;   // NUEVO: guardar nombre para persistencia
pilar.duenoLigaId = getLigaDeJugador(socketId)?.id || null;
    pilar.hp = Math.max(1, Math.floor(pilar.maxHp * 0.1)); // Empieza con 10% HP
    pilar.conquistadoEn = Date.now();
    pilar.ultimoAtaque = 0;
    
    // Sumar puntos a la liga
    if (pilar.duenoLigaId && ligas[pilar.duenoLigaId]) {
        ligas[pilar.duenoLigaId].puntos += CONFIG.LIGAS.PUNTOS_POR_PILAR;
    }
    // ═══ NUEVO: MISIONES DE LIGA ═══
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
        msg: `!Tu Pilar ${pilar.color.toUpperCase()} esta siendo atacado por ${atacante?.name || '???'}!`,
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
        io.to(socketId).emit('mensaje', 'No sos dueno ni aliado de este pilar');
        return;
    }
    const mejora = CONFIG.PILARES.MEJORAS[stat];
    if (!mejora) {
        io.to(socketId).emit('mensaje', 'Stat invalido');
        return;
    }
    const nivelActual = pilar['nivel' + stat.charAt(0).toUpperCase() + stat.slice(1)] || 0;
    if (nivelActual >= mejora.niveles.length) {
        io.to(socketId).emit('mensaje', `${mejora.nombre} ya esta al maximo`);
        return;
    }
    const siguienteNivel = mejora.niveles[nivelActual];
    
    // ═══ Verificar recursos en inv.materiales ═══
    const inv = inventariosJugadores[socketId];
    if (!inv || !inv.materiales) {
        io.to(socketId).emit('mensaje', 'No tenes materiales');
        return;
    }
    
    console.log(`[mejorarPilar] ${pilarId} - ${stat} | Materiales:`, JSON.stringify(inv.materiales));
    
    for (let recurso in siguienteNivel.costo) {
        const cantidad = inv.materiales[recurso] || 0;
        console.log(`   ${recurso}: tenes ${cantidad}, necesitas ${siguienteNivel.costo[recurso]}`);
        if (cantidad < siguienteNivel.costo[recurso]) {
            io.to(socketId).emit('mensaje', `Faltan ${recurso} (tenes ${cantidad}, necesitas ${siguienteNivel.costo[recurso]})`);
            return;
        }
    }
    
    // ═══ Descontar recursos de inv.materiales ═══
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
    
    io.to(socketId).emit('mensaje', `${mejora.nombre} mejorada a Nv${nivelActual + 1}`);
    io.emit('pilarMejorado', {
        pilarId: pilar.id,
        stat: stat,
        nuevoNivel: nivelActual + 1,
        maxHp: pilar.maxHp,
        hp: pilar.hp
    });
    
    // ═══ Reenviar materiales actualizados al cliente ═══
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
                    io.to(p.duenoOriginalId).emit('mensaje', `Perdiste el progreso de tu pilar ${p.color.toUpperCase()} (pasaron las 24h)`);
                }
                p.duenoOriginalId = null;
                p.duenoOriginalNombre = null;
                p.ventanaRecuperacion = null;
            }
        }
    });
}
// ═══════════════════════════════════════════════════════════════
// ═══ NUEVO: MIGRAR PILARES AL RECONECTAR ═══
// Si un jugador se reconecta con nuevo socket.id, reasignamos
// sus pilares (guardados por duenoNombre) al nuevo ID.
// ═══════════════════════════════════════════════════════════════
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
        console.log(`${j.name}: ${migrados} liga(s) migrada(s) al nuevo socket ${socketId}`);
        io.to(socketId).emit('mensaje', `Recuperaste tu liga al reconectar`);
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
        console.log(`${j.name}: ${migrados} pilar(es) migrado(s) al nuevo socket ${socketId}`);
        io.to(socketId).emit('mensaje', `Recuperaste ${migrados} pilar(es) al reconectar`);
    }
    return migrados;
}

// ═══════════════════════════════════════════════════════════════
// ═══ NUEVO: FUNCIONES DE LIGAS ═══
// ═══════════════════════════════════════════════════════════════

function crearLiga(socketId, nombre) {
    const j = players[socketId];
    if (!j) return;
    if (!nombre || nombre.trim().length < 3 || nombre.trim().length > 20) {
        io.to(socketId).emit('mensaje', 'El nombre debe tener entre 3 y 20 caracteres');
        return;
    }
    // Verificar que no exista otra liga con ese nombre
    for (let ligaId in ligas) {
        if (ligas[ligaId].nombre.toLowerCase() === nombre.trim().toLowerCase()) {
            io.to(socketId).emit('mensaje', 'Ya existe una liga con ese nombre');
            return;
        }
    }
    // Verificar que no este en otra liga
    if (getLigaDeJugador(socketId)) {
        io.to(socketId).emit('mensaje', 'Ya estas en una liga');
        return;
    }
    // Verificar penalizacion
    if (penalizacionesLiga[socketId] && Date.now() < penalizacionesLiga[socketId]) {
        const restante = Math.ceil((penalizacionesLiga[socketId] - Date.now()) / 3600000);
        io.to(socketId).emit('mensaje', `Estas penalizado por ${restante}h mas`);
        return;
    }
    // Verificar oro
    const inv = inventariosJugadores[socketId];
    if (!inv || !inv.items) {
        io.to(socketId).emit('mensaje', 'No tenes inventario');
        return;
    }
    const oroItem = inv.items.find(i => i.id === 'oro');
    const oroActual = oroItem ? oroItem.cantidad : 0;
    if (oroActual < CONFIG.LIGAS.COSTO_CREACION) {
        io.to(socketId).emit('mensaje', `Necesitas ${CONFIG.LIGAS.COSTO_CREACION.toLocaleString()} de oro (tenes ${oroActual.toLocaleString()})`);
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
    // ═══ NUEVO: ACADEMIA ═══
    academiaNivel: 1,
    boveda: 0
};
    chatLiga[ligaId] = [];
    asignarMision(ligas[ligaId]);   // NUEVO
    io.to(socketId).emit('mensaje', `Liga "${nombre}" creada!`);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} creo la liga "${nombre}"` });
}

function invitarLiga(socketId, nombreJugador) {
    const j = players[socketId];
    if (!j) return;
    const liga = getLigaDeJugador(socketId);
    if (!liga) {
        io.to(socketId).emit('mensaje', 'No estas en una liga');
        return;
    }
    if (!esLiderOSublider(socketId)) {
        io.to(socketId).emit('mensaje', 'Solo el lider o sublideres pueden invitar');
        return;
    }
    if (liga.miembros.length >= CONFIG.LIGAS.MAX_MIEMBROS) {
        io.to(socketId).emit('mensaje', 'Liga llena');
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
        io.to(socketId).emit('mensaje', 'Jugador no encontrado');
        return;
    }
    if (liga.miembros.includes(targetId)) {
        io.to(socketId).emit('mensaje', 'Ya esta en la liga');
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
    io.to(socketId).emit('mensaje', `Invitacion enviada a ${nombreJugador}`);
}

function aceptarInvitacionLiga(socketId, ligaId) {
    const inv = invitacionesLiga[socketId];
    if (!inv || inv.ligaId !== ligaId) {
        io.to(socketId).emit('mensaje', 'No tenes invitacion');
        return;
    }
    const liga = ligas[ligaId];
    if (!liga) {
        io.to(socketId).emit('mensaje', 'La liga ya no existe');
        delete invitacionesLiga[socketId];
        return;
    }
    if (liga.miembros.length >= CONFIG.LIGAS.MAX_MIEMBROS) {
        io.to(socketId).emit('mensaje', 'Liga llena');
        delete invitacionesLiga[socketId];
        return;
    }
    if (getLigaDeJugador(socketId)) {
        io.to(socketId).emit('mensaje', 'Ya estas en una liga');
        delete invitacionesLiga[socketId];
        return;
    }
    if (penalizacionesLiga[socketId] && Date.now() < penalizacionesLiga[socketId]) {
        const restante = Math.ceil((penalizacionesLiga[socketId] - Date.now()) / 3600000);
        io.to(socketId).emit('mensaje', `Estas penalizado por ${restante}h mas`);
        delete invitacionesLiga[socketId];
        return;
    }
    liga.miembros.push(socketId);
if (!liga.miembrosNombres) liga.miembrosNombres = [];
liga.miembrosNombres.push(players[socketId].name);
    delete invitacionesLiga[socketId];
    const j = players[socketId];
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} se unio a la liga "${liga.nombre}"` });
    io.to(socketId).emit('mensaje', `Te uniste a la liga "${liga.nombre}"`);
    // Notificar a todos los miembros
    liga.miembros.forEach(m => {
        io.to(m).emit('ligaActualizada', { liga: { id: liga.id, nombre: liga.nombre, lider: liga.lider, miembros: liga.miembros.map(id => players[id]?.name || '???'), puntos: liga.puntos } });
    });
}

function salirLiga(socketId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) {
        io.to(socketId).emit('mensaje', 'No estas en una liga');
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
    io.to(socketId).emit('mensaje', `Saliste de la liga "${liga.nombre}". Penalizacion: 48h`);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} salio de la liga "${liga.nombre}"` });
    liga.miembros.forEach(m => {
        io.to(m).emit('ligaActualizada', { liga: { id: liga.id, nombre: liga.nombre, lider: liga.lider, miembros: liga.miembros.map(id => players[id]?.name || '???'), puntos: liga.puntos } });
    });
}

function expulsarMiembro(socketId, nombreJugador) {
    const liga = getLigaDeJugador(socketId);
    if (!liga || liga.lider !== socketId) {
        io.to(socketId).emit('mensaje', 'Solo el lider puede expulsar');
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
        io.to(socketId).emit('mensaje', 'Jugador no esta en la liga');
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
    io.to(targetId).emit('mensaje', `Fuiste expulsado de la liga "${liga.nombre}"`);
    io.to(socketId).emit('mensaje', `Expulsaste a ${nombreJugador}`);
    liga.miembros.forEach(m => {
        io.to(m).emit('ligaActualizada', { liga: { id: liga.id, nombre: liga.nombre, lider: liga.lider, miembros: liga.miembros.map(id => players[id]?.name || '???'), puntos: liga.puntos } });
    });
}

function disolverLiga(socketId, ligaId) {
    const liga = ligas[ligaId];
    if (!liga) return;
    if (liga.lider !== socketId) {
        io.to(socketId).emit('mensaje', 'Solo el lider puede disolver');
        return;
    }
    liga.miembros.forEach(m => {
        if (m !== socketId) {
            penalizacionesLiga[m] = Date.now() + CONFIG.LIGAS.PENALIZACION_SALIR;
            io.to(m).emit('mensaje', `La liga "${liga.nombre}" fue disuelta`);
        }
    });
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `La liga "${liga.nombre}" fue disuelta` });
    delete ligas[ligaId];
    delete chatLiga[ligaId];
    delete solicitudesLiga[ligaId];
    io.to(socketId).emit('mensaje', 'Liga disuelta');
}

// ═══════════════════════════════════════════════════════════════
// ═══ SISTEMA DE HONOR Y TÍTULOS ═══
// ═══════════════════════════════════════════════════════════════
const HONOR_POR_MISION = 5;              // +5 honor por mision completada
const HONOR_POR_PVP = 50;                // +50 honor por ganar un PvP
const HONOR_ASESINO_NECROTICO = 10000;   // 10.000 esqueletos -> titulo especial

// Tabla de títulos por honor. El bono aplicado es el del título MÁS ALTO alcanzado.
const TITULOS_DATA = [
    { en: 'Commoner',                    es: 'Plebeyo',                      honor: 0,      hp: 0,   pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Private',                     es: 'Privado',                      honor: 2000,   hp: 120, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Champion',                    es: 'Campeón',                      honor: 4000,   hp: 120, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Warrior',                     es: 'Guerrero',                     honor: 7000,   hp: 120, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Elite Warrior',               es: 'Guerrero de élite',            honor: 10000,  hp: 230, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Crusader',                    es: 'Cruzado',                      honor: 32000,  hp: 230, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Knight Crusader',             es: 'Caballero cruzado',            honor: 60000,  hp: 230, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Elite Crusader',              es: 'Cruzado de élite',             honor: 88000,  hp: 340, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'High Commander',              es: 'Alto Comandante',              honor: 126000, hp: 340, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Imperial Commander',          es: 'Comandante Imperial',          honor: 176000, hp: 340, pdef: 0,   mdef: 0,   patk: 0,   matk: 0 },
    { en: 'Lord Divine',                 es: 'Señor Divino',                 honor: 240000, hp: 0,   pdef: 125, mdef: 125, patk: 0,   matk: 0 },
    { en: 'Wyvern Knight',               es: 'Caballero Wyvern',             honor: 264000, hp: 0,   pdef: 125, mdef: 125, patk: 0,   matk: 0 },
    { en: 'Earth Dragon Knight',         es: 'Caballero Dragón de Tierra',   honor: 288000, hp: 0,   pdef: 125, mdef: 125, patk: 0,   matk: 0 },
    { en: 'Sky Dragon Knight',           es: 'Caballero Dragón del Cielo',   honor: 312000, hp: 0,   pdef: 125, mdef: 125, patk: 0,   matk: 0 },
    { en: 'Great Dragon Knight',         es: 'Gran Caballero Dragón',        honor: 336000, hp: 0,   pdef: 0,   mdef: 0,   patk: 150, matk: 150 },
    { en: 'Mythic Dragon Knight',        es: 'Caballero Dragón Mítico',      honor: 360000, hp: 0,   pdef: 0,   mdef: 0,   patk: 220, matk: 220 },
    { en: 'Imperial Mythic Dragon Earl', es: 'Conde Dragón Mítico Imperial', honor: 450000, hp: 0,   pdef: 0,   mdef: 0,   patk: 0,   matk: 0 }
];

function tituloPorHonor(honor) {
    let t = TITULOS_DATA[0];
    for (const x of TITULOS_DATA) { if ((honor || 0) >= x.honor) t = x; }
    return t;
}

function aplicarBonusTitulo(jugadorId) {
    const j = players[jugadorId];
    if (!j) return { hp: 0, pdef: 0, mdef: 0, patk: 0, matk: 0 };
    const t = tituloPorHonor(j.honor || 0);
    return { hp: t.hp || 0, pdef: t.pdef || 0, mdef: t.mdef || 0, patk: t.patk || 0, matk: t.matk || 0 };
}

function _textoTituloDesdeDatos(honor, esqueletosMatados, esLord) {
    const partes = [];
    if (esLord) partes.push('Lord');
    if ((esqueletosMatados || 0) >= HONOR_ASESINO_NECROTICO) partes.push('Asesino Necrótico');
    if ((honor || 0) >= 2000) partes.push(tituloPorHonor(honor).es);
    return partes.join(' · ');
}

function textoTituloJugador(jugadorId, esLord) {
    const j = players[jugadorId];
    if (!j) return '';
    return _textoTituloDesdeDatos(j.honor, j.esqueletosMatados, esLord);
}

// Suma honor a un jugador conectado y avisa si subió de título (recalcula stats).
function sumarHonorJugador(jugadorId, cantidad) {
    const j = players[jugadorId];
    if (!j || !(cantidad > 0)) return;
    const antes = j.honor || 0;
    j.honor = antes + cantidad;
    const tAntes = tituloPorHonor(antes);
    const tAhora = tituloPorHonor(j.honor);
    io.to(jugadorId).emit('honorActualizado', { honor: j.honor, ganado: cantidad, titulo: tAhora.es });
    if (tAntes.en !== tAhora.en) {
        io.to(jugadorId).emit('mensaje', `Nuevo título: ${tAhora.es} (${tAhora.en})`);
        io.to(jugadorId).emit('tituloDesbloqueado', { en: tAhora.en, es: tAhora.es, honor: j.honor });
        recalcularMaxHp(jugadorId);
        emitirStatsJugador(jugadorId);
        reemitirRanking();
    }
}

// Cuenta un esqueleto matado por el jugador (para el titulo "Asesino Necrotico").
function registrarKillEsqueleto(jugadorId) {
    const j = players[jugadorId];
    if (!j) return;
    const antes = j.esqueletosMatados || 0;
    j.esqueletosMatados = antes + 1;
    if (antes < HONOR_ASESINO_NECROTICO && j.esqueletosMatados >= HONOR_ASESINO_NECROTICO) {
        io.to(jugadorId).emit('mensaje', '¡Has obtenido el título "Asesino Necrótico" por matar 10.000 esqueletos!');
        io.to(jugadorId).emit('tituloDesbloqueado', { en: 'Asesino Necrótico', es: 'Asesino Necrótico', honor: j.honor || 0 });
        reemitirRanking();
    }
}

function obtenerRankingLigas() {
    const ranking = [];
    for (let ligaId in ligas) {
        const liga = ligas[ligaId];
        ranking.push({
            id: liga.id,
            nombre: liga.nombre,
            lider: nombreLiderLiga(liga),
            miembros: liga.miembros.length,
            puntos: liga.puntos,
            pilares: pilares.filter(p => p.duenoLigaId === liga.id).length
        });
    }
    ranking.sort((a, b) => b.puntos - a.puntos);
    return ranking.slice(0, 10);
}
// Fix: nombre del lider aunque este desconectado (fallback a liderNombre / miembrosNombres)
function nombreLiderLiga(liga) {
    if (!liga) return '???';
    if (players[liga.lider] && players[liga.lider].name) return players[liga.lider].name;
    if (liga.liderNombre && liga.liderNombre !== '???') return liga.liderNombre;
    const n = (liga.miembrosNombres || []).find(x => x && x !== '???');
    return n || '???';
}

// ═══════════════════════════════════════════════════════════════
// ═══ NUEVO: MISIONES DE LIGA ═══
// ═══════════════════════════════════════════════════════════════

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
        // ═══ NUEVO: +5 de honor a cada miembro conectado por completar la mision ═══
        if (players[m]) sumarHonorJugador(m, HONOR_POR_MISION);
        // ═══ NUEVO: EVENTO DEDICADO ═══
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
        io.to(socketId).emit('mensaje', 'No estas en una liga');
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
        io.to(socketId).emit('mensaje', 'No estas en un team');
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
    // ═══ NUEVO: bonus de titulo por honor (PATK/MATK; HP/DEF ya van en maxHp y defensas) ═══
    const btPoder = aplicarBonusTitulo(playerId);
    ataqueFisico += btPoder.patk || 0;
    ataqueMagico += btPoder.matk || 0;
    const nivel = j.level || 1;
    let poder = Math.floor((ataqueFisico * 2) + (ataqueMagico * 2) + (defensaFisica * 1.5) + (defensaMagica * 1.5) + (hpMax * 0.5) + (manaMax * 0.2) + (velocidad * 0.3) + (nivel * 10));
    // ═══ NUEVO: PODER EXTRA POR PILARES ═══
    poder += aplicarPoderExtra(playerId);
    return Math.max(1, poder);
}
// ═══ HELPER: Reemitir ranking + títulos a TODOS los clientes ═══
function reemitirRanking() {
    const completo = obtenerJugadoresRanking();
    const ranking = completo.slice(0, 10);
    const lordId = completo.length ? completo[0].id : null;
    // Titulo visible de cada jugador conectado (Lord al N°1 del ranking mundial)
    const titulos = {};
    for (let id in players) {
        const t = textoTituloJugador(id, id === lordId);
        if (t) titulos[id] = t;
    }
    // Ranking de ligas (top 10, siempre actualizado)
    let rankingLigas = [];
    try { rankingLigas = obtenerRankingLigas(); } catch (e) {}
    Object.keys(players).forEach(id => {
        io.to(id).emit('rankingTop10', { ranking });
        io.to(id).emit('titulosJugadores', { titulos });
        io.to(id).emit('rankingLigas', { ranking: rankingLigas });
    });
}


function calcularPoderOffline(reg) {
    if (!reg) return 0;
    if (reg.poder > 0) return reg.poder;
    const st = reg.stats || {};
    const ac = reg.academia || {};
    const bt = tituloPorHonor(reg.honor || 0);
    const hpMax = 500 + (st.vitalidad || 0) * 10 + (ac.hp || 0) + (bt.hp || 0);
    const manaMax = 100 + (st.sabiduria || 0) * 10 + (st.inteligencia || 0) * 10;
    const atkFis = (st.fuerza || 0) * 1.5 + (ac.atkFis || 0) + (bt.patk || 0);
    const atkMag = (st.inteligencia || 0) * 1.5 + (ac.atkMag || 0) + (bt.matk || 0);
    const defFis = (st.defensaFisica || 0) + (ac.defFis || 0) + (bt.pdef || 0);
    const defMag = (st.defensaMagica || 0) + (ac.defMag || 0) + (bt.mdef || 0);
    const vel = 150 + (st.agilidad || 0) * 1.5;
    const nivel = reg.level || 1;
    return Math.max(1, Math.floor((atkFis * 2) + (atkMag * 2) + (defFis * 1.5) + (defMag * 1.5) + (hpMax * 0.5) + (manaMax * 0.2) + (vel * 0.3) + (nivel * 10)));
}

// ═══ RANKING: TODOS los jugadores (conectados + desconectados por poder) ═══
// Los desconectados se posicionan igual: se guarda su poder al desconectar/save.
function obtenerJugadoresRanking() {
    const porNombre = {};
    // Conectados: datos en vivo
    for (let id in players) {
        const j = players[id];
        if (!j || !j.name) continue;
        porNombre[j.name.toLowerCase()] = {
            id: id, nombre: j.name, clase: j.className, nivel: j.level || 1,
            poder: calcularPoderJugador(id), isAlive: j.isAlive !== false, conectado: true,
            honor: j.honor || 0, esqueletosMatados: j.esqueletosMatados || 0
        };
    }
    // Desconectados: desde la persistencia por nombre
    for (let nombre in academiaPersistencia) {
        const reg = academiaPersistencia[nombre];
        if (!reg) continue;
        const key = String(nombre).toLowerCase();
        if (porNombre[key]) continue;   // ya está conectado
        porNombre[key] = {
            id: 'off:' + key, nombre: nombre, clase: reg.clase || 'WARRIOR', nivel: reg.level || 1,
            poder: calcularPoderOffline(reg), isAlive: true, conectado: false,
            honor: reg.honor || 0, esqueletosMatados: reg.esqueletosMatados || 0
        };
    }
    const arr = Object.values(porNombre);
    arr.sort((a, b) => b.poder - a.poder);
    // Título visible por entrada (Lord al N°1)
    const lordId = arr.length ? arr[0].id : null;
    arr.forEach(e => { e.titulo = _textoTituloDesdeDatos(e.honor, e.esqueletosMatados, e.id === lordId); });
    return arr;
}


function obtenerTop10() {
    return obtenerJugadoresRanking().slice(0, 10);
}

// ═══════════════════════════════════════════════════════════════
// ═══ PREMIOS SEMANALES — LUNES 06:00 (HORA ARGENTINA) ═══
// Top 10 jugadores y top 10 ligas reciben premios cada semana.
// ═══════════════════════════════════════════════════════════════
const PREMIOS_SEMANALES_FILE = './premios_semanales.json';
const TIPOS_GEMAS_PREMIO = ['rubi', 'jade', 'topazio', 'amatista', 'zafiro', 'diamante'];
// Escala descendente: el puesto 1 recibe lo maximo (oro + 4 gemas de cada tipo + 1 legendaria al azar).
const PREMIOS_SEMANALES_POR_PUESTO = [
    { oro: 5000000, gemas: 4, legendaria: true },
    { oro: 3000000, gemas: 3, legendaria: false },
    { oro: 2000000, gemas: 3, legendaria: false },
    { oro: 1500000, gemas: 2, legendaria: false },
    { oro: 1000000, gemas: 2, legendaria: false },
    { oro: 750000,  gemas: 2, legendaria: false },
    { oro: 500000,  gemas: 1, legendaria: false },
    { oro: 400000,  gemas: 1, legendaria: false },
    { oro: 300000,  gemas: 1, legendaria: false },
    { oro: 200000,  gemas: 1, legendaria: false }
];
let premiosSemanales = { ultimaSemana: null, pendientes: {} };
try {
    if (!USAR_MONGO && fs.existsSync(PREMIOS_SEMANALES_FILE)) {
        const _ps = JSON.parse(fs.readFileSync(PREMIOS_SEMANALES_FILE, 'utf8'));
        if (_ps && typeof _ps === 'object') {
            premiosSemanales.ultimaSemana = _ps.ultimaSemana || null;
            premiosSemanales.pendientes = (_ps.pendientes && typeof _ps.pendientes === 'object') ? _ps.pendientes : {};
        }
        console.log(`Premios semanales cargados desde disco (ultima semana: ${premiosSemanales.ultimaSemana || 'ninguna'}, pendientes: ${Object.keys(premiosSemanales.pendientes).length})`);
    }
} catch (e) { console.log('Error al cargar premios semanales:', e.message); }

function guardarPremiosSemanales() {
    try { escribirJsonAtomico(PREMIOS_SEMANALES_FILE, premiosSemanales); } catch (e) { console.log('Error al guardar premios semanales:', e.message); }
}

function _partesFechaArgentina(ms) {
    const partes = new Intl.DateTimeFormat('en-GB', {
        timeZone: TZ_ARGENTINA, year: 'numeric', month: '2-digit', day: '2-digit',
        weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(new Date(ms == null ? Date.now() : ms));
    const val = (t) => (partes.find(p => p.type === t) || {}).value || '';
    const dias = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
    return {
        anio: parseInt(val('year'), 10) || 1970,
        mes: parseInt(val('month'), 10) || 1,
        dia: parseInt(val('day'), 10) || 1,
        weekday: dias[val('weekday')] || 1,
        hora: (parseInt(val('hour'), 10) || 0) % 24,
        minuto: parseInt(val('minute'), 10) || 0
    };
}

// Clave de la semana cuyo cierre (lunes 06:00) ya ocurrio. Antes del lunes 06:00
// todavía cuenta la semana anterior. Devuelve la fecha YYYY-MM-DD del lunes de cierre.
function claveSemanaPremios(ms) {
    const p = _partesFechaArgentina(ms);
    let offset = p.weekday - 1; // dias desde el lunes
    if (p.weekday === 1 && p.hora < 6) offset = 7;
    const d = new Date(Date.UTC(p.anio, p.mes - 1, p.dia));
    d.setUTCDate(d.getUTCDate() - offset);
    return d.toISOString().slice(0, 10);
}

function socketIdPorNombre(nombre) {
    const nl = String(nombre || '').trim().toLowerCase();
    if (!nl) return null;
    for (const id in players) {
        const j = players[id];
        if (j && j.name && String(j.name).trim().toLowerCase() === nl) return id;
    }
    return null;
}

function claseDeNombreJugador(nombre) {
    const nl = String(nombre || '').trim().toLowerCase();
    for (const id in players) {
        const j = players[id];
        if (j && j.name && String(j.name).trim().toLowerCase() === nl) return String(j.className || j.class || 'WARRIOR').toUpperCase();
    }
    let reg = academiaPersistencia[nombre];
    if (!reg) { for (const k in academiaPersistencia) { if (String(k).toLowerCase() === nl) { reg = academiaPersistencia[k]; break; } } }
    return String((reg && reg.clase) || 'WARRIOR').toUpperCase();
}

function legendarioPayloadPremio(idBase) {
    const def = ITEMS_DATA[idBase];
    if (!def) return null;
    return {
        idBase: idBase,
        tipo: def.tipo,
        nombre: def.nombre,
        icono: def.icono,
        stats: Object.assign({}, def.stats || {}, {
            calidad: def.calidad || '',
            textoDorado: def.textoDorado || false,
            textoVerde: def.textoVerde || false,
            clasePermitida: def.clasePermitida || null
        })
    };
}

function legendarioAleatorioParaClase(clase) {
    const c = String(clase || 'WARRIOR').toUpperCase();
    const pool = LEGENDARIOS_POR_CLASE[c] || LEGENDARIOS_POR_CLASE.WARRIOR;
    if (!pool || !pool.length) return null;
    const idBase = pool[Math.floor(Math.random() * pool.length)];
    return legendarioPayloadPremio(idBase);
}

function emitirPremioSemanal(socketId, premio) {
    if (!socketId || !premio) return;
    io.to(socketId).emit('recompensaSemanal', {
        oro: premio.oro || 0,
        gemas: Object.assign({}, premio.gemas || {}),
        legendarias: Array.isArray(premio.legendarias) ? premio.legendarias : [],
        puesto: premio.puesto || null,
        liga: premio.liga || null
    });
}

function encolarPremioPendiente(nombre, premio) {
    const key = String(nombre || '').trim().toLowerCase();
    if (!key) return;
    const actual = premiosSemanales.pendientes[key] || { nombre: String(nombre).trim(), puesto: premio.puesto || null, oro: 0, gemas: {}, legendarias: [], ligas: [] };
    actual.nombre = actual.nombre || String(nombre).trim();
    if (premio.puesto) actual.puesto = premio.puesto;
    actual.oro = (actual.oro || 0) + (premio.oro || 0);
    actual.gemas = actual.gemas || {};
    for (const t of TIPOS_GEMAS_PREMIO) {
        const c = premio.gemas && premio.gemas[t];
        if (c) actual.gemas[t] = (actual.gemas[t] || 0) + c;
    }
    if (premio.legendarias && premio.legendarias.length) actual.legendarias = (actual.legendarias || []).concat(premio.legendarias);
    if (premio.liga) { actual.ligas = actual.ligas || []; actual.ligas.push(premio.liga); }
    premiosSemanales.pendientes[key] = actual;
    guardarPremiosSemanales();
}

function entregarPremioAJugador(nombre, premio) {
    if (!nombre || !premio) return;
    const sid = socketIdPorNombre(nombre);
    if (sid) emitirPremioSemanal(sid, premio);
    else encolarPremioPendiente(nombre, premio);
}

// Entrega (y limpia) los premios semanales pendientes de un jugador que se conecta.
function entregarRecompensasPendientes(socketId, nombre) {
    const key = String(nombre || '').trim().toLowerCase();
    if (!key || !premiosSemanales.pendientes) return;
    const premio = premiosSemanales.pendientes[key];
    if (!premio) return;
    delete premiosSemanales.pendientes[key];
    guardarPremiosSemanales();
    emitirPremioSemanal(socketId, premio);
}

function nombresMiembrosLigaPremio(liga) {
    const nombres = [];
    const vistos = new Set();
    const add = (n) => {
        if (!n) return;
        const s = String(n).trim();
        if (!s || s === '???') return;
        const k = s.toLowerCase();
        if (vistos.has(k)) return;
        vistos.add(k);
        nombres.push(s);
    };
    (liga.miembros || []).forEach(id => { if (players[id] && players[id].name) add(players[id].name); });
    (liga.miembrosNombres || []).forEach(n => add(n));
    if (liga.lider && players[liga.lider] && players[liga.lider].name) add(players[liga.lider].name);
    else add(liga.liderNombre);
    return nombres;
}

function otorgarPremiosSemanales(claveSemana) {
    const resumen = [];
    // ── Top 10 jugadores ──
    const topJugadores = obtenerTop10();
    topJugadores.forEach((j, idx) => {
        const base = PREMIOS_SEMANALES_POR_PUESTO[idx];
        if (!base) return;
        const gemas = {};
        TIPOS_GEMAS_PREMIO.forEach(t => { gemas[t] = base.gemas; });
        const legendarias = [];
        if (base.legendaria) {
            const leg = legendarioAleatorioParaClase(j.clase);
            if (leg) legendarias.push(leg);
        }
        entregarPremioAJugador(j.nombre, { nombre: j.nombre, puesto: idx + 1, oro: base.oro, gemas, legendarias });
        resumen.push(`Jugador #${idx + 1} ${j.nombre}: ${base.oro} oro, ${base.gemas} gemas de cada tipo${legendarias.length ? ', 1 legendaria al azar' : ''}`);
    });
    // ── Top 10 ligas: el oro va a la boveda de la liga, las gemas a sus miembros y la legendaria al lider ──
    const topLigas = obtenerRankingLigas();
    topLigas.forEach((l, idx) => {
        const base = PREMIOS_SEMANALES_POR_PUESTO[idx];
        if (!base) return;
        const liga = ligas[l.id];
        if (!liga) return;
        liga.boveda = (liga.boveda || 0) + base.oro;
        liga.oro = liga.boveda;
        const gemas = {};
        TIPOS_GEMAS_PREMIO.forEach(t => { gemas[t] = base.gemas; });
        const nombres = nombresMiembrosLigaPremio(liga);
        const liderNombre = (players[liga.lider] && players[liga.lider].name) || (liga.liderNombre && liga.liderNombre !== '???' ? liga.liderNombre : null) || nombres[0] || null;
        if (liderNombre && !nombres.some(n => n.toLowerCase() === String(liderNombre).toLowerCase())) nombres.push(liderNombre);
        let legendariaLider = null;
        if (base.legendaria && liderNombre) legendariaLider = legendarioAleatorioParaClase(claseDeNombreJugador(liderNombre));
        nombres.forEach(nombre => {
            const premio = {
                nombre, oro: 0, gemas: Object.assign({}, gemas), legendarias: [],
                liga: { id: liga.id, nombre: liga.nombre, puesto: idx + 1, oroBoveda: base.oro }
            };
            if (legendariaLider && liderNombre && nombre.toLowerCase() === String(liderNombre).toLowerCase()) premio.legendarias.push(legendariaLider);
            entregarPremioAJugador(nombre, premio);
        });
        resumen.push(`Liga #${idx + 1} ${liga.nombre}: boveda +${base.oro} oro, ${base.gemas} gemas de cada tipo a ${nombres.length} miembro(s)${legendariaLider ? ', 1 legendaria al lider' : ''}`);
    });
    premiosSemanales.ultimaSemana = claveSemana;
    guardarPremiosSemanales();
    try { escribirJsonAtomico(LIGAS_FILE, ligas); } catch (e) {}
    console.log(`[PREMIOS SEMANALES] Semana ${claveSemana} otorgada:\n` + (resumen.length ? resumen.map(x => '  ' + x).join('\n') : '  (sin participantes)'));
    if (resumen.length) {
        try { io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Se otorgaron los premios semanales (semana del ${claveSemana}). ¡Revisa tu inventario!` }); } catch (e) {}
    }
    reemitirRanking();
    try { Object.keys(players).forEach(id => io.to(id).emit('ligaActualizada', {})); } catch (e) {}
}

// Se llama cada 15s: cuando pasa el lunes 06:00 (hora argentina) reparte los premios una sola vez por semana.
function procesarPremiosSemanales() {
    try {
        const clave = claveSemanaPremios(Date.now());
        if (!premiosSemanales.ultimaSemana) {
            // Primera vez que corre: no repartir todavia; el primer reparto sera el proximo lunes 06:00.
            premiosSemanales.ultimaSemana = clave;
            guardarPremiosSemanales();
            console.log(`[PREMIOS SEMANALES] Inicializado. Proximo reparto: lunes 06:00 (semana ${clave})`);
            return;
        }
        if (premiosSemanales.ultimaSemana === clave) return;
        otorgarPremiosSemanales(clave);
    } catch (e) { console.log('[PREMIOS SEMANALES] Error:', e.message); }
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
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `¡El Esqueleto Carmesí le rompió la defensa a ${j.name}!` });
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
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `¡${j.name} tiene la defensa rota! Rodeado por ${enemigos} enemigos` });
}

// Defensa elemental extra que aporta el collar equipado (item del inventario del jugador)
function getBonusDefensaCollar(j, statKey) {
    if (!j || !j.equipamiento || !j.equipamiento.collar) return 0;
    const inv = inventariosJugadores[j.id];
    if (!inv || !Array.isArray(inv.items)) return 0;
    const collar = inv.items.find(i => i.id === j.equipamiento.collar);
    return collar ? Math.floor(collar[statKey] || 0) : 0;
}

function calcularDanoFinal(objetivoId, danoBase, tipo = 'fisico', elemento = null, atacanteId = null) {
    const j = players[objetivoId];
    if (!j) return Math.max(1, Math.floor(danoBase));
    // ARPA DEL ESPEJO (espejo-muro): el Ilusionista absorbe el golpe con su espejo a cambio de maná.
    if (atacanteId !== objetivoId && intentarBloqueoEspejoMuro(objetivoId)) return 0;
    intentarRupturaDefensa(j);
    let dano = Math.floor(danoBase);
    // CUBRIRSE CON ESCUDO/ARMA: reducir daño físico (escudo 50%, arma 30%) - NO protege contra magia
    const cubrirseInfo = cubrirseEscudoActivoServer[objetivoId];
    if (cubrirseInfo && tipo === 'fisico') {
        const reduccion = cubrirseInfo.esEscudo ? 0.5 : 0.3; // Caballero 50%, Warrior 30%
        dano = Math.floor(dano * (1 - reduccion));
    }
    // Daño mágico NO se reduce por cubrirse con escudo/arma
    if (objetivoId && players[objetivoId] && (players[objetivoId].className || '').toUpperCase() === 'CABALLERO' && sacrificioActivoServer[objetivoId] && (players[objetivoId].stats?.sacrificio || 0) > 0 && !playerTeam[objetivoId]) {
        const absorbido = Math.floor(dano * 0.15);
        if (absorbido > 0) dano = Math.max(0, dano - absorbido);
    }
    // SACRIFICIO: El caballero absorbe daño de sus aliados en rango (team + lobos + dragones)
    // No funciona para jugadores enemigos (PVP) ni para el propio caballero.
    const mapaObjetivo = mapaDeJugador(objetivoId);
    let caballeroCercano = null;
    let menorDistancia = Infinity;

    // Buscar caballero con sacrificio activo en el mismo mapa
    for (const [pid, pj] of Object.entries(players)) {
        if (!pj || !pj.isAlive || pj.className !== 'CABALLERO' || pid === objetivoId) continue;
        if (pj.stats?.sacrificio <= 0 || !sacrificioActivoServer[pid]) continue;
        if (mapaDeJugador(pid) !== mapaObjetivo) continue;
        
        // Si el objetivo es un jugador, solo funciona si están en el mismo team
        if (players[objetivoId]) {
            const tidObj = playerTeam[objetivoId];
            const tidCab = playerTeam[pid];
            if (!tidObj || !tidCab || tidObj !== tidCab) continue; // No aplica para enemigos PvP
        }

        const rango = 50 + ((pj.stats.sacrificio || 0) * 2);
        const posObjetivo = posicionDeJugador(objetivoId);
        const posCaballero = posicionDeJugador(pid);
        if (!posObjetivo || !posCaballero) continue;
        const dist = getDistance(posObjetivo.x, posObjetivo.y, posCaballero.x, posCaballero.y);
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
            if (caballeroCercano.hp <= 0 && mapaDeJugador(caballeroCercano.id) === 'nevado') matarJugadorEnNevado(caballeroCercano.id);
            else emitirStatsJugador(caballeroCercano.id);
            io.to(objetivoId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${caballeroCercano.name} absorbio ${danoAbsorbido} de dano por ti` });
            io.to(caballeroCercano.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Sacrificio: absorbiste ${danoAbsorbido} de dano` });
            // Efecto visual de absorción
            io.emit('sacrificioAbsorbEffect', { caballeroId: caballeroCercano.id, objetivoId: objetivoId, danoAbsorbido });
        }
    }
    let defensa = 0;
    if (tipo === 'fisico') {
        defensa = Math.floor(getPlayerDefenseFisica(objetivoId));
    } else if (tipo === 'magico' && elemento) {
        // Normalizar nombres de elemento (p.ej. 'hielo' -> 'agua') para que la defensa elemental
        // aplique a TODO dano elemental real, sin importar como lo nombre cada skill.
        const elemNorm = (elemento === 'hielo') ? 'agua' : elemento;
        const bsElem = bonusSetsJugador(objetivoId);
        switch(elemNorm) {
            case 'fuego': defensa = Math.floor((j?.stats?.defFuego || 0) + getBonusDefensaCollar(j, 'defFuego')) + (bsElem.defFuego || 0); break;
            case 'agua': defensa = Math.floor((j?.stats?.defAgua || 0) + getBonusDefensaCollar(j, 'defAgua')) + (bsElem.defAgua || 0); break;
            case 'viento': defensa = Math.floor((j?.stats?.defViento || 0) + getBonusDefensaCollar(j, 'defViento')) + (bsElem.defViento || 0); break;
            case 'rayo': defensa = Math.floor((j?.stats?.defRayo || 0) + getBonusDefensaCollar(j, 'defRayo')) + (bsElem.defRayo || 0); break;
            case 'luz': defensa = Math.floor((j?.stats?.defLuz || 0) + getBonusDefensaCollar(j, 'defLuz')) + (bsElem.defLuz || 0); break;
            case 'oscuridad': defensa = Math.floor((j?.stats?.defOscuridad || 0) + getBonusDefensaCollar(j, 'defOscuridad')) + (bsElem.defOscuridad || 0); break;
            default: defensa = 0;
        }
        // Bonus de set: % global a las defensas elementales.
        if (bsElem.defElementalesPct) defensa = Math.floor(defensa * (1 + bsElem.defElementalesPct / 100));
    } else if (tipo === 'magico') {
        defensa = Math.floor(getPlayerDefensaMagica(objetivoId));
    }
    if (defensa < 0) defensa = 0;
    const factorDef = factorDefensaJugador(j);
    if (factorDef < 1) defensa = Math.floor(defensa * factorDef);
    let danoFinal = Math.max(0, Math.floor(dano - defensa));
// ═══ NUEVO: Buff de Oracion (reduce dano) ═══
if (j && j.buffs && j.buffs.oracion && Date.now() < j.buffs.oracion.fin) {
    danoFinal = Math.floor(danoFinal * (1 - j.buffs.oracion.defBonus));
}
// ═══ NUEVO: Buff defensa fisica ═══
if (j && j.buffs && j.buffs.defFisica && Date.now() < j.buffs.defFisica.fin && tipo === 'fisico') {
    console.log(`Buff defFisica aplicado a ${j.name}: -${Math.floor(j.buffs.defFisica.valor*100)}% dano`);
    danoFinal = Math.floor(danoFinal * (1 - j.buffs.defFisica.valor));
}
// ═══ NUEVO: Buff defensa magica ═══
if (j && j.buffs && j.buffs.defMagica && Date.now() < j.buffs.defMagica.fin && tipo === 'magico') {
    console.log(`Buff defMagica aplicado a ${j.name}: -${Math.floor(j.buffs.defMagica.valor*100)}% dano`);
    danoFinal = Math.floor(danoFinal * (1 - j.buffs.defMagica.valor));
}
    // PASIVAS DE SET DEL DEFENSOR (Grupo 1): Aliento Demoníaco, Pinches, Reflect, Jardín.
    danoFinal = aplicarPasivasDefensivasSet(objetivoId, atacanteId, danoFinal, tipo);
    return danoFinal;
}

// Curva de EXP estilo Diablo: lineal hasta Nv.15 y superlineal después.
// Debe ser IDÉNTICA a expNecesariaJugadorCliente() del cliente.
function expNecesariaJugador(level) {
    const lv = Math.max(1, level | 0);
    if (lv <= 15) return lv * 100;
    return Math.floor(1500 * Math.pow(lv / 15, 2.2));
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
    while (j.exp >= expNecesariaJugador(j.level)) {
        j.exp -= expNecesariaJugador(j.level);
        j.level += 1;
        j.stats.puntosDisponibles += 3;
        j.stats.puntosEspecialidad += 1;
        io.to(socketId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `!Has subido al nivel ${j.level}! (+3 puntos, +1 especialidad)` });
    }
    io.to(socketId).emit('playerExpGain', { id: socketId, exp: exp, totalExp: j.exp, level: j.level, expNecesaria: expNecesariaJugador(j.level), puntosDisponibles: j.stats.puntosDisponibles, puntosEspecialidad: j.stats.puntosEspecialidad });
    // El dragón del jugador comparte una fracción de su EXP
    try { dragonNPC.ganarExpDragon(socketId, exp); } catch (e) {}
    const t = playerTeam[socketId];
    if (t && teams[t]) {
        teams[t].miembros.forEach(m => {
            if (m !== socketId && players[m]) {
                if (players[m].exp === undefined || players[m].exp === null || isNaN(players[m].exp)) players[m].exp = 0;
                players[m].exp += exp;
                io.to(m).emit('playerExpGain', { id: m, exp: exp });
                try { dragonNPC.ganarExpDragon(m, exp); } catch (e) {}
            }
        });
    }
    // ═══ NUEVO: PUNTOS DE LIGA POR EXP ═══
    const liga = getLigaDeJugador(socketId);
    if (liga) {
        liga.puntos += Math.floor(exp * CONFIG.LIGAS.PUNTOS_POR_EXP);
    }
// FIX: Reemitir ranking cuando alguien gana EXP (puede subir de nivel/poder)
reemitirRanking();
}

function revivirJugador(socketId) {
    const j = players[socketId];
    if (!j) return;
    const mapaAnterior = mapaDeJugador(socketId);
    if (mapaAnterior === 'nevado') {
        io.emit('nevadoJugadorSalio', { id: socketId, mapa: 'principal' });
    }
    j.isAlive = true;
    j.muerteTimestamp = null;
    j._respawnTimerActivo = false;
    j.defensaRotaFin = 0;
    j.defensaRotaInicio = 0;

    // FIX: Cancelar sacrificio al revivir
    if (sacrificioActivoServer[socketId]) {
        sacrificioActivoServer[socketId] = false;
        const pos = posicionDeJugador(socketId);
        io.emit('auraCaballeroUpdate', { id: socketId, visible: false, x: pos ? pos.x : 857, y: pos ? pos.y : 1197, scale: 1.5, alpha: 0.7, mapa: 'principal' });
    }

    // FIX: recalcular maxHp/maxMana con TODOS los bonus antes de llenar
    recalcularMaxHp(socketId);

    j.hp = j.maxHp || CONFIG.PLAYER.MAX_HP;
    const claseKeyRv = (j.className || '').toLowerCase();
    const bsRv = CONFIG.PLAYER.BASE_STATS[j.class] || CONFIG.PLAYER.BASE_STATS[claseKeyRv] || CONFIG.PLAYER.BASE_STATS.warrior;
    j.mana = j.maxMana || bsRv.mana || 100;
    if (j.aguante !== undefined) j.aguante = j.maxAguante || 100;

    j.x = 857;
    j.y = 1197;
    j.nevadoX = undefined;
    j.nevadoY = undefined;
    j.nevadoDir = undefined;
    jugadoresEnMapa[socketId] = 'principal';
    io.emit('playerRespawn', { id: socketId, x: 857, y: 1197, mapa: 'principal' });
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
    io.to(socketId).emit('currentPlayers', anotarFarolJugadores(jugadoresMismoMapa));
    for (let id in players) {
        if (id !== socketId && players[id] && (jugadoresEnMapa[id] || 'principal') === miMapa) {
            players[socketId].farol = jugadorTieneFarolServer(socketId);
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
    anillo_guardian_templos_3: { nombre: 'Guardián de Templos+++', tipo: 'anillo', icono: 'anillo_cura_img', stats: { invocaElemental: true, bonusFe: 10, bonusEspecialidadElemental: 10 }, calidad: '+++', dropChance: 0.0, textoVerde: true, clasePermitida: ['CLERIGO'] },
    anillo_guardian_templos_2: { nombre: 'Guardián de Templos++', tipo: 'anillo', icono: 'anillo_cura_img', stats: { invocaElemental: true, bonusFe: 10, bonusEspecialidadElemental: 10 }, calidad: '++', dropChance: 0.0, textoVerde: false, clasePermitida: ['CLERIGO'] },
    anillo_guardian_templos_1: { nombre: 'Guardián de Templos+', tipo: 'anillo', icono: 'anillo_cura_img', stats: { invocaElemental: true, bonusFe: 10, bonusEspecialidadElemental: 10 }, calidad: '+', dropChance: 0.0, textoVerde: false, clasePermitida: ['CLERIGO'] },
    anillo_cuarzo_3: { nombre: 'Anillo de Cuarzo+++', tipo: 'anillo', icono: 'anillo_cuarzo_img', stats: { antiMaldicion: true, resistMaldicion: 1.0 }, calidad: '+++', dropChance: 0.004, textoVerde: true, efectoEspecial: 'antiMaldicion' },
    anillo_cuarzo_2: { nombre: 'Anillo de Cuarzo++', tipo: 'anillo', icono: 'anillo_cuarzo_img', stats: { antiMaldicion: true, resistMaldicion: 0.75 }, calidad: '++', dropChance: 0.01, textoVerde: false, efectoEspecial: 'antiMaldicion' },
    anillo_cuarzo_1: { nombre: 'Anillo de Cuarzo+', tipo: 'anillo', icono: 'anillo_cuarzo_img', stats: { antiMaldicion: true, resistMaldicion: 0.5 }, calidad: '+', dropChance: 0.02, textoVerde: false, efectoEspecial: 'antiMaldicion' },
    hachadehierroleg: { nombre: 'Hacha Legendaria', tipo: 'espada', icono: 'hachadehierroleg_img', stats: { ataqueFisico: 250, velocidad: -50 }, calidad: 'LEGENDARIA', dropChance: 0.001, textoDorado: true, lootIndicator: 'yellow', efectoEspecial: 'contraGolpe' },
    huevodedragon: { nombre: 'Huevo de Dragón', tipo: 'huevo', icono: 'huevodedragon_img', stats: {}, calidad: 'LEGENDARIA', dropChance: 0.0, textoDorado: true, lootIndicator: 'yellow', descripcion: 'Equipalo para incubar 24h (hora real) y obtener un Dragón Bebé' },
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
    bastondehueso_3: { nombre: 'Baston de Hueso+++', tipo: 'arma_magica', icono: 'bastondehueso_img', stats: { danoFisico: 22, danoOscuridad: 36, manaBonus: 85, nivelOscuridadReq: 15, nivelReq: 35, vidaReq: 500, invocaElemental: true, bonusEsqueletos: 3, bonusAliados: 4, velocidad: 0 }, calidad: '+++', dropChance: 0.003, textoVerde: true, clasePermitida: ['NECROMANCER'] },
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
    collar_oscuridad_3: { nombre: 'Collar de Oscuridad+++', tipo: 'collar', icono: 'collar_oscuridad_img', stats: { defOscuridad: 50 }, calidad: '+++', dropChance: 0.005, textoVerde: true },
    // BALLESTAS (exclusivas del CAZADOR; salen SOLO de cofres, nunca de esqueletos)
    ballesta: { nombre: 'Ballesta', tipo: 'ballesta', icono: 'ballesta_img', stats: { ataqueFisico: 20, velocidad: 0 }, calidad: '', dropChance: 0.0, textoVerde: false, clasePermitida: ['CAZADOR'] },
    ballesta_1: { nombre: 'Ballesta+', tipo: 'ballesta', icono: 'ballesta_img', stats: { ataqueFisico: 35, velocidad: 0 }, calidad: '+', dropChance: 0.0, textoVerde: false, clasePermitida: ['CAZADOR'] },
    ballesta_2: { nombre: 'Ballesta++', tipo: 'ballesta', icono: 'ballesta_img', stats: { ataqueFisico: 55, velocidad: 0 }, calidad: '++', dropChance: 0.0, textoVerde: false, clasePermitida: ['CAZADOR'] },
    ballesta_3: { nombre: 'Ballesta+++', tipo: 'ballesta', icono: 'ballesta_img', stats: { ataqueFisico: 80, velocidad: 0 }, calidad: '+++', dropChance: 0.0, textoVerde: true, clasePermitida: ['CAZADOR'] },
    ballestalegendaria: { nombre: 'Ballesta Legendaria', tipo: 'ballesta', icono: 'ballestalegendaria_img', stats: { ataqueFisico: 300, velocidad: 0 }, calidad: 'LEGENDARIA', dropChance: 0.0, textoDorado: true, lootIndicator: 'yellow', clasePermitida: ['CAZADOR'] },
    // ARPAS (exclusivas del ILUSIONISTA; poco daño directo, enfocadas en control y maná)
    arpa: { nombre: 'Arpa', tipo: 'arpa', icono: 'arpa_img', stats: { ataqueFisico: 8, ataqueMagico: 12, manaBonus: 40, velocidad: 2 }, calidad: '', dropChance: 0.04, textoVerde: false, clasePermitida: ['ILUSIONISTA'] },
    arpa_1: { nombre: 'Arpa+', tipo: 'arpa', icono: 'arpa_img', stats: { ataqueFisico: 12, ataqueMagico: 22, manaBonus: 65, velocidad: 3 }, calidad: '+', dropChance: 0.02, textoVerde: false, clasePermitida: ['ILUSIONISTA'] },
    arpa_2: { nombre: 'Arpa++', tipo: 'arpa', icono: 'arpa_img', stats: { ataqueFisico: 16, ataqueMagico: 36, manaBonus: 95, velocidad: 4 }, calidad: '++', dropChance: 0.01, textoVerde: false, clasePermitida: ['ILUSIONISTA'] },
    arpa_3: { nombre: 'Arpa+++', tipo: 'arpa', icono: 'arpa_img', stats: { ataqueFisico: 22, ataqueMagico: 55, manaBonus: 135, velocidad: 5 }, calidad: '+++', dropChance: 0.004, textoVerde: true, clasePermitida: ['ILUSIONISTA'] },
    arpaleg: { nombre: 'Arpa del Espejismo Legendaria', tipo: 'arpa', icono: 'arpa_img', stats: { ataqueFisico: 32, ataqueMagico: 110, manaBonus: 260, velocidad: 8 }, calidad: 'LEGENDARIA', dropChance: 0.0, textoDorado: true, lootIndicator: 'yellow', clasePermitida: ['ILUSIONISTA'], efectoEspecial: 'ecoIlusorio' },
    // GEMAS (caen de cofres; se venden caras; se incrustan en armaduras). Todas parten del sprite rojo y se tiñen por código.
    rubi:     { nombre: 'Rubí',     tipo: 'gema', icono: 'gemstones_red_img', gemaColor: 'rubi',     stats: { ataqueFisico: 15 },  dropChance: 0.0, precioVenta: 5000 },
    jade:     { nombre: 'Jade',     tipo: 'gema', icono: 'gemstones_red_img', gemaColor: 'jade',     stats: { defensaFisica: 20 }, dropChance: 0.0, precioVenta: 5000 },
    topazio:  { nombre: 'Topacio',  tipo: 'gema', icono: 'gemstones_red_img', gemaColor: 'topazio',  stats: { velocidad: 10 },     dropChance: 0.0, precioVenta: 5000 },
    amatista: { nombre: 'Amatista', tipo: 'gema', icono: 'gemstones_red_img', gemaColor: 'amatista', stats: { ataqueMagico: 18 },  dropChance: 0.0, precioVenta: 5000 },
    zafiro:   { nombre: 'Zafiro',   tipo: 'gema', icono: 'gemstones_red_img', gemaColor: 'zafiro',   stats: { defensaMagica: 20 }, dropChance: 0.0, precioVenta: 5000 },
    diamante: { nombre: 'Diamante', tipo: 'gema', icono: 'gemstones_red_img', gemaColor: 'diamante', stats: { criticoProb: 5 },     dropChance: 0.0, precioVenta: 6000 },
    // LIBROS DE HABILIDAD (drop del Demonlord)
    librodeflama_drop: { nombre: 'Libro de Flama', tipo: 'libro', icono: 'librodeflama_img', stats: {}, calidad: '', dropChance: 0.0 },
    librohell_drop: { nombre: 'Libro Hell', tipo: 'libro', icono: 'librodeflama_img', stats: {}, calidad: '', dropChance: 0.0 },
    // PICO (se compra en el mercader; mejorable para ganar durabilidad)
    pico_2: { nombre: 'Pico+', tipo: 'pico', icono: 'pico_img', stats: { durabilidad: 10 }, calidad: '+', dropChance: 0.0 },
    pico_3: { nombre: 'Pico++', tipo: 'pico', icono: 'pico_img', stats: { durabilidad: 20 }, calidad: '++', dropChance: 0.0 }
};

// ═══ TABLA DE MEJORAS (pestaña MEJORAR del Mercado) ═══
// Cada familia define niveles[1] = costo de _1 -> _2, niveles[2] = costo de _2 -> _3.
// Las stats del destino siempre salen de ITEMS_DATA[fam+'_'+tier], el cliente no manda stats.
// El material pedido refleja de qué está hecho cada item (espadas/armaduras -> hierro,
// anillos/collares -> plata/cobre, bastones magicos -> mithril, cuarzo -> cuarzo, etc.)
const MEJORAS_TABLA = {
    espada:                  { prefijo: 'espada_',                   niveles: { 1: { m: { hierro: 30 }, oro: 2500 },                 2: { m: { hierro: 50 }, oro: 10000 } } },
    hachadehierro:           { prefijo: 'hachadehierro_',            niveles: { 1: { m: { hierro: 40, acero: 10 }, oro: 4000 },       2: { m: { hierro: 60, acero: 25 }, oro: 15000 } } },
    armadura:                { prefijo: 'armadura_',                 niveles: { 1: { m: { hierro: 40 }, oro: 3000 },                 2: { m: { hierro: 80 }, oro: 12000 } } },
    escudo:                  { prefijo: 'escudo_',                   niveles: { 1: { m: { hierro: 25 }, oro: 2000 },                 2: { m: { hierro: 50 }, oro: 9000 } } },
    escudo_espejo:           { prefijo: 'escudo_espejo_',            niveles: { 1: { m: { hierro: 30, plata: 10 }, oro: 3500 },       2: { m: { hierro: 60, plata: 20 }, oro: 15000 } } },
    anillo_cura:             { prefijo: 'anillo_cura_',              niveles: { 1: { m: { plata: 20, mithril: 3 }, oro: 3000 },       2: { m: { plata: 50, mithril: 10, titanio: 3 }, oro: 12000 } } },
    anillo_cuarzo:           { prefijo: 'anillo_cuarzo_',            niveles: { 1: { m: { cuarzo: 40, plata: 10 }, oro: 5000 },       2: { m: { cuarzo: 80, mithril: 10 }, oro: 25000 } } },
    anillo_guardian_templos: { prefijo: 'anillo_guardian_templos_',  niveles: { 1: { m: { plata: 30, mithril: 8 }, oro: 8000 },       2: { m: { plata: 70, mithril: 15, adamantium: 2 }, oro: 35000 } } },
    collar_fuego:            { prefijo: 'collar_fuego_',             niveles: { 1: { m: { plata: 10, cobre: 5 }, oro: 1500 },         2: { m: { plata: 30, cobre: 15 }, oro: 7000 } } },
    collar_agua:             { prefijo: 'collar_agua_',              niveles: { 1: { m: { plata: 10, cobre: 5 }, oro: 1500 },         2: { m: { plata: 30, cobre: 15 }, oro: 7000 } } },
    collar_viento:           { prefijo: 'collar_viento_',            niveles: { 1: { m: { plata: 10, cobre: 5 }, oro: 1500 },         2: { m: { plata: 30, cobre: 15 }, oro: 7000 } } },
    collar_rayo:             { prefijo: 'collar_rayo_',              niveles: { 1: { m: { plata: 10, cobre: 5 }, oro: 1500 },         2: { m: { plata: 30, cobre: 15 }, oro: 7000 } } },
    collar_luz:              { prefijo: 'collar_luz_',               niveles: { 1: { m: { plata: 20, mithril: 3 }, oro: 2500 },       2: { m: { plata: 40, mithril: 8 }, oro: 12000 } } },
    collar_oscuridad:        { prefijo: 'collar_oscuridad_',         niveles: { 1: { m: { plata: 20, mithril: 3 }, oro: 2500 },       2: { m: { plata: 40, mithril: 8 }, oro: 12000 } } },
    bastondefuego:           { prefijo: 'bastondefuego_',            niveles: { 1: { m: { mithril: 5, plata: 20, acero: 10 }, oro: 5000 },   2: { m: { mithril: 12, plata: 40, adamantium: 2 }, oro: 25000 } } },
    bastonderayo:            { prefijo: 'bastonderayo_',             niveles: { 1: { m: { mithril: 5, plata: 20, acero: 10 }, oro: 5000 },   2: { m: { mithril: 12, plata: 40, adamantium: 2 }, oro: 25000 } } },
    bastondesangre:          { prefijo: 'bastondesangre_',           niveles: { 1: { m: { mithril: 8, plata: 20 }, oro: 6000 },       2: { m: { mithril: 15, plata: 40, adamantium: 3 }, oro: 30000 } } },
    bastondehueso:           { prefijo: 'bastondehueso_',            niveles: { 1: { m: { mithril: 8, plata: 20 }, oro: 6000 },       2: { m: { mithril: 15, plata: 40, adamantium: 3 }, oro: 30000 } } },
    ballesta:                { prefijo: 'ballesta_',                 niveles: { 1: { m: { hierro: 25, acero: 5 }, oro: 3000 },       2: { m: { hierro: 50, acero: 15 }, oro: 12000 } } },
    arpa:                    { prefijo: 'arpa_',                     niveles: { 1: { m: { plata: 15, cobre: 10 }, oro: 2500 },       2: { m: { plata: 35, mithril: 8 }, oro: 12000 } } },
    pico:                    { prefijo: 'pico_',                     niveles: { 1: { m: { hierro: 20, acero: 5 }, oro: 1500 },        2: { m: { hierro: 40, acero: 15, plata: 10 }, oro: 6000 } } }
};

// GEMAS mejorables: se combinan 2 gemas IDÉNTICAS (mismo color y mismo nivel) + oro.
// No piden materiales. El oro se dispara mucho hacia las ultimas mejoras.
// El id base de la gema (rubi, jade, ...) es el tier 0 (sin "+").
const NIVELES_MEJORA_GEMA = {
    0: { m: {}, oro: 25000,   gemas: 2 },
    1: { m: {}, oro: 100000,  gemas: 2 },
    2: { m: {}, oro: 400000,  gemas: 2 },
    3: { m: {}, oro: 1500000, gemas: 2 },
    4: { m: {}, oro: 5000000, gemas: 2 }
};
for (const _gema of ['rubi', 'jade', 'topazio', 'amatista', 'zafiro', 'diamante']) {
    MEJORAS_TABLA[_gema] = { prefijo: _gema + '_', tierBase: 0, niveles: NIVELES_MEJORA_GEMA };
}

// ═══ TIERS ALTOS (++++ / +++++) ═══
// El equipo ya tiene _1.._3; los tiers 4 y 5 se generan desde el _3 y la gema base
// (tier 0) escala sus stats utiles y sube la calidad. Los costos de mejora _3->_4 y
// _4->_5 se derivan de _2->_3 (siempre mas oro y mas cantidad de materiales).
const TIER_MAX_MEJORA = 5;
const FACTOR_TIER_EQUIPO = 1.7;
const FACTOR_TIER_GEMA = 2;
const STATS_ESCALABLES_TIER = ['ataqueFisico', 'ataqueMagico', 'defensaFisica', 'defensaMagica', 'danoFuego', 'danoLuz', 'danoOscuridad', 'danoFisico', 'danoSangre', 'manaBonus', 'curacion', 'defFuego', 'defAgua', 'defViento', 'defRayo', 'defLuz', 'defOscuridad', 'bonusFe', 'bonusEspecialidadElemental', 'durabilidad', 'hpMax', 'manaMax'];
function escalarStatsTier(stats, factor) {
    const out = Object.assign({}, stats || {});
    for (const k of STATS_ESCALABLES_TIER) if (typeof out[k] === 'number') out[k] = Math.round(out[k] * factor * 100) / 100;
    if (typeof out.durabilidad === 'number') out.durabilidad = Math.round(out.durabilidad);
    if (typeof out.resistMaldicion === 'number') out.resistMaldicion = Math.min(1, out.resistMaldicion);
    return out;
}
function escalarStatsGemaTier(stats, factor) {
    const out = Object.assign({}, stats || {});
    for (const k of ['ataqueFisico', 'ataqueMagico', 'defensaFisica', 'defensaMagica', 'velocidad', 'hpMax', 'manaMax']) if (typeof out[k] === 'number') out[k] = Math.max(1, Math.round(out[k] * factor));
    if (typeof out.criticoProb === 'number') out.criticoProb = Math.min(15, out.criticoProb + 2);
    return out;
}
function crearDefTier(prev, stats) {
    const def = Object.assign({}, prev);
    def.stats = stats;
    def.nombre = (prev.nombre || '') + '+';
    def.calidad = (prev.calidad || '') + '+';
    return def;
}
for (const fam in MEJORAS_TABLA) {
    const cfg = MEJORAS_TABLA[fam];
    if (cfg.tierBase === 0) {
        // Gema: genera _1.._5 desde la gema base (rubi, jade, ...)
        let prev = ITEMS_DATA[fam];
        if (!prev) continue;
        for (let t = 1; t <= TIER_MAX_MEJORA; t++) {
            const def = crearDefTier(prev, escalarStatsGemaTier(prev.stats, FACTOR_TIER_GEMA));
            def.precioVenta = Math.round((prev.precioVenta || 5000) * 1.8);
            ITEMS_DATA[fam + '_' + t] = def;
            prev = def;
        }
        // El tier maximo NO se vuelve legendario (no lleva textoDorado)
        continue;
    }
    // Equipo: genera _4 y _5 desde _3
    let prev = ITEMS_DATA[fam + '_3'];
    if (!prev) continue;
    for (let t = 4; t <= TIER_MAX_MEJORA; t++) {
        const def = crearDefTier(prev, escalarStatsTier(prev.stats, FACTOR_TIER_EQUIPO));
        ITEMS_DATA[fam + '_' + t] = def;
        prev = def;
    }
    // El tier maximo NO se vuelve legendario (no lleva textoDorado)
    const n2 = cfg.niveles[2];
    if (n2) {
        const esc = (mult) => { const m = {}; for (const k in n2.m) m[k] = Math.ceil(n2.m[k] * mult); return m; };
        cfg.niveles[3] = { m: esc(2), oro: Math.round(n2.oro * 3.5) };
        cfg.niveles[4] = { m: esc(4), oro: Math.round(n2.oro * 12) };
    }
}

// Devuelve { familia, tier } para un idBase mejorable; soporta el id base de las
// gemas (tier 0) ademas de los ids con sufijo _N del equipo.
function parsearTierMejora(idBase) {
    if (!idBase) return null;
    const m = idBase.match(/^(.*)_(\d)$/);
    if (m && MEJORAS_TABLA[m[1]]) return { familia: m[1], tier: parseInt(m[2], 10) };
    if (MEJORAS_TABLA[idBase] && MEJORAS_TABLA[idBase].tierBase === 0) return { familia: idBase, tier: 0 };
    return null;
}

function obtenerRazonNoMejorable(nombre, idBase) {
    if (idBase && /leg$/i.test(idBase)) return 'Los items legendarios no se pueden mejorar';
    const parsed = parsearTierMejora(idBase);
    if (!parsed) return 'No se puede mejorar';
    if (parsed.tier >= TIER_MAX_MEJORA) return (nombre || 'Item') + ' ya esta en +++++ (nivel maximo)';
    return null;
}

function calcularCostoMejora(idBase) {
    const parsed = parsearTierMejora(idBase);
    if (!parsed) return null;
    const fam = parsed.familia, tier = parsed.tier;
    const cfg = MEJORAS_TABLA[fam];
    if (!cfg || tier >= TIER_MAX_MEJORA) return null;
    const nuevoId = fam + '_' + (tier + 1);
    const nuevoData = ITEMS_DATA[nuevoId];
    if (!nuevoData) return null;
    const costo = cfg.niveles[tier];
    if (!costo) return null;
    return { familia: fam, tierSiguiente: tier + 1, nuevoId, nuevoData, costo };
}

const ELEMENTALES_APRENDIBLES = [
    { stat: 'atqFuego', elemento: 'fuego', nombre: 'Fireball', skillId: 'fireball' },
    { stat: 'atqAgua', elemento: 'hielo', nombre: 'Estaca de Hielo', skillId: 'estaca_hielo' },
    { stat: 'atqViento', elemento: 'viento', nombre: 'Proyectil de Viento', skillId: 'proyectil_viento' },
    { stat: 'atqTierra', elemento: 'tierra', nombre: 'Proyectil de Tierra', skillId: 'proyectil_tierra' },
    { stat: 'atqLuz', elemento: 'luz', nombre: 'Photon', skillId: 'clerigo_photon' },
    { stat: 'atqRayo', elemento: 'rayo', nombre: 'Rayo', skillId: 'trueno' },
    { stat: 'atqOscuridad', elemento: 'oscuridad', nombre: 'Bola de Sombra', skillId: 'ataque_distancia' }
];

const ELEMENTAL_ULTIMATES = {
    fuego: { stat: 'atqFuego', nombre: 'Meteoro', skillId: 'meteoro', radio: 115, multiplicadorDano: 2.8, retraso: 1300, cooldown: 25000 },
    hielo: { stat: 'atqAgua', nombre: 'Absoluto', skillId: 'absoluto', radio: 105, multiplicadorDano: 2.6, retraso: 1900, cooldown: 28000 },
    rayo: { stat: 'atqRayo', nombre: 'Tormenta de Rayos', skillId: 'tormenta_rayos', radio: 125, multiplicadorDano: 2.4, retraso: 1300, cooldown: 22000 },
    luz: { stat: 'atqLuz', nombre: 'Gran Photon', skillId: 'gran_photon', radio: 135, multiplicadorDano: 3.0, retraso: 1100, cooldown: 30000 }
};

function afinidadElemental(jugadorId) {
    if (anilloGuardianTemplosEquipado(jugadorId)) return 'luz';
    const stats = players[jugadorId]?.stats || {};
    const afinidades = [
        ['oscuridad', Number(stats.atqOscuridad) || 0],
        ['fuego', Number(stats.atqFuego) || 0],
        ['hielo', Number(stats.atqAgua) || 0],
        ['rayo', Number(stats.atqRayo) || 0],
        ['luz', Number(stats.atqLuz) || 0]
    ];
    let affinity = 'oscuridad';
    let mayor = afinidades[0][1];
    for (const [elemento, valor] of afinidades.slice(1)) {
        if (valor > mayor) {
            affinity = elemento;
            mayor = valor;
        }
    }
    return affinity;
}

function normalizarBastonHueso3(item) {
    if (!item) return item;
    const idBase = item.idBase || item.id;
    if (idBase !== 'bastondehueso_3' && item.nombre !== 'Baston de Hueso+++') return item;
    const canonico = ITEMS_DATA.bastondehueso_3;
    return Object.assign({}, item, canonico, {
        id: item.id || idBase,
        idBase: 'bastondehueso_3',
        slot: item.slot,
        cantidad: item.cantidad || 1,
        stats: Object.assign({}, item.stats || {}, canonico.stats)
    });
}

function itemEsBastonHueso3(item) {
    if (!item) return false;
    const idBase = String(item.idBase || item.id || '');
    const m = idBase.match(/^bastondehueso_(\d+)$/);
    if (m) return parseInt(m[1], 10) >= 3;
    return idBase === 'bastondehueso_3' || String(item.nombre || '').includes('Baston de Hueso+++');
}

const BONUS_GUARDIAN_TEMPLOS = 10;

function esAnilloGuardianTemplos(item) {
    if (!item) return false;
    const idBase = item.idBase || item.id || '';
    return idBase.startsWith('anillo_guardian_templos_') || String(item.nombre || '').startsWith('Guardián de Templos');
}

function anilloGuardianTemplosEquipado(jugadorId) {
    const j = players[jugadorId];
    const inv = inventariosJugadores[jugadorId];
    if (!j || !inv?.items) return null;
    return inv.items.find(item => (item.id === j.equipamiento?.ring1 || item.id === j.equipamiento?.ring2) && esAnilloGuardianTemplos(item)) || null;
}

function nivelEspecialidadJugador(jugadorId, stat) {
    const j = players[jugadorId];
    const base = Math.max(0, Number(j?.stats?.[stat]) || 0);
    const bonus = stat === 'fe' && anilloGuardianTemplosEquipado(jugadorId) ? BONUS_GUARDIAN_TEMPLOS : 0;
    return Math.min(TOPE_ESPECIALIDAD, base + bonus);
}

// ═══ Especialidad 'sombra' (Necromancer): bonus a los esbirros por nivel ═══
// Por nivel: +1% vida, +1% defensa física, +1% ataque físico, -1% defensa contra luz.
// (esqueletos aliados levantados/cosechados y futuros esbirros).
function nivelSombraEsbirros(ownerId) {
    return ownerId ? nivelEspecialidadJugador(ownerId, 'sombra') : 0;
}
function multEsbirrosSombra(ownerId) {
    return 1 + nivelSombraEsbirros(ownerId) * 0.01;
}
// Modifica el daño que RECIBE un esbirro aliado según la especialidad de su dueño:
// golpes físicos → -1%/nivel (más defensa), luz → +1%/nivel (menos defensa a la luz).
function danioEsbirroModificado(esq, danio, elemento) {
    const lvl = esq && esq.isAlly ? nivelSombraEsbirros(esq.ownerId) : 0;
    if (!lvl) return danio;
    let d = danio;
    if (elemento === 'luz') d = d * (1 + lvl * 0.01);
    else if (!elemento || elemento === 'fisico' || elemento === 'corte') d = d * (1 - lvl * 0.01);
    return Math.max(1, Math.floor(d));
}
function refrescarStatsEsbirro(esq) {
    if (!esq || !esq.isAlly || !esq.ownerId) return;
    const mult = multEsbirrosSombra(esq.ownerId);
    const base = CONFIG.SKELETON.MAX_HP;
    const ratio = esq.maxHp > 0 ? Math.min(1, (esq.hp || 0) / esq.maxHp) : 1;
    esq.maxHp = Math.max(1, Math.floor(base * mult));
    esq.hp = Math.max(1, Math.floor(esq.maxHp * ratio));
}

// ═══ CAZADOR — Especialidades ═══
// Artemisa: +1% daño físico por nivel
function aplicarDanoArtemisa(jugadorId, dano) {
    const j = players[jugadorId];
    if (!j || j.className !== 'CAZADOR') return dano;
    const lvl = nivelEspecialidadJugador(jugadorId, 'artemisa');
    return lvl > 0 ? Math.floor(dano * (1 + lvl * 0.01)) : dano;
}
// Apolo: probabilidad de curarse 5% de vida al atacar (máx 50%)
function intentarApoloCuracion(jugadorId) {
    const j = players[jugadorId];
    if (!j || !j.isAlive || j.className !== 'CAZADOR') return;
    const prob = Math.min(nivelEspecialidadJugador(jugadorId, 'apolo') * 0.005, 0.5);
    if (prob <= 0 || Math.random() >= prob) return;
    const curacion = Math.floor((j.maxHp || 500) * 0.05);
    if (curacion <= 0) return;
    j.hp = Math.min(j.maxHp, j.hp + curacion);
    emitirStatsJugador(jugadorId);
// [SPAM-ELIMINADO]     io.to(jugadorId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Apolo: +${curacion} vida` });
}

function nivelEspecialidadElemental(el, stat) {
    const base = nivelEspecialidadJugador(el?.ownerId, stat);
    const elemento = ELEMENTALES_APRENDIBLES.find(s => s.stat === stat)?.elemento;
    const bonus = elemento === el?.affinity && anilloGuardianTemplosEquipado(el?.ownerId) ? BONUS_GUARDIAN_TEMPLOS : 0;
    return Math.min(TOPE_ESPECIALIDAD, base + bonus);
}

function armaElementalEquipada(jugadorId) {
    const j = players[jugadorId];
    const inv = inventariosJugadores[jugadorId];
    const arma = inv?.items?.find(i => i.id === j?.equipamiento?.arma);
    return itemEsBastonHueso3(arma) ? arma : null;
}

function validarEquipamientoBastonHueso(jugadorId, equipamiento, items = inventariosJugadores[jugadorId]?.items || [], stats = players[jugadorId]?.stats) {
    if (!equipamiento?.arma) return null;
    const j = players[jugadorId];
    const arma = items.find(i => i.id === equipamiento.arma);
    if (!itemEsBastonHueso3(arma)) return null;
    if (!j || j.className !== 'NECROMANCER') return 'Solo Necromancer puede equipar el Bastón de Hueso+++.';
    if ((Number(j.level) || 1) < 35) return 'Necesitas nivel 35 para equipar el Bastón de Hueso+++.';
    if ((stats?.atqOscuridad || 0) < 15) return 'Necesitas Oscuridad Nv.15 para equipar el Bastón de Hueso+++.';
    if (!(Number(j.hp) > 500)) return 'Necesitas más de 500 de vida actual para equipar el Bastón de Hueso+++.';
    return null;
}

function validarEquipamientoAnillos(jugadorId, equipamiento, items = inventariosJugadores[jugadorId]?.items || []) {
    const j = players[jugadorId];
    for (const slot of ['ring1', 'ring2']) {
        const item = items.find(i => i.id === equipamiento?.[slot]);
        if (!item || !esAnilloGuardianTemplos(item)) continue;
        if (!j || j.className !== 'CLERIGO') return 'Solo Clérigo puede equipar el Guardián de Templos.';
    }
    return null;
}

function pasivaElementalActiva(jugadorId) {
    const j = players[jugadorId];
    if (!j) return false;
    return (j.className === 'NECROMANCER' && !!armaElementalEquipada(jugadorId)) ||
        (j.className === 'CLERIGO' && !!anilloGuardianTemplosEquipado(jugadorId));
}

function valorStatItem(item, ...claves) {
    for (const clave of claves) {
        const valor = item?.stats?.[clave] ?? item?.[clave];
        if (Number(valor)) return Number(valor);
    }
    return 0;
}

// GEMAS: cada armadura tiene ranuras según su calidad; las gemas incrustadas aportan bonus.
const GEMAS_MAX_POR_CALIDAD = { '': 1, '+': 2, '++': 3, '+++': 3, '++++': 4, '+++++': 4, 'LEGENDARIA': 3 };
const GEMAS_SLOTS_MAX = 4;
const TIPOS_GEMABLES = new Set(['armadura','espada','arma_magica','ballesta','escudo','cabeza','pecho','guantes','piernas','pies','casco']);
function esItemGemable(item) {
    if (!item || !item.tipo) return false;
    return TIPOS_GEMABLES.has(item.tipo);
}
function rarezaGemaItem(item) {
    const cal = (item && item.calidad) || '';
    const id = String((item && (item.idBase || item.id)) || '').toLowerCase();
    const nombre = String((item && item.nombre) || '').toLowerCase();
    const pluses = (String(cal).match(/^\++$/) || [''])[0].length;
    const esLegendario = cal === 'LEGENDARIA' || /leg$/i.test(id) || nombre.includes('legendari') || (!pluses && !!item?.textoDorado);
    const NOMBRES_PLUS = { 1: 'Poco comun', 2: 'Raro', 3: 'Epico', 4: 'Mitico', 5: 'Divino' };
    let tier = 1; // comun
    let nombreTier = 'Comun';
    if (pluses >= 1) { tier = Math.min(6, pluses + 1); nombreTier = NOMBRES_PLUS[Math.min(5, pluses)]; }
    if (esLegendario && !pluses) { tier = 5; nombreTier = 'Legendario'; }
    return { tier, nombreTier, esLegendario };
}
function costoSlotGema(item, slotsActuales) {
    const r = rarezaGemaItem(item);
    const n = Math.max(1, Math.min(GEMAS_SLOTS_MAX, (Number(slotsActuales) || 0) + 1)); // numero de slot que se compra
    let costo = 50000 * r.tier; // 50k base por slot, escala por rareza (comun<poco comun<raro<epico<legendario)
    if (r.esLegendario) costo *= 2;  // legendarios duplican el precio
    return { costo, ...r, slotNumero: n };
}
function capacidadGemasItem(item) {
    if (!esItemGemable(item)) return 0;
    const cal = (item && item.calidad) || '';
    const base = (GEMAS_MAX_POR_CALIDAD[cal] != null) ? GEMAS_MAX_POR_CALIDAD[cal] : 1;
    const comprados = Math.max(0, Number(item.slotsGemaComprados) || 0);
    return Math.min(GEMAS_SLOTS_MAX, base + comprados);
}
function capacidadGemasArmadura(item) { // compatibilidad
    if (!item) return 0;
    return capacidadGemasItem(item);
}
function bonusGemasItem(item, clave) {
    if (!item || !Array.isArray(item.gemas)) return 0;
    let total = 0;
    for (const g of item.gemas) {
        const claveGema = (g && (g.tipo || g.idBase || g.id)) || '';
        const def = ITEMS_DATA[claveGema];
        if (def && def.stats && Number(def.stats[clave])) total += Number(def.stats[clave]);
    }
    return total;
}
function primerSlotLibreInventario(items) {
    const ocupados = new Set((items || []).map(i => i && i.slot).filter(n => Number.isInteger(n)));
    for (let i = 0; i < 36; i++) if (!ocupados.has(i)) return i;
    return -1;
}

function buffActivo(entidad, tipo) {
    const buff = entidad?.buffs?.[tipo];
    return buff && Date.now() < buff.fin ? buff : null;
}

function statsTotalesJugador(jugadorId) {
    const j = players[jugadorId];
    const inv = inventariosJugadores[jugadorId];
    const clase = (j?.className || j?.class || 'warrior').toLowerCase();
    const base = CONFIG.PLAYER.BASE_STATS[clase] || CONFIG.PLAYER.BASE_STATS.warrior;
    const ac = aplicarBonusAcademia(jugadorId);
    const bt = aplicarBonusTitulo(jugadorId);
    const equipado = tipo => inv?.items?.find(i => i.id === j?.equipamiento?.[tipo]);
    const arma = equipado('arma');
    const escudo = equipado('escudo');
    const armadura = equipado('armadura');
    const stats = {
        maxHp: Number(j?.maxHp) || 0,
        maxMana: Number(j?.maxMana) || 0,
        ataqueFisico: (base.baseDamage || 0) + (j?.stats?.fuerza || 0) + valorStatItem(arma, 'ataqueFisico', 'danoFisico') + (ac.atkFis || 0) + (bt.patk || 0) + bonusGemasItem(armadura, 'ataqueFisico') + bonusGemasItem(arma, 'ataqueFisico') + bonusGemasItem(escudo, 'ataqueFisico'),
        ataqueMagico: (base.baseDamage || 0) + Math.floor((j?.stats?.inteligencia || 0) * 1.5) + valorStatItem(arma, 'ataqueMagico') + (ac.atkMag || 0) + (bt.matk || 0) + bonusGemasItem(armadura, 'ataqueMagico') + bonusGemasItem(arma, 'ataqueMagico') + bonusGemasItem(escudo, 'ataqueMagico'),
        defensaFisica: Number(getPlayerDefenseFisica(jugadorId)) || 0,
        defensaMagica: Number(getPlayerDefensaMagica(jugadorId)) || 0,
        velocidad: (base.velocidad || 0) + (j?.stats?.agilidad || 0) * 1.5 + valorStatItem(arma, 'velocidad') + valorStatItem(escudo, 'velocidad') + valorStatItem(armadura, 'velocidad') + bonusGemasItem(armadura, 'velocidad') + bonusGemasItem(arma, 'velocidad') + bonusGemasItem(escudo, 'velocidad')
    };
    const pilarDano = obtenerBuffPilarJugador(jugadorId, 'dano') || 0;
    const buffFis = buffActivo(j, 'atkFisico');
    const buffMag = buffActivo(j, 'atkMagico');
    const oracion = buffActivo(j, 'oracion');
    stats.ataqueFisico = Math.floor(stats.ataqueFisico * (1 + pilarDano) * (1 + (buffFis?.valor || 0)) * (1 + (oracion?.danoBonus || 0)));
    stats.ataqueMagico = Math.floor(stats.ataqueMagico * (1 + pilarDano) * (1 + (buffMag?.valor || 0)) * (1 + (oracion?.danoBonus || 0)));
    return stats;
}

function encontrarElementalInvocadoPorId(elementalId) {
    return [...elementalesInvocados.values()].find(e => e.id === elementalId) || null;
}

function datosElementalInvocado(el) {
    return {
        id: el.id, ownerId: el.ownerId, nombre: el.name, tipo: el.affinity,
        x: Math.round(el.x), y: Math.round(el.y), dir: el.dir, isMoving: el.isMoving,
        hp: el.hp, maxHp: el.maxHp, mana: el.mana || 0, maxMana: el.maxMana || 0,
        aguante: el.aguante || 100, isAlive: el.isAlive,
        mapa: el.mapa, cooldown: el.isAlive ? 0 : Math.max(0, Math.ceil((el.respawnAt - Date.now()) / 1000)),
        congeladoHasta: el.congeladoHasta || 0, aturdidoHasta: el.aturdidoHasta || 0, quemaduraHasta: el.quemadura?.fin || 0,
        cargaSombra: el.affinity === 'oscuridad' ? Math.round(el.cargaSombra || 0) : 0,
        stats: Object.assign({}, el.stats), skills: el.skills.slice(),
        buffs: Object.fromEntries(Object.entries(el.buffs || {}).filter(([, b]) => b.fin > Date.now()).map(([k, b]) => [k, { fin: b.fin, valor: b.valor }]))
    };
}

function emitirElementalInvocado(el, evento = 'elementalInvocadoNew', destino = null) {
    const datos = datosElementalInvocado(el);
    if (destino) io.to(destino).emit(evento, datos);
    else io.emit(evento, datos);
}

function aprenderSkillsElemental(el) {
    el.skills = ELEMENTALES_APRENDIBLES
        .filter(s => nivelEspecialidadElemental(el, s.stat) > 0)
        .map(s => ({ stat: s.stat, elemento: s.elemento, nombre: s.nombre, skillId: s.skillId, nivel: nivelEspecialidadElemental(el, s.stat) }));
    if (!el.skills.some(s => s.elemento === el.affinity)) {
        const base = ELEMENTALES_APRENDIBLES.find(s => s.elemento === el.affinity);
        el.skills.unshift({ stat: base.stat, elemento: base.elemento, nombre: base.nombre, skillId: base.skillId, nivel: Math.max(1, nivelEspecialidadElemental(el, base.stat)) });
    }
    const ultimate = ELEMENTAL_ULTIMATES[el.affinity];
    if (ultimate) {
        const nivel = nivelEspecialidadElemental(el, ultimate.stat);
        if (nivel >= 60) {
            el.skills.push({ stat: ultimate.stat, elemento: el.affinity, nombre: ultimate.nombre, skillId: ultimate.skillId, nivel, esUltimate: true });
        }
    }
}

function actualizarStatsElementalInvocado(el) {
    const j = players[el.ownerId];
    if (!j) return;
    const totales = statsTotalesJugador(el.ownerId);
    const escala = CONFIG.ELEMENTAL_ALIADO.ESCALA;
    const anteriorMaxHp = el.maxHp;
    el.maxHp = Math.max(1, Math.floor(totales.maxHp * escala));
    el.maxMana = Math.max(1, Math.floor(totales.maxMana * escala));
    el.aguante = 100;
    if (!el.isAlive) { el.hp = 0; el.mana = 0; return; }
    if (!el.stats) el.stats = {};
    Object.assign(el.stats, {
        ataqueFisico: Math.max(1, Math.floor(totales.ataqueFisico * escala)),
        ataqueMagico: Math.max(1, Math.floor(totales.ataqueMagico * escala)),
        defensaFisica: Math.max(0, Math.floor(totales.defensaFisica * escala)),
        defensaMagica: Math.max(0, Math.floor(totales.defensaMagica * escala)),
        velocidad: Math.max(40, Math.floor(totales.velocidad * escala)),
        defFuego: Math.floor((j.stats?.defFuego || 0) * escala),
        defAgua: Math.floor((j.stats?.defAgua || 0) * escala),
        defViento: Math.floor((j.stats?.defViento || 0) * escala),
        defRayo: Math.floor((j.stats?.defRayo || 0) * escala),
        defLuz: Math.floor((j.stats?.defLuz || 0) * escala),
        defOscuridad: Math.floor((j.stats?.defOscuridad || 0) * escala)
    });
    el.velocidadSeguimiento = Math.max(el.stats.velocidad, totales.velocidad * 0.95);
    if (!el.hp || el.maxHp > anteriorMaxHp) el.hp += Math.max(0, el.maxHp - anteriorMaxHp);
    el.hp = Math.min(el.hp, el.maxHp);
    el.mana = Math.min(el.mana || 0, el.maxMana);
    aprenderSkillsElemental(el);
}

function crearElementalInvocado(jugadorId) {
    const j = players[jugadorId];
    if (!j || !pasivaElementalActiva(jugadorId)) return null;
    eliminarElementalInvocado(jugadorId);
    const pos = posicionDeJugador(jugadorId);
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return null;
    const affinity = afinidadElemental(jugadorId);
    const el = {
        id: `elemental_invocado_${jugadorId}_${nextElementalInvocadoId++}`,
        ownerId: jugadorId, name: `Elemental de ${j.name}`, affinity,
        esElementalInvocado: true,
        x: pos.x + 45, y: pos.y, mapa: mapaDeJugador(jugadorId),
        hp: 1, maxHp: 1, mana: 0, maxMana: 1, aguante: 100,
        isAlive: true, isMoving: false, dir: 'Abajo',
        stats: {}, skills: [], buffs: {}, attackCooldown: 0, respawnAt: 0,
        targetId: null, ultimoAtacanteId: null, _hpEnviada: -1,
        _ultimoEnvio: 0, _skillIndice: 0, siguienteCuracion: 0, siguienteUltimate: 0,
        cargaSombra: 0, siguienteAgujeroNegro: 0,
        congeladoHasta: 0, aturdidoHasta: 0
    };
    elementalesInvocados.set(jugadorId, el);
    actualizarStatsElementalInvocado(el);
    el.hp = el.maxHp;
    el.mana = el.maxMana;
    emitirElementalInvocado(el);
    io.to(jugadorId).emit('mensaje', `${el.name} invocado. Aprenderá tus habilidades elementales y heredará el 15% de tus stats.`);
    return el;
}

function eliminarElementalInvocado(jugadorId) {
    const el = elementalesInvocados.get(jugadorId);
    if (!el) return;
    clearTimeout(el.respawnTimer);
    elementalesInvocados.delete(jugadorId);
    io.emit('elementalInvocadoDestroy', { id: el.id, ownerId: jugadorId });
}

function sincronizarElementalInvocado(jugadorId) {
    const j = players[jugadorId];
    const el = elementalesInvocados.get(jugadorId);
    if (!j || !pasivaElementalActiva(jugadorId)) { eliminarElementalInvocado(jugadorId); return; }
    if (!el) { crearElementalInvocado(jugadorId); return; }
    const affinity = afinidadElemental(jugadorId);
    if (affinity !== el.affinity) {
        el.affinity = affinity;
        el.skills = [];
        el.siguienteUltimate = 0;
        emitirElementalInvocado(el);
    }
    actualizarStatsElementalInvocado(el);
    io.emit('elementalInvocadoState', datosElementalInvocado(el));
}

function curarElementalInvocado(elementalId, curacion) {
    const el = encontrarElementalInvocadoPorId(elementalId);
    if (!el || !el.isAlive) return 0;
    const antes = el.hp;
    el.hp = Math.min(el.maxHp, el.hp + Math.max(0, Math.floor(curacion)));
    const real = el.hp - antes;
    io.emit('elementalInvocadoState', datosElementalInvocado(el));
    return real;
}

function restaurarRecursoElemental(elementalId, recurso, cantidad) {
    const el = encontrarElementalInvocadoPorId(elementalId);
    if (!el || !el.isAlive) return 0;
    const maximo = recurso === 'mana' ? el.maxMana : 100;
    const antes = el[recurso] || 0;
    el[recurso] = Math.min(maximo, antes + Math.max(0, Number(cantidad) || 0));
    const real = el[recurso] - antes;
    io.emit('elementalInvocadoState', datosElementalInvocado(el));
    return real;
}

function aplicarBuffElemental(elementalId, tipo, datosBuff) {
    const el = encontrarElementalInvocadoPorId(elementalId);
    if (!el || !el.isAlive) return false;
    if (!el.buffs) el.buffs = {};
    el.buffs[tipo] = datosBuff;
    io.emit('elementalInvocadoState', datosElementalInvocado(el));
    return true;
}

function aliadoClerigo(targetId) {
    return players[targetId] || encontrarElementalInvocadoPorId(targetId) || encontrarLoboPorId(targetId) || dragonNPC.encontrarDragon(targetId);
}

function posicionAliadoClerigo(target) {
    return (target?.esElementalInvocado || target?.esLoboAliado || target?.esDragon) ? { x: target.x, y: target.y } : posicionDeJugador(target?.id);
}

function mapaAliadoClerigo(target) {
    return (target?.esElementalInvocado || target?.esLoboAliado || target?.esDragon) ? target.mapa : mapaDeJugador(target?.id);
}

function emitirStatsAliadoClerigo(target) {
    if (target?.esElementalInvocado) io.emit('elementalInvocadoState', datosElementalInvocado(target));
    else if (target?.esLoboAliado) io.emit('loboState', datosLobo(target));
    else if (target?.esDragon) io.emit('dragonState', dragonNPC.datosDragon(target));
    else emitirStatsJugador(target?.id);
}

function notificarAliadoClerigo(target, mensaje) {
    if (!target) return;
    if (target.esElementalInvocado || target.esLoboAliado || target.esDragon) io.to(target.ownerId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: mensaje });
    else io.to(target.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: mensaje });
}

function mismoEquipoClerigo(jugadorId, aliadoId) {
    return aliadoId === jugadorId || !!(playerTeam[jugadorId] && playerTeam[jugadorId] === playerTeam[aliadoId]);
}

function aplicarBuffAliadoClerigo(target, tipo, datosBuff) {
    if (!target) return;
    if (target.esElementalInvocado) {
        aplicarBuffElemental(target.id, tipo, datosBuff);
        return;
    }
    if (target.esLoboAliado) {
        aplicarBuffLobo(target.id, tipo, datosBuff);
        return;
    }
    if (target.esDragon) {
        dragonNPC.aplicarBuffDragon(target.id, tipo, datosBuff);
        return;
    }
    if (!target.buffs) target.buffs = {};
    target.buffs[tipo] = datosBuff;
}

function curarAliadoClerigo(target, curacion) {
    if (!target) return 0;
    if (target.esElementalInvocado) return curarElementalInvocado(target.id, curacion);
    if (target.esLoboAliado) return curarLobo(target.id, curacion);
    if (target.esDragon) return dragonNPC.curarDragon(target.id, curacion);
    const real = Math.min(target.maxHp - target.hp, Math.max(0, Math.floor(curacion)));
    target.hp += real;
    return real;
}

// Inmunidad elemental: un enemigo es inmune al daño de su propio elemento.
// Elemental de agua/hielo inmune a agua/hielo; demonlord inmune a fuego.
function elementoInmuneDeEnemigo(objetivo, elemento) {
    if (!objetivo || !elemento) return false;
    const norm = e => (e === 'hielo') ? 'agua' : e;
    const elem = norm(elemento);
    if (!elem || elem === 'fisico' || elem === 'corte' || elem === 'fisico') return false;
    if (objetivo.id === 'demonlord') return elem === 'fuego';
    const oid = String(objetivo.id || '');
    if (oid.startsWith('elemental_invocado_')) {
        const el = encontrarElementalInvocadoPorId(oid);
        return !!el && !!el.affinity && norm(el.affinity) === elem;
    }
    // Los elementales del nevado son de agua (estaca de hielo)
    if (elementales.some(e => e.id === oid && e.isAlive)) return elem === 'agua';
    return false;
}

function emitirImpactoInmune(objetivo, elemento) {
    if (!objetivo) return;
    io.emit('impactoInmune', {
        id: objetivo.id, x: Math.round(objetivo.x || 0), y: Math.round(objetivo.y || 0),
        mapa: objetivo.mapa || (String(objetivo.id || '').startsWith('elemental_') ? 'nevado' : 'principal'),
        elemento
    });
}

function daniarElementalInvocado(elementalId, dano, tipo = 'fisico', elemento = null, atacanteId = null) {
    const el = encontrarElementalInvocadoPorId(elementalId);
    if (!el || !el.isAlive) return 0;
    if (elementoInmuneDeEnemigo(el, elemento)) { emitirImpactoInmune(el, elemento); return 0; }
    let defensa = tipo === 'fisico' ? el.stats.defensaFisica : (el.stats.defensaMagica || 0);
    const elemNorm = (elemento === 'hielo') ? 'agua' : elemento;
    if (tipo === 'magico' && elemNorm && el.stats['def' + elemNorm.charAt(0).toUpperCase() + elemNorm.slice(1)] !== undefined) {
        defensa = el.stats['def' + elemNorm.charAt(0).toUpperCase() + elemNorm.slice(1)];
    }
    let real = Math.max(0, Math.floor(dano - defensa));
    if (buffActivo(el, 'defFisica') && tipo === 'fisico') real = Math.floor(real * (1 - buffActivo(el, 'defFisica').valor));
    if (buffActivo(el, 'defMagica') && tipo === 'magico') real = Math.floor(real * (1 - buffActivo(el, 'defMagica').valor));
    if (buffActivo(el, 'oracion')) real = Math.floor(real * (1 - buffActivo(el, 'oracion').defBonus));
    el.hp = Math.max(0, el.hp - real);
    if (atacanteId) el.ultimoAtacanteId = atacanteId;
    io.emit('elementalInvocadoDamaged', { id: el.id, ownerId: el.ownerId, hp: el.hp, maxHp: el.maxHp, dmg: real, x: Math.round(el.x), y: Math.round(el.y), mapa: el.mapa });
    if (el.hp <= 0) {
        el.isAlive = false;
        el.isMoving = false;
        el.respawnAt = Date.now() + CONFIG.ELEMENTAL_ALIADO.RESPAWN;
        io.emit('elementalInvocadoDeath', { id: el.id, ownerId: el.ownerId, x: Math.round(el.x), y: Math.round(el.y), cooldown: 45, mapa: el.mapa });
        clearTimeout(el.respawnTimer);
        el.respawnTimer = setTimeout(() => {
            if (elementalesInvocados.get(el.ownerId) !== el || el.isAlive || !pasivaElementalActiva(el.ownerId)) return;
            const owner = players[el.ownerId];
            const pos = posicionDeJugador(el.ownerId);
            el.x = pos.x + 45; el.y = pos.y; el.mapa = mapaDeJugador(el.ownerId);
            el.isAlive = true;
            el.isMoving = false;
            el.buffs = {};
            el.targetId = null;
            el.attackCooldown = 0;
            el.siguienteUltimate = 0;
            el.cargaSombra = 0;
            el.siguienteAgujeroNegro = 0;
            el.congeladoHasta = 0;
            el.aturdidoHasta = 0;
            delete el.quemadura;
            el.hp = 1;
            actualizarStatsElementalInvocado(el);
            el.hp = el.maxHp;
            el.mana = el.maxMana;
            emitirElementalInvocado(el);
            if (owner) io.to(owner.id).emit('mensaje', 'Tu elemental ha reaparecido.');
        }, CONFIG.ELEMENTAL_ALIADO.RESPAWN);
    }
    return real;
}

function obtenerElementalInvocado(elementalId) {
    const el = encontrarElementalInvocadoPorId(elementalId);
    return el && el.isAlive ? el : null;
}

function posicionObjetivoElemental(objetivo) {
    if (!objetivo) return null;
    if (objetivo.id && players[objetivo.id]) {
        const pos = posicionDeJugador(objetivo.id);
        return pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) ? pos : null;
    }
    if (Number.isFinite(objetivo.x) && Number.isFinite(objetivo.y)) return { x: objetivo.x, y: objetivo.y };
    return null;
}

function daniarObjetivoElemental(objetivo, dano, elemento = null, atacanteId = null, tipo = 'fisico') {
    if (!objetivo?.isAlive) return 0;
    if (String(objetivo.id).startsWith('elemental_invocado_')) return daniarElementalInvocado(objetivo.id, dano, tipo, elemento, atacanteId);
    const el = elementales.find(e => e.id === objetivo.id && e.isAlive);
    if (el) { aplicarDanioElemental(el, atacanteId, dano, false, false, elemento); return dano; }
    return 0;
}

function enemigosParaElemental(el) {
    const enemigos = [];
    if (el.mapa === 'principal') {
        esqueletos.forEach(e => { if (e.isAlive && !e.isAlly && e.id !== 'demonlord') enemigos.push(e); });
        invocadores.forEach(i => { if (i.isAlive) enemigos.push(i); });
    } else if (el.mapa === 'nevado') {
        elementales.forEach(e => { if (e.isAlive) enemigos.push(e); });
        elementalesInvocados.forEach(e => { if (e.id !== el.id && e.isAlive && e.mapa === el.mapa && e.ownerId !== el.ownerId) enemigos.push(e); });
    }
    return enemigos;
}

// ═══ ELEMENTAL DE SOMBRA: aura maldita + carga de cadáveres + agujero negro ═══
// Aura oscura bajo el elemental: los enemigos que pisan dentro quedan malditos
// (misma maldición que los esqueletos infligen a los jugadores: -25% vida total
// y -25% de daño). Los cadáveres cercanos cargan energía; al 100% el elemental
// abre un agujero negro que arrastra enemigos al centro y los golpea con daño
// de oscuridad.
const SOMBRA_AURA_RADIO = 150;
const SOMBRA_CARGA_RADIO = 300;
const SOMBRA_AGUJERO = { RADIO: 380, DURACION: 2400, TICK: 120, VELOCIDAD: 300, RADIO_NUCLEO: 60, COOLDOWN: 40000 };

// Enemigos inmunes a la maldición: los elementales invocados (son jugadores
// aliados de otro owner) y los elementales del nevado no pueden ser malditos.
function enemigoInmuneAMaldicion(objetivo) {
    if (!objetivo) return true;
    if (objetivo.esElementalInvocado) return true;
    const oid = String(objetivo.id || '');
    return oid.startsWith('elemental_invocado_') || oid.startsWith('elemental_');
}

// El agujero negro del elemental solo aparece si el dueño Mago eligió el
// Camino de Oscuridad. Las demás clases conservan la habilidad.
function duenoPermiteAgujeroNegro(el) {
    const j = players[el.ownerId];
    if (!j) return false;
    if (j.className === 'MAGO') return j.magiaElegida === 'oscuridad';
    return true;
}

function actualizarAuraSombra(el, ahora, delta) {
    // Aura: maldice a los enemigos que estén dentro del radio.
    for (const enemigo of enemigosParaElemental(el)) {
        if (!enemigo.isAlive) continue;
        if ((enemigo.mapa || 'principal') !== el.mapa) continue;
        const pos = posicionObjetivoElemental(enemigo);
        if (!pos || getDistance(el.x, el.y, pos.x, pos.y) > SOMBRA_AURA_RADIO) continue;
        if (enemigoInmuneAMaldicion(enemigo) || maldicionActiva(enemigo)) continue;
        if (aplicarMaldicionAEnemigo(enemigo, el.ownerId)) {
            const pos2 = posicionObjetivoElemental(enemigo);
            io.emit('elementalInvocadoStatus', {
                id: el.id, targetId: enemigo.id, elemento: 'oscuridad', estado: 'maldicion',
                duracion: MALDICION_DURACION,
                x: Math.round(pos2?.x || pos.x), y: Math.round(pos2?.y || pos.y), mapa: el.mapa
            });
        }
    }
    // Carga: los muertos (esqueletos enemigos caídos) a su alrededor la alimentan.
    // Sin el Camino de Oscuridad (dueño Mago) la energía no carga ni hay agujero.
    if (!duenoPermiteAgujeroNegro(el)) {
        el.cargaSombra = Math.max(0, (el.cargaSombra || 0) - 3 * delta / 1000);
        return;
    }
    let cadaveres = 0;
    for (const e of esqueletos) {
        if (e.isAlive || e.isAlly || (e.mapa || 'principal') !== el.mapa) continue;
        if (getDistance(el.x, el.y, e.x, e.y) <= SOMBRA_CARGA_RADIO) cadaveres++;
    }
    if (cadaveres > 0) el.cargaSombra = Math.min(100, (el.cargaSombra || 0) + cadaveres * 9 * delta / 1000);
    else el.cargaSombra = Math.max(0, (el.cargaSombra || 0) - 3 * delta / 1000);
    if ((el.cargaSombra || 0) >= 100 && ahora >= (el.siguienteAgujeroNegro || 0)) {
        lanzarAgujeroNegroSombra(el, ahora);
    }
}

function lanzarAgujeroNegroSombra(el, ahora) {
    el.cargaSombra = 0;
    el.siguienteAgujeroNegro = ahora + SOMBRA_AGUJERO.COOLDOWN;
    el.attackCooldown = 1600;
    const danoBase = Math.max(1, Math.floor(danioElemental(el, true, { nivel: Math.max(1, (el.skills && el.skills[0] && el.skills[0].nivel) || 1) })));
    const ag = {
        id: `agujero_${++contadorAgujeroNegro}`, x: el.x, y: el.y, mapa: el.mapa,
        ownerId: el.ownerId, elementalId: el.id, inicio: ahora,
        fin: ahora + SOMBRA_AGUJERO.DURACION, proximoTick: 0,
        danoTick: Math.max(1, Math.floor(danoBase * 0.16)),
        danoFinal: Math.max(1, Math.floor(danoBase * 1.5))
    };
    agujerosNegros.push(ag);
    io.emit('elementalInvocadoAgujeroNegro', {
        id: ag.id, ownerId: el.ownerId, elementalId: el.id,
        x: Math.round(ag.x), y: Math.round(ag.y), mapa: ag.mapa,
        radio: SOMBRA_AGUJERO.RADIO, duracion: SOMBRA_AGUJERO.DURACION
    });
    io.to(el.ownerId).emit('mensaje', `${el.name} desgarra la sombra: ¡agujero negro!`);
}

function enemigosParaAgujeroNegro(ag, el) {
    if (el && el.isAlive && el.mapa === ag.mapa) return enemigosParaElemental(el);
    const lista = [];
    if (ag.mapa === 'principal') {
        esqueletos.forEach(e => { if (e.isAlive && !e.isAlly && e.id !== 'demonlord' && (e.mapa || 'principal') === 'principal') lista.push(e); });
        invocadores.forEach(i => { if (i.isAlive) lista.push(i); });
        elementalesInvocados.forEach(e => { if (e.isAlive && e.mapa === 'principal' && e.ownerId !== ag.ownerId) lista.push(e); });
    } else {
        elementales.forEach(e => { if (e.isAlive) lista.push(e); });
        elementalesInvocados.forEach(e => { if (e.isAlive && e.mapa === ag.mapa && e.ownerId !== ag.ownerId) lista.push(e); });
    }
    return lista;
}

function moverEnemigoPorAgujeroNegro(enemigo, x, y) {
    const dx = x - enemigo.x, dy = y - enemigo.y;
    const maxY = enemigo.mapa === 'nevado' ? CONFIG.MAPAS.NEVADO.height - 45 : 2955;
    enemigo.x = Math.min(Math.max(x, 45), 2955);
    enemigo.y = Math.min(Math.max(y, 45), maxY);
    enemigo.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Derecha' : 'Izquierda') : (dy > 0 ? 'Abajo' : 'Arriba');
    enemigo.isMoving = true;
    const oid = String(enemigo.id || '');
    if (enemigo.esElementalInvocado || oid.startsWith('elemental_invocado_')) emitirMovimientoElementalInvocado(enemigo, true);
    else if (elementales.some(e => e.id === enemigo.id)) emitirMovElemental(enemigo, true);
    else if (invocadores.some(i => i.id === enemigo.id)) io.emit('invocadorMoved', { id: enemigo.id, x: Math.round(enemigo.x), y: Math.round(enemigo.y), dir: enemigo.dir, isMoving: true, estado: 'idle' });
    else emitirMovEsqueleto(enemigo, true);
}

function referenciaAgujeroNegro(ag, el) {
    return (el && el.isAlive && el.mapa === ag.mapa) ? el : { id: ag.elementalId, ownerId: ag.ownerId, mapa: ag.mapa, skills: [] };
}

function impactoFinalAgujeroNegro(ag, el) {
    io.emit('elementalInvocadoAgujeroNegroFin', { id: ag.id, x: Math.round(ag.x), y: Math.round(ag.y), mapa: ag.mapa, radio: 110 });
    const ref = referenciaAgujeroNegro(ag, el);
    for (const enemigo of enemigosParaAgujeroNegro(ag, el)) {
        if (!enemigo.isAlive) continue;
        const pos = posicionObjetivoElemental(enemigo);
        if (!pos || getDistance(ag.x, ag.y, pos.x, pos.y) > SOMBRA_AGUJERO.RADIO + 60) continue;
        // Implosión: el enemigo sale despedido hacia el núcleo del agujero.
        const d = Math.max(1, getDistance(ag.x, ag.y, pos.x, pos.y));
        const nx = ag.x + (pos.x - ag.x) / d * SOMBRA_AGUJERO.RADIO_NUCLEO;
        const ny = ag.y + (pos.y - ag.y) / d * SOMBRA_AGUJERO.RADIO_NUCLEO;
        moverEnemigoPorAgujeroNegro(enemigo, nx, ny);
        aplicarDanioElementalAEnemigo(enemigo, ag.danoFinal, 'oscuridad', ref, 10, true);
        if (enemigo.isAlive && !enemigoInmuneAMaldicion(enemigo) && !maldicionActiva(enemigo)) {
            aplicarMaldicionAEnemigo(enemigo, ag.ownerId);
        }
    }
}

function actualizarAgujerosNegros() {
    const ahora = Date.now();
    for (let i = agujerosNegros.length - 1; i >= 0; i--) {
        const ag = agujerosNegros[i];
        const el = encontrarElementalInvocadoPorId(ag.elementalId);
        if (ahora >= ag.fin) {
            agujerosNegros.splice(i, 1);
            impactoFinalAgujeroNegro(ag, el);
            continue;
        }
        if (ahora < ag.proximoTick) continue;
        ag.proximoTick = ahora + SOMBRA_AGUJERO.TICK;
        const ref = referenciaAgujeroNegro(ag, el);
        for (const enemigo of enemigosParaAgujeroNegro(ag, el)) {
            if (!enemigo.isAlive) continue;
            const pos = posicionObjetivoElemental(enemigo);
            if (!pos) continue;
            const dist = getDistance(ag.x, ag.y, pos.x, pos.y);
            if (dist > SOMBRA_AGUJERO.RADIO) continue;
            if (dist > SOMBRA_AGUJERO.RADIO_NUCLEO) {
                const paso = Math.min(dist - SOMBRA_AGUJERO.RADIO_NUCLEO, SOMBRA_AGUJERO.VELOCIDAD * SOMBRA_AGUJERO.TICK / 1000);
                moverEnemigoPorAgujeroNegro(enemigo, pos.x + (ag.x - pos.x) / dist * paso, pos.y + (ag.y - pos.y) / dist * paso);
            }
            aplicarDanioElementalAEnemigo(enemigo, ag.danoTick, 'oscuridad', ref, 5, true);
        }
    }
}
setInterval(actualizarAgujerosNegros, SOMBRA_AGUJERO.TICK);

function moverElementalInvocado(el, destinoX, destinoY, velocidad, delta) {
    const dx = destinoX - el.x, dy = destinoY - el.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return false;
    const paso = Math.min(dist, velocidad * delta / 1000);
    const maxY = el.mapa === 'nevado' ? CONFIG.MAPAS.NEVADO.height - 45 : 2955;
    el.x = Math.min(Math.max(el.x + dx / dist * paso, 45), 2955);
    el.y = Math.min(Math.max(el.y + dy / dist * paso, 45), maxY);
    el.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Derecha' : 'Izquierda') : (dy > 0 ? 'Abajo' : 'Arriba');
    el.isMoving = true;
    return true;
}

function emitirMovimientoElementalInvocado(el, forzar = false) {
    const ahora = Date.now();
    if (!forzar && ahora - el._ultimoEnvio < 120) return;
    el._ultimoEnvio = ahora;
    io.emit('elementalInvocadoMoved', {
        id: el.id, ownerId: el.ownerId, x: Math.round(el.x), y: Math.round(el.y),
        dir: el.dir, isMoving: el.isMoving, mapa: el.mapa
    });
}

function danioElemental(el, ranged, skill) {
    let dano = ranged ? el.stats.ataqueMagico : el.stats.ataqueFisico;
    if (ranged && skill) {
        const owner = players[el.ownerId];
        dano += Math.floor((skill.nivel || 0) * 5 * CONFIG.ELEMENTAL_ALIADO.ESCALA);
    }
    const buff = buffActivo(el, ranged ? 'atqMagico' : 'atkFisico');
    const oracion = buffActivo(el, 'oracion');
    return Math.max(1, Math.floor(dano * (1 + (buff?.valor || 0)) * (1 + (oracion?.danoBonus || 0)) * factorDanioPorMaldicion(el)));
}

function aplicarDanioElementalAEnemigo(objetivo, dano, elemento, el, nivel = 0, agujero = false) {
    if (!objetivo?.isAlive) return 0;
    const extraHit = agujero ? { agujero: true } : {};
    let danoAplicado = 0;
    if (String(objetivo.id).startsWith('elemental_invocado_')) {
        danoAplicado = daniarElementalInvocado(objetivo.id, dano, 'magico', elemento, el.ownerId);
    } else if (String(objetivo.id).startsWith('elemental_')) {
        aplicarDanioElemental(objetivo, el.ownerId, dano, false, false, elemento);
        danoAplicado = dano;
    } else if (objetivo.id === 'demonlord') {
        return 0;
    } else if (invocadores.some(i => i.id === objetivo.id)) {
        daniarInvocador(objetivo.id, dano, el.ownerId);
        danoAplicado = dano;
        io.emit('elementalInvocadoHit', { id: el.id, targetId: objetivo.id, x: Math.round(objetivo.x), y: Math.round(objetivo.y), damage: dano, elemento, mapa: el.mapa, ...extraHit });
    } else {
        if (objetivo.isAlly) return 0;
        daniarEsqueleto(objetivo, el.ownerId, dano, elemento);
        danoAplicado = dano;
        io.emit('elementalInvocadoHit', { id: el.id, targetId: objetivo.id, x: Math.round(objetivo.x), y: Math.round(objetivo.y), damage: dano, elemento, mapa: el.mapa, ...extraHit });
    }
    aplicarEstadoElemental(objetivo, elemento, nivel, el);
    return danoAplicado;
}

function probabilidadEstadoElemental(nivel) {
    return Math.min(0.35, 0.02 + Math.max(0, Number(nivel) || 0) * 0.004);
}

function aplicarEstadoElemental(objetivo, elemento, nivel, el) {
    if (!objetivo?.isAlive || !el || !(nivel > 0) || Math.random() >= probabilidadEstadoElemental(nivel)) return;
    if (!['fuego', 'hielo', 'rayo', 'luz', 'oscuridad'].includes(elemento)) return;
    const esElemental = objetivo.esElementalInvocado || String(objetivo.id).startsWith('elemental_');
    let aplicado = false;
    let duracionAplicada = 0;
    if (elemento === 'fuego') {
        const danoPorTick = Math.max(1, Math.floor((el.stats.ataqueMagico || 0) * 0.08 + nivel * 0.6));
        duracionAplicada = 4000;
        if (esElemental) aplicado = aplicarQuemaduraElemental(objetivo, danoPorTick, 4, el.ownerId);
        else { aplicarQuemadura(objetivo.id, danoPorTick * 10, 4, el.ownerId); aplicado = true; }
    } else if (elemento === 'hielo') {
        duracionAplicada = Math.min(2500, 1200 + nivel * 15);
        if (esElemental) aplicado = aplicarCongelamientoElemental(objetivo, duracionAplicada, el.ownerId);
        else { aplicarCongelamiento(objetivo.id, duracionAplicada, el.ownerId, 'elemental_hielo'); aplicado = true; }
    } else if (elemento === 'rayo') {
        duracionAplicada = Math.min(2000, 1000 + nivel * 10);
        if (esElemental) aplicado = aplicarAturdimientoElemental(objetivo, duracionAplicada, el.ownerId);
        else { aplicarAturdimiento(objetivo.id, duracionAplicada / 1000, el.ownerId); aplicado = true; }
    } else if (elemento === 'luz' || elemento === 'oscuridad') {
        // Maldicion: solo a enemigos reales (esqueletos/invocadores), no a elementales invocados.
        if (!esElemental) { aplicado = aplicarMaldicionAEnemigo(objetivo, el.ownerId); duracionAplicada = MALDICION_DURACION; }
    }
    if (!aplicado) return;
    const pos = posicionObjetivoElemental(objetivo);
    io.emit('elementalInvocadoStatus', {
        id: el.id, targetId: objetivo.id, elemento,
        estado: elemento === 'fuego' ? 'quemadura' : elemento === 'hielo' ? 'congelado' : (elemento === 'luz' || elemento === 'oscuridad') ? 'maldicion' : 'aturdido',
        duracion: duracionAplicada,
        x: Math.round(pos?.x || objetivo.x || 0), y: Math.round(pos?.y || objetivo.y || 0), mapa: el.mapa
    });
}

// ═══ MALDICION ("maldito") — debuff espejo de la bendicion del clerigo ═══
// Dura lo mismo que la bendicion (15s). Quien la porta: -25% de vida total y
// -25% de TODO su dano (fisico, magico y elemental).
const MALDICION_DURACION = 15000;
const MALDICION_VALOR = 0.25;
const MALDICION_PROB_ENEMIGO = { esqueleto: 0.05, invocador: 0.10, demonlord: 0.15 };

function maldicionActiva(ent) {
    const b = ent && ent.buffs && ent.buffs.maldicion;
    return (b && b.fin && Date.now() < b.fin) ? b : null;
}
function factorDanioPorMaldicion(ent) {
    const m = maldicionActiva(ent);
    return m ? (1 - (m.valor || MALDICION_VALOR)) : 1;
}
function reducirDanioPorMaldicion(ent, dano) {
    const f = factorDanioPorMaldicion(ent);
    return f < 1 ? Math.max(0, Math.floor(dano * f)) : dano;
}
// Resistencia a la maldicion (0..1) que da el mejor anillo de cuarzo equipado.
function obtenerResistMaldicionEquipada(jugadorId) {
    const j = players[jugadorId];
    if (!j) return 0;
    const inv = inventariosJugadores[jugadorId];
    if (!inv || !Array.isArray(inv.items)) return 0;
    const ranuras = [j.equipamiento && j.equipamiento.ring1, j.equipamiento && j.equipamiento.ring2];
    let mejor = 0;
    for (const rid of ranuras) {
        if (!rid) continue;
        const item = inv.items.find(i => i && i.id === rid);
        if (!item) continue;
        const idBase = item.idBase || item.id || '';
        let r = 0;
        if (item.stats && item.stats.antiMaldicion && typeof item.stats.resistMaldicion === 'number') r = item.stats.resistMaldicion;
        else if (idBase.startsWith('anillo_cuarzo_')) r = idBase.endsWith('_3') ? 1.0 : idBase.endsWith('_2') ? 0.75 : 0.5;
        if (r > mejor) mejor = r;
    }
    return mejor;
}
// Maldicion sobre un JUGADOR (la aplica un ser necrotico). El cliente sostiene
// el -25% de vida (barra/tope) y el -25% de dano saliente mientras este activa.
function aplicarMaldicionAJugador(jugadorId) {
    const j = players[jugadorId];
    if (!j || !j.isAlive) return false;
    const resist = obtenerResistMaldicionEquipada(jugadorId);
    if (resist > 0 && Math.random() < resist) {
        io.to(jugadorId).emit('maldicionResistida', { x: Math.round(j.x), y: Math.round(j.y), mapa: mapaDeJugador(jugadorId) || 'principal' });
        return false;
    }
    // CAZADOR — Apolo: probabilidad de ignorar debuffs (+0.5%/nivel, máx 50%)
    if (j.className === 'CAZADOR') {
        const probAp = Math.min(nivelEspecialidadJugador(jugadorId, 'apolo') * 0.005, 0.5);
        if (probAp > 0 && Math.random() < probAp) {
            io.to(jugadorId).emit('maldicionResistida', { x: Math.round(j.x), y: Math.round(j.y), mapa: mapaDeJugador(jugadorId) || 'principal' });
            return false;
        }
    }
    if (!j.buffs) j.buffs = {};
    j.buffs.maldicion = { fin: Date.now() + MALDICION_DURACION, valor: MALDICION_VALOR };
    io.to(jugadorId).emit('maldicionAplicada', { duracion: MALDICION_DURACION, valor: MALDICION_VALOR, victimaEsYo: true });
    io.emit('maldicionVisual', { playerId: jugadorId, x: Math.round(j.x), y: Math.round(j.y), duracion: MALDICION_DURACION, mapa: mapaDeJugador(jugadorId) || 'principal' });
    return true;
}
function intentarMaldicionDesdeEnemigo(jugadorId, tipoEnemigo) {
    const prob = MALDICION_PROB_ENEMIGO[tipoEnemigo];
    if (prob && Math.random() < prob) return aplicarMaldicionAJugador(jugadorId);
    return false;
}
// Maldicion sobre un ENEMIGO (la aplica un elemental invocado de un player):
// -25% de dano saliente (se lee al atacar) y -25% de vida total como golpe instantaneo.
function aplicarMaldicionAEnemigo(objetivo, ownerId) {
    if (!objetivo || !objetivo.isAlive) return false;
    // Inmunes a la maldición: elementales invocados (de cualquier jugador) y
    // elementales del nevado no pueden ser malditos.
    if (enemigoInmuneAMaldicion(objetivo)) {
        io.emit('maldicionEnemigo', { id: objetivo.id, x: Math.round(objetivo.x || 0), y: Math.round(objetivo.y || 0), duracion: 0, inmune: true });
        return false;
    }
    if (!objetivo.buffs) objetivo.buffs = {};
    objetivo.buffs.maldicion = { fin: Date.now() + MALDICION_DURACION, valor: MALDICION_VALOR };
    io.emit('maldicionEnemigo', { id: objetivo.id, x: Math.round(objetivo.x || 0), y: Math.round(objetivo.y || 0), duracion: MALDICION_DURACION });
    const perdida = Math.max(0, Math.floor((objetivo.maxHp || 0) * MALDICION_VALOR));
    if (perdida > 0) {
        if (objetivo.id === 'demonlord') {
            if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - perdida);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: perdida, hp: demonlord.hp, maxHp: demonlord.maxHp, tipo: 'maldicion' });
            morirDemonlord(ownerId);
        } else if (invocadores.some(i => i.id === objetivo.id)) {
            daniarInvocador(objetivo.id, perdida, ownerId);
        } else {
            daniarEsqueleto(objetivo, ownerId, perdida, 'oscuridad');
        }
    }
    return true;
}

function duracionProyectilElemental(elemento, distancia) {
    if (elemento === 'rayo' || elemento === 'luz') return 0;
    if (elemento === 'hielo') return CONFIG.ELEMENTAL.STAKE_TRAVEL_MS;
    if (elemento === 'fuego') return Math.max(120, distancia / 300 * 1000);
    if (elemento === 'oscuridad') {
        const velocidadInicial = 80;
        const velocidadMaxima = 450;
        const aceleracion = 360;
        const tiempoAceleracion = (velocidadMaxima - velocidadInicial) / aceleracion;
        const distanciaAceleracion = velocidadInicial * tiempoAceleracion + 0.5 * aceleracion * tiempoAceleracion * tiempoAceleracion;
        if (distancia <= distanciaAceleracion) {
            return Math.max(120, (-velocidadInicial + Math.sqrt(velocidadInicial * velocidadInicial + 2 * aceleracion * distancia)) / aceleracion * 1000);
        }
        return Math.max(120, (tiempoAceleracion + (distancia - distanciaAceleracion) / velocidadMaxima) * 1000);
    }
    return 260;
}

function atacarConElementalInvocado(el, objetivo, skill) {
    if (!el.isAlive || !objetivo?.isAlive) return;
    const ranged = !!skill;
    const dano = danioElemental(el, ranged, skill);
    const destino = posicionObjetivoElemental(objetivo);
    if (!destino) return;
    el.dir = Math.abs(destino.x - el.x) > Math.abs(destino.y - el.y) ? (destino.x > el.x ? 'Derecha' : 'Izquierda') : (destino.y > el.y ? 'Abajo' : 'Arriba');
    const evento = ranged ? 'elementalInvocadoCast' : 'elementalInvocadoAttack';
    io.emit(evento, {
        id: el.id, ownerId: el.ownerId, x: Math.round(el.x), y: Math.round(el.y), dir: el.dir,
        targetId: objetivo.id, targetX: Math.round(destino.x), targetY: Math.round(destino.y),
        elemento: skill?.elemento || 'fisico', nombre: skill?.nombre || 'Ataque básico', skillId: skill?.skillId || null, mapa: el.mapa
    });
    emitirMovimientoElementalInvocado(el, true);
    const impacto = () => {
        if (!el.isAlive || elementalesInvocados.get(el.ownerId) !== el) return;
        const objetivoActual = enemigosParaElemental(el).find(e => e.id === objetivo.id);
        if (!objetivoActual?.isAlive) return;
        const posActual = posicionObjetivoElemental(objetivoActual);
        if (!posActual) return;
        if (ranged && getDistance(destino.x, destino.y, posActual.x, posActual.y) > 90) {
            io.emit('elementalInvocadoMiss', { id: el.id, targetId: objetivo.id, x: destino.x, y: destino.y, mapa: el.mapa });
            return;
        }
        if (!ranged && getDistance(el.x, el.y, posActual.x, posActual.y) > CONFIG.ELEMENTAL_ALIADO.CUERPO_A_CUERPO + 35) {
            io.emit('elementalInvocadoMiss', { id: el.id, targetId: objetivo.id, x: posActual.x, y: posActual.y, mapa: el.mapa });
            return;
        }
        aplicarDanioElementalAEnemigo(objetivoActual, dano, skill?.elemento || null, el, skill?.nivel || 0);
        if (!ranged) io.emit('elementalInvocadoHit', { id: el.id, targetId: objetivo.id, x: Math.round(posActual.x), y: Math.round(posActual.y), damage: dano, elemento: 'fisico', mapa: el.mapa });
    };
    if (ranged) {
        if (skill.elemento === 'luz') {
            io.emit('elementalInvocadoPhoton', {
                id: el.id, ownerId: el.ownerId, x: Math.round(el.x), y: Math.round(el.y),
                targetX: Math.round(destino.x), targetY: Math.round(destino.y), targetId: objetivo.id,
                elemento: skill.elemento, skillId: skill.skillId, mapa: el.mapa
            });
            for (const enemigo of enemigosParaElemental(el)) {
                const posEnemigo = posicionObjetivoElemental(enemigo);
                if (posEnemigo && getDistance(destino.x, destino.y, posEnemigo.x, posEnemigo.y) <= 60) {
                    aplicarDanioElementalAEnemigo(enemigo, dano, 'luz', el, skill.nivel);
                }
            }
            return;
        }
        const duracion = duracionProyectilElemental(skill.elemento, getDistance(el.x, el.y, destino.x, destino.y));
        if (skill.elemento === 'rayo') {
            io.emit('elementalInvocadoRay', {
                id: el.id, ownerId: el.ownerId, x: Math.round(el.x), y: Math.round(el.y),
                targetX: Math.round(destino.x), targetY: Math.round(destino.y), targetId: objetivo.id,
                elemento: skill.elemento, skillId: skill.skillId, mapa: el.mapa
            });
        } else {
            io.emit('elementalInvocadoProjectile', {
                id: el.id, ownerId: el.ownerId, x: Math.round(el.x), y: Math.round(el.y),
                targetX: Math.round(destino.x), targetY: Math.round(destino.y), targetId: objetivo.id,
                elemento: skill.elemento, skillId: skill.skillId, mapa: el.mapa,
                dir: el.dir, duracion: Math.round(duracion)
            });
        }
        setTimeout(impacto, duracion);
    } else setTimeout(impacto, 300);
}

function obtenerSkillUltimateElemental(el) {
    return el.skills.find(s => s.esUltimate && s.elemento === el.affinity && s.nivel >= 60) || null;
}

function seleccionarObjetivoUltimateElemental(el, definicion) {
    const owner = players[el.ownerId];
    if (!owner) return null;
    const rango = Math.max(520, CONFIG.ELEMENTAL_ALIADO.RANGO);
    const candidatos = [];
    for (const enemigo of enemigosParaElemental(el)) {
        const pos = posicionObjetivoElemental(enemigo);
        if (!pos) continue;
        const distElemental = getDistance(el.x, el.y, pos.x, pos.y);
        if (distElemental > rango || getDistance(owner.x, owner.y, pos.x, pos.y) >= 1100) continue;
        candidatos.push({ enemigo, pos, distElemental });
    }
    let mejor = null;
    for (const candidato of candidatos) {
        const grupo = candidatos.filter(o => getDistance(candidato.pos.x, candidato.pos.y, o.pos.x, o.pos.y) <= definicion.radio).length;
        const puntuacion = grupo * 10000 - candidato.distElemental;
        if (!mejor || puntuacion > mejor.puntuacion) mejor = { ...candidato, grupo, puntuacion };
    }
    return mejor;
}

function aplicarEstadoUltimateElemental(objetivo, elemento, dano, el) {
    if (elemento === 'fuego') aplicarQuemadura(objetivo.id, Math.max(1, Math.floor(dano * 0.8)), 5, el.ownerId);
    else if (elemento === 'hielo') aplicarCongelamiento(objetivo.id, 4000, el.ownerId, 'absoluto_elemental');
    else if (elemento === 'rayo') aplicarAturdimiento(objetivo.id, 1.5, el.ownerId);
    else if (elemento === 'luz') aplicarMaldicionAEnemigo(objetivo, el.ownerId);
}

function lanzarUltimateElementalSiProcede(el, ahora) {
    if (!el.isAlive || el.attackCooldown > 0 || ahora < (el.siguienteUltimate || 0)) return false;
    const skill = obtenerSkillUltimateElemental(el);
    if (!skill) return false;
    const definicion = ELEMENTAL_ULTIMATES[el.affinity];
    const objetivo = seleccionarObjetivoUltimateElemental(el, definicion);
    if (!objetivo) return false;
    const probabilidad = objetivo.grupo >= 3 ? 0.16 : objetivo.grupo === 2 ? 0.07 : 0.035;
    if (Math.random() >= probabilidad) return false;

    el.siguienteUltimate = ahora + definicion.cooldown;
    el.attackCooldown = 1600;
    el.targetId = objetivo.enemigo.id;
    el.dir = Math.abs(objetivo.pos.x - el.x) > Math.abs(objetivo.pos.y - el.y)
        ? (objetivo.pos.x > el.x ? 'Derecha' : 'Izquierda')
        : (objetivo.pos.y > el.y ? 'Abajo' : 'Arriba');
    const dano = Math.max(1, Math.floor(danioElemental(el, true, skill) * definicion.multiplicadorDano));
    const mapa = el.mapa;
    const impactados = enemigosParaElemental(el).filter(enemigo => {
        const pos = posicionObjetivoElemental(enemigo);
        return pos && getDistance(objetivo.pos.x, objetivo.pos.y, pos.x, pos.y) <= definicion.radio;
    });

    io.emit('elementalInvocadoCast', {
        id: el.id, ownerId: el.ownerId, x: Math.round(el.x), y: Math.round(el.y), dir: el.dir,
        targetId: objetivo.enemigo.id, targetX: Math.round(objetivo.pos.x), targetY: Math.round(objetivo.pos.y),
        elemento: el.affinity, nombre: definicion.nombre, skillId: definicion.skillId, mapa
    });
    io.emit('elementalInvocadoUltimate', {
        id: el.id, ownerId: el.ownerId, elemento: el.affinity, nombre: definicion.nombre,
        targetX: Math.round(objetivo.pos.x), targetY: Math.round(objetivo.pos.y),
        radio: definicion.radio, duracion: definicion.retraso, mapa
    });
    io.to(el.ownerId).emit('mensaje', `${el.name} lanza ${definicion.nombre}.`);

    setTimeout(() => {
        if (!el.isAlive || elementalesInvocados.get(el.ownerId) !== el || el.mapa !== mapa) return;
        for (const enemigo of impactados) {
            if (!enemigo.isAlive) continue;
            const pos = posicionObjetivoElemental(enemigo);
            if (!pos || getDistance(objetivo.pos.x, objetivo.pos.y, pos.x, pos.y) > definicion.radio + 20) continue;
            const dist = getDistance(objetivo.pos.x, objetivo.pos.y, pos.x, pos.y);
            const danoFinal = Math.max(1, Math.floor(dano * (1 - Math.min(0.3, dist / definicion.radio * 0.3))));
            aplicarDanioElementalAEnemigo(enemigo, danoFinal, el.affinity, el, 0);
            if (enemigo.isAlive) aplicarEstadoUltimateElemental(enemigo, el.affinity, danoFinal, el);
        }
    }, definicion.retraso);
    return true;
}

function posicionSeguimientoElemental(owner, posOwner) {
    const distancia = 65;
    switch (owner.dir) {
        case 'Derecha': return { x: posOwner.x - distancia, y: posOwner.y };
        case 'Izquierda': return { x: posOwner.x + distancia, y: posOwner.y };
        case 'Arriba': return { x: posOwner.x, y: posOwner.y + distancia };
        default: return { x: posOwner.x, y: posOwner.y - distancia };
    }
}

function actualizarElementalesInvocados(delta) {
    const ahora = Date.now();
    for (const el of elementalesInvocados.values()) {
        if (!el.isAlive) continue;
        const owner = players[el.ownerId];
        if (!owner || !pasivaElementalActiva(el.ownerId)) { eliminarElementalInvocado(el.ownerId); continue; }
        el.mapa = mapaDeJugador(el.ownerId);
        actualizarEstadosElemental(el, ahora);
        if (!el.isAlive) continue;
        if (el.affinity === 'oscuridad') actualizarAuraSombra(el, ahora, delta);
        el.mana = Math.min(el.maxMana, (el.mana || 0) + el.maxMana * 0.015 * delta / 1000);
        el.aguante = Math.min(100, (el.aguante || 0) + 5 * delta / 1000);
        if (el.attackCooldown > 0) el.attackCooldown -= delta;
        if ((el.congeladoHasta || 0) > ahora || (el.aturdidoHasta || 0) > ahora) {
            el.isMoving = false;
            el.targetId = null;
            emitirMovimientoElementalInvocado(el, true);
            continue;
        }
        if (el.affinity === 'luz' && owner.isAlive && owner.hp <= owner.maxHp * 0.25 && ahora >= el.siguienteCuracion) {
            const curacion = Math.min(owner.maxHp - owner.hp, Math.max(1, Math.floor(owner.maxHp * 0.2)));
            owner.hp += curacion;
            el.siguienteCuracion = ahora + 10000;
            io.to(el.ownerId).emit('elementalInvocadoHeal', {
                id: el.id, ownerId: el.ownerId, x: Math.round(owner.x), y: Math.round(owner.y),
                cantidad: curacion, hp: owner.hp, mapa: el.mapa
            });
            emitirStatsJugador(el.ownerId);
        }
        const posOwner = posicionDeJugador(el.ownerId);
        if (!posOwner || !Number.isFinite(posOwner.x) || !Number.isFinite(posOwner.y)) {
            el.isMoving = false;
            el.targetId = null;
            emitirMovimientoElementalInvocado(el, true);
            continue;
        }
        el.isMoving = false;
        const distOwner = getDistance(el.x, el.y, posOwner.x, posOwner.y);
        const destinoSeguimiento = posicionSeguimientoElemental(owner, posOwner);
        const velocidadSeguimiento = el.velocidadSeguimiento || el.stats.velocidad || CONFIG.ELEMENTAL_ALIADO.VELOCIDAD;
        if (!owner.isAlive || distOwner > 1100) {
            el.targetId = null;
            moverElementalInvocado(el, destinoSeguimiento.x, destinoSeguimiento.y, velocidadSeguimiento * 1.5, delta);
        } else {
            const ataqueInstantaneo = el.affinity === 'rayo' || el.affinity === 'luz';
            const rangoAtaque = ataqueInstantaneo ? 400 : CONFIG.ELEMENTAL_ALIADO.RANGO;
            let objetivo = ataqueInstantaneo ? null : enemigosParaElemental(el).find(e => e.id === el.targetId);
            const objetivoValido = candidato => {
                const pos = posicionObjetivoElemental(candidato);
                return pos && getDistance(el.x, el.y, pos.x, pos.y) <= rangoAtaque && getDistance(posOwner.x, posOwner.y, pos.x, pos.y) < 1000;
            };
            if (objetivo && !objetivoValido(objetivo)) objetivo = null;
            if (!objetivo) {
                let mejorDist = rangoAtaque;
                for (const candidato of enemigosParaElemental(el)) {
                    const pos = posicionObjetivoElemental(candidato);
                    if (!pos) continue;
                    const dist = getDistance(el.x, el.y, pos.x, pos.y);
                    if (dist < mejorDist && getDistance(posOwner.x, posOwner.y, pos.x, pos.y) < 1000) { objetivo = candidato; mejorDist = dist; }
                }
            }
            el.targetId = objetivo?.id || null;
            if (distOwner > 80) {
                const factorCatchUp = distOwner > 180 ? 1.35 : 1;
                moverElementalInvocado(el, destinoSeguimiento.x, destinoSeguimiento.y, velocidadSeguimiento * factorCatchUp, delta);
            }
            const ultimateLanzado = el.attackCooldown <= 0 && lanzarUltimateElementalSiProcede(el, ahora);
            if (!ultimateLanzado && objetivo) {
                const pos = posicionObjetivoElemental(objetivo);
                if (!pos) { el.targetId = null; continue; }
                const dist = getDistance(el.x, el.y, pos.x, pos.y);
                if (el.attackCooldown <= 0 && dist <= rangoAtaque) {
                    let skill = null;
                    if (el.skills.length && el.mana >= 6 && (ataqueInstantaneo || dist > CONFIG.ELEMENTAL_ALIADO.CUERPO_A_CUERPO + 20)) {
                        const afines = el.skills.filter(s => s.elemento === el.affinity);
                        let pool = (afines.length ? afines : el.skills).filter(s => !s.esUltimate);
                        if (el.affinity === 'oscuridad') {
                            // El elemental de sombra ya no depende de la Bola de Sombra:
                            // su kit es el aura maldita y el agujero negro. La bola solo
                            // sale de forma esporádica cuando no tiene otra habilidad.
                            const sinSombra = pool.filter(s => s.elemento !== 'oscuridad');
                            if (sinSombra.length) pool = sinSombra;
                            else if (Math.random() >= 0.2) pool = [];
                        }
                        if (pool.length) {
                            skill = pool[el._skillIndice++ % pool.length];
                            el.mana -= 6;
                        }
                    }
                    if (skill || (!ataqueInstantaneo && dist <= CONFIG.ELEMENTAL_ALIADO.CUERPO_A_CUERPO + 20)) {
                        el.attackCooldown = CONFIG.ELEMENTAL_ALIADO.COOLDOWN;
                        atacarConElementalInvocado(el, objetivo, skill);
                    } else if (el.affinity === 'oscuridad' && dist > CONFIG.ELEMENTAL_ALIADO.CUERPO_A_CUERPO + 20) {
                        // Ciclo sin proyectil: consume el cooldown para que la bola no salga en rafaga.
                        el.attackCooldown = CONFIG.ELEMENTAL_ALIADO.COOLDOWN;
                    }
                }
            }
        }
        if (!el.isMoving) {
            const ultimoEstado = el._estadoEnviado;
            if (ultimoEstado !== 'idle' || ahora - el._ultimoEnvio > 1000) {
                el._estadoEnviado = 'idle';
                emitirMovimientoElementalInvocado(el, true);
            }
        } else {
            el._estadoEnviado = 'moving';
            emitirMovimientoElementalInvocado(el);
        }
        if (el._hpEnviada !== el.hp || ahora - el._ultimoEnvio > 900) {
            el._hpEnviada = el.hp;
            io.emit('elementalInvocadoState', datosElementalInvocado(el));
        }
    }
}

setInterval(() => actualizarElementalesInvocados(150), 150);

// ═══════════════════════════════════════════════════════════════
// ═══ LOBO MASCOTA DEL CAZADOR (aliado sincronizado) ═══
// ═══════════════════════════════════════════════════════════════
// Persigue al Cazador, se pone delante para atacar enemigos, escala con el
// "daño/defensa de mascotas" de Artemisa. Puede aullar (cd 45s) para pedir
// ayuda e invoca un lobo ayudante temporal que se marcha corriendo.
function encontrarLoboPorId(id) { return lobosAliados.get(id) || null; }

function loboPrincipalDe(ownerId) {
    for (const l of lobosAliados.values()) if (l.ownerId === ownerId && !l.esAyudante) return l;
    return null;
}

function lobosDeJugador(ownerId) {
    const lista = [];
    for (const l of lobosAliados.values()) if (l.ownerId === ownerId) lista.push(l);
    return lista;
}

// Escalado con statsTotalesJugador. Artemisa aporta +1% daño y +1% defensa de mascotas por nivel.
function actualizarStatsLobo(lobo) {
    const j = players[lobo.ownerId];
    if (!j) return;
    const totales = statsTotalesJugador(lobo.ownerId);
    const C = CONFIG.LOBO_ALIADO;
    const art = nivelEspecialidadJugador(lobo.ownerId, 'artemisa');
    const artDano = 1 + art * 0.01;   // +1% daño de mascotas por nivel
    const artDef = 1 + art * 0.01;    // +1% defensa de mascotas por nivel
    const ay = lobo.esAyudante ? C.AYUDANTE : null;
    const multHp = ay ? (ay.hp || 1) : 1;
    const multDano = ay ? (ay.dano || 1) : 1;
    const multDef = ay ? (ay.def || 1) : 1;
    const multVel = ay ? (ay.velocidad || 1) : 1;
    const anteriorMaxHp = lobo.maxHp;
    lobo.maxHp = Math.max(1, Math.floor(totales.maxHp * C.ESCALA_HP * multHp));
    if (!lobo.stats) lobo.stats = {};
    Object.assign(lobo.stats, {
        ataqueFisico: Math.max(1, Math.floor(totales.ataqueFisico * C.ESCALA_DANO * multDano * artDano)),
        defensaFisica: Math.max(0, Math.floor(totales.defensaFisica * C.ESCALA_DEF * multDef * artDef)),
        defensaMagica: Math.max(0, Math.floor(totales.defensaMagica * C.ESCALA_DEF * multDef * artDef)),
        velocidad: Math.max(C.VELOCIDAD_MIN, Math.floor(totales.velocidad * C.ESCALA_VEL * multVel))
    });
    lobo.escalaVisual = ay ? (ay.escala || 1.3) : 1;
    if (!lobo.isAlive) { lobo.hp = 0; return; }
    if (!lobo.hp || lobo.maxHp > anteriorMaxHp) lobo.hp += Math.max(0, lobo.maxHp - anteriorMaxHp);
    lobo.hp = Math.min(lobo.hp, lobo.maxHp);
}

function datosLobo(l) {
    return {
        id: l.id, ownerId: l.ownerId, nombre: l.nombre, esAyudante: !!l.esAyudante,
        x: Math.round(l.x), y: Math.round(l.y), dir: l.dir, isMoving: l.isMoving,
        anim: l.anim || 'idle', corriendo: !!l.corriendo,
        hp: Math.round(l.hp), maxHp: l.maxHp, isAlive: l.isAlive, mapa: l.mapa,
        escala: l.escalaVisual || 1,
        cooldown: l.isAlive ? 0 : Math.max(0, Math.ceil((l.respawnAt - Date.now()) / 1000)),
        congeladoHasta: l.congeladoHasta || 0, aturdidoHasta: l.aturdidoHasta || 0
    };
}

function emitirLobo(l, evento = 'loboNew', destino = null) {
    const datos = datosLobo(l);
    if (destino) io.to(destino).emit(evento, datos);
    else io.emit(evento, datos);
}

function crearLobo(jugadorId) {
    const j = players[jugadorId];
    if (!j) return null;
    eliminarLoboPrincipal(jugadorId);
    const pos = posicionDeJugador(jugadorId);
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return null;
    const l = {
        id: `lobo_${jugadorId}`, ownerId: jugadorId, esLoboAliado: true, esAyudante: false,
        nombre: `Lobo de ${j.name}`,
        x: pos.x, y: pos.y + 42, mapa: mapaDeJugador(jugadorId),
        hp: 1, maxHp: 1, isAlive: true, isMoving: false, dir: 'Abajo',
        anim: 'idle', corriendo: false, stats: {}, attackCooldown: 0, respawnAt: 0,
        targetId: null, escalaVisual: 1, buffs: {},
        siguienteAullido: 0, siguienteDeteccion: 0, _patrulla: null, _esperaIdle: Date.now() + 1200,
        _proximaDecision: 0, atackVariant: 1, ultimoAtacanteId: null,
        _ultimoEnvio: 0, _estadoEnviado: '', _hpEnviada: -1
    };
    lobosAliados.set(l.id, l);
    actualizarStatsLobo(l);
    l.hp = l.maxHp;
    emitirLobo(l);
    io.emit('loboInvocado', { id: l.id, ownerId: jugadorId, x: Math.round(l.x), y: Math.round(l.y), mapa: l.mapa, ayudante: false });
    return l;
}

function invocarLoboAyudante(ownerId) {
    const j = players[ownerId];
    if (!j) return null;
    const pos = posicionDeJugador(ownerId);
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return null;
    const id = `lobo_ayudante_${ownerId}_${nextLoboId++}`;
    // Aparece fuera de la pantalla (a un costado aleatorio) y entra corriendo hacia el dueño.
    const mapa = mapaDeJugador(ownerId);
    const W = mapa === 'nevado' ? CONFIG.MAPAS.NEVADO.width : CONFIG.MAPAS.PRINCIPAL.width;
    const H = mapa === 'nevado' ? CONFIG.MAPAS.NEVADO.height : CONFIG.MAPAS.PRINCIPAL.height;
    const ang = Math.random() * Math.PI * 2;
    const off = CONFIG.LOBO_ALIADO.APARICION_OFFSET || 1000;
    const spawnX = Math.min(Math.max(pos.x + Math.cos(ang) * off, 45), W - 45);
    const spawnY = Math.min(Math.max(pos.y + Math.sin(ang) * off, 45), H - 45);
    const l = {
        id, ownerId, esLoboAliado: true, esAyudante: true,
        nombre: `Lobo Aliado de ${j.name}`,
        x: spawnX, y: spawnY, mapa,
        hp: 1, maxHp: 1, isAlive: true, isMoving: true, dir: 'Abajo',
        anim: 'walk', corriendo: true, stats: {}, attackCooldown: 0, respawnAt: 0,
        targetId: null, escalaVisual: 1.3, buffs: {},
        siguienteAullido: 0, siguienteDeteccion: 0, _patrulla: null, _esperaIdle: 0,
        _proximaDecision: 0, atackVariant: 1, ultimoAtacanteId: null,
        _ultimoEnvio: 0, _estadoEnviado: '', _hpEnviada: -1,
        _huidaAt: 0, _llego: false, _llegadaLimite: Date.now() + 12000, _huyendo: false, _puntoHuida: null
    };
    lobosAliados.set(id, l);
    actualizarStatsLobo(l);
    l.hp = l.maxHp;
    emitirLobo(l);
    io.emit('loboInvocado', { id: l.id, ownerId, x: Math.round(l.x), y: Math.round(l.y), mapa: l.mapa, ayudante: true });
    return l;
}

function eliminarLobo(id) {
    const l = lobosAliados.get(id);
    if (!l) return;
    clearTimeout(l.respawnTimer);
    lobosAliados.delete(id);
    io.emit('loboDestroy', { id: l.id, ownerId: l.ownerId });
}

function eliminarLoboPrincipal(ownerId) {
    const l = loboPrincipalDe(ownerId);
    if (l) eliminarLobo(l.id);
}

function eliminarLobosDeJugador(ownerId) {
    for (const l of lobosDeJugador(ownerId)) eliminarLobo(l.id);
}

function curarLobo(id, curacion) {
    const l = lobosAliados.get(id);
    if (!l || !l.isAlive) return 0;
    const antes = l.hp;
    l.hp = Math.min(l.maxHp, l.hp + Math.max(0, Math.floor(curacion)));
    const real = l.hp - antes;
    emitirLobo(l, 'loboState');
    return real;
}

function aplicarBuffLobo(id, tipo, datosBuff) {
    const l = lobosAliados.get(id);
    if (!l || !l.isAlive) return false;
    if (!l.buffs) l.buffs = {};
    l.buffs[tipo] = datosBuff;
    emitirLobo(l, 'loboState');
    return true;
}

function daniarLobo(id, dano, tipo = 'fisico', elemento = null, atacanteId = null, esCritico = false) {
    const l = lobosAliados.get(id);
    if (!l || !l.isAlive) return 0;
    
    // SACRIFICIO: Buscar caballero con sacrificio activo del mismo owner cercano
    const mapaLobo = l.mapa;
    let caballeroCercano = null;
    let menorDistancia = Infinity;
    
    for (const [pid, pj] of Object.entries(players)) {
        if (!pj || !pj.isAlive || pj.className !== 'CABALLERO') continue;
        if (pj.stats?.sacrificio <= 0 || !sacrificioActivoServer[pid]) continue;
        if (mapaDeJugador(pid) !== mapaLobo) continue;
        // Solo si el caballero es del mismo team o es el owner del lobo
        const tidLobo = playerTeam[l.ownerId];
        const tidCab = playerTeam[pid];
        if (l.ownerId !== pid && (!tidLobo || !tidCab || tidLobo !== tidCab)) continue;
        
        const rango = 50 + ((pj.stats.sacrificio || 0) * 2);
        const posCaballero = posicionDeJugador(pid);
        if (!posCaballero) continue;
        const dist = getDistance(l.x, l.y, posCaballero.x, posCaballero.y);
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
            if (caballeroCercano.hp <= 0 && mapaDeJugador(caballeroCercano.id) === 'nevado') matarJugadorEnNevado(caballeroCercano.id);
            else emitirStatsJugador(caballeroCercano.id);
            io.to(l.ownerId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${caballeroCercano.name} absorbio ${danoAbsorbido} de dano de tu lobo` });
            io.to(caballeroCercano.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Sacrificio: absorbiste ${danoAbsorbido} de dano (lobo)` });
            // Efecto visual de absorción
            io.emit('sacrificioAbsorbEffect', { caballeroId: caballeroCercano.id, objetivoId: l.id, objetivoX: l.x, objetivoY: l.y, danoAbsorbido, tipo: 'lobo' });
        }
    }
    
    let real = Math.max(0, Math.floor(dano - (l.stats.defensaFisica || 0)));
    const bdef = buffActivo(l, 'defFisica');
    if (bdef) real = Math.floor(real * (1 - bdef.valor));
    const bor = buffActivo(l, 'oracion');
    if (bor) real = Math.floor(real * (1 - (bor.defBonus || 0)));
    const _hpAntesGolpeLobo = l.hp;
    l.hp = Math.max(0, l.hp - real);
    if (atacanteId) l.ultimoAtacanteId = atacanteId;
    io.emit('loboDamaged', { id: l.id, ownerId: l.ownerId, hp: Math.round(l.hp), maxHp: l.maxHp, dmg: real, x: Math.round(l.x), y: Math.round(l.y), mapa: l.mapa, esCritico: !!esCritico });
    if (l.hp <= 0) {
        l.isAlive = false;
        l.isMoving = false;
        l.respawnAt = Date.now() + CONFIG.LOBO_ALIADO.RESPAWN;
        io.emit('loboDeath', { id: l.id, ownerId: l.ownerId, x: Math.round(l.x), y: Math.round(l.y), mapa: l.mapa, esLetalOCritica: !!(esCritico || real >= _hpAntesGolpeLobo) });
        if (l.esAyudante) { eliminarLobo(l.id); return real; }
        clearTimeout(l.respawnTimer);
        l.respawnTimer = setTimeout(() => {
            if (lobosAliados.get(l.id) !== l || l.isAlive) return;
            const owner = players[l.ownerId];
            if (!owner || owner.className !== 'CAZADOR' || !owner.isAlive) return;
            const pos = posicionDeJugador(l.ownerId);
            if (!pos) return;
            l.x = pos.x; l.y = pos.y + 42; l.mapa = mapaDeJugador(l.ownerId);
            l.isAlive = true; l.isMoving = false; l.buffs = {}; l.targetId = null;
            l.attackCooldown = 0; l.congeladoHasta = 0; l.aturdidoHasta = 0; l._patrulla = null;
            actualizarStatsLobo(l);
            l.hp = l.maxHp;
            emitirLobo(l);
            io.to(l.ownerId).emit('mensaje', 'Tu lobo se ha recuperado.');
        }, CONFIG.LOBO_ALIADO.RESPAWN);
    }
    return real;
}

function enemigosParaLobo(l) {
    const enemigos = [];
    if (l.mapa === 'principal') {
        esqueletos.forEach(e => { if (e.isAlive && !e.isAlly) enemigos.push(e); });
        invocadores.forEach(i => { if (i.isAlive) enemigos.push(i); });
        if (demonlord && demonlord.isAlive) enemigos.push(demonlord);   // el lobo también ataca al Demonlord
    } else if (l.mapa === 'nevado') {
        elementales.forEach(e => { if (e.isAlive) enemigos.push(e); });
    }
    return enemigos;
}

function posicionEnemigoLobo(o) {
    if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) return { x: o.x, y: o.y };
    return null;
}

function morirDemonlord(atacanteId) {
    if (!demonlord.isAlive || demonlord.hp > 0) return;
    if (atacanteId && !demonlord.attackers.includes(atacanteId)) demonlord.attackers.push(atacanteId);
    demonlord.hp = 0;
    demonlord.isAlive = false;
    demonlord.muerteTimestamp = Date.now();
    demonlord.casteandoHechizo = false;
    demonlord._atacandoServer = false;
    demonlord._estaRiendoServer = false;
    demonlord._risaHasta = 0;
    demonlord._hellActivo = false;
    demonlord._corriendoHasta = 0;
    demonlord.currentTarget = null;
    delete estadosAlterados.demonlord;
    const attackers = demonlord.attackers.slice();
    io.emit('demonlordDeath', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, attackers });
    registrarMuerteDemonlord();
    attackers.forEach(a => darExpAJugadorYEquipo(a, expZonaDemonlord()));
    setTimeout(() => {
        Object.assign(demonlord, {
            hp: CONFIG.DEMONLORD.MAX_HP, maxHp: CONFIG.DEMONLORD.MAX_HP,
            _multZona: 1, _baseZona: null, isAlive: true, x: 2000, y: 2600,
            dir: 'Abajo', attackers: [], currentTarget: null, attackCooldown: 0,
            isAttacking: false, casteandoHechizo: false, _atacandoServer: false,
            _estaRiendoServer: false, _risaHasta: 0, _hellActivo: false,
            _introActivo: false, _introInmuneHasta: 0, _introBurnTimer: null,
            _corriendoHasta: 0, _runCooldown: 0, hechizoCooldown: 0,
            flamaCooldown: 0, flamaExtCooldown: 0, debilidadHasta: 0,
            conoCooldown: 0, _conoPendiente: null,
            aturdido: false, congelado: false, hipnotizadoHasta: 0,
            hipnotizadoOwnerId: null, suenoHasta: 0, cegueraHasta: 0,
            buffs: {}, muerteTimestamp: null
        });
        escalaZonaStatsEnemigo(demonlord, 'principal');
        io.emit('demonlordRespawn', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, hp: demonlord.hp, maxHp: demonlord.maxHp });
    }, CONFIG.DEMONLORD.RESPAWN_TIME);
}

function reirDemonlord() {
    if (!demonlord.isAlive || !(demonlord.hp > 0) || demonlord._estaRiendoServer || demonlord._introActivo) return;
    demonlord._estaRiendoServer = true;
    demonlord._risaHasta = Date.now() + CONFIG.DEMONLORD.RISA_MS;
    // Tras reir no vuelve a patrullar: sigue descargando el ataque basico un rato
    demonlord._ataquesPostRisa = demonlord._risaHasta + 8000;
    demonlord._corriendoHasta = 0;
    io.emit('demonlordRisa', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, duracion: CONFIG.DEMONLORD.RISA_MS });
}

// El Demonlord es débil al agua/hielo: recibe +50% de daño de ese elemento
function aplicarDebilidadDemonlord(dano, elemento) {
    if (!elemento) return dano;
    const norm = e => (e === 'hielo') ? 'agua' : e;
    return (norm(elemento) === 'agua') ? Math.floor(dano * 1.5) : dano;
}

// El Demonlord es INMUNE a todo daño mientras dura la animación special_intro del teleport
// (tanto la fase reversa previa como la normal al aparecer). Ver bloque de teleport en la IA.
function dlInmune() {
    return !!(demonlord && demonlord.isAlive && demonlord._introInmuneHasta && Date.now() < demonlord._introInmuneHasta);
}

// Aura de fuego del Demonlord mientras dura la animación special_intro del teleport
// (reversa previa y normal al aparecer): quema a jugadores y enemigos que lo estén tocando.
function iniciarQuemaduraIntroDemonlord() {
    if (demonlord._introBurnTimer) return;
    demonlord._introBurnTimer = setInterval(() => {
        if (!demonlord || !demonlord.isAlive || !demonlord._introActivo) {
            clearInterval(demonlord._introBurnTimer);
            demonlord._introBurnTimer = null;
            return;
        }
        const RADIO_QUEMADURA_INTRO = 78;
        for (let id in players) {
            const p = players[id];
            if (!p || !p.isAlive || p.hp <= 0 || mapaDeJugador(id) !== 'principal') continue;
            if (getDistance(demonlord.x, demonlord.y, p.x, p.y) > RADIO_QUEMADURA_INTRO) continue;
            const danoFinal = recibirDanoPlayer(id, 'demonlord', calcularDanoFinal(id, 18, 'fuego', 'fuego', 'demonlord'));
            if (danoFinal <= 0) continue;
            p.hp = Math.max(0, p.hp - danoFinal);
            emitirStatsJugador(id);
            io.emit('demonlordIntroImpacto', { x: p.x, y: p.y, id: id, tipo: 'player' });
            if (!p._dlBurnFx || Date.now() > p._dlBurnFx) {
                p._dlBurnFx = Date.now() + 2000;
                io.emit('quemaduraPlayer', { playerId: id, duracion: 2200, danoPorTick: Math.floor(danoFinal * 0.4) });
            }
            if (p.hp <= 0) {
                p.isAlive = false;
                if (p.muerteTimestamp == null) p.muerteTimestamp = Date.now();
                emitirPlayerDeath(p.id, p, { asesinoDemonlord: true, esCritico: false });
                io.emit('demonlordIncinerado', { x: p.x, y: p.y, id: p.id, tipo: 'player' });
                setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME);
            }
        }
        const quemarEnemigoIntro = (e, esElem) => {
            if (!e || !e.isAlive || e.hp <= 0) return;
            if (getDistance(demonlord.x, demonlord.y, e.x, e.y) > RADIO_QUEMADURA_INTRO) return;
            io.emit('demonlordIntroImpacto', { x: e.x, y: e.y, id: e.id, tipo: esElem ? 'elemental' : 'enemigo' });
            const quemaActiva = esElem
                ? (e.quemadura && e.quemadura.fin > Date.now() + 400)
                : (estadosAlterados[e.id] && estadosAlterados[e.id].quemadura && estadosAlterados[e.id].quemadura.fin > Date.now() + 400);
            if (quemaActiva) return;
            if (esElem) {
                aplicarQuemaduraElemental(e, 6, 3, 'demonlord');
                if (e.quemadura) e.quemadura.incinero = true;
            } else {
                aplicarQuemadura(e.id, 60, 3, 'demonlord');
                const q = estadosAlterados[e.id] && estadosAlterados[e.id].quemadura;
                if (q) q.incinero = true;
            }
        };
        esqueletos.forEach(e => quemarEnemigoIntro(e, false));
        invocadores.forEach(e => quemarEnemigoIntro(e, false));
        elementales.forEach(e => quemarEnemigoIntro(e, true));
    }, 400);
}

function daniarDemonlord(dano, atacanteId, tipoDanio = null, esCritico = false, elemento = null) {
    if (!demonlord || !demonlord.isAlive) return 0;
    if (dlInmune()) return 0; // inmune durante la animación special_intro del teleport
    if (!Number.isFinite(dano)) return 0;
    if (elementoInmuneDeEnemigo(demonlord, elemento)) { emitirImpactoInmune(demonlord, elemento); return 0; }
    if (demonlord.debilidadHasta && demonlord.debilidadHasta > Date.now()) dano = Math.floor(dano * 1.25);
    dano = aplicarDebilidadDemonlord(dano, elemento);
    const mzDefDL = multZonaDificultad(demonlord.x, demonlord.y, 'principal');
    if (mzDefDL > 1) dano = Math.max(1, Math.floor(dano / mzDefDL));
    if (!demonlord.attackers) demonlord.attackers = [];
    if (atacanteId && !demonlord.attackers.includes(atacanteId)) demonlord.attackers.push(atacanteId);
    if (atacanteId && atacanteId !== 'demonlord') { demonlord.ultimoAtacante = Date.now(); demonlord.ultimoAtacanteId = atacanteId; }
    if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - dano);
    io.emit('enemyDamaged', { id: 'demonlord', x: Math.round(demonlord.x), y: Math.round(demonlord.y), dmg: dano, hp: demonlord.hp, maxHp: demonlord.maxHp, tipo: tipoDanio, esCritico: !!esCritico, esSuperCritico: esCritico === 2 || esCritico === 'super' });
    // Sonido de daño: el cliente lo reproduce SIEMPRE al recibir 'enemyDamaged' del demonlord
    // Cono de fuego de represalia: si el golpe viene de lejos, a veces responde con aliento.
    if (atacanteId && atacanteId !== 'demonlord' && !demonlordHipnotizado() && !demonlord._conoPendiente && Date.now() >= (demonlord.conoCooldown || 0) && demonlord.isAlive) {
        const objAtacante = players[atacanteId] || elementalesInvocados.get(atacanteId) || lobosAliados.get(atacanteId) || dragonNPC.encontrarDragon(atacanteId) || ilusionistaClones.get(atacanteId) || guardiasNPC.guardias.find(g => g.id === atacanteId && g.estado !== 'DEAD') || esqueletos.find(s => s.id === atacanteId) || invocadores.find(i => i.id === atacanteId);
        if (objAtacante && Number.isFinite(objAtacante.x) && Number.isFinite(objAtacante.y)) {
            const dRep = getDistance(demonlord.x, demonlord.y, objAtacante.x, objAtacante.y);
            if (dRep > 150 && dRep < 480 && Math.random() < 0.08) {
                demonlord._conoPendiente = { x: objAtacante.x, y: objAtacante.y, dirX: objAtacante.x - demonlord.x, dirY: objAtacante.y - demonlord.y };
            }
        }
    }
    if (!(demonlord.hp > 0)) morirDemonlord(atacanteId);
    return dano;
}

function aplicarDanioLoboAEnemigo(l, objetivo) {
    if (!objetivo?.isAlive) return;
    let dano = Math.max(1, Math.floor((l.stats.ataqueFisico || 1) * factorDanioPorMaldicion(l)));
    const batk = buffActivo(l, 'atkFisico');
    if (batk) dano = Math.floor(dano * (1 + batk.valor));
    const bor = buffActivo(l, 'oracion');
    if (bor) dano = Math.floor(dano * (1 + (bor.danoBonus || 0)));
    if (objetivo.id === 'demonlord') daniarDemonlord(dano, l.ownerId, 'mascota');
    else if (invocadores.some(i => i.id === objetivo.id)) daniarInvocador(objetivo.id, dano, l.ownerId, 'mascota');
    else {
        daniarEsqueleto(objetivo, l.ownerId, dano, null, 'mascota');
        // El esqueleto golpeado devuelve el golpe al lobo/ayudante (atacante cercano), no al dueño.
        //    Así los enemigos atacan al lobo en vez de ignorarlo y perseguir al Cazador.
        if (objetivo.isAlive) { objetivo.ultimoAtacante = Date.now(); objetivo.ultimoAtacanteId = l.id; }
    }
}

function atacarConLobo(l, objetivo) {
    if (!l.isAlive || !objetivo?.isAlive) return;
    const pos = posicionEnemigoLobo(objetivo);
    if (!pos) return;
    l.dir = Math.abs(pos.x - l.x) > Math.abs(pos.y - l.y) ? (pos.x > l.x ? 'Derecha' : 'Izquierda') : (pos.y > l.y ? 'Abajo' : 'Arriba');
    l.atackVariant = l.atackVariant === 1 ? 2 : 1;
    io.emit('loboAttack', {
        id: l.id, ownerId: l.ownerId, x: Math.round(l.x), y: Math.round(l.y), dir: l.dir,
        targetId: objetivo.id, variante: l.atackVariant, mapa: l.mapa
    });
    emitirMovimientoLobo(l, true);
    setTimeout(() => {
        if (!l.isAlive || lobosAliados.get(l.id) !== l) return;
        const objetivoActual = enemigosParaLobo(l).find(e => e.id === objetivo.id);
        if (!objetivoActual?.isAlive) return;
        const posActual = posicionEnemigoLobo(objetivoActual);
        if (!posActual) return;
        if (getDistance(l.x, l.y, posActual.x, posActual.y) > CONFIG.LOBO_ALIADO.CUERPO_A_CUERPO + 40) {
            io.emit('loboMiss', { id: l.id, targetId: objetivo.id, x: Math.round(posActual.x), y: Math.round(posActual.y), mapa: l.mapa });
            return;
        }
        aplicarDanioLoboAEnemigo(l, objetivoActual);
        io.emit('loboHit', { id: l.id, targetId: objetivo.id, x: Math.round(posActual.x), y: Math.round(posActual.y), mapa: l.mapa });
    }, 260);
}

function emitirMovimientoLobo(l, forzar = false) {
    const ahora = Date.now();
    if (!forzar && ahora - l._ultimoEnvio < 110) return;
    l._ultimoEnvio = ahora;
    io.emit('loboMoved', {
        id: l.id, ownerId: l.ownerId, x: Math.round(l.x), y: Math.round(l.y),
        dir: l.dir, isMoving: l.isMoving, anim: l.anim || 'idle', corriendo: !!l.corriendo, mapa: l.mapa
    });
}

function moverLoboHacia(l, destinoX, destinoY, velocidad, delta) {
    const dx = destinoX - l.x, dy = destinoY - l.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return false;
    const paso = Math.min(dist, velocidad * delta / 1000);
    const maxY = l.mapa === 'nevado' ? CONFIG.MAPAS.NEVADO.height - 45 : 2955;
    l.x = Math.min(Math.max(l.x + dx / dist * paso, 45), 2955);
    l.y = Math.min(Math.max(l.y + dy / dist * paso, 45), maxY);
    l.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Derecha' : 'Izquierda') : (dy > 0 ? 'Abajo' : 'Arriba');
    l.isMoving = true;
    return true;
}

function posicionSeguimientoLobo(owner) {
    const distancia = 58;
    switch (owner.dir) {
        case 'Derecha': return { x: owner.x - distancia, y: owner.y + 8 };
        case 'Izquierda': return { x: owner.x + distancia, y: owner.y + 8 };
        case 'Arriba': return { x: owner.x, y: owner.y + distancia };
        default: return { x: owner.x, y: owner.y + distancia };
    }
}

// Aullido para pedir ayuda: cooldown 45s, llama a un lobo ayudante extra.
function intentarAullidoLobo(l, ahora, motivo) {
    if (l.esAyudante) return false;
    if (ahora < (l.siguienteAullido || 0)) return false;
    for (const otro of lobosAliados.values()) {
        if (otro !== l && otro.ownerId === l.ownerId && otro.esAyudante && otro.isAlive) return false;
    }
    l.siguienteAullido = ahora + CONFIG.LOBO_ALIADO.COOLDOWN_AULLIDO;
    io.emit('loboAullido', { id: l.id, ownerId: l.ownerId, x: Math.round(l.x), y: Math.round(l.y), mapa: l.mapa, motivo: motivo || 'ayuda' });
    // El ayudante no aparece junto al jugador: 5s después del aullido entra corriendo desde fuera de la pantalla.
    const ownerIdAux = l.ownerId;
    setTimeout(() => {
        const j = players[ownerIdAux];
        if (!j || j.className !== 'CAZADOR' || !j.isAlive) return;
        invocarLoboAyudante(ownerIdAux);
    }, CONFIG.LOBO_ALIADO.DEMORA_AYUDANTE || 5000);
    return true;
}

function actualizarLobos(delta) {
    const ahora = Date.now();
    for (const l of [...lobosAliados.values()]) {
        if (!l.isAlive) {
            // Sincronizar el conteo de respawn de vez en cuando
            if (ahora - (l._ultimoEnvio || 0) > 1000) { l._ultimoEnvio = ahora; emitirLobo(l, 'loboState'); }
            continue;
        }
        const owner = players[l.ownerId];
        if (!owner || owner.className !== 'CAZADOR') { eliminarLobo(l.id); continue; }
        l.mapa = mapaDeJugador(l.ownerId);
        if (l.attackCooldown > 0) l.attackCooldown -= delta;
        if ((l.congeladoHasta || 0) > ahora || (l.aturdidoHasta || 0) > ahora) {
            l.isMoving = false;
            emitirMovimientoLobo(l, true);
            continue;
        }
        const posOwner = posicionDeJugador(l.ownerId);
        const velocidadBase = l.stats.velocidad || CONFIG.LOBO_ALIADO.VELOCIDAD_MIN;

        // Ayudante temporal: entra corriendo desde fuera de pantalla, ayuda 5s al llegar y se retira corriendo.
        if (l.esAyudante) {
            if (!l._huyendo && !l._llego) {
                // Llega cuando alcanza al lobo base o al Cazador: desde ESE momento cuentan sus 5 segundos.
                const distD = posOwner ? getDistance(l.x, l.y, posOwner.x, posOwner.y) : Infinity;
                let distLoboBase = Infinity;
                for (const otro of lobosAliados.values()) {
                    if (otro !== l && otro.ownerId === l.ownerId && !otro.esAyudante && otro.isAlive) {
                        distLoboBase = Math.min(distLoboBase, getDistance(l.x, l.y, otro.x, otro.y));
                    }
                }
                if (distD <= 170 || distLoboBase <= 170) { l._llego = true; l._huidaAt = ahora + CONFIG.LOBO_ALIADO.DURACION_AYUDANTE; }
                else if (ahora >= (l._llegadaLimite || 0)) { l._llego = true; l._huidaAt = ahora; }
            }
            if (!l._huyendo && !l._llego) {
                // Todavía no llegó: corre directo al lobo base (o al Cazador) sin desviarse a atacar.
                l.anim = 'walk'; l.corriendo = true; l.isMoving = true;
                let destino = posOwner;
                for (const otro of lobosAliados.values()) {
                    if (otro !== l && otro.ownerId === l.ownerId && !otro.esAyudante && otro.isAlive) { destino = { x: otro.x, y: otro.y }; break; }
                }
                if (destino) moverLoboHacia(l, destino.x, destino.y, velocidadBase * 1.35, delta);
                emitirMovimientoLobo(l);
                continue;
            }
            if (!l._huyendo && l._llego && ahora >= (l._huidaAt || 0)) {
                l._huyendo = true;
                const origen = posOwner || { x: l.x, y: l.y };
                const ang = Math.atan2(l.y - origen.y, (l.x - origen.x) || 0.01);
                const maxY = l.mapa === 'nevado' ? CONFIG.MAPAS.NEVADO.height - 60 : CONFIG.MAPAS.PRINCIPAL.height - 60;
                l._puntoHuida = {
                    x: Math.min(Math.max(l.x + Math.cos(ang) * 1400, 60), CONFIG.MAPAS.PRINCIPAL.width - 60),
                    y: Math.min(Math.max(l.y + Math.sin(ang) * 1400, 60), maxY)
                };
            }
            if (l._huyendo) {
                l.isMoving = false;
                l.anim = 'walk';
                l.corriendo = true;
                if (l._puntoHuida) moverLoboHacia(l, l._puntoHuida.x, l._puntoHuida.y, velocidadBase * 1.4, delta);
                emitirMovimientoLobo(l);
                if (!l._puntoHuida || getDistance(l.x, l.y, l._puntoHuida.x, l._puntoHuida.y) < 40) eliminarLobo(l.id);
                continue;
            }
        }

        if (!posOwner || !Number.isFinite(posOwner.x) || !Number.isFinite(posOwner.y)) {
            l.isMoving = false;
            emitirMovimientoLobo(l, true);
            continue;
        }
        let distOwner = getDistance(l.x, l.y, posOwner.x, posOwner.y);
        if (distOwner > 1200) {
            // Demasiado lejos: reaparece junto al dueño
            l.x = posOwner.x; l.y = posOwner.y + 42; l.mapa = mapaDeJugador(l.ownerId);
            distOwner = 42;
            emitirMovimientoLobo(l, true);
        }

        // Aullido de ayuda SOLO si muchos enemigos (5+) acorralan al lobo o al Cazador.
        //    Cooldown de 2 min (lo maneja intentarAullidoLobo). Llama a un lobo ayudante.
        {
            const enemigosLobo = enemigosParaLobo(l);
            const contarCerca = (px, py) => enemigosLobo.filter(e => { const ep = posicionEnemigoLobo(e); return ep && getDistance(px, py, ep.x, ep.y) <= 240; }).length;
            const loboAcorralado = contarCerca(l.x, l.y) >= 5;
            const ownerAcorralado = contarCerca(posOwner.x, posOwner.y) >= 5;
            if ((loboAcorralado || ownerAcorralado) && ahora >= (l.siguienteAullido || 0)) {
                const motivo = loboAcorralado ? 'lobo_acorralado' : 'owner_acorralado';
                if (intentarAullidoLobo(l, ahora, motivo)) continue;
            }
        }

        // Buscar objetivo (enemigo cercano válido)
        let objetivo = enemigosParaLobo(l).find(e => e.id === l.targetId);
        const valido = cand => {
            const p = posicionEnemigoLobo(cand);
            return p && getDistance(l.x, l.y, p.x, p.y) <= CONFIG.LOBO_ALIADO.RANGO_DETECCION + 140
                && getDistance(posOwner.x, posOwner.y, p.x, p.y) < 900;
        };
        if (objetivo && !valido(objetivo)) objetivo = null;
        if (!objetivo) {
            let mejor = CONFIG.LOBO_ALIADO.RANGO_DETECCION;
            for (const cand of enemigosParaLobo(l)) {
                const p = posicionEnemigoLobo(cand);
                if (!p) continue;
                const d = getDistance(l.x, l.y, p.x, p.y);
                if (d < mejor && getDistance(posOwner.x, posOwner.y, p.x, p.y) < 900) { objetivo = cand; mejor = d; }
            }
        }
        l.targetId = objetivo?.id || null;
        l.isMoving = false;
        l.corriendo = false;

        if (objetivo) {
            const p = posicionEnemigoLobo(objetivo);
            // Avisar de la detección (sonido) con cooldown interno
            if (ahora >= (l.siguienteDeteccion || 0)) {
                l.siguienteDeteccion = ahora + 4000;
                io.emit('loboDeteccion', { id: l.id, ownerId: l.ownerId, x: Math.round(l.x), y: Math.round(l.y), mapa: l.mapa });
            }
            const d = getDistance(l.x, l.y, p.x, p.y);
            if (d > CONFIG.LOBO_ALIADO.RANGO_ATAQUE) {
                // Alcanzar al enemigo: "corre" usando walk con animación más rápida
                l.anim = 'walk';
                l.corriendo = true;
                moverLoboHacia(l, p.x, p.y, velocidadBase * 1.35, delta);
            } else {
                // En rango: mirar al enemigo y atacar
                l.anim = 'idle';
                l.dir = Math.abs(p.x - l.x) > Math.abs(p.y - l.y) ? (p.x > l.x ? 'Derecha' : 'Izquierda') : (p.y > l.y ? 'Abajo' : 'Arriba');
                if (l.attackCooldown <= 0) {
                    l.attackCooldown = CONFIG.LOBO_ALIADO.COOLDOWN;
                    atacarConLobo(l, objetivo);
                }
            }
        } else {
            // Sin enemigos: volver junto al dueño. Si quedó lejos, corre (walk rápido) para alcanzarlo; cerca, camina.
            const destino = posicionSeguimientoLobo(owner);
            if (distOwner > 130) {
                l.anim = 'walk';
                if (distOwner > 340) {
                    // Muy lejos: corre usando el sprite de walk más rápido
                    l.corriendo = true;
                    moverLoboHacia(l, destino.x, destino.y, velocidadBase * 1.35, delta);
                } else {
                    // Distancia media: camina tranquilo hacia el dueño
                    l.corriendo = false;
                    moverLoboHacia(l, destino.x, destino.y, velocidadBase * 0.7, delta);
                }
            } else {
                // Zona tranquila: casi siempre idle, con algún recorrido corto y lento de vez en cuando
                if (!l._patrulla || ahora >= l._patrulla.fin) {
                    l._patrulla = null;
                    if (ahora >= (l._proximaPatrulla || 0)) {
                        // Recorrido corto y lento, y luego un descanso largo en idle
                        const radio = 26 + Math.random() * 54;
                        const ang = Math.random() * Math.PI * 2;
                        l._patrulla = { x: l.x + Math.cos(ang) * radio, y: l.y + Math.sin(ang) * radio, fin: ahora + 1600 + Math.random() * 1600 };
                        l._proximaPatrulla = ahora + 16000 + Math.random() * 16000;
                    }
                }
                if (l._patrulla && ahora < l._patrulla.fin) {
                    l.anim = 'walk';
                    l.corriendo = false;
                    if (!moverLoboHacia(l, l._patrulla.x, l._patrulla.y, velocidadBase * 0.5, delta)) l._patrulla = null;
                } else {
                    l.anim = 'idle';
                }
            }
        }

        // Sincronizar movimiento / estado / hp
        if (l.isMoving) {
            l._estadoEnviado = 'moving';
            emitirMovimientoLobo(l);
        } else if (l._estadoEnviado !== 'idle' || ahora - l._ultimoEnvio > 1000) {
            l._estadoEnviado = 'idle';
            emitirMovimientoLobo(l, true);
        }
        if (l._hpEnviada !== Math.round(l.hp) || ahora - l._ultimoEnvio > 900) {
            l._hpEnviada = Math.round(l.hp);
            emitirLobo(l, 'loboState');
        }
    }
}

setInterval(() => actualizarLobos(150), 150);

function generarRocas() { rocas = []; for (let i = 0; i < CONFIG.ROCAS.CANTIDAD_INICIAL; i++) { const pos = posicionSpawnEnemigo(); rocas.push({ id: 'roca_' + i, x: pos.x, y: pos.y, activo: true, mapa: 'principal' }); } }
function generarMinas() { minas = []; for (let i = 0; i < CONFIG.MINAS.CANTIDAD_INICIAL; i++) { const pos = posicionSpawnEnemigo(); minas.push({ id: 'mina_' + i, x: pos.x, y: pos.y, activo: true, mapa: 'principal', materiales: CONFIG.MINAS.MATERIALES_POR_MINA }); } }
function generarEsqueletosIniciales() { esqueletos.length = 0; for (let i = 0; i < 100; i++) { const pos = posicionSpawnEnemigo(); esqueletos.push({ id: 'esqueleto_' + (nextSkeletonId++), x: pos.x, y: pos.y, hp: CONFIG.SKELETON.MAX_HP, maxHp: CONFIG.SKELETON.MAX_HP, isAlive: true, isAlly: false, ownerId: null, targetId: null, targetType: null, dir: 'Abajo', attackCooldown: 0, damageBonus: 0, baseDamage: CONFIG.SKELETON.ATTACK_DAMAGE, attackers: [], aturdido: false, mapa: 'principal' }); } return esqueletos; }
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
function generarInvocadores() { invocadores.length = 0; for (let i = 0; i < CONFIG.INVOCADOR.CANTIDAD; i++) { const pos = posicionSpawnEnemigo(); invocadores.push({ id: 'invocador_' + (nextInvocadorId++), x: pos.x, y: pos.y, hp: CONFIG.INVOCADOR.MAX_HP, maxHp: CONFIG.INVOCADOR.MAX_HP, isAlive: true, dir: 'Abajo', estado: 'idle', attackCooldown: 0, furiaCooldown: 0, furiaActiva: false, furiaFin: 0, golpesRecibidos: [], escapeInicio: 0, teleportDestino: null, mapa: 'principal', esInvocador: true, velActual: CONFIG.INVOCADOR.SPEED, atacandoMelee: false, atacandoHechizo: false, ultimoAtaqueMelee: 0 }); } console.log(`${invocadores.length} invocadores generados`); }

function buscarObjetivo(e) { const ahora = Date.now();
    // ═══ ILUSIONISTA: Nota Falsa (confusión) -> el enemigo ataca a sus propios aliados ═══
    if (e.confusionHasta && e.confusionHasta > ahora) {
        let aliadoEnemigo = null, dMin = Infinity;
        for (const oe of esqueletos) {
            if (oe.isAlive && !oe.isAlly && oe.id !== e.id && (oe.mapa || 'principal') === (e.mapa || 'principal')) {
                const d = getDistance(e.x, e.y, oe.x, oe.y);
                if (d < dMin && d < CONFIG.SKELETON.VISION_RANGE) { dMin = d; aliadoEnemigo = oe; }
            }
        }
        for (const inv of invocadores) {
            if (inv.isAlive) {
                const d = getDistance(e.x, e.y, inv.x, inv.y);
                if (d < dMin && d < CONFIG.SKELETON.VISION_RANGE) { dMin = d; aliadoEnemigo = inv; }
            }
        }
        if (demonlord && demonlord.isAlive) {
            const d = getDistance(e.x, e.y, demonlord.x, demonlord.y);
            if (d < dMin && d < CONFIG.SKELETON.VISION_RANGE) { dMin = d; aliadoEnemigo = demonlord; }
        }
        if (aliadoEnemigo) return { closest: aliadoEnemigo, closestDist: dMin, closestType: 'confusion_aliado' };
    }
    // ═══ ILUSIONISTA: Acorde Espejo (clones señuelo con prioridad de taunt) ═══
    let clonClosest = null, clonDist = Infinity, clonScore = Infinity;
    for (const cl of ilusionistaClones.values()) {
        if (!cl.isAlive || cl.mapa !== 'principal' || estaEnZonaSegura(cl.x, cl.y)) continue;
        const d = getDistance(e.x, e.y, cl.x, cl.y);
        if (d < CONFIG.SKELETON.VISION_RANGE * 1.25 && !bloqueadoPorMuroSonoro(e.x, e.y, cl.x, cl.y, 'principal')) {
            const score = d * 0.25;
            if (score < clonScore) { clonScore = score; clonDist = d; clonClosest = cl; }
        }
    }
    if (clonClosest) return { closest: clonClosest, closestDist: clonDist, closestType: 'clon_ilusionista' };
    if (e.ultimoAtacante && e.ultimoAtacanteId && ahora - e.ultimoAtacante < 3000) { let atacante = players[e.ultimoAtacanteId] || elementalesInvocados.get(e.ultimoAtacanteId) || encontrarElementalInvocadoPorId(e.ultimoAtacanteId) || esqueletos.find(s => s.id === e.ultimoAtacanteId) || (demonlord.id === e.ultimoAtacanteId ? demonlord : null) || invocadores.find(i => i.id === e.ultimoAtacanteId) || lobosAliados.get(e.ultimoAtacanteId) || dragonNPC.encontrarDragon(e.ultimoAtacanteId) || guardiasNPC.guardias.find(g => g.id === e.ultimoAtacanteId && g.estado !== 'DEAD'); if (atacante && atacante.isAlive !== false && !jugadorEnSigilo(atacante) && !dragonNPC.jugadorVolandoEnMontura(e.ultimoAtacanteId)) { return { closest: atacante, closestDist: getDistance(e.x, e.y, atacante.x, atacante.y), closestType: 'aggro' }; } } let closest = null, closestDist = Infinity, closestType = null; for (let id in players) { let p = players[id]; if (p && p.isAlive && !jugadorEnSigilo(p) && !dragonNPC.jugadorVolandoEnMontura(id) && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') { let d = getDistance(e.x, e.y, p.x, p.y); let rangoVis = CONFIG.SKELETON.VISION_RANGE * pasoMudoFactor(id); if (d < closestDist && d < rangoVis && !bloqueadoPorMuroSonoro(e.x, e.y, p.x, p.y, 'principal')) { closestDist = d; closest = p; closestType = 'player'; } } } for (let oe of esqueletos) { if (oe.isAlive && oe.isAlly && oe.id !== e.id) { let d = getDistance(e.x, e.y, oe.x, oe.y); if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = oe; closestType = 'ally_skeleton'; } } } // NUEVO: buscar guardias como objetivo
    for (const el of elementalesInvocados.values()) {
        if (el.isAlive && el.mapa === 'principal' && !estaEnZonaSegura(el.x, el.y)) {
            const d = getDistance(e.x, e.y, el.x, el.y);
            if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = el; closestType = 'elemental_invocado'; }
        }
    }
    // Lobos del Cazador (mascotas) como objetivo
    for (const lb of lobosAliados.values()) {
        if (lb.isAlive && lb.mapa === 'principal' && !estaEnZonaSegura(lb.x, lb.y)) {
            const d = getDistance(e.x, e.y, lb.x, lb.y);
            if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = lb; closestType = 'lobo'; }
        }
    }
    // Dragones Bebé como objetivo (en parabola de flanqueo "los pierden de vista")
    for (const dr of dragonNPC.dragones.values()) {
        if (dr.isAlive && !dr.enParabola && dr.mapa === 'principal' && !estaEnZonaSegura(dr.x, dr.y)) {
            const d = getDistance(e.x, e.y, dr.x, dr.y);
            if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = dr; closestType = 'dragon'; }
        }
    }
        for (const g of guardiasNPC.guardias) {
          if (g.estado === 'DEAD' || estaEnZonaSegura(g.x, g.y)) continue;
          let d = getDistance(e.x, e.y, g.x, g.y);
          if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) {
            closestDist = d;
            closest = g;
            closestType = 'guardia';
          }
        }
        if (demonlord && demonlord.isAlive) { let d = getDistance(e.x, e.y, demonlord.x, demonlord.y); if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = demonlord; closestType = 'demonlord'; } } return { closest, closestDist, closestType }; }


function buscarObjetivoAliado(e) {
    const owner = players[e.ownerId];
    if (!owner || !owner.isAlive) return { closest: null, closestDist: Infinity };
    const rango = CONFIG.SKELETON.ALLY_CHASE_RANGE;
    const objetivoValido = objetivo => objetivo && objetivo.isAlive !== false && getDistance(owner.x, owner.y, objetivo.x, objetivo.y) <= rango;
    const ahora = Date.now();
    if (e.ultimoAtacante && e.ultimoAtacanteId && ahora - e.ultimoAtacante < 3000) {
        const atacante = esqueletos.find(s => s.id === e.ultimoAtacanteId && !s.isAlly) || (demonlord.id === e.ultimoAtacanteId ? demonlord : null) || invocadores.find(i => i.id === e.ultimoAtacanteId);
        if (objetivoValido(atacante)) return { closest: atacante, closestDist: getDistance(e.x, e.y, atacante.x, atacante.y) };
    }
    let closest = null, closestDist = Infinity;
    for (const oe of esqueletos) {
        if (oe.isAlive && !oe.isAlly && oe.id !== e.id && objetivoValido(oe)) {
            const d = getDistance(e.x, e.y, oe.x, oe.y);
            if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = oe; }
        }
    }
    if (objetivoValido(demonlord)) {
        const d = getDistance(e.x, e.y, demonlord.x, demonlord.y);
        if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = demonlord; }
    }
    for (const inv of invocadores) {
        if (objetivoValido(inv)) {
            const d = getDistance(e.x, e.y, inv.x, inv.y);
            if (d < closestDist && d < CONFIG.SKELETON.VISION_RANGE) { closestDist = d; closest = inv; }
        }
    }
    return { closest, closestDist };
}

function invocarEsqueletosDelInvocador(invocadorId) { const inv = invocadores.find(i => i.id === invocadorId); if (!inv || !inv.isAlive) return; const propios = esqueletos.filter(e => e.isAlive && e.ownerId === inv.id); if (propios.length >= CONFIG.INVOCADOR.MAX_SKELETONS) return; const faltantes = CONFIG.INVOCADOR.MAX_SKELETONS - propios.length; const aInvocar = Math.min(CONFIG.INVOCADOR.SUMMON_BATCH, faltantes); for (let i = 0; i < aInvocar; i++) { const id = 'esqueleto_' + (nextSkeletonId++); let x = inv.x, y = inv.y; for (let intento = 0; intento < 12; intento++) { const angulo = Math.random() * Math.PI * 2; const dist = 40 + Math.random() * (CONFIG.INVOCADOR.SUMMON_RADIUS - 40); x = Math.min(Math.max(inv.x + Math.cos(angulo) * dist, 50), 2950); y = Math.min(Math.max(inv.y + Math.sin(angulo) * dist, 50), 2950); if (!estaEnCiudadSpawn(x, y)) break; } if (estaEnCiudadSpawn(x, y)) { const posFuera = posicionSpawnEnemigo(); x = posFuera.x; y = posFuera.y; } const nuevoEsq = { id: id, x: x, y: y, hp: CONFIG.SKELETON.MAX_HP, maxHp: CONFIG.SKELETON.MAX_HP, isAlive: true, isAlly: false, ownerId: inv.id, targetId: null, targetType: null, dir: 'Abajo', attackCooldown: 0, damageBonus: 0, baseDamage: CONFIG.SKELETON.ATTACK_DAMAGE, attackers: [], aturdido: false, mapa: 'principal', speedBonus: 0, esInvocado: true, ultimoAtacante: 0, ultimoAtacanteId: null }; esqueletos.push(nuevoEsq); io.emit('esqueletoNew', { id: id, x: x, y: y }); } io.emit('invocadorAttack', { id: inv.id, dir: inv.dir }); }

function activarFuriaInvocador(invocadorId, cooldownPersonalizado = null, minEsqueletos = null) {
    const inv = invocadores.find(i => i.id === invocadorId);
    if (!inv || !inv.isAlive || inv.furiaActiva) return;
    const misEsq = esqueletos.filter(e => e.isAlive && e.ownerId === inv.id);
    const minEsq = minEsqueletos != null ? minEsqueletos : CONFIG.INVOCADOR.FURIA_MIN_SKELETONS;
    if (misEsq.length < minEsq) return;
    const ahora = Date.now();
    const cooldown = cooldownPersonalizado != null ? cooldownPersonalizado : CONFIG.INVOCADOR.FURIA_COOLDOWN;
    if (ahora - inv.furiaCooldown < cooldown) return;
    inv.furiaActiva = true;
    inv.furiaFin = ahora + CONFIG.INVOCADOR.FURIA_DURATION;
    inv.furiaCooldown = ahora;
    const bonus = CONFIG.INVOCADOR.FURIA_MULTIPLIER - 1;
    const bonusVel = CONFIG.INVOCADOR.FURIA_SPEED_MULTIPLIER - 1; // la velocidad sube más que el daño
    const ids = [];
    misEsq.forEach(e => {
        e.damageBonus = Math.floor(CONFIG.SKELETON.ATTACK_DAMAGE * bonus);
        e.speedBonus = bonusVel;
        ids.push(e.id);
    });
    io.emit('invocadorFuria', { invocadorId: inv.id, esqueletosIds: ids, bonusDano: bonus, bonusVel: bonusVel, duracion: CONFIG.INVOCADOR.FURIA_DURATION });
}

function desactivarFuriaInvocador(invocadorId) {
    const inv = invocadores.find(i => i.id === invocadorId);
    if (!inv || !inv.furiaActiva) return;
    inv.furiaActiva = false;
    const ids = [];
    esqueletos.filter(e => e.ownerId === inv.id).forEach(e => {
        e.damageBonus = 0;
        e.speedBonus = 0;
        ids.push(e.id);
    });
    io.emit('invocadorFuriaEnd', { invocadorId: inv.id, esqueletosIds: ids });
}

function teletransportarInvocador(invocadorId) { const inv = invocadores.find(i => i.id === invocadorId); if (!inv || !inv.isAlive) return; const atacanteCercano = players[inv.ultimoAtacanteId]; let cx = inv.x, cy = inv.y; if (atacanteCercano && atacanteCercano.isAlive) { cx = atacanteCercano.x; cy = atacanteCercano.y; } let nuevoX, nuevoY, intentos = 0, valido = false; while (!valido && intentos < 20) { intentos++; const angulo = Math.random() * Math.PI * 2; const dist = CONFIG.INVOCADOR.TELEPORT_MIN_DIST + Math.random() * (CONFIG.INVOCADOR.TELEPORT_MAX_DIST - CONFIG.INVOCADOR.TELEPORT_MIN_DIST); nuevoX = Math.min(Math.max(cx + Math.cos(angulo) * dist, 100), 2900); nuevoY = Math.min(Math.max(cy + Math.sin(angulo) * dist, 100), 2900); if (!colisionaConObjeto(nuevoX, nuevoY, 50) && !estaEnCiudadSpawn(nuevoX, nuevoY)) valido = true; } if (!valido) { const posTele = posicionSpawnEnemigo(); nuevoX = posTele.x; nuevoY = posTele.y; } inv.x = nuevoX; inv.y = nuevoY; inv.golpesRecibidos = []; inv.ultimoAtacante = 0; inv.ultimoAtacanteId = null; inv.estado = 'reaparecer'; io.emit('invocadorTeleportEnd', { id: inv.id, x: inv.x, y: inv.y }); }

function daniarInvocador(invocadorId, danio, atacanteId, tipoDanio = null, esCritico = false, ignorarEspejo = false) { const inv = invocadores.find(i => i.id === invocadorId); if (inv) despertarSiDuerme(inv); if (!inv || !inv.isAlive) return; const espejo = ignorarEspejo ? { dano: danio, devolver: 0, escapar: false } : verificarGolpeEspejismo(inv, atacanteId, danio); if (espejo.dano <= 0 && !espejo.escapar) return; danio = Math.max(1, Math.floor(espejo.dano)); if (inv.debilidadHasta && inv.debilidadHasta > Date.now()) danio = Math.floor(danio * 1.25); const mzDefInv = multZonaDificultad(inv.x, inv.y, 'principal'); if (mzDefInv > 1) danio = Math.max(1, Math.floor(danio / mzDefInv)); const ahora = Date.now(); inv.golpesRecibidos.push(ahora); inv.golpesRecibidos = inv.golpesRecibidos.filter(t => ahora - t < CONFIG.INVOCADOR.HIT_WINDOW); inv.ultimoAtacante = ahora; inv.ultimoAtacanteId = atacanteId; const _hpAntesGolpeInv = inv.hp; inv.hp = Math.max(0, inv.hp - danio); io.emit('enemyDamaged', { id: inv.id, x: inv.x, y: inv.y, dmg: danio, tipo: tipoDanio, esCritico: !!esCritico, esSuperCritico: esCritico === 2 || esCritico === 'super' }); if (inv.hp <= 0) { inv.isAlive = false; const mzLootInv = multZonaDificultad(inv.x, inv.y, 'principal'); if (inv.furiaActiva) desactivarFuriaInvocador(inv.id); else esqueletos.filter(e => e.ownerId === inv.id).forEach(e => { e.damageBonus = 0; e.speedBonus = 0; }); const oro = Math.floor((CONFIG.INVOCADOR.DROP_ORO.min + Math.floor(Math.random() * (CONFIG.INVOCADOR.DROP_ORO.max - CONFIG.INVOCADOR.DROP_ORO.min + 1))) * mzLootInv); io.emit('crearMonedaServidor', { x: inv.x, y: inv.y, cantidad: aplicarOroExtra(atacanteId, oro) }); if (Math.random() < 0.5) io.emit('dropPocion', { x: inv.x + 20, y: inv.y, tipo: 'hp', cantidad: CONFIG.INVOCADOR.DROP_POCION_HP }); if (Math.random() < 0.5) io.emit('dropPocion', { x: inv.x - 20, y: inv.y, tipo: 'mana', cantidad: CONFIG.INVOCADOR.DROP_POCION_MANA }); if (Math.random() < Math.min(0.9, CONFIG.INVOCADOR.DROP_ITEM_RARO * mzLootInv)) { const items = ['espada_2', 'escudo_2', 'armadura_2']; dropearItem(inv.x, inv.y + 30, items[Math.floor(Math.random() * items.length)]); } dropLegendario(atacanteId, inv.x + 40, inv.y + 50, 'invocador', mzLootInv); if (Math.random() < Math.min(0.9, 0.25 * mzLootInv)) dropearItem(inv.x - 40, inv.y + 50, 'bastondehueso'); if (Math.random() < Math.min(0.9, 0.15 * mzLootInv)) dropearItem(inv.x - 20, inv.y + 60, 'bastondehueso_1'); if (Math.random() < Math.min(0.9, 0.08 * mzLootInv)) dropearItem(inv.x, inv.y + 70, 'bastondehueso_2'); if (Math.random() < Math.min(0.9, 0.04 * mzLootInv)) dropearItem(inv.x + 20, inv.y + 80, 'bastondehueso_3'); darExpAJugadorYEquipo(atacanteId, Math.floor(CONFIG.INVOCADOR.EXP * mzLootInv)); const ligaInv = getLigaDeJugador(atacanteId); if (ligaInv) aportarProgresoMision(ligaInv, 'matar_invocadores', 1); io.emit('invocadorDeath', { id: inv.id, x: inv.x, y: inv.y, atacanteId, esLetalOCritica: !!(esCritico || danio >= _hpAntesGolpeInv) }); setTimeout(() => { inv.hp = CONFIG.INVOCADOR.MAX_HP; inv.isAlive = true; const posInv = posicionSpawnEnemigo(); inv.x = posInv.x; inv.y = posInv.y; inv.golpesRecibidos = []; inv.estado = 'idle'; inv.furiaActiva = false; inv.aturdido = false; inv.congelado = false; inv.agarradoPorDragon = false; inv.atacandoMelee = false; inv.atacandoHechizo = false; inv.ultimoAtacante = 0; inv.ultimoAtacanteId = null; io.emit('invocadorNew', { id: inv.id, x: inv.x, y: inv.y }); }, CONFIG.INVOCADOR.RESPAWN_TIME); return; } if (inv.golpesRecibidos.length >= CONFIG.INVOCADOR.HIT_THRESHOLD && inv.estado !== 'huir' && inv.estado !== 'escapar' && inv.estado !== 'reaparecer') { inv.estado = 'huir'; inv.escapeInicio = ahora; inv.golpesRecibidos = []; io.emit('invocadorEscape', { id: inv.id }); } }

function dropearItem(x, y, itemId, mapa = 'principal', extra = null) {
    const item = ITEMS_DATA[itemId];
    if (!item) return;
    if (mapa === 'principal') {
        for (let intento = 0; intento < 5; intento++) {
            if (!colisionaConObjeto(x, y, 25)) break;
            const ang = Math.random() * Math.PI * 2;
            const dist = 50 + Math.random() * 50;
            x += Math.cos(ang) * dist;
            y += Math.sin(ang) * dist;
        }
    }
    io.emit('dropItem', {
        x,
        y,
        itemId,
        nombre: item.nombre,
        tipo: item.tipo,
        icono: item.icono,
        stats: item.stats,
        gemaColor: item.gemaColor || null,
        calidad: item.calidad || '',
        textoVerde: item.textoVerde || false,
        textoDorado: item.textoDorado || false,
        lootIndicator: item.lootIndicator || 'white',
        clasePermitida: item.clasePermitida || null,
        mapa,
        ...(extra || {})
    });
}

// ═══════════════════════════════════════════════════════════
// HUEVO DE DRAGÓN — aparición muy rara + incubación 24h
// El huevo se equipa en el slot 'huevo' del inventario.
// La incubación avanza SOLO mientras el jugador está conectado;
// al desconectar se pausa (el progreso queda guardado en el
// inventario persistente del jugador, por nombre).
// ═══════════════════════════════════════════════════════════
const INCUBACION_HUEVO_MS = 24 * 60 * 60 * 1000; // 24 horas reales

function emitirEstadoIncubacion(jugadorId, forzar = false) {
    const inv = inventariosJugadores[jugadorId];
    const inc = inv && inv.incuubacionHuevo;
    const ahora = Date.now();
    if (!inc || typeof inc !== 'object') {
        io.to(jugadorId).emit('incubacionHuevo', { activo: false });
        return;
    }
    // Throttle: emitir como máximo cada 60s salvo forzado
    if (!forzar && inc._ultimoEmit && (ahora - inc._ultimoEmit) < 60000) return;
    inc._ultimoEmit = ahora;
    const progreso = Math.min(INCUBACION_HUEVO_MS, Math.max(0, inc.progresoMs || 0));
    io.to(jugadorId).emit('incubacionHuevo', {
        activo: true,
        progreso,
        restante: Math.max(0, INCUBACION_HUEVO_MS - progreso),
        duracion: INCUBACION_HUEVO_MS
    });
}

function procesarIncubacionesHuevo() {
    const ahora = Date.now();
    for (const id in players) {
        const j = players[id];
        if (!j) continue;
        const inv = inventariosJugadores[id];
        if (!inv) continue;
        const eq = inv.equipamiento || {};
        const huevoEquipadoId = eq.huevo;
        const yaTieneDragon = !!inv.tieneDragonBebe;
        if (huevoEquipadoId && yaTieneDragon) {
            if (!inv._avisoDragonYa) { inv._avisoDragonYa = true; io.to(id).emit('mensaje', 'Ya tenés un Dragón Bebé: este huevo no va a incubar.'); }
        } else if (!huevoEquipadoId) {
            inv._avisoDragonYa = false;
        }
        let incubando = false;
        if (huevoEquipadoId && !yaTieneDragon) {
            const item = (inv.items || []).find(it => it && it.id === huevoEquipadoId);
            const esHuevo = item && (item.idBase === 'huevodedragon' || item.tipo === 'huevo' || String(item.idBase || '').indexOf('huevodedragon') === 0);
            if (esHuevo) {
                // El progreso se guarda en el inventario persistente: pausar
                // (desequipar, guardar en baúl o desconectar) NO lo reinicia.
                if (!inv.incuubacionHuevo || typeof inv.incuubacionHuevo !== 'object') inv.incuubacionHuevo = { progresoMs: 0 };
                const inc = inv.incuubacionHuevo;
                const ultimo = Number(inc._ultimoTick) || 0;
                // Cap anti-salto: si el tick se atrasó mucho, no regalar tiempo de más
                const delta = Math.min(Math.max(0, ahora - ultimo), 45000);
                inc._ultimoTick = ahora;
                inc.progresoMs = Math.min(INCUBACION_HUEVO_MS, (inc.progresoMs || 0) + delta);
                incubando = true;
                emitirEstadoIncubacion(id);
                if (inc.progresoMs >= INCUBACION_HUEVO_MS) { eclosionarHuevo(id); continue; }
            }
        }
        // Si dejó de incubar (desequipó / guardó en baúl / ya tiene dragón),
        // avisar al cliente una sola vez para ocultar el HUD.
        if (!incubando && inv.incuubacionHuevo && inv.incuubacionHuevo._activoEmitido) {
            inv.incuubacionHuevo._activoEmitido = false;
            io.to(id).emit('incubacionHuevo', { activo: false });
        }
        if (incubando && inv.incuubacionHuevo) inv.incuubacionHuevo._activoEmitido = true;
    }
}

function eclosionarHuevo(jugadorId) {
    const j = players[jugadorId];
    const inv = inventariosJugadores[jugadorId];
    if (!j || !inv) return;
    const eq = inv.equipamiento || {};
    // Quitar el huevo equipado (el que estaba incubando)
    if (eq.huevo) {
        const idx = (inv.items || []).findIndex(it => it && it.id === eq.huevo);
        if (idx >= 0) inv.items.splice(idx, 1);
        delete eq.huevo;
    }
    delete inv.incuubacionHuevo;
    inv.tieneDragonBebe = true;
    if (j.equipamiento) delete j.equipamiento.huevo;
    const _dragonNuevo = dragonNPC.crearDragon(jugadorId);
    try { guardarInventariosAtomico(); } catch (e) {}
    io.to(jugadorId).emit('inventarioCompleto', inv);
    io.to(jugadorId).emit('huevoEclosiona', { x: j.x, y: j.y });
    const _nombreElemento = ((dragonNPC.CONFIG_DRAGON && dragonNPC.CONFIG_DRAGON.NOMBRE_ELEMENTO) || {})[(_dragonNuevo && _dragonNuevo.elemento) || 'fuego'] || 'Fuego';
    io.to(jugadorId).emit('mensaje', `¡Tu Huevo de Dragón ha eclosionado! Nació tu Dragón Bebé de ${_nombreElemento}.`);
}

setInterval(procesarIncubacionesHuevo, 15000);

// Huevo de dragón del mundo: un solo jugador puede reclamarlo (se retira para todos)
const huevosMundo = new Map(); // dropId -> { x, y, reclamado, ts }

// El huevo aparece muy raramente, tirado "a las perdidas" por el mapa
setInterval(() => {
    try {
        if (Math.random() > 0.005) return; // ~0.5% de chance cada 5 minutos (objeto muy especial)
        const pos = posicionSpawnEnemigo();
        if (!pos) return;
        const dropId = 'huevo_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
        huevosMundo.set(dropId, { x: pos.x, y: pos.y, reclamado: false, ts: Date.now() });
        // Limpieza perezosa de entradas viejas (>35 min)
        for (const [k, v] of huevosMundo) { if (Date.now() - v.ts > 35 * 60 * 1000) huevosMundo.delete(k); }
        dropearItem(pos.x, pos.y, 'huevodedragon', 'principal', { dropId, esHuevoMundo: true });
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: '👀 Un viajero jura haber visto un extraño huevo brillando entre las rocas del campo...' });
    } catch (e) {}
}, 5 * 60 * 1000);

function generarLootCofre(tipoCofre) { const loot = []; const EL_COLLAR = ['fuego','agua','viento','rayo','luz','oscuridad']; const TABLAS = { comun: { vacio: 0.10, oroProb: 0.60, oroMin: 1000, oroMax: 8000, collar1: 0.10, collar2: 0.04, collar3: 0.015, item1: 0.30, item2: 0.12, item3: 0.03, pocion: 0.40, matMult: 1.0, cantMult: 1 }, poco_comun: { vacio: 0.02, oroProb: 0.90, oroMin: 3000, oroMax: 20000, collar1: 0.18, collar2: 0.09, collar3: 0.04, item1: 0.40, item2: 0.25, item3: 0.10, pocion: 0.60, matMult: 1.5, cantMult: 2 }, raro: { vacio: 0, oroProb: 1, oroMin: 8000, oroMax: 40000, collar1: 0.30, collar2: 0.18, collar3: 0.09, item1: 0.50, item2: 0.40, item3: 0.20, pocion: 0.80, matMult: 2.0, cantMult: 3 }, legendario: { vacio: 0, oroProb: 1, oroMin: 20000, oroMax: 100000, collar1: 0.50, collar2: 0.35, collar3: 0.20, item1: 0.60, item2: 0.55, item3: 0.45, pocion: 1, matMult: 3.0, cantMult: 4 } }; const cfg = TABLAS[tipoCofre] || TABLAS.comun; const mult = cfg.cantMult || 1; if (Math.random() < cfg.vacio) { loot.push({ tipo: 'vacio' }); return loot; } if (Math.random() < cfg.collar1) loot.push({ tipo: 'item', id: 'collar_' + EL_COLLAR[Math.floor(Math.random() * 6)] + '_1' }); if (Math.random() < cfg.collar2) loot.push({ tipo: 'item', id: 'collar_' + EL_COLLAR[Math.floor(Math.random() * 6)] + '_2' }); if (Math.random() < cfg.collar3) loot.push({ tipo: 'item', id: 'collar_' + EL_COLLAR[Math.floor(Math.random() * 6)] + '_3' }); if (Math.random() < cfg.oroProb) loot.push({ tipo: 'oro', cantidad: Math.floor(Math.random() * (cfg.oroMax - cfg.oroMin)) + cfg.oroMin }); if (Math.random() < cfg.item1) { const items = ['armadura_1', 'espada_1', 'escudo_1', 'hachadehierro_1', 'escudo_espejo_1', 'anillo_cura_1', 'anillo_guardian_templos_1', 'anillo_cuarzo_1']; loot.push({ tipo: 'item', id: items[Math.floor(Math.random() * items.length)] }); } if (Math.random() < cfg.item2) { const items = ['armadura_2', 'espada_2', 'escudo_2', 'hachadehierro_2', 'escudo_espejo_2', 'anillo_cura_2', 'anillo_guardian_templos_2', 'anillo_cuarzo_2']; loot.push({ tipo: 'item', id: items[Math.floor(Math.random() * items.length)] }); } if (Math.random() < cfg.item3) { const items = ['armadura_3', 'espada_3', 'escudo_3', 'hachadehierro_3', 'escudo_espejo_3', 'anillo_cura_3', 'anillo_guardian_templos_3', 'anillo_cuarzo_3']; loot.push({ tipo: 'item', id: items[Math.floor(Math.random() * items.length)] }); } if (Math.random() < cfg.pocion) loot.push({ tipo: 'pocion', clase: 'hp', cantidad: (1 + Math.floor(Math.random() * 10)) }); if (Math.random() < cfg.pocion) loot.push({ tipo: 'pocion', clase: 'mana', cantidad: (1 + Math.floor(Math.random() * 10)) }); if (Math.random() < cfg.pocion * 0.5) loot.push({ tipo: 'pocion', clase: 'aguante', cantidad: (1 + Math.floor(Math.random() * 10)) }); if (Math.random() < Math.min(1, 0.30 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'hierro', cantidad: (Math.floor(Math.random() * 16) + 5) * mult }); if (Math.random() < Math.min(1, 0.20 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'acero', cantidad: (Math.floor(Math.random() * 13) + 3) * mult }); if (Math.random() < Math.min(1, 0.35 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'cobre', cantidad: (Math.floor(Math.random() * 21) + 5) * mult }); if (Math.random() < Math.min(1, 0.25 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'plata', cantidad: (Math.floor(Math.random() * 13) + 3) * mult }); if (Math.random() < Math.min(1, 0.10 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'mithril', cantidad: (Math.floor(Math.random() * 10) + 1) * mult }); if (Math.random() < Math.min(1, 0.05 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'titanio', cantidad: (Math.floor(Math.random() * 5) + 1) * mult }); if (Math.random() < Math.min(1, 0.02 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'adamantium', cantidad: (Math.floor(Math.random() * 3) + 1) * mult }); if (Math.random() < Math.min(1, 0.15 * cfg.matMult)) loot.push({ tipo: 'material', nombre: 'cuarzo', cantidad: (Math.floor(Math.random() * 8) + 2) * mult }); if ((tipoCofre === 'comun' || tipoCofre === 'poco_comun') && Math.random() < 0.03) loot.push({ tipo: 'item', id: Math.random() < 0.5 ? 'ballesta_1' : 'ballesta_2' }); if (tipoCofre === 'raro' && Math.random() < 0.03) loot.push({ tipo: 'item', id: 'ballesta_3' }); { const _gemas = ['rubi', 'jade', 'topazio', 'amatista', 'zafiro', 'diamante']; const _chGema = (tipoCofre === 'legendario') ? 0.15 : (tipoCofre === 'raro' ? 0.10 : 0.05); if (Math.random() < _chGema) loot.push({ tipo: 'item', id: _gemas[Math.floor(Math.random() * _gemas.length)] }); } return loot; }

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

// ═══ DROP LEGENDARIO estilo Diablo: tirada de rareza + item "recomendado" por clase ═══
// Paso 1 — ¿cayó UN legendario? chance según la fuente, con "pity" que sube si hace N
//          intentos seguidos no cae (y lo fuerza al llegar al máximo).
// Paso 2 — elegir CUÁL: solo entre los legendarios que tu clase puede usar, priorizando
//          los que TODAVÍA NO tenés (como el "recommended" de Diablo, para que importe).
const LEGENDARIOS_POR_CLASE = {
    MAGO:        ['bastondefuegoleg', 'bastonderayoleg', 'bastondesangreleg'],
    NECROMANCER: ['bastondefuegoleg', 'bastonderayoleg', 'bastondesangreleg', 'bastondehuesoleg'],
    BARBARO:     ['hachadehierroleg'],
    CABALLERO:   ['hachadehierroleg'],
    CLERIGO:     ['hachadehierroleg'],
    WARRIOR:     ['hachadehierroleg'],
    CAZADOR:     ['ballestalegendaria'],
    ILUSIONISTA: ['arpaleg']
};
// Probabilidad base de que CAIGA un legendario por muerte/apertura (fuente).
// Los esqueletos NO sueltan legendarios. Los cofres escalan por rareza (Común = casi nada).
const LEGENDARIO_CHANCE_FUENTE = { invocador: 0.05, demonlord: 0.30 };
const LEGENDARIO_CHANCE_COFRE = { comun: 0.005, poco_comun: 0.02, raro: 0.08, legendario: 1.0 };
// El Huevo de Dragón puede salir SOLO de cofres legendarios, con chance baja.
// No cae si el jugador ya tiene un Dragón Bebé.
const HUEVO_CHANCE_COFRE = { legendario: 0.10 };
const LEGENDARIO_PITY_MAX = 30;        // tras 30 intentos seguidos (invocador/demonlord) sin leg, el siguiente es seguro
const LEGENDARIO_PITY_BOOST = 0.12;    // cada intento fallido suma +12% relativo a la chance base
const legendarioPity = {};             // { 'socketId:fuente': intentosFallidos }
function legendarioPoolDeClase(atacanteId) {
    const j = players[atacanteId];
    if (!j) return [];
    const clase = (j.className || (j.class || 'warrior')).toUpperCase();
    return LEGENDARIOS_POR_CLASE[clase] || LEGENDARIOS_POR_CLASE.WARRIOR;
}
function legendarioRecomendado(atacanteId, pool) {
    if (!pool.length) return null;
    const inv = inventariosJugadores[atacanteId];
    const tenidos = new Set();
    if (inv && Array.isArray(inv.items)) inv.items.forEach(it => { if (it) { tenidos.add(it.idBase); tenidos.add(it.id); } });
    const faltantes = pool.filter(id => !tenidos.has(id));
    const fuente = faltantes.length ? faltantes : pool; // si ya los tiene todos, deja caer un duplicado
    return fuente[Math.floor(Math.random() * fuente.length)];
}
function expZonaDemonlord() { return Math.floor(CONFIG.DEMONLORD.EXP * multZonaDificultad(demonlord.x, demonlord.y, 'principal')); }

function dropLegendario(atacanteId, x, y, fuente, multZona = 1) {
    const base = LEGENDARIO_CHANCE_FUENTE[fuente];
    const pool = legendarioPoolDeClase(atacanteId);
    if (!base || !pool.length) return;
    // La Ballesta Legendaria del Cazador y el Arpa del Espejismo Legendaria del Ilusionista SOLO salen de Cofres Legendarios (llave dorada), nunca de jefes.
    const jClase = players[atacanteId];
    const claseJ = (jClase && (jClase.className || jClase.class)) ? String(jClase.className || jClase.class).toUpperCase() : '';
    if (claseJ === 'CAZADOR' || claseJ === 'ILUSIONISTA') return;
    const conPity = fuente === 'invocador' || fuente === 'demonlord';
    const clave = atacanteId + ':' + fuente;
    const pity = conPity ? (legendarioPity[clave] || 0) : 0;
    const chance = base * (1 + pity * LEGENDARIO_PITY_BOOST) * multZona;
    const cae = (conPity && pity >= LEGENDARIO_PITY_MAX) || Math.random() < chance;
    if (!cae) { if (conPity) legendarioPity[clave] = pity + 1; return; }
    if (conPity) legendarioPity[clave] = 0;
    const elegido = legendarioRecomendado(atacanteId, pool);
    if (!elegido) return;
    const j = players[atacanteId];
    dropearItem(x, y, elegido, mapaDeJugador(atacanteId));
    if (j) io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} consiguió un drop LEGENDARIO` });
}

function tieneHachaLegendaria(jugador) { if (!jugador) return false; const armaId = jugador.equipamiento?.arma; if (armaId && armaId.includes('hachadehierroleg')) return true; const inventario = inventariosJugadores[jugador.id]; if (inventario && inventario.items) { const itemArma = inventario.items.find(i => i.id === armaId); if (itemArma && (itemArma.idBase === 'hachadehierroleg' || (itemArma.id && itemArma.id.includes('hachadehierroleg')) || itemArma.nombre === 'Hacha Legendaria')) return true; } return false; }

function colisionaConObjeto(x, y, radio) { 
    // ═══ FIX: Solo bloquear si te moves HACIA la mina, no si ya estas cerca ═══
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

function getVelocidadEsqueleto(e) {
    let velocidad = CONFIG.SKELETON.SPEED;
    for (let id in esqueletosEnAuraSacrificio) {
        if (esqueletosEnAuraSacrificio[id] && esqueletosEnAuraSacrificio[id].includes(e.id)) {
            velocidad *= 0.85;
            break;
        }
    }
    // Alimento de Pila: -15% velocidad dentro del aura de frío del Necromante.
    for (let i = 0; i < aurasFrioNecro.length; i++) {
        const a = aurasFrioNecro[i];
        if (getDistance(a.x, a.y, e.x, e.y) <= 220) { velocidad *= 0.85; break; }
    }
    return velocidad * (1 + (e.speedBonus || 0));
}

// ═══ PERF: no reemitir posicion/direccion si no cambio (evita ~1000 msgs/s de esqueletos quietos) ═══
function emitirMovEsqueleto(e, isMoving, congelado, vel = 1) {
    const prev = e._netMov;
    const ahora = Date.now();
    if (prev && prev.x === e.x && prev.y === e.y && prev.dir === e.dir && prev.isMoving === !!isMoving && (ahora - prev.t) < 1000) return;
    e._netMov = { x: e.x, y: e.y, dir: e.dir, isMoving: !!isMoving, t: ahora };
    const msg = { id: e.id, x: e.x, y: e.y, dir: e.dir, isMoving: !!isMoving };
    if (congelado) msg.congelado = true;
    if (isMoving && vel !== 1) msg.vel = Math.round(vel * 100) / 100;
    io.emit('esqueletoMoved', msg);
}

// Patrulla lenta y tranquila de esqueletos cuando no tienen objetivo (sin movimientos inquietos).
function patrullarEsqueleto(e) {
    const ahora = Date.now();
    // Escalonar el inicio para que no arranquen ni frenen todos a la vez.
    if (e._patrullaEsperaHasta === undefined) {
        e._patrullaEsperaHasta = ahora + Math.random() * 6000;
        emitirMovEsqueleto(e, false);
        return;
    }
    if (e._patrullaEsperaHasta && ahora < e._patrullaEsperaHasta) {
        emitirMovEsqueleto(e, false);
        return;
    }
    if (!e._patrullaCentro || Math.hypot(e.x - e._patrullaCentro.x, e.y - e._patrullaCentro.y) > 250) {
        e._patrullaCentro = { x: e.x, y: e.y };
        e._patrullaDestino = null;
    }
    if (!e._patrullaDestino || (e._patrullaFin && ahora > e._patrullaFin)) {
        let tx = e._patrullaCentro.x, ty = e._patrullaCentro.y, valido = false;
        for (let i = 0; i < 8; i++) {
            const ang = Math.random() * Math.PI * 2;
            const dist = 70 + Math.random() * 110;
            const cx = Math.min(Math.max(e._patrullaCentro.x + Math.cos(ang) * dist, 50), 2950);
            const cy = Math.min(Math.max(e._patrullaCentro.y + Math.sin(ang) * dist, 50), 2950);
            if (!estaEnZonaSegura(cx, cy) && !estaEnCiudadSpawn(cx, cy) && !colisionaConObjeto(cx, cy, 20)) {
                tx = cx; ty = cy; valido = true; break;
            }
        }
        if (!valido) {
            e._patrullaDestino = null;
            e._patrullaEsperaHasta = ahora + 4000 + Math.random() * 3000;
            emitirMovEsqueleto(e, false);
            return;
        }
        e._patrullaDestino = { x: tx, y: ty };
        e._patrullaFin = ahora + 16000;
        const dx0 = tx - e.x, dy0 = ty - e.y;
        e.dir = Math.abs(dx0) > Math.abs(dy0) ? (dx0 > 0 ? 'Derecha' : 'Izquierda') : (dy0 > 0 ? 'Abajo' : 'Arriba');
    }
    const dx = e._patrullaDestino.x - e.x, dy = e._patrullaDestino.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 12) {
        e._patrullaDestino = null;
        e._patrullaEsperaHasta = ahora + 3500 + Math.random() * 4000;
        emitirMovEsqueleto(e, false);
        return;
    }
    const mult = 0.35;
    const vel = CONFIG.SKELETON.SPEED * mult;
    const nx = Math.min(Math.max(e.x + (dx / dist) * vel, 50), 2950);
    const ny = Math.min(Math.max(e.y + (dy / dist) * vel, 50), 2950);
    if (estaEnZonaSegura(nx, ny) || estaEnCiudadSpawn(nx, ny) || colisionaConObjeto(nx, ny, 20)) {
        e._patrullaDestino = null;
        e._patrullaEsperaHasta = ahora + 3500 + Math.random() * 4000;
        emitirMovEsqueleto(e, false);
        return;
    }
    e.x = nx; e.y = ny;
    emitirMovEsqueleto(e, true, false, mult);
}

function moverEsqueletoHaciaObjetivo(e, objetivo, distanciaDetener = 35, multiplicadorVelocidad = 1, ignorarEspejoMuro = false) {
    const dx = objetivo.x - e.x, dy = objetivo.y - e.y, dist = Math.hypot(dx, dy);
    if (dist < distanciaDetener) return;
    if (estaEnZonaSegura(objetivo.x, objetivo.y) && !(e.isAlly && objetivo === players[e.ownerId])) return;
    const velE = getVelocidadEsqueleto(e) * multiplicadorVelocidad;
    const moveX = (dx / dist) * velE, moveY = (dy / dist) * velE;
    const mapaE = e.mapa || 'principal';
    // El espejo-muro del Arpa es una barrera física: los enemigos se acercan pero NO lo atraviesan.
    // Si el propio espejo es el objetivo, se ignora su colisión para poder llegar a la MISMA distancia que a un jugador.
    const bloqueaE = (bx, by) => colisionaConObjeto(bx, by, 20) || (!e.isAlly && !ignorarEspejoMuro && colisionaConEspejoMuro(bx, by, 20, mapaE));
    let newX = Math.min(Math.max(e.x + moveX, 50), 2950), newY = Math.min(Math.max(e.y + moveY, 50), 2950);
    if (bloqueaE(newX, newY)) {
        newX = Math.min(Math.max(e.x + moveX, 50), 2950); newY = e.y;
        if (!bloqueaE(newX, newY)) { e.x = newX; e.y = newY; e.dir = dx > 0 ? 'Derecha' : 'Izquierda'; emitirMovEsqueleto(e, true, false, velE / CONFIG.SKELETON.SPEED); return; }
        newX = e.x; newY = Math.min(Math.max(e.y + moveY, 50), 2950);
        if (!bloqueaE(newX, newY)) { e.x = newX; e.y = newY; e.dir = dy > 0 ? 'Abajo' : 'Arriba'; emitirMovEsqueleto(e, true, false, velE / CONFIG.SKELETON.SPEED); return; }
        emitirMovEsqueleto(e, false);
        return;
    }
    e.x = newX; e.y = newY;
    if (Math.abs(dx) > Math.abs(dy)) e.dir = dx > 0 ? 'Derecha' : 'Izquierda'; else e.dir = dy > 0 ? 'Abajo' : 'Arriba';
    emitirMovEsqueleto(e, true, false, velE / CONFIG.SKELETON.SPEED);
}
// Hitbox frontal del esqueleto segun su direccion (misma formula que usa al pegar)
function hitboxFrontalDeEsqueleto(e) {
    let hb = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 };
    switch(e.dir) {
        case 'Derecha': hb = { x: e.x + 15, y: e.y - 10, w: 25, h: 20 }; break;
        case 'Izquierda': hb = { x: e.x - 40, y: e.y - 10, w: 25, h: 20 }; break;
        case 'Arriba': hb = { x: e.x - 15, y: e.y - 35, w: 30, h: 20 }; break;
    }
    return hb;
}
// Cuerpo solido del objetivo para verificar que el hitbox realmente colisiona antes de pegar
function cuerpoSolidoObjetivoEsq(obj, esAliadoAtacante) {
    if (!obj) return null;
    if (obj.id === 'demonlord') return { x: demonlord.x - 25, y: demonlord.y - 40, w: 50, h: 80 };
    if (obj.esDragon) return { x: obj.x - 26, y: obj.y - 34, w: 52, h: 64 };
    if (invocadores.find(i => i.id === obj.id)) return esAliadoAtacante ? { x: obj.x - 5, y: obj.y + 15, w: 10, h: 10 } : { x: obj.x - 25, y: obj.y + 15, w: 10, h: 10 };
    return { x: obj.x - 20, y: obj.y - 20, w: 40, h: 40 };
}
function aplicarCongelamiento(objetivoId, duracionMs, atacanteId = null, skillId = null) {
    const elemental = encontrarElementalInvocadoPorId(objetivoId) || elementales.find(e => e.id === objetivoId && e.isAlive);
    if (elemental) {
        aplicarCongelamientoElemental(elemental, duracionMs, atacanteId);
        return;
    }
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


function aplicarQuemadura(objetivoId, danoFuegoTotal, duracionSegundos = 5, atacanteId = null, incinero = false) {
    const elemental = encontrarElementalInvocadoPorId(objetivoId) || elementales.find(e => e.id === objetivoId && e.isAlive);
    if (elemental) {
        aplicarQuemaduraElemental(elemental, Math.max(1, Math.floor(danoFuegoTotal * 0.1)), duracionSegundos, atacanteId);
        if (incinero && elemental.quemadura) elemental.quemadura.incinero = true;
        return;
    }
    // PvP: aplicar quemadura a jugador rival en duelo
    if (players[objetivoId] && esRivalEnDuelo(atacanteId, objetivoId)) {
        const target = players[objetivoId];
        if (!target.quemaduraHasta || Date.now() >= target.quemaduraHasta) {
            target.quemaduraHasta = Date.now() + (duracionSegundos * 1000);
            target.quemaduraDanio = Math.floor(danoFuegoTotal * 0.1);
            target.quemaduraAtacante = atacanteId;
            target.quemaduraIncinero = incinero;
            io.emit('quemaduraPlayer', { playerId: objetivoId, duracion: duracionSegundos * 1000, danoPorTick: target.quemaduraDanio, incinero: incinero });
        }
        return;
    }
    if (!estadosAlterados[objetivoId]) estadosAlterados[objetivoId] = {};
    const danioPorTick = Math.floor(danoFuegoTotal * 0.1);
    estadosAlterados[objetivoId].quemadura = { danio: danioPorTick, fin: Date.now() + (duracionSegundos * 1000), atacanteId, incinero: incinero };
    let ox = 0, oy = 0;
    const obj = esqueletos.find(e => e.id === objetivoId);
    if (obj) { ox = obj.x; oy = obj.y; }
    else if (objetivoId === 'demonlord') { ox = demonlord.x; oy = demonlord.y; }
    else {
        const inv = invocadores.find(i => i.id === objetivoId);
        if (inv) { ox = inv.x; oy = inv.y; }
    }
    io.emit('enemyDamaged', { id: objetivoId, x: ox, y: oy, dmg: danioPorTick, tipo: 'quemadura' });
}

function aplicarAturdimiento(objetivoId, duracionSegundos = 5, atacanteId = null) {
    const elemental = encontrarElementalInvocadoPorId(objetivoId) || elementales.find(e => e.id === objetivoId && e.isAlive);
    if (elemental) {
        aplicarAturdimientoElemental(elemental, duracionSegundos * 1000, atacanteId);
        return;
    }
    if (!estadosAlterados[objetivoId]) estadosAlterados[objetivoId] = {};
    estadosAlterados[objetivoId].aturdimiento = { fin: Date.now() + (duracionSegundos * 1000), atacanteId };
    const esqueleto = esqueletos.find(e => e.id === objetivoId && e.isAlive);
    if (esqueleto) {
        esqueleto.aturdido = true;
        io.emit('esqueletoMoved', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y, dir: esqueleto.dir, isMoving: false });
    }
    if (objetivoId === 'demonlord' && demonlord.isAlive) {
        demonlord.aturdido = true;
        io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
    }
    const inv = invocadores.find(i => i.id === objetivoId && i.isAlive);
    if (inv) {
        inv.aturdido = true;
        io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle', aturdido: true });
    }
}

// ═══════════════════════════════════════════════════════════════
// CAZADOR — veneno, sangrado, debilidad, empuje y sigilo
// ═══════════════════════════════════════════════════════════════
function jugadorEnSigilo(p) { return !!(p && p.sigiloHasta && Date.now() < p.sigiloHasta); }

function posicionEnemigoPorId(objetivoId) {
    const esq = esqueletos.find(e => e.id === objetivoId);
    if (esq) return { x: Math.round(esq.x), y: Math.round(esq.y) };
    if (objetivoId === 'demonlord') return { x: Math.round(demonlord.x), y: Math.round(demonlord.y) };
    const inv = invocadores.find(i => i.id === objetivoId);
    if (inv) return { x: Math.round(inv.x), y: Math.round(inv.y) };
    return { x: 0, y: 0 };
}

// Tóxico: envenenamiento (DoT). Purificable solo por Clérigo.
function aplicarVeneno(objetivoId, danoTotal, duracionSegundos = 5, atacanteId = null) {
    if (!estadosAlterados[objetivoId]) estadosAlterados[objetivoId] = {};
    const danioPorTick = Math.max(1, Math.floor(danoTotal * 0.08));
    estadosAlterados[objetivoId].veneno = { danio: danioPorTick, fin: Date.now() + (duracionSegundos * 1000), atacanteId };
    const pos = posicionEnemigoPorId(objetivoId);
    io.emit('enemyEstado', { id: objetivoId, estado: 'veneno', x: pos.x, y: pos.y, duracion: duracionSegundos * 1000 });
}

// Sangrado: hemorragia (DoT). Curable solo con Cura de Clérigo.
function aplicarSangrado(objetivoId, danoTotal, duracionSegundos = 5, atacanteId = null) {
    if (!estadosAlterados[objetivoId]) estadosAlterados[objetivoId] = {};
    const danioPorTick = Math.max(1, Math.floor(danoTotal * 0.08));
    estadosAlterados[objetivoId].sangrado = { danio: danioPorTick, fin: Date.now() + (duracionSegundos * 1000), atacanteId };
    const pos = posicionEnemigoPorId(objetivoId);
    io.emit('enemyEstado', { id: objetivoId, estado: 'sangrado', x: pos.x, y: pos.y, duracion: duracionSegundos * 1000 });
}

// Debilidad: -25% dano fisico y -25% defensa fisica durante 2s. No purificable.
function aplicarDebilidad(objetivoId, duracionSegundos = 2, atacanteId = null) {
    if (!estadosAlterados[objetivoId]) estadosAlterados[objetivoId] = {};
    const fin = Date.now() + (duracionSegundos * 1000);
    estadosAlterados[objetivoId].debilidad = { fin, atacanteId };
    const esq = esqueletos.find(e => e.id === objetivoId);
    if (esq) esq.debilidadHasta = fin;
    else if (objetivoId === 'demonlord') demonlord.debilidadHasta = fin;
    else { const inv = invocadores.find(i => i.id === objetivoId); if (inv) inv.debilidadHasta = fin; }
    io.emit('enemyEstado', { id: objetivoId, estado: 'debilidad', duracion: duracionSegundos * 1000 });
}

function objetivoDebilitado(objetivoId) {
    const est = estadosAlterados[objetivoId];
    return !!(est && est.debilidad && est.debilidad.fin > Date.now());
}

function empujarEnemigo(obj, atacanteId, fuerza) {
    if (!obj) return;
    const at = players[atacanteId];
    const ox = at ? at.x : obj.x, oy = at ? at.y : obj.y;
    const angle = Math.atan2(obj.y - oy, obj.x - ox);
    const f = Math.min(400, Math.max(60, Number(fuerza) || 200));
    const nx = Math.min(Math.max(obj.x + Math.cos(angle) * f, 50), 2950);
    const ny = Math.min(Math.max(obj.y + Math.sin(angle) * f, 50), 2950);
    // Esqueletos: CAMINAN hasta el punto de expulsión (el tick de IA los mueve)
    if (esqueletos.includes(obj)) {
        obj.empuje = { tx: nx, ty: ny, hasta: Date.now() + Math.max(800, (f / (CONFIG.SKELETON.SPEED * 6)) * 150 * 1.6) };
        return;
    }
    obj.x = nx; obj.y = ny;
    if (obj.id === 'demonlord') io.emit('demonlordMoved', { x: obj.x, y: obj.y, dir: obj.dir, isMoving: true });
    else if (invocadores.find(i => i.id === obj.id)) io.emit('invocadorMoved', { id: obj.id, x: obj.x, y: obj.y, dir: obj.dir, isMoving: true, estado: 'idle' });
    else io.emit('esqueletoMoved', { id: obj.id, x: obj.x, y: obj.y, dir: obj.dir, isMoving: true });
}

// Tick de veneno/sangrado. Devuelve true si el objetivo murió (para limpiar estados).
function procesarTickDoT(objetivoId, danio, tipo, atacanteId) {
    const inv = invocadores.find(i => i.id === objetivoId && i.isAlive);
    if (inv) { daniarInvocador(objetivoId, danio, atacanteId); return !inv.isAlive; }
    if (objetivoId === 'demonlord') {
        if (!demonlord.isAlive) return true;
        const mzDefDLt = multZonaDificultad(demonlord.x, demonlord.y, 'principal');
        if (mzDefDLt > 1) danio = Math.max(1, Math.floor(danio / mzDefDLt));
        if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danio);
        io.emit('enemyDamaged', { id: 'demonlord', x: Math.round(demonlord.x), y: Math.round(demonlord.y), dmg: danio, hp: demonlord.hp, tipo: tipo });
        morirDemonlord(atacanteId);
        return !demonlord.isAlive;
    }
    const esq = esqueletos.find(e => e.id === objetivoId && e.isAlive);
    if (esq) { daniarEsqueleto(esq, atacanteId, danio); return !esq.isAlive; }
    return true;
}

function registrarMuerteDemonlord() { const lista = (demonlord.attackers && demonlord.attackers.length > 0) ? demonlord.attackers : []; lista.forEach(a => { const liga = getLigaDeJugador(a); if (liga) aportarProgresoMision(liga, 'matar_demonlord', 1); }); }
// EROS (Cazador): convierte un esqueleto normal en aliado del jugador (termina al morir).
function convertirEsqueletoEnAliado(esq, ownerId) {
    if (!esq || !esq.isAlive || esq.isAlly) return false;
    const j = players[ownerId];
    if (!j) return false;
    esq.isAlly = true;
    esq.ownerId = ownerId;
    esq.esEnamorado = true;   // marca para revertirlo al morir
    esq.attackers = [];
    esq.targetId = null; esq.targetType = null;
    esq.attackCooldown = 0;
    esq.regresandoAlOwner = false;
    esq.ultimoAtacante = 0; esq.ultimoAtacanteId = null;
    esq.aturdido = false;
    esq.hp = esq.maxHp || CONFIG.SKELETON.MAX_HP;   // Eros: el esqueleto enamorado recupera toda su vida
    io.emit('esqueletoRevive', { id: esq.id, x: esq.x, y: esq.y, ownerId: ownerId, porEros: true });
    io.to(ownerId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: '¡Eros! Enamoraste un esqueleto' });
    return true;
}
function daniarEsqueleto(esqueleto, atacanteId, danio, elemento = null, tipoDanio = null, esCritico = false, ignorarEspejo = false) { if (!esqueleto || !esqueleto.isAlive) return; despertarSiDuerme(esqueleto); const espejo = ignorarEspejo ? { dano: danio, devolver: 0, escapar: false } : verificarGolpeEspejismo(esqueleto, atacanteId, danio); if (espejo.dano <= 0 && !espejo.escapar) return; danio = Math.max(1, Math.floor(espejo.dano)); danio = danioEsbirroModificado(esqueleto, danio, elemento); if (esqueleto.debilidadHasta && esqueleto.debilidadHasta > Date.now()) danio = Math.floor(danio * 1.25); if (!esqueleto.isAlly) { const mzDefEsq = multZonaDificultad(esqueleto.x, esqueleto.y, esqueleto.mapa || 'principal'); if (mzDefEsq > 1) danio = Math.max(1, Math.floor(danio / mzDefEsq)); } esqueleto.ultimoAtacante = Date.now(); esqueleto.ultimoAtacanteId = atacanteId; const jugador = players[atacanteId]; if (esqueleto.esEvento && jugador) cofreMalditoEvento.participantes.add(atacanteId); if (jugador && elemento === 'fuego') { const armaId = jugador.equipamiento?.arma; if (armaId) { const inv = inventariosJugadores[atacanteId]; if (inv) { const arma = inv.items.find(i => i.id === armaId); if (arma && (arma.idBase === 'bastondefuegoleg' || arma.nombre === 'Baston de Fuego Legendario')) { if (Math.random() < 0.15) { const danoFuegoTotal = (jugador.stats?.atqFuego || 0) + 500; aplicarQuemadura(esqueleto.id, danoFuegoTotal, 5); /* [SPAM] io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${jugador.name} aplico QUEMADURA!` }); */ } } } } } if (jugador && elemento === 'luz') { const armaId = jugador.equipamiento?.arma; if (armaId) { const inv = inventariosJugadores[atacanteId]; if (inv) { const arma = inv.items.find(i => i.id === armaId); if (arma && (arma.idBase === 'bastonderayoleg' || arma.nombre === 'Baston de Rayo Legendario')) { if (Math.random() < 0.15) { aplicarAturdimiento(esqueleto.id, 5); /* [SPAM] io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${jugador.name} aplico ATURDIMIENTO!` }); */ } } } } } if (jugador && elemento === 'tierra') { aplicarAturdimiento(esqueleto.id, 1.5, atacanteId); } if (jugador && jugador.stats && jugador.stats.brutalidad > 0) { const knockback = 5 + (jugador.stats.brutalidad || 0) * 1.5; const angle = Math.atan2(esqueleto.y - jugador.y, esqueleto.x - jugador.x); const txB = Math.min(Math.max(esqueleto.x + Math.cos(angle) * knockback, 50), 2950); const tyB = Math.min(Math.max(esqueleto.y + Math.sin(angle) * knockback, 50), 2950); esqueleto.empuje = { tx: txB, ty: tyB, hasta: Date.now() + 1500 }; } if (!esqueleto.attackers) esqueleto.attackers = []; if (!esqueleto.attackers.includes(atacanteId)) esqueleto.attackers.push(atacanteId); const _hpAntesGolpeEsq = esqueleto.hp; esqueleto.hp = Math.max(0, esqueleto.hp - danio); io.emit('enemyDamaged', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y, dmg: danio, hp: esqueleto.hp, maxHp: esqueleto.maxHp || CONFIG.SKELETON.MAX_HP, tipo: tipoDanio, esCritico: !!esCritico, esSuperCritico: esCritico === 2 || esCritico === 'super' }); if (esqueleto.hp <= 0) { esqueleto.isAlive = false; const mzLootEsq = multZonaDificultad(esqueleto.x, esqueleto.y, esqueleto.mapa || 'principal'); esqueleto.yaCosechado = false; if (esqueleto.esEnamorado) { esqueleto.isAlly = false; esqueleto.ownerId = null; esqueleto.esEnamorado = false; } esqueletos.forEach(o => { if (o.isAlive && o.targetId === esqueleto.id) { o.targetId = null; o.targetType = null; } }); if (players[atacanteId] && players[atacanteId].className === 'BARBARO') io.emit('barbaroAsesinato', { playerId: atacanteId }); const muertePorGuardia = guardiasNPC.guardias.some(g => g.id === atacanteId); if (!muertePorGuardia) { if (Math.random() < 0.1) { const rPoc = Math.random(); io.emit('dropPocion', { x: esqueleto.x, y: esqueleto.y, tipo: rPoc < 0.45 ? 'hp' : (rPoc < 0.9 ? 'mana' : 'aguante'), cantidad: 1 }); } const dropRand = Math.random(); let dropObtenido = false; for (const [id, data] of Object.entries(ITEMS_DATA)) { if (id !== 'hachadehierroleg' && id !== 'bastondefuegoleg' && id !== 'bastonderayoleg' && id !== 'bastondesangreleg' && dropRand < Math.min(0.95, data.dropChance * mzLootEsq) && !dropObtenido) { dropearItem(esqueleto.x, esqueleto.y, id); dropObtenido = true; } } } if (!muertePorGuardia) { if (esqueleto.attackers && esqueleto.attackers.length > 0) esqueleto.attackers.forEach(a => darExpAJugadorYEquipo(a, Math.floor(CONFIG.SKELETON.EXP * mzLootEsq))); else darExpAJugadorYEquipo(atacanteId, Math.floor(CONFIG.SKELETON.EXP * mzLootEsq)); } if (muertePorGuardia) esqueleto.attackers = []; io.emit('esqueletoDeath', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y, exp: muertePorGuardia ? 0 : Math.floor(CONFIG.SKELETON.EXP * mzLootEsq), attackers: esqueleto.attackers || [], porGuardia: muertePorGuardia, esLetalOCritica: !!(esCritico || danio >= _hpAntesGolpeEsq), dir: esqueleto.dir || 'Abajo' }); if (!muertePorGuardia) { const atacantesEsq = (esqueleto.attackers && esqueleto.attackers.length > 0) ? esqueleto.attackers : [atacanteId]; atacantesEsq.forEach(a => { registrarKillEsqueleto(a); const liga = getLigaDeJugador(a); if (liga) aportarProgresoMision(liga, 'matar_esqueletos', 1); }); } setTimeout(() => { if (!esqueleto.isAlive && !esqueleto.isAlly && !esqueleto.esEvento) { esqueleto.isAlive = true; esqueleto.hp = CONFIG.SKELETON.MAX_HP; const posEsq = posicionSpawnEnemigo(); esqueleto.x = posEsq.x; esqueleto.y = posEsq.y; esqueleto.attackers = []; esqueleto.targetId = null; esqueleto.targetType = null; esqueleto.attackCooldown = 0; esqueleto.dir = 'Abajo'; esqueleto.aturdido = false; esqueleto.empuje = null; esqueleto.agarradoPorDragon = false; esqueleto.ultimoAtacante = 0; esqueleto.ultimoAtacanteId = null; io.emit('esqueletoNew', { id: esqueleto.id, x: esqueleto.x, y: esqueleto.y }); } }, CONFIG.SKELETON.RESPAWN_TIME); } }

// ═══════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════
// ═══ FIN PARTE 1/3 — SERVIDOR ═══
// ═══════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════
// ═══ SISTEMA DEL ILUSIONISTA (5 especialidades / 20 skills) ═══
// ═══════════════════════════════════════════════════════════════
const ilusionistaClones = new Map();
const espejismosActivos = new Map(); // id -> { ownerId, tipo, objId, espejoCorrecto (1-6), golpeado, quietoDesde, loco, fin, mapa }
const espejismoPilaresActivos = new Map(); // id -> { pilares: [{index,x,y,correcto}], centro:{x,y}, radio, fin, mapa }
const ANGULOS_ESPEJOS = [0, 1, 2, 3, 4, 5].map(i => i * Math.PI / 3); // 6 espejos en hexágono
const bestiasNocturnas = new Map();
const murosSonoros = new Map();
const trampasOcultas = new Map();
let nextIlusionId = 1;

function ecoEvasivoBonus(jugadorId) {
    const j = players[jugadorId];
    if (!j || j.className !== 'ILUSIONISTA') return 0;
    let clones = 0;
    for (const cl of ilusionistaClones.values()) {
        if (cl.isAlive && cl.ownerId === jugadorId) clones++;
    }
    if (clones <= 0) return 0;
    const lvl = nivelEspecialidadJugador(jugadorId, 'maestroSenuelos');
    return Math.min(75, clones * Math.min(35, 8 + lvl * 0.5));
}
function ecoMentalMult(jugadorId) {
    const j = players[jugadorId];
    if (!j || j.className !== 'ILUSIONISTA') return 1;
    const lvl = nivelEspecialidadJugador(jugadorId, 'hipnotizador');
    return Math.min(2.2, 1 + 0.10 + lvl * 0.02);
}
// ═══ ILUSIONISTA — Hipnotizador: Nota Falsa escala en fuerza y puede hipnotizar jefes ═══
const HIPNOTIZADOR_LVL_JEFE = 50;
const HIPNOSIS_JEFE_MS = 25000;
// Fuerza de la Nota Falsa: los enemigos confundidos pegan más fuerte a sus aliados (+3% por nivel de Hipnotizador, hasta x4).
function notaFalsaFuerzaMult(jugadorId) {
    const lvl = nivelEspecialidadJugador(jugadorId, 'hipnotizador');
    return Math.min(4, 1 + lvl * 0.03);
}
function fuerzaConfusionEsqueleto(e) {
    if (!e || !e.confusionHasta || e.confusionHasta <= Date.now()) return 1;
    return e.confusionFuerzaMult || notaFalsaFuerzaMult(e.confusionOwnerId);
}
function esJefeNotaFalsa(entry) {
    return !!entry && (entry.tipo === 'demonlord' || !!(entry.obj && entry.obj.esBossEvento));
}
function demonlordHipnotizado() {
    if (!demonlord || !demonlord.isAlive) return false;
    if (!demonlord.hipnotizadoHasta || demonlord.hipnotizadoHasta <= Date.now()) return false;
    return !!(demonlord.hipnotizadoOwnerId && players[demonlord.hipnotizadoOwnerId]);
}
function atacanteDemonlordHipnotizado() {
    const oid = demonlord.hipnotizadoOwnerId;
    return (oid && players[oid]) ? oid : 'demonlord';
}
function heridaSonoraPct(jugadorId) {
    const j = players[jugadorId];
    if (!j || j.className !== 'ILUSIONISTA') return 0;
    const lvl = nivelEspecialidadJugador(jugadorId, 'tejedorSombras');
    return Math.min(0.60, 0.25 + lvl * 0.005);
}
function pasoMudoFactor(jugadorId) {
    const j = players[jugadorId];
    if (!j || j.className !== 'ILUSIONISTA') return 1;
    const lvl = nivelEspecialidadJugador(jugadorId, 'embaucador');
    return Math.max(0.35, 1 - (0.15 + lvl * 0.005));
}
function salaDeEcosMult(jugadorId) {
    const j = players[jugadorId];
    if (!j || j.className !== 'ILUSIONISTA') return 1;
    const lvl = nivelEspecialidadJugador(jugadorId, 'arquitectoEspejismos');
    return Math.min(2.0, 1 + 0.15 + lvl * 0.015);
}

// ═══ ILUSIONISTA — Desbloqueo de skills por nivel de especialidad ═══
// 1ª activa: sin requisito · 2ª: Nv.10 · 3ª: Nv.25 · ulti: Nv.30 · pasiva: Nv.50
const ILUSIONISTA_ESP_NOMBRES = {
    maestroSenuelos: 'Maestro de Señuelos',
    hipnotizador: 'Hipnotizador',
    tejedorSombras: 'Tejedor de Sombras',
    embaucador: 'Embaucador',
    arquitectoEspejismos: 'Arquitecto de Espejismos'
};
const ILUSIONISTA_REQ_ESP = {
    acorde_espejo:      { stat: 'maestroSenuelos',      nivel: 0,  nombre: 'Acorde Espejo' },
    salto_de_cuerda:    { stat: 'maestroSenuelos',      nivel: 10, nombre: 'Salto de Cuerda' },
    estallido_de_notas: { stat: 'maestroSenuelos',      nivel: 25, nombre: 'Estallido de Notas' },
    eco_evasivo:        { stat: 'maestroSenuelos',      nivel: 50, nombre: 'Eco Evasivo' },
    nana_profunda:      { stat: 'hipnotizador',         nivel: 0,  nombre: 'Nana Profunda' },
    nota_falsa:         { stat: 'hipnotizador',         nivel: 10, nombre: 'Nota Falsa' },
    acorde_de_miedo:    { stat: 'hipnotizador',         nivel: 25, nombre: 'Acorde de Miedo' },
    eco_mental:         { stat: 'hipnotizador',         nivel: 50, nombre: 'Eco Mental' },
    cuerda_psiquica:    { stat: 'tejedorSombras',       nivel: 0,  nombre: 'Cuerda Psíquica' },
    bestia_nocturna:    { stat: 'tejedorSombras',       nivel: 10, nombre: 'Bestia Nocturna' },
    requiem_oscuro:     { stat: 'tejedorSombras',       nivel: 25, nombre: 'Réquiem Oscuro' },
    herida_sonora:      { stat: 'tejedorSombras',       nivel: 50, nombre: 'Herida Sonora' },
    sordina:            { stat: 'embaucador',           nivel: 0,  nombre: 'Sordina' },
    voz_falsa:          { stat: 'embaucador',           nivel: 10, nombre: 'Voz Falsa' },
    corte_velado:       { stat: 'embaucador',           nivel: 25, nombre: 'Corte Velado' },
    paso_mudo:          { stat: 'embaucador',           nivel: 50, nombre: 'Paso Mudo' },
    muro_sonoro:        { stat: 'arquitectoEspejismos', nivel: 0,  nombre: 'Muro Sonoro' },
    trampa_oculta:      { stat: 'arquitectoEspejismos', nivel: 10, nombre: 'Trampa Oculta' },
    pulso_vivo:         { stat: 'arquitectoEspejismos', nivel: 25, nombre: 'Pulso Vivo' },
    sala_de_ecos:       { stat: 'arquitectoEspejismos', nivel: 50, nombre: 'Sala de Ecos' },
    espejismo_sonoro:   { stat: 'arquitectoEspejismos', nivel: 30, nombre: 'Espejismo Sonoro' }
};
function permitirSkillIlusionista(socket, skillId) {
    const req = ILUSIONISTA_REQ_ESP[skillId];
    if (!req || req.nivel <= 0) return true;
    if (nivelEspecialidadJugador(socket.id, req.stat) >= req.nivel) return true;
    socket.emit('mensaje', `${req.nombre} requiere ${ILUSIONISTA_ESP_NOMBRES[req.stat] || req.stat} Nv.${req.nivel}`);
    return false;
}
function distSegmentoPunto(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function bloqueadoPorMuroSonoro(x1, y1, x2, y2, mapa = 'principal') {
    const ahora = Date.now();
    for (const m of murosSonoros.values()) {
        if (m.fin <= ahora || (m.mapa || 'principal') !== mapa) continue;
        if (distSegmentoPunto(m.x, m.y, x1, y1, x2, y2) <= m.radio) return true;
    }
    // (El espejo-muro del Arpa ya NO bloquea la visión: los enemigos ven al Ilusionista siempre,
    //  se acercan hasta el espejo, no lo atraviesan y lo golpean.)
    return false;
}
function despertarSiDuerme(obj) {
    if (!obj || !obj.suenoHasta) return;
    if (obj.suenoHasta > Date.now()) {
        obj.suenoHasta = 0;
        io.emit('ilusionistaEstado', { id: obj.id || 'demonlord', estado: 'sueno', activo: false });
        io.emit('ilusionistaTexto', { x: obj.x, y: (obj.y || 0) - 52, texto: '¡DESPIERTA!', color: '#ffee99', mapa: obj.mapa || 'principal' });
    }
}
function daniarClonIlusionista(clonId, dano) {
    const cl = ilusionistaClones.get(clonId);
    if (!cl || !cl.isAlive) return 0;
    const d = Math.max(1, Math.floor(dano));
    cl.hp = Math.max(0, cl.hp - d);
    io.emit('ilusionistaClonDano', { id: cl.id, hp: cl.hp, maxHp: cl.maxHp, dmg: d, x: cl.x, y: cl.y, mapa: cl.mapa });
    if (cl.hp <= 0) {
        cl.isAlive = false;
        ilusionistaClones.delete(cl.id);
        io.emit('ilusionistaClonDestroy', { id: cl.id, x: cl.x, y: cl.y, mapa: cl.mapa, razon: 'roto' });
    }
    return d;
}
function limpiarIlusionesDeJugador(jugadorId) {
    for (const [id, cl] of ilusionistaClones) {
        if (cl.ownerId === jugadorId) {
            ilusionistaClones.delete(id);
            io.emit('ilusionistaClonDestroy', { id, x: cl.x, y: cl.y, mapa: cl.mapa, razon: 'logout' });
        }
    }
    for (const [id, b] of bestiasNocturnas) {
        if (b.ownerId === jugadorId) {
            bestiasNocturnas.delete(id);
            io.emit('ilusionistaBestiaDestroy', { id, mapa: b.mapa });
        }
    }
    for (const [id, m] of murosSonoros) {
        if (m.ownerId === jugadorId) {
            murosSonoros.delete(id);
            io.emit('ilusionistaMuroDestroy', { id, mapa: m.mapa });
        }
    }
    for (const [id, t] of trampasOcultas) {
        if (t.ownerId === jugadorId) {
            trampasOcultas.delete(id);
            io.emit('ilusionistaTrampaDestroy', { id, mapa: t.mapa });
        }
    }
    for (const [id, esp] of espejismosActivos) {
        if (esp.ownerId === jugadorId || esp.objId === jugadorId) {
            espejismosActivos.delete(id);
            espejismoPilaresActivos.delete(id);
            io.emit('ilusionistaEspejismoFin', { id: esp.objId, mapa: esp.mapa });
        }
    }
}
function danoPsiquicoBaseIlusionista(j) {
    const mana = (j && j.maxMana) || 160;
    const lvl = j ? nivelEspecialidadJugador(j.id, 'tejedorSombras') : 0;
    const intel = (j && j.stats && j.stats.inteligencia) || 0;
    let armaMag = 0;
    const inv = j && inventariosJugadores[j.id];
    if (inv && j.equipamiento && j.equipamiento.arma) {
        const arma = inv.items.find(i => i.id === j.equipamiento.arma);
        if (arma) armaMag = arma.ataqueMagico || (arma.stats && arma.stats.ataqueMagico) || 0;
    }
    return Math.max(18, Math.floor(24 + intel * 1.4 + armaMag * 0.9 + lvl * 2.2 + mana * 0.04));
}
function enemigosEnMapa(mapa) {
    const list = [];
    if (mapa === 'nevado') {
        elementales.forEach(el => { if (el.isAlive) list.push({ obj: el, tipo: 'elemental' }); });
    } else {
        esqueletos.forEach(e => { if (e.isAlive && !e.isAlly) list.push({ obj: e, tipo: 'esqueleto' }); });
        invocadores.forEach(inv => { if (inv.isAlive) list.push({ obj: inv, tipo: 'invocador' }); });
        if (demonlord && demonlord.isAlive) list.push({ obj: demonlord, tipo: 'demonlord' });
    }
    return list;
}
function daniarEnemigoIlusionista(entry, ownerId, dano, etiqueta = 'psiquico', esCrit = false, ignorarEspejo = false) {
    if (!entry || !entry.obj || !entry.obj.isAlive) return 0;
    const e = entry.obj;
    const espejo = ignorarEspejo ? { dano, devolver: 0, escapar: false } : verificarGolpeEspejismo(e, ownerId, dano);
    const d = Math.max(1, Math.floor(espejo.dano));
    if (d <= 0) return 0;
    despertarSiDuerme(e);
if (entry.tipo === 'esqueleto') {
        daniarEsqueleto(e, ownerId, d, null, etiqueta, esCrit, ignorarEspejo);
    } else if (entry.tipo === 'invocador') {
        daniarInvocador(e.id, d, ownerId, etiqueta, esCrit, ignorarEspejo);
    } else if (entry.tipo === 'demonlord') {
        e.hp = Math.max(0, e.hp - d);
        if (!e.attackers) e.attackers = [];
        if (!e.attackers.includes(ownerId)) e.attackers.push(ownerId);
        io.emit('enemyDamaged', { id: 'demonlord', x: e.x, y: e.y, dmg: d, hp: e.hp, maxHp: e.maxHp, tipo: etiqueta, esCritico: esCrit });
        morirDemonlord(ownerId);
    } else if (entry.tipo === 'elemental') {
        aplicarDanioElemental(e, ownerId, d, esCrit, ignorarEspejo);
    }
    return d;
}
function aplicarEstadoIlusionista(entry, estado, durMs, ownerId, extra = {}) {
    if (!entry || !entry.obj || !entry.obj.isAlive) return;
    const e = entry.obj;
    const ahora = Date.now();
    // La hipnosis de jefes dura 25s fijos (se safan de la ilusión); el resto escala con Hipnotizador.
    const durFinal = (estado === 'hipnosis' || extra.forzarDuracion) ? Math.floor(durMs) : Math.floor(durMs * ecoMentalMult(ownerId));
    if (estado === 'ceguera') e.cegueraHasta = Math.max(e.cegueraHasta || 0, ahora + durFinal);
    if (estado === 'sueno') e.suenoHasta = Math.max(e.suenoHasta || 0, ahora + durFinal);
    if (estado === 'confusion' || estado === 'hipnosis') {
        e.confusionHasta = Math.max(e.confusionHasta || 0, ahora + durFinal);
        e.confusionOwnerId = ownerId;
        e.confusionFuerzaMult = notaFalsaFuerzaMult(ownerId);
    }
    if (estado === 'hipnosis') {
        e.hipnotizadoHasta = Math.max(e.hipnotizadoHasta || 0, ahora + durFinal);
        e.hipnotizadoOwnerId = ownerId;
    }
    if (estado === 'miedo') {
        e.miedoHasta = Math.max(e.miedoHasta || 0, ahora + durFinal);
        e.miedoOrigenX = extra.origenX;
        e.miedoOrigenY = extra.origenY;
    }
    io.emit('ilusionistaEstado', { id: e.id || 'demonlord', estado, activo: true, duracion: durFinal, x: e.x, y: e.y, mapa: e.mapa || (entry.tipo === 'elemental' ? 'nevado' : 'principal') });
}

// ═══ ESPEJISMO SONORO: estado de espejos ilusorios ═══
function aplicarEstadoEspejismo(obj, ownerId, durMs, danoBase, mapa) {
    if (!obj || !obj.isAlive) return;
    if (obj.tipo === 'demonlord' || obj.id === 'demonlord') return;
    const ahora = Date.now();
    const espejoCorrecto = 1 + Math.floor(Math.random() * ANGULOS_ESPEJOS.length); // 1..6
    const id = obj.id || 'demonlord';
    const tipo = players[obj.id] ? 'jugador' : (obj.tipo || 'enemigo');
    const radioPilares = 56; // cerco bien pegado al objetivo (espejos finos "parados" alrededor)
    const pilares = ANGULOS_ESPEJOS.map((angle, i) => ({
        index: i + 1,
        x: Math.round(obj.x + Math.cos(angle) * radioPilares),
        y: Math.round(obj.y + Math.sin(angle) * radioPilares),
        correcto: (i + 1) === espejoCorrecto
    }));
    espejismosActivos.set(id, {
        ownerId, tipo, objId: id,
        espejoCorrecto, golpeado: false, loco: false,
        quietoDesde: ahora, ultimaAccion: ahora, posX: obj.x, posY: obj.y,
        fin: ahora + durMs, danoBase, mapa,
        ultimoAutodano: 0, avisadoLoco: false, atrapado: true
    });
    espejismoPilaresActivos.set(id, { pilares, centro: { x: obj.x, y: obj.y }, radio: radioPilares, fin: ahora + durMs, mapa });
    io.emit('ilusionistaEstado', { id, estado: 'espejismo', activo: true, duracion: durMs, x: obj.x, y: obj.y, mapa });
    io.emit('ilusionistaTexto', { x: obj.x, y: (obj.y || 0) - 52, texto: 'ESPEJOS ILUSORIOS', color: '#ff88cc', mapa });
    // No se envía "correcto": todos los espejos se ven idénticos y hay que golpearlos para descubrir cuál libera.
    io.emit('ilusionistaEspejismoPilares', { id, x: obj.x, y: obj.y, mapa, radio: radioPilares, pilares: pilares.map(p => ({ index: p.index, x: p.x, y: p.y })) });
    // Forzar un reenvío de posición (saltando el throttle de red) para que el cerco se vea centrado
    // sobre el atrapado en todos los clientes, incluso si su IA acababa de moverlo.
    if (obj._netMov) obj._netMov = null;
    if (obj.id && players[obj.id]) {
        io.emit('playerMoved', { id: obj.id, x: Math.round(obj.x), y: Math.round(obj.y), dir: obj.dir, isMoving: false, hp: obj.hp, maxHp: obj.maxHp, mana: obj.mana, maxMana: obj.maxMana, timestamp: Date.now(), bloqueado: true });
    }
}
// ¿La entidad está atrapada dentro de un Espejismo Sonoro activo? (su IA no debe moverla: no puede escapar caminando)
function enemigoAtrapadoEnEspejismo(id) {
    const esp = espejismosActivos.get(id);
    return !!(esp && esp.atrapado && esp.fin > Date.now());
}
function obtenerEntryPorId(mapa, id) {
    const lista = enemigosEnMapa(mapa);
    return lista.find(en => (en.obj.id || 'demonlord') === id);
}
// Devuelve { dano: daño a aplicar al objetivo, devolver: daño a devolver al atacante, escapar: si se liberó }
function verificarGolpeEspejismo(obj, atacanteId, danoBruto) {
    if (!obj || !atacanteId) return { dano: danoBruto, devolver: 0, escapar: false };
    const id = obj.id || 'demonlord';
    if (id === 'demonlord') return { dano: danoBruto, devolver: 0, escapar: false };
    if (atacanteId !== id) return { dano: danoBruto, devolver: 0, escapar: false };
    const esp = espejismosActivos.get(id);
    if (!esp || esp.fin <= Date.now()) return { dano: danoBruto, devolver: 0, escapar: false };
    // Si ya está loco, no recibe daño externo (se autodaña por la locura)
    if (esp.loco) return { dano: 0, devolver: 0, escapar: false };
    // El daño real y la escape se resuelven al atacar un pilar (ver atacarPilarEspejismo).
    // Autodoño directo sin pilar: daño normal, sin efecto espejo.
    return { dano: danoBruto, devolver: 0, escapar: false };
}
function indiceEspejoDesdeAngulo(angulo) {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < ANGULOS_ESPEJOS.length; i++) {
        const d = Math.abs(Math.atan2(Math.sin(angulo - ANGULOS_ESPEJOS[i]), Math.cos(angulo - ANGULOS_ESPEJOS[i])));
        if (d < bestD) { bestD = d; best = i; }
    }
    return best + 1;
}
function indiceEspejoDesdeHitbox(px, py, hitbox) {
    if (!hitbox) return 1;
    const cx = hitbox.x + hitbox.w / 2;
    const cy = hitbox.y + hitbox.h / 2;
    return indiceEspejoDesdeAngulo(Math.atan2(cy - py, cx - px));
}
function indiceEspejoDesdeDir(dir) {
    const angulos = { Derecha: 0, right: 0, Abajo: Math.PI / 2, down: Math.PI / 2, Arriba: -Math.PI / 2, up: -Math.PI / 2, Izquierda: Math.PI, left: Math.PI };
    return indiceEspejoDesdeAngulo(angulos[dir] != null ? angulos[dir] : 0);
}
function direccionDesdeIndiceEspejo(idx) {
    // 6 espejos: 1=Derecha, 2=Abajo-Derecha, 3=Abajo-Izquierda, 4=Izquierda, 5=Arriba-Izquierda, 6=Arriba-Derecha
    const dirs = ['Derecha', 'Abajo', 'Abajo', 'Izquierda', 'Arriba', 'Arriba'];
    const i = ((Number(idx) || 1) - 1) % dirs.length;
    return dirs[i] || 'Derecha';
}
function posicionEstaDentroDelCirculoDePilares(id, x, y) {
    const datos = espejismoPilaresActivos.get(id);
    if (!datos) return true;
    const d = Math.hypot(x - datos.centro.x, y - datos.centro.y);
    // Confina por dentro del anillo de espejos (radio de los pilares menos un margen) para que no escape.
    return d <= datos.radio - 20;
}
// Pilar más cercano a un punto: el atrapado golpea el espejo hacia el que se acerca.
function pilarMasCercanoEnPunto(id, x, y) {
    const datos = espejismoPilaresActivos.get(id);
    if (!datos || !datos.pilares.length) return null;
    let best = null, bestD = Infinity;
    for (const p of datos.pilares) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = p; }
    }
    return best;
}
function resolverGolpeEsperjismoPropio(atacanteId, danoBruto, pilarIdx, mapa, dir) {
    const esp = espejismosActivos.get(atacanteId);
    if (!esp) return false;
    const ahora = Date.now();
    // Golpear despierta de la locura y reinicia el temporizador de quietud.
    if (esp.loco) {
        esp.loco = false;
        esp.avisadoLoco = false;
        esp.ultimoAutodano = ahora;
        io.emit('ilusionistaEspejismoNoLoco', { id: atacanteId, mapa: esp.mapa, x: esp.posX, y: esp.posY, razon: 'accion' });
    }
    esp.ultimaAccion = ahora;
    esp.quietoDesde = ahora;
    const pilaresData = espejismoPilaresActivos.get(atacanteId);
    if (!pilaresData) return false;
    const pilar = pilaresData.pilares.find(p => p.index === pilarIdx);
    if (!pilar) return false;
    const dirAtk = dir || direccionDesdeIndiceEspejo(pilarIdx);
    if (pilar.correcto) {
        // Encontró la "puerta": se rompe la ilusión y queda libre.
        esp.golpeado = true;
        espejismosActivos.delete(atacanteId);
        espejismoPilaresActivos.delete(atacanteId);
        io.emit('ilusionistaEspejismoGolpe', { id: atacanteId, mapa: esp.mapa, espejo: pilarIdx, correcto: true, dano: 0, dir: dirAtk });
        io.emit('ilusionistaEspejismoFin', { id: atacanteId, mapa: esp.mapa });
        io.emit('ilusionistaTexto', { x: esp.posX, y: esp.posY - 52, texto: '¡ESCAPASTE!', color: '#88ff88', mapa: esp.mapa });
    } else {
        // Espejo falso: sigue encerrado y se le devuelve TODO el daño del golpe al atacante.
        const devuelto = Math.max(1, Math.floor(danoBruto));
        aplicarDanoReflejado(atacanteId, devuelto, null);
        io.emit('ilusionistaEspejismoGolpe', { id: atacanteId, mapa: esp.mapa, espejo: pilarIdx, correcto: false, dano: devuelto, dir: dirAtk });
        io.emit('ilusionistaTexto', { x: esp.posX, y: esp.posY - 52, texto: 'ESPEJO FALSO - DAÑO DEVUELTO', color: '#ff4444', mapa: esp.mapa });
    }
    return true;
}
// Envuelve daño a un jugador (PvP o demonlord): si está espejado, valida el espejo
function recibirDanoPlayer(targetId, atacanteId, danoBruto) {
    const p = players[targetId];
    if (!p || !p.isAlive) return 0;
    const esp = verificarGolpeEspejismo(p, atacanteId, danoBruto);
    if (esp.dano <= 0 && !esp.escapar) return 0; // espejo falso (ya se devolvió daño) o loco/fin
    return Math.max(1, Math.floor(esp.dano));
}

// ═══ DUELOS PVP: helpers ═══
// Equipo actual del jugador para un duelo: su team completo (o solo él si no tiene).
function equipoActualDeJugador(jugadorId) {
    const tid = playerTeam[jugadorId];
    if (tid && teams[tid] && Array.isArray(teams[tid].miembros)) {
        const ids = teams[tid].miembros.filter(id => players[id]);
        if (ids.length) return new Set(ids);
    }
    return new Set([jugadorId]);
}
// ¿objetivoId es rival de duelo de atacanteId?
function esRivalEnDuelo(atacanteId, objetivoId) {
    const dIdAtk = jugadorDuelo[atacanteId];
    const dIdObj = jugadorDuelo[objetivoId];
    // Ambos deben estar en el mismo duelo
    if (!dIdAtk || !dIdObj || dIdAtk !== dIdObj) return false;
    if (!duelosActivos[dIdAtk]) return false;
    const d = duelosActivos[dIdAtk];
    return (d.a.has(atacanteId) && d.b.has(objetivoId)) || (d.b.has(atacanteId) && d.a.has(objetivoId));
}
// ¿Está este jugador dentro de un duelo PvP activo? Los milagros del clérigo
// guardián no deben afectar a players enemigos ni a sus mascotas/esbirros.
function jugadorEnPvpDuelo(id) {
    const dId = jugadorDuelo[id];
    return !!(dId && duelosActivos[dId]);
}
function nombresDeSetIds(set) {
    return [...set].map(id => players[id] ? players[id].name : '?').join(', ');
}
// El duelo termina cuando un equipo queda con 0 vivos en el mapa principal.
function verificarFinDuelo(dueloId) {
    const d = duelosActivos[dueloId];
    if (!d) return;
    const vivosEn = (set) => [...set].filter(id => players[id] && players[id].isAlive && mapaDeJugador(id) === 'principal').length;
    const vivosA = vivosEn(d.a), vivosB = vivosEn(d.b);
    if (vivosA > 0 && vivosB > 0) return;
    let ganador = 'empate';
    if (vivosA > 0) ganador = 'a';
    else if (vivosB > 0) ganador = 'b';
    terminarDuelo(dueloId, ganador);
}
function terminarDuelo(dueloId, ganador) {
    const d = duelosActivos[dueloId];
    if (!d) return;
    delete duelosActivos[dueloId];
    const todos = [...d.a, ...d.b];
    todos.forEach(id => { if (jugadorDuelo[id] === dueloId) delete jugadorDuelo[id]; });
    let msg;
    if (ganador === 'a') msg = `¡${nombresDeSetIds(d.a)} GANA el duelo!`;
    else if (ganador === 'b') msg = `¡${nombresDeSetIds(d.b)} GANA el duelo!`;
    else msg = 'El duelo termino en empate';
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `⚔️ ${msg}` });
    todos.forEach(id => io.to(id).emit('dueloTerminado', { ganador, equipoA: [...d.a], equipoB: [...d.b] }));
}
// Saca al jugador de cualquier duelo/invitación pendiente (disconnect, salir, etc).
function expulsarDeDuelo(jugadorId) {
    delete duelosPendientes[jugadorId];
    for (const k in duelosPendientes) { if (duelosPendientes[k].de === jugadorId) delete duelosPendientes[k]; }
    const dId = jugadorDuelo[jugadorId];
    if (!dId || !duelosActivos[dId]) { delete jugadorDuelo[jugadorId]; return; }
    const d = duelosActivos[dId];
    d.a.delete(jugadorId); d.b.delete(jugadorId);
    delete jugadorDuelo[jugadorId];
    verificarFinDuelo(dId);
}
// Aplica daño de duelo entre jugadores. Devuelve el daño realmente recibido.
function aplicarDanoDueloJugador(atacanteId, objetivoId, danoBruto, tipo = 'fisico', elemento = null, esCritico = false, esExplosion = false) {
    console.log('[PVP SERVER] aplicarDanoDueloJugador - atacante:', atacanteId, 'objetivo:', objetivoId, 'danoBruto:', danoBruto);
    const atk = players[atacanteId], obj = players[objetivoId];
    if (!atk || !obj || !obj.isAlive || !atk.isAlive) { console.log('[PVP SERVER] RECHAZADO: atacante u objetivo inválido'); return 0; }
    if (!esRivalEnDuelo(atacanteId, objetivoId)) { console.log('[PVP SERVER] RECHAZADO: no son rivales en duelo'); return 0; }
    if (mapaDeJugador(atacanteId) !== 'principal' || mapaDeJugador(objetivoId) !== 'principal') { console.log('[PVP SERVER] RECHAZADO: no están en mapa principal'); return 0; }
    const danoCalc = calcularDanoFinal(objetivoId, danoBruto, tipo, elemento, atacanteId);
    const recibido = recibirDanoPlayer(objetivoId, atacanteId, danoCalc);
    console.log('[PVP SERVER] danoCalc:', danoCalc, 'recibido:', recibido);
    if (recibido <= 0) return 0;
    obj.hp = Math.max(0, obj.hp - recibido);
    emitirStatsJugador(objetivoId);
    io.emit('playerAttackHit', { playerId: atacanteId, targetId: objetivoId, hitbox: { x: obj.x - 20, y: obj.y - 20, w: 40, h: 40 }, damage: recibido, esCritico: esCritico === 1, esSuperCritico: esCritico === 2 });
    if (obj.hp <= 0) {
        obj.isAlive = false; obj.hp = 0;
        if (obj.muerteTimestamp === undefined || obj.muerteTimestamp === null) obj.muerteTimestamp = Date.now();
        const modoMuerte = esExplosion ? 'explotar' : null;
        emitirPlayerDeath(objetivoId, obj, { asesinoId: atacanteId, esCritico: !!esCritico, modoMuerte: modoMuerte });
        sumarHonorJugador(atacanteId, HONOR_POR_PVP);
        setTimeout(() => revivirJugador(objetivoId), CONFIG.PLAYER.RESPAWN_TIME);
        const dId = jugadorDuelo[atacanteId];
        if (dId) verificarFinDuelo(dId);
    }
    return recibido;
}
// Valida y envía la invitación de duelo (la usa /duelo <nombre> y el evento invitarDuelo).
function procesarInvitacionDuelo(socket, objetivoId) {
    const j = players[socket.id];
    const objetivo = players[objetivoId];
    if (!j || !objetivo) { socket.emit('mensaje', 'Jugador no encontrado'); return; }
    if (objetivoId === socket.id) { socket.emit('mensaje', 'No puedes retarte a ti mismo'); return; }
    if (!j.isAlive || !objetivo.isAlive) { socket.emit('mensaje', 'Ambos jugadores deben estar vivos'); return; }
    if (mapaDeJugador(socket.id) !== 'principal' || mapaDeJugador(objetivoId) !== 'principal') { socket.emit('mensaje', 'El duelo solo se puede iniciar en el mapa principal'); return; }
    if (jugadorDuelo[socket.id] || jugadorDuelo[objetivoId]) { socket.emit('mensaje', 'Uno de los jugadores ya esta en un duelo'); return; }
    const eqA = equipoActualDeJugador(socket.id);
    const eqB = equipoActualDeJugador(objetivoId);
    for (const id of eqB) { if (eqA.has(id)) { socket.emit('mensaje', 'No puedes retar a tu propio equipo'); return; } }
    if (duelosPendientes[objetivoId]) { socket.emit('mensaje', `${objetivo.name} ya tiene una invitacion de duelo pendiente`); return; }
    duelosPendientes[objetivoId] = { de: socket.id, timestamp: Date.now() };
    const nombresA = nombresDeSetIds(eqA);
    const nombresB = nombresDeSetIds(eqB);
    io.to(objetivoId).emit('dueloInvitacionRecibida', { de: socket.id, nombre: j.name, nombresA, nombresB, tamA: eqA.size, tamB: eqB.size });
    socket.emit('mensaje', `Duelo invitado a ${objetivo.name} (${eqA.size} vs ${eqB.size})`);
}

setInterval(() => {
    const ahora = Date.now();
    for (const [id, cl] of ilusionistaClones) {
        if (!cl.isAlive || cl.fin <= ahora) {
            ilusionistaClones.delete(id);
            io.emit('ilusionistaClonDestroy', { id, x: cl.x, y: cl.y, mapa: cl.mapa, razon: 'expira' });
        }
    }
    for (const [id, b] of bestiasNocturnas) {
        const owner = players[b.ownerId];
        if (!b.isAlive || b.fin <= ahora || !owner || !owner.isAlive) {
            bestiasNocturnas.delete(id);
            io.emit('ilusionistaBestiaDestroy', { id, mapa: b.mapa });
            continue;
        }
        const lista = enemigosEnMapa(b.mapa);
        let entry = lista.find(en => (en.obj.id || 'demonlord') === b.targetId);
        if (!entry) {
            let bestD = Infinity;
            for (const en of lista) {
                const d = getDistance(b.x, b.y, en.obj.x, en.obj.y);
                if (d < 480 && d < bestD) { bestD = d; entry = en; }
            }
            if (entry) b.targetId = entry.obj.id || 'demonlord';
        }
        if (entry) {
            const dx = entry.obj.x - b.x, dy = entry.obj.y - b.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d > 34) {
                const step = Math.min(d - 28, 22);
                b.x = Math.min(Math.max(b.x + (dx / d) * step, 50), 2950);
                b.y = Math.min(Math.max(b.y + (dy / d) * step, 50), 2950);
                b.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Derecha' : 'Izquierda') : (dy > 0 ? 'Abajo' : 'Arriba');
                io.emit('ilusionistaBestiaMoved', { id: b.id, x: b.x, y: b.y, dir: b.dir, mapa: b.mapa });
            } else if (ahora >= b.nextBite) {
                b.nextBite = ahora + 950;
                const dPsi = daniarEnemigoIlusionista(entry, b.ownerId, b.dmg, 'sombra', false);
                const pctFis = heridaSonoraPct(b.ownerId);
                if (pctFis > 0) {
                    const dFis = Math.max(1, Math.floor(dPsi * pctFis));
                    daniarEnemigoIlusionista(entry, b.ownerId, dFis, 'fisico', false);
                    io.emit('ilusionistaTexto', { x: entry.obj.x, y: entry.obj.y - 44, texto: `Herida +${dFis}`, color: '#ffbb77', mapa: b.mapa });
                }
                io.emit('ilusionistaBestiaBite', { id: b.id, x: b.x, y: b.y, targetX: entry.obj.x, targetY: entry.obj.y, mapa: b.mapa });
            }
        }
    }
    for (const [id, m] of murosSonoros) {
        if (m.fin <= ahora) {
            murosSonoros.delete(id);
            io.emit('ilusionistaMuroDestroy', { id, mapa: m.mapa });
        }
    }
    // ARPA DEL ESPEJO: limpiar el espejo-muro si el Ilusionista murió o cambió de mapa.
    for (const id in players) {
        const j = players[id];
        const em = j && j.espejoMuro;
        if (em && em.activo && (!j.isAlive || (em.mapa || 'principal') !== mapaDeJugador(id))) {
            romperEspejoMuro(id, 'fin');
        }
    }
    for (const [id, t] of trampasOcultas) {
        if (!t.activa || t.fin <= ahora) {
            trampasOcultas.delete(id);
            io.emit('ilusionistaTrampaDestroy', { id, mapa: t.mapa });
            continue;
        }
        const lista = enemigosEnMapa(t.mapa);
        const victima = lista.find(en => getDistance(t.x, t.y, en.obj.x, en.obj.y) <= t.radio);
        if (victima) {
            t.activa = false;
            trampasOcultas.delete(id);
            const afectados = lista.filter(en => getDistance(t.x, t.y, en.obj.x, en.obj.y) <= t.radio * 1.4);
            afectados.forEach(en => {
                daniarEnemigoIlusionista(en, t.ownerId, t.dmg, 'trampa', false);
                aplicarEstadoIlusionista(en, 'ceguera', 3200, t.ownerId);
            });
            io.emit('ilusionistaTrampaDetonar', { id, x: t.x, y: t.y, radio: t.radio * 1.4, mapa: t.mapa });
        }
    }
    // ═══ Espejismo Sonoro: expiración y locura solo si se queda quieto ═══
    for (const [id, esp] of espejismosActivos) {
        if (esp.fin <= ahora) {
            espejismosActivos.delete(id);
            espejismoPilaresActivos.delete(id);
            io.emit('ilusionistaEspejismoFin', { id, mapa: esp.mapa });
            continue;
        }
        let objX = esp.posX, objY = esp.posY;
        const entry = obtenerEntryPorId(esp.mapa, id);
        const obj = entry && entry.obj;
        if (obj) { objX = obj.x; objY = obj.y; }
        else if (players[id]) { objX = players[id].x; objY = players[id].y; }
        const seMoviu = Math.hypot(objX - esp.posX, objY - esp.posY) > 12;
        if (seMoviu) {
            esp.posX = objX;
            esp.posY = objY;
            esp.quietoDesde = ahora;
            if (esp.loco) {
                esp.loco = false;
                esp.avisadoLoco = false;
                esp.ultimoAutodano = ahora;
                io.emit('ilusionistaEspejismoNoLoco', { id, mapa: esp.mapa, x: objX, y: objY, razon: 'movimiento' });
            }
        }
        // Volverse loco si se queda quieto demasiado (10s sin moverse ni golpear espejos)
        const ultimaAccion = Math.max(esp.quietoDesde, esp.ultimaAccion || 0);
        if (!esp.loco && !esp.avisadoLoco && ahora - ultimaAccion >= 10000) {
            esp.loco = true;
            esp.avisadoLoco = true;
            esp.ultimoAutodano = ahora;
            io.emit('ilusionistaTexto', { x: objX, y: objY - 52, texto: '¡VOLVIÓ LOCO!', color: '#ff4444', mapa: esp.mapa });
            io.emit('ilusionistaEspejismoLoco', { id, mapa: esp.mapa, x: objX, y: objY, loco: true, inicio: true });
        }
        // Autoataque por locura: se ataca a sí mismo con animación de ataque cada 1s
        if (esp.loco && ahora - esp.ultimoAutodano >= 1000) {
            esp.ultimoAutodano = ahora;
            const d = Math.max(1, Math.floor(esp.danoBase * 0.6));
            if (obj && obj.isAlive) {
                const esJugador = !entry && !!players[id] && players[id].isAlive;
                if (esJugador) {
                    const p = players[id];
                    if (p && p.isAlive) {
                        p.hp = Math.max(0, p.hp - d);
                        emitirStatsJugador(id);
                        io.emit('ilusionistaEspejismoLoco', { id, mapa: esp.mapa, x: objX, y: objY, loco: true, autodano: d });
                        if (p.hp <= 0) {
                            p.isAlive = false;
                            emitirPlayerDeath(id, p, { esCritico: true });
                            setTimeout(() => revivirJugador(id), CONFIG.PLAYER.RESPAWN_TIME);
                        }
                    }
                } else if (entry && entry.obj && entry.obj.isAlive) {
                    daniarEnemigoIlusionista(entry, esp.ownerId, d, 'psiquico', false, true);
                    io.emit('ilusionistaEspejismoLoco', { id, mapa: esp.mapa, x: objX, y: objY, loco: true, autodano: d });
                }
                io.emit('ilusionistaTexto', { x: objX, y: objY - 52, texto: 'Locura: se autodaña', color: '#ff4444', mapa: esp.mapa });
            }
        }
        // ═══ IA: el enemigo atrapado golpea los espejos para intentar escapar ═══
        if (esp.tipo !== 'jugador' && !esp.loco && entry && entry.obj && entry.obj.isAlive && ahora - (esp.iaGolpe || 0) >= 1500) {
            esp.iaGolpe = ahora;
            const pj = espejismoPilaresActivos.get(id);
            if (pj && pj.pilares.length) {
                let cursor = esp.iaPilarCursor || 1;
                if (cursor < 1 || cursor > pj.pilares.length) cursor = 1;
                esp.iaPilarCursor = (cursor >= pj.pilares.length) ? 1 : cursor + 1;
                const pilar = pj.pilares.find(pp => pp.index === cursor);
                if (pilar) {
                    const en = entry.obj;
                    const ang = Math.atan2(pilar.y - en.y, pilar.x - en.x);
                    const dirAtaque = Math.abs(Math.cos(ang)) >= Math.abs(Math.sin(ang))
                        ? (Math.cos(ang) >= 0 ? 'Derecha' : 'Izquierda')
                        : (Math.sin(ang) >= 0 ? 'Abajo' : 'Arriba');
                    en.dir = dirAtaque;
                    if (entry.tipo === 'esqueleto') {
                        io.emit('esqueletoAttackAnim', { id: en.id, targetId: null, damage: 0, x: en.x, y: en.y, dir: dirAtaque, hitbox: { x: en.x - 20, y: en.y - 20, w: 40, h: 40 } });
                    } else if (entry.tipo === 'elemental') {
                        io.emit('elementalAttackAnim', { id: en.id, x: Math.round(en.x), y: Math.round(en.y), dir: dirAtaque, targetId: null });
                    } else if (entry.tipo === 'invocador') {
                        io.emit('invocadorAttackMelee', { id: en.id, dir: dirAtaque });
                    }
                    // Daño que el enemigo aplica al espejo: es lo que se le devuelve si el espejo es falso.
                    let danoEnemigo = CONFIG.SKELETON.ATTACK_DAMAGE + (en.damageBonus || 0);
                    let mapaEnemigo = en.mapa || 'principal';
                    if (entry.tipo === 'elemental') { danoEnemigo = CONFIG.ELEMENTAL.ATTACK_DAMAGE; mapaEnemigo = 'nevado'; }
                    else if (entry.tipo === 'invocador') danoEnemigo = CONFIG.INVOCADOR.ATTACK_DAMAGE;
                    else if (entry.tipo === 'demonlord') danoEnemigo = CONFIG.DEMONLORD.ATTACK_DAMAGE;
                    const mzEspejo = multZonaDificultad(en.x, en.y, mapaEnemigo);
                    if (mzEspejo > 1) danoEnemigo = Math.floor(danoEnemigo * mzEspejo);
                    resolverGolpeEsperjismoPropio(id, Math.max(1, Math.floor(danoEnemigo)), cursor, esp.mapa, dirAtaque);
                }
            }
        }
    }
    // Bloquear salida de enemigos atrapados en círculo de pilares de espejismo
    for (const [id, datos] of espejismoPilaresActivos) {
        const esp = espejismosActivos.get(id);
        if (!esp || !esp.atrapado) continue;
        let obj = null;
        const entry = obtenerEntryPorId(esp.mapa, id);
        if (entry && entry.obj) obj = entry.obj;
        else if (players[id]) obj = players[id];
        if (!obj || !obj.isAlive) continue;
        const d = Math.hypot(obj.x - datos.centro.x, obj.y - datos.centro.y);
        if (d > datos.radio - 20) {
            const ang = Math.atan2(obj.y - datos.centro.y, obj.x - datos.centro.x);
            obj.x = datos.centro.x + Math.cos(ang) * (datos.radio - 25);
            obj.y = datos.centro.y + Math.sin(ang) * (datos.radio - 25);
            if (entry && entry.tipo === 'esqueleto') emitirMovEsqueleto(obj, true, false, 1);
            else if (entry && entry.tipo === 'invocador') io.emit('invocadorMoved', { id: obj.id, x: Math.round(obj.x), y: Math.round(obj.y), dir: obj.dir, isMoving: false, estado: 'idle', mapa: esp.mapa });
            else if (entry && entry.tipo === 'elemental') emitirMovElemental(obj, false);
            else if (players[id]) io.emit('playerMoved', { id, x: Math.round(obj.x), y: Math.round(obj.y), dir: obj.dir, isMoving: false, hp: obj.hp, maxHp: obj.maxHp, mana: obj.mana, maxMana: obj.maxMana, timestamp: Date.now(), bloqueado: true });
        }
    }
}, 200);
// ═══════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════
// ═══ PARTE 2/3 — SERVIDOR: INICIO, INTERVALOS, IA ═══
// ═══════════════════════════════════════════════════════════════

console.log("DEVILAND SERVIDOR INICIADO");
generarRocas();
generarMinas();
generarEsqueletosIniciales();
generarElementales();
generarInvocadores();

generarPilares();   // ═══ NUEVO ═══

console.log(`Mundo generado: ${rocas.length} rocas, ${minas.length} minas, ${esqueletos.length} esqueletos, ${elementales.length} elementales (Nevado)`);
console.log(`Pilares: ${pilares.length} | Ligas: ${Object.keys(ligas).length}`);

// ══════════════════════════════════════════════════════════════
// EVENTO: COFRE MALDITO (100% servidor)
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
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'Un Cofre Maldito ha aparecido en el mundo! Buscalo fuera de la ciudad.' });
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

// Nivel de referencia del evento = el nivel más alto entre el iniciador y los participantes.
function cofreMalditoNivelReferencia() {
    const ev = cofreMalditoEvento;
    let nivel = 1;
    const ids = new Set(ev.participantes);
    if (ev.iniciador) ids.add(ev.iniciador);
    ids.forEach(id => { const p = players[id]; if (p) nivel = Math.max(nivel, Number(p.level) || 1); });
    return nivel;
}

// Multiplicadores del evento según el nivel de referencia:
// vida/daño suben hasta duplicar (ESCALA_NIVEL_MAX), la velocidad la mitad, y la recompensa sube aparte.
function cofreMalditoEscala() {
    const cfg = CONFIG_COFRE_MALDITO;
    const nivelRef = cofreMalditoNivelReferencia();
    const multStat = Math.min(cfg.ESCALA_NIVEL_MAX, 1 + (nivelRef - 1) * cfg.ESCALA_NIVEL_STAT);
    const multVel = 1 + (multStat - 1) * cfg.ESCALA_NIVEL_VEL;
    const multOro = Math.min(cfg.ESCALA_NIVEL_ORO_MAX, 1 + (nivelRef - 1) * cfg.ESCALA_NIVEL_ORO);
    const mobsExtra = Math.floor((nivelRef - 1) * cfg.MOBS_EXTRA_POR_NIVEL);
    return { nivelRef, multStat, multVel, multOro, mobsExtra };
}

function cofreMalditoCrearEsqueleto(x, y, fase, esBoss, hpBoss) {
    const { multStat, multVel } = cofreMalditoEscala();
    const hpBase = esBoss ? (hpBoss || 1) : CONFIG.SKELETON.MAX_HP;
    const maxHp = Math.max(1, Math.floor(hpBase * multStat));
    const danoBase = esBoss ? CONFIG_COFRE_MALDITO.BOSS_ATTACK_DAMAGE : CONFIG.SKELETON.ATTACK_DAMAGE;
    const e = {
        id: (esBoss ? 'cofre_maldito_boss_' : 'cofre_maldito_esq_') + (nextSkeletonId++),
        x: Math.min(2900, Math.max(100, x)), y: Math.min(2900, Math.max(100, y)),
        hp: maxHp, maxHp: maxHp,
        isAlive: true, isAlly: false, ownerId: null,
        targetId: null, targetType: null, dir: 'Abajo',
        attackCooldown: 0, damageBonus: Math.floor(danoBase * (multStat - 1)), speedBonus: multVel - 1,
        baseDamage: danoBase,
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
    const { mobsExtra } = cofreMalditoEscala();
    ev.fase += 1;
    ev.estado = 'fase';
    ev.total = cfg.MOBS_BASE + (ev.fase - 1) * cfg.MOBS_POR_FASE + mobsExtra;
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
    ev.estado = 'boss'; ev.bossId = boss.id; ev.bossMaxHp = boss.maxHp; ev._ultimoHpBoss = -1;
    io.emit('cofreMalditoBossSpawn', { id: boss.id, x: boss.x, y: boss.y, hpMax: boss.maxHp, hpActual: boss.hp });
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'EL ESQUELETO CARMESI HA APARECIDO!' });
}

function cofreMalditoDarRecompensas() {
    const ev = cofreMalditoEvento;
    const cfg = CONFIG_COFRE_MALDITO;
    const { multOro } = cofreMalditoEscala();
    const ids = new Set(ev.participantes);
    if (ev.iniciador) ids.add(ev.iniciador);
    ids.forEach(id => {
        const p = players[id];
        if (!p) return;
        const oroBase = cfg.ORO_BASE_MIN + Math.floor(Math.random() * (cfg.ORO_BASE_MAX - cfg.ORO_BASE_MIN + 1));
        const loot = [
            { tipo: 'oro', cantidad: Math.floor(oroBase * multOro) },
            { tipo: 'material', nombre: 'hierro', cantidad: 15 + Math.floor((multOro - 1) * 15) },
            { tipo: 'material', nombre: 'acero', cantidad: 5 + Math.floor((multOro - 1) * 8) },
            { tipo: 'pocion', cantidad: 2 }
        ];
        if (Math.random() < 0.5) loot.push({ tipo: 'material', nombre: 'plata', cantidad: 6 + Math.floor((multOro - 1) * 6) });
        if (Math.random() < 0.35) loot.push({ tipo: 'material', nombre: 'mithril', cantidad: 2 + Math.floor((multOro - 1) * 3) });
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
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'El Cofre Maldito fue purificado. Recompensas entregadas a los participantes.' });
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
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${jugador.name} activo el Cofre Maldito!` });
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
        // MUTAR in-place: guardiasNPC._ctx.esqueletos guarda la referencia al array original
        // y una reasignacion (filter) lo dejaria viendo un array viejo -> invisibilidad de boss/evento.
        for (let i = esqueletos.length - 1; i >= 0; i--) {
            if (esqueletos[i].esEvento && esqueletos[i]._limpiado) esqueletos.splice(i, 1);
        }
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

setInterval(() => {
    const ahora = Date.now();
    for (let id in estadosAlterados) {
        const estados = estadosAlterados[id];
        if (!estados) { delete estadosAlterados[id]; continue; }
        if (estados.quemadura && estados.quemadura.fin > ahora) {
            let objetivo = esqueletos.find(e => e.id === id && e.isAlive);
            let esDemonlord = false;
            const inv = invocadores.find(i => i.id === id && i.isAlive);
            if (!objetivo && id === 'demonlord' && demonlord.isAlive) { objetivo = demonlord; esDemonlord = true; }
            if (inv) {
                daniarInvocador(id, estados.quemadura.danio, estados.quemadura.atacanteId);
                if (estados.quemadura.incinero && (!inv.isAlive || inv.hp <= 0)) {
                    io.emit('demonlordIncinerado', { x: inv.x, y: inv.y, id: inv.id, tipo: 'invocador' });
                }
            } else if (objetivo) {
                if (esDemonlord && dlInmune()) continue; // inmune durante la intro del teleport
                objetivo.hp = Math.max(0, objetivo.hp - estados.quemadura.danio);
                io.emit('enemyDamaged', { id: id, x: objetivo.x, y: objetivo.y, dmg: estados.quemadura.danio, tipo: 'quemadura' });
                if (objetivo.hp <= 0) {
                    if (esDemonlord) {
                        morirDemonlord(estados.quemadura.atacanteId);
                    } else {
                        objetivo.isAlive = false; objetivo.aturdido = false;
                        const muertePorGuardiaQuem = guardiasNPC.guardias.some(g => g.id === objetivo.ultimoAtacanteId);
                        if (muertePorGuardiaQuem) objetivo.attackers = [];
                        if (estados.quemadura.incinero) io.emit('demonlordIncinerado', { x: objetivo.x, y: objetivo.y, id: objetivo.id, tipo: 'esqueleto' });
                        io.emit('esqueletoDeath', { id: objetivo.id, x: objetivo.x, y: objetivo.y, exp: muertePorGuardiaQuem ? 0 : CONFIG.SKELETON.EXP, attackers: objetivo.attackers || [], porGuardia: muertePorGuardiaQuem, dir: objetivo.dir || 'Abajo' });
                        const atacantesQuem = muertePorGuardiaQuem ? [] : ((objetivo.attackers && objetivo.attackers.length > 0) ? objetivo.attackers : []);
                        atacantesQuem.forEach(a => {
                            registrarKillEsqueleto(a);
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
            const inv = invocadores.find(i => i.id === id);
            if (inv) inv.aturdido = false;
            delete estados.aturdimiento;
            io.emit('estadoTerminado', { id: id, tipo: 'aturdimiento' });
        }
        // CAZADOR: DoT de veneno y sangrado
        if (estados.veneno) {
            if (estados.veneno.fin > ahora) {
                if (procesarTickDoT(id, estados.veneno.danio, 'veneno', estados.veneno.atacanteId)) { delete estadosAlterados[id]; continue; }
            } else {
                delete estados.veneno;
                io.emit('estadoTerminado', { id: id, tipo: 'veneno' });
            }
        }
        if (estados.sangrado) {
            if (estados.sangrado.fin > ahora) {
                if (procesarTickDoT(id, estados.sangrado.danio, 'sangrado', estados.sangrado.atacanteId)) { delete estadosAlterados[id]; continue; }
            } else {
                delete estados.sangrado;
                io.emit('estadoTerminado', { id: id, tipo: 'sangrado' });
            }
        }
        if (estados.debilidad && estados.debilidad.fin <= ahora) {
            delete estados.debilidad;
            io.emit('estadoTerminado', { id: id, tipo: 'debilidad' });
        }
        if (Object.keys(estados).length === 0) {
            delete estadosAlterados[id];
        }
    }
    // PvP: procesar quemadura en jugadores (duelo)
    for (let socketId in players) {
        const p = players[socketId];
        if (!p || !p.quemaduraHasta || p.quemaduraHasta <= ahora) {
            if (p) { p.quemaduraHasta = 0; p.quemaduraDanio = 0; p.quemaduraAtacante = null; p.quemaduraIncinero = false; }
            continue;
        }
        if (!p.isAlive) { p.quemaduraHasta = 0; continue; }
        const danoTick = p.quemaduraDanio || 5;
        const recibido = recibirDanoPlayer(socketId, p.quemaduraAtacante, danoTick);
        if (recibido > 0) {
            p.hp = Math.max(0, p.hp - recibido);
            emitirStatsJugador(socketId);
            io.emit('playerAttackHit', { playerId: p.quemaduraAtacante, targetId: socketId, hitbox: { x: p.x - 20, y: p.y - 20, w: 40, h: 40 }, damage: recibido, esCritico: false, esSuperCritico: false });
            if (p.hp <= 0) {
                p.isAlive = false; p.hp = 0;
                if (p.muerteTimestamp === undefined || p.muerteTimestamp === null) p.muerteTimestamp = Date.now();
                const fueIncinero = p.quemaduraIncinero;
                emitirPlayerDeath(socketId, p, { asesinoId: p.quemaduraAtacante, esCritico: false });
                if (fueIncinero) io.emit('demonlordIncinerado', { x: p.x, y: p.y, id: socketId, tipo: 'jugador' });
                const dId = jugadorDuelo[p.quemaduraAtacante];
                if (dId) verificarFinDuelo(dId);
                p.quemaduraHasta = 0;
                p.quemaduraIncinero = false;
            }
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

// ═══════════════════════════════════════════════════════════════
// ═══ NUEVO: INTERVALO DE REGENERACIÓN Y VENTANA DE PILARES ═══
// ═══════════════════════════════════════════════════════════════
setInterval(() => {
    regenerarPilares();
}, 60000);
// ═══ NUEVO: Limpiar buffs expirados ═══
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
// ═══════════════════════════════════════════════════════════════
// PRODUCCIÓN PASIVA DE ORO POR PILAR AMARILLO
// ═══════════════════════════════════════════════════════════════
setInterval(() => {
    pilares.forEach(p => {
        // Solo pilares amarillos con dueno
        if (p.color !== 'amarillo' || !p.duenoId) return;
        // ═══ NUEVO: No generar si el pilar esta destruido ═══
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
    // ═══ NUEVO: Buscar el primer slot libre (0-35) ═══
    const slotsOcupados = new Set(inv.items.map(i => i.slot).filter(s => typeof s === 'number' && s >= 0));
    let slotLibre = -1;
    for (let i = 0; i < 36; i++) {
        if (!slotsOcupados.has(i)) { slotLibre = i; break; }
    }
    if (slotLibre === -1) {
        // Inventario lleno: igual guardamos el oro sin slot (no se mostrara pero no se pierde)
        console.log(`Inventario lleno para ${p.duenoId}, oro guardado sin slot`);
        inv.items.push({ id: 'oro', tipo: 'moneda', nombre: 'Oro', icono: '', cantidad: oroFinal, slot: -1 });
    } else {
        inv.items.push({ id: 'oro', tipo: 'moneda', nombre: 'Oro', icono: '', cantidad: oroFinal, slot: slotLibre });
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
// ═══════════════════════════════════════════════════════════════
// ═══ NUEVO: INTERVALO DE BUFF DE PILARES A JUGADORES ═══
// Aplica el buff de vida/mana a los jugadores que tienen pilares
// ═══════════════════════════════════════════════════════════════
setInterval(() => {
    for (let socketId in players) {
        const j = players[socketId];
        if (!j || !j.isAlive) continue;
        recalcularMaxHp(socketId);
    }
}, 5000);

// ═══════════════════════════════════════════════════════════════
// ═══ IA DEL DEMONLORD (sin cambios) ═══
// ═══════════════════════════════════════════════════════════════
setInterval(() => {
    if (!(demonlord.hp > 0)) morirDemonlord();
    if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; demonlord.hipnotizadoHasta = 0; demonlord.hipnotizadoOwnerId = null; return; }
    if (demonlord.aturdido) { io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false }); return; }
    if (estaCongelado('demonlord')) { io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false, congelado: true }); return; }
    if (demonlord.hipnotizadoHasta && demonlord.hipnotizadoHasta <= Date.now()) {
        demonlord.hipnotizadoHasta = 0;
        demonlord.hipnotizadoOwnerId = null;
        io.emit('ilusionistaTexto', { x: demonlord.x, y: demonlord.y - 62, texto: '¡SE LIBERÓ DE LA ILUSIÓN!', color: '#ff99ff', mapa: 'principal' });
    }
    if (demonlord._estaRiendoServer && Date.now() >= demonlord._risaHasta) demonlord._estaRiendoServer = false;
    // Post-risa: celebration — se queda golpeando con el ataque basico, sin moverse
    if (!demonlord._estaRiendoServer && demonlord._ataquesPostRisa && Date.now() < demonlord._ataquesPostRisa) {
        const ahoraR = Date.now();
        if (ahoraR >= (demonlord._proxAtkRisa || 0)) {
            demonlord._proxAtkRisa = ahoraR + 850 + Math.random() * 450;
            const dirsRisa = ['Derecha', 'Abajo', 'Izquierda', 'Arriba'];
            io.emit('demonlordAtkVisual', { dir: dirsRisa[Math.floor(Math.random() * 4)], tipoAtaque: 1 });
        }
        io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
        if (demonlord.attackCooldown > 0) demonlord.attackCooldown -= 100;
        if (demonlord.hechizoCooldown > 0) demonlord.hechizoCooldown -= 100;
        return;
    }
    if (demonlord.casteandoHechizo || demonlord._estaRiendoServer || demonlord._atacandoServer || demonlord._hellActivo) {
        io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
        if (demonlord.attackCooldown > 0) demonlord.attackCooldown -= 100;
        if (demonlord.hechizoCooldown > 0) demonlord.hechizoCooldown -= 100;
    // NUEVO: si el Demonlord está muerto, no ejecutar AI
    if (!demonlord.isAlive || !(demonlord.hp > 0)) return;
        return;
    }
    const hipnotizadoDL = demonlordHipnotizado();

    // Si el jugador que mató yace muerto a sus pies: no atacar ni perseguir,
    // quedarse calmado en idle (no inquieto) hasta que reviva.
    if (!hipnotizadoDL) {
        let cadaverCerca = false, jugadorVivoCerca = false;
        for (const id in players) {
            const p = players[id];
            if (!p || (jugadoresEnMapa[id] || 'principal') !== 'principal' || estaEnZonaSegura(p.x, p.y)) continue;
            const d = getDistance(demonlord.x, demonlord.y, p.x, p.y);
            if (p.isAlive && p.hp > 0) { if (d < CONFIG.DEMONLORD.VISION_RANGE) jugadorVivoCerca = true; }
            else if (d < 150) cadaverCerca = true;
        }
        // No quedarse idle sobre el cadáver si lo acaban de atacar (boss mundial:
        // sigue peleanado con quien lo agrede) y nunca más de 8s de duelo.
        const recienAtacado = (Date.now() - (demonlord.ultimoAtacante || 0)) < 9000;
        if (cadaverCerca && !jugadorVivoCerca && !recienAtacado) {
            if (!demonlord._cadaverIdleHasta || demonlord._cadaverIdleHasta < Date.now()) demonlord._cadaverIdleHasta = Date.now() + 8000;
            if (Date.now() < demonlord._cadaverIdleHasta) {
                demonlord._corriendoHasta = 0;
                demonlord.casteandoHechizo = false;
                if (demonlord.attackCooldown > 0) demonlord.attackCooldown -= 100;
                io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false, corriendo: false });
                return;
            }
        }
    }

    // HECHIZO DE FUEGO
    if (!demonlord.hechizoCooldown) demonlord.hechizoCooldown = 0;
    if (!demonlord.casteandoHechizo) demonlord.casteandoHechizo = false;

    if (!demonlord.casteandoHechizo && demonlord.hechizoCooldown <= 0) {
        // ═══ FIX: primero contar acorraladores (esqueletos + jugadores en 250px) ═══
        let acorraladores = [];
        for (let e of esqueletos) {
            if (e.isAlive && e.hp > 0 && (e.mapa || 'principal') === 'principal' && (!hipnotizadoDL || !e.isAlly) && !estaEnZonaSegura(e.x, e.y) && getDistance(demonlord.x, demonlord.y, e.x, e.y) < 250) {
                acorraladores.push({ obj: e, dist: getDistance(demonlord.x, demonlord.y, e.x, e.y), tipo: 'esqueleto' });
            }
        }
        // El Demonlord hipnotizado no considera a los jugadores como amenaza.
        if (!hipnotizadoDL) {
            for (let id in players) {
                const p = players[id];
                if (p && p.isAlive && p.hp > 0 && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal' && getDistance(demonlord.x, demonlord.y, p.x, p.y) < 250) {
                    acorraladores.push({ obj: p, dist: getDistance(demonlord.x, demonlord.y, p.x, p.y), tipo: 'jugador' });
                }
            }
        }

        // ═══ FIX: si lo acorralan 3+, apuntar a uno de los acorraladores (ignora al lejano) ═══
        let objetivoHechizo = null;
        let menorDistHechizo = 400;
        let objetivoEsAcorralador = false;

        if (acorraladores.length >= 3) {
            // Se desquita: apunta al acorralador mas cercano (esqueleto o jugador)
            acorraladores.sort((a, b) => a.dist - b.dist);
            objetivoHechizo = acorraladores[0].obj;
            objetivoEsAcorralador = true;
            console.log(`[Demonlord] Acorralado por ${acorraladores.length} enemigos. Apuntando a ${acorraladores[0].tipo} cercano.`);
        } else if (hipnotizadoDL) {
            // Hipnotizado: apunta el hechizo al esqueleto/invocador enemigo mas cercano.
            for (let e of esqueletos) {
                if (!e.isAlive || e.isAlly || (e.mapa || 'principal') !== 'principal' || estaEnZonaSegura(e.x, e.y)) continue;
                const d = getDistance(demonlord.x, demonlord.y, e.x, e.y);
                if (d < menorDistHechizo) { menorDistHechizo = d; objetivoHechizo = e; }
            }
            for (const inv of invocadores) {
                if (!inv.isAlive || (inv.mapa || 'principal') !== 'principal' || estaEnZonaSegura(inv.x, inv.y)) continue;
                const d = getDistance(demonlord.x, demonlord.y, inv.x, inv.y);
                if (d < menorDistHechizo) { menorDistHechizo = d; objetivoHechizo = inv; }
            }
        } else {
            // Comportamiento normal: buscar jugador mas cercano en 400px
            for (let id in players) {
                const p = players[id];
                if (p && p.isAlive && p.hp > 0 && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') {
                    const d = getDistance(demonlord.x, demonlord.y, p.x, p.y);
                    if (d < menorDistHechizo) { menorDistHechizo = d; objetivoHechizo = p; }
                }
            }
        }
        if (objetivoHechizo) {
            // ═══ NUEVO: HELL IN THE EARTH escala con el HP del Demonlord ═══
            // ═══ FIX: contar enemigos que acorralan al Demonlord (esqueletos + jugadores) ═══
            let cantidadCerca = 0;
            for (let e of esqueletos) {
                if (e.isAlive && e.hp > 0 && (e.mapa || 'principal') === 'principal' && (!hipnotizadoDL || !e.isAlly) && getDistance(demonlord.x, demonlord.y, e.x, e.y) < 250) cantidadCerca++;
            }
            if (!hipnotizadoDL) {
                for (let idJ in players) {
                    const pJ = players[idJ];
                    if (pJ && pJ.isAlive && pJ.hp > 0 && (jugadoresEnMapa[idJ] || 'principal') === 'principal' && getDistance(demonlord.x, demonlord.y, pJ.x, pJ.y) < 250) cantidadCerca++;
                }
            } else {
                for (const inv of invocadores) {
                    if (inv.isAlive && getDistance(demonlord.x, demonlord.y, inv.x, inv.y) < 250) cantidadCerca++;
                }
            }

            // ═══ FIX: escalar probabilidad y cooldown segun cantidad de acorraladores ═══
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
            // Hipnotizado: usa Hell in the Earth para arrasar a los enemigos que lo rodean (ayuda al Ilusionista).
            if (hipnotizadoDL && cantidadCerca >= 1) probHell = Math.max(probHell, cantidadCerca >= 2 ? 1.0 : 0.5);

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
                esHell: esHellInTheEarth,
                hipnotizado: hipnotizadoDL
            });

            console.log(`[Demonlord] Casteando ${esHellInTheEarth ? 'HELL IN THE EARTH' : 'hechizo'} | HP=${Math.floor(hpPct*100)}% | probHell=${probHell}`);

            setTimeout(() => {
                if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; return; }

                const radio = 80;
                const danoHechizo = Math.floor(CONFIG.DEMONLORD.SPELL_DAMAGE * multZonaDificultad(demonlord.x, demonlord.y, 'principal'));
                // El Demonlord hipnotizado no daña a los jugadores ni a sí mismo: solo a los enemigos del Ilusionista (y les acredita las muertes).
                const atacanteDL = hipnotizadoDL ? atacanteDemonlordHipnotizado() : 'demonlord';

                if (esHellInTheEarth) {
                    console.log(`[Demonlord] HELL IN THE EARTH! 10 flamas`);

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
    io.emit('demonlordHellInTheEarthMarcas', { flamas: flamas, radio: radio, hipnotizado: hipnotizadoDL });

                    setTimeout(() => { if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; return; } const radioDano = 80;
                            const golpeadosEsteHell = new Set();
                            
                            flamas.forEach((flama) => {
                                // ─── JUGADORES ───
                                if (!hipnotizadoDL) for (let id in players) {
                                    const p = players[id];
                                    if (p && p.isAlive && p.hp > 0 && mapaDeJugador(id) === 'principal' && !golpeadosEsteHell.has(id)) {
                                        const d = getDistance(flama.x, flama.y, p.x, p.y);
                                        if (d <= radioDano) {
                                            golpeadosEsteHell.add(id);
                                            let danoFinal = recibirDanoPlayer(id, 'demonlord', calcularDanoFinal(id, danoHechizo, 'magico', 'fuego', 'demonlord'));
                                            let esCriticoHell = false;
                                            if (danoFinal > 0 && Math.random() < 0.02) { danoFinal = Math.floor(danoFinal * 3); esCriticoHell = true; }
                                            if (danoFinal <= 0) continue;
                                            p.hp = Math.max(0, p.hp - danoFinal);
                                            emitirStatsJugador(id);
                                            if (esCriticoHell) io.to(id).emit('criticoDemonlord', { x: flama.x, y: flama.y, damage: danoFinal });
// [SPAM-ELIMINADO]                                             io.to(id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Hell in the Earth: -${danoFinal} HP` });
                                            if (p.hp <= 0) {
                                                p.isAlive = false; if (p.muerteTimestamp === undefined || p.muerteTimestamp === null) p.muerteTimestamp = Date.now();
                                                emitirPlayerDeath(p.id, p, { asesinoDemonlord: true, esCritico: esCriticoHell });
                                                reirDemonlord();
                                                setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME);
                                            }
                                        }
                                    }
                                }
                                
                                // ─── ESQUELETOS ENEMIGOS ───
                                esqueletos.forEach(e => {
                                    if (!e.isAlive || e.isAlly) return;
                                    if (golpeadosEsteHell.has(e.id)) return;
                                    const d = getDistance(flama.x, flama.y, e.x, e.y);
                                    if (d <= 200) console.log('[HELL DEBUG] Esqueleto ' + e.id + ' a ' + Math.floor(d) + 'px de flama (radio=' + radioDano + ')');
                                    if (d <= radioDano) {
                                        golpeadosEsteHell.add(e.id);
                                        let danoEsq = danoHechizo;
                                        let esCritEsq = false;
                                        if (Math.random() < 0.01) { danoEsq = Math.floor(danoEsq * 3); esCritEsq = true; }
                                        daniarEsqueleto(e, atacanteDL, danoEsq, 'fuego', null, esCritEsq ? 2 : false);
                                    }
                                });
                                
                                // ─── INVOCADORES ───
                                invocadores.forEach(inv => {
                                    if (!inv.isAlive) return;
                                    if (golpeadosEsteHell.has(inv.id)) return;
                                    const d = getDistance(flama.x, flama.y, inv.x, inv.y);
                                    if (d <= radioDano) {
                                        golpeadosEsteHell.add(inv.id);
                                        let danoInv = danoHechizo;
                                        let esCritInv = false;
                                        if (Math.random() < 0.01) { danoInv = Math.floor(danoInv * 3); esCritInv = true; }
                                        daniarInvocador(inv.id, danoInv, atacanteDL, null, esCritInv ? 2 : false);
                                    }
                                });
                                
                                // ─── DRAGONES ───
                                if (!hipnotizadoDL) for (const dg of dragonNPC.dragones.values()) {
                                    if (!dg || !dg.isAlive || dg.mapa !== 'principal') continue;
                                    const keyDg = 'dragon_' + dg.id;
                                    if (golpeadosEsteHell.has(keyDg)) continue;
                                    if (getDistance(flama.x, flama.y, dg.x, dg.y) <= radioDano) {
                                        golpeadosEsteHell.add(keyDg);
                                        dragonNPC.daniarDragon(dg.id, danoHechizo, 'magico', 'fuego', null);
                                    }
                                }

                                // ─── MASCOTAS Y ESDIRVOS DE PLAYERS ───
                                if (!hipnotizadoDL) {
                                    // Lobos del Cazador
                                    for (const l of lobosAliados.values()) {
                                        if (!l || !l.isAlive || (l.mapa || 'principal') !== 'principal') continue;
                                        const keyL = 'lobo_' + l.id;
                                        if (golpeadosEsteHell.has(keyL)) continue;
                                        if (getDistance(flama.x, flama.y, l.x, l.y) <= radioDano) {
                                            golpeadosEsteHell.add(keyL);
                                            let danoL = danoHechizo, esCritL = false;
                                            if (Math.random() < 0.01) { danoL = Math.floor(danoL * 3); esCritL = true; }
                                            daniarLobo(l.id, danoL, 'magico', 'fuego', null, esCritL);
                                        }
                                    }
                                    // Elementales invocados (mascotas del mago)
                                    for (const elI of elementalesInvocados.values()) {
                                        if (!elI || !elI.isAlive || (elI.mapa || 'principal') !== 'principal') continue;
                                        const keyE = 'elinv_' + elI.id;
                                        if (golpeadosEsteHell.has(keyE)) continue;
                                        if (getDistance(flama.x, flama.y, elI.x, elI.y) <= radioDano) {
                                            golpeadosEsteHell.add(keyE);
                                            daniarElementalInvocado(elI.id, danoHechizo, 'magico', 'fuego', null);
                                        }
                                    }
                                    // Esqueletos aliados de players (esbirros)
                                    esqueletos.forEach(e => {
                                        if (!e.isAlive || !e.isAlly || (e.mapa || 'principal') !== 'principal') return;
                                        const keyA = 'ally_' + e.id;
                                        if (golpeadosEsteHell.has(keyA)) return;
                                        if (getDistance(flama.x, flama.y, e.x, e.y) > radioDano) return;
                                        golpeadosEsteHell.add(keyA);
                                        let danoAl = danoHechizo, esCritAl = false;
                                        if (Math.random() < 0.01) { danoAl = Math.floor(danoAl * 3); esCritAl = true; }
                                        const hpAntesAl = e.hp;
                                        e.hp = Math.max(0, e.hp - danoAl);
                                        io.emit('enemyDamaged', { id: e.id, x: e.x, y: e.y, dmg: danoAl, hp: e.hp, maxHp: e.maxHp || CONFIG.SKELETON.MAX_HP, tipo: 'fuego', esCritico: !!esCritAl, esSuperCritico: esCritAl });
                                        if (e.hp <= 0) {
                                            e.isAlive = false;
                                            if (e.muerteTimestamp === undefined || e.muerteTimestamp === null) e.muerteTimestamp = Date.now();
                                            io.emit('esqueletoDeath', { id: e.id, x: e.x, y: e.y, exp: 0, attackers: [], dir: e.dir || 'Abajo' });
                                        }
                                    });
                                }

                                // ─── DEMONLORD ───
                                if (!hipnotizadoDL && demonlord.isAlive && demonlord.hp > 0 && !golpeadosEsteHell.has('demonlord')) {
                                    const d = getDistance(flama.x, flama.y, demonlord.x, demonlord.y);
                                    if (d <= radioDano + 20) {
                                        golpeadosEsteHell.add('demonlord');
                                        let danoDl = danoHechizo;
                                        let esCritDl = false;
                                        if (Math.random() < 0.01) { danoDl = Math.floor(danoDl * 3); esCritDl = true; }
                                        if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoDl);
                                        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoDl, hp: demonlord.hp, maxHp: demonlord.maxHp, tipo: 'fuego', esCritico: esCritDl, esSuperCritico: esCritDl });
                                        morirDemonlord();
                                    }
                                }
                            });
                        io.emit('demonlordHellInTheEarthExplosion', { flamas: flamas, radio: radio, dano: danoHechizo, hipnotizado: hipnotizadoDL });
                        // NO liberar casteandoHechizo aca: se libera en el setTimeout de 3500ms
                    }, 1000);
                    return;
                }

                const targetX = demonlord.hechizoX;
                const targetY = demonlord.hechizoY;

                if (!hipnotizadoDL) for (let id in players) {
                    const p = players[id];
                    if (p && p.isAlive && p.hp > 0 && mapaDeJugador(id) === 'principal') {
                        const d = getDistance(targetX, targetY, p.x, p.y);
                        if (d <= 80) {
                            let danoFinal = calcularDanoFinal(id, danoHechizo, 'magico', 'fuego', 'demonlord');
                            let esCritico = false;
                            if (Math.random() < 0.02) { danoFinal = Math.floor(danoFinal * 3); esCritico = true; }
                            p.hp = Math.max(0, p.hp - danoFinal);
                            emitirStatsJugador(id);
                            if (esCritico) {
// [SPAM-ELIMINADO]                                 io.to(id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `!CRÍTICO! ${danoFinal} dano (x3)` });
                                io.to(id).emit('criticoDemonlord', { x: targetX, y: targetY, damage: danoFinal });
                            } else {
// [SPAM-ELIMINADO]                                 io.to(id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Hechizo del Demonlord: ${danoFinal} dano` });
                            }
                            if (p.hp <= 0) {
                                p.isAlive = false; if (p.muerteTimestamp === undefined || p.muerteTimestamp === null) p.muerteTimestamp = Date.now();
                                emitirPlayerDeath(p.id, p, { asesinoDemonlord: true, esCritico: esCritico });
                                reirDemonlord();
                                setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME);
                            }
                        }
                    }
                }

                                esqueletos.forEach(e => {
                    if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
                    const d = getDistance(targetX, targetY, e.x, e.y);
                    if (d <= 80) { daniarEsqueleto(e, atacanteDL, danoHechizo, 'fuego'); }
                });
                invocadores.forEach(inv => {
                    if (!inv.isAlive) return;
                    const d = getDistance(targetX, targetY, inv.x, inv.y);
                    if (d <= 80) { daniarInvocador(inv.id, danoHechizo, atacanteDL); }
                });
                if (!hipnotizadoDL && demonlord.isAlive && demonlord.hp > 0) {
                    const d = getDistance(targetX, targetY, demonlord.x, demonlord.y);
                    if (d <= 130) {
                        if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoHechizo);
                        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoHechizo, hp: demonlord.hp, maxHp: demonlord.maxHp, tipo: 'fuego' });
                        morirDemonlord();
                    }
                }
                
                io.emit('demonlordHechizoExplosion', { x: targetX, y: targetY, radio: radio, dano: danoHechizo, hipnotizado: hipnotizadoDL });
                demonlord.casteandoHechizo = false;
            }, 1000);

            return;
        }
    }

    // RESTAR COOLDOWN DEL HECHIZO
    if (demonlord.hechizoCooldown > 0) demonlord.hechizoCooldown -= 100;
    // NUEVO: si el Demonlord está muerto, no ejecutar AI
    if (!demonlord.isAlive || !(demonlord.hp > 0)) return;

    // ... (resto de la IA del Demonlord: moverse, atacar) ...
    let closest = null, closestDist = Infinity;
    // ═══ ILUSIONISTA: estados mentales en el Demonlord ═══
    if (demonlord.suenoHasta && demonlord.suenoHasta > Date.now()) { io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false }); return; }
    if (hipnotizadoDL) {
        // ═══ ILUSIONISTA: Demonlord hipnotizado — usa todos sus ataques para ayudar al Ilusionista y lo protege ═══
        const ownerHip = players[demonlord.hipnotizadoOwnerId];
        const ownerVivo = !!(ownerHip && ownerHip.isAlive && (jugadoresEnMapa[ownerHip.id] || 'principal') === 'principal');
        let enemigoCercaOwner = null, distOwnerEnemigo = Infinity;
        let enemigoCercaDL = null, distEnemigoDL = Infinity;
        for (const e of esqueletos) {
            if (!e.isAlive || e.isAlly || (e.mapa || 'principal') !== 'principal' || estaEnZonaSegura(e.x, e.y)) continue;
            const dDL = getDistance(demonlord.x, demonlord.y, e.x, e.y);
            if (dDL < distEnemigoDL) { distEnemigoDL = dDL; enemigoCercaDL = e; }
            if (ownerVivo) {
                const dOw = getDistance(ownerHip.x, ownerHip.y, e.x, e.y);
                if (dOw < 320 && dOw < distOwnerEnemigo) { distOwnerEnemigo = dOw; enemigoCercaOwner = e; }
            }
        }
        for (const inv of invocadores) {
            if (!inv.isAlive || (inv.mapa || 'principal') !== 'principal' || estaEnZonaSegura(inv.x, inv.y)) continue;
            const dDL = getDistance(demonlord.x, demonlord.y, inv.x, inv.y);
            if (dDL < distEnemigoDL) { distEnemigoDL = dDL; enemigoCercaDL = inv; }
            if (ownerVivo) {
                const dOw = getDistance(ownerHip.x, ownerHip.y, inv.x, inv.y);
                if (dOw < 320 && dOw < distOwnerEnemigo) { distOwnerEnemigo = dOw; enemigoCercaOwner = inv; }
            }
        }
        // Prioridad: lo que amenace al Ilusionista; si no, el enemigo mas cercano al Demonlord.
        closest = enemigoCercaOwner || (distEnemigoDL < 1400 ? enemigoCercaDL : null);
        if (!closest) {
            // Sin enemigos: escolta y protege al Ilusionista.
            if (ownerVivo) {
                const dxO = ownerHip.x - demonlord.x, dyO = ownerHip.y - demonlord.y, dO = Math.hypot(dxO, dyO) || 1;
                if (dO > 95) {
                    const velEsc = dO > 320 ? CONFIG.DEMONLORD.SPEED_RUN : CONFIG.DEMONLORD.SPEED;
                    const nxO = Math.min(Math.max(demonlord.x + (dxO / dO) * velEsc, 50), 2950);
                    const nyO = Math.min(Math.max(demonlord.y + (dyO / dO) * velEsc, 50), 2950);
                    let movio = false;
                    if (!estaEnZonaSegura(nxO, nyO) && !colisionaConObjeto(nxO, nyO, 50) && !colisionaConMuro(nxO, nyO, 50)) { demonlord.x = nxO; demonlord.y = nyO; movio = true; }
                    if (Math.abs(dxO) > Math.abs(dyO)) demonlord.dir = dxO > 0 ? 'Derecha' : 'Izquierda'; else demonlord.dir = dyO > 0 ? 'Abajo' : 'Arriba';
                    io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: movio, corriendo: dO > 320 });
                } else {
                    io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
                }
            } else {
                io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
            }
            if (demonlord.attackCooldown > 0) demonlord.attackCooldown -= 100;
            return;
        }
        closestDist = getDistance(demonlord.x, demonlord.y, closest.x, closest.y);
    } else {
    // Agresor reciente: si lo golpearon, el Demonlord cambia de objetivo al atacante
    // (closestDist = -1 hace que ningún escaneo de proximidad lo pise)
    if (demonlord.ultimoAtacante && demonlord.ultimoAtacanteId && Date.now() - demonlord.ultimoAtacante < 9000) {
        const aid = demonlord.ultimoAtacanteId;
        const atacante = players[aid] || elementalesInvocados.get(aid) || lobosAliados.get(aid) || dragonNPC.encontrarDragon(aid) || ilusionistaClones.get(aid) || guardiasNPC.guardias.find(g => g.id === aid && g.estado !== 'DEAD') || esqueletos.find(s => s.id === aid && !s.isAlly) || invocadores.find(i => i.id === aid);
        if (atacante && atacante.isAlive !== false && !estaEnZonaSegura(atacante.x, atacante.y)) { closest = atacante; closestDist = -1; }
    }
    for (const cl of ilusionistaClones.values()) {
        if (!cl.isAlive || cl.mapa !== 'principal' || estaEnZonaSegura(cl.x, cl.y)) continue;
        const d = getDistance(demonlord.x, demonlord.y, cl.x, cl.y);
        if (d < CONFIG.DEMONLORD.VISION_RANGE * 1.25 && d < closestDist) { closestDist = d; closest = cl; }
    }
    if (!closest) { for (let id in players) { let p = players[id]; if (p && p.isAlive && p.hp > 0 && !jugadorEnSigilo(p) && !dragonNPC.jugadorVolandoEnMontura(id) && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') { let d = getDistance(demonlord.x, demonlord.y, p.x, p.y); let rangoVisDL = CONFIG.DEMONLORD.VISION_RANGE * pasoMudoFactor(id); if (d < closestDist && d < rangoVisDL && !bloqueadoPorMuroSonoro(demonlord.x, demonlord.y, p.x, p.y, 'principal')) { closestDist = d; closest = p; } } } }
    for (const el of elementalesInvocados.values()) {
        if (!el.isAlive || el.mapa !== 'principal' || estaEnZonaSegura(el.x, el.y)) continue;
        const d = getDistance(demonlord.x, demonlord.y, el.x, el.y);
        if (d < closestDist) { closestDist = d; closest = el; }
    }
    // Lobos del Cazador (mascotas) como objetivo del Demonlord
    for (const lb of lobosAliados.values()) {
        if (!lb.isAlive || lb.mapa !== 'principal' || estaEnZonaSegura(lb.x, lb.y)) continue;
        const d = getDistance(demonlord.x, demonlord.y, lb.x, lb.y);
        if (d < closestDist) { closestDist = d; closest = lb; }
    }
    // Dragones Bebé como objetivo del Demonlord
    for (const dr of dragonNPC.dragones.values()) {
        if (!dr.isAlive || dr.enParabola || dr.mapa !== 'principal' || estaEnZonaSegura(dr.x, dr.y)) continue;
        const d = getDistance(demonlord.x, demonlord.y, dr.x, dr.y);
        if (d < closestDist) { closestDist = d; closest = dr; }
    }
    // NUEVO: Guardias de la ciudad como objetivo del Demonlord
    for (const g of guardiasNPC.guardias) {
        if (g.estado === 'DEAD' || g.hp <= 0 || (g.mapa || 'principal') !== 'principal' || estaEnZonaSegura(g.x, g.y)) continue;
        const d = getDistance(demonlord.x, demonlord.y, g.x, g.y);
        if (d < closestDist && d < CONFIG.DEMONLORD.VISION_RANGE) { closestDist = d; closest = g; }
    }
    if (!closest) { for (let e of esqueletos) { if (e.isAlive && e.hp > 0 && e.mapa === 'principal') { let d = getDistance(demonlord.x, demonlord.y, e.x, e.y); if (d < closestDist && d < CONFIG.DEMONLORD.VISION_RANGE) { closestDist = d; closest = e; } } } }
    if (!closest) {
        demonlord._corriendoHasta = 0;
        io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false, corriendo: false });
        if (demonlord.attackCooldown > 0) demonlord.attackCooldown -= 100;
        return;
    }
    }
    const dx = closest.x - demonlord.x, dy = closest.y - demonlord.y, dist = Math.hypot(dx, dy);
    if (Math.abs(dx) > Math.abs(dy)) demonlord.dir = dx > 0 ? 'Derecha' : 'Izquierda'; else demonlord.dir = dy > 0 ? 'Abajo' : 'Arriba';

    // FIX: no mover al Demonlord mientras esta ocupado (casteando, riendo, atacando)
    const demonlordOcupado = demonlord.casteandoHechizo || demonlord._estaRiendoServer || demonlord._atacandoServer || demonlord._hellActivo;
    if (demonlordOcupado) {
        io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
        if (demonlord.attackCooldown > 0) demonlord.attackCooldown -= 100;
        return;
    }


    if (dist < (hipnotizadoDL ? 1500 : CONFIG.DEMONLORD.VISION_RANGE)) {
        const ahoraDL = Date.now();
        // Si quien lo molesta está a distancia de aliento, se planta y le escupe fuego
        // en vez de perseguirlo eternamente (pelea con lo que lo agrede).
        const esAgresorReciente = !!(demonlord.ultimoAtacanteId && closest && closest.id === demonlord.ultimoAtacanteId && Date.now() - (demonlord.ultimoAtacante || 0) < 9000);
        // Rango de aliento del boss (sprite grande): se planta a 170-430px como máximo ~1.4s
        // por aproximación (la ventana NO se renueva sola); fuera de eso avanza.
        // Mientras está plantado los flamas de 150-400px sí salen.
        const enRangoCono = dist > 170 && dist <= 430;
        if (esAgresorReciente && enRangoCono) {
            if (!demonlord._esperaConoHasta) demonlord._esperaConoHasta = Date.now() + 1400;
        const triggerAleatorio = (demonlord._coneTriggerCounter || 0) % 12 === 0 && Math.random() < 0.15;
        demonlord._coneTriggerCounter = (demonlord._coneTriggerCounter || 0) + 1;
        if (!demonlord._conoPendiente && !demonlord.casteandoHechizo && !demonlord._atacandoServer && Date.now() >= (demonlord.conoCooldown || 0) && triggerAleatorio) {
            demonlord._conoPendiente = { x: closest.x, y: closest.y, dirX: closest.x - demonlord.x, dirY: closest.y - demonlord.y };
        }
        } else {
            demonlord._esperaConoHasta = 0;
        }
        const esperandoCono = esAgresorReciente && enRangoCono && Date.now() < (demonlord._esperaConoHasta || 0);
        // ═══ TELETRANSPORTE LIBRE: dentro de su rango de visión (450px) el Demonlord
        // puede teleportarse cuando quiera, cooldown de 15s. Aparece sobre el objetivo
        // con la anim special_intro (reversa + normal), inmune y quemando al que lo toque.
        if (dist <= CONFIG.DEMONLORD.VISION_RANGE && dist > 140 && Date.now() >= (demonlord.teleportCooldown || 0) && !demonlord.casteandoHechizo && !demonlord._atacandoServer && !demonlord._estaRriendoServer && !demonlord._hellActivo && !demonlord._introActivo && Math.random() < 0.04) {
            let tx = closest.x, ty = closest.y, puntoOk = false;
            for (let i = 0; i < 6 && !puntoOk; i++) {
                const ang = Math.random() * Math.PI * 2, r = 40 + Math.random() * 55;
                const cx = Math.min(Math.max(closest.x + Math.cos(ang) * r, 50), 2950);
                const cy = Math.min(Math.max(closest.y + Math.sin(ang) * r, 50), 2950);
                if (!estaEnZonaSegura(cx, cy) && !colisionaConObjeto(cx, cy, 50) && !colisionaConMuro(cx, cy, 50)) { tx = cx; ty = cy; puntoOk = true; }
            }
            if (puntoOk) {
                demonlord.teleportCooldown = Date.now() + 15000;
                demonlord.casteandoHechizo = true;
                demonlord._corriendoHasta = 0;
                demonlord._introActivo = true;
                demonlord._introInmuneHasta = Date.now() + 2200; // 1s delay + intro normal (~1000ms) + margen
                iniciarQuemaduraIntroDemonlord();
                io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false, corriendo: false });
                io.emit('demonlordTeleportMark', { x: tx, y: ty, dir: demonlord.dir });
                const oxTP = demonlord.x, oyTP = demonlord.y;
                setTimeout(() => {
                    if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; demonlord._introActivo = false; return; }
                    demonlord.x = tx; demonlord.y = ty;
                    if (Math.abs(closest.x - tx) > Math.abs(closest.y - ty)) demonlord.dir = closest.x > tx ? 'Derecha' : 'Izquierda'; else demonlord.dir = closest.y > ty ? 'Abajo' : 'Arriba';
                    demonlord._atacandoServer = true;
                    // La intro normal (~800ms) sigue sin ser interrumpible: casteandoHechizo
                    // se mantiene hasta que termina y la inmunidad cubre toda la animación.
                    demonlord._introInmuneHasta = Date.now() + 1000;
                    io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false });
                    io.emit('demonlordTeleport', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, ox: oxTP, oy: oyTP });
                    setTimeout(() => { demonlord._atacandoServer = false; demonlord.casteandoHechizo = false; demonlord._introActivo = false; }, 850);
                }, 1000); // 1 segundo de delay bajo el infierno antes de aparecer
                if (demonlord.attackCooldown > 0) demonlord.attackCooldown -= 100;
                if (demonlord.hechizoCooldown > 0) demonlord.hechizoCooldown -= 100;
                return;
            }
        }
        // Hitbox direccional del golpe melee: el Demonlord solo suelta el ataque
        // cuando está quieto y el hitbox realmente toca al objetivo. Si está en
        // rango pero el hitbox no conecta, sigue caminando hasta alinearse.
        const bodyObjetivoDL = { x: closest.x - 20, y: closest.y - 20, w: 40, h: 40 };
        let hitboxFrenteDL;
        switch(demonlord.dir) { case 'Derecha': hitboxFrenteDL = { x: demonlord.x + 25, y: demonlord.y - 15, w: 45, h: 30 }; break; case 'Izquierda': hitboxFrenteDL = { x: demonlord.x - 70, y: demonlord.y - 15, w: 45, h: 30 }; break; case 'Arriba': hitboxFrenteDL = { x: demonlord.x - 25, y: demonlord.y - 60, w: 50, h: 30 }; break; default: hitboxFrenteDL = { x: demonlord.x - 25, y: demonlord.y + 10, w: 50, h: 30 }; }
        const golpeConectaAhora = rectanguloColisiona(hitboxFrenteDL, bodyObjetivoDL);
        const necesitaAcercar = dist > 115 || !golpeConectaAhora;
        if (necesitaAcercar && !esperandoCono) {
            if (ahoraDL >= (demonlord._corriendoHasta || 0) && ahoraDL >= (demonlord._runCooldown || 0) && (dist > 150 || Math.random() < 0.08)) {
                demonlord._corriendoHasta = ahoraDL + 3000;
                demonlord._runCooldown = ahoraDL + 8000;
            }
            const corriendoDL = ahoraDL < (demonlord._corriendoHasta || 0);
            const velDL = corriendoDL ? CONFIG.DEMONLORD.SPEED_RUN : CONFIG.DEMONLORD.SPEED;
            const moveX = (dx/dist)*velDL, moveY = (dy/dist)*velDL;
            const newX = Math.min(Math.max(demonlord.x+moveX,50),2950), newY = Math.min(Math.max(demonlord.y+moveY,50),2950);
            if (!estaEnZonaSegura(newX, newY) && !colisionaConObjeto(newX,newY,50) && !colisionaConMuro(newX,newY,50)) { demonlord.x = newX; demonlord.y = newY; }
            io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: true, corriendo: corriendoDL, vel: corriendoDL ? (velDL / CONFIG.DEMONLORD.SPEED) : 1 });
        } else {
            demonlord._corriendoHasta = 0;
            io.emit('demonlordMoved', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, isMoving: false, corriendo: false });
        }
        if (demonlord.attackCooldown <= 0 && golpeConectaAhora && dist < 160) {
            demonlord._atacandoServer = true;
            demonlord.attackCooldown = CONFIG.DEMONLORD.ATTACK_COOLDOWN;
            const hitbox = hitboxFrenteDL;
                        io.emit('demonlordAtkVisual', { dir: demonlord.dir, tipoAtaque: 1 });
            io.emit('demonlordAttack',{targetId:closest.id,damage:0,x:demonlord.x,y:demonlord.y,dir:demonlord.dir,hitbox:hitbox});
            const closestRef = closest, hitboxRef = hitbox;
            setTimeout(() => {
                if (!demonlord.isAlive || !closestRef) { demonlord._atacandoServer = false; return; }
                const esGuardiaDL = closestRef.id && String(closestRef.id).indexOf('guardia_') === 0;
                const objetivoVivoDL = esGuardiaDL ? (closestRef.estado !== 'DEAD' && closestRef.hp > 0) : (closestRef.isAlive && closestRef.hp > 0);
                if (!objetivoVivoDL) { demonlord._atacandoServer = false; return; }
                if (players[closestRef.id] && (players[closestRef.id] !== closestRef || mapaDeJugador(closestRef.id) !== 'principal')) { demonlord._atacandoServer = false; return; }
                let objetivoBody;
                if (players[closestRef.id]) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; } else { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                // El golpe solo conecta si el hitbox direccional toca al objetivo
                // al momento del impacto — el Demonlord se asegura antes de pegar.
                const golpeAlcanza = rectanguloColisiona(hitboxRef, objetivoBody);
                if (golpeAlcanza) {
                    if (demonlord.cegueraHasta && demonlord.cegueraHasta > Date.now()) { io.emit('demonlordAttackMiss', { targetId: closestRef.id }); demonlord._atacandoServer = false; return; }
                    const mzDL = multZonaDificultad(demonlord.x, demonlord.y, 'principal');
                    const danoMeleeDL = Math.floor(CONFIG.DEMONLORD.ATTACK_DAMAGE * mzDL);
                    if (closestRef.esClonIlusionista) {
                        const df = daniarClonIlusionista(closestRef.id, reducirDanioPorMaldicion(demonlord, danoMeleeDL));
                        io.emit('demonlordAttackHit', { targetId: closestRef.id, damage: df, golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
                    } else if (closestRef.esLoboAliado) {
                        // El Demonlord también golpea a los lobos del Cazador
                        const danoFinal = daniarLobo(closestRef.id, reducirDanioPorMaldicion(demonlord, danoMeleeDL), 'fisico', null, 'demonlord');
                        io.emit('demonlordAttackHit', { targetId: closestRef.id, damage: danoFinal, golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
                    } else if (closestRef.esDragon) {
                        if (dragonEnElAire(closestRef.id)) { io.emit('demonlordAttackMiss', { targetId: closestRef.id }); demonlord._atacandoServer = false; return; }
                        const danoFinal = dragonNPC.daniarDragon(closestRef.id, reducirDanioPorMaldicion(demonlord, danoMeleeDL), 'fisico', null, 'demonlord');
                        io.emit('demonlordAttackHit', { targetId: closestRef.id, damage: danoFinal, golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
                    } else if (closestRef.esElementalInvocado) {
                        const damage = daniarObjetivoElemental(closestRef, danoMeleeDL, null, 'demonlord');
                        io.emit('demonlordAttackHit', { targetId: closestRef.id, damage, golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
                    } else if (players[closestRef.id]) {
                        const jugadorObj = players[closestRef.id];
                        const evasionEcoDL = ecoEvasivoBonus(closestRef.id);
                        if ((jugadorObj && jugadorObj.stats && jugadorObj.stats.destreza > 0) || evasionEcoDL > 0) { const esquivaChance = (jugadorObj && jugadorObj.stats && jugadorObj.stats.destreza > 0 ? 5 + (jugadorObj.stats.destreza||0) : 0) + evasionEcoDL; if (Math.random()*100 < esquivaChance) { io.to(closestRef.id).emit('chatMessage', { type:'system', name:'Sistema', msg:'¡Esquivaste el ataque del Demonlord!' }); io.emit('demonlordAttackMiss', { targetId: closestRef.id }); demonlord._atacandoServer = false; return; } }
                        let damage = calcularDanoFinal(closestRef.id, reducirDanioPorMaldicion(demonlord, danoMeleeDL), 'fisico', null, 'demonlord'); damage = Math.max(0, damage);
                        const j = players[closestRef.id];
                        if (j && tieneHachaLegendaria(j)) { j.contraGolpeContador = (j.contraGolpeContador||0)+1; j.contraGolpeDanioAcumulado = (j.contraGolpeDanioAcumulado||0)+damage; if (j.contraGolpeContador >= 10) { j.contraGolpeBonus = Math.floor(j.contraGolpeDanioAcumulado*0.15); j.contraGolpeCargado = true; io.emit('contraGolpeCargado', { playerId: j.id }); j.contraGolpeContador = 0; j.contraGolpeDanioAcumulado = 0; /* [SPAM] io.to(j.id).emit('chatMessage', { type:'system', name:'Sistema', msg:`Contra-golpe listo! +${j.contraGolpeBonus} de dano.` }); */ } }
                        let danoReflejado = false;
                        if (j && j.className === 'CABALLERO') { const inv = inventariosJugadores[closestRef.id]; const escId = j.equipamiento?.escudo; if (escId && inv && inv.items) { const esc = inv.items.find(i => i.id === escId); if (esc && esc.nombre && esc.nombre.includes('Escudo Espejo')) { const prob = esc.nombre.includes('+++') ? 0.30 : (esc.nombre.includes('++') ? 0.20 : 0.15); if (Math.random() < prob) { if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - damage); io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: damage, hp: demonlord.hp, maxHp: demonlord.maxHp }); morirDemonlord(closestRef.id); danoReflejado = true; } } } }
                        if (!danoReflejado) { if (angelBloqueaDano(closestRef.id)) { io.emit('angelAbsorbe', { jugadorId: closestRef.id, x: closestRef.x, y: closestRef.y }); demonlord._atacandoServer = false; return; } closestRef.hp = Math.max(0, closestRef.hp - damage); emitirStatsJugador(closestRef.id); intentarMaldicionDesdeEnemigo(closestRef.id, 'demonlord'); }
                        io.emit('demonlordAttackHit', { targetId: closestRef.id, damage: danoReflejado ? 0 : Math.max(0, Math.floor(damage)), golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
                        if (closestRef.hp <= 0) {
                            closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now();
                            emitirPlayerDeath(closestRef.id, closestRef, { asesinoDemonlord: true, esCritico: false });
                            reirDemonlord();
                            setTimeout(() => revivirJugador(closestRef.id), CONFIG.PLAYER.RESPAWN_TIME);
                        }
                    } else if (esGuardiaDL) {
                        const guardiaObj = guardiasNPC.guardias.find(g => g.id === closestRef.id) || closestRef;
                        const danoFinal = Math.max(1, Math.floor(reducirDanioPorMaldicion(demonlord, danoMeleeDL)));
                        guardiasNPC.danarGuardia(guardiaObj, danoFinal, 'demonlord');
                        io.emit('demonlordAttackHit', { targetId: guardiaObj.id, damage: danoFinal, golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
                    } else if (hipnotizadoDL && esqueletos.find(s => s.id === closestRef.id && s.isAlive && !s.isAlly)) {
                        // Demonlord hipnotizado: sus golpes ayudan al Ilusionista (acredita exp/muertes al hipnotizador).
                        daniarEsqueleto(closestRef, atacanteDemonlordHipnotizado(), reducirDanioPorMaldicion(demonlord, danoMeleeDL), null, 'fisico');
                        io.emit('demonlordAttackHit', { targetId: closestRef.id, damage: danoMeleeDL, golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
                    } else if (hipnotizadoDL && invocadores.find(i => i.id === closestRef.id && i.isAlive)) {
                        daniarInvocador(closestRef.id, reducirDanioPorMaldicion(demonlord, danoMeleeDL), atacanteDemonlordHipnotizado());
                        io.emit('demonlordAttackHit', { targetId: closestRef.id, damage: danoMeleeDL, golpeX: hitboxRef.x + hitboxRef.w/2, golpeY: hitboxRef.y + hitboxRef.h/2 });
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
    // ═══ CONO DE FUEGO DE REPRESALIA: aliento hacia quien le pegó de lejos ═══
    if (demonlord._conoPendiente && !demonlord.casteandoHechizo && !demonlord._estaRiendoServer && !demonlord._atacandoServer && demonlord.isAlive && !hipnotizadoDL) {
        const cone = demonlord._conoPendiente; demonlord._conoPendiente = null;
        demonlord.conoCooldown = Date.now() + 35000; // 35s CD
        demonlord._atacandoServer = true;
        demonlord.casteandoHechizo = true;
        const dxC = cone.dirX, dyC = cone.dirY, lenC = Math.hypot(dxC, dyC) || 1;
        demonlord.dir = Math.abs(dxC) > Math.abs(dyC) ? (dxC > 0 ? 'Derecha' : 'Izquierda') : (dyC > 0 ? 'Abajo' : 'Arriba');
        io.emit('demonlordConoFuego', { x: demonlord.x, y: demonlord.y, dir: demonlord.dir, tx: cone.x, ty: cone.y });
        // DPS: daño en 3 ticks durante el chorro (~900ms total)
        const ox = demonlord.x, oy = demonlord.y;
        const ux = dxC / lenC, uy = dyC / lenC;
        const ALCANCE_CONO = 300, SEMI_ANGULO = 0.5;
        const danoConoBase = Math.floor(CONFIG.DEMONLORD.ATTACK_DAMAGE * multZonaDificultad(ox, oy, 'principal') * 0.35); // 35% por tick
        let tickIndex = 0;
        const conoInterval = setInterval(() => {
            if (!demonlord.isAlive || !demonlord.casteandoHechizo) { clearInterval(conoInterval); return; }
            tickIndex++;
            if (tickIndex > 3) { clearInterval(conoInterval); return; }
            for (let id in players) {
                const p = players[id];
                if (!p || !p.isAlive || p.hp <= 0 || mapaDeJugador(id) !== 'principal') continue;
                const rx = p.x - ox, ry = p.y - oy;
                const d = Math.hypot(rx, ry);
                if (d > ALCANCE_CONO) continue;
                const ang = Math.acos(Math.max(-1, Math.min(1, (rx * ux + ry * uy) / (d || 1))));
                if (ang > SEMI_ANGULO) continue;
                const danoFinal = recibirDanoPlayer(id, 'demonlord', calcularDanoFinal(id, danoConoBase, 'magico', 'fuego', 'demonlord'));
                if (danoFinal <= 0) continue;
                p.hp = Math.max(0, p.hp - danoFinal);
                emitirStatsJugador(id);
                io.emit('demonlordHurt', { x: p.x, y: p.y }); // sonido hurt por tick
                // 50% chance de quemadura por tick (3s)
                if (Math.random() < 0.5) io.emit('quemaduraPlayer', { playerId: id, duracion: 3000, danoPorTick: Math.floor(danoConoBase * 0.1) });
                if (p.hp <= 0) { p.isAlive = false; if (p.muerteTimestamp == null) p.muerteTimestamp = Date.now(); emitirPlayerDeath(p.id, p, { asesinoDemonlord: true, esCritico: false }); reirDemonlord(); setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME); }
            }
        }, 300);
        // El boss queda en casteo hasta que termina el chorro del cono (~950ms)
        setTimeout(() => { demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; clearInterval(conoInterval); }, 950);
    }
    // NUEVO: Casteo a distancia extendido (400-600px) con cooldown mas largo
    if (!demonlord.flamaExtCooldown) demonlord.flamaExtCooldown = 0;
    if (demonlord.flamaExtCooldown > 0) demonlord.flamaExtCooldown -= 100;
    
    if (demonlord.flamaExtCooldown <= 0 && !demonlord.casteandoHechizo && demonlord.isAlive) {
        let objetivoFlamaExt = null;
        let menorDistFlamaExt = 600;
        if (hipnotizadoDL) {
            for (const e of esqueletos) {
                if (!e.isAlive || e.isAlly || (e.mapa || 'principal') !== 'principal') continue;
                const d = getDistance(demonlord.x, demonlord.y, e.x, e.y);
                if (d >= 400 && d < menorDistFlamaExt) { menorDistFlamaExt = d; objetivoFlamaExt = e; }
            }
            for (const inv of invocadores) {
                if (!inv.isAlive || (inv.mapa || 'principal') !== 'principal') continue;
                const d = getDistance(demonlord.x, demonlord.y, inv.x, inv.y);
                if (d >= 400 && d < menorDistFlamaExt) { menorDistFlamaExt = d; objetivoFlamaExt = inv; }
            }
        } else {
            for (let id in players) {
                const p = players[id];
                if (p && p.isAlive && p.hp > 0 && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') {
                    const d = getDistance(demonlord.x, demonlord.y, p.x, p.y);
                    if (d >= 400 && d < menorDistFlamaExt) {
                        menorDistFlamaExt = d;
                        objetivoFlamaExt = p;
                    }
                }
            }
            for (const dr of dragonNPC.dragones.values()) {
                if (!dr.isAlive || dr.enParabola || dr.mapa !== 'principal' || estaEnZonaSegura(dr.x, dr.y)) continue;
                const d = getDistance(demonlord.x, demonlord.y, dr.x, dr.y);
                if (d >= 400 && d < menorDistFlamaExt) { menorDistFlamaExt = d; objetivoFlamaExt = dr; }
            }
        }
        if (objetivoFlamaExt) {
            demonlord.casteandoHechizo = true;
            demonlord.hechizoCooldown = 12000;
            demonlord.hechizoX = objetivoFlamaExt.x;
            demonlord.hechizoY = objetivoFlamaExt.y;
            demonlord.hechizoTargetId = objetivoFlamaExt.id;
            io.emit('demonlordHechizoCasteo', { x: demonlord.x, y: demonlord.y, targetX: objetivoFlamaExt.x, targetY: objetivoFlamaExt.y, targetId: objetivoFlamaExt.id, hipnotizado: hipnotizadoDL });
            console.log('[Demonlord] Casteando hechizo a distancia EXTENDIDA (' + Math.floor(menorDistFlamaExt) + 'px)');
            setTimeout(() => {
                if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; return; }
                const radio = 80;
                const danoHechizo = Math.floor(CONFIG.DEMONLORD.SPELL_DAMAGE * multZonaDificultad(demonlord.x, demonlord.y, 'principal'));
                const atacanteDL = hipnotizadoDL ? atacanteDemonlordHipnotizado() : 'demonlord';
                const targetX = demonlord.hechizoX;
                const targetY = demonlord.hechizoY;
                if (!hipnotizadoDL) for (let id in players) {
                    const p = players[id];
                    if (p && p.isAlive && p.hp > 0 && mapaDeJugador(id) === 'principal') {
                        const d = getDistance(targetX, targetY, p.x, p.y);
                        if (d <= 80) {
                            let danoFinal = recibirDanoPlayer(id, 'demonlord', calcularDanoFinal(id, danoHechizo, 'magico', 'fuego', 'demonlord'));
                            if (danoFinal <= 0) continue;
                            p.hp = Math.max(0, p.hp - danoFinal);
                            emitirStatsJugador(id);
                            if (p.hp <= 0) { p.isAlive = false; if (p.muerteTimestamp == null) p.muerteTimestamp = Date.now(); emitirPlayerDeath(p.id, p, { asesinoDemonlord: true, esCritico: false }); reirDemonlord(); setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME); }
                        }
                    }
                }
                esqueletos.forEach(e => {
                    if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
                    const d = getDistance(targetX, targetY, e.x, e.y);
                    if (d <= 80) { daniarEsqueleto(e, atacanteDL, danoHechizo, 'fuego'); }
                });
                invocadores.forEach(inv => {
                    if (!inv.isAlive) return;
                    const d = getDistance(targetX, targetY, inv.x, inv.y);
                    if (d <= 80) { daniarInvocador(inv.id, danoHechizo, atacanteDL); }
                });
                for (const dr of dragonNPC.dragones.values()) {
                    if (!dr.isAlive || dr.mapa !== 'principal') continue;
                    const d = getDistance(targetX, targetY, dr.x, dr.y);
                    if (d <= 80) dragonNPC.daniarDragon(dr.id, danoHechizo, 'magico', 'fuego', atacanteDL);
                }
                if (!hipnotizadoDL && demonlord.isAlive && demonlord.hp > 0) {
                    const d = getDistance(targetX, targetY, demonlord.x, demonlord.y);
                    if (d <= 130) {
                        if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoHechizo);
                        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoHechizo, hp: demonlord.hp, maxHp: demonlord.maxHp, tipo: 'fuego' });
                        morirDemonlord();
                    }
                }
                
                io.emit('demonlordHechizoExplosion', { x: targetX, y: targetY, radio: radio, dano: danoHechizo, hipnotizado: hipnotizadoDL });
                demonlord.casteandoHechizo = false;
            }, 1000);
            demonlord.flamaExtCooldown = 18000;
        }
    }

    if (demonlord.flamaCooldown <= 0 && !demonlord.casteandoHechizo && demonlord.isAlive) {
        let objetivoFlama = null;
        let menorDistFlama = 400;
        if (hipnotizadoDL) {
            for (const e of esqueletos) {
                if (!e.isAlive || e.isAlly || (e.mapa || 'principal') !== 'principal') continue;
                const d = getDistance(demonlord.x, demonlord.y, e.x, e.y);
                if (d >= 150 && d < menorDistFlama) { menorDistFlama = d; objetivoFlama = e; }
            }
        } else {
            for (let id in players) {
                const p = players[id];
                if (p && p.isAlive && p.hp > 0 && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') {
                    const d = getDistance(demonlord.x, demonlord.y, p.x, p.y);
                    if (d >= 150 && d < menorDistFlama) { menorDistFlama = d; objetivoFlama = p; }
                }
            }
            for (const dr of dragonNPC.dragones.values()) {
                if (!dr.isAlive || dr.enParabola || dr.mapa !== 'principal' || estaEnZonaSegura(dr.x, dr.y)) continue;
                const d = getDistance(demonlord.x, demonlord.y, dr.x, dr.y);
                if (d >= 150 && d < menorDistFlama) { menorDistFlama = d; objetivoFlama = dr; }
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
            io.emit('demonlordHechizoCasteo', { x: demonlord.x, y: demonlord.y, targetX: objetivoFlama.x, targetY: objetivoFlama.y, targetId: objetivoFlama.id, hipnotizado: hipnotizadoDL });
            console.log('[Demonlord] Casteando hechizo a distancia (' + Math.floor(menorDistFlama) + 'px)');
            setTimeout(() => {
                if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; return; }
                const radio = 80;
                const danoHechizo = Math.floor(CONFIG.DEMONLORD.SPELL_DAMAGE * multZonaDificultad(demonlord.x, demonlord.y, 'principal'));
                const atacanteDL = hipnotizadoDL ? atacanteDemonlordHipnotizado() : 'demonlord';
                const targetX = demonlord.hechizoX;
                const targetY = demonlord.hechizoY;
                if (!hipnotizadoDL) for (let id in players) {
                    const p = players[id];
                    if (p && p.isAlive && p.hp > 0 && mapaDeJugador(id) === 'principal') {
                        const d = getDistance(targetX, targetY, p.x, p.y);
                        if (d <= 80) {
                            let danoFinal = recibirDanoPlayer(id, 'demonlord', calcularDanoFinal(id, danoHechizo, 'magico', 'fuego', 'demonlord'));
                            if (danoFinal <= 0) continue;
                            p.hp = Math.max(0, p.hp - danoFinal);
                            emitirStatsJugador(id);
                            if (p.hp <= 0) { p.isAlive = false; if (p.muerteTimestamp == null) p.muerteTimestamp = Date.now(); emitirPlayerDeath(p.id, p, { asesinoDemonlord: true, esCritico: false }); reirDemonlord(); setTimeout(() => revivirJugador(p.id), CONFIG.PLAYER.RESPAWN_TIME); }
                        }
                    }
                }
                esqueletos.forEach(e => {
                    if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
                    const d = getDistance(targetX, targetY, e.x, e.y);
                    if (d <= 80) { daniarEsqueleto(e, atacanteDL, danoHechizo, 'fuego'); }
                });
                invocadores.forEach(inv => {
                    if (!inv.isAlive) return;
                    const d = getDistance(targetX, targetY, inv.x, inv.y);
                    if (d <= 80) { daniarInvocador(inv.id, danoHechizo, atacanteDL); }
                });
                for (const dr of dragonNPC.dragones.values()) {
                    if (!dr.isAlive || dr.mapa !== 'principal') continue;
                    const d = getDistance(targetX, targetY, dr.x, dr.y);
                    if (d <= 80) dragonNPC.daniarDragon(dr.id, danoHechizo, 'magico', 'fuego', atacanteDL);
                }
                if (!hipnotizadoDL && demonlord.isAlive && demonlord.hp > 0) {
                    const d = getDistance(targetX, targetY, demonlord.x, demonlord.y);
                    if (d <= 130) {
                        if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoHechizo);
                        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoHechizo, hp: demonlord.hp, maxHp: demonlord.maxHp, tipo: 'fuego' });
                        morirDemonlord();
                    }
                }
                
                io.emit('demonlordHechizoExplosion', { x: targetX, y: targetY, radio: radio, dano: danoHechizo, hipnotizado: hipnotizadoDL });
                demonlord.casteandoHechizo = false;
            }, 1000);
            demonlord.flamaCooldown = 18000;
        }
    }


        if(demonlord.attackCooldown>0)demonlord.attackCooldown-=100;
}, 100);
// ═══════════════════════════════════════════════════════════════
// ═══ IA DE ESQUELETOS (sin cambios) ═══
// ═══════════════════════════════════════════════════════════════
setInterval(() => {
    esqueletos.forEach(e => {
        if (!e.isAlive) return;
        // AGARRADO POR DRAGON: no puede hacer nada hasta que muera
        if (e.agarradoPorDragon) { emitirMovEsqueleto(e, false); return; }
        // ESPEJISMO SONORO: si está atrapado no puede caminar; queda encerrado en el círculo de espejos.
        if (enemigoAtrapadoEnEspejismo(e.id)) { emitirMovEsqueleto(e, false); return; }
        // ZONA SEGURA: teletransportar esqueletos que esten dentro
        const ownerAliado = e.isAlly ? players[e.ownerId] : null;
        const acompanaOwnerEnZonaSegura = ownerAliado && ownerAliado.isAlive && estaEnZonaSegura(ownerAliado.x, ownerAliado.y);
        if (estaEnZonaSegura(e.x, e.y) && !acompanaOwnerEnZonaSegura) {
            // ZONA SEGURA: esqueletos HUYEN hacia afuera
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
            emitirMovEsqueleto(e, true, false, velHuida / CONFIG.SKELETON.SPEED);
            return;
        }
        if (estaCongelado(e.id)) { emitirMovEsqueleto(e, false, true); return; }
        if (e.reviviendoHasta && Date.now() < e.reviviendoHasta) { emitirMovEsqueleto(e, false); return; }
        if (e.reviviendoHasta && Date.now() >= e.reviviendoHasta) { e.reviviendoHasta = null; }
        if (e.aturdido) { emitirMovEsqueleto(e, false); return; }
        // ═══ ILUSIONISTA: Nana Profunda (sueño) y Acorde de Miedo (huida) ═══
        const _ahoraIl = Date.now();
        if (e.suenoHasta && e.suenoHasta > _ahoraIl) { emitirMovEsqueleto(e, false); return; }
        if (e.miedoHasta && e.miedoHasta > _ahoraIl) {
            const ox = (e.miedoOrigenX != null) ? e.miedoOrigenX : e.x;
            const oy = (e.miedoOrigenY != null) ? e.miedoOrigenY : e.y;
            const dxM = e.x - ox, dyM = e.y - oy;
            const dM = Math.hypot(dxM, dyM) || 1;
            const velM = CONFIG.SKELETON.SPEED * 1.4;
            const nxM = Math.min(Math.max(e.x + (dxM / dM) * velM, 50), 2950);
            const nyM = Math.min(Math.max(e.y + (dyM / dM) * velM, 50), 2950);
            if (!colisionaConMuro(nxM, e.y, 20)) e.x = nxM;
            if (!colisionaConMuro(e.x, nyM, 20)) e.y = nyM;
            e.dir = Math.abs(dxM) > Math.abs(dyM) ? (dxM > 0 ? 'Derecha' : 'Izquierda') : (dyM > 0 ? 'Abajo' : 'Arriba');
            emitirMovEsqueleto(e, true, false, 1.4);
            return;
        }
        // EMPUJE (brutalidad/cazador/dragón): el enemigo CAMINA hasta el punto de
        // expulsión — nunca teletransporta. Al llegar retoma su IA y vuelve caminando.
        if (e.empuje && e.empuje.tx != null) {
            const dxE = e.empuje.tx - e.x, dyE = e.empuje.ty - e.y;
            const dE = Math.hypot(dxE, dyE);
            const velE = CONFIG.SKELETON.SPEED * 6; // ~240px/s: camina rápido pero se ve
            if (dE <= velE || Date.now() > (e.empuje.hasta || 0)) {
                if (dE <= velE) { e.x = e.empuje.tx; e.y = e.empuje.ty; }
                e.empuje = null;
                emitirMovEsqueleto(e, false);
            } else {
                const nxE = e.x + (dxE / dE) * velE, nyE = e.y + (dyE / dE) * velE;
                if (!colisionaConMuro(nxE, e.y, 20)) e.x = nxE;
                if (!colisionaConMuro(e.x, nyE, 20)) e.y = nyE;
                e.dir = Math.abs(dxE) > Math.abs(dyE) ? (dxE > 0 ? 'Derecha' : 'Izquierda') : (dyE > 0 ? 'Abajo' : 'Arriba');
                emitirMovEsqueleto(e, true, false, 6);
            }
            return;
        }
        if (e.isAlly) {
            const owner = players[e.ownerId];
            if (!owner || !owner.isAlive) { e.regresandoAlOwner = false; emitirMovEsqueleto(e, false); return; }
            const distanciaOwner = getDistance(e.x, e.y, owner.x, owner.y);
            if (e.regresandoAlOwner || distanciaOwner > CONFIG.SKELETON.ALLY_LEASH_RANGE) {
                e.regresandoAlOwner = true;
                e.ultimoAtacante = 0;
                e.ultimoAtacanteId = null;
                if (distanciaOwner > CONFIG.SKELETON.ALLY_RETURN_DISTANCE) {
                    moverEsqueletoHaciaObjetivo(e, owner, CONFIG.SKELETON.ALLY_RETURN_DISTANCE, CONFIG.SKELETON.ALLY_RETURN_SPEED_MULTIPLIER);
                } else {
                    e.regresandoAlOwner = false;
                    emitirMovEsqueleto(e, false);
                }
                return;
            }
            const objAliado = buscarObjetivoAliado(e);
            const closest = objAliado.closest;
            const closestDist = objAliado.closestDist;
            if (!closest) {
                if (distanciaOwner > 80) moverEsqueletoHaciaObjetivo(e, owner, 80);
                else emitirMovEsqueleto(e, false);
                return;
            }
            const dx = closest.x - e.x, dy = closest.y - e.y, dist = Math.hypot(dx, dy);
            if (dist > 35) { moverEsqueletoHaciaObjetivo(e, closest); } else {
                // Quieto en rango: girar SIEMPRE de frente al objetivo antes de pegar
                e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Derecha' : 'Izquierda') : (dy > 0 ? 'Abajo' : 'Arriba');
                emitirMovEsqueleto(e, false);
            }
            if (e.attackCooldown <= 0 && closestDist < 45) {
                // Solo pegar si el hitbox frontal toca el cuerpo; si no, seguir acercandose
                const hbPreAli = hitboxFrontalDeEsqueleto(e);
                const cuerpoPreAli = cuerpoSolidoObjetivoEsq(closest, true);
                if (cuerpoPreAli && !rectanguloColisiona(hbPreAli, cuerpoPreAli)) {
                    moverEsqueletoHaciaObjetivo(e, closest, 15);
                } else {
                e.attackCooldown = CONFIG.SKELETON.ATTACK_COOLDOWN;
                let hitbox = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 };
                switch(e.dir) { case 'Derecha': hitbox = { x: e.x + 15, y: e.y - 10, w: 25, h: 20 }; break; case 'Izquierda': hitbox = { x: e.x - 40, y: e.y - 10, w: 25, h: 20 }; break; case 'Arriba': hitbox = { x: e.x - 15, y: e.y - 35, w: 30, h: 20 }; break; case 'Abajo': hitbox = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 }; break; }
                io.emit('esqueletoAttackAnim', { id: e.id, targetId: closest.id, damage: 0, x: e.x, y: e.y, dir: e.dir, hitbox: hitbox });
                const esqueletoRef = e, closestRef = closest, hitboxRef = hitbox;
                setTimeout(() => {
                    if (!esqueletoRef.isAlive) return;
                    const ownerActual = players[esqueletoRef.ownerId];
                    if (esqueletoRef.regresandoAlOwner || (ownerActual && ownerActual.isAlive && getDistance(esqueletoRef.x, esqueletoRef.y, ownerActual.x, ownerActual.y) > CONFIG.SKELETON.ALLY_LEASH_RANGE)) {
                        io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id });
                        return;
                    }
                    const esInvocador = closestRef.id && invocadores.find(i => i.id === closestRef.id);
                    let objetivoBody;
                    if (closestRef.id === 'demonlord') { objetivoBody = { x: demonlord.x - 25, y: demonlord.y - 40, w: 50, h: 80 }; }
                    else if (esInvocador) { objetivoBody = { x: closestRef.x - 5, y: closestRef.y + 15, w: 10, h: 10 }; }
                    else if (closestRef.isAlive) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                    else { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); return; }
                    if (rectanguloColisiona(hitboxRef, objetivoBody)) {
                        let damage = Math.max(0, CONFIG.SKELETON.ATTACK_DAMAGE + (esqueletoRef.damageBonus || 0));
                        if (esqueletoRef.isAlly && esqueletoRef.ownerId) damage = Math.floor(damage * multEsbirrosSombra(esqueletoRef.ownerId));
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
                            if (closestRef.hp <= 0) { closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now(); const mzEsqPvP = multZonaDificultad(closestRef.x, closestRef.y, closestRef.mapa || 'principal'); io.emit('esqueletoDeath', { id: closestRef.id, x: closestRef.x, y: closestRef.y, exp: Math.floor(CONFIG.SKELETON.EXP * mzEsqPvP), attackers: [esqueletoRef.ownerId].filter(Boolean), dir: closestRef.dir || 'Abajo' }); if (esqueletoRef.ownerId) darExpAJugadorYEquipo(esqueletoRef.ownerId, Math.floor(CONFIG.SKELETON.EXP * mzEsqPvP)); }
                        }
                    } else { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); }
                }, 400);
                }
            }
            if (e.attackCooldown > 0) e.attackCooldown -= 100;
            return;
        }
        // DEFENSA: los esqueletos solo ganan velocidad con la furia (no vuelven al invocador)
        const obj = buscarObjetivo(e);
        let closest = obj.closest;
        let closestDist = obj.closestDist;
        if (!closest) { patrullarEsqueleto(e); return; }
        if (e._patrullaDestino || e._patrullaEsperaHasta) { e._patrullaDestino = null; e._patrullaEsperaHasta = 0; e._patrullaCentro = null; }
        const dx = closest.x - e.x, dy = closest.y - e.y, dist = Math.hypot(dx, dy);
        // ARPA DEL ESPEJO: si el espejo-muro del Ilusionista le corta el paso, el esqueleto se le
        // PEGA y lo golpea a la MISMA distancia que usaría contra el jugador (35 al parar / <45 al
        // atacar), pero medido sobre el espejo. Solo el Demonlord queda exento (tiene su propia IA).
        const espMuroCerca = espejoMuroCercaDeEnemigo(e, 55, closest.id);
        const espMuroDist = espMuroCerca ? Math.hypot(espMuroCerca.em.x - e.x, espMuroCerca.em.y - e.y) : Infinity;
        if (espMuroCerca) {
            if (espMuroDist > 35) moverEsqueletoHaciaObjetivo(e, espMuroCerca.em, 35, 1, true);
            else {
                // Quieto pegado al espejo: girar de frente a el
                const dxE2 = espMuroCerca.em.x - e.x, dyE2 = espMuroCerca.em.y - e.y;
                e.dir = Math.abs(dxE2) > Math.abs(dyE2) ? (dxE2 > 0 ? 'Derecha' : 'Izquierda') : (dyE2 > 0 ? 'Abajo' : 'Arriba');
                emitirMovEsqueleto(e, false);
            }
        } else if (dist > 35) { moverEsqueletoHaciaObjetivo(e, closest); } else {
            // Quieto en rango: girar SIEMPRE de frente al objetivo antes de pegar
            e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Derecha' : 'Izquierda') : (dy > 0 ? 'Abajo' : 'Arriba');
            emitirMovEsqueleto(e, false);
        }
        if (espMuroCerca && e.attackCooldown <= 0 && espMuroDist < 45) {
            e.attackCooldown = CONFIG.SKELETON.ATTACK_COOLDOWN;
            let hbEsp = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 };
            switch(e.dir) { case 'Derecha': hbEsp = { x: e.x + 15, y: e.y - 10, w: 25, h: 20 }; break; case 'Izquierda': hbEsp = { x: e.x - 40, y: e.y - 10, w: 25, h: 20 }; break; case 'Arriba': hbEsp = { x: e.x - 15, y: e.y - 35, w: 30, h: 20 }; break; case 'Abajo': hbEsp = { x: e.x - 15, y: e.y + 5, w: 30, h: 20 }; break; }
            io.emit('esqueletoAttackAnim', { id: e.id, targetId: 'espejo_muro', damage: 0, x: e.x, y: e.y, dir: e.dir, hitbox: hbEsp });
            const esqEspRef = e, jugEspejoId = espMuroCerca.jugadorId, hbEspRef = hbEsp;
            setTimeout(() => {
                if (!esqEspRef.isAlive) return;
                const jEsp = players[jugEspejoId];
                if (jEsp && jEsp.espejoMuro && jEsp.espejoMuro.activo) {
                    intentarBloqueoEspejoMuro(jugEspejoId);
                    io.emit('esqueletoAttackHit', { id: esqEspRef.id, targetId: 'espejo_muro', damage: 0, espadaX: hbEspRef.x + hbEspRef.w/2, espadaY: hbEspRef.y + hbEspRef.h/2 });
                } else {
                    io.emit('esqueletoAttackMiss', { id: esqEspRef.id, targetId: 'espejo_muro' });
                }
            }, 400);
        } else if (e.attackCooldown <= 0 && closestDist < 45) {
            // Solo pegar si el hitbox frontal toca el cuerpo; si no, seguir acomodandose
            const hbPre = hitboxFrontalDeEsqueleto(e);
            const cuerpoPre = cuerpoSolidoObjetivoEsq(closest, false);
            if (cuerpoPre && !rectanguloColisiona(hbPre, cuerpoPre)) {
                moverEsqueletoHaciaObjetivo(e, closest, 15);
            } else {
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
                else if (closestRef.esElementalInvocado) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                else if (closestRef.esLoboAliado) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                else if (closestRef.esDragon) { objetivoBody = { x: closestRef.x - 26, y: closestRef.y - 34, w: 52, h: 64 }; }
                else if (closestRef.esClonIlusionista) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                else if (!closestRef.isAlly && esqueletos.find(s => s.id === closestRef.id && s.isAlive)) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                else if (invocadores.find(i => i.id === closestRef.id)) { objetivoBody = { x: closestRef.x - 25, y: closestRef.y + 15, w: 10, h: 10 }; } else if (guardiasNPC.guardias.find(function(g){ return g.id === closestRef.id; })) { objetivoBody = { x: closestRef.x - 20, y: closestRef.y - 20, w: 40, h: 40 }; }
                else { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); return; }
                if (rectanguloColisiona(hitboxRef, objetivoBody)) {
                    if (esqueletoRef.cegueraHasta && esqueletoRef.cegueraHasta > Date.now()) { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); return; }
                    let danioBase = Math.max(0, (esqueletoRef.esBossEvento ? CONFIG_COFRE_MALDITO.BOSS_ATTACK_DAMAGE : CONFIG.SKELETON.ATTACK_DAMAGE) + (esqueletoRef.damageBonus || 0)), damage;
                    if (maldicionActiva(esqueletoRef)) danioBase = reducirDanioPorMaldicion(esqueletoRef, danioBase);
                    if (!esqueletoRef.isAlly) { const mzOutEsq = multZonaDificultad(esqueletoRef.x, esqueletoRef.y, esqueletoRef.mapa || 'principal'); if (mzOutEsq > 1) danioBase = Math.floor(danioBase * mzOutEsq); }
                    else if (esqueletoRef.ownerId) { const mSom = multEsbirrosSombra(esqueletoRef.ownerId); if (mSom !== 1) danioBase = Math.floor(danioBase * mSom); }
                    if (players[closestRef.id]) {
                        const j = players[closestRef.id];
                        if (esqueletoRef.esBossEvento) intentarRupturaDefensaBoss(j);
                        const evEco = ecoEvasivoBonus(closestRef.id);
                        if (evEco > 0 && Math.random() * 100 < evEco) { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); io.emit('ilusionistaTexto', { x: j.x, y: j.y - 52, texto: '¡ESQUIVA!', color: '#bbddff', mapa: mapaDeJugador(j.id) }); return; }
                        damage = Math.max(0, Math.floor(calcularDanoFinal(closestRef.id, danioBase, 'fisico', null, esqueletoRef.id)));
                        if (j && tieneHachaLegendaria(j)) { j.contraGolpeContador = (j.contraGolpeContador||0)+1; j.contraGolpeDanioAcumulado = (j.contraGolpeDanioAcumulado||0)+damage; if (j.contraGolpeContador >= 10) { j.contraGolpeBonus = Math.floor(j.contraGolpeDanioAcumulado*0.15); j.contraGolpeCargado = true; io.emit('contraGolpeCargado', { playerId: j.id }); j.contraGolpeContador = 0; j.contraGolpeDanioAcumulado = 0; /* [SPAM] io.to(j.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Contra-golpe listo! +${j.contraGolpeBonus} de dano.` }); */ } }
                        if (angelBloqueaDano(closestRef.id)) { io.emit('angelAbsorbe', { jugadorId: closestRef.id, x: closestRef.x, y: closestRef.y }); return; } closestRef.hp = Math.max(0, closestRef.hp - damage); emitirStatsJugador(closestRef.id); intentarMaldicionDesdeEnemigo(closestRef.id, 'esqueleto');
                        if (j && j.className === 'CABALLERO') { const inv = inventariosJugadores[closestRef.id]; const escId = j.equipamiento?.escudo; if (escId && inv && inv.items) { const esc = inv.items.find(i => i.id === escId); if (esc && esc.nombre && esc.nombre.includes('Escudo Espejo')) { const prob = esc.nombre.includes('+++') ? 0.30 : (esc.nombre.includes('++') ? 0.20 : 0.15); if (Math.random() < prob) { const ese = esqueletos.find(e => e.id === esqueletoRef.id); if (ese) { ese.hp = Math.max(0, ese.hp - damage); io.emit('enemyDamaged', { id: ese.id, x: ese.x, y: ese.y, dmg: damage }); } } } } }
                    } else if (closestRef.esClonIlusionista) { damage = daniarClonIlusionista(closestRef.id, danioBase); }
                    else if (closestRef.esElementalInvocado) { damage = daniarObjetivoElemental(closestRef, danioBase, null, esqueletoRef.ownerId); }
                    else if (closestRef.esLoboAliado) { damage = daniarLobo(closestRef.id, danioBase, 'fisico', null, esqueletoRef.ownerId); }
                    else if (closestRef.esDragon) {
                        if (dragonEnElAire(closestRef.id)) { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); return; }
                        damage = dragonNPC.daniarDragon(closestRef.id, danioBase, 'fisico', null, esqueletoRef.ownerId || esqueletoRef.id);
                    }
                    else if (closestRef.id === 'demonlord') { if (esqueletoRef.confusionHasta && esqueletoRef.confusionHasta > Date.now()) { damage = Math.floor(danioBase * fuerzaConfusionEsqueleto(esqueletoRef)); despertarSiDuerme(demonlord); if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - damage); io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: Math.floor(damage), hp: demonlord.hp }); } else { damage = 0; io.emit('esqueletoAttackHit', { id: esqueletoRef.id, targetId: closestRef.id, damage: 0, espadaX: hitboxRef.x + hitboxRef.w/2, espadaY: hitboxRef.y + hitboxRef.h/2 }); return; } }
                    else if (closestRef.isAlly || (esqueletoRef.confusionHasta && esqueletoRef.confusionHasta > Date.now() && !closestRef.isAlly && esqueletos.find(s => s.id === closestRef.id))) { damage = (esqueletoRef.confusionHasta && esqueletoRef.confusionHasta > Date.now()) ? Math.floor(danioBase * fuerzaConfusionEsqueleto(esqueletoRef)) : danioBase; despertarSiDuerme(closestRef); closestRef.hp = Math.max(0, closestRef.hp - damage); io.emit('enemyDamaged', { id: closestRef.id, x: closestRef.x, y: closestRef.y, dmg: Math.max(0, Math.floor(damage)) }); if (closestRef.hp <= 0) { closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now(); const mzEsqConf = multZonaDificultad(closestRef.x, closestRef.y, closestRef.mapa || 'principal'); io.emit('esqueletoDeath', { id: closestRef.id, x: closestRef.x, y: closestRef.y, exp: closestRef.isAlly ? 0 : Math.floor(CONFIG.SKELETON.EXP * mzEsqConf), attackers: [esqueletoRef.confusionOwnerId].filter(Boolean), dir: closestRef.dir || 'Abajo' }); if (!closestRef.isAlly && esqueletoRef.confusionOwnerId) darExpAJugadorYEquipo(esqueletoRef.confusionOwnerId, Math.floor(CONFIG.SKELETON.EXP * mzEsqConf)); } }
                    else if (invocadores.find(i => i.id === closestRef.id)) { damage = (esqueletoRef.confusionHasta && esqueletoRef.confusionHasta > Date.now()) ? Math.floor(danioBase * fuerzaConfusionEsqueleto(esqueletoRef)) : danioBase; daniarInvocador(closestRef.id, damage, esqueletoRef.ownerId || esqueletoRef.confusionOwnerId); } else if (closestRef.tipo === 'guardia' || guardiasNPC.guardias.find(function(g){ return g.id === closestRef.id; })) { damage = danioBase; guardiasNPC.danarGuardia(closestRef, damage, esqueletoRef.ownerId); }
                    io.emit('esqueletoAttackHit', { id: esqueletoRef.id, targetId: closestRef.id, damage: Math.max(0, Math.floor(damage)), espadaX: hitboxRef.x + hitboxRef.w/2, espadaY: hitboxRef.y + hitboxRef.h/2 });
                    if (closestRef.hp <= 0) {

                        if (closestRef.id === 'demonlord') { morirDemonlord(esqueletoRef.ownerId || esqueletoRef.confusionOwnerId); }
                        else if (players[closestRef.id]) { closestRef.isAlive = false; if (closestRef.muerteTimestamp === undefined || closestRef.muerteTimestamp === null) closestRef.muerteTimestamp = Date.now(); emitirPlayerDeath(closestRef.id, closestRef, { esCritico: false });
                            if (!demonlord._introActivo) demonlord._estaRiendoServer = true;
                            demonlord._ataquesPostRisa = Date.now() + 2500 + 8000;
                            // [FIX RISA] io.emit('demonlordRisa', { x: demonlord.x, y: demonlord.y });
                            setTimeout(() => { demonlord._estaRiendoServer = false; }, 2500);
                        }
                    }
                } else { io.emit('esqueletoAttackMiss', { id: esqueletoRef.id, targetId: closestRef.id }); }
            }, 400);
            }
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
        const maxHp = e.maxHp || CONFIG.SKELETON.MAX_HP;
        if (e.isAlive && e._hpEnviada !== e.hp) { e._hpEnviada = e.hp; cambiosHP.push({ id: e.id, hp: e.hp, maxHp: maxHp }); }
    });
    if (cambiosHP.length) io.emit('esqueletosHP', cambiosHP);
}, 1000);

// ══════════════════════════════════════════════════════════════
// ELEMENTALES DE HIELO — SOLO CIUDAD NEVADA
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
    // Agresor reciente: si lo golpearon, cambia de objetivo al atacante
    const ahoraEA = Date.now();
    if (e.ultimoAtacante && e.ultimoAtacanteId && ahoraEA - e.ultimoAtacante < 4000) {
        const aid = e.ultimoAtacanteId;
        const atacante = players[aid] || elementalesInvocados.get(aid) || lobosAliados.get(aid) || dragonNPC.encontrarDragon(aid);
        if (atacante && atacante.isAlive !== false) {
            const posA = posicionObjetivoNevado(atacante);
            if (posA) {
                const mapaA = (atacante.esElementalInvocado || atacante.esLoboAliado || atacante.esDragon) ? atacante.mapa : mapaDeJugador(aid);
                if ((mapaA || 'principal') === 'nevado') return { jugador: atacante, id: aid, dist: getDistance(e.x, e.y, posA.x, posA.y) };
            }
        }
    }
    let mejor = null, mejorId = null, mejorDist = Infinity;
    for (let id in players) {
        const p = players[id];
        if (!p || !p.isAlive) continue;
        if ((jugadoresEnMapa[id] || 'principal') !== 'nevado') continue;
        if (p.nevadoX === undefined || p.nevadoY === undefined) continue;
        const d = getDistance(e.x, e.y, p.nevadoX, p.nevadoY);
        if (d < mejorDist && d <= CONFIG.ELEMENTAL.VISION_RANGE) { mejorDist = d; mejor = p; mejorId = id; }
    }
    for (const invocado of elementalesInvocados.values()) {
        if (!invocado.isAlive || invocado.mapa !== 'nevado') continue;
        const d = getDistance(e.x, e.y, invocado.x, invocado.y);
        if (d < mejorDist && d <= CONFIG.ELEMENTAL.VISION_RANGE) { mejorDist = d; mejor = invocado; mejorId = invocado.id; }
    }
    for (const lobo of lobosAliados.values()) {
        if (!lobo.isAlive || lobo.mapa !== 'nevado') continue;
        const d = getDistance(e.x, e.y, lobo.x, lobo.y);
        if (d < mejorDist && d <= CONFIG.ELEMENTAL.VISION_RANGE) { mejorDist = d; mejor = lobo; mejorId = lobo.id; }
    }
    for (const dr of dragonNPC.dragones.values()) {
        if (!dr.isAlive || dr.enParabola || dr.mapa !== 'nevado') continue;
        const d = getDistance(e.x, e.y, dr.x, dr.y);
        if (d < mejorDist && d <= CONFIG.ELEMENTAL.VISION_RANGE) { mejorDist = d; mejor = dr; mejorId = dr.id; }
    }
    return mejor ? { jugador: mejor, id: mejorId, dist: mejorDist } : null;
}

function posicionObjetivoNevado(objetivo) {
    return (objetivo?.esElementalInvocado || objetivo?.esLoboAliado || objetivo?.esDragon) ? { x: objetivo.x, y: objetivo.y } : posicionDeJugador(objetivo?.id);
}

function objetivoNevadoVivo(objetivo) {
    if (!objetivo) return false;
    if (objetivo.esLoboAliado) return lobosAliados.get(objetivo.id)?.isAlive === true && objetivo.mapa === 'nevado';
    if (objetivo.esDragon) return dragonNPC.encontrarDragon(objetivo.id)?.isAlive === true && objetivo.mapa === 'nevado';
    if (objetivo.esElementalInvocado) return elementalesInvocados.get(objetivo.ownerId) === objetivo && objetivo.isAlive;
    return !!players[objetivo.id]?.isAlive && mapaDeJugador(objetivo.id) === 'nevado';
}

function matarJugadorEnNevado(jugadorId) {
    const p = players[jugadorId];
    if (!p || !p.isAlive) return;
    p.isAlive = false;
    p.hp = 0;
    p.muerteTimestamp = Date.now();
    if (sacrificioActivoServer[jugadorId]) {
        sacrificioActivoServer[jugadorId] = false;
        const pos = posicionDeJugador(jugadorId);
        io.emit('auraCaballeroUpdate', { id: jugadorId, visible: false, x: pos.x, y: pos.y, scale: 1.5, alpha: 0.7, mapa: 'nevado' });
    }
    emitirStatsJugador(jugadorId);
    emitirPlayerDeath(jugadorId, p, { nevado: true, mapa: 'nevado' });
    esqueletos.forEach(e => { if (e.targetId === jugadorId) { e.targetId = null; e.targetType = null; } });
    // Igual que en el mapa principal: esperar y revivir en el pueblo, salvo que un clerigo lo reviva antes
    setTimeout(() => {
        const jj = players[jugadorId];
        if (jj && !jj.isAlive) revivirJugador(jugadorId);
    }, CONFIG.PLAYER.RESPAWN_TIME);
}

function daniarJugadorElemental(jugadorId, danio, tipo, x, y, elemento = null) {
    if (String(jugadorId).startsWith('elemental_invocado_')) return daniarElementalInvocado(jugadorId, danio, tipo, elemento, null);
    if (String(jugadorId).startsWith('lobo_')) return daniarLobo(jugadorId, danio, tipo, null, null);
    if (String(jugadorId).startsWith('dragon_')) return dragonNPC.daniarDragon(jugadorId, danio, tipo, elemento, null);
    const p = players[jugadorId];
    if (!p || !p.isAlive || mapaDeJugador(jugadorId) !== 'nevado') return 0;
    const dmg = Math.max(0, Math.floor(calcularDanoFinal(jugadorId, danio, tipo, elemento)));
    if (dmg <= 0) return 0;
    if (angelBloqueaDano(jugadorId)) {
        io.emit('angelAbsorbe', { jugadorId, x, y, mapa: 'nevado' });
        return 0;
    }
    cargarContraGolpe(p, dmg);
    if (p.hp - dmg <= 0) {
        matarJugadorEnNevado(jugadorId);
        return dmg;
    }
    p.hp = Math.max(0, p.hp - dmg);
    emitirStatsJugador(jugadorId);
    return dmg;
}

function aplicarDanioElemental(el, atacanteId, dano, esCritico = false, ignorarEspejo = false, elemento = null) {
    if (!el || !el.isAlive || !players[atacanteId]) return;
    if (elementoInmuneDeEnemigo(el, elemento)) { emitirImpactoInmune(el, elemento); return; }
    const espejo = ignorarEspejo ? { dano, devolver: 0, escapar: false } : verificarGolpeEspejismo(el, atacanteId, dano);
    if (espejo.dano <= 0 && !espejo.escapar) return;
    dano = Math.max(1, Math.floor(espejo.dano));
    let danoFinal = Math.max(0, Math.floor(dano));
    // Flecha de Debilidad: mientras dure, el elemental recibe +25% de daño (menos defensa).
    if (el.debilidadHasta && el.debilidadHasta > Date.now()) danoFinal = Math.floor(danoFinal * 1.25);
    if (!el.esElementalInvocado) { const mzDefEl = multZonaDificultad(el.x, el.y, mapaEstadoElemental(el)); if (mzDefEl > 1) danoFinal = Math.max(1, Math.floor(danoFinal / mzDefEl)); }
    if (danoFinal <= 0) return;
    const _hpAntesGolpeEl = el.hp;
    el.hp = Math.max(0, el.hp - danoFinal);
    el.ultimoAtacanteId = atacanteId;
    if (!el.attackers) el.attackers = [];
    if (!el.attackers.includes(atacanteId)) el.attackers.push(atacanteId);
    io.emit('elementalDamaged', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), dmg: danoFinal, hp: el.hp, maxHp: el.maxHp, mapa: 'nevado', esCritico: !!esCritico, esSuperCritico: esCritico === 2 || esCritico === 'super' });
    if (el.hp <= 0) matarElemental(el, atacanteId, !!(esCritico || danoFinal >= _hpAntesGolpeEl));
}

function mapaEstadoElemental(el) {
    return el?.mapa || (el?.esElementalInvocado ? 'principal' : 'nevado');
}

function aplicarCongelamientoElemental(el, duracion, atacanteId) {
    if (!el || !el.isAlive) return false;
    el.congeladoHasta = Date.now() + Math.max(0, Number(duracion) || 0);
    io.emit('elementalEstado', { id: el.id, estado: 'congelado', duracion, atacanteId, mapa: mapaEstadoElemental(el) });
    return true;
}

function aplicarQuemaduraElemental(el, dano, duracion, atacanteId) {
    if (!el || !el.isAlive) return false;
    const ahora = Date.now();
    const duracionMs = Math.max(0, Number(duracion) || 0) * 1000;
    el.quemadura = {
        dano: Math.max(1, Math.floor(Number(dano) || 1)),
        fin: ahora + duracionMs,
        tick: ahora + 1000,
        atacanteId
    };
    io.emit('elementalEstado', { id: el.id, estado: 'quemadura', dano: el.quemadura.dano, duracion: duracionMs, atacanteId, mapa: mapaEstadoElemental(el) });
    return true;
}

function aplicarAturdimientoElemental(el, duracion, atacanteId) {
    if (!el || !el.isAlive) return false;
    el.aturdidoHasta = Date.now() + Math.max(0, Number(duracion) || 0);
    io.emit('elementalEstado', { id: el.id, estado: 'aturdido', duracion, atacanteId, mapa: mapaEstadoElemental(el) });
    return true;
}

// CAZADOR: efectos sobre elementales (veneno, sangrado, debilidad). DoT por tick de 1s.
function aplicarVenenoElemental(el, danoBase, duracion, atacanteId) {
    if (!el || !el.isAlive) return false;
    const ahora = Date.now();
    const durMs = Math.max(0, Number(duracion) || 5000);
    el.veneno = { dano: Math.max(1, Math.floor((Number(danoBase) || 0) * 0.08)), fin: ahora + durMs, tick: ahora + 1000, atacanteId };
    io.emit('elementalEstado', { id: el.id, estado: 'veneno', duracion: durMs, atacanteId, mapa: mapaEstadoElemental(el) });
    return true;
}

function aplicarSangradoElemental(el, danoBase, duracion, atacanteId) {
    if (!el || !el.isAlive) return false;
    const ahora = Date.now();
    const durMs = Math.max(0, Number(duracion) || 5000);
    el.sangrado = { dano: Math.max(1, Math.floor((Number(danoBase) || 0) * 0.08)), fin: ahora + durMs, tick: ahora + 1000, atacanteId };
    io.emit('elementalEstado', { id: el.id, estado: 'sangrado', duracion: durMs, atacanteId, mapa: mapaEstadoElemental(el) });
    return true;
}

function aplicarDebilidadElemental(el, duracion, atacanteId) {
    if (!el || !el.isAlive) return false;
    const durMs = Math.max(0, Number(duracion) || 2000);
    el.debilidadHasta = Date.now() + durMs;
    io.emit('elementalEstado', { id: el.id, estado: 'debilidad', duracion: durMs, atacanteId, mapa: mapaEstadoElemental(el) });
    return true;
}

function actualizarEstadosElemental(el, ahora) {
    if (!el || !el.isAlive) return false;
    const mapa = mapaEstadoElemental(el);
    if (el.congeladoHasta && ahora >= el.congeladoHasta) {
        el.congeladoHasta = 0;
        io.emit('elementalEstado', { id: el.id, estado: 'fin', tipo: 'congelado', mapa });
    }
    if (el.aturdidoHasta && ahora >= el.aturdidoHasta) {
        el.aturdidoHasta = 0;
        io.emit('elementalEstado', { id: el.id, estado: 'fin', tipo: 'aturdido', mapa });
    }
    if (el.debilidadHasta && ahora >= el.debilidadHasta) {
        el.debilidadHasta = 0;
        io.emit('elementalEstado', { id: el.id, estado: 'fin', tipo: 'debilidad', mapa });
    }
    // CAZADOR: DoT de veneno y sangrado (tick de 1s), igual que la quemadura.
    for (const tipoDoT of ['veneno', 'sangrado']) {
        const st = el[tipoDoT];
        if (!st) continue;
        if (ahora >= st.fin) {
            delete el[tipoDoT];
            io.emit('elementalEstado', { id: el.id, estado: 'fin', tipo: tipoDoT, mapa });
            continue;
        }
        if (ahora >= st.tick) {
            st.tick = ahora + 1000;
            if (el.esElementalInvocado) daniarElementalInvocado(el.id, st.dano, 'magico', null, st.atacanteId);
            else aplicarDanioElemental(el, st.atacanteId, st.dano);
            if (!el.isAlive) return true;
        }
    }
    if (!el.quemadura) return false;
    if (ahora >= el.quemadura.fin) {
        delete el.quemadura;
        io.emit('elementalEstado', { id: el.id, estado: 'fin', tipo: 'quemadura', mapa });
        return false;
    }
    if (ahora >= el.quemadura.tick) {
        el.quemadura.tick = ahora + 1000;
        if (el.esElementalInvocado) daniarElementalInvocado(el.id, el.quemadura.dano, 'magico', 'fuego', el.quemadura.atacanteId);
        else aplicarDanioElemental(el, el.quemadura.atacanteId, el.quemadura.dano);
        if (!el.isAlive && el.quemadura && el.quemadura.incinero) io.emit('demonlordIncinerado', { x: el.x, y: el.y, id: el.id, tipo: 'elemental' });
        return !el.isAlive;
    }
    return false;
}

function matarElemental(el, socketId, esLetalOCritica = false) {
    el.isAlive = false;
    el.estado = 'idle';
    const mzLootEl = multZonaDificultad(el.x, el.y, 'nevado');
    const oroBase = Math.floor((CONFIG.ELEMENTAL.ORO_MIN + Math.floor(Math.random() * (CONFIG.ELEMENTAL.ORO_MAX - CONFIG.ELEMENTAL.ORO_MIN + 1))) * mzLootEl);
    const oro = aplicarOroExtra(socketId, oroBase);
    io.emit('elementalDeath', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), dir: el.dir, oro: oro, exp: Math.floor(CONFIG.ELEMENTAL.EXP * mzLootEl), mapa: 'nevado', esLetalOCritica: !!esLetalOCritica });
    darExpAJugadorYEquipo(socketId, Math.floor(CONFIG.ELEMENTAL.EXP * mzLootEl));
    // Zona de dificultad: chance extra de objeto raro al cazar dentro del área
    if (mzLootEl > 1 && Math.random() < 0.15 * (mzLootEl - 1)) {
        const poolZona = ['armadura_2', 'espada_2', 'escudo_2', 'anillo_cuarzo_2', 'bastondefuego_2', 'bastonderayo_2', 'hachadehierro_2'];
        dropearItem(el.x + (Math.random() - 0.5) * 60, el.y + (Math.random() - 0.5) * 60, poolZona[Math.floor(Math.random() * poolZona.length)], 'nevado');
    }
    const asesino = players[socketId];
    if (asesino?.className === 'BARBARO' && mapaDeJugador(socketId) === 'nevado') {
        io.emit('barbaroAsesinato', { playerId: socketId, mapa: 'nevado' });
    }
    setTimeout(() => {
        if (el.isAlive) return;
        const pos = posicionSpawnElemental();
        el.x = pos.x; el.y = pos.y;
        el.hp = CONFIG.ELEMENTAL.MAX_HP;
        el.isAlive = true; el.dir = 'Abajo'; el.estado = 'idle';
        el.attackCooldown = 0; el.castCooldown = 2500;
        el.attackers = []; el.ultimoAtacanteId = null; el._netMov = null;
        el.congeladoHasta = 0; el.aturdidoHasta = 0; el.agarradoPorDragon = false; delete el.quemadura;
        el.debilidadHasta = 0; delete el.veneno; delete el.sangrado;
        io.emit('elementalNew', { id: el.id, x: Math.round(el.x), y: Math.round(el.y), hp: el.hp, maxHp: el.maxHp, dir: el.dir });
    }, CONFIG.ELEMENTAL.RESPAWN_TIME);
}

setInterval(() => {
    if (!hayJugadorEnNevado()) return;
    for (const el of elementales) {
        if (!el.isAlive) continue;
        // AGARRADO POR DRAGON: no puede hacer nada hasta que muera
        if (el.agarradoPorDragon) { emitirMovElemental(el, false); continue; }
        // ESPEJISMO SONORO: si está atrapado no puede caminar; queda encerrado en el círculo de espejos.
        if (enemigoAtrapadoEnEspejismo(el.id)) { emitirMovElemental(el, false); continue; }
        const ahora = Date.now();
        if (actualizarEstadosElemental(el, ahora)) continue;
        if (el.attackCooldown > 0) el.attackCooldown -= 150;
        if (el.castCooldown > 0) el.castCooldown -= 150;
        if (el.congeladoHasta > ahora) { el.estado = 'idle'; emitirMovElemental(el, false); continue; }
        if (el.estado === 'cast') { emitirMovElemental(el, false); continue; }
        const obj = buscarObjetivoElemental(el);
        if (!obj) { emitirMovElemental(el, false); continue; }
        const p = obj.jugador;
        const posObjetivo = posicionObjetivoNevado(p);
        const dx = posObjetivo.x - el.x, dy = posObjetivo.y - el.y, dist = Math.hypot(dx, dy);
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
                if (!el.isAlive || el.congeladoHasta > Date.now()) return;
                const p2 = encontrarElementalInvocadoPorId(objetivoId) || encontrarLoboPorId(objetivoId) || dragonNPC.encontrarDragon(objetivoId) || players[objetivoId];
                if (!objetivoNevadoVivo(p2)) return;
                const pos2 = posicionObjetivoNevado(p2);
                const origenX = el.x, origenY = el.y;
                const destinoX = pos2.x, destinoY = pos2.y;
                el.dir = dirHaciaElemental(destinoX - origenX, destinoY - origenY);
                const drObjetivo = dragonNPC.encontrarDragon(objetivoId);
                io.emit('elementalStake', { id: el.id, x: Math.round(origenX), y: Math.round(origenY), toX: Math.round(destinoX), toY: Math.round(destinoY), dir: el.dir, duracion: CONFIG.ELEMENTAL.STAKE_TRAVEL_MS, alturaDragon: drObjetivo ? dragonNPC.alturaVueloDragon(drObjetivo.id) : 0 });
                setTimeout(() => {
                    const p3 = encontrarElementalInvocadoPorId(objetivoId) || encontrarLoboPorId(objetivoId) || dragonNPC.encontrarDragon(objetivoId) || players[objetivoId];
                    if (!objetivoNevadoVivo(p3)) return;
                    const pos3 = posicionObjetivoNevado(p3);
                    if (getDistance(pos3.x, pos3.y, destinoX, destinoY) > CONFIG.ELEMENTAL.STAKE_HIT_RADIUS) {
                        io.emit('elementalStakeMiss', { targetId: objetivoId, x: Math.round(destinoX), y: Math.round(destinoY) });
                        return;
                    }
                    const dmgReal = daniarJugadorElemental(objetivoId, Math.floor(CONFIG.ELEMENTAL.STAKE_DAMAGE * multZonaDificultad(el.x, el.y, 'nevado')), 'magico', destinoX, destinoY, 'agua');
                    const drHit = dragonNPC.encontrarDragon(objetivoId);
                    io.emit('elementalStakeHit', { targetId: objetivoId, x: Math.round(destinoX), y: Math.round(destinoY), damage: dmgReal, alturaDragon: drHit ? dragonNPC.alturaVueloDragon(drHit.id) : 0 });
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
                const p2 = encontrarElementalInvocadoPorId(objetivoId) || encontrarLoboPorId(objetivoId) || dragonNPC.encontrarDragon(objetivoId) || players[objetivoId];
                if (!objetivoNevadoVivo(p2)) return;
                if (p2 && p2.esDragon && dragonEnElAire(p2.id)) {
                    io.emit('elementalAttackMiss', { id: el.id, targetId: objetivoId, x: Math.round(el.x), y: Math.round(el.y) });
                    return;
                }
                const pos2 = posicionObjetivoNevado(p2);
                if (getDistance(el.x, el.y, pos2.x, pos2.y) > 80) {
                    io.emit('elementalAttackMiss', { id: el.id, targetId: objetivoId, x: Math.round(el.x), y: Math.round(el.y) });
                    return;
                }
                const dmgReal = daniarJugadorElemental(objetivoId, Math.floor(CONFIG.ELEMENTAL.ATTACK_DAMAGE * multZonaDificultad(el.x, el.y, 'nevado')), 'fisico', el.x, el.y);
                io.emit('elementalAttackHit', { id: el.id, targetId: objetivoId, x: Math.round(el.x), y: Math.round(el.y), damage: dmgReal });
            }, 280);
        }
    }
}, 150);

// ═══════════════════════════════════════════════════════════════
// ═══ DRENAJE PASIVO DEL BASTÓN DE SANGRE (sin cambios) ═══
// ═══════════════════════════════════════════════════════════════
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
io.emit('enemyDamaged', { id: idObjetivo, x: objetivoDrenaje.x, y: objetivoDrenaje.y, dmg: drenaje, hp: objetivoDrenaje.hp, tipo: 'sangre' });
if (idObjetivo === 'demonlord') morirDemonlord(socketId);
emitirStatsJugador(socketId);
// [SPAM-ELIMINADO]         io.to(socketId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Drenaste ${drenaje} HP (${porcentajeDrenaje}%)` });
        if (objetivoDrenaje.hp <= 0 && idObjetivo !== 'demonlord') {
            objetivoDrenaje.isAlive = false;
            io.emit('esqueletoDeath', { id: objetivoDrenaje.id, x: objetivoDrenaje.x, y: objetivoDrenaje.y, exp: CONFIG.SKELETON.EXP, attackers: [socketId], dir: objetivoDrenaje.dir || 'Abajo' });
            setTimeout(() => { if (!objetivoDrenaje.isAlive && !objetivoDrenaje.isAlly) { objetivoDrenaje.isAlive = true; objetivoDrenaje.hp = CONFIG.SKELETON.MAX_HP; const posDren = posicionSpawnEnemigo(); objetivoDrenaje.x = posDren.x; objetivoDrenaje.y = posDren.y; io.emit('esqueletoNew', { id: objetivoDrenaje.id, x: objetivoDrenaje.x, y: objetivoDrenaje.y }); } }, CONFIG.SKELETON.RESPAWN_TIME);
        }
    }
}, 10000);

// ═══════════════════════════════════════════════════════════════
// ═══ IA DE INVOCADORES (sin cambios) ═══
// ═══════════════════════════════════════════════════════════════
// Detecta si el invocador se siente amenazado (jugador/elemental cerca, golpes recientes o huyendo)
function invocadorAmenazado(inv) {
    if (!inv || !inv.isAlive) return false;
    if (inv.estado === 'huir' || inv.estado === 'escapar') return true;
    if (inv.golpesRecibidos && inv.golpesRecibidos.length > 0) return true;
    for (let id in players) {
        const p = players[id];
        if (p && p.isAlive && !jugadorEnSigilo(p) && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') {
            if (getDistance(inv.x, inv.y, p.x, p.y) < CONFIG.INVOCADOR.SAFE_DISTANCE) return true;
        }
    }
    for (const el of elementalesInvocados.values()) {
        if (el.isAlive && el.mapa === 'principal' && !estaEnZonaSegura(el.x, el.y)) {
            if (getDistance(inv.x, inv.y, el.x, el.y) < CONFIG.INVOCADOR.SAFE_DISTANCE) return true;
        }
    }
    for (const g of guardiasNPC.guardias) {
        if (!g || g.estado === 'DEAD' || g.hp <= 0 || estaEnZonaSegura(g.x, g.y)) continue;
        if (getDistance(inv.x, inv.y, g.x, g.y) < CONFIG.INVOCADOR.SAFE_DISTANCE) return true;
    }
    return false;
}

function jugadorEnAlcanceMeleeInvocador(inv, jugador) {
    if (!inv || !jugador) return false;
    const dx = jugador.x - inv.x;
    const dy = jugador.y - inv.y;
    if (Math.hypot(dx, dy) > CONFIG.INVOCADOR.MELEE_RANGE) return false;
    const anguloDir = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[inv.dir];
    if (anguloDir === undefined) return false;
    const anguloJugador = Math.atan2(dy, dx);
    const diferencia = Math.atan2(Math.sin(anguloJugador - anguloDir), Math.cos(anguloJugador - anguloDir));
    return Math.abs(diferencia) <= CONFIG.INVOCADOR.MELEE_HALF_ANGLE;
}

setInterval(() => {
    const ahora = Date.now();
    invocadores.forEach(inv => {
        if (!inv.isAlive) return;
        // AGARRADO POR DRAGON: no puede hacer nada hasta que muera
        if (inv.agarradoPorDragon) { io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle' }); return; }
        // ESPEJISMO SONORO: si está atrapado no puede caminar; queda encerrado en el círculo de espejos.
        if (enemigoAtrapadoEnEspejismo(inv.id)) { io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle' }); return; }
        if (inv.atacandoMelee || inv.atacandoHechizo) {
            io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'atacar' });
            return;
        }
        if (estaEnZonaSegura(inv.x, inv.y)) {
            // ZONA SEGURA: invocadores HUYEN hacia afuera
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
            io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: true, estado: 'huir', vel: CONFIG.INVOCADOR.SPEED_RUN / CONFIG.INVOCADOR.SPEED });
            return;
        }
        if (inv.aturdido) { io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle', aturdido: true }); return; }
        if (estaCongelado(inv.id)) { io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle', congelado: true }); return; }
        if (inv.estado === 'reaparecer') { if (ahora - inv.escapeInicio > 300) { inv.estado = 'idle'; io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle' }); } return; }
        // AMENAZA: si se siente amenazado, usa la furia de forma MÁS constante (cooldown reducido)
        if (!inv.furiaActiva && invocadorAmenazado(inv)) { activarFuriaInvocador(inv.id, CONFIG.INVOCADOR.FURIA_COOLDOWN_AMENAZA, CONFIG.INVOCADOR.FURIA_MIN_SKELETONS_AMENAZA); }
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
                io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: true, estado: 'huir', vel: CONFIG.INVOCADOR.SPEED_RUN / CONFIG.INVOCADOR.SPEED });
            } else { inv.estado = 'idle'; }
            return;
        }
        let jugadorCercano = null;
        let menorDist = Infinity;
        // Agresor reciente: si lo golpearon, cambia de objetivo al atacante
        if (inv.ultimoAtacante && inv.ultimoAtacanteId && ahora - inv.ultimoAtacante < 4000) {
            const aid = inv.ultimoAtacanteId;
            const atacante = players[aid] || elementalesInvocados.get(aid) || lobosAliados.get(aid) || dragonNPC.encontrarDragon(aid) || guardiasNPC.guardias.find(g => g.id === aid && g.estado !== 'DEAD') || esqueletos.find(s => s.id === aid && !s.isAlly) || invocadores.find(i => i.id === aid);
            if (atacante && atacante.isAlive !== false && !estaEnZonaSegura(atacante.x, atacante.y)) { jugadorCercano = atacante; menorDist = getDistance(inv.x, inv.y, atacante.x, atacante.y); }
        }
        // ═══ ILUSIONISTA: Nana Profunda (sueño) en invocador ═══
        if (inv.suenoHasta && inv.suenoHasta > ahora) { io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle' }); return; }
        if (!jugadorCercano) {
        for (const cl of ilusionistaClones.values()) {
            if (!cl.isAlive || cl.mapa !== 'principal' || estaEnZonaSegura(cl.x, cl.y)) continue;
            const d = getDistance(inv.x, inv.y, cl.x, cl.y);
            if (d < menorDist && d < CONFIG.INVOCADOR.VISION_RANGE * 1.25) { menorDist = d; jugadorCercano = cl; }
        }
        if (!jugadorCercano) { for (let id in players) { const p = players[id]; if (p && p.isAlive && !jugadorEnSigilo(p) && !dragonNPC.jugadorVolandoEnMontura(id) && !estaEnZonaSegura(p.x, p.y) && (jugadoresEnMapa[id] || 'principal') === 'principal') { const d = getDistance(inv.x, inv.y, p.x, p.y); const rVisInv = CONFIG.INVOCADOR.VISION_RANGE * pasoMudoFactor(id); if (d < menorDist && d < rVisInv && !bloqueadoPorMuroSonoro(inv.x, inv.y, p.x, p.y, 'principal')) { menorDist = d; jugadorCercano = p; } } } }
        for (const el of elementalesInvocados.values()) {
            if (!el.isAlive || el.mapa !== 'principal' || estaEnZonaSegura(el.x, el.y)) continue;
            const d = getDistance(inv.x, inv.y, el.x, el.y);
            if (d < menorDist) { menorDist = d; jugadorCercano = el; }
        }
        for (const lb of lobosAliados.values()) {
            if (!lb.isAlive || lb.mapa !== 'principal' || estaEnZonaSegura(lb.x, lb.y)) continue;
            const d = getDistance(inv.x, inv.y, lb.x, lb.y);
            if (d < menorDist) { menorDist = d; jugadorCercano = lb; }
        }
        for (const dr of dragonNPC.dragones.values()) {
            if (!dr.isAlive || dr.enParabola || dr.mapa !== 'principal' || estaEnZonaSegura(dr.x, dr.y)) continue;
            const d = getDistance(inv.x, inv.y, dr.x, dr.y);
            if (d < menorDist) { menorDist = d; jugadorCercano = dr; }
        }
        // Guardias de la ciudad: el invocador tambien los enfoca como a los jugadores
        for (const g of guardiasNPC.guardias) {
            if (!g || g.estado === 'DEAD' || g.hp <= 0 || estaEnZonaSegura(g.x, g.y)) continue;
            const d = getDistance(inv.x, inv.y, g.x, g.y);
            if (d < menorDist) { menorDist = d; jugadorCercano = g; }
        }
        }
        if (!jugadorCercano || menorDist > CONFIG.INVOCADOR.VISION_RANGE) { io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: false, estado: 'idle' }); return; }
        const dx = jugadorCercano.x - inv.x, dy = jugadorCercano.y - inv.y, dist = Math.hypot(dx, dy);
        const puedeAtacarMelee = dist < CONFIG.INVOCADOR.MELEE_RANGE && ahora - (inv.ultimoAtaqueMelee || 0) > CONFIG.INVOCADOR.ATTACK_COOLDOWN_MELEE;
        if (!puedeAtacarMelee && dist < CONFIG.INVOCADOR.CAST_RANGE && ahora - inv.attackCooldown > CONFIG.INVOCADOR.ATTACK_COOLDOWN) {
            const propios = esqueletos.filter(e => e.isAlive && e.ownerId === inv.id);
            if (propios.length < CONFIG.INVOCADOR.MAX_SKELETONS) {
                inv.attackCooldown = ahora;
                inv.atacandoHechizo = true;
                if (Math.abs(dx) > Math.abs(dy)) inv.dir = dx > 0 ? 'right' : 'left'; else inv.dir = dy > 0 ? 'down' : 'up';
                io.emit('invocadorAttack', { id: inv.id, dir: inv.dir });
                setTimeout(() => { invocarEsqueletosDelInvocador(inv.id); inv.atacandoHechizo = false; }, 700);
                return;
            }
        }
        if (dist < CONFIG.INVOCADOR.SAFE_DISTANCE) {
            if (puedeAtacarMelee) {
                inv.ultimoAtaqueMelee = ahora;
                inv.atacandoMelee = true;
                if (Math.abs(dx) > Math.abs(dy)) inv.dir = dx > 0 ? 'right' : 'left'; else inv.dir = dy > 0 ? 'down' : 'up';
                io.emit('invocadorAttackMelee', { id: inv.id, dir: inv.dir });
                const jugadorRef = jugadorCercano;
                const esGuardiaRef = jugadorRef && jugadorRef.id && String(jugadorRef.id).indexOf('guardia_') === 0;
                setTimeout(() => {
                    const objetivoSigueVivo = esGuardiaRef ? (jugadorRef && jugadorRef.estado !== 'DEAD' && jugadorRef.hp > 0) : (jugadorRef && jugadorRef.isAlive);
                    if (!inv.isAlive || !objetivoSigueVivo) { inv.atacandoMelee = false; return; }
                    if (jugadorEnAlcanceMeleeInvocador(inv, jugadorRef)) {
                        if (inv.cegueraHasta && inv.cegueraHasta > Date.now()) { inv.atacandoMelee = false; return; }
                        if (esGuardiaRef) {
                            const guardiaObj = guardiasNPC.guardias.find(g => g.id === jugadorRef.id) || jugadorRef;
                            const danoFinal = Math.max(1, Math.floor(reducirDanioPorMaldicion(inv, CONFIG.INVOCADOR.ATTACK_DAMAGE) * multZonaDificultad(inv.x, inv.y, 'principal')));
                            guardiasNPC.danarGuardia(guardiaObj, danoFinal, inv.id);
                            io.emit('invocadorAttackHit', { targetId: guardiaObj.id, damage: danoFinal, x: guardiaObj.x, y: guardiaObj.y });
                            inv.atacandoMelee = false;
                            return;
                        }
                        if (jugadorRef.esClonIlusionista) { const df = daniarClonIlusionista(jugadorRef.id, Math.floor(reducirDanioPorMaldicion(inv, CONFIG.INVOCADOR.ATTACK_DAMAGE) * multZonaDificultad(inv.x, inv.y, 'principal'))); io.emit('invocadorAttackHit', { targetId: jugadorRef.id, damage: df, x: jugadorRef.x, y: jugadorRef.y }); inv.atacandoMelee = false; return; }
                        const jObj = players[jugadorRef.id];
                        const evEcoInv = ecoEvasivoBonus(jugadorRef.id);
                        if ((jObj && jObj.stats && jObj.stats.destreza > 0) || evEcoInv > 0) { const esquiva = (jObj && jObj.stats && jObj.stats.destreza > 0 ? 5 + (jObj.stats.destreza || 0) : 0) + evEcoInv; if (Math.random() * 100 < esquiva) { io.to(jugadorRef.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: '¡Esquivaste el ataque del invocador!' }); inv.atacandoMelee = false; return; } }
                        const damage = Math.floor(reducirDanioPorMaldicion(inv, CONFIG.INVOCADOR.ATTACK_DAMAGE) * multZonaDificultad(inv.x, inv.y, 'principal'));
                        if (jugadorRef.esLoboAliado) {
                            const danoFinal = daniarLobo(jugadorRef.id, damage, 'fisico', null, inv.id);
                            io.emit('invocadorAttackHit', { targetId: jugadorRef.id, damage: danoFinal, x: jugadorRef.x, y: jugadorRef.y });
                            inv.atacandoMelee = false;
                            return;
                        }
                        if (jugadorRef.esDragon) {
                            if (dragonEnElAire(jugadorRef.id)) { inv.atacandoMelee = false; return; }
                            const danoFinal = dragonNPC.daniarDragon(jugadorRef.id, damage, 'fisico', null, inv.id);
                            io.emit('invocadorAttackHit', { targetId: jugadorRef.id, damage: danoFinal, x: jugadorRef.x, y: jugadorRef.y });
                            inv.atacandoMelee = false;
                            return;
                        }
                        if (jugadorRef.esElementalInvocado) {
                            const danoFinal = daniarObjetivoElemental(jugadorRef, damage, null, inv.id);
                            io.emit('invocadorAttackHit', { targetId: jugadorRef.id, damage: danoFinal, x: jugadorRef.x, y: jugadorRef.y });
                            inv.atacandoMelee = false;
                            return;
                        }
                        const danoFinal = calcularDanoFinal(jugadorRef.id, damage, 'fisico', null, inv.id);
                        if (angelBloqueaDano(jugadorRef.id)) { io.emit('angelAbsorbe', { jugadorId: jugadorRef.id, x: jugadorRef.x, y: jugadorRef.y }); inv.atacandoMelee = false; return; }
jugadorRef.hp = Math.max(0, jugadorRef.hp - danoFinal);
emitirStatsJugador(jugadorRef.id);
io.emit('invocadorAttackHit', { targetId: jugadorRef.id, damage: danoFinal, x: jugadorRef.x, y: jugadorRef.y });
intentarMaldicionDesdeEnemigo(jugadorRef.id, 'invocador');
                        if (jugadorRef.hp <= 0) { jugadorRef.isAlive = false; io.emit('playerDeath', { id: jugadorRef.id, name: jugadorRef.name }); setTimeout(() => revivirJugador(jugadorRef.id), CONFIG.PLAYER.RESPAWN_TIME); }
                    }
                    inv.atacandoMelee = false;
                }, 400);
                return;
            }
            const moveX = -(dx / dist) * CONFIG.INVOCADOR.SPEED, moveY = -(dy / dist) * CONFIG.INVOCADOR.SPEED;
            const newX = Math.min(Math.max(inv.x + moveX, 50), 2950), newY = Math.min(Math.max(inv.y + moveY, 50), 2950);
            if (!colisionaConObjeto(newX, newY, 30)) { inv.x = newX; inv.y = newY; }
            if (Math.abs(dx) > Math.abs(dy)) inv.dir = dx > 0 ? 'left' : 'right'; else inv.dir = dy > 0 ? 'up' : 'down';
            if (!inv.atacandoMelee) io.emit('invocadorMoved', { id: inv.id, x: inv.x, y: inv.y, dir: inv.dir, isMoving: true, estado: 'alejarse' });
        } else if (dist > CONFIG.INVOCADOR.CAST_RANGE) {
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
        if (inv.furiaActiva && ahora >= inv.furiaFin) { desactivarFuriaInvocador(inv.id); }
    });
}, 150);

// ═══════════════════════════════════════════════════════════════
// ═══ NUEVO: INTERVALO DE DETECCIÓN DE ATAQUES A PILARES ═══
// ═══════════════════════════════════════════════════════════════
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

// ═══════════════════════════════════════════════════════════════
// ═══ FIN PARTE 2/3 — SERVIDOR ═══
// ═══════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════
// ═══ PARTE 3/3 — SERVIDOR: CONEXIONES, EVENTOS, CIERRE ═══
// ═══════════════════════════════════════════════════════════════

io.on('connection', (socket) => {
    console.log('Cliente conectado:', socket.id);
    socket.on('sincronizarTiempoMundo', (responder) => {
        if (typeof responder === 'function') responder(Date.now());
    });
    socket.emit('zonasDificultad', { zonas: resumenZonasDificultad() });
    socket.on('solicitarZonasDificultad', () => socket.emit('zonasDificultad', { zonas: resumenZonasDificultad() }));
    socket.on('solicitarElementalesInvocados', () => {
        for (const el of elementalesInvocados.values()) socket.emit('elementalInvocadoNew', datosElementalInvocado(el));
    });
    skillCooldowns[socket.id] = { furiaNecrotica: 0 };
    jugadoresEnMapa[socket.id] = 'principal';

    // ═══ Sincronizar nivel cliente → server ═══
    socket.on('sincronizarNivel', (data) => {
        const j = players[socket.id];
        if (!j) return;

        const nivelCliente = parseInt(data.level) || 1;
        const nivelServer = parseInt(j.level) || 1;

        // Solo actualizar si el cliente tiene un nivel MÁS ALTO
        if (nivelCliente > nivelServer) {
            j.level = nivelCliente;
            j.exp = parseInt(data.exp) || 0;
        }

        // Sincronizar stats (puntosDisponibles, puntosEspecialidad, especialidades, academia, etc.)
        if (data.stats && typeof data.stats === 'object') {
            const statsRecibidos = data.stats;
            for (let k in statsRecibidos) {
                const val = statsRecibidos[k];

                // Los puntos SIN GASTAR no deben acumularse con Math.max: al asignarlos a un
                // atributo (fuerza, etc.) el valor BAJA, y el server debe reflejarlo. Si usábamos
                // Math.max quedaba "pegado" el valor más alto histórico y al reconectar reaparecían
                // puntos ya invertidos. El cliente es la fuente de verdad de estos contadores.
                if (k === 'puntos' || k === 'puntosDisponibles') {
                    const p = Math.max(0, Math.floor(Number(val) || 0));
                    j.stats.puntos = p;
                    j.stats.puntosDisponibles = p;
                    continue;
                }
                if (k === 'puntosEspecialidad') {
                    j.stats.puntosEspecialidad = Math.max(0, Math.floor(Number(val) || 0));
                    continue;
                }

                // ─── Campos numericos simples (especialidades, atributos) ───
                if (typeof val === 'number' && !isNaN(val)) {
                    j.stats[k] = Math.max(j.stats[k] || 0, val);
                }

                // ─── Academia (objeto anidado) ───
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

    // ═══ Sincronizar especialidades cliente → server ═══
    socket.on('sincronizarEspecialidades', (data) => {
        const j = players[socket.id];
        if (!j) {
            console.log('[sincronizarEspecialidades] Jugador NO existe:', socket.id);
            return;
        }
        if (!j.stats) j.stats = {};

        const especialidades = ['fe', 'juicio', 'plegarias', 'templanza', 'angel', 'atqLuz', 'bendito',
                                'corte', 'regeneracion', 'destreza', 'virtuoso', 'brutalidad', 'actoFugaz',
                                'sacrificio', 'furia', 'critico', 'legion',
                                'atqFuego', 'atqAgua', 'atqViento', 'atqTierra', 'atqRayo', 'atqLuz', 'atqOscuridad',
                                'defFuego', 'defAgua', 'defViento', 'defRayo', 'defLuz', 'defOscuridad',
                                'maestroSenuelos', 'hipnotizador', 'tejedorSombras', 'embaucador', 'arquitectoEspejismos', 'sombra'];

        especialidades.forEach(stat => {
            if (data[stat] !== undefined) {
                j.stats[stat] = Math.max(0, parseInt(data[stat]) || 0);
            }
        });

        console.log('[sincronizarEspecialidades] Stats actualizados:', {
            fe: j.stats.fe, juicio: j.stats.juicio, plegarias: j.stats.plegarias
        });
    });

    // ═══ Sincronizar mana cliente → server ═══
    socket.on('sincronizarMana', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const manaCliente = parseInt(data.mana);
        if (isNaN(manaCliente)) return;
        // El cliente es la fuente de verdad del GASTO de mana (skills que se pagan locales)
        j.mana = Math.max(0, Math.min(j.maxMana || 100, manaCliente));
    });

    // ═══ Sincronizar aguante (skills que lo consumen en el cliente) ═══
    socket.on('sincronizarAguante', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const aguanteCliente = parseInt(data.aguante);
        if (!isNaN(aguanteCliente)) {
            j.aguante = Math.max(0, Math.min(j.maxAguante || 100, aguanteCliente));
        }
    });

    // ═══ BUFFS: pedir buffs activos ═══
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
        console.log(`Buffs activos de ${j.name}:`, JSON.stringify(activos));
        socket.emit('buffsActivos', activos);
    });

    // ═══ EMISIONES INICIALES ═══

    // ═══ BUFFS: pedir buffs activos ═══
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
        console.log(`Buffs activos de ${j.name}:`, JSON.stringify(activos));
        socket.emit('buffsActivos', activos);
    });

    // ═══ EMISIONES INICIALES ═══
    socket.emit('rocasIniciales', rocas);
    socket.emit('minasIniciales', minas);
    socket.emit('esqueletosIniciales', esqueletos.filter(e => e.isAlive === true));
    socket.emit('currentPlayers', anotarFarolJugadores(players));
    // Snapshot completo de todos los jugadores ya conectados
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
            isAlive: players[id].isAlive,
            farol: jugadorTieneFarolServer(id)
        });
    }
});
    socket.emit('demonlordState', { hp: demonlord.hp, maxHp: demonlord.maxHp, isAlive: demonlord.isAlive, x: demonlord.x, y: demonlord.y, dir: demonlord.dir });
    cofres.forEach(cf => socket.emit('cofreEstado', datosCofre(cf)));
    socket.emit('navidadEstado', estadoNavidadSocket(socket.id));
    socket.emit('invocadoresIniciales', invocadores);
    // ═══ NUEVO: EMISIONES DE LIGAS ═══
    // (los pilares se envian dentro de newPlayer, despues de crear el jugador)
    socket.emit('ligasIniciales', { ligas: obtenerRankingLigas() });

    socket.on('verificarNombre', (data, callback) => {
    if (!data || !data.nombre) { if (callback) callback({ existe: false }); return; }
    const nombre = String(data.nombre).trim();
    const nombreLower = nombre.toLowerCase();
    const existe =
        Object.values(players).some(p => p && p.name && p.name.toLowerCase() === nombreLower) ||
        Object.keys(inventariosJugadores).some(sid => {
            const inv = inventariosJugadores[sid];
            return inv && inv._nombreJugador && inv._nombreJugador.toLowerCase() === nombreLower;
        }) ||
        Object.keys(academiaPersistencia).some(k => k.toLowerCase() === nombreLower) ||
        Object.keys(baulesJugadores).some(k => k.toLowerCase() === nombreLower) ||
        Object.values(ligas).some(l => l && Array.isArray(l.miembrosNombres) &&
            l.miembrosNombres.some(n => n && n.toLowerCase() === nombreLower)) ||
        pilares.some(p => p && p.duenoNombre && p.duenoNombre.toLowerCase() === nombreLower);
    if (callback) callback({ existe: existe, nombre: nombre });
});

socket.on('newPlayer', (d) => { console.log('[SERVER newPlayer] esPartidaNueva =', d.esPartidaNueva, '| nombre =', d.name);
    
        // ═══ BLOQUEO DE NOMBRES DUPLICADOS (solo en creación de personaje nuevo) ═══
        if (d.esPartidaNueva && d.name) {
            const nombreNuevo = String(d.name).trim();
            const nombreNuevoLower = nombreNuevo.toLowerCase();

            // Solo se bloquea si el nombre lo usa un jugador CONECTADO (no se pisan personajes activos)
            const enUsoPorConectado =
                Object.values(players).some(p => p && p.name && p.name.toLowerCase() === nombreNuevoLower && p.id !== socket.id);

            if (enUsoPorConectado) {
                console.log(`[BLOQUEO] Nombre "${nombreNuevo}" en uso por un jugador conectado. Rechazando creacion.`);
                socket.emit('nombreError', `El nombre "${nombreNuevo}" ya esta en uso. Elegi otro.`);
                return;
            }

            // Partida nueva: purgar TODO rastro previo de ese nombre para arrancar de cero absoluto
            const purgado = purgarPersistenciaNombre(nombreNuevo, true);
            console.log(`[PARTIDA NUEVA] "${nombreNuevo}" - registros previos purgados: ${purgado}`);
        }
    // ═══ FIN BLOQUEO / PARTIDA NUEVA ═══
    const bs = CONFIG.PLAYER.BASE_STATS[d.class] || CONFIG.PLAYER.BASE_STATS.warrior;
    let atq = 15, hpInicial = 500;
    if (d.className === 'BARBARO') { atq = 80; hpInicial = 800; }
    else if (d.className === 'CABALLERO') { atq = 50; hpInicial = 500; }
    else if (d.className === 'WARRIOR') { atq = 50; hpInicial = 500; }
    else if (d.className === 'MAGO') { atq = 15; hpInicial = 300; }
    else if (d.className === 'NECROMANCER') { atq = 15; hpInicial = 300; }
    else if (d.className === 'CLERIGO') { atq = 40; hpInicial = 500; }
    else if (d.className === 'ILUSIONISTA') { atq = 22; hpInicial = 420; }

    // FIX: sumar bonus de academia al HP inicial (SOLO si NO es partida nueva)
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
            atqFuego: 0, atqAgua: 0, atqViento: 0, atqTierra: 0, atqLuz: 0, atqRayo: 0, atqOscuridad: 0, juicio: 0, templanza: 0, fe: 0, angel: 0, plegarias: 0,
            maestroSenuelos: 0, hipnotizador: 0, tejedorSombras: 0, embaucador: 0, arquitectoEspejismos: 0,
        },
        minerales: {},
        equipamiento: { cabeza: null, pecho: null, piernas: null, pies: null, arma: null, escudo: null, ring1: null, ring2: null, collar: null },
        mana: bs.mana || 100, maxMana: bs.mana || 100,
        esqueletosSummon: 0,
        skillsEquipadas: d.className === 'NECROMANCER' ? ['levantar_muerto', 'furia_necrotica', 'ataque_distancia'] : (d.className === 'MAGO' ? ['fireball'] : (d.className === 'ILUSIONISTA' ? ['acorde_espejo', 'nana_profunda', 'cuerda_psiquica'] : [])),
        attackSpeedModifier: bs.attackSpeed || 1.0,
        baseDamage: bs.baseDamage || 50,
        ataqueFisico: atq,
contraGolpeContador: 0, contraGolpeDanioAcumulado: 0, contraGolpeCargado: false, contraGolpeBonus: 0,
// ═══ NUEVO: estado del Ángel ═══
angelInmuneHasta: 0,
angelUltimoUso: 0,
    // ═══ NUEVO: ACADEMIA ═══
    cristanite: 0,
    academia: {
        oro: 0,
        hp: 0,
        atkFis: 0,
        atkMag: 0,
        defFis: 0,
        defMag: 0
    },
    magiaElegida: null,
    honor: 0,
    esqueletosMatados: 0
};
    jugadoresEnMapa[socket.id] = 'principal';

    // ═══ FIX INVENTARIO: migrar inventario huerfano por nombre ═══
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

    socket.emit('baulEstado', obtenerEstadoBaulParaCliente(d.name));
    if (!inventariosJugadores[socket.id].materiales) {
        inventariosJugadores[socket.id].materiales = {};
    }
    socket.emit('inventarioCompleto', inventariosJugadores[socket.id]);

    // ═══ DRAGÓN BEBÉ + INCUBACIÓN DEL HUEVO ═══
    try {
        const _invDragon = inventariosJugadores[socket.id];
        if (_invDragon) {
            // La incubación solo avanza en línea: reiniciar el tick para no
            // acreditar el tiempo que el jugador estuvo desconectado.
            if (_invDragon.incuubacionHuevo && typeof _invDragon.incuubacionHuevo === 'object') {
                _invDragon.incuubacionHuevo._ultimoTick = Date.now();
                const _huevoEq = (_invDragon.equipamiento || {}).huevo;
                const _itemHuevo = _huevoEq && (_invDragon.items || []).find(it => it && it.id === _huevoEq);
                const _esHuevo = _itemHuevo && (_itemHuevo.idBase === 'huevodedragon' || _itemHuevo.tipo === 'huevo');
                if (_esHuevo && !_invDragon.tieneDragonBebe) emitirEstadoIncubacion(socket.id, true);
                else socket.emit('incubacionHuevo', { activo: false });
            } else {
                socket.emit('incubacionHuevo', { activo: false });
            }
            if (_invDragon.tieneDragonBebe) dragonNPC.crearDragon(socket.id);
            // Dragones debug persistentes: si el jugador los activó con debugTodosDragones,
            // vuelven a aparecer solos al reconectar (no reemplazan al dragón real).
            if (_invDragon.dragonesDebug) dragonNPC.crearDragonesDebug(socket.id);
        }
    } catch (e) { console.error('[DRAGON] Error al conectar:', e.message); }
    // ═══ FIN DRAGÓN ═══

    // ═══ FIX: emitir newPlayer UNA sola vez ═══
    players[socket.id].farol = jugadorTieneFarolServer(socket.id);
    io.emit('newPlayer', players[socket.id]);

    // FIX: Reemitir ranking a todos cuando alguien se conecta
    reemitirRanking();

    // ═══════════════════════════════════════════════════════════════
    // SNAPSHOT COMPLETO del jugador recien creado para todos
    //    (garantiza que los demas lo vean en su posicion real)
    // ═══════════════════════════════════════════════════════════════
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
        isAlive: players[socket.id].isAlive,
        armadura: (players[socket.id].equipamiento && players[socket.id].equipamiento.armadura) || null,
        farol: jugadorTieneFarolServer(socket.id)
    });

    // ═══ FIX: enviar pilares DESPUÉS de crear el jugador ═══
    socket.emit('pilaresIniciales', pilares.map(p => ({
        id: p.id, color: p.color, x: p.x, y: p.y,
        hp: p.hp, maxHp: p.maxHp,
        nivelVida: p.nivelVida, nivelDefFisica: p.nivelDefFisica,
        nivelDefMagica: p.nivelDefMagica, nivelBuff: p.nivelBuff,
        duenoId: p.duenoId, duenoLigaId: p.duenoLigaId,
        dueno: p.duenoId, duenoLiga: p.duenoLigaId,
        duenoNombre: p.duenoNombre || (p.duenoId && players[p.duenoId] ? players[p.duenoId].name : null)
    })));

    // ═══ FIX: migrar pilares y ligas DESPUÉS de crear el jugador (SOLO si NO es partida nueva) ═══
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
// ═══ NUEVO: restaurar cristanite, academia, level, exp y stats desde disco ═══
if (!d.esPartidaNueva && academiaPersistencia[d.name]) {
    const guardado = academiaPersistencia[d.name];
    players[socket.id].cristanite = guardado.cristanite || 0;
    players[socket.id].academia = guardado.academia || { oro: 0, hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0 };
    players[socket.id].magiaElegida = guardado.magiaElegida || null;
    // NUEVO: restaurar honor y kills de esqueletos (titulos)
    players[socket.id].honor = guardado.honor || 0;
    players[socket.id].esqueletosMatados = guardado.esqueletosMatados || 0;

    // NUEVO: restaurar nivel y exp
    if (guardado.level && guardado.level > 1) {
        players[socket.id].level = guardado.level;
        players[socket.id].exp = guardado.exp || 0;
    }
    // NUEVO: restaurar stats (puntosDisponibles, puntosEspecialidad, especialidades, etc.)
    if (guardado.stats) {
        for (let k in guardado.stats) {
            if (guardado.stats[k] !== undefined && !isNaN(guardado.stats[k])) {
                players[socket.id].stats[k] = Math.max(players[socket.id].stats[k] || 0, parseInt(guardado.stats[k]) || 0);
            }
        }
    }

    console.log(`Progreso restaurado para ${d.name}: level=${players[socket.id].level}, cristanite=${players[socket.id].cristanite}, techs=`, players[socket.id].academia);

// Recalcular maxHp con bonus de academia + titulo (sin importar si hp tech es 0)
    const bonusAc = aplicarBonusAcademia(socket.id);
    const bonusTituloCon = aplicarBonusTitulo(socket.id);
    players[socket.id].maxHp = (players[socket.id].className === 'BARBARO' ? 800 : (players[socket.id].className === 'MAGO' || players[socket.id].className === 'NECROMANCER' ? 300 : (players[socket.id].className === 'CABALLERO' ? 1000 : 500)))
        + ((players[socket.id].stats.vitalidad || 0) * 10)
        + bonusAc.hp
        + (bonusTituloCon.hp || 0);
    if (players[socket.id].hp > players[socket.id].maxHp) players[socket.id].hp = players[socket.id].maxHp;

    emitirStatsJugador(socket.id);
}

// RECOMPENSAS: recompensa diaria al iniciar sesion + estado del panel
const invJugador = inventariosJugadores[socket.id];
invJugador.items = (invJugador.items || []).map(normalizarBastonHueso3);
if (invJugador.equipamiento) players[socket.id].equipamiento = Object.assign({}, invJugador.equipamiento);
sincronizarElementalInvocado(socket.id);

try {
    if (!players[socket.id]._recompensaSesion) {
        players[socket.id]._recompensaSesion = { inicio: Date.now(), ultimoTick: Date.now(), acumulado: 0, porTiempo: 0 };
    }
    const recLogin = prepararRecompensaLogin(socket.id);
    if (recLogin) console.log(`[RECOMPENSAS] Recompensa diaria disponible para ${d.name}: dia ${recLogin.dia} (pendiente de reclamar)`);
    const estadoRec = estadoRecompensasSocket(socket.id);
    if (estadoRec) socket.emit('recompensasEstado', estadoRec);
} catch(e) {
    console.log('Error al otorgar recompensa de login:', e.message);
}

// ═══ NUEVO: enviar stats completos al cliente (SIEMPRE, con o sin persistencia) ═══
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
    magiaElegida: players[socket.id].magiaElegida,
    honor: players[socket.id].honor || 0,
    esqueletosMatados: players[socket.id].esqueletosMatados || 0
});

// Entregar recompensas semanales pendientes (si quedo en el top 10 estando desconectado)
try { entregarRecompensasPendientes(socket.id, d.name); } catch(e) { console.log('Error recompensas pendientes:', e.message); }

    setTimeout(() => {
        migrarLigasAlReconectar(socket.id);
    }, 1500);

    cofres.forEach(cf => socket.emit('cofreEstado', datosCofre(cf)));
    socket.emit('navidadEstado', estadoNavidadSocket(socket.id));
});
socket.on('guardarMateriales', (data) => {
    console.log(`[guardarMateriales] Recibido de ${socket.id}:`, JSON.stringify(data && data.materiales));
    if (!data || !data.materiales) return;
    const j = players[socket.id];
    if (!j) {
        console.log(`[guardarMateriales] No existe el jugador ${socket.id}`);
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
    console.log(`[guardarMateriales] Guardado. Materiales:`, JSON.stringify(inv.materiales));
});

// ═══ MEJORAR ITEM (pestaña MEJORAR del Mercado) — autoritativo del servidor ═══
socket.on('mejorarItem', (data) => {
    const itemId = data && data.itemId;
    const inv = inventariosJugadores[socket.id];
    if (!itemId || !inv || !Array.isArray(inv.items)) return;
    const item = inv.items.find(i => i && i.id === itemId);
    if (!item) { socket.emit('mensaje', 'Item no encontrado en el inventario'); return; }
    const idBase = item.idBase || item.id || '';
    const info = calcularCostoMejora(idBase);
    if (!info) {
        const raz = obtenerRazonNoMejorable(item.nombre, idBase) || 'No se puede mejorar';
        socket.emit('mensaje', '' + raz);
        return;
    }
    inv.materiales = inv.materiales || {};
    for (const k in info.costo.m) {
        const neces = info.costo.m[k] || 0;
        const tiene = inv.materiales[k] || 0;
        if (tiene < neces) { socket.emit('mensaje', `Faltan materiales: ${k} (tenés ${tiene}/${neces})`); return; }
    }
    // Las gemas se mejoran combinando 2 gemas IDÉNTICAS (misma familia y mismo tier) + oro.
    const cfgMejora = MEJORAS_TABLA[info.familia] || {};
    const esMejoraGema = cfgMejora.tierBase === 0;
    let gemaCompanera = null;
    if (esMejoraGema && (info.costo.gemas || 0) >= 2) {
        gemaCompanera = inv.items.find(i => i && i !== item && i.tipo === 'gema' && (i.idBase || i.id) === idBase);
        if (!gemaCompanera) { socket.emit('mensaje', `Necesitás 2 gemas idénticas (${item.nombre}). Te falta otra igual para combinarlas`); return; }
    }
    const oroItem = inv.items.find(i => i && i.id === 'oro');
    const oroActual = oroItem ? oroItem.cantidad : 0;
    if (oroActual < info.costo.oro) { socket.emit('mensaje', `Oro insuficiente (tenés ${oroActual}, necesitás ${info.costo.oro})`); return; }
    for (const k in info.costo.m) inv.materiales[k] = (inv.materiales[k] || 0) - info.costo.m[k];
    if (gemaCompanera) {
        if ((gemaCompanera.cantidad || 1) > 1) gemaCompanera.cantidad -= 1;
        else { const gi = inv.items.findIndex(i => i && i.id === gemaCompanera.id); if (gi !== -1) inv.items.splice(gi, 1); }
    }
    if (oroItem) {
        oroItem.cantidad -= info.costo.oro;
        if (oroItem.cantidad <= 0) { const idx = inv.items.findIndex(i => i && i.id === 'oro'); if (idx !== -1) inv.items.splice(idx, 1); }
    }
    const d = info.nuevoData;
    item.idBase = info.nuevoId;
    item.nombre = d.nombre;
    item.calidad = d.calidad;
    item.textoVerde = !!d.textoVerde;
    item.textoDorado = !!d.textoDorado;
    item.stats = Object.assign({}, d.stats);
    // Reflejar stats planas que el servidor lee al calcular daño/defensa/mana.
    Object.assign(item, d.stats);
    if (d.efectoEspecial) item.efectoEspecial = d.efectoEspecial;
    if (d.soloCaballero) item.soloCaballero = true;
    if (d.clasePermitida) item.clasePermitida = d.clasePermitida;
    if (d.probEspejo !== undefined) item.probEspejo = d.probEspejo;
    if (d.lootIndicator) item.lootIndicator = d.lootIndicator;
    inv._nombreJugador = (players[socket.id] && players[socket.id].name) || inv._nombreJugador;
    io.to(socket.id).emit('inventarioCompleto', inv);
    io.to(socket.id).emit('materialesActualizados', inv.materiales);
    io.to(socket.id).emit('mensaje', 'MEJORADO a ' + d.nombre);
    console.log(`[mejorarItem] ${socket.id}: ${idBase} -> ${info.nuevoId}`);
});

// ═══ INCRUSTAR GEMA EN ARMADURA (pestaña INCRUSTAR del Mercado) — autoritativo ═══
socket.on('incrustarGema', (data) => {
    const inv = inventariosJugadores[socket.id];
    if (!inv || !Array.isArray(inv.items) || !data) return;
    const itemId = data.itemId || data.armaduraId; // compat
    const item = inv.items.find(i => i && i.id === itemId);
    const gema = inv.items.find(i => i && i.id === data.gemaId);
    if (!item || !esItemGemable(item)) { socket.emit('mensaje', 'Item no encontrado o no admite gemas'); return; }
    if (!gema || gema.tipo !== 'gema') { socket.emit('mensaje', 'Gema no encontrada'); return; }
    const j = players[socket.id];
    if (j && j.equipamiento && Object.values(j.equipamiento).includes(item.id)) { socket.emit('mensaje', 'Desequipa el item antes de incrustar'); return; }
    item.gemas = Array.isArray(item.gemas) ? item.gemas : [];
    const cap = capacidadGemasItem(item);
    if (item.gemas.length >= cap) { socket.emit('mensaje', `El item no tiene ranuras libres (${item.gemas.length}/${cap})`); return; }
    const idGema = gema.idBase || gema.gemaColor || gema.id;
    const defGema = ITEMS_DATA[idGema] || {};
    item.gemas.push({ tipo: idGema, nombre: defGema.nombre || gema.nombre || idGema });
    const idx = inv.items.findIndex(i => i && i.id === gema.id);
    if (idx !== -1) inv.items.splice(idx, 1);
    inv._nombreJugador = (players[socket.id] && players[socket.id].name) || inv._nombreJugador;
    io.to(socket.id).emit('inventarioCompleto', inv);
    io.to(socket.id).emit('mensaje', `Gema incrustada en ${item.nombre} (${item.gemas.length}/${cap})`);
    console.log(`[incrustarGema] ${socket.id}: ${idGema} -> ${item.nombre}`);
});
socket.on('extraerGema', (data) => {
    const inv = inventariosJugadores[socket.id];
    if (!inv || !Array.isArray(inv.items) || !data) return;
    const itemId = data.itemId || data.armaduraId; // compat
    const item = inv.items.find(i => i && i.id === itemId);
    if (!item || !esItemGemable(item) || !Array.isArray(item.gemas)) { socket.emit('mensaje', 'Item no encontrado'); return; }
    const j = players[socket.id];
    if (j && j.equipamiento && Object.values(j.equipamiento).includes(item.id)) { socket.emit('mensaje', 'Desequipa el item antes de extraer'); return; }
    const si = Number(data.socketIndex);
    if (!Number.isInteger(si) || si < 0 || si >= item.gemas.length) { socket.emit('mensaje', 'Ranura no valida'); return; }
    const gema = item.gemas[si];
    const salvar = (data.salvar === 'gema') ? 'gema' : 'item';
    if (salvar === 'gema') {
        const slotLibre = primerSlotLibreInventario(inv.items);
        if (slotLibre === -1) { socket.emit('mensaje', 'Inventario lleno: libera un espacio para salvar la gema'); return; }
        const idGema = gema.tipo || gema.idBase || gema.id;
        const defGema = ITEMS_DATA[idGema] || {};
        const nueva = Object.assign({}, defGema, {
            id: idGema + '_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
            idBase: idGema, tipo: 'gema', nombre: defGema.nombre || gema.nombre || idGema,
            icono: defGema.icono || 'gemstones_red_img', gemaColor: defGema.gemaColor || idGema,
            cantidad: 1, stats: defGema.stats || {}, slot: slotLibre
        });
        item.gemas.splice(si, 1);
        const idxA = inv.items.findIndex(i => i && i.id === item.id);
        if (idxA !== -1) inv.items.splice(idxA, 1);
        inv.items.push(nueva);
        io.to(socket.id).emit('mensaje', `Salvaste la gema (${nueva.nombre})... pero el item se rompio!`);
    } else {
        item.gemas.splice(si, 1);
        io.to(socket.id).emit('mensaje', `Salvaste ${item.nombre}... pero la gema se rompio!`);
    }
    inv._nombreJugador = (players[socket.id] && players[socket.id].name) || inv._nombreJugador;
    io.to(socket.id).emit('inventarioCompleto', inv);
    console.log(`[extraerGema] ${socket.id}: salvo ${salvar} (${item.nombre})`);
});

// COMPRAR SLOT DE GEMA (hasta 4 por item). Costo escala por rareza; legendario duplica.
socket.on('comprarSlotGema', (data) => {
    const inv = inventariosJugadores[socket.id];
    if (!inv || !Array.isArray(inv.items) || !data) return;
    const itemId = data.itemId || data.armaduraId;
    const item = inv.items.find(i => i && i.id === itemId);
    if (!item || !esItemGemable(item)) { socket.emit('mensaje', 'Item no encontrado o no admite gemas'); return; }
    const j = players[socket.id];
    if (j && j.equipamiento && Object.values(j.equipamiento).includes(item.id)) { socket.emit('mensaje', 'Desequipa el item antes de comprar un slot'); return; }
    const cap = capacidadGemasItem(item);
    if (cap >= GEMAS_SLOTS_MAX) { socket.emit('mensaje', `Este item ya tiene el maximo de slots (${GEMAS_SLOTS_MAX})`); return; }
    const info = costoSlotGema(item, cap);
    const oroItem = inv.items.find(i => i && i.id === 'oro');
    const oroActual = oroItem ? (Number(oroItem.cantidad) || 0) : 0;
    if (oroActual < info.costo) { socket.emit('mensaje', `Oro insuficiente (tenes ${oroActual.toLocaleString('es-AR')}, necesitas ${info.costo.toLocaleString('es-AR')})`); return; }
    if (oroItem) {
        oroItem.cantidad = oroActual - info.costo;
        if (oroItem.cantidad <= 0) { const idx = inv.items.findIndex(i => i && i.id === 'oro'); if (idx !== -1) inv.items.splice(idx, 1); }
    }
    item.slotsGemaComprados = Math.max(0, Number(item.slotsGemaComprados) || 0) + 1;
    const nuevaCap = capacidadGemasItem(item);
    inv._nombreJugador = (players[socket.id] && players[socket.id].name) || inv._nombreJugador;
    io.to(socket.id).emit('inventarioCompleto', inv);
    io.to(socket.id).emit('mensaje', `Slot de gema comprado para ${item.nombre} (${nuevaCap}/${GEMAS_SLOTS_MAX}) - ${info.costo.toLocaleString('es-AR')} oro [${info.nombreTier}]`);
    console.log(`[comprarSlotGema] ${socket.id}: ${item.nombre} slot ${nuevaCap}/${GEMAS_SLOTS_MAX} costo=${info.costo}`);
});

    // ═══ BAÚL DE LA CIUDAD (autoritativo + persistencia inmediata en disco) ═══
    function validarAccesoBaul(socketId) {
        const j = players[socketId];
        const inv = inventariosJugadores[socketId];
        if (!j || !j.isAlive || !inv) return null;
        if (mapaDeJugador(socketId) !== 'principal') {
            socket.emit('mensaje', 'El baúl está en la ciudad');
            return null;
        }
        if (Math.hypot((j.x || 0) - BAUL_CIUDAD.x, (j.y || 0) - BAUL_CIUDAD.y) > 130) {
            socket.emit('mensaje', 'Acércate más al baúl');
            return null;
        }
        if (!Array.isArray(inv.items)) inv.items = [];
        inv._nombreJugador = j.name;
        const baul = obtenerBaulJugador(j.name);
        if (!baul) return null;
        return { j, inv, baul };
    }

    socket.on('solicitarBaul', () => {
        const j = players[socket.id];
        if (!j || !j.name) return;
        socket.emit('baulEstado', obtenerEstadoBaulParaCliente(j.name));
    });

    socket.on('baulDesbloquear', () => {
        const ctx = validarAccesoBaul(socket.id);
        if (!ctx) return;
        const { j, inv, baul } = ctx;
        if (baul.slotsDesbloqueados >= BAUL_SLOTS_MAX) {
            socket.emit('mensaje', 'Ya tenés todos los slots del baúl desbloqueados');
            socket.emit('baulEstado', obtenerEstadoBaulParaCliente(j.name));
            return;
        }
        const oroTotal = inv.items.reduce((acc, it) => acc + (it && it.id === 'oro' ? (Number(it.cantidad) || 0) : 0), 0);
        if (oroTotal < BAUL_COSTO_DESBLOQUEO) {
            socket.emit('mensaje', `Necesitás ${BAUL_COSTO_DESBLOQUEO.toLocaleString('es-AR')} de oro para destrabar +${BAUL_SLOTS_EXTRA} slots`);
            return;
        }
        let restante = BAUL_COSTO_DESBLOQUEO;
        for (let i = inv.items.length - 1; i >= 0 && restante > 0; i--) {
            const it = inv.items[i];
            if (!it || it.id !== 'oro') continue;
            const cant = Number(it.cantidad) || 0;
            const descontar = Math.min(cant, restante);
            it.cantidad = cant - descontar;
            restante -= descontar;
            if (it.cantidad <= 0) inv.items.splice(i, 1);
        }
        baul.slotsDesbloqueados = Math.min(BAUL_SLOTS_MAX, baul.slotsDesbloqueados + BAUL_SLOTS_EXTRA);
        guardarBaules();
        try { guardarInventariosAtomico(); } catch (e) {}
        socket.emit('inventarioCompleto', Object.assign({}, inv, { _forzarSync: true }));
        socket.emit('baulEstado', obtenerEstadoBaulParaCliente(j.name));
        socket.emit('mensaje', `¡Destrabaste +${BAUL_SLOTS_EXTRA} slots del baúl! (${baul.slotsDesbloqueados}/${BAUL_SLOTS_MAX})`);
        console.log(`[BAÚL] ${j.name} desbloqueó +${BAUL_SLOTS_EXTRA} slots (${baul.slotsDesbloqueados}/${BAUL_SLOTS_MAX})`);
    });

    socket.on('baulDepositar', (data) => {
        const ctx = validarAccesoBaul(socket.id);
        if (!ctx || !data) return;
        const { j, inv, baul } = ctx;
        const invSlot = Number(data.inventarioSlot);
        if (!Number.isInteger(invSlot) || invSlot < 0 || invSlot >= 36) return;
        const idxInv = inv.items.findIndex(it => it && it.slot === invSlot);
        if (idxInv === -1) return;
        const itemInv = inv.items[idxInv];
        if (itemEquipadoEnJugador(j, itemInv.id)) {
            socket.emit('mensaje', 'Desequipa el ítem antes de guardarlo en el baúl');
            return;
        }
        const tieneDestino = data.destinoBaulSlot !== undefined && data.destinoBaulSlot !== null;
        if (tieneDestino) {
            const destSlot = Number(data.destinoBaulSlot);
            if (!Number.isInteger(destSlot) || destSlot < 0 || destSlot >= BAUL_SLOTS_MAX) return;
            if (destSlot >= baul.slotsDesbloqueados) {
                socket.emit('mensaje', `Slot bloqueado. Destrabá +${BAUL_SLOTS_EXTRA} slots por ${BAUL_COSTO_DESBLOQUEO.toLocaleString('es-AR')} oro`);
                return;
            }
            const idxBaul = baul.items.findIndex(it => it && it.slot === destSlot);
            if (idxBaul === -1) {
                inv.items.splice(idxInv, 1);
                baul.items.push(clonarItemParaSlot(itemInv, destSlot));
            } else {
                const itemBaul = baul.items[idxBaul];
                if (esItemApilableBaul(itemInv) && itemBaul.id === itemInv.id && itemBaul.tipo === itemInv.tipo) {
                    const espacio = BAUL_MAX_STACK - (Number(itemBaul.cantidad) || 0);
                    if (espacio <= 0) {
                        socket.emit('mensaje', 'Ese stack del baúl está al máximo');
                        return;
                    }
                    const mover = Math.min(Number(itemInv.cantidad) || 1, espacio);
                    itemBaul.cantidad = (Number(itemBaul.cantidad) || 0) + mover;
                    itemInv.cantidad = (Number(itemInv.cantidad) || 1) - mover;
                    if (itemInv.cantidad <= 0) inv.items.splice(idxInv, 1);
                } else {
                    inv.items[idxInv] = clonarItemParaSlot(itemBaul, invSlot);
                    baul.items[idxBaul] = clonarItemParaSlot(itemInv, destSlot);
                }
            }
        } else {
            let restante = Number(itemInv.cantidad) || 1;
            const cantInicial = restante;
            if (esItemApilableBaul(itemInv)) {
                for (let k = 0; k < baul.items.length && restante > 0; k++) {
                    const bIt = baul.items[k];
                    if (bIt && bIt.slot < baul.slotsDesbloqueados && bIt.id === itemInv.id && bIt.tipo === itemInv.tipo) {
                        const espacio = BAUL_MAX_STACK - (Number(bIt.cantidad) || 0);
                        if (espacio > 0) {
                            const mover = Math.min(restante, espacio);
                            bIt.cantidad = (Number(bIt.cantidad) || 0) + mover;
                            restante -= mover;
                        }
                    }
                }
            }
            if (restante > 0) {
                const slotLibre = primerSlotLibreEn(baul.items, baul.slotsDesbloqueados);
                if (slotLibre === -1) {
                    if (restante === cantInicial) {
                        socket.emit('mensaje', 'El baúl está lleno');
                        return;
                    }
                    itemInv.cantidad = restante;
                } else {
                    inv.items.splice(idxInv, 1);
                    const clon = clonarItemParaSlot(itemInv, slotLibre);
                    if (esItemApilableBaul(itemInv)) clon.cantidad = restante;
                    baul.items.push(clon);
                }
            } else {
                inv.items.splice(idxInv, 1);
            }
        }
        guardarBaules();
        try { guardarInventariosAtomico(); } catch (e) {}
        socket.emit('inventarioCompleto', Object.assign({}, inv, { _forzarSync: true }));
        socket.emit('baulEstado', obtenerEstadoBaulParaCliente(j.name));
    });

    socket.on('baulRetirar', (data) => {
        const ctx = validarAccesoBaul(socket.id);
        if (!ctx || !data) return;
        const { j, inv, baul } = ctx;
        const baulSlot = Number(data.baulSlot);
        if (!Number.isInteger(baulSlot) || baulSlot < 0 || baulSlot >= baul.slotsDesbloqueados) return;
        const idxBaul = baul.items.findIndex(it => it && it.slot === baulSlot);
        if (idxBaul === -1) return;
        const itemBaul = baul.items[idxBaul];

        const tieneDestino = data.destinoInvSlot !== undefined && data.destinoInvSlot !== null;
        if (tieneDestino) {
            const destInv = Number(data.destinoInvSlot);
            if (!Number.isInteger(destInv) || destInv < 0 || destInv >= 36) return;
            const idxInv = inv.items.findIndex(it => it && it.slot === destInv);
            if (idxInv === -1) {
                baul.items.splice(idxBaul, 1);
                inv.items.push(clonarItemParaSlot(itemBaul, destInv));
            } else {
                const itemInv = inv.items[idxInv];
                if (itemEquipadoEnJugador(j, itemInv.id)) {
                    socket.emit('mensaje', 'No podés intercambiar con un ítem equipado');
                    return;
                }
                if (esItemApilableBaul(itemBaul) && itemInv.id === itemBaul.id && itemInv.tipo === itemBaul.tipo) {
                    const espacio = BAUL_MAX_STACK - (Number(itemInv.cantidad) || 0);
                    if (espacio <= 0) {
                        socket.emit('mensaje', 'Ese stack del inventario está al máximo');
                        return;
                    }
                    const mover = Math.min(Number(itemBaul.cantidad) || 1, espacio);
                    itemInv.cantidad = (Number(itemInv.cantidad) || 0) + mover;
                    itemBaul.cantidad = (Number(itemBaul.cantidad) || 1) - mover;
                    if (itemBaul.cantidad <= 0) baul.items.splice(idxBaul, 1);
                } else {
                    baul.items[idxBaul] = clonarItemParaSlot(itemInv, baulSlot);
                    inv.items[idxInv] = clonarItemParaSlot(itemBaul, destInv);
                }
            }
        } else {
            let restante = Number(itemBaul.cantidad) || 1;
            const cantInicial = restante;
            if (esItemApilableBaul(itemBaul)) {
                for (let k = 0; k < inv.items.length && restante > 0; k++) {
                    const iIt = inv.items[k];
                    if (iIt && iIt.id === itemBaul.id && iIt.tipo === itemBaul.tipo) {
                        const espacio = BAUL_MAX_STACK - (Number(iIt.cantidad) || 0);
                        if (espacio > 0) {
                            const mover = Math.min(restante, espacio);
                            iIt.cantidad = (Number(iIt.cantidad) || 0) + mover;
                            restante -= mover;
                        }
                    }
                }
            }
            if (restante > 0) {
                const slotLibre = primerSlotLibreInventario(inv.items);
                if (slotLibre === -1) {
                    if (restante === cantInicial) {
                        socket.emit('mensaje', 'Tu inventario está lleno');
                        return;
                    }
                    itemBaul.cantidad = restante;
                } else {
                    baul.items.splice(idxBaul, 1);
                    const clon = clonarItemParaSlot(itemBaul, slotLibre);
                    if (esItemApilableBaul(itemBaul)) clon.cantidad = restante;
                    inv.items.push(clon);
                }
            } else {
                baul.items.splice(idxBaul, 1);
            }
        }
        guardarBaules();
        try { guardarInventariosAtomico(); } catch (e) {}
        socket.emit('inventarioCompleto', Object.assign({}, inv, { _forzarSync: true }));
        socket.emit('baulEstado', obtenerEstadoBaulParaCliente(j.name));
    });

    socket.on('baulReordenar', (data) => {
        const ctx = validarAccesoBaul(socket.id);
        if (!ctx || !data) return;
        const { j, baul } = ctx;
        const desde = Number(data.desdeSlot);
        const hacia = Number(data.haciaSlot);
        if (!Number.isInteger(desde) || !Number.isInteger(hacia) || desde === hacia) return;
        if (desde < 0 || desde >= baul.slotsDesbloqueados || hacia < 0 || hacia >= baul.slotsDesbloqueados) return;
        const idxDesde = baul.items.findIndex(it => it && it.slot === desde);
        if (idxDesde === -1) return;
        const idxHacia = baul.items.findIndex(it => it && it.slot === hacia);
        if (idxHacia === -1) {
            baul.items[idxDesde].slot = hacia;
        } else {
            const a = baul.items[idxDesde], b = baul.items[idxHacia];
            if (esItemApilableBaul(a) && a.id === b.id && a.tipo === b.tipo) {
                const espacio = BAUL_MAX_STACK - (Number(b.cantidad) || 0);
                const mover = Math.min(Number(a.cantidad) || 1, Math.max(0, espacio));
                if (mover > 0) {
                    b.cantidad = (Number(b.cantidad) || 0) + mover;
                    a.cantidad = (Number(a.cantidad) || 1) - mover;
                    if (a.cantidad <= 0) baul.items.splice(idxDesde, 1);
                }
            } else {
                a.slot = hacia;
                b.slot = desde;
            }
        }
        guardarBaules();
        socket.emit('baulEstado', obtenerEstadoBaulParaCliente(j.name));
    });

socket.on('solicitarInventarioCompleto', () => {
        if (inventariosJugadores[socket.id]) socket.emit('inventarioCompleto', inventariosJugadores[socket.id]);
        else {
            inventariosJugadores[socket.id] = { items: [{ id: 'pocion_1', tipo: 'pocion', nombre: 'Pocion de Vida', icono: 'pocion_img', cantidad: 2, slot: 0 }], equipamiento: {} };
            socket.emit('inventarioCompleto', inventariosJugadores[socket.id]);
        }
    });

    socket.on('solicitarRecompensas', () => {
        prepararRecompensaLogin(socket.id);   // genera la recompensa del día real (hora Argentina) si corresponde
        const estado = estadoRecompensasSocket(socket.id);
        if (estado) socket.emit('recompensasEstado', estado);
    });

    socket.on('reclamarRecompensaLogin', () => {
        const resultado = reclamarRecompensaLogin(socket.id);
        if (resultado.error) {
            socket.emit('mensaje', resultado.error === 'inventario_lleno'
                ? 'Inventario lleno. Vacía un espacio para reclamar la recompensa.'
                : 'No tienes una recompensa diaria disponible.');
            return;
        }
        socket.emit('inventarioCompleto', inventariosJugadores[socket.id]);
        socket.emit('recompensaLogin', resultado);
        const navEstado = estadoNavidadSocket(socket.id);
        if (navEstado) socket.emit('navidadEstado', navEstado);
        // Entrega directa al inventario del jugador de las legendarias finales
        if (resultado.navidadFinal && Array.isArray(resultado.navidadFinal.legendarios)) {
            resultado.navidadFinal.legendarios.forEach(item => socket.emit('entregarLegendaria', item));
        }
    });

socket.on('actualizarInventario', (data) => {
    const j = players[socket.id];
    if (!j || !data || !inventariosJugadores[socket.id]) return;
    const inv = inventariosJugadores[socket.id];
    const itemsAnteriores = inv.items || [];
    const equipamientoAnterior = inv.equipamiento || {};
    const slots = data.inventarioSlots
        ? data.inventarioSlots.slice(0, 36).map((item, index) => item ? Object.assign(normalizarBastonHueso3(item), { slot: index }) : null).filter(Boolean)
        : itemsAnteriores;
    const equipamiento = data.equipamiento || equipamientoAnterior;
    if (data.playerHP !== undefined && Number.isFinite(Number(data.playerHP))) j.hp = Math.min(Math.max(0, Number(data.playerHP)), j.maxHp);
    const cambioArma = data.equipamiento && equipamiento.arma !== equipamientoAnterior.arma;
    const cambioAnillo = data.equipamiento && (equipamiento.ring1 !== equipamientoAnterior.ring1 || equipamiento.ring2 !== equipamientoAnterior.ring2);
    if (equipamiento.arma && cambioArma) {
        const error = validarEquipamientoBastonHueso(socket.id, equipamiento, slots, Object.assign({}, j.stats, data.playerStats || {}));
        if (error) {
            inv.items = itemsAnteriores;
            inv.equipamiento = equipamientoAnterior;
            j.equipamiento = equipamientoAnterior;
            socket.emit('mensaje', `${error}`);
            socket.emit('inventarioCompleto', Object.assign({}, inv, { _forzarSync: true }));
            return;
        }
    }
    if (cambioAnillo) {
        const error = validarEquipamientoAnillos(socket.id, equipamiento, slots);
        if (error) {
            inv.items = itemsAnteriores;
            inv.equipamiento = equipamientoAnterior;
            j.equipamiento = equipamientoAnterior;
            socket.emit('mensaje', `${error}`);
            socket.emit('inventarioCompleto', Object.assign({}, inv, { _forzarSync: true }));
            return;
        }
    }
    if (data.inventarioSlots) inv.items = slots;
    // Avisar a los demás si cambió el estado del FAROL (encender/apagar la luz en la noche).
    if (data.inventarioSlots) socket.broadcast.emit('jugadorFarol', { id: socket.id, farol: jugadorTieneFarolServer(socket.id) });
    if (data.playerHP !== undefined && Number.isFinite(Number(data.playerHP))) j.hp = Math.min(Math.max(0, Number(data.playerHP)), j.maxHp);
    if (data.equipamiento) {
        const _huevoCambio = (data.equipamiento.huevo || null) !== (equipamientoAnterior.huevo || null);
        inv.equipamiento = Object.assign({}, data.equipamiento);
        j.equipamiento = Object.assign({}, data.equipamiento);
        // Huevo de dragón: procesar incubación ya (no esperar al tick de 15s)
        if (_huevoCambio) setTimeout(procesarIncubacionesHuevo, 50);
    }
    // Al equipar un cuarzo +++ (inmunidad total) se disipa cualquier maldicion activa.
    if (cambioAnillo && j.buffs && j.buffs.maldicion && obtenerResistMaldicionEquipada(socket.id) >= 1) {
        delete j.buffs.maldicion;
        io.to(socket.id).emit('buffExpirado', { buff: 'maldicion' });
        io.to(socket.id).emit('maldicionResistida', { x: Math.round(j.x), y: Math.round(j.y), mapa: mapaDeJugador(socket.id) || 'principal' });
    }
    inv._nombreJugador = j.name;
    if (data.playerStats) {
        console.log(`[actualizarInventario] Materiales conservados:`, JSON.stringify(inventariosJugadores[socket.id].materiales || {}));
        inventariosJugadores[socket.id]._nombreJugador = j.name;
    }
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
        j.stats.atqRayo = Math.max(0, stats.atqRayo || 0);
        j.stats.atqOscuridad = Math.max(0, stats.atqOscuridad || 0);
        j.stats.juicio = Math.max(0, stats.juicio || 0);
        j.stats.templanza = Math.max(0, stats.templanza || 0);
        j.stats.fe = Math.max(0, stats.fe || 0);
        j.stats.angel = Math.max(0, stats.angel || 0);
        j.stats.maestroSenuelos = Math.max(0, stats.maestroSenuelos || 0);
        j.stats.hipnotizador = Math.max(0, stats.hipnotizador || 0);
        j.stats.tejedorSombras = Math.max(0, stats.tejedorSombras || 0);
        j.stats.embaucador = Math.max(0, stats.embaucador || 0);
        j.stats.arquitectoEspejismos = Math.max(0, stats.arquitectoEspejismos || 0);

        // FIX: recalcular maxHp/maxMana con academia y pilar
        recalcularMaxHp(socket.id);
    }
    sincronizarElementalInvocado(socket.id);
    // FIX: Reemitir ranking cuando cambia el equipamiento/stats (afecta poder)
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
        // El cliente puede agrupar varios puntos en un solo mensaje (cantidad) para no saturar.
        let cant = Math.floor(Number(data.cantidad) || 1);
        if (cant < 1) cant = 1;
        if (j.stats[stat] === undefined || isNaN(j.stats[stat])) j.stats[stat] = 0;
        if (tipo === 'basico') {
            cant = Math.min(cant, j.stats.puntosDisponibles, 100 - j.stats[stat]);
            if (cant <= 0) { socket.emit('mensaje', 'No tienes puntos disponibles'); return; }
            j.stats.puntosDisponibles -= cant; j.stats[stat] += cant;
} else if (tipo === 'especialidad') {
    cant = Math.min(cant, j.stats.puntosEspecialidad, TOPE_ESPECIALIDAD - j.stats[stat]);
    if (cant <= 0) { socket.emit('mensaje', 'No tienes puntos de especialidad'); return; }
    j.stats.puntosEspecialidad -= cant; j.stats[stat] += cant;
    // Refrescar la mascota en vivo: Artemisa aporta +1% daño/defensa de mascotas por nivel.
    if (j.className === 'CAZADOR' && stat === 'artemisa') {
        for (const lo of lobosDeJugador(socket.id)) {
            if (!lo.isAlive) continue;
            actualizarStatsLobo(lo);
            emitirLobo(lo, 'loboState');
        }
    }
    // Especialidad Sombra: recalcular vida de los esbirros ya invocados.
    if (stat === 'sombra') {
        for (const esq of esqueletos) {
            if (esq.isAlly && esq.ownerId === socket.id && esq.isAlive) refrescarStatsEsbirro(esq);
        }
    }
}
if (stat === 'vitalidad') {
    recalcularMaxHp(socket.id);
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
        sincronizarElementalInvocado(socket.id);
    });

socket.on('usarPocion', (data) => {
    const j = players[socket.id];
    if (!j) return;
    recalcularMaxHp(socket.id);
    if (data.hpActual !== undefined) j.hp = Math.min(j.maxHp, data.hpActual);
    const hpAntesPocion = j.hp;
    j.hp = Math.min(j.maxHp, j.hp + (data.curacion || 50));
    const realPocion = Math.max(0, j.hp - hpAntesPocion);
    // La poción de vida también cura al lobo: 15% de la vida recuperada por la poción.
    if (realPocion > 0) {
        const lobo = loboPrincipalDe(socket.id);
        if (lobo && lobo.isAlive) curarLobo(lobo.id, Math.floor(realPocion * 0.15));
    }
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

// CAZADOR: usar la skill "lovo" → invoca la mascota lobo.
socket.on('invocarLobo', () => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'CAZADOR') { socket.emit('mensaje', 'Solo el Cazador puede invocar al lobo'); return; }
    const existente = loboPrincipalDe(socket.id);
    if (existente && existente.isAlive) {
        socket.emit('mensaje', 'Tu lobo ya está contigo');
        emitirLobo(existente, 'loboState', socket.id);
        return;
    }
    // No se puede invocar mientras el lobo se está recuperando (murió y su cooldown no terminó)
    if (existente && !existente.isAlive && existente.respawnAt > Date.now()) {
        const restante = Math.max(1, Math.ceil((existente.respawnAt - Date.now()) / 1000));
        socket.emit('mensaje', `Tu lobo se está recuperando (${restante}s)`);
        emitirLobo(existente, 'loboState', socket.id);
        return;
    }
    if (crearLobo(socket.id)) socket.emit('mensaje', 'Lobo invocado. Te protegerá y atacará a tus enemigos.');
});

// Sincronizar lobos existentes al entrar (igual que los elementales invocados)
socket.on('solicitarLobos', () => {
    for (const l of lobosAliados.values()) socket.emit('loboNew', datosLobo(l));
});

socket.on('playerMovement', (data) => {
    let p = players[socket.id];
    if (!p || !p.isAlive) return;

    // Terremoto del dragón de tierra: jugador rival paralizado en el sitio
    if ((p.terremotoParalizadoHasta || 0) > Date.now()) {
        socket.emit('playerMovementBlocked', { x: p.x, y: p.y });
        socket.broadcast.emit('playerMoved', {
            id: socket.id,
            x: Math.round(p.x),
            y: Math.round(p.y),
            dir: p.dir || data.dir,
            isMoving: false,
            hp: p.hp,
            maxHp: p.maxHp,
            mana: p.mana,
            maxMana: p.maxMana,
            timestamp: Date.now(),
            bloqueado: true
        });
        return;
    }
    
    // Bloquear salida del círculo de pilares de espejismo
    const esp = espejismosActivos.get(socket.id);
    if (esp && esp.atrapado) {
        const dentro = posicionEstaDentroDelCirculoDePilares(socket.id, data.x, data.y);
        if (!dentro) {
            socket.emit('playerMovementBlocked', { x: p.x, y: p.y, razon: 'espejismo' });
            socket.broadcast.emit('playerMoved', { 
                id: socket.id, 
                x: p.x, 
                y: p.y, 
                dir: p.dir || data.dir, 
                isMoving: false, 
                hp: p.hp, 
                maxHp: p.maxHp,
                mana: p.mana,
                maxMana: p.maxMana,
                timestamp: data.timestamp, 
                auraVisible: data.auraVisible || false,
                armadura: (p.equipamiento && p.equipamiento.armadura) || null,
                farol: jugadorTieneFarolServer(socket.id),
                bloqueado: true
            });
            return;
        }
    }
    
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

    // ARPA DEL ESPEJO: el espejo-muro sigue al Ilusionista mientras lo sostiene.
    if (p.espejoMuro && p.espejoMuro.activo) {
        const v = dirVectorEspejo(p.dir);
        const nx = Math.round(p.x + v.x * ESPEJO_MURO_DIST);
        const ny = Math.round(p.y + v.y * ESPEJO_MURO_DIST);
        const em = p.espejoMuro;
        if (em.dir !== p.dir || Math.abs(nx - em.x) > 6 || Math.abs(ny - em.y) > 6) {
            em.x = nx; em.y = ny; em.dir = p.dir;
            io.emit('ilusionistaEspejoMuroMover', { jugadorId: socket.id, x: nx, y: ny, dir: p.dir, mapa: em.mapa });
        }
    }
    
    // broadcast: NO re-enviar al que se movio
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
        poseSacrificio: data.poseSacrificio || false,
        armadura: (p.equipamiento && p.equipamiento.armadura) || null,
        farol: jugadorTieneFarolServer(socket.id),
        bloqueado: bloqueado
    });
});
    socket.on('truenoRemoto', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'MAGO' || !data) return;
        const targetX = Number(data.targetX), targetY = Number(data.targetY);
        if (!isFinite(targetX) || !isFinite(targetY)) return;
        const origen = posicionDeJugador(socket.id);
        if (getDistance(origen.x, origen.y, targetX, targetY) > 500) return;
        socket.broadcast.emit('truenoRemoto', { origenX: origen.x, origenY: origen.y, targetX, targetY, mapa: mapaDeJugador(socket.id) });
    });

    // CIUDAD NEVADA (mapa separado del lado del cliente)
    socket.on('cambiarMapa', (data) => {
        const p = players[socket.id];
        if (!p) return;
        const mapa = (data && data.mapa === 'nevado') ? 'nevado' : 'principal';
        const mapaAnterior = mapaDeJugador(socket.id);
        jugadoresEnMapa[socket.id] = mapa;
        cofres.filter(cf => (cf.mapa || 'principal') === mapa).forEach(cf => socket.emit('cofreEstado', datosCofre(cf)));
        if (mapa === 'nevado') {
            if (p.nevadoX === undefined || p.nevadoY === undefined) { p.nevadoX = 1500; p.nevadoY = 2700; }
            socket.emit('nevadoJugadoresIniciales', Object.values(players)
                .filter(j => j.id !== socket.id && mapaDeJugador(j.id) === 'nevado')
                .map(estadoJugadorNevado));
            socket.broadcast.emit('nevadoJugadorEntro', estadoJugadorNevado(p));
            socket.emit('elementalesIniciales', elementales.filter(e => e.isAlive).map(e => ({ id: e.id, x: Math.round(e.x), y: Math.round(e.y), hp: e.hp, maxHp: e.maxHp, dir: e.dir })));
        } else {
            if (mapaAnterior === 'nevado') {
                io.emit('nevadoJugadorSalio', { id: socket.id, mapa: 'principal' });
            }
            p.nevadoX = undefined; p.nevadoY = undefined; p.nevadoDir = undefined;
        }
        const el = elementalesInvocados.get(socket.id);
        if (el) {
            const pos = posicionDeJugador(socket.id);
            el.mapa = mapa;
            el.x = pos.x + 45;
            el.y = pos.y;
            el.targetId = null;
            el.isMoving = false;
            io.emit('elementalInvocadoMoved', { id: el.id, ownerId: socket.id, x: Math.round(el.x), y: Math.round(el.y), dir: el.dir, isMoving: false, mapa });
            io.emit('elementalInvocadoState', datosElementalInvocado(el));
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
        p.nevadoDir = ['Abajo', 'Arriba', 'Izquierda', 'Derecha'].includes(data.dir) ? data.dir : 'Abajo';
        socket.broadcast.emit('nevadoJugadorMovido', {
            id: socket.id,
            x: Math.round(p.nevadoX),
            y: Math.round(p.nevadoY),
            dir: p.nevadoDir,
            isMoving: !!data.isMoving,
            armadura: (p.equipamiento && p.equipamiento.armadura) || null,
            farol: jugadorTieneFarolServer(socket.id),
            mapa: 'nevado'
        });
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
        socket.broadcast.emit('nevadoJugadorAtaque', {
            playerId: socket.id,
            targetId: el.id,
            dir: j.nevadoDir || 'Abajo',
            esSuperCritico: !!data.esSuperCritico,
            mapa: 'nevado'
        });
        const stats = statsTotalesJugador(socket.id);
        let dano = Math.max(1, Math.floor(Number(data.damageBonus) || stats.ataqueFisico || 50));
        if (data.esSuperCritico) dano = Math.floor(dano * 3);
        else if (data.esCritico) dano = Math.floor(dano * 1.5);
        if (j.contraGolpeCargado && j.contraGolpeBonus > 0) {
            dano += j.contraGolpeBonus;
            const pos = posicionDeJugador(socket.id);
            io.emit('contraGolpeActivado', { playerId: socket.id, x: pos.x, y: pos.y, bonus: j.contraGolpeBonus, mapa: 'nevado' });
            io.emit('contraGolpeUsado', { playerId: socket.id, mapa: 'nevado' });
            j.contraGolpeCargado = false;
            j.contraGolpeBonus = 0;
        }
        aplicarDanioElemental(el, socket.id, dano, data.esSuperCritico ? 2 : (!!data.esCritico));
    });

    // CAZADOR (NEVADO): una flecha impactó a un elemental a distancia.
    // La flecha vuela, así que se permite un rango amplio (a diferencia del ataque cuerpo a cuerpo).
    socket.on('flechaHitElemental', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || !data) return;
        if (j.className !== 'CAZADOR') return;
        if ((jugadoresEnMapa[socket.id] || 'principal') !== 'nevado') return;
        const el = elementales.find(e => e.id === data.id && e.isAlive);
        if (!el) return;
        const ahora = Date.now();
        if (data.atravesar) {
            // Flecha Potente: puede golpear a VARIOS enemigos en el mismo disparo.
            // Solo se evita volver a golpear al MISMO enemigo en una ventana corta.
            const clave = socket.id + ':' + data.id;
            if (ahora - (ultimoHitPerforanteNevado.get(clave) || 0) < 120) return;
            if (ultimoHitPerforanteNevado.size > 5000) ultimoHitPerforanteNevado.clear();
            ultimoHitPerforanteNevado.set(clave, ahora);
            ultimoAtaqueElemental.set(socket.id, ahora);
        } else {
            // Piso anti-flood para tiros normales/dobles.
            if (ahora - (ultimoAtaqueElemental.get(socket.id) || 0) < 60) return;
            ultimoAtaqueElemental.set(socket.id, ahora);
        }
        const px = (j.nevadoX !== undefined) ? j.nevadoX : Number(data.x);
        const py = (j.nevadoY !== undefined) ? j.nevadoY : Number(data.y);
        if (!isFinite(px) || !isFinite(py)) return;
        if (getDistance(el.x, el.y, px, py) > 700) return;
        socket.broadcast.emit('nevadoJugadorAtaque', {
            playerId: socket.id,
            targetId: el.id,
            dir: j.nevadoDir || 'Abajo',
            esSuperCritico: false,
            mapa: 'nevado'
        });
        const stats = statsTotalesJugador(socket.id);
        let dano = Math.max(1, Math.floor(Number(data.damageBonus) || stats.ataqueFisico || 50));
        dano = aplicarDanoArtemisa(socket.id, dano);   // pasiva del Cazador
        aplicarDanioElemental(el, socket.id, dano, !!(data.criticoTexto || data.esCritico) ? 1 : false);
        // Efectos de las flechas del Cazador sobre el elemental (independientes del mapa principal).
        if (el.isAlive) {
            if (data.veneno) aplicarVenenoElemental(el, dano, 5000, socket.id);
            if (data.sangrado) aplicarSangradoElemental(el, dano, 5000, socket.id);
            if (data.debilidad) aplicarDebilidadElemental(el, 2000, socket.id);
        }
        intentarApoloCuracion(socket.id);
    });

    socket.on('danarElementalSkill', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || !data) return;
        if ((jugadoresEnMapa[socket.id] || 'principal') !== 'nevado') return;
        const x = Number(data.x), y = Number(data.y);
        if (!isFinite(x) || !isFinite(y)) return;
        const ahora = Date.now();
        if (ahora - (j._ultimoDanioSkillNevado || 0) < 120) return;
        j._ultimoDanioSkillNevado = ahora;
        const px = j.nevadoX !== undefined ? j.nevadoX : 1500;
        const py = j.nevadoY !== undefined ? j.nevadoY : 2700;
        if (getDistance(px, py, x, y) > 650) return;
        const radio = Math.min(300, Math.max(20, Number(data.radio) || 80));
        const dano = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 0)));
        const esCriticoSkill = !!(data.esCritico || data.criticoTexto);
        elementales.forEach(el => {
            if (!el.isAlive || getDistance(x, y, el.x, el.y) > radio) return;
            aplicarDanioElemental(el, socket.id, dano, esCriticoSkill, false, data.elemento || null);
        });
    });

    socket.on('playerAttack', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || mapaDeJugador(socket.id) !== 'principal') return;
        const ahora = Date.now();
        if (ultimoAtaque.get(socket.id) && ahora - ultimoAtaque.get(socket.id) < 100) return;
        ultimoAtaque.set(socket.id, ahora);
        socket.broadcast.emit('playerAttacked', { id: socket.id, dir: j.dir, class: j.class });
const stats = statsTotalesJugador(socket.id);
let danoTotal = data.damageBonus || stats.ataqueFisico;

// ═══ NUEVO: ACADEMIA (ataque) ═══
const bonusAcademiaAtk = aplicarBonusAcademia(socket.id);
danoTotal += bonusAcademiaAtk.atkFis;  // para ataques fisicos
// ═══ NUEVO: Juicio del Clerigo ═══
if (j.className === 'CLERIGO') {
    danoTotal += getValorEspecialidad(socket.id, 'juicio');
}
// ═══ NUEVO: Buff de Oracion ═══
if (j.buffs && j.buffs.oracion && Date.now() < j.buffs.oracion.fin) {
    danoTotal = Math.floor(danoTotal * (1 + j.buffs.oracion.danoBonus));
    console.log(`Oracion aplicada a ${j.name}: +${Math.floor(j.buffs.oracion.danoBonus*100)}% dano`);
}
// ═══ NUEVO: Buff ataque fisico ═══
if (j.buffs && j.buffs.atkFisico && Date.now() < j.buffs.atkFisico.fin) {
    danoTotal = Math.floor(danoTotal * (1 + j.buffs.atkFisico.valor));
    console.log(`Buff atkFisico aplicado a ${j.name}: +${Math.floor(j.buffs.atkFisico.valor*100)}% dano → ${danoTotal}`);
}
// ═══ NUEVO: Buff ataque magico ═══
if (j.buffs && j.buffs.atkMagico && Date.now() < j.buffs.atkMagico.fin) {
    danoTotal = Math.floor(danoTotal * (1 + j.buffs.atkMagico.valor));
    console.log(`Buff atkMagico aplicado a ${j.name}: +${Math.floor(j.buffs.atkMagico.valor*100)}% dano → ${danoTotal}`);
}
        // PASIVAS DE SET DEL ATACANTE (Frenesí, Manos Ligeras, Reflect Momentum).
        danoTotal = aplicarPasivasOfensivasSet(socket.id, danoTotal);
        if (j.contraGolpeCargado && j.contraGolpeBonus > 0) {
            danoTotal += j.contraGolpeBonus;
            io.emit('contraGolpeActivado', { playerId: socket.id, x: j.x, y: j.y, bonus: j.contraGolpeBonus });
            io.emit('contraGolpeUsado', { playerId: socket.id });
            j.contraGolpeCargado = false; j.contraGolpeBonus = 0;
        }
        let hitbox = data.hitbox || { x: j.x - 5, y: j.y - 10, w: 10, h: 22 };
        const espejoPropio = espejismosActivos.get(socket.id);
        if (espejoPropio && espejoPropio.tipo === 'jugador') {
            // El atrapado golpea el espejo más cercano al punto de su ataque.
            const hx = hitbox.x + hitbox.w / 2;
            const hy = hitbox.y + hitbox.h / 2;
            const pilar = pilarMasCercanoEnPunto(socket.id, hx, hy);
            if (pilar) resolverGolpeEsperjismoPropio(socket.id, danoTotal, pilar.index, 'principal', j.dir);
            return;
        }
        let golpeo = false;
        // ILUSIONISTA: la onda sonora del arpa golpea hasta 3 enemigos dentro del area (mismo daño bajo).
        const esIlusionistaAtaque = j.className === 'ILUSIONISTA';
        let hitsIlusionista = 0;
        const MAX_OBJETIVOS_ILUSIONISTA = 3;
        // ═══ NUEVO: ATAQUE A PILARES ═══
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
                despertarSiDuerme(demonlord);
                let _esCritCVDL = false;
                if (j.className === 'ILUSIONISTA' && (j.corteVeladoActivo || jugadorEnSigilo(j))) { dmg = Math.floor(dmg * 2.5); _esCritCVDL = true; j.corteVeladoActivo = false; j.sigiloHasta = 0; io.emit('jugadorSigilo', { id: socket.id, activo: false }); io.emit('ilusionistaTexto', { x: demonlord.x, y: demonlord.y - 60, texto: '¡CORTE VELADO!', color: '#ff66ff', mapa: 'principal' }); }
                if (data.esCritico && !data.criticoTexto && !_esCritCVDL) dmg *= 2;
                const mzDefDLa = multZonaDificultad(demonlord.x, demonlord.y, 'principal'); if (mzDefDLa > 1) dmg = Math.max(1, Math.floor(dmg / mzDefDLa));
                if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - dmg);
                if (!demonlord.attackers) demonlord.attackers = [];
                if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
                io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: dmg, hp: demonlord.hp, esCritico: !!(data.esCritico || data.esSuperCritico), esSuperCritico: !!data.esSuperCritico });
                io.emit('playerAttackHit', { playerId: socket.id, targetId: 'demonlord', hitbox: hitbox, damage: dmg });
                golpeo = true;
                if (esIlusionistaAtaque) hitsIlusionista++;
                if (!(demonlord.hp > 0)) {
                    { const partDL = new Set(demonlord.attackers || []); partDL.add(socket.id); partDL.forEach(a => dropLegendario(a, demonlord.x, demonlord.y, 'demonlord', multZonaDificultad(demonlord.x, demonlord.y, 'principal'))); }
                    for (let i = 0; i < 20; i++) { const ang = (i/20)*Math.PI*2; const dist = 60 + Math.random()*80; io.emit('crearMonedaServidor', { x: demonlord.x + Math.cos(ang)*dist, y: demonlord.y + Math.sin(ang)*dist, cantidad: aplicarOroExtra(socket.id, Math.floor((Math.floor(Math.random()*50)+20) * multZonaDificultad(demonlord.x, demonlord.y, 'principal'))) }); }
                    if (Math.random() < Math.min(0.9, 0.3 * multZonaDificultad(demonlord.x, demonlord.y, 'principal'))) { const rand = Math.random(); if (rand < 0.03) dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_3'); else if (rand < 0.15) dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_2'); else dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_1'); }
                    // LIBROS DE HABILIDAD (chance baja): Libro de Flama y Libro Hell
                    if (Math.random() < Math.min(0.9, 0.03 * multZonaDificultad(demonlord.x, demonlord.y, 'principal'))) dropearItem(demonlord.x+(Math.random()-0.5)*100, demonlord.y+(Math.random()-0.5)*100, 'librodeflama_drop');
                    if (Math.random() < Math.min(0.9, 0.015 * multZonaDificultad(demonlord.x, demonlord.y, 'principal'))) dropearItem(demonlord.x+(Math.random()-0.5)*100, demonlord.y+(Math.random()-0.5)*100, 'librohell_drop');

                    morirDemonlord(socket.id);
                }
            }
        }
        // ═══ PVP: duelo activo — el golpe también puede dañar a un jugador rival ═══
        if (!golpeo) {
            const dIdAtk = jugadorDuelo[socket.id];
            if (dIdAtk && duelosActivos[dIdAtk]) {
                const duelo = duelosActivos[dIdAtk];
                const rivales = duelo.a.has(socket.id) ? [...duelo.b] : [...duelo.a];
                for (const rid of rivales) {
                    const rival = players[rid];
                    if (!rival || !rival.isAlive || mapaDeJugador(rid) !== 'principal') continue;
                    const rivalBody = { x: rival.x - 20, y: rival.y - 20, w: 40, h: 40 };
                    const centroHitbox = { x: hitbox.x + hitbox.w/2, y: hitbox.y + hitbox.h/2 };
                    const centroRival = { x: rival.x, y: rival.y };
                    const dist = Math.hypot(centroHitbox.x - centroRival.x, centroHitbox.y - centroRival.y);
                    if (rectanguloColisiona(hitbox, rivalBody) || dist < 60) {
                        let dmgMelee = Math.floor(Math.max(1, danoTotal));
                        const esCritMelee = data.esSuperCritico ? 2 : (!!(data.esCritico || data.criticoTexto));
                        if (j.className === 'ILUSIONISTA' && (j.corteVeladoActivo || jugadorEnSigilo(j))) { dmgMelee = Math.floor(dmgMelee * 2.5); j.corteVeladoActivo = false; j.sigiloHasta = 0; io.emit('jugadorSigilo', { id: socket.id, activo: false }); io.emit('ilusionistaTexto', { x: rival.x, y: rival.y - 50, texto: '¡CORTE VELADO!', color: '#ff66ff', mapa: 'principal' }); }
                        aplicarDanoDueloJugador(socket.id, rid, dmgMelee, 'fisico', null, esCritMelee >= 1);
                        golpeo = true;
                        break;
                    }
                }
            }
        }
        if (!golpeo || (esIlusionistaAtaque && hitsIlusionista < MAX_OBJETIVOS_ILUSIONISTA)) {
            for (let e of esqueletos) {
                if (e.isAlive && !e.isAlly) {
                    const eBody = { x: e.x - 20, y: e.y - 20, w: 40, h: 40 };
                    if (rectanguloColisiona(hitbox, eBody)) {
                        let _dmgCV = Math.floor(Math.max(1, danoTotal));
                        let _critCV = data.esSuperCritico ? 2 : (!!data.esCritico);
                        if (j.className === 'ILUSIONISTA' && (j.corteVeladoActivo || jugadorEnSigilo(j))) { _dmgCV = Math.floor(_dmgCV * 2.5); _critCV = 2; j.corteVeladoActivo = false; j.sigiloHasta = 0; io.emit('jugadorSigilo', { id: socket.id, activo: false }); io.emit('ilusionistaTexto', { x: e.x, y: e.y - 50, texto: '¡CORTE VELADO!', color: '#ff66ff', mapa: 'principal' }); }
                        daniarEsqueleto(e, socket.id, _dmgCV, null, null, _critCV);
                        io.emit('playerAttackHit', { playerId: socket.id, targetId: e.id, hitbox: hitbox, damage: Math.floor(Math.max(1, danoTotal)) });
                        golpeo = true;
                        if (esIlusionistaAtaque) { hitsIlusionista++; if (hitsIlusionista < MAX_OBJETIVOS_ILUSIONISTA) continue; }
                        break;
                    }
                }
            }
        }
        if (!golpeo || (esIlusionistaAtaque && hitsIlusionista < MAX_OBJETIVOS_ILUSIONISTA)) {
            for (let inv of invocadores) {
                if (inv.isAlive) {
                    // FIX: estaba 10x10 offset (0,+15) -> invisible arriba/abajo del sprite.
                    // Ahora 40x40 centrado en (inv.x, inv.y), igual que los esqueletos.
                    const invBody = { x: inv.x - 20, y: inv.y - 20, w: 40, h: 40 };
                    if (rectanguloColisiona(hitbox, invBody)) {
                        let dmgInv = Math.floor(Math.max(1, danoTotal));
                        if (data.esCritico && !data.criticoTexto) dmgInv *= 2;
                        let esCritInv = data.esSuperCritico ? 2 : (!!data.esCritico);
                        if (j.className === 'ILUSIONISTA' && (j.corteVeladoActivo || jugadorEnSigilo(j))) { dmgInv = Math.floor(dmgInv * 2.5); esCritInv = 2; j.corteVeladoActivo = false; j.sigiloHasta = 0; io.emit('jugadorSigilo', { id: socket.id, activo: false }); io.emit('ilusionistaTexto', { x: inv.x, y: inv.y - 50, texto: '¡CORTE VELADO!', color: '#ff66ff', mapa: 'principal' }); }
                        daniarInvocador(inv.id, dmgInv, socket.id, null, esCritInv);
                        io.emit('playerAttackHit', { playerId: socket.id, targetId: inv.id, hitbox: hitbox, damage: dmgInv });
                        golpeo = true;
                        if (esIlusionistaAtaque) { hitsIlusionista++; if (hitsIlusionista < MAX_OBJETIVOS_ILUSIONISTA) continue; }
                        break;
                    }
                }
            }
        }
        // Anillo de Cura: SOLO cura si el ataque básico IMPACTÓ a un enemigo — si fallas, no cura
        if (golpeo && (j.equipamiento?.ring1 || j.equipamiento?.ring2)) {
            const inv = inventariosJugadores[socket.id];
            const anilloId = j.equipamiento?.ring1 || j.equipamiento?.ring2;
            if (anilloId && inv && inv.items) {
                const anillo = inv.items.find(i => i.id === anilloId);
                if (anillo && (anillo.idBase && anillo.idBase.includes('anillo_cura')) && Math.random() < 0.15) {
                    const CUR_MAP = { anillo_cura_1: 0.05, anillo_cura_2: 0.20, anillo_cura_3: 0.30, anillo_cura_4: 0.45, anillo_cura_5: 0.60 };
                    const curacion = Math.floor(j.maxHp * (CUR_MAP[anillo.idBase] != null ? CUR_MAP[anillo.idBase] : 0.05));
                    if (curacion > 0) {
                        j.hp = Math.min(j.maxHp, j.hp + curacion);
                        emitirStatsJugador(socket.id);
                        // Emitir a todos para que todos vean el texto de curación del anillo
                        io.emit('mostrarTextoCuracion', { x: j.x, y: j.y - 50, texto: `+${curacion}`, color: '#88ff88', size: '20px' });
                    }
                }
            }
        }
        if (!golpeo) { io.emit('playerAttackHit', { playerId: socket.id, targetId: null, hitbox: hitbox, damage: 0 }); }
        
        // ═══ PVP: duelo activo — el ataque melee también puede dañar a un jugador rival ═══
        if (!golpeo) {
            const dIdAtk = jugadorDuelo[socket.id];
            if (dIdAtk && duelosActivos[dIdAtk]) {
                const duelo = duelosActivos[dIdAtk];
                const rivales = duelo.a.has(socket.id) ? [...duelo.b] : [...duelo.a];
                for (const rivId of rivales) {
                    const riv = players[rivId];
                    if (!riv || !riv.isAlive) continue;
                    if (mapaDeJugador(rivId) !== 'principal') continue;
                    const rivBody = { x: riv.x - 20, y: riv.y - 20, w: 40, h: 40 };
                    if (rectanguloColisiona(hitbox, rivBody)) {
                        const esMag = ['MAGO', 'NECROMANCER', 'CLERIGO', 'ILUSIONISTA'].includes(j.className);
                        const critPvP = data.esSuperCritico ? 2 : (!!(data.esCritico || data.criticoTexto));
                        aplicarDanoDueloJugador(socket.id, rivId, danoTotal, esMag ? 'magico' : 'fisico', null, critPvP >= 1);
                        golpeo = true;
                        break;
                    }
                }
            }
        }
    });

    socket.on('esqueletoHit', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || mapaDeJugador(socket.id) !== 'principal') return;
        let danoTotal = data.damageBonus || 0;
        if (j.contraGolpeCargado && j.contraGolpeBonus > 0) {
            danoTotal += j.contraGolpeBonus;
            io.emit('contraGolpeActivado', { playerId: socket.id, x: j.x, y: j.y, bonus: j.contraGolpeBonus });
            io.emit('contraGolpeUsado', { playerId: socket.id });
            j.contraGolpeCargado = false; j.contraGolpeBonus = 0;
        }
        // CAZADOR — Artemisa: +1% daño físico por nivel
        danoTotal = aplicarDanoArtemisa(socket.id, danoTotal);
        // PASIVAS DE SET DEL ATACANTE (Frenesí, Manos Ligeras, Reflect Momentum).
        danoTotal = aplicarPasivasOfensivasSet(socket.id, danoTotal);
        // ═══ NUEVO: ATAQUE A PILARES ═══
        if (data.id && data.id.startsWith('pilar_')) {
            atacarPilar(socket.id, data.id, Math.floor(Math.max(1, danoTotal)));
            return;
        }
        const esCazador = j.className === 'CAZADOR';
        let e = esqueletos.find(e => e.id === data.id && e.isAlive);
        let objetivoCaz = e;
        // 1 HIT / EROS: solo sobre enemigos normales (no jefes ni bosses de evento)
        const esEnemigoNormal = !!(e && !e.esEvento && !e.esBossEvento);
        // EROS: se evalúa ANTES del daño para que pueda enamorar incluso con golpes letales.
        // Antes se evaluaba después de dañar, así que si el flechazo mataba al esqueleto (normal con 200 HP)
        // el enamoramiento nunca se disparaba.
        if (esCazador && e && e.isAlive && esEnemigoNormal && !e.isAlly) {
            const probEros = Math.min(nivelEspecialidadJugador(socket.id, 'eros') * 0.01, 0.5);
            if (probEros > 0 && Math.random() < probEros) {
                convertirEsqueletoEnAliado(e, socket.id);
                intentarApoloCuracion(socket.id);
                return;   // el esqueleto ya es aliado con vida completa: no debe recibir daño
            }
        }
        let danoAplicar = Math.floor(Math.max(1, danoTotal));
        if (esCazador && esEnemigoNormal) {
            const prob1Hit = Math.min(nivelEspecialidadJugador(socket.id, '1hit') * 0.001, 0.10);
            if (prob1Hit > 0 && Math.random() < prob1Hit) {
                danoAplicar = Math.max(danoAplicar, e.hp);
                io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: '¡1 HIT! Golpe letal' });
            }
        }
        if (!e && data.id && players[data.id] && esRivalEnDuelo(socket.id, data.id)) {
            // PVP: proyectil/flecha/skill de duelo impacta a un jugador rival
            const esMag = ['MAGO', 'NECROMANCER', 'CLERIGO', 'ILUSIONISTA'].includes(j.className);
            const critPvP = data.esSuperCritico ? 2 : (!!(data.esCritico || data.criticoTexto));
            aplicarDanoDueloJugador(socket.id, data.id, danoAplicar, esMag ? 'magico' : 'fisico', data.elemento || null, critPvP >= 1);
        } else if (!e && data.id && players[data.id] && jugadorDuelo[data.id]) {
            // PVP: fallback - si el id es un jugador en duelo pero no es rival directo
            const esMag = ['MAGO', 'NECROMANCER', 'CLERIGO', 'ILUSIONISTA'].includes(j.className);
            const critPvP = data.esSuperCritico ? 2 : (!!(data.esCritico || data.criticoTexto));
            aplicarDanoDueloJugador(socket.id, data.id, danoAplicar, esMag ? 'magico' : 'fisico', data.elemento || null, critPvP >= 1);
        } else if (e) {
            daniarEsqueleto(e, socket.id, danoAplicar, data.elemento || null, null, data.esSuperCritico ? 2 : (!!(data.esCritico || data.criticoTexto)));
        } else {
            let inv = invocadores.find(i => i.id === data.id && i.isAlive);
            if (inv) { daniarInvocador(inv.id, danoAplicar, socket.id, null, data.esSuperCritico ? 2 : (!!(data.esCritico || data.criticoTexto))); objetivoCaz = inv; }
        }
        // APOLO: probabilidad de curarse 5% de vida al atacar
        if (esCazador) intentarApoloCuracion(socket.id);
        // Efectos del Cazador (veneno, sangrado, debilidad, empuje)
        if (objetivoCaz && objetivoCaz.isAlive) {
            const dmgRef = Math.floor(Math.max(1, danoTotal));
            if (data.veneno) aplicarVeneno(data.id, dmgRef, 5, socket.id);
            if (data.sangrado) aplicarSangrado(data.id, dmgRef, 5, socket.id);
            if (data.debilidad) aplicarDebilidad(data.id, 2, socket.id);
            if (data.empuje) empujarEnemigo(objetivoCaz, socket.id, data.empujeFuerza || 200);
        }
    });

socket.on('playerMurio', (data) => {
    const j = players[data.id];
    if (j && j.isAlive) {
        j.isAlive = false; j.hp = 0; if (!j.muerteTimestamp) j.muerteTimestamp = Date.now(); if (!j._respawnTimerActivo) { j._respawnTimerActivo = true; console.log(`[RESPAWN] Timer arrancado para ${j.name} (${CONFIG.PLAYER.RESPAWN_TIME/1000}s)`); setTimeout(() => { const jj = players[j.id]; if (jj) { jj._respawnTimerActivo = false; if (!jj.isAlive) { console.log(`[RESPAWN] Reviviendo a ${jj.name}`); revivirJugador(jj.id); } } }, CONFIG.PLAYER.RESPAWN_TIME); }
        io.emit('playerDeath', { id: data.id, name: j.name });
        if (data.asesinoId && players[data.asesinoId] && data.asesinoId !== data.id) {
            sumarHonorJugador(data.asesinoId, HONOR_POR_PVP);
        }
        emitirStatsJugador(data.id);   // SOLO AGREGAR ESTA LÍNEA
        esqueletos.forEach(e => { if (e.targetId === data.id) { e.targetId = null; e.targetType = null; } });
        // FIX: arrancar timer de respawn del lado servidor
        setTimeout(() => {
            const jj = players[data.id];
            if (jj && !jj.isAlive) revivirJugador(data.id);
        }, CONFIG.PLAYER.RESPAWN_TIME);
    }
});

    socket.on('playerRespawn', (data) => { if (data.id === socket.id) revivirJugador(socket.id); });

    // CAZADOR — sigilo (oculto) y flechas visibles para otros jugadores
    socket.on('activarSigilo', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'CAZADOR') return;
        j.sigiloHasta = Date.now() + ((data && data.duracion) || 8000);
        socket.broadcast.emit('jugadorSigilo', { id: socket.id, activo: true });
    });

    socket.on('desactivarSigilo', () => {
        const j = players[socket.id];
        if (!j) return;
        j.sigiloHasta = 0;
        io.emit('jugadorSigilo', { id: socket.id, activo: false });
    });

    socket.on('flechaCazador', (data) => {
        const j = players[socket.id];
        if (!j || !data) return;
        socket.broadcast.emit('flechaCazadorCreada', {
            origenX: data.origenX, origenY: data.origenY,
            targetX: data.targetX, targetY: data.targetY,
            tinte: data.tinte, velocidad: data.velocidad,
            mapa: mapaDeJugador(socket.id)
        });
    });

    socket.on('danarJugadorPvp', (data) => {
        console.log('[PVP SERVER] danarJugadorPvp recibido de:', socket.id, 'data:', data);
        const j = players[socket.id];
        if (!j || !j.isAlive || !data || !data.targetId) { console.log('[PVP SERVER] RECHAZADO: jugador inválido o data inválida'); return; }
        const objetivoId = data.targetId;
        console.log('[PVP SERVER] Atacante:', socket.id, 'Objetivo:', objetivoId);
        console.log('[PVP SERVER] esRivalEnDuelo:', esRivalEnDuelo(socket.id, objetivoId));
        console.log('[PVP SERVER] jugadorDuelo[atacante]:', jugadorDuelo[socket.id], 'jugadorDuelo[objetivo]:', jugadorDuelo[objetivoId]);
        if (!esRivalEnDuelo(socket.id, objetivoId)) { console.log('[PVP SERVER] RECHAZADO: no son rivales en duelo'); return; }
        if (mapaDeJugador(socket.id) !== 'principal' || mapaDeJugador(objetivoId) !== 'principal') { console.log('[PVP SERVER] RECHAZADO: no están en mapa principal'); return; }
        const dano = Math.max(1, Math.floor(data.dano || 0));
        const tipo = data.tipo || 'fisico';
        const elemento = data.elemento || null;
        const esCritico = data.esCritico ? 1 : (data.esSuperCritico ? 2 : 0);
        console.log('[PVP SERVER] Aplicando daño:', dano, 'tipo:', tipo, 'critico:', esCritico);
        aplicarDanoDueloJugador(socket.id, objetivoId, dano, tipo, elemento, esCritico);
    });

    socket.on('demonlordHit', (data) => {
        if (!demonlord.isAlive) { demonlord.casteandoHechizo = false; demonlord._atacandoServer = false; demonlord._estaRiendoServer = false; return; }
        const j = players[socket.id];
        if (!j || !j.isAlive || mapaDeJugador(socket.id) !== 'principal') return;
        if (!demonlord.attackers) demonlord.attackers = [];
        if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
        const stats = statsTotalesJugador(socket.id);
        let dmg = Math.floor(Number(data.damageBonus) || Number(stats.ataqueFisico) || 1);
        if (!Number.isFinite(dmg) || dmg < 1) dmg = 1;
        // CAZADOR - Artemisa: +1% dano fisico por nivel
        dmg = aplicarDanoArtemisa(socket.id, dmg);
        const esCrit = !!(data.esCritico || data.criticoTexto || data.esSuperCritico);
        if (esCrit && !data.criticoTexto && !data.esSuperCritico) dmg *= 2; // critico real duplica; criticoTexto ya trae dano calculado
        if (data.esSuperCritico && !data.criticoTexto) dmg = Math.floor(dmg * 2);
        const mzDefDLb = multZonaDificultad(demonlord.x, demonlord.y, 'principal'); if (mzDefDLb > 1) dmg = Math.max(1, Math.floor(dmg / mzDefDLb));
        if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - dmg);
        io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: dmg, hp: demonlord.hp, esCritico: esCrit, esSuperCritico: !!data.esSuperCritico });
        // CAZADOR — Apolo: probabilidad de curarse 5% de vida al atacar
        if (j.className === 'CAZADOR') intentarApoloCuracion(socket.id);
        // Efectos del Cazador sobre el Demonlord
        if (demonlord.isAlive) {
            if (data.veneno) aplicarVeneno('demonlord', dmg, 5, socket.id);
            if (data.sangrado) aplicarSangrado('demonlord', dmg, 5, socket.id);
            if (data.debilidad) aplicarDebilidad('demonlord', 2, socket.id);
            if (data.empuje) empujarEnemigo(demonlord, socket.id, data.empujeFuerza || 200);
        }
        if (j && data.elemento === 'fuego') {
            const armaId = j.equipamiento?.arma;
            if (armaId) { const inv = inventariosJugadores[socket.id]; if (inv) { const arma = inv.items.find(i => i.id === armaId); if (arma && (arma.idBase === 'bastondefuegoleg' || arma.nombre === 'Baston de Fuego Legendario')) { if (Math.random() < 0.15) { const danoFuegoTotal = (j.stats?.atqFuego || 0) + 500; aplicarQuemadura('demonlord', danoFuegoTotal, 5); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} aplico QUEMADURA al Demonlord!` }); } } } }
        }
        if (j && data.elemento === 'luz') {
            const armaId = j.equipamiento?.arma;
            if (armaId) { const inv = inventariosJugadores[socket.id]; if (inv) { const arma = inv.items.find(i => i.id === armaId); if (arma && (arma.idBase === 'bastonderayoleg' || arma.nombre === 'Baston de Rayo Legendario')) { if (Math.random() < 0.15) { aplicarAturdimiento('demonlord', 5); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} aplico ATURDIMIENTO al Demonlord!` }); } } } }
        }
        if (!(demonlord.hp > 0)) {
            { const partDL = new Set(demonlord.attackers || []); partDL.add(socket.id); partDL.forEach(a => dropLegendario(a, demonlord.x, demonlord.y, 'demonlord', multZonaDificultad(demonlord.x, demonlord.y, 'principal'))); }
            for (let i = 0; i < 20; i++) { const ang = (i/20)*Math.PI*2; const dist = 60 + Math.random()*80; io.emit('crearMonedaServidor', { x: demonlord.x + Math.cos(ang)*dist, y: demonlord.y + Math.sin(ang)*dist, cantidad: aplicarOroExtra(socket.id, Math.floor((Math.floor(Math.random()*50)+20) * multZonaDificultad(demonlord.x, demonlord.y, 'principal'))) }); }
            if (Math.random() < Math.min(0.9, 0.3 * multZonaDificultad(demonlord.x, demonlord.y, 'principal'))) { const rand = Math.random(); if (rand < 0.03) dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_3'); else if (rand < 0.15) dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_2'); else dropearItem(demonlord.x+(Math.random()-0.5)*80, demonlord.y+(Math.random()-0.5)*80, 'hachadehierro_1'); }
            // LIBROS DE HABILIDAD (chance baja): Libro de Flama y Libro Hell
            if (Math.random() < Math.min(0.9, 0.03 * multZonaDificultad(demonlord.x, demonlord.y, 'principal'))) dropearItem(demonlord.x+(Math.random()-0.5)*100, demonlord.y+(Math.random()-0.5)*100, 'librodeflama_drop');
            if (Math.random() < Math.min(0.9, 0.015 * multZonaDificultad(demonlord.x, demonlord.y, 'principal'))) dropearItem(demonlord.x+(Math.random()-0.5)*100, demonlord.y+(Math.random()-0.5)*100, 'librohell_drop');

            morirDemonlord(socket.id);
        }
    });

    socket.on('solicitarDemonlordHP', () => {
        const j = players[socket.id];
        if (!j) return;
        const dist = getDistance(demonlord.x, demonlord.y, j.x, j.y);
        if (dist < CONFIG.DEMONLORD.VISION_RANGE + 100 && demonlord.isAlive && demonlord.hp > 0) socket.emit('demonlordHPResponse', { hp: demonlord.hp, maxHp: demonlord.maxHp, visible: true });
        else socket.emit('demonlordHPResponse', { visible: false });
    });

    // ═══════════════════════════════════════════════════════════════
    // ═══ NUEVO: EVENTOS DE PILARES ═══
    // ═══════════════════════════════════════════════════════════════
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

    // ═══════════════════════════════════════════════════════════════
    // ═══ NUEVO: EVENTOS DE LIGAS ═══
    // ═══════════════════════════════════════════════════════════════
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
        socket.emit('mensaje', 'Invitacion rechazada');
    });

    socket.on('salirLiga', () => {
        salirLiga(socket.id);
    });
socket.on('donarOroLiga', (data) => {
    const j = players[socket.id];
    if (!j) return;
    
    const liga = getLigaDeJugador(socket.id);
    if (!liga) {
        socket.emit('mensaje', 'No estas en una liga');
        return;
    }
    
    const cantidad = Math.floor(parseInt(data.cantidad) || 0);
    if (cantidad <= 0) {
        socket.emit('mensaje', 'Cantidad invalida');
        return;
    }
    
    // Verificar que tenga el oro
    const inv = inventariosJugadores[socket.id];
    if (!inv || !inv.items) {
        socket.emit('mensaje', 'No tenes inventario');
        return;
    }
    
    const oroItem = inv.items.find(i => i.id === 'oro');
    const oroActual = oroItem ? oroItem.cantidad : 0;
    if (oroActual < cantidad) {
        socket.emit('mensaje', 'No tenes suficiente oro (tenes ' + oroActual + ')');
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
        io.to(m).emit('mensaje', `${j.name} dono ${cantidad} de oro a la liga`);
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

    // ═══ NUEVO: SOLICITAR MISIÓN DE LIGA ═══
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
    // ═══════════════════════════════════════════════════════════════
    // ACADEMIA — EVENTOS DEL SERVIDOR
    // ═══════════════════════════════════════════════════════════════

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
        if (!liga) { socket.emit('mensaje', 'No estas en una liga'); return; }
        if (liga.lider !== socket.id) { socket.emit('mensaje', 'Solo el lider puede subir la academia'); return; }
        if (!liga.academiaNivel) liga.academiaNivel = 1;
        if (liga.academiaNivel >= ACADEMIA_MAX_NIVEL) {
            socket.emit('academiaActualizada', { mensaje: 'Academia al nivel maximo' });
            return;
        }
        const costo = calcularCostoAcademia(liga.academiaNivel);
        if ((liga.boveda || 0) < costo) {
            socket.emit('academiaActualizada', { mensaje: `Faltan ${(costo - liga.boveda).toLocaleString()} oro en boveda` });
            return;
        }
        liga.boveda -= costo;
        liga.academiaNivel += 1;

        liga.miembros.forEach(m => {
            io.to(m).emit('mensaje', `Academia de la liga subida a Nivel ${liga.academiaNivel}`);
            io.to(m).emit('academiaActualizada', { mensaje: `Academia Nivel ${liga.academiaNivel}` });
            emitirStatsJugador(m);
        });
    });

    socket.on('mejorarTechAcademia', (data) => {
        const j = players[socket.id];
        if (!j) return;
        const liga = getLigaDeJugador(socket.id);
        if (!liga) { socket.emit('mensaje', 'No estas en una liga'); return; }
        const tech = data.tech;
        if (!ACADEMIA_TECH_POR_NIVEL[tech]) { socket.emit('mensaje', 'Tech invalida'); return; }
        if (!j.academia) j.academia = { oro: 0, hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0 };
        if (!j.cristanite) j.cristanite = 0;

        const nivelActual = j.academia[tech] || 0;
        const maxTech = Math.min(ACADEMIA_MAX_NIVEL_TECH, (liga.academiaNivel || 1) * 10);
        if (nivelActual >= ACADEMIA_MAX_NIVEL_TECH) { socket.emit('mensaje', 'Tech al maximo (50)'); return; }
        if (nivelActual >= maxTech) {
            socket.emit('mensaje', `Necesitas subir la academia a Nivel ${Math.ceil((nivelActual + 1) / 10)}`);
            return;
        }
        const costo = calcularCostoTech(nivelActual + 1);
        if (j.cristanite < costo) {
            socket.emit('academiaActualizada', { mensaje: `Faltan ${costo - j.cristanite} cristanite` });
            return;
        }
        j.cristanite -= costo;
        j.academia[tech] = nivelActual + 1;

        // ═══ FIX 2: recalcular maxHp si la tech es HP ═══
        if (tech === 'hp') {
            const bonusAc = aplicarBonusAcademia(socket.id);
            j.maxHp = (j.className === 'BARBARO' ? 800 : (j.className === 'MAGO' || j.className === 'NECROMANCER' ? 300 : (j.className === 'CABALLERO' ? 1000 : 500)))
                    + ((j.stats.vitalidad || 0) * 10)
                    + bonusAc.hp;
            if (j.hp > j.maxHp) j.hp = j.maxHp;
        }

        emitirStatsJugador(socket.id);
        socket.emit('academiaActualizada', { mensaje: `${ACADEMIA_NOMBRES[tech]} Nv.${j.academia[tech]}` });
    });

    socket.on('convertirOroCristanite', (data) => {
        const j = players[socket.id];
        if (!j) return;
        const cantidadOro = Math.floor(parseInt(data.oro) || 0);
        if (cantidadOro <= 0) { socket.emit('mensaje', 'Cantidad invalida'); return; }

        const inv = inventariosJugadores[socket.id];
        if (!inv || !inv.items) { socket.emit('mensaje', 'Sin inventario'); return; }
        const oroItem = inv.items.find(i => i.id === 'oro');
        if (!oroItem || oroItem.cantidad < cantidadOro) {
            socket.emit('mensaje', `Oro insuficiente (tenes ${oroItem ? oroItem.cantidad : 0})`);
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

        socket.emit('academiaActualizada', { mensaje: `+${cristaniteGanado} cristanite (−${cantidadOro} oro)` });
    });
    // ═══════════════════════════════════════════════════════════════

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

    // ═══════════════════════════════════════════════════════════════
    // ═══ EVENTOS DE SKILLS (sin cambios) ═══
    // ═══════════════════════════════════════════════════════════════
    socket.on('levantarEsqueleto', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'NECROMANCER') { socket.emit('mensaje', 'Solo Necromancer'); return; }
        if (mapaDeJugador(socket.id) !== 'principal') { socket.emit('mensaje', 'No hay esqueletos ni cadaveres en Nevada'); return; }
        if (!data || typeof data.id !== 'string') { socket.emit('mensaje', 'Cadaver invalido'); return; }
        const cadaver = esqueletos.find(e => e.id === data.id && !e.isAlive && !e.isAlly);
        if (!cadaver) { socket.emit('mensaje', 'No hay cadaver'); return; }
        if (getDistance(j.x, j.y, cadaver.x, cadaver.y) > 100) { socket.emit('mensaje', 'Muy lejos'); return; }
        const armaId = j.equipamiento?.arma;
        const todosLosCadaveres = [cadaver];
        if (data.esLegion && data.cantidad && data.cantidad > 1) {
            const cadaversLegion = esqueletos.filter(e => e.id !== cadaver.id && !e.isAlive && !e.isAlly && getDistance(cadaver.x, cadaver.y, e.x, e.y) < 250);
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
        if (espacioDisponible <= 0) { socket.emit('mensaje', `Ya tenes el maximo de esqueletos aliados (${maxAliados})`); return; }
        if (!data.esLegion) {
            const vidaEnemigo = 200;
            if (j.hp <= vidaEnemigo) { socket.emit('mensaje', 'Vida insuficiente'); return; }
            j.hp = j.hp - vidaEnemigo;
        }
        const cadaveresFinales = todosLosCadaveres.slice(0, espacioDisponible);
        let levantados = 0;
        cadaveresFinales.forEach(c => {
            if (!c || c.isAlive === true) return;
            c.isAlive = true; c.isAlly = true; c.ownerId = socket.id;
            refrescarStatsEsbirro(c); c.hp = c.maxHp;
            c.x = j.x + (Math.random()*100-50);
            c.y = j.y + (Math.random()*100-50);
            c.attackers = []; c.aturdido = false;
            c.targetId = null; c.targetType = null;
            c.attackCooldown = 0;
            c.regresandoAlOwner = false;
            c.ultimoAtacante = 0; c.ultimoAtacanteId = null;
            c.reviviendoHasta = Date.now() + 1000;
            j.esqueletosSummon = (j.esqueletosSummon||0)+1;
            io.emit('esqueletoRevive', { id: c.id, x: c.x, y: c.y, ownerId: socket.id });
            levantados++;
        });
emitirStatsJugador(socket.id);
if (levantados > 1) socket.emit('mensaje', `!Pasiva activada! Levantaste ${levantados} esqueletos`);
    });

    socket.on('cosechaOsea', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.className !== 'NECROMANCER') { socket.emit('mensaje', 'Solo Necromancer'); return; }
        if (mapaDeJugador(socket.id) !== 'principal') { socket.emit('mensaje', 'No hay esqueletos ni cadaveres en Nevada'); return; }
        const nivelOsc = j.stats?.atqOscuridad || 0;
        if (nivelOsc < 10) { socket.emit('mensaje', 'Necesitas nivel 10 de Oscuridad'); return; }
        const maxCosecha = Math.min(3 + Math.floor((nivelOsc - 10) / 2), 8);
        const costoVida = 100 + (maxCosecha * 40);
        if (j.hp <= costoVida) { socket.emit('mensaje', `Vida insuficiente (${costoVida})`); return; }
        const ids = Array.isArray(data?.ids) ? [...new Set(data.ids)].slice(0, maxCosecha) : [];
        const cadaveresValidos = ids.map(id => esqueletos.find(e => e.id === id && !e.isAlive && !e.yaCosechado && getDistance(j.x, j.y, e.x, e.y) <= 300)).filter(Boolean);
        if (cadaveresValidos.length === 0) { socket.emit('mensaje', 'No hay cadaveres validos cerca'); return; }
        j.hp = j.hp - costoVida;
        emitirStatsJugador(socket.id);
        let cosechados = 0;
        cadaveresValidos.forEach(cadaver => {
            if (cadaver && !cadaver.yaCosechado) {
                    cadaver.isAlive = true; cadaver.isAlly = true; cadaver.ownerId = socket.id;
                    refrescarStatsEsbirro(cadaver); cadaver.hp = cadaver.maxHp;
                    cadaver.x = j.x + (Math.random() - 0.5) * 100;
                    cadaver.y = j.y + (Math.random() - 0.5) * 100;
                    cadaver.attackers = []; cadaver.aturdido = false;
                    cadaver.targetId = null; cadaver.targetType = null;
                    cadaver.attackCooldown = 0;
                    cadaver.regresandoAlOwner = false;
                    cadaver.ultimoAtacante = 0; cadaver.ultimoAtacanteId = null;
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
                                            cadaver.maxHp = CONFIG.SKELETON.MAX_HP; cadaver.hp = cadaver.maxHp;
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
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Cosechaste ${cosechados} esqueletos (-${costoVida} HP, duran 60s)` });
    });
socket.on('elegirMagia', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') { socket.emit('mensaje', 'Solo Mago'); return; }
    if (j.magiaElegida) {
        const nombresCamino = { fuego: 'Meteoro (Fuego)', agua: 'Absoluto (Agua)', oscuridad: 'Oscuridad' };
        socket.emit('mensaje', `Ya elegiste tu camino: ${nombresCamino[j.magiaElegida] || j.magiaElegida}`);
        return;
    }
    const camino = data.camino;
    if (camino !== 'fuego' && camino !== 'agua' && camino !== 'oscuridad') { socket.emit('mensaje', 'Camino invalido'); return; }
    const statsCamino = { fuego: 'atqFuego', agua: 'atqAgua', oscuridad: 'atqOscuridad' };
    const nombresEstadistica = { fuego: 'Fuego', agua: 'Agua', oscuridad: 'Oscuridad' };
    const nivelCamino = j.stats?.[statsCamino[camino]] || 0;
    if (nivelCamino < 30) { socket.emit('mensaje', `Necesitas Nv.30 de ${nombresEstadistica[camino]} (tenes ${nivelCamino})`); return; }
    j.magiaElegida = camino;
    academiaPersistencia[j.name] = academiaPersistencia[j.name] || {};
    academiaPersistencia[j.name].magiaElegida = camino;
    const skillDesbloqueada = camino === 'fuego' ? 'Meteoro' : camino === 'agua' ? 'Absoluto' : 'Bola de Sombra';
    socket.emit('magiaElegidaExito', { camino, skillDesbloqueada });
    socket.emit('mensaje', `!Camino de ${nombresEstadistica[camino]} elegido! Desbloqueaste ${skillDesbloqueada}`);
    const nombresPublicos = { fuego: 'Fuego (Meteoro)', agua: 'Agua (Absoluto)', oscuridad: 'Oscuridad' };
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} eligio el camino de ${nombresPublicos[camino]}` });
});

    // ═══════════════════════════════════════════════════════════════
    // ═══ NUEVO: SKILLS DEL CLÉRIGO ═══
    // ═══════════════════════════════════════════════════════════════
    socket.on('clerigoCura', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'Solo Clerigo'); return; }
        if (j.mana < 40) { socket.emit('mensaje', 'Mana insuficiente (40)'); return; }
        const ahora = Date.now();
        if (!j.cooldownCura) j.cooldownCura = 0;
        if (ahora - j.cooldownCura < 8000) { socket.emit('mensaje', `Cura en cooldown (${Math.ceil((8000 - (ahora - j.cooldownCura)) / 1000)}s)`); return; }
        const targetId = data.targetId;
        const target = aliadoClerigo(targetId);
        if (!target || !target.isAlive) { socket.emit('mensaje', 'Target invalido'); return; }
        const curadorEnNevado = (jugadoresEnMapa[socket.id] || 'principal') === 'nevado';
        const targetEnNevado = mapaAliadoClerigo(target) === 'nevado';
        if (curadorEnNevado !== targetEnNevado) { socket.emit('mensaje', 'Estan en mapas distintos'); return; }
        const jx = curadorEnNevado ? (j.nevadoX !== undefined ? j.nevadoX : 1500) : j.x;
        const jy = curadorEnNevado ? (j.nevadoY !== undefined ? j.nevadoY : 2700) : j.y;
        const posTarget = posicionAliadoClerigo(target);
        const tx = posTarget.x, ty = posTarget.y;
        if (getDistance(jx, jy, tx, ty) > 200) { socket.emit('mensaje', 'Muy lejos (max 200px)'); return; }
j.mana -= 40;
j.cooldownCura = ahora;
// recalcularMaxHp solo aplica a jugadores (no a elementales ni lobos)
if (!target.esElementalInvocado && !target.esLoboAliado && !target.esDragon) recalcularMaxHp(targetId);
const feBonusPct = getValorEspecialidad(socket.id, 'fe');
const curacion = Math.floor(target.maxHp * (0.30 + feBonusPct));
// curarAliadoClerigo delega a curarElementalInvocado / curarLobo / jugador
const real = curarAliadoClerigo(target, curacion);
        io.emit('clerigoCuraEffect', { curadorId: socket.id, curadorNombre: j.name, targetId: targetId, targetNombre: target.name, curacion: real, x: Math.round(tx), y: Math.round(ty), mapa: curadorEnNevado ? 'nevado' : 'principal' });
        emitirStatsJugador(socket.id);
        emitirStatsAliadoClerigo(target);
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Curaste a ${target.name} por ${real} HP` });
        notificarAliadoClerigo(target, `${j.name} te curo por ${real} HP`);
    });

socket.on('clerigoOracion', () => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'Solo Clerigo'); return; }
    if (j.mana < 60) { socket.emit('mensaje', 'Mana insuficiente (60)'); return; }
    const ahora = Date.now();
    if (!j.cooldownOracion) j.cooldownOracion = 0;
    if (ahora - j.cooldownOracion < 30000) { socket.emit('mensaje', `Oracion en cooldown (${Math.ceil((30000 - (ahora - j.cooldownOracion)) / 1000)}s)`); return; }

    // ═══ NUEVO: buscar aliados ANTES de descontar mana ═══
    const radio = 200;
    const afectados = [];
    const elementalesAfectados = [];
    const lobosAfectados = [];
    const enNevado = (jugadoresEnMapa[socket.id] || 'principal') === 'nevado';
    const jx = enNevado ? (j.nevadoX !== undefined ? j.nevadoX : 1500) : j.x;
    const jy = enNevado ? (j.nevadoY !== undefined ? j.nevadoY : 2700) : j.y;
    for (let id in players) {
        const p = players[id];
        if (!p || !p.isAlive) continue;
        if (((jugadoresEnMapa[id] || 'principal') === 'nevado') !== enNevado) continue;
        const px = enNevado ? (p.nevadoX !== undefined ? p.nevadoX : 1500) : p.x;
        const py = enNevado ? (p.nevadoY !== undefined ? p.nevadoY : 2700) : p.y;
        if (getDistance(jx, jy, px, py) > radio) continue;
        if (!mismoEquipoClerigo(j.id, id)) continue;
        afectados.push(id);
    }
    for (const elemental of elementalesInvocados.values()) {
        if (!elemental.isAlive || mapaAliadoClerigo(elemental) !== (enNevado ? 'nevado' : 'principal')) continue;
        const owner = players[elemental.ownerId];
        if (!owner || !owner.isAlive || !mismoEquipoClerigo(j.id, elemental.ownerId)) continue;
        const posElemental = posicionAliadoClerigo(elemental);
        if (getDistance(jx, jy, posElemental.x, posElemental.y) > radio) continue;
        elementalesAfectados.push(elemental);
        afectados.push(elemental.id);
    }
    for (const lobo of lobosAliados.values()) {
        if (!lobo.isAlive || mapaAliadoClerigo(lobo) !== (enNevado ? 'nevado' : 'principal')) continue;
        const owner = players[lobo.ownerId];
        if (!owner || !owner.isAlive || !mismoEquipoClerigo(j.id, lobo.ownerId)) continue;
        const posLobo = posicionAliadoClerigo(lobo);
        if (getDistance(jx, jy, posLobo.x, posLobo.y) > radio) continue;
        lobosAfectados.push(lobo);
        afectados.push(lobo.id);
    }
    const dragonesAfectados = [];
    for (const dr of dragonNPC.dragones.values()) {
        if (!dr.isAlive || mapaAliadoClerigo(dr) !== (enNevado ? 'nevado' : 'principal')) continue;
        const owner = players[dr.ownerId];
        if (!owner || !owner.isAlive || !mismoEquipoClerigo(j.id, dr.ownerId)) continue;
        const posDragon = posicionAliadoClerigo(dr);
        if (getDistance(jx, jy, posDragon.x, posDragon.y) > radio) continue;
        dragonesAfectados.push(dr);
        afectados.push(dr.id);
    }

    // ═══ NUEVO: si no hay aliados, NO descontar nada (ni mana ni cooldown) ═══
    if (afectados.length === 0) {
        socket.emit('mensaje', 'No hay aliados en rango (no se desconto mana)');
        return;
    }

    // ═══ Recien ahora descontamos ═══
    j.mana -= 60;
    j.cooldownOracion = ahora;

    // Aplicar buff a los afectados
    afectados.forEach(id => {
        const p = players[id];
        if (p) aplicarBuffAliadoClerigo(p, 'oracion', { fin: ahora + 10000, danoBonus: 0.20, defBonus: 0.15 });
    });
    elementalesAfectados.forEach(elemental => {
        aplicarBuffAliadoClerigo(elemental, 'oracion', { fin: ahora + 10000, danoBonus: 0.20, defBonus: 0.15 });
    });
    lobosAfectados.forEach(lobo => {
        aplicarBuffAliadoClerigo(lobo, 'oracion', { fin: ahora + 10000, danoBonus: 0.20, defBonus: 0.15 });
    });
    dragonesAfectados.forEach(dr => {
        aplicarBuffAliadoClerigo(dr, 'oracion', { fin: ahora + 10000, danoBonus: 0.20, defBonus: 0.15 });
    });

    io.emit('clerigoOracionEffect', { curadorId: socket.id, curadorNombre: j.name, afectados: afectados, x: Math.round(jx), y: Math.round(jy), duracion: 10000, mapa: enNevado ? 'nevado' : 'principal' });
    emitirStatsJugador(socket.id);
    afectados.forEach(id => {
        const elemental = encontrarElementalInvocadoPorId(id);
        const lobo = encontrarLoboPorId(id);
        const dragon = dragonNPC.encontrarDragon(id);
        if (elemental) notificarAliadoClerigo(elemental, `Oracion de ${j.name}: +20% dano y +15% defensa por 10s`);
        else if (lobo) notificarAliadoClerigo(lobo, `Oracion de ${j.name}: +20% dano y +15% defensa por 10s`);
        else if (dragon) notificarAliadoClerigo(dragon, `Oracion de ${j.name}: +20% dano y +15% defensa por 10s`);
        else io.to(id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Oracion de ${j.name}: +20% dano y +15% defensa por 10s` });
    });
});

socket.on('clerigoPurificar', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'Solo Clerigo'); return; }
    if (nivelEspecialidadJugador(socket.id, 'fe') < 5) { socket.emit('mensaje', 'Requiere Fe Nv.5 para Purificar'); return; }
    if (j.mana < 30) { socket.emit('mensaje', 'Mana insuficiente (30)'); return; }
    const ahora = Date.now();
    if (!j.cooldownPurificar) j.cooldownPurificar = 0;
    if (ahora - j.cooldownPurificar < 15000) { socket.emit('mensaje', `Purificar en cooldown (${Math.ceil((15000 - (ahora - j.cooldownPurificar)) / 1000)}s)`); return; }
    const targetId = data.targetId;
    const target = aliadoClerigo(targetId);
    if (!target || !target.isAlive) { socket.emit('mensaje', 'Target invalido'); return; }
    const curadorEnNevado = (jugadoresEnMapa[socket.id] || 'principal') === 'nevado';
    const targetEnNevado = mapaAliadoClerigo(target) === 'nevado';
    if (curadorEnNevado !== targetEnNevado) { socket.emit('mensaje', 'Estan en mapas distintos'); return; }
    const jx = curadorEnNevado ? (j.nevadoX !== undefined ? j.nevadoX : 1500) : j.x;
    const jy = curadorEnNevado ? (j.nevadoY !== undefined ? j.nevadoY : 2700) : j.y;
    const posTarget = posicionAliadoClerigo(target);
    const tx = posTarget.x, ty = posTarget.y;
    if (getDistance(jx, jy, tx, ty) > 300) { socket.emit('mensaje', 'Muy lejos (max 300px)'); return; }
    j.mana -= 30;
    j.cooldownPurificar = ahora;
    // estadosAlterados y recalcularMaxHp solo aplican a jugadores (no a elementales ni lobos)
    if (!target.esElementalInvocado && !target.esLoboAliado && !target.esDragon) {
        if (estadosAlterados[targetId]) { delete estadosAlterados[targetId]; io.emit('estadoTerminado', { id: targetId, tipo: 'todos' }); }
        recalcularMaxHp(targetId);
    }
    const curacion = Math.floor(target.maxHp * 0.10);
    const real = curarAliadoClerigo(target, curacion);
    io.emit('clerigoPurificarEffect', { curadorId: socket.id, curadorNombre: j.name, targetId: targetId, targetNombre: target.name, curacion: real, x: Math.round(tx), y: Math.round(ty), mapa: curadorEnNevado ? 'nevado' : 'principal' });
    emitirStatsJugador(socket.id);
    emitirStatsAliadoClerigo(target);
    io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Purificaste a ${target.name} (+${real} HP)` });
});

    socket.on('clerigoResurreccion', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'Solo Clerigo'); return; }
        if (nivelEspecialidadJugador(socket.id, 'fe') < 30) { socket.emit('mensaje', 'Requiere Fe Nv.30 para Resurreccion'); return; }
        if (j.mana < 100) { socket.emit('mensaje', 'Mana insuficiente (100)'); return; }
        const ahora = Date.now();
        if (!j.cooldownResurreccion) j.cooldownResurreccion = 0;
        if (ahora - j.cooldownResurreccion < 120000) { socket.emit('mensaje', `Resurreccion en cooldown (${Math.ceil((120000 - (ahora - j.cooldownResurreccion)) / 1000)}s)`); return; }
        const targetId = data.targetId;
        const target = players[targetId];
        if (!target) { socket.emit('mensaje', 'Target invalido'); return; }
        if (target.isAlive) { socket.emit('mensaje', 'Ese jugador esta vivo'); return; }
        if (!mismoEquipoClerigo(socket.id, targetId)) { socket.emit('mensaje', 'Solo puedes revivir aliados de tu equipo'); return; }
        const mapaObjetivo = mapaDeJugador(targetId);
        const targetEnNevado = mapaObjetivo === 'nevado';
        const curadorEnNevado = mapaDeJugador(socket.id) === 'nevado';
        const posCurador = posicionDeJugador(socket.id);
        const posCadaver = posicionDeJugador(targetId, { x: Number(data.cadaverX), y: Number(data.cadaverY) });
        if (!isFinite(posCadaver.x) || !isFinite(posCadaver.y)) { socket.emit('mensaje', 'Cadaver sin posicion valida'); return; }
        if (targetEnNevado !== curadorEnNevado) { socket.emit('mensaje', 'Estan en mapas distintos'); return; }
        if (curadorEnNevado) {
            if (getDistance(posCurador.x, posCurador.y, posCadaver.x, posCadaver.y) > 200) { socket.emit('mensaje', 'Muy lejos'); return; }
        } else if (getDistance(posCurador.x, posCurador.y, posCadaver.x, posCadaver.y) > 200) {
            socket.emit('mensaje', 'Muy lejos'); return;
        }
        j.mana -= 100;
        j.cooldownResurreccion = ahora;
        
        // FIX: capturar la posicion del CADÁVER antes de moverlo
        const cadaverX = posCadaver.x;
        const cadaverY = posCadaver.y;
        
        // Calcular HP y mana (pero NO mover todavia al target)
        const feBonus = getValorEspecialidad(socket.id, 'fe') * 5;
        target.hp = Math.floor(target.maxHp * 0.50) + Math.floor(feBonus);
        // FIX: mana completo al respawnear (crítico para MAGO, dependiente de mana)
        target.mana = target.maxMana || (CONFIG.PLAYER.BASE_STATS[target.class] || CONFIG.PLAYER.BASE_STATS[(target.className||'').toLowerCase()] || CONFIG.PLAYER.BASE_STATS.warrior).mana || 100;
        
        // Emitir el efecto VISUAL en la posicion del CADÁVER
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
        
        // Esperar a que la pluma toque el suelo (2.5s) ANTES de revivir
        setTimeout(() => {
            const t = players[targetId];
            if (!t || t.isAlive || mapaDeJugador(targetId) !== mapaObjetivo) return;
            const sigueEnNevado = mapaObjetivo === 'nevado';
            t.isAlive = true;
            t.muerteTimestamp = null;
            t._respawnTimerActivo = false;

            // FIX: Cancelar sacrificio al revivir por clerigo
            if (sacrificioActivoServer[targetId]) {
                sacrificioActivoServer[targetId] = false;
                io.emit('auraCaballeroUpdate', { id: targetId, visible: false, x: cadaverX, y: cadaverY, scale: 1.5, alpha: 0.7, mapa: sigueEnNevado ? 'nevado' : 'principal' });
            }

            if (sigueEnNevado) {
                t.nevadoX = cadaverX;
                t.nevadoY = cadaverY;
            } else {
                t.x = cadaverX;
                t.y = cadaverY;
            }
            
io.emit('playerRespawn', sigueEnNevado
    ? { id: targetId, x: Math.round(t.nevadoX), y: Math.round(t.nevadoY), mapa: 'nevado', hp: t.hp, mana: t.mana }
    : { id: targetId, x: t.x, y: t.y });
emitirStatsJugador(socket.id);
emitirStatsJugador(targetId);
            io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} revivio a ${target.name} con ${t.hp} HP` });
            
            // NUEVO: Confirmar al Clerigo que la resurreccion fue exitosa
            // Solo aca se marca el cooldown en el cliente
            io.to(socket.id).emit('clerigoResurreccionExito', { targetId: targetId });
        }, 2500); // 2500ms = lo que dura la caida de la pluma
    });

socket.on('absolutoCasteo', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive || j.className !== 'MAGO' || j.magiaElegida !== 'agua' || !data) return;
    if (mapaDeJugador(socket.id) !== 'nevado') return;
    const centroX = Number(data.targetX), centroY = Number(data.targetY);
    if (!isFinite(centroX) || !isFinite(centroY)) return;
    const pos = posicionDeJugador(socket.id);
    if (getDistance(pos.x, pos.y, centroX, centroY) > 700) return;
    const radio = Math.min(300, Math.max(20, Number(data.radio) || 80));
    elementales.forEach(el => {
        if (el.isAlive && getDistance(centroX, centroY, el.x, el.y) <= radio) {
            aplicarCongelamientoElemental(el, 3000, socket.id);
        }
    });
});

// Retransmite el visual del Absoluto (aura + cristal) a los demás jugadores.
socket.on('absolutoVisual', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive || j.className !== 'MAGO' || j.magiaElegida !== 'agua' || !data) return;
    const tx = Number(data.targetX), ty = Number(data.targetY);
    if (!isFinite(tx) || !isFinite(ty)) return;
    const enNevado = mapaDeJugador(socket.id) === 'nevado';
    const posDL = posicionDeJugador(socket.id);
    if (!enNevado && !posDL) return;
    const px = enNevado ? (j.nevadoX !== undefined ? j.nevadoX : 1500) : posDL.x;
    const py = enNevado ? (j.nevadoY !== undefined ? j.nevadoY : 2700) : posDL.y;
    if (getDistance(px, py, tx, ty) > 700) return;
    socket.broadcast.emit('absolutoVisualRemoto', { targetX: Math.round(tx), targetY: Math.round(ty), mapa: enNevado ? 'nevado' : 'principal' });
});

socket.on('absolutoHit', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') return;
    if (j.magiaElegida !== 'agua') { socket.emit('mensaje', 'Necesitas el Camino del Agua'); return; }
    const esCriticoAbsoluto = !!(data && (data.esCritico || data.criticoTexto));
// El cliente ya desconto el mana localmente y sincronizo via 'sincronizarMana'.
// No volver a cobrar aca para evitar doble cobro.
    emitirStatsJugador(socket.id);
    if ((jugadoresEnMapa[socket.id] || 'principal') === 'nevado') {
        const centroX = Number(data.targetX), centroY = Number(data.targetY);
        if (!isFinite(centroX) || !isFinite(centroY)) return;
        const px = j.nevadoX !== undefined ? j.nevadoX : 1500, py = j.nevadoY !== undefined ? j.nevadoY : 2700;
        if (getDistance(px, py, centroX, centroY) > 700) return;
        const radio = Math.min(300, Math.max(20, Number(data.radio) || 80));
        const danoBase = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 100)));
        elementales.forEach(el => {
            if (!el.isAlive || getDistance(centroX, centroY, el.x, el.y) > radio) return;
            aplicarDanioElemental(el, socket.id, danoBase, esCriticoAbsoluto);
            if (el.isAlive) aplicarCongelamientoElemental(el, 5000, socket.id);
        });
        return;
    }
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
            daniarEsqueleto(a.obj, socket.id, danoBase, 'agua', null, esCriticoAbsoluto);
            const ang = Math.atan2(a.obj.y - targetY, a.obj.x - targetX);
            a.obj.x = Math.min(Math.max(a.obj.x + Math.cos(ang) * 25, 50), 2950);
            a.obj.y = Math.min(Math.max(a.obj.y + Math.sin(ang) * 25, 50), 2950);
            io.emit('esqueletoMoved', { id: a.obj.id, x: a.obj.x, y: a.obj.y, dir: a.obj.dir, isMoving: false });
            aplicarCongelamiento(a.obj.id, 5000, socket.id, 'absoluto');
        } else if (a.tipo === 'demonlord') {
            const danoHieloDL = aplicarDebilidadDemonlord(danoBase, 'agua');
            if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoHieloDL);
            if (!demonlord.attackers) demonlord.attackers = [];
            if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoHieloDL, hp: demonlord.hp, tipo: 'hielo', esCritico: esCriticoAbsoluto });
            aplicarCongelamiento('demonlord', 5000, socket.id, 'absoluto');
            morirDemonlord(socket.id);
        } else if (a.tipo === 'invocador') {
            daniarInvocador(a.obj.id, danoBase, socket.id, null, esCriticoAbsoluto);
            aplicarCongelamiento(a.obj.id, 5000, socket.id, 'absoluto');
        }
    });
});

socket.on('meteoroHit', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') return;
    if (j.magiaElegida !== 'fuego') { socket.emit('mensaje', 'Necesitas el Camino del Fuego'); return; }
    const esCriticoMeteoro = !!(data && (data.esCritico || data.criticoTexto));
// El cliente ya desconto el mana localmente y sincronizo via 'sincronizarMana'.
// No volver a cobrar aca para evitar doble cobro.
    if ((jugadoresEnMapa[socket.id] || 'principal') === 'nevado') {
        const centroX = Number(data.targetX), centroY = Number(data.targetY);
        if (!isFinite(centroX) || !isFinite(centroY)) return;
        const px = j.nevadoX !== undefined ? j.nevadoX : 1500, py = j.nevadoY !== undefined ? j.nevadoY : 2700;
        if (getDistance(px, py, centroX, centroY) > 700) return;
        const radio = Math.min(300, Math.max(20, Number(data.radio) || 90));
        const danoBase = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 100)));
        let danoFuegoTotal = j.stats?.atqFuego || 0;
        const inv = inventariosJugadores[socket.id];
        if (inv && j.equipamiento?.arma) {
            const arma = inv.items.find(i => i.id === j.equipamiento.arma);
            if (arma?.danoFuego) danoFuegoTotal += arma.danoFuego;
        }
        const quemaduraBase = danoBase + danoFuegoTotal * 2;
        elementales.forEach(el => {
            const dist = getDistance(centroX, centroY, el.x, el.y);
            if (!el.isAlive || dist > radio) return;
            const danoFinal = Math.floor(danoBase * (1 - (dist / radio) * 0.3));
            aplicarDanioElemental(el, socket.id, danoFinal, esCriticoMeteoro);
            if (el.isAlive) aplicarQuemaduraElemental(el, quemaduraBase, 3, socket.id);
        });
        socket.broadcast.emit('meteoroVisualRemoto', { targetX: centroX, targetY: centroY, radio, mapa: 'nevado' });
        return;
    }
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
    // PvP: duelo activo - jugadores rivales en el área
    const dIdAtk = jugadorDuelo[socket.id];
    if (dIdAtk && duelosActivos[dIdAtk]) {
        const duelo = duelosActivos[dIdAtk];
        const rivales = duelo.a.has(socket.id) ? [...duelo.b] : [...duelo.a];
        rivales.forEach(rid => {
            const rival = players[rid];
            if (rival && rival.isAlive && mapaDeJugador(rid) === 'principal' && getDistance(centroX, centroY, rival.x, rival.y) <= RADIO) {
                afectados.push({ tipo: 'jugador', obj: rival, dist: getDistance(centroX, centroY, rival.x, rival.y), id: rid });
            }
        });
    }
    afectados.forEach(a => {
        const danoFinal = Math.floor(danoBase * (1 - (a.dist / RADIO) * 0.3));
        if (a.tipo === 'esqueleto') { daniarEsqueleto(a.obj, socket.id, danoFinal, 'fuego', null, esCriticoMeteoro); aplicarQuemadura(a.obj.id, quemaduraBase, 3); }
        else if (a.tipo === 'demonlord') {
            if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoFinal);
            if (!demonlord.attackers) demonlord.attackers = [];
            if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoFinal, hp: demonlord.hp, tipo: 'fuego', esCritico: esCriticoMeteoro });
            aplicarQuemadura('demonlord', quemaduraBase, 3);
            morirDemonlord(socket.id);
        }
        else if (a.tipo === 'invocador') { daniarInvocador(a.obj.id, danoFinal, socket.id, null, esCriticoMeteoro); aplicarQuemadura(a.obj.id, quemaduraBase, 3); }
        else if (a.tipo === 'jugador') { aplicarDanoDueloJugador(socket.id, a.id, danoFinal, 'magico', 'fuego', esCriticoMeteoro ? 1 : 0); }
    });
    // Avisar a los DEMÁS jugadores que cayo un meteoro (para que vean el efecto)
    socket.broadcast.emit('meteoroVisualRemoto', {
        targetX: centroX,
        targetY: centroY,
        radio: RADIO,
        mapa: 'principal'
    });
});

// ═══ COMETA DE HIELO (mismo daño que Meteoro, camino del Agua, congela 3s) ═══
socket.on('cometaHieloHit', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') return;
    if (j.magiaElegida !== 'agua') { socket.emit('mensaje', 'Necesitas el Camino del Agua'); return; }
    const esCriticoCometa = !!(data && (data.esCritico || data.criticoTexto));
// El cliente ya desconto el mana localmente y sincronizo via 'sincronizarMana'.
    if ((jugadoresEnMapa[socket.id] || 'principal') === 'nevado') {
        const centroX = Number(data.targetX), centroY = Number(data.targetY);
        if (!isFinite(centroX) || !isFinite(centroY)) return;
        const px = j.nevadoX !== undefined ? j.nevadoX : 1500, py = j.nevadoY !== undefined ? j.nevadoY : 2700;
        if (getDistance(px, py, centroX, centroY) > 700) return;
        const radio = Math.min(300, Math.max(20, Number(data.radio) || 90));
        const danoBase = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 100)));
        elementales.forEach(el => {
            const dist = getDistance(centroX, centroY, el.x, el.y);
            if (!el.isAlive || dist > radio) return;
            const danoFinal = Math.floor(danoBase * (1 - (dist / radio) * 0.3));
            aplicarDanioElemental(el, socket.id, danoFinal, esCriticoCometa);
            if (el.isAlive) aplicarCongelamientoElemental(el, 3000, socket.id);
        });
        socket.broadcast.emit('cometaHieloVisualRemoto', { targetX: centroX, targetY: centroY, radio, mapa: 'nevado' });
        return;
    }
    const centroX = data.targetX;
    const centroY = data.targetY;
    const danoBase = data.dano || 100;
    const RADIO = data.radio || 90;
    const afectados = [];
    esqueletos.forEach(e => { if (e.isAlive && !e.isAlly && getDistance(centroX, centroY, e.x, e.y) <= RADIO) afectados.push({ tipo: 'esqueleto', obj: e, dist: getDistance(centroX, centroY, e.x, e.y) }); });
    if (demonlord.isAlive && demonlord.hp > 0 && getDistance(centroX, centroY, demonlord.x, demonlord.y) <= RADIO + 30) afectados.push({ tipo: 'demonlord', obj: demonlord, dist: getDistance(centroX, centroY, demonlord.x, demonlord.y) });
    invocadores.forEach(i2 => { if (i2.isAlive && getDistance(centroX, centroY, i2.x, i2.y) <= RADIO) afectados.push({ tipo: 'invocador', obj: i2, dist: getDistance(centroX, centroY, i2.x, i2.y) }); });
    // PvP: duelo activo - jugadores rivales en el área
    const dIdAtk = jugadorDuelo[socket.id];
    if (dIdAtk && duelosActivos[dIdAtk]) {
        const duelo = duelosActivos[dIdAtk];
        const rivales = duelo.a.has(socket.id) ? [...duelo.b] : [...duelo.a];
        rivales.forEach(rid => {
            const rival = players[rid];
            if (rival && rival.isAlive && mapaDeJugador(rid) === 'principal' && getDistance(centroX, centroY, rival.x, rival.y) <= RADIO) {
                afectados.push({ tipo: 'jugador', obj: rival, dist: getDistance(centroX, centroY, rival.x, rival.y), id: rid });
            }
        });
    }
    afectados.forEach(a => {
        const danoFinal = Math.floor(danoBase * (1 - (a.dist / RADIO) * 0.3));
        if (a.tipo === 'esqueleto') { daniarEsqueleto(a.obj, socket.id, danoFinal, 'hielo', null, esCriticoCometa); aplicarCongelamiento(a.obj.id, 3000, socket.id, 'cometa_hielo'); }
        else if (a.tipo === 'demonlord') {
            const danoHieloDL = aplicarDebilidadDemonlord(danoFinal, 'hielo');
            if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoHieloDL);
            if (!demonlord.attackers) demonlord.attackers = [];
            if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoHieloDL, hp: demonlord.hp, tipo: 'hielo', esCritico: esCriticoCometa });
            aplicarCongelamiento('demonlord', 3000, socket.id, 'cometa_hielo');
            morirDemonlord(socket.id);
        }
        else if (a.tipo === 'invocador') { daniarInvocador(a.obj.id, danoFinal, socket.id, null, esCriticoCometa); aplicarCongelamiento(a.obj.id, 3000, socket.id, 'cometa_hielo'); }
        else if (a.tipo === 'jugador') { aplicarDanoDueloJugador(socket.id, a.id, danoFinal, 'magico', 'hielo', esCriticoCometa ? 1 : 0); }
    });
    // Avisar a los DEMÁS jugadores que cayo el cometa de hielo
    socket.broadcast.emit('cometaHieloVisualRemoto', {
        targetX: centroX,
        targetY: centroY,
        radio: RADIO,
        mapa: 'principal'
    });
});

// ═══ EXPLOSIÓN (skill fuerte en área del Mago, fuego) ═══
socket.on('explosionHit', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') return;
    if (j.magiaElegida !== 'fuego') { socket.emit('mensaje', 'Necesitas el Camino del Fuego'); return; }
    const esCriticoExplosion = !!(data && (data.esCritico || data.criticoTexto));
    if ((jugadoresEnMapa[socket.id] || 'principal') === 'nevado') {
        const centroX = Number(data.targetX), centroY = Number(data.targetY);
        if (!isFinite(centroX) || !isFinite(centroY)) return;
        const px = j.nevadoX !== undefined ? j.nevadoX : 1500, py = j.nevadoY !== undefined ? j.nevadoY : 2700;
        if (getDistance(px, py, centroX, centroY) > 700) return;
        const radio = Math.min(300, Math.max(20, Number(data.radio) || 90));
        const danoBase = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 100)));
        let danoFuegoTotal = j.stats?.atqFuego || 0;
        const inv = inventariosJugadores[socket.id];
        if (inv && j.equipamiento?.arma) {
            const arma = inv.items.find(i => i.id === j.equipamiento.arma);
            if (arma?.danoFuego) danoFuegoTotal += arma.danoFuego;
        }
        const quemaduraBase = danoBase + danoFuegoTotal * 2;
        elementales.forEach(el => {
            const dist = getDistance(centroX, centroY, el.x, el.y);
            if (!el.isAlive || dist > radio) return;
            const danoFinal = Math.floor(danoBase * (1 - (dist / radio) * 0.3));
            aplicarDanioElemental(el, socket.id, danoFinal, esCriticoExplosion);
            if (el.isAlive) aplicarQuemaduraElemental(el, quemaduraBase, 5, socket.id);
        });
        socket.broadcast.emit('explosionVisualRemoto', { targetX: centroX, targetY: centroY, radio, mapa: 'nevado' });
        return;
    }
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
    // PvP: duelo activo - jugadores rivales en el área
    const dIdAtk = jugadorDuelo[socket.id];
    if (dIdAtk && duelosActivos[dIdAtk]) {
        const duelo = duelosActivos[dIdAtk];
        const rivales = duelo.a.has(socket.id) ? [...duelo.b] : [...duelo.a];
        rivales.forEach(rid => {
            const rival = players[rid];
            if (rival && rival.isAlive && mapaDeJugador(rid) === 'principal' && getDistance(centroX, centroY, rival.x, rival.y) <= RADIO) {
                afectados.push({ tipo: 'jugador', obj: rival, dist: getDistance(centroX, centroY, rival.x, rival.y), id: rid });
            }
        });
    }
    afectados.forEach(a => {
        const danoFinal = Math.floor(danoBase * (1 - (a.dist / RADIO) * 0.3));
        if (a.tipo === 'esqueleto') { daniarEsqueleto(a.obj, socket.id, danoFinal, 'fuego', null, esCriticoExplosion); aplicarQuemadura(a.obj.id, quemaduraBase, 5); }
        else if (a.tipo === 'demonlord') {
            if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoFinal);
            if (!demonlord.attackers) demonlord.attackers = [];
            if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoFinal, hp: demonlord.hp, tipo: 'fuego', esCritico: esCriticoExplosion });
            aplicarQuemadura('demonlord', quemaduraBase, 5);
            morirDemonlord(socket.id);
        }
        else if (a.tipo === 'invocador') { daniarInvocador(a.obj.id, danoFinal, socket.id, null, esCriticoExplosion); aplicarQuemadura(a.obj.id, quemaduraBase, 5); }
        else if (a.tipo === 'jugador') { aplicarDanoDueloJugador(socket.id, a.id, danoFinal, 'magico', 'fuego', esCriticoExplosion ? 1 : 0); }
    });
    // Avisar a los DEMÁS jugadores que detonó una explosión (para que vean el efecto)
    socket.broadcast.emit('explosionVisualRemoto', {
        targetX: centroX,
        targetY: centroY,
        radio: RADIO,
        mapa: 'principal'
    });
});

// ═══ AGUJERO NEGRO (skill del Mago — Camino de Oscuridad) ═══
// Reutiliza el sistema de vórtices del elemental de sombra: arrastra enemigos
// al centro y los hiere con oscuridad durante ~2.4s + implosión final.
socket.on('agujeroNegro', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') return;
    if (j.magiaElegida !== 'oscuridad') { socket.emit('mensaje', 'Necesitas el Camino de Oscuridad'); return; }
    if (!data) return;
    const ahora = Date.now();
    if (ahora - (j.cdAgujeroNegro || 0) < 15000) { socket.emit('mensaje', 'Agujero Negro en cooldown'); return; }
    const mapa = mapaDeJugador(socket.id) || 'principal';
    let px, py;
    if (mapa === 'nevado') {
        px = j.nevadoX !== undefined ? j.nevadoX : 1500;
        py = j.nevadoY !== undefined ? j.nevadoY : 2700;
    } else {
        const pos = posicionDeJugador(socket.id);
        if (!pos) return;
        px = pos.x; py = pos.y;
    }
    const centroX = Number(data.x), centroY = Number(data.y);
    if (!isFinite(centroX) || !isFinite(centroY)) return;
    if (getDistance(px, py, centroX, centroY) > 550) return;
    const danoBase = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 100)));
    const esCritico = !!(data.esCritico || data.criticoTexto);
    j.cdAgujeroNegro = ahora;
    const ag = {
        id: `agujero_jugador_${++contadorAgujeroNegro}`, x: centroX, y: centroY, mapa,
        ownerId: socket.id, elementalId: null, inicio: ahora,
        fin: ahora + SOMBRA_AGUJERO.DURACION, proximoTick: 0,
        danoTick: Math.max(1, Math.floor(danoBase * 0.18)),
        danoFinal: Math.max(1, Math.floor(danoBase * (esCritico ? 2.4 : 1.6)))
    };
    agujerosNegros.push(ag);
    io.emit('elementalInvocadoAgujeroNegro', {
        id: ag.id, ownerId: socket.id,
        x: Math.round(centroX), y: Math.round(centroY), mapa,
        radio: SOMBRA_AGUJERO.RADIO, duracion: SOMBRA_AGUJERO.DURACION
    });
    io.to(socket.id).emit('mensaje', `${j.name} rasga la realidad: ¡agujero negro!`);
});

// ═══════════════════════════════════════════════════════════════
// ═══ HECHIZOS OPENVFX — skills nuevas con daño real en área ═══
// ═══════════════════════════════════════════════════════════════
const HECHIZOS_VFX_SERVER = {
    cometa:         { clase: 'MAGO', stat: 'atqFuego',      caminos: ['fuego', 'agua'], mana: 200, cd: 18000, radio: 110, elemento: 'fuego',     nvMin: 20 },
    rayo_orbital:   { clase: 'MAGO', stat: 'atqRayo',       caminos: null,                mana: 180, cd: 15000, radio: 110, elemento: 'rayo',      nvMin: 20 },
    granizada:      { clase: 'MAGO', stat: 'atqAgua',       caminos: ['agua'],            mana: 160, cd: 14000, radio: 130, elemento: 'hielo',     nvMin: 20 },
    lluvia_rocas:   { clase: 'MAGO', stat: 'atqTierra',     caminos: null,                mana: 160, cd: 14000, radio: 120, elemento: 'tierra',    nvMin: 20 },
    terreno_igneo:  { clase: 'MAGO', stat: 'atqFuego',      caminos: ['fuego'],           mana: 180, cd: 16000, radio: 130, elemento: 'fuego',     nvMin: 20 },
    gran_bola_fuego:{ clase: 'MAGO', stat: 'atqFuego',      caminos: ['fuego'],           mana: 300, cd: 25000, radio: 150, elemento: 'fuego',     nvMin: 30 },
    grieta:         { clase: 'MAGO', stat: 'atqOscuridad',  caminos: ['oscuridad'],       mana: 200, cd: 20000, radio: 120, elemento: 'oscuridad', nvMin: 20 },
    golpe_al_suelo: { clase: 'BARBARO', stat: 'fuerza',     caminos: null,                mana: 0,   cd: 18000, radio: 150, elemento: 'tierra',    nvMin: 1 },
    escudo:    { clase: 'CABALLERO', stat: 'fuerza',   caminos: null,                mana: 0,   cd: 12000, radio: 140, elemento: 'corte',     nvMin: 1 }
};

socket.on('hechizoVfx', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive || !data) return;
    const cfg = HECHIZOS_VFX_SERVER[data.skill];
    if (!cfg) return;
    if (j.className !== cfg.clase) { socket.emit('mensaje', `Solo ${cfg.clase} puede lanzar ${data.skill}`); return; }
    if (cfg.caminos && cfg.caminos.indexOf(j.magiaElegida) === -1) { socket.emit('mensaje', 'Este hechizo pertenece a otro camino de magia'); return; }
    if (cfg.stat && cfg.nvMin > 1 && (j.stats?.[cfg.stat] || 0) < cfg.nvMin) { socket.emit('mensaje', `Requiere ${cfg.stat} Nv.${cfg.nvMin}`); return; }
    const ahora = Date.now();
    const campoCd = 'cdHechizo_' + data.skill;
    if (ahora - (j[campoCd] || 0) < cfg.cd) { socket.emit('mensaje', 'Hechizo en cooldown'); return; }
    j[campoCd] = ahora;
    const pos = posicionDeJugador(socket.id);
    if (!pos) return;
    let cx = Number(data.x), cy = Number(data.y);
    if (!isFinite(cx) || !isFinite(cy)) {
        cx = pos.x; cy = pos.y;
    } else {
        if (getDistance(pos.x, pos.y, cx, cy) > 550) { cx = pos.x; cy = pos.y; }
        cx = Math.min(Math.max(cx, 50), 2950);
        cy = Math.min(Math.max(cy, 50), 2950);
    }
    const mapa = mapaDeJugador(socket.id) || 'principal';
    const danoBase = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 50)));
    const esCritico = !!(data.esCritico || data.criticoTexto);

    io.emit('hechizoVfxRemoto', { skill: data.skill, casterId: socket.id, x: Math.round(cx), y: Math.round(cy), mapa });

    if (mapa === 'nevado') {
        elementales.forEach(el => {
            if (!el.isAlive || getDistance(cx, cy, el.x, el.y) > cfg.radio) return;
            aplicarDanioElemental(el, socket.id, danoBase, esCritico);
        });
        return;
    }
    const afectados = [];
    esqueletos.forEach(e => { if (e.isAlive && !e.isAlly && getDistance(cx, cy, e.x, e.y) <= cfg.radio) afectados.push({ tipo: 'esqueleto', obj: e }); });
    if (demonlord.isAlive && demonlord.hp > 0 && getDistance(cx, cy, demonlord.x, demonlord.y) <= cfg.radio + 30) afectados.push({ tipo: 'demonlord', obj: demonlord });
    invocadores.forEach(i2 => { if (i2.isAlive && getDistance(cx, cy, i2.x, i2.y) <= cfg.radio) afectados.push({ tipo: 'invocador', obj: i2 }); });
    afectados.forEach(a => {
        if (a.tipo === 'esqueleto') daniarEsqueleto(a.obj, socket.id, danoBase, cfg.elemento, null, esCritico);
        else if (a.tipo === 'demonlord') {
            if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoBase);
            if (!demonlord.attackers) demonlord.attackers = [];
            if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoBase, hp: demonlord.hp, tipo: cfg.elemento, esCritico: esCritico });
            morirDemonlord(socket.id);
        } else if (a.tipo === 'invocador') daniarInvocador(a.obj.id, danoBase, socket.id, null, esCritico);
    });
});

// ═══ SKILL FX — retransmite el feedback visual de skills que no tienen evento propio ═══
const SKILLS_FX_REMOTAS = new Set(['flama', 'hellintheearth', 'filo_penetrante', 'golpe_brutal', 'grito_guerra', 'espadas_giratorias']);
const DIRS_FX = new Set(['Derecha', 'Izquierda', 'Arriba', 'Abajo']);
socket.on('skillFx', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive || !data || typeof data.skill !== 'string' || !SKILLS_FX_REMOTAS.has(data.skill)) return;
    const payload = { casterId: socket.id, skill: data.skill };
    for (const k of ['x', 'y', 'tx', 'ty']) {
        const v = Number(data[k]);
        if (isFinite(v)) payload[k] = Math.round(v);
    }
    if (DIRS_FX.has(data.dir)) payload.dir = data.dir;
    if (Array.isArray(data.puntos)) {
        payload.puntos = data.puntos.slice(0, 20)
            .map(p => [Math.round(Number(p && p[0]) || 0), Math.round(Number(p && p[1]) || 0)]);
    }
    socket.broadcast.emit('skillFxRemoto', payload);
});

// ═══ CLÉRIGO — Barrera (círculo de protección en aliados cercanos) ═══
socket.on('clerigoBarreira', () => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'Solo Clerigo'); return; }
    if (j.mana < 50) { socket.emit('mensaje', 'Mana insuficiente (50)'); return; }
    const ahora = Date.now();
    if (ahora - (j.cdClerigoBarreira || 0) < 25000) { socket.emit('mensaje', 'Barrera en cooldown'); return; }
    j.cdClerigoBarreira = ahora;
    j.mana -= 50;
    emitirStatsJugador(socket.id);
    const mapa = mapaDeJugador(socket.id) || 'principal';
    const pos = posicionDeJugador(socket.id);
    const RADIO = 220;
    io.emit('hechizoVfxRemoto', { skill: 'clerigo_barrera', casterId: socket.id, x: Math.round(pos.x), y: Math.round(pos.y), mapa });
    const buff = { fin: ahora + 8000, valor: 0.30 };
    const aplicar = (target) => { if (!target.buffs) target.buffs = {}; target.buffs.defFisica = Object.assign({}, buff); target.buffs.defMagica = Object.assign({}, buff); };
    aplicar(j);
    for (const id in players) {
        if (id === socket.id) continue;
        const p = players[id];
        if (!p || !p.isAlive) continue;
        if ((mapaDeJugador(id) || 'principal') !== mapa) continue;
        const pp = posicionDeJugador(id);
        if (getDistance(pos.x, pos.y, pp.x, pp.y) > RADIO) continue;
        if (!mismoEquipoClerigo(j.id, id)) continue;
        aplicar(p);
        emitirStatsJugador(id);
    }
    io.to(socket.id).emit('mensaje', `¡Barrera! +30% defensa por 8s`);
});

// ═══ NECRÓMANCER — Pulso Umbrío (círculo rúnico → invoca + pulso de oscuridad) ═══
// Casteo instantáneo en los pies del jugador: el círculo invoca un esqueleto
// aliado sin cadáver y, cuando irrumpe la luz (~1s), hiere con daño de
// oscuridad en área + posible maldición.
const PULSO_UMBRIO = { RADIO: 110, RETRASO: 950, CD: 10000, MANA: 60, CHANCE_MALDICION: 0.35 };
socket.on('pulsoUmbrio', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive || !data) return;
    if (j.className !== 'NECROMANCER') { socket.emit('mensaje', 'Solo Necromancer'); return; }
    if (mapaDeJugador(socket.id) !== 'principal') { socket.emit('mensaje', 'No disponible en Nevada'); return; }
    if ((j.stats?.atqOscuridad || 0) < 10) { socket.emit('mensaje', 'Requiere Oscuridad Nv.10'); return; }
    const ahora = Date.now();
    if (ahora - (j.cdPulsoUmbrio || 0) < PULSO_UMBRIO.CD) { socket.emit('mensaje', 'Pulso Umbrío en cooldown'); return; }
    if (j.mana < PULSO_UMBRIO.MANA) { socket.emit('mensaje', 'Mana insuficiente (60)'); return; }
    // El cliente marca al enemigo más cercano; el server valida el alcance.
    const tx = Number(data.x), ty = Number(data.y);
    if (!isFinite(tx) || !isFinite(ty)) return;
    const posP = posicionDeJugador(socket.id) || { x: j.x, y: j.y };
    if (getDistance(posP.x, posP.y, tx, ty) > 500) { socket.emit('mensaje', 'Fuera de alcance'); return; }
    const cxC = Math.min(Math.max(tx, 50), 2950);
    const cyC = Math.min(Math.max(ty, 50), 2950);
    const sxC = Math.min(Math.max(Number(j.x) || cxC, 50), 2950);
    const syC = Math.min(Math.max(Number(j.y) || cyC, 50), 2950);
    j.cdPulsoUmbrio = ahora;
    j.mana -= PULSO_UMBRIO.MANA;
    emitirStatsJugador(socket.id);
    const danoBase = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 50)));
    const esCritico = !!(data.esCritico || data.criticoTexto);
    // Círculo rúnico + marca oscura para el resto de jugadores.
    io.emit('hechizoVfxRemoto', { skill: 'pulso_umbrio', casterId: socket.id, x: Math.round(cxC), y: Math.round(cyC), mapa: 'principal' });
    io.emit('pulsoUmbrioCast', { casterId: socket.id, x: Math.round(cxC), y: Math.round(cyC), mapa: 'principal' });
    // Invoca un esqueleto aliado sin cadáver (máx. 15).
    const aliadosActuales = esqueletos.filter(e => e.isAlive && e.isAlly && e.ownerId === socket.id).length;
    if (aliadosActuales < 15) {
        const id = 'esqueleto_' + (nextSkeletonId++);
        let sx = sxC + (Math.random() * 80 - 40), sy = syC + (Math.random() * 80 - 40);
        sx = Math.min(Math.max(sx, 50), 2950); sy = Math.min(Math.max(sy, 50), 2950);
        const esq = { id: id, x: sx, y: sy, hp: CONFIG.SKELETON.MAX_HP, maxHp: CONFIG.SKELETON.MAX_HP, isAlive: true, isAlly: true, ownerId: socket.id, targetId: null, targetType: null, dir: 'Abajo', attackCooldown: 0, damageBonus: 0, baseDamage: CONFIG.SKELETON.ATTACK_DAMAGE, attackers: [], aturdido: false, mapa: 'principal', ultimoAtacante: 0, ultimoAtacanteId: null, reviviendoHasta: Date.now() + 1000 };
        refrescarStatsEsbirro(esq); esq.hp = esq.maxHp;
        esqueletos.push(esq);
        io.emit('esqueletoRevive', { id: id, x: sx, y: sy, ownerId: socket.id });
    }
    // La luz irrumpe del círculo: daño de oscuridad en área + posible maldición.
    const sid = socket.id;
    setTimeout(() => {
        const jj = players[sid];
        if (!jj) return;
        io.emit('pulsoUmbrioImpacto', { casterId: sid, x: Math.round(cxC), y: Math.round(cyC), mapa: 'principal' });
        const RADIO = PULSO_UMBRIO.RADIO;
        const golpeMaldicion = () => Math.random() < PULSO_UMBRIO.CHANCE_MALDICION;
        const afectados = [];
        esqueletos.forEach(e => { if (e.isAlive && !e.isAlly && getDistance(cxC, cyC, e.x, e.y) <= RADIO) afectados.push({ tipo: 'esqueleto', obj: e }); });
        if (demonlord.isAlive && demonlord.hp > 0 && getDistance(cxC, cyC, demonlord.x, demonlord.y) <= RADIO + 30) afectados.push({ tipo: 'demonlord', obj: demonlord });
        invocadores.forEach(i2 => { if (i2.isAlive && getDistance(cxC, cyC, i2.x, i2.y) <= RADIO) afectados.push({ tipo: 'invocador', obj: i2 }); });
        afectados.forEach(a => {
            if (a.tipo === 'esqueleto') {
                daniarEsqueleto(a.obj, sid, danoBase, 'oscuridad', null, esCritico);
                if (a.obj.isAlive && golpeMaldicion()) aplicarMaldicionAEnemigo(a.obj, sid);
            } else if (a.tipo === 'demonlord') {
                if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoBase);
                if (!demonlord.attackers) demonlord.attackers = [];
                if (!demonlord.attackers.includes(sid)) demonlord.attackers.push(sid);
                io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoBase, hp: demonlord.hp, tipo: 'oscuridad', esCritico: esCritico });
                if (demonlord.hp > 0 && golpeMaldicion()) aplicarMaldicionAEnemigo(demonlord, sid);
                morirDemonlord(sid);
            } else if (a.tipo === 'invocador') {
                daniarInvocador(a.obj.id, danoBase, sid, null, esCritico);
                if (golpeMaldicion()) aplicarMaldicionAEnemigo(a.obj, sid);
            }
        });
    }, PULSO_UMBRIO.RETRASO);
});

// ═══ PICOS DE TIERRA (skill base del Mago) ═══
// El cliente emite un evento por cada golpe (hit 1, 2 y 3). El golpe 3 paraliza.
socket.on('picosTierraHit', (data) => {
    const j = players[socket.id];
    if (!j || !j.isAlive) return;
    if (j.className !== 'MAGO') return;
    if (!data) return;
    if ((jugadoresEnMapa[socket.id] || 'principal') === 'nevado') return; // no disponible en Nevada
    const centroX = Number(data.targetX), centroY = Number(data.targetY);
    if (!isFinite(centroX) || !isFinite(centroY)) return;
    const pos = posicionDeJugador(socket.id);
    if (getDistance(pos.x, pos.y, centroX, centroY) > 600) return;
    const RADIO = Math.min(200, Math.max(20, Number(data.radio) || 70));
    const danoBase = Math.min(20000, Math.max(1, Math.floor(Number(data.dano) || 50)));
    const esCriticoTierra = !!(data.esCritico || data.criticoTexto);
    const paralizar = !!data.paralizar;
    const hit = Number(data.hit) || 1;

    const afectados = [];
    esqueletos.forEach(e => { if (e.isAlive && !e.isAlly && getDistance(centroX, centroY, e.x, e.y) <= RADIO) afectados.push({ tipo: 'esqueleto', obj: e }); });
    if (demonlord.isAlive && demonlord.hp > 0 && getDistance(centroX, centroY, demonlord.x, demonlord.y) <= RADIO + 30) afectados.push({ tipo: 'demonlord', obj: demonlord });
    invocadores.forEach(i2 => { if (i2.isAlive && getDistance(centroX, centroY, i2.x, i2.y) <= RADIO) afectados.push({ tipo: 'invocador', obj: i2 }); });

    afectados.forEach(a => {
        if (a.tipo === 'esqueleto') {
            // daniarEsqueleto con elemento 'tierra' ya aplica aturdimiento de 1.5s
            daniarEsqueleto(a.obj, socket.id, danoBase, 'tierra', null, esCriticoTierra);
        } else if (a.tipo === 'demonlord') {
            if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoBase);
            if (!demonlord.attackers) demonlord.attackers = [];
            if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
            io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoBase, hp: demonlord.hp, tipo: 'tierra', esCritico: esCriticoTierra });
            if (paralizar) aplicarAturdimiento('demonlord', 1.5, socket.id);
            morirDemonlord(socket.id);
        } else if (a.tipo === 'invocador') {
            daniarInvocador(a.obj.id, danoBase, socket.id, null, esCriticoTierra);
            if (paralizar) aplicarAturdimiento(a.obj.id, 1.5, socket.id);
        }
    });

    // Avisar a los DEMÁS jugadores una sola vez (para que vean los picos brotar)
    if (hit === 1) {
        socket.broadcast.emit('picosTierraVisualRemoto', {
            targetX: centroX,
            targetY: centroY,
            radio: RADIO,
            mapa: 'principal'
        });
    }
});


    socket.on('clerigoPhoton', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if (j.className !== 'CLERIGO') { socket.emit('mensaje', 'Solo Clerigo'); return; }
        if (j.mana < 20) { socket.emit('mensaje', 'Mana insuficiente (20)'); return; }
        const esCriticoPhoton = !!(data && (data.esCritico || data.criticoTexto));
        const ahora = Date.now();
        if (!j.cooldownPhoton) j.cooldownPhoton = 0;
        if (ahora - j.cooldownPhoton < 2000) { socket.emit('mensaje', `Photon en cooldown (${Math.ceil((2000 - (ahora - j.cooldownPhoton)) / 1000)}s)`); return; }

        // ═══ FIX: buscar el enemigo MÁS CERCANO para el origen del rayo
        // (igual que trueno, pero DESPUÉS danamos a TODOS en el radio de explosion)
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
        if (!objetivoCentro) { socket.emit('mensaje', 'No hay enemigos en rango (400px)'); return; }

        // ═══ Pagar el costo ANTES de aplicar el dano ═══
        j.mana -= 20;
        j.cooldownPhoton = ahora;

        // ═══ Calcular dano base (igual que antes) ═══
        const bs = CONFIG.PLAYER.BASE_STATS[j.class] || CONFIG.PLAYER.BASE_STATS.clerigo;
        let atqMagicoBase = (bs.baseDamage || 40) + ((j.stats?.inteligencia || 0) * 1.5);
        const luzBonus = getValorEspecialidad(socket.id, 'atqLuz');
        const juicioBonus = getValorEspecialidad(socket.id, 'juicio');
        let danoBase = Math.floor(atqMagicoBase * 0.6) + luzBonus + juicioBonus;
        if (j.buffs && j.buffs.oracion && Date.now() < j.buffs.oracion.fin) {
            danoBase = Math.floor(danoBase * (1 + j.buffs.oracion.danoBonus));
        }
        // Crítico (incluye gemas Diamante): el cliente tira la chance y avisa; el daño se multiplica acá.
        if (esCriticoPhoton) danoBase = Math.floor(danoBase * 1.5);

        // ═══ Radio de explosion (igual que en el cliente: RADIO_EXPLOSION = 45) ═══
        const RADIO_EXPLOSION = 60;   // un poco mas grande que el visual (45) para que se sienta bien
        const cx = objetivoCentro.x;
        const cy = objetivoCentro.y;

        // ═══ Golpear a TODOS los esqueletos enemigos dentro del radio ═══
        let impactos = 0;
        if (enNevado) {
            elementales.forEach(el => {
                if (!el.isAlive) return;
                if (getDistance(cx, cy, el.x, el.y) > RADIO_EXPLOSION) return;
                aplicarDanioElemental(el, socket.id, danoBase, esCriticoPhoton);
                impactos++;
            });
        } else {
        esqueletos.forEach(e => {
            if (!e.isAlive || e.isAlly || e.mapa !== 'principal') return;
            const dist = getDistance(cx, cy, e.x, e.y);
            if (dist <= RADIO_EXPLOSION) {
                daniarEsqueleto(e, socket.id, danoBase, 'luz', null, esCriticoPhoton);
                impactos++;
            }
        });

        // ═══ Golpear a TODOS los invocadores dentro del radio ═══
        invocadores.forEach(inv => {
            if (!inv.isAlive) return;
            const dist = getDistance(cx, cy, inv.x, inv.y);
            if (dist <= RADIO_EXPLOSION) {
                daniarInvocador(inv.id, danoBase, socket.id, null, esCriticoPhoton);
                impactos++;
            }
        });

        // ═══ Golpear al Demonlord si esta dentro del radio ═══
        if (demonlord.isAlive && demonlord.hp > 0) {
            const dist = getDistance(cx, cy, demonlord.x, demonlord.y);
            if (dist <= RADIO_EXPLOSION + 20) {   // +20 porque el Demonlord es grande
                if (!dlInmune()) demonlord.hp = Math.max(0, demonlord.hp - danoBase);
                if (!demonlord.attackers) demonlord.attackers = [];
                if (!demonlord.attackers.includes(socket.id)) demonlord.attackers.push(socket.id);
                io.emit('enemyDamaged', { id: 'demonlord', x: demonlord.x, y: demonlord.y, dmg: danoBase, hp: demonlord.hp, esCritico: esCriticoPhoton });
                impactos++;
                morirDemonlord(socket.id);
            }
        }

        }

        // ═══ Efecto visual en el punto de impacto ═══
        io.emit('clerigoPhotonEffect', {
            curadorId: socket.id,
            curadorNombre: j.name,
            targetId: idCentro,
            targetType: tipoCentro,
            targetX: cx,
            targetY: cy,
            mapa: enNevado ? 'nevado' : 'principal',
            dano: danoBase,
            esCritico: esCriticoPhoton,
            impactos: impactos
        });
        emitirStatsJugador(socket.id);

        if (impactos === 0) {
            socket.emit('mensaje', `Photon detono pero no golpeo a nadie`);
        } else {
            socket.emit('mensaje', `Photon golpeo a ${impactos} enemigo(s) por ${danoBase} de dano c/u`);
        }
    });
    // ═══════════════════════════════════════════════════════════════
    // ═══ NUEVO: BUFFS DEL CLÉRIGO ═══
    // ═══════════════════════════════════════════════════════════════
    function aplicarBuffClerigo(socketId, data, tipoBuff, valorBuff, targetId) {
        const j = players[socketId];
        if (!j || !j.isAlive) return;
        if (j.className !== 'CLERIGO') { io.to(socketId).emit('mensaje', 'Solo Clerigo'); return; }
        if (nivelEspecialidadJugador(socketId, 'fe') < 10) { io.to(socketId).emit('mensaje', 'Requiere Fe Nv.10 para los buffs'); return; }
        if (j.mana < 30) { io.to(socketId).emit('mensaje', 'Mana insuficiente (30)'); return; }
        const ahora = Date.now();
        const campoCooldown = 'cooldown' + tipoBuff.charAt(0).toUpperCase() + tipoBuff.slice(1);
        if (!j[campoCooldown]) j[campoCooldown] = 0;
        if (ahora - j[campoCooldown] < 20000) { io.to(socketId).emit('mensaje', `Buff en cooldown (${Math.ceil((20000 - (ahora - j[campoCooldown])) / 1000)}s)`); return; }
        const target = aliadoClerigo(targetId);
        if (!target || !target.isAlive) { io.to(socketId).emit('mensaje', 'Target invalido'); return; }
        const curadorEnNevado = (jugadoresEnMapa[socketId] || 'principal') === 'nevado';
        const targetEnNevado = mapaAliadoClerigo(target) === 'nevado';
        if (curadorEnNevado !== targetEnNevado) { io.to(socketId).emit('mensaje', 'Estan en mapas distintos'); return; }
        const jx = curadorEnNevado ? (j.nevadoX !== undefined ? j.nevadoX : 1500) : j.x;
        const jy = curadorEnNevado ? (j.nevadoY !== undefined ? j.nevadoY : 2700) : j.y;
        const posTarget = posicionAliadoClerigo(target);
        const tx = posTarget.x, ty = posTarget.y;
        if (getDistance(jx, jy, tx, ty) > 200) { io.to(socketId).emit('mensaje', 'Muy lejos (max 200px)'); return; }
        j.mana -= 30;
        j[campoCooldown] = ahora;
        aplicarBuffAliadoClerigo(target, tipoBuff, { fin: ahora + 15000, valor: valorBuff });
        io.emit('clerigoBuffEffect', { curadorId: socketId, curadorNombre: j.name, targetId: targetId, targetNombre: target.name, tipoBuff: tipoBuff, valor: valorBuff, x: Math.round(tx), y: Math.round(ty), mapa: curadorEnNevado ? 'nevado' : 'principal' });
        emitirStatsJugador(socketId);
        emitirStatsAliadoClerigo(target);
        io.to(socketId).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Buff ${tipoBuff} aplicado a ${target.name} por 15s` });
        notificarAliadoClerigo(target, `${j.name} te aplico Buff ${tipoBuff} por 15s`);
    }
    socket.on('clerigoBuffAtkFisico', (data) => { aplicarBuffClerigo(socket.id, data, 'atkFisico', 0.25, data.targetId); });
    socket.on('clerigoBuffAtkMagico', (data) => { aplicarBuffClerigo(socket.id, data, 'atkMagico', 0.25, data.targetId); });
    socket.on('clerigoBuffDefFisica', (data) => { aplicarBuffClerigo(socket.id, data, 'defFisica', 0.20, data.targetId); });
    socket.on('clerigoBuffDefMagica', (data) => { aplicarBuffClerigo(socket.id, data, 'defMagica', 0.20, data.targetId); });

// ═══════════════════════════════════════════════════════════════
// ═══ PLEGARIAS — Ayuda divina automatica del Clerigo ═══
// ═══════════════════════════════════════════════════════════════
socket.on('plegariasAyuda', (data) => {
    console.log('[TEST PLEGARIA] Handler ejecutado. data:', JSON.stringify(data));

    const j = players[socket.id];
    if (!j || !j.isAlive) { console.log('[TEST PLEGARIA] Corto: j no existe o no esta vivo'); return; }
    if (j.className !== 'CLERIGO') { console.log('[TEST PLEGARIA] Corto: no es CLERIGO'); return; }

    // Desbloqueo: Fe >= 5 y Juicio >= 5
    const nivelFe = nivelEspecialidadJugador(socket.id, 'fe');
    const nivelJuicio = j.stats?.juicio || 0;
    if (nivelFe < 5 || nivelJuicio < 5) { console.log(`[TEST PLEGARIA] Corto: fe=${nivelFe} juicio=${nivelJuicio} (necesita >=5)`); return; }

    // FIX: usar el nivelPlegarias que viene del CLIENTE (data), no el del server
    const nivelPlegarias = j.stats?.plegarias || 0;
    if (nivelPlegarias <= 0) { console.log('[TEST PLEGARIA] Corto: plegarias<=0 (data=' + data.nivelPlegarias + ', server=' + (j.stats?.plegarias || 0) + ')'); return; }

    const targetId = data.targetId;
    const target = aliadoClerigo(targetId);
    if (!target || !target.isAlive) { console.log('[TEST PLEGARIA] Corto: target invalido'); return; }
    const mapaTarget = mapaAliadoClerigo(target);
    if (mapaDeJugador(socket.id) !== mapaTarget) { socket.emit('mensaje', 'Estan en mapas distintos'); return; }
    const origen = posicionDeJugador(socket.id);
    const destino = posicionAliadoClerigo(target);
    if (getDistance(origen.x, origen.y, destino.x, destino.y) > 300) { socket.emit('mensaje', 'Muy lejos (max 300px)'); return; }

    console.log(`[SERVER PLAGARIA] ${j.name} → ${target.name} | tipo=${data.tipoAyuda} | nivel=${nivelPlegarias}`);

    // ═══ Efecto visual para TODOS ═══
    io.emit('plegariaEfecto', {
        x: destino.x,
        y: destino.y,
        tipoAyuda: data.tipoAyuda,
        curadorId: socket.id,
        curadorNombre: j.name,
        targetId: targetId,
        targetNombre: target.name,
        mapa: mapaTarget
    });
    console.log('[TEST PLEGARIA] EMIT EJECUTADO');

    const porcentaje = Math.min(1.0, nivelPlegarias * 0.02);
    const tipoAyuda = data.tipoAyuda;

    // ─── Curacion ───
    if (tipoAyuda === 'vida') {
        const curacion = Math.floor(target.maxHp * porcentaje);
        const hpAntes = target.hp;
        const real = curarAliadoClerigo(target, curacion);
        console.log(`[SERVER PLAGARIA VIDA] ${target.name}: ${hpAntes} → ${target.hp}/${target.maxHp} (+${real})`);
        emitirStatsAliadoClerigo(target);
        notificarAliadoClerigo(target, `Plegaria te curo ${real} HP`);
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Plegaria curo a ${target.name} (+${real} HP)` });
    }
    // ─── Restauracion de mana ───
    else if (tipoAyuda === 'mana') {
        const restauracion = Math.floor((target.maxMana || 100) * porcentaje);
        const manaAntes = target.mana || 0;
        const real = target.esElementalInvocado
            ? restaurarRecursoElemental(targetId, 'mana', restauracion)
            : Math.min(target.maxMana || 100, manaAntes + restauracion) - manaAntes;
        if (!target.esElementalInvocado) target.mana += real;
        if (!target.esElementalInvocado) {
            io.to(targetId).emit('plegariasMana', { mana: target.mana, maxMana: target.maxMana || 100, restaurado: real });
        }
        emitirStatsAliadoClerigo(target);
        notificarAliadoClerigo(target, `Plegaria te restauro ${real} mana`);
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Plegaria restauro mana a ${target.name} (+${real})` });
    }
    // ─── Restauracion de aguante ───
    else if (tipoAyuda === 'aguante') {
        if (target.esElementalInvocado) {
            restaurarRecursoElemental(targetId, 'aguante', Math.floor(100 * porcentaje));
            emitirStatsAliadoClerigo(target);
            notificarAliadoClerigo(target, 'Plegaria restauro tu aguante');
        } else {
            io.to(targetId).emit('plegariasAguante', { cantidad: porcentaje });
        }
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Plegaria restauro aguante a ${target.name}` });
    }
    // ─── Buff de ataque fisico ───
    else if (tipoAyuda === 'buff_atk') {
        aplicarBuffAliadoClerigo(target, 'atkFisico', { fin: Date.now() + 10000, valor: porcentaje });
        io.emit('clerigoBuffEffect', {
            curadorId: socket.id, curadorNombre: j.name,
            targetId: targetId, targetNombre: target.name,
            tipoBuff: 'atkFisico', valor: porcentaje,
            x: destino.x, y: destino.y, mapa: mapaTarget
        });
        emitirStatsAliadoClerigo(target);
        notificarAliadoClerigo(target, `Plegaria: +${Math.floor(porcentaje*100)}% dano fisico por 10s`);
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Plegaria bendijo a ${target.name} (+${Math.floor(porcentaje*100)}% ATQ fisico)` });
    }
    // ─── Buff de defensa fisica ───
    else if (tipoAyuda === 'buff_def') {
        aplicarBuffAliadoClerigo(target, 'defFisica', { fin: Date.now() + 10000, valor: porcentaje });
        io.emit('clerigoBuffEffect', {
            curadorId: socket.id, curadorNombre: j.name,
            targetId: targetId, targetNombre: target.name,
            tipoBuff: 'defFisica', valor: porcentaje,
            x: destino.x, y: destino.y, mapa: mapaTarget
        });
        emitirStatsAliadoClerigo(target);
        notificarAliadoClerigo(target, `Plegaria: +${Math.floor(porcentaje*100)}% defensa fisica por 10s`);
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Plegaria protegio a ${target.name} (+${Math.floor(porcentaje*100)}% DEF fisica)` });
    }
    // ─── Purificar ───
    else if (tipoAyuda === 'purificar') {
        if (!target.esElementalInvocado && estadosAlterados[targetId]) {
            delete estadosAlterados[targetId];
            io.emit('estadoTerminado', { id: targetId, tipo: 'todos', mapa: mapaTarget });
        }
        const curacion = Math.floor(target.maxHp * 0.05);
        const real = curarAliadoClerigo(target, curacion);
        emitirStatsAliadoClerigo(target);
        notificarAliadoClerigo(target, `Plegaria te purifico (+${real} HP)`);
        io.to(socket.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Plegaria purifico a ${target.name}` });
    }
});
    // ═══════════════════════════════════════════════════════════════
    // ═══ FIN SKILLS DEL CLÉRIGO ═══
    // ═══════════════════════════════════════════════════════════════

    socket.on('furiaNecrotica', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'NECROMANCER') { socket.emit('mensaje', 'Solo Necromancer'); return; }
        if (mapaDeJugador(socket.id) !== 'principal') { socket.emit('mensaje', 'No hay esqueletos en Nevada'); return; }
        const now = Date.now();
        const last = skillCooldowns[socket.id].furiaNecrotica;
        if (last > 0 && now - last < 120000) { socket.emit('mensaje', 'Cooldown'); return; }
        const aliados = esqueletos.filter(e => e.isAlly === true && e.ownerId === socket.id && e.isAlive === true);
        const cant = aliados.length;
        if (cant === 0) { socket.emit('mensaje', 'Sin esqueletos'); return; }
        
        // Obtener la zona de dificultad donde está el jugador
        const pos = posicionDeJugador(socket.id);
        const zona = tipoZonaDificultad(pos.x, pos.y, 'principal');
        
        // Calcular bonus según la zona
        let bonusVelocidad = CONFIG.NECROMANCER.FURIA_MULTIPLIER - 1; // base
        let esqueletosExtra = 0;
        
        if (zona) {
            if (zona.tipo === 'rojo') {
                bonusVelocidad = 2.0; // velocidad x3
                esqueletosExtra = 3; // invocar 3 esqueletos extra
            } else if (zona.tipo === 'naranja') {
                bonusVelocidad = 1.0; // velocidad x2
                esqueletosExtra = 2; // invocar 2 esqueletos extra
            } else if (zona.tipo === 'amarillo') {
                bonusVelocidad = 0.5; // velocidad x1.5
                esqueletosExtra = 1; // invocar 1 esqueleto extra
            }
        }
        
        const cost = cant * 10;
        if (j.hp <= cost) { socket.emit('mensaje', `Necesitas más de ${cost} de vida`); return; }
        j.hp = j.hp - cost;
        emitirStatsJugador(socket.id);
        const bonus = CONFIG.NECROMANCER.FURIA_MULTIPLIER - 1;
        const bonusDamage = Math.floor(CONFIG.SKELETON.ATTACK_DAMAGE * bonus);
        const ids = [];
        aliados.forEach(e => {
            e.damageBonus = bonusDamage;
            e.speedBonus = bonusVelocidad;
            ids.push(e.id);
        });
        
        // Invocar esqueletos extra en zonas peligrosas
        if (esqueletosExtra > 0) {
            for (let i = 0; i < esqueletosExtra; i++) {
                const posSpawn = posicionSpawnEnemigo();
                // Spawnear cerca del jugador, no en random spawn
                const angulo = Math.random() * Math.PI * 2;
                const dist = 80 + Math.random() * 60;
                const sx = pos.x + Math.cos(angulo) * dist;
                const sy = pos.y + Math.sin(angulo) * dist;
                
                const nuevoEsqueleto = {
                    id: 'esqueleto_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
                    x: sx, y: sy,
                    hp: CONFIG.SKELETON.MAX_HP,
                    maxHp: CONFIG.SKELETON.MAX_HP,
                    isAlive: true,
                    isAlly: true,
                    ownerId: socket.id,
                    damageBonus: bonusDamage,
                    speedBonus: bonusVelocidad,
                    dir: 'Abajo',
                    targetId: null,
                    targetType: null,
                    attackCooldown: 0,
                    ultimoAtacante: 0,
                    ultimoAtacanteId: null,
                    aturdirido: false,
                    mapa: 'principal'
                };
                esqueletos.push(nuevoEsqueleto);
                ids.push(nuevoEsqueleto.id);
                
                // Emitir nuevo esqueleto a todos
                io.emit('esqueletoNew', {
                    id: nuevoEsqueleto.id,
                    x: nuevoEsqueleto.x,
                    y: nuevoEsqueleto.y,
                    isAlly: true,
                    ownerId: socket.id,
                    dir: nuevoEsqueleto.dir
                });
            }
        }
        
        skillCooldowns[socket.id].furiaNecrotica = now;
        io.emit('furiaNecroticaEffect', {
            playerId: socket.id,
            duracion: CONFIG.NECROMANCER.FURIA_DURATION,
            esqueletosIds: ids,
            bonusPorcentaje: bonus,
            bonusVelocidad: bonusVelocidad,
            esqueletosExtra: esqueletosExtra,
            zonaTipo: zona ? zona.tipo : null
        });
        setTimeout(() => {
            esqueletos.forEach(e => {
                if (ids.includes(e.id)) {
                    e.damageBonus = 0;
                    e.speedBonus = 0;
                }
            });
            io.emit('furiaNecroticaEnd', { playerId: socket.id, esqueletosIds: ids });
        }, CONFIG.NECROMANCER.FURIA_DURATION);
    });

    socket.on('crearProyectil', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || !data) return;
        const targetX = Number(data.targetX), targetY = Number(data.targetY);
        if (!isFinite(targetX) || !isFinite(targetY)) return;
        const origen = posicionDeJugador(socket.id);
        if (getDistance(origen.x, origen.y, targetX, targetY) > 800) return;
        const clase = j.className || j.class;
        if (clase === 'NECROMANCER') {
            const costoMana = 10;
            if (j.mana < costoMana) { socket.emit('mensaje', 'Maná insuficiente (10)'); return; }
            j.mana = j.mana - costoMana;
            emitirStatsJugador(socket.id);
        }
        const proyectil = {
            playerId: socket.id,
            origenX: origen.x,
            origenY: origen.y,
            targetX,
            targetY,
            damage: Math.min(20000, Math.max(1, Math.floor(Number(data.damage) || 1))),
            clase: clase,
            skill: typeof data.skill === 'string' ? data.skill : null,
            mapa: mapaDeJugador(socket.id)
        };
        socket.broadcast.emit('proyectilCreado', proyectil);
    });
socket.on('solicitarEsqueletos', () => { if (players[socket.id] && mapaDeJugador(socket.id) === 'principal') socket.emit('esqueletosIniciales', esqueletos.filter(e => e.isAlive === true)); });
socket.on('solicitarJugadoresActuales', () => {
    const jugadoresMismoMapa = {};
    const miMapa = jugadoresEnMapa[socket.id] || 'principal';
    for (let id in players) {
        if (id !== socket.id && players[id] && (jugadoresEnMapa[id] || 'principal') === miMapa) {
            jugadoresMismoMapa[id] = players[id];
        }
    }
    socket.emit('currentPlayers', anotarFarolJugadores(jugadoresMismoMapa));
});
    socket.on('solicitarRanking', () => {
        const completo = obtenerJugadoresRanking();
        const ranking = completo.slice(0, 10);
        const lordId = completo.length ? completo[0].id : null;
        const titulos = {};
        for (let id in players) { const t = textoTituloJugador(id, id === lordId); if (t) titulos[id] = t; }
        socket.emit('rankingTop10', { ranking: ranking });
        socket.emit('titulosJugadores', { titulos });
        socket.emit('rankingLigas', { ranking: obtenerRankingLigas() });
    });
    // Honor +5 por completar una mision individual del NPC (Aldric). Las misiones de liga ya suman honor en completarMision().
    socket.on('honorMisionNpc', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        sumarHonorJugador(socket.id, HONOR_POR_MISION);
    });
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
        if (!targetId) { socket.emit('mensaje', 'Jugador no encontrado'); return; }
        if (targetId === socket.id) { socket.emit('mensaje', 'No puedes invitarte a ti mismo'); return; }
        invitacionesPendientes[targetId] = { de: socket.id, nombre: players[socket.id].name, timestamp: Date.now() };
        io.to(targetId).emit('invitacionRecibida', { de: socket.id, nombre: players[socket.id].name });
        socket.emit('mensaje', `Invitacion enviada a ${nombre}`);
    });
    socket.on('solicitarPoder', () => { if (players[socket.id]) { const poder = calcularPoderJugador(socket.id); socket.emit('poderJugador', { poder: poder }); } });
    socket.on('actualizarAuraCaballero', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'CABALLERO' || !data) return;
        const pos = posicionDeJugador(socket.id);
        socket.broadcast.emit('auraCaballeroUpdate', { id: socket.id, visible: !!data.visible, x: pos.x, y: pos.y, scale: Number(data.scale) || 1, alpha: Number(data.alpha) || 0, mapa: mapaDeJugador(socket.id) });
    });
    socket.on('esqueletosEnAura', (data) => {
        if (mapaDeJugador(socket.id) === 'principal' && data && Array.isArray(data.ids)) esqueletosEnAuraSacrificio[socket.id] = data.ids;
    });
    socket.on('activarSacrificio', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'CABALLERO' || (j.stats?.sacrificio || 0) <= 0) return;
        const tid = playerTeam[socket.id];
        if (tid && teams[tid]) {
            let yaHayAura = false;
            teams[tid].miembros.forEach(m => { if (m !== socket.id && mapaDeJugador(m) === mapaDeJugador(socket.id) && sacrificioActivoServer[m]) { yaHayAura = true; } });
            if (yaHayAura) { socket.emit('mensaje', 'Ya hay un aura de sacrificio activa en tu equipo'); return; }
        }
        sacrificioActivoServer[socket.id] = true;
        // Emitir a todos los jugadores para sincronizar el aura visual
        const pos = posicionDeJugador(socket.id);
        const escala = 1 + ((j.stats?.sacrificio || 0) / 25);
        io.emit('auraCaballeroUpdate', { id: socket.id, visible: true, x: pos.x, y: pos.y, scale: escala, alpha: 0.7, mapa: mapaDeJugador(socket.id) });
    });
    socket.on('desactivarSacrificio', () => { sacrificioActivoServer[socket.id] = false; });
    socket.on('activarCubrirseEscudo', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || (j.className !== 'CABALLERO' && j.className !== 'WARRIOR')) return;
        const clase = (data && data.clase) || j.className;
        const skillId = (data && data.skillId) || 'escudo';
        const esEscudo = (clase === 'CABALLERO' || clase === 'WARRIOR') && skillId === 'escudo';
        cubrirseEscudoActivoServer[socket.id] = { clase: clase, esEscudo: esEscudo, skillId: skillId };
        io.emit('cubrirseEscudoUpdate', { id: socket.id, visible: true, clase: clase, skillId: skillId, mapa: mapaDeJugador(socket.id) });
    });
    socket.on('desactivarCubrirseEscudo', () => {
        cubrirseEscudoActivoServer[socket.id] = false;
        io.emit('cubrirseEscudoUpdate', { id: socket.id, visible: false, mapa: mapaDeJugador(socket.id) });
    });
    socket.on('sacrificioAuraCruzar', (data) => {
        if (!data || !data.targetId) return;
        // Emitir a todos los jugadores para que todos vean el efecto de cruzar el aura
        io.emit('sacrificioAuraCruzar', data);
    });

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
                socket.emit('mensaje', `${t.nombre} [${cf.mapa || 'principal'}] en X: ${Math.floor(cf.x)}, Y: ${Math.floor(cf.y)} | ${cf.abierto ? 'ABIERTO' : 'DISPONIBLE'} | Llave: ${ITEMS_LLAVE[t.llave].nombre}`);
                socket.emit('cofreEstado', datosCofre(cf));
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
            cofres.forEach(cf => {
                if (cf.tipo !== 'navideno') cf.tipo = sortearTipoCofre();
                cf.abierto = false;
                reubicarCofre(cf);
                io.emit('cofreNuevo', datosCofre(cf));
            });
            return;
        }
        if (msg === '/anillo') { dropearItem(j.x, j.y, 'anillo_cura_3'); return; }
        if (msg === '/collar') { ['fuego','agua','viento','rayo','luz','oscuridad'].forEach((el, i) => { dropearItem(j.x + (i - 2.5) * 45, j.y, 'collar_' + el + '_3'); }); io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} invoco los 6 Collares Elementales +++` }); return; }
        if (msg.startsWith('/collar ')) { const parts = msg.split(' '); const el = (parts[1] || '').toLowerCase(); const t = parseInt(parts[2]) || 1; if (['fuego','agua','viento','rayo','luz','oscuridad'].includes(el) && t >= 1 && t <= 3) { dropearItem(j.x, j.y, 'collar_' + el + '_' + t); } else { socket.emit('mensaje', 'Uso: /collar <fuego|agua|viento|rayo|luz|oscuridad> [1-3]'); } return; }
        if (msg === '/ranking' || msg === '/top') { const ranking = obtenerTop10(); socket.emit('rankingTop10', { ranking: ranking }); return; }
        if (msg === '/poder' || msg === '/power') { const poder = calcularPoderJugador(socket.id); socket.emit('mensaje', `Tu poder de combate: ${poder}`); return; }
        if (msg.startsWith('/poder ')) { const nombre = msg.split(' ')[1]; for (let id in players) { if (players[id].name.toLowerCase() === nombre.toLowerCase()) { const poder = calcularPoderJugador(id); socket.emit('mensaje', `Poder de ${players[id].name}: ${poder}`); return; } } socket.emit('mensaje', 'Jugador no encontrado'); return; }
        if (msg.startsWith('/invitar ')) { const nombre = msg.split(' ').slice(1).join(' '); for (let id in players) { if (players[id].name.toLowerCase() === nombre.toLowerCase() && id !== socket.id) { invitacionesPendientes[id] = { de: socket.id, nombre: j.name, timestamp: Date.now() }; io.to(id).emit('chatMessage', { type: 'invitacion', name: j.name, msg: `${j.name} te invita a su team. Escribe /aceptar para unirte` }); io.to(id).emit('invitacionRecibida', { de: socket.id, nombre: j.name }); socket.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Invitacion enviada a ${players[id].name}` }); return; } } socket.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'Jugador no encontrado' }); return; }
        if (msg.startsWith('/equipo ')) { const nombre = msg.slice(8).trim().toLowerCase(); for (let id in players) { if (id !== socket.id && players[id].name.toLowerCase() === nombre) { invitacionesPendientes[id] = { de: socket.id, nombre: j.name, timestamp: Date.now() }; io.to(id).emit('chatMessage', { type: 'invitacion', name: j.name, msg: `${j.name} te invita a su team. Escribe /aceptar para unirte` }); io.to(id).emit('invitacionRecibida', { de: socket.id, nombre: j.name }); socket.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `Invitacion enviada a ${players[id].name}` }); return; } } socket.emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'Jugador no encontrado' }); return; }
        if (msg === '/duelo') {
            const lista = Object.keys(players).filter(id => id !== socket.id && players[id].isAlive && mapaDeJugador(id) === 'principal');
            if (!lista.length) { socket.emit('mensaje', 'No hay otros jugadores vivos en el mapa principal'); return; }
            socket.emit('mensaje', 'Jugadores: ' + lista.map(id => players[id].name).join(', ') + ' — usa /duelo <nombre>');
            return;
        }
        if (msg.startsWith('/duelo ')) {
            const nombre = msg.slice(7).trim().toLowerCase();
            let objetivoId = null;
            for (let id in players) { if (id !== socket.id && players[id].name.toLowerCase() === nombre) { objetivoId = id; break; } }
            if (!objetivoId) { socket.emit('mensaje', 'Jugador no encontrado'); return; }
            procesarInvitacionDuelo(socket, objetivoId);
            return;
        }
        if (msg === '/stats') { const j2 = players[socket.id]; if (j2) { if (isNaN(j2.stats?.puntosDisponibles)) { if (!j2.stats) j2.stats = {}; j2.stats.puntosDisponibles = 5; } if (isNaN(j2.stats?.puntosEspecialidad)) { if (!j2.stats) j2.stats = {}; j2.stats.puntosEspecialidad = 0; } socket.emit('mensaje', `Nivel: ${j2.level || 1} | Puntos: ${j2.stats?.puntosDisponibles || 0} | Especialidad: ${j2.stats?.puntosEspecialidad || 0}`); } return; }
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
        // ═══ NUEVO: COMANDOS DE LIGA Y PILARES ═══
        if (msg === '/liga') {
            const liga = getLigaDeJugador(socket.id);
            if (!liga) { socket.emit('mensaje', 'No estas en una liga'); return; }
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
        let objetivoId = data.playerId;
        let objetivo = players[objetivoId];
        // Si playerId es un nombre en lugar de socket.id, buscar por nombre
        if (!objetivo && typeof objetivoId === 'string') {
            for (let id in players) {
                if (players[id].name.toLowerCase() === objetivoId.toLowerCase()) {
                    objetivoId = id;
                    objetivo = players[id];
                    break;
                }
            }
        }
        if (!j || !objetivo) { socket.emit('mensaje', 'Jugador no encontrado'); return; }
        if (!objetivo.isAlive) { socket.emit('mensaje', 'El jugador esta muerto'); return; }
        invitacionesPendientes[objetivoId] = { de: socket.id, nombre: j.name, timestamp: Date.now() };
        io.to(objetivoId).emit('invitacionRecibida', { de: socket.id, nombre: j.name });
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

    // ═══ DUELOS PVP ═══
    socket.on('invitarDuelo', (data) => {
        if (!data || !data.playerId) return;
        procesarInvitacionDuelo(socket, data.playerId);
    });

    socket.on('responderDuelo', (data) => {
        const pend = duelosPendientes[socket.id];
        if (!pend) { socket.emit('mensaje', 'No tenes duelos pendientes'); return; }
        delete duelosPendientes[socket.id];
        const de = players[pend.de];
        if (!data || !data.aceptar) {
            if (de) { io.to(pend.de).emit('dueloRechazado', { por: socket.id }); io.to(pend.de).emit('mensaje', `${players[socket.id] ? players[socket.id].name : 'Alguien'} rechazo tu duelo`); }
            return;
        }
        if (!de || !de.isAlive || !players[socket.id] || !players[socket.id].isAlive) { socket.emit('mensaje', 'La invitacion de duelo ya no es valida'); return; }
        if (Date.now() - pend.timestamp > 60000) { socket.emit('mensaje', 'La invitacion de duelo expiro'); io.to(pend.de).emit('mensaje', 'La invitacion de duelo expiro'); return; }
        if (jugadorDuelo[pend.de] || jugadorDuelo[socket.id]) { socket.emit('mensaje', 'Uno de los jugadores ya esta en un duelo'); io.to(pend.de).emit('mensaje', 'No se pudo iniciar el duelo'); return; }
        if (mapaDeJugador(pend.de) !== 'principal' || mapaDeJugador(socket.id) !== 'principal') { socket.emit('mensaje', 'El duelo solo se puede iniciar en el mapa principal'); io.to(pend.de).emit('mensaje', 'No se pudo iniciar el duelo'); return; }
        // Equipos del duelo: solo miembros vivos y en el mapa principal.
        const eqA = new Set([...equipoActualDeJugador(pend.de)].filter(id => players[id] && players[id].isAlive && mapaDeJugador(id) === 'principal'));
        const eqB = new Set([...equipoActualDeJugador(socket.id)].filter(id => players[id] && players[id].isAlive && mapaDeJugador(id) === 'principal'));
        if (!eqA.size || !eqB.size) { socket.emit('mensaje', 'No hay participantes vivos para el duelo'); io.to(pend.de).emit('mensaje', 'No se pudo iniciar el duelo'); return; }
        let solapa = false;
        for (const id of eqB) { if (eqA.has(id)) { solapa = true; break; } }
        if (solapa) { socket.emit('mensaje', 'No puedes retar a tu propio equipo'); return; }
        const dueloId = 'duelo_' + (++contadorDuelo);
        duelosActivos[dueloId] = { a: eqA, b: eqB };
        eqA.forEach(id => { jugadorDuelo[id] = dueloId; });
        eqB.forEach(id => { jugadorDuelo[id] = dueloId; });
        const nombresA = nombresDeSetIds(eqA);
        const nombresB = nombresDeSetIds(eqB);
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `⚔️ ¡DUELO! ${nombresA} vs ${nombresB}!` });
        [...eqA, ...eqB].forEach(id => {
            const esA = eqA.has(id);
            const rivalesIds = [...(esA ? eqB : eqA)];
            const rivales = rivalesIds.map(rid => players[rid] ? players[rid].name : '?');
            io.to(id).emit('dueloIniciado', { dueloId, soyEquipoA: esA, rivales, rivalesIds });
        });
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
        setTimeout(() => { const idx = rocas.findIndex(r => r.id === roca.id); if (idx !== -1) { const pos = posicionSpawnEnemigo(); rocas[idx].activo = true; rocas[idx].x = pos.x; rocas[idx].y = pos.y; io.emit('rocaRespawn', { id: rocas[idx].id, x: rocas[idx].x, y: rocas[idx].y }); } }, CONFIG.ROCAS.RESPAWN_TIME);
    });

    socket.on('picarMina', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        // La mina es autoritativa del servidor: buscamos la mina por id (o por cercanía si no viene id).
        let mina = null;
        if (data && data.minaId) mina = minas.find(m => m.id === data.minaId && m.activo);
        if (!mina) mina = minas.find(m => m.activo && data && getDistance(data.x, data.y, m.x, m.y) < 90);
        if (!mina) return;
        if (getDistance(j.x, j.y, mina.x, mina.y) > 110) { socket.emit('mensaje', 'Muy lejos'); return; }
        // Mina sin materiales: NO desaparece, solo avisa.
        if (!mina.materiales || mina.materiales <= 0) { socket.emit('minaSinMateriales', { id: mina.id, x: mina.x, y: mina.y }); return; }
        mina.materiales--;
        socket.emit('minaPicada', { id: mina.id, restantes: mina.materiales });
        if (mina.materiales <= 0) {
            // Vacía: la mina queda visible pero "sin materiales..." hasta que reaparezca llena en otra posición.
            io.emit('minaSinMateriales', { id: mina.id, x: mina.x, y: mina.y });
            setTimeout(() => {
                const idx = minas.findIndex(m => m.id === mina.id);
                if (idx !== -1) {
                    const pos = posicionSpawnEnemigo();
                    minas[idx].activo = true;
                    minas[idx].x = pos.x;
                    minas[idx].y = pos.y;
                    minas[idx].materiales = CONFIG.MINAS.MATERIALES_POR_MINA;
                    io.emit('minaRespawn', { id: minas[idx].id, x: minas[idx].x, y: minas[idx].y, materiales: minas[idx].materiales });
                }
            }, CONFIG.MINAS.RESPAWN_TIME);
        }
    });

    socket.on('abrirCofre', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || !data) return;
        const mapa = mapaDeJugador(socket.id);
        const cf = cofres.find(c => c.id === data.id && (c.mapa || 'principal') === mapa && !c.abierto);
        if (!cf) return;
        const pos = posicionDeJugador(socket.id);
        if (getDistance(pos.x, pos.y, cf.x, cf.y) > 80) return;
        if (cf.tipo === 'navideno') {
            if (!navidadActiva()) return;
            cf.abierto = true;
            const gane = abrirCofreNavidad(socket.id);
            io.emit('cofreAbierto', { ...datosCofre(cf), abierto: true });
            socket.emit('navidadCofreAbierto', { caramelos: gane.caramelos, piezas: gane.piezas, x: cf.x, y: cf.y });
            socket.emit('navidadEstado', estadoNavidadSocket(socket.id));
            setTimeout(() => {
                if (navidadActiva() && cf.abierto) { 
                    cf.abierto = false; 
                    reubicarCofre(cf); 
                    io.emit('cofreNuevo', datosCofre(cf)); 
                } else if (!navidadActiva()) {
                    // Si el evento terminó, eliminar el cofre
                    const idx = cofres.indexOf(cf);
                    if (idx !== -1) cofres.splice(idx, 1);
                    io.emit('cofreDesaparece', { id: cf.id, x: cf.x, y: cf.y });
                }
            }, NAVIDAD_CONFIG.RESPAWN_MS);
            return;
        }
        const tipoCfg = TIPOS_COFRE[cf.tipo];
        const llave = ITEMS_LLAVE[tipoCfg.llave];
        if (contarLlavesJugador(socket.id, llave.id) <= 0) {
            socket.emit('mensaje', `Necesitás una ${llave.nombre} para abrir el ${tipoCfg.nombre}`);
            socket.emit('cofreSinLlave', { tipo: cf.tipo });
            return;
        }
        consumirLlaveJugador(socket.id, llave.id);
        socket.emit('llaveConsumida', { llaveId: llave.id, tipoCofre: cf.tipo });
        cf.abierto = true;
        const loot = generarLootCofre(cf.tipo);
        // Leyenda estilo Diablo: cada cofre tira si suelta UN legendario, chance según rareza.
        // Cae el "recomendado" para la clase del que abre, priorizando los que no tiene.
        const chanceLegCofre = LEGENDARIO_CHANCE_COFRE[cf.tipo] || 0;
        // El Cazador (Ballesta Legendaria) y el Ilusionista (Arpa del Espejismo Legendaria) solo obtienen su legendaria de Cofres Legendarios (llave dorada), no de comunes/raros.
        const jCofre = players[socket.id];
        const claseCofre = (jCofre && (jCofre.className || jCofre.class)) ? String(jCofre.className || jCofre.class).toUpperCase() : '';
        const permiteLegendarioCofre = cf.tipo === 'legendario' || (claseCofre !== 'CAZADOR' && claseCofre !== 'ILUSIONISTA');
        if (permiteLegendarioCofre && chanceLegCofre > 0 && Math.random() < chanceLegCofre) {
            const legCofre = legendarioRecomendado(socket.id, legendarioPoolDeClase(socket.id));
            if (legCofre) {
                loot.push({ tipo: 'item', id: legCofre });
                const legCfg = ITEMS_DATA[legCofre];
                socket.emit('mensaje', `¡El ${tipoCfg.nombre} soltó ${legCfg ? legCfg.nombre : legCofre}!`);
            }
        }
        // Huevo de Dragón: chance baja, solo en cofres legendarios y si no tenés dragón.
        const invCofre = inventariosJugadores[socket.id];
        if ((HUEVO_CHANCE_COFRE[cf.tipo] || 0) > 0 && !(invCofre && invCofre.tieneDragonBebe) && Math.random() < HUEVO_CHANCE_COFRE[cf.tipo]) {
            loot.push({ tipo: 'item', id: 'huevodedragon' });
            socket.emit('mensaje', '¡El cofre soltó un Huevo de Dragón!');
        }
        io.emit('cofreAbierto', { ...datosCofre(cf), abierto: true });
        socket.emit('cofreLoot', { tipo: cf.tipo, mapa, x: cf.x, y: cf.y, loot });
        const ligaCofre = getLigaDeJugador(socket.id);
        if (ligaCofre) {
            loot.forEach(item => {
                if (item.tipo === 'material' && item.nombre) {
                    aportarProgresoMision(ligaCofre, 'recolectar_' + item.nombre, item.cantidad);
                }
            });
        }
        setTimeout(() => {
            if (cf.abierto) {
                cf.abierto = false;
                cf.tipo = sortearTipoCofre();
                reubicarCofre(cf);
                io.emit('cofreNuevo', datosCofre(cf));
            }
        }, CONFIG_COFRES.RESPAWN_TIME);
    });

    socket.on('solicitarNavidadEstado', () => {
        const estado = estadoNavidadSocket(socket.id);
        if (estado) socket.emit('navidadEstado', estado);
    });

    socket.on('comprarRegaloNavidad', (data) => {
        if (!navidadActiva()) return;
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const mapa = mapaDeJugador(socket.id);
        const regalo = navidadRegaloPorId(data && data.id);
        if (!regalo) return;
        const d = navidadObtener(j.name);
        if (!navidadPuedeComprar(d, regalo)) {
            socket.emit('mensaje', `Te faltan piezas para el ${regalo.nombre}: ${regalo.piezas} gorros, ${regalo.piezas} guantes y ${regalo.piezas} calcetines`);
            return;
        }
        NAVIDAD_CONFIG.PIEZAS.forEach(p => { d.piezas[p] -= regalo.piezas; });
        d.regalosAbiertos = (d.regalosAbiertos || 0) + 1;
        let loot = generarLootCofre(regalo.loot) || [];
        // Los regalos del evento SIEMPRE dan algo: nunca salen vacios.
        loot = loot.filter(it => it && it.tipo !== 'vacio');
        // Recompensas generosas: 30 pociones de cada tipo, incluso en los regalos mas basicos.
        loot.push({ tipo: 'pocion', clase: 'hp', cantidad: 30 });
        loot.push({ tipo: 'pocion', clase: 'mana', cantidad: 30 });
        loot.push({ tipo: 'pocion', clase: 'aguante', cantidad: 30 });
        // Materiales base garantizados (los primeros regalos tambien dan cosas utiles).
        loot.push({ tipo: 'material', nombre: 'hierro', cantidad: 25 + Math.floor(Math.random() * 26) });
        loot.push({ tipo: 'material', nombre: 'cobre', cantidad: 25 + Math.floor(Math.random() * 26) });
        // Si el loot no trajo ningun equipo, sumar uno base.
        if (loot.filter(it => it.tipo === 'item').length === 0) {
            const baseItems = ['armadura_1', 'espada_1', 'escudo_1', 'hachadehierro_1'];
            loot.push({ tipo: 'item', id: baseItems[Math.floor(Math.random() * baseItems.length)] });
        }
        if (regalo.legChance > 0 && Math.random() < regalo.legChance) {
            const leg = legendarioRecomendado(socket.id, legendarioPoolDeClase(socket.id));
            if (leg) loot.push({ tipo: 'item', id: leg });
        }
        guardarNavidad();
        const pos = posicionDeJugador(socket.id);
        socket.emit('cofreLoot', { tipo: 'regalo', mapa, x: pos.x, y: pos.y, loot });
        socket.emit('navidadEstado', estadoNavidadSocket(socket.id));
        io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${j.name} abrió un ${regalo.nombre}` });
    });

    // Canje navideño: caramelos -> piezas (20 caramelos = 1 pieza, a elección).
    socket.on('canjearCaramelosPorPieza', (data) => {
        if (!navidadActiva()) return;
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const pieza = data && data.pieza;
        if (!NAVIDAD_CONFIG.PIEZAS.includes(pieza)) return;
        const costo = NAVIDAD_CONFIG.CARAMELOS_POR_PIEZA;
        const d = navidadObtener(j.name);
        if (d.caramelos < costo) { socket.emit('mensaje', `Te faltan caramelos (${costo} por pieza)`); return; }
        d.caramelos -= costo;
        d.piezas[pieza] += 1;
        guardarNavidad();
        socket.emit('mensaje', `Canjeaste ${costo} caramelos por 1 pieza (${pieza})`);
        socket.emit('navidadEstado', estadoNavidadSocket(socket.id));
    });

    // Regalos de Navidad de la ciudad: suman caramelos al evento navideño.
    socket.on('darCaramelosNavidad', (data) => {
        if (!navidadActiva()) return;
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const n = Math.max(0, Math.min(200, Math.floor(Number(data && data.cantidad) || 0)));
        if (n <= 0) return;
        const d = navidadObtener(j.name);
        d.caramelos += n;
        guardarNavidad();
        socket.emit('navidadEstado', estadoNavidadSocket(socket.id));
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

    socket.on('solicitarDropItem', (data) => {
        if (!data || !Number.isFinite(Number(data.x)) || !Number.isFinite(Number(data.y))) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        if (!pos) return;
        const x = Number(data.x), y = Number(data.y);
        if (getDistance(pos.x, pos.y, x, y) > 180) return;
        dropearItem(x, y, data.id, mapa);
    });
    socket.on('solicitarDropPocion', (data) => {
        if (!data || !Number.isFinite(Number(data.x)) || !Number.isFinite(Number(data.y))) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        if (!pos) return;
        const x = Number(data.x), y = Number(data.y);
        if (getDistance(pos.x, pos.y, x, y) > 180) return;
        io.emit('dropPocion', { x, y, tipo: data.tipo, cantidad: data.cantidad, mapa });
    });
    // ═══ ÍTEMS TIRADOS POR JUGADORES: sincronización global + protección del dueño 15s ═══
    socket.on('soltarItem', (data) => {
        if (!data || !data.dropId) return;
        const pos = posicionDeJugador(socket.id);
        if (!pos) return;
        const x = Number(data.x), y = Number(data.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        if (getDistance(pos.x, pos.y, x, y) > 180) return;
        const mapa = mapaDeJugador(socket.id);
        socket.broadcast.emit('itemTirado', {
            dropId: data.dropId,
            x, y, mapa,
            itemId: data.itemId,
            tipo: data.tipo,
            nombre: data.nombre,
            icono: data.icono,
            stats: data.stats || {},
            cantidad: data.cantidad || 1,
            gemaColor: data.gemaColor || null,
            dueñoId: socket.id,
            protegidoHasta: Date.now() + 15000
        });
    });
    socket.on('recogerItemTirado', (data) => {
        if (!data || !data.dropId) return;
        io.emit('itemTiradoRetirado', { dropId: data.dropId });
    });
    // ═══ NUEVO: MISIONES DE LIGA - Acciones del mercado (fundir/forjar) ═══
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

    // Congelar enemigos en el radio de Absoluto (fase 1)
    socket.on('absolutoCongelar', (data) => {
        if (!data || !data.targetX || !data.targetY) return;
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        if ((jugadoresEnMapa[socket.id] || 'principal') === 'nevado') return;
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

    // ═══════════════════════════════════════════════════════════════
    // ═══ ILUSIONISTA: SOCKETS DE SKILLS Y NOTAS MUSICALES ═══
    // ═══════════════════════════════════════════════════════════════
    socket.on('ilusionistaNotaCasteo', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        const pos = posicionDeJugador(socket.id);
        socket.broadcast.emit('ilusionistaNotaCasteo', {
            id: socket.id, x: pos.x, y: pos.y,
            nota: (data && data.nota) || '♪',
            color: (data && data.color) || '#d8b4ff',
            freq: Number(data && data.freq) || 523.25,
            mapa: mapaDeJugador(socket.id)
        });
    });

    socket.on('ilusionistaAcordeEspejo', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'acorde_espejo')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const propios = [...ilusionistaClones.values()].filter(c => c.ownerId === socket.id && c.isAlive);
        if (propios.length >= 3) {
            const viejo = propios[0];
            ilusionistaClones.delete(viejo.id);
            io.emit('ilusionistaClonDestroy', { id: viejo.id, x: viejo.x, y: viejo.y, mapa: viejo.mapa, razon: 'reemplazo' });
        }
        const lvl = nivelEspecialidadJugador(socket.id, 'maestroSenuelos');
        const id = 'clon_' + (nextIlusionId++);
        const tx = Math.min(Math.max(Number(data && data.x) || (pos.x + 55), 60), 2940);
        const ty = Math.min(Math.max(Number(data && data.y) || pos.y, 60), 2940);
        // El clon es un señuelo: se rompe de UN solo golpe (no es una mascota de combate).
        const hpMax = 1;
        const durMs = 12000 + lvl * 300;
        const cl = { id, ownerId: socket.id, x: tx, y: ty, hp: hpMax, maxHp: hpMax, isAlive: true, mapa, dir: j.dir || 'Abajo', fin: Date.now() + durMs, esClonIlusionista: true };
        ilusionistaClones.set(id, cl);
        io.emit('ilusionistaClonSpawn', { id, ownerId: socket.id, name: j.name, x: tx, y: ty, dir: cl.dir, hp: hpMax, maxHp: hpMax, duracion: durMs, mapa });
    });

    socket.on('ilusionistaSaltoCuerda', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'salto_de_cuerda')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        let clon = null, dMin = Infinity;
        for (const cl of ilusionistaClones.values()) {
            if (cl.ownerId === socket.id && cl.isAlive && cl.mapa === mapa) {
                const d = getDistance(pos.x, pos.y, cl.x, cl.y);
                if (d < dMin) { dMin = d; clon = cl; }
            }
        }
        if (!clon) { socket.emit('mensaje', 'No tenés ningún clon activo para intercambiar'); return; }
        const oldPX = pos.x, oldPY = pos.y;
        const newPX = clon.x, newPY = clon.y;
        clon.x = oldPX; clon.y = oldPY;
        j.x = newPX; j.y = newPY;
        io.emit('ilusionistaSaltoExec', { playerId: socket.id, clonId: clon.id, playerX: newPX, playerY: newPY, clonX: oldPX, clonY: oldPY, mapa });
    });

    socket.on('ilusionistaEstallidoNotas', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'estallido_de_notas')) return;
        const mapa = mapaDeJugador(socket.id);
        const propios = [...ilusionistaClones.values()].filter(c => c.ownerId === socket.id && c.isAlive && c.mapa === mapa);
        const radio = Math.floor(180 * salaDeEcosMult(socket.id));
        const lvl = nivelEspecialidadJugador(socket.id, 'maestroSenuelos');
        const durCeg = 4000 + lvl * 80;
        const lista = enemigosEnMapa(mapa);
        if (propios.length === 0) {
            const pos = posicionDeJugador(socket.id);
            lista.forEach(en => { if (getDistance(pos.x, pos.y, en.obj.x, en.obj.y) <= radio * 0.7) aplicarEstadoIlusionista(en, 'ceguera', durCeg * 0.7, socket.id); });
            io.emit('ilusionistaOndaCegadora', { x: pos.x, y: pos.y, radio: Math.floor(radio * 0.7), mapa });
            return;
        }
        propios.forEach(cl => {
            lista.forEach(en => { if (getDistance(cl.x, cl.y, en.obj.x, en.obj.y) <= radio) aplicarEstadoIlusionista(en, 'ceguera', durCeg, socket.id); });
            io.emit('ilusionistaOndaCegadora', { x: cl.x, y: cl.y, radio, mapa });
            ilusionistaClones.delete(cl.id);
            io.emit('ilusionistaClonDestroy', { id: cl.id, x: cl.x, y: cl.y, mapa, razon: 'estallido' });
        });
    });

    socket.on('ilusionistaNanaProfunda', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'nana_profunda')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const lista = enemigosEnMapa(mapa);
        let entry = data && data.targetId ? lista.find(en => (en.obj.id || 'demonlord') === data.targetId) : null;
        if (!entry) {
            let bestD = Infinity;
            for (const en of lista) { const d = getDistance(pos.x, pos.y, en.obj.x, en.obj.y); if (d < 420 && d < bestD) { bestD = d; entry = en; } }
        }
        if (!entry) { socket.emit('mensaje', 'No hay enemigos en rango para Nana Profunda'); return; }
        const lvl = nivelEspecialidadJugador(socket.id, 'hipnotizador');
        aplicarEstadoIlusionista(entry, 'sueno', 6000 + lvl * 100, socket.id);
        io.emit('ilusionistaTexto', { x: entry.obj.x, y: entry.obj.y - 54, texto: 'Zzz...', color: '#99ccff', mapa });
    });

    socket.on('ilusionistaNotaFalsa', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'nota_falsa')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const lista = enemigosEnMapa(mapa);
        let entry = data && data.targetId ? lista.find(en => (en.obj.id || 'demonlord') === data.targetId) : null;
        if (!entry) {
            let bestD = Infinity;
            for (const en of lista) { const d = getDistance(pos.x, pos.y, en.obj.x, en.obj.y); if (d < 420 && d < bestD) { bestD = d; entry = en; } }
        }
        if (!entry) { socket.emit('mensaje', 'No hay enemigos en rango para Nota Falsa'); return; }
        const lvl = nivelEspecialidadJugador(socket.id, 'hipnotizador');
        if (esJefeNotaFalsa(entry)) {
            // Con Hipnotizador alto la Nota Falsa hipnotiza jefes; se safan de la ilusión a los 25s fijos.
            if (lvl < HIPNOTIZADOR_LVL_JEFE) {
                io.emit('ilusionistaTexto', { x: entry.obj.x, y: entry.obj.y - 56, texto: 'RESISTE LA ILUSIÓN', color: '#ff99ff', mapa });
                socket.emit('mensaje', `El jefe resiste la Nota Falsa: requiere Hipnotizador Nv.${HIPNOTIZADOR_LVL_JEFE}`);
                return;
            }
            aplicarEstadoIlusionista(entry, 'hipnosis', HIPNOSIS_JEFE_MS, socket.id);
            io.emit('ilusionistaTexto', { x: entry.obj.x, y: entry.obj.y - 56, texto: '¡HIPNOTIZADO!', color: '#ff99ff', mapa });
            return;
        }
        aplicarEstadoIlusionista(entry, 'confusion', 6000 + lvl * 100, socket.id);
        io.emit('ilusionistaTexto', { x: entry.obj.x, y: entry.obj.y - 54, texto: '¿?! CONFUSO', color: '#ff99ff', mapa });
    });

    socket.on('ilusionistaAcordeMiedo', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'acorde_de_miedo')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const dir = (data && data.dir) || j.dir || 'Abajo';
        const dirVec = dir === 'Derecha' ? { x: 1, y: 0 } : (dir === 'Izquierda' ? { x: -1, y: 0 } : (dir === 'Arriba' ? { x: 0, y: -1 } : { x: 0, y: 1 }));
        const rango = Math.floor(240 * salaDeEcosMult(socket.id));
        const lvl = nivelEspecialidadJugador(socket.id, 'hipnotizador');
        const dur = 3500 + lvl * 80;
        const lista = enemigosEnMapa(mapa);
        let golpeados = 0;
        lista.forEach(en => {
            const dx = en.obj.x - pos.x, dy = en.obj.y - pos.y;
            const d = Math.hypot(dx, dy);
            if (d <= rango && d > 0) {
                const dot = (dx * dirVec.x + dy * dirVec.y) / d;
                if (dot >= 0.45) {
                    aplicarEstadoIlusionista(en, 'miedo', dur, socket.id, { origenX: pos.x, origenY: pos.y });
                    io.emit('ilusionistaTexto', { x: en.obj.x, y: en.obj.y - 54, texto: '¡MIEDO!', color: '#aa66ff', mapa });
                    golpeados++;
                }
            }
        });
        io.emit('ilusionistaConoMiedo', { x: pos.x, y: pos.y, dir, rango, mapa, golpeados });
    });

    socket.on('ilusionistaCuerdaPsiquica', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'cuerda_psiquica')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const lista = enemigosEnMapa(mapa);
        let entry = data && data.targetId ? lista.find(en => (en.obj.id || 'demonlord') === data.targetId) : null;
        if (!entry) {
            let bestD = Infinity;
            for (const en of lista) { const d = getDistance(pos.x, pos.y, en.obj.x, en.obj.y); if (d < 460 && d < bestD) { bestD = d; entry = en; } }
        }
        if (!entry) { socket.emit('mensaje', 'No hay enemigos en rango para Cuerda Psíquica'); return; }
        const dmgPsi = danoPsiquicoBaseIlusionista(j);
        daniarEnemigoIlusionista(entry, socket.id, dmgPsi, 'psiquico', false);
        const pctFis = heridaSonoraPct(socket.id);
        if (pctFis > 0) {
            const dmgFis = Math.max(1, Math.floor(dmgPsi * pctFis));
            daniarEnemigoIlusionista(entry, socket.id, dmgFis, 'fisico', false);
            io.emit('ilusionistaTexto', { x: entry.obj.x, y: entry.obj.y - 56, texto: `Herida +${dmgFis}`, color: '#ffbb77', mapa });
        }
        io.emit('ilusionistaHiloPsiquico', { x1: pos.x, y1: pos.y - 16, x2: entry.obj.x, y2: entry.obj.y - 10, mapa });
    });

    socket.on('ilusionistaBestiaNocturna', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'bestia_nocturna')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const propias = [...bestiasNocturnas.values()].filter(b => b.ownerId === socket.id && b.isAlive);
        if (propias.length >= 2) {
            const vieja = propias[0];
            bestiasNocturnas.delete(vieja.id);
            io.emit('ilusionistaBestiaDestroy', { id: vieja.id, mapa: vieja.mapa });
        }
        const lista = enemigosEnMapa(mapa);
        let entry = data && data.targetId ? lista.find(en => (en.obj.id || 'demonlord') === data.targetId) : null;
        if (!entry) {
            let bestD = Infinity;
            for (const en of lista) { const d = getDistance(pos.x, pos.y, en.obj.x, en.obj.y); if (d < 480 && d < bestD) { bestD = d; entry = en; } }
        }
        const lvl = nivelEspecialidadJugador(socket.id, 'tejedorSombras');
        const id = 'bestia_' + (nextIlusionId++);
        const b = { id, ownerId: socket.id, targetId: entry ? (entry.obj.id || 'demonlord') : null, x: pos.x + 28, y: pos.y + 10, dir: j.dir || 'Abajo', isAlive: true, mapa, fin: Date.now() + 10000 + lvl * 200, dmg: Math.floor(danoPsiquicoBaseIlusionista(j) * 0.72), nextBite: Date.now() + 400 };
        bestiasNocturnas.set(id, b);
        io.emit('ilusionistaBestiaSpawn', { id, x: b.x, y: b.y, dir: b.dir, mapa });
    });

    socket.on('ilusionistaRequiemOscuro', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'requiem_oscuro')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const radio = Math.floor(190 * salaDeEcosMult(socket.id));
        const basePsi = Math.floor(danoPsiquicoBaseIlusionista(j) * 1.45);
        const pctFis = heridaSonoraPct(socket.id);
        const lista = enemigosEnMapa(mapa);
        const fuentes = [];
        for (const [id, cl] of ilusionistaClones) {
            if (cl.ownerId === socket.id && cl.isAlive && cl.mapa === mapa) {
                fuentes.push({ x: cl.x, y: cl.y });
                ilusionistaClones.delete(id);
                io.emit('ilusionistaClonDestroy', { id, x: cl.x, y: cl.y, mapa, razon: 'requiem' });
            }
        }
        for (const [id, b] of bestiasNocturnas) {
            if (b.ownerId === socket.id && b.isAlive && b.mapa === mapa) {
                fuentes.push({ x: b.x, y: b.y });
                bestiasNocturnas.delete(id);
                io.emit('ilusionistaBestiaDestroy', { id, mapa });
            }
        }
        if (fuentes.length === 0) fuentes.push({ x: pos.x, y: pos.y });
        fuentes.forEach(f => {
            lista.forEach(en => {
                if (getDistance(f.x, f.y, en.obj.x, en.obj.y) <= radio) {
                    const dmg = fuentes.length > 1 ? Math.floor(basePsi * 1.15) : Math.floor(basePsi * 0.75);
                    daniarEnemigoIlusionista(en, socket.id, dmg, 'requiem', true);
                    if (pctFis > 0) daniarEnemigoIlusionista(en, socket.id, Math.max(1, Math.floor(dmg * pctFis)), 'fisico', false);
                }
            });
            io.emit('ilusionistaRequiemBoom', { x: f.x, y: f.y, radio, mapa });
        });
    });

    socket.on('ilusionistaSordina', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'sordina')) return;
        const lvl = nivelEspecialidadJugador(socket.id, 'embaucador');
        const durMs = 6000 + lvl * 150;
        j.sigiloHasta = Date.now() + durMs;
        socket.broadcast.emit('jugadorSigilo', { id: socket.id, activo: true });
        socket.emit('ilusionistaSordinaOk', { duracion: durMs });
    });

    socket.on('ilusionistaVozFalsa', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'voz_falsa')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        let objetivo = null, dMin = Infinity;
        for (const id in players) {
            if (id === socket.id) continue;
            const p = players[id];
            if (p && p.isAlive && mapaDeJugador(id) === mapa) {
                const d = getDistance(pos.x, pos.y, p.x, p.y);
                if (d < 360 && d < dMin) { dMin = d; objetivo = { tipo: 'player', nombre: p.name, sprite: p.class }; }
            }
        }
        if (!objetivo) {
            const lista = enemigosEnMapa(mapa);
            for (const en of lista) {
                const d = getDistance(pos.x, pos.y, en.obj.x, en.obj.y);
                if (d < 360 && d < dMin) { dMin = d; objetivo = { tipo: en.tipo, nombre: en.tipo === 'demonlord' ? 'Demonlord' : (en.tipo === 'invocador' ? 'Invocador' : 'Esqueleto'), sprite: en.tipo }; }
            }
        }
        if (!objetivo) { socket.emit('mensaje', 'No hay nadie cercano para copiar con Voz Falsa'); return; }
        const lvl = nivelEspecialidadJugador(socket.id, 'embaucador');
        const durMs = 12000 + lvl * 300;
        io.emit('ilusionistaDisfraz', { id: socket.id, objetivo, duracion: durMs, mapa, x: pos.x, y: pos.y });
        io.emit('ilusionistaTexto', { x: pos.x, y: pos.y - 54, texto: `Voz: ${objetivo.nombre}`, color: '#cc99ff', mapa });
    });

    socket.on('ilusionistaCorteVelado', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'corte_velado')) return;
        j.corteVeladoActivo = true;
        j.corteVeladoFin = Date.now() + 6000;
        socket.emit('ilusionistaCorteVeladoOk', { desdeInvis: jugadorEnSigilo(j), duracion: 6000 });
    });

    socket.on('ilusionistaMuroSonoro', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'muro_sonoro')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const dir = (data && data.dir) || j.dir || 'Abajo';
        const offX = dir === 'Derecha' ? 70 : (dir === 'Izquierda' ? -70 : 0);
        const offY = dir === 'Abajo' ? 70 : (dir === 'Arriba' ? -70 : 0);
        const mx = Math.min(Math.max(Number(data && data.x) || (pos.x + offX), 60), 2940);
        const my = Math.min(Math.max(Number(data && data.y) || (pos.y + offY), 60), 2940);
        const radio = Math.floor(68 * salaDeEcosMult(socket.id));
        const lvl = nivelEspecialidadJugador(socket.id, 'arquitectoEspejismos');
        const durMs = 10000 + lvl * 250;
        const id = 'muro_' + (nextIlusionId++);
        murosSonoros.set(id, { id, ownerId: socket.id, x: mx, y: my, radio, mapa, fin: Date.now() + durMs });
        io.emit('ilusionistaMuroSpawn', { id, x: mx, y: my, radio, dir, duracion: durMs, mapa });
    });

    // ═══ ARPA DEL ESPEJO: espejo-muro canalizado (mantener apretado el ataque básico) ═══
    socket.on('ilusionistaEspejoMuroIniciar', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (j.espejoMuro && j.espejoMuro.activo) return;
        crearEspejoMuro(socket.id, (data && data.dir) || j.dir);
    });
    socket.on('ilusionistaEspejoMuroTerminar', () => {
        const j = players[socket.id];
        if (!j || !j.espejoMuro) return;
        romperEspejoMuro(socket.id, 'fin');
    });

    socket.on('ilusionistaTrampaOculta', (data) => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'trampa_oculta')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const tx = Math.min(Math.max(Number(data && data.x) || pos.x, 60), 2940);
        const ty = Math.min(Math.max(Number(data && data.y) || pos.y, 60), 2940);
        const radio = Math.floor(58 * salaDeEcosMult(socket.id));
        const lvl = nivelEspecialidadJugador(socket.id, 'arquitectoEspejismos');
        const durMs = 25000 + lvl * 500;
        const id = 'trampa_' + (nextIlusionId++);
        const dmg = Math.floor(danoPsiquicoBaseIlusionista(j) * 1.15);
        trampasOcultas.set(id, { id, ownerId: socket.id, x: tx, y: ty, radio, mapa, fin: Date.now() + durMs, dmg, activa: true });
        io.emit('ilusionistaTrampaSpawn', { id, ownerId: socket.id, x: tx, y: ty, radio, duracion: durMs, mapa });
    });

    socket.on('ilusionistaPulsoVivo', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'pulso_vivo')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const radio = Math.floor(200 * salaDeEcosMult(socket.id));
        const lvl = nivelEspecialidadJugador(socket.id, 'arquitectoEspejismos');
        const durMs = 8000 + lvl * 200;
        for (const id in players) {
            const p = players[id];
            if (!p || !p.isAlive || mapaDeJugador(id) !== mapa) continue;
            if (id === socket.id || getDistance(pos.x, pos.y, p.x, p.y) <= radio) {
                if (!p.buffs) p.buffs = {};
                p.buffs.pulsoVivo = { fin: Date.now() + durMs, velMult: 1.35, atkMult: 1.35 };
                io.to(id).emit('ilusionistaPulsoBuff', { duracion: durMs, velMult: 1.35, atkMult: 1.35 });
            }
        }
        io.emit('ilusionistaPulsoAura', { x: pos.x, y: pos.y, radio, mapa });
    });

    // ═══ ILUSIONISTA: Espejismo Sonoro (ULTI) ═══
    // Onda expansiva de sonido que encierra a los objetivos en espejos ilusorios.
    socket.on('ilusionistaEspejismoSonoro', () => {
        const j = players[socket.id];
        if (!j || !j.isAlive || j.className !== 'ILUSIONISTA') return;
        if (!permitirSkillIlusionista(socket, 'espejismo_sonoro')) return;
        const mapa = mapaDeJugador(socket.id);
        const pos = posicionDeJugador(socket.id);
        const radio = Math.floor(200 * salaDeEcosMult(socket.id));
        const lvl = nivelEspecialidadJugador(socket.id, 'arquitectoEspejismos');
        const durMs = 15000 + lvl * 200; // dura 15s, los últimos 5s se vuelve loco si no escapa
        const danoBase = Math.floor(danoPsiquicoBaseIlusionista(j) * 1.8);
        const ahora = Date.now();
        // VFX hacia todos los clientes del mapa
        io.emit('ilusionistaOndaEspejos', { x: pos.x, y: pos.y, radio, mapa });
        io.emit('ilusionistaTexto', { x: pos.x, y: pos.y - 54, texto: '¡ESPEJISMO SONORO!', color: '#ff88cc', mapa });
        // Aplicar a enemigos (hasta 15)
        const lista = enemigosEnMapa(mapa);
        let golpeados = 0;
        for (const en of lista) {
            if (golpeados >= 15) break;
            if (getDistance(pos.x, pos.y, en.obj.x, en.obj.y) <= radio) {
                aplicarEstadoEspejismo(en.obj, socket.id, durMs, danoBase, mapa);
                golpeados++;
            }
        }
        // Aplicar a players en PvP (mismo mapa, no el dueño)
        for (const pid in players) {
            if (pid === socket.id) continue;
            const p = players[pid];
            if (!p || !p.isAlive || mapaDeJugador(pid) !== mapa) continue;
            if (getDistance(pos.x, pos.y, p.x, p.y) <= radio) {
                aplicarEstadoEspejismo(p, socket.id, durMs, danoBase, mapa);
                golpeados++;
                if (golpeados >= 15) break;
            }
        }
    });

    // ═══ ILUSIONISTA: Atacar pilar de Espejismo Sonoro ═══
    socket.on('ilusionistaEspejismoAtacarPilar', (data) => {
        if (!data || typeof data.pilarIndex !== 'number') return;
        const j = players[socket.id];
        if (!j || !j.isAlive) return;
        // Solo el objetivo atrapado puede atacar sus propios pilares
        const esp = espejismosActivos.get(socket.id);
        if (!esp || esp.ownerId !== socket.id) return;
        // Calcular daño del ataque del jugador
        const danioTotal = Math.floor(j.stats?.ataqueFisico || 0) + Math.floor(j.stats?.ataqueMagico || 0);
        resolverGolpeEsperjismoPropio(socket.id, danioTotal, data.pilarIndex, esp.mapa, j.dir);
    });


    // ═══ DESCONEXIÓN ═══// ═══ DESCONEXIÓN ═══
// Reenvío de dragones existentes al jugador que se conecta
socket.on('solicitarDragones', () => {
    for (const d of dragonNPC.dragones.values()) {
        socket.emit('dragonNew', dragonNPC.datosDragon(d));
    }
});

// Click derecho del dueño: el dragón entra/sale de retirada (vuelve pegado al dueño, sin combatir).
socket.on('dragonRetirada', () => {
    dragonNPC.retirarDragon(socket.id);
});

// Click derecho sobre un enemigo: el dragón sale de retirada y ataca ese objetivo.
socket.on('dragonAtacar', (data) => {
    if (!data || data.id == null) return;
    dragonNPC.ordenarAtaqueDragon(socket.id, data.id);
});

// Montura: el jugador cabalga su dragón (solo transporte, sin combate).
socket.on('dragonMontar', (data) => {
    const ok = dragonNPC.montarDragon(socket.id, data && data.dragonId);
    socket.emit('dragonMontarResult', { ok });
});
socket.on('dragonDesmontar', () => {
    dragonNPC.desmontarDragon(socket.id);
});
socket.on('dragonMonturaOrden', (data) => {
    dragonNPC.ordenarMonturaDragon(socket.id, data || {});
});

// Reclamo único del Huevo de Dragón del mundo: el primero que lo agarra se lo lleva
// y el huevo desaparece para todos los demás.
socket.on('reclamarHuevoMundo', (data) => {
    const dropId = data && data.dropId;
    const h = dropId ? huevosMundo.get(dropId) : null;
    if (!h || h.reclamado) {
        socket.emit('huevoMundoReclamado', { dropId, ok: false });
        return;
    }
    h.reclamado = true;
    io.emit('huevoMundoRetirado', { dropId });
    socket.emit('huevoMundoReclamado', { dropId, ok: true });
    setTimeout(() => huevosMundo.delete(dropId), 60000);
});

// DEBUG/pruebas: completar la incubación del huevo al instante.
// Requiere que el jugador tenga un 'huevodedragon' equipado en el slot 'huevo'.
socket.on('debugIncubarHuevo', () => {
    const inv = inventariosJugadores[socket.id];
    if (!inv) return;
    inv.incuubacionHuevo = { progresoMs: INCUBACION_HUEVO_MS };
    procesarIncubacionesHuevo();
});

// DEBUG/pruebas: dragón de hielo (elemento 'agua') ya eclosionado, persistido en datosDragon.
socket.on('debugDragonAgua', () => {
    const inv = inventariosJugadores[socket.id];
    if (inv) {
        inv.tieneDragonBebe = true;
        inv.datosDragon = Object.assign({}, inv.datosDragon || {}, { elemento: 'agua' });
    }
    dragonNPC.crearDragon(socket.id);
});

// DEBUG/pruebas: cualquier elemento válido ('fuego'|'tierra'|'agua'|'sombra').
socket.on('debugDragonElemento', (data) => {
    const el = data && data.elemento;
    const validos = (dragonNPC.CONFIG_DRAGON && dragonNPC.CONFIG_DRAGON.ELEMENTOS_DRAGON) || [];
    if (!validos.includes(el)) return;
    const inv = inventariosJugadores[socket.id];
    if (inv) {
        inv.tieneDragonBebe = true;
        inv.datosDragon = Object.assign({}, inv.datosDragon || {}, { elemento: el });
    }
    dragonNPC.crearDragon(socket.id);
});
// DEBUG/pruebas: un dragón de cada elemento a la vez. Se recuerda en el inventario
// (inv.dragonesDebug) para que vuelvan a aparecer al reconectar; no toca el dragón real.
socket.on('debugTodosDragones', () => {
    const inv = inventariosJugadores[socket.id];
    if (inv) inv.dragonesDebug = true;
    dragonNPC.crearDragonesDebug(socket.id);
});

// DEBUG/pruebas: quitar los dragones debug y olvidar el flag (el real no se toca).
socket.on('debugDragonesOff', () => {
    const inv = inventariosJugadores[socket.id];
    if (inv) inv.dragonesDebug = false;
    dragonNPC.eliminarDragonesDebugDeJugador(socket.id);
});

// Atajos con el mismo estilo que debugDragonAgua
['fuego', 'tierra'].forEach(el => {
    socket.on(`debugDragon${el.charAt(0).toUpperCase() + el.slice(1)}`, () => {
        const inv = inventariosJugadores[socket.id];
        if (inv) {
            inv.tieneDragonBebe = true;
            inv.datosDragon = Object.assign({}, inv.datosDragon || {}, { elemento: el });
        }
        dragonNPC.crearDragon(socket.id);
    });
});

socket.on('disconnect', () => {
    try { limpiarIlusionesDeJugador(socket.id); } catch(e) {}
    try { (() => { const persistirInventariosPorNombre = {}; for (let _sid in inventariosJugadores) { const _inv = inventariosJugadores[_sid]; if (_inv && _inv._nombreJugador) persistirInventariosPorNombre[_inv._nombreJugador] = _inv; } escribirJsonAtomico(INVENTARIOS_FILE, persistirInventariosPorNombre); })(); } catch(e) {}
    guardarBaules();
    try { escribirJsonAtomico(PILARES_FILE, pilares); } catch(e) {}
    try { escribirJsonAtomico(LIGAS_FILE, ligas); } catch(e) {}

    // ═══ NUEVO: guardar cristanite y academia del jugador que se desconecta ═══
const jugadorDesconectado = players[socket.id];
if (jugadorDesconectado && inventariosJugadores[socket.id]) {
    inventariosJugadores[socket.id]._nombreJugador = jugadorDesconectado.name;
}
if (jugadorDesconectado && jugadorDesconectado.name) {
const _prev = academiaPersistencia[jugadorDesconectado.name] || {};
academiaPersistencia[jugadorDesconectado.name] = {
    cristanite: jugadorDesconectado.cristanite || 0,
    academia: jugadorDesconectado.academia || { oro: 0, hp: 0, atkFis: 0, atkMag: 0, defFis: 0, defMag: 0 },
    level: jugadorDesconectado.level || 1,
    exp: jugadorDesconectado.exp || 0,
    stats: jugadorDesconectado.stats || {},
    magiaElegida: jugadorDesconectado.magiaElegida || null,
    honor: Math.max(jugadorDesconectado.honor || 0, _prev.honor || 0),
    esqueletosMatados: Math.max(jugadorDesconectado.esqueletosMatados || 0, _prev.esqueletosMatados || 0),
    clase: jugadorDesconectado.className || _prev.clase || 'WARRIOR',
    poder: calcularPoderJugador(socket.id),
    recompensasPendientes: _prev.recompensasPendientes || null
};
    try { escribirJsonAtomico(ACADEMIA_FILE, academiaPersistencia); } catch(e) {}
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
        try { expulsarDeDuelo(socket.id); } catch(e) {}
        eliminarElementalInvocado(socket.id);
        eliminarLobosDeJugador(socket.id);
        try { dragonNPC.eliminarDragonesDeJugador(socket.id); } catch (e) {}
        delete players[socket.id];
        delete skillCooldowns[socket.id];
        delete jugadoresEnMapa[socket.id];
        delete sacrificioActivoServer[socket.id];
        delete esqueletosEnAuraSacrificio[socket.id];
        // FIX: Reemitir ranking a todos cuando alguien se desconecta
        reemitirRanking();
 io.emit('playerDisconnected', socket.id);
    });      // ← cierra socket.on('disconnect')

    // ═══════════════════════════════════════════════════════════════
    // BORRAR PERSISTENCIA POR NOMBRE (para "Nuevo Juego")
    // ═══════════════════════════════════════════════════════════════
    socket.on('borrarPersistenciaNombre', (data, callback) => { console.log('[SERVER borrarPersistenciaNombre] nombre =', data?.nombre);
        if (!data || !data.nombre) return;
        const nombre = String(data.nombre).trim();
        if (nombre.length < 2) return;
        console.log(`[BORRAR PERSISTENCIA] Solicitado para: "${nombre}"`);

        // Purga TOTAL del personaje: nombre, items, oro, progreso, ligas, pilares y eventos.
        const hubo = purgarPersistenciaNombre(nombre, true);
        console.log(`   Persistencia guardada a disco`);

        // FIX FINAL: reemitir pilares a TODOS los clientes
        const pilaresSnapshotPostBorrado = pilares.map(p => ({
            id: p.id, color: p.color, x: p.x, y: p.y,
            hp: p.hp, maxHp: p.maxHp,
            nivelVida: p.nivelVida, nivelDefFisica: p.nivelDefFisica,
            nivelDefMagica: p.nivelDefMagica, nivelBuff: p.nivelBuff,
            duenoId: p.duenoId, duenoLigaId: p.duenoLigaId,
            dueno: p.duenoId, duenoLiga: p.duenoLigaId,
            duenoNombre: p.duenoNombre || (p.duenoId && players[p.duenoId] ? players[p.duenoId].name : null)
        }));
        if (!hubo) console.log(`   No habia persistencia para "${nombre}" (nombre nuevo, todo OK)`);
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
        console.log('[PILARES] Reemitidos a todos los clientes despues del borrado');
        if (typeof callback === 'function') callback({ ok: true, nombre });

    });

});          
// ═══════════════════════════════════════════════════════════════
// ═══ INTERVALOS GLOBALES DE LIGAS Y PILARES ═══
// ═══════════════════════════════════════════════════════════════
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
// ═══════════════════════════════════════════════════════════════
// HEARTBEAT: reenviar posicion de todos los jugadores cada 2s
//    Garantiza que un cliente que se perdio un paquete se resincronice
// ═══════════════════════════════════════════════════════════════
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
            maxMana: p.maxMana,
            armadura: (p.equipamiento && p.equipamiento.armadura) || null
        });
    });
}, 2000);
function guardarTodoYSalir(signal) {
    console.log(`Recibida señal ${signal}, guardando antes de salir...`);
    try { guardarRecompensas(); } catch(e) {}
    try { guardarPremiosSemanales(); } catch(e) {}
    try {
        (() => { const persistirInventariosPorNombre = {}; for (let _sid in inventariosJugadores) { const _inv = inventariosJugadores[_sid]; if (_inv && _inv._nombreJugador) persistirInventariosPorNombre[_inv._nombreJugador] = _inv; } escribirJsonAtomico(INVENTARIOS_FILE, persistirInventariosPorNombre); })();
        escribirJsonAtomico(PILARES_FILE, pilares);
        escribirJsonAtomico(LIGAS_FILE, ligas);
        guardarBaules();
        console.log('Guardado exitoso. Saliendo...');
    } catch(e) {
        console.log('Error al guardar:', e.message);
    }
    process.exit(0);
}

process.on('SIGINT', () => guardarTodoYSalir('SIGINT'));
process.on('SIGTERM', () => guardarTodoYSalir('SIGTERM'));

// Manejo de errores no capturados para evitar que el servidor se caiga
process.on('uncaughtException', (err) => {
    console.error('ERROR NO CAPTURADO:', err.message);
    console.error(err.stack);
    // No salir, solo loggear el error
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('PROMESA RECHAZADA NO MANEJADA:', reason);
});
// ═══ DEBUG + REFRESH AUTOMÁTICO DEL RANKING ═══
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
    
    // Forzar refresh del ranking de jugadores, titulos y ligas a TODOS los clientes conectados
    try { reemitirRanking(); } catch (e) { console.log('Error reemitirRanking:', e.message); }
}, 15000);
// ═══ PREMIOS SEMANALES: revisar cada 15s si ya paso el lunes 06:00 (hora argentina) ═══
setInterval(procesarPremiosSemanales, 15000);
// Reasignar mision a ligas huerfanas despues de cargar todo
setTimeout(() => {
    Object.values(ligas).forEach(liga => {
        if (!liga.misionActual || liga.misionActual.progreso >= liga.misionActual.objetivo) {
            asignarMision(liga);
            console.log(`Mision reasignada a liga "${liga.nombre}"`);
        }
    });
}, 1000);

// ═══ FIX: migrar oro viejo → boveda para ligas existentes ═══
Object.values(ligas).forEach(liga => {
    if ((!liga.boveda || liga.boveda === 0) && liga.oro && liga.oro > 0) {
        liga.boveda = liga.oro;
        console.log(`Liga "${liga.nombre}": migrado ${liga.oro} oro a boveda`);
    }
    if (!liga.boveda) liga.boveda = 0;
    if (!liga.oro) liga.oro = liga.boveda;
});

// ═══════════════════════════════════════════════════════════════
// ═══ SISTEMA DE SOLICITUDES DE LIGA (estilo Wartune) ═══
// ═══════════════════════════════════════════════════════════════

function solicitarUnirseLiga(socketId, nombreLiga) {
    const j = players[socketId];
    if (!j) return;
    if (getLigaDeJugador(socketId)) {
        io.to(socketId).emit('mensaje', 'Ya estas en una liga');
        return;
    }
    if (penalizacionesLiga[socketId] && Date.now() < penalizacionesLiga[socketId]) {
        const restante = Math.ceil((penalizacionesLiga[socketId] - Date.now()) / 3600000);
        io.to(socketId).emit('mensaje', `Estas penalizado por ${restante}h mas`);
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
        io.to(socketId).emit('mensaje', 'No existe una liga con ese nombre');
        return;
    }
    _procesarSolicitud(socketId, ligaEncontrada, j);
}

function solicitarUnirseLigaPorId(socketId, ligaId) {
    const j = players[socketId];
    if (!j) return;
    if (getLigaDeJugador(socketId)) {
        io.to(socketId).emit('mensaje', 'Ya estas en una liga');
        return;
    }
    if (penalizacionesLiga[socketId] && Date.now() < penalizacionesLiga[socketId]) {
        const restante = Math.ceil((penalizacionesLiga[socketId] - Date.now()) / 3600000);
        io.to(socketId).emit('mensaje', `Estas penalizado por ${restante}h mas`);
        return;
    }
    const liga = ligas[ligaId];
    if (!liga) {
        io.to(socketId).emit('mensaje', 'Esa liga ya no existe');
        return;
    }
    _procesarSolicitud(socketId, liga, j);
}

function _procesarSolicitud(socketId, liga, jugador) {
    if (liga.miembros.length >= CONFIG.LIGAS.MAX_MIEMBROS) {
        io.to(socketId).emit('mensaje', 'La liga esta llena');
        return;
    }
    if (liga.miembros.includes(socketId)) {
        io.to(socketId).emit('mensaje', 'Ya estas en esa liga');
        return;
    }
    if (!solicitudesLiga[liga.id]) solicitudesLiga[liga.id] = [];
    const yaExiste = solicitudesLiga[liga.id].find(s => s.socketId === socketId);
    if (yaExiste) {
        io.to(socketId).emit('mensaje', 'Ya enviaste una solicitud a esa liga');
        return;
    }
    solicitudesLiga[liga.id].push({
        socketId: socketId,
        nombre: jugador.name,
        nivel: jugador.level || 1,
        timestamp: Date.now()
    });
    io.to(socketId).emit('mensaje', `Solicitud enviada a la liga "${liga.nombre}". Espera a que el lider o sublider la acepte.`);
    const destinatarios = [liga.lider, ...(liga.sublideres || [])];
    destinatarios.forEach(destId => {
        io.to(destId).emit('nuevaSolicitudLiga', {
            ligaId: liga.id,
            ligaNombre: liga.nombre,
            solicitante: { socketId, nombre: jugador.name, nivel: jugador.level || 1 }
        });
        io.to(destId).emit('mensaje', `${jugador.name} quiere unirse a tu liga "${liga.nombre}"`);
    });
}

function aceptarSolicitudLiga(socketId, solicitanteId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) { io.to(socketId).emit('mensaje', 'No estas en una liga'); return; }
    if (!esLiderOSublider(socketId)) {
        io.to(socketId).emit('mensaje', 'Solo el lider o sublideres pueden aceptar');
        return;
    }
    if (!solicitudesLiga[liga.id]) solicitudesLiga[liga.id] = [];
    const idx = solicitudesLiga[liga.id].findIndex(s => s.socketId === solicitanteId);
    if (idx === -1) { io.to(socketId).emit('mensaje', 'Esa solicitud ya no existe'); return; }
    const sol = solicitudesLiga[liga.id][idx];
    const jugador = players[solicitanteId];
    if (!jugador || !jugador.isAlive) {
        solicitudesLiga[liga.id].splice(idx, 1);
        io.to(socketId).emit('mensaje', 'El jugador ya no esta conectado');
        return;
    }
    if (getLigaDeJugador(solicitanteId)) {
        solicitudesLiga[liga.id].splice(idx, 1);
        io.to(socketId).emit('mensaje', 'El jugador ya esta en otra liga');
        return;
    }
    if (liga.miembros.length >= CONFIG.LIGAS.MAX_MIEMBROS) {
        io.to(socketId).emit('mensaje', 'Liga llena');
        return;
    }
    liga.miembros.push(solicitanteId);
    if (!liga.miembrosNombres) liga.miembrosNombres = [];
    liga.miembrosNombres.push(jugador.name);
    solicitudesLiga[liga.id].splice(idx, 1);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${jugador.name} se unio a la liga "${liga.nombre}"` });
    io.to(solicitanteId).emit('mensaje', `!Fuiste aceptado en la liga "${liga.nombre}"!`);
    io.to(socketId).emit('mensaje', `Aceptaste a ${jugador.name}`);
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
    io.to(socketId).emit('mensaje', `Rechazaste a ${sol.nombre}`);
    io.to(solicitanteId).emit('mensaje', `Tu solicitud a la liga "${liga.nombre}" fue rechazada`);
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
        io.to(socketId).emit('mensaje', 'Solo el lider puede nombrar sublideres');
        return;
    }
    if (!liga.sublideres) liga.sublideres = [];
    if (liga.sublideres.length >= 3) {
        io.to(socketId).emit('mensaje', 'Ya tenes 3 sublideres (maximo)');
        return;
    }
    let targetId = null;
    for (let id in players) {
        if (players[id].name.toLowerCase() === nombreJugador.toLowerCase()) {
            targetId = id;
            break;
        }
    }
    if (!targetId) { io.to(socketId).emit('mensaje', 'Jugador no encontrado'); return; }
    if (!liga.miembros.includes(targetId)) {
        io.to(socketId).emit('mensaje', 'Ese jugador no esta en tu liga');
        return;
    }
    if (liga.sublideres.includes(targetId)) {
        io.to(socketId).emit('mensaje', 'Ya es sublider');
        return;
    }
    liga.sublideres.push(targetId);
    io.to(socketId).emit('mensaje', `${players[targetId].name} es ahora sublider`);
    io.to(targetId).emit('mensaje', `!El lider te nombro sublider de "${liga.nombre}"!`);
    io.emit('chatMessage', { type: 'system', name: 'Sistema', msg: `${players[targetId].name} es ahora sublider de "${liga.nombre}"` });
    io.to(socketId).emit('sublideresActualizados', { sublideres: liga.sublideres.map(id => ({ socketId: id, nombre: players[id]?.name || '???' })) });
}

function quitarSublider(socketId, targetSocketId) {
    const liga = getLigaDeJugador(socketId);
    if (!liga) return;
    if (liga.lider !== socketId) {
        io.to(socketId).emit('mensaje', 'Solo el lider puede quitar sublideres');
        return;
    }
    if (!liga.sublideres) return;
    const idx = liga.sublideres.indexOf(targetSocketId);
    if (idx === -1) return;
    liga.sublideres.splice(idx, 1);
    io.to(socketId).emit('mensaje', `Sublider removido`);
    io.to(targetSocketId).emit('mensaje', `Ya no sos sublider de "${liga.nombre}"`);
    io.to(socketId).emit('sublideresActualizados', { sublideres: liga.sublideres.map(id => ({ socketId: id, nombre: players[id]?.name || '???' })) });
}
// ═══════════════════════════════════════════════════════════════
// NUEVOS LISTENERS GLOBALES (agregados por fix de respawn)
// ═══════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════
// RED DE SEGURIDAD: revivir jugadores muertos automaticamente
//    Cada 5s revisa si algun jugador lleva mas de RESPAWN_TIME muerto
// ═══════════════════════════════════════════════════════════════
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
            console.log(`[RESPAWN SEGURIDAD] Reviviendo a ${j.name} (llevaba ${Math.floor((ahora - j.muerteTimestamp)/1000)}s muerto)`);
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
  elementalesInvocados: elementalesInvocados,
  mapaDeJugador: mapaDeJugador,
  emitirStatsAliadoClerigo: emitirStatsAliadoClerigo,
  SAFE_ZONE: SAFE_ZONE,
  MUROS_CIUDAD: MUROS_CIUDAD,
  estaEnZonaSegura: estaEnZonaSegura,
  daniarEsqueleto: daniarEsqueleto,
  daniarInvocador: daniarInvocador,
  dragonNPC: dragonNPC,
  lobosAliados: lobosAliados,
  curarAliadoClerigo: curarAliadoClerigo,
  aplicarBuffAliadoClerigo: aplicarBuffAliadoClerigo,
  esJugadorEnPvp: jugadorEnPvpDuelo
});
setInterval(() => guardiasNPC.update(100), 100);

dragonNPC.init(io, {
  CONFIG: CONFIG,
  getEsqueletos: () => esqueletos,
  getInvocadores: () => invocadores,
  getDemonlord: () => demonlord,
  getElementales: () => elementales,
  players: players,
  getInventario: (id) => inventariosJugadores[id],
  mapaDeJugador: mapaDeJugador,
  posicionDeJugador: posicionDeJugador,
  statsTotalesJugador: statsTotalesJugador,
  estaEnZonaSegura: estaEnZonaSegura,
  buffActivo: buffActivo,
  multZonaDificultad: multZonaDificultad,
  daniarEsqueleto: daniarEsqueleto,
  daniarInvocador: daniarInvocador,
  daniarDemonlord: daniarDemonlord,
  aplicarQuemadura: aplicarQuemadura,
  aplicarCongelamiento: aplicarCongelamiento,
  esRivalEnDuelo: esRivalEnDuelo,
  aplicarDanoDueloJugador: aplicarDanoDueloJugador,
  sacrificioActivoServer: sacrificioActivoServer,
  playerTeam: playerTeam,
  emitirStatsJugador: emitirStatsJugador,
  matarJugadorEnNevado: matarJugadorEnNevado,
  daniarElementalNevado: (id, dano, tipo, elemento, atacanteId) => {
    const el = (elementales || []).find(e => e.id === id) || elementalesInvocados.get(id);
    if (el) aplicarDanioElemental(el, atacanteId, dano, false, false, elemento);
  }
});
const PORT = process.env.PORT || 10000;
async function cargarPersistenciaDesdeMongo() {
    const _baules = await mongoCargarEstado('baules'); aplicarBaulesCargados(_baules);
    const _inv = await mongoCargarEstado('inventarios'); if (_inv && typeof _inv === 'object') { inventariosJugadores = _inv; limpiarTierMaxLegendarios(inventariosJugadores); }
    const _pil = await mongoCargarEstado('pilares'); if (Array.isArray(_pil)) pilares = _pil;
    const _lig = await mongoCargarEstado('ligas'); if (_lig && typeof _lig === 'object') { ligas = _lig; repararLigasCargadas(); }
    const _aca = await mongoCargarEstado('academia'); if (_aca && typeof _aca === 'object') academiaPersistencia = _aca;
    const _rec = await mongoCargarEstado('recompensas'); if (_rec && typeof _rec === 'object') recompensasJugador = _rec;
    const _nav = await mongoCargarEstado('navidad'); if (_nav && typeof _nav === 'object') navidadDatos = _nav;
    const _ps = await mongoCargarEstado('premios_semanales');
    if (_ps && typeof _ps === 'object') {
        if (_ps.ultimaSemana) premiosSemanales.ultimaSemana = _ps.ultimaSemana;
        premiosSemanales.pendientes = (_ps.pendientes && typeof _ps.pendientes === 'object') ? _ps.pendientes : premiosSemanales.pendientes;
    }
    console.log(`[MONGO] Persistencia cargada desde Atlas (inv: ${Object.keys(inventariosJugadores).length}, baules: ${Object.keys(baulesJugadores).length}, pilares: ${pilares.length}, ligas: ${Object.keys(ligas).length}, academia: ${Object.keys(academiaPersistencia).length})`);
}

(async () => {
    if (USAR_MONGO) {
        try {
            await conectarMongo();
            await cargarPersistenciaDesdeMongo();
        } catch (e) {
            console.log('[MONGO] Error al inicializar Atlas, arranco con datos en memoria:', e.message);
        }
    }
    http.listen(PORT, '0.0.0.0', () => console.log(`DEVILAND - Puerto ${PORT}`));
    // Primer chequeo de premios semanales tras cargar la persistencia (local o Mongo)
    setTimeout(procesarPremiosSemanales, 5000);
})();


