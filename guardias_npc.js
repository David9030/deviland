// ═══════════════════════════════════════════════════════════
// GUARDIAS NPC — Caballeros de puerta + Clérigo de apoyo
// Servidor autoritativo. Usa las MISMAS animaciones/eventos
// que los jugadores (caballero y clérigo).
// ═══════════════════════════════════════════════════════════

let _ctx = null;

const PUERTA_A = { x: 1190, y: 1355 };
const PUERTA_B = { x: 662,  y: 1844 };
const DESCANSO_MIN_MS = 6000;
const DESCANSO_MAX_MS = 14000;

const guardias = [];
let _nextId = 1;
let _tick = 0;

// ── Utilidades ──
function dist(x1,y1,x2,y2){ return Math.hypot(x2-x1, y2-y1); }
function dirDesde(dx,dy){
  if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'down' : 'up';
}
function programarDescanso(g){
  g.estado = 'DESCANSO';
  g.descansoFin = Date.now() + DESCANSO_MIN_MS + Math.random() * (DESCANSO_MAX_MS - DESCANSO_MIN_MS);
  if (g.waypoints && g.waypoints.length > 1) g.wpIndex = 1;
  emitirMovimiento(g, false);
}

// ── Spawn ──
function crearCaballero(x, y, facing, puerta){
  const g = {
    id: 'guardia_' + (_nextId++),
    tipo: 'caballero',
    x, y, homeX: x, homeY: y,
    dir: facing,
    hp: 3000, maxHp: 3000,
    estado: 'IDLE',
    velocidad: 5,
    puerta,
    leash: 300,
    rangoDeteccion: 1200,
    rangoMelee: 35,
    cooldownAtaque: 0,
    cooldownFilo: 0,
    waypoints: puerta === 'A'
      ? [{ x, y }, { x: x - 45, y }, { x: x + 45, y }]
      : [{ x, y }, { x, y: y - 45 }, { x, y: y + 45 }],
    wpIndex: 1,
    descansoFin: 0
  };
  guardias.push(g);
  _ctx.io.emit('guardiaNew', { id: g.id, tipo: g.tipo, x: g.x, y: g.y, dir: g.dir, hp: g.hp, maxHp: g.maxHp });
  return g;
}

function crearClerigo(x, y, waypoints){
  const g = {
    id: 'guardia_' + (_nextId++),
    tipo: 'clerigo',
    x, y, homeX: x, homeY: y,
    dir: 'down',
    hp: 300, maxHp: 300,
    estado: 'IDLE',
    velocidad: 4,
    puerta: null,
    leash: 400,
    rangoCura: 250,
    rangoBuff: 250,
    _skillCooldownGlobal: 0,
    _juicioCooldown: 0,
    rangoHuida: 150,
    rangoPhoton: 250,
    rangoMelee: 60,
    cooldowns: {},
    waypoints: waypoints || [],
    wpIndex: 1,
    descansoFin: 0
  };
  guardias.push(g);
  _ctx.io.emit('guardiaNew', { id: g.id, tipo: g.tipo, x: g.x, y: g.y, dir: g.dir, hp: g.hp, maxHp: g.maxHp });
  return g;
}

// ── Init ──
function init(io, ctx){
  _ctx = { io, ...ctx, guardias: guardias };
  // 2 caballeros en Puerta A (este)
  crearCaballero(PUERTA_A.x - 30, PUERTA_A.y - 40, 'right', 'A');
  crearCaballero(PUERTA_A.x - 30, PUERTA_A.y + 40, 'right', 'A');
  // 2 caballeros en Puerta B (sur)
  crearCaballero(PUERTA_B.x - 40, PUERTA_B.y + 30, 'down', 'B');
  crearCaballero(PUERTA_B.x + 40, PUERTA_B.y + 30, 'down', 'B');
  // Clérigo: spawn cerca de los caballeros de puerta A
  const SPAWN_CLERIGO = { x: PUERTA_A.x - 100, y: PUERTA_A.y - 60 };
  const wp = [
    SPAWN_CLERIGO,
    { x: PUERTA_A.x - 100, y: PUERTA_A.y },
    { x: 1050, y: 1250 },
    { x: 851,  y: 1057 },
    { x: 750,  y: 1400 },
    { x: PUERTA_B.x, y: PUERTA_B.y },
    { x: 750,  y: 1400 },
    { x: 851,  y: 1057 },
    { x: 1050, y: 1250 },
    SPAWN_CLERIGO
  ];
  crearClerigo(SPAWN_CLERIGO.x, SPAWN_CLERIGO.y, wp);
  guardias.forEach(programarDescanso);
  console.log('[GUARDIAS] ' + guardias.length + ' NPCs creados (4 caballeros + 1 clerigo)');
}

// ── Helpers de combate ──
function esEnemigoDeCiudad(obj){
  if (!obj || obj === null) return false;
  if (obj.isAlly === true) return false;
  if (obj.isAlive === false) return false;
  return true;
}

function buscarEnemigoCercano(g){
  let mejor = null, mejorDist = g.rangoDeteccion;
  const arr = _ctx.esqueletos || [];
  for (let i = 0; i < arr.length; i++){
    const e = arr[i];
    if (!esEnemigoDeCiudad(e)) continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x, e.y)) continue;
    const d = dist(g.x, g.y, e.x, e.y);
    if (d < mejorDist){ mejorDist = d; mejor = e; }
  }
  const inv = _ctx.invocadores || [];
  for (let i = 0; i < inv.length; i++){
    const e = inv[i];
    if (!e || e.isAlive === false) continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x, e.y)) continue;
    const d = dist(g.x, g.y, e.x, e.y);
    if (d < mejorDist){ mejorDist = d; mejor = e; }
  }
  const dl = _ctx.demonlord;
  if (dl && dl.isAlive && !(_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(dl.x, dl.y))){
    const d = dist(g.x, g.y, dl.x, dl.y);
    if (d < mejorDist){ mejorDist = d; mejor = dl; }
  }
  return mejor;
}

function danarEnemigo(g, target, dmg){
  if (_ctx.esqueletos && _ctx.esqueletos.indexOf(target) !== -1 && _ctx.daniarEsqueleto){
    _ctx.daniarEsqueleto(target, g.id, dmg, 'fisico');
    return;
  }
  if (_ctx.invocadores && _ctx.invocadores.indexOf(target) !== -1 && _ctx.daniarInvocador){
    _ctx.daniarInvocador(target.id, dmg, g.id);
    return;
  }
  if (target === _ctx.demonlord){
    if (_ctx.daniarDemonlord) _ctx.daniarDemonlord(dmg, g.id, 'fisico');
  }
}

function patrullarCaballero(g){
  const wp = g.waypoints[g.wpIndex];
  if (!wp){ programarDescanso(g); return; }
  const dx = wp.x - g.x, dy = wp.y - g.y;
  const d = Math.hypot(dx, dy);
  if (d < 6){
    g.x = wp.x; g.y = wp.y;
    if (g.wpIndex === 0){
      g.dir = g.puerta === 'A' ? 'right' : 'down';
      programarDescanso(g);
    } else {
      g.wpIndex = (g.wpIndex + 1) % g.waypoints.length;
      emitirMovimiento(g, false);
    }
  } else {
    g.dir = dirDesde(dx, dy);
    g.x += (dx/d) * g.velocidad;
    g.y += (dy/d) * g.velocidad;
    emitirMovimiento(g, true);
  }
}

// ── IA Caballero ──
function updateCaballero(g, dt){
  if (g.estado === 'DEAD') return;
  g.cooldownAtaque -= dt;
  g.cooldownFilo = (g.cooldownFilo || 0) - dt;

  // FILO PENETRANTE: si está acorralado (3+ enemigos cerca)
  if (g.cooldownFilo <= 0) {
    let acorraladores = 0;
    const arrFilo = _ctx.esqueletos || [];
    for (let i = 0; i < arrFilo.length; i++) {
      const e = arrFilo[i];
      if (!esEnemigoDeCiudad(e)) continue;
      if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x, e.y)) continue;
      if (dist(g.x, g.y, e.x, e.y) <= 120) acorraladores++;
    }
    if (acorraladores >= 3) {
      g.cooldownFilo = 8000;
      g.dir = dirDesde(0, 1);
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'filo_penetrante', dir: g.dir });
      for (let i = 0; i < arrFilo.length; i++) {
        const e = arrFilo[i];
        if (!esEnemigoDeCiudad(e)) continue;
        if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x, e.y)) continue;
        if (dist(g.x, g.y, e.x, e.y) <= 150) { danarEnemigo(g, e, 80); }
      }
      console.log('[GUARDIA] ' + g.id + ' uso FILO PENETRANTE (' + acorraladores + ' enemigos)');
      return;
    }
  }

  const enemigo = buscarEnemigoCercano(g);

  if (g.estado === 'IDLE'){
    if (enemigo) g.estado = 'CHASE';
    else { programarDescanso(g); return; }
  }

  if (g.estado === 'DESCANSO'){
    if (enemigo) g.estado = 'CHASE';
    else if (Date.now() >= g.descansoFin){
      g.estado = 'PATRULLA';
      g.wpIndex = 1;
      emitirMovimiento(g, true);
    } else return;
  }

  if (g.estado === 'PATRULLA'){
    if (enemigo) g.estado = 'CHASE';
    else { patrullarCaballero(g); return; }
  }

  if (g.estado === 'CHASE'){
    if (!enemigo){
      const otro = buscarEnemigoCercano(g);
      if (!otro){ g.estado = 'RETURN'; return; }
      enemigo = otro;
    }
    const dx = enemigo.x - g.x, dy = enemigo.y - g.y;
    const d = Math.hypot(dx, dy);
    g.dir = dirDesde(dx, dy);
    if (d > g.rangoMelee){
      const nx = g.x + (dx/d) * g.velocidad;
      const ny = g.y + (dy/d) * g.velocidad;
      if (dist(nx, ny, g.homeX, g.homeY) <= g.leash){
        g.x = nx; g.y = ny;
        emitirMovimiento(g, true);
      } else { g.estado = 'RETURN'; }
    } else {
      g.estado = 'ATTACK';
    }
  }

  if (g.estado === 'ATTACK'){
    if (!enemigo){
      const otro = buscarEnemigoCercano(g);
      if (otro){ g.estado = 'CHASE'; return; }
      g.estado = 'RETURN';
      return;
    }
    const distActual = dist(g.x, g.y, enemigo.x, enemigo.y);
    if (distActual > g.rangoMelee){
      g.estado = 'CHASE';
      return;
    }
    g.dir = dirDesde(enemigo.x - g.x, enemigo.y - g.y);
    // Si quedo desalineado a distancia media, seguir acercandose hasta cuerpo a cuerpo
    let seAcerco = false;
    if (distActual > 18) {
      const dxC = enemigo.x - g.x, dyC = enemigo.y - g.y;
      const dC = Math.hypot(dxC, dyC) || 1;
      g.x += (dxC / dC) * g.velocidad;
      g.y += (dyC / dC) * g.velocidad;
      seAcerco = true;
    }
    if (g.cooldownAtaque <= 0){
      g.cooldownAtaque = 1000;
      _ctx.io.emit('guardiaAttack', { id: g.id, targetId: enemigo.id || null, dir: g.dir });
      danarEnemigo(g, enemigo, 100);
    }
    emitirMovimiento(g, seAcerco);
  }

  if (g.estado === 'RETURN'){
    const dx = g.homeX - g.x, dy = g.homeY - g.y;
    const d = Math.hypot(dx, dy);
    if (d < 4){
      g.x = g.homeX; g.y = g.homeY;
      g.dir = g.puerta === 'A' ? 'right' : 'down';
      programarDescanso(g);
    } else {
      g.dir = dirDesde(dx, dy);
      g.x += (dx/d) * g.velocidad;
      g.y += (dy/d) * g.velocidad;
      emitirMovimiento(g, true);
    }
  }
}

// ── IA Clérigo ──
function puedeUsar(g, key, cd){
  const ahora = Date.now();
  if (!g.cooldowns[key] || ahora - g.cooldowns[key] >= cd){
    g.cooldowns[key] = ahora;
    return true;
  }
  return false;
}

// ¿El dueño de una mascota/esbirro/dragón está en un duelo PvP? Entonces sus
// criaturas tampoco reciben milagros (son "team enemigo" para el clérigo).
function ownerEnPvp(ownerId){
  return !!(ownerId && _ctx.esJugadorEnPvp && _ctx.esJugadorEnPvp(ownerId));
}

function aliadosCercanos(g, radio, filtro){
  const aliados = [];
  const enPvp = id => !!(_ctx.esJugadorEnPvp && _ctx.esJugadorEnPvp(id));
  for (let id in _ctx.players){
    const p = _ctx.players[id];
    if (!p || !p.isAlive || p.hp <= 0) continue;
    if (enPvp(id)) continue; // player enemigo en duelo PvP: no recibe milagros
    if (_ctx.mapaDeJugador && _ctx.mapaDeJugador(id) !== 'principal') continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(p.x, p.y)) continue;
    const d = dist(g.x, g.y, p.x, p.y);
    if (d > radio) continue;
    if (filtro && !filtro(p, d)) continue;
    aliados.push(p);
  }
  const elementales = _ctx.elementalesInvocados || new Map();
  for (const elemental of elementales.values()){
    if (!elemental || !elemental.isAlive || elemental.hp <= 0 || elemental.mapa !== 'principal') continue;
    if (ownerEnPvp(elemental.ownerId)) continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(elemental.x, elemental.y)) continue;
    const d = dist(g.x, g.y, elemental.x, elemental.y);
    if (d > radio) continue;
    if (filtro && !filtro(elemental, d)) continue;
    aliados.push(elemental);
  }
  // Mascotas: lobos del Cazador (principal + ayudantes)
  const lobos = _ctx.lobosAliados || new Map();
  for (const l of lobos.values()){
    if (!l || !l.isAlive || l.hp <= 0 || (l.mapa || 'principal') !== 'principal') continue;
    if (ownerEnPvp(l.ownerId)) continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(l.x, l.y)) continue;
    const d = dist(g.x, g.y, l.x, l.y);
    if (d > radio) continue;
    if (filtro && !filtro(l, d)) continue;
    aliados.push(l);
  }
  // Esbirros del jugador: esqueletos aliados (Necromancer / cosecha ósea)
  const arrEsq = _ctx.esqueletos || [];
  for (const e of arrEsq){
    if (!e || !e.isAlive || !e.isAlly || e.hp <= 0 || (e.mapa || 'principal') !== 'principal') continue;
    if (ownerEnPvp(e.ownerId)) continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x, e.y)) continue;
    const d = dist(g.x, g.y, e.x, e.y);
    if (d > radio) continue;
    if (filtro && !filtro(e, d)) continue;
    aliados.push(e);
  }
  // Dragones aliados: el clérigo también los cura y buffea como a los ciudadanos
  const dragones = (_ctx.dragonNPC && _ctx.dragonNPC.dragones) || new Map();
  for (const dr of dragones.values()){
    if (!dr || !dr.isAlive || dr.hp <= 0 || dr.mapa !== 'principal') continue;
    if (ownerEnPvp(dr.ownerId)) continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(dr.x, dr.y)) continue;
    const d = dist(g.x, g.y, dr.x, dr.y);
    if (d > radio) continue;
    if (filtro && !filtro(dr, d)) continue;
    aliados.push(dr);
  }
  return aliados;
}

function jugadorAliadoCercano(g, radio, filtro){
  let mejor = null, mejorVal = Infinity;
  for (const aliado of aliadosCercanos(g, radio, filtro)){
    const d = dist(g.x, g.y, aliado.x, aliado.y);
    if (d < mejorVal){ mejorVal = d; mejor = aliado; }
  }
  return mejor;
}

function esEsqueletoAliado(target){
  return !!(target && target.isAlly);
}

function curarJugador(g, target){
  const ahora = Date.now();
  const curacion = Math.floor(target.maxHp * 0.30);
  let real;
  if (esEsqueletoAliado(target)) {
    // Esbirro del jugador: cura directa de HP (no tiene helper propio)
    const hpAntes = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + curacion);
    real = target.hp - hpAntes;
  } else if (_ctx.curarAliadoClerigo) {
    // Jugador, elemental invocado, lobo o dragón: helper unificado del server
    real = _ctx.curarAliadoClerigo(target, curacion);
  } else if (target.esDragon && _ctx.dragonNPC) {
    real = _ctx.dragonNPC.curarDragon(target.id, curacion);
  } else {
    const hpAntes = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + curacion);
    real = target.hp - hpAntes;
  }
  _ctx.io.emit('clerigoCuraEffect', {
    curadorId: g.id, curadorNombre: 'Clerigo Guardian',
    targetId: target.id, targetNombre: target.name || target.nombre,
    x: target.x, y: target.y, curacion: real, mapa: 'principal'
  });
  if (_ctx.emitirStatsAliadoClerigo) _ctx.emitirStatsAliadoClerigo(target);
  _ctx.io.to(target.ownerId || target.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'Clerigo Guardian te curo ' + real + ' HP' });
  g.cooldowns['cura'] = ahora;
}

function aplicarBuff(g, target, tipo, valor, duracionMs){
  const datosBuff = { fin: Date.now() + duracionMs, valor: valor };
  if (esEsqueletoAliado(target)) {
    // Los esqueletos no leen buffs de stats, pero queda registrado por si acaso
    if (!target.buffs) target.buffs = {};
    target.buffs[tipo] = datosBuff;
  } else if (_ctx.aplicarBuffAliadoClerigo) {
    // Jugador, elemental invocado, lobo o dragón: helper unificado del server
    _ctx.aplicarBuffAliadoClerigo(target, tipo, datosBuff);
  } else if (target.esDragon && _ctx.dragonNPC) {
    _ctx.dragonNPC.aplicarBuffDragon(target.id, tipo, datosBuff);
  } else {
    if (!target.buffs) target.buffs = {};
    target.buffs[tipo] = datosBuff;
  }
  _ctx.io.emit('clerigoBuffEffect', {
    curadorId: g.id, curadorNombre: 'Clerigo Guardian',
    targetId: target.id, targetNombre: target.name || target.nombre,
    tipoBuff: tipo, valor: valor, mapa: 'principal'
  });
  if (_ctx.emitirStatsAliadoClerigo) _ctx.emitirStatsAliadoClerigo(target);
  _ctx.io.to(target.ownerId || target.id).emit('chatMessage', { type: 'system', name: 'Sistema', msg: 'Clerigo Guardian te aplico ' + tipo });
  g.cooldowns[tipo] = Date.now();
}

function updateClerigo(g, dt){
  if (g.estado === 'DEAD') return;
  // Mientras el casteo está en animación: plantado en idle, sin caminar
  if (g.casteoFin && Date.now() < g.casteoFin) { emitirMovimiento(g, false); return; }
  if (!g.estado || g.estado === 'IDLE'){ programarDescanso(g); return; }
  g.cooldownAtaque = (g.cooldownAtaque || 0) - dt;

  // Buscar enemigo mas cercano
  let enemigo = null, mejorD = 9999;
  const arr = _ctx.esqueletos || [];
  for (let i=0;i<arr.length;i++){
    const e = arr[i];
    if (!esEnemigoDeCiudad(e)) continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x,e.y)) continue;
    const d = dist(g.x,g.y,e.x,e.y);
    if (d < mejorD){ mejorD = d; enemigo = e; }
  }
  const invArr = _ctx.invocadores || [];
  for (let i=0;i<invArr.length;i++){
    const e = invArr[i];
    if (!e || e.isAlive === false) continue;
    if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x,e.y)) continue;
    const d = dist(g.x,g.y,e.x,e.y);
    if (d < mejorD){ mejorD = d; enemigo = e; }
  }
  if (_ctx.demonlord && _ctx.demonlord.isAlive && !(_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(_ctx.demonlord.x, _ctx.demonlord.y))) {
    const d = dist(g.x, g.y, _ctx.demonlord.x, _ctx.demonlord.y);
    if (d < mejorD) { mejorD = d; enemigo = _ctx.demonlord; }
  }

  // ═══════════════════════════════════════════════════════════
  // PRIORIDAD 1: HUIR si un enemigo le apunta y esta cerca (<200px)
  // ═══════════════════════════════════════════════════════════
  if (enemigo && mejorD < 200) {
    let enemigoApuntandoAlClerigo = false;
    for (let ti = 0; ti < arr.length; ti++) {
      const et = arr[ti];
      if (!esEnemigoDeCiudad(et)) continue;
      if (dist(g.x, g.y, et.x, et.y) > 200) continue;
      if (et.targetId === g.id) { enemigoApuntandoAlClerigo = true; break; }
    }
    if (enemigoApuntandoAlClerigo) {
      huirDeEnemigo(g, enemigo);
      return;
    }
  }

  // ═══════════════════════════════════════════════════════════
  // PRIORIDAD 2: CURAR a aliado herido (<50% HP)
  // ═══════════════════════════════════════════════════════════
  if (puedeUsar(g, 'cura', 5000)) {
    const herido = jugadorAliadoCercano(g, g.rangoCura, function(p){ return (p.hp / p.maxHp) < 0.6; });
    if (herido) {
      const dHerido = dist(g.x, g.y, herido.x, herido.y);
      g.dir = dirDesde(herido.x - g.x, herido.y - g.y);
      if (dHerido > 200) {
        g.x += (herido.x - g.x) / dHerido * g.velocidad;
        g.y += (herido.y - g.y) / dHerido * g.velocidad;
        emitirMovimiento(g, true);
        return;
      }
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'clerigo_cura', targetId: herido.id, dir: g.dir });
      g.casteoFin = Date.now() + 850; // plantado en idle durante la animación de casteo
      curarJugador(g, herido);
      return;
    }
  }

  // ═══════════════════════════════════════════════════════════
  // PRIORIDAD 3: AUTO-BUFF de ataque magico (para pegar mas con Photon)
  // ═══════════════════════════════════════════════════════════
  if (puedeUsar(g, 'atkMagico', 20000)) {
    if (!g.buffs || !g.buffs.atkMagico || Date.now() > g.buffs.atkMagico.fin) {
      if (!g.buffs) g.buffs = {};
      g.buffs.atkMagico = { fin: Date.now() + 15000, valor: 0.25 };
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'clerigo_buff_atkmag', targetId: g.id, dir: g.dir });
      g.casteoFin = Date.now() + 850; // plantado en idle durante la animación de casteo
      _ctx.io.emit('clerigoBuffEffect', { curadorId: g.id, curadorNombre: 'Clerigo Guardian', targetId: g.id, targetNombre: 'Clerigo Guardian', tipoBuff: 'atkMagico', valor: 0.25, mapa: 'principal' });
      console.log('[GUARDIA] ' + g.id + ' se auto-buffeo con atkMagico (+25% dano)');
      return;
    }
  }

  // ═══════════════════════════════════════════════════════════
  // PRIORIDAD 4: BUFF a aliados en combate sin buff
  // ═══════════════════════════════════════════════════════════
  if (puedeUsar(g, 'atkFisico', 12000)) {
    const obj = jugadorAliadoCercano(g, g.rangoBuff, function(p){
      return (p.esElementalInvocado || p.esDragon || p.esLoboAliado || p.enCombate) && !p.buffs?.atkFisico &&
        (p.esDragon || p.esElementalInvocado || p.esLoboAliado || p.className === 'CABALLERO' || p.className === 'WARRIOR' || p.className === 'BARBARO');
    });
    if (obj) {
      const dObj = dist(g.x, g.y, obj.x, obj.y);
      g.dir = dirDesde(obj.x - g.x, obj.y - g.y);
      if (dObj > 200) {
        g.x += (obj.x - g.x) / dObj * g.velocidad;
        g.y += (obj.y - g.y) / dObj * g.velocidad;
        emitirMovimiento(g, true);
        return;
      }
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'clerigo_buff_atkfis', targetId: obj.id, dir: g.dir });
      g.casteoFin = Date.now() + 850; // plantado en idle durante la animación de casteo
      aplicarBuff(g, obj, 'atkFisico', 0.25, 15000);
      return;
    }
  }

  if (puedeUsar(g, 'buffMagicoAliado', 12000)) {
    const obj = jugadorAliadoCercano(g, g.rangoBuff, function(p){
      return (p.esElementalInvocado || p.esDragon || p.esLoboAliado || p.enCombate) && !p.buffs?.atkMagico &&
        (p.esDragon || p.esElementalInvocado || p.esLoboAliado || p.className === 'MAGO' || p.className === 'NECROMANCER' || p.className === 'CLERIGO');
    });
    if (obj && obj.id !== g.id) {
      const dObj = dist(g.x, g.y, obj.x, obj.y);
      g.dir = dirDesde(obj.x - g.x, obj.y - g.y);
      if (dObj > 200) {
        g.x += (obj.x - g.x) / dObj * g.velocidad;
        g.y += (obj.y - g.y) / dObj * g.velocidad;
        emitirMovimiento(g, true);
        return;
      }
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'clerigo_buff_atkmag', targetId: obj.id, dir: g.dir });
      g.casteoFin = Date.now() + 850; // plantado en idle durante la animación de casteo
      aplicarBuff(g, obj, 'atkMagico', 0.25, 15000);
      return;
    }
  }

  if (puedeUsar(g, 'deffis', 12000)) {
    const obj = jugadorAliadoCercano(g, g.rangoBuff, function(p){
      return (p.esElementalInvocado || p.esDragon || p.esLoboAliado || p.enCombate) && !p.buffs?.defFisica;
    });
    if (obj) {
      const dObj = dist(g.x, g.y, obj.x, obj.y);
      g.dir = dirDesde(obj.x - g.x, obj.y - g.y);
      if (dObj > 200) {
        g.x += (obj.x - g.x) / dObj * g.velocidad;
        g.y += (obj.y - g.y) / dObj * g.velocidad;
        emitirMovimiento(g, true);
        return;
      }
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'clerigo_buff_deffis', targetId: obj.id, dir: g.dir });
      g.casteoFin = Date.now() + 850; // plantado en idle durante la animación de casteo
      aplicarBuff(g, obj, 'defFisica', 0.20, 15000);
      return;
    }
  }

  if (puedeUsar(g, 'defmag', 12000)) {
    const obj = jugadorAliadoCercano(g, g.rangoBuff, function(p){
      return (p.esElementalInvocado || p.esDragon || p.esLoboAliado || p.enCombate) && !p.buffs?.defMagica;
    });
    if (obj) {
      const dObj = dist(g.x, g.y, obj.x, obj.y);
      g.dir = dirDesde(obj.x - g.x, obj.y - g.y);
      if (dObj > 200) {
        g.x += (obj.x - g.x) / dObj * g.velocidad;
        g.y += (obj.y - g.y) / dObj * g.velocidad;
        emitirMovimiento(g, true);
        return;
      }
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'clerigo_buff_defmag', targetId: obj.id, dir: g.dir });
      g.casteoFin = Date.now() + 850; // plantado en idle durante la animación de casteo
      aplicarBuff(g, obj, 'defMagica', 0.20, 15000);
      return;
    }
  }

  // ═══════════════════════════════════════════════════════════
  // PRIORIDAD 5: ORACION si hay 2+ aliados en combate
  // ═══════════════════════════════════════════════════════════
  if (puedeUsar(g, 'oracion', 18000)) {
    const aliadosCombate = aliadosCercanos(g, g.rangoBuff, function(p){ return p.esElementalInvocado || p.esDragon || p.esLoboAliado || p.enCombate; });
    if (aliadosCombate.length >= 2) {
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'clerigo_oracion', dir: g.dir });
      g.casteoFin = Date.now() + 850; // plantado en idle durante la animación de casteo
      const afectados = aliadosCercanos(g, g.rangoBuff);
      const finOracion = Date.now() + 10000;
      for (const p of afectados) {
        const datosOracion = { fin: finOracion, danoBonus: 0.20, defBonus: 0.15 };
        if (p.esDragon && _ctx.dragonNPC) {
          _ctx.dragonNPC.aplicarBuffDragon(p.id, 'oracion', datosOracion);
        } else {
          if (!p.buffs) p.buffs = {};
          p.buffs.oracion = datosOracion;
          if (_ctx.emitirStatsAliadoClerigo) _ctx.emitirStatsAliadoClerigo(p);
        }
      }
      _ctx.io.emit('clerigoOracionEffect', { curadorId: g.id, curadorNombre: 'Clerigo Guardian', afectados: afectados.map(p => p.id), x: g.x, y: g.y, mapa: 'principal' });
      console.log('[GUARDIA] ' + g.id + ' uso ORACION (' + aliadosCombate.length + ' aliados en combate)');
      return;
    }
  }

  // ═══════════════════════════════════════════════════════════
  // PRIORIDAD 6: PHOTON si hay enemigo cerca (<500px)
  // Cooldown 4s para no spamear
  // ═══════════════════════════════════════════════════════════
  if (enemigo && mejorD < 250) {
    // NUNCA quedarse parado pegado al enemigo: si esta muy cerca, retroceder
    // para mantener distancia de lanzador (el clerigo no es cuerpo a cuerpo)
    if (mejorD < 140) {
      const dxA = g.x - enemigo.x, dyA = g.y - enemigo.y;
      const dA = Math.hypot(dxA, dyA) || 1;
      g.dir = dirDesde(dxA, dyA);
      g.x += (dxA / dA) * g.velocidad;
      g.y += (dyA / dA) * g.velocidad;
      emitirMovimiento(g, true);
      return;
    }
    // Si el enemigo esta a mas de 200px, caminar hacia el hasta estar en rango de Photon
    if (mejorD > 200) {
      const dxE = enemigo.x - g.x, dyE = enemigo.y - g.y;
      const dE = Math.hypot(dxE, dyE);
      g.dir = dirDesde(dxE, dyE);
      g.x += (dxE/dE) * g.velocidad;
      g.y += (dyE/dE) * g.velocidad;
      emitirMovimiento(g, true);
      return;
    }
    g.dir = dirDesde(enemigo.x - g.x, enemigo.y - g.y);
    if (g.cooldownAtaque <= 0 && puedeUsar(g, 'photon', 3000)) {
      g.cooldownAtaque = 3000; // 3s de cooldown
      const enemigoRef = enemigo;
      let dmgPhoton = 40;
      if (g.buffs && g.buffs.atkMagico && Date.now() < g.buffs.atkMagico.fin) {
        dmgPhoton = Math.floor(dmgPhoton * (1 + g.buffs.atkMagico.valor));
      }
      const RADIO_EXPLOSION = 60;
      _ctx.io.emit('guardiaCast', { id: g.id, skill: 'clerigo_photon', targetId: enemigoRef.id, dir: g.dir });
      g.casteoFin = Date.now() + 850; // plantado en idle durante la animación de casteo
      setTimeout(function(){
        if (!g || g.estado === 'DEAD') return;
        if (!enemigoRef || enemigoRef.isAlive === false) return;
        const cx = enemigoRef.x, cy = enemigoRef.y;
        _ctx.io.emit('clerigoPhotonEffect', {
          curadorId: g.id,
          curadorNombre: 'Clerigo Guardian',
          targetId: enemigoRef.id,
          targetNombre: enemigoRef.nombre || 'Enemigo',
          targetX: cx,
          targetY: cy,
          dano: dmgPhoton
        });
        let impactos = 0;
        const arrDmg = _ctx.esqueletos || [];
        for (let i = 0; i < arrDmg.length; i++) {
          const e = arrDmg[i];
          if (!e || e.isAlive === false || e.isAlly === true) continue;
          if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x, e.y)) continue;
          if (dist(cx, cy, e.x, e.y) <= RADIO_EXPLOSION) {
            if (_ctx.daniarEsqueleto) _ctx.daniarEsqueleto(e, g.id, dmgPhoton, 'luz');
            impactos++;
          }
        }
        const invDmg = _ctx.invocadores || [];
        for (let i = 0; i < invDmg.length; i++) {
          const e = invDmg[i];
          if (!e || e.isAlive === false) continue;
          if (_ctx.estaEnZonaSegura && _ctx.estaEnZonaSegura(e.x, e.y)) continue;
          if (dist(cx, cy, e.x, e.y) <= RADIO_EXPLOSION) {
            if (_ctx.daniarInvocador) _ctx.daniarInvocador(e.id, dmgPhoton, g.id);
            impactos++;
          }
        }
        if (_ctx.demonlord && _ctx.demonlord.isAlive && dist(cx, cy, _ctx.demonlord.x, _ctx.demonlord.y) <= RADIO_EXPLOSION + 20) {
          if (_ctx.daniarDemonlord) _ctx.daniarDemonlord(dmgPhoton, g.id, 'luz');
          impactos++;
        }
        console.log('[GUARDIA] ' + g.id + ' lanzo PHOTON contra ' + (enemigoRef.id || 'demonlord') + ' (' + dmgPhoton + ' dmg a ' + impactos + ' enemigos)');
      }, 800);
    }
    emitirMovimiento(g, false);
    return;
  }

  // ═══════════════════════════════════════════════════════════
  // PRIORIDAD 7: DESCANSAR EN SU PUESTO O PATRULLAR
  // ═══════════════════════════════════════════════════════════
  if (g.estado === 'DESCANSO'){
    const enPosto = dist(g.x, g.y, g.homeX, g.homeY) < 6;
    if (enPosto && Date.now() < g.descansoFin){
      emitirMovimiento(g, false);
      return;
    }
    g.estado = 'PATRULLA';
  }
  return clerigoSupport(g, dt);
}
// ── SUPPORT: patrullar cuando no hay nada urgente ──
function clerigoSupport(g, dt) {
  const wp = g.waypoints[g.wpIndex];
  if (!wp) return;
  const dx = wp.x - g.x, dy = wp.y - g.y;
  const d = Math.hypot(dx, dy);
  if (d < 6){
    g.x = wp.x; g.y = wp.y;
    const enPosto = g.wpIndex === 0 || g.wpIndex === g.waypoints.length - 1;
    if (enPosto) programarDescanso(g);
    else {
      g.wpIndex = (g.wpIndex + 1) % g.waypoints.length;
      emitirMovimiento(g, false);
    }
  } else {
    g.dir = dirDesde(dx, dy);
    g.x += (dx/d) * g.velocidad;
    g.y += (dy/d) * g.velocidad;
    emitirMovimiento(g, true);
  }
}
function emitirMovimiento(g, isMoving){
  _ctx.io.emit('guardiaMoved', { id: g.id, x: Math.round(g.x), y: Math.round(g.y), dir: g.dir, isMoving: !!isMoving, estado: g.estado });
}

// ── Update global ──
function update(dt){
  if (!_ctx) return;
  _tick++;
  for (let i = 0; i < guardias.length; i++){
    const g = guardias[i];
    if (g.tipo === 'caballero') updateCaballero(g, dt);
    else updateClerigo(g, dt);
  }
  if (_tick % 5 === 0){
    for (let i = 0; i < guardias.length; i++){
      const g = guardias[i];
      if (g.estado === 'DEAD') continue;
      const seMovio = (g._lastX !== undefined) && (Math.abs(g.x - g._lastX) > 0.5 || Math.abs(g.y - g._lastY) > 0.5);
      g._lastX = g.x;
      g._lastY = g.y;
      _ctx.io.emit('guardiaMoved', { id: g.id, x: Math.round(g.x), y: Math.round(g.y), dir: g.dir, isMoving: seMovio, estado: g.estado });
    }
  }
}

// ── DAÑAR GUARDIA ──
function danarGuardia(g, dano, atacanteId){
  if (!g || g.estado === 'DEAD') return;
  g.hp = Math.max(0, g.hp - dano);
  if (_ctx && _ctx.io) {
    _ctx.io.emit('guardiaDamaged', { id: g.id, x: g.x, y: g.y, dmg: dano, hp: g.hp, maxHp: g.maxHp });
  }
  if (g.hp <= 0) {
    g.estado = 'DEAD';
    if (_ctx && _ctx.io) _ctx.io.emit('guardiaDeath', { id: g.id, x: g.x, y: g.y, tipo: g.tipo, esExplosion: Math.random() < 0.35 });
    setTimeout(function(){
      g.hp = g.maxHp;
      g.estado = 'IDLE';
      g.wpIndex = 1;
      g.descansoFin = 0;
      g.x = g.homeX;
      g.y = g.homeY;
      if (_ctx && _ctx.io) {
        _ctx.io.emit('guardiaRespawn', { id: g.id, x: g.x, y: g.y, hp: g.hp, maxHp: g.maxHp });
        _ctx.io.emit('guardiaNew', { id: g.id, tipo: g.tipo, x: g.x, y: g.y, dir: g.dir, hp: g.hp, maxHp: g.maxHp });
      }
      console.log('[GUARDIA] ' + g.id + ' respawneo');
    }, 30000);
    console.log('[GUARDIA] ' + g.id + ' murio');
  }
}

module.exports = { init, update, guardias, danarGuardia };