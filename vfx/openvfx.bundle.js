"use strict";
(() => {
  // core/types.ts
  var ROLES = ["core", "primary", "secondary", "accent", "dark", "light", "good", "bad", "gold", "ink"];
  var MARK_SHAPES = ["disc", "glow", "ring", "square", "diamond", "streak", "star", "triangle", "smoke", "petal", "drop", "cross"];
  var SOUND_NAMES = [
    "hit",
    "heavy",
    "explosion",
    "zap",
    "thunder",
    "whoosh",
    "slash",
    "shoot",
    "coin",
    "sparkle",
    "heal",
    "shield",
    "portal",
    "rain",
    "rise",
    "pop",
    "charge",
    "sweep",
    "chime",
    "pickup",
    "shimmer",
    "click",
    "tick",
    "step",
    "boom",
    "splash",
    "bubble",
    "drip",
    "water",
    "hum",
    "wind",
    "hiss",
    "fire"
  ];
  var PLAY_KEYS = {
    depthLayout: true,
    x: true,
    y: true,
    z: true,
    rotation: true,
    direction: true,
    seed: true,
    text: true,
    target: true,
    element: true,
    offset: true,
    hold: true,
    onSignal: true,
    onEnd: true,
    anchor: true,
    follow: true,
    shared: true,
    surface: true,
    surfaceNormal: true,
    colors: true,
    hue: true,
    saturation: true,
    brightness: true,
    backdrop: true,
    variant: true,
    vary: true,
    theme: true,
    edge: true,
    outline: true,
    pixel: true,
    fps: true,
    chunk: true,
    solid: true,
    font: true,
    scale: true,
    radiusPx: true,
    radius: true,
    stretch: true,
    delay: true,
    intensity: true,
    level: true,
    speed: true,
    reverse: true,
    repeat: true,
    opacity: true,
    glow: true,
    density: true,
    particleSize: true,
    gravity: true,
    wind: true,
    spin: true,
    volume: true,
    pitch: true,
    sounds: true,
    shake: true,
    zoom: true,
    hitstop: true,
    flash: true,
    flashMax: true,
    reduced: true,
    order: true,
    light: true,
    mirror: true,
    shapes: true,
    blend: true,
    floor: true,
    clip: true,
    lift: true,
    jitter: true,
    parts: true,
    objects: true,
    params: true
  };
  var PLAY_OPTION_KEYS = /* @__PURE__ */ new Set(Object.keys(PLAY_KEYS));
  var RESERVED_PARAM_KEYS = /* @__PURE__ */ new Set([
    ...PLAY_OPTION_KEYS,
    "color",
    "colour",
    "colours",
    "effect",
    "event",
    "after",
    "object"
  ]);

  // core/field-paths.ts
  var FIELD_PATH_NAMES = ["debris", "sparks", "vortex", "fountain", "swarm", "flutter", "spiral-rise", "splash-crown", "orbit-shell", "drift"];
  function pathComponent(bytes, j, k) {
    return (bytes[j + k] + (bytes[j + 3] >> 2 * k & 3) * 256 - 512) / 192;
  }
  function pathDepth(path, seed, id, u) {
    const { samples, particles, takes, bytes } = path;
    const row = seed % takes * particles + id % particles;
    const f = u * (samples - 1), col = Math.min(Math.floor(f), samples - 2);
    const ix = (row * samples + col) * 4;
    const a = pathComponent(bytes, ix, 2), b = pathComponent(bytes, ix + 4, 2);
    return a + (b - a) * (f - col);
  }

  // core/context.ts
  var PART_ROLES = ["physical", "light", "cue", "ornament"];

  // core/curve.ts
  var clamp01 = (x) => x > 0 ? x < 1 ? x : 1 : 0;
  var lerp = (a, b, t) => a + (b - a) * t;
  var TAU = 6.283185307179586;
  var ease = {
    linear: (u) => u,
    in: (u) => u * u,
    out: (u) => 1 - (1 - u) * (1 - u),
    inOut: (u) => u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u),
    inCubic: (u) => u * u * u,
    outCubic: (u) => 1 - (1 - u) ** 3,
    outQuint: (u) => 1 - (1 - u) ** 5,
    outExpo: (u) => u >= 1 ? 1 : 1 - 2 ** (-10 * u),
    /** Overshoots then settles. */
    outBack: (u) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2,
    outElastic: (u) => u <= 0 ? 0 : u >= 1 ? 1 : 2 ** (-10 * u) * Math.sin((u * 10 - 0.75) * (TAU / 3)) + 1,
    smooth: (u) => u * u * (3 - 2 * u)
  };
  function at(c, u, fallback = 1) {
    if (c === void 0) return fallback;
    return typeof c === "number" ? c : c(clamp01(u));
  }
  function pick(r, t, fallback = 0) {
    if (r === void 0) return fallback;
    return typeof r === "number" ? r : r[0] + (r[1] - r[0]) * t;
  }
  function maxOf(r) {
    return typeof r === "number" ? r : Math.max(r[0], r[1]);
  }
  function ramp(a, b, e = ease.linear) {
    return (u) => a + (b - a) * e(u);
  }
  function keys(...points) {
    return (u) => {
      const first = points[0];
      if (!first) return 0;
      if (u <= first[0]) return first[1];
      for (let i = 1; i < points.length; i += 1) {
        const a = points[i - 1];
        const b = points[i];
        if (a && b && u <= b[0]) return lerp(a[1], b[1], (u - a[0]) / Math.max(1e-6, b[0] - a[0]));
      }
      const last = points[points.length - 1];
      return last ? last[1] : 0;
    };
  }
  function fade(up2 = 0.1, down = 0.3) {
    return (u) => Math.min(up2 <= 0 ? 1 : clamp01(u / up2), down <= 0 ? 1 : clamp01((1 - u) / down));
  }
  function bump(peak = 0.5) {
    const p = clamp01(peak);
    return (u) => {
      const x = clamp01(u);
      if (x < p) return p > 0 ? ease.out(x / p) : 0;
      if (p >= 1 || x <= 0 && p <= 0) return 0;
      return ease.out((1 - x) / (1 - p));
    };
  }
  function fall(from = 0, e = ease.linear) {
    const f = clamp01(from);
    return (u) => {
      const x = clamp01(u);
      return f >= 1 || x <= f ? 1 : 1 - e((x - f) / (1 - f));
    };
  }
  function pulse(n = 1) {
    return (u) => 0.5 - 0.5 * Math.cos(u * n * TAU);
  }
  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function hex(value) {
    const n = Number.parseInt(value.replace("#", ""), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  // core/style.ts
  var num = (v) => typeof v === "number" && Number.isFinite(v);
  var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  var hold = clamp;
  var BLENDS = ["normal", "add", "multiply", "screen"];
  var isBlend = (v) => typeof v === "string" && BLENDS.includes(v);
  var isPicture = (v) => typeof v === "object" && v !== null && "image" in v && v.image != null;
  var isMark = (v) => typeof v === "string" && MARK_SHAPES.includes(v);
  var pair = (v) => Array.isArray(v) && num(v[0]) && num(v[1]);
  var playDelay = (v) => num(v) ? hold(v, 0, 60) : 0;
  function repeatOf(list) {
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i]?.repeat;
      const count2 = typeof r === "number" ? r : r?.count;
      if (!num(count2)) continue;
      const { offset, delay } = typeof r === "object" && r ? r : {};
      return {
        count: hold(Math.floor(count2), 1, 32),
        offset: pair(offset) ? [offset[0], offset[1]] : [0, 0],
        delay: playDelay(delay)
      };
    }
    return void 0;
  }
  function variantNames(s) {
    const v = s?.variant;
    if (typeof v === "string") return v === "" ? [] : [v];
    return Array.isArray(v) ? v.filter((name) => typeof name === "string" && name !== "") : [];
  }
  function variantAt(list) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (variantNames(list[i]).length > 0) return i;
    }
    return -1;
  }
  var newPart = () => ({
    off: false,
    size: 1,
    opacity: 1,
    glow: 1,
    density: 1,
    hue: 0,
    saturation: 1,
    brightness: 1,
    delay: 0,
    speed: 1,
    dx: 0,
    dy: 0,
    rot: 0,
    sx: 1,
    sy: 1,
    sprite: null,
    blend: null,
    colors: []
  });
  function mergeStyles(list) {
    let depthLayout;
    let level;
    let scale = 1;
    let radiusPx = null;
    let radius = null;
    let intensity = 1;
    let speed = 1;
    let opacity = 1;
    let glow2 = 1;
    let density = 1;
    let particleSize = 1;
    let gravity = 1;
    let volume = 1;
    let pitch = 1;
    let shake = 1;
    let zoom = 1;
    let hitstop = 1;
    let light = 1;
    let flash = 1;
    let flashMax = 1;
    let saturation = 1;
    let brightness = 1;
    let hue = 0;
    let wind2 = 0;
    let spin = 0;
    let order = 0;
    let delay = 0;
    let mirror = false;
    let reduced = false;
    let reverse = false;
    let lift = null;
    let jitter = null;
    let edge = null;
    let outline = null;
    let pixel = null;
    let fps = null;
    let chunk = null;
    let solid = null;
    let backdrop = null;
    let theme = null;
    let font = null;
    let blend = null;
    let floor = null;
    let clip = null;
    let colors = null;
    let shapes = null;
    let pictures = null;
    let stretch = null;
    let sounds = null;
    let parts = null;
    let params;
    for (const s of list) {
      if (!s) continue;
      if (s.depthLayout === false) depthLayout = false;
      const hasRadiusPx = num(s.radiusPx) && s.radiusPx > 0;
      const hasRadius = num(s.radius) && s.radius > 0;
      if (hasRadiusPx || hasRadius) {
        scale = 1;
        radiusPx = hasRadiusPx ? s.radiusPx : null;
        radius = hasRadius ? s.radius : null;
      }
      if (num(s.scale) && s.scale > 0) scale *= s.scale;
      if (num(s.intensity)) intensity *= Math.max(0, s.intensity);
      if (num(s.level)) level = hold(s.level, 0, 1);
      if (num(s.speed)) speed *= Math.max(0, s.speed);
      if (num(s.opacity)) opacity *= Math.max(0, s.opacity);
      if (num(s.glow)) glow2 *= Math.max(0, s.glow);
      if (num(s.density)) density *= Math.max(0, s.density);
      if (num(s.particleSize)) particleSize *= Math.max(0, s.particleSize);
      if (num(s.gravity)) gravity *= s.gravity;
      if (num(s.volume)) volume *= Math.max(0, s.volume);
      if (num(s.pitch)) pitch *= Math.max(0, s.pitch);
      if (num(s.shake)) shake *= Math.max(0, s.shake);
      if (num(s.zoom)) zoom *= Math.max(0, s.zoom);
      if (num(s.hitstop)) hitstop *= Math.max(0, s.hitstop);
      if (num(s.light)) light *= Math.max(0, s.light);
      if (num(s.flash)) flash *= Math.max(0, s.flash);
      if (num(s.flashMax)) flashMax = hold(s.flashMax, 0, 1);
      if (num(s.saturation)) saturation *= Math.max(0, s.saturation);
      if (num(s.brightness)) brightness *= Math.max(0, s.brightness);
      if (num(s.hue)) hue += s.hue;
      if (num(s.wind)) wind2 = s.wind;
      if (num(s.spin)) spin = s.spin;
      if (num(s.order)) order = s.order;
      if (num(s.delay)) delay = playDelay(s.delay);
      if (typeof s.reverse === "boolean") reverse = s.reverse;
      if (typeof s.mirror === "boolean" || s.mirror === "x") mirror = s.mirror;
      if (typeof s.reduced === "boolean") reduced = s.reduced;
      if (num(s.lift)) lift = s.lift;
      if (num(s.jitter)) jitter = hold(s.jitter, 0, 1);
      if (num(s.edge)) edge = hold(s.edge, 0, 1);
      if (num(s.outline)) outline = hold(s.outline, 0, 0.5);
      if (num(s.pixel)) pixel = hold(s.pixel, 0, 16);
      if (num(s.fps)) fps = hold(s.fps, 0, 120);
      if (num(s.chunk)) chunk = hold(s.chunk, 0.25, 4);
      if (num(s.solid)) solid = hold(s.solid, 0, 1);
      if (s.backdrop === "dark" || s.backdrop === "light" || s.backdrop === "auto") backdrop = s.backdrop;
      if (isTheme(s.theme)) theme = s.theme;
      if (isBlend(s.blend)) blend = s.blend;
      if (s.floor === null) floor = null;
      else if (s.floor && typeof s.floor === "object" && num(s.floor.y)) {
        floor = { y: s.floor.y, bounce: hold(num(s.floor.bounce) ? s.floor.bounce : 0.45, 0, 1), friction: hold(num(s.floor.friction) ? s.floor.friction : 0.35, 0, 1) };
      }
      if (s.clip === null) clip = null;
      else if (isClip(s.clip)) clip = s.clip;
      if (s.font && typeof s.font === "object") {
        const f = { ...font ?? {} };
        if (typeof s.font.family === "string" && s.font.family !== "") f.family = s.font.family;
        if (num(s.font.weight)) f.weight = hold(s.font.weight, 100, 900);
        if (num(s.font.outline)) f.outline = hold(s.font.outline, 0, 1);
        font = f;
      }
      if (isColors(s.colors)) (colors ??= []).push(s.colors);
      if (s.shapes && typeof s.shapes === "object") {
        for (const kind of Object.keys(s.shapes)) {
          const to = s.shapes[kind];
          if (isPicture(to)) {
            (pictures ??= {})[kind] = to;
            if (shapes) delete shapes[kind];
          } else if (isMark(to)) {
            (shapes ??= {})[kind] = to;
            if (pictures) delete pictures[kind];
          }
        }
      }
      if (s.params && typeof s.params === "object") {
        for (const [k, v] of Object.entries(s.params)) {
          if (num(v)) (params ??= {})[k] = v;
        }
      }
      if (pair(s.stretch) && s.stretch[0] > 0 && s.stretch[1] > 0) {
        stretch = [hold((stretch?.[0] ?? 1) * s.stretch[0], 0.1, 10), hold((stretch?.[1] ?? 1) * s.stretch[1], 0.1, 10)];
      }
      if (s.sounds === false) {
        volume = 0;
      } else if (s.sounds && typeof s.sounds === "object") {
        for (const from of Object.keys(s.sounds)) {
          const to = s.sounds[from];
          if (!SOUND_NAMES.includes(from)) continue;
          const named = typeof to === "string" && SOUND_NAMES.includes(to);
          const asset = typeof to === "object" && to !== null && (typeof to.url === "string" || to.buffer != null);
          if (to === false || named || asset || typeof to === "function") (sounds ??= {})[from] = to;
        }
      }
      if (s.parts && typeof s.parts === "object") {
        parts ??= {};
        for (const name of Object.keys(s.parts)) {
          const from = s.parts[name];
          if (!from || typeof from !== "object") continue;
          const to = parts[name] ??= newPart();
          if (from.depthLayout === false) to.depthLayout = false;
          if (from.particles3d === false) to.particles3d = false;
          if (from.volumetric === false) to.volumetric = false;
          if (typeof from.off === "boolean") to.off = from.off;
          if (num(from.size)) to.size *= Math.max(0, from.size);
          if (num(from.opacity)) to.opacity *= Math.max(0, from.opacity);
          if (num(from.glow)) to.glow *= Math.max(0, from.glow);
          if (num(from.density)) to.density *= Math.max(0, from.density);
          if (num(from.hue)) to.hue += from.hue;
          if (num(from.saturation)) to.saturation *= Math.max(0, from.saturation);
          if (num(from.brightness)) to.brightness *= Math.max(0, from.brightness);
          if (num(from.delay)) to.delay += from.delay;
          if (num(from.speed)) to.speed *= Math.max(0, from.speed);
          if (pair(from.offset)) {
            to.dx += from.offset[0];
            to.dy += from.offset[1];
          }
          if (num(from.rotation)) to.rot += from.rotation;
          if (pair(from.stretch) && from.stretch[0] > 0 && from.stretch[1] > 0) {
            to.sx *= from.stretch[0];
            to.sy *= from.stretch[1];
          }
          if (isMark(from.sprite) || isPicture(from.sprite)) to.sprite = from.sprite;
          if (isBlend(from.blend)) to.blend = from.blend;
          if (isColors(from.colors)) to.colors.push(from.colors);
        }
      }
    }
    if (parts) {
      for (const name of Object.keys(parts)) {
        const p = parts[name];
        if (!p) continue;
        p.size = hold(p.size, 0, 8);
        p.opacity = hold(p.opacity, 0, 1);
        p.glow = hold(p.glow, 0, 4);
        p.density = hold(p.density, 0, 2);
        p.saturation = hold(p.saturation, 0, 4);
        p.brightness = hold(p.brightness, 0, 4);
        p.delay = hold(p.delay, -10, 10);
        p.speed = hold(p.speed, 0.1, 10);
        p.sx = hold(p.sx, 0.1, 10);
        p.sy = hold(p.sy, 0.1, 10);
      }
    }
    if (level !== void 0) intensity *= 0.25 + 0.75 * level;
    const repeat = repeatOf(list);
    return {
      ...reverse && { reverse },
      ...repeat && { repeat },
      // A scale of 0 or less would turn the effect inside out or to nothing: it counts as not given, as before.
      scale: scale > 0 ? scale : 1,
      radiusPx,
      radius,
      intensity: hold(intensity, 0.25, 3),
      speed: hold(speed, 0.1, 10),
      opacity: hold(opacity, 0, 1),
      glow: hold(glow2, 0, 4),
      density: hold(density, 0, 2),
      particleSize: hold(particleSize, 0.1, 8),
      gravity: hold(gravity, -4, 4),
      wind: hold(wind2, -200, 200),
      spin: hold(spin, -60, 60),
      volume: hold(volume, 0, 4),
      pitch: hold(pitch, 0.25, 4),
      shake: hold(shake, 0, 4),
      zoom: hold(zoom, 0, 4),
      hitstop: hold(hitstop, 0, 4),
      light: hold(light, 0, 4),
      flash: hold(flash, 0, 1),
      flashMax: hold(flashMax, 0, 1),
      hue,
      saturation: hold(saturation, 0, 4),
      brightness: hold(brightness, 0, 4),
      order,
      mirror,
      reduced,
      stretch: stretch && (stretch[0] !== 1 || stretch[1] !== 1) ? stretch : null,
      delay,
      sounds,
      colors: colors ?? [],
      shapes,
      pictures,
      lift,
      jitter,
      backdrop,
      theme,
      edge,
      outline,
      pixel,
      fps,
      chunk,
      solid,
      font,
      blend,
      floor,
      clip,
      parts,
      params,
      ...depthLayout === false ? { depthLayout } : {}
    };
  }
  function isColors(c) {
    return typeof c === "string" || typeof c === "number" || Array.isArray(c) || typeof c === "object" && c !== null;
  }
  function isClip(c) {
    if (typeof c !== "object" || c === null) return false;
    const k = c;
    const box = Array.isArray(k.box) && k.box.length >= 4 && k.box.every(num) && (k.box[2] ?? 0) > 0 && (k.box[3] ?? 0) > 0;
    const circle = Array.isArray(k.circle) && k.circle.length >= 3 && k.circle.every(num) && (k.circle[2] ?? 0) > 0;
    return box || circle;
  }
  function isTheme(t) {
    if (typeof t !== "object" || t === null) return false;
    const th = t;
    return typeof th.roles === "object" && th.roles !== null && typeof th.sprites === "object" && th.sprites !== null && num(th.edge) && num(th.outline) && num(th.glow) && num(th.fps) && num(th.pixel) && num(th.chunk) && typeof th.sound === "object" && th.sound !== null && typeof th.font === "object" && th.font !== null;
  }
  function parseColor(value) {
    if (typeof value === "number") {
      if (!Number.isInteger(value) || value < 0 || value > 16777215) return null;
      return [(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255];
    }
    if (typeof value !== "string") return null;
    const text = value.trim();
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
    if (m && m[1]) {
      const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
      const n = Number.parseInt(h, 16);
      return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
    }
    const f = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i.exec(text);
    if (f) {
      const r = Number(f[1]);
      const g = Number(f[2]);
      const b = Number(f[3]);
      if (r <= 255 && g <= 255 && b <= 255) return [r / 255, g / 255, b / 255];
    }
    return null;
  }
  function toHsl(c) {
    const max = Math.max(c[0], c[1], c[2]);
    const min = Math.min(c[0], c[1], c[2]);
    const l = (max + min) / 2;
    const d = max - min;
    if (d < 1e-6) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : max === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
    return [h / 6, Math.min(1, s), l];
  }
  function fromHsl(h, s, l) {
    const k = (n) => (n + (h % 1 + 1) * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return [f(0), f(8), f(4)];
  }
  var toward = (c, target, t) => [c[0] + (target - c[0]) * t, c[1] + (target - c[1]) * t, c[2] + (target - c[2]) * t];
  function companion(main, turn, lighten) {
    const [h, s, l] = toHsl(main);
    return fromHsl(h + turn, s, hold(l + lighten, 0.08, 0.94));
  }
  var MAIN_ROLES = ["primary", "good", "bad", "gold"];
  var LIST_SLOTS = ["primary", "secondary", "accent", "core"];
  function slotsOf(painted2) {
    if (!painted2) return void 0;
    const slots = MAIN_ROLES.some((r) => painted2.has(r)) ? ["primary"] : [];
    for (const r of ["secondary", "accent", "core"]) if (painted2.has(r)) slots.push(r);
    return slots.length > 0 ? slots : void 0;
  }
  function rampOf(colors) {
    if (!Array.isArray(colors) || colors.length === 0) return null;
    const out = [];
    for (const stop of colors) {
      if (typeof stop !== "object" || stop === null || !("color" in stop)) return null;
      const s = stop;
      const rgb = parseColor(s.color);
      if (rgb && num(s.at)) out.push({ at: hold(s.at, 0, 1), rgb });
    }
    return out.length > 0 ? out.sort((a, b) => a.at - b.at) : null;
  }
  function rampAt(ramp2, u, out) {
    const first = ramp2[0];
    const last = ramp2[ramp2.length - 1];
    if (!first || !last) return;
    if (u <= first.at) {
      out[0] = first.rgb[0];
      out[1] = first.rgb[1];
      out[2] = first.rgb[2];
      return;
    }
    if (u >= last.at) {
      out[0] = last.rgb[0];
      out[1] = last.rgb[1];
      out[2] = last.rgb[2];
      return;
    }
    let i = 1;
    while (i < ramp2.length - 1 && (ramp2[i]?.at ?? 1) < u) i += 1;
    const a = ramp2[i - 1] ?? first;
    const b = ramp2[i] ?? last;
    const t = b.at > a.at ? (u - a.at) / (b.at - a.at) : 0;
    out[0] = a.rgb[0] + (b.rgb[0] - a.rgb[0]) * t;
    out[1] = a.rgb[1] + (b.rgb[1] - a.rgb[1]) * t;
    out[2] = a.rgb[2] + (b.rgb[2] - a.rgb[2]) * t;
  }
  var rampRgb = (ramp2, u) => {
    const out = [0, 0, 0];
    rampAt(ramp2, u, out);
    return out;
  };
  var toLinear = (c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  var toScreen = (c) => c <= 31308e-7 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  function lchOf(c) {
    const r = toLinear(c[0]);
    const g = toLinear(c[1]);
    const b = toLinear(c[2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const h = Math.atan2(B, A) * 180 / Math.PI;
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), h < 0 ? h + 360 : h];
  }
  function linearOf(L, C, h) {
    const A = C * Math.cos(h * Math.PI / 180);
    const B = C * Math.sin(h * Math.PI / 180);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    ];
  }
  var shown = (c) => c.every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  function maxChroma(L, h) {
    let lo = 0;
    let hi = 0.4;
    for (let i = 0; i < 14; i += 1) {
      const mid = (lo + hi) / 2;
      if (shown(linearOf(L, mid, h))) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  function rgbOf(c) {
    const L = hold(c[0], 0, 1);
    let C = Math.max(0, c[1]);
    if (!shown(linearOf(L, C, c[2]))) C = maxChroma(L, c[2]);
    const lin = linearOf(L, C, c[2]);
    return [toScreen(hold(lin[0], 0, 1)), toScreen(hold(lin[1], 0, 1)), toScreen(hold(lin[2], 0, 1))];
  }
  var NIGHT = [17 / 255, 19 / 255, 27 / 255];
  var PAPER = [233 / 255, 236 / 255, 239 / 255];
  var luminance = (c) => 0.2126 * toLinear(c[0]) + 0.7152 * toLinear(c[1]) + 0.0722 * toLinear(c[2]);
  var contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  var gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(Math.round(v * 255) - Math.round((b[i] ?? 0) * 255))));
  function standOut(c, over, need2) {
    const bg = over === "dark" ? NIGHT : PAPER;
    let L = c[0];
    for (let i = 0; i < 100; i += 1) {
      const rgb = rgbOf([L, c[1], c[2]]);
      if (contrast(rgb, bg) >= need2 && gap(rgb, bg) >= 32) break;
      L = hold(L + (over === "dark" ? 0.01 : -0.01), 0, 1);
    }
    return [L, c[1], c[2]];
  }
  var ON_LIGHT = {
    core: [0.48, 4],
    primary: [0.66, 2.3],
    secondary: [0.56, 2.8],
    accent: [0.64, 2.3],
    light: [0.62, 2.2],
    good: [0.62, 2.4],
    bad: [0.6, 2.6],
    gold: [0.72, 1.9]
  };
  var READS = 1.9;
  var drawnOf = (look) => look.outline >= 0.08 ? "inked" : look.edge <= 0.2 ? "flat" : "soft";
  function apart(c) {
    const a = lchOf(c);
    const b = lchOf(PAPER);
    const x = (k, f) => k[1] * f(k[2] * Math.PI / 180);
    return Math.hypot(a[0] - b[0], x(a, Math.cos) - x(b, Math.cos), x(a, Math.sin) - x(b, Math.sin));
  }
  var readsOnLight = (c, drawn = "soft") => contrast(c, PAPER) >= READS && gap(c, PAPER) >= 32 || drawn !== "soft" && apart(c) >= (drawn === "inked" ? 0.07 : 0.16);
  var wrap360 = (h) => (h % 360 + 360) % 360;
  var olive = (h) => {
    const d = wrap360(h);
    return d > 62 && d < 135;
  };
  var browns = (h) => {
    const d = wrap360(h);
    return d > 38 && d < 135;
  };
  var GREY = 0.012;
  function deepen(c, most, need2) {
    if (c[1] < GREY) return standOut([Math.min(c[0], most), c[1], c[2]], "light", need2);
    const yellow = olive(c[2]);
    const h = !yellow ? c[2] : c[2] < 105 ? c[2] - 0.6 * (c[2] - 70) : c[2] + 0.7 * (148 - c[2]);
    const L = Math.min(c[0], yellow && h < 105 ? Math.max(most, 0.72) : most);
    return standOut([L, Math.max(c[1], 0.85 * Math.min(1, c[1] / 0.03) * maxChroma(L, h)), h], "light", yellow && h < 105 ? Math.min(need2, 1.9) : need2);
  }
  function lightOf(role, c, main, drawn = "soft") {
    const hued = main && main[1] >= GREY ? main : null;
    const deepHue = !hued ? null : !browns(hued[2]) ? hued : [hued[0], Math.max(hued[1], 0.12), wrap360(hued[2]) < 105 ? 36 : 150];
    const pale = (role === "core" || role === "light") && c[1] < 0.07 && deepHue && deepHue[1] > c[1];
    const [most, need2] = role === "core" && drawn !== "soft" ? [0.72, READS] : ON_LIGHT[role] ?? [0.6, 2.4];
    return deepen(pale ? [c[0], deepHue[1], deepHue[2]] : c, role === "core" && main ? Math.min(most, main[0] - 0.08) : most, need2);
  }
  var onPaper = (role, c, main, drawn) => readsOnLight(c, drawn) ? c : rgbOf(lightOf(role, lchOf(c), lchOf(main), drawn));
  function rampOnLight(ramp2, drawn = "soft") {
    const main = rampRgb(ramp2, 0.5);
    return ramp2.map((s, i) => ({ at: s.at, rgb: onPaper(i === 0 ? "core" : "primary", s.rgb, main, drawn) }));
  }
  function recolour(rgb, colors, onLight = false, slots = LIST_SLOTS, drawn = "soft") {
    const out = { ...rgb };
    const given = rampOf(colors);
    const ramp2 = given && onLight ? rampOnLight(given, drawn) : given;
    if (ramp2) {
      const main = rampRgb(ramp2, 0.5);
      for (const role of MAIN_ROLES) out[role] = main;
      out.core = rampRgb(ramp2, 0);
      out.accent = rampRgb(ramp2, 0.25);
      out.secondary = rampRgb(ramp2, 1);
      return out;
    }
    if (typeof colors === "string" || typeof colors === "number" || Array.isArray(colors)) {
      const list = Array.isArray(colors) ? colors : [colors];
      const main = parseColor(list[0]);
      if (!main) return out;
      for (const role of MAIN_ROLES) out[role] = main;
      out.secondary = companion(main, -30 / 360, -0.08);
      out.accent = companion(main, 30 / 360, 0.1);
      out.core = toward(main, 1, 0.78);
      const listed = /* @__PURE__ */ new Set();
      slots.forEach((role, i) => {
        const c = MAIN_ROLES.includes(role) ? null : parseColor(list[i]);
        if (c) {
          out[role] = c;
          listed.add(role);
        }
      });
      if (onLight) {
        const deep = onPaper("primary", main, main, drawn);
        for (const role of MAIN_ROLES) out[role] = deep;
        const grey = lchOf(main)[1] < GREY;
        for (const role of ["secondary", "accent", "core"]) {
          const c = grey && !listed.has(role) ? rgbOf([lchOf(out[role])[0], 0, 0]) : out[role];
          out[role] = onPaper(role, c, main, drawn);
        }
      }
      return out;
    }
    const named = colors;
    for (const role of Object.keys(named)) {
      if (!Object.hasOwn(rgb, role)) continue;
      const c = parseColor(named[role]);
      if (c) out[role] = c;
    }
    return out;
  }
  function tone(c, hue, saturation, brightness) {
    const [h, s, l] = toHsl(c);
    return fromHsl(h + hue / 360, hold(s * saturation, 0, 1), hold(l * brightness, 0, 1));
  }
  function toned(rgb, hue, saturation, brightness) {
    const out = { ...rgb };
    for (const role of Object.keys(rgb)) if (role !== "ink") out[role] = tone(rgb[role], hue, saturation, brightness);
    return out;
  }
  var paletteStyles = /* @__PURE__ */ new WeakMap();
  var paletteStyle = (look) => paletteStyles.get(look.rgb);
  function painted(base, list, hue, saturation, brightness, slots, paper = base.backdrop === "light") {
    let rgb = base.rgb;
    let ramp2 = base.ramp;
    const drawn = drawnOf(base);
    const inherited2 = paletteStyle(base);
    let exact = inherited2?.exact;
    let gain = inherited2?.brightness ?? 1;
    for (const c of list) {
      const before = rgb;
      rgb = recolour(rgb, c, paper, slots, drawn);
      if (typeof c === "object" && !Array.isArray(c)) {
        const keys2 = Object.keys(c);
        exact = /* @__PURE__ */ new Set([...exact ?? [], ...keys2.filter((key) => rgb[key] !== before[key])]);
      } else if (rgb.primary !== before.primary) {
        gain = 1;
        if (exact) exact = new Set([...exact].filter((key) => rgb[key] === before[key]));
      }
      const r = rampOf(c);
      if (r) ramp2 = paper ? rampOnLight(r, drawn) : r;
      else if ((typeof c !== "object" || Array.isArray(c)) && rgb.primary !== before.primary) ramp2 = void 0;
    }
    if (hue !== 0 || saturation !== 1 || brightness !== 1) {
      rgb = toned(rgb, hue, saturation, brightness);
      if (ramp2) ramp2 = ramp2.map((s) => ({ at: s.at, rgb: tone(s.rgb, hue, saturation, brightness) }));
    }
    if (rgb !== base.rgb && (exact?.size || gain * brightness !== 1)) {
      paletteStyles.set(rgb, { exact: exact ?? /* @__PURE__ */ new Set(), brightness: gain * brightness });
    }
    return { rgb, ramp: ramp2 };
  }
  function styledTheme(game, st) {
    const t = st.theme ?? game;
    if (st.edge === null && st.outline === null && st.pixel === null && st.fps === null && st.chunk === null && st.solid === null && !st.font) return t;
    return {
      ...t,
      edge: st.edge ?? t.edge,
      outline: st.outline ?? t.outline,
      pixel: st.pixel ?? t.pixel,
      fps: st.fps ?? t.fps,
      chunk: st.chunk ?? t.chunk,
      solid: st.solid ?? t.solid,
      font: st.font ? { ...t.font, ...st.font } : t.font
    };
  }
  var wholeRecolour = (list) => list !== void 0 && list.some((c) => typeof c !== "object" || Array.isArray(c));
  var glowGain = (baseGlow, mul, dark) => baseGlow > 0 ? Math.min(1, baseGlow * mul) : dark && mul > 1 ? Math.min(0.45, (mul - 1) * 1.5) : 0;
  function styledLook(base, st, floor = null, slots, paper = base.backdrop === "light") {
    const tones = st.hue !== 0 || st.saturation !== 1 || st.brightness !== 1;
    if (st.colors.length === 0 && !tones && st.glow === 1 && !st.shapes && !st.pictures && st.lift === null && st.jitter === null && st.gravity === 1 && st.wind === 0 && !st.blend && !floor) return base;
    const { rgb, ramp: ramp2 } = painted(base, st.colors, st.hue, st.saturation, st.brightness, slots, paper);
    const look = {
      // Glow is the share of a mark drawn as added light, so it tops out at 1.
      ...base,
      rgb,
      glow: glowGain(base.glow, st.glow, base.backdrop === "dark"),
      sprites: st.shapes ? { ...base.sprites, ...st.shapes } : base.sprites,
      lift: st.lift ?? base.lift,
      jitter: st.jitter ?? base.jitter,
      gravity: base.gravity * st.gravity,
      wind: base.wind + st.wind
    };
    if (ramp2) look.ramp = ramp2;
    else delete look.ramp;
    if (wholeRecolour(st.colors)) look.recoloured = true;
    if (st.blend) look.blend = st.blend;
    if (st.pictures) look.pictures = { ...base.pictures ?? {}, ...st.pictures };
    if (floor) look.floor = floor;
    return look;
  }
  function partLook(look, part, slots, paper = look.backdrop === "light") {
    if (!part) return look;
    const tones = part.hue !== 0 || part.saturation !== 1 || part.brightness !== 1;
    if (part.colors.length === 0 && !tones && part.glow === 1 && !part.blend && !part.sprite) return look;
    const { rgb, ramp: ramp2 } = painted(look, part.colors, part.hue, part.saturation, part.brightness, slots, paper);
    const out = { ...look, rgb, glow: glowGain(look.glow, part.glow, look.backdrop === "dark") };
    if (ramp2) out.ramp = ramp2;
    else delete out.ramp;
    if (wholeRecolour(part.colors)) out.recoloured = true;
    if (part.blend) out.blend = part.blend;
    if (part.sprite) out.mark = part.sprite;
    return out;
  }

  // core/materials.ts
  var heat = ["core", "accent", "primary", "secondary", "dark"];
  var depth = ["core", "primary", "accent", "secondary", "dark"];
  var thinning = ["dark", "secondary", "primary", "accent", "core"];
  var MATERIALS = {
    fire: {
      axis: "heat",
      order: heat,
      bright: "start",
      onLight: "invert",
      why: "A pale centre burns through a luminous body and cools to char."
    },
    smoke: {
      axis: "thinning",
      order: thinning,
      bright: "end",
      onLight: "keep",
      why: "A dense soot pocket scatters more light as it disperses."
    },
    embers: {
      axis: "heat",
      order: heat,
      bright: "start",
      onLight: "invert",
      why: "A flying spark loses its white heat before its last afterglow."
    },
    lightning: {
      axis: "charge",
      order: ["core", "accent", "primary", "secondary", "ink"],
      bright: "start",
      onLight: "invert",
      why: "The ionised channel outshines its corona and fading branches."
    },
    ice: {
      axis: "thickness",
      order: heat,
      bright: "start",
      onLight: "keep",
      why: "A frost glint gives way to a translucent face and a shaded fracture."
    },
    water: {
      axis: "depth",
      order: depth,
      bright: "start",
      onLight: "keep",
      why: "A surface reflection fades through the shallows to a deep trough."
    },
    steam: {
      axis: "thinning",
      order: ["secondary", "primary", "accent", "core", "light"],
      bright: "end",
      onLight: "keep",
      why: "Dense vapour lifts into fine, light-scattering mist."
    },
    earth: {
      axis: "density",
      order: depth,
      bright: "start",
      onLight: "keep",
      why: "Lit dust settles into progressively denser grit and soil."
    },
    poison: {
      axis: "concentration",
      order: heat,
      bright: "start",
      onLight: "keep",
      why: "Bright acid foam breaks over a deeper pool of residue."
    },
    holy: {
      axis: "radiance",
      order: heat,
      bright: "start",
      onLight: "invert",
      why: "The source outshines its halo and the halo outshines the spill."
    },
    shadow: {
      axis: "transmission",
      order: ["ink", "secondary", "primary", "accent", "core"],
      bright: "end",
      onLight: "keep",
      why: "The umbra blocks the most light and softens towards its fringe."
    },
    blood: {
      axis: "drying",
      order: depth,
      bright: "start",
      onLight: "keep",
      why: "A wet glint gives way to a darkening stain."
    }
  };
  function materialPaint(material, start = "tail") {
    const roles = [...MATERIALS[material].order];
    if (material === "embers") roles.splice(3, 0, "secondary");
    if (start === "head") roles.reverse();
    return Object.defineProperties(roles, { material: { value: material }, start: { value: start } });
  }
  function invertMaterial(look, material) {
    return look.backdrop === "light" && MATERIALS[material].onLight === "invert" && drawnOf(look) !== "inked";
  }
  function materialLook(look, material, highlight = false) {
    if (look.ramp) return look;
    const law = MATERIALS[material];
    const inverse = invertMaterial(look, material);
    const rgb = { ...look.rgb };
    const style = paletteStyle(look);
    const gain = style?.brightness ?? 1;
    const soot = material === "smoke" || material === "steam";
    const thermal = material === "fire" || material === "embers";
    const main = lchOf(rgb.primary);
    const levels = inverse ? [0.4, 0.5, 0.6, 0.7, 0.8] : [0.93, 0.82, 0.7, 0.54, 0.32];
    for (const [i, role] of law.order.entries()) {
      if (style?.exact.has(role)) continue;
      const rank2 = law.bright === "start" ? i : 4 - i;
      const end = role === "dark" || role === "ink" || role === "light";
      const source = look.recoloured && end ? look.rgb[role === "light" ? "core" : "secondary"] : look.rgb[role];
      const [L, C, h] = lchOf(source);
      const target = levels[rank2];
      const base = clamp(L, target - 0.045, target + 0.045);
      const lightness = gain <= 1 ? base * gain : 1 - (1 - base) / gain;
      let chroma = C;
      if (!look.recoloured) {
        if (soot) chroma = Math.min(C, 0.035);
        if (thermal && (role === "core" || role === "accent") && Math.cos((h - main[2]) * Math.PI / 180) < 0) {
          chroma = Math.min(C, 0.025);
        }
      }
      rgb[role] = rgbOf([lightness, chroma, h]);
    }
    if (highlight && look.recoloured && !style?.exact.has("core")) {
      const [L, C, h] = lchOf(mixRgb(rgb.core, rgb.accent, 0.4));
      const halfway = (lchOf(rgb.core)[0] + lchOf(rgb.primary)[0]) / 2;
      rgb.core = rgbOf([inverse ? Math.min(L, halfway) : Math.max(L, halfway), C, h]);
    }
    return { ...look, rgb };
  }

  // core/rng.ts
  var BITS = new DataView(new ArrayBuffer(8));
  function bits32(x) {
    if ((x | 0) === x || x >>> 0 === x) return x | 0;
    if (!Number.isFinite(x)) return 0;
    BITS.setFloat64(0, x);
    let h = BITS.getUint32(0) ^ 1779033703;
    h = Math.imul(h ^ h >>> 16, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    h = h ^ h >>> 16 ^ BITS.getUint32(4) | 0;
    h = Math.imul(h ^ h >>> 16, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    return h ^ h >>> 16;
  }
  function hash(a, b = 0, c = 0, d = 0) {
    let h = 2654435769 ^ Math.imul(bits32(a), 2246822507);
    h = Math.imul(h ^ h >>> 15, 739982445) ^ Math.imul(bits32(b), 3266489909);
    h = Math.imul(h ^ h >>> 13, 695872825) ^ Math.imul(bits32(c), 668265263);
    h = Math.imul(h ^ h >>> 16, 2246822507) ^ Math.imul(bits32(d), 374761393);
    h = Math.imul(h ^ h >>> 15, 3266489909);
    return (h ^ h >>> 16) >>> 0;
  }
  function hash01(a, b = 0, c = 0, d = 0) {
    return hash(a, b, c, d) / 4294967296;
  }
  var Rng = class {
    s = 1;
    constructor(seed = 1) {
      this.reset(seed);
    }
    reset(seed) {
      this.s = bits32(seed) || 1831565813;
      return this;
    }
    /** Float in [0, 1). */
    next() {
      let t = this.s = this.s + 1831565813 | 0;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
    range(min, max) {
      return min + (max - min) * this.next();
    }
    int(n) {
      return Math.floor(this.next() * n);
    }
    angle() {
      return this.next() * 6.283185307179586;
    }
    sign() {
      return this.next() < 0.5 ? -1 : 1;
    }
  };
  function noise1(x, seed) {
    const i = Math.floor(x);
    const f = x - i;
    const a = hash01(i, seed) * 2 - 1;
    const b = hash01(i + 1, seed) * 2 - 1;
    const s = f * f * (3 - 2 * f);
    return a + (b - a) * s;
  }

  // core/target.ts
  var FIXED_TARGET = null;
  var SLIM_2D = false;
  var SLIM_RUNTIME = false;

  // core/flipbook-glsl.ts
  var MAX_SHEET_LIGHTS = 14;
  var SHEET_FS = `
uniform vec4 uSheet[${5 + 2 * MAX_SHEET_LIGHTS}];
uniform sampler2D uSixWay;
${FIXED_TARGET === "gl2" ? `flat in vec4 vSheetU; flat in vec3 vSheetV;
in vec3 vSheetPos;
flat in vec3 vSheetCenter;` : `#ifdef VOLUME_SHEET
vec4 vSheetU; vec3 vSheetV, vSheetPos, vSheetCenter;
float volumeShadow(vec3 delta);
vec3 foldColor;
float foldAngle, foldSky;
// Limit total in-scatter, not each channel, preserving hue and sky contrast.
vec3 volumeScatter(vec3 scatter, float sky) {
  float peak = max(scatter.r,max(scatter.g,scatter.b));
  return scatter*((.27+.5*sky)*mix(.55,1.,foldAngle)/(1.+1.4*peak));
}
#else
flat in vec4 vSheetU; flat in vec3 vSheetV;
in vec3 vSheetPos;
flat in vec3 vSheetCenter;
#endif`}
// Half-texel clamps are per cell, and the two panels share normalized region coordinates.
vec2 cellUV(vec2 uv, float cell, vec2 border) {
  vec2 grid = uSheet[0].xy;
  vec2 tile = vec2(mod(cell, grid.x), floor(cell / grid.x));
  vec2 span = uTexUv.zw / grid;
  vec2 p = vec2(uv.x, -uv.y) * 0.5 + 0.5;
  return uTexUv.xy + tile * span + clamp(p * span, border, span - border);
}
vec4 sheetSample(vec2 uv, float cell) {
  return textureLod(uTex, cellUV(uv, cell, 0.5 / vec2(textureSize(uTex, 0))), 0.0);
}
vec2 sixUV(vec2 uv, float cell) {
  return cellUV(uv, cell, vec2(0.5, 1.0) / vec2(textureSize(uSixWay, 0))) * vec2(1.0, 0.5);
}
vec4 sheetPixel(vec2 uv, float cursor) {
  float n = abs(uSheet[0].z);
  float cell = clamp(floor(cursor), 0.0, n - 1.0);
  float nextCell = cell + 1.0 < n ? cell + 1.0 : (uSheet[0].z > 0.0 ? 0.0 : cell);
  // Both hosts premultiply on upload. The bake's A is a copy of density: interpolating
  // premultiplied samples weights heat and transmittance by the contributing coverage.
  vec4 t = mix(sheetSample(uv, cell), sheetSample(uv, nextCell), fract(cursor));
  ${FIXED_TARGET === "gl2" ? `if (uSheet[0].w < 0.5 || t.a <= 0.0) return t;
  float heat = t.g / t.a;
  float sky = t.b / t.a;` : `#ifdef VOLUME_SHEET
  float heat = t.g / max(.001,t.a);
  float sky = mix(t.b / max(.001,t.a), foldSky, foldAngle);
  #else
  if (uSheet[0].w < 0.5 || t.a <= 0.0) return t;
  float heat = t.g / t.a;
  float sky = t.b / t.a;
  #endif`}
  vec3 cool = uSheet[1].rgb;
  vec3 soot = mix(vec3(dot(cool, vec3(0.30, 0.59, 0.11))), cool, 0.40);
  vec3 light = vec3(0.12 + sky * 0.72);
  vec3 scatter = vec3(0.0);
  if (uSheet[0].w > 1.5) {
    vec2 p = sixUV(uv, cell), q = sixUV(uv, nextCell), bottom = vec2(0.0, 0.5);
    vec4 plus = mix(textureLod(uSixWay, p, 0.0), textureLod(uSixWay, q, 0.0), fract(cursor));
    vec4 minus = mix(textureLod(uSixWay, p+bottom, 0.0), textureLod(uSixWay, q+bottom, 0.0), fract(cursor));
    // A low-res voxel can miss the fine turbulent silhouette. Treat it as thin mist.
    vec3 hi = plus.a > 0.0 ? plus.rgb / plus.a : vec3(1.0);
    vec3 lo = minus.a > 0.0 ? minus.rgb / minus.a : vec3(1.0);
    vec3 x = normalize(vSheetU.xyz), y = normalize(vSheetV);
    vec3 z = normalize(cross(x, y)) * vSheetU.w;
    for (int i = 5; i < 5 + 2 * int(uSheet[1].w); i += 2) {
      vec4 lamp = uSheet[i];
      if (lamp.w <= 0.0) break;
      vec3 delta = lamp.xyz - vSheetPos;
      float falloff = max(0.0, 1.0 - length(delta) / lamp.w);
      vec3 dir = lamp.xyz - vSheetCenter;
      vec3 d = vec3(dot(dir, x), dot(dir, y), dot(dir, z));
      float norm = dot(d, d);
      float response = norm > 1e-12 ? dot(d*d / norm, mix(lo, hi, step(vec3(0.0), d))) : (hi.z + lo.z) * 0.5;
      vec4 power = uSheet[i+1];${FIXED_TARGET === "gl2" ? "" : `
      #ifdef VOLUME_SHEET
      response = mix(response, .85, foldAngle)*volumeShadow(delta);
      #endif`}
      scatter += power.rgb * power.w * falloff * falloff * response;
    }${FIXED_TARGET === "gl2" ? "" : `
    #ifdef VOLUME_SHEET
    scatter = volumeScatter(scatter, sky);
    #endif`}
    light += scatter;
  } else {
    // Radial lobe on a camera-facing puff. Position and reach are in the same host space,
    // even when the particle is rotated, lying on a floor or drawn by a perspective camera.
    vec3 radial = vSheetPos - vSheetCenter;
    for (int i = 5; i < 5 + 2 * int(uSheet[1].w); i += 2) {
      vec4 lamp = uSheet[i];
      if (lamp.w <= 0.0) break;
      vec3 delta = lamp.xyz - vSheetPos;
      float falloff = max(0.0, 1.0 - length(delta) / lamp.w);
      vec3 toLamp = lamp.xyz - vSheetCenter;
      float facing = dot(radial, toLamp) / max(1e-12, length(radial) * length(toLamp));
      vec4 power = uSheet[i+1];
      ${FIXED_TARGET === "gl2" ? `light += power.rgb * power.w * falloff * falloff * (0.65 + 0.55 * facing) * (0.45 + sky);` : `#ifdef VOLUME_SHEET
      scatter += power.rgb * power.w * falloff * falloff * (0.65 + 0.55 * facing) * volumeShadow(delta);
      #else
      light += power.rgb * power.w * falloff * falloff * (0.65 + 0.55 * facing) * (0.45 + sky);
      #endif`}
    }${FIXED_TARGET === "gl2" ? "" : `
    #ifdef VOLUME_SHEET
    light += volumeScatter(scatter, sky);
    #endif`}
  }
  vec3 flame = mix(uSheet[2].rgb, uSheet[3].rgb, smoothstep(0.38, 0.76, heat));
  flame = mix(flame, uSheet[4].rgb, smoothstep(0.73, 1.0, heat));
  vec3 matter = mix(soot * light, flame * (0.83 + sky * 0.32), smoothstep(0.23, 0.55, heat));
  // Self-emission survives. Hot gas still scatters some of the coloured incident light.
  if (uSheet[0].w > 1.5) matter += scatter * 0.20 * smoothstep(0.23, 0.55, heat);${FIXED_TARGET === "gl2" ? "" : `
  #ifdef VOLUME_SHEET
  foldColor = matter;
  #endif`}
  return vec4(matter * t.a, t.a);
}`;

  // core/ground.ts
  function elevation(n, x, y, z) {
    return n[0] * x + n[1] * y + n[2] * z;
  }
  function localFloor(plane, p, x, y, z) {
    const n = plane.normal;
    return ((plane.distance ?? elevation(n, x, y, z)) - elevation(n, p.ox, p.oy, p.oz)) / Math.max(1e-8, p.s);
  }
  var impacts = {
    sparks: { bounce: 0.53, friction: 0.29, limit: -2 },
    embers: { bounce: 0.24, friction: 0.56, limit: -1 },
    debris: { bounce: 0.44, friction: 0.42, limit: 3 },
    drops: { bounce: 0, friction: 1, limit: 0 }
  };
  function impactFor(s, field) {
    const path = field?.path ?? s.flight?.path;
    if (path === "vortex") return;
    if (path === "fountain" || s.sprite === "drop" || s.material === "water") return impacts.drops;
    if (path === "debris" || s.sprite === "shard" || s.material === "earth" || s.name === "debris") return impacts.debris;
    if (path === "sparks" || s.sprite === "spark" || s.sprite === "streak") return impacts.sparks;
    if (s.sheet === "ember" || s.material === "embers" || s.name === "embers") return impacts.embers;
  }

  // core/field.ts
  var FIELD_FLOATS = 4 * (23 + 17 * 2);
  var FIELD_ALPHA = 12 * 4;
  var FIELD_ADD = FIELD_ALPHA + 1;
  var FIELD_PEAK = 80;
  function spatialField(s) {
    return !!s.from3d || !!s.path || s.tilt !== void 0 || s.gravityZ !== void 0 || s.dragZ !== void 0 || s.flow?.z !== void 0;
  }
  function fieldPacket(s, k) {
    const v = new Float32Array(FIELD_FLOATS);
    const f = s.from ?? { shape: "point" };
    const o = f.shape === "line" ? f.from : f.at ?? [0, 0];
    const w = f.shape === "box" ? f.w : f.shape === "line" ? f.to[0] - o[0] : "r" in f ? f.r : 0;
    const h = f.shape === "box" ? f.h : f.shape === "line" ? f.to[1] - o[1] : 0;
    const rot = typeof k.rotMode === "string" ? 0 : k.rotMode;
    const aspect = k.picAspect || s.aspect;
    const radialLift = k.top && (k.vertical || s.dir === void 0) ? k.look.lift : 0;
    v.set([
      0,
      0,
      Number.isFinite(k.period) ? k.period : 0,
      k.emit,
      // 0 clock
      0,
      0,
      0,
      0,
      // 1 seed halves, seamless turns, upright override
      ...o,
      w,
      h,
      // 2 origin and extent
      ["point", "disc", "ring", "arc", "box", "line"].indexOf(f.shape),
      f.shape === "arc" ? f.a0 : 0,
      f.shape === "arc" ? f.a1 : TAU,
      radialLift,
      pick(s.life, 0),
      pick(s.life, 1),
      pick(s.speed, 0),
      pick(s.speed, 1),
      // 4
      k.vertical ? 0 : s.dir ?? 0,
      k.vertical ? TAU : s.spread ?? (s.dir === void 0 ? 0 : 0.5),
      s.dir === void 0 ? 1 : 0,
      k.drag,
      k.ax,
      k.ay,
      s.depth ?? 0,
      k.floor?.y ?? 0,
      // 6 contact is a slide, not a simulated collision
      s.flow?.strength ?? 0,
      1 / Math.max(1e-3, s.flow?.scale ?? 1),
      s.flow?.scroll ?? 1,
      k.floor ? 1 : 0,
      pick(s.orbit, 0),
      pick(s.orbit, 1),
      ...s.pull?.to ?? [0, 0],
      // 8
      pick(s.size, 0),
      pick(s.size, 1),
      pick(aspect, 0, 1),
      pick(aspect, 1, 1),
      pick(rot, 0),
      pick(rot, 1),
      pick(s.spin, 0),
      pick(s.spin, 1),
      // 10
      k.shape,
      k.soft,
      k.param,
      k.outline,
      0,
      k.add,
      k.solid,
      k.look.chunk,
      // 12 alpha, light share, theme
      0,
      0,
      k.rotMode === "velocity" ? 1 : k.rotMode === "radial" ? 2 : 0,
      0
      // 13 fade, size, turn, upright
    ]);
    const spatial = spatialField(s);
    const pathId = s.path ? FIELD_PATH_NAMES.indexOf(s.path) + 2 : 1;
    const impact = !SLIM_2D && spatial && impactFor(s, s);
    if (spatial) {
      const a = s.from3d;
      if (a) {
        const [x, y, z] = a.at ?? [0, 0, 0];
        v.set([x, y, a.shape === "box" ? a.w : a.r, a.shape === "sphere" ? 0 : a.h], 8);
        v[12] = a.shape === "sphere" ? 6 : a.shape === "cone" ? 7 : 8;
        v[82] = z;
        v[83] = a.shape === "box" ? a.d : 0;
      }
      v.set([s.tilt ?? 0, (s.gravityZ ?? 0) * k.look.gravity, Math.max(0, s.dragZ ?? k.drag), s.flow?.z ?? 0], 84);
      v[88] = s.pathScale ?? 1;
      v[89] = s.tilt !== void 0 ? 1 : 0;
    }
    const rgb = [0, 0, 0];
    const last = Math.min(maxOf(s.life), k.period);
    return (run, p, slots, time, stop, fade2, size, opacity, upright2, picture, world = false) => {
      const count2 = Math.min(slots.limit, slots.count);
      if (!count2 || !(size > 0 && opacity > 0 && fade2 > 0) || time >= Math.min(stop, k.period === Infinity ? k.emit : Infinity) + last) return;
      if (Number.isFinite(k.period) && k.emit + last < k.period && time % k.period > k.emit + last) return;
      const seed = hash(run.seed, k.index);
      if (run.seamless && Number.isFinite(k.period) && time <= stop) {
        const loop = k.period * k.turns;
        if (time >= loop + (s.prewarm === false ? k.period : 0)) time = time % loop + (s.prewarm === false ? loop : 0);
      }
      v[0] = time;
      v[1] = Math.min(time, stop);
      v.set([seed & 65535, seed >>> 16, run.seamless ? k.turns : 0, upright2 === null ? 0 : 1], 4);
      v[FIELD_ADD] = k.add;
      v[FIELD_ALPHA] = opacity * (s.alpha ?? 1) * k.level.a;
      v[52] = fade2;
      v[53] = size * k.level.size;
      v[55] = upright2 ?? 0;
      v.set([
        p.ox,
        p.oy,
        p.oz,
        p.s,
        p.bxx,
        p.bxy,
        p.bxz,
        0,
        p.byx,
        p.byy,
        p.byz,
        0,
        p.bnx,
        p.bny,
        p.bnz,
        0,
        p.fxx,
        p.fxy,
        p.fxz,
        0,
        p.fyx,
        p.fyy,
        p.fyz,
        0
      ], 56);
      const path = !run.frame.deferSpatial && !run.frame.skipPaths && s.path ? run.fieldPaths?.[s.path] : void 0;
      if (spatial) {
        const flat = run.frame.flatParticles && !path && !(s.path && run.frame.lazyPaths);
        v[90] = run.frame.deferSpatial || flat ? 0 : run.frame.skipPaths ? 1 : pathId;
        v[63] = path?.particles ?? 0;
        v[67] = path?.takes ?? 0;
        v[71] = k.look.wind;
        v[75] = k.look.lift;
        v[79] = k.look.gravity;
        v[91] = !world && run.view.normal[2] === 1 ? 1 : 0;
      }
      let peak = 0;
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        k.paint(u, 0, rgb);
        const a = at(k.alphaOver, u);
        peak = Math.max(peak, a * fade2);
        const o2 = 92 + 8 * i;
        v[o2] = rgb[0];
        v[o2 + 1] = rgb[1];
        v[o2 + 2] = rgb[2];
        v[o2 + 3] = a;
        v[o2 + 4] = at(s.sizeOver, u);
        v[o2 + 5] = at(s.pull?.over, u, 0);
      }
      v[81] = s.prewarm === false ? 1 : 0;
      v[FIELD_PEAK] = k.solid > 0 ? Math.max(1, peak) : peak;
      const item = run.frame.stamp({ kind: "field", count: count2, data: v, lying: p.lying, floor: p.floor });
      if (!SLIM_2D && impact && world && run.frame.contact) {
        item.contact = [localFloor(run.frame.contact, p, run.ox, run.oy, run.oz), impact.bounce, impact.friction, impact.limit];
      }
      if (path) item.path = path;
      if (picture) item.tex = picture;
      run.frame.items.push(item);
    };
  }

  // core/glsl-flight.ts
  var PATH_INPUT = `
uniform highp sampler2D uPath;
vec3 pathPoint(ivec2 ij) {
  ivec4 b = ivec4(texelFetch(uPath, ij, 0) * 255.0 + 0.5);
  ivec3 top = ivec3(b.w, b.w >> 2, b.w >> 4) & ivec3(3);
  return (vec3(b.xyz + 256 * top) - 512.0) / 192.0;
}`;
  var FLIGHT = `
  vec4 volume = uField[20], normalF = uField[21];
  float z = volume.z + forceF.z * (fieldRand(seed,12u) - 0.5), vz = 0.0;
  vec2 tilt = fieldDir(normalF.x);
  vec3 dir3 = vec3(fieldDir(theta)*tilt.x, tilt.y);
  if (shapeF.x == 6.0) {
    float height = 2.0 * ab.x - 1.0;
    vec3 radial = vec3(fieldDir(bearing) * sqrt(max(0.0,1.0-height*height)), height);
    vec3 offset = radial * originF.z * pow(ab.y, 1.0/3.0);
    startF += offset.xy; z += offset.z;
    if (cone.z > 0.0 && uField[22].y == 0.0) dir3 = vec3(fieldDir(theta)*length(radial.xy), height);
  } else if (shapeF.x == 7.0) {
    vec2 axis = fieldDir(cone.z > 0.0 ? 1.57079632679 : cone.x);
    vec3 forward = vec3(axis * tilt.x, tilt.y);
    vec3 side = vec3(-axis.y,axis.x,0.0);
    vec3 rim = side*cos(bearing) + cross(forward,side)*sin(bearing);
    vec3 ray = forward*originF.w + rim*originF.z*sqrt(ab.x);
    vec3 offset = ray*pow(ab.y, 1.0/3.0);
    startF += offset.xy; z += offset.z;
    dir3 = dot(ray,ray) > 0.0 ? normalize(ray) : forward;
  } else if (shapeF.x == 8.0) {
    startF += (ab - 0.5) * originF.zw; z += (fieldRand(seed,14u) - 0.5)*volume.w;
  }
  float startZ = z;
  vec2 vel = dir3.xy * speed;
  vec3 zT = flightTerms(age, normalF.z);
  z += dir3.z*speed*zT.x + normalF.y*zT.y;
  vz = dir3.z*speed*zT.z + normalF.y*zT.x;`;
  var PATH_MOTION = `
  if (uField[15].w > 0.0) {
    // One take per play. Repeated rows fan out in longitude instead of stacking.
    highp uint root = uint(keyF.x) | (uint(keyF.y) << 16u);
    int rows = int(uField[15].w), take = int(root % uint(uField[16].w));
    int row = take*rows + id%rows;
    float phi = 6.28318530718 * fieldRand(root,17u) + float(id/rows)*2.39996323;
    vec2 cs = fieldDir(phi);
    mat2 turn = mat2(cs, vec2(-cs.y,cs.x)) * mat2((root & 256u) == 0u ? 1.0 : -1.0,0.0,0.0,1.0);
    float offset = (fieldRand(seed,15u)-0.5)*0.16;
    float last = float(textureSize(uPath, 0).x - 1);
    float f = (u + u*(1.0-u)*offset)*last;
    int col = min(int(f),int(last)-1);
    vec3 a = pathPoint(ivec2(col,row)), b = pathPoint(ivec2(col+1,row));
    vec3 point = mix(a,b,f-float(col))*uField[22].x;
    vec3 tangent = (b-a)*(last/life)*(1.0+(1.0-2.0*u)*offset)*uField[22].x;
    point.xz = turn * point.xz; tangent.xz = turn * tangent.xz;
    vec2 bias = vec2(uField[17].w, uField[18].w + (1.0-uField[19].w)*4.0);
    posF = startF + point.xy + bias*g + drift;
    speedF = tangent.xy + bias*d;
    z = startZ + point.z;
    vz = tangent.z;
  }
  if (normalF.w != 0.0) {
    float t = (phaseBirth + cycleF*clockF.z + age*0.5)*flow.z;
    float liftZ = normalF.w*cos(dot(posF,vec2(0.9,-1.2))*flow.y+t);
    z += age*liftZ; vz += liftZ;
  }`;
  var PROJECT_AXIS = `
  if (endF.z > 0.0) {
    vec3 motion = uField[15].xyz*axis.x + uField[16].xyz*axis.y + uField[17].xyz*(endF.z == 1.0 ? vz : z);
    axis = vec2(dot(motion,uField[18].xyz), dot(motion,uField[19].xyz));
  }`;

  // core/glsl-contact.ts
  var CONTACT_INPUT = `
uniform vec4 uImpact; // floor, restitution, friction (zero disables), signed hop limit
float impactTime(float h, float v, float a, float drag, float span) {
  if (drag*span <= .001) {
    // Descending root. Use the conjugate for a downward launch to avoid cancellation.
    float det = v*v - 2.0*a*h;
    if (det < 0.0 || (v >= 0.0 && a >= 0.0)) return -1.0;
    float speed = sqrt(det);
    return v < 0.0 ? 2.0*h/(speed-v) : (v+speed)/(-a);
  }
  if (a > 0.0 && v < 0.0) span = min(span,log(1.0-v*drag/a)/drag);
  if (h + dot(vec2(v,a),flightTerms(span,drag).xy) >= 0.0) return -1.0;
  // Exponential drag has no quadratic root. Bracket the first descending crossing
  // on the exact trajectory; no integration, frame clock or previous position.
  // A bracket independent of the requested age keeps landed particles exactly still.
  if (a > 0.0 && v < 0.0) span = log(1.0-v*drag/a)/drag;
  else {
    span = .125;
    for (int i=0; i<10; ++i) {
      if (h + dot(vec2(v,a),flightTerms(span,drag).xy) < 0.0) break;
      span *= 2.0;
    }
  }
  float lo = 0.0;
  for (int j=0; j<12; ++j) {
    float t = .5*(lo+span);
    if (h + dot(vec2(v,a),flightTerms(t,drag).xy) >= 0.0) lo = t; else span = t;
  }
  return span;
}`;
  var CONTACT = `
  if (uImpact.z > 0.0) {
    float floorY = uImpact.x;
    if (uField[15].w > 0.0) {
      // The recorded rebounds are relative to zero. Settle the emitter offset too.
      posF.y += (floorY-startF.y)*smoothstep(0.0,.32,u);
    } else if (flow.w == 0.0 && orbit == 0.0 && curves.y == 0.0) {
      vec3 p = vec3(startF.x,max(startF.y,floorY),startZ);
      vec3 v = vec3(vel,dir3.z*speed);
      float left = age;
      posF.y += max(0.0, floorY-startF.y);
      for (int hop=0; hop<=3; ++hop) {
        float hit = impactTime(max(0.0,p.y-floorY),v.y,acc.y,cone.w,left);
        bool flying = hit < 0.0 || hit > left;
        if (flying && hop == 0) break;
        float span = flying ? left : hit;
        vec3 xy = flightTerms(span,cone.w), depth = flightTerms(span,normalF.z);
        p.xy += v.xy*xy.x + acc*xy.y;
        p.z += v.z*depth.x + normalF.y*depth.y;
        v.xy = v.xy*xy.z + acc*xy.x;
        v.z = v.z*depth.z + normalF.y*depth.x;
        if (!flying) {
          left -= hit;
          p.y = floorY;
          v.y = max(0.0,-v.y*uImpact.y);
          v.xz *= 1.0-uImpact.z;
          if (float(hop) < abs(uImpact.w) && v.y*v.y >= -.004*acc.y) continue;
          if (uImpact.w < 0.0) return;
          if (uImpact.w == 0.0) {
            if (left >= .09) return;
            alphaF *= 1.0-left/.09; radius *= .48; aspectF = 3.0+left*44.0;
          }
          v = vec3(0.0);
        }
        posF = p.xy; z = p.z; speedF = v.xy; vz = v.z;
        break;
      }
    }
    posF.y = max(posF.y,floorY);
  }`;

  // core/glsl-field.ts
  function fieldInput(spatial, contact2 = false) {
    return `
uniform highp vec4 uField[${FIELD_FLOATS / 4}];
vec3 flightTerms(float t, float drag) {
  if (drag * t <= 0.001) return vec3(t, 0.5 * t * t, 1.0);
  float decay = exp(-drag * t), d = (1.0 - decay) / drag;
  return vec3(d, (t - d) / drag, decay);
}${spatial ? PATH_INPUT : ""}${FIXED_TARGET !== "gl2" && contact2 ? CONTACT_INPUT : ""}
float fieldRand(uint seed, uint lane) {
  highp uint h = seed + lane * 2654435761u;
  h = (h ^ (h >> 16u)) * 2246822507u;
  h = (h ^ (h >> 13u)) * 3266489909u;
  highp float r = float((h ^ (h >> 16u)) >> 8u);
  highp float inv = 16777216.0;
  return r / inv;
}
// Curl of a travelling sum of three oblique sine potentials. Each velocity is perpendicular
// to its wave vector, so the field stirs without piling particles up at stationary sinks.
vec2 fieldCurl(vec2 p, float t) {
  vec3 waves = cos(vec3(p.x + 0.7*p.y + t, 1.6*p.y - 0.4*p.x - 1.3*t, 2.3*p.x - 1.8*p.y + 0.6*t));
  return vec2(0.7,-1.0)*waves.x*0.52 + vec2(1.6,0.4)*waves.y*0.33 + vec2(-1.8,-2.3)*waves.z*0.12;
}
vec2 fieldDir(float a) { return vec2(cos(a), sin(a)); }
void fieldMark(int id, out vec4 a0, out vec4 a1, out vec4 a2, out vec4 a3, out vec4 a4) {
  a0 = vec4(0.0); a1 = a0; a2 = a0; a3 = a0; a4 = a0;
  highp vec4 clockF = uField[0], keyF = uField[1];
  highp uint kx = uint(keyF.x), ky = uint(keyF.y), uid = uint(id);
  highp uint seed = (kx | (ky << 16u)) ^ (uid * 747796405u);
  // Hash the birth phase so any prefix (adaptive budget or Canvas) covers the whole window.
  float birth = clockF.w * fieldRand(seed, 0u);
  float phaseBirth = birth;
  float cycleF = 0.0;
  if (clockF.z > 0.0) {
    cycleF = floor((clockF.y - birth) / clockF.z);
    if (cycleF < 0.0 && (keyF.z == 0.0 || uField[20].y > 0.0)) return;
    birth += cycleF * clockF.z;
    if (keyF.z > 0.0) cycleF = mod(cycleF, keyF.z);
  } else if (birth > clockF.y) return;
  highp uint cyc = uint(cycleF);
  seed ^= cyc * 2891336453u;
  vec4 launch = uField[4], cone = uField[5], forceF = uField[6], flow = uField[7];
  float life = mix(launch.x, launch.y, fieldRand(seed, 1u));
  if (clockF.z > 0.0) life = min(life, clockF.z);
  float age = clockF.x - birth;
  if (age < 0.0 || age >= life) return;
  float u = age / life;
  float phase = u * 16.0;
  int cell = min(15, int(phase));
  int ix = 23 + cell * 2;
  vec4 paintF = mix(uField[ix], uField[ix+2], phase - float(cell));
  vec2 curves = mix(uField[ix+1].xy, uField[ix+3].xy, phase - float(cell));
  vec4 originF = uField[2], shapeF = uField[3];
  vec2 ab = vec2(fieldRand(seed,2u), fieldRand(seed,3u));
  vec2 startF = originF.xy;
  float bearing = fieldRand(seed,4u) * 6.28318530718;
  if (shapeF.x >= 1.0 && shapeF.x <= 3.0) {
    bearing = mix(shapeF.y,shapeF.z,ab.x);
    startF += fieldDir(bearing) * originF.z * (shapeF.x == 1.0 ? sqrt(ab.y) : 1.0);
  } else if (shapeF.x == 4.0) startF += (ab - 0.5) * originF.zw;
  else if (shapeF.x == 5.0) startF += ab.x * originF.zw;
  float theta = cone.x + bearing * cone.z + (fieldRand(seed,5u) - 0.5) * cone.y;
  float speed = mix(launch.z, launch.w, fieldRand(seed,6u));
  ${spatial ? FLIGHT : "vec2 vel = fieldDir(theta) * speed;"}
  vec2 acc = forceF.xy + shapeF.w * fieldDir(cone.z > 0.0 ? bearing : theta);
  vec3 xyT = flightTerms(age, cone.w);
  float d = xyT.x, g = xyT.y, decay = xyT.z;
  vec2 travel = vel*d + acc*g;
  vec2 drift = vec2(0.0);
  vec2 speedF = vel*decay + acc*d;
  if (flow.x != 0.0) {
    float t0 = phaseBirth + cycleF * clockF.z;
    for (int j = 0; j < 3; ++j) {
      float q = (float(j)+0.5)/3.0;
      vec2 forceV = flow.x * fieldCurl((startF + travel*q + drift)*flow.y, (t0 + q*age)*flow.z);
      drift += forceV * (age/3.0);
      if (j == 2) speedF += forceV;
    }
  }
  vec2 posF = startF + travel + drift;${spatial ? PATH_MOTION : ""}
  vec4 orbitF = uField[8];
  float orbit = mix(orbitF.x,orbitF.y,fieldRand(seed,7u));
  if (orbit != 0.0) {
    vec2 cs = fieldDir(orbit * age);
    mat2 turn = mat2(cs, vec2(-cs.y,cs.x));
    posF = turn * posF;
    speedF = turn * speedF + orbit * vec2(-posF.y,posF.x);
  }
  posF = mix(posF, orbitF.zw, curves.y);
  if (flow.w > 0.0 && startF.y >= forceF.w && posF.y < forceF.w) { posF.y = forceF.w; speedF.y = 0.0; }
  vec4 sizes = uField[9], spinF = uField[10], artF = uField[11], styleF = uField[12], endF = uField[13];
  float radius = mix(sizes.x,sizes.y,fieldRand(seed,8u));
  radius *= curves.x * endF.y * (1.0 + (styleF.w - 1.0)*clamp((0.8-radius)*2.0,0.0,1.0));
  float fade = paintF.w * endF.x;
  float alphaF = fade * styleF.x;
  if (styleF.z > 0.0 && fade > 0.003 && fade < 1.0) {
    float weight = pow(fade,styleF.z); radius *= sqrt(weight); alphaF /= weight;
  }
  if (alphaF <= 0.003 || radius <= 0.0) return;
  float aspectF = mix(sizes.z,sizes.w,fieldRand(seed,9u));${FIXED_TARGET !== "gl2" && contact2 ? CONTACT : ""}
  vec2 axis = endF.z == 1.0 ? speedF : posF;${spatial ? PROJECT_AXIS : ""}
  float rot = mix(spinF.x,spinF.y,fieldRand(seed,10u)) + age*mix(spinF.z,spinF.w,fieldRand(seed,11u));
  vec2 facing = keyF.w > 0.0 ? fieldDir(endF.w) : endF.z == 0.0 ? fieldDir(rot) : dot(axis,axis) > 0.0 ? normalize(axis) : vec2(1.0,0.0);
  vec4 baseF = uField[14];
  vec3 fx = uField[18].xyz, fy = uField[19].xyz;
  ${spatial ? "" : "float z = forceF.z * (fieldRand(seed,12u) - 0.5);"}
  a0 = vec4(baseF.xyz + baseF.w * (uField[15].xyz*posF.x + uField[16].xyz*posF.y + uField[17].xyz*z), artF.x);
  a1 = vec4((fx*facing.x + fy*facing.y)*radius*baseF.w*aspectF,artF.y);
  a2 = vec4((fy*facing.x - fx*facing.y)*radius*baseF.w,artF.z);
  a3 = vec4(paintF.rgb,alphaF);
  a4 = vec4(styleF.y,artF.w,fieldRand(seed,13u),u);
}`;
  }
  var FIELD_INPUT = /* @__PURE__ */ fieldInput(false);
  var SPATIAL_INPUT = FIXED_TARGET === "three" ? "" : /* @__PURE__ */ fieldInput(true);
  var CONTACT_FIELD = FIXED_TARGET === "gl2" ? "" : /* @__PURE__ */ fieldInput(true, true);

  // core/warp-sampling.ts
  function warpSampling(def) {
    const { taps = 1, channels, symmetric } = def;
    if (!Number.isInteger(taps) || taps < 1 || taps > 16 || symmetric && taps === 1) {
      throw new Error(`Shape "${def.name}": use 1..16 warp taps, at least two for symmetric blur`);
    }
    if (channels && (channels.length !== 3 || !channels.every((x) => Number.isFinite(x) && Math.abs(x) <= 16))) {
      throw new Error(`Shape "${def.name}": use three warp channel scales in -16..16`);
    }
    if (taps === 1 && !channels) return "";
    return `:${taps}${symmetric ? "s" : ""}:${channels?.join(",") ?? ""}`;
  }
  function warpRead(def) {
    if (!warpSampling(def)) return ["", "texture(uScene, clamp(st + off * vec2(uViewport.y / uViewport.x, 1.0), 0.0, 1.0))"];
    const { taps = 1, channels, symmetric } = def;
    const scale = channels ? Math.max(...channels.map(Math.abs)) : 1;
    const fraction = taps === 1 ? "1.0" : symmetric ? `2.0 * float(i) / ${taps - 1}.0 - 1.0` : `float(i) / ${taps - 1}.0`;
    const read = (k) => `texture(uScene, clamp(st + delta * float(${k}), 0.0, 1.0)).rgb`;
    const rgb = channels ? `vec3(${read(channels[0])}.r, ${read(channels[1])}.g, ${read(channels[2])}.b)` : read(1);
    return [`vec2 stepUV = off * vec2(uViewport.y / uViewport.x, 1.0) * min(1.0, 0.25 / max(0.00001, far * float(${scale})));
  vec3 summed = vec3(0.0);
  for (int i = 0; i < ${taps}; ++i) {
    vec2 delta = stepUV * (${fraction});
    summed += ${rgb};
  }
  `, `vec4(summed / ${taps}.0, 1.0)`];
  }

  // core/glsl-light.ts
  var LIGHT_VERTEX = `#version 300 es
precision highp float;
out vec2 vSt;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vSt = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;
  var LIGHT_HEAD = `#version 300 es
precision highp float;
in vec2 vSt;
out vec4 vfxFrag;
uniform sampler2D uTex;
uniform vec2 uTexel; // one texel of uTex
uniform vec4 uK;
`;
  var LIGHT_FRAGMENTS = /* @__PURE__ */ (() => ({
    bright: `${LIGHT_HEAD}void main() {
  vec3 c = 0.25 * (texture(uTex, vSt + uTexel * vec2(-0.5, -0.5)).rgb + texture(uTex, vSt + uTexel * vec2(0.5, -0.5)).rgb
    + texture(uTex, vSt + uTexel * vec2(-0.5, 0.5)).rgb + texture(uTex, vSt + uTexel * vec2(0.5, 0.5)).rgb);
  float peak = max(c.r, max(c.g, c.b));
  float k = smoothstep(uK.x, uK.x + uK.y, peak);
  vfxFrag = vec4(c * k * max(peak - uK.x * 0.5, 0.0) / max(peak, 0.0001) / (1.0 + 0.04 * peak), 1.0);
}`,
    down: `${LIGHT_HEAD}void main() {
  vec3 c = texture(uTex, vSt).rgb * 0.28;
  c += (texture(uTex, vSt + uTexel * vec2(-1.0, -1.0)).rgb + texture(uTex, vSt + uTexel * vec2(1.0, -1.0)).rgb
    + texture(uTex, vSt + uTexel * vec2(-1.0, 1.0)).rgb + texture(uTex, vSt + uTexel * vec2(1.0, 1.0)).rgb) * 0.12;
  c += (texture(uTex, vSt + uTexel * vec2(-2.0, 0.0)).rgb + texture(uTex, vSt + uTexel * vec2(2.0, 0.0)).rgb
    + texture(uTex, vSt + uTexel * vec2(0.0, -2.0)).rgb + texture(uTex, vSt + uTexel * vec2(0.0, 2.0)).rgb) * 0.06;
  vfxFrag = vec4(c, 1.0);
}`,
    up: `${LIGHT_HEAD}void main() {
  vec3 c = texture(uTex, vSt).rgb * 4.0;
  c += (texture(uTex, vSt + uTexel * vec2(-1.0, 0.0)).rgb + texture(uTex, vSt + uTexel * vec2(1.0, 0.0)).rgb
    + texture(uTex, vSt + uTexel * vec2(0.0, -1.0)).rgb + texture(uTex, vSt + uTexel * vec2(0.0, 1.0)).rgb) * 2.0;
  c += texture(uTex, vSt + uTexel * vec2(-1.0, -1.0)).rgb + texture(uTex, vSt + uTexel * vec2(1.0, -1.0)).rgb
    + texture(uTex, vSt + uTexel * vec2(-1.0, 1.0)).rgb + texture(uTex, vSt + uTexel * vec2(1.0, 1.0)).rgb;
  vfxFrag = vec4(c / 16.0 * uK.x, 1.0);
}`,
    out: `${LIGHT_HEAD}uniform sampler2D uBloom;
float vfxRoll(float x, float k) { return x < k ? x : k + (1.0 - k) * (1.0 - exp(-(x - k) / (1.0 - k))); }
float vfxGrain(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
void main() {
  vec3 c = max(texture(uTex, vSt).rgb, 0.0) + texture(uBloom, vSt).rgb * uK.x;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.00002) discard;
  // The strongest channel is rolled off and the others follow it, so a light keeps its hue as it brightens; only what
  // is far over 1 turns white.
  float base = vfxRoll(uK.w, uK.y);
  c = base + mix(c / peak, vec3(1.0), smoothstep(1.2, 7.0, peak)) * (vfxRoll(uK.w + peak, uK.y) - base);
  // What a screen blend must be given so that the assumed level becomes this colour: full light is then white on any picture.
  float under = pow(base, 1.0 / 2.2);
  c = (pow(c, vec3(1.0 / 2.2)) - under) / (1.0 - under);
  if (uK.z > 0.5) c = max(c + (vfxGrain(gl_FragCoord.xy) + vfxGrain(gl_FragCoord.xy + 71.3) - 1.0) / 255.0, 0.0);
  vfxFrag = vec4(c, 0.0);
}`
  }))();

  // core/glsl.ts
  var MARK_FLOATS = 20;
  var RIBBON_FLOATS = 12;
  var PULL_VS = `uniform vec2 uPull; // x: own-size pull (0 for layers lying on the ground), y: 1 when the effect stands on a floor
out vec3 vfxWorld; out vec2 vfxZW; flat out vec3 vfxOwn;
#define VFX_PULL(world, size) vfxWorld = world; vfxZW = gl_Position.zw; vfxOwn = vec3(uPull.x * (size), projectionMatrix[2][2], projectionMatrix[2][3]);
`;
  var THREE_CONTACT = `
#ifdef VFX_SOFT
uniform highp sampler2D uSceneDepth;
uniform vec3 uSoft; // camera near, far, fade distance in world units (0 for screen and ground layers)
uniform vec4 uContactViewport;
float vfxDistance(float z) {
  if (isOrthographic) return mix(uSoft.x, uSoft.y, z);
  return uSoft.x * uSoft.y / mix(uSoft.y, uSoft.x, z);
}
float vfxContact() {
  if (uSoft.z <= 0.0) return 1.0;
  vec2 uv = (gl_FragCoord.xy - uContactViewport.xy) / uContactViewport.zw;
  float z = texture(uSceneDepth, uv).x;
  // The visibility bias is not a displacement: fade at the particle's actual plane.
  if (z >= 1.0) return 1.0;
  return smoothstep(0.0, uSoft.z, vfxDistance(z) - vfxDistance(gl_FragCoord.z));
}
#endif
#ifdef VFX_EMISSIVE
uniform float uEmissiveGain;
#endif
`;
  var PULL_FS = `uniform vec4 uFloor; // xyz: the ground's normal, w: height of the effect's floor along it
uniform vec2 uPull;
in vec3 vfxWorld; in vec2 vfxZW; flat in vec3 vfxOwn;
float vfxDepth() {
  vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 ray = isOrthographic ? -back : normalize(vfxWorld - cameraPosition);
  float pull = vfxOwn.x;
  if (uPull.y > 0.5) {
    float below = uFloor.w - dot(vfxWorld, uFloor.xyz);
    float steep = -dot(ray, uFloor.xyz);
    // Along the ray to where it meets the floor, as a distance in view depth. Below about 10 degrees the floor is
    // seen nearly edge-on and the distance runs away, so it is capped there.
    if (below > 0.0 && steep > 0.0) pull = max(pull, below / max(steep, 0.17) * dot(ray, -back));
  }
  pull += 0.003 * max(abs(vfxZW.y), 1.0);
  vec2 near = vfxZW + vfxOwn.yz * pull;
  return (near.y > 1e-6 ? clamp(near.x / near.y, -1.0, 1.0) : -1.0) * 0.5 + 0.5;
}
#define VFX_DEPTH gl_FragDepth = vfxDepth();
`;
  var GL2_ASPECT = "length(vec3(uViewProj[0][1], uViewProj[1][1], uViewProj[2][1])) / length(vec3(uViewProj[0][0], uViewProj[1][0], uViewProj[2][0]))";
  var header = (target, stage, depth2 = false) => {
    if ((FIXED_TARGET ?? target) === "gl2") {
      return `#version 300 es
precision highp float;
precision highp int;
${stage === "vs" ? `uniform mat4 uViewProj;
#define VFX_VIEWPROJ uViewProj
#define VFX_ASPECT (${GL2_ASPECT})
` : "out vec4 vfxFrag;\n"}`;
    } else {
      return stage === "vs" ? `#define VFX_VIEWPROJ (projectionMatrix * viewMatrix)
#define VFX_ASPECT abs(projectionMatrix[1][1] / projectionMatrix[0][0])
${depth2 ? PULL_VS : "#define VFX_PULL(world, size)\n"}` : `layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
${depth2 ? PULL_FS : "#define VFX_DEPTH\n"}${THREE_CONTACT}`;
    }
  };
  var BLEND = (out, rgb, hot) => `#if defined(VFX_SCREEN)
  { vec3 s = clamp(${rgb}, 0.0, 1.0); ${out} = vec4(s * a, a * dot(s, VFX_LUMA)); }
#elif defined(VFX_MULTIPLY)
  { vec3 s = clamp(${rgb}, 0.0, 1.0); ${out} = vec4(1.0 - a + a * s, a * (1.0 - dot(s, VFX_LUMA))); }
#else
  ${FIXED_TARGET === "three" ? `${out} = vec4(${rgb} * a, a * (1.0 - add));` : `if (uLight.x < 0.5) ${out} = vec4(${rgb} * a, a * (1.0 - add));
  else ${out} = vfxLit(${rgb}, a, add, ${hot});`}
#endif`;
  var blendDefine = (blend) => blend === "multiply" ? "VFX_MULTIPLY" : blend === "screen" ? "VFX_SCREEN" : null;
  var withDefine = (source, name) => name === null ? source : source.replace("\n", `
#define ${name}
`);
  var emit = (target, hot = "1.0") => (FIXED_TARGET ?? target) === "gl2" ? BLEND("vfxFrag", "rgb", hot) : `pc_fragColor = sRGBTransferEOTF(vec4(max(rgb, 0.0), 1.0));
  #ifdef VFX_SOFT
    a *= vfxContact();
  #endif
  #if defined(VFX_EMISSIVE) && !defined(VFX_MULTIPLY) && !defined(VFX_SCREEN)
    pc_fragColor.rgb *= mix(1.0, uEmissiveGain, add);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${BLEND("pc_fragColor", "pc_fragColor.rgb", hot)}`;
  var CORNER = `
  int vid = gl_VertexID % 6;
  vec2 corner = vec2((vid == 1 || vid >= 4) ? 1.0 : -1.0, (vid == 2 || vid == 3 || vid == 5) ? 1.0 : -1.0);`;
  var COMMON_FS = `
uniform vec4 uStyle; // x: art pixel size in device pixels (0 off), y: edge softness, z: outline width, w: viewport height in device pixels
uniform vec4 uInk;   // rgb: outline colour
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  return (BAYER[i.x + i.y * 4] + 0.5) / 16.0;
}
vec2 pixelUv(vec2 uv) {
  if (uStyle.x < 0.5) return uv;
  vec2 d = (floor(gl_FragCoord.xy / uStyle.x) + 0.5) * uStyle.x - gl_FragCoord.xy;
  return uv + dFdx(uv) * d.x + dFdy(uv) * d.y;
}
float pixelAlpha(float a) {
  if (uStyle.x < 0.5) return a;
  // Pixel art fades in three steps: solid, a checkerboard, gone. A finer dither turns thin shapes into stray dots.
  float q = a < 0.2 ? 0.0 : (a < 0.6 ? 0.5 : 1.0);
  return step(bayer4(floor(gl_FragCoord.xy / uStyle.x)), q * 1.02 - 0.01);
}
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
const vec3 VFX_LUMA = vec3(0.2126, 0.7152, 0.0722);${FIXED_TARGET === "three" ? "" : `
// The light path (render/gl2, DrawOptions.hdr) draws every item twice. x: 0 the usual output (all a renderer that
// never sets this gets), 1 the body pass, 2 the light pass. y: emissive gain.
uniform vec4 uLight;
// Body pass: the item without its light share, laid over the picture as always. Light pass: that share alone, as
// linear light for a float target, lifted by the gain and more where the colour is bright, with the item's plain
// coverage in alpha so that what is drawn later in front still hides light behind it. Coverage is authored for
// display: taken as it is, every soft falloff would grow a wide grey skirt in linear light, and fully decoded (a to
// the power 2.2) the light would only be as wide as before. The power 1.5 lies between: the body of a glow fills
// out and its rim still fades to nothing.
vec4 vfxLit(vec3 rgb, float a, float add, float hot) {
  float cover = a * (1.0 - add);
  if (hot <= 0.0) return uLight.x < 1.5 ? vec4(rgb * a, cover) : vec4(0.0, 0.0, 0.0, cover);
  float s = clamp(add, 0.0, 1.0);
  if (uLight.x < 1.5) return vec4(rgb * (a * (1.0 - s)), cover);
  vec3 lin = pow(max(rgb, 0.0), vec3(2.2));
  return vec4(lin * (s * a * sqrt(a) * (1.0 + uLight.y * (0.25 + dot(lin, VFX_LUMA)) * hot)), cover);
}`}
uniform vec4 uClipA;  // clip area: xy centre in host x and y, zw half width and half height (a circle's radius is z)
uniform vec4 uClipB;  // x: width of the soft edge in host units, y: 1 keeps the outside, z: 0 no clip, 1 box, 2 circle, w: 1 with a mask
uniform vec4 uClipUv; // the mask over the box: texture uv = xy + (place in the box, 0..1 along host x and y) * zw
uniform sampler2D uClipMask;
in vec3 vfxClipH;     // host x and y of this fragment, homogeneous: x / z, y / z
/** How much of this fragment the play's clip area keeps, 0..1; exactly 1 with no clip. Call before any discard. */
float vfxClip() {
  if (uClipB.z < 0.5) return 1.0;
  // Pixel themes: decide each art pixel whole, at its centre, so a clipped edge stays on the theme's grid.
  vec2 p = pixelUv(vfxClipH.xy / max(vfxClipH.z, 1e-6));
  vec2 q = p - uClipA.xy;
  vec2 e = abs(q) - uClipA.zw;
  float dist = uClipB.z > 1.5 ? length(q) - uClipA.z : length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
  // A point on screen whose line of sight meets the effect's plane only behind the camera lies in no area.
  if (vfxClipH.z <= 0.0) dist = 1e4;
  // The soft edge is centred on the area's edge; with none, the edge itself still counts as inside.
  float k = uClipB.x > 0.0 ? 1.0 - smoothstep(-0.5 * uClipB.x, 0.5 * uClipB.x, dist) : step(dist, 0.0);
  if (uClipB.w > 0.5 && k > 0.0) k *= textureLod(uClipMask, uClipUv.xy + (q / (2.0 * max(uClipA.zw, vec2(1e-6))) + 0.5) * uClipUv.zw, 0.0).a;
  return uClipB.y > 0.5 ? 1.0 - k : k;
}
`;
  function fieldVertex(target, depth2 = false, spatial = false) {
    return marksVertex(target, depth2, true, spatial);
  }
  var meshShader = { header, COMMON_FS, emit };
  function marksVertex(target, depth2 = false, field = false, spatial = false) {
    return `${header(target, "vs", depth2)}
${field ? spatial ? (FIXED_TARGET ?? target) === "three" ? CONTACT_FIELD : SPATIAL_INPUT : FIELD_INPUT : "in vec4 a0; in vec4 a1; in vec4 a2; in vec4 a3; in vec4 a4;"}
uniform vec4 uStyle; // x: art pixel size in device pixels (0 off), w: viewport height in device pixels
out vec3 vSheetPos; flat out vec3 vSheetCenter;
flat out vec4 vSheetU; flat out vec3 vSheetV;
out vec2 vUV; flat out vec4 vColor; flat out vec4 vA; flat out vec4 vB; out vec3 vfxClipH;
void main() {${CORNER}${field ? `
  vec4 a0, a1, a2, a3, a4;
  fieldMark(gl_InstanceID, a0, a1, a2, a3, a4);
  if (a3.w <= 0.003) { gl_Position = vec4(2.0,2.0,2.0,1.0); return; }` : ""}
  ${(FIXED_TARGET ?? target) === "gl2" && field && spatial ? `if (uField[22].w > 0.0 && uViewProj[2][2] == -1.0 && uViewProj[2][3] == 0.0) a0.z = uField[14].z;
  ` : ""}vUV = corner;
  vColor = a3;
  vA = vec4(a0.w, a1.w, a2.w, a4.x);
  vB = a4;
  vec3 U = a1.xyz, V = a2.xyz;
  vec4 c = VFX_VIEWPROJ * vec4(a0.xyz, 1.0);
  if (uStyle.x > 0.5 && uStyle.w > 0.5) {
    // Pixel themes: a mark thinner than one art pixel would fall between pixel centres and break into dots.
    // Widen it on screen to just over one art pixel, so thin streaks stay unbroken lines.
    vec2 halfPx = vec2(uStyle.w * VFX_ASPECT, uStyle.w) * 0.5;
    vec4 eu = VFX_VIEWPROJ * vec4(a0.xyz + U, 1.0);
    vec4 ev = VFX_VIEWPROJ * vec4(a0.xyz + V, 1.0);
    float pu = length((eu.xy / eu.w - c.xy / c.w) * halfPx);
    float pv = length((ev.xy / ev.w - c.xy / c.w) * halfPx);
    float need = uStyle.x * 0.8;
    if (pu > 1e-4 && pu < need) U *= need / pu;
    if (pv > 1e-4 && pv < need) V *= need / pv;
  }
  vec3 world = a0.xyz + U * corner.x + V * corner.y;
  vSheetPos = world; vSheetCenter = a0.xyz;
  vSheetU = vec4(U, 1.0); vSheetV = V;
  if (a0.w == 12.0) {
    // Orient the local normal towards the camera, even for a y-down projection.
    vec4 dn = VFX_VIEWPROJ * vec4(cross(U, V), 0.0);
    vSheetU.w = dn.z * c.w > dn.w * c.z ? -1.0 : 1.0;
  }
  gl_Position = VFX_VIEWPROJ * vec4(world, 1.0);
  ${(FIXED_TARGET ?? target) === "gl2" ? "gl_Position.z = 0.0;\n  " : ""}vfxClipH = vec3(world.xy, 1.0);${(FIXED_TARGET ?? target) === "gl2" ? "" : "\n  VFX_PULL(world, min(length(U), length(V)))"}
}`;
  }
  function marksFragment(target, depth2 = false, surface = "") {
    return `${header(target, "fs", depth2)}
in vec2 vUV; flat in vec4 vColor; flat in vec4 vA; flat in vec4 vB;
${COMMON_FS}
uniform sampler2D uTex; // picture marks: the item's picture, uploaded premultiplied
uniform vec4 uTexUv;    // its region: uv of the top left corner, then width and height
${SHEET_FS}${surface}
const float R = 0.86;
float sdMark(int s, vec2 p, float k, float rnd) {
  vec2 q = abs(p);
  if (s == 0) return length(p) - R;
  if (s == 2) { float w = R * clamp(k, 0.04, 1.0) * 0.5; return abs(length(p) - (R - w)) - w; }
  if (s == 3) return max(q.x, q.y) - R * 0.84;
  if (s == 4) return (q.x + q.y - R) * 0.7071;
  if (s == 5) {
    float h = p.x > 0.4 ? sqrt(max(0.0, 1.0 - pow((p.x - 0.4) / 0.5, 2.0))) : pow(clamp((p.x + 0.96) / 1.36, 0.0, 1.0), 1.4);
    return q.y - R * h;
  }
  if (s == 6) { float e = sqrt(q.x) + sqrt(q.y); return (e * e - R) * 0.5; }
  if (s == 7) return max(-p.x - 0.56, dot(vec2(p.x - 0.86, q.y), vec2(0.4092, 0.9124)));
  if (s == 8) {
    float ang = dot(p, p) > 1e-12 ? atan(p.y, p.x) : 0.0;
    float lump = 0.76 + 0.1 * sin(ang * 3.0 + rnd * 40.0) + 0.07 * sin(ang * 5.0 - rnd * 23.0) + 0.05 * sin(ang * 8.0 + rnd * 11.0);
    return length(p) - R * lump;
  }
  if (s == 9) return length(vec2(p.x, q.y + 0.62)) - 1.0525;
  if (s == 10) {
    float h = p.x > 0.36 ? sqrt(max(0.0, 0.25 - (p.x - 0.36) * (p.x - 0.36))) : 0.5 * pow(clamp((p.x + 0.9) / 1.26, 0.0, 1.0), 0.8);
    return q.y - h;
  }
  if (s == 11) return min(max(q.x - R, q.y - 0.27), max(q.y - R, q.x - 0.27));
  return length(p) - R;
}
float thick(int s, float k) {
  if (s == 2) return R * clamp(k, 0.04, 1.0) * 0.5;
  if (s == 11) return 0.27;
  if (s == 6) return 0.22;
  if (s == 9) return 0.43;
  if (s == 5 || s == 10) return 0.45;
  if (s == 7) return 0.4;
  if (s == 4) return 0.6;
  if (s == 3) return 0.72;
  return R;
}
void main() {${(FIXED_TARGET ?? target) === "gl2" ? "" : "\n  VFX_DEPTH"}
  vec2 uv = pixelUv(${surface ? "vfxSurface(vUV)" : "vUV"});
  int shape = int(vA.x + 0.5);
  float soft = vA.y, add = vA.w, outline = vB.y;
  vec3 rgb = vColor.rgb;
  float a;
  if (shape == 12) {
    // A picture of the game's own (PICTURE_MARK in core/frame.ts), filling the quad, top row at the mark's up side.
    // Sampled premultiplied so its edges filter cleanly, then turned back into straight colour; float 11 tints it.
    vec4 t = uSheet[0].x > 0.0 ? sheetPixel(uv, vA.y) : textureLod(uTex, uTexUv.xy + vec2(uv.x * 0.5 + 0.5, 0.5 - uv.y * 0.5) * uTexUv.zw, 0.0);
    rgb = t.a > 0.0 ? t.rgb / t.a : vec3(0.0);
    if (vA.z > 0.5) rgb *= vColor.rgb;
    a = t.a;
  } else if (shape == 1) {
    float r = clamp(1.0 - length(uv), 0.0, 1.0);
    a = r * r * (3.0 - 2.0 * r);
    a *= a;
  } else {
    float d = sdMark(shape, uv, vA.z, vB.z);
    float aa = fwidth(d) * 0.75 + 0.0005;
    // A soft edge may eat at most half of the mark's own thickness, so thin marks keep a solid centre in soft themes.
    float w = max(aa, min(soft * 0.5, thick(shape, vA.z) * 0.5));
    a = 1.0 - smoothstep(-2.0 * w, 0.0, d);
    // Pixel themes: hard edges, as shapes have (fill, inked). Every fragment of an art pixel reads the same uv, so a
    // soft edge there is a step wherever a 2x2 quad straddles two art pixels: holes and a checker fringe inside the mark.
    if (uStyle.x > 0.5) a = step(d, 0.0);
    if (outline > 0.0) rgb = mix(rgb, uInk.rgb, uStyle.x > 0.5 ? step(-outline, d) : smoothstep(-outline - aa, -outline + aa, d));
  }
  a = pixelAlpha(a * vColor.a * vfxClip());${surface ? "\n  vfxShade(rgb, a);" : ""}
  if (!(a >= 0.002) || !(dot(rgb, rgb) >= 0.0)) discard;
  ${emit(target)}
}`;
  }
  function ribbonVertex(target, depth2 = false) {
    return `${header(target, "vs", depth2)}
in vec4 b0; in vec4 b1; in vec4 b2;
out vec4 vR; out vec4 vColor; out float vAdd; out vec3 vfxClipH;
void main() {
  vR = b1;
  vColor = b2;
  vAdd = b0.w;
  gl_Position = VFX_VIEWPROJ * vec4(b0.xyz, 1.0);
  vfxClipH = vec3(b0.xy, 1.0);${(FIXED_TARGET ?? target) === "gl2" ? "" : "\n  VFX_PULL(b0.xyz, 0.0)"}
}`;
  }
  function ribbonFragment(target, depth2 = false) {
    return `${header(target, "fs", depth2)}
in vec4 vR; in vec4 vColor; in float vAdd;
${COMMON_FS}
void main() {${(FIXED_TARGET ?? target) === "gl2" ? "" : "\n  VFX_DEPTH"}
  float v = abs(vR.y);
  float aa = fwidth(v) * 0.75 + 0.0005;
  float w = max(aa, vR.z * 0.5);
  float a = 1.0 - smoothstep(1.0 - 2.0 * w, 1.0, v);
  vec3 rgb = vColor.rgb;
  if (uStyle.z > 0.0 && vAdd < 0.5) rgb = mix(rgb, uInk.rgb, smoothstep(1.0 - uStyle.z * 1.6 - aa, 1.0 - uStyle.z * 1.6 + aa, v));
  float add = vAdd;
  a = pixelAlpha(a * vColor.a * vfxClip());
  if (!(a >= 0.002) || !(dot(rgb, rgb) >= 0.0)) discard;
  // Light path: a ribbon (a bolt, a beam, a trail) burns hottest along its spine and keeps its colour on the flanks.
  ${emit(target, "0.35 + 2.4 * pow(1.0 - min(v, 1.0), 3.0)")}
}`;
  }
  function quadVertex(target, depth2 = false) {
    return `${header(target, "vs", depth2)}
uniform vec4 uPos; // xyz centre; w: 1 when in clip space (screen shapes)
uniform vec3 uU; uniform vec3 uV;
// Screen shapes: from a point on screen (clip x, y, 1) to where its line of sight meets the plane of the effect, as
// homogeneous host x, y (see screenToPlane). A projective map, so it interpolates exactly across the screen.
uniform mat3 uClipM;
out vec2 vUV; out vec3 vfxClipH;
void main() {${CORNER}
  vUV = corner;
  vec3 world = uPos.xyz + uU * corner.x + uV * corner.y;
  gl_Position = uPos.w > 0.5 ? vec4(world.xy, 0.0, 1.0) : VFX_VIEWPROJ * vec4(world, 1.0);
  vfxClipH = uPos.w > 0.5 ? uClipM * vec3(world.xy, 1.0) : vec3(world.xy, 1.0);${(FIXED_TARGET ?? target) === "gl2" ? "" : "\n  VFX_PULL(world, min(length(uU), length(uV)))"}
}`;
  }
  var paramDefines = (def) => Object.keys(def.params).map((name, i) => `#define p_${name} uP${Math.floor(i / 4)}.${"xyzw"[i % 4]}`).join("\n");
  var SHAPE_HEAD = `
in vec2 vUV;
uniform vec4 uP0; uniform vec4 uP1; uniform vec4 uP2; uniform vec4 uP3;
uniform vec4 uC0; uniform vec4 uC1; uniform vec4 uC2; // rgb: the three colours; w: play seed, half-width, half-height
uniform vec4 uT; // x: seconds since the layer began, y: u 0..1, z: seed 0..1, w: alpha
uniform vec4 uQ; // x: light share, y: quad width over height, zw: anchor for screen shapes
#define T uT.x
#define U uT.y
#define SEED uT.z
#define PLAY uC0.w
#define SIZE vec2(uC1.w, uC2.w)
// Screen shapes (fx.post) only: the length of one effect unit at the effect, in the round coordinates
// (uv - ANCHOR) * vec2(ASPECT, 1.0), where the screen is 2 high. Divide by it to work in effect units.
#define UNIT uC2.w
#define ASPECT uQ.y
#define ANCHOR uQ.zw
#define c0 uC0.rgb
#define c1 uC1.rgb
#define c2 uC2.rgb
#define EDGE uStyle.y
#define INK uInk.rgb
// Pixel themes: the size of one art pixel in the shape's own coordinates (the quad is 2 high); 0 in other themes.
// Every fragment of an art pixel gets the same uv there, so fill() and stroke() decide each art pixel whole, and a
// line is never thinner than one art pixel (a thinner one would break into dots).
#define PIXEL (uStyle.x > 0.5 ? length(vec2(dFdx(vUV.y), dFdy(vUV.y))) * uStyle.x : 0.0)
/** fill() for a detail about s times the size of the quad (0.2 for a small mark inside a large shape): its edge softens in proportion to the detail. */
float fillw(float d, float s) {
  if (uStyle.x > 0.5) return step(d, 0.0);
  float w = max(fwidth(d) * 0.75 + 0.0005, EDGE * 0.12 * s);
  return 1.0 - smoothstep(-2.0 * w, 0.0, d);
}
/** Coverage of a filled region from its signed distance (negative inside), with the theme's edge softness. */
float fill(float d) { return fillw(d, 1.0); }
/** Coverage of a line of half-width w around distance 0. The soft edge takes at most half the line, so its centre stays solid. */
float stroke(float d, float w) {
  if (uStyle.x > 0.5) return step(abs(d), max(w, 0.5 * PIXEL));
  float s = max(fwidth(d) * 0.75 + 0.0005, min(EDGE * 0.12, w * 0.5));
  return 1.0 - smoothstep(-2.0 * s, 0.0, abs(d) - w);
}
/** Soft light falloff: 1 at d = 0, fading to 0 at d = r. */
float halo(float d, float r) { float x = clamp(1.0 - d / max(r, 1e-5), 0.0, 1.0); return x * x * (3.0 - 2.0 * x) * x; }
/** Fill with the theme's ink outline on the outer rim. */
vec3 inked(vec3 rgb, float d) {
  if (uStyle.z <= 0.0) return rgb;
  if (uStyle.x > 0.5) return mix(rgb, INK, step(-uStyle.z * 0.22, d));
  float o = uStyle.z * 0.22, aa = fwidth(d) * 0.75 + 0.0005;
  return mix(rgb, INK, smoothstep(-o - aa, -o + aa, d));
}
`;
  function shapeFragment(target, def, depth2 = false, surface = "") {
    return `${header(target, "fs", depth2)}
${COMMON_FS}${SHAPE_HEAD}${surface}
${paramDefines(def)}
${def.glsl}
void main() {${(FIXED_TARGET ?? target) === "gl2" ? "" : "\n  VFX_DEPTH"}
  vec4 c = shape(pixelUv(${surface ? "vfxSurface(vUV)" : "vUV"}));
  vec3 rgb = c.rgb;
  float add = uQ.x;
  float a = clamp(c.a, 0.0, 1.0) * uT.w * vfxClip();
  // Whole-screen layers stay smooth in pixel themes: a dithered screen tint is a grid of dots over the game.
  if (uC1.w > 0.0) a = pixelAlpha(a);${surface ? "\n  vfxShade(rgb, a);" : ""}
  if (!(a >= 0.002) || !(dot(rgb, rgb) >= 0.0)) discard;
  // Light path: a layer over the whole screen (no size of its own) is a grade, not a light in the scene.
  ${emit(target, "uC1.w > 0.0 ? 1.0 : 0.0")}
}`;
  }
  function warpFragment(def, target = "gl2", displayCopy = false) {
    const [sampling, sample] = warpRead(def);
    return `${header(target, "fs")}
${COMMON_FS}${SHAPE_HEAD}
uniform sampler2D uScene; ${(FIXED_TARGET ?? target) === "three" ? "uniform vec4 uContactViewport;" : "uniform vec2 uViewport;"}
${paramDefines(def)}
${def.glsl}
void main() {
  // A clipped warp fades back to the unbent picture at the clip's edge: drawn over it with this as alpha.
  float keep = vfxClip();
  // Pixel themes bend whole blocks, so the warped picture keeps the theme's grid.
  ${(FIXED_TARGET ?? target) === "three" ? `vec2 uViewport = uContactViewport.zw;
  vec2 fc = gl_FragCoord.xy - uContactViewport.xy;
  if (uStyle.x > 1.0) fc = (floor(fc / uStyle.x) + 0.5) * uStyle.x;` : "vec2 fc = uStyle.x > 1.0 ? (floor(gl_FragCoord.xy / uStyle.x) + 0.5) * uStyle.x : gl_FragCoord.xy;"}
  vec2 st = fc / uViewport;
  vec2 off = warp(st * 2.0 - 1.0) * uT.w;
  float far = length(off);
  if (!(far >= 0.0002)) discard;
  // Pixel themes: a bend of under half an art pixel would move only a few blocks here and there, as broken dashes.
  if (uStyle.x > 1.0 && far * uViewport.y < 0.5 * uStyle.x) discard;
  ${sampling || "if (far > 0.25) off *= 0.25 / far;\n  "}${(FIXED_TARGET ?? target) === "three" ? `// Render-target samples are already linear, including any HDR light.
  pc_fragColor = ${sample};
  ${displayCopy ? "" : `#include <tonemapping_fragment>
  #include <colorspace_fragment>`}
  pc_fragColor = vec4(pc_fragColor.rgb * keep, keep);` : `vfxFrag = vec4(${sample}.rgb * keep, keep);`}
}`;
  }
  function textFragment(target, depth2 = false) {
    return `${header(target, "fs", depth2)}
in vec2 vUV;
${COMMON_FS}
uniform sampler2D uTex; uniform vec4 uTint;
void main() {${(FIXED_TARGET ?? target) === "gl2" ? "" : "\n  VFX_DEPTH"}
  vec4 t = texture(uTex, vec2(vUV.x * 0.5 + 0.5, 0.5 - vUV.y * 0.5));
  // Pixel themes: hard-edged letters that fade in the theme's steps. They keep the screen's own resolution, because
  // letters a few art pixels tall cannot be read.
  if (uStyle.x > 0.5) t = step(0.5, t);
  vec3 rgb = mix(uInk.rgb, uTint.rgb, t.r);
  float a = t.a * pixelAlpha(uTint.a * vfxClip());
  float add = 0.0;
  if (!(a >= 0.002) || !(dot(rgb, rgb) >= 0.0)) discard;
  ${emit(target, "0.0")}
}`;
  }
  var shapeHashes = /* @__PURE__ */ new WeakMap();
  function shapeHash(def) {
    let cached = shapeHashes.get(def);
    if (cached !== void 0) return cached;
    const src = `${Object.keys(def.params ?? {}).join(",")}\0${def.glsl}`;
    let h1 = 2166136261;
    let h2 = 2654435769;
    for (let i = 0; i < src.length; i += 1) {
      const c = src.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619);
      h2 = Math.imul(h2 ^ c, 2246822507);
    }
    h1 ^= h1 >>> 16;
    h1 = Math.imul(h1, 2246822507);
    h1 ^= h1 >>> 13;
    h2 ^= h2 >>> 16;
    h2 = Math.imul(h2, 3266489909);
    h2 ^= h2 >>> 13;
    cached = `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0").slice(0, 4)}`;
    shapeHashes.set(def, cached);
    return cached;
  }
  function shapeKey(def) {
    const hash2 = shapeHash(def);
    return def.warp ? `warp:${def.name}:${hash2}${warpSampling(def)}` : `shape:${def.name}:${hash2}`;
  }
  function programKey(use) {
    const base = use.kind === "shape" && use.shape ? shapeKey(use.shape) : use.kind === "field" && use.spatial ? "field3" : use.kind;
    const define = use.kind === "shape" && use.shape?.warp ? null : blendDefine(use.blend);
    return define === null ? base : `${base}|${define}`;
  }
  function pictureSize(image) {
    if (typeof image !== "object" || image === null) return null;
    const o = image;
    const num2 = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
    let w = 0;
    let h = 0;
    if ("naturalWidth" in o) {
      if (o.complete !== true) return null;
      w = num2(o.naturalWidth) || num2(o.width);
      h = num2(o.naturalHeight) || num2(o.height);
    } else if ("videoWidth" in o) {
      if (num2(o.readyState) < 2) return null;
      w = num2(o.videoWidth);
      h = num2(o.videoHeight);
    } else if ("displayWidth" in o) {
      w = num2(o.displayWidth);
      h = num2(o.displayHeight);
    } else {
      w = num2(o.width);
      h = num2(o.height);
    }
    return w > 0 && h > 0 ? [w, h] : null;
  }
  function pictureUv(picture, size, out, at2 = 0) {
    const [w, h] = size;
    const r = picture.region;
    out[at2] = (r ? r[0] : 0) / w;
    out[at2 + 1] = (r ? r[1] : 0) / h;
    out[at2 + 2] = (r ? r[2] : w) / w;
    out[at2 + 3] = (r ? r[3] : h) / h;
  }
  function clipUniforms(clip, mask, viewProj, out) {
    out.fill(0);
    if (!clip) return;
    out[0] = clip.cx;
    out[1] = clip.cy;
    out[2] = clip.hx;
    out[3] = clip.hy;
    out[4] = Math.max(0, clip.soft);
    out[5] = clip.invert ? 1 : 0;
    out[6] = clip.circle ? 2 : 1;
    if (!clip.mask || !mask) return;
    out[7] = 1;
    pictureUv(clip.mask, mask, out, 8);
    const right = (viewProj[0] ?? 1) >= 0;
    const up2 = (viewProj[5] ?? 1) >= 0;
    if (!right) {
      out[8] = (out[8] ?? 0) + (out[10] ?? 0);
      out[10] = -(out[10] ?? 0);
    }
    if (up2) {
      out[9] = (out[9] ?? 0) + (out[11] ?? 0);
      out[11] = -(out[11] ?? 0);
    }
  }
  function screenToPlane(viewProj, z, out) {
    const m = (i2) => viewProj[i2] ?? 0;
    const a = m(0), b = m(4), c = m(8) * z + m(12);
    const d = m(1), e = m(5), f = m(9) * z + m(13);
    const g = m(3), h = m(7), i = m(11) * z + m(15);
    out[0] = e * i - f * h;
    out[1] = f * g - d * i;
    out[2] = d * h - e * g;
    out[3] = c * h - b * i;
    out[4] = a * i - c * g;
    out[5] = b * g - a * h;
    out[6] = b * f - c * e;
    out[7] = c * d - a * f;
    out[8] = a * e - b * d;
    if (a * (out[0] ?? 0) + b * (out[1] ?? 0) + c * (out[2] ?? 0) < 0) for (let k = 0; k < 9; k += 1) out[k] = -(out[k] ?? 0);
  }

  // core/frame.ts
  var PICTURE_MARK = 12;
  var reducedLights = /* @__PURE__ */ new WeakSet();
  var Place = class {
    ox = 0;
    oy = 0;
    oz = 0;
    s = 1;
    bxx = 1;
    bxy = 0;
    bxz = 0;
    byx = 0;
    byy = 1;
    byz = 0;
    bnx = 0;
    bny = 0;
    bnz = 1;
    fxx = 1;
    fxy = 0;
    fxz = 0;
    fyx = 0;
    fyy = 1;
    fyz = 0;
    /** Marks and shapes placed here lie flat on the ground. */
    lying = false;
    /** True when this Place was oriented along a 3D world aim vector (`direction` or `target`). */
    aimed = false;
    /** Height of the floor the effect stands on, along the ground normal; null when it has no ground layers. */
    floor = null;
    /** Positions on `view`, ground, or upright world plane, turned by `rot`; marks face the camera unless `flat`. */
    set(view, ground, flat, rot, ox, oy, oz, s, upright2 = false) {
      const up2 = !SLIM_2D && upright2;
      const ax = ground || up2 ? view.groundX : view.right;
      const ay = up2 ? view.groundN : ground ? view.groundY : view.up;
      const an = up2 ? [-view.groundY[0], -view.groundY[1], -view.groundY[2]] : ground ? view.groundN : view.normal;
      const c = Math.cos(rot);
      const sn = Math.sin(rot);
      this.ox = ox;
      this.oy = oy;
      this.oz = oz;
      this.s = s;
      this.bxx = ax[0] * c + ay[0] * sn;
      this.bxy = ax[1] * c + ay[1] * sn;
      this.bxz = ax[2] * c + ay[2] * sn;
      this.byx = ay[0] * c - ax[0] * sn;
      this.byy = ay[1] * c - ax[1] * sn;
      this.byz = ay[2] * c - ax[2] * sn;
      this.bnx = an[0];
      this.bny = an[1];
      this.bnz = an[2];
      this.lying = ground && flat && !up2;
      this.aimed = false;
      if (flat || !ground && !up2) {
        this.fxx = this.bxx;
        this.fxy = this.bxy;
        this.fxz = this.bxz;
        this.fyx = this.byx;
        this.fyy = this.byy;
        this.fyz = this.byz;
      } else {
        this.fxx = view.right[0];
        this.fxy = view.right[1];
        this.fxz = view.right[2];
        this.fyx = view.up[0];
        this.fyy = view.up[1];
        this.fyz = view.up[2];
      }
      return this;
    }
    /**
     * 3D world-space aimed frame along unit forward vector `dir`: local +x points along `dir`, +y stays upright toward
     * `view.groundN`, and +z (`bn`) completes a right-handed orthonormal basis. For `flat && !upright` shapes (muzzle
     * flashes, flames, slashes), `fx` follows `dir` and `fy` billboards axially toward the camera so the card is never
     * seen edge-on when firing toward or away from the viewer.
     */
    setAimed(view, dir, flat, spinRot, ox, oy, oz, s, upright2 = false) {
      const fx = dir[0], fy = dir[1], fz = dir[2];
      const wx = view.groundN[0], wy = view.groundN[1], wz = view.groundN[2];
      let nx = fy * wz - fz * wy;
      let ny = fz * wx - fx * wz;
      let nz = fx * wy - fy * wx;
      let nLen = Math.hypot(nx, ny, nz);
      if (nLen < 1e-4) {
        const gx = -view.groundX[0], gy = -view.groundX[1], gz = -view.groundX[2];
        nx = fy * gz - fz * gy;
        ny = fz * gx - fx * gz;
        nz = fx * gy - fy * gx;
        nLen = Math.hypot(nx, ny, nz);
        if (nLen < 1e-4) {
          nx = 0;
          ny = 0;
          nz = 1;
          nLen = 1;
        }
      }
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
      let ux = ny * fz - nz * fy;
      let uy = nz * fx - nx * fz;
      let uz = nx * fy - ny * fx;
      if (spinRot !== 0) {
        const c = Math.cos(spinRot), sn = Math.sin(spinRot);
        const rux = ux * c + nx * sn, ruy = uy * c + ny * sn, ruz = uz * c + nz * sn;
        const rnx = nx * c - ux * sn, rny = ny * c - uy * sn, rnz = nz * c - uz * sn;
        ux = rux;
        uy = ruy;
        uz = ruz;
        nx = rnx;
        ny = rny;
        nz = rnz;
      }
      this.ox = ox;
      this.oy = oy;
      this.oz = oz;
      this.s = s;
      this.bxx = fx;
      this.bxy = fy;
      this.bxz = fz;
      this.byx = ux;
      this.byy = uy;
      this.byz = uz;
      this.bnx = nx;
      this.bny = ny;
      this.bnz = nz;
      this.lying = false;
      this.aimed = true;
      if (!flat) {
        this.fxx = view.right[0];
        this.fxy = view.right[1];
        this.fxz = view.right[2];
        this.fyx = view.up[0];
        this.fyy = view.up[1];
        this.fyz = view.up[2];
      } else if (upright2) {
        this.fxx = fx;
        this.fxy = fy;
        this.fxz = fz;
        this.fyx = ux;
        this.fyy = uy;
        this.fyz = uz;
      } else {
        const vx = view.normal[0], vy = view.normal[1], vz = view.normal[2];
        let ax = vy * fz - vz * fy;
        let ay = vz * fx - vx * fz;
        let az = vx * fy - vy * fx;
        const aLen = Math.hypot(ax, ay, az);
        if (aLen >= 0.08) {
          ax /= aLen;
          ay /= aLen;
          az /= aLen;
          if (ax * ux + ay * uy + az * uz < 0) {
            ax = -ax;
            ay = -ay;
            az = -az;
          }
          this.fxx = fx;
          this.fxy = fy;
          this.fxz = fz;
          this.fyx = ax;
          this.fyy = ay;
          this.fyz = az;
        } else {
          this.fxx = fx;
          this.fxy = fy;
          this.fxz = fz;
          this.fyx = ux;
          this.fyy = uy;
          this.fyz = uz;
        }
      }
      return this;
    }
    /**
     * Move, turn and stretch what is placed here, in its own frame: one part of an effect, when the game asked
     * (PartStyle.offset, rotation, stretch). Marks that lie in the plane turn and stretch with it; marks that face
     * the camera keep their own shape and only their places change.
     */
    shift(dx, dy, rot, sx, sy) {
      const same2 = this.fxx === this.bxx && this.fxy === this.bxy && this.fxz === this.bxz && this.fyx === this.byx && this.fyy === this.byy && this.fyz === this.byz;
      this.ox += this.s * (this.bxx * dx + this.byx * dy);
      this.oy += this.s * (this.bxy * dx + this.byy * dy);
      this.oz += this.s * (this.bxz * dx + this.byz * dy);
      const c = Math.cos(rot);
      const sn = Math.sin(rot);
      const xx = (this.bxx * c + this.byx * sn) * sx;
      const xy = (this.bxy * c + this.byy * sn) * sx;
      const xz = (this.bxz * c + this.byz * sn) * sx;
      const yx = (this.byx * c - this.bxx * sn) * sy;
      const yy = (this.byy * c - this.bxy * sn) * sy;
      const yz = (this.byz * c - this.bxz * sn) * sy;
      this.bxx = xx;
      this.bxy = xy;
      this.bxz = xz;
      this.byx = yx;
      this.byy = yy;
      this.byz = yz;
      if (same2) {
        this.fxx = xx;
        this.fxy = xy;
        this.fxz = xz;
        this.fyx = yx;
        this.fyy = yy;
        this.fyz = yz;
      }
      return this;
    }
  };
  var Frame = class {
    marks = new Float32Array(MARK_FLOATS * 1024);
    markCount = 0;
    /** Final ceiling even if a callback replaces an emitter after the frame was budgeted. */
    markLimit = Infinity;
    verts = new Float32Array(RIBBON_FLOATS * 1024);
    vertCount = 0;
    items = [];
    lights = [];
    /** Art pixel size, edge softness, outline width, and the ink colour, for the shaders' style uniforms. */
    style = [0, 1, 0, 0];
    ink = [0, 0, 0];
    /**
     * The art style of the play being drawn, when it is not the frame's. The player sets it before each play's layers;
     * marks and ribbon pieces added while it is set carry it, and never join a run drawn in another style.
     */
    art = null;
    /** As `art`, for what is being drawn now: its blend, the picture its marks are drawn from, and its clip area. */
    blend = null;
    tex = null;
    clip = null;
    /** The ground's normal in host space, for hosts with a depth buffer (see Standing). */
    ground = [0, 0, 1];
    begin() {
      if (!SLIM_2D) {
        if (this.reach) delete this.reach;
        if (this.volumeSlots !== void 0) delete this.volumeSlots;
        if (this.volumeQuality) delete this.volumeQuality;
        if (this.contact) delete this.contact;
        if (this.flatSolids) delete this.flatSolids;
        if (this.spatialRibbons !== void 0) delete this.spatialRibbons;
      }
      if (this.deferSpatial) delete this.deferSpatial;
      if (this.needsSpatial) delete this.needsSpatial;
      if (this.lazyPaths) delete this.lazyPaths;
      if (this.skipPaths) delete this.skipPaths;
      if (this.flatParticles) delete this.flatParticles;
      this.markCount = 0;
      this.vertCount = 0;
      this.items.length = 0;
      this.lights.length = 0;
      this.art = null;
      this.blend = null;
      this.tex = null;
      this.clip = null;
    }
    /** Whether `last` was drawn in the state set now (art, blend, picture, clip), so more can join its run. */
    same(last) {
      return (last.art ?? null) === this.art && (last.blend ?? null) === this.blend && (last.tex ?? null) === this.tex && (last.clip ?? null) === this.clip;
    }
    /** Give a new item the state set now. Ordinary items get no extra fields at all. */
    stamp(item) {
      if (this.art) item.art = this.art;
      if (this.blend) item.blend = this.blend;
      if (this.tex) item.tex = this.tex;
      if (this.clip) item.clip = this.clip;
      return item;
    }
    /** Add one mark. Positions and size are in effect units; (wx, wy, wz) is an extra shift in host units. */
    mark(pl, x, y, z, size, aspect, rot, shape, r, g, b, a, soft, param, add, outline, rand, u, wx = 0, wy = 0, wz = 0) {
      if (!(a > 3e-3) || !(size > 0) || this.markCount >= this.markLimit) return;
      if ((this.markCount + 1) * MARK_FLOATS > this.marks.length) {
        const next = new Float32Array(this.marks.length * 2);
        next.set(this.marks);
        this.marks = next;
      }
      const m = this.marks;
      const o = this.markCount * MARK_FLOATS;
      const s = pl.s;
      const c = Math.cos(rot);
      const sn = Math.sin(rot);
      const hl = size * aspect * s;
      const hw = size * s;
      m[o] = pl.ox + wx + s * (pl.bxx * x + pl.byx * y + pl.bnx * z);
      m[o + 1] = pl.oy + wy + s * (pl.bxy * x + pl.byy * y + pl.bny * z);
      m[o + 2] = pl.oz + wz + s * (pl.bxz * x + pl.byz * y + pl.bnz * z);
      m[o + 3] = shape;
      m[o + 4] = (pl.fxx * c + pl.fyx * sn) * hl;
      m[o + 5] = (pl.fxy * c + pl.fyy * sn) * hl;
      m[o + 6] = (pl.fxz * c + pl.fyz * sn) * hl;
      m[o + 7] = soft;
      m[o + 8] = (pl.fyx * c - pl.fxx * sn) * hw;
      m[o + 9] = (pl.fyy * c - pl.fxy * sn) * hw;
      m[o + 10] = (pl.fyz * c - pl.fxz * sn) * hw;
      m[o + 11] = param;
      m[o + 12] = r;
      m[o + 13] = g;
      m[o + 14] = b;
      m[o + 15] = a;
      m[o + 16] = add;
      m[o + 17] = outline;
      m[o + 18] = rand;
      m[o + 19] = u;
      const last = this.items[this.items.length - 1];
      if (last && last.kind === "marks" && last.first + last.count === this.markCount && last.lying === pl.lying && last.floor === pl.floor && this.same(last)) last.count += 1;
      else this.items.push(this.stamp({ kind: "marks", first: this.markCount, count: 1, lying: pl.lying, floor: pl.floor }));
      this.markCount += 1;
    }
    /** Add one ribbon vertex in host space. `side` is -1 or 1 across the width. */
    vert(x, y, z, add, s, side, soft, r, g, b, a) {
      if ((this.vertCount + 1) * RIBBON_FLOATS > this.verts.length) {
        const next = new Float32Array(this.verts.length * 2);
        next.set(this.verts);
        this.verts = next;
      }
      const m = this.verts;
      const o = this.vertCount * RIBBON_FLOATS;
      m[o] = x;
      m[o + 1] = y;
      m[o + 2] = z;
      m[o + 3] = add;
      m[o + 4] = s;
      m[o + 5] = side;
      m[o + 6] = soft;
      m[o + 7] = 0;
      m[o + 8] = r;
      m[o + 9] = g;
      m[o + 10] = b;
      m[o + 11] = a;
      const last = this.items[this.items.length - 1];
      if (last && last.kind === "ribbon" && last.first + last.count === this.vertCount && this.same(last)) last.count += 1;
      else this.items.push(this.stamp({ kind: "ribbon", first: this.vertCount, count: 1 }));
      this.vertCount += 1;
    }
  };

  // core/backdrop.ts
  function automatic(game, style) {
    return (style ?? game.backdrop ?? game.profile?.backdrop) === "auto";
  }
  function backdropOf(game, style, measured) {
    if (style === "dark" || style === "light") return style;
    if (measured && automatic(game, style)) return measured;
    if (game.backdrop === "dark" || game.backdrop === "light") return game.backdrop;
    return game.profile?.backdrop === "light" ? "light" : "dark";
  }
  function quarter(time) {
    return Math.floor(time * 4 + 1e-9);
  }
  var AutoBackdrop = class {
    choice;
    last;
    due(now2, cyclic) {
      return this.last === void 0 || cyclic && (now2 < this.last || quarter(now2) > quarter(this.last));
    }
    sample(now2, brightness) {
      this.last = now2;
      if (brightness === null || !Number.isFinite(brightness)) this.choice = void 0;
      else if (this.choice === void 0) this.choice = brightness >= 0.55 ? "light" : "dark";
      else if (brightness >= 0.62) this.choice = "light";
      else if (brightness <= 0.48) this.choice = "dark";
    }
  };

  // core/budget.ts
  var ParticleSlots = class {
    count;
    limit;
    candidates;
    level = 1;
    /** A GPU draw submits even the not-yet-born instances, unlike a CPU mark run. */
    instanced = false;
    schedule;
    at;
    onStop;
    /** Last visible age of a finite shape replacement, relative to the same origin as at. */
    until = Infinity;
    constructor(count2, at2 = 0, onStop = false) {
      this.at = at2;
      this.onStop = onStop;
      this.count = this.candidates = this.limit = count2;
    }
    reset(level) {
      this.level = level;
      this.candidates = this.limit = this.count ? Math.max(1, Math.round(this.count * level)) : 0;
    }
    /** Estimate active birth cells, not the whole burst. Life is bounded by one period, so at most two
     * emission windows overlap. Do not evaluate user curves or callbacks a second time to predict clipping. */
    demand(play) {
      if (!this.schedule) return this.candidates;
      const { period, emit: emit2, window: window2, life, rate } = this.schedule;
      const start = this.at + (this.onStop ? play.stopAge : 0);
      const time = (play.age - start) * rate;
      const end = Math.min(time, window2, this.onStop || play.reversed ? Infinity : (play.stopAge - start) * rate);
      const begin = time - life;
      if (end <= begin) return 0;
      const last = period === Infinity ? 0 : Math.floor(time / period) * period;
      let cells = 0;
      for (let cycle = 0; cycle < 2; cycle++) {
        const at2 = cycle === 0 ? last : last - period;
        if (at2 < 0 && !play.seamless || at2 + emit2 <= begin || at2 === -Infinity) break;
        if (at2 > end) continue;
        if (emit2 <= 0) return this.candidates;
        const lo = Math.max(0, Math.floor((begin - at2) * this.count / emit2));
        const hi = Math.min(this.count, 1 + Math.floor((end - at2) * this.count / emit2));
        cells += Math.max(0, hi - lo);
      }
      return this.instanced && cells > 0 ? this.candidates : Math.min(this.candidates, cells);
    }
    order;
    swaps;
    /** A lazy seeded shuffle. Take the same prefix at every age and limit, with no collisions or count-sized
     * allocation for a large burst. At full density keep the original draw order, including for alpha blending. */
    index(rank2, seed, layer) {
      if (this.limit >= this.count) return rank2;
      const order = this.order ??= [];
      if (rank2 < order.length) return order[rank2];
      const swaps = this.swaps ??= /* @__PURE__ */ new Map();
      const pick2 = rank2 + hash(seed, layer, rank2, 20973) % (this.count - rank2);
      const i = swaps.get(pick2) ?? pick2;
      swaps.set(pick2, swaps.get(rank2) ?? rank2);
      swaps.delete(rank2);
      order.push(i);
      return i;
    }
  };
  function spriteSchedule(spec, density, clock, mods) {
    const byRate = spec.rate !== void 0;
    const period = byRate ? maxOf(spec.life) : clock.loop ? clock.dur : Infinity;
    const wanted = byRate ? (spec.rate ?? 0) * period : spec.count ?? 1;
    const count2 = wanted > 0 && density > 0 ? Math.max(1, Math.round(wanted * density)) : 0;
    const particles = new ParticleSlots(count2, clock.at + mods.delay, clock.stop);
    const emit2 = byRate ? period : Math.min(spec.emit ?? 0, period);
    const window2 = !clock.loop && byRate ? clock.dur : Infinity;
    particles.schedule = { period, emit: emit2, window: window2, life: Math.min(period, maxOf(spec.life)), rate: mods.rate };
    return { particles, period, emit: emit2, window: window2 };
  }
  var limit = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : Infinity;
  var FrameFeedback = class {
    average = 0;
    streak = 0;
    trial = 0;
    trialCost = 0;
    recovery = 45;
    target;
    constructor(target) {
      this.target = target;
    }
    /** update() receives seconds. Bound the effect of long pauses and never use wall time in a replay. */
    step(dt, canDrop, canRaise) {
      if (this.target === Infinity || !(dt > 0) || !Number.isFinite(dt)) return 0;
      const ratio = Math.min(2, dt * 1e3 / this.target);
      this.average += (ratio - this.average) * (this.average === 0 ? 1 : 0.125);
      if (this.average > 1.05) this.streak = Math.max(0, this.streak) + 1;
      else if (this.average < 0.9) this.streak = Math.min(0, this.streak) - 1;
      else this.streak = 0;
      if (this.trial > 0 && --this.trial === 0) this.recovery = 45;
      if (this.average < this.trialCost * 0.85) this.recovery = 45;
      if (canDrop && this.streak >= 6) {
        this.recovery = this.trial > 0 ? Math.min(2880, this.recovery * 4) : 45;
        this.trial = 0;
        this.streak = 0;
        return -1;
      } else if (canRaise && this.streak <= -this.recovery) {
        this.trialCost = this.average;
        this.trial = 45;
        this.streak = 0;
        return 1;
      }
      return 0;
    }
  };
  var Budget = class {
    effects;
    volumes;
    particles;
    brightness;
    sheetLights;
    target;
    feedback;
    fieldScale = 1;
    level = 1;
    hits = [];
    background = [];
    constructor(options) {
      this.effects = Math.floor(limit(options.effects));
      const volumes = limit(options.volumes);
      if (volumes !== Infinity) this.volumes = Math.floor(volumes);
      this.particles = Math.floor(limit(options.particles));
      this.brightness = limit(options.brightness);
      this.sheetLights = Math.min(MAX_SHEET_LIGHTS, Math.floor(limit(options.sheetLights)));
      this.target = limit(options.frameMs) || Infinity;
      this.feedback = new FrameFeedback(this.target);
    }
    building = 0;
    /** Reserve before a build can re-enter play. Only a successful short one-shot can replace an existing play. */
    admit(plays, def, build) {
      const free = this.effects - this.building;
      let victim;
      if (plays.length >= free && this.active(plays) >= free) {
        if (this.building || !def || def.timing !== "once" || def.category === "ambient" || def.duration > 1) return;
        for (const play of plays) {
          if (!play.alive) continue;
          if (play.cyclic || play.def.category === "ambient") {
            victim = play;
            break;
          }
          if (play.def.timing === "once" && play.def.duration > 1) victim ??= play;
        }
        if (!victim) return;
      }
      this.building++;
      try {
        const handle = build();
        if (handle.alive && victim && this.active(plays) > this.effects) {
          if (victim.evict) victim.evict();
          else victim.kill();
        }
        return handle;
      } finally {
        this.building--;
      }
    }
    active(plays) {
      if (this.effects === Infinity) return plays.length;
      let live = 0;
      for (const play of plays) if (play.alive) live++;
      return live;
    }
    step(dt) {
      this.level += this.feedback.step(dt, this.level > 0.25, this.level < 1) * 0.25;
    }
    /** A draw callback may restyle a later play after prepare. Keep its reservations until the next split. */
    replace(previous, layers) {
      if (this.particles === Infinity && this.target === Infinity && this.fieldScale === 1) return;
      for (let i = 0; i < layers.length; i++) {
        const p = layers[i]?.particles;
        if (!p) continue;
        p.reset(p.instanced ? this.level * this.fieldScale : this.level);
        if (this.particles !== Infinity) p.limit = Math.min(p.limit, previous[i]?.particles?.limit ?? 0);
      }
    }
    /** Split the available slots before drawing, independently of camera depth, art style and layer batching. */
    prepare(plays, fields = 1) {
      if (this.particles === Infinity && this.target === Infinity && fields === 1 && this.fieldScale === 1) return;
      this.fieldScale = fields;
      const { hits, background, level } = this;
      const capacity = this.particles === 0 ? 0 : Math.max(1, Math.floor(this.particles * level));
      let known = 0, sims = 0, active = 0;
      for (const play of plays) {
        for (const layer of play.layers) {
          const p = layer.particles;
          if (!p || !p.count) continue;
          p.reset(p.instanced ? level * fields : level);
          const age = play.age - (p.onStop ? play.stopAge : 0);
          if (age + 1e-9 < p.at || age > p.until) {
            p.limit = 0;
            continue;
          }
          if (p.count === Infinity) sims++;
          else known += p.limit;
          active++;
        }
      }
      if (capacity === Infinity || !sims && known <= capacity) return;
      const contested = known + sims * Math.max(1, Math.floor(capacity / active)) > capacity;
      known = 0;
      for (const play of plays) {
        const group = play.cyclic || play.def.category === "ambient" ? background : hits;
        for (const layer of play.layers) {
          const p = layer.particles;
          if (!p?.limit) continue;
          if (contested) p.limit = p.demand(play);
          if (!p.limit) continue;
          if (p.count !== Infinity) known += p.limit;
          group.push(p);
        }
      }
      const emitters = hits.length + background.length;
      if (sims) {
        const share = Math.max(1, Math.floor(capacity / emitters), Math.floor((capacity - known) / sims));
        for (const group of [hits, background]) {
          for (const p of group) if (p.count === Infinity) p.limit = share;
        }
        known += share * sims;
      }
      if (known > capacity) {
        const floor = capacity >= emitters ? 1 : 0;
        let left = capacity - emitters * floor;
        left = this.divide(hits, left, floor);
        this.divide(background, left, floor);
      }
      hits.length = background.length = 0;
    }
    divide(group, left, floor) {
      let demand = 0;
      for (const p of group) demand += p.limit - floor;
      if (left >= demand) return left - demand;
      let sum = 0;
      let spent = 0;
      for (const p of group) {
        sum += p.limit - floor;
        const next = Math.floor(sum * left / demand);
        p.limit = floor + next - spent;
        spent = next;
      }
      return 0;
    }
    /** Measure only submitted light, before projection. All renderers consume the same attenuated frame. */
    finish(frame) {
      if (this.brightness === Infinity) return frame;
      const { marks, verts, lights, items } = frame;
      let total = 0;
      for (const light of lights) total += light.intensity;
      for (const item of items) {
        if (item.kind === "field") total += item.count * item.data[FIELD_PEAK] * item.data[FIELD_ALPHA] * item.data[FIELD_ADD];
        else if (item.kind === "mesh") {
          const solid = item.add > 0 ? item.count * item.alpha * item.add : 0;
          const flat = item.fallback && item.fallback.add > 0 ? item.fallback.t[3] * item.fallback.add : 0;
          total += Math.max(solid, flat);
        } else if (item.kind === "volume" && !item.sheet && item.fallback.add > 0) total += item.fallback.t[3] * item.fallback.add;
        else if (item.kind === "shape" && item.add > 0) total += item.t[3] * item.add;
      }
      for (let i = 0; i < frame.markCount * MARK_FLOATS; i += MARK_FLOATS) {
        if (marks[i + 16] > 0) total += marks[i + 15] * marks[i + 16];
      }
      for (let i = 0; i < frame.vertCount * RIBBON_FLOATS; i += 12 * RIBBON_FLOATS) {
        if (verts[i + 3] > 0) total += verts[i + 11] * verts[i + 3];
      }
      if (!(total > this.brightness)) return frame;
      const gain = this.brightness / total;
      const coverage = Math.sqrt(gain);
      const scale = (add) => add >= 1 ? gain : add * gain + (1 - add) * coverage;
      const fade2 = (data, alpha, share) => {
        const add = data[share];
        if (!(add > 0)) return;
        const factor = scale(add);
        data[alpha] = data[alpha] * factor;
        data[share] = factor > 0 ? add * gain / factor : 0;
      };
      for (const light of lights) light.intensity *= gain;
      const dim = (item) => {
        if (!(item.add > 0)) return;
        const factor = scale(item.add);
        if (item.kind === "mesh") item.alpha *= factor;
        else item.t[3] *= factor;
        item.add = factor > 0 ? item.add * gain / factor : 0;
      };
      for (const item of items) {
        if (item.kind === "field") fade2(item.data, FIELD_ALPHA, FIELD_ADD);
        else if (item.kind === "volume" && !item.sheet) dim(item.fallback);
        else if (item.kind === "shape") dim(item);
        else if (item.kind === "mesh") {
          dim(item);
          if (item.fallback) dim(item.fallback);
        }
      }
      for (let i = 0; i < frame.markCount * MARK_FLOATS; i += MARK_FLOATS) fade2(marks, i + 15, i + 16);
      for (let i = 0; i < frame.vertCount * RIBBON_FLOATS; i += RIBBON_FLOATS) fade2(verts, i + 11, i + 3);
      return frame;
    }
  };

  // core/profile.ts
  var sizes = ["tiny", "small", "normal", "large", "huge"];
  function validSize(size) {
    return typeof size === "number" ? Number.isFinite(size) && size > 0 : size !== void 0 && sizes.includes(size);
  }
  function sizeClass(size) {
    if (!validSize(size)) return "normal";
    if (typeof size !== "number") return size;
    return size < 12 ? "tiny" : size < 32 ? "small" : size < 80 ? "normal" : size < 160 ? "large" : "huge";
  }
  function volumeLimit(profile, requested) {
    return requested ?? (profile?.quality === "low" ? 0 : profile?.quality === "mid" ? 2 : 3);
  }
  function profileOptions(options) {
    if (options.profile === void 0) return options;
    if (!options.profile || typeof options.profile !== "object" || Array.isArray(options.profile)) return { ...options, profile: void 0 };
    const profile = { ...options.profile };
    if (profile.view !== void 0 && !["side", "top", "iso", "3d"].includes(profile.view)) delete profile.view;
    if (profile.look !== void 0 && !["game", "real"].includes(profile.look)) delete profile.look;
    if (profile.size !== void 0 && !validSize(profile.size)) delete profile.size;
    if (profile.maxCover !== void 0 && !(typeof profile.maxCover === "number" && profile.maxCover > 0 && profile.maxCover <= 1)) delete profile.maxCover;
    if (profile.quality !== void 0 && !["low", "mid", "high"].includes(profile.quality)) delete profile.quality;
    if (profile.backdrop !== void 0 && !["auto", "dark", "light"].includes(profile.backdrop)) delete profile.backdrop;
    if (profile.hideCues !== void 0 && typeof profile.hideCues !== "boolean") delete profile.hideCues;
    if (profile.ambient !== void 0 && (typeof profile.ambient !== "string" || !/^#[0-9a-f]{6}$/i.test(profile.ambient))) delete profile.ambient;
    const game = { ...options, profile };
    if (profile.view === "iso") game.groundSquash ??= 0.5;
    if (profile.view === "top") {
      game.groundSquash ??= 1;
      if (!Number.isFinite(game.gravity)) game.gravity = 0;
    }
    if (profile.backdrop === "dark" || profile.backdrop === "light") game.backdrop ??= profile.backdrop;
    if (!Number.isFinite(game.density) && (profile.size !== void 0 || profile.quality !== void 0)) {
      const size = sizeClass(profile.size);
      const detail = size === "tiny" ? 0.5 : size === "small" ? 0.75 : 1;
      const quality = profile.quality === "low" ? 0.5 : profile.quality === "mid" ? 0.75 : 1;
      game.density = detail * quality;
    }
    return game;
  }
  function screenWide(def, uses) {
    if (["screen", "transition", "weather"].includes(def.category) || ["transition", "wash", "sky"].includes(def.kind ?? "")) return true;
    const drawn = uses.filter((use) => use.kind !== "light" && !use.empty);
    const posts = drawn.filter((use) => use.kind === "post").length;
    return posts > 0 && (posts === drawn.length || def.kind === "jolt" || def.kind === "hud");
  }
  function warnProfile(given, resolved, warn) {
    if (!resolved) {
      warn("OpenVFX: profile must be an object. Using the defaults.");
      return;
    }
    for (const [field, value] of Object.entries(given)) {
      if (value === void 0 || Object.hasOwn(resolved, field)) continue;
      const shown2 = value !== null && typeof value === "object" ? "an object" : String(value);
      warn(`OpenVFX: invalid profile.${field} value "${shown2}". Using the default.`);
    }
  }
  function profileStyle(game, def, styles) {
    const profile = game.profile;
    const gravity = game.gravity;
    let defaults;
    if (Number.isFinite(gravity) && !styles.some((s) => Number.isFinite(s?.gravity))) defaults = { gravity };
    if (!profile || !def.roles) return defaults;
    const hideOrnaments = profile.look === "real" || sizeClass(profile.size) === "tiny";
    if (!hideOrnaments && !profile.hideCues) return defaults;
    const roles = Object.entries(def.roles);
    if (!roles.length) return defaults;
    if (profile.look === "real" && !styles.some((s) => Number.isFinite(s?.saturation))) (defaults ??= {}).saturation = 0.85;
    const parts = /* @__PURE__ */ Object.create(null);
    for (const [name, role] of roles) {
      if (!(role === "ornament" && hideOrnaments || role === "cue" && profile.hideCues)) continue;
      if (styles.some((s) => typeof s?.parts?.[name]?.off === "boolean")) continue;
      parts[name] = { off: true };
      (defaults ??= {}).parts = parts;
    }
    return defaults;
  }
  function profileFallback(def, st, uses, density, reduced, sceneImage) {
    if (!st.profileHidden || !st.parts) return;
    const restore = [];
    let cue = false;
    for (const use of uses) {
      if (use.kind === "light" || use.empty || use.flash && !st.flash || reduced && (use.flash || use.warp)) continue;
      if (use.warp && !sceneImage && !use.fallbackShape) continue;
      const name = use.name;
      const part = name === void 0 ? void 0 : st.parts[name];
      if (part?.opacity === 0 || part?.size === 0) continue;
      if ((use.kind === "sprites" || use.kind === "field" || use.kind === "sim" || use.kind === "mesh") && (!density || part?.density === 0)) continue;
      if (!part?.off || name === void 0) return;
      if (!Object.hasOwn(st.profileHidden, name)) continue;
      if (def.roles?.[name] === "cue") cue = true;
      restore.push(name);
    }
    if (!restore.length) return;
    const parts = { ...st.parts };
    for (const name of restore) {
      if (!cue || def.roles?.[name] === "cue") parts[name] = { ...parts[name], off: false };
    }
    return { ...st, parts, profileHidden: void 0 };
  }

  // core/resolve.ts
  function resolveLook(theme, element, backdrop = "dark") {
    const rgb = {};
    const light = backdrop === "light";
    for (const role of ROLES) {
      rgb[role] = hex((light ? element?.onLight?.[role] : void 0) ?? element?.roles[role] ?? (light ? theme.onLight?.[role] : void 0) ?? theme.roles[role]);
    }
    return {
      theme,
      element,
      backdrop,
      rgb,
      sprites: { ...theme.sprites, ...element?.sprites ?? {} },
      edge: theme.edge,
      outline: theme.outline,
      glow: theme.glow * (backdrop === "light" ? 0.25 : 1),
      chunk: theme.chunk,
      solid: Math.min(1, Math.max(0, theme.solid ?? 0)),
      lift: element?.lift ?? 0,
      jitter: element?.jitter ?? 0,
      gravity: 1,
      wind: 0
    };
  }
  function healPalette(theme) {
    return {
      roles: { core: "#f2fff7", primary: theme.roles.good, secondary: "#2aa86b", accent: "#c8ffdc" },
      onLight: { core: "#146b3a", primary: theme.onLight?.good ?? theme.roles.good, secondary: "#127846", accent: "#3bb878" }
    };
  }
  function bonePalette(theme) {
    const drawn = drawnOf(theme);
    return {
      roles: { core: "#faf5ea", primary: "#eae1ce", secondary: "#8d7f70", accent: "#e2cc92" },
      onLight: drawn === "inked" ? { core: "#6e5e4b", primary: "#dbd0ba", secondary: "#847463", accent: "#caa248" } : drawn === "flat" ? { core: "#574b3d", primary: "#bcb09a", secondary: "#706253", accent: "#b48d3a" } : { core: "#463c31", primary: "#918371", secondary: "#5c5044", accent: "#a38542" }
    };
  }
  function snowPalette(theme) {
    const drawn = drawnOf(theme);
    return {
      roles: { core: "#f4f9ff", primary: "#e2eef8", secondary: "#8faec9", accent: "#cde2f5" },
      onLight: drawn === "inked" ? { core: "#355478", primary: "#bfd4e8", secondary: "#6b8eb2", accent: "#8cb2d6" } : drawn === "flat" ? { core: "#2c4868", primary: "#9bbad6", secondary: "#597ca0", accent: "#789fc4" } : { core: "#243c58", primary: "#6889ab", secondary: "#456485", accent: "#587da1" }
    };
  }
  function dustPalette(theme) {
    const drawn = drawnOf(theme);
    return {
      roles: { core: "#f4e9d2", primary: "#c9af87", secondary: "#80694c", accent: "#decba9" },
      onLight: drawn === "soft" ? { core: "#4f3e29", primary: "#8e7552", secondary: "#5e4b34", accent: "#a3885e" } : { core: "#4f3e29", primary: "#b59b74", secondary: "#6c563b", accent: "#c4ac84" }
    };
  }
  var MUD_PALETTE = {
    roles: { core: "#c4a686", primary: "#85603f", secondary: "#4f3622", accent: "#a67f58" },
    onLight: { core: "#3b2615", primary: "#6d4c2f", secondary: "#452e1b", accent: "#8a6440" }
  };
  var WOOD_PALETTE = {
    roles: { core: "#f0d8b0", primary: "#bd8449", secondary: "#6e4724", accent: "#d9aa6f" },
    onLight: { core: "#4f2f14", primary: "#8f5d2c", secondary: "#5c3818", accent: "#ab763c" }
  };
  var STONE_PALETTE = {
    roles: { core: "#e8e4dc", primary: "#a8a299", secondary: "#69645e", accent: "#c7c1b8" },
    onLight: { core: "#3f3c38", primary: "#78736c", secondary: "#524e49", accent: "#948e86" }
  };
  var LAVA_PALETTE = {
    roles: { core: "#fff0a6", primary: "#ff6a14", secondary: "#b81d0a", accent: "#ffb326" },
    onLight: { core: "#7a1600", primary: "#d94800", secondary: "#9c1406", accent: "#cc7a00" }
  };
  var FIRE_PALETTE = {
    roles: { core: "#fff3b0", primary: "#ff9a1f", secondary: "#ff4b14", accent: "#ffd23f", dark: "#4a1c12" },
    onLight: { core: "#c2330a", primary: "#d95b00", secondary: "#b82208", accent: "#c48400", dark: "#4a1c12" }
  };
  var SMOKE_PALETTE = {
    roles: { core: "#eae7e2", primary: "#b5b0aa", secondary: "#6d6965", accent: "#d1ccc5" },
    onLight: { core: "#3d3a37", primary: "#787470", secondary: "#524e4b", accent: "#918d88" }
  };
  var BLOOD_PALETTE = {
    roles: { core: "#ff8a8a", primary: "#d8102e", secondary: "#7a0012", accent: "#ff3a50" },
    onLight: { core: "#5a0010", primary: "#b8001e", secondary: "#7a0012", accent: "#d41a34" }
  };
  function goldPalette(theme) {
    return {
      roles: { core: "#fff5c2", primary: theme.roles.gold, secondary: "#b87a14", accent: "#ffe066" },
      onLight: { core: "#6e4400", primary: theme.onLight?.gold ?? "#b87d00", secondary: "#8a5808", accent: "#c48f12" }
    };
  }
  var NATURAL_CATEGORIES = /* @__PURE__ */ new Set([
    "death",
    "footstep",
    "smoke",
    "weather",
    "destruction",
    "liquid",
    "impact",
    "pickup",
    "jump",
    "dash",
    "spawn",
    "vehicle",
    "ambient"
  ]);
  var BUILTIN_THEMES = /* @__PURE__ */ new Set(["neon", "toon", "pixel", "cinematic", "ink", "storybook", "anime", "grim"]);
  var FIRE_EXPLOSION_CATEGORIES = /* @__PURE__ */ new Set([
    "ambient",
    "death",
    "destruction",
    "impact",
    "projectile",
    "vehicle"
  ]);
  var NON_FIRE_EXPLOSION_WORDS = new Set("energy plasma shockwave shockwaves underwater water ice frost snow blizzard poison toxic acid venom arcane void shadow dark holy divine radiant electric lightning sonic emp pulse kinetic magnetic gravity grav confetti heart hearts gold coin coins gravel dust smoke sand mud implosion nova paused seed petal petals flower crystal glass slime blood fireless".split(" "));
  var FIRE_EXPLOSION_WORDS = new Set("explosion explosions fireball grenade landmine napalm detonation nuke nuclear bomb molotov dynamite tnt warhead".split(" "));
  var FIRELESS_USE_RE = /\b(?:fireless|no\s+fire|without\s+fire)\b/i;
  var EXPLICIT_HUE_WORDS = new Set("red orange yellow green cyan blue violet purple pink magenta teal rainbow prismatic neon cyber hologram plasma arcane spectral ghost ghostly toxic acid poison cursed electric laser crystal emerald crimson amber ruby sapphire indigo jade cobalt turquoise".split(" "));
  var NATURAL_BONE_PART = /^(?:skull|skulls|bone|bones|backbones|loosebones|skeleton|cranium|ribcage)$/;
  function isFireExplosion(def) {
    const cat = def.category;
    if (cat !== "explosion" && !FIRE_EXPLOSION_CATEGORIES.has(cat)) return false;
    const dot2 = def.id.indexOf(".");
    const slug = dot2 >= 0 ? def.id.slice(dot2 + 1) : def.id;
    const words2 = `${slug} ${def.title ?? ""}`.toLowerCase().match(/[a-z]+/g) ?? [];
    if (words2.length === 0) return false;
    for (const w of words2) {
      if (EXPLICIT_HUE_WORDS.has(w) || NON_FIRE_EXPLOSION_WORDS.has(w)) return false;
    }
    if (typeof def.use === "string" && FIRELESS_USE_RE.test(def.use)) return false;
    if (cat === "explosion") return true;
    return words2.some((w) => FIRE_EXPLOSION_WORDS.has(w));
  }
  function naturalPaletteFor(def, theme) {
    if (BUILTIN_THEMES.has(theme.id) && isFireExplosion(def)) return FIRE_PALETTE;
    if (!NATURAL_CATEGORIES.has(def.category)) return null;
    const dot2 = def.id.indexOf(".");
    const slug = dot2 >= 0 ? def.id.slice(dot2 + 1) : def.id;
    const words2 = `${slug} ${def.title ?? ""}`.toLowerCase().match(/[a-z]+/g) ?? [];
    if (words2.length === 0) return null;
    const set2 = new Set(words2);
    for (const w of set2) if (EXPLICIT_HUE_WORDS.has(w)) return null;
    const has = (...keys2) => keys2.some((k) => set2.has(k));
    if (has("skull", "skulls", "bone", "bones", "skeleton", "skeletal", "ossuary", "cranium", "ribcage")) return bonePalette(theme);
    if (has("lava", "magma", "molten")) return LAVA_PALETTE;
    if (has("blood", "bloody", "bleed", "bleeding")) return BLOOD_PALETTE;
    if (has("snow", "snowfall", "snowflake", "snowflakes", "blizzard")) return snowPalette(theme);
    if (has("mud", "muddy")) return MUD_PALETTE;
    if (has("wood", "wooden", "timber", "plank", "planks", "bark", "splinter", "splinters", "sawdust")) return WOOD_PALETTE;
    if (has("dust", "dusty", "dirt", "sand", "sandy", "clay", "gravel", "grit")) return dustPalette(theme);
    if (has("stone", "stones", "rock", "rocks", "boulder", "boulders", "rubble", "pebble", "pebbles", "brick", "bricks", "concrete", "masonry")) return STONE_PALETTE;
    if (has("smoke", "smoky", "soot", "ash", "ashes", "steam", "steamy", "fog", "foggy", "mist", "misty", "poof")) return SMOKE_PALETTE;
    if (has("coin", "coins")) return goldPalette(theme);
    return null;
  }
  function naturalPartPalette(partName, theme) {
    if (!partName) return null;
    if (NATURAL_BONE_PART.test(partName.toLowerCase())) return bonePalette(theme);
    return null;
  }
  function applyPalette(look, palette) {
    const rgb = { ...look.rgb };
    const light = look.backdrop === "light";
    for (const role of ROLES) {
      const value = (light ? palette.onLight?.[role] : void 0) ?? palette.roles[role];
      if (value !== void 0) rgb[role] = hex(value);
    }
    return { ...look, rgb };
  }
  function isElement(e) {
    if (typeof e !== "object" || e === null) return false;
    const el = e;
    const number = (v) => v === void 0 || typeof v === "number" && Number.isFinite(v);
    const sound = el.sound;
    return typeof el.roles === "object" && el.roles !== null && number(el.lift) && number(el.jitter) && (sound === void 0 || typeof sound === "object" && sound !== null && number(sound.pitch));
  }
  function notElement(given, where, instead) {
    const what = typeof given === "string" ? `the name "${given}"` : Array.isArray(given) ? "a list" : `a ${typeof given}`;
    return `OpenVFX: the element given to ${where} is ${what}, not an element. Pass the object: one imported from elements/index.ts (fire, ice, earth and the rest) or one built with makeElement. Drawn ${instead}.`;
  }
  function view2d(yDown, groundSquash = 1) {
    const y = yDown ? -1 : 1;
    return { right: [1, 0, 0], up: [0, y, 0], normal: [0, 0, 1], groundX: [1, 0, 0], groundY: [0, y * groundSquash, 0], groundN: [0, 0, 1] };
  }
  var dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
  var finite = (v, fallback) => typeof v === "number" && Number.isFinite(v) ? v : fallback;
  function resolveParams(def, own, bound) {
    const params = {};
    for (const name in def.params) {
      const spec = def.params[name];
      if (!spec) continue;
      const raw = own?.[name] ?? bound?.[name] ?? spec.default;
      params[name] = Math.min(spec.max, Math.max(spec.min, Number.isFinite(raw) ? raw : spec.default));
    }
    return params;
  }
  function resolveIntensity(own, bound) {
    return Math.min(3, Math.max(0.25, finite(own, 1) * finite(bound, 1)));
  }
  function withVariants(def, styles, warn) {
    const list = [...styles];
    const from = variantAt(list);
    if (from >= 0) {
      const presets = [];
      for (const named of variantNames(list[from])) {
        const preset2 = def.variants && Object.hasOwn(def.variants, named) ? def.variants[named] : void 0;
        if (preset2) presets.push(preset2);
        else if (warn) {
          const have = Object.keys(def.variants ?? {});
          warn(`OpenVFX: effect "${def.id}" has no variant "${named}"${have.length > 0 ? ` (it has: ${have.join(", ")})` : ""}. Played without it.`);
        }
      }
      list.splice(from, 0, ...presets);
    }
    return list;
  }
  function resolveStyle(def, styles, warn, game) {
    const list = withVariants(def, styles, warn);
    let at2 = list.length - 1;
    let take = null;
    for (; at2 >= 0; at2 -= 1) {
      take = varyOf(list[at2]?.vary);
      if (take) break;
    }
    if (take) list.splice(at2, 0, { params: varied(def, take.seed, take.amount, mergeStyles(list.slice(0, at2)).params) });
    for (const [i, style] of list.entries()) {
      const parts = style?.parts;
      if (!parts || typeof parts !== "object") continue;
      const selectors = Object.keys(parts).filter((key) => key.startsWith("@"));
      if (!selectors.length) continue;
      const expanded = { ...parts };
      for (const key of selectors) {
        delete expanded[key];
        if (!PART_ROLES.some((role) => key === `@${role}`)) {
          warn(`OpenVFX: unknown part role "${key}". Use @${PART_ROLES.join(", @")}. Ignored.`);
        }
      }
      for (const [name, role] of Object.entries(def.roles ?? {})) {
        const key = `@${role}`;
        if (Object.hasOwn(parts, key) && !Object.hasOwn(parts, name)) {
          const part = parts[key];
          if (part) expanded[name] = part;
        }
      }
      list[i] = { ...style, parts: Object.keys(expanded).length ? expanded : void 0 };
    }
    const off2 = objectsOff(def, list);
    if (off2) list.push(off2);
    if (game && (game.profile || game.gravity !== void 0)) {
      const defaults = profileStyle(game, def, list);
      if (defaults) {
        const style = mergeStyles([defaults, ...list]);
        if (defaults.parts) style.profileHidden = defaults.parts;
        return style;
      }
    }
    return mergeStyles(list);
  }
  function objectsWanted(styles) {
    for (let i = styles.length - 1; i >= 0; i -= 1) {
      const v = styles[i]?.objects;
      if (typeof v === "boolean") return v;
    }
    return true;
  }
  function objectsOff(def, styles) {
    const names2 = Array.isArray(def.objects) ? def.objects.filter((n) => typeof n === "string" && n !== "") : [];
    if (names2.length === 0 || objectsWanted(styles)) return null;
    return { parts: Object.fromEntries(names2.map((n) => [n, { off: true }])) };
  }
  function sharedChain(shared) {
    const chain = [];
    for (let s = shared; typeof s === "object" && s !== null && chain.length < 16; s = s.shared) chain.unshift(s);
    return chain;
  }
  function varyOf(v) {
    if (typeof v === "number") return Number.isFinite(v) ? { seed: v, amount: 0.5 } : null;
    if (typeof v !== "object" || v === null) return null;
    const { seed, amount } = v;
    return typeof seed === "number" && Number.isFinite(seed) ? { seed, amount: clamp01(finite(amount, 0.5)) } : null;
  }
  function varied(def, seed, amount, base) {
    const out = {};
    for (const name of Object.keys(def.params)) {
      const spec = def.params[name];
      if (!spec) continue;
      let named = 2166136261;
      for (let i = 0; i < name.length; i += 1) named = Math.imul(named ^ name.charCodeAt(i), 16777619);
      const given = base?.[name];
      const from = typeof given === "number" && Number.isFinite(given) ? Math.min(spec.max, Math.max(spec.min, given)) : spec.default;
      out[name] = from + (spec.min + (spec.max - spec.min) * hash01(seed, named, 31339) - from) * amount;
    }
    return out;
  }
  var BINDING_KEYS = { ...PLAY_KEYS, effect: true };
  var PART_KEYS = {
    off: true,
    depthLayout: true,
    particles3d: true,
    volumetric: true,
    colors: true,
    size: true,
    opacity: true,
    glow: true,
    density: true,
    hue: true,
    saturation: true,
    brightness: true,
    delay: true,
    speed: true,
    offset: true,
    rotation: true,
    stretch: true,
    sprite: true,
    blend: true
  };
  var OTHER_NAMES = {
    color: "colors",
    colour: "colors",
    colours: "colors",
    tint: "colors",
    alpha: "opacity",
    angle: "rotation",
    loudness: "volume",
    hidden: "off",
    visible: "off",
    picture: "sprite",
    image: "sprite",
    shape: "sprite",
    duration: "speed",
    amount: "density"
  };
  function recoverMisplacedParams(def, style, warnOnce, isBinding = false) {
    if (!style || typeof style !== "object" || !def.params || typeof def.params !== "object") return style;
    const known = isBinding ? BINDING_KEYS : PLAY_KEYS;
    let copy = null;
    let nextParams = null;
    const explicitParams = style.params && typeof style.params === "object" ? style.params : void 0;
    for (const key of Object.keys(style)) {
      if (Object.hasOwn(known, key) || !Object.hasOwn(def.params, key)) continue;
      if (copy === null) copy = { ...style };
      delete copy[key];
      const val = style[key];
      const hasExplicit = explicitParams !== void 0 && Object.hasOwn(explicitParams, key);
      if (typeof val === "number" && Number.isFinite(val)) {
        if (hasExplicit) {
          warnOnce(
            `misplaced:${def.id}:${key}`,
            `[OpenVFX] "${def.id}": "${key}" is an effect param, not a top-level play option; ignored because params.${key} was also passed. Pass { params: { ${key}: ${explicitParams[key]} } }.`
          );
        } else {
          nextParams ??= { ...explicitParams ?? {} };
          nextParams[key] = val;
          warnOnce(
            `misplaced:${def.id}:${key}`,
            `[OpenVFX] "${def.id}": "${key}" is an effect param, not a top-level play option; applied as params.${key}. Pass { params: { ${key}: ${val} } }.`
          );
        }
      } else {
        warnOnce(
          `misplaced:${def.id}:${key}`,
          `[OpenVFX] "${def.id}": "${key}" is an effect param, not a top-level play option (expected a finite number). Pass { params: { ${key}: <number> } }.`
        );
      }
    }
    if (!copy) return style;
    if (nextParams) copy.params = nextParams;
    return copy;
  }
  function edits(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i += 1) {
      const next = [i];
      for (let j = 1; j <= b.length; j += 1) next[j] = Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length] ?? 0;
  }
  function checkKeys(given, known, where, warn) {
    for (const key of Object.keys(given)) {
      if (Object.hasOwn(known, key)) continue;
      const low = key.toLowerCase();
      const other = OTHER_NAMES[low];
      const names2 = Object.keys(known);
      const meant = other !== void 0 && Object.hasOwn(known, other) ? other : names2.find((n) => n.toLowerCase() === low) ?? names2.find((n) => edits(n.toLowerCase(), low) <= (low.length > 4 ? 2 : 1));
      warn(`OpenVFX: "${key}" is not an option of ${where}.${meant ? ` Did you mean "${meant}"?` : ""} Ignored.`);
    }
  }
  function checkParams(def, styles, warn, bound) {
    for (const s of styles) {
      if (!s || typeof s !== "object") continue;
      checkKeys(s, s === bound ? BINDING_KEYS : PLAY_KEYS, `a play of "${def.id}"`, warn);
      if (s.parts && typeof s.parts === "object") {
        for (const [name, part] of Object.entries(s.parts)) {
          if (part && typeof part === "object") checkKeys(part, PART_KEYS, `part "${name}" of "${def.id}"`, warn);
        }
      }
      if (!s.params || typeof s.params !== "object") continue;
      for (const name of Object.keys(s.params)) {
        if (!Object.hasOwn(def.params, name)) warn(`OpenVFX: effect "${def.id}" has no parameter "${name}" (it has: ${Object.keys(def.params).join(", ") || "none"}). Ignored.`);
      }
    }
  }
  function restyled(own, changes) {
    const next = { ...own, ...changes };
    const hasRadiusPx = typeof changes.radiusPx === "number" && Number.isFinite(changes.radiusPx) && changes.radiusPx > 0;
    const hasRadius = typeof changes.radius === "number" && Number.isFinite(changes.radius) && changes.radius > 0;
    if (hasRadiusPx || hasRadius) {
      if (!Object.hasOwn(changes, "scale")) delete next.scale;
      if (hasRadiusPx && !hasRadius) delete next.radius;
      if (hasRadius && !hasRadiusPx) delete next.radiusPx;
    }
    if (changes.params && typeof changes.params === "object") next.params = { ...own.params ?? {}, ...changes.params };
    if (changes.parts && typeof changes.parts === "object") {
      const parts = { ...own.parts ?? {} };
      for (const name of Object.keys(changes.parts)) {
        const part = changes.parts[name];
        if (part && typeof part === "object") parts[name] = { ...parts[name] ?? {}, ...part };
      }
      next.parts = parts;
    }
    return next;
  }
  var LIVE = /* @__PURE__ */ new Set([
    "level",
    "opacity",
    "light",
    "scale",
    "radiusPx",
    "radius",
    "stretch",
    "mirror",
    "spin",
    "order",
    "shake",
    "zoom",
    "hitstop",
    "volume",
    "pitch",
    "sounds",
    "clip",
    "speed",
    "delay",
    "reverse",
    "repeat"
  ]);
  function needsBuild(changes, floor) {
    for (const key of Object.keys(changes)) {
      if (!LIVE.has(key) || floor && (key === "scale" || key === "radiusPx" || key === "radius" || key === "stretch")) return true;
    }
    return false;
  }
  function keepsSims(changes) {
    if ("density" in changes || "intensity" in changes || "params" in changes || "variant" in changes || "vary" in changes || "reduced" in changes) return false;
    if ("objects" in changes) return false;
    for (const part of Object.values(changes.parts ?? {})) {
      if (part && ("density" in part || "off" in part || "speed" in part || "delay" in part)) return false;
    }
    return true;
  }
  function floorIn(st, unit2) {
    const f = st.floor;
    if (!f) return null;
    return { y: f.y / (unit2 * (st.stretch?.[1] ?? 1)), bounce: f.bounce, friction: f.friction };
  }
  function clipArea(st) {
    const clip = st.clip;
    if (!clip) return null;
    const soft = Math.max(0, finite(clip.soft, 0));
    const invert = clip.invert === true;
    const b = clip.box;
    if (b && b[2] > 0 && b[3] > 0) {
      const area = { circle: false, cx: b[0] + b[2] / 2, cy: b[1] + b[3] / 2, hx: b[2] / 2, hy: b[3] / 2, soft, invert };
      if (isPicture(clip.mask)) area.mask = clip.mask;
      return area;
    }
    const c = clip.circle;
    return c && c[2] > 0 ? { circle: true, cx: c[0], cy: c[1], hx: c[2], hy: c[2], soft, invert } : null;
  }

  // core/compose.ts
  var PLACING = ["x", "y", "z", "rotation", "direction", "target", "element", "seed", "text", "follow", "surfaceNormal", "offset"];
  var DEAD = { id: 0, alive: false, stop() {
  }, kill() {
  }, moveTo() {
  }, aim() {
  }, set() {
  }, style() {
  } };
  var CONTACT2 = /* @__PURE__ */ Symbol("shared surface");
  function claimSurface(o) {
    const contact2 = o[CONTACT2];
    if (!contact2) return true;
    if (contact2.used) return false;
    contact2.used = true;
    return true;
  }
  var Group = class {
    members;
    offsets;
    constructor(members = [], offsets) {
      this.members = members;
      this.offsets = offsets;
    }
    /** Steps of a sequence that have not started yet. */
    waiting = 0;
    /** stop() or kill() was called: nothing more starts. */
    off = false;
    contact;
    changes = null;
    place = null;
    aimed = null;
    inputs = /* @__PURE__ */ new Map();
    /** The id of its first effect, 0 before any has started. */
    get id() {
      return this.members[0]?.id ?? 0;
    }
    get alive() {
      return !this.off && this.waiting > 0 || this.members.some((m) => m.alive);
    }
    stop() {
      this.off = true;
      for (const m of this.members) m.stop();
    }
    kill() {
      this.off = true;
      for (const m of this.members) m.kill();
    }
    moveTo(x, y, z = 0) {
      if (!num(x) || !num(y)) return;
      this.place = [x, y, num(z) ? z : 0];
      for (let i = 0; i < this.members.length; i++) {
        const d = this.offsets?.[i];
        this.members[i]?.moveTo(d ? x + d[0] : x, d ? y + d[1] : y, z);
      }
    }
    aim(x, y, z = 0) {
      if (!num(x) || !num(y)) return;
      this.aimed = [x, y, num(z) ? z : 0];
      for (const m of this.members) m.aim(x, y, z);
    }
    set(name, value) {
      if (!num(value)) return;
      this.inputs.set(name, value);
      for (const m of this.members) m.set(name, value);
    }
    style(changes) {
      if (typeof changes !== "object" || changes === null) return;
      this.changes = restyled(this.changes ?? {}, changes);
      for (const m of this.members) m.style(changes);
    }
    /**
     * Play one step: the shared options under its own, with whatever the group was told since it began. `lead`: seconds
     * to wait before it starts, added to its own delay (null leaves its delay as the styles give it).
     */
    start(vfx, step, shared, lead, on) {
      const { effect, event, after: _after, ...own } = step;
      let o = { ...own, shared };
      if (own.surface === void 0 && shared.surface !== void 0) {
        o.surface = shared.surface;
        o[CONTACT2] = shared[CONTACT2] ?? (this.contact ??= { used: false });
      }
      for (const key of PLACING) {
        if (o[key] === void 0 && shared[key] !== void 0) o[key] = shared[key];
      }
      if (lead !== null) o.delay = lead + playDelay(own.delay);
      if (this.changes) o = restyled(o, this.changes);
      if (this.place) {
        o.x = this.place[0];
        o.y = this.place[1];
        o.z = this.place[2];
      }
      if (this.aimed) o.target = this.aimed;
      o.onEnd = () => {
        try {
          own.onEnd?.();
        } finally {
          on.end();
        }
      };
      o.onSignal = (name) => {
        try {
          own.onSignal?.(name);
          shared.onSignal?.(name);
        } finally {
          on.signal?.(name);
        }
      };
      const h = effect !== void 0 ? vfx.play(effect, o) : typeof event === "string" ? vfx.cue(event, o) : DEAD;
      if (h.alive) {
        this.members.push(h);
        for (const [name, value] of this.inputs) h.set(name, value);
      }
      return h;
    }
  };
  function compose(vfx, steps, shared = {}) {
    const group = new Group();
    let left = steps.length;
    for (const step of steps) {
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        left -= 1;
        if (left === 0) shared.onEnd?.();
      };
      const h = group.start(vfx, step, shared, null, { end });
      if (!h.alive && !done) {
        done = true;
        left -= 1;
      }
    }
    return group;
  }
  function sequence(vfx, steps, shared = {}) {
    const group = new Group();
    group.waiting = steps.length;
    const run = (i, lead) => {
      const step = steps[i];
      if (!step || group.off) {
        group.waiting = 0;
        return;
      }
      group.waiting = steps.length - i - 1;
      const next = steps[i + 1];
      const wait = next ? next.after ?? "end" : "end";
      let gone = false;
      const go = () => {
        if (gone) return;
        gone = true;
        if (next) run(i + 1, 0);
        else shared.onEnd?.();
      };
      const h = group.start(vfx, step, shared, lead, {
        // A step that ends before the signal the next one waits for still hands on, so a chain is never left hanging.
        end: go,
        signal: typeof wait === "string" && wait !== "end" ? (name) => {
          if (name === wait) go();
        } : void 0
      });
      if (next !== void 0 && num(wait)) {
        gone = true;
        run(i + 1, lead + playDelay(step.delay) + Math.max(0, wait));
      } else if (!h.alive && next) go();
    };
    run(0, playDelay(shared.delay));
    return group;
  }
  var COMBO = /* @__PURE__ */ Symbol("combo");
  var Groups = class {
    live = [];
    keep(h) {
      if (this.live.length >= 64) this.live = this.live.filter((g) => g.alive);
      this.live.push(h);
      return h;
    }
    end() {
      for (const g of this.live.splice(0)) g.kill();
    }
    /** One row of ordinary plays. Only the admitted copies count towards the group's single completion. */
    repeat(o, spec, seed, start) {
      const members = [];
      const offsets = [];
      const row = new Group(members, offsets);
      let left = spec.count;
      const end = () => {
        if (--left === 0 && typeof o.onEnd === "function") o.onEnd();
      };
      let follow = typeof o.follow === "function" ? o.follow : void 0;
      let at2;
      for (let i = 0; i < spec.count; i++) {
        const dx = i * spec.offset[0];
        const dy = i * spec.offset[1];
        const index = members.length;
        const copy = {
          ...o,
          x: (num(o.x) ? o.x : 0) + dx,
          y: (num(o.y) ? o.y : 0) + dy,
          seed: i === 0 ? seed : hash(seed, i),
          onEnd: end
        };
        if (follow) copy.follow = () => {
          if (!follow) return null;
          if (members.findIndex((m) => m.alive) === index) {
            try {
              at2 = follow.call(o);
            } catch (error) {
              follow = void 0;
              throw error;
            }
          }
          return at2 && [at2[0] + dx, at2[1] + dy, at2[2]];
        };
        const h = start(copy, { row, lag: i * spec.delay });
        if (!h.alive) {
          left--;
          continue;
        }
        members.push(h);
        offsets.push([dx, dy]);
      }
      return members.length ? this.keep(row) : DEAD;
    }
    /**
     * Play a combo as one (VfxOptions.combos): its steps together or in turn, under its style, then the game's style
     * for its name, the event binding's, a group's shared style and the play's own options, each laid over the one
     * before as the styles of a single effect are (numbers multiply). Null, with a warning, when the combo is inside itself.
     */
    play(vfx, name, combo, game, o, bound, warn) {
      const { hold: _hold, ...binding } = bound ?? {};
      const { shared: outer, ...own } = o;
      const over = sharedChain(outer);
      if (over.some((s) => s[COMBO] === name)) {
        warn(`OpenVFX: combo "${name}" plays itself. Not played.`);
        return null;
      }
      let shared = {};
      for (const s of [combo.style, game, binding, ...over, own]) {
        if (typeof s === "object" && s !== null) shared = { ...s, shared };
      }
      for (const s of sharedChain(shared)) {
        if (num(s.delay)) shared.delay = playDelay(s.delay);
        for (const key of PLACING) {
          if (s[key] !== void 0) shared[key] = s[key];
        }
        if (s.surface !== void 0) {
          shared.surface = s.surface;
          if (s[CONTACT2] !== void 0) shared[CONTACT2] = s[CONTACT2];
        }
      }
      shared[COMBO] = name;
      return this.keep((combo.chain === true ? sequence : compose)(vfx, Array.isArray(combo.steps) ? combo.steps : [], shared));
    }
  };

  // core/role-data.ts
  var roleData = {};

  // core/kind-data.ts
  var kindData = {};

  // core/define.ts
  var CATEGORIES = [
    "impact",
    "explosion",
    "slash",
    "projectile",
    "muzzle",
    "beam",
    "pickup",
    "reward",
    "heal",
    "buff",
    "debuff",
    "shield",
    "aura",
    "spawn",
    "death",
    "portal",
    "teleport",
    "summon",
    "charge",
    "dash",
    "jump",
    "footstep",
    "trail",
    "fire",
    "smoke",
    "water",
    "ice",
    "lightning",
    "wind",
    "earth",
    "poison",
    "holy",
    "shadow",
    "arcane",
    "nature",
    "weather",
    "ambient",
    "light",
    "screen",
    "transition",
    "ui",
    "text",
    "status",
    "celebration",
    "vehicle",
    "destruction",
    "liquid",
    "energy",
    "tech",
    "cosmic",
    "signature"
  ];
  var TIMINGS = ["once", "loop", "sustained", "reactive", "transition"];
  var MAX_FADE = 10;
  var ID = /^[a-z]+\.[a-z0-9]+(-[a-z0-9]+)*$/;
  function effectProblems(def) {
    const problems = [];
    const need2 = (ok, message) => {
      if (!ok) problems.push(message);
    };
    need2(ID.test(def.id), 'id must look like "category.kebab-name"');
    need2(def.id.split(".")[0] === def.category, "id must start with its category");
    need2(CATEGORIES.includes(def.category), `category "${def.category}" is not in CATEGORIES`);
    need2(def.title.length >= 3 && def.title.length <= 40, "title must be 3 to 40 characters");
    need2(def.use.length >= 30 && def.use.length <= 240, '"use" must be one sentence of 30 to 240 characters');
    need2(def.find.en.length >= 3, "find.en needs at least three search phrases");
    need2(def.find.zh.length >= 2, "find.zh needs at least two search phrases");
    need2(TIMINGS.includes(def.timing), "timing is not one of the five modes");
    need2(def.duration > 0 && def.duration <= 30, "duration must be between 0 and 30 seconds");
    need2(def.peakAgeSec === void 0 || typeof def.peakAgeSec === "number" && Number.isFinite(def.peakAgeSec) && def.peakAgeSec >= 0 && def.peakAgeSec <= def.duration, "peakAgeSec must be between 0 and duration");
    need2(def.extent > 0 && def.extent <= 40, "extent must be between 0 and 40 units");
    need2(def.extentMax === void 0 || def.extentMax >= def.extent && def.extentMax <= 40, "extentMax must be at least extent and at most 40 units");
    const cyclic = def.timing === "loop" || def.timing === "sustained" || def.timing === "reactive";
    need2(!cyclic || def.release !== void 0 && def.release > 0, "loop, sustained and reactive effects need a release time");
    need2(def.release === void 0 || def.release > 0 && def.release <= MAX_FADE, `release must be more than 0 and at most ${MAX_FADE} seconds`);
    need2(def.attack === void 0 || def.attack >= 0 && def.attack <= MAX_FADE, `attack must be between 0 and ${MAX_FADE} seconds`);
    const variants = Object.keys(def.variants ?? {});
    need2(variants.length <= 12, "at most 12 variants");
    for (const name of variants) {
      const v = def.variants?.[name];
      need2(/^[a-z][a-zA-Z0-9]*$/.test(name), `variant "${name}" must be camelCase`);
      need2(typeof v?.about === "string" && v.about.length >= 8, `variant "${name}" needs an "about" sentence`);
      need2(v?.variant === void 0, `variant "${name}" cannot name another variant`);
    }
    need2(def.kind === void 0 || typeof def.kind === "string" && /^[a-z][a-z0-9]*$/.test(def.kind), 'kind must be a kind id such as "glow" (kinds/<kind>.json)');
    const objects = def.objects;
    need2(
      objects === void 0 || Array.isArray(objects) && objects.every((n) => typeof n === "string" && /^[a-z][a-zA-Z0-9]*$/.test(n)) && new Set(objects).size === objects.length,
      "objects must be a list of distinct part names"
    );
    const aliases = def.aliases;
    need2(
      aliases === void 0 || Array.isArray(aliases) && aliases.every((a) => typeof a === "string" && ID.test(a) && a !== def.id) && new Set(aliases).size === aliases.length,
      'aliases must be distinct former ids like "category.kebab-name", other than the id'
    );
    if (def.aliasVariants !== void 0) need2(
      !!def.aliasVariants && typeof def.aliasVariants === "object" && !Array.isArray(def.aliasVariants) && Object.entries(def.aliasVariants).every(([id, name]) => Array.isArray(aliases) && aliases.includes(id) && variants.includes(name)),
      "aliasVariants must map former ids to declared variants"
    );
    const names2 = Object.keys(def.params);
    need2(names2.length <= 24, "at most 24 parameters");
    for (const name of names2) {
      const p = def.params[name];
      if (!p) continue;
      need2(/^[a-z][a-zA-Z0-9]*$/.test(name), `parameter "${name}" must be camelCase`);
      need2(p.min < p.max && p.default >= p.min && p.default <= p.max, `parameter "${name}" needs min < max and a default in range`);
      need2(p.about.length >= 8, `parameter "${name}" needs a description`);
    }
    return problems;
  }
  var registered = /* @__PURE__ */ new WeakMap();
  var tagged = /* @__PURE__ */ new WeakMap();
  function reachKind(def) {
    return def.kind ?? tagged.get(def) ?? kindData[def.id];
  }
  function defineEffect(def) {
    const plain = def;
    if (!SLIM_RUNTIME) {
      const problems = effectProblems(plain);
      if (problems.length > 0) throw new Error(`Effect "${def.id}": ${problems.join("; ")}`);
    }
    if (Object.isExtensible(plain) && !Object.hasOwn(plain, "roles")) {
      Object.defineProperty(plain, "roles", { get: () => registered.get(plain) ?? roleData[plain.id] });
    }
    return Object.freeze(plain);
  }
  function effectsById(defs) {
    const byId = /* @__PURE__ */ new Map();
    for (const def of defs) byId.set(def.id, def);
    const live = new Set(byId.keys());
    for (const def of defs) {
      for (const alias of Array.isArray(def.aliases) ? def.aliases : []) {
        if (typeof alias === "string" && !live.has(alias) && !byId.has(alias)) byId.set(alias, def);
      }
    }
    return byId;
  }
  function defineShape(def) {
    if (!SLIM_RUNTIME) {
      if (!/^[a-z][a-z0-9-]*$/.test(def.name)) throw new Error(`Shape "${def.name}": name must be kebab case`);
      if (Object.keys(def.params).length > 16) throw new Error(`Shape "${def.name}": at most 16 parameters`);
      if (!def.glsl.includes(def.warp ? "vec2 warp(" : "vec4 shape(")) {
        throw new Error(`Shape "${def.name}": glsl must define ${def.warp ? "vec2 warp(vec2 uv)" : "vec4 shape(vec2 uv)"}`);
      }
    }
    return Object.freeze(def);
  }

  // core/part.ts
  function floorView(view) {
    return SLIM_2D ? false : view.groundN[0] !== view.normal[0] || view.groundN[1] !== view.normal[1] || view.groundN[2] !== view.normal[2] || view.groundY[2] === -1;
  }
  function spatialDepth({ frame, view }) {
    return SLIM_2D ? false : frame.spatialRibbons ?? (!frame.flatParticles && floorView(view));
  }
  var NO_MODS = { size: 1, opacity: 1, density: 1, delay: 0, rate: 1, tf: null };
  function modsOf(p) {
    const moved = p.dx !== 0 || p.dy !== 0 || p.rot !== 0 || p.sx !== 1 || p.sy !== 1;
    return {
      size: p.size,
      opacity: p.opacity,
      density: p.density,
      delay: p.delay,
      rate: p.speed,
      tf: moved ? { dx: p.dx, dy: p.dy, rot: p.rot, sx: p.sx, sy: p.sy } : null
    };
  }
  function placed(run, ground, flat, m, upright2 = false) {
    const pl = run.place(ground, flat, upright2);
    const t = m.tf;
    return t ? pl.shift(t.dx, t.dy, t.rot, t.sx, t.sy) : pl;
  }
  var SPRITE_SHAPES = new Map(MARK_SHAPES.map((name, i) => [name, i]));
  function markShape(sprite, look) {
    if (typeof look.mark === "string") return look.mark;
    return sprite === "spark" || sprite === "mote" || sprite === "puff" || sprite === "shard" || sprite === "flare" ? look.sprites[sprite] : sprite;
  }
  function pictureOf(sprite, look) {
    if (look.mark !== void 0) return typeof look.mark === "string" ? null : look.mark;
    const pics = look.pictures;
    return pics && Object.hasOwn(pics, sprite) ? pics[sprite] ?? null : null;
  }
  var positive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
  function pictureAspect(p) {
    const r = p.region;
    if (r && positive(r[2]) && positive(r[3])) return r[2] / r[3];
    const im = typeof p.image === "object" && p.image !== null ? p.image : {};
    const w = positive(im.naturalWidth) ? im.naturalWidth : im.width;
    const h = positive(im.naturalHeight) ? im.naturalHeight : im.height;
    if (positive(w) && positive(h)) return w / h;
    return positive(p.aspect) ? p.aspect : 1;
  }
  function pictureMark(pic, sheet) {
    return { shape: PICTURE_MARK, param: pic.tint === true ? 1 : 0, aspect: sheet ? pictureAspect(pic) * sheet.rows / sheet.columns : pictureAspect(pic) };
  }
  function uprightRot(pl, view) {
    const r = view.right;
    const u = view.up;
    const xa = pl.fxx * r[0] + pl.fxy * r[1] + pl.fxz * r[2];
    const xb = pl.fxx * u[0] + pl.fxy * u[1] + pl.fxz * u[2];
    const ya = pl.fyx * r[0] + pl.fyy * r[1] + pl.fyz * r[2];
    const yb = pl.fyx * u[0] + pl.fyy * u[1] + pl.fyz * u[2];
    const turn = Math.atan2(xb, xa);
    return xa * yb - xb * ya < 0 ? turn : -turn;
  }
  var addOf = (look, own) => look.blend === void 0 ? own : look.blend === "add" ? 1 : 0;
  function dressed(layer, look) {
    const blend = look.blend === "multiply" || look.blend === "screen" ? look.blend : null;
    if (!blend) return layer;
    const out = {
      draw(run) {
        const f = run.frame;
        const before = f.blend;
        const from = f.items.length;
        f.blend = blend;
        try {
          layer.draw(run);
        } finally {
          f.blend = before;
        }
        for (let i = from; i < f.items.length; i += 1) {
          const item = f.items[i];
          if (item && (item.kind === "shape" || item.kind === "text")) item.blend = blend;
        }
      }
    };
    if (layer.mem) out.mem = layer.mem;
    if (layer.particles) out.particles = layer.particles;
    return out;
  }
  var PEAK_STEPS = 128;
  var LINE_SOLID = 0.5;
  function flatLevel(level, line) {
    const l = Math.min(1, level);
    if (!(l > 3e-3 && l < 1)) return { a: 1, size: 1, thin: 1 };
    return line ? { a: 1 / l, size: 1, thin: Math.min(1, l / LINE_SOLID) } : { a: 1 / l, size: Math.sqrt(l), thin: 1 };
  }
  function flatShape(shape, alpha) {
    const name = shape.thin ?? "width";
    const slot = name === "" ? -1 : Object.keys(shape.params).indexOf(name);
    let peak = at(alpha, 0, 1);
    if (typeof alpha === "function") for (let i = 1; i <= PEAK_STEPS; i += 1) peak = Math.max(peak, alpha(i / PEAK_STEPS));
    peak = peak > 0 ? Math.min(1, peak) : 1;
    const thick = slot >= 0 && slot < 16 ? slot : -1;
    return { slot: thick, peak, ...flatLevel(peak, thick >= 0) };
  }
  var THIN_GONE = 0.5;
  var FLAT = { a: 1, thin: 1, size: 1 };
  function flatFade(f, solid, fade2) {
    FLAT.a = f.a;
    FLAT.thin = f.thin;
    FLAT.size = f.size;
    if (!(fade2 > 3e-3 && fade2 < 1)) return;
    FLAT.a *= fade2 ** -solid;
    if (f.slot < 0) FLAT.size *= fade2 ** (solid * 0.5);
    else if (fade2 ** solid < THIN_GONE) FLAT.a = 0;
    else FLAT.thin = Math.max(1e-4, FLAT.thin * fade2 ** solid);
  }
  var FLIGHT2 = { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, landed: false, since: 0 };
  function dragTerms(drag, t, out = { d: 0, g: 0, decay: 1 }) {
    if (drag > 1e-4 && t !== 0) {
      const decay = Math.exp(-drag * t);
      const d = (1 - decay) / drag;
      out.d = d;
      out.g = (t - d) / drag;
      out.decay = decay;
    } else {
      out.d = t === 0 ? 0 : t;
      out.g = 0.5 * t * t;
      out.decay = 1;
    }
    return out;
  }
  var FLY_DRAG = { d: 0, g: 0, decay: 1 };
  var HEIGHT_DRAG = { d: 0, g: 0, decay: 1 };
  var BOUNCE_DRAG = { d: 0, g: 0, decay: 1 };
  function fly(x0, y0, vx, vy, gx, gy, drag, t) {
    const { d, g, decay } = dragTerms(drag, t, FLY_DRAG);
    FLIGHT2.x = x0 + vx * d + gx * g;
    FLIGHT2.y = y0 + vy * d + gy * g;
    FLIGHT2.vx = vx * decay + gx * d;
    FLIGHT2.vy = vy * decay + gy * d;
  }
  function height(y0, vy, gy, drag, t) {
    const { d, g } = dragTerms(drag, t, HEIGHT_DRAG);
    return y0 + vy * d + gy * g;
  }
  function landing(y0, vy, gy, drag, span, floor, spatial = false) {
    let hi = span;
    if (!SLIM_2D && spatial && drag <= 1e-4) {
      const h = y0 - floor, det = vy * vy - 2 * gy * h;
      if (det < 0 || vy >= 0 && gy >= 0) return -1;
      const speed = Math.sqrt(det);
      const hit = vy < 0 ? 2 * h / (speed - vy) : (vy + speed) / -gy;
      return hit <= span ? hit : -1;
    }
    if (height(y0, vy, gy, drag, span) >= floor) {
      if (!(gy > 0 && vy < 0)) return -1;
      const low = drag > 1e-4 ? Math.log(1 - vy * drag / gy) / drag : -vy / gy;
      if (!(low > 0 && low < span) || height(y0, vy, gy, drag, low) >= floor) return -1;
      hi = low;
    } else if (!SLIM_2D && spatial) {
      if (gy > 0 && vy < 0) hi = Math.log(1 - vy * drag / gy) / drag;
      else {
        hi = 0.125;
        while (hi < span && height(y0, vy, gy, drag, hi) >= floor) hi *= 2;
      }
    }
    let lo = 0;
    for (let i = 0; i < 32; i += 1) {
      const mid = (lo + hi) / 2;
      if (height(y0, vy, gy, drag, mid) >= floor) lo = mid;
      else hi = mid;
    }
    return hi;
  }
  var MAX_BOUNCES = 6;
  function bounced(x0, y0, vx, vy, gx, gy, drag, age, floor, z = 0, vz = 0, dragZ = drag) {
    FLIGHT2.landed = false;
    FLIGHT2.since = 0;
    let rest = age;
    for (let n = 0; ; n += 1) {
      const hit = y0 >= floor.y ? landing(y0, vy, gy, drag, rest, floor.y, !SLIM_2D && floor.limit !== void 0) : -1;
      if (!SLIM_2D && floor.limit !== void 0) {
        const { d, decay } = dragTerms(dragZ, hit < 0 ? rest : hit, BOUNCE_DRAG);
        z += vz * d;
        FLIGHT2.z = z;
        FLIGHT2.vz = vz * decay;
        vz = FLIGHT2.vz * (1 - floor.friction);
      }
      if (hit < 0) {
        fly(x0, y0, vx, vy, gx, gy, drag, rest);
        return;
      }
      fly(x0, y0, vx, vy, gx, gy, drag, hit);
      x0 = FLIGHT2.x;
      y0 = floor.y;
      vx = FLIGHT2.vx * (1 - floor.friction);
      vy = Math.max(0, -FLIGHT2.vy) * floor.bounce;
      rest -= hit;
      if (n >= Math.abs(floor.limit ?? MAX_BOUNCES) || gy < 0 && vy * vy < 4e-3 * -gy) {
        FLIGHT2.landed = true;
        FLIGHT2.since = rest;
        FLIGHT2.vz = 0;
        FLIGHT2.x = x0;
        FLIGHT2.y = y0;
        FLIGHT2.vx = 0;
        FLIGHT2.vy = 0;
        return;
      }
    }
  }

  // core/volume.ts
  var VOLUME_SHEETS = ["rolling-smoke", "plume", "fireball", "flame", "puff", "steam", "wisp", "dust", "dust-ring", "ember"];
  function upright(run, v, offset) {
    const { right, up: up2, groundX, groundN } = run.view;
    const x = v[0] - (offset ? run.ox : 0), y = v[1] - (offset ? run.oy : 0), z = v[2] - (offset ? run.oz : 0);
    const a = x * right[0] + y * right[1] + z * right[2];
    const b = x * up2[0] + y * up2[1] + z * up2[2];
    return [a * groundX[0] + b * groundN[0], a * groundX[1] + b * groundN[1], a * groundX[2] + b * groundN[2]];
  }
  function matterVolume(spec, fallback, picture) {
    if (SLIM_2D) {
      return void 0;
    } else {
      if (spec.volumetric === false || spec.space === "ground" || spec.facing && spec.facing !== "camera" || !picture?.matter) return;
      const sequence2 = VOLUME_SHEETS.find((name) => name === picture.volumeSequence);
      if (!sequence2 || ["core", "glow", "burst", "disc", "ring", "shockfront"].includes(fallback.name)) return;
      const material = spec.material ?? (sequence2 === "fireball" || sequence2 === "flame" || sequence2 === "ember" ? "fire" : sequence2 === "steam" || sequence2 === "wisp" ? "steam" : sequence2.startsWith("dust") ? "earth" : "smoke");
      return {
        name: spec.name ?? fallback.name,
        fallback,
        material,
        size: spec.size,
        sequence: sequence2,
        thickness: sequence2 === "dust-ring" ? 1 : 0.75,
        density: 1
      };
    }
  }
  function smokePalette(spec, run, shape) {
    const parts = run.st?.parts;
    const part = parts && Object.hasOwn(parts, spec.name) ? parts[spec.name] : void 0;
    if (run.look.recoloured || run.look.ramp || wholeRecolour(part?.colors)) return null;
    const look = partLook(run.look, part);
    const rgb = materialLook({ ...look, recoloured: true }, "smoke").rgb;
    const paint2 = shape.c.slice();
    const roles = [spec.color ?? "core", spec.color2 ?? "primary", spec.color3 ?? "secondary"];
    roles.forEach((role, i) => {
      if (role !== "dark") paint2.set(rgb[role], 4 * i);
    });
    return paint2.some((v, i) => v !== shape.c[i]) ? paint2 : null;
  }
  function volumeLayer(spec, flat, generic) {
    if (SLIM_2D) {
      if (generic) return flat;
      return {
        particles: flat.particles,
        draw(run, sampled) {
          const f = run.frame, index = f.items.length;
          flat.draw(run, sampled);
          const shape = f.items[index];
          if (shape?.kind !== "shape") return;
          const density = Math.max(0, at(spec.density, shape.t[1], 1));
          if (!density) {
            f.items.pop();
            return;
          }
          shape.t[3] *= Math.min(1, density);
        }
      };
    } else {
      let box;
      let smokePaint;
      return { particles: flat.particles, draw(run, sampled) {
        const f = run.frame, index = f.items.length;
        flat.draw(run, sampled);
        const drawn = f.items[index];
        const sheet = generic && drawn?.kind === "marks" && drawn.tex?.matter ? drawn : void 0;
        if (generic && (!sheet || f.volumeSlots === void 0)) return;
        const shape = sheet ? generic : drawn;
        if (shape?.kind !== "shape") return;
        if (sheet) {
          const offset = sheet.first * MARK_FLOATS;
          for (let i = 0; i < 3; i++) {
            shape.pos[i] = f.marks[offset + i];
            shape.u[i] = f.marks[offset + 4 + i];
            shape.v[i] = f.marks[offset + 8 + i];
          }
        }
        let replace = -1;
        if (generic && !f.volumeSlots && f.volumeStart !== void 0) {
          let area = Math.hypot(...shape.u) * Math.hypot(...shape.v);
          for (let i = index - 1; i >= f.volumeStart; i--) {
            const other = f.items[i];
            if (other?.kind !== "volume" || !other.promoted) continue;
            const size = Math.hypot(...other.fallback.u) * Math.hypot(...other.fallback.v);
            if (size < area) {
              area = size;
              replace = i;
            }
          }
        }
        const eligible = (f.volumeSlots || replace >= 0) && !f.clip && !f.blend && !run.look.theme.pixel && !run.look.solid;
        if (generic && !eligible) return;
        const u = shape.t[1];
        const density = Math.max(0, at(spec.density, u, 1));
        if (!density) {
          f.items.pop();
          return;
        }
        if (!generic) shape.t[3] *= Math.min(1, density);
        const { groundN, groundY, normal } = run.view;
        const floor = groundN[0] !== normal[0] || groundN[1] !== normal[1] || groundN[2] !== normal[2];
        const projectCentre = floor && !flat.spatialPos;
        if (projectCentre && !generic) {
          const p = upright(run, shape.pos, true);
          shape.pos[0] = run.ox + p[0];
          shape.pos[1] = run.oy + p[1];
          shape.pos[2] = run.oz + p[2];
        }
        if (!eligible || f.volumeSlots === void 0) return;
        box ??= new Float32Array(16);
        if (shape.clip) delete shape.clip;
        if (f.art) shape.art = f.art;
        else delete shape.art;
        const depth2 = Math.hypot(...shape.u) * at(spec.thickness, u, 1);
        if (!(depth2 > 0)) return;
        box.set(floor ? upright(run, shape.u, false) : shape.u);
        box.set(floor ? upright(run, shape.v, false) : shape.v, 4);
        for (let i = 0; i < 3; i++) box[8 + i] = depth2 * (floor ? -groundY[i] : normal[i]);
        if (projectCentre && generic) {
          const p = upright(run, shape.pos, true);
          shape.pos[0] = run.ox + p[0];
          shape.pos[1] = run.oy + p[1];
          shape.pos[2] = run.oz + p[2];
        }
        box.set(shape.pos, 12);
        box[15] = 1;
        if (replace >= 0) {
          const other = f.items[replace];
          f.items[replace] = other.sheet ?? other.fallback;
        } else f.volumeSlots--;
        const item = f.stamp({
          kind: "volume",
          fallback: shape,
          sheet,
          box,
          density,
          ...generic ? { promoted: spec.material, name: spec.name } : {},
          turbulence: at(spec.turbulence, u, 1),
          flow: at(spec.flow, u, 0.45) + run.look.lift,
          sequence: spec.sequence
        });
        if (!generic && spec.material === "smoke" && f.volumeQuality) {
          if (smokePaint === void 0) smokePaint = smokePalette(spec, run, shape);
          if (smokePaint) {
            for (let i = 3; i < 12; i += 4) smokePaint[i] = shape.c[i];
            item.smokePaint = smokePaint;
          }
        }
        f.items[index] = item;
      } };
    }
  }

  // core/reach.ts
  var matter = [
    [/^(flame|vapour|spray|glow)$/, /\bfire ?balls?\b/, "fireball"],
    [/^(flame|vapour|glow)$/, /\b(embers?|cinders?)\b/, "ember"],
    [/^(flame|vapour|glow)$/, /\b(fire|flames?|flames? tips?|blaze)\b/, "flame"],
    [/^(fog|vapour|spray|drops|liquid|flame)$/, /\b(steam|vapou?r)\b/, "steam"],
    [/^(fog|vapour|spray|drops|liquid)$/, /\b(mist|fog|wisps?|haze)\b/, "wisp"],
    [/^(vapour|spray|debris|grains|vortex)$/, /\b(dust|powder|chalk)\b/, "dust"],
    [/^(vapour|fog|flame|spray|debris)$/, /\bplumes?\b/, "plume"],
    [/^(vapour|fog|flame|spray|debris)$/, /\b(smoke|billows?|clouds?)\b/, "rolling-smoke"],
    [/^(vapour|fog)$/, /\bpuffs?\b/, "puff"]
  ];
  var sprays = [
    [/^vortex$/, /\b(debris|motes?|sparks?|leaves|petals?|grit)\b/, "vortex"],
    [/^(spray|debris|grains)$/, /\b(chips?|debris|fragments?|shards?|splinters?|grit|rocks?)\b/, "debris"],
    [/^(spray|drops|liquid|bubbles)$/, /\b(fountain|jets?|splash|spray)\b/, "fountain"],
    [/^(spray|debris|flame|motes|vapour|glow|trail)$/, /\b(sparks?|embers?|cinders?)\b/, "sparks"],
    [/^(spray|drops|liquid|bubbles)$/, /\b(drops?|droplets?|beads?|drips?|bubbles?|confetti)\b/, void 0]
  ];
  var graphic = /\b(rings?|bolts?|glyphs?|text|letters?|hud|icons?|runes?|lines?|outlines?|edges?|contours?|frames?|borders?)\b/;
  var front = /\b(sparks?|embers?|cinders?|debris|chips?|shards?|splinters?|droplets?|drops?|spray|glints?|motes?|confetti|flecks?)\b/;
  var back = /\b(halo|aura|glow|backdrop|backlight|bloom|radiance|wash|afterglow|haze|penumbra)\b/;
  var smoke = /\b(smoke|steam|vapou?r|clouds?|billows?|plumes?|mist|dust|wisps?|puffs?)\b/;
  var loose = /\b(dust|powder|pollen|spores|grit|grains|silt|flakes|lint|crumbs|chips|shards|debris|splinters|flecks|specks|seeds|petals|embers|cinders|confetti|sparks|motes|fireflies|particles|glints|sparkles|twinkles|droplets|bubbles|drips|drops|spray|spatter|fizz|snow|rain|feathers)$/;
  var flocks = /\b(birds|bats|gnats|flies|midges|bugs|moths|fish|crows|bees|doves|scouts|leaders|followers|outriders|stragglers|swarm|flock|shoal)$/;
  var clouds = /^(motes|glints|flock|orbit|bubbles|drops|vapour|fog|grains|debris|spray|flame|vortex)$/;
  function scatter(kind, name, s) {
    if (s.pull || s.each || s.velocityStretch || s.from?.shape === "arc" || s.from?.shape === "line" || (s.count ?? Infinity) <= 1 || /\b(frame|rim|edge|tip|outline|border|seam|ring|contact|surface)\b/.test(name)) return false;
    if (!loose.test(name) && !(kind === "flock" && flocks.test(name)) && !(clouds.test(kind) && /\b(stars|pearls|beads|crystals|leaves|puffs|wisps|tufts|fluff|kernels|sand|chaff|mist|haze|billows|plumes|clouds)$/.test(name))) return false;
    const from = s.from;
    return maxOf(s.speed ?? 0) > 0 || !!(from && (from.shape === "box" ? from.w > 0 : "r" in from && from.r > 0));
  }
  function spreadFor(def, kind, name, s) {
    const from = s.from;
    if (s.pull || s.velocityStretch) return;
    if (from?.shape === "line" || from?.shape === "arc") {
      if (kind === "rings" && def.category === "impact" && def.timing === "once" && !s.loop && s.rate === void 0 && (s.count ?? 0) > 1 && Number.isFinite(s.count) && Number.isFinite(s.emit ?? 0) && Number.isFinite(s.dir) && !s.each && s.orbit === void 0 && maxOf(s.speed ?? 0) > 0 && (typeof s.gravity === "number" ? s.gravity > 0 : (s.gravity?.[1] ?? 0) < 0) && (from.shape === "arc" && name === "droplets" && s.sprite === "drop" || from.shape === "line" && name === "sparks" && s.sprite === "spark")) return "cloud";
      return;
    }
    if (def.category === "weather" && from?.shape === "box" && from.w > 0 && !s.orbit && /\b(rain|drops|snow|streaks|splashes)$/.test(name) && (s.sprite === "streak" || s.sprite === "drop" || name === "splashes")) return "weather";
    if (from?.shape === "box" && from.w > 0 && !s.each && !s.orbit && /^(glow|rim|vortex|motes)$/.test(kind) && /^(heal|buff|status|holy|portal|summon|aura)$/.test(def.category) && /^(motes?|crosses|sparks?|embers?|particles?|glints?)$/.test(name)) return "column";
    if (from?.shape === "ring" && !from.at && !s.each && def.category === "shield" && /^(twinkles|sparks|shards|glints|motes)$/.test(name)) return "shell";
    if (def.category === "explosion" && /^(fire ?balls?|debris|smoke|embers?|sparks?|shards?)$/.test(name) && maxOf(s.speed ?? 0) > 0 && !from?.at && from?.shape !== "box") return "burst";
  }
  function surfaceRole(def, kind, name, shape, spec) {
    if (kind === "sky") return;
    const primitive = /^(disc|ring|solid-ring|shockfront|glow)$/.test(shape.name);
    if (primitive && /^(ground (ring|disc|shadow)|shock ?wave( disc)?|scorch( mark)?|shadow|contact shadow|cast shadow)$/.test(name)) return "ground";
    if (primitive && /^(creep|growth|peel|liquid|shadow|rings|debris|vapour|spray|flame)$/.test(kind) && /^(puddle|ground (glow|pool|pulse)|floor (glow|ring|shadow)|foot shadow|scorch (ring|disc)|burn mark|crater|ground contact)$/.test(name)) return "ground";
    if (kind === "creep" && (name === "pits" && shape.name === "pitting" || name === "splash" && shape.name === "ring")) return "ground";
    if (kind === "growth" && primitive && name === "roots" && def.category === "nature") return "ground";
    if (kind === "rings" && def.category === "jump" && name === "ring" && (primitive || /^(stomp|air)-ring$/.test(shape.name))) return "ground";
    if (spec.p?.pass !== void 0 || spec.p?.layer !== void 0 || spec.p?.part !== void 0 || spec.p?.mode !== void 0) return;
    if (/^(shadow|sweep|deform|peel|figure|debris|growth|liquid|glow|lightcast)$/.test(kind) && /^(shadow|shadows|penumbra|cast shadow|foot shadows|main shadow|second shadow)$/.test(name)) return "back";
    if (/^(glow|rim|lightcast|lamprow|glints|rings|sweep|orbit|bubbles|flock|figure|shadow|echo)$/.test(kind) && /^(halo|halos|aura|backlight|backdrop|afterglow|bloom|radiance|spill|back glow|haze|glare|lamplight|backwash)$/.test(name)) return "back";
    if (/^(fog|vapour)$/.test(kind) && !/^(billow|smoke-bank|fireball|flame|licking-fire)$/.test(shape.name)) {
      if (/^(near|front|crossing|low) (mist|fog|bank|veil)$/.test(name)) return "front";
      if (/^((far|back|high|sea|valley) )?(mist|fog|haze|veil|bank|fog bank|fog veil)$/.test(name)) return "back";
    }
  }
  var overlayCategory = /^(ui|text|screen|transition)$/;
  var nameWords = (name) => name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  function skipStyle(look, checkBlend = true) {
    return Boolean(look.theme.pixel || look.solid || look.outline || look.mark !== void 0 || checkBlend && (look.blend === "multiply" || look.blend === "screen"));
  }
  function infer(def, spec, look, part, shape, field = false) {
    const kind = reachKind(def) ?? "";
    if (!kind && def.category !== "shield" && def.category !== "explosion" && def.category !== "weather" || !spec.name || spec.depthLayout === false || part?.depthLayout === false || spec.space === "ground" || spec.sheet || skipStyle(look) || /^(hud|glyph|transition|wash|jolt|trace|pathpulse|shimmer)$/.test(kind) || overlayCategory.test(def.category)) return;
    if (shape && "facing" in spec && spec.facing !== void 0) return;
    const name = nameWords(spec.name);
    const s = "sprite" in spec ? spec : void 0;
    if (s && (s.flight || s.flat || s.world || s.depth || s.depthOffset !== void 0 || pictureOf(s.sprite, look))) return;
    if (kind !== "sky" && s && !field && s.particles3d !== false && part?.particles3d !== false) {
      const spread = spreadFor(def, kind, name, s);
      if (spread) return { role: "centre", spread };
    }
    if (!kind) return;
    if (shape && !("sprite" in spec)) {
      const role = surfaceRole(def, kind, name, shape, spec);
      if (role === "ground" && (name === "roots" || name === "ring" && def.category === "jump")) return { role, foreshortened: true };
      if (role) return { role };
    }
    const canScatter = kind !== "sky" && s && !field && s.particles3d !== false && part?.particles3d !== false && !graphic.test(name) && scatter(kind, name, s);
    if (kind === "rings") {
      if (!canScatter || !s || s.orbit || s.from?.shape === "ring") return;
      if (maxOf(s.speed ?? 0) > 0) {
        if (/\b(dust|sparks|chips|crumbs|confetti|debris|splinters|shards|grit|spray|droplets|bubbles|motes)$/.test(name)) return { role: "centre", spread: "cloud" };
        if (/\b(embers|cinders)$/.test(name) && (!s.from || s.from.shape === "disc" || s.from.shape === "point") && (typeof s.gravity === "number" ? s.gravity < 0 : (s.gravity?.[1] ?? 0) > 0)) return { role: "centre", spread: "cloud" };
      } else if (def.timing === "sustained" && s.loop !== false && s.when !== "stop" && (s.rate ?? 0) > 0 && name === "motes" && s.sprite === "mote" && s.from?.shape === "disc" && s.from.r > 0 && (typeof s.speed === "number" ? s.speed === 0 : !s.speed || s.speed[0] === 0 && s.speed[1] === 0)) {
        return { role: "centre", spread: "cloud" };
      }
      return;
    }
    if (graphic.test(name)) return;
    const mark = s && markShape(s.sprite, look);
    const soft = shape ? /^(billow|smoke-bank|fireball|flame|licking-fire)$/.test(shape.name) : mark === "smoke" || mark === "glow" && /\bember glow\b/.test(name);
    if (soft && s && (typeof s.gravity === "number" ? s.gravity > 0 : (s.gravity?.[1] ?? 0) < 0)) return;
    if (kind === "vapour" && shape?.name === "billow" && "pos" in spec && typeof spec.pos === "function") return;
    if (!def.kind && kind === "spray" && soft && /\bdust\b/.test(name)) return;
    if (soft && spec.volumetric !== false && part?.volumetric !== false && !s?.each && !s?.velocityStretch) {
      const sheet = matter.find(([k, words2]) => k.test(kind) && words2.test(name))?.[2];
      if (sheet) return { sheet, role: /^(fireball|flame|ember)$/.test(sheet) ? "centre" : "rise" };
    }
    if (s && !s.each && !s.pull && s.particles3d !== false && part?.particles3d !== false && (!s.from || s.from.shape === "point" || s.from.shape === "disc") && !/^(ring|square|cross|star|smoke)$/.test(mark)) {
      const row = sprays.find(([k, words2]) => k.test(kind) && words2.test(name));
      if (row && (maxOf(s.speed ?? 0) > 0 || s.orbit !== void 0)) {
        const [x, y] = s.from?.at ?? [0, 0];
        const path = s.orbit !== void 0 && row[2] !== "vortex" ? void 0 : row[2];
        return { role: "front", launch: {
          from3d: { shape: "sphere", at: [x, y, 0], r: s.from?.shape === "disc" ? s.from.r : 0 },
          path,
          pathScale: Math.min(def.extent * 0.18, maxOf(s.speed ?? 1) * maxOf(s.life) * 0.25)
        } };
      }
    }
    if (canScatter) return { role: "centre", spread: "cloud" };
    if (shape && "pos" in spec && spec.pos && spec.p?.pass === void 0 && spec.p?.layer === void 0 && (kind === "flock" && flocks.test(name) || /^(glow|glints|motes|orbit|bubbles|drops|vapour|fog|grains|debris|spray)$/.test(kind) && /\b(bubbles|pearls|wisps|clouds|glints|sparkles|fireflies|flakes|spores|petals|drops|droplets|specks|moths|stars|lights|embers|motes|grains|chips|shards)$/.test(name))) return { role: "cluster" };
    if (soft && smoke.test(name)) return { role: "rise" };
    if (back.test(name) && (shape?.name === "glow" || mark === "glow" || mark === "smoke")) return { role: "back" };
    if (s && front.test(name) && mark !== "smoke" && mark !== "ring" && !s.pull) return { role: "front" };
  }
  function weatherSpots(spec, make13, width, look, part) {
    if (!(width > 0) || part?.depthLayout === false || part?.particles3d === false || skipStyle(look, false)) return make13(spec);
    let active, floor;
    const layer = make13({ ...spec, draw(state, pen, t, io) {
      if (!active) return spec.draw(state, pen, t, io);
      const seed = active.seed;
      spec.draw(state, { mark(m) {
        pen.mark({ ...m, y: (hash01(seed, m.x) - 0.5) * width, z: floor ?? m.y });
      } }, t, io);
    } });
    return { ...layer, draw(run) {
      const f = run.frame;
      if (!f.reach || f.flatParticles || run.depthLayout === false || run.reduced || f.clip || f.blend) return layer.draw(run);
      const p = run.place(true, true), first = f.markCount;
      floor = !look.floor && f.contact ? localFloor(f.contact, p, run.ox, run.oy, run.oz) : void 0;
      active = run;
      try {
        layer.draw(Object.create(run, { place: { value: () => p } }));
      } finally {
        active = void 0;
      }
      if (f.markCount > first) f.reach.used?.("layout");
    } };
  }
  function ribbonDepth(def, spec, look, part) {
    if (!spec.name || spec.space === "ground" || spec.world || spec.depthLayout === false || part?.depthLayout === false || skipStyle(look) || overlayCategory.test(def.category)) return false;
    const kind = reachKind(def), name = nameWords(spec.name);
    if (kind === "cord") return /\b(cords?|leads?|threads?|strings?|cables?|ropes?|tethers?|straps?|loops?|twine|braids?|strands?|fibres?|fibers?|yarn|filaments?|leash|bindings?|whipping)$/.test(name);
    if (kind === "strips") return /\b(strips?|ribbons?|streamers?|tails?|threads?|tendrils?|cloth|hems?|scarves|flags?|pennants?|gusts?|wisps?|airflow|wind|breeze|trails?|silk|lining|folds|pleats)$/.test(name);
    if (kind === "trail") return /\b(trails?|ribbons?|wakes?|streaks?|slipstream|filaments?|threads?|strands?|corona|vortex|tails?)$/.test(name);
    return /^(sweep|vortex|orbit|wave|peel|flame|vapour|fog|flock)$/.test(kind ?? "") && /\b(trails?|ribbons?|streamers?|wisps?|swoosh|slipstream|tendrils?|gusts?|whirls?|spirals?|vortex|plumes?)$/.test(name);
  }
  function layout(run, plan, extent, order, draw) {
    const { ox, oy, oz, view, frame } = run;
    const before = frame.items.length, marks = frame.markCount;
    const offset = Math.min(3, extent) * run.s * (1 + 0.025 * Math.min(6, order));
    const z = offset * (plan.role === "cluster" ? (hash01(run.seed, order, 734) - 0.5) * 0.34 : plan.role === "front" ? 0.046 : plan.role === "back" ? -0.065 : plan.role === "rise" ? -0.05 : 0);
    const y = plan.role === "rise" ? offset * 0.012 : 0;
    run.ox += y * view.groundN[0] - z * view.groundY[0];
    run.oy += y * view.groundN[1] - z * view.groundY[1];
    run.oz += y * view.groundN[2] - z * view.groundY[2];
    try {
      draw();
    } finally {
      run.ox = ox;
      run.oy = oy;
      run.oz = oz;
    }
    if (frame.items.length > before || frame.markCount > marks) {
      if (plan.role !== "centre") frame.reach?.used?.("layout");
      if ((plan.launch || plan.spread) && !frame.flatParticles) frame.reach?.used?.("flight");
    }
  }
  function puffVolume(spec, picture, fallback) {
    const matter2 = matterVolume({ name: spec.name, color: "primary", size: 1, material: spec.material }, fallback.def, picture);
    if (!matter2) return;
    let selected;
    const promote = volumeLayer(matter2, { spatialPos: true, draw(run) {
      run.frame.items.push(selected);
    } }, fallback);
    return (run, first) => {
      const f = run.frame, batch = f.items[first];
      if (batch?.kind !== "marks" || !batch.tex?.matter || f.volumeStart === void 0 || f.volumeSlots === void 0) return;
      let pick2 = batch.first, area = 0;
      for (let j = batch.first; j < batch.first + batch.count; j++) {
        const o2 = j * MARK_FLOATS;
        const size = Math.hypot(f.marks[o2 + 4], f.marks[o2 + 5], f.marks[o2 + 6]) * Math.hypot(f.marks[o2 + 8], f.marks[o2 + 9], f.marks[o2 + 10]);
        if (size > area) {
          area = size;
          pick2 = j;
        }
      }
      f.items.pop();
      if (pick2 > batch.first) f.items.push({ ...batch, count: pick2 - batch.first });
      selected = { ...batch, first: pick2, count: 1 };
      const o = pick2 * MARK_FLOATS;
      fallback.t[1] = f.marks[o + 19];
      fallback.t[2] = f.marks[o + 18];
      fallback.t[3] = f.marks[o + 15];
      promote.draw(run);
      if (f.items.at(-1) === selected) {
        f.items.length = first;
        f.items.push(batch);
        return;
      }
      const rest = batch.first + batch.count - pick2 - 1;
      if (rest) f.items.push({ ...batch, first: pick2 + 1, count: rest });
    };
  }
  function automaticLayer(flat, def, spec, look, part, order, make13, shape, fallback) {
    let plan, alt, source;
    let promote;
    return { particles: flat.particles, draw(run) {
      const f = run.frame, reach = f.reach;
      if (!reach || run.depthLayout === false || run.reduced || f.clip || f.blend) return flat.draw(run);
      if (plan === void 0) plan = infer(def, spec, look, part, shape, !shape && !fallback) ?? null;
      if (!plan) return flat.draw(run);
      const pos = flat.shapePos?.(run);
      if (pos?.length === 3) return flat.draw(run, pos);
      const rule = plan;
      layout(run, rule, def.extent, order, () => {
        const pic = (shape || fallback) && rule.sheet ? look.pictures?.[rule.sheet] ?? reach.picture(rule.sheet) : void 0;
        const picture = pic?.matter && pic.volumeSequence === rule.sheet ? pic : void 0;
        const flight = (rule.launch || rule.spread) && !f.flatParticles;
        if (!picture && !flight && rule.role !== "ground") return flat.draw(run, pos);
        if (!alt || source !== picture) {
          source = picture;
          alt = make13(rule, picture);
          promote = picture && fallback && "sprite" in spec ? puffVolume(spec, picture, fallback(reach.fallback)) : void 0;
        }
        if (alt.particles && flat.particles) {
          alt.particles.limit = flat.particles.limit;
          alt.particles.candidates = flat.particles.candidates;
          alt.particles.level = flat.particles.level;
        }
        const first = f.items.length;
        alt.draw(run, pos);
        if (picture && f.items.length > first) {
          reach.used?.("sheet");
          promote?.(run, first);
        }
      });
    } };
  }

  // core/flipbook.ts
  var count = (n, fallback) => n !== void 0 && Number.isSafeInteger(n) && n > 0 ? n : fallback;
  function sheetOf(pic, look) {
    if (!pic || !pic.grid && !pic.matter) return null;
    const columns = count(pic.grid?.columns, 1), rows = count(pic.grid?.rows, 1);
    const frames = Math.min(columns * rows, count(pic.frames, columns * rows));
    return { ...pic, image: pic.image, columns, rows, frames, palette: look.rgb };
  }
  function sheetTime(sheet, age, u, random) {
    const { frames, fps, loop } = sheet;
    const offset = sheet.randomStart ? Math.floor((random - Math.floor(random)) * frames) : 0;
    const t = offset + (typeof fps === "number" && Number.isFinite(fps) && fps > 0 ? age * fps : u * (loop ? frames : frames - 1));
    return loop ? t % frames : Math.min(t, frames - 1);
  }

  // core/mesh-solids.ts
  var cache = /* @__PURE__ */ new WeakMap();
  var limit2 = 6e3;
  var finite2 = (n) => Number.isFinite(Math.fround(n));
  function need(ok, reason) {
    if (!ok) throw new RangeError(`Mesh: ${reason}`);
  }
  function unit(x, y, z) {
    const d = Math.hypot(x, y, z);
    need(d > 0 && Number.isFinite(d), "zero normal or degenerate triangle");
    return [x / d, y / d, z / d];
  }
  function face(a, b, c) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
    const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
    return unit(y * w - z * v, z * u - x * w, x * v - y * u);
  }
  function triangle(out, a, b, c, n = face(a, b, c)) {
    out.push(...a, ...n, ...b, ...n, ...c, ...n);
  }
  function quad(out, a, b, c, d) {
    const n = face(a, b, c);
    triangle(out, a, b, c, n);
    triangle(out, a, c, d, n);
  }
  var front2 = ([x, z], y = 0) => [x, y, z];
  var cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  var same = (a, b) => a[0] === b[0] && a[1] === b[1];
  function lathe({ profile, segments: n = 24 }, solid, flat) {
    need(Number.isInteger(n) && n >= 3 && n <= 256, "lathe needs 3 to 256 segments");
    need(profile.length >= 2 && profile.length <= 128, "lathe needs 2 to 128 points");
    const last = profile.length - 1;
    const tangents = [];
    for (const [j, p] of profile.entries()) {
      const [r, z] = p;
      need(finite2(r) && finite2(z) && r >= 0 && (r > 0 || !j || j === last), "invalid lathe radius or height");
      if (!j) continue;
      const [prev, h] = profile[j - 1];
      need(z >= h && (r || prev) > 0, "lathe heights must run bottom to top");
      tangents.push(unit(z - h, 0, prev - r));
      if (z > h) {
        if (prev) triangle(flat, [-prev, 0, h], [prev, 0, h], [r, 0, z]);
        if (r) triangle(flat, [-prev, 0, h], [r, 0, z], [-r, 0, z]);
      }
    }
    const solidTris = 2 * n * (last + 1 - Number(!profile[0][0]) - Number(!profile[last][0]));
    need(flat.length > 0 && solidTris <= limit2, "lathe needs height and at most 6000 triangles including caps");
    if (SLIM_2D) {
      return solidTris * 3;
    } else {
      const rings = profile.map(([r, z], j) => {
        const a = tangents[Math.max(0, j - 1)], b = tangents[Math.min(last - 1, j)];
        const normal = r ? unit(a[0] + b[0], 0, a[2] + b[2]) : unit(0, 0, j ? 1 : -1);
        return Array.from({ length: n }, (_, i) => {
          const t = i * 2 * Math.PI / n, x = Math.cos(t), y = Math.sin(t);
          return [r * x, r * y, z, x * normal[0], y * normal[0], normal[2]];
        });
      });
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        for (let j = 0; j < last; j++) {
          const a = rings[j], b = rings[j + 1];
          if (profile[j][0]) solid.push(...a[i], ...a[k], ...b[k]);
          if (profile[j + 1][0]) solid.push(...a[i], ...b[k], ...b[i]);
        }
        for (const j of [0, last]) {
          const [r, z] = profile[j];
          if (!r) continue;
          const a = rings[j][j ? i : k], b = rings[j][j ? k : i];
          triangle(solid, [0, 0, z], [a[0], a[1], z], [b[0], b[1], z], [0, 0, j ? 1 : -1]);
        }
      }
      return solid.length / 6;
    }
  }
  function simple(p) {
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      need(!same(a, b), "repeated outline vertex");
      for (let j = i + 2; j < p.length; j++) {
        if (!i && j === p.length - 1) continue;
        const c = p[j], d = p[(j + 1) % p.length];
        if (cross(a, b, c) * cross(a, b, d) > 0 || cross(c, d, a) * cross(c, d, b) > 0) continue;
        need([0, 1].some((k) => Math.max(a[k], b[k]) < Math.min(c[k], d[k]) || Math.max(c[k], d[k]) < Math.min(a[k], b[k])), "outline or bevel intersects itself");
      }
    }
  }
  function cap(p, emit2) {
    const ring2 = p.slice();
    while (ring2.length > 2) {
      const n = ring2.length;
      const ear = ring2.findIndex((b, i) => {
        const a = ring2[(i + n - 1) % n], c = ring2[(i + 1) % n];
        if (cross(a, b, c) <= 0 || ring2.some((q) => q !== a && q !== b && q !== c && cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0)) return false;
        emit2(a, b, c);
        return true;
      });
      need(ear !== -1, "invalid outline or bevel");
      ring2.splice(ear, 1);
    }
  }
  function extrude({ outline, depth: depth2, bevel = 0 }, solid, flat) {
    need(outline.length >= 3 && outline.length <= 257 && outline.every(([x, y]) => finite2(x) && finite2(y)), "invalid outline (3 to 256 points)");
    need(finite2(depth2) && depth2 > 0 && finite2(bevel) && bevel >= 0 && bevel < depth2 / 2, "bevel must be nonnegative and less than half the positive depth");
    const p = outline.slice();
    if (same(p[0], p[p.length - 1])) p.pop();
    const n = p.length;
    need(n >= 3 && n <= 256, "outline needs 3 to 256 points");
    simple(p);
    if (p.reduce((sum, a, i) => sum + cross(p[0], a, p[(i + 1) % n]), 0) < 0) p.reverse();
    cap(p, (a, b, c) => triangle(flat, front2(a), front2(b), front2(c)));
    if (SLIM_2D) {
      return 3 * (n * (bevel ? 6 : 2) + 2 * (n - 2));
    } else {
      const h = depth2 / 2, edge = h - bevel;
      const normals = p.map(([x, z], i) => {
        const b = p[(i + 1) % n];
        return unit(z - b[1], b[0] - x, 0);
      });
      const inset = !bevel ? p : p.map(([x, z], i) => {
        const a = normals[(i + n - 1) % n], b = normals[i];
        const d = bevel / (1 + a[0] * b[0] + a[1] * b[1]);
        return [x + d * (a[0] + b[0]), z + d * (a[1] + b[1])];
      });
      if (bevel) simple(inset);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = p[i], b = p[j], c = inset[i], d = inset[j];
        quad(solid, front2(a, edge), front2(b, edge), front2(b, -edge), front2(a, -edge));
        if (bevel) {
          need((d[0] - c[0]) * (b[0] - a[0]) + (d[1] - c[1]) * (b[1] - a[1]) > 0, "bevel collapses outline edge");
          quad(solid, front2(a, -edge), front2(b, -edge), front2(d, -h), front2(c, -h));
          quad(solid, front2(c, h), front2(d, h), front2(b, edge), front2(a, edge));
        }
      }
      cap(inset, (a, b, c) => {
        triangle(solid, front2(a, -h), front2(b, -h), front2(c, -h));
        triangle(solid, front2(c, h), front2(b, h), front2(a, h));
      });
      return solid.length / 6;
    }
  }
  function hull(points) {
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const unique = points.filter((p, i) => !i || !same(p, points[i - 1]));
    if (unique.length < 3) return [];
    function half(list) {
      const stack = [];
      for (const p of list) {
        while (stack.length >= 2 && cross(stack[stack.length - 2], stack[stack.length - 1], p) <= 0) stack.pop();
        stack.push(p);
      }
      stack.pop();
      return stack;
    }
    return half(unique).concat(half(unique.slice().reverse()));
  }
  function custom({ positions, indices, normals }, solid, flat) {
    need(indices.length > 0 && indices.length <= limit2 * 3 && indices.length % 3 === 0, "custom needs 1 to 6000 indexed triangles");
    need(positions.length <= limit2 * 9 && positions.length % 3 === 0 && positions.every(finite2), "invalid custom positions (at most 18000 XYZ triples)");
    need(!normals || normals.length === positions.length && normals.every(finite2), "custom normals must match positions");
    const points = /* @__PURE__ */ new Map();
    function point(i) {
      need(Number.isInteger(i) && i >= 0 && i * 3 < positions.length, "custom vertex index out of bounds");
      const p = points.get(i) ?? [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
      points.set(i, p);
      return p;
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = point(indices[i]), b = point(indices[i + 1]), c = point(indices[i + 2]);
      if (!SLIM_2D) {
        const f = face(a, b, c);
        if (!normals) triangle(solid, a, b, c, f);
        else for (let j = i; j < i + 3; j++) {
          const k = indices[j], t = 3 * k;
          solid.push(...points.get(k), ...unit(normals[t], normals[t + 1], normals[t + 2]));
        }
      }
    }
    for (const [x, y] of [[0, 2], [0, 1], [1, 2]]) {
      const p = hull(Array.from(points.values(), (v) => [v[x], v[y]]));
      for (let i = 2; i < p.length; i++) {
        if (cross(p[0], p[i - 1], p[i]) > 0) triangle(flat, front2(p[0]), front2(p[i - 1]), front2(p[i]), [0, -1, 0]);
      }
      if (flat.length) break;
    }
    return SLIM_2D ? indices.length : solid.length / 6;
  }
  function solidBuffers(spec) {
    const found = cache.get(spec);
    if (found) return found;
    const solid = [], flat = [];
    const solidVertices = spec.kind === "lathe" ? lathe(spec, solid, flat) : spec.kind === "extrude" ? extrude(spec, solid, flat) : custom(spec, solid, flat);
    const data = { solid: new Float32Array(solid), flat: new Float32Array(flat), solidVertices };
    need(data.solid.every(Number.isFinite) && data.flat.every(Number.isFinite), "coordinates exceed float range");
    cache.set(spec, data);
    return data;
  }
  function solidVertexCount(spec) {
    return solidBuffers(spec).solidVertices;
  }

  // core/mesh-geometry.ts
  var MESH_VERTICES = {
    shards: 24,
    chunks: 72,
    dome: 1056,
    ring3: 1152,
    cracks: 96,
    column: 192,
    spikes: 42
  };
  var polar = (i, n, r, z) => [Math.cos(i * 2 * Math.PI / n) * r, Math.sin(i * 2 * Math.PI / n) * r, z];
  var cache2 = /* @__PURE__ */ new Map();
  function meshGeometry(kind, flat = false) {
    if (typeof kind !== "string") return solidBuffers(kind)[flat ? "flat" : "solid"];
    const old = cache2.get(kind);
    if (old) return old;
    const out = [];
    const vertex = (p, normal = p) => {
      const d = Math.hypot(...normal) || 1;
      out.push(...p, normal[0] / d, normal[1] / d, normal[2] / d);
    };
    const tri = (a, b, c, n) => {
      vertex(a, n);
      vertex(b, n);
      vertex(c, n);
    };
    const quad2 = (a, b, c, d, n) => {
      tri(a, b, c, n);
      tri(a, c, d, n);
    };
    if (kind === "shards" || kind === "chunks") {
      const thin = kind === "shards";
      const n = thin ? 4 : 6;
      const waist = (i, top) => {
        if (thin) return polar(i, n, (i % 2 ? 0.26 : 0.63) * (i % n === 2 ? 0.68 : 1), -0.22);
        return polar(i + (top ? 0.44 : 0), n, 0.82 + 0.12 * Math.sin(i % n * 8), top ? 0.39 : -0.44);
      };
      for (let i = 0; i < n; i++) {
        const a = waist(i, false), b = waist(i + 1, false), c = waist(i + 1, true), d = waist(i, true);
        tri([0.19, 0.08, 1], d, c);
        tri([-0.13, 0, thin ? -0.65 : -0.9], b, a);
        if (!thin) quad2(a, b, c, d);
      }
    } else if (kind === "dome") {
      const point = (i, j) => polar(i, 32, Math.cos(j * Math.PI / 12), Math.sin(j * Math.PI / 12));
      for (let i = 0; i < 32; i++) {
        for (let j = 0; j < 5; j++) quad2(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1));
        tri(point(i, 5), point(i + 1, 5), [0, 0, 1]);
      }
    } else if (kind === "ring3") {
      const tube = (i, j) => {
        const a = j * Math.PI / 3;
        vertex(polar(i, 32, 0.92 + 0.08 * Math.cos(a), 0.08 * Math.sin(a)), polar(i, 32, Math.cos(a), Math.sin(a)));
      };
      for (let i = 0; i < 32; i++) for (let j = 0; j < 6; j++) {
        tube(i, j);
        tube(i + 1, j);
        tube(i + 1, j + 1);
        tube(i, j);
        tube(i + 1, j + 1);
        tube(i, j + 1);
      }
    } else if (kind === "cracks") {
      const ridge = (points) => {
        let last;
        for (const [x, y, w] of points) {
          const row = [[x, y - w, 2e-3], [x, y, w + 2e-3], [x, y + w, 2e-3]];
          if (last) for (const k of [0, 1]) {
            const l = k === 0 ? 1 : 2;
            quad2(last[k], row[k], row[l], last[l], [0, k ? 1 : -1, 1]);
          }
          last = row;
        }
      };
      ridge([[0, 0, 0.036], [0.25, 0.04, 0.03], [0.39, -0.06, 0.026], [0.71, 0.02, 0.014], [1, -0.14, 1e-3]]);
      ridge([[0.25, 0.04, 0.016], [0.37, 0.18, 0.01], [0.59, 0.22, 1e-3]]);
      ridge([[0.39, -0.06, 0.013], [0.54, -0.16, 8e-3], [0.6, -0.31, 1e-3]]);
    } else {
      const cone = kind === "spikes";
      const n = cone ? 7 : 16;
      for (let i = 0; i < n; i++) {
        const a = polar(i, n, 0.22, 0), b = polar(i + 1, n, 0.22, 0);
        tri([0, 0, 0], b, a, [0, 0, -1]);
        if (cone) tri(a, b, [0, 0, 1]);
        else {
          const c = polar(i + 1, n, 0.22, 1), d = polar(i, n, 0.22, 1);
          vertex(a);
          vertex(b);
          vertex(c, b);
          vertex(a);
          vertex(c, b);
          vertex(d, a);
          tri([0, 0, 1], d, c, [0, 0, 1]);
        }
      }
    }
    const data = new Float32Array(out);
    cache2.set(kind, data);
    return data;
  }

  // core/mesh.ts
  var SIN60 = Math.sqrt(0.75);
  function meshBatch(spec, look, m, density) {
    const kind = spec.geometry;
    const vertices = typeof kind === "string" ? MESH_VERTICES[kind] : solidVertexCount(kind);
    const flying = kind === "shards" || kind === "chunks";
    const amount = (spec.count ?? 1) * density * m.density;
    const count2 = amount > 0 ? Math.min(4096, Math.max(1, Math.round(amount))) : 0;
    const instances = new Float32Array(count2 * 12);
    const colors = [look.rgb[spec.color ?? "primary"], look.rgb[spec.color2 ?? "secondary"], look.rgb[spec.color3 ?? "accent"]];
    const add = addOf(look, clamp01(spec.emissive ?? 0.25) * look.glow);
    const variation = clamp01(spec.variation ?? (flying || count2 > 1 ? 0.36 : 0));
    const ground = spec.space !== "view";
    return (run, u, age, seed, size, alpha) => {
      const erode = clamp01(at(spec.erode, u, 0));
      if (!count2 || !(size > 0) || !(alpha > 3e-3) || erode >= 1) return;
      const [ox, oy, oz] = typeof spec.pos === "function" ? spec.pos(u) : spec.pos ?? [0, 0, 0];
      const flat = SLIM_2D || run.view.groundN[2] === 1 && run.view.normal[2] === 1;
      const pl = placed(run, ground, true, m, !ground && !flat);
      const silhouette = typeof kind !== "string" && (flat || !!run.frame.flatSolids);
      const sign = run.view.up[1];
      const x = ground && flat ? [pl.bxx, pl.bxy * 0.5, -pl.bxy * sign * SIN60] : [pl.bxx, pl.bxy, pl.bxz];
      const y = ground && flat ? [pl.byx, pl.byy * 0.5, -pl.byy * sign * SIN60] : [pl.byx, pl.byy, pl.byz];
      const z = ground && flat ? [0, sign * SIN60, 0.5] : [pl.bnx, pl.bny, pl.bnz];
      const orig = [pl.ox, pl.oy, pl.oz];
      const sx = Math.hypot(pl.bxx, pl.bxy, pl.bxz);
      const gyLen = ground ? Math.hypot(run.view.groundY[0], run.view.groundY[1], run.view.groundY[2]) || 1 : 1;
      const sy = Math.hypot(pl.byx, pl.byy, pl.byz) / gyLen;
      const radius = at(spec.radius, u, kind === "spikes" && count2 > 1 ? size : 0);
      const turn = at(spec.rot, u, 0) + TAU * hash01(seed, 9) * variation;
      const tilt = at(spec.tilt, u, 0);
      const speed = spec.speed ?? (flying ? 1 : 0);
      const lift = spec.lift ?? (flying ? 1.5 : 0);
      const gravity = -(spec.gravity ?? (flying ? 4 : 0)) * look.gravity;
      const wind2 = flying || speed || lift || gravity ? look.wind : 0;
      const drag = Math.max(0, spec.drag ?? 0);
      const { d: travel, g: accel } = dragTerms(drag, age);
      const silUpScale = sy * (flat && ground ? SIN60 : 1);
      for (let i = 0; i < count2; i++) {
        const jitter = (n) => variation * (hash01(seed, i, n) * 2 - 1);
        const theta = turn + TAU * (i + jitter(0) * 0.48) / count2;
        const dx = Math.cos(theta), dy = Math.sin(theta);
        const r = radius * (1 + jitter(1) * 0.5);
        const v = speed * (1 + jitter(2)), vz = lift * (1 + jitter(3));
        let px = ox + dx * (r + travel * v) + wind2 * accel;
        let py = oy + dy * (r + travel * v);
        let pz = oz + vz * travel + gravity * accel;
        if (look.floor && (vz || gravity || flying)) {
          bounced(ox + dx * r, oz, v * dx, vz, wind2, gravity, drag, age, look.floor);
          px = FLIGHT2.x;
          pz = FLIGHT2.y;
          bounced(oy + dy * r, oz, v * dy, vz, 0, gravity, drag, age, look.floor);
          py = FLIGHT2.x;
        }
        const spin = (spec.spin ?? (flying ? 6 : 0)) * age * (1 + jitter(4));
        const a = theta + spin * 0.63, b = tilt + spin + (flying ? TAU * jitter(5) : 0);
        const c = Math.cos(a), s = Math.sin(a), t = Math.cos(b), h = Math.sin(b);
        const scale = size * pl.s * (1 + 0.8 * jitter(6));
        const aspect = 1 + jitter(7) * 0.5;
        const offset = i * 12;
        for (let k = 0; k < 3; k++) {
          if (silhouette) {
            const right = run.view.right[k] * sx, up2 = run.view.up[k] * silUpScale;
            instances[offset + k] = scale * (right * t - up2 * h);
            instances[offset + 4 + k] = -scale * run.view.normal[k];
            instances[offset + 8 + k] = scale * (right * h + up2 * t);
          } else {
            const right = x[k] * c + y[k] * s;
            instances[offset + k] = scale * (right * t - z[k] * h);
            instances[offset + 4 + k] = scale * (y[k] * c - x[k] * s) * aspect;
            instances[offset + 8 + k] = scale * (right * h + z[k] * t);
          }
          instances[offset + 4 * k + 3] = orig[k] + pl.s * (x[k] * px + y[k] * py + z[k] * pz);
        }
      }
      const item = run.frame.stamp({
        kind: "mesh",
        geometry: kind,
        count: count2,
        vertices: count2 * vertices,
        instances,
        firstLight: 0,
        lightCount: 0,
        colors,
        alpha,
        add,
        rim: spec.rim ?? 0.45,
        erode,
        age,
        seed: hash01(seed, 13)
      });
      if (silhouette) item.silhouette = true;
      return item;
    };
  }

  // core/sim.ts
  var SIM_STEP = 1 / 60;
  var SIM_MAX_STEPS = 36e3;
  var DEFAULT_CONTROLS = { from: 0, target: [0, 0], inputs: /* @__PURE__ */ new Map() };
  function remember(mem, from, run) {
    const last = mem.controls?.at(-1) ?? DEFAULT_CONTROLS;
    const [x, y] = run.target ?? DEFAULT_CONTROLS.target;
    const sameAim = last.target[0] === x && last.target[1] === y;
    let sameInputs = last.inputs.size === run.inputs.size;
    if (sameInputs) {
      for (const [key, value] of run.inputs) {
        if (last.inputs.get(key) !== value) {
          sameInputs = false;
          break;
        }
      }
    }
    if (sameAim && sameInputs) return;
    const controls = mem.controls ??= [];
    if (controls.length >= SIM_MAX_STEPS + 512) controls.splice(0, 512);
    controls.push({ from, target: sameAim ? last.target : [x, y], inputs: sameInputs ? last.inputs : new Map(run.inputs) });
  }
  var REL = { a: 1, s: 1 };
  function release(env, solid) {
    const flat = solid > 0 && env > 3e-3 && env < 1;
    REL.a = flat ? env ** (1 - solid) : env;
    REL.s = flat ? env ** (solid * 0.5) : 1;
  }
  function simLayer(spec, look, index, density, mods, duration = 1, partOff = () => false) {
    const start = spec.at ?? 0;
    const ground = spec.space === "ground";
    const mem = { state: null, steps: 0, seed: -1, stopSeen: Infinity, rng: new Rng(1) };
    let current = null;
    let replay = null;
    let place = null;
    let depth2 = false;
    const io = {
      partOff,
      input: (name, fallback) => (replay ?? current)?.inputs.get(name) ?? fallback,
      get target() {
        return (replay ?? current)?.target ?? [0, 0];
      },
      get intensity() {
        return current?.intensity ?? 1;
      },
      density,
      gravity: look.gravity,
      wind: look.wind,
      floor: look.floor ?? null,
      stopped: false,
      sinceStop: 0
    };
    const particles = new ParticleSlots(Infinity, start + mods.delay);
    let first = 0;
    let ordinal = 0;
    let fraction = 0;
    const sheets = /* @__PURE__ */ new Map();
    let elapsed = 0;
    const pen = {
      mark(m) {
        if (!current || !place) return;
        const frame = current.frame;
        const rank2 = ordinal++;
        if (frame.markCount - first >= particles.limit) return;
        if (particles.level < 1) {
          fraction += particles.level;
          if (fraction < 1) return;
          fraction -= 1;
        }
        const z = depth2 ? m.z ?? 0 : 0;
        const pic = pictureOf(m.sprite, look);
        if (pic) {
          const sheet = sheets.get(pic) ?? sheetOf(pic, look);
          if (sheet && !sheets.has(pic)) sheets.set(pic, sheet);
          const as = pictureMark(pic, sheet);
          const age = m.age ?? elapsed;
          const random = m.rand ?? (sheet?.randomStart ? hash01(current.seed, index, rank2) : 0);
          const edge = sheet ? sheetTime(sheet, age, clamp01(age / (m.life || duration)), random) : look.edge;
          const tint = typeof m.color === "string" ? look.rgb[m.color] : m.color;
          const before = frame.tex;
          frame.tex = sheet ?? pic;
          release(current.env, look.solid);
          frame.mark(
            place,
            m.x,
            m.y,
            z,
            m.size * look.chunk * mods.size * REL.s,
            as.aspect,
            pic.upright === true ? uprightRot(place, current.view) : m.rot ?? 0,
            as.shape,
            tint[0],
            tint[1],
            tint[2],
            (m.alpha ?? 1) * REL.a * current.opacity * mods.opacity,
            edge,
            as.param,
            addOf(look, 0),
            0,
            m.rand ?? 0,
            0
          );
          frame.tex = before;
          return;
        }
        const name = markShape(m.sprite, look);
        const glow2 = name === "glow";
        const rgb = typeof m.color === "string" ? look.rgb[m.color] : m.color;
        const add = addOf(look, clamp01(m.glow ?? (glow2 ? 1 : 0.5)) * look.glow);
        release(current.env, glow2 ? 0 : look.solid);
        frame.mark(
          place,
          m.x,
          m.y,
          z,
          m.size * look.chunk * mods.size * REL.s,
          m.aspect ?? 1,
          m.rot ?? 0,
          SPRITE_SHAPES.get(name) ?? 0,
          rgb[0],
          rgb[1],
          rgb[2],
          (m.alpha ?? 1) * REL.a * current.opacity * mods.opacity,
          glow2 ? 1 : look.edge,
          0.35,
          add,
          look.outline > 0 && add < 0.5 && !glow2 ? look.outline : 0,
          m.rand ?? 0,
          0
        );
      }
    };
    return {
      mem,
      particles,
      draw(run) {
        let lt = (run.age - start - mods.delay) * mods.rate;
        if (lt < 0 && lt > -1e-9) lt = 0;
        if (!(lt >= 0)) return;
        const want = Math.floor(lt / SIM_STEP + 1e-6);
        if (!Number.isSafeInteger(want)) return;
        const rng = mem.rng;
        current = run;
        try {
          const stopAt = (run.stopAge - start - mods.delay) * mods.rate;
          const restop = run.stopAge !== mem.stopSeen && (mem.steps - 1) * SIM_STEP >= (Math.min(run.stopAge, mem.stopSeen) - start - mods.delay) * mods.rate;
          mem.stopSeen = run.stopAge;
          const previous = mem.seed === run.seed ? mem.steps : 0;
          if (mem.seed !== run.seed) delete mem.controls;
          if (mem.controls && want < previous) {
            while ((mem.controls.at(-1)?.from ?? -1) >= want) mem.controls.pop();
          }
          if (mem.state === null || want < mem.steps || mem.seed !== run.seed || restop) {
            rng.reset(hash(run.seed, index, 81));
            mem.state = spec.init(rng);
            mem.seed = run.seed;
            mem.steps = 0;
          }
          if (want - mem.steps > SIM_MAX_STEPS) {
            rng.reset(hash(run.seed, index, 81));
            mem.state = spec.init(rng);
            mem.steps = want - SIM_MAX_STEPS;
          }
          const firstNew = Math.max(previous, mem.steps);
          if (want > firstNew && (mem.controls || run.target || run.inputs.size)) remember(mem, firstNew, run);
          const state = mem.state;
          let change = 0;
          replay = mem.steps < previous ? DEFAULT_CONTROLS : null;
          let next = replay ? mem.controls?.[0] : void 0;
          while (mem.steps < want) {
            if (replay) {
              if (mem.steps >= previous) replay = null;
              else while (next && next.from <= mem.steps) {
                replay = next;
                next = mem.controls?.[++change];
              }
            }
            const t = mem.steps * SIM_STEP;
            io.stopped = t >= stopAt;
            io.sinceStop = io.stopped ? t - stopAt : 0;
            spec.step(state, SIM_STEP, t, rng, io);
            mem.steps += 1;
          }
          replay = null;
          io.stopped = lt >= stopAt;
          io.sinceStop = io.stopped ? lt - stopAt : 0;
          depth2 = !SLIM_2D && spatialDepth(run);
          const upright2 = !SLIM_2D && !ground && spec.facing === "upright" && depth2 && floorView(run.view);
          place = placed(run, ground, false, mods, upright2);
          first = run.frame.markCount;
          ordinal = 0;
          fraction = 1 - particles.level;
          elapsed = lt;
          spec.draw(state, pen, lt, io);
        } finally {
          current = null;
          replay = null;
          place = null;
        }
      }
    };
  }

  // core/velocity-stretch.ts
  function noiseSlope(x, seed) {
    const i = Math.floor(x);
    const f = x - i;
    return 12 * f * (1 - f) * (hash01(i + 1, seed) - hash01(i, seed));
  }
  function pullSlope(curve, u, life) {
    if (typeof curve === "number") return 0;
    const lo = Math.max(0, u - 1e-4);
    const hi = Math.min(1, u + 1e-4);
    return (curve(hi) - curve(lo)) / ((hi - lo) * life);
  }
  function stretchMark(p, pl, view, rate, amount, cap2, vz = 0) {
    const x = pl.bxx * p.vx + pl.byx * p.vy + pl.bnx * vz;
    const y = pl.bxy * p.vx + pl.byy * p.vy + pl.bny * vz;
    const z = pl.bxz * p.vx + pl.byz * p.vy + pl.bnz * vz;
    const dx = x * view.right[0] + y * view.right[1] + z * view.right[2];
    const dy = x * view.up[0] + y * view.up[1] + z * view.up[2];
    const speed = Math.hypot(dx, dy) * rate;
    if (!(speed > 1e-8)) return;
    const inPlane = pl.fxx === pl.bxx && pl.fxy === pl.bxy && pl.fxz === pl.bxz && pl.fyx === pl.byx && pl.fyy === pl.byy && pl.fyz === pl.byz;
    p.rot = inPlane ? Math.atan2(p.vy, p.vx) : Math.atan2(dy, dx);
    p.aspect *= Math.min(cap2, 1 + amount * speed);
  }

  // core/layers.ts
  var ARROW_SHAPES = /* @__PURE__ */ new Set(["streak", "drop", "triangle", "petal"]);
  var PAINTED = /* @__PURE__ */ new Set(["core", "primary", "secondary", "accent", "good", "bad", "gold"]);
  function compilePaint(paint2, look) {
    if (typeof paint2 === "function") {
      return (u, rand, out) => {
        const c = paint2(u, rand);
        out[0] = c[0];
        out[1] = c[1];
        out[2] = c[2];
      };
    }
    const ramp2 = look.ramp;
    if (ramp2 && (typeof paint2 === "string" ? PAINTED.has(paint2) : paint2.some((role) => PAINTED.has(role)))) {
      return (u, _r, out) => rampAt(ramp2, clamp01(u), out);
    }
    if (typeof paint2 === "string") {
      const c = look.rgb[paint2];
      return (_u, _r, out) => {
        out[0] = c[0];
        out[1] = c[1];
        out[2] = c[2];
      };
    }
    const stops = paint2.map((role) => look.rgb[role]);
    return (u, _r, out) => {
      const x = clamp01(u) * (stops.length - 1);
      const i = Math.min(stops.length - 2, Math.floor(x));
      const a = stops[Math.max(0, i)] ?? [1, 1, 1];
      const b = stops[i + 1] ?? a;
      const t = x - i;
      out[0] = lerp(a[0], b[0], t);
      out[1] = lerp(a[1], b[1], t);
      out[2] = lerp(a[2], b[2], t);
    };
  }
  function clockOf(spec, def) {
    const cyclic = def.timing === "loop" || def.timing === "sustained" || def.timing === "reactive";
    const start = spec.at ?? 0;
    const stop = spec.when === "stop";
    const loop = spec.loop ?? (cyclic && !stop);
    const dur = spec.dur ?? (loop ? def.duration : stop ? (def.release ?? def.duration) - start : def.duration - start);
    return { at: start, dur: Math.max(1e-4, dur), loop, stop, ground: spec.space === "ground" };
  }
  var PHASE = { u: 0, k: 0 };
  var TICK = 1e-9;
  function phase(c, run, m) {
    let lt = (run.age - (c.stop ? run.stopAge : 0) - c.at - m.delay) * m.rate;
    if (lt < 0 && lt > -TICK) lt = 0;
    if (!(lt >= 0)) return -1;
    if (c.loop) {
      PHASE.k = Math.floor(lt / c.dur);
      PHASE.u = lt / c.dur - PHASE.k;
      return lt;
    }
    if (lt > c.dur) {
      if (lt - c.dur > TICK) return -1;
      lt = c.dur;
    }
    PHASE.k = 0;
    PHASE.u = lt / c.dur;
    return lt;
  }
  var END = { a: 1, s: 1, o: 1 };
  function turnsOf(def, period, rate) {
    if (!(period > 0) || period === Infinity) return 1;
    const raw = def.duration * rate / period;
    const whole = Math.round(raw);
    return whole >= 1 && Math.abs(raw - whole) <= 1e-6 ? whole : 1;
  }
  var turnOf = (k, turns) => (k % turns + turns) % turns;
  var OFF = { draw() {
  } };
  function ending(spec, c, run, m) {
    END.s = m.size;
    END.o = run.opacity * m.opacity;
    if (c.stop) {
      END.a = 1;
      return;
    }
    const close = spec.close;
    if (!close || run.end <= 0) {
      END.a = run.env;
      return;
    }
    END.a = Math.max(0, at(close.alpha, run.end, 1));
    END.s *= Math.max(0, at(close.size, run.end, 1));
  }
  var RNG = new Rng(1);
  var RGB = [1, 1, 1];
  var ORIGIN = [0, 0, 0];
  var PARTICLE = {
    i: 0,
    n: 0,
    u: 0,
    age: 0,
    life: 1,
    r: [0, 0, 0, 0],
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    size: 1,
    aspect: 1,
    rot: 0,
    alpha: 1,
    rgb: [1, 1, 1],
    glow: 0
  };
  var SPRITE_DRAG = { d: 0, g: 0, decay: 1 };
  function spritesLayer(spec, def, look, index, density, m, top, field, inferred = false, paintLook = look, spread) {
    const stretch = spec.velocityStretch;
    const amount = typeof stretch === "number" ? stretch : stretch?.amount ?? 0;
    const cap2 = typeof stretch === "object" ? stretch.max ?? 5 : 5;
    const clock = clockOf(spec, def);
    const given = (spec.sheet && look.mark === void 0 ? look.pictures?.[spec.sheet] : void 0) ?? pictureOf(spec.sprite, look);
    const pic = field && sheetOf(given, look) ? null : given;
    const sheet = sheetOf(pic, look);
    const picMark = pic ? pictureMark(pic, sheet) : null;
    const shapeName = markShape(spec.sprite, look);
    const shape = picMark ? picMark.shape : SPRITE_SHAPES.get(shapeName) ?? 0;
    const isGlow = !pic && shapeName === "glow";
    const paint2 = compilePaint(spec.color, paintLook);
    const { particles, period, emit: emit2, window: window2 } = spriteSchedule(spec, density, clock, m);
    const turns = clock.loop ? turnsOf(def, period, m.rate) : 1;
    const jitter = look.jitter;
    const from = spec.from ?? { shape: "point" };
    const ax = (typeof spec.gravity === "number" ? 0 : spec.gravity?.[0] ?? 0) * look.gravity + look.wind;
    const ay = (typeof spec.gravity === "number" ? -spec.gravity : spec.gravity?.[1] ?? 0) * look.gravity + (top ? 0 : look.lift);
    const vertical = top && !clock.ground && spec.dir !== void 0 && Math.abs(Math.sin(spec.dir)) > Math.SQRT1_2;
    const drag = Math.max(0, spec.drag ?? 0);
    const alphaOver = spec.alphaOver ?? fall(0.6);
    const arrow = ARROW_SHAPES.has(shapeName);
    const rotMode = spec.rot ?? (arrow || spec.sprite === "spark" || spec.sprite === "shard" && shapeName === "square" ? "velocity" : 0);
    const add = addOf(look, pic ? 0 : clamp01(spec.glow ?? (isGlow ? 1 : 0.5)) * look.glow);
    const soft = isGlow ? 1 : look.edge;
    const outline = !pic && look.outline > 0 && add < 0.5 && !isGlow ? look.outline : 0;
    const param = picMark ? picMark.param : 0.35;
    const picAspect = picMark ? picMark.aspect : 1;
    const floor = clock.ground || spec.orbit !== void 0 || spec.pull ? null : look.floor ?? null;
    const blent = look.blend !== void 0;
    const own = m.delay !== 0 || m.rate !== 1;
    const baseAlpha = spec.alpha ?? 1;
    const solid = isGlow ? 0 : look.solid;
    const level = flatLevel(solid > 0 ? baseAlpha : 1, false);
    if (field) particles.instanced = true;
    const flight = spec.flight;
    const offset = spec.depthOffset;
    const weather = !SLIM_2D && spread === "weather";
    const flatCurtain = def.category === "weather" && !spread && !spec.depth;
    const response = !SLIM_2D && !field && !clock.ground && !spec.orbit && !spec.pull && !weather && (flight || ay < 0 && !flatCurtain) && impactFor(spec);
    const spatial = !!flight || field && spatialField(field);
    const track = !inferred && flight?.path && offset === void 0 && !sheet && !spec.each && !stretch && typeof spec.color !== "function" ? { ...spec, ...flight, color: spec.color } : void 0;
    const source = field ?? track;
    const packet = source && fieldPacket(source, {
      index,
      look,
      top,
      vertical,
      ax,
      ay,
      drag,
      paint: paint2,
      alphaOver,
      period,
      emit: emit2,
      turns,
      shape,
      soft,
      param,
      add,
      outline,
      solid,
      level,
      rotMode,
      picAspect: pic ? picAspect : 0,
      floor: clock.ground ? null : look.floor
    });
    const p = PARTICLE;
    const pr = p.r;
    return {
      particles,
      draw(run) {
        const n = particles.count;
        const base = (clock.stop ? run.stopAge : 0) + clock.at;
        let lt = (run.age - base - m.delay) * m.rate;
        if (lt < 0 && lt > -TICK) lt = 0;
        if (!(lt >= 0)) return;
        const stopLt = Math.min(window2, clock.stop || run.reversed ? Infinity : (run.stopAge - base - m.delay) * m.rate);
        ending(spec, clock, run, m);
        const endA = END.a;
        const endS = END.s;
        const endO = END.o;
        const pending2 = run.frame.deferSpatial && spatial && (field || track) && particles.limit > 0 && lt < Math.min(stopLt, period === Infinity ? emit2 : Infinity) + maxOf(spec.life);
        if (pending2) run.frame.needsSpatial = true;
        const contact2 = !SLIM_2D && response && run.frame.contact;
        const floored = !SLIM_2D && !clock.ground && floorView(run.view);
        const world = floored && (spatial || !!contact2) && !pending2 && !run.frame.flatParticles;
        const frame = run.frame;
        const depth2 = !SLIM_2D && offset !== void 0 && spatialDepth(run);
        const anchored = !SLIM_2D && spread && spread !== "cloud";
        const uprightWorld = floored && (Boolean(anchored) || depth2 || world && !inferred);
        const pl = placed(run, clock.ground, spec.flat === true, m, uprightWorld);
        const rainFloor = !SLIM_2D && weather && !floor && frame.contact ? localFloor(frame.contact, pl, run.ox, run.oy, run.oz) : void 0;
        const upright2 = pic?.upright === true ? uprightRot(pl, run.view) : null;
        if (packet && (!track || !pending2 && !run.frame.skipPaths && (world || run.frame.lazyPaths || track.path && run.fieldPaths?.[track.path]))) {
          packet(run, pl, particles, lt, stopLt, endA * (clock.loop ? run.rise : 1), endS, endO, upright2, pic, world);
          return;
        }
        const surface = !SLIM_2D && world && contact2 && response && !inferred ? { ...response, y: localFloor(contact2, pl, run.ox, run.oy, run.oz) } : null;
        if (!SLIM_2D && (world && flight && inferred || spread === "cloud" && !surface)) {
          pl.bnx = -run.view.groundY[0];
          pl.bny = -run.view.groundY[1];
          pl.bnz = -run.view.groundY[2];
        }
        const path = !SLIM_2D && inferred && world && flight?.path && !frame.skipPaths ? run.fieldPaths?.[flight.path] ?? frame.reach?.path(flight.path) : void 0;
        const stretching = amount > 0 && cap2 > 1 && Number.isFinite(cap2) && !run.reduced && !pic;
        const texBefore = frame.tex;
        if (pic) frame.tex = sheet ?? pic;
        const finite3 = period !== Infinity;
        const until = frame.markCount + particles.limit;
        for (let rank2 = 0; rank2 < particles.candidates && frame.markCount < until; rank2++) {
          const i = particles.index(rank2, run.seed, index);
          const bi = emit2 > 0 ? emit2 * (i + hash01(run.seed, index, i, 7919)) / n : 0;
          let k = 0;
          let age = lt - bi;
          if (finite3) {
            k = Math.floor(age / period);
            age -= k * period;
            if (k * period + bi > stopLt) {
              k -= 1;
              age += period;
            }
            if (k * period + bi > stopLt) continue;
            if (k < 0 && !run.seamless) continue;
          } else if (age < 0 || bi > stopLt) continue;
          RNG.reset(hash(run.seed, index, i, !finite3 ? 0 : run.seamless ? turnOf(k, turns) : k));
          pr[0] = RNG.next();
          pr[1] = RNG.next();
          pr[2] = RNG.next();
          pr[3] = RNG.next();
          const life = Math.min(pick(spec.life, RNG.next(), 1), period);
          if (age >= life) continue;
          const u = age / life;
          let x0 = 0;
          let y0 = 0;
          let outward = RNG.next() * TAU;
          const ra = RNG.next();
          const rb = RNG.next();
          if (from.shape === "disc" || from.shape === "ring") {
            const ang = ra * TAU;
            const rad = from.shape === "ring" ? from.r : from.r * Math.sqrt(rb);
            x0 = Math.cos(ang) * rad + (from.at?.[0] ?? 0);
            y0 = Math.sin(ang) * rad + (from.at?.[1] ?? 0);
            outward = ang;
          } else if (from.shape === "arc") {
            const ang = lerp(from.a0, from.a1, ra);
            x0 = Math.cos(ang) * from.r + (from.at?.[0] ?? 0);
            y0 = Math.sin(ang) * from.r + (from.at?.[1] ?? 0);
            outward = ang;
          } else if (from.shape === "box") {
            x0 = (ra - 0.5) * from.w + (from.at?.[0] ?? 0);
            y0 = (rb - 0.5) * from.h + (from.at?.[1] ?? 0);
          } else if (from.shape === "line") {
            x0 = lerp(from.from[0], from.to[0], ra);
            y0 = lerp(from.from[1], from.to[1], ra);
          } else {
            x0 = from.at?.[0] ?? 0;
            y0 = from.at?.[1] ?? 0;
          }
          const cone = RNG.next() - 0.5;
          const theta = vertical ? cone * TAU : spec.dir === void 0 ? outward + cone * (spec.spread ?? 0) : spec.dir + cone * (spec.spread ?? 0.5);
          let gx = ax;
          let gy = ay;
          if (top && look.lift !== 0 && (vertical || spec.dir === void 0)) {
            const bearing = vertical ? theta : outward;
            gx += Math.cos(bearing) * look.lift;
            gy += Math.sin(bearing) * look.lift;
          }
          const speed = pick(spec.speed, RNG.next(), 0);
          let z = 0, vz = 0, plane = speed, launchZ = 0, startZ = 0;
          if (!SLIM_2D && world && flight) {
            const height2 = 2 * (inferred ? pr[3] : ra) - 1, rad = flight.from3d.r * Math.cbrt(rb);
            const radius = rad * Math.sqrt(1 - height2 * height2);
            if (!inferred) {
              x0 = flight.from3d.at[0] + Math.cos(outward) * radius;
              y0 = flight.from3d.at[1] + Math.sin(outward) * radius;
            }
            const tilt = (flight.tilt ?? 0) + Math.asin(2 * pr[3] - 1) * 0.74;
            const dragZ = flight.dragZ ?? drag, launch = Math.sin(tilt) * speed;
            const decayZ = Math.exp(-dragZ * age);
            startZ = flight.from3d.at[2] + height2 * rad;
            launchZ = launch;
            z = startZ + launch * (dragZ > 1e-4 ? (1 - decayZ) / dragZ : age);
            vz = launch * decayZ;
            if (flight.flowZ) z += flight.flowZ * age * Math.sin(6 * pr[1] + age);
            if (inferred) {
              z = height2 * rad * 0.4 + (path ? pathDepth(path, hash(run.seed, index), i, u) * (flight.pathScale ?? 1) : z * 0.3);
              vz *= 0.3;
            } else plane *= Math.cos(tilt);
          }
          const vx = Math.cos(theta) * plane;
          const vy = Math.sin(theta) * plane;
          const { d, g, decay } = dragTerms(drag, age, SPRITE_DRAG);
          if (!SLIM_2D && spread === "cloud") {
            const edge = from.shape === "arc" || from.shape === "line";
            const width = from.shape === "box" ? from.w * 0.16 : from.shape === "disc" || from.shape === "ring" ? from.r * 0.35 : 0;
            const h = 2 * pr[3] - 1;
            startZ = h * Math.min(width, def.extent * 0.16);
            launchZ = h * Math.min(Math.abs(speed) * 0.24, def.extent * 0.14 / life) * (edge ? 0.5 : 1);
            z = startZ + launchZ * d;
          } else if (!SLIM_2D && spread === "burst") {
            const r = from.shape === "disc" || from.shape === "ring" ? from.r : 0;
            const h = 2 * pr[3] - 1;
            startZ = h * r * 0.65;
            launchZ = h * speed * (spec.dir === void 0 ? 0.68 : 0.22);
            z = startZ + launchZ * d;
          }
          let x = x0 + vx * d + gx * g;
          let y = y0 + vy * d + gy * g;
          let vxNow = vx * decay + gx * d;
          let vyNow = vy * decay + gy * d;
          let splat = 0;
          if (!SLIM_2D && surface && !floor) {
            bounced(x0, Math.max(surface.y, y0), vx, vy, gx, gy, drag, age, surface, startZ, launchZ, flight?.dragZ);
            if (FLIGHT2.landed && surface.limit < 0) continue;
            if (FLIGHT2.landed && surface.limit === 0) {
              splat = Math.min(1, FLIGHT2.since / 0.09);
              if (splat === 1) continue;
            }
            x = FLIGHT2.x;
            y = FLIGHT2.y;
            vxNow = FLIGHT2.vx;
            vyNow = FLIGHT2.vy;
            z = FLIGHT2.z;
            vz = FLIGHT2.vz;
            if (flight?.flowZ && !FLIGHT2.landed) z += flight.flowZ * age * Math.sin(6 * pr[1] + age);
          } else if (floor) {
            bounced(x0, y0, vx, vy, gx, gy, drag, age, floor);
            x = FLIGHT2.x;
            y = FLIGHT2.y;
            vxNow = FLIGHT2.vx;
            vyNow = FLIGHT2.vy;
          }
          if (spec.wobble) {
            const w = age * spec.wobble.freq;
            x += spec.wobble.amp * noise1(w + pr[0] * 97, 11);
            y += spec.wobble.amp * noise1(w + pr[1] * 97, 23);
            if (stretching) {
              const scale = spec.wobble.amp * spec.wobble.freq;
              vxNow += scale * noiseSlope(w + pr[0] * 97, 11);
              vyNow += scale * noiseSlope(w + pr[1] * 97, 23);
            }
          }
          const omega = spec.orbit === void 0 ? 0 : pick(spec.orbit, RNG.next(), 0);
          const orbit = omega * age;
          if (orbit !== 0) {
            const c = Math.cos(orbit);
            const s = Math.sin(orbit);
            const tx = x * c - y * s;
            y = x * s + y * c;
            x = tx;
            const tvx = vxNow * c - vyNow * s;
            vyNow = vxNow * s + vyNow * c;
            vxNow = tvx;
          }
          if (stretching && omega !== 0) {
            vxNow -= omega * y;
            vyNow += omega * x;
          }
          if (spec.pull) {
            const t = at(spec.pull.over, u, 0);
            if (stretching) {
              const slope = pullSlope(spec.pull.over, u, life);
              vxNow = (1 - t) * vxNow + (spec.pull.to[0] - x) * slope;
              vyNow = (1 - t) * vyNow + (spec.pull.to[1] - y) * slope;
            }
            x = lerp(x, spec.pull.to[0], t);
            y = lerp(y, spec.pull.to[1], t);
          }
          if (jitter > 0) {
            const beat = Math.floor(run.age * 24 + 1e-6);
            x += (hash01(run.seed, index + 4096, i, beat) - 0.5) * 0.24 * jitter;
            y += (hash01(run.seed, index + 8192, i, beat) - 0.5) * 0.24 * jitter;
          }
          const size0 = pick(spec.size, RNG.next(), 1);
          const size = size0 * at(spec.sizeOver, u, 1) * (1 + (look.chunk - 1) * clamp01((0.8 - size0) / 0.5));
          const aspect = pick(spec.aspect, RNG.next(), 1);
          const spin = spec.spin === void 0 ? 0 : pick(spec.spin, RNG.next(), 0) * age;
          const rot = rotMode === "velocity" ? arrow || spec.rot !== void 0 || aspect >= 1.25 ? Math.atan2(vyNow, vxNow) : 0 : rotMode === "radial" ? Math.atan2(y, x) : pick(rotMode, RNG.next(), 0) + spin;
          paint2(u, pr[2], RGB);
          p.i = i;
          p.n = n;
          p.u = u;
          p.age = age;
          p.life = life;
          p.x = x;
          p.y = y;
          p.z = spec.depth ? (pr[3] - 0.5) * spec.depth : z;
          p.vx = vxNow;
          p.vy = vyNow;
          p.size = size;
          p.aspect = aspect;
          p.rot = rot;
          const lifeFade = at(alphaOver, u, 1);
          p.alpha = baseAlpha * lifeFade;
          p.rgb[0] = RGB[0];
          p.rgb[1] = RGB[1];
          p.rgb[2] = RGB[2];
          p.glow = add;
          if (spec.each) spec.each(p);
          if (!SLIM_2D && weather && rainFloor !== void 0 && from.shape === "box") {
            if (spec.name === "splashes") p.y += rainFloor - (from.at?.[1] ?? 0) + from.h / 2;
            else if (p.y < rainFloor) continue;
          }
          if (!SLIM_2D && spread && !p.z) {
            const h = 2 * pr[3] - 1;
            if (spread === "column" && from.shape === "box") {
              p.z = from.w * Math.sqrt(ra * (1 - ra)) * h;
            } else if (spread === "shell") {
              const tilt = h * 1.25;
              p.z = p.y * Math.sin(tilt);
              p.y *= Math.cos(tilt);
            }
          }
          if (!SLIM_2D && splat) {
            p.rot = 0;
            p.size *= 0.48;
            p.aspect = 3 + splat * 4;
            p.alpha *= 1 - splat;
          }
          if (stretching && !splat) stretchMark(p, pl, run.view, m.rate, amount, cap2, vz);
          const eachFade = spec.each && p.alpha < baseAlpha * lifeFade ? Math.max(0, p.alpha) / (baseAlpha * lifeFade) : 1;
          if (blent) p.glow = add;
          if (floor && y0 >= floor.y && p.y < floor.y) p.y = floor.y;
          let wx = 0;
          let wy = 0;
          let wz = 0;
          if (spec.world) {
            run.originAt(own ? base + m.delay + ((finite3 ? k * period : 0) + bi) / m.rate : base + (finite3 ? k * period : 0) + bi, ORIGIN);
            wx = ORIGIN[0] - run.ox;
            wy = ORIGIN[1] - run.oy;
            wz = ORIGIN[2] - run.oz;
          }
          if (!SLIM_2D && surface && contact2) {
            const n2 = contact2.normal;
            p.y = Math.max(p.y, surface.y - (wx * n2[0] + wy * n2[1] + wz * n2[2]) / Math.max(1e-8, pl.s));
          }
          if (offset !== void 0) p.z = depth2 ? p.z + (typeof offset === "function" ? offset(p) : offset) : 0;
          let alpha = p.alpha * endA * (clock.loop ? run.rise : 1);
          let sized = p.size * endS;
          if (solid > 0) {
            sized *= level.size;
            alpha *= level.a;
            const fade2 = clamp01(lifeFade * eachFade * endA * (clock.loop ? run.rise : 1));
            if (fade2 > 3e-3 && fade2 < 1) {
              sized *= fade2 ** (solid * 0.5);
              alpha *= fade2 ** -solid;
            }
          }
          frame.mark(
            pl,
            p.x,
            p.y,
            p.z,
            sized,
            pic ? picAspect : p.aspect,
            upright2 ?? p.rot,
            shape,
            p.rgb[0],
            p.rgb[1],
            p.rgb[2],
            alpha * endO,
            sheet ? sheetTime(sheet, age, u, pr[2]) : soft,
            param,
            p.glow,
            outline,
            pr[2],
            u,
            wx,
            wy,
            wz
          );
        }
        if (pic) frame.tex = texBefore;
      }
    };
  }
  var PX = [];
  var PY = [];
  var PZ = [];
  var ribbonLocal = [];
  function strip(frame, count2, nx, ny, nz, width, paint2, paintAt, alpha, add, soft, fnx = nx, fny = ny, fnz = nz) {
    let lx = 0, ly = 0, lz = 0, lr = 0, lg = 0, lb = 0, rx = 0, ry = 0, rz = 0, lq = 0;
    for (let j = 0; j < count2; j += 1) {
      const a = Math.max(0, j - 1);
      const b = Math.min(count2 - 1, j + 1);
      const tx = (PX[b] ?? 0) - (PX[a] ?? 0);
      const ty = (PY[b] ?? 0) - (PY[a] ?? 0);
      const tz = (PZ[b] ?? 0) - (PZ[a] ?? 0);
      let sx = ny * tz - nz * ty;
      let sy = nz * tx - nx * tz;
      let sz = nx * ty - ny * tx;
      let len = Math.hypot(sx, sy, sz);
      if (len < 1e-4) {
        sx = fny * tz - fnz * ty;
        sy = fnz * tx - fnx * tz;
        sz = fnx * ty - fny * tx;
        len = Math.hypot(sx, sy, sz) || 1;
      }
      const q = count2 > 1 ? j / (count2 - 1) : 0;
      const w = width(q) / len;
      sx *= w;
      sy *= w;
      sz *= w;
      const cx = PX[j] ?? 0;
      const cy = PY[j] ?? 0;
      const cz = PZ[j] ?? 0;
      paint2(paintAt(q), 0, RGB);
      if (j > 0) {
        const nlx = cx - sx, nly = cy - sy, nlz = cz - sz, nrx = cx + sx, nry = cy + sy, nrz = cz + sz;
        const mx = (lx + rx + nlx + nrx) / 4, my = (ly + ry + nly + nry) / 4, mz = (lz + rz + nlz + nrz) / 4;
        const mq = (lq + q) / 2, mr = (lr + RGB[0]) / 2, mg = (lg + RGB[1]) / 2, mb = (lb + RGB[2]) / 2;
        frame.vert(lx, ly, lz, add, lq, -1, soft, lr, lg, lb, alpha);
        frame.vert(rx, ry, rz, add, lq, 1, soft, lr, lg, lb, alpha);
        frame.vert(mx, my, mz, add, mq, 0, soft, mr, mg, mb, alpha);
        frame.vert(rx, ry, rz, add, lq, 1, soft, lr, lg, lb, alpha);
        frame.vert(nrx, nry, nrz, add, q, 1, soft, RGB[0], RGB[1], RGB[2], alpha);
        frame.vert(mx, my, mz, add, mq, 0, soft, mr, mg, mb, alpha);
        frame.vert(nrx, nry, nrz, add, q, 1, soft, RGB[0], RGB[1], RGB[2], alpha);
        frame.vert(nlx, nly, nlz, add, q, -1, soft, RGB[0], RGB[1], RGB[2], alpha);
        frame.vert(mx, my, mz, add, mq, 0, soft, mr, mg, mb, alpha);
        frame.vert(nlx, nly, nlz, add, q, -1, soft, RGB[0], RGB[1], RGB[2], alpha);
        frame.vert(lx, ly, lz, add, lq, -1, soft, lr, lg, lb, alpha);
        frame.vert(mx, my, mz, add, mq, 0, soft, mr, mg, mb, alpha);
      }
      lx = cx - sx;
      ly = cy - sy;
      lz = cz - sz;
      rx = cx + sx;
      ry = cy + sy;
      rz = cz + sz;
      lr = RGB[0];
      lg = RGB[1];
      lb = RGB[2];
      lq = q;
    }
  }
  function ribbonLayer(spec, def, look, m, part) {
    let bow;
    const clock = clockOf(spec, def);
    const paint2 = compilePaint(spec.color, look);
    const segments = Math.max(2, spec.segments ?? 24);
    const add = addOf(look, clamp01(spec.glow ?? 0.5) * look.glow);
    const taper = spec.taper ?? ((q) => Math.sin(Math.PI * q) ** 0.6);
    return {
      draw(run) {
        if (phase(clock, run, m) < 0) return;
        const u = PHASE.u;
        const head = clamp01(at(spec.head, u, 1));
        const tail = clamp01(at(spec.tail, u, 0));
        ending(spec, clock, run, m);
        const endS = END.s;
        const endO = END.o;
        let alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
        if (!(head - tail >= 1e-4) || !(alpha * endO > 3e-3)) return;
        let thin = 1;
        if (look.solid > 0 && alpha < 1) {
          thin = alpha ** look.solid;
          alpha **= 1 - look.solid;
        }
        const pl = placed(run, clock.ground, true, m);
        const { frame, view } = run;
        const depth2 = !SLIM_2D && spatialDepth(run);
        let authored = false;
        for (let j = 0; j <= segments; j += 1) {
          const pt = spec.path(lerp(tail, head, j / segments), u);
          if (!SLIM_2D && pt.length === 3) authored = true;
          if (depth2) {
            ribbonLocal[3 * j] = pt[0];
            ribbonLocal[3 * j + 1] = pt[1];
            ribbonLocal[3 * j + 2] = pt[2] ?? 0;
            if (authored) continue;
          }
          PX[j] = pl.ox + pl.s * (pl.bxx * pt[0] + pl.byx * pt[1]);
          PY[j] = pl.oy + pl.s * (pl.bxy * pt[0] + pl.byy * pt[1]);
          PZ[j] = pl.oz + pl.s * (pl.bxz * pt[0] + pl.byz * pt[1]);
        }
        if (!SLIM_2D && authored && depth2) {
          const world = !clock.ground && floorView(view);
          const pos = world ? placed(run, false, false, m, true) : pl;
          for (let j = 0; j <= segments; j += 1) {
            const x = ribbonLocal[3 * j], y = ribbonLocal[3 * j + 1], z = ribbonLocal[3 * j + 2];
            PX[j] = pos.ox + pos.s * (pos.bxx * x + pos.byx * y + pos.bnx * z);
            PY[j] = pos.oy + pos.s * (pos.bxy * x + pos.byy * y + pos.bny * z);
            PZ[j] = pos.oz + pos.s * (pos.bxz * x + pos.byz * y + pos.bnz * z);
          }
        }
        if (!SLIM_2D && !authored && frame.reach && run.depthLayout !== false && !run.reduced && !frame.clip && !frame.blend && (bow ??= ribbonDepth(def, spec, look, part))) {
          const span = Math.hypot(PX[segments] - PX[0], PY[segments] - PY[0], PZ[segments] - PZ[0]);
          const bend = Math.min(span * 0.085, pl.s * def.extent * 0.12);
          const axis = run.view.groundY;
          if (bend > 0) {
            for (let j = 1; j < segments; j++) {
              const t = j / segments, z = 4 * bend * t * (1 - t);
              PX[j] = PX[j] - z * axis[0];
              PY[j] = PY[j] - z * axis[1];
              PZ[j] = PZ[j] - z * axis[2];
            }
            frame.reach.used?.("layout");
          }
        }
        const half = at(spec.width, u, 0.1) * 0.5 * pl.s * thin * endS;
        const billboard = !SLIM_2D && !clock.ground && pl.aimed;
        strip(
          run.frame,
          segments + 1,
          billboard ? view.normal[0] : pl.bnx,
          billboard ? view.normal[1] : pl.bny,
          billboard ? view.normal[2] : pl.bnz,
          (q) => half * taper(q),
          paint2,
          (q) => lerp(tail, head, q),
          alpha * endO,
          add,
          look.edge,
          pl.bnx,
          pl.bny,
          pl.bnz
        );
      }
    };
  }
  function trailLayer(spec, def, look, m) {
    const clock = clockOf(spec, def);
    const paint2 = compilePaint(spec.color, look);
    const segments = Math.max(2, spec.segments ?? 20);
    const add = addOf(look, clamp01(spec.glow ?? 0.6) * look.glow);
    return {
      draw(run) {
        if (phase(clock, run, m) < 0) return;
        const u = PHASE.u;
        ending(spec, clock, run, m);
        const endS = END.s;
        const endO = END.o;
        let alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
        if (!(alpha * endO > 3e-3)) return;
        let thin = 1;
        if (look.solid > 0 && alpha < 1) {
          thin = alpha ** look.solid;
          alpha **= 1 - look.solid;
        }
        const pl = placed(run, clock.ground, true, m);
        const end = run.reversed ? run.rawAge : Math.min(run.rawAge, run.stopAge);
        for (let j = 0; j <= segments; j += 1) {
          run.originAt(Math.max(0, end - spec.length * (1 - j / segments)), ORIGIN);
          PX[j] = ORIGIN[0];
          PY[j] = ORIGIN[1];
          PZ[j] = ORIGIN[2];
        }
        if (m.tf) {
          const mx = pl.ox - run.ox;
          const my = pl.oy - run.oy;
          const mz = pl.oz - run.oz;
          for (let j = 0; j <= segments; j += 1) {
            PX[j] = (PX[j] ?? 0) + mx;
            PY[j] = (PY[j] ?? 0) + my;
            PZ[j] = (PZ[j] ?? 0) + mz;
          }
        }
        const half = at(spec.width, u, 0.1) * 0.5 * pl.s * thin * endS;
        const billboard = !SLIM_2D && !clock.ground && pl.aimed;
        strip(
          run.frame,
          segments + 1,
          billboard ? run.view.normal[0] : pl.bnx,
          billboard ? run.view.normal[1] : pl.bny,
          billboard ? run.view.normal[2] : pl.bnz,
          (q) => half * q ** 0.7,
          paint2,
          (q) => q,
          alpha * endO,
          add,
          look.edge,
          pl.bnx,
          pl.bny,
          pl.bnz
        );
      }
    };
  }
  function shapeItem(def) {
    return {
      kind: "shape",
      def,
      screen: false,
      anchor: null,
      pos: [0, 0, 0],
      u: [1, 0, 0],
      v: [0, 1, 0],
      p: new Float32Array(16),
      c: new Float32Array(12),
      t: [0, 0, 0, 1],
      add: 0,
      aspect: 1,
      unit: 0
    };
  }
  function fillShape(item, shape, spec, look, u, playSeed, hw, hh, closing, end = 0, thinSlot = -1, thin = 1) {
    let slot = 0;
    for (const name in shape.params) {
      if (slot >= 16) break;
      const v = at(spec.p?.[name], u, shape.params[name] ?? 0);
      const w = closing ? v * at(closing[name], end, 1) : v;
      item.p[slot] = slot === thinSlot ? w * thin : w;
      slot += 1;
    }
    const c0 = look.rgb[spec.color ?? "primary"];
    const c1 = look.rgb[spec.color2 ?? spec.color ?? "primary"];
    const c2 = look.rgb[spec.color3 ?? spec.color2 ?? spec.color ?? "primary"];
    item.c.set(c0, 0);
    item.c.set(c1, 4);
    item.c.set(c2, 8);
    item.c[3] = playSeed;
    item.c[7] = hw;
    item.c[11] = hh;
  }
  function orientedPlace(run, spec, m, pos, out) {
    const ground = spec.space === "ground";
    if (SLIM_2D) {
      return placed(run, ground, true, m);
    } else {
      const spatial = (pos.length === 3 || spec.facing !== void 0) && spatialDepth(run);
      if (out) out.spatialPos = spatial && pos.length === 3;
      if (!spatial) return placed(run, ground, true, m);
      const world = pos.length === 3 && !ground && floorView(run.view);
      const pl = placed(run, ground, true, m, world);
      const facing = spec.facing ?? (ground ? "floor" : "camera");
      if (pl.aimed) {
        const sx = Math.hypot(pl.bxx, pl.bxy, pl.bxz) || 1;
        const sy = Math.hypot(pl.byx, pl.byy, pl.byz) || 1;
        if (facing === "camera") {
          const tf = m.tf;
          const c = tf ? Math.cos(tf.rot) : 1;
          const sn = tf ? Math.sin(tf.rot) : 0;
          const rx = run.view.right, up2 = run.view.up;
          pl.fxx = (rx[0] * c + up2[0] * sn) * sx;
          pl.fxy = (rx[1] * c + up2[1] * sn) * sx;
          pl.fxz = (rx[2] * c + up2[2] * sn) * sx;
          pl.fyx = (up2[0] * c - rx[0] * sn) * sy;
          pl.fyy = (up2[1] * c - rx[1] * sn) * sy;
          pl.fyz = (up2[2] * c - rx[2] * sn) * sy;
          pl.lying = false;
        } else if (facing === "upright") {
          pl.fxx = pl.bxx;
          pl.fxy = pl.bxy;
          pl.fxz = pl.bxz;
          pl.fyx = pl.byx;
          pl.fyy = pl.byy;
          pl.fyz = pl.byz;
          pl.lying = false;
        } else {
          const bx = pl.bxx / sx, by_ = pl.bxy / sx, bz = pl.bxz / sx;
          const ux = pl.byx / sy, uy = pl.byy / sy, uz = pl.byz / sy;
          const fx0 = facing === "floor" ? 0 : facing[0];
          const fy0 = facing === "floor" ? 1 : facing[1];
          const fz0 = facing === "floor" ? 0 : facing[2];
          let nx = fx0 * bx + fy0 * ux + fz0 * pl.bnx;
          let ny = fx0 * by_ + fy0 * uy + fz0 * pl.bny;
          let nz = fx0 * bz + fy0 * uz + fz0 * pl.bnz;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;
          const db = bx * nx + by_ * ny + bz * nz;
          let tx = bx - db * nx, ty = by_ - db * ny, tz = bz - db * nz;
          let tLen = Math.hypot(tx, ty, tz);
          if (tLen < 1e-4) {
            const dn = pl.bnx * nx + pl.bny * ny + pl.bnz * nz;
            tx = pl.bnx - dn * nx;
            ty = pl.bny - dn * ny;
            tz = pl.bnz - dn * nz;
            tLen = Math.hypot(tx, ty, tz) || 1;
          }
          tx /= tLen;
          ty /= tLen;
          tz /= tLen;
          const vx = ny * tz - nz * ty, vy = nz * tx - nx * tz, vz = nx * ty - ny * tx;
          pl.fxx = tx * sx;
          pl.fxy = ty * sx;
          pl.fxz = tz * sx;
          pl.fyx = vx * sy;
          pl.fyy = vy * sy;
          pl.fyz = vz * sy;
          const gn = run.view.groundN;
          pl.lying = Math.abs(nx * gn[0] + ny * gn[1] + nz * gn[2]) > 0.999;
        }
        return pl;
      }
      const onFloor = facing !== "camera";
      const face2 = onFloor === ground && !world ? pl : placed(run, onFloor, true, m);
      pl.lying = face2.lying;
      pl.fxx = face2.bxx;
      pl.fxy = face2.bxy;
      pl.fxz = face2.bxz;
      pl.fyx = face2.byx;
      pl.fyy = face2.byy;
      pl.fyz = face2.byz;
      if (facing !== "camera" && facing !== "floor") {
        const x = facing === "upright" ? 0 : facing[0];
        const y = facing === "upright" ? 0 : ground ? facing[2] : facing[1];
        const z = facing === "upright" ? 1 : ground ? -facing[1] : facing[2];
        const h = Math.hypot(x, z), length = Math.hypot(h, y);
        const c = h ? z / h : 1, s = h ? x / h : 0;
        const tilt = length ? y / length : 0, rise = length ? h / length : 1;
        const sx = Math.hypot(face2.bxx, face2.bxy, face2.bxz), sy = Math.hypot(face2.byx, face2.byy, face2.byz);
        const across = s * sx / (sy || 1), along = s * sy / (sx || 1);
        pl.fxx = c * face2.bxx + across * face2.byx;
        pl.fxy = c * face2.bxy + across * face2.byy;
        pl.fxz = c * face2.bxz + across * face2.byz;
        pl.fyx = tilt * (c * face2.byx - along * face2.bxx) + rise * sy * face2.bnx;
        pl.fyy = tilt * (c * face2.byy - along * face2.bxy) + rise * sy * face2.bny;
        pl.fyz = tilt * (c * face2.byz - along * face2.bxz) + rise * sy * face2.bnz;
        pl.lying = h === 0 && length > 0;
      }
      return pl;
    }
  }
  function placeQuad(pl, x, y, z, rot, hw, hh, out) {
    const s = pl.s;
    out.pos[0] = pl.ox + s * (pl.bxx * x + pl.byx * y + (z ? pl.bnx * z : 0));
    out.pos[1] = pl.oy + s * (pl.bxy * x + pl.byy * y + (z ? pl.bny * z : 0));
    out.pos[2] = pl.oz + s * (pl.bxz * x + pl.byz * y + (z ? pl.bnz * z : 0));
    const c = Math.cos(rot), sn = Math.sin(rot), a = hw * s, b = hh * s;
    out.u[0] = (pl.fxx * c + pl.fyx * sn) * a;
    out.u[1] = (pl.fxy * c + pl.fyy * sn) * a;
    out.u[2] = (pl.fxz * c + pl.fyz * sn) * a;
    out.v[0] = (pl.fyx * c - pl.fxx * sn) * b;
    out.v[1] = (pl.fyy * c - pl.fxy * sn) * b;
    out.v[2] = (pl.fyz * c - pl.fxz * sn) * b;
  }
  function shapeLayer(shape, spec, def, look, index, m, matter2, foreshortened = false) {
    const clock = clockOf(spec, def);
    const turns = clock.loop ? turnsOf(def, clock.dur, m.rate) : 1;
    const item = shapeItem(shape);
    const add = addOf(look, clamp01(spec.glow ?? 0.5) * look.glow);
    const sizeX = typeof spec.size === "object" ? spec.size[0] : spec.size;
    const sizeY = typeof spec.size === "object" ? spec.size[1] : spec.size;
    const solid = look.solid;
    const flat = solid > 0 ? flatShape(shape, spec.alpha) : null;
    const override = typeof look.mark === "object" ? look.mark : null;
    const sheet = sheetOf(look.mark === void 0 && spec.sheet ? look.pictures?.[spec.sheet] ?? null : override, look);
    const pic = override ?? sheet;
    const stand = pic ? pictureMark(pic, sheet) : typeof look.mark === "string" ? { shape: SPRITE_SHAPES.get(look.mark) ?? 0, param: 0.35, aspect: 1 } : null;
    const soft = look.mark === "glow";
    const standAdd = pic ? addOf(look, 0) : add;
    const particles = stand ? new ParticleSlots(1, clock.at + m.delay, clock.stop) : void 0;
    if (particles && !clock.loop) particles.until = particles.at + (clock.dur + TICK) / m.rate;
    const centre = (u) => typeof spec.pos === "function" ? spec.pos(u) : spec.pos ?? [0, 0];
    const layer = {
      particles,
      shapePos: spec.pos ? (run) => phase(clock, run, m) < 0 ? void 0 : centre(PHASE.u) : void 0,
      draw(run, sampled) {
        const lt = phase(clock, run, m);
        if (lt < 0) return;
        const u = PHASE.u;
        ending(spec, clock, run, m);
        const own = at(spec.alpha, u, 1);
        const fade2 = END.a * (clock.loop ? run.rise : 1);
        if (stand) {
          if (particles?.limit === 0) return;
          let a = own * fade2;
          let k = END.s;
          if (solid > 0 && !soft && a > 3e-3 && a < 1) {
            k *= a ** (solid * 0.5);
            a **= 1 - solid;
          }
          const w = at(sizeX, u, 1) * k;
          const h = at(sizeY, u, 1) * k;
          if (!(a * END.o > 3e-3) || !(w > 0) || !(h > 0) || !Number.isFinite(w + h + a)) return;
          const pos2 = sampled ?? centre(u);
          const pl2 = orientedPlace(run, spec, m, pos2, layer);
          const c0 = look.rgb[spec.color ?? "primary"];
          const frame = run.frame;
          const texBefore = frame.tex;
          if (pic) frame.tex = sheet ?? pic;
          frame.mark(
            pl2,
            pos2[0],
            pos2[1],
            layer.spatialPos ? pos2[2] : 0,
            pic ? Math.min(h, w / stand.aspect) : h,
            pic ? stand.aspect : w / h,
            pic?.upright === true ? uprightRot(pl2, run.view) : at(spec.rot, u, 0),
            stand.shape,
            c0[0],
            c0[1],
            c0[2],
            a * END.o,
            sheet ? sheetTime(sheet, u * clock.dur, u, hash01(run.seed, index)) : soft ? 1 : look.edge,
            stand.param,
            standAdd,
            !pic && !soft && look.outline > 0 && standAdd < 0.5 ? look.outline : 0,
            0.5,
            u
          );
          if (pic) frame.tex = texBefore;
          if (!SLIM_2D && matter2 && sheet && frame.volumeSlots !== void 0) {
            fillShape(item, shape, spec, look, u, hash01(run.seed, 37287), w, h);
            item.t[0] = lt;
            item.t[1] = u;
            item.t[2] = hash01(run.seed, index, PHASE.k);
            item.t[3] = a * END.o;
            item.add = add;
          }
          return;
        }
        if (flat) flatFade(flat, solid, clamp01(own / flat.peak * fade2));
        const alpha = own * fade2 * (flat ? FLAT.a : 1);
        const hw = at(sizeX, u, 1) * END.s * (flat ? FLAT.size : 1);
        let hh = at(sizeY, u, 1) * END.s * (flat ? FLAT.size : 1);
        if (!(alpha * END.o > 3e-3) || !(hw > 0) || !(hh > 0) || !Number.isFinite(hw + hh + alpha)) return;
        if (!SLIM_2D && foreshortened && hh < hw) hh = Math.sqrt(hw * hh);
        const pos = sampled ?? centre(u);
        const pl = orientedPlace(run, spec, m, pos, layer);
        placeQuad(pl, pos[0], pos[1], !SLIM_2D && layer.spatialPos ? pos[2] : 0, at(spec.rot, u, 0), hw, hh, item);
        item.lying = pl.lying;
        item.floor = pl.floor;
        fillShape(item, shape, spec, look, u, hash01(run.seed, 37287), hw, hh, clock.stop || run.end <= 0 ? void 0 : spec.close?.p, run.end, flat ? flat.slot : -1, FLAT.thin);
        item.t[0] = lt;
        item.t[1] = u;
        item.t[2] = hash01(run.seed, index, run.seamless ? turnOf(PHASE.k, turns) : PHASE.k);
        item.t[3] = alpha * END.o;
        item.add = add;
        item.aspect = hw / hh;
        run.frame.items.push(item);
      }
    };
    return !SLIM_2D && matter2 ? volumeLayer(matter2, layer, item) : layer;
  }
  function postLayer(shape, spec, def, look, index, m) {
    const clock = clockOf(spec, def);
    const item = shapeItem(shape);
    item.screen = true;
    const fallback = spec.fallback && spec.fallback !== "none" ? shapeLayer(spec.fallback.shape, spec.fallback.spec, def, look, index, m) : null;
    const flashAt = clock.at + m.delay;
    const flashDur = clock.dur / m.rate;
    return {
      particles: fallback?.particles,
      draw(run) {
        if (shape.warp && (!run.sceneImage || run.reduced)) {
          if (fallback && !run.reduced) fallback.draw(run);
          return;
        }
        if (spec.flash && run.reduced) return;
        const lt = phase(clock, run, m);
        if (lt < 0) return;
        const u = PHASE.u;
        ending(spec, clock, run, m);
        const alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
        const outAlpha = spec.flash ? Math.min(alpha * END.o, run.flashMax ?? 1) : alpha * END.o;
        if (!(outAlpha > 3e-3) || !Number.isFinite(outAlpha)) return;
        if (spec.flash && !run.flashOn(index, PHASE.k, (clock.stop ? run.stopAge : 0) + flashAt + PHASE.k * flashDur)) return;
        item.anchor = spec.anchored ? [run.ox, run.oy, run.oz] : null;
        item.pos[0] = run.ox;
        item.pos[1] = run.oy;
        item.pos[2] = run.oz;
        item.unit = run.s * m.size;
        fillShape(item, shape, spec, look, u, hash01(run.seed, 37287), 0, 0);
        item.t[0] = lt;
        item.t[1] = u;
        item.t[2] = hash01(run.seed, index);
        item.t[3] = outAlpha;
        item.add = 0;
        run.frame.items.push(item);
      }
    };
  }
  function textLayer(spec, def, look, fallbackText, m) {
    const clock = clockOf(spec, def);
    const font = look.theme.font;
    const item = {
      kind: "text",
      text: spec.text ?? fallbackText,
      family: font.family,
      weight: font.weight,
      outline: font.outline,
      pos: [0, 0, 0],
      u: [1, 0, 0],
      v: [0, 1, 0],
      rgba: [1, 1, 1, 1]
    };
    const rgb = look.rgb[spec.color];
    return {
      draw(run) {
        if (phase(clock, run, m) < 0 || item.text === "") return;
        const u = PHASE.u;
        ending(spec, clock, run, m);
        const alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
        const size = at(spec.size, u, 0.5) * END.s;
        if (!(alpha * END.o > 3e-3) || !(size > 0) || !Number.isFinite(size + alpha)) return;
        const pos = typeof spec.pos === "function" ? spec.pos(u) : spec.pos ?? [0, 0];
        const baseRot = at(spec.rot, u, 0);
        const k = size * 0.5;
        const spatial = !SLIM_2D && (pos.length === 3 || spec.facing !== void 0) && spatialDepth(run);
        if (spatial) {
          const pl = orientedPlace(run, spec, m, pos);
          placeQuad(pl, pos[0], pos[1], pos.length === 3 ? pos[2] : 0, baseRot, k, k, item);
          item.lying = pl.lying;
          item.floor = pl.floor;
        } else {
          const rot = m.tf ? baseRot + m.tf.rot : baseRot;
          const c = Math.cos(rot);
          const s = Math.sin(rot);
          const ku = m.tf ? k * m.tf.sx : k;
          const kv = m.tf ? k * m.tf.sy : k;
          const pl = placed(run, false, false, m);
          const su = ku * pl.s, sv = kv * pl.s;
          const rx = run.view.right;
          const up2 = run.view.up;
          item.pos[0] = pl.ox + pl.s * (rx[0] * pos[0] + up2[0] * pos[1]);
          item.pos[1] = pl.oy + pl.s * (rx[1] * pos[0] + up2[1] * pos[1]);
          item.pos[2] = pl.oz + pl.s * (rx[2] * pos[0] + up2[2] * pos[1]);
          item.u[0] = (rx[0] * c + up2[0] * s) * su;
          item.u[1] = (rx[1] * c + up2[1] * s) * su;
          item.u[2] = (rx[2] * c + up2[2] * s) * su;
          item.v[0] = (up2[0] * c - rx[0] * s) * sv;
          item.v[1] = (up2[1] * c - rx[1] * s) * sv;
          item.v[2] = (up2[2] * c - rx[2] * s) * sv;
          item.lying = false;
          item.floor = pl.floor;
        }
        item.rgba[0] = rgb[0];
        item.rgba[1] = rgb[1];
        item.rgba[2] = rgb[2];
        item.rgba[3] = alpha * END.o;
        run.frame.items.push(item);
      }
    };
  }
  function lightLayer(spec, def, look, m) {
    const clock = clockOf(spec, def);
    const rgb = look.rgb[spec.color];
    return {
      draw(run) {
        if (!run.lights || phase(clock, run, m) < 0) return;
        ending(spec, clock, run, m);
        const intensity = at(spec.intensity, PHASE.u, 1) * END.a * (clock.loop ? run.rise : 1) * END.o * run.lightGain;
        if (!(intensity > 3e-3) || !Number.isFinite(intensity)) return;
        const spatial = !SLIM_2D && spec.pos?.length === 3 && spatialDepth(run);
        const world = spatial && !clock.ground && floorView(run.view);
        const pl = placed(run, clock.ground, false, m, world);
        const x = spec.pos?.[0] ?? 0;
        const y = spec.pos?.[1] ?? 0;
        const z = spatial ? spec.pos?.[2] ?? 0 : 0;
        const light = {
          x: pl.ox + pl.s * (pl.bxx * x + pl.byx * y + pl.bnx * z),
          y: pl.oy + pl.s * (pl.bxy * x + pl.byy * y + pl.bny * z),
          z: pl.oz + pl.s * (pl.bxz * x + pl.byz * y + pl.bnz * z),
          r: rgb[0],
          g: rgb[1],
          b: rgb[2],
          intensity,
          radius: spec.radius * pl.s
        };
        if (run.reduced) reducedLights.add(light);
        run.frame.lights.push(light);
      }
    };
  }
  var Builder = class {
    layers = [];
    timed = [];
    motionFn = null;
    flashes = 0;
    flashClocks = [];
    loopSounds = 0;
    /** What was declared, in order: the layer kinds and the shapes they draw. For the registry and quality checks. */
    uses = [];
    /** The colour roles its layers paint with; null once a paint is code or a layer is a sim, whose roles cannot be told. */
    paints = /* @__PURE__ */ new Set();
    p;
    strength;
    get intensity() {
      this.strength.read = true;
      return this.strength.value;
    }
    duration;
    label;
    look;
    rand;
    def;
    density;
    top;
    naturalParts;
    reduced;
    inputs;
    aim;
    parts;
    /** Opacity of full-screen flashes (Styling.flash); at 0 they are left out. */
    flash;
    /** Peak opacity cap of full-screen flashes (Styling.flashMax); at 0 they are left out. */
    flashMax;
    /** Size of every particle (Styling.particleSize). */
    particleSize;
    /** Parts whose shapes a game's picture already stands in for. */
    pictured = /* @__PURE__ */ new Set();
    constructor(o) {
      this.def = o.def;
      this.look = o.look;
      this.p = o.params;
      this.strength = { value: o.intensity, read: false };
      this.duration = o.def.duration;
      this.label = o.text;
      this.rand = new Rng(hash(o.seed, 45341));
      this.density = o.density * (o.reduced ? 0.5 : 1);
      this.reduced = o.reduced;
      this.inputs = o.inputs;
      this.aim = o.aim;
      this.parts = o.parts ?? null;
      this.flash = o.flash ?? 1;
      this.flashMax = o.flashMax ?? 1;
      this.particleSize = o.particleSize ?? 1;
      this.top = o.top === true;
      this.naturalParts = o.naturalParts === true;
    }
    /** A particle layer's changes: its part's, with the play's particle size. */
    grains(mods) {
      return this.particleSize === 1 ? mods : { ...mods, size: mods.size * this.particleSize };
    }
    partMods(name) {
      return name !== void 0 && this.parts && Object.hasOwn(this.parts, name) ? this.parts[name] : void 0;
    }
    partOff(name) {
      return this.partMods(name)?.off === true;
    }
    /** How the game restyled the part a layer belongs to: its look and multipliers, or null when it is switched off. */
    part(name, ...paints) {
      let own = /* @__PURE__ */ new Set();
      for (const paint2 of paints) {
        if (typeof paint2 === "function") own = this.paints = null;
        else for (const r of typeof paint2 === "string" ? [paint2] : paint2 ?? []) {
          own?.add(r);
          this.paints?.add(r);
        }
      }
      const p = this.partMods(name);
      if (p?.off) return null;
      const nat = this.naturalParts && (!p || p.colors.length === 0 && p.hue === 0 && p.saturation === 1 && p.brightness === 1) ? naturalPartPalette(name, this.look.theme) : null;
      const base = nat ? applyPalette(this.look, nat) : this.look;
      if (!p) return { look: base, mods: NO_MODS };
      return { look: partLook(base, p, slotsOf(own), base.backdrop === "light" && this.def.timing !== "transition"), mods: modsOf(p) };
    }
    /** Called just after recording a paint or matter layer. The game's own part colours have priority. */
    paintedPart(spec) {
      const paint2 = spec.color;
      const ramp2 = Array.isArray(paint2) ? paint2 : void 0;
      const material = spec.material ?? ramp2?.material;
      const highlight = !!material && paint2 === "core" && "color2" in spec && spec.color2 === "primary" && spec.color3 === "secondary";
      const part = "color2" in spec || "color3" in spec ? this.part(spec.name, paint2, spec.color2, spec.color3, highlight ? "accent" : void 0) : this.part(spec.name, paint2);
      if (!material) return part;
      const use = this.uses[this.uses.length - 1];
      use.material = material;
      const roles = ramp2 ? [...ramp2] : typeof paint2 === "string" ? [paint2] : [];
      if ("color2" in spec && spec.color2) roles.push(spec.color2);
      if ("color3" in spec && spec.color3) roles.push(spec.color3);
      use.materialRoles = ramp2?.start === "head" ? roles.reverse() : roles;
      if (part) {
        part.look = materialLook(part.look, material, highlight);
        use.materialColors = roles.map((role) => part.look.rgb[role]);
      }
      return part;
    }
    get target() {
      return this.aim.target;
    }
    input(name, fallback) {
      return this.inputs.get(name) ?? fallback;
    }
    recoloured(part, own = false) {
      return !own && this.look.recoloured === true || part !== void 0 && wholeRecolour(this.parts?.[part]?.colors);
    }
    field(spec) {
      const use = { kind: "field", name: spec.name, at: spec.at ?? 0, when: spec.when ?? "start", ground: spec.space === "ground" };
      if (spec.from3d) use.from3d = spec.from3d;
      if (spec.path) use.path = spec.path;
      if ((spec.rate ?? spec.count) === 0) use.empty = true;
      this.uses.push(use);
      const part = this.paintedPart(spec);
      if (!part) {
        this.layers.push(OFF);
        return;
      }
      const i = this.layers.length, { look, mods } = part;
      const make13 = (s) => spritesLayer(s, this.def, look, i, this.density * mods.density, this.grains(mods), this.top, s);
      const flat = make13(spec);
      this.layers.push(dressed(SLIM_2D || spatialField(spec) ? flat : automaticLayer(
        flat,
        this.def,
        spec,
        look,
        this.parts?.[spec.name ?? ""],
        i,
        (rule) => make13({ ...spec, ...rule.launch })
      ), look));
    }
    sprites(spec) {
      const use = { kind: "sprites", ...spec.sheet ? { sheet: spec.sheet } : {}, name: spec.name, at: spec.at ?? 0, when: spec.when ?? "start", ground: spec.space === "ground" };
      if (spec.flight) use.from3d = spec.flight.from3d;
      if (spec.flight?.path) use.path = spec.flight.path;
      if ((spec.rate ?? spec.count) === 0) use.empty = true;
      this.uses.push(use);
      const part = this.paintedPart(spec);
      if (!part) {
        this.layers.push(OFF);
        return;
      }
      const i = this.layers.length, { look, mods } = part;
      const make13 = (s, l, inferred = false, paintLook = l, spread) => spritesLayer(
        s,
        this.def,
        l,
        i,
        this.density * mods.density,
        this.grains(mods),
        this.top,
        void 0,
        inferred,
        paintLook,
        spread
      );
      this.layers.push(dressed(SLIM_2D ? make13(spec, look) : automaticLayer(
        make13(spec, look),
        this.def,
        spec,
        look,
        this.parts?.[spec.name ?? ""],
        i,
        (rule, pic) => {
          if (!pic) {
            const depth2 = rule.spread === "weather" && spec.from?.shape === "box" ? this.p.area || spec.from.w : spec.depth;
            return make13({ ...spec, depth: depth2, flight: rule.launch }, look, !rule.spread, look, rule.spread);
          }
          const white = [1, 1, 1];
          return make13(spec, {
            ...look,
            mark: { ...pic, tint: true },
            rgb: { ...look.rgb, secondary: white, primary: white, accent: white, core: white }
          }, false, look);
        },
        void 0,
        shapeItem
      ), look));
    }
    ribbon(spec) {
      this.uses.push({ kind: "ribbon", name: spec.name, at: spec.at ?? 0, when: spec.when ?? "start", ground: spec.space === "ground" });
      const part = this.paintedPart(spec);
      this.layers.push(part ? dressed(ribbonLayer(spec, this.def, part.look, part.mods, this.parts?.[spec.name ?? ""]), part.look) : OFF);
    }
    trail(spec) {
      this.uses.push({ kind: "trail", name: spec.name, at: spec.at ?? 0, when: spec.when ?? "start", ground: spec.space === "ground" });
      const part = this.paintedPart(spec);
      this.layers.push(part ? dressed(trailLayer(spec, this.def, part.look, part.mods), part.look) : OFF);
    }
    shape(def, spec) {
      if (def.flash) throw new Error(`Flash "${def.name}" must use fx.post so the flash limiter can count it`);
      if (def.warp) throw new Error(`shape "${def.name}" is a warp: draw it with fx.post(shape, { anchored: true, fallback }), not fx.shape`);
      this.uses.push({ kind: "shape", ...spec.sheet ? { sheet: spec.sheet } : {}, name: spec.name, at: spec.at ?? 0, when: spec.when ?? "start", ground: spec.space === "ground", shape: def.name, ...spec.p ? { p: spec.p } : {} });
      const part = this.paintedPart(spec);
      const again = part !== null && typeof part.look.mark === "object" && spec.name !== void 0 && this.pictured.has(spec.name);
      if (part && typeof part.look.mark === "object" && spec.name !== void 0) this.pictured.add(spec.name);
      const matter2 = !SLIM_2D && part && part.look.mark === void 0 && (!spec.name || this.parts?.[spec.name]?.volumetric !== false) ? matterVolume(spec, def, spec.sheet ? part.look.pictures?.[spec.sheet] : void 0) : void 0;
      if (!part || again) {
        this.layers.push(OFF);
        return;
      }
      const i = this.layers.length, { look, mods } = part;
      const flat = shapeLayer(def, spec, this.def, look, i, mods, matter2);
      this.layers.push(dressed(SLIM_2D ? flat : automaticLayer(
        flat,
        this.def,
        spec,
        look,
        this.parts?.[spec.name ?? ""],
        i,
        (rule, pic) => {
          if (!pic || !rule.sheet) return shapeLayer(def, { ...spec, space: "ground" }, this.def, look, i, mods, void 0, rule.foreshortened);
          const hot = look.rgb[spec.color], body = look.rgb[spec.color2 ?? spec.color];
          const rgb = { ...look.rgb, core: hot, accent: hot, primary: body, secondary: look.rgb[spec.color3 ?? spec.color2 ?? spec.color] };
          return shapeLayer(
            def,
            { ...spec, sheet: rule.sheet },
            this.def,
            { ...look, rgb, pictures: { ...look.pictures, [rule.sheet]: pic } },
            i,
            mods,
            matterVolume(spec, def, pic)
          );
        },
        def
      ), look));
    }
    volume(spec) {
      const { fallback, sequence: sequence2, material } = spec;
      if (!fallback?.name || fallback.flash || fallback.warp) throw new Error("A volume needs an ordinary fallback shape");
      this.uses.push({
        kind: "volume",
        name: spec.name,
        at: spec.at ?? 0,
        when: spec.when ?? "start",
        fallback: true,
        fallbackShape: true,
        shape: fallback.name,
        sequence: sequence2,
        p: spec.p
      });
      const flat = {
        ...spec,
        material,
        color: spec.color ?? "core",
        color2: spec.color2 ?? "primary",
        color3: spec.color3 ?? "secondary",
        glow: spec.glow ?? (material === "fire" ? 0.65 : 0)
      };
      const part = this.paintedPart(flat);
      if (!part) {
        this.layers.push(OFF);
        return;
      }
      const layer = shapeLayer(fallback, flat, this.def, part.look, this.layers.length, part.mods);
      this.layers.push(dressed(spec.volumetric === false || this.parts?.[spec.name]?.volumetric === false ? layer : volumeLayer(spec, layer), part.look));
    }
    mesh(spec) {
      this.uses.push({
        kind: "mesh",
        name: spec.name,
        at: spec.at ?? 0,
        when: spec.when ?? "start",
        ground: spec.space !== "view",
        geometry: spec.geometry,
        fallback: spec.fallback !== void 0,
        empty: spec.count === 0
      });
      if (spec.fallback && spec.fallback !== "none" && (spec.fallback.shape.flash || spec.fallback.shape.warp)) {
        throw new Error(`mesh "${spec.name}": its fallback "${spec.fallback.shape.name}" is a flash or a warp. A fallback is an ordinary shape`);
      }
      const part = this.part(spec.name, spec.color ?? "primary", spec.color2 ?? "secondary", spec.color3 ?? "accent");
      if (!part) {
        this.layers.push(OFF);
        return;
      }
      const { look, mods } = part;
      const index = this.layers.length;
      const clock = clockOf(spec, this.def);
      const turns = turnsOf(this.def, clock.dur, mods.rate);
      const batch = meshBatch(spec, look, mods, this.density);
      const fallback = spec.fallback && spec.fallback !== "none" ? shapeLayer(spec.fallback.shape, spec.fallback.spec, this.def, look.mark ? { ...look, mark: void 0 } : look, index, mods) : null;
      this.layers.push(dressed({ draw(run) {
        if (phase(clock, run, mods) < 0) return;
        ending(spec, clock, run, mods);
        const u = PHASE.u;
        const seed = hash(run.seed, index, run.seamless ? turnOf(PHASE.k, turns) : PHASE.k);
        let a = at(spec.alpha, u) * END.a * (clock.loop ? run.rise : 1);
        let s = at(spec.size, u) * END.s;
        if (look.solid > 0 && a > 3e-3 && a < 1) {
          s *= a ** (look.solid * 0.5);
          a **= 1 - look.solid;
        }
        const item = batch(run, u, u * clock.dur, seed, s, a * END.o);
        if (!item) return;
        if (fallback) {
          const before = run.frame.items.length;
          fallback.draw(run);
          const shape = run.frame.items.length > before ? run.frame.items.pop() : null;
          if (shape?.kind === "shape") item.fallback = shape;
        }
        run.frame.items.push(item);
      } }, look));
    }
    post(def, spec) {
      if (spec.fallback && spec.fallback !== "none" && spec.fallback.shape.flash) throw new Error("A flash cannot be a warp fallback");
      if (def.flash) spec = { ...spec, flash: true };
      const dim = spec.flash ? this.flashMax > 0 ? this.flash : 0 : 1;
      const named = dim > 0 ? this.part(spec.name, spec.color ?? "primary", spec.color2, spec.color3) : null;
      const part = named && dim < 1 ? { look: named.look, mods: { ...named.mods, opacity: named.mods.opacity * dim } } : named;
      if (spec.flash && part) {
        this.flashes += 1;
        const c = clockOf(spec, this.def);
        this.flashClocks.push({ layer: this.layers.length, at: c.at + part.mods.delay, dur: c.dur / part.mods.rate, loop: c.loop, stop: c.stop });
      }
      this.uses.push({
        kind: "post",
        name: spec.name,
        at: spec.at ?? 0,
        when: spec.when ?? "start",
        shape: def.name,
        flash: spec.flash === true,
        warp: def.warp === true,
        fallback: spec.fallback !== void 0,
        ...spec.p ? { p: spec.p } : {},
        ...spec.fallback && spec.fallback !== "none" ? { fallbackShape: true } : {}
      });
      this.layers.push(part ? dressed(postLayer(def, spec, this.def, part.look, this.layers.length, part.mods), part.look) : OFF);
    }
    text(spec) {
      this.uses.push({ kind: "text", name: spec.name, at: spec.at ?? 0, when: spec.when ?? "start", ground: spec.space === "ground" });
      const part = this.part(spec.name, spec.color);
      this.layers.push(part ? dressed(textLayer(spec, this.def, part.look, this.label, part.mods), part.look) : OFF);
    }
    light(spec) {
      this.uses.push({ kind: "light", name: spec.name, at: spec.at ?? 0, when: spec.when ?? "start", ground: spec.space === "ground" });
      const part = this.part(spec.name, spec.color);
      this.layers.push(part ? lightLayer(spec, this.def, part.look, part.mods) : OFF);
    }
    sim(spec) {
      this.uses.push({ kind: "sim", name: spec.name, at: spec.at ?? 0, when: "start", ground: spec.space === "ground" });
      this.paints = null;
      const part = this.part(spec.name);
      if (!part) {
        this.layers.push(OFF);
        return;
      }
      const make13 = (s) => simLayer(
        s,
        part.look,
        this.layers.length,
        this.density * part.mods.density,
        this.grains(part.mods),
        this.duration,
        (name) => this.partOff(name)
      );
      const layer = !SLIM_2D && this.def.category === "weather" && spec.name === "splashes" && spec.space !== "ground" ? weatherSpots(spec, make13, this.p.area ?? 0, part.look, this.partMods(spec.name)) : make13(spec);
      this.layers.push(dressed(layer, part.look));
    }
    feel(spec) {
      const calm = this.reduced ? { ...spec, shake: 0, zoom: 0, hitstop: Math.min(spec.hitstop ?? 0, 60) } : spec;
      this.timed.push({ at: spec.at ?? 0, when: spec.when ?? "start", kind: "feel", feel: calm });
    }
    sound(name, spec = {}) {
      if (spec.loop) this.loopSounds += 1;
      this.timed.push({ at: spec.at ?? 0, when: spec.when ?? "start", kind: "sound", sound: spec, name });
    }
    signal(name, at2) {
      this.timed.push({ at: at2, when: "start", kind: "signal", name });
    }
    motion(fn) {
      this.motionFn = fn;
    }
  };

  // core/describe.ts
  function peakAgeOf(def) {
    return def.peakAgeSec ?? Math.min(0.28, def.duration * 0.28);
  }
  var SLOTS = /* @__PURE__ */ new WeakMap();
  function paintSlots(def, look) {
    let byLook = SLOTS.get(def);
    if (!byLook) SLOTS.set(def, byLook = /* @__PURE__ */ new WeakMap());
    if (byLook.has(look)) return byLook.get(look);
    let slots;
    try {
      const b = new Builder({ def, look: { ...look, recoloured: true }, params: resolveParams(def), intensity: 1, text: "", seed: 1, density: 1, reduced: false, inputs: /* @__PURE__ */ new Map(), aim: { target: null } });
      def.build(b);
      slots = slotsOf(b.paints);
    } catch {
      slots = void 0;
    }
    byLook.set(look, slots);
    return slots;
  }
  var Probe = class extends Builder {
    found = [];
    restyled;
    warps;
    constructor(o, warps) {
      super(o);
      this.restyled = o.parts ?? null;
      this.warps = warps;
    }
    /** Note the program of a layer of part `name`, in the blend its part is drawn with (as Builder gives it its look). */
    note(kind, name, shape, screen = false, spatial = false) {
      const part = name !== void 0 && this.restyled && Object.hasOwn(this.restyled, name) ? this.restyled[name] : void 0;
      if (part?.off) return;
      const use = shape ? { kind, shape } : { kind };
      if (screen) use.screen = true;
      if (spatial) use.spatial = true;
      if (kind === "text") {
        const font = this.look.theme.font;
        use.font = { family: font.family, weight: font.weight, outline: font.outline };
      }
      const blend = shape?.warp ? void 0 : partLook(this.look, part).blend;
      if (blend === "multiply" || blend === "screen") use.blend = blend;
      this.found.push(use);
    }
    field(spec) {
      this.note("field", spec.name, void 0, false, spatialField(spec));
      super.field(spec);
    }
    sprites(spec) {
      this.note("marks", spec.name);
      super.sprites(spec);
    }
    sim(spec) {
      this.note("marks", spec.name);
      super.sim(spec);
    }
    ribbon(spec) {
      this.note("ribbon", spec.name);
      super.ribbon(spec);
    }
    trail(spec) {
      this.note("ribbon", spec.name);
      super.trail(spec);
    }
    text(spec) {
      this.note("text", spec.name);
      super.text(spec);
    }
    shape(def, spec) {
      this.note("shape", spec.name, def);
      super.shape(def, spec);
    }
    volume(spec) {
      this.note("shape", spec.name, spec.fallback);
      super.volume(spec);
    }
    mesh(spec) {
      this.note("mesh", spec.name);
      if (typeof spec.geometry !== "string" && spec.fallback && spec.fallback !== "none") this.note("shape", spec.name, spec.fallback.shape);
      super.mesh(spec);
    }
    post(def, spec) {
      if (!def.warp || this.warps) this.note("shape", spec.name, def, true);
      else if (spec.fallback && spec.fallback !== "none") this.note("shape", spec.name, spec.fallback.shape);
      super.post(def, spec);
    }
  };
  function ends(def, end) {
    const out = {};
    for (const [name, spec] of Object.entries(def.params)) out[name] = spec[end];
    return out;
  }
  function lookUnder(game, def, st, looks) {
    const theme = styledTheme(game.theme, st);
    const backdrop = backdropOf(game, st.backdrop);
    const natural = !game.element && Array.isArray(game.elements) ? game.elements.find((e) => e?.id === def.category) ?? null : null;
    const element = def.elemental ? game.element ?? natural : null;
    const palette = !element && !game.element ? Array.isArray(game.elements) && game.elements.length > 0 ? natural ?? (def.category === "heal" ? healPalette(theme) : naturalPaletteFor(def, theme)) : naturalPaletteFor(def, theme) : null;
    if (theme !== game.theme) {
      const base2 = resolveLook(theme, element, backdrop);
      return styledLook(palette ? applyPalette(base2, palette) : base2, st);
    }
    const key = `${element ? element.id : palette ? `p:${def.id}` : ""}|${backdrop}`;
    let base = looks.get(key);
    if (!base) {
      const plain = resolveLook(theme, element, backdrop);
      base = palette ? applyPalette(plain, palette) : plain;
      looks.set(key, base);
    }
    return styledLook(base, st);
  }
  function seenStyles(game) {
    const ids = new Set(game.effects.map((def) => def.id));
    const byName = effectsById(game.effects);
    const all = game.styles?.["*"];
    const seen = /* @__PURE__ */ new Map();
    const add = (id, over) => {
      if (!ids.has(id)) return;
      const list = seen.get(id) ?? [];
      list.push([all, game.styles?.[id], ...over]);
      seen.set(id, list);
    };
    const binding = (event) => game.theme.events?.[event] ?? game.events?.[event];
    const named = (name, over, depth2) => {
      if (ids.has(name)) {
        add(name, over);
        return;
      }
      const combo = game.combos && Object.hasOwn(game.combos, name) ? game.combos[name] : void 0;
      const former = combo ? void 0 : byName.get(name);
      if (former) {
        add(former.id, over);
        return;
      }
      if (!combo || depth2 >= 8) return;
      const shared = [combo.style, game.styles?.[name], ...over];
      for (const step of combo.steps ?? []) stepped(step, shared, depth2 + 1);
    };
    const stepped = (step, shared, depth2) => {
      if (typeof step !== "object" || step === null) return;
      if (typeof step.effect === "string") named(step.effect, [...shared, step], depth2);
      else if (step.effect) add(step.effect.id, [...shared, step]);
      else if (typeof step.event === "string") {
        const bound = binding(step.event);
        if (typeof bound?.effect === "string") named(bound.effect, [bound, ...shared, step], depth2);
      }
    };
    for (const bindings of [game.theme.events, game.events]) {
      for (const bound of Object.values(bindings ?? {})) if (typeof bound?.effect === "string") named(bound.effect, [bound], 0);
    }
    for (const name of Object.keys(game.combos ?? {})) named(name, [], 0);
    return seen;
  }
  function programsUnder(game, def, seen, looks) {
    const plain = [game.styles?.["*"], game.styles?.[def.id]];
    const trials = [
      { styles: plain, bare: true },
      { styles: plain },
      { styles: plain, reduced: true },
      { styles: plain, intensity: 0.25 },
      { styles: plain, intensity: 3 },
      { styles: plain, params: "min" },
      { styles: plain, params: "max" }
    ];
    for (const name of Object.keys(def.variants ?? {})) trials.push({ styles: [...plain, { variant: name }] });
    for (const styles of seen) trials.push({ styles });
    const found = [];
    for (const trial of trials) {
      const st = resolveStyle(def, trial.styles, () => {
      }, game);
      const reduced = trial.reduced === true || st.reduced;
      const options = {
        def,
        look: lookUnder(game, def, st, looks),
        params: resolveParams(def, trial.params ? ends(def, trial.params) : st.params),
        intensity: trial.intensity === void 0 ? st.intensity : resolveIntensity(trial.intensity),
        text: trial.bare ? "" : "1",
        seed: 1,
        density: 1,
        reduced,
        inputs: /* @__PURE__ */ new Map(),
        aim: { target: trial.bare ? null : [1, 0] },
        parts: st.parts,
        flash: st.flash,
        particleSize: st.particleSize
      };
      let b = new Probe(options, game.sceneImage === true);
      try {
        if (reduced && def.reduced) def.reduced(b);
        else def.build(b);
        if (st.profileHidden) {
          const fallback = profileFallback(def, st, b.uses, (game.density ?? 1) * st.density, reduced, game.sceneImage === true);
          if (fallback) {
            b = new Probe({ ...options, parts: fallback.parts }, game.sceneImage === true);
            if (reduced && def.reduced) def.reduced(b);
            else def.build(b);
          }
        }
      } catch {
      }
      found.push(...b.found);
    }
    return found;
  }
  function* programsOf(game, o = {}) {
    game = profileOptions(game);
    const seen = seenStyles(game);
    const looks = /* @__PURE__ */ new Map();
    const extra = ["multiply", "screen"].filter((blend) => o.blends?.includes(blend));
    const listed = /* @__PURE__ */ new Set();
    for (const def of game.effects) {
      for (const use of programsUnder(game, def, seen.get(def.id) ?? [], looks)) {
        const uses = use.shape?.warp ? [use] : [use, ...extra.filter((blend) => blend !== use.blend).map((blend) => ({ ...use, blend }))];
        for (const u of uses) {
          const key = programKey(u);
          if (listed.has(key)) continue;
          listed.add(key);
          yield u;
        }
      }
    }
  }
  function warmList(game, warm) {
    return warm === false ? [] : programsOf(game, typeof warm === "object" && warm !== null ? warm : {});
  }

  // core/events-standard.ts
  var names = {
    hit: "impact",
    impact: "impact",
    land: "impact",
    landed: "impact",
    strike: "impact",
    bounce: "impact",
    bite: "impact",
    break: "impact",
    crash: "impact",
    detonate: "impact",
    plunge: "impact",
    splash: "impact",
    pop: "impact",
    arrive: "arrive",
    arrived: "arrive",
    appeared: "reveal",
    emerge: "reveal",
    reveal: "reveal",
    gone: "vanish",
    vanish: "vanish",
    snap: "snap",
    snapped: "snap",
    catch: "lit",
    lit: "lit",
    end: "travel-end",
    apart: "apart",
    apex: "apex",
    beat: "beat",
    begin: "begin",
    caught: "caught",
    checked: "checked",
    chord: "chord",
    cleared: "cleared",
    coiled: "coiled",
    collect: "collect",
    covered: "covered",
    crest: "crest",
    dark: "dark",
    dried: "dried",
    drop: "drop",
    erupt: "erupt",
    full: "full",
    go: "go",
    latch: "latch",
    launch: "launch",
    locked: "locked",
    open: "open",
    peak: "peak",
    pulse: "pulse",
    release: "release",
    resume: "resume",
    return: "return",
    revived: "revived",
    settled: "settled",
    shrunk: "shrunk",
    stacked: "stacked",
    swap: "swap",
    tick: "tick",
    tied: "tied",
    tuck: "tuck",
    zero: "zero"
  };
  var schedules = /* @__PURE__ */ new WeakMap();
  var referencePeaks = /* @__PURE__ */ new WeakMap();
  var reversedReferencePeaks = /* @__PURE__ */ new WeakMap();
  var contacts = /* @__PURE__ */ new Set(["hit.light", "hit.heavy", "hit.crit", "hit.blocked", "bullet.impact", "shield.hit", "land", "land.heavy"]);
  function cuesOf(play) {
    const cues = [];
    for (const t of play.timed) {
      if (t.kind !== "signal" || !t.name || !Object.hasOwn(names, t.name)) continue;
      const name = names[t.name];
      if (!cues.some((c) => c.name === name && c.at === t.at && c.stop === (t.when === "stop"))) {
        cues.push({ name, at: t.at, stop: t.when === "stop" });
      }
    }
    const contact2 = play.def.category === "impact" || play.def.events.some((name) => contacts.has(name));
    for (const stop of [false, true]) {
      if (cues.some((c) => c.name === "impact" && c.stop === stop)) continue;
      const timed = play.timed.filter((t) => t.when === "stop" === stop);
      let hits = timed.filter((t) => (t.feel?.hitstop ?? 0) > 0);
      if (!hits.length && contact2) hits = timed.filter((t) => t.kind === "sound" && !t.sound?.loop && (t.name === "hit" || t.name === "heavy"));
      if (!hits.length && play.def.category === "impact") hits = timed.filter((t) => t.kind === "feel");
      for (const at2 of new Set(hits.map((t) => t.at))) cues.push({ name: "impact", at: at2, stop });
    }
    return cues;
  }
  function drawnArea(frame) {
    const { marks: m, verts: v } = frame;
    let area = 0;
    for (let i = 0, o = 0; i < frame.markCount; i++, o += MARK_FLOATS) {
      const w = Math.hypot(m[o + 4], m[o + 5], m[o + 6]);
      const h = Math.hypot(m[o + 8], m[o + 9], m[o + 10]);
      area += 4 * w * h * m[o + 15];
    }
    for (let i = 0, a = 0; i + 2 < frame.vertCount; i += 3, a += 3 * RIBBON_FLOATS) {
      const b = a + RIBBON_FLOATS;
      const c = b + RIBBON_FLOATS;
      const cross2 = (v[b] - v[a]) * (v[c + 1] - v[a + 1]) - (v[c] - v[a]) * (v[b + 1] - v[a + 1]);
      area += Math.abs(cross2) * 0.5 * v[a + 11];
    }
    for (const item of frame.items) {
      if (item.kind === "shape" && !item.screen) area += 4 * Math.hypot(...item.u) * Math.hypot(...item.v) * item.t[3];
      else if (item.kind === "field") {
        const d = item.data;
        const half = 0.5 * (d[36] + d[37]) * d[53] * d[59];
        area += item.count * 4 * half * half * d[FIELD_PEAK] * d[FIELD_ALPHA];
      } else if (item.kind === "mesh") {
        const m2 = item.instances;
        for (let i = 0, o = 0; i < item.count; i++, o += 12) {
          area += 4 * Math.hypot(m2[o], m2[o + 1], m2[o + 2]) * Math.hypot(m2[o + 4], m2[o + 5], m2[o + 6]) * item.alpha;
        }
      }
    }
    return area;
  }
  function lightSum(frame) {
    let sum = 0;
    for (const light of frame.lights) sum += light.intensity;
    return sum;
  }
  function referencePeak(play, makePlayer) {
    const { def, look, st } = play;
    const probe = makePlayer({ theme: look.theme, effects: [], lights: true, reducedMotion: play.reduced, on: { warn() {
    } } });
    probe.play(def, { seed: 1, params: st.params, intensity: st.intensity, ...st.reverse ? { reverse: true } : {} });
    const count2 = 32;
    const step = def.duration / count2;
    let best = 0;
    let low = Infinity;
    let peak = 0;
    let light = 0;
    let dim = Infinity;
    let lit = 0;
    let litArea = 0;
    let overlay = 0;
    let overlayAt = 0;
    for (let i = 0; i < count2; i++) {
      const age = i * step;
      probe.setTime(age);
      const frame = probe.frame();
      const area = drawnArea(frame);
      if (area > best) {
        best = area;
        peak = age;
      }
      low = Math.min(low, area);
      const sum = lightSum(frame);
      if (sum > light) {
        light = sum;
        lit = age;
        litArea = area;
      }
      dim = Math.min(dim, sum);
      let other = 0;
      for (const item of frame.items) {
        if (item.kind === "shape" && item.screen) other += item.t[3];
        if (item.kind === "text") other += Math.hypot(...item.u) * Math.hypot(...item.v) * item.rgba[3];
      }
      if (other > overlay) {
        overlay = other;
        overlayAt = age;
      }
    }
    if (light > dim && (best === 0 || play.cyclic || Math.abs(lit - peak) <= 2 * step)) {
      const centre = lit;
      for (let i = -7; i <= 7; i++) {
        const age = centre + i * step / 8;
        if (i === 0 || age < 0 || age >= def.duration) continue;
        probe.setTime(age);
        const frame = probe.frame();
        const sum = lightSum(frame);
        if (sum > light) {
          light = sum;
          lit = age;
          litArea = drawnArea(frame);
        }
      }
      if (litArea >= 0.9 * best) return lit;
    }
    if (best > low) return peak;
    return best === 0 && overlay > 0 ? overlayAt : void 0;
  }
  function peakOf(play, makePlayer) {
    const { def, st } = play;
    const reversed = st.reverse === true;
    const fallback = def.duration * (reversed ? 0.7 : 0.3);
    const cacheable = !st.params && st.intensity === 1 && !play.reduced;
    const table = reversed ? reversedReferencePeaks : referencePeaks;
    let themes = table.get(def);
    const cached = cacheable ? themes?.get(play.look.theme) : void 0;
    if (cached !== void 0) return cached;
    try {
      const result = referencePeak(play, makePlayer) ?? fallback;
      if (cacheable) {
        if (!themes) table.set(def, themes = /* @__PURE__ */ new WeakMap());
        themes.set(play.look.theme, result);
      }
      return result;
    } catch {
      return fallback;
    }
  }
  var byTime = (a, b) => a.time - b.time || a.id - b.id;
  var StandardBatch = class {
    events = [];
    makePlayer;
    constructor(makePlayer) {
      this.makePlayer = makePlayer;
    }
    add(play, from, end, name, age, includeFrom = false) {
      if ((age > from || includeFrom && age === from) && age <= play.rawAge && age >= 0 && age <= end) {
        this.events.push({ name, age, time: play.start + age / play.st.speed, effect: play.def.id, id: play.id });
      }
    }
    collect(play, previousTime, fresh) {
      const { def, start, prevAge, rawAge: to, cyclic, stopAge, timed } = play;
      if (to < 0 || !Number.isFinite(to)) return;
      const release2 = Number.isFinite(def.release) ? Math.min(MAX_FADE, def.release) : 0.3;
      const end = cyclic ? stopAge + release2 : def.duration;
      const offset = prevAge < 0 && previousTime > start + 1e-9 ? (previousTime - start) * play.st.speed : 0;
      const from = offset > 0 ? offset : prevAge;
      this.add(play, from, end, "start", offset, offset > 0);
      let plan = schedules.get(play);
      if (!plan || plan.timed !== timed) {
        const cues = cuesOf(play);
        const peak2 = plan?.peak ?? cues.find((c) => c.name === "peak" && !c.stop)?.at ?? peakOf(play, this.makePlayer);
        plan = { timed, cues, peak: peak2 };
        schedules.set(play, plan);
      }
      for (let i = 0; i < plan.cues.length; i++) {
        const c = plan.cues[i];
        if (c.name !== "peak") this.add(play, from, end, c.name, c.at + (c.stop ? stopAge : 0), fresh && c.stop);
      }
      const { peak } = plan;
      if (!cyclic) this.add(play, from, end, "peak", peak);
      else if (def.duration > 0) {
        if (stopAge <= peak) this.add(play, from, end, "peak", stopAge, fresh && stopAge < peak);
        const last = Math.floor((Math.min(to, stopAge) - peak) / def.duration);
        const first = Math.max(0, Math.floor((from - peak) / def.duration), last - 4095);
        for (let k = first; k <= Number.MAX_SAFE_INTEGER; k++) {
          const age = peak + k * def.duration;
          if (!(age <= to && age < stopAge)) break;
          this.add(play, from, end, "peak", age);
        }
      }
      this.add(play, from, end, "end", end);
    }
    send(callback, host) {
      if (this.events.length > 1) this.events.sort(byTime);
      for (let i = 0; i < this.events.length; i++) {
        const e = this.events[i];
        try {
          callback(e);
        } catch (error) {
          host.warn(`OpenVFX: the onStandard callback of "${e.effect}" threw: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      this.events.length = 0;
    }
  };

  // core/flash.ts
  var FlashLimiter = class {
    /** False when the game switched the limiter off (VfxOptions.flashSafe: false). */
    safe;
    /** Start times (system clock) of the flashes let through, in order. */
    flashes = [];
    /** Every flash that starts up to this time has been decided. */
    until = Number.NEGATIVE_INFINITY;
    list = [];
    constructor(safe) {
      this.safe = safe;
    }
    /** Whether period `k` of flash layer `layer` of `inst`, which starts at `at` on the system clock, may draw. */
    on(inst, layer, k, at2) {
      if (inst.reduced) return false;
      if (!this.safe) return true;
      const known = inst.flashDecided(layer, k);
      if (known !== void 0) return known;
      const on = this.allow(at2);
      inst.flashDecide(layer, k, at2, on);
      return on;
    }
    /** Decide the flashes of `insts` that start in (from, to], in the order they start. */
    decide(from, to, insts) {
      const list = this.list;
      list.length = 0;
      for (const inst of insts) if (!inst.reduced && inst.flashClocks.length > 0) inst.flashStarts(from, to, list);
      list.sort((a, b) => a.at - b.at || a.inst.id - b.inst.id || a.layer - b.layer || a.k - b.k);
      for (const s of list) if (s.inst.flashDecided(s.layer, s.k) === void 0) s.inst.flashDecide(s.layer, s.k, s.at, this.allow(s.at));
      list.length = 0;
    }
    /** The clock stands at t: decide the flashes it passed (only the last minute of a longer jump), or forget those after t. */
    clock(t, insts) {
      if (!this.safe || t === this.until) return;
      if (t < this.until) {
        const f = this.flashes;
        while (f.length > 0 && (f[f.length - 1] ?? 0) > t) f.pop();
        for (const inst of insts) inst.flashForget(t);
      } else this.decide(Math.max(this.until, t - 60), t, insts);
      this.until = t;
    }
    /** A play, a stop or a restyle can add flashes that start at or before the time the limiter has reached: decide them now. */
    catchUp(inst) {
      if (inst.reduced || !this.safe || this.until === Number.NEGATIVE_INFINITY) return;
      this.decide(this.until - 60, this.until, [inst]);
    }
    /** Let a flash that starts at `at` through when no one-second window (s - 1, s] holding it would then hold four. */
    allow(at2) {
      const f = this.flashes;
      for (let i = -1; i < f.length; i += 1) {
        const end = i < 0 ? at2 : f[i] ?? 0;
        if (end < at2 || end >= at2 + 1) continue;
        let n = 0;
        for (const g of f) if (g > end - 1 && g <= end) n += 1;
        if (n >= 3) return false;
      }
      let j = f.length;
      while (j > 0 && (f[j - 1] ?? 0) > at2) j -= 1;
      f.splice(j, 0, at2);
      if (f.length > 256) f.splice(0, f.length - 256);
      return true;
    }
    /** Nothing played before stays: a tool that replays one moment sees the same flash each time. */
    clear() {
      this.flashes.length = 0;
      this.until = Number.NEGATIVE_INFINITY;
    }
  };

  // core/radius-hint.ts
  var MIN_RADIUS_SCALE = 1e-4;
  var MAX_RADIUS_SCALE = 1e4;
  var DEFAULT_CHAR_HEIGHT = 60;
  var DEFAULT_CHAR_HEIGHT_3D = 1.8;
  var isPos = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
  function desiredRadius(st, yDown) {
    if (st.radiusPx !== null && st.radius !== null) return yDown ? st.radiusPx : st.radius;
    return st.radiusPx ?? st.radius;
  }
  function scaleForRadius(extent, desiredHostRadius, unit2) {
    if (!isPos(extent) || !isPos(desiredHostRadius) || !isPos(unit2)) return void 0;
    const raw = desiredHostRadius / (unit2 * extent);
    if (!Number.isFinite(raw) || raw <= 0) return void 0;
    return Math.min(MAX_RADIUS_SCALE, Math.max(MIN_RADIUS_SCALE, raw));
  }
  var PRIMARY_RADIAL = /* @__PURE__ */ new Set(["radius", "diameter", "size", "scale", "area", "shockwave"]);
  var SECONDARY_SPATIAL = /* @__PURE__ */ new Set(["reach", "range", "span", "spread", "length", "height", "width"]);
  var PARTICLE_DETAIL_RE = /^(?:drop|mote|spark|flake|grain|puff|bead|glint|star|leaf|twinkle|cell|cross|node|flash|ember|chip|petal|shard|bubble|speck|dot|fleck|seed|dust|flame|lamp|sun|orb|band|ring|rim|line|trail|beam|cord|strip|edge|seam|vein|bar|tick|spike)s?(?:Size|Width|Thickness)$/i;
  var THICKNESS_ABOUT_RE = /\b(?:thickness|stroke|line width|band width|rim width|ring width)\b/i;
  function paramMapOf(record) {
    const p = record.params;
    if (!p || Array.isArray(p) || typeof p !== "object") return null;
    return p;
  }
  function variantStyleOf(record, name) {
    const v = record.variants;
    if (!v) return void 0;
    if (Array.isArray(v)) {
      const hit = v.find((item) => typeof item === "object" && item !== null && item.name === name);
      if (!hit) return void 0;
      const src = hit.style && typeof hit.style === "object" ? hit.style : hit;
      return {
        scale: isPos(src.scale) ? src.scale : void 0,
        params: src.params && typeof src.params === "object" ? src.params : void 0
      };
    }
    const map = v;
    if (!Object.hasOwn(map, name)) return void 0;
    const entry = map[name];
    if (!entry) return void 0;
    return { scale: isPos(entry.scale) ? entry.scale : void 0, params: entry.params };
  }
  function isPrimaryRadialParam(name) {
    if (PRIMARY_RADIAL.has(name)) return true;
    return /(?:Radius|Diameter)$/.test(name) && !PARTICLE_DETAIL_RE.test(name);
  }
  function isSecondarySpatialParam(name, about, hasRadial) {
    if (PARTICLE_DETAIL_RE.test(name)) return false;
    if (hasRadial && (name === "width" || name === "thickness" || about && THICKNESS_ABOUT_RE.test(about))) return false;
    if (SECONDARY_SPATIAL.has(name)) return true;
    return /(?:Reach|Range|Span|Spread|Length|Height|Width|Rise)$/.test(name);
  }
  function effectiveExtent(record, options) {
    if (!record || !isPos(record.extent)) return void 0;
    const base = record.extent;
    const specMap = paramMapOf(record);
    let variantScale = 1;
    const mergedParams = {};
    if (options?.variant) {
      const names2 = typeof options.variant === "string" ? [options.variant] : options.variant;
      for (const name of names2) {
        const vs = variantStyleOf(record, name);
        if (!vs) continue;
        if (isPos(vs.scale)) variantScale *= vs.scale;
        if (vs.params) {
          for (const [k, val] of Object.entries(vs.params)) {
            if (typeof val === "number" && Number.isFinite(val)) mergedParams[k] = val;
          }
        }
      }
    }
    if (options?.params) {
      for (const [k, val] of Object.entries(options.params)) {
        if (typeof val === "number" && Number.isFinite(val)) mergedParams[k] = val;
      }
    }
    let factor = 1;
    if (specMap && Object.keys(mergedParams).length > 0) {
      const allNames = Object.keys(specMap);
      const hasRadial = allNames.some(isPrimaryRadialParam);
      let primaryFactor = 1;
      let primaryUsed = false;
      let secondaryMax = 0;
      let secondaryUsed = false;
      for (const [name, raw] of Object.entries(mergedParams)) {
        if (!Object.hasOwn(specMap, name)) continue;
        const spec = specMap[name];
        if (!spec || !isPos(spec.default)) continue;
        const clamped = Math.min(spec.max, Math.max(spec.min, raw));
        if (Math.abs(clamped - spec.default) <= 1e-6) continue;
        const ratio = clamped / spec.default;
        if (!isPos(ratio)) continue;
        if (isPrimaryRadialParam(name)) {
          primaryFactor *= ratio;
          primaryUsed = true;
        } else if (isSecondarySpatialParam(name, spec.about, hasRadial)) {
          if (!secondaryUsed || ratio > secondaryMax) secondaryMax = ratio;
          secondaryUsed = true;
        }
      }
      if (primaryUsed) factor = primaryFactor;
      else if (secondaryUsed && secondaryMax > 0) factor = hasRadial ? Math.max(1, secondaryMax) : secondaryMax;
      if (isPos(record.extentMax) && record.extentMax > base && factor > 1) {
        const maxFactor = record.extentMax / base * 1.08;
        if (factor > maxFactor) factor = maxFactor;
      }
    }
    const out = base * factor * (options?.includeVariantScale ? variantScale : 1);
    return isPos(out) ? out : base;
  }

  // core/radius.ts
  var PROBE_CACHE_CAP = 64;
  var FIELD_PROBE_LIMIT = 256;
  var isPos2 = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
  var extentCache = /* @__PURE__ */ new WeakMap();
  function paramsDiffKey(def, params) {
    let key = "";
    for (const name of Object.keys(def.params)) {
      const spec = def.params[name];
      if (!spec) continue;
      const val = params[name];
      if (typeof val === "number" && Number.isFinite(val) && Math.abs(val - spec.default) > 1e-6) {
        key += `${name}=${Math.round(val * 1e4) / 1e4};`;
      }
    }
    return key;
  }
  function styleDiffKey(style) {
    if (!style) return "";
    let key = "";
    const r = (n) => Math.round(n * 1e3) / 1e3;
    if (style.intensity !== void 0 && Math.abs(style.intensity - 1) > 1e-4) key += `i=${r(style.intensity)};`;
    if (style.gravity !== void 0 && Math.abs(style.gravity - 1) > 1e-4) key += `g=${r(style.gravity)};`;
    if (style.wind !== void 0 && Math.abs(style.wind) > 1e-4) key += `w=${r(style.wind)};`;
    if (style.particleSize !== void 0 && Math.abs(style.particleSize - 1) > 1e-4) key += `ps=${r(style.particleSize)};`;
    if (style.stretch && (Math.abs(style.stretch[0] - 1) > 1e-4 || Math.abs(style.stretch[1] - 1) > 1e-4)) {
      key += `st=${r(style.stretch[0])},${r(style.stretch[1])};`;
    }
    if (typeof style.text === "string" && style.text.length > 0) {
      key += `txt=${style.text.slice(0, 32)};`;
    }
    if (style.parts) {
      for (const name of Object.keys(style.parts).sort()) {
        const p = style.parts[name];
        if (!p) continue;
        if (p.off || Math.abs(p.size - 1) > 1e-4 || Math.abs(p.sx - 1) > 1e-4 || Math.abs(p.sy - 1) > 1e-4 || Math.abs(p.dx) > 1e-4 || Math.abs(p.dy) > 1e-4) {
          key += `p.${name}=${p.off ? 1 : 0},${r(p.size)},${r(p.sx)},${r(p.sy)},${r(p.dx)},${r(p.dy)};`;
        }
      }
    }
    return key;
  }
  function fieldRand(seed, lane) {
    let h = seed + Math.imul(lane, 2654435761);
    h = Math.imul(h ^ h >>> 16, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    return ((h ^ h >>> 16) >>> 8) / 16777216;
  }
  var shapeSpecCache = /* @__PURE__ */ new WeakMap();
  function analyzeShape(def) {
    let cached = shapeSpecCache.get(def);
    if (cached !== void 0) return cached;
    const params = def.params;
    const glsl = def.glsl ?? "";
    const names2 = params && typeof params === "object" ? Object.keys(params) : [];
    let rIdx = names2.indexOf("radius");
    let rName = "radius";
    if (rIdx < 0) {
      const ringIdx = names2.indexOf("ring");
      if (ringIdx >= 0 && /\b(?:length\s*\(\s*uv\b|r\b)[^;\n]*p_ring\b|\bp_ring\b/.test(glsl)) {
        rIdx = ringIdx;
        rName = "ring";
      }
    }
    const rDefault = rIdx >= 0 ? params?.[rName] : void 0;
    const hasRadialUv = /length\s*\(\s*uv\b/.test(glsl) || /\batan\s*\(\s*uv\.y\s*,\s*uv\.x\s*\)/.test(glsl);
    if (rIdx < 0 || !hasRadialUv || typeof rDefault !== "number" || !(rDefault > 0 && rDefault <= 1.05) || !new RegExp(`\\bp_${rName}\\b`).test(glsl)) {
      shapeSpecCache.set(def, null);
      return null;
    }
    const wIdx = names2.indexOf("width") >= 0 && /\bp_width\b/.test(glsl) ? names2.indexOf("width") : -1;
    const armIdx = names2.indexOf("arm") >= 0 && /\bp_arm\b/.test(glsl) ? names2.indexOf("arm") : -1;
    const hIdx = names2.indexOf("hole") >= 0 && /\bp_hole\b/.test(glsl) ? names2.indexOf("hole") : -1;
    const eIdx = names2.indexOf("erode") >= 0 && /\bp_erode\b/.test(glsl) ? names2.indexOf("erode") : -1;
    const inward = /p_radius\s*-\s*p_width|\(\s*rWave\s*-\s*r\s*\)/.test(glsl);
    const hasHalfW = wIdx >= 0 && !inward;
    const isRing = wIdx >= 0 || armIdx >= 0;
    cached = { rIdx, wIdx, armIdx, hIdx, eIdx, hasHalfW, isRing };
    shapeSpecCache.set(def, cached);
    return cached;
  }
  function shapeVisibleFraction(item) {
    const spec = analyzeShape(item.def);
    if (!spec) return { frac: 1, isRing: false };
    const r = item.p[spec.rIdx] ?? 0;
    if (!(r > 1e-4)) return { frac: 0, isRing: spec.isRing };
    if (spec.eIdx >= 0 && (item.p[spec.eIdx] ?? 0) >= 0.99) return { frac: 0, isRing: spec.isRing };
    if (spec.hIdx >= 0 && r <= (item.p[spec.hIdx] ?? 0) + 1e-4) return { frac: 0, isRing: spec.isRing };
    if (spec.wIdx >= 0) {
      const w = item.p[spec.wIdx] ?? 0;
      if (!(w > 2e-3)) return { frac: 0, isRing: true };
      const outer = spec.hasHalfW ? r + w * 0.5 : r + Math.min(0.052, w * 0.2);
      return { frac: Math.min(1, Math.max(0, outer)), isRing: true };
    }
    if (spec.armIdx >= 0) {
      const arm = Math.max(0, item.p[spec.armIdx] ?? 0);
      return { frac: Math.min(1, Math.max(0, r + arm)), isRing: true };
    }
    return { frac: Math.min(1, Math.max(0, r)), isRing: false };
  }
  function fieldReach(item, cx, cy, sx = 1, sy = 1) {
    const v = item.data;
    const ox = v[56] ?? 0, oy = v[57] ?? 0, s = v[59] ?? 1;
    const bxx = v[60] ?? 1, bxy = v[61] ?? 0, byx = v[64] ?? 0, byy = v[65] ?? 1, bnx = v[68] ?? 0, bny = v[69] ?? 0;
    const period = v[2] ?? 0, turns = v[6] ?? 0, shape = v[12] ?? 0, drag = v[23] ?? 0;
    const rootSeed = (v[4] ?? 0) | (v[5] ?? 0) << 16;
    const count2 = Math.min(FIELD_PROBE_LIMIT, item.count);
    const path = item.path;
    let reach = 0;
    for (let i = 0; i < count2; i += 1) {
      let seed = rootSeed ^ Math.imul(i, 747796405);
      const phase2 = Math.fround((v[3] ?? 0) * fieldRand(seed, 0));
      let cycle = 0;
      if (period > 0) {
        cycle = Math.floor(((v[1] ?? 0) - phase2) / period);
        if (cycle < 0 && (!turns || v[81])) continue;
      } else if (phase2 > (v[1] ?? 0)) continue;
      const age = (v[0] ?? 0) - (phase2 + cycle * period);
      if (turns) cycle = (cycle % turns + turns) % turns;
      seed ^= Math.imul(cycle, 2891336453);
      const life = Math.min(period || Infinity, lerp(v[16] ?? 0, v[17] ?? 0, fieldRand(seed, 1)));
      if (age < 0 || age >= life || !(life > 0)) continue;
      const u = age / life;
      const u16 = u * 16;
      const cell = Math.min(15, Math.floor(u16));
      const cellFrac = u16 - cell;
      const cellBase = 92 + cell * 8;
      const fade2 = lerp(v[cellBase + 3] ?? 0, v[cellBase + 11] ?? 0, cellFrac) * (v[52] ?? 1);
      let alpha = fade2 * (v[48] ?? 1);
      let radius = lerp(v[36] ?? 0, v[37] ?? 0, fieldRand(seed, 8));
      radius *= lerp(v[cellBase + 4] ?? 0, v[cellBase + 12] ?? 0, cellFrac) * (v[53] ?? 1) * (1 + ((v[51] ?? 1) - 1) * clamp01((0.8 - radius) * 2));
      if ((v[50] ?? 0) > 0 && fade2 > 3e-3 && fade2 < 1) {
        const weight = fade2 ** (v[50] ?? 0);
        radius *= Math.sqrt(weight);
        alpha /= weight;
      }
      if (!(alpha > 4e-3)) continue;
      const a = fieldRand(seed, 2), b = fieldRand(seed, 3);
      let x0 = v[8] ?? 0, y0 = v[9] ?? 0, bearing = fieldRand(seed, 4) * 2 * Math.PI;
      if (shape >= 1 && shape <= 3) {
        bearing = lerp(v[13] ?? 0, v[14] ?? 0, a);
        const r0 = (v[10] ?? 0) * (shape === 1 ? Math.sqrt(b) : 1);
        x0 += r0 * Math.cos(bearing);
        y0 += r0 * Math.sin(bearing);
      } else if (shape === 4) {
        x0 += (a - 0.5) * (v[10] ?? 0);
        y0 += (b - 0.5) * (v[11] ?? 0);
      } else if (shape === 5) {
        x0 += a * (v[10] ?? 0);
        y0 += a * (v[11] ?? 0);
      }
      const theta = (v[20] ?? 0) + bearing * (v[22] ?? 0) + (fieldRand(seed, 5) - 0.5) * (v[21] ?? 0);
      const speed = lerp(v[18] ?? 0, v[19] ?? 0, fieldRand(seed, 6));
      let vx = speed * Math.cos(theta), vy = speed * Math.sin(theta);
      let z = (v[26] ?? 0) * (fieldRand(seed, 12) - 0.5), vz = 0;
      let startZ = z;
      if (v[90]) {
        const tilt = v[84] ?? 0, ct = Math.cos(tilt), st = Math.sin(tilt);
        z += v[82] ?? 0;
        vx *= ct;
        vy *= ct;
        vz = speed * st;
        if (shape === 6) {
          const h = 2 * a - 1, r2 = Math.sqrt(Math.max(0, 1 - h * h)), r0 = (v[10] ?? 0) * Math.cbrt(b);
          x0 += r0 * r2 * Math.cos(bearing);
          y0 += r0 * r2 * Math.sin(bearing);
          z += r0 * h;
          if (v[22] && !v[89]) {
            vx = speed * r2 * Math.cos(theta);
            vy = speed * r2 * Math.sin(theta);
            vz = speed * h;
          }
        } else if (shape === 7) {
          const angle = v[22] ? Math.PI / 2 : v[20] ?? 0, c = Math.cos(angle), sn = Math.sin(angle);
          const r2 = (v[10] ?? 0) * Math.sqrt(a), along = (v[11] ?? 0) * ct - st * Math.sin(bearing) * r2;
          const rx = c * along - sn * Math.cos(bearing) * r2, ry = sn * along + c * Math.cos(bearing) * r2;
          const rz = st * (v[11] ?? 0) + ct * Math.sin(bearing) * r2, q = Math.cbrt(b), len = Math.hypot(rx, ry, rz);
          x0 += q * rx;
          y0 += q * ry;
          z += q * rz;
          vx = speed * (len ? rx / len : c * ct);
          vy = speed * (len ? ry / len : sn * ct);
          vz = speed * (len ? rz / len : st);
        } else if (shape === 8) {
          x0 += (a - 0.5) * (v[10] ?? 0);
          y0 += (b - 0.5) * (v[11] ?? 0);
          z += (fieldRand(seed, 14) - 0.5) * (v[83] ?? 0);
        }
        startZ = z;
        const dragZ = v[86] ?? 0, dampZ = dragZ * age > 1e-3, decayZ = dampZ ? Math.exp(-dragZ * age) : 1;
        const dz = dampZ ? (1 - decayZ) / dragZ : age, gz = dampZ ? (age - dz) / dragZ : age * age / 2;
        z += vz * dz + (v[85] ?? 0) * gz;
      }
      const lift = v[22] ? bearing : theta;
      const ax = (v[24] ?? 0) + (v[15] ?? 0) * Math.cos(lift), ay = (v[25] ?? 0) + (v[15] ?? 0) * Math.sin(lift);
      const damp = drag * age > 1e-3, decay = damp ? Math.exp(-drag * age) : 1;
      const d = damp ? (1 - decay) / drag : age, g = damp ? (age - d) / drag : age * age / 2;
      const dx = vx * d + ax * g, dy = vy * d + ay * g;
      let driftX = 0, driftY = 0;
      if (v[28]) {
        for (let j = 0; j < 3; j += 1) {
          const q = (j + 0.5) / 3;
          const px = (x0 + dx * q + driftX) * (v[29] ?? 0), py = (y0 + dy * q + driftY) * (v[29] ?? 0);
          const t = (phase2 + cycle * period + q * age) * (v[30] ?? 0);
          const l = 0.52 * Math.cos(px + 0.7 * py + t), m = 0.33 * Math.cos(1.6 * py - 0.4 * px - 1.3 * t);
          const n = 0.12 * Math.cos(2.3 * px - 1.8 * py + 0.6 * t);
          driftX += v[28] * (0.7 * l + 1.6 * m - 1.8 * n) * age / 3;
          driftY += v[28] * (-l + 0.4 * m - 2.3 * n) * age / 3;
        }
      }
      let x = x0 + dx + driftX, y = y0 + dy + driftY;
      if (path) {
        const { samples, particles, takes, bytes } = path;
        const root = rootSeed >>> 0, row = root % takes * particles + i % particles;
        const phi = 2 * Math.PI * fieldRand(root, 17) + Math.floor(i / particles) * 2.39996323;
        const c = Math.cos(phi), sn = Math.sin(phi), sign = root & 256 ? -1 : 1;
        const offset = (fieldRand(seed, 15) - 0.5) * 0.16, f = (u + u * (1 - u) * offset) * (samples - 1);
        const col = Math.min(Math.floor(f), samples - 2), ix = (row * samples + col) * 4;
        const fc = f - col;
        const ps = v[88] ?? 1;
        const pt0 = lerp(pathComponent(bytes, ix, 0), pathComponent(bytes, ix + 4, 0), fc) * ps;
        const pt1 = lerp(pathComponent(bytes, ix, 1), pathComponent(bytes, ix + 4, 1), fc) * ps;
        const pt2 = lerp(pathComponent(bytes, ix, 2), pathComponent(bytes, ix + 4, 2), fc) * ps;
        const bias = (v[75] ?? 0) + (1 - (v[79] ?? 1)) * 4;
        x = x0 + c * sign * pt0 - sn * pt2 + (v[71] ?? 0) * g + driftX;
        y = y0 + pt1 + bias * g + driftY;
        z = startZ + sn * sign * pt0 + c * pt2;
      } else if ((v[90] ?? 0) >= 2) {
        const ps = Math.abs(v[88] ?? 1);
        const dist = Math.hypot(dx + driftX, dy + driftY);
        if (dist > ps && dist > 1e-4) {
          const k = ps / dist;
          x = x0 + (dx + driftX) * k;
          y = y0 + (dy + driftY) * k;
        }
      }
      if (v[87]) {
        const t = (phase2 + cycle * period + age * 0.5) * (v[30] ?? 0);
        z += age * v[87] * Math.cos((0.9 * x - 1.2 * y) * (v[29] ?? 0) + t);
      }
      const orbit = lerp(v[32] ?? 0, v[33] ?? 0, fieldRand(seed, 7));
      if (orbit) {
        const c = Math.cos(orbit * age), sn = Math.sin(orbit * age);
        const nx = c * x - sn * y, ny = sn * x + c * y;
        x = nx;
        y = ny;
      }
      const pullAmt = lerp(v[cellBase + 5] ?? 0, v[cellBase + 13] ?? 0, cellFrac);
      x = lerp(x, v[34] ?? 0, pullAmt);
      y = lerp(y, v[35] ?? 0, pullAmt);
      if (v[31] && y0 >= (v[27] ?? 0) && y < (v[27] ?? 0)) y = v[27] ?? 0;
      const wx = ox + s * (bxx * x + byx * y + bnx * z);
      const wy = oy + s * (bxy * x + byy * y + bny * z);
      const pr = Math.max(0, radius * s) * Math.max(sx, sy);
      const r = Math.hypot((wx - cx) * sx, (wy - cy) * sy) + pr;
      if (r > reach) reach = r;
    }
    return reach;
  }
  function frameReach(frame, cx, cy, sx = 1, sy = 1) {
    let reach = 0;
    let ringReach = 0;
    const m = frame.marks;
    for (let i = 0; i < frame.markCount; i += 1) {
      const o = i * MARK_FLOATS;
      const a = m[o + 15] ?? 0;
      if (!(a > 4e-3)) continue;
      const ux = (m[o + 4] ?? 0) * sx, uy = (m[o + 5] ?? 0) * sy;
      const vx = (m[o + 8] ?? 0) * sx, vy = (m[o + 9] ?? 0) * sy;
      const mr = Math.max(Math.hypot(ux, uy), Math.hypot(vx, vy));
      const r = Math.hypot(((m[o] ?? 0) - cx) * sx, ((m[o + 1] ?? 0) - cy) * sy) + mr;
      if (r > reach) reach = r;
    }
    const v = frame.verts;
    for (let i = 0; i < frame.vertCount; i += 1) {
      const o = i * RIBBON_FLOATS;
      if (!((v[o + 11] ?? 0) > 4e-3)) continue;
      const r = Math.hypot(((v[o] ?? 0) - cx) * sx, ((v[o + 1] ?? 0) - cy) * sy);
      if (r > reach) reach = r;
    }
    const quad2 = (pos, u, vv, alpha, frac = 1) => {
      if (!(alpha > 4e-3) || !(frac > 0)) return 0;
      const qr = Math.max(Math.hypot(u[0] * sx, u[1] * sy), Math.hypot(vv[0] * sx, vv[1] * sy)) * frac;
      const r = Math.hypot((pos[0] - cx) * sx, (pos[1] - cy) * sy) + qr;
      if (r > reach) reach = r;
      return r;
    };
    for (const item of frame.items) {
      if (item.kind === "shape") {
        if (!item.screen) {
          const { frac, isRing } = shapeVisibleFraction(item);
          const r = quad2(item.pos, item.u, item.v, item.t[3], frac);
          if (isRing && r > ringReach) ringReach = r;
        }
      } else if (item.kind === "text") {
        quad2(item.pos, item.u, item.v, item.rgba[3]);
      } else if (item.kind === "volume") {
        if (!item.fallback.screen) {
          const { frac, isRing } = shapeVisibleFraction(item.fallback);
          const r = quad2(item.fallback.pos, item.fallback.u, item.fallback.v, item.fallback.t[3], frac);
          if (isRing && r > ringReach) ringReach = r;
        }
      } else if (item.kind === "field") {
        if (item.count > 0) {
          const r = fieldReach(item, cx, cy, sx, sy);
          if (r > reach) reach = r;
        }
      } else if (item.kind === "mesh") {
        if (item.silhouette && item.fallback) {
          if (!item.fallback.screen) {
            const { frac, isRing } = shapeVisibleFraction(item.fallback);
            const r = quad2(item.fallback.pos, item.fallback.u, item.fallback.v, item.fallback.t[3], frac);
            if (isRing && r > ringReach) ringReach = r;
          }
        } else if (item.count > 0 && item.alpha > 4e-3 && item.erode < 0.99) {
          const g = meshGeometry(item.geometry, false);
          const inst = item.instances;
          for (let j = 0; j < inst.length; j += 12) {
            const a0 = inst[j] ?? 0, a1 = inst[j + 1] ?? 0, a3 = inst[j + 3] ?? 0;
            const a4 = inst[j + 4] ?? 0, a5 = inst[j + 5] ?? 0, a7 = inst[j + 7] ?? 0;
            const a8 = inst[j + 8] ?? 0, a9 = inst[j + 9] ?? 0;
            for (let k = 0; k < g.length; k += 6) {
              const gx = g[k] ?? 0, gy = g[k + 1] ?? 0, gz = g[k + 2] ?? 0;
              const r = Math.hypot((a3 + a0 * gx + a4 * gy + a8 * gz - cx) * sx, (a7 + a1 * gx + a5 * gy + a9 * gz - cy) * sy);
              if (r > reach) reach = r;
            }
          }
        }
      }
    }
    return { total: reach, ring: ringReach };
  }
  function probeReachOnce(def, params, look, seed, style) {
    const probeLook = look.floor || style?.gravity !== void 0 || style?.wind !== void 0 ? {
      ...look,
      floor: void 0,
      gravity: style?.gravity !== void 0 ? look.gravity * style.gravity : look.gravity,
      wind: style?.wind !== void 0 ? style.wind : look.wind
    } : look;
    const intensity = style?.intensity !== void 0 && Number.isFinite(style.intensity) ? style.intensity : 1;
    const builder = new Builder({
      def,
      look: probeLook,
      params,
      intensity,
      text: typeof style?.text === "string" ? style.text : "",
      seed,
      density: 1,
      reduced: false,
      inputs: /* @__PURE__ */ new Map(),
      aim: { target: null },
      parts: style?.parts ?? null,
      particleSize: style?.particleSize ?? 1
    });
    try {
      def.build(builder);
    } catch {
      return 0;
    }
    const hasSim = builder.layers.some((l) => l.mem !== void 0);
    const dur = isPos2(def.duration) ? def.duration : 1;
    const maxAge = hasSim ? Math.min(dur, 1.8) : dur;
    const peak = Math.min(maxAge, Math.max(0.01, peakAgeOf(def)));
    const rawSamples = [0.02, 0.05, peak];
    for (let i = 1; i <= 16; i += 1) rawSamples.push(i / 16 * maxAge);
    const samples = [...new Set(rawSamples.map((t) => Math.min(maxAge * 0.995, Math.max(5e-3, t))))].sort((a, b) => a - b);
    const frame = new Frame();
    const view = view2d(false, 1);
    const plView = new Place();
    const plGround = new Place();
    const cx = 0;
    const cy = 0;
    const motion = builder.motionFn;
    const run = {
      def,
      look: probeLook,
      seed,
      intensity,
      inputs: /* @__PURE__ */ new Map(),
      target: null,
      age: 0,
      rawAge: 0,
      stopAge: Infinity,
      env: 1,
      end: 0,
      rise: 1,
      opacity: 1,
      lightGain: 1,
      flashMax: 1,
      seamless: false,
      reduced: false,
      lights: false,
      sceneImage: false,
      frame,
      view,
      ox: 0,
      oy: 0,
      oz: 0,
      s: 1,
      place(ground, flat) {
        return (ground ? plGround : plView).set(view, ground, flat, 0, run.ox, run.oy, run.oz, 1);
      },
      originAt(age, out) {
        if (motion) {
          const p = motion(Math.max(0, age));
          out[0] = p[0];
          out[1] = p[1];
          out[2] = p.length === 3 ? p[2] : 0;
        } else {
          out[0] = 0;
          out[1] = 0;
          out[2] = 0;
        }
      },
      flashOn: () => false
    };
    const sx = Math.abs(style?.stretch?.[0] ?? 1);
    const sy = Math.abs(style?.stretch?.[1] ?? 1);
    let maxReach = 0;
    let maxRing = 0;
    const o = [0, 0, 0];
    for (const t of samples) {
      run.age = t;
      run.rawAge = t;
      run.originAt(t, o);
      run.ox = o[0];
      run.oy = o[1];
      run.oz = o[2];
      frame.begin();
      for (const layer of builder.layers) {
        try {
          layer.draw(run);
        } catch {
        }
      }
      const { total, ring: ring2 } = frameReach(frame, cx, cy, sx, sy);
      if (total > maxReach) maxReach = total;
      if (ring2 > maxRing) maxRing = ring2;
    }
    if (maxRing > 1e-4 && maxRing >= maxReach * 0.6 && (def.kind === "rings" || maxRing >= maxReach * 0.85)) {
      return maxRing;
    }
    return maxReach;
  }
  function probeReach(def, params, look, style) {
    const a = probeReachOnce(def, params, look, 1, style);
    if (!(a > 1e-4)) return 0;
    const b = probeReachOnce(def, params, look, 3, style);
    return b > 1e-4 ? (a + b) * 0.5 : a;
  }
  function measureExtent(def, params, look, style) {
    const hasExtent = isPos2(def.extent);
    const diffKey = paramsDiffKey(def, params);
    const stKey = styleDiffKey(style);
    const cacheKey = `${look.theme.id}|${diffKey}|${stKey}`;
    let entry = extentCache.get(def);
    if (!entry) {
      entry = { byKey: /* @__PURE__ */ new Map() };
      extentCache.set(def, entry);
    }
    let measured = entry.byKey.get(cacheKey);
    if (measured === void 0) {
      measured = probeReach(def, diffKey === "" ? resolveParams(def) : params, look, stKey ? style : void 0);
      if (entry.byKey.size >= PROBE_CACHE_CAP) entry.byKey.clear();
      entry.byKey.set(cacheKey, measured);
    }
    if (measured > 1e-4) return measured;
    return effectiveExtent(def, { params }) ?? (hasExtent ? def.extent : 0);
  }

  // core/surface.ts
  var off = { off: true };
  var up = { rotation: -Math.PI / 2 };
  var chips = { scorch: off, flash: off, light: off };
  var powder = {
    scuff: off,
    puff: { rotation: -2.6, offset: [-0.17, 0], size: 1.5 },
    specks: { rotation: -2.88, size: 1.2 },
    wisps: { rotation: -2.48, size: 1.25 }
  };
  var SURFACES = {
    metal: {
      effect: "impact.bullet-ricochet",
      style: {
        scale: 0.72,
        intensity: 1,
        colors: ["#ffd25d", "#ff9138", "#fff8d4"],
        params: { bounceAngle: 0, fanWidth: 1.15, sparks: 13, dots: 0, dust: 0 },
        parts: { tracer: off, flash: off, light: off }
      }
    },
    stone: { effect: "impact.surface-hit", style: { variant: "concrete", scale: 0.65, intensity: 0.7, parts: chips } },
    dirt: { effect: "impact.surface-hit", style: { variant: "dirt", scale: 0.7, intensity: 0.85, parts: chips } },
    sand: {
      effect: "footstep.dust",
      style: {
        variant: "sand",
        scale: 1.45,
        intensity: 1.15,
        stretch: [0.72, 2.05],
        params: { kickBack: 0.74, lift: 0.55, specks: 10, billow: 1.1 },
        parts: powder
      }
    },
    water: {
      effect: "footstep.splash",
      style: {
        scale: 1.15,
        intensity: 1,
        colors: ["#44bcfc", "#186eb1", "#e6fcff"],
        params: { droplets: 10 },
        parts: { crown: up, droplets: up, spray: up, light: up }
      }
    },
    wood: { effect: "impact.surface-hit", style: { variant: "wood", scale: 0.78, intensity: 0.85, parts: chips } },
    flesh: {
      effect: "footstep.splash",
      style: {
        scale: 1.32,
        intensity: 1,
        colors: ["#e64354", "#aa233c", "#ff897a"],
        glow: 0,
        params: { droplets: 14, dropSize: 1.65, height: 1.3, spread: 1.9 },
        parts: { droplets: up, crown: off, ripple: off, innerRipple: off, spray: off, light: off }
      }
    },
    ice: {
      effect: "ice.hockey-stop-ice-spray",
      style: {
        scale: 0.75,
        intensity: 0.95,
        colors: ["#88eaff", "#3d99d9", "#ffffff"],
        params: { sprayCount: 34, frostGlitter: 0 },
        parts: {
          tracks: off,
          skidWave: off,
          sheet: off,
          light: off,
          snowCloud: { opacity: 0.18, rotation: -0.46 },
          shards: { sprite: "triangle", size: 1.9, rotation: -0.52 }
        }
      }
    },
    grass: {
      effect: "nature.leaf-dust-puff",
      style: {
        scale: 0.85,
        intensity: 1,
        colors: ["#8ebd3e", "#438132", "#d4ed75"],
        params: { crumbCount: 18, leafSize: 0.6 },
        parts: { leaf: off, dustPuff: off, dustRing: off, crumbs: { ...up, sprite: "petal", size: 1.7 }, motes: up }
      }
    },
    snow: {
      effect: "footstep.dust",
      style: {
        variant: "snow",
        scale: 1.45,
        intensity: 1.15,
        stretch: [0.78, 2.1],
        params: { kickBack: 0.68, lift: 0.55, wisps: 10, billow: 1.55 },
        parts: powder
      }
    }
  };
  var contact = /^(?:(?:hit|impact|footstep|land|bullet|explode)(?:\.|$)|shield\.hit$|barrel\.explode$)/;
  function reactionFor(def, surface, warn) {
    if (typeof surface !== "string" || !Object.hasOwn(SURFACES, surface)) {
      const name = typeof surface === "string" ? JSON.stringify(surface) : typeof surface;
      warn(`OpenVFX: unknown surface ${name}. Played without a material reaction.`);
      return;
    }
    if (["screen", "ui", "text", "transition"].includes(def.category)) return;
    if (["impact", "explosion", "footstep"].includes(def.category) || def.events.some((name) => name !== "hit.miss" && contact.test(name))) return SURFACES[surface];
  }
  function vector(v) {
    if (!v) return;
    const z = v[2] ?? 0;
    if (Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(z) && (v[0] || v[1] || z)) return [v[0], v[1], z];
  }
  var inherited = [
    "scale",
    "intensity",
    "delay",
    "speed",
    "density",
    "opacity",
    "reduced",
    "clip",
    "order",
    "theme",
    "backdrop",
    "gravity",
    "wind",
    "colors"
  ];
  function carry(s) {
    const out = {};
    for (const key of inherited) if (Object.hasOwn(s, key)) out[key] = s[key];
    return out;
  }
  var Contact = class extends Group {
    style(changes) {
      if (!changes || typeof changes !== "object") return;
      this.members[0]?.style(changes);
      this.members[1]?.style(carry(changes));
    }
  };
  function playOnSurface(o, own, extra, yDown, main, startCompanion) {
    let left = 2;
    const end = () => {
      if (--left === 0 && typeof o.onEnd === "function") o.onEnd();
    };
    let read = typeof o.follow === "function" ? o.follow : void 0;
    let at2;
    const sample = () => {
      at2 = void 0;
      try {
        return at2 = read?.call(o);
      } catch (error) {
        read = void 0;
        throw error;
      }
    };
    const first = main({ ...o, onEnd: end, follow: read && sample });
    if (!first.alive) return first;
    let shared = { volume: 0, shake: 0, zoom: 0, hitstop: 0 };
    if (own) shared = { ...carry(own), colors: void 0, shared };
    for (const s of [extra, ...sharedChain(o.shared)]) if (s) shared = { ...carry(s), shared };
    const direction = vector(o.surfaceNormal) ?? vector(o.direction);
    const second = startCompanion({
      ...carry(o),
      shared,
      x: o.x,
      y: o.y,
      z: o.z,
      seed: o.seed,
      offset: o.offset,
      element: null,
      follow: read && (() => first.alive ? at2 : sample()),
      direction,
      rotation: Number.isFinite(o.rotation) ? o.rotation : (yDown ? -1 : 1) * Math.PI / 2,
      onEnd: end
    }, first.id);
    if (!second.alive) {
      left -= 1;
      return first;
    }
    return new Contact([first, second]);
  }

  // core/player.ts
  var NO_HANDLE = { id: 0, alive: false, stop() {
  }, kill() {
  }, moveTo() {
  }, aim() {
  }, set() {
  }, style() {
  } };
  var PATH_CAP = 512;
  var MAX_PREROLL = 600;
  var FLASH_BACKLOG = 4096;
  var Inst = class {
    /** The governor changes box admission only for plays not yet drawn. */
    volumeCap;
    get depthLayout() {
      return this.st.depthLayout;
    }
    get fieldPaths() {
      return this.sys.options.fieldPaths;
    }
    id;
    def;
    look;
    seed;
    soundSeed;
    intensity = 1;
    liveStrength = null;
    uses = [];
    get endAge() {
      return this.cyclic ? this.stopAge + this.release : this.def.duration;
    }
    get speed() {
      return this.rate;
    }
    layers = [];
    timed = [];
    authored = [];
    /** Only reversed plays need a second view of the clock. The player and StandardBatch keep elapsed rawAge. */
    picture;
    reversed;
    cycle = 0;
    inputs = /* @__PURE__ */ new Map();
    aimState = { target: null };
    /** Game time at effect age zero, used to schedule events and flashes. */
    get start() {
      return this.visibleAt - this.offset / this.rate;
    }
    /** A pre-rolled play stays hidden until this game time, then enters at `offset`. */
    visibleAt;
    offset;
    cyclic;
    hold;
    /** The definition's release and attack, held to finite seconds (a definition that skipped defineEffect may not be). */
    release;
    attack;
    /** A looping sound has been sent since the last soundStop. */
    loopsOn = false;
    flashClocks = [];
    /** The limiter's decision for each start of a flash layer ("layer:period"), with when it starts. */
    flashSeen = /* @__PURE__ */ new Map();
    onSignal;
    alive = true;
    age = 0;
    rawAge = 0;
    prevAge = -1;
    stopAge = Infinity;
    /** stopAge was set automatically by `hold` rather than an explicit stop() call. */
    heldStop = false;
    /** stop() was called and the events timed to it have not been sent yet. */
    stopFresh = false;
    env = 1;
    end = 0;
    opacity = 1;
    lightGain = 1;
    flashMax = 1;
    /** The play's style: what the game changed about it (Styling), merged. */
    st;
    /** Effect seconds per game second (Styling.speed). */
    rate;
    /** Radians per effect second the whole effect turns (Styling.spin), signed for the host's y axis. */
    turn = 0;
    /** Draw order among effects (Styling.order). */
    order = 0;
    /** Its art style when that is not the frame's (a theme, pixel size, edge, outline or ink of its own), else null. */
    art = null;
    /** Where it may be drawn (Styling.clip), or null for everywhere. */
    clip = null;
    onEnd;
    row;
    completed = false;
    /** Where the thing it follows is now (PlayOptions.follow), asked as the clock advances. */
    follow;
    /** Zero-closure position object tracked each update (PlayOptions.anchor). */
    anchor;
    rise = 1;
    seamless = false;
    /** Distance toward the viewer, set each frame; farther effects are drawn first. */
    depth = 0;
    reduced = false;
    get lights() {
      return this.sys.options.lights === true;
    }
    sceneImage;
    frame;
    view;
    ox = 0;
    oy = 0;
    oz = 0;
    s = 1;
    sys;
    rotation;
    direction;
    motion = null;
    pt = [];
    px = [];
    py = [];
    pz = [];
    aimHost = null;
    placeView = new Place();
    placeGround = new Place();
    placeUpright = SLIM_2D ? null : new Place();
    grounded = false;
    pieces;
    /** What it was played with that a restyle builds with again: its element and text, the game's reduced motion and density then. */
    element;
    text;
    calm;
    grain;
    constructor(sys, id, def, o, seed, pieces, st) {
      this.sys = sys;
      this.id = id;
      this.def = def;
      this.seed = seed;
      if (Number.isFinite(o.seed)) this.soundSeed = seed;
      this.pieces = pieces;
      this.st = st;
      this.element = o.element == null || isElement(o.element) ? o.element : void 0;
      if (this.element !== o.element) sys.warn(notElement(o.element, `the play of "${def.id}"`, "with the game's element"));
      this.text = o.text ?? "";
      this.calm = sys.reduced;
      this.grain = sys.density;
      this.rate = st.speed;
      this.onEnd = typeof o.onEnd === "function" ? o.onEnd.bind(o) : null;
      this.follow = typeof o.follow === "function" ? o.follow.bind(o) : null;
      this.anchor = o.anchor && typeof o.anchor === "object" ? o.anchor : null;
      const offset = o.offset ?? 0;
      this.offset = Math.max(0, offset);
      this.visibleAt = sys.time + st.delay - Math.min(0, offset) / this.rate;
      this.cyclic = def.timing === "loop" || def.timing === "sustained" || def.timing === "reactive";
      this.hold = this.offset + (o.hold ?? Infinity) * this.rate;
      const release2 = def.release ?? 0.3;
      this.release = Number.isFinite(release2) ? Math.min(release2, MAX_FADE) : 0.3;
      const attack = def.attack ?? 0.2;
      this.attack = Number.isFinite(attack) ? Math.min(attack, MAX_FADE) : 0.2;
      this.onSignal = o.onSignal ?? null;
      this.sceneImage = sys.options.sceneImage === true;
      this.frame = sys.frameData;
      this.view = sys.view;
      this.rotation = (sys.options.yDown ? -1 : 1) * (o.rotation ?? 0);
      this.direction = o.direction ?? null;
      this.pt.push(0);
      this.px.push(o.x ?? 0);
      this.py.push(o.y ?? 0);
      this.pz.push(o.z ?? 0);
      if (o.target) this.aimHost = [o.target[0], o.target[1], o.target[2] ?? 0];
      this.dress(st);
      this.refreshAim();
      let built = this.assemble(st);
      const sized = this.sized(st, built.screenPlaced);
      const fitted = this.fit(sized, built.wide, this.px[0], this.py[0], this.pz[0]);
      if (fitted !== st) {
        this.dress(fitted);
        this.refreshAim();
        if (fitted !== sized || fitted.floor !== null || this.aimHost !== null) built = this.assemble(fitted);
      }
      this.adopt(built);
    }
    /** Effective extent in effect units for the current play (differs from `def.extent` only when sized via `radiusPx`/`radius`). */
    baseExtent = 0;
    /** Styling.radiusPx / Styling.radius: resolve the desired host-space radius into a `scale` multiplier. */
    sized(st, wide) {
      if (this.sys.options.yDown === true && st.radius !== null && st.radiusPx === null) {
        const val = st.radius;
        const hasParam = Object.hasOwn(this.def.params, "radius");
        this.sys.warnOnce(
          `2d-radius:${this.def.id}`,
          hasParam ? `[OpenVFX] "${this.def.id}": top-level "radius" (${val}) on a 2D host sets a pixel radius (${val}px), NOT this effect's own "radius" parameter. Use radiusPx: <pixels> for 2D pixel size, or params: { radius: ${val} } for the effect's radius parameter.` : `[OpenVFX] "${this.def.id}": top-level "radius" (${val}) on a 2D host sets a pixel radius (${val}px). Use radiusPx: <pixels> for 2D pixel size, or params: { radius: <value> } for an effect's own radius parameter.`
        );
      }
      const want = desiredRadius(st, this.sys.options.yDown === true);
      if (want === null || wide) {
        this.baseExtent = this.def.extent;
        return st;
      }
      const extent = measureExtent(this.def, resolveParams(this.def, st.params), this.sys.plainLook, this.text ? { ...st, text: this.text } : st);
      const baseScale = scaleForRadius(extent, want, this.sys.unit);
      if (baseScale === void 0) {
        this.baseExtent = this.def.extent;
        return st;
      }
      this.baseExtent = extent;
      return { ...st, scale: baseScale * st.scale };
    }
    /** profile.maxCover: the same style, scaled down where it would take more of the screen than the game allows. */
    fit(st, wide, x, y, z) {
      const max = this.sys.options.profile?.maxCover;
      if (max === void 0 || wide) return st;
      const short = this.sys.screen?.(x, y, z) ?? 0;
      const ext = this.baseExtent > 0 ? this.baseExtent : this.def.extent;
      const size = Math.abs(ext * this.sys.unit * st.scale) * Math.max(Math.abs(st.stretch?.[0] ?? 1), Math.abs(st.stretch?.[1] ?? 1));
      return short > 0 && size > max * short ? { ...st, scale: st.scale * (max * short) / size } : st;
    }
    /** Take up what a style says that is read as the effect is drawn: no layer has to be built again for these. */
    dress(st) {
      this.auto = automatic(this.sys.options, st.backdrop) ? this.auto ?? new AutoBackdrop() : void 0;
      this.st = st;
      this.intensity = st.intensity;
      this.opacity = st.opacity;
      this.lightGain = st.light;
      this.flashMax = st.flashMax;
      this.order = st.order;
      this.turn = (this.sys.options.yDown ? -1 : 1) * st.spin;
      this.s = this.sys.unit * st.scale;
      this.clip = clipArea(st);
    }
    /** Build the effect's layers under a style. The play itself is not touched until adopt() takes the result. */
    assemble(st) {
      const sys = this.sys;
      const def = this.def;
      const look = sys.lookFor(def, st, this.element, this.auto?.choice);
      const game = sys.options.theme;
      const ink = look.rgb.ink;
      const gameInk = sys.plainLook.rgb.ink;
      const art = look.theme.pixel !== game.pixel || look.edge !== game.edge || look.outline !== game.outline || ink[0] !== gameInk[0] || ink[1] !== gameInk[1] || ink[2] !== gameInk[2] ? { pixel: look.theme.pixel, edge: look.edge, outline: look.outline, ink: [ink[0], ink[1], ink[2]] } : null;
      const reduced = this.calm || st.reduced;
      const naturalParts = this.element === void 0 && sys.look.element === null && st.colors.length === 0 && st.hue === 0 && st.saturation === 1 && st.brightness === 1;
      const b = new Builder({
        def,
        look,
        params: resolveParams(def, st.params),
        intensity: st.intensity,
        text: this.text,
        seed: this.seed,
        density: this.grain * st.density,
        reduced,
        inputs: this.inputs,
        aim: this.aimState,
        parts: st.parts,
        flash: st.flash,
        flashMax: st.flashMax,
        particleSize: st.particleSize,
        top: sys.options.profile?.view === "top",
        naturalParts
      });
      if (reduced && def.reduced) def.reduced(b);
      else def.build(b);
      if (st.profileHidden) {
        const fallback = profileFallback(def, st, b.uses, this.grain * st.density, reduced, this.sceneImage);
        if (fallback) return this.assemble(fallback);
      }
      const drawn = b.uses.filter((u) => u.kind !== "light" && !u.empty);
      const hasWorldAnchor = drawn.some((u) => u.ground === true || u.from3d !== void 0 || u.kind === "volume");
      const posts = drawn.filter((u) => u.kind === "post").length;
      const screenPlaced = def.category === "screen" || def.category === "transition" || def.category === "weather" || !hasWorldAnchor && posts > 0 && (posts === drawn.length || def.kind === "transition" || def.kind === "wash" || def.kind === "jolt" || def.kind === "sky" || def.kind === "hud");
      return {
        // A build that read intensity may have baked it into sizes or counts. Otherwise only live reads need updating.
        liveStrength: b.strength.read ? null : b.strength,
        look,
        reduced,
        art,
        uses: !SLIM_2D && sys.projection ? b.uses : [],
        layers: b.layers,
        timed: b.timed,
        motion: b.motionFn,
        grounded: b.uses.some((u) => u.ground === true),
        flashClocks: b.flashClocks,
        wide: screenWide(def, b.uses),
        screenPlaced
      };
    }
    adopt(b) {
      this.look = b.look;
      this.reduced = b.reduced;
      this.art = b.art;
      this.liveStrength = b.liveStrength;
      this.uses = b.uses;
      this.wide = b.wide;
      this.screenPlaced = b.screenPlaced;
      this.layers = b.layers;
      this.authored = b.timed;
      this.motion = b.motion;
      this.grounded = b.grounded;
      this.flashClocks = b.flashClocks;
      this.directionOfTime();
    }
    directionOfTime() {
      const { timing, duration, id } = this.def;
      let reverse = this.st.reverse === true;
      if (reverse) {
        const reason = this.layers.some((layer) => layer.mem) ? "a stepped simulation" : timing === "sustained" || timing === "reactive" ? `${timing} timing` : null;
        if (reason) {
          this.sys.warn(`OpenVFX: reverse is ignored for "${id}" because it uses ${reason}. Played forward.`);
          reverse = false;
        }
      }
      if (!reverse) this.picture = void 0;
      else if (!this.picture) {
        const picture = Object.create(this);
        picture.reversed = true;
        picture.originAt = (age, out) => this.originAt(age, out);
        picture.flashOn = (layer, k, age) => this.flashOn(layer, k, age);
        for (const axis of ["ox", "oy", "oz"]) {
          Object.defineProperty(picture, axis, {
            enumerable: true,
            configurable: true,
            get: () => this[axis],
            set: (v) => {
              this[axis] = v;
            }
          });
        }
        this.picture = picture;
      }
      this.timed = !reverse || this.cyclic ? this.authored : this.authored.map((t) => t.when === "stop" ? t : { ...t, at: Math.max(0, duration - t.at) }).sort((a, b) => a.at - b.at);
    }
    /**
     * Restyle the play while it runs (Handle.style). The effect goes on from the moment it is at, drawn as if it had
     * always had the new style: nothing here depends on the past but a sim, which goes on from where it is.
     */
    style(input) {
      if (!this.alive || typeof input !== "object" || input === null) return;
      const sys = this.sys;
      const warn = (message) => sys.warn(message);
      const warnOnce = (key, message) => sys.warnOnce(key, message);
      const changes = recoverMisplacedParams(this.def, input, warnOnce);
      const last = this.pieces.length - 1;
      const own = this.pieces[last];
      const keys2 = Object.keys(changes);
      if (keys2.every((k) => k !== "parts" && k !== "params" && Object.is(own[k], changes[k]))) return;
      const next = restyled(own, changes);
      const asked = resolveStyle(this.def, [...this.pieces.slice(0, last), next], warn, sys.options);
      const sized = this.sized(asked, this.screenPlaced);
      const st = this.fit(sized, this.wide, this.ox, this.oy, this.oz);
      checkParams(this.def, [changes], warn);
      let built = null;
      const resize = "level" in changes && !this.liveStrength && st.intensity !== this.intensity;
      if (resize || needsBuild(changes, st.floor !== null || this.st.floor !== null || this.aimHost !== null)) {
        const prevAim = this.aimState.target ? [this.aimState.target[0], this.aimState.target[1]] : null;
        this.refreshAim(st);
        try {
          built = this.assemble(st);
        } catch (error) {
          this.aimState.target = prevAim;
          sys.warn(`OpenVFX: effect "${this.def.id}" could not be restyled and plays on as it was: ${error instanceof Error ? error.message : String(error)}`);
          return;
        }
      }
      this.pieces[last] = next;
      if (st.speed !== this.rate) {
        const elapsed = Math.max(0, (sys.time - this.visibleAt) * this.rate);
        const age = this.offset + elapsed;
        if (elapsed > 0) this.visibleAt = sys.time - elapsed / st.speed;
        if (this.hold !== Infinity) this.hold = age + (this.hold - age) / this.rate * st.speed;
        this.rate = st.speed;
      }
      const redirect = st.reverse !== this.st.reverse;
      this.dress(st);
      this.refreshAim();
      if (built) this.replace(built, keepsSims(changes));
      else if (redirect) {
        this.directionOfTime();
        if (this.flashClocks.length) sys.limiter.catchUp(this);
      }
      if (this.liveStrength) this.liveStrength.value = st.intensity;
      if (st.volume <= 0) this.endLoops();
    }
    /** A play made before the host could tell the screen's size is capped as soon as it can. */
    refit() {
      const st = this.fit(this.st, this.wide, this.ox, this.oy, this.oz);
      if (st === this.st) return;
      this.dress(st);
      this.refreshAim();
      this.replace(this.assemble(st), true);
    }
    replace(built, keep) {
      if (keep) {
        for (let i = 0; i < built.layers.length; i += 1) {
          const from = this.layers[i]?.mem;
          const to = built.layers[i]?.mem;
          if (from && to) Object.assign(to, from);
        }
      }
      this.sys.budget?.replace(this.layers, built.layers);
      this.adopt(built);
      if (this.flashClocks.length > 0) this.sys.limiter.catchUp(this);
    }
    // Keep the measurement separate from the style: restyling colours must not pin an automatic play to one look.
    auto;
    /** Built.wide of the layers in play. */
    wide = false;
    /** Built.screenPlaced of the layers in play. */
    screenPlaced = false;
    needsBackdrop(now2) {
      return this.auto !== void 0 && this.alive && now2 >= this.visibleAt && this.auto.due(now2, this.cyclic);
    }
    measure(probe) {
      const auto = this.auto;
      if (!auto || !auto.due(this.sys.time, this.cyclic)) return;
      const ext = this.baseExtent > 0 ? this.baseExtent : this.def.extent;
      const half = Math.abs(ext * this.s);
      const stretch = this.st.stretch;
      try {
        auto.sample(this.sys.time, probe(this.ox, this.oy, half * (stretch?.[0] ?? 1), half * (stretch?.[1] ?? 1)));
        if ((auto.choice ?? this.sys.look.backdrop) !== this.look.backdrop) this.replace(this.assemble(this.st), true);
      } catch (error) {
        auto.sample(this.sys.time, null);
        this.sys.warn(`OpenVFX: could not adapt "${this.def.id}" to its backdrop: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    /** Move to where the thing it follows is now (PlayOptions.follow or PlayOptions.anchor). A throwing reader is dropped with a warning. */
    track() {
      if (!this.alive) return;
      if (this.follow) {
        try {
          const at2 = this.follow();
          if (at2) this.moveTo(at2[0], at2[1], at2[2]);
        } catch (error) {
          this.follow = null;
          this.sys.warn(`OpenVFX: the follow callback of "${this.def.id}" threw and is not called again: ${error instanceof Error ? error.message : String(error)}`);
        }
        return;
      }
      if (this.anchor) {
        try {
          const ax = this.anchor.x;
          const ay = this.anchor.y;
          const az = this.anchor.z;
          if (Number.isFinite(ax) && Number.isFinite(ay)) this.moveTo(ax, ay, az);
        } catch (error) {
          this.anchor = null;
          this.sys.warn(`OpenVFX: the anchor of "${this.def.id}" threw and is not read again: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
    /** Unit 3D world aim vector (from `target` or `direction`) when drawing in a 3D floor view; null otherwise. */
    aimDir() {
      if (SLIM_2D || !floorView(this.view)) return null;
      if (this.aimHost) {
        const anchor = [0, 0, 0];
        this.anchorAt(this.picture?.rawAge ?? this.rawAge, anchor);
        const dx = this.aimHost[0] - anchor[0];
        const dy = this.aimHost[1] - anchor[1];
        const dz = this.aimHost[2] - anchor[2];
        const len = Math.hypot(dx, dy, dz);
        if (len > 1e-5) return [dx / len, dy / len, dz / len];
      }
      const d = this.direction;
      if (d) {
        const len = Math.hypot(d[0], d[1], d[2]);
        if (len > 1e-5) return [d[0] / len, d[1] / len, d[2] / len];
      }
      return null;
    }
    /** The effect's rotation on screen. `spin`: with the turn Styling.spin has added by now (the path it moves along does not turn). */
    viewRot(spin = true) {
      const d = this.direction;
      return (d ? Math.atan2(dot(this.view.up, d[0], d[1], d[2]), dot(this.view.right, d[0], d[1], d[2])) : this.rotation) + (spin ? this.turn * this.age : 0);
    }
    groundRot() {
      const d = this.aimDir() ?? this.direction;
      if (d) {
        const gx = dot(this.view.groundX, d[0], d[1], d[2]);
        const gy = dot(this.view.groundY, d[0], d[1], d[2]);
        if (Math.hypot(gx, gy) > 1e-4) return Math.atan2(gy, gx) + this.turn * this.age;
      }
      return this.rotation + this.turn * this.age;
    }
    uprightRot() {
      if (SLIM_2D) return 0;
      else {
        const d = this.direction;
        return (d ? Math.atan2(dot(this.view.groundN, d[0], d[1], d[2]), dot(this.view.groundX, d[0], d[1], d[2])) : this.rotation) + this.turn * this.age;
      }
    }
    place(ground, flat, upright2 = false) {
      const dir = !SLIM_2D && !ground ? this.aimDir() : null;
      const pl = dir ? (upright2 ? this.placeUpright : this.placeView).setAimed(this.view, dir, flat, this.turn * this.age, this.ox, this.oy, this.oz, this.s, upright2) : !SLIM_2D && upright2 ? this.placeUpright.set(this.view, false, flat, this.uprightRot(), this.ox, this.oy, this.oz, this.s, true) : ground ? this.placeGround.set(this.view, true, flat, this.groundRot(), this.ox, this.oy, this.oz, this.s) : this.placeView.set(this.view, false, flat, this.viewRot(), this.ox, this.oy, this.oz, this.s);
      const stretch = this.st.stretch;
      if (stretch) {
        const same2 = pl.fxx === pl.bxx && pl.fxy === pl.bxy && pl.fxz === pl.bxz && pl.fyx === pl.byx && pl.fyy === pl.byy && pl.fyz === pl.byz;
        const sx = stretch[0];
        const sy = stretch[1];
        pl.bxx *= sx;
        pl.bxy *= sx;
        pl.bxz *= sx;
        pl.byx *= sy;
        pl.byy *= sy;
        pl.byz *= sy;
        if (same2) {
          pl.fxx = pl.bxx;
          pl.fxy = pl.bxy;
          pl.fxz = pl.bxz;
          pl.fyx = pl.byx;
          pl.fyy = pl.byy;
          pl.fyz = pl.byz;
        }
      }
      if (this.st.mirror === true) {
        const same2 = pl.fyx === pl.byx && pl.fyy === pl.byy && pl.fyz === pl.byz;
        pl.byx = -pl.byx;
        pl.byy = -pl.byy;
        pl.byz = -pl.byz;
        if (same2) {
          pl.fyx = pl.byx;
          pl.fyy = pl.byy;
          pl.fyz = pl.byz;
        }
      } else if (this.st.mirror === "x") {
        const same2 = pl.fxx === pl.bxx && pl.fxy === pl.bxy && pl.fxz === pl.bxz;
        pl.bxx = -pl.bxx;
        pl.bxy = -pl.bxy;
        pl.bxz = -pl.bxz;
        if (same2) {
          pl.fxx = pl.bxx;
          pl.fxy = pl.bxy;
          pl.fxz = pl.bxz;
        }
      }
      pl.floor = this.grounded ? dot(this.view.groundN, this.ox, this.oy, this.oz) : null;
      return pl;
    }
    anchorAt(age, out) {
      const anchor = this.picture ? this.rawAge - (this.picture.rawAge - age) : age;
      const n = this.pt.length;
      let i = n - 1;
      while (i > 0 && (this.pt[i] ?? 0) > anchor) i -= 1;
      const j = Math.min(n - 1, i + 1);
      const t0 = this.pt[i] ?? 0;
      const t1 = this.pt[j] ?? t0;
      const f = t1 > t0 ? clamp01((anchor - t0) / (t1 - t0)) : 0;
      out[0] = (this.px[i] ?? 0) + ((this.px[j] ?? 0) - (this.px[i] ?? 0)) * f;
      out[1] = (this.py[i] ?? 0) + ((this.py[j] ?? 0) - (this.py[i] ?? 0)) * f;
      out[2] = (this.pz[i] ?? 0) + ((this.pz[j] ?? 0) - (this.pz[i] ?? 0)) * f;
    }
    originAt(age, out) {
      this.anchorAt(age, out);
      if (this.motion) {
        const path = this.motion(Math.max(0, age));
        const stretch = this.st.stretch;
        const mirror = this.st.mirror;
        const m0 = path[0] * (stretch?.[0] ?? 1) * (mirror === "x" ? -1 : 1);
        const m1 = path[1] * (stretch?.[1] ?? 1) * (mirror === true ? -1 : 1);
        const dir = !SLIM_2D && floorView(this.view) ? this.aimDir() : null;
        if (dir) {
          const pl = this.placeUpright.setAimed(this.view, dir, true, 0, 0, 0, 0, this.s, true);
          const m2 = path.length === 3 ? path[2] : 0;
          out[0] += this.s * (pl.bxx * m0 + pl.byx * m1 + pl.bnx * m2);
          out[1] += this.s * (pl.bxy * m0 + pl.byy * m1 + pl.bny * m2);
          out[2] += this.s * (pl.bxz * m0 + pl.byz * m1 + pl.bnz * m2);
        } else if (!SLIM_2D && path.length === 3 && floorView(this.view) && !this.frame.flatParticles) {
          const gx = this.view.groundX, gy = this.view.groundN, gn = this.view.groundY;
          const rot = this.direction ? Math.atan2(dot(gy, this.direction[0], this.direction[1], this.direction[2]), dot(gx, this.direction[0], this.direction[1], this.direction[2])) : this.rotation;
          const c = Math.cos(rot) * this.s;
          const sn = Math.sin(rot) * this.s;
          const lx = m0 * c - m1 * sn;
          const ly = m0 * sn + m1 * c;
          const lz = path[2] * this.s;
          out[0] += gx[0] * lx + gy[0] * ly - gn[0] * lz;
          out[1] += gx[1] * lx + gy[1] * ly - gn[1] * lz;
          out[2] += gx[2] * lx + gy[2] * ly - gn[2] * lz;
        } else {
          const rot = this.viewRot(false);
          const c = Math.cos(rot) * this.s;
          const sn = Math.sin(rot) * this.s;
          const r = this.view.right;
          const u = this.view.up;
          const lx = m0 * c - m1 * sn;
          const ly = m0 * sn + m1 * c;
          out[0] += r[0] * lx + u[0] * ly;
          out[1] += r[1] * lx + u[1] * ly;
          out[2] += r[2] * lx + u[2] * ly;
        }
      }
    }
    refreshAim(st = this.st) {
      const a = this.aimHost;
      if (!a) {
        this.aimState.target = null;
        return;
      }
      const prevSt = this.st;
      const prevS = this.s;
      const prevTurn = this.turn;
      if (st !== this.st) {
        this.st = st;
        this.s = this.sys.unit * st.scale;
        this.turn = (this.sys.options.yDown ? -1 : 1) * st.spin;
      }
      const pl = this.place(false, false);
      if (st !== prevSt) {
        this.st = prevSt;
        this.s = prevS;
        this.turn = prevTurn;
      }
      const anchor = [0, 0, 0];
      this.anchorAt(this.picture?.rawAge ?? this.rawAge, anchor);
      const dx = a[0] - anchor[0];
      const dy = a[1] - anchor[1];
      const dz = a[2] - anchor[2];
      const t = this.aimState.target ?? [0, 0];
      const sx = st.stretch?.[0] ?? 1;
      const sy = st.stretch?.[1] ?? 1;
      const s = this.sys.unit * st.scale;
      t[0] = (pl.bxx * dx + pl.bxy * dy + pl.bxz * dz) / (s * sx * sx);
      t[1] = (pl.byx * dx + pl.byy * dy + pl.byz * dz) / (s * sy * sy);
      this.aimState.target = t;
    }
    get target() {
      return this.aimState.target;
    }
    /** Keep the usual negative age during the wait; pre-roll begins on the first visible frame. */
    ageAt(now2) {
      const elapsed = (now2 - this.visibleAt) * this.rate;
      return elapsed < 0 ? elapsed : this.offset + elapsed;
    }
    /** Set the clocks for system time `now`. */
    tick(now2, view) {
      this.view = view;
      this.rawAge = this.ageAt(now2);
      if (this.rawAge >= this.hold) this.halt(this.hold, false, true);
      else if (this.heldStop) {
        this.stopAge = Infinity;
        this.heldStop = false;
      }
      const fps = this.look.theme.fps;
      this.age = fps > 0 ? (Math.floor(this.rawAge * fps + 1e-6) + 0.5) / fps : this.rawAge;
      const attack = this.cyclic ? this.attack : 0;
      this.rise = attack > 0 ? ease.smooth(clamp01(this.age / attack)) : 1;
      const release2 = Math.max(1e-3, this.release);
      this.end = this.stopAge === Infinity ? 0 : clamp01((this.age - this.stopAge) / release2);
      this.env = 1 - ease.smooth(this.end);
      if (this.picture) {
        const d = this.def.duration;
        const elapsed = Math.max(0, this.rawAge);
        this.cycle = this.cyclic ? Math.floor(elapsed / d) : 0;
        const rawSample = Math.max(0, d - (elapsed - this.cycle * d));
        const sample = this.cyclic && rawSample >= d ? d * (1 - 1e-9) : rawSample;
        this.picture.rawAge = sample;
        const forward = this.age;
        this.age = fps > 0 ? (Math.max(1, Math.ceil(rawSample * fps - 1e-6)) - 0.5) / fps : sample;
        this.picture.stopAge = forward >= this.stopAge ? this.age - (forward - this.stopAge) : Infinity;
      }
      const o = [0, 0, 0];
      this.originAt(this.picture?.rawAge ?? this.rawAge, o);
      this.ox = o[0];
      this.oy = o[1];
      this.oz = o[2];
      this.refreshAim();
    }
    /** A staggered row can outlive this copy. A seek back into its lifetime can draw it again. */
    beforeEnd(t) {
      return this.ageAt(t) < (this.cyclic ? this.stopAge + this.release : this.def.duration);
    }
    get ended() {
      if (!this.alive) return true;
      if (this.cyclic) return this.rawAge >= this.stopAge + this.release;
      return this.rawAge >= this.def.duration;
    }
    /** Start the release at `age`. `fresh`: the game called stop(), and events timed to the stop are still to come. */
    halt(age, fresh, fromHold = false) {
      if (!this.cyclic || this.stopAge !== Infinity || !this.alive) return;
      this.stopAge = Math.max(0, age);
      this.stopFresh = fresh;
      this.heldStop = fromHold;
      this.endLoops();
      if (this.flashClocks.length > 0) this.sys.limiter.catchUp(this);
    }
    /** Send soundStop when a looping sound has been sent since the last one. */
    endLoops() {
      if (!this.loopsOn) return;
      this.loopsOn = false;
      this.sys.options.on?.soundStop?.(this.id);
    }
    /** A looping sound of this effect was sent to the host. */
    loopStarted() {
      this.loopsOn = true;
    }
    /** Whether the flash limiter lets period `k` of flash layer `layer` (starting at `age`) draw. See FlashLimiter. */
    flashOn(layer, k, age) {
      if (this.picture) {
        const f = this.flashClocks.find((c) => c.layer === layer);
        if (f?.stop) age = this.stopAge + f.at + k * f.dur;
        else if (f) {
          if (age >= this.def.duration) return false;
          age = this.cycle * this.def.duration + Math.max(0, this.def.duration - age - f.dur);
          k = this.reverseKey(f, this.cycle, k);
        }
      }
      return this.sys.limiter.on(this, layer, k, Math.max(this.visibleAt, this.start + age / this.rate));
    }
    // Negative keys distinguish reversed appearances from forward ones after a live restyle.
    reverseKey(f, cycle, k) {
      return -1 - k - cycle * (f.loop ? 1 + Math.ceil((this.def.duration - f.at) / f.dur) : 1);
    }
    reverseFlashes(f, from, to, end, out) {
      const d = this.def.duration;
      if (!(d > 0 && f.dur > 0 && f.at < d)) return;
      const lo = (Math.max(from, this.visibleAt) - this.start) * this.rate;
      const hi = Math.min(end, (to - this.start) * this.rate);
      const last = this.cyclic ? Math.floor(hi / d) : 0;
      let remaining = FLASH_BACKLOG;
      for (let i = Math.max(0, Math.floor(lo / d), last - FLASH_BACKLOG + 1); i <= last && i <= Number.MAX_SAFE_INTEGER; i++) {
        const base = i * d;
        const first = f.loop ? Math.max(0, Math.floor((d - f.at - (hi - base)) / f.dur) - 1) : 0;
        for (let k = first; k <= Number.MAX_SAFE_INTEGER; k++) {
          if (remaining-- <= 0) return;
          const start = f.at + k * f.dur;
          if (start >= d) break;
          const age = base + Math.max(0, d - start - f.dur);
          const ageEnd = Math.min(end, base + Math.min(d, d - start));
          const at2 = this.start + age / this.rate;
          if (this.start + ageEnd / this.rate <= this.visibleAt) break;
          const clamped = Math.max(at2, this.visibleAt);
          if (clamped <= from) break;
          if (start + f.dur >= 0 && age < end && clamped <= to) out.push({ at: clamped, inst: this, layer: f.layer, k: this.reverseKey(f, i, k) });
          if (!f.loop) break;
        }
      }
    }
    flashDecided(layer, k) {
      return this.flashSeen.get(`${layer}:${k}`)?.on;
    }
    flashDecide(layer, k, at2, on) {
      this.flashSeen.set(`${layer}:${k}`, { at: at2, on });
    }
    /** The clock went back to t: forget the decisions for flashes that start after it. */
    flashForget(t) {
      for (const [key, v] of this.flashSeen) if (v.at > t) this.flashSeen.delete(key);
    }
    /**
     * Each start of its flash layers in (from, to] on the system clock, before the effect ends. The age is worked out
     * exactly as the post layer works it out, so the two meet on the same number.
     */
    flashStarts(from, to, out) {
      if (!this.alive || to < this.visibleAt) return;
      const end = this.cyclic ? this.stopAge + this.release : this.def.duration;
      for (const f of this.flashClocks) {
        if (this.picture && !f.stop) {
          this.reverseFlashes(f, from, to, end, out);
          continue;
        }
        const base = (f.stop ? this.stopAge : 0) + f.at;
        if (!(base < Infinity)) continue;
        const last = Math.floor((Math.min(end, (to - this.start) * this.rate) - base) / f.dur);
        const first = f.loop ? Math.max(0, Math.floor(((Math.max(from, this.visibleAt) - this.start) * this.rate - base) / f.dur) - 1, last - FLASH_BACKLOG + 1) : 0;
        for (let k = first; k <= Number.MAX_SAFE_INTEGER && k - first <= FLASH_BACKLOG; k++) {
          const age = base + k * f.dur;
          const at2 = this.start + age / this.rate;
          if (!(age < end) || at2 > to) break;
          if (this.start + Math.min(end, age + f.dur) / this.rate <= this.visibleAt) {
            if (!f.loop) break;
            continue;
          }
          const clamped = Math.max(at2, this.visibleAt);
          if (clamped > from && clamped <= to) out.push({ at: clamped, inst: this, layer: f.layer, k });
          if (!f.loop) break;
        }
      }
    }
    stop() {
      this.halt(Math.max(this.offset, this.ageAt(this.sys.time)), true);
    }
    kill() {
      if (this.alive) this.endLoops();
      this.alive = false;
    }
    /** Ended by the budget to make room for another play. Unlike kill(), onEnd is still called in the next update. */
    evicted = false;
    evict() {
      if (this.alive) this.evicted = true;
      this.kill();
    }
    moveTo(x, y, z = 0) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      z = finite(z, 0);
      const t = this.ageAt(this.sys.time);
      while (this.pt.length > 1 && (this.pt[this.pt.length - 1] ?? 0) > t) {
        this.pt.pop();
        this.px.pop();
        this.py.pop();
        this.pz.pop();
      }
      const last = this.pt.length - 1;
      if ((this.pt[last] ?? 0) >= t) {
        this.px[last] = x;
        this.py[last] = y;
        this.pz[last] = z;
        return;
      }
      this.pt.push(t);
      this.px.push(x);
      this.py.push(y);
      this.pz.push(z);
      if (this.pt.length > PATH_CAP) {
        this.pt.shift();
        this.px.shift();
        this.py.shift();
        this.pz.shift();
      }
    }
    aim(x, y, z = 0) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      this.aimHost = [x, y, finite(z, 0)];
    }
    set(name, value) {
      if (Number.isFinite(value)) this.inputs.set(name, value);
    }
  };
  var System = class {
    time = 0;
    projection;
    frameData = new Frame();
    budget;
    effects = /* @__PURE__ */ new Map();
    /** Effects by their former ids (EffectDef.aliases) that no given effect has as its own id. */
    aliases = /* @__PURE__ */ new Map();
    /** For each game event, the first given effect that lists it: what cue() plays when no binding applies. */
    answers = /* @__PURE__ */ new Map();
    insts = [];
    /** Earlier copies remain seekable only while their row lives. They spend no active slot between seeks. */
    finishedCopies = [];
    warned = /* @__PURE__ */ new Set();
    view;
    unit;
    density;
    reduced;
    look;
    plainLook;
    categoryElements;
    categoryLooks = /* @__PURE__ */ new Map();
    /** The options given to createVfx, or after setOptions() a copy with its changes (the caller's object is kept as it was). */
    options;
    counter = 0;
    /** Set by a host that knows the screen (Vfx.measureScreen), for profile.maxCover. */
    screen = null;
    /** The chains, groups and combos this player started: clear() ends those still waiting for a step. */
    groups = new Groups();
    limiter;
    standard = null;
    order = [];
    constructor(options, givenProfile) {
      this.options = options;
      if (options.budget) {
        this.budget = new Budget(options.budget);
        this.frameData.markLimit = this.budget.particles;
      }
      if (options.lights && options.sheetLights) this.frameData.sheetLights = options.sheetLights;
      if (givenProfile !== void 0) warnProfile(givenProfile, options.profile, (message) => this.warn(message));
      if (options.profile?.ambient) this.frameData.ambient = options.profile.ambient;
      for (const def of options.effects) {
        this.effects.set(def.id, def);
        for (const event of def.events) if (!this.answers.has(event)) this.answers.set(event, def);
      }
      for (const [name, def] of effectsById(options.effects)) if (name !== def.id) this.aliases.set(name, def);
      const pos = (v, fb) => typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fb;
      this.view = view2d(options.yDown === true, pos(options.groundSquash, 1));
      this.unit = pos(options.unit, 1);
      this.density = clamp01(finite(options.density, 1));
      this.reduced = options.reducedMotion === true;
      const element = options.element == null || isElement(options.element) ? options.element ?? null : null;
      if (element !== (options.element ?? null)) this.warn(notElement(options.element, "createVfx", "with no element"));
      if (Array.isArray(options.elements) && options.elements.length > 0) {
        const map = /* @__PURE__ */ new Map();
        for (const el of options.elements) {
          if (isElement(el) && typeof el.id === "string" && el.id !== "") map.set(el.id, el);
          else this.warn(notElement(el, "createVfx.elements", "without it"));
        }
        this.categoryElements = map.size > 0 ? map : null;
      } else {
        this.categoryElements = null;
      }
      const backdrop = backdropOf(options);
      this.look = resolveLook(options.theme, element, backdrop);
      this.plainLook = resolveLook(options.theme, null, backdrop);
      this.limiter = new FlashLimiter(options.flashSafe !== false);
    }
    /**
     * Install effects after the player was made: from then on they play by id, answer the game events no installed
     * effect answered before them and can be named in a combo, as if they had been given to createVfx. An id already
     * installed keeps its first definition (the same definition again is ignored; a different one warns once).
     * Returns the definitions that were new, which a host warms. `options.effects` then lists them too.
     */
    add(defs) {
      const list = Array.isArray(defs) ? defs : [defs];
      const added = [];
      for (const def of list) {
        if (!def || typeof def.id !== "string" || !Array.isArray(def.events)) {
          this.warn(`OpenVFX: add() was given something that is not an effect definition: ${String(def?.id ?? def)}.`);
          continue;
        }
        const had = this.effects.get(def.id);
        if (had) {
          if (had !== def) this.warn(`OpenVFX: the effect "${def.id}" is already installed; add() keeps the first definition.`);
          continue;
        }
        this.effects.set(def.id, def);
        this.aliases.delete(def.id);
        for (const event of def.events) if (!this.answers.has(event)) this.answers.set(event, def);
        for (const former of def.aliases ?? []) if (!this.effects.has(former) && !this.aliases.has(former)) this.aliases.set(former, def);
        added.push(def);
      }
      if (added.length > 0) this.options = { ...this.options, effects: [...this.options.effects, ...added] };
      return added;
    }
    /** The look an effect is drawn with under a style: the game's art style and backdrop unless the style asks for its own. */
    lookFor(def, st, own, measured) {
      const element = own === void 0 ? this.look.element : own;
      const theme = styledTheme(this.options.theme, st);
      const backdrop = backdropOf(this.options, st.backdrop, measured);
      const games = theme === this.options.theme && backdrop === this.look.backdrop;
      let base;
      if (own !== null && this.categoryElements !== null && (own === void 0 ? this.look.element === null : !def.elemental && own.id === def.category)) {
        const natural = own ?? this.categoryElements.get(def.category) ?? null;
        const heal = !natural && def.category === "heal";
        if (natural || heal) {
          const key = games && own === void 0 ? `${def.category}|${def.elemental ? 1 : 0}` : "";
          const cached = key ? this.categoryLooks.get(key) : void 0;
          if (cached) {
            base = cached;
          } else {
            if (natural && def.elemental) base = resolveLook(theme, natural, backdrop);
            else base = applyPalette(games ? this.plainLook : resolveLook(theme, null, backdrop), natural ?? healPalette(theme));
            if (key) this.categoryLooks.set(key, base);
          }
        } else {
          const physical = own === void 0 ? naturalPaletteFor(def, theme) : null;
          if (physical) {
            const key = games ? `n:${def.id}` : "";
            const cached = key ? this.categoryLooks.get(key) : void 0;
            if (cached) base = cached;
            else {
              base = applyPalette(games ? this.plainLook : resolveLook(theme, null, backdrop), physical);
              if (key) this.categoryLooks.set(key, base);
            }
          } else {
            base = games ? this.plainLook : resolveLook(theme, null, backdrop);
          }
        }
      } else if (own === void 0 && this.look.element === null) {
        const physical = naturalPaletteFor(def, theme);
        if (physical) {
          const key = games ? `n:${def.id}` : "";
          const cached = key ? this.categoryLooks.get(key) : void 0;
          if (cached) base = cached;
          else {
            base = applyPalette(games ? this.plainLook : resolveLook(theme, null, backdrop), physical);
            if (key) this.categoryLooks.set(key, base);
          }
        } else {
          base = games ? this.plainLook : resolveLook(theme, null, backdrop);
        }
      } else {
        const used = def.elemental && element ? element : null;
        base = games && !used ? this.plainLook : games && used === this.look.element ? this.look : resolveLook(theme, used, backdrop);
      }
      return styledLook(base, st, floorIn(st, this.unit * st.scale), st.colors.length > 0 ? paintSlots(def, base) : void 0, backdrop === "light" && def.timing !== "transition");
    }
    /**
     * Reduced motion and density for the effects played from now on; effects already playing keep what they were built
     * with. A value left out, or not a boolean or a finite number, keeps the current setting.
     */
    setOptions(o) {
      const reduced = typeof o.reducedMotion === "boolean" ? o.reducedMotion : this.reduced;
      const density = typeof o.density === "number" && Number.isFinite(o.density) ? clamp01(o.density) : this.density;
      if (reduced === this.reduced && density === this.density) return;
      this.reduced = reduced;
      this.density = density;
      this.options = { ...this.options, reducedMotion: reduced, density };
    }
    warn(message) {
      if (this.warned.has(message)) return;
      this.warned.add(message);
      if (this.options.on?.warn) this.options.on.warn(message);
      else console.warn(message);
    }
    warnOnce(key, message) {
      if (this.warned.has(key)) return;
      this.warned.add(key);
      if (this.options.on?.warn) this.options.on.warn(message);
      else console.warn(message);
    }
    /** The effect a name plays: the effect with that id, else the one that had it as its id before (EffectDef.aliases). */
    named(name) {
      return this.effects.get(name) ?? this.aliases.get(name);
    }
    /** The game's style for an effect (VfxOptions.styles), by its id or, when none is given for that, a former id. */
    styleOf(def, former) {
      const styles = this.options.styles;
      if (!styles) return void 0;
      if (former && Object.hasOwn(styles, former)) return styles[former];
      if (Object.hasOwn(styles, def.id)) return styles[def.id];
      const old = (def.aliases ?? []).find((a) => !def.aliasVariants?.[a] && Object.hasOwn(styles, a) && this.aliases.get(a) === def);
      return old === void 0 ? void 0 : styles[old];
    }
    /** A combo of that name (VfxOptions.combos), unless an effect has the name. */
    comboOf(name) {
      const combos = this.options.combos;
      return combos && !this.effects.has(name) && Object.hasOwn(combos, name) ? combos[name] : void 0;
    }
    play(effect, o = {}, extra) {
      if (extra?.surface !== void 0 || extra?.surfaceNormal !== void 0) {
        o = { ...o, surface: o.surface ?? extra.surface, surfaceNormal: o.surfaceNormal ?? extra.surfaceNormal };
      }
      const combo = typeof effect === "string" ? this.comboOf(effect) : void 0;
      if (combo) {
        const styles = this.options.styles;
        const name = effect;
        return this.groups.play(this, name, combo, styles && Object.hasOwn(styles, name) ? styles[name] : void 0, o, extra, (m) => this.warn(m)) ?? NO_HANDLE;
      }
      const def = typeof effect === "string" ? this.named(effect) : effect;
      if (!def) {
        this.warn(`OpenVFX: effect "${String(effect)}" is not in the effects given to createVfx. Add it with the fetch tool: vfx.mjs add ${String(effect)}`);
        return NO_HANDLE;
      }
      const former = typeof effect === "string" && effect !== def.id && def.aliasVariants?.[effect] ? effect : void 0;
      const own = this.styleOf(def, former);
      const star = this.options.styles?.["*"];
      if (o.repeat !== void 0 || extra?.repeat !== void 0 || own?.repeat !== void 0 || star?.repeat !== void 0 || o.shared || former || o.variant || own?.variant || extra?.variant || star?.variant) {
        const styles = [star, own, extra, ...sharedChain(o.shared), o];
        if (former) styles.unshift({ variant: def.aliasVariants?.[former] });
        const repeat = repeatOf(withVariants(def, styles));
        if (repeat && repeat.count > 1) {
          const seed = finite(o.seed, hash(this.options.seed ?? 1, this.counter + 1));
          return this.groups.repeat(o, repeat, seed, (copy, lag) => this.placed(def, copy, extra, former, lag));
        }
      }
      return this.placed(def, o, extra, former, void 0);
    }
    placed(def, o, extra, former, placement) {
      if (o.surface !== void 0) {
        const reaction = reactionFor(def, o.surface, (m) => this.warn(m));
        if (reaction && claimSurface(o)) {
          const companion2 = this.named(reaction.effect);
          if (def.id === reaction.effect || companion2?.id === def.id) return this.single(def, o, extra, placement, void 0, former);
          if (companion2) {
            const startCompanion = (options, contactId) => this.single(
              companion2,
              options,
              void 0,
              placement,
              { defaults: reaction.style, id: contactId + 0.5 },
              companion2.aliasVariants?.[reaction.effect] ? reaction.effect : void 0
            );
            return playOnSurface(
              o,
              this.styleOf(def, former),
              extra,
              this.options.yDown === true,
              (options) => this.single(def, options, extra, placement, void 0, former),
              startCompanion
            );
          }
          this.warn(`OpenVFX: surface "${o.surface}" needs "${reaction.effect}". Played without it.`);
        }
      }
      return this.single(def, o, extra, placement, void 0, former);
    }
    // Every start, a surface's companion included, is admitted by the player's budget when it has one.
    single(def, o, extra, placement, companion2, former) {
      if (!this.budget || this.budget.effects === Infinity) return this.start(def, o, extra, placement, companion2, former);
      return this.budget.admit(this.insts, companion2 ? void 0 : def, () => this.start(def, o, extra, placement, companion2, former)) ?? NO_HANDLE;
    }
    start(def, o, extra, placement, companion2, former) {
      if (!companion2) this.counter += 1;
      try {
        const styles = this.options.styles;
        const star = styles?.["*"];
        const own = this.styleOf(def, former);
        const shared = sharedChain(o.shared);
        const warn = (message) => this.warn(message);
        const warnOnce = (key, message) => this.warnOnce(key, message);
        const normOwn = own ? recoverMisplacedParams(def, own, warnOnce) : own;
        const normExtra = extra ? recoverMisplacedParams(def, extra, warnOnce, true) : extra;
        const normShared = shared.map((s) => recoverMisplacedParams(def, s, warnOnce));
        const normO = recoverMisplacedParams(def, o, warnOnce);
        const pieces = [star, normOwn, normExtra, ...normShared, normO];
        if (companion2) pieces.unshift(companion2.defaults);
        if (former) pieces.unshift({ variant: def.aliasVariants?.[former] });
        const st = resolveStyle(def, pieces, warn, this.options);
        checkParams(def, [normOwn, normExtra, normO], warn, normExtra);
        const id = companion2?.id ?? this.counter;
        const seed = typeof normO.seed === "number" && Number.isFinite(normO.seed) ? normO.seed : hash(this.options.seed ?? 1, id);
        const held = (h) => typeof h === "number" && !Number.isNaN(h) ? Math.max(0, h) : void 0;
        const target = normO.target && Number.isFinite(normO.target[0]) && Number.isFinite(normO.target[1]) ? normO.target : void 0;
        const anchorObj = normO.anchor && typeof normO.anchor === "object" ? normO.anchor : null;
        const rawDir = normO.direction;
        const dir = Array.isArray(rawDir) && rawDir.length >= 2 && Number.isFinite(rawDir[0]) && Number.isFinite(rawDir[1]) ? (() => {
          const z = finite(rawDir[2], 0);
          return rawDir[0] || rawDir[1] || z ? [rawDir[0], rawDir[1], z] : void 0;
        })() : void 0;
        const options = {
          ...normO,
          x: finite(normO.x, anchorObj ? finite(anchorObj.x, 0) : 0),
          y: finite(normO.y, anchorObj ? finite(anchorObj.y, 0) : 0),
          z: finite(normO.z, anchorObj ? finite(anchorObj.z, 0) : 0),
          rotation: finite(normO.rotation, 0),
          direction: dir,
          target: target ? [target[0], target[1], finite(target[2], 0)] : void 0,
          offset: Math.min(MAX_PREROLL, finite(normO.offset, 0)),
          hold: held(normO.hold) ?? held(normExtra?.hold)
        };
        pieces[pieces.length - 1] = options;
        const inst = new Inst(this, id, def, options, seed, pieces, st);
        if (placement) {
          inst.visibleAt += placement.lag;
          inst.row = placement.row;
        }
        this.insts.push(inst);
        if (inst.flashClocks.length > 0) this.limiter.catchUp(inst);
        return inst;
      } catch (error) {
        this.warn(`OpenVFX: effect "${def.id}" failed to build: ${error instanceof Error ? error.message : String(error)}`);
        return NO_HANDLE;
      }
    }
    cue(event, o = {}) {
      const binding = this.options.theme.events?.[event] ?? this.options.events?.[event];
      if (binding && (this.named(binding.effect) || this.comboOf(binding.effect))) return this.play(binding.effect, o, binding);
      const answer = this.answers.get(event);
      const runs = answer?.timing === "loop" || answer?.timing === "sustained";
      if (answer) return this.play(answer, o, runs ? { hold: answer.duration } : void 0);
      this.warn(`OpenVFX: no installed effect answers the event "${event}".`);
      return NO_HANDLE;
    }
    fire(inst, from, to) {
      const on = this.options.on;
      const fresh = inst.stopFresh;
      inst.stopFresh = false;
      const stopAge = inst.stopAge;
      for (const t of inst.timed) {
        if (!inst.alive) break;
        const stopTimed = t.when === "stop";
        const when = stopTimed ? stopAge + t.at : t.at;
        if (!((when > from || fresh && stopTimed && when === from) && when <= to)) continue;
        const st = inst.st;
        if (t.kind === "feel" && t.feel && on?.feel) {
          if (st.shake <= 0 && st.zoom <= 0 && st.hitstop <= 0) continue;
          const k = Math.min(1.5, inst.intensity);
          try {
            on.feel({ shake: (t.feel.shake ?? 0) * k * st.shake, hitstop: (t.feel.hitstop ?? 0) * st.hitstop, zoom: (t.feel.zoom ?? 0) * k * st.zoom, x: inst.ox, y: inst.oy, z: inst.oz });
          } catch (error) {
            this.warn(`OpenVFX: the feel callback of "${inst.def.id}" threw: ${error instanceof Error ? error.message : String(error)}`);
          }
        } else if (t.kind === "sound" && t.sound && t.name) {
          if (st.volume <= 0) continue;
          const swap = st.sounds?.[t.name];
          if (swap === false || typeof swap !== "function" && !on?.sound) continue;
          const theme = inst.look.theme;
          const event = {
            name: typeof swap === "string" ? swap : t.name,
            pitch: Math.min(4, Math.max(0.25, (t.sound.pitch ?? 1) * theme.sound.pitch * (inst.look.element?.sound?.pitch ?? 1) * st.pitch)),
            volume: Math.min(1, (t.sound.volume ?? 1) * (0.6 + 0.4 * inst.intensity) * st.volume),
            bright: theme.sound.bright,
            loop: t.sound.loop === true,
            scale: st.scale,
            intensity: inst.intensity,
            id: inst.id,
            x: inst.ox,
            y: inst.oy,
            z: inst.oz
          };
          if (inst.soundSeed !== void 0) event.seed = inst.soundSeed;
          if (typeof swap === "function") {
            try {
              swap(event);
            } catch (error) {
              this.warn(`OpenVFX: the sound callback for "${t.name}" of "${inst.def.id}" threw: ${error instanceof Error ? error.message : String(error)}`);
            }
          } else {
            if (typeof swap === "object") {
              event.asset = swap;
              event.volume = Math.min(1, event.volume * Math.max(0, finite(swap.volume, 1)));
            }
            try {
              on?.sound?.(event);
            } catch (error) {
              this.warn(`OpenVFX: the sound callback for "${t.name}" of "${inst.def.id}" threw: ${error instanceof Error ? error.message : String(error)}`);
            }
          }
          if (t.sound.loop === true) inst.loopStarted();
        } else if (t.kind === "signal" && t.name) {
          if (inst.onSignal) {
            try {
              inst.onSignal(t.name);
            } catch (error) {
              this.warn(`OpenVFX: the onSignal callback of "${inst.def.id}" threw: ${error instanceof Error ? error.message : String(error)}`);
            }
          }
          if (on?.signal && inst.alive) {
            try {
              on.signal({ name: t.name, effect: inst.def.id, id: inst.id });
            } catch (error) {
              this.warn(`OpenVFX: the signal callback of "${inst.def.id}" threw: ${error instanceof Error ? error.message : String(error)}`);
            }
          }
        }
      }
    }
    update(dt) {
      if (!(dt > 0) || !Number.isFinite(this.time + dt)) return;
      this.budget?.step(dt);
      this.time += dt;
      for (const inst of this.insts.slice()) inst.track();
      const snap = this.insts.slice();
      const ticked = new Array(snap.length);
      for (let i = snap.length - 1; i >= 0; i -= 1) {
        const inst = snap[i];
        ticked[i] = inst ? this.tick(inst, this.time) : false;
      }
      this.limiter.clock(this.time, this.insts);
      const standard = this.options.onStandard ? this.standard ?? new StandardBatch(createVfx) : null;
      if (standard) this.standard = null;
      let ended = null;
      for (let i = snap.length - 1; i >= 0; i -= 1) {
        const inst = snap[i];
        if (!inst) continue;
        if (ticked[i] === true) {
          if (standard && inst.alive) standard.collect(inst, Math.max(this.time - dt, inst.visibleAt), inst.stopFresh);
          if (inst.alive) this.fire(inst, inst.prevAge, inst.rawAge);
          if (inst.alive && inst.stopFresh && inst.ended) {
            if (standard) standard.collect(inst, Math.max(this.time - dt, inst.visibleAt), true);
            this.fire(inst, inst.rawAge, inst.rawAge);
          }
          inst.prevAge = inst.rawAge;
        }
        if (inst.ended) {
          const done = !inst.completed && (inst.alive || inst.evicted) ? inst.onEnd : null;
          if (inst.alive && inst.row) {
            inst.completed = true;
            this.finishedCopies.push(inst);
          }
          if (inst.alive) {
            if (!SLIM_2D) this.projection?.retire?.(inst, this.time);
            inst.kill();
          }
          const at2 = this.insts.indexOf(inst);
          if (at2 >= 0) this.insts.splice(at2, 1);
          if (done) {
            inst.completed = true;
            (ended ??= []).push({ id: inst.def.id, done });
          }
        }
      }
      for (let i = this.finishedCopies.length - 1; i >= 0; i--) {
        if (!this.finishedCopies[i]?.row?.alive) this.finishedCopies.splice(i, 1);
      }
      if (standard && this.options.onStandard) {
        standard.send(this.options.onStandard, this);
        this.standard = standard;
      }
      if (ended) {
        for (const e of ended) {
          try {
            e.done();
          } catch (error) {
            this.warn(`OpenVFX: the onEnd callback of "${e.id}" threw: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      }
    }
    setTime(t) {
      if (!Number.isFinite(t)) return;
      if (t < this.time && this.finishedCopies.length) {
        for (let i = this.finishedCopies.length - 1; i >= 0; i--) {
          const copy = this.finishedCopies[i];
          copy.flashForget(t);
          if (!copy.row?.alive || !copy.beforeEnd(t)) continue;
          if (this.budget && this.budget.active(this.insts) >= this.budget.effects) continue;
          this.finishedCopies.splice(i, 1);
          copy.alive = true;
          const next = this.insts.findIndex((p) => p.id > copy.id);
          if (next < 0) this.insts.push(copy);
          else this.insts.splice(next, 0, copy);
        }
      }
      this.time = t;
      for (const inst of this.insts) if (this.tick(inst, t)) inst.prevAge = inst.rawAge === 0 ? -1 : inst.rawAge;
      this.limiter.clock(t, this.insts);
    }
    /** Set one effect's clocks. An effect whose own code throws (its motion) is ended with a warning instead. */
    tick(inst, now2) {
      try {
        inst.tick(now2, this.view);
        return true;
      } catch (error) {
        this.broke(inst, error);
        return false;
      }
    }
    /** End an effect whose own code threw, and say so once through the warn callback. */
    broke(inst, error) {
      this.warn(`OpenVFX: effect "${inst.def.id}" failed while playing and was ended: ${error instanceof Error ? error.message : String(error)}`);
      inst.kill();
    }
    frame(view, seamless = false, options) {
      const probe = options?.probe;
      if (view) this.view = view;
      const f = this.frameData;
      f.begin();
      if (this.options.lights && this.options.sheetLights) f.sheetLights = this.options.sheetLights;
      else if (f.sheetLights) delete f.sheetLights;
      const lamps = Math.min(this.budget?.sheetLights ?? 14, options?.sheetLightLimit ?? (this.options.budget?.sheetLights === void 0 ? 4 : 14));
      if (lamps !== 4) f.sheetLightLimit = lamps;
      else if (f.sheetLightLimit !== void 0) delete f.sheetLightLimit;
      if (!SLIM_2D && options?.volumes) {
        const cap2 = volumeLimit(this.options.profile, this.budget?.volumes);
        f.volumeSlots = Math.min(options.volumeCeiling ?? Infinity, Math.floor(cap2 * (this.budget?.level ?? 1)));
        if (options.volumeQuality) f.volumeQuality = options.volumeQuality;
      }
      if (!SLIM_2D && options?.contact) f.contact = options.contact;
      if (options?.deferSpatial) f.deferSpatial = true;
      if (!SLIM_2D && options?.reach) f.reach = options.reach;
      if (options?.lazyPaths) f.lazyPaths = true;
      if (options?.skipPaths) f.skipPaths = true;
      if (options?.flatParticles) f.flatParticles = true;
      if (!SLIM_2D && options?.flatSolids) f.flatSolids = true;
      if (!SLIM_2D && options?.spatialRibbons !== void 0) f.spatialRibbons = options.spatialRibbons;
      const maxVolumes = !SLIM_2D ? f.volumeSlots ?? 0 : 0;
      const gn = this.view.groundN;
      f.ground[0] = gn[0];
      f.ground[1] = gn[1];
      f.ground[2] = gn[2];
      const theme = this.options.theme;
      f.style[0] = theme.pixel;
      f.style[1] = theme.edge;
      f.style[2] = theme.outline;
      f.style[3] = 0;
      const ink = this.plainLook.rgb.ink;
      f.ink[0] = ink[0];
      f.ink[1] = ink[1];
      f.ink[2] = ink[2];
      const order = this.order;
      order.length = 0;
      let flat = true;
      for (const inst of this.insts) {
        if (!inst.alive || !this.tick(inst, this.time)) continue;
        if (inst.rawAge < 0) continue;
        if (inst.ended) {
          if (!SLIM_2D) options?.projection?.draw(inst);
          continue;
        }
        if (inst.picture && !inst.cyclic && inst.rawAge === 0) continue;
        if (probe) inst.measure(probe);
        inst.seamless = seamless;
        const n = this.view.normal;
        inst.depth = n[0] * inst.ox + n[1] * inst.oy + n[2] * inst.oz;
        if (order.length > 0 && (inst.depth !== (order[0]?.depth ?? 0) || inst.order !== (order[0]?.order ?? 0))) flat = false;
        order.push(inst);
      }
      if (this.budget) {
        const draws = order.some((inst) => inst.picture) ? order.map((inst) => inst.picture ?? inst) : order;
        this.budget.prepare(draws, options?.fieldScale);
      }
      this.limiter.clock(this.time, this.insts);
      if (!flat) order.sort((a, b) => a.order - b.order || a.depth - b.depth || a.id - b.id);
      for (const inst of order) {
        f.art = inst.art;
        f.clip = inst.clip;
        const marks = f.markCount;
        const verts = f.vertCount;
        const items = f.items.length;
        const volumeSlots = !SLIM_2D ? f.volumeSlots : void 0;
        const lights = f.lights.length;
        const last = f.items[items - 1];
        const lastCount = last && (last.kind === "marks" || last.kind === "ribbon") ? last.count : 0;
        try {
          if (!SLIM_2D && volumeSlots !== void 0 && options?.volumeCap !== void 0) {
            const cap2 = inst.volumeCap = Math.max(inst.volumeCap ?? 0, options.volumeCap);
            f.volumeSlots = Math.max(0, Math.min(maxVolumes, cap2) - (maxVolumes - volumeSlots));
          }
          const offered = !SLIM_2D ? f.volumeSlots ?? 0 : 0;
          if (!SLIM_2D && offered) f.volumeStart = items;
          const run = inst.picture ?? inst;
          const projection = !SLIM_2D ? options?.projection : void 0;
          if (!projection) for (const layer of inst.layers) layer.draw(run);
          else {
            for (const [i, layer] of inst.layers.entries()) {
              const start = f.items.length, first = f.markCount, vertex = f.vertCount;
              layer.draw(run);
              const use = inst.uses[i];
              if (use && (f.items.length > start || f.markCount > first || f.vertCount > vertex)) projection.layer(inst, use, start, first);
            }
            projection.draw(inst);
          }
          if (!SLIM_2D && offered) delete f.volumeStart;
          if (!SLIM_2D && volumeSlots !== void 0) f.volumeSlots = volumeSlots - (offered - (f.volumeSlots ?? 0));
          for (let i = items; i < f.items.length; i += 1) {
            const item = f.items[i];
            if (!item) continue;
            if (item.kind === "mesh") {
              item.firstLight = lights;
              item.lightCount = f.lights.length - lights;
            }
            if (inst.art) item.art = inst.art;
            if (inst.clip) item.clip = inst.clip;
            else if (item.clip) delete item.clip;
          }
        } catch (error) {
          f.blend = null;
          f.tex = null;
          f.markCount = marks;
          f.vertCount = verts;
          f.items.length = items;
          f.lights.length = lights;
          if (!SLIM_2D && volumeSlots !== void 0) {
            f.volumeSlots = volumeSlots;
            delete f.volumeStart;
          }
          if (last && (last.kind === "marks" || last.kind === "ribbon")) last.count = lastCount;
          this.broke(inst, error);
        }
      }
      f.art = null;
      f.clip = null;
      if (this.options.sceneImage) {
        let front3 = 0;
        for (let i = 0; i < f.items.length; i += 1) {
          const item = f.items[i];
          if (!item || item.kind !== "shape" || item.def.warp !== true) continue;
          if (i !== front3) {
            f.items.splice(i, 1);
            f.items.splice(front3, 0, item);
          }
          front3 += 1;
        }
      }
      if (!SLIM_2D) {
        if (f.reach) delete f.reach;
        if (f.flatSolids) delete f.flatSolids;
        if (f.spatialRibbons !== void 0) delete f.spatialRibbons;
      }
      return this.budget?.finish(f) ?? f;
    }
    clear() {
      if (!SLIM_2D) this.projection?.clear();
      this.groups.end();
      for (const inst of this.insts) inst.kill();
      this.insts.length = 0;
      this.finishedCopies.length = 0;
      this.limiter.clear();
    }
  };
  function createVfx(options) {
    return projectedPlayer(options);
  }
  function projectedPlayer(options, projection) {
    if (options?.theme?.roles == null) throw new TypeError("OpenVFX createVfx needs a theme object. With script tags use theme: OpenVFX.neon.");
    if (options.effects == null) throw new TypeError("OpenVFX createVfx needs an effects list. With script tags use effects: OpenVFX.EFFECTS.");
    const game = profileOptions(options);
    const sys = new System(game, options.profile);
    if (!SLIM_2D) sys.projection = projection;
    const plays = { play: (effect, o) => sys.play(effect, o), cue: (event, o) => sys.cue(event, o) };
    return {
      play: (effect, o) => sys.play(effect, o),
      cue: (event, o) => sys.cue(event, o),
      update: (dt) => sys.update(dt),
      setTime: (t) => sys.setTime(t),
      frame: (view, seamless, opts) => sys.frame(view, seamless, opts),
      get needsBackdrop() {
        return sys.insts.some((inst) => inst.needsBackdrop(sys.time));
      },
      clear: () => sys.clear(),
      sequence: (steps, shared) => sys.groups.keep(sequence(plays, steps, shared)),
      compose: (steps, shared) => sys.groups.keep(compose(plays, steps, shared)),
      setOptions: (o) => sys.setOptions(o),
      measureScreen: (read) => {
        const first = sys.screen === null;
        sys.screen = read;
        if (first && read) {
          for (const inst of sys.insts) if (inst.alive) inst.refit();
        }
      },
      has: (effect) => sys.named(effect) !== void 0 || sys.comboOf(effect) !== void 0,
      add: (defs) => sys.add(defs),
      get time() {
        return sys.time;
      },
      get active() {
        let n = 0;
        for (const inst of sys.insts) if (inst.alive) n += 1;
        return n;
      },
      get budgetLevel() {
        return sys.budget?.level ?? 1;
      },
      get look() {
        return sys.look;
      },
      get options() {
        return sys.options;
      }
    };
  }

  // core/find.ts
  var MANNER = {
    tiny: { scale: 0.35 },
    small: { scale: 0.65 },
    big: { scale: 1.5 },
    huge: { scale: 2 },
    giant: { scale: 2.5 },
    slow: { speed: 0.5 },
    fast: { speed: 1.6 },
    quick: { speed: 2 },
    lingering: { speed: 0.4 },
    faint: { intensity: 0.45, opacity: 0.5 },
    soft: { intensity: 0.7, edge: 0.8 },
    intense: { intensity: 1.6 },
    violent: { intensity: 2 },
    sparse: { density: 0.4 },
    dense: { density: 1.8 },
    wide: { stretch: [1, 1.6] },
    narrow: { stretch: [1, 0.55] },
    upward: { rotation: -Math.PI / 2 },
    downward: { rotation: Math.PI / 2 },
    leftward: { rotation: Math.PI },
    rightward: { rotation: 0 },
    clockwise: { spin: 2 },
    counterclockwise: { spin: -2 }
  };
  var LOOK_WORDS = new Set("soft moody painterly cinematic elegant subtle gentle dreamy gritty grim cute stylised stylized realistic retro dark dim bright vivid pastel dramatic calm cozy cosy muted atmospheric juicy satisfying beautiful pretty".split(" "));
  var LATER_LOOK_WORDS = new Set("glow glowing light shimmer sheen sparkle sparkles sparkly shine shiny art mood style styled look nice clean crisp minimal flat warm cool cold deep sea lowpoly anime fantasy scifi noir vintage watercolor watercolour handdrawn comic colour color colored coloured tone toned palette theme themed".split(" "));
  var CJK = "[\\u3400-\\u9fff\\uf900-\\ufaff]";
  var CJK_RUN = new RegExp(`${CJK}+`, "g");
  var HAS_CJK = new RegExp(CJK);
  var MARKS = new RegExp("[\\u0300-\\u036f]", "g");
  var LOCAL_RUNS = {
    ja: new RegExp(`[${CJK.slice(1, -1)}\\u3040-\\u30ff\\u31f0-\\u31ff]+`, "g"),
    ko: new RegExp(`[${CJK.slice(1, -1)}\\u1100-\\u11ff\\u3130-\\u318f\\uac00-\\ud7af]+`, "g")
  };
  var QUERY_LOOK_WORDS = new Set("medieval storybook fairytale painterly handpainted handdrawn illustrated cartoon cartoony toon comic kawaii cozy cosy whimsical anime manga jrpg shonen celshaded pixel pixelated pixelart retro 8bit 16bit lofi voxel scifi cyber cyberpunk synthwave vaporwave futuristic steampunk gothic grim grimdark noir gritty cinematic filmic realistic photoreal photorealistic lowpoly minimalist vintage rustic sumi sumie watercolor watercolour calligraphy woodcut monochrome".split(" "));
  var STRONG_VISIBLE_HEADS = new Set("puff poof smoke dust mist fog haze steam vapor vapour cloud plume billow ash soot cinder ember pollen spore mote speck fleck wisp spark sparkle glint glitter twinkle shimmer starburst flare flash glow aura halo pillar beam ray shaft ripple shockwave arc bolt lightning flame blaze inferno tendril ribbon streak swirl vortex whirl whirlwind tornado cyclone spiral glare sheen radiance caustic afterimage mirage debris rubble clod chunk shard fragment splinter chip pebble gravel splash splatter splat droplet drip foam froth bubble spray shower fountain geyser ooze confetti petal leaf feather flutter firefly butterfly moth snowflake flake flurry swarm drift snowfall blizzard hail firework".split(" "));
  var CONTEXT_VISIBLE_HEADS = new Set("burst ring wave shock pulse star pop shatter crumble drop trail orb sphere dome light fire ice frost snow rain water ink blood mud dirt sand stone rock wood glass crystal metal shadow energy plasma poison toxic acid arcane slime coin rune sigil glyph slash swipe crack fissure rift vine root thorn stream jet spill puddle explosion blast".split(" "));
  var VISIBLE_MODIFIERS = new Set("red orange yellow gold golden green cyan blue violet purple pink white black silver teal magenta brown grey gray crimson scarlet ruby emerald jade sapphire indigo azure lavender ivory bronze brass copper turquoise amber lime pastel rainbow prismatic iridescent chromatic warm cool cold hot bright dark dim pale deep vivid vibrant muted faint soft gentle subtle fiery icy frosty frozen molten tiny small big huge giant slow fast quick lingering intense violent sparse dense wide narrow upward downward leftward rightward clockwise counterclockwise radial expanding floating falling rising drifting swirling spinning rotating glowing shimmering flaming blazing burning smoldering cracking shattering splashing bursting popping flickering pulsing sparkling glittering cascading billowing wispy thick thin heavy light sharp jagged wet muddy dusty sandy smoky misty foggy steamy metallic wooden stony rocky glassy crystalline healing soothing ethereal spectral ghostly shadowy mystic magical magic holy sacred divine celestial cosmic solar lunar astral static kinetic electric electrical toxic acidic venomous poisonous dust smoke steam ash sand dirt mud water foam ice frost snow fire flame ember spark metal wood stone rock glass crystal ink blood slime poison acid venom shadow light energy plasma lightning leaf petal feather pollen firefly coin star bubble shock shimmer glitter confetti rune sigil glyph arcane void wind earth nature lava magma iron steel".split(" "));
  var STANDALONE_VISIBLE_TAIL = new Set("petals confetti bubbles droplets splinters shards debris feathers leaves fireflies snowflakes ripples tendrils wisps motes cinders pollen spores poof puff".split(" "));
  var OCCASION_TRIGGERS = new Set("build built building construct constructed construction place placed placement deploy deployed deployment erect erected install installed upgrade upgraded upgrading repair repaired repairing fix fixed craft crafted crafting smelt smelted smelting brew brewed brewing finish finished finishing complete completed completing online ready awaken awakened awakening hatch hatched hatching plant planted planting socket socketed enchant enchanted enchanting learn learned research researched summon summoned summoning spawn spawned spawning appear appeared appearing entrance enter entered entering lit activate activated activating activation trigger triggered triggering proc procced tick ticking death die died dying defeat defeated kill killed slay slain destroy destroyed destruction banish banished vanish vanished collapse collapsed collapsing defuse defused clear cleared capture captured drain drained consume consumed drink drank chop chopped harvest harvested catch caught collect collected pickup picked unlock unlocked unlocking pull pulled bounce bounced dock docked launch launched boil boiled boiling read pray prayed rest rested smite success succeed reach reached attack strike struck hit crit critical parry parried block blocked counter counterattack cast casting shot shoot reload reloaded overcharge overcharged raise raised jump jumped land landed landing dash dashed sprint sprinted dodge dodged step stepped blink teleport teleported attach attached slam slammed revive revived resurrect resurrected levelup respawn respawned stun stunned".split(" "));
  var PURE_SINGLE_OCCASION_TRIGGERS = new Set("counterattack upgrade upgraded built constructed construction deployed deployment placement defeated destroyed unlocked triggered parried resurrected crafted harvested levelup respawn checkpoint waypoint achievement lockpick overcharge".split(" "));
  var OCCASION_ACTORS_OBJECTS = new Set("player hero ally teammate character unit npc entity actor caster fighter warrior knight mage wizard archer rogue paladin priest alchemist ranger assassin monk druid pet mount companion enemy foe mob minion creep monster boss goblin orc troll skeleton zombie slime golem demon ghost phantom spirit vampire spider dragon drone mech robot elemental creature bandit raider guard sentinel soldier troop squad horde decoy bee fish sniper tower turret building base castle fortress fort outpost barracks farmhouse windmill shrine altar temple bridge wall gate door hatch chest crate barrel box pot urn jar mirror statue furnace forge anvil workshop sawmill reactor generator mine ore quarry tree crop seed garden hive camp campfire cauldron beacon lantern bell scroll book card deck flag banner wagon boat ship vehicle tank car trap spike lever switch button pressure plate lock lockpick key checkpoint waypoint portal warp egg puddle pit cliff ledge weapon sword blade bow gun rifle cannon bomb grenade armor armour shield barrier potion elixir gem item loot bounty quest mission stage wave round level rank skill talent ability spell curse rune ritual achievement trade research combo ultimate mana health hp stamina status alchemy grapple stealth secret ground iron rare double heavy tool rockslide landslide avalanche earthquake quake".split(" "));
  var OCCASION_PREFIX_MODS = new Set("fire frost ice snow water wind earth mud sand stone wood iron steel crystal poison toxic burn freeze bleed arcane holy shadow lightning healing dark light big small large heavy light rare epic common magic magical fireball".split(" "));
  var MODIFIER_CONJ = /* @__PURE__ */ new Set(["with", "featuring", "plus", "having"]);
  var SPATIAL_NON_OCC_PREPS = new Set("under over above below around behind near beside beneath underneath across inside outside from into onto through between against where".split(" "));
  var NON_OCCASION_PREPS = /* @__PURE__ */ new Set([...SPATIAL_NON_OCC_PREPS, ...MODIFIER_CONJ]);
  var SPATIAL_SURFACE_WORDS = new Set("ground floor screen surface water ice wall ceiling air sky roof table desk".split(" "));
  var SPATIAL_OBJECT_ENDINGS = new Set("sword blade weapon staff bow axe spear shield armor armour helmet button icon card tile slot tower wall door gate chest floor ground surface water ice character hero player enemy boss unit building tree rock stone plant crop flower pot anvil forge bridge boat ship".split(" "));
  var PURE_SUFFIX_TRIGGERS = new Set("build built upgrade upgraded death defeat defeated unlock unlocked spawn spawned".split(" "));
  var LOOK_FAMILY_KEYWORDS = {
    medieval_fantasy: new Set("medieval storybook fantasy fairytale feudal knightly rustic parchment painted handpainted illustrated pastoral woodland tavern castle kingdom watercolor watercolour".split(" ")),
    cozy_cartoon: new Set("cozy cosy cartoon cartoony toon kawaii cute whimsical cheerful wholesome kids playful candy bubbly celshaded comic farming".split(" ")),
    dark_gothic: new Set("gothic grim grimdark horror souls soulslike eldritch macabre bleak creepy haunted noir gritty occult vampire".split(" ")),
    scifi_neon: new Set("scifi cyber cyberpunk neon synthwave vaporwave futuristic hologram holographic tron mecha outrun tech digital".split(" ")),
    pixel_retro: new Set("pixel pixelated pixelart retro 8bit 16bit gameboy voxel lofi chiptune".split(" ")),
    anime_bright: new Set("anime manga jrpg shonen".split(" ")),
    ink_brush: new Set("ink sumi sumie brush brushwork calligraphy woodcut inkwash ukiyo".split(" "))
  };
  var CLASH_SCIFI_TECH = new Set("tech hologram holographic cyber cyberpunk scifi neon glitch circuit circuitry digital laser hud scanline wireframe matrix synthwave vaporwave tron keycard terminal crt lcd binary telemetry radar drone mech robot cyborg spaceship starship arcade vhs cctv modem microchip".split(" "));
  var CLASH_SCIFI_TECH_COZY = new Set("tech hologram holographic cyber cyberpunk glitch circuit digital matrix wireframe scanline crt keycard terminal binary".split(" "));
  var CLASH_GORE_HORROR = new Set("gore gory blood bloody skull skulls horror demonic demon hellish eldritch macabre corpse viscera grimdark necrotic gruesome brutal".split(" "));
  var CLASH_GORE_GRITTY = new Set("gore gory horror skull skulls gritty realism realistic photoreal photorealistic rustic corpse viscera macabre bleak grimdark".split(" "));
  var CLASH_FESTIVE_COZY = new Set("confetti rainbow candy pastel kawaii cute cheerful party balloon balloons unicorn birthday pinata bubblegum cupcake lollipop cartoon toon".split(" "));
  var CLASH_PAINTERLY_PHOTO = new Set("watercolor watercolour oil photoreal photorealistic sumi sumie calligraphy brushstroke gouache impasto fresco charcoal etching woodcut photographic".split(" "));
  var CLASH_MEDIEVAL_RUSTIC = new Set("medieval parchment woodcut rustic hay haystack storybook fairytale feudal quill thatch barn plough wagon tavern peasant cottage pastoral farmhouse windmill cauldron heraldic catapult trebuchet".split(" "));
  var CLASH_PIXEL_DIGITAL = new Set("pixel pixelated pixelart 8bit 16bit voxel lowpoly".split(" "));
  var STAGE = new RegExp([
    /-+>|=>|→|;/,
    /\b(?:(?:and\s+)?then|and\s+(?:finally|lastly)|after\s+that|followed\s+by|(?:ending|finishing)\s+(?:in|with))\b/,
    /\bon\s+(?:impact|hit)\b|\bwhen\s+it\s+(?:hits|lands)\b/,
    /\bleaving\s+behind\b|\b(?:and\s+leaves?|(?:that|which)\s+leaves)(?:\s+behind)?(?=\s+(?:an?|the)\b)/,
    /\b(?:that|which)\s+(?:(?:splits|bursts|explodes|shatters)\s+into|makes|creates|spawns|triggers|releases|kicks\s+up)\b/,
    /\bbefore(?:\s+(?:releasing|firing|launching|casting|triggering))?(?=\s+an?\s+(?!(?:second|moment|minute|hour|beat|pause|delay|while)\b))/,
    /\bto\s+reveal(?=\s+an?\s)/,
    /\band\s+(?:on|upon)\s+hitting(?:\s+[\w'-]+){1,3}?(?=[,:]|\s+an?\b)/,
    /\bon\s+(?:death|landing|contact|expiry|destruction),?\s+leaving(?=\s+(?:an?|the)\b)/
  ].map((cue) => cue.source).join("|"), "gi");
  var FUNCTION_WORDS = new Set("at to in into onto from over under up down out off through by as across around along between above below behind front near toward towards it its itself that this these those them their they he she his her him you your we our me my then where when while if before after during until once upon which who is are was were be being been has have had does do can will would should some few about just only each every all any or but also there here".split(" "));
  var ACTOR_SCENE = new Set("player hero heroes mage wizard knight enemy monster boss zombie character ally caster opponent npc unit units entity actor creature foe mob minion fighter avatar teammate".split(" "));
  var PLACE_SCENE = new Set("arena room level scene world battlefield path floor ground screen sky target".split(" "));
  var SCENE_WORDS = /* @__PURE__ */ new Set([...ACTOR_SCENE, ...PLACE_SCENE]);
  var SPATIAL_PREP = new Set("around over under above below behind near beside beneath underneath across inside outside against during at".split(" "));
  var CLAUSE_SPLIT_PREP = /* @__PURE__ */ new Set([...SPATIAL_PREP, "from", "off", "onto", "into", "through", ...MODIFIER_CONJ, "on"]);
  var NP_END_PREP = /* @__PURE__ */ new Set([...CLAUSE_SPLIT_PREP, "for", "in", "of", "by", "to", "toward", "towards", "between", "after", "before", "while", "when", "as", "until", "upon", "that", "which"]);
  var STYLE_PREP = new Set("to from into in".split(" "));
  var NON_PARTICIPLE_ING = new Set("lightning ring spring string wing king thing sing sting swing bling fling cling sling wring".split(" "));
  var AMOUNT_WORDS = new Set("lots lot plenty more less fewer few many extra tons heaps loads much bit little slight barely minimal abundant additional higher lower stronger weaker heavier lighter thicker thinner longer shorter taller wider narrower deeper farther further faster slower".split(" "));
  var DIM_WORDS = new Set("tall long short thick thin heavy high low subtle gentle massive large enormous colossal mini miniature compact rapid swift snappy brisk".split(" "));
  var GUNFIRE_BEFORE = new Set("rapid gun friendly muzzle rifle turret shotgun burst auto suppressing open return cross cease pistol".split(" "));

  // core/look.ts
  var set = (list) => new Set(list.split(" "));
  var NEGATORS = set("no not without never");
  var STYLE_WORDS = Object.fromEntries([
    ["neon", 3, "neon synthwave cyberpunk vaporwave outrun hologram holographic scifi tron"],
    ["neon", 2, "arcade vector futuristic"],
    ["pixel", 3, "pixel pixelated pixelart 8bit 16bit gameboy voxel minecraft"],
    ["pixel", 2, "retro lofi"],
    ["toon", 3, "toon cartoon cartoony comic kawaii"],
    ["toon", 2, "lowpoly"],
    ["toon", 2, "flat casual chunky bubbly celshaded"],
    ["toon", 1, "cheerful playful candy kids puzzle party sports"],
    ["anime", 3, "anime manga jrpg shonen"],
    ["ink", 3, "ink sumi sumie calligraphy brush brushwork monochrome woodcut inkwash"],
    ["storybook", 3, "storybook watercolour watercolor pastel picturebook"],
    ["storybook", 2, "cosy cozy whimsical handpainted handdrawn painted illustrated crayon"],
    ["storybook", 1, "farming farm gentle wholesome fairytale dreamy"],
    ["grim", 3, "grim grimdark gothic souls soulslike eldritch"],
    ["grim", 2, "gritty horror bleak macabre creepy"],
    ["grim", 1, "zombie haunted postapocalyptic apocalyptic halloween spooky"],
    ["cinematic", 3, "cinematic realistic photorealistic filmic"],
    ["cinematic", 2, "realism painterly oil noir steampunk"],
    ["cinematic", 1, "moody epic fantasy military war simulation dramatic atmospheric western desert underwater elegant luxury"]
  ].flatMap(([theme, weight, list]) => list.split(" ").map((w) => [w, [theme, weight]])));
  var DARK = set("dark night nighttime midnight moonlit moonlight starlight twilight dusk starry abyss abyssal underground cave dungeon space noir gloomy shadowy dim void blackboard chalkboard");
  var LIGHT = set("light bright daylight daytime sunny sunlit sunlight paper parchment snowy whiteboard pastel");
  var FALLBACK = [
    [set("calm soft gentle quiet subtle warm pastel peaceful relaxing"), "storybook"],
    [set("cheerful happy colourful colorful vivid vibrant bright fun"), "toon"]
  ];
  var FILLER = set("a an and the of with in on at to for game look looks style styled art theme themed colour colours color colors palette vibe feel mood very bit slightly tones tone accents accent like");
  var WARM_GOLD = set("yellow gold golden amber brass bronze");
  var BACKDROP_NOUNS = set("background backgrounds backdrop backdrops bg canvas paper parchment whiteboard blackboard chalkboard screen stage void space starfield");
  var SCENE_NOUNS = set(
    "background backgrounds backdrop backdrops bg canvas paper parchment whiteboard blackboard chalkboard screen stage void space starfield night nights nighttime midnight sky skies heaven heavens cloud clouds sunset sunrise dusk dawn twilight evening morning afternoon daytime daylight overcast horizon cosmos universe nebula galaxy scene scenes setting world environment atmosphere ambience ambiance landscape terrain biome map level board arena stadium court ground floor earth soil dirt mud sand dunes beach coast shore island sea seas ocean water waters lake river pond underwater reef cliff cliffs mountain mountains hill hills valley canyon desert wasteland glacier tundra snowfield snow rain fog mist haze storm weather forest forests woods woodland jungle swamp marsh bog meadow meadows field fields plain plains prairie grass grassland lawn garden park tree trees foliage leaves canopy moss ivy vines farm pasture yard courtyard dungeon dungeons cave caves cavern caverns underground crypt tomb catacomb catacombs ruin ruins temple castle fortress tower towers keep citadel village town city cityscape street streets alley room rooms hall corridor wall walls stone stones rock rocks brick bricks cobblestone marble concrete asphalt wood timber carpet tile tiles grid deck hull lab laboratory factory warehouse tavern inn library church cathedral graveyard cemetery kingdom realm land lands planet moonlight sunlight starlight torchlight candlelight lamplight firelight lanternlight skylight floodlight spotlight streetlight backlight rimlight lighting illumination lantern lanterns lamp lamps torch torches candle candles streetlamp streetlamps sconce sconces chandelier hearth campfire bonfire fireplace window windows"
  );
  var EFFECT_NOUNS = set(
    "effect effects vfx fx particle particles magic spell spells ability abilities attack attacks hit hits spark sparks flash flashes beam beams laser lasers blast blasts explosion explosions burst bursts trail trails aura auras shield shields projectile projectiles poison heal healing lightning fire flame flames palette palettes scheme accent accents highlight highlights tone tones tint tints color colors colour colours hue hues ui hud"
  );
  var LIGHT_SOURCE_WORDS = set(
    "lantern lanterns lamp lamps torch torches candle candles streetlamp streetlamps sconce sconces chandelier hearth campfire bonfire fireplace window windows moon moonlit sun sunlit star starry sunset sunrise dusk dawn twilight ambient ambience ambiance evening night cave dungeon forest room sky horizon background backdrop rim back spot flood street overhead"
  );
  var LIGHT_NOUN_PRE = set(
    "lantern lanterns lamp lamps torch torches candle candles streetlamp streetlamps sconce sconces chandelier hearth campfire bonfire fireplace window windows moon star fire rim back spot flood street overhead ambient warm soft dim faint gentle cool cold eerie moody dramatic glowing flickering neon colored coloured golden amber evening dusk dawn twilight sunset"
  );
  var SCENE_BRIDGE_MODS = set(
    "dark deep pale light bright soft muted faded dull dusty rich vivid vibrant warm cool cold pastel subtle dim faint heavy thick thin misty foggy hazy cloudy starry moonlit sunlit shadowy gloomy moody eerie spooky haunted ancient old weathered mossy overgrown cracked wet dry icy snowy frosty sandy rocky stony wooden brick metallic rusty autumn winter spring summer tropical alien fantasy magical enchanted mystical celestial cosmic midnight ambient atmospheric dramatic cinematic flickering distant far vast endless open wide clear calm quiet peaceful cozy cosy painted handpainted watercolor watercolour storybook pixel retro medieval gothic victorian rustic modern urban rural outdoor indoor exterior interior upper lower tinted lit hued toned washed colored coloured shaded drenched soaked bathed stained flecked streaked glowing shimmering gleaming moon sun star fire candle lantern torch lamp hearth rim back spot flood street window sky sea ocean stone wood grass sand snow ice water brick cobble iron steel marble earth dirt mud moss"
  );
  var SCENE_WEATHER_ADJS = set("starry moonlit sunlit cloudy misty foggy hazy overcast snowy stormy rainy rocky mossy ancient dark deep moody gloomy dim");
  var DARK_SHADES = set("dark deep dim midnight shadowy murky charcoal pitch obsidian gloomy");
  var LIGHT_SHADES = set("light pale pastel bright off soft white ivory cream");
  var JOINERS = set("and or to into");
  var BACKWARD_LINKS = set(": is are of in");
  var BACKWARD_STOPS = set(", ; with without on over against from for by as but plus featuring using has have");
  var COLOR_LABELS = set("color colour colors colours tone tones tint tints hue hues");
  var EXTRA_QUERY_COLOURS = set("crimson scarlet ruby emerald sapphire indigo azure lavender");
  var SMALL_WHEN_SUBTLE = set("ui pickup loot item coin collect bubble bubbles");
  var SCREEN_WIDE = set("screen transition");
  var HIGH_QTY = set("lots lot plenty more extra many tons heaps loads abundant additional much");
  var LOW_QTY = set("less few fewer slight barely minimal sparse");
  var AXIS_PRIMARY = {
    height: set("height rise lift"),
    length: set("length range reach span dur duration time"),
    width: set("width thickness spread sweep cone radius"),
    thickness: set("thickness width density size"),
    density: set("density amount count rate strength"),
    depth: set("depth")
  };
  var AXIS_WORDS = {
    height: set("height tall rise lift climb altitude elevation"),
    length: set("length range reach span distance travel dur duration time linger hang flight scar"),
    width: set("width thickness thick thin spread breadth sweep angle radius cone gauge band"),
    thickness: set("thickness width density thick dense heavy size gauge band smoke puff"),
    density: set("density amount count rate strength weight heavy dense"),
    depth: set("depth deep")
  };
  var BRIDGE_WORDS = set("of a an the some very really super");
  var BOUNDARY_WORDS = set("with without no not zero and or in on at to for over under around by");
  var EXTRA_FILLER = set("at to in into onto over under up down out off through by as across around along between above below behind front near toward towards it its that this these those is are was were be been has have had does do can will would should some about just only each every all any or but also there here play make give effect effects vfx style styled");
  var REPLAY_WORDS = set("reverse reversed reversing backward backwards rewind rewinding rewound twice thrice x2 x3 x4 x5 2x 3x 4x 5x");
  var DIRECTION_WORDS = set("upward downward leftward rightward clockwise counterclockwise");
  var PRIMARY_TUNING_PARAM = set("radius size scale height width length range reach count amount density speed debris smoke sparks embers dust hops forks cuts shards flames droplets foam bubbles sparkles streaks motes arms flakes thickness spread sweep cone");
  var OPPOSITES = [
    [set("tiny small smaller little mini miniature compact pocket"), set("big bigger large larger huge massive giant gigantic enormous colossal grand vast boss towering wide broad")],
    [
      set("subtle faint soft gentle quiet calm peaceful serene minimal"),
      set("boss huge massive violent fierce furious powerful intense severe heavy raging wild savage vigorous blazing")
    ],
    [set("slow slowly lazy lazily lingering languid sluggish"), set("fast quick quickly rapid swift brisk snappy sudden")],
    [set("dark night moonlit midnight moody gloomy abyssal"), set("bright sunlit noon daylight daytime sunny")],
    [set("warm hot fire fiery flame flaming lava burning molten ember"), set("cold cool ice icy frost frosty frozen snow glacier chilly")]
  ];
  var FAMILIES = Object.fromEntries([
    ["red", "red crimson scarlet ruby vermilion oxblood"],
    ["gold", "gold golden amber yellow orange copper brass honey gilded"],
    ["blue", "blue cyan teal aqua turquoise sapphire azure indigo cobalt"],
    ["green", "green emerald jade mint lime"],
    ["purple", "purple violet lavender amethyst magenta"],
    ["pink", "pink rose"],
    ["white", "white ivory silver"],
    ["grey", "grey gray ash"],
    ["brown", "brown sepia"],
    ["black", "black"]
  ].flatMap(([family, list]) => list.split(" ").map((w) => [w, family])));
  var DESCRIBING = set("warm cold cool icy frost frozen fire flame ember smoke toxic poison water underwater sea ocean sand dust snow rain storm electric lightning holy shadow crystal glass metal steel stone wood paper ink neon moonlit night dawn dusk sunset sunlit forest autumn spring winter summer desert lava plasma ghost spirit blood leaf petal mist fog steam mud chalk");
  var VAGUE_NAMES = set("light only last still air edge hour watch pair row bare clean clear high low long short hard open set full one two loose screen board wall floor ground scene");
  var BROAD_LOOK = set("dark light bright soft warm cool cold calm subtle gentle moody quiet");
  var GAME_CONTEXT_WORDS = set(
    "hero heroes player players enemy enemies foe foes boss bosses monster monsters mob mobs minion minions creep creeps ally allies teammate teammates unit units character characters avatar npc npcs target targets opponent opponents caster fighter warrior knight mage wizard archer rogue paladin alchemist priest druid monk ranger assassin turret turrets tower towers building buildings base castle fortress cannon ship vehicle car tank mech robot creature creatures zombie skeleton goblin orc dragon slime pet mount companion crowd horde squad party team health hp mana mp stamina life lives damage dmg dps attack defense defence armor armour level levels stage stages wave waves round rounds match turn score point points xp exp upgrade upgrades build built construction cooldown skill ability buff debuff status death defeat victory win loss lose loot item items inventory quest mission objective checkpoint spawn respawn pickup combo crit critical kill kills hit hits shot shots action event trigger game gameplay mode menu button icon card tile slot hud ui map minimap board grid table seat token sword blade axe hammer fist spear lance bow staff wand dagger knife gun rifle pistol weapon weapons flask bottle vial chest crate barrel door gate bridge fence wall walls floor ground ceiling roof road path lane track terrain platform arena room dungeon cave forest woods desert ocean sea river lake sky night day sun moon world scene area zone region spot place location position center centre edge corner side top bottom front back screen viewport camera canvas background backdrop bg one two three four five six seven eight nine ten dozen hundred first second third half both pair couple several single double triple multiple multi dual"
  );
  var EXTRA_DIRECTION_WORDS = set(
    "upwards downwards leftwards rightwards anticlockwise ccw cw diagonal diagonally horizontal horizontally vertical vertically sideways north south east west northeast northwest southeast southwest"
  );
  var LOOPING_WORDS = set("looping continuous endless infinite indefinite permanent forever nonstop");
  var MIRROR_WORDS = set("mirrored flipped");
  var OPACITY_WORDS = set("transparent translucent opaque semitransparent");
  var AUDIO_SETTING_WORDS = set("silent muted mute soundless");
  var COMPARATIVE_DIMS = set("taller higher longer farther further wider broader thicker heavier denser deeper lower shorter narrower slimmer tighter thinner lighter shallower");
  var AMBIGUOUS_DIMS = set("high low far deep heavy light");
  var EXPLICIT_QTY = set("lots lot plenty many few fewer tons heaps loads abundant sparse");
  var DEGREE_ADVERBS = set("extra much more less slight barely");
  var NOTE_BACKDROP_NOUNS = set("background backdrop bg screen sky night paper");
  var NEG_SKIP_WORDS = set("too very really so quite even still than");

  // core/snippet.ts
  var DEFAULT_CHAR_HEADER = `// Sized for ~${DEFAULT_CHAR_HEIGHT}px characters (1280x720); pass char=<px> to match yours`;
  var DEFAULT_CHAR_HEADER_3D = `// Sized for ~${DEFAULT_CHAR_HEIGHT_3D}u characters (char=${DEFAULT_CHAR_HEIGHT}); pass char=<px> to scale`;
  var MATERIAL_ELEMENTS = [
    "fire",
    "ice",
    "poison",
    "lightning",
    "water",
    "blood"
  ];
  var DIRECT_MATERIAL_CATS = new Set(MATERIAL_ELEMENTS);
  var RESERVED_HANDLES = new Set(
    "break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof let new null return static super switch this throw true try typeof var void while with yield await arguments eval host fx x y z tx ty tz rotation value name canvas ctx scene camera app THREE OpenVFX vfxTheme".split(" ")
  );

  // shapes/basic.ts
  var ring = defineShape({
    name: "ring",
    about: "A circle line. Animate radius outward and width down for a shockwave.",
    params: { radius: 0.7, width: 0.12, bloom: 1 },
    glsl: `vec4 shape(vec2 uv) {
  float d = abs(length(uv) - p_radius) - p_width * 0.5;
  float a = max(fill(d), EDGE * 0.55 * p_bloom * halo(max(d, 0.0), p_width * 1.5 + 0.02));
  // The ink outline is a fixed share of the quad: on a thin ring it would be all ink, a dark circle. Scaling the
  // distance keeps it to a sliver of the band as the ring thins (a flat theme thins a fading ring).
  float inkD = d * max(1.0, 0.12 / max(p_width, 1e-4));
  return vec4(inked(mix(c0, c1, clamp(d / max(p_width, 0.001) + 0.5, 0.0, 1.0)), inkD), a);
}`
  });
  var disc = defineShape({
    name: "disc",
    about: "A filled circle shading from c1 at the centre to c0 at the rim. Use hole for a donut.",
    params: { radius: 0.8, hole: 0, bloom: 1 },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float d = max(r - p_radius, p_hole - r);
  float a = max(fill(d), EDGE * 0.5 * p_bloom * halo(max(d, 0.0), 0.18));
  return vec4(inked(mix(c1, c0, smoothstep(0.0, p_radius, r)), d), a);
}`
  });
  var burst = defineShape({
    name: "burst",
    about: "Spikes radiating from the centre: impact stars, muzzle flashes, comic pows.",
    params: { radius: 0.9, spikes: 8, sharp: 1.6, inner: 0.25, jitter: 0.5 },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float turn = atan(uv.y, uv.x) / 6.2831853 + SEED;
  float cell = floor(turn * p_spikes);
  float s = abs(fract(turn * p_spikes) - 0.5) * 2.0;
  float len = 1.0 - p_jitter * hash21(vec2(cell, floor(SEED * 91.0)));
  float edge = mix(p_inner, len, pow(1.0 - s, p_sharp)) * p_radius;
  float d = r - edge;
  return vec4(inked(mix(c1, c0, smoothstep(0.0, p_radius * 0.7, r)), d), fill(d));
}`
  });
  var glow = defineShape({
    name: "glow",
    about: "A soft round light with no edge. Use behind other layers.",
    params: { radius: 1, power: 2 },
    glsl: `vec4 shape(vec2 uv) {
  float x = clamp(1.0 - length(uv) / p_radius, 0.0, 1.0);
  return vec4(mix(c0, c1, x * x), pow(x, p_power));
}`
  });
  var screenTint = defineShape({
    name: "screen-tint",
    about: "Covers the screen with c0. Use with fx.post for flashes and tints; raise radial for a vignette.",
    params: { radial: 0 },
    glsl: `vec4 shape(vec2 uv) {
  vec2 q = (uv - ANCHOR) * vec2(ASPECT, 1.0);
  return vec4(c0, mix(1.0, smoothstep(0.35, 1.25, length(q)), p_radial));
}`
  });

  // shapes/sky-beam.ts
  var skyColumn = defineShape({
    name: "sky-column",
    about: "A straight vertical beam column descending from the sky with a hot core, vertical plasma flutes, downward surge bands and a grounded impact base.",
    params: {
      /** Half-width of the beam body in uv.x units (0 draws nothing). */
      width: 0.24,
      /** Inner hot core as a fraction of width. */
      core: 0.44,
      /** How far the column has descended from the top (0 top, 1 reached base). */
      reach: 1,
      /** Ground contact y coordinate inside the quad (-1..1), leaving room below for the impact collar. */
      base: -0.72,
      /** Downward energy surge banding strength (0 holds a calm steady column). */
      pulse: 0.5,
      /** Downward scroll phase in cycles. */
      flow: 0,
      /** Strength of the impact collar at the base (0 for a hairline, 1 for full slam). */
      flare: 1,
      /** 1 for flat themes with no see-through paint (toon/pixel), 0 for soft glowing themes. */
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  float S = clamp(p_solid, 0.0, 1.0);
  float w = p_width;
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  float minW = mix(0.001, 0.45 * px, S);
  if (w <= minW || p_reach <= 0.001) return vec4(0.0);

  // Straight vertical column from top of quad down to ground contact point p_base.
  float topY = 0.96;
  float span = max(topY - p_base, 0.05);
  float tipY = mix(topY, p_base, clamp(p_reach, 0.0, 1.0));
  // Height coordinate: 0 at ground base, 1 at upper sky.
  float h = clamp((uv.y - p_base) / span, 0.0, 1.0);

  // Downward-sweeping energy compression waves pouring from orbit into the ground.
  float waveA = 0.5 + 0.5 * sin(h * 14.0 + p_flow * 6.2831853);
  float waveB = 0.5 + 0.5 * sin(h * 28.0 + p_flow * 12.56637 + SEED * 6.2831853);
  float surge = p_pulse * (0.65 * waveA + 0.35 * waveB);
  float swell = 1.0 + 0.045 * (surge - 0.5);

  // Flared collar where the straight column meets the ground.
  float nearBase = exp(-max(uv.y - p_base, 0.0) * 5.8);
  float localW = w * swell * (1.0 + 0.28 * p_flare * nearBase);

  // Keep column sides strictly straight and parallel all the way up; fade cleanly into the sky before uv.y = 0.98
  // so flat themes never look pointed like a blade and no border ever clips.
  float cy = clamp(uv.y, tipY, topY);
  float dy = (uv.y - cy) * 1.45;
  float dist = length(vec2(uv.x, dy));

  float topFade = 1.0 - smoothstep(mix(0.78, 0.86, S), 0.97, uv.y);
  float sideFade = 1.0 - smoothstep(0.84, 0.98, abs(uv.x));
  float botFade = 1.0 - smoothstep(0.86, 0.98, -uv.y);
  float guard = topFade * sideFade * botFade;

  // Signed distances for outer sheath, main body and hot core.
  float dBody = dist - localW;
  float coreW = localW * clamp(p_core, 0.15, 0.8) * (1.0 + 0.08 * surge);
  float dCore = dist - coreW;
  float innerW = localW * 0.76;
  float dInner = dist - innerW;

  // Parallel vertical energy flutes inside the column (straight orbital beam structure).
  float nx = abs(uv.x) / max(localW, 1e-4);
  float flute = smoothstep(0.58, 0.72, nx) * (1.0 - smoothstep(0.74, 0.88, nx)) * smoothstep(0.06, 0.14, localW);
  float ringBand = p_pulse * pow(waveA, 4.0) * (1.0 - smoothstep(0.78, 1.0, nx)) * step(tipY, uv.y);

  // Ground impact collar: horizontal fiery crown right where the column hits (0, 0), strictly bounded inside the quad.
  float availBot = max(0.08, 0.94 + p_base);
  float bulbRx = min(w * 1.38, 0.56);
  float bulbRy = min(w * 0.36 + 0.03, availBot * 0.42);
  vec2 bp = vec2(uv.x / max(bulbRx, 0.02), (uv.y - p_base) / max(bulbRy, 0.02));
  float dBulb = (length(bp) - 1.0) * bulbRy;
  float bulbMask = p_flare * smoothstep(0.8, 1.0, p_reach);

  // Crisp edge factor so both wide columns and thin hairlines stay sharp and readable.
  float k = clamp(0.24 / max(localW, 0.028), 1.4, 6.0);
  float bodyA = fill(dBody * k);
  float innerA = fill(dInner * k);
  float coreA = fill(dCore * k);
  float bulbA = fill(dBulb * 2.2) * bulbMask;

  float solidA = max(bodyA, bulbA * 0.94) * guard;
  float coreMix = clamp(max(coreA, fill((dBulb + bulbRy * 0.38) * 2.4) * bulbMask), 0.0, 1.0);
  float innerMix = clamp(max(innerA, bulbA), 0.0, 1.0);

  // Colour layers: c2 outer sheath, c1 main body with bright flutes & downward compression bands, c0 hot core.
  vec3 bodyRgb = mix(c2, c1, innerMix);
  float accentLight = clamp(0.32 * ringBand + 0.28 * flute * (0.6 + 0.4 * surge), 0.0, 0.75);
  bodyRgb = mix(bodyRgb, c0, clamp(coreMix + accentLight * (1.0 - S * 0.3), 0.0, 1.0));

  // Keep ink outlines crisp on the outer column boundary without swallowing thin hairlines.
  float inkD = min(dBody, mix(9.0, dBulb, step(0.15, bulbMask))) * max(1.0, 0.075 / max(localW, 0.004));
  bodyRgb = inked(bodyRgb, inkD);

  // Soft outer aura on glowing themes only, strictly sized to reach 0 organically before any quad border.
  float maxSideHalo = max(0.06, 0.86 - localW);
  float haloR = min(max(localW * 1.15, 0.1), maxSideHalo * 0.75);
  float colHalo = halo(max(dBody, 0.0), haloR) * (0.75 + 0.25 * surge);
  // Radial base glow that reaches 0 cleanly inside both horizontal and bottom margins (zero rectangular chop).
  float gRx = min(bulbRx + haloR * 1.15, 0.88);
  float gRy = min(bulbRy + availBot * 0.52, availBot * 0.92);
  float bDist = length(vec2(uv.x / max(gRx, 0.02), (uv.y - p_base) / max(gRy, 0.02)));
  float bulbHalo = pow(clamp(1.0 - bDist, 0.0, 1.0), 2.1) * bulbMask;
  float glowA = (1.0 - S) * EDGE * clamp(max(colHalo * 0.72, bulbHalo * 0.92), 0.0, 1.0) * guard;
  vec3 glowRgb = mix(c2, c1, clamp(max(colHalo, bulbHalo) * 1.35, 0.0, 1.0));

  float a = solidA + glowA * (1.0 - solidA);
  vec3 rgb = (bodyRgb * solidA + glowRgb * glowA * (1.0 - solidA)) / max(a, 1e-4);
  return vec4(rgb, clamp(a, 0.0, 1.0));
}`
  });
  var targetReticle = defineShape({
    name: "target-reticle",
    about: "A shrinking orbital targeting ring with four cardinal lock ticks and a centre dot. Use with space: ground.",
    params: {
      /** Outer ring radius in uv units (0..0.82). */
      radius: 0.72,
      /** Ring line width in uv units. */
      width: 0.06,
      /** Length of the four inward lock ticks in uv units. */
      ticks: 0.2,
      /** Rotation angle in turns (0..1). */
      spin: 0,
      /** Centre lock dot radius in uv units (0 hides it). */
      dot: 0.07,
      /** 1 for flat themes (toon/pixel), 0 for soft glowing themes. */
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  float S = clamp(p_solid, 0.0, 1.0);
  float r = length(uv);
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  if (p_radius <= 0.004 || p_width <= 0.001) return vec4(0.0);

  // In pixel themes keep lines at least 1.5 art pixels wide so the shrinking circle never breaks into dots.
  float w = max(p_width, max(1.1 * px, 1.55 * PIXEL) * S);
  float iw = max(p_width * 0.58, max(0.95 * px, 1.35 * PIXEL) * S);

  // Outer shrinking targeting ring and inner concentric ring.
  float dRing = abs(r - p_radius) - w * 0.5;
  float dInner = abs(r - p_radius * 0.46) - iw * 0.5;

  // Four cardinal lock brackets pointing inward from the outer ring.
  vec2 q = abs(rot2(p_spin * 6.2831853) * uv);
  vec2 tickP = q.x > q.y ? q : q.yx;
  float tMin = max(p_radius - p_ticks, p_dot * 1.45);
  float tMax = p_radius + p_ticks * 0.38;
  float tx = clamp(tickP.x, tMin, tMax);
  float dTick = length(vec2(tickP.x - tx, tickP.y)) - w * 0.56;

  // Centre pinpoint where the hairline lands.
  float dDot = r - max(p_dot, 1.2 * PIXEL * S);

  float guard = 1.0 - smoothstep(0.88, 0.98, r);
  float k = clamp(0.2 / max(w, 0.015), 2.4, 5.5);
  float ringA = fill(dRing * k);
  float innerA = fill(dInner * k) * mix(0.75, 1.0, S);
  float tickA = fill(dTick * k);
  float dotA = p_dot > 0.002 ? fill(dDot * k) : 0.0;

  float solidA = max(max(ringA, tickA), max(innerA, dotA)) * guard;
  // Crisp reticle lines with zero muddying ink: c2 outer edge backing, c0 vivid body, c1 hot centre highlight.
  float hot = clamp(max(dotA, tickA * 0.72 + (1.0 - clamp(abs(r - p_radius) / max(w * 0.55, 0.005), 0.0, 1.0)) * ringA * 0.5), 0.0, 1.0);
  float outerRim = clamp((r - p_radius) / max(w * 0.5, 0.004), 0.0, 1.0) * ringA;
  vec3 bodyRgb = mix(c0, c2, clamp(outerRim * 0.7 + (1.0 - max(ringA, tickA)) * 0.5, 0.0, 1.0));
  bodyRgb = mix(bodyRgb, c1, hot * (1.0 - S * 0.2));

  float dAll = min(min(dRing, dTick), p_dot > 0.002 ? dDot : 9.0);
  float glowA = (1.0 - S) * EDGE * 0.65 * halo(max(dAll, 0.0), w * 2.2 + 0.05) * guard;
  float a = solidA + glowA * (1.0 - solidA);
  vec3 rgb = (bodyRgb * solidA + c0 * glowA * (1.0 - solidA)) / max(a, 1e-4);
  return vec4(rgb, clamp(a, 0.0, 1.0));
}`
  });
  var scorchDisc = defineShape({
    name: "sky-beam-scorch-disc",
    about: "A circular glowing scorched crater disc with radial heat cracks that cools from molten to charred and vanishes cleanly. Use with space: ground.",
    params: {
      /** Outer crater radius in uv units (0..0.78). */
      radius: 0.74,
      /** Heat 1 (fresh white-hot impact) down to 0 (cooled). */
      heat: 1,
      /** Presence 1..0; in flat themes dissolves cleanly by shrinking/eroding instead of turning into a grey patch. */
      life: 1,
      /** 1 for flat themes (toon/pixel), 0 for soft glowing themes. */
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  float S = clamp(p_solid, 0.0, 1.0);
  float L = clamp(p_life, 0.0, 1.0);
  if (L <= 0.002 || p_radius <= 0.004) return vec4(0.0);

  float r = length(uv);
  float ang = atan(uv.y, uv.x);
  float seed = fract(SEED * 13.37) * 6.2831853;

  // Keep the scorch unmistakably circular with only subtle organic crater roughness.
  float grit = fbm(uv * 4.5 + vec2(seed * 0.6, seed * 0.35));
  float rimRough = 0.024 * sin(ang * 7.0 + seed) + 0.018 * cos(ang * 13.0 - seed * 1.4) + 0.03 * (grit - 0.5);

  // In flat themes, life shrinks the crater cleanly from the outside in so no translucent grey/checker patch lingers.
  float effR = p_radius * mix(0.94 + 0.06 * L, pow(L, 0.72), S);
  float edgeR = effR * (1.0 + rimRough);
  float d = r - edgeR;
  float rn = r / max(edgeR, 1e-4);

  float guard = 1.0 - smoothstep(0.86, 0.98, r);
  float bodyA = fill(d * 1.8) * guard;

  // Fine radial magma cracks + charred scorch crust (not a symmetric flower).
  float crackA = abs(sin(ang * 6.0 + seed + grit * 2.2));
  float crackB = abs(sin(ang * 10.0 - seed * 1.3 - grit * 2.6));
  float cracks = max(1.0 - smoothstep(0.0, 0.22, crackA), 0.85 * (1.0 - smoothstep(0.0, 0.18, crackB)));
  cracks *= smoothstep(0.12, 0.32, rn) * (1.0 - smoothstep(0.7, 0.94, rn));

  // Cooling pulls heat inward toward the glowing centre over time, leaving a dark charred bed before vanishing.
  float H = clamp(p_heat, 0.0, 1.0);
  float coreRad = 0.14 + 0.52 * H;
  float coreField = 1.0 - smoothstep(0.0, coreRad, rn - 0.07 * (grit - 0.5));
  float innerRing = (1.0 - smoothstep(0.0, 0.15, abs(rn - 0.52))) * (0.12 + 0.72 * H);
  float hotVal = clamp(max(coreField * (0.12 + 1.05 * H), max(cracks * (0.1 + 0.95 * H), innerRing * 0.6)), 0.0, 1.0);

  // Deep charred scorch rim (c2 darkened as it cools) -> glowing ember ring & fissures (c1) -> white-hot centre (c0).
  float rimRidge = smoothstep(0.68, 0.88, rn) * (1.0 - smoothstep(0.92, 1.04, rn));
  float coolShade = mix(0.28, 0.55, H);
  vec3 charred = mix(c2 * coolShade, c2 * (coolShade + 0.34), 0.35 + 0.65 * grit + 0.35 * rimRidge);
  vec3 ember = mix(charred, c1, smoothstep(0.28, 0.72, hotVal) * smoothstep(0.05, 0.35, H));
  vec3 molten = mix(ember, c0, smoothstep(0.58, 0.92, hotVal * H));
  vec3 bodyRgb = inked(molten, d);

  // Soft outer heat glow on glowing themes, cooling with heat and life.
  float glowA = (1.0 - S) * EDGE * (0.22 + 0.62 * H) * L * halo(max(d, 0.0), 0.18) * guard;
  float alphaBody = bodyA * mix(L, 1.0, S);

  float a = alphaBody + glowA * (1.0 - alphaBody);
  vec3 rgb = (bodyRgb * alphaBody + mix(c1, c0, H * 0.45) * glowA * (1.0 - alphaBody)) / max(a, 1e-4);
  return vec4(rgb, clamp(a, 0.0, 1.0));
}`
  });

  // effects/beam/sky-beam.ts
  var UP = Math.PI / 2;
  var cooling = (p) => {
    p.glow *= (1 - p.u) * (1 - p.u);
  };
  function strike(fx, calm) {
    const k = Math.sqrt(fx.intensity);
    const n = fx.intensity;
    const solid = fx.look.solid > 0 ? 1 : 0;
    const soft = fx.look.edge > 0.2;
    const W = fx.p.width * k;
    const H = fx.p.height;
    const B = fx.p.blast * k;
    const S = fx.p.scorch * k;
    const impact = fx.p.warning;
    const hold2 = fx.p.hold;
    const narrow = 0.24;
    const beamEnd = Math.min(fx.duration - 0.14, impact + hold2 + narrow);
    const beamDur = Math.max(0.25, beamEnd - impact);
    const coolEnd = Math.min(fx.duration - 0.06, Math.max(beamEnd + 0.18, impact + hold2 + 1.18));
    const coolDur = Math.max(0.35, coolEnd - impact);
    const rem = Math.max(0.35, fx.duration - impact - 0.08);
    const padBot = W * 1.2 + 0.55;
    const padTop = 0.35;
    const hh = (H + padBot + padTop) * 0.5;
    const midY = (H + padTop - padBot) * 0.5;
    const baseUv = -midY / hh;
    const hw = W * 2.55 + 0.7;
    const colW = W / hw;
    const hairW = Math.max(0.022, Math.min(0.055, 0.045 * fx.look.chunk / hw));
    const retSize = Math.max(W * 1.9, B * 0.72) * 1.25;
    const retStart = 0.78;
    const retEnd = Math.max(0.2, Math.min(0.46, W * 0.92 / retSize));
    const retW = 0.068 * Math.sqrt(fx.look.chunk);
    fx.shape(targetReticle, {
      name: "reticle",
      space: "ground",
      dur: impact,
      size: retSize,
      color: "primary",
      color2: "core",
      color3: "secondary",
      glow: 0.85,
      alpha: keys([0, 0.82], [0.1, 1], [0.92, 1], [1, 0]),
      p: {
        radius: ramp(retStart, retEnd, ease.inOut),
        width: keys([0, retW * 0.88], [0.65, retW], [0.94, retW * 1.28], [1, 0]),
        ticks: ramp(0.24, 0.14, ease.out),
        spin: calm ? 0 : ramp(0, 0.25, ease.outCubic),
        dot: keys([0, 0.045], [0.35, 0.07], [0.9, 0.105], [1, 0]),
        solid
      }
    });
    fx.shape(skyColumn, {
      name: "beam",
      dur: impact,
      pos: [0, midY],
      size: [hw, hh],
      color: "core",
      color2: "primary",
      color3: "secondary",
      glow: 0.9,
      alpha: keys([0, 0.65], [0.15, 0.95], [0.95, 1], [1, 0]),
      p: {
        width: keys([0, hairW * 0.85], [0.45, hairW * 1.05], [0.88, hairW * 1.5], [1, hairW * 1.9]),
        core: 0.5,
        reach: (u) => Math.min(1, 0.22 + 0.78 * ease.outCubic(Math.min(1, u / 0.45))),
        base: baseUv,
        pulse: calm ? 0 : 0.3,
        flow: calm ? 0 : ramp(0, 2.2),
        flare: keys([0, 0], [0.35, 0], [0.58, 0.48], [1, 0.8]),
        solid
      }
    });
    const scorchQuad = S * 1.32;
    fx.shape(scorchDisc, {
      name: "scorch",
      space: "ground",
      at: impact,
      dur: coolDur,
      size: scorchQuad,
      color: "core",
      color2: "primary",
      color3: "secondary",
      glow: 0.65,
      p: {
        radius: keys([0, 0.22], [0.08, 0.72], [1, 0.72]),
        heat: keys([0, 1], [Math.min(0.42, hold2 / coolDur), 0.9], [0.65, 0.3], [0.85, 0.04], [1, 0]),
        life: keys([0, 0.3], [0.06, 1], [0.64, 1], [0.91, 0], [1, 0]),
        solid
      }
    });
    const slamU = Math.min(0.14, 0.075 / beamDur);
    const holdEndU = Math.min(0.84, hold2 / beamDur);
    const thinU = Math.min(0.95, holdEndU + (1 - holdEndU) * 0.78);
    fx.shape(skyColumn, {
      name: "beam",
      at: impact,
      dur: beamDur,
      pos: [0, midY],
      size: [hw, hh],
      color: "core",
      color2: "primary",
      color3: "secondary",
      glow: 1,
      alpha: keys([0, 1], [thinU, 1], [1, 0]),
      p: {
        width: (u) => {
          if (u < slamU) return colW * (0.28 + 0.84 * ease.outExpo(u / slamU));
          if (u < slamU + 0.08) return colW * (1.12 - 0.12 * ease.out((u - slamU) / 0.08));
          if (u < holdEndU) return colW * (calm ? 1 : 1 + 0.045 * Math.sin((u - slamU) / Math.max(0.05, holdEndU - slamU) * Math.PI * 5));
          const t = Math.min(1, (u - holdEndU) / Math.max(0.02, 1 - holdEndU));
          return colW * (1 - ease.in(t));
        },
        core: keys([0, 0.56], [holdEndU, 0.48], [1, 0.3]),
        reach: calm ? 1 : (u) => Math.min(1, ease.outExpo(u / Math.max(0.02, slamU))),
        base: baseUv,
        pulse: calm ? 0 : keys([0, 0.85], [holdEndU, 0.65], [1, 0.15]),
        flow: calm ? 0 : ramp(0, 6.5 * beamDur),
        flare: keys([0, 1.1], [holdEndU, 0.95], [thinU, 0.25], [1, 0]),
        solid
      }
    });
    if (!calm && fx.look.backdrop !== "light") {
      fx.post(screenTint, {
        name: "blast",
        at: impact,
        dur: 0.08,
        flash: true,
        color: "light",
        alpha: keys([0, 0.28], [0.3, 0.14], [1, 0])
      });
    }
    if (!calm) {
      fx.shape(burst, {
        name: "blast",
        at: impact,
        dur: 0.18,
        pos: [0, 0.12],
        size: ramp(W * 1.15, Math.min(B * 0.95, W * 2.5), ease.outExpo),
        rot: fx.rand.angle(),
        color: "primary",
        color2: "core",
        alpha: fall(0.35),
        glow: 0.95,
        p: { spikes: 10, sharp: 1.9, inner: ramp(0.4, 0.16), jitter: 0.45 }
      });
    }
    if (soft) {
      fx.shape(glow, {
        name: "blast",
        space: "ground",
        at: impact,
        dur: Math.min(hold2 + 0.45, rem),
        size: ramp(W * 1.35, B * 0.88, ease.outCubic),
        color: "primary",
        color2: "core",
        alpha: calm ? keys([0, 0.5], [0.25, 0.34], [1, 0]) : keys([0, 0.82], [0.25, 0.5], [1, 0]),
        glow: 1,
        p: { power: 1.75 }
      });
    }
    const ringChunk = Math.sqrt(fx.look.chunk);
    fx.shape(ring, {
      name: "blast",
      space: "ground",
      at: impact,
      dur: Math.min(calm ? 0.65 : 0.52, rem),
      size: B * 1.26,
      color: "primary",
      color2: "core",
      glow: 0.95,
      alpha: calm ? keys([0, 0], [0.18, 0.76], [1, 0]) : fall(0.32, ease.out),
      p: {
        radius: ramp(0.18, 0.78, ease.outCubic),
        width: ramp(0.22 * ringChunk, 0.055 * ringChunk, ease.out),
        bloom: 0.9
      }
    });
    fx.shape(ring, {
      name: "blast",
      space: "ground",
      at: impact + 0.09,
      dur: Math.min(calm ? 0.6 : 0.48, rem - 0.09),
      size: B * 1.18,
      color: "secondary",
      color2: "primary",
      glow: 0.8,
      alpha: keys([0, 0], [0.16, 0.82], [1, 0]),
      p: {
        radius: ramp(0.22, 0.76, ease.outCubic),
        width: ramp(0.14 * ringChunk, 0.045 * ringChunk, ease.out),
        bloom: 0.7
      }
    });
    fx.sprites({
      name: "blast",
      space: "ground",
      sprite: "spark",
      at: impact,
      count: (calm ? 8 : 16) * n,
      emit: 0.06,
      life: [0.24, Math.min(0.46, rem * 0.6)],
      from: { shape: "ring", r: Math.max(0.4, W * 0.95) },
      speed: calm ? [B * 1.4, B * 2.4] : [B * 2.4, B * 4.2],
      drag: 3.2,
      size: [0.075, 0.12],
      aspect: [2.6, 4.4],
      sizeOver: fall(0.35),
      alphaOver: fall(0.45),
      color: ["core", "primary", "secondary"],
      glow: 1
    });
    if (fx.p.dust >= 1) {
      const dustLifeMax = Math.min(0.95, rem * 0.78);
      const dustLifeMin = Math.min(0.45, dustLifeMax * 0.58);
      const puffScale = Math.min(1.45, Math.max(0.7, B / 2.4)) / Math.sqrt(fx.look.chunk);
      fx.sprites({
        name: "dust",
        space: "ground",
        sprite: "puff",
        at: impact,
        count: fx.p.dust * n,
        emit: calm ? 0.16 : 0.09,
        life: [dustLifeMin, dustLifeMax],
        from: { shape: "ring", r: Math.max(0.45, W * 1.05) },
        speed: calm ? [B * 1.1, B * 1.9] : [B * 1.9, B * 3.1],
        drag: calm ? 2.6 : 3,
        size: [0.38 * puffScale, 0.62 * puffScale],
        sizeOver: keys([0, 0.5], [0.22, 1.2], [0.76, 1.3], [1, 0.15]),
        rot: [0, 6.28],
        spin: [-1.6, 1.6],
        color: ["core", "primary", "secondary", "dark"],
        alphaOver: fade(0.06, 0.4),
        glow: 0.8,
        each: cooling
      });
    }
    if (fx.p.debris >= 1) {
      const chunkCount = Math.max(1, fx.p.debris * 0.6 * n);
      const sparkCount = Math.max(1, fx.p.debris * 0.75 * n);
      const debLifeMax = Math.min(1.08, rem * 0.82);
      const debLifeMin = Math.min(0.48, debLifeMax * 0.55);
      const emLifeMax = Math.min(1.15, rem * 0.86);
      const emLifeMin = Math.min(0.5, emLifeMax * 0.55);
      fx.sprites({
        name: "debris",
        sprite: "shard",
        at: impact,
        count: chunkCount,
        emit: Math.min(0.32, hold2 * 0.65),
        life: [debLifeMin, debLifeMax],
        from: { shape: "box", w: W * 2.8, h: 0.4, at: [0, 0.18] },
        dir: UP,
        spread: calm ? 0.85 : 1.25,
        speed: calm ? [3.4, 6.2] : [5.6, 10.2],
        drag: calm ? 1.8 : 1.5,
        gravity: calm ? 6.8 : 10.5,
        size: [0.11, 0.2],
        aspect: [1.3, 2.1],
        rot: [0, 6.28],
        spin: [-7, 7],
        sizeOver: keys([0, 0.55], [0.14, 1], [0.78, 0.85], [1, 0]),
        alphaOver: fade(0.05, 0.28),
        color: ["core", "primary", "secondary"],
        glow: 0.9,
        depthOffset: (p) => (p.r[3] - 0.5) * (W * 2.4 + 1.4 * p.u)
      });
      fx.sprites({
        name: "debris",
        sprite: "spark",
        at: impact + 0.03,
        count: sparkCount,
        emit: Math.min(hold2 * 0.95, rem * 0.48),
        life: [emLifeMin, emLifeMax],
        from: { shape: "box", w: W * 2.6, h: 0.6, at: [0, 0.35] },
        dir: UP,
        spread: calm ? 0.4 : 0.65,
        speed: calm ? [2.4, 4.2] : [3.8, 6.8],
        drag: 1,
        gravity: calm ? -1.8 : -3.4,
        size: [0.075, 0.115],
        aspect: calm ? [2, 3] : [2.6, 4.6],
        sizeOver: bump(0.22),
        alphaOver: fade(0.06, 0.35),
        color: ["core", "primary", "secondary"],
        glow: 1,
        depthOffset: (p) => (p.r[3] - 0.5) * (W * 2.2 + 0.8 * p.u)
      });
    }
    fx.light({
      name: "light",
      dur: impact,
      pos: [0, 0.5],
      color: "primary",
      intensity: ramp(0.25, 1.35, ease.in),
      radius: 3.5 + B * 0.8
    });
    fx.light({
      name: "light",
      at: impact,
      dur: coolDur,
      pos: [0, 1.2],
      color: "primary",
      intensity: keys([0, calm ? 1.8 : 3.2], [Math.min(0.45, hold2 / coolDur), calm ? 1.5 : 2.5], [0.72, 0.8], [1, 0]),
      radius: 5.5 + B * 1.4
    });
    fx.signal("impact", impact);
    fx.feel(calm ? { at: impact, hitstop: 50 } : { at: impact, shake: 0.65, hitstop: 55, zoom: 0.045 });
    if (!calm) {
      fx.feel({ at: impact + hold2 * 0.45, shake: 0.35 });
    }
    fx.sound("charge", { pitch: 0.95, volume: 0.7 });
    fx.sound("explosion", { at: impact, pitch: 0.82, volume: 1 });
    fx.sound("thunder", { at: impact + 0.05, pitch: 0.85, volume: 0.85 });
    fx.sound("whoosh", { at: impact + hold2, pitch: 1.25, volume: 0.45 });
  }
  var sky_beam_default = defineEffect({
    id: "beam.sky-beam",
    title: "Orbital strike",
    category: "beam",
    kind: "lightcast",
    objects: [],
    use: "An orbital beam locks onto a target on the ground, slams down as a wide vertical column with a fiery blast ring, and leaves a cooling scorch. Play it at the ground strike point.",
    find: {
      en: ["orbital strike", "sky beam", "satellite laser", "sky pillar", "orbital laser", "pillar of light", "beam from sky", "ion cannon"],
      zh: ["\u8F68\u9053\u6253\u51FB", "\u5929\u57FA\u6FC0\u5149", "\u5149\u67F1", "\u5929\u7A7A\u5149\u675F", "\u8F68\u9053\u70AE", "\u661F\u9645\u6253\u51FB"]
    },
    events: ["explode.large"],
    timing: "once",
    duration: 2.5,
    // Origin (0, 0) is the strike spot on the ground; the beam climbs high above it while the ground blast spreads below.
    extent: 4.7,
    center: [0, 1.2],
    // At height 7.4, width 1.5 and blast 4, the beam top reaches y = 7.75 (6.55 above center) and the ground ring reaches y = -5.0 (6.2 below center).
    extentMax: 6.8,
    elemental: true,
    params: {
      width: { default: 0.75, min: 0.35, max: 1.5, about: "Half-width of the main sky column in units; 0.75 draws a beam 1.5 units across." },
      warning: { default: 0.6, min: 0.25, max: 1, about: "Seconds the targeting ring shrinks and the hairline locks on before the full beam slams down." },
      hold: { default: 0.6, min: 0.25, max: 0.9, about: "Seconds the full column holds at peak width before narrowing to a line." },
      height: { default: 5.4, min: 3.2, max: 7.4, about: "How far above the ground spot the sky beam reaches, in units." },
      blast: { default: 2.6, min: 1.3, max: 4, about: "Radius of the expanding ground ring of fire and shockwave on impact, in units." },
      debris: { default: 18, min: 0, max: 42, about: "How many fiery shards and lifting sparks scatter upward from the strike zone; 0 for none." },
      dust: { default: 16, min: 0, max: 36, about: "How many fiery dust puffs roll outward in the ground blast ring; 0 for none." },
      scorch: { default: 1.25, min: 0.5, max: 2.2, about: "Radius of the glowing scorched crater disc left cooling on the ground, in units." }
    },
    variants: {
      ionCannon: {
        about: "A cold cyan orbital ion lance: tight surgical column with a crisp lock-on and no rolling dust clouds.",
        colors: ["#38e8ff", "#0057ff", "#d8faff"],
        params: { width: 0.45, warning: 0.45, blast: 1.9, dust: 0, scorch: 0.9 },
        parts: { dust: { off: true } }
      },
      solarFlare: {
        about: "A massive golden solar pillar: wide blazing column, huge ground ring of fire and a broad molten scorch.",
        colors: ["#ffaa1d", "#b82500", "#fff0a6"],
        params: { width: 1.25, hold: 0.8, blast: 3.6, dust: 28, debris: 30, scorch: 1.9 },
        shake: 1.4
      },
      voidBeam: {
        about: "A dark violet cosmic strike: long ominous lock-on followed by a deep purple column and diamond debris.",
        colors: ["#9b4dff", "#2c0a5e", "#f0c8ff"],
        shapes: { spark: "diamond", shard: "diamond" },
        params: { warning: 0.9, hold: 0.75, width: 0.9, debris: 28, dust: 10 }
      },
      tactical: {
        about: "A fast, compact precision strike: short warning, narrow column and small footprint for tight arenas.",
        scale: 0.65,
        params: { warning: 0.3, hold: 0.35, width: 0.5, blast: 1.6, debris: 10, dust: 8, scorch: 0.75 }
      },
      plasmaBarrage: {
        about: "An acid-green plasma strike: volatile emerald beam with thick toxic ground clouds and heavy lifting debris.",
        colors: ["#6bff2b", "#136b1a", "#e8ff8c"],
        params: { width: 1, blast: 3.1, dust: 30, debris: 34, scorch: 1.6 }
      }
    },
    build(fx) {
      strike(fx, false);
    },
    reduced(fx) {
      strike(fx, true);
    }
  });

  // shapes/meteor.ts
  var meteorTarget = defineShape({
    name: "meteor-target",
    about: "A ground warning target: an outer ring with four cardinal ticks and a filling inner ring that grows to impact.",
    params: {
      /** Outer target ring radius in uv units. */
      outer: 0.74,
      /** Inner growing progress 0..1 as a fraction of outer. */
      fill: 0.25,
      /** Ring stroke width in uv units. */
      width: 0.06,
      /** Soft inner fill strength (0 in pixel themes to avoid dithering). */
      pool: 0.2
    },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float edgeFade = (1.0 - smoothstep(0.85, 0.98, r));
  float w = max(p_width, PIXEL * 1.15);

  // Outer warning ring (not inked by inked() so thin lines stay coloured, with c2 rim accent for light-bg contrast).
  float dOut = abs(r - p_outer) - w * 0.5;
  float outBody = fillw(dOut, 0.25);
  float outA = max(outBody, EDGE * 0.55 * halo(max(dOut, 0.0), w * 2.2 + 0.03));

  // Four inward cardinal ticks along the axes, pointing at the strike centre.
  vec2 auv = abs(uv);
  float axisD = min(auv.x, auv.y) - w * 0.48;
  float tickSpan = max(r - (p_outer + w * 0.9), (p_outer - 0.22) - r);
  float dTick = max(axisD, tickSpan);
  float tickA = fillw(dTick, 0.22);

  // Inner growing ring and subtle ground pool.
  float innerR = max(0.03, p_outer * clamp(p_fill, 0.0, 1.0));
  float dIn = abs(r - innerR) - w * 0.46;
  float inBody = fillw(dIn, 0.22);
  float inA = max(inBody, EDGE * 0.45 * halo(max(dIn, 0.0), w * 1.8 + 0.025));
  float poolA = p_pool * fillw(r - innerR, 0.5) * (0.35 + 0.65 * clamp(p_fill, 0.0, 1.0));

  float a = clamp(max(max(outA, tickA), max(inA, poolA)), 0.0, 1.0) * edgeFade;
  // Blend secondary on outer border for strong contrast over light backgrounds, bright core on the growing fill ring.
  float ringHot = max(inBody * 0.8, tickA * 0.45);
  vec3 base = mix(c2, c0, 0.55 + 0.45 * p_fill);
  vec3 col = mix(base, c1, clamp(ringHot * 0.65, 0.0, 1.0));
  return vec4(col, a);
}`
  });
  var meteorRock = defineShape({
    name: "meteor-rock",
    about: "A jagged burning boulder facing -y with molten cracks, a blazing front edge and an atmospheric bow shock.",
    params: {
      /** Mean rock radius in uv units; keep well under 0.6 so the bow shock never clips the quad. */
      radius: 0.5,
      /** Rock tumble angle in radians. */
      spin: 0,
      /** Surface roughness 0..0.35. */
      rough: 0.24,
      /** Molten fissure intensity 0..1.5. */
      cracks: 1.05,
      /** Leading-edge heat and bow shock strength 0..1.5. */
      heat: 1.1
    },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float edgeFade = (1.0 - smoothstep(0.80, 0.98, r));
  float s = fract(PLAY * 13.37) * 19.0;

  // Tumble the rock geometry while keeping the bow shock oriented along -y (direction of travel).
  vec2 ruv = rot2(p_spin) * uv;
  float ra = atan(ruv.y, ruv.x);
  vec2 dir = vec2(cos(ra), sin(ra));
  float n1 = vnoise(dir * 2.3 + vec2(s, s * 0.7));
  float n2 = vnoise(dir * 5.0 + vec2(s * 1.3 + 5.1, s * 0.4));
  float rockR = p_radius * (1.0 + p_rough * (n1 - 0.48) + 0.08 * (n2 - 0.5));
  float d = r - rockR;
  float bodyA = fill(d);

  // Charred rocky crust derived from c2, textured with cratered fbm and glowing molten fissures.
  float tex = fbm(ruv * 4.5 + vec2(s + 1.7, s * 0.6));
  float fissureField = fbm(ruv * 5.6 + vec2(s * 0.8 + 4.3, s * 1.1));
  float crack = (1.0 - smoothstep(0.02, 0.14, abs(fissureField - 0.5))) * clamp(p_cracks, 0.0, 1.5);
  vec3 crust = c2 * (0.28 + 0.36 * tex);

  // Front-facing heat along -y: hottest on the nose and lower flanks.
  float nose = clamp(-uv.y / max(r, 0.001), 0.0, 1.0);
  float rimHeat = smoothstep(0.12, 0.90, nose) * smoothstep(-p_radius * 0.72, 0.02, d) * p_heat;
  vec3 rockCol = mix(crust, c0, clamp(crack * 0.9 + rimHeat * 0.95, 0.0, 1.0));
  rockCol = mix(rockCol, c1, clamp(crack * 0.45 + pow(rimHeat, 1.45) * 0.9, 0.0, 1.0));
  rockCol = inked(rockCol, d);

  // Compressed bow shock crescent wrapping the leading nose outside the rock.
  float shockArc = smoothstep(0.05, 0.86, nose);
  float shockBand = fillw(abs(d - 0.055) - 0.058, 0.32) * shockArc * p_heat;
  float shockHalo = EDGE * 0.9 * halo(max(d, 0.0), 0.28) * (0.35 + 0.65 * shockArc) * p_heat;
  float shockA = clamp(max(shockBand * 0.92, shockHalo), 0.0, 1.0);
  vec3 shockCol = mix(c0, c1, clamp(shockArc * 0.8 * (1.0 - smoothstep(0.0, 0.24, max(d, 0.0))), 0.0, 1.0));

  // Composite rock over shock halo so the crisp inked boulder silhouette reads clearly in every theme.
  float a = clamp(bodyA + shockA * (1.0 - bodyA), 0.0, 1.0) * edgeFade;
  vec3 col = (rockCol * bodyA + shockCol * shockA * (1.0 - bodyA)) / max(a / max(edgeFade, 1e-4), 1e-4);
  return vec4(col, a);
}`
  });
  var meteorCrater = defineShape({
    name: "meteor-crater",
    about: "A scorched impact crater with a craggy rim, sunken basin and radial molten cracks that cool and shrink shut.",
    params: {
      /** Outer crater radius in uv units. */
      radius: 0.78,
      /** Molten glow intensity 0..1.6, cooling down over time. */
      heat: 1.1,
      /** Overall shrink factor 0..1 so flat themes close solid without ghosting. */
      shrink: 1,
      /** Number of radial magma fissures branching from the core. */
      cracks: 7
    },
    glsl: `vec4 shape(vec2 uv) {
  float R = p_radius * clamp(p_shrink, 0.0, 1.0);
  if (R <= 0.004) return vec4(0.0);
  float r = length(uv);
  float edgeFade = (1.0 - smoothstep(0.84, 0.98, r));
  float s = fract(PLAY * 17.13) * 23.0;

  float a = atan(uv.y, uv.x);
  vec2 dir = vec2(cos(a), sin(a));
  float rimN = vnoise(dir * 3.1 + vec2(s, s * 0.5));
  float rimFine = vnoise(dir * 7.0 + vec2(s * 1.4 + 2.3, s * 0.9));
  float outerR = R * (0.86 + 0.18 * rimN + 0.07 * rimFine);
  float d = r - outerR;
  float bodyA = fill(d);

  // Radial crater profile: sunken scorched pit inside 0.6*R, raised rocky lip near 0.76..0.96*R.
  float rn = r / max(outerR, 0.001);
  float pit = smoothstep(0.54, 0.85, rn);
  float tex = fbm(uv * 5.0 + vec2(s + 3.1, s * 0.7));
  vec3 basin = c2 * (0.20 + 0.22 * tex);
  vec3 lip = c2 * (0.44 + 0.32 * tex);
  vec3 col = mix(basin, lip, pit);

  // Bold jagged radial magma cracks branching outward from the molten pit toward the crater rim.
  float warp = (vnoise(uv * 5.8 + vec2(s + 5.7, s)) - 0.5) * 0.65;
  float spoke = abs(sin((a + warp + s * 0.2) * max(3.0, p_cracks) * 0.5));
  float crackReach = (1.0 - smoothstep(0.22, 0.96, rn));
  float crackMask = (1.0 - smoothstep(0.04, 0.28, spoke)) * crackReach;

  // Inner molten ring + centre pool + radiating cracks, staying vivid while cooling with p_heat.
  float corePool = (1.0 - smoothstep(0.08, 0.62, rn));
  float rimGlow = (1.0 - smoothstep(0.0, 0.24, abs(rn - 0.72))) * 0.45;
  float glowAmt = clamp((corePool * 1.05 + crackMask * 1.05 + rimGlow) * p_heat, 0.0, 1.6);
  col = mix(col, c0, clamp(glowAmt * 0.95, 0.0, 1.0));
  col = mix(col, c1, clamp(pow(max(glowAmt - 0.38, 0.0), 1.3) * 0.95, 0.0, 1.0));
  col = inked(col, d);

  // Soft fiery heat glow hovering over the hot crater on soft-light themes.
  float heatHalo = EDGE * 0.72 * clamp(p_heat, 0.0, 1.3) * halo(max(d, 0.0), 0.2) * smoothstep(0.1, 0.5, p_shrink);
  float alpha = clamp(max(bodyA, heatHalo), 0.0, 1.0) * edgeFade;
  vec3 outCol = mix(c0, col, bodyA);
  return vec4(outCol, alpha);
}`
  });

  // shapes/warp.ts
  var ripple = defineShape({
    name: "ripple",
    about: "A ring that bends the picture behind it like a wave of glass. Animate radius outward and alpha down for a shockwave.",
    params: { radius: 1, width: 0.5, strength: 0.12 },
    warp: true,
    glsl: `vec2 warp(vec2 uv) {
  vec2 q = (uv - ANCHOR) * vec2(ASPECT, 1.0) / max(UNIT, 0.00001);
  float r = length(q);
  float x = (r - p_radius) / max(p_width, 0.001);
  float band = max(0.0, 1.0 - x * x);
  // Pushed outward on the leading half of the ring and pulled back on the trailing half: a crest passing through.
  float push = x * band * band * 3.5;
  return q / max(r, 0.0001) * push * p_strength * UNIT * 0.5;
}`
  });
  var haze = defineShape({
    name: "haze",
    about: "Heat shimmer: the picture wobbles inside a soft oval above the effect. For fire, exhaust, hot ground, mirages.",
    params: { width: 1.2, height: 1.6, lift: 0.8, amount: 0.05, grain: 0.45, rise: 1.4 },
    warp: true,
    glsl: `vec2 warp(vec2 uv) {
  vec2 q = (uv - ANCHOR) * vec2(ASPECT, 1.0) / max(UNIT, 0.00001) - vec2(0.0, p_lift);
  float mask = halo(length(q / vec2(max(p_width, 0.001), max(p_height, 0.001))), 1.0);
  if (mask <= 0.0) return vec2(0.0);
  vec2 at = q / max(p_grain, 0.01) - vec2(0.0, T * p_rise) + PLAY * 37.0;
  vec2 wobble = vec2(vnoise(at), vnoise(at + vec2(19.7, 7.3))) - 0.5;
  // Mostly sideways, as hot air looks; strongest low down, fading as it rises.
  return wobble * vec2(2.0, 0.8) * mask * p_amount * UNIT * 0.5;
}`
  });

  // effects/cosmic/meteor.ts
  var DURATION = 2.3;
  var UP2 = Math.PI / 2;
  var RING_ROOM = 1.2;
  var cooling2 = (p) => {
    p.glow *= (1 - p.u) * (1 - p.u);
  };
  function make(fx, calm) {
    const S = fx.p.size * Math.sqrt(fx.intensity);
    const n = fx.intensity;
    const hit = fx.p.fallTime;
    const rad = fx.p.angle * Math.PI / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const soft = fx.look.edge > 0.2;
    const pixel = fx.look.theme.pixel > 0;
    const puffScale = S / Math.sqrt(fx.look.chunk);
    const smokeAlpha = soft ? 0.62 : 1;
    const soot = (name) => fx.recoloured(name) ? "primary" : "dark";
    const dropDist = 4.15 * Math.pow(S, 0.5);
    const startX = -sinA * dropDist;
    const startY = cosA * dropDist;
    const travel = (u) => 0.18 * u + 0.82 * u * u;
    const meteorPos = (u) => {
      const k = 1 - travel(u);
      return [startX * k, startY * k];
    };
    const backX = -sinA;
    const backY = cosA;
    const backAngle = Math.atan2(backY, backX);
    const perpX = cosA;
    const perpY = sinA;
    const craterDur = Math.max(0.85, Math.min(1.55, fx.duration - hit - 0.12));
    const targetSize = 1.65 * S;
    fx.shape(meteorTarget, {
      name: "warning",
      space: "ground",
      dur: hit,
      size: targetSize,
      color: "primary",
      color2: "core",
      color3: "secondary",
      glow: 0.85,
      alpha: keys([0, 0.45], [0.06, 0.96], [0.95, 1], [1, 0]),
      p: {
        outer: 0.74,
        fill: ramp(0.1, 1, ease.in),
        width: (u) => (0.052 + (calm ? 0 : 0.018 * u)) * Math.sqrt(fx.look.chunk),
        pool: soft ? 0.16 : 0
      }
    });
    const craterSize = 1.58 * S * (0.84 + 0.16 * fx.p.craterHeat);
    const craterShrink = keys([0, 0.35], [0.05, 1], [0.78, 1], [1, 0]);
    const craterGlow = (u) => fx.p.craterHeat * 1.18 * Math.max(0, 1 - Math.pow(u, 1.45));
    fx.shape(meteorCrater, {
      name: "crater",
      space: "ground",
      at: hit,
      dur: craterDur,
      size: craterSize,
      color: "primary",
      color2: "core",
      color3: "secondary",
      glow: 0.62,
      alpha: soft ? keys([0, 0], [0.04, 1], [0.74, 0.95], [1, 0]) : keys([0, 0], [0.03, 1], [0.95, 1], [1, 0]),
      p: { radius: 0.78, heat: craterGlow, shrink: craterShrink, cracks: 7 }
    });
    if (soft) {
      fx.shape(glow, {
        name: "crater",
        space: "ground",
        at: hit,
        dur: craterDur * 0.88,
        size: craterSize * 1.08,
        color: "secondary",
        color2: "primary",
        glow: 1,
        alpha: (u) => Math.min(0.85, 0.48 * fx.p.craterHeat) * keys([0, 0], [0.08, 1], [0.65, 0.6], [1, 0])(u),
        p: { radius: 0.86, power: 1.7 }
      });
    }
    const waveR = fx.p.shockwave * S;
    fx.shape(ring, calm ? {
      name: "shockwave",
      space: "ground",
      at: hit + 0.02,
      dur: 0.52,
      size: waveR * 0.92 * RING_ROOM,
      color: "primary",
      color2: "core",
      alpha: soft ? keys([0, 0], [0.22, 0.65], [1, 0]) : keys([0, 0.9], [0.85, 0.9], [1, 0]),
      glow: 0.75,
      p: {
        radius: ramp(0.2 / RING_ROOM, 0.88 / RING_ROOM, ease.out),
        width: ramp(0.13 / RING_ROOM, soft ? 0.025 / RING_ROOM : 0.065 / RING_ROOM, ease.out),
        bloom: 0.7
      }
    } : {
      name: "shockwave",
      space: "ground",
      at: hit,
      dur: 0.28,
      size: waveR * RING_ROOM,
      color: "primary",
      color2: "core",
      alpha: soft ? fall(0.24, ease.out) : keys([0, 1], [0.85, 1], [1, 0]),
      glow: 0.88,
      p: {
        radius: ramp(0.16 / RING_ROOM, 0.88 / RING_ROOM, ease.outCubic),
        width: ramp(0.18 / RING_ROOM, soft ? 0.028 / RING_ROOM : 0.075 / RING_ROOM, ease.out),
        bloom: 0.75
      }
    });
    fx.sprites({
      name: "shockwave",
      space: "ground",
      sprite: "puff",
      at: hit + 0.01,
      count: (calm ? 12 : 20) * n,
      emit: 0.04,
      life: [0.36, 0.56],
      from: { shape: "ring", r: 0.42 * S },
      speed: calm ? [1.3 * waveR * 0.6, 2 * waveR * 0.6] : [2.1 * waveR * 0.78, 3.2 * waveR * 0.78],
      drag: 3.1,
      size: [0.3 * puffScale, 0.52 * puffScale],
      sizeOver: keys([0, 0.45], [0.3, 1.2], [0.75, 1.1], [1, 0]),
      rot: [0, TAU],
      spin: [-1.5, 1.5],
      color: ["primary", "secondary", soot("shockwave")],
      alpha: soft ? 0.78 : 1,
      alphaOver: fade(0.06, 0.42),
      glow: 0.25,
      each: cooling2
    });
    if (!calm) {
      fx.post(ripple, {
        name: "shockwave",
        anchored: true,
        at: hit + 0.01,
        dur: 0.44,
        alpha: fall(0.28, ease.out),
        fallback: "none",
        p: { radius: ramp(0.25 * S, waveR * 1.05, ease.outCubic), width: ramp(0.35 * S, 0.58 * S), strength: 0.16 * S }
      });
    }
    const tailSpan = 0.82 * fx.p.tailLength;
    const tailW = 0.94 * S;
    const rockSize = 0.74 * S;
    const shed = (spec) => {
      const steps = Math.min(12, spec.count);
      for (let i = 0; i < steps; i += 1) {
        const emit2 = spec.emit / steps;
        const at2 = i * emit2;
        const count2 = Math.round((i + 1) * spec.count / steps) - Math.round(i * spec.count / steps);
        fx.sprites({
          ...spec,
          at: at2,
          emit: emit2,
          count: count2,
          from: { shape: "disc", r: 0.22 * S, at: meteorPos((at2 + 0.5 * emit2) / hit) }
        });
      }
    };
    const trailSmoke = fx.p.smoke > 0 ? Math.max(1, Math.round(fx.p.smoke * 0.48 * n)) : 0;
    if (trailSmoke > 0) {
      shed({
        name: "smoke",
        sprite: "puff",
        count: trailSmoke,
        emit: hit * 0.92,
        life: [0.36, 0.62],
        dir: backAngle,
        spread: 0.85,
        speed: [0.42 * S, 1.2 * S],
        drag: 2.2,
        gravity: -1.2 * S,
        size: [0.26 * puffScale, 0.44 * puffScale],
        sizeOver: keys([0, 0.55], [0.35, 1.25], [0.75, 1.25], [1, 0]),
        rot: [0, TAU],
        spin: [-1.2, 1.2],
        wobble: { amp: 0.08, freq: 1.8 },
        color: ["secondary", soot("smoke"), soot("smoke")],
        alpha: smokeAlpha,
        alphaOver: fade(0.1, 0.4),
        glow: 0.12
      });
    }
    const tailDur = hit + 0.025;
    fx.ribbon({
      name: "tail",
      dur: tailDur,
      segments: 24,
      glow: 0.92,
      color: ["secondary", "primary", "core"],
      width: (u) => {
        const f = Math.min(1, u * tailDur / hit);
        const shrink = u > hit / tailDur ? 1 - (u - hit / tailDur) / (0.025 / tailDur) : 1;
        return tailW * (0.55 + 0.45 * ease.out(f)) * Math.max(0, shrink);
      },
      taper: (s) => Math.pow(s, 1.2) * (1 - 0.14 * Math.max(0, (s - 0.85) / 0.15)),
      alpha: keys([0, 0.65], [0.07, 0.98], [0.9, 1], [1, 0]),
      path: (s, u) => {
        const tNow = Math.min(1, u * tailDur / hit);
        const headDist = 1 - travel(tNow);
        const tailLen = tailSpan * Math.min(1, 0.52 + 0.72 * tNow);
        const along = Math.min(1.12, headDist + (1 - s) * tailLen);
        const flutter = calm ? 0 : Math.sin(s * 12 - u * 28) * 0.09 * S * (1 - s);
        return [startX * along + perpX * flutter, startY * along + perpY * flutter];
      }
    });
    const coreTailDur = hit + 0.02;
    fx.ribbon({
      name: "tail",
      dur: coreTailDur,
      segments: 16,
      glow: 1,
      color: ["primary", "core", "core"],
      width: (u) => {
        const f = Math.min(1, u * coreTailDur / hit);
        const shrink = u > hit / coreTailDur ? 1 - (u - hit / coreTailDur) / (0.02 / coreTailDur) : 1;
        return tailW * 0.45 * (0.6 + 0.4 * f) * Math.max(0, shrink);
      },
      taper: (s) => Math.pow(s, 1.6),
      alpha: keys([0, 0.7], [0.07, 1], [0.9, 1], [1, 0]),
      path: (s, u) => {
        const tNow = Math.min(1, u * coreTailDur / hit);
        const headDist = 1 - travel(tNow);
        const tailLen = tailSpan * 0.66 * Math.min(1, 0.52 + 0.72 * tNow);
        const along = Math.min(1.08, headDist + (1 - s) * tailLen);
        return [startX * along, startY * along];
      }
    });
    const trailSparks = Math.round(18 * fx.p.tailLength * n);
    if (trailSparks > 0) {
      shed({
        name: "tail",
        sprite: "spark",
        count: trailSparks,
        emit: hit * 0.94,
        life: [0.18 * fx.p.tailLength + 0.08, 0.34 * fx.p.tailLength + 0.14],
        dir: backAngle,
        spread: 0.75,
        speed: [1 * S, 2.8 * S],
        drag: 2.5,
        gravity: -1 * S,
        size: [0.055 * S, 0.095 * S],
        aspect: [2.4, 4.4],
        sizeOver: fall(0.25),
        alphaOver: fade(0.08, 0.45),
        color: ["core", "primary", "secondary"],
        glow: 1
      });
    }
    if (soft) {
      fx.shape(glow, {
        name: "meteor",
        dur: hit,
        pos: meteorPos,
        size: rockSize * 1.45,
        color: "primary",
        color2: "core",
        glow: 1,
        alpha: keys([0, 0.45], [0.08, 0.8], [0.95, 0.92], [1, 0]),
        p: { radius: 0.9, power: 1.8 }
      });
    }
    const spinDir = fx.rand.sign();
    fx.shape(meteorRock, {
      name: "meteor",
      dur: hit,
      pos: meteorPos,
      size: (u) => rockSize * (0.76 + 0.28 * ease.out(u)),
      rot: rad,
      color: "primary",
      color2: "core",
      color3: "secondary",
      glow: 0.78,
      alpha: keys([0, 0.65], [0.05, 1], [0.96, 1], [1, 0]),
      p: {
        radius: 0.5,
        spin: calm ? 0.3 : ramp(0, spinDir * 2.8),
        rough: 0.24,
        cracks: 1.05,
        heat: ramp(0.85, 1.4, ease.in)
      }
    });
    fx.sprites({
      name: "blast",
      sprite: "puff",
      at: hit,
      count: 18 * n,
      emit: calm ? 0.1 : 0.04,
      life: [0.36, 0.58],
      from: { shape: "disc", r: 0.36 * S, at: [0, 0.14 * S] },
      dir: UP2,
      spread: 2.35,
      speed: calm ? [1.1 * S, 2.4 * S] : [2.1 * S, 4.6 * S],
      drag: calm ? 2.8 : 4.2,
      gravity: -1.6 * S,
      size: [0.46 * puffScale, 0.76 * puffScale],
      sizeOver: calm ? keys([0, 0.45], [0.3, 1.2], [0.75, 1.05], [1, 0]) : keys([0, 0.4], [0.22, 1.26], [0.72, 1.05], [1, 0]),
      rot: [0, TAU],
      color: ["core", "core", "primary", "secondary", soot("blast")],
      alphaOver: calm ? keys([0, 0], [0.22, 0.95], [0.6, 0.8], [1, 0]) : keys([0, 1], [0.55, 0.88], [1, 0]),
      glow: 0.9,
      each: cooling2
    });
    if (!calm) {
      fx.shape(burst, {
        name: "blast",
        at: hit,
        dur: 0.16,
        pos: [0, 0.14 * S],
        size: ramp(1.15 * S, 2.35 * S, ease.outExpo),
        rot: fx.rand.angle(),
        color: "primary",
        color2: "core",
        alpha: soft ? fall(0.35) : keys([0, 1], [0.72, 1], [1, 0]),
        glow: 0.92,
        p: { radius: ramp(0.88, soft ? 0.7 : 0.06, ease.in), spikes: 10, sharp: 1.75, inner: ramp(0.38, 0.12), jitter: 0.55 }
      });
      fx.shape(disc, {
        name: "blast",
        at: hit,
        dur: 0.1,
        pos: [0, 0.1 * S],
        size: ramp(0.58 * S, 1.15 * S, ease.outExpo),
        color: "core",
        color2: "core",
        alpha: soft ? fall(0.35) : keys([0, 1], [0.65, 1], [1, 0]),
        glow: 1,
        p: { radius: ramp(0.75, soft ? 0.5 : 0.05, ease.in), bloom: 0.55 }
      });
      if (soft) {
        fx.shape(glow, {
          name: "blast",
          at: hit,
          dur: 0.15,
          pos: [0, 0.12 * S],
          size: ramp(1.3 * S, 2.2 * S, ease.outExpo),
          color: "primary",
          color2: "core",
          alpha: fall(0.22),
          glow: 1,
          p: { radius: 0.88, power: 1.8 }
        });
      }
    }
    fx.sprites({
      name: "blast",
      sprite: "spark",
      at: hit,
      count: (calm ? 9 : 18) * n,
      emit: 0.03,
      life: [0.36, 0.68],
      from: { shape: "disc", r: 0.3 * S },
      dir: UP2,
      spread: 2.1,
      speed: calm ? [2.2 * S, 4 * S] : [4.6 * S, 8.6 * S],
      drag: 2.3,
      gravity: (calm ? 5.5 : 10.5) * S,
      size: [0.06 * S, 0.105 * S],
      aspect: [2.5, 4.4],
      sizeOver: fall(0.35),
      alphaOver: fall(0.45),
      color: ["core", "primary", "secondary"],
      glow: 1
    });
    if (fx.p.chunks > 0) {
      fx.sprites({
        name: "chunks",
        sprite: "shard",
        at: hit + 0.03,
        count: fx.p.chunks * n,
        emit: 0.04,
        life: [0.52, 0.9],
        from: { shape: "ring", r: 0.35 * S, at: [0, 0.1 * S] },
        dir: UP2,
        spread: 1.72,
        speed: calm ? [2.6 * S, 4.8 * S] : [5.2 * S, 9.4 * S],
        drag: 1.2,
        gravity: (calm ? 6.5 : 13.5) * S,
        size: [0.13 * S, 0.24 * S],
        aspect: [1.15, 1.7],
        rot: [0, TAU],
        spin: [-7, 7],
        sizeOver: keys([0, 0.72], [0.1, 1], [0.76, 0.9], [1, 0]),
        alphaOver: fall(0.68),
        color: ["core", "primary", "secondary", "secondary"],
        glow: 0.65,
        each: cooling2
      });
    }
    const emberCount = Math.round((10 + 12 * fx.p.craterHeat) * n);
    if (emberCount > 0) {
      const emberEmit = Math.max(0.25, craterDur - 0.65);
      fx.sprites({
        name: "crater",
        sprite: "mote",
        at: hit + 0.08,
        count: emberCount,
        emit: emberEmit,
        life: [0.42, 0.64],
        from: { shape: "disc", r: 0.85 * S },
        dir: UP2,
        spread: 1.05,
        speed: [0.45 * S, 1.25 * S],
        drag: 1,
        gravity: -2 * S,
        size: [0.06 * S, 0.11 * S],
        sizeOver: bump(0.22),
        alphaOver: fade(0.1, 0.42),
        wobble: { amp: 0.11, freq: 2.2 },
        color: ["core", "primary", "secondary"],
        glow: 1
      });
    }
    const craterSmoke = fx.p.smoke * 0.75 * n;
    if (craterSmoke > 0) {
      const smokeEmit = Math.max(0.25, craterDur - 0.7);
      fx.sprites({
        name: "smoke",
        sprite: "puff",
        at: hit + 0.16,
        count: craterSmoke,
        emit: smokeEmit,
        life: [0.48, 0.68],
        from: { shape: "ring", r: 0.62 * S, at: [0, 0.24 * S] },
        dir: UP2,
        spread: 0.78,
        speed: [0.55 * S, 1.35 * S],
        drag: 0.9,
        gravity: -2.1 * S,
        size: [0.28 * puffScale, 0.48 * puffScale],
        sizeOver: keys([0, 0.55], [0.3, 1.25], [0.75, 1.2], [1, 0]),
        rot: [0, TAU],
        spin: [-0.8, 0.8],
        wobble: { amp: 0.12, freq: 1.5 },
        color: ["secondary", soot("smoke"), soot("smoke")],
        alpha: smokeAlpha,
        alphaOver: fade(0.12, 0.38),
        glow: 0.15
      });
    }
    fx.light({
      name: "blast",
      at: hit,
      dur: Math.min(1.15, craterDur),
      pos: [0, 0.28 * S],
      color: "primary",
      radius: 6.5 * S,
      intensity: calm ? keys([0, 0], [0.14, 1.4], [0.5, 0.65], [1, 0]) : keys([0, 3], [0.09, 2.2], [0.38, 1.05], [1, 0])
    });
    fx.feel(calm ? { at: hit, hitstop: 50 } : { at: hit, shake: 0.74, hitstop: 70, zoom: 0.06 });
    fx.sound("whoosh", { at: 0, pitch: 0.78, volume: 0.7 });
    fx.sound("explosion", { at: hit, pitch: 0.85, volume: 1 });
    fx.sound("heavy", { at: hit + 0.02, pitch: 0.72, volume: 0.85 });
  }
  var meteor_default = defineEffect({
    id: "cosmic.meteor",
    title: "Meteor strike",
    category: "cosmic",
    use: "A burning meteor streaks from the sky onto a telegraphed floor target, slams down in a fiery blast of debris, and leaves a glowing smoking crater. Play it at the impact point.",
    find: {
      en: ["meteor", "meteor strike", "meteorite", "asteroid", "comet", "sky fall", "orbital impact", "fireball strike", "crater"],
      zh: ["\u9668\u77F3", "\u6D41\u661F\u5760\u843D", "\u5929\u964D\u9668\u77F3", "\u5F57\u661F\u649E\u51FB", "\u9668\u77F3\u5751"]
    },
    events: ["explode.large"],
    timing: "once",
    duration: DURATION,
    extent: 4.1,
    // Holds size 1.8 and shockwave 3.4 together (and angle up to 45 deg).
    extentMax: 8.6,
    center: [0, 1.1],
    elemental: true,
    needs: ["scene-image"],
    params: {
      size: { default: 1, min: 0.5, max: 1.8, about: "Overall scale of the meteor, impact burst, shockwave and crater; 1 is a crater about two units across." },
      angle: { default: 28, min: -45, max: 45, about: "Entry angle in degrees from straight down; positive streaks in from upper left, negative from upper right." },
      fallTime: { default: 0.6, min: 0.35, max: 1, about: "Seconds the meteor takes to streak down while the warning ring fills before impact." },
      tailLength: { default: 1, min: 0.35, max: 1.8, about: "Length of the fiery tail ribbon and trailing spark wake behind the falling rock." },
      chunks: { default: 16, min: 0, max: 36, about: "How many glowing rock chunks are flung upward on impact, 0 for none." },
      shockwave: { default: 2.5, min: 1.2, max: 3.4, about: "Radius the ground shockwave and dust ring expand to at size 1, in units." },
      craterHeat: { default: 1, min: 0.25, max: 2, about: "How brightly and widely the impact crater glows and throws up embers before cooling." },
      smoke: { default: 18, min: 0, max: 38, about: "How many smoke puffs trail the falling rock and rise from the glowing crater, 0 for none." }
    },
    variants: {
      comet: {
        about: "An icy blue comet streaking in at a sharp angle with a long frost tail, crystal shards and light mist.",
        colors: ["#5ce1ff", "#1b4fd6", "#e6fbff"],
        shapes: { shard: "diamond" },
        params: { angle: 38, tailLength: 1.7, smoke: 4, craterHeat: 0.7 }
      },
      asteroid: {
        about: "A massive planet-killer boulder with a slower fall, huge shockwave, heavy debris rain and thick smoke.",
        scale: 1.2,
        shake: 1.6,
        params: { size: 1.45, fallTime: 0.88, angle: 16, chunks: 32, shockwave: 3.2, smoke: 32 }
      },
      arcane: {
        about: "A violet void-star strike dropping steeply with a blazing plasma tail, bright crater and no smoke.",
        colors: ["#b85cff", "#4815a8", "#f0d6ff"],
        params: { angle: 12, fallTime: 0.45, tailLength: 1.5, chunks: 10, craterHeat: 1.75 },
        parts: { smoke: { off: true } }
      },
      toxic: {
        about: "A corrosive blight meteor that bursts into green fire and leaves a heavily smoking acid crater.",
        colors: { primary: "#8aff3b", secondary: "#2d7a16", accent: "#d9ff70", core: "#f4ffd6", dark: "#273d1c" },
        params: { chunks: 6, craterHeat: 1.8, smoke: 34, shockwave: 2.9 }
      },
      barrage: {
        about: "A small, fast meteorette for rapid meteor showers, with a quick fall and lighter shake.",
        speed: 1.35,
        shake: 0.5,
        params: { size: 0.55, fallTime: 0.4, angle: 34, chunks: 10, smoke: 8 }
      }
    },
    build(fx) {
      make(fx, false);
    },
    reduced(fx) {
      make(fx, true);
    }
  });

  // shapes/star-trails.ts
  var starTrailField = defineShape({
    name: "star-trail-field",
    about: "Concentric arcs of star streaks circling a centre, each with a bright star head.",
    params: { rings: 6, inner: 0.42, outer: 0.64, sweep: 1.8, width: 0.016, spin: 1, phase: 0, taper: 1.5 },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float ang = atan(uv.y, uv.x + 0.000001) - p_spin * T + p_phase;
  float soft = smoothstep(0.20, 0.24, EDGE);
  float flatBoost = 1.0 + 0.55 * (1.0 - soft);
  vec3 prem = vec3(0.0);
  float alpha = 0.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    if (fi < p_rings) {
      float h1 = hash21(vec2(fi * 7.31 + 1.7, PLAY * 43.1 + 0.7));
      float h2 = hash21(vec2(fi * 3.17 + 9.2, PLAY * 17.3 + 2.0));
      float h3 = hash21(vec2(fi * 5.53 + 4.1, PLAY * 29.7 + 3.0));
      float slot = (fi + 0.14 + 0.72 * h1) / max(p_rings, 1.0);
      float rr = mix(p_inner, p_outer, clamp(slot, 0.0, 1.0));
      float L = min(p_sweep * (0.76 + 0.48 * h3), 3.05);
      float a0 = h2 * 6.2831853;
      float rel = mod(ang - a0 + 3.14159265, 6.2831853) - 3.14159265;
      float s = clamp((rel + L) / max(L, 0.001), 0.0, 1.0);
      float inArc = step(rel, 0.0) * step(-L, rel);
      float fadeS = 0.1 + 0.9 * pow(max(s, 0.0001), p_taper);
      float w = p_width * (0.72 + 0.56 * h1) * flatBoost;
      float wl = mix(w * (0.55 + 0.45 * fadeS), w, soft);
      float dr = r - rr;
      float line = stroke(dr, wl) * mix(inArc * step(0.12, s), inArc * fadeS, soft);
      float glow = EDGE * 0.22 * fadeS * halo(max(abs(dr) - wl, 0.0), w * 1.5 + 0.008);
      vec2 hd = vec2(dr, rel * max(rr, 0.08));
      float hlen = length(hd);
      float dotR = w * mix(1.7, 1.9, soft);
      float headBody = fill(hlen - dotR);
      float headGlow = EDGE * 0.6 * halo(max(hlen - dotR, 0.0), dotR * 1.8);
      float head = max(headBody, headGlow);
      float level = mix(1.0, 0.72 + 0.28 * h3, soft);
      float cov = clamp(max(max(line, glow), head) * level, 0.0, 1.0);
      vec3 col = mix(c2, c1, smoothstep(0.16, 0.6, s));
      col = mix(col, c0, smoothstep(0.78, 0.97, s));
      col = mix(col, c0, clamp(headBody, 0.0, 1.0) * 0.9);
      prem = prem * (1.0 - cov) + col * cov;
      alpha = alpha * (1.0 - cov) + cov;
    }
  }
  return vec4(prem / max(alpha, 0.0001), clamp(alpha, 0.0, 1.0));
}`
  });
  var northStar = defineShape({
    name: "north-star",
    about: "A fixed pole star with a hot core, four long rays, four short diagonal rays and a soft corona.",
    params: { core: 0.13, rays: 0.62, diag: 0.5, halo: 0.9 },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float a = atan(uv.y, uv.x + 0.000001);
  float longRay = pow(abs(cos(2.0 * a)), 12.0);
  float diagRay = pow(abs(cos(2.0 * a + 1.5707963)), 16.0);
  float reach = p_core + p_rays * max(longRay, p_diag * diagRay);
  float d = r - reach;
  float body = fill(d);
  float corona = EDGE * (0.85 * halo(max(r - p_core * 0.6, 0.0), p_halo) + 0.32 * halo(max(d, 0.0), 0.1));
  float coreMix = smoothstep(p_core * 1.25, p_core * 0.35, r);
  float tip = smoothstep(0.35, 1.0, clamp((r - p_core) / max(p_rays, 0.001), 0.0, 1.0));
  vec3 col = mix(c1, c0, coreMix);
  col = mix(col, c2, tip * (1.0 - coreMix) * 0.85);
  col = mix(col, c2, clamp(corona, 0.0, 1.0) * (1.0 - body) * 0.8);
  return vec4(inked(col, d), clamp(max(body, corona), 0.0, 1.0));
}`
  });

  // effects/cosmic/star-trails.ts
  var DURATION2 = 6;
  var RELEASE = 0.8;
  function buildStarTrails(fx) {
    const { count: count2, radius, length, width, spin, taper, flare, dust, glints } = fx.p;
    const calm = fx.reduced;
    const phase2 = fx.rand.range(0, TAU);
    const omega = spin * (calm ? 0.06 : 1) * TAU / DURATION2;
    const n = Math.round(count2);
    const baseW = 0.046 * width / radius;
    const closeSize = keys([0, 1], [0.45, 0.88], [1, 0]);
    const orbit = [omega * 0.96, omega * 1.04];
    const starSize = 1.05 * flare * (0.92 + 0.16 * fx.look.chunk);
    fx.shape(northStar, {
      name: "poleStar",
      space: "ground",
      size: starSize,
      color: "core",
      color2: "primary",
      color3: "accent",
      glow: 0.9,
      p: { core: 0.13, rays: (u) => 0.62 * (1 + 0.045 * Math.sin(TAU * u)), diag: 0.5, halo: 0.9 },
      close: { size: closeSize }
    });
    fx.shape(starTrailField, {
      name: "trails",
      space: "ground",
      size: radius,
      color: "secondary",
      color2: "primary",
      color3: "primary",
      glow: 0.32,
      p: { rings: n, inner: 0.44, outer: 0.64, sweep: length, width: baseW, spin: omega, phase: phase2, taper },
      close: { size: closeSize }
    });
    fx.shape(starTrailField, {
      name: "trails",
      space: "ground",
      size: radius,
      color: "core",
      color2: "accent",
      color3: "secondary",
      glow: 0.35,
      p: { rings: n, inner: 0.68, outer: 0.9, sweep: length, width: baseW, spin: omega, phase: phase2, taper },
      close: { size: closeSize }
    });
    const span = radius * 1.24;
    const dustRate = dust / 0.75 * fx.intensity;
    fx.field({
      name: "starDust",
      sprite: "mote",
      rate: dustRate,
      life: [0.5, 1],
      from: { shape: "box", w: span, h: span, at: [0, 0] },
      from3d: { shape: "box", at: [0, 0, 0], w: span, h: span, d: radius * 0.55 },
      dir: 0,
      spread: 0,
      size: [0.03, 0.065],
      sizeOver: (u) => 0.68 + 0.32 * Math.sin(Math.PI * u),
      alphaOver: fade(0.25, 0.35),
      color: ["secondary", "accent", "core"],
      glow: 0.85,
      orbit,
      close: { size: keys([0, 1], [1, 0]) }
    });
    const glintRate = glints / 0.75 * fx.intensity;
    fx.field({
      name: "glints",
      sprite: "flare",
      rate: glintRate,
      life: [0.5, 1],
      from: { shape: "disc", r: radius * 0.78 },
      from3d: { shape: "sphere", at: [0, 0, 0], r: radius * 0.78 },
      dir: 0,
      spread: 0,
      size: [0.07, 0.16],
      sizeOver: (u) => 0.72 + 0.28 * Math.sin(Math.PI * u),
      alphaOver: fade(0.22, 0.3),
      color: ["accent", "core"],
      glow: 1,
      orbit,
      close: { size: keys([0, 1], [1, 0]) }
    });
    fx.sound("shimmer", { loop: true, pitch: 0.6, volume: 0.18 });
  }
  var star_trails_default = defineEffect({
    id: "cosmic.star-trails",
    title: "Star trails",
    category: "cosmic",
    use: "Play it over a night-sky spot or an observatory floor: concentric star streaks sweep slowly around a fixed pole star.",
    find: {
      en: ["star trails", "north star trails", "stars circling the pole", "polar star trails", "pole star", "concentric star streaks", "long exposure stars"],
      zh: ["\u661F\u8F68", "\u5317\u6781\u661F", "\u540C\u5FC3\u661F\u8F68", "\u73AF\u7ED5\u5317\u6781\u661F\u7684\u661F\u8F68", "\u957F\u66DD\u5149\u661F\u8F68"]
    },
    events: ["ambient.fireflies", "objective"],
    timing: "loop",
    duration: DURATION2,
    release: RELEASE,
    extent: 2.8,
    extentMax: 3.2,
    elemental: true,
    kind: "trail",
    objects: [],
    params: {
      count: { default: 6, min: 2, max: 8, about: "How many star trails lie in each of the inner and outer bands." },
      radius: { default: 2.55, min: 1.8, max: 3, about: "Radius of the outermost star trail in units." },
      length: { default: 1.75, min: 0.6, max: 2.5, about: "Angular reach of each trail in radians: a short dash or a long arc." },
      width: { default: 1, min: 0.55, max: 1.7, about: "Thickness of each trail streak relative to the usual line." },
      spin: { default: 1, min: 0.35, max: 1.5, about: "Laps each trail sweeps around the pole star in one cycle." },
      taper: { default: 1.5, min: 0.6, max: 2.8, about: "How quickly each trail fades toward its tail: a steady tail or a sharp point." },
      flare: { default: 1, min: 0.75, max: 1.6, about: "Size of the fixed pole star at the centre, relative to the usual star." },
      dust: { default: 54, min: 12, max: 140, about: "How many faint specks of star dust sparkle in the volume around the trails." },
      glints: { default: 12, min: 4, max: 30, about: "How many bright twinkling flare stars join the dust." }
    },
    variants: {
      shortExposure: {
        about: "A quick exposure: many short, crisp star streaks in both bands.",
        params: { length: 0.7, count: 8, width: 0.85, taper: 2.4 }
      },
      longExposure: {
        about: "A long exposure: a few broad arcs sweeping far around the pole star.",
        params: { length: 2.5, count: 4, width: 1.35, spin: 0.6, taper: 1 }
      },
      violetNight: {
        about: "A violet nebula night with dense sparkling dust and a larger pole star.",
        colors: ["#9d7bff", "#4b2bd8", "#ff5fd2", "#fff2ff"],
        params: { dust: 110, glints: 26, flare: 1.35 }
      },
      slowDrift: {
        about: "A slow, calm turning sky with long soft arcs and fewer glints.",
        speed: 0.45,
        params: { length: 2.2, taper: 1.1, spin: 0.6, glints: 6 }
      }
    },
    build: buildStarTrails,
    reduced: buildStarTrails
  });

  // shapes/rock.ts
  var boulder = defineShape({
    name: "rock-boulder",
    about: "A jagged six-faceted boulder shaded across c0 (body), c1 (shadow and cracks) and c2 (lit bevel ridge).",
    params: { seed: 0, jagged: 0.6, squash: 0.82, cracks: 0.65, glow: 0.35 },
    glsl: `vec4 shape(vec2 uv) {
  float sq = max(p_squash, 0.6);
  vec2 q = vec2(uv.x, uv.y / sq);
  float sd = mod(p_seed, 17.0);
  float d = -1.5;
  float sec = 6.2831853 / 6.0;
  float jag = clamp(p_jagged, 0.1, 1.0);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float h1 = hash21(vec2(fi + 1.37, sd + 0.41));
    float h2 = hash21(vec2(fi + 7.91, sd + 2.73));
    float ang = fi * sec + (h1 - 0.5) * 0.58 * jag;
    float rad = 0.66 - 0.21 * jag * h2;
    vec2 n = vec2(cos(ang), sin(ang));
    float plane = dot(q, n) - rad;
    float k = mix(0.10, 0.038, jag);
    float h = clamp(0.5 + 0.5 * (plane - d) / k, 0.0, 1.0);
    d = mix(d, plane, h) + k * h * (1.0 - h);
  }
  float ang0 = atan(q.y, q.x);
  d += 0.024 * jag * sin(ang0 * 3.0 + sd * 3.14159);

  float softF = mix(0.018, 0.085, EDGE);
  // Two intersecting stone facet planes give a crisp chiseled 3D rock silhouette.
  float topFace = dot(q, vec2(-0.50, 0.86)) + 0.14 * jag * sin(q.x * 4.8 - q.y * 3.6 + sd * 2.3);
  float sideFace = dot(q, vec2(0.82, -0.57)) + 0.11 * jag * cos(q.x * 4.2 + q.y * 4.7 + sd * 1.7);

  // Three-tone chiseled planes: shadowed underside/side (c1), mid stone body (c0), crisp lit crown ridge (c2).
  float shadowMask = max(smoothstep(0.02 + softF, -0.14 - softF, topFace), smoothstep(0.16 - softF, 0.34 + softF, sideFace) * 0.85);
  vec3 col = mix(c0, c1, shadowMask);
  float hiCrown = smoothstep(0.18 - softF, 0.30 + softF, topFace);
  float rimBevel = smoothstep(-0.18, -0.02, d) * smoothstep(0.02, 0.24, topFace);
  float hiWeight = clamp(hiCrown * 0.82 + rimBevel * 0.44, 0.0, 0.92);
  // Crisp step on flat themes keeps contrasting primary/accent roles clean without muddy mid-blend.
  float hiClean = mix(step(0.38, hiWeight), hiWeight, EDGE);
  col = mix(col, c2, hiClean);

  // Chisel fracture line (c1) with a crisp caught-light bevel lip (c2).
  float wv = sin(q.x * 5.0 + q.y * 3.2 + sd * 4.1) + 0.45 * cos(q.y * 5.8 - q.x * 2.8 + sd * 1.9);
  float inside = (1.0 - smoothstep(-0.12, -0.02, d));
  float crack = (1.0 - smoothstep(0.045, 0.135, abs(wv))) * p_cracks * inside;
  float lip = (1.0 - smoothstep(0.03, 0.095, abs(wv - 0.16))) * p_cracks * inside;
  col = mix(col, c1, crack * 0.85);
  col = mix(col, c2, lip * 0.62);

  // Smooth subtle mineral rim light on soft themes only; flat themes stay crisp solid inked stone.
  float rimGlow = EDGE * 0.22 * p_glow * halo(max(d, 0.0), 0.09);
  float body = fill(d);
  float alpha = max(body, rimGlow);
  vec3 outCol = mix(mix(c0, c2, 0.5), inked(col, d), smoothstep(0.0, 0.65, body));
  return vec4(outCol, alpha);
}`
  });

  // shapes/solid.ts
  var solidRing = defineShape({
    name: "solid-ring",
    about: "A solid circle line: c0 outer half, c1 inner half. radius and width are fractions of the quad half-size; under about 1.5 pixels wide it is gone.",
    params: { radius: 0.8, width: 0.1 },
    glsl: `vec4 shape(vec2 uv) {
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  float r = length(uv) - p_radius;
  float w = p_width * 0.5;
  float d = abs(r) - w;
  // The ink outline is a fixed share of the quad: on a thin band it would be all ink, a dark hairline. Scaling the
  // distance keeps the ink to a sliver of the band as it thins.
  float inkD = d * max(1.0, 0.12 / max(w, 1e-4));
  return vec4(inked(mix(c1, c0, step(0.0, r)), inkD), stroke(r, max(w, 0.75 * PIXEL)) * step(0.75 * px, w));
}`
  });

  // effects/earth/rockfall.ts
  var DURATION3 = 2;
  var BASE_GRAVITY = 15;
  var CALM_GRAVITY = 9.5;
  var BOULDER_QUAD = 1.54;
  function makeRockfall(fx, calm) {
    const count2 = Math.round(fx.p.rockCount);
    const width = fx.p.areaWidth;
    const rockSize = fx.p.rockSize;
    const dropH = fx.p.dropHeight;
    const bounceP = fx.p.bounce;
    const rough = fx.p.roughness;
    const dustAmt = fx.p.dust;
    const trickleAmt = fx.p.trickle;
    const n = fx.intensity;
    const k = Math.sqrt(n);
    const flat = fx.look.solid > 0;
    const soft = fx.look.edge > 0.2;
    const gravScale = fx.look.gravity;
    const wind2 = fx.look.wind;
    const gameFloor = fx.look.floor;
    const g = (calm ? CALM_GRAVITY : BASE_GRAVITY) * gravScale;
    const puffScale = 1 / Math.sqrt(fx.look.chunk);
    const bigCount = count2 >= 8 ? 3 : 2;
    const smallCount = Math.max(1, Math.floor(count2 * 0.28));
    const classes = [];
    for (let i = 0; i < count2; i += 1) {
      if (i < bigCount) classes.push("big");
      else if (i >= count2 - smallCount) classes.push("small");
      else classes.push("mid");
    }
    const slots = [];
    for (let i = 0; i < count2; i += 1) slots.push(i);
    for (let i = count2 - 1; i > 0; i -= 1) {
      const j = fx.rand.int(i + 1);
      const tmp = slots[i];
      slots[i] = slots[j];
      slots[j] = tmp;
    }
    const plans = [];
    for (let i = 0; i < count2; i += 1) {
      const sizeClass2 = classes[i];
      const slot = slots[i];
      const uSlot = count2 > 1 ? slot / (count2 - 1) - 0.5 : 0;
      const jitterX = (fx.rand.next() - 0.5) * (width / Math.max(2, count2)) * 0.6;
      const jitterY = (fx.rand.next() - 0.35) * 0.45;
      const rSize = fx.rand.next();
      const rTime = fx.rand.next();
      const rVx = fx.rand.next();
      const rGround = fx.rand.next();
      const rBounce = fx.rand.next();
      const rKick = fx.rand.next();
      const rRot = fx.rand.next();
      const rSpin = fx.rand.next();
      const rSeed = fx.rand.next();
      const rSquash = fx.rand.next();
      const spanMul = sizeClass2 === "big" ? 0.7 : 0.94;
      const x0 = uSlot * width * spanMul + jitterX;
      const baseRad = sizeClass2 === "big" ? 0.35 + 0.09 * rSize : sizeClass2 === "mid" ? 0.23 + 0.07 * rSize : 0.145 + 0.05 * rSize;
      const rad = baseRad * rockSize;
      const baseGround = -0.15 + (rGround - 0.5) * 0.28;
      const groundY = gameFloor ? Math.max(gameFloor.y + rad * 0.45, baseGround) : baseGround;
      const yLand = groundY + rad * 0.44;
      const y0 = Math.max(yLand + 0.75, dropH + jitterY);
      const tStart = sizeClass2 === "big" ? 0.26 + i / Math.max(1, bigCount) * 0.48 + rTime * 0.05 : 0.24 + (i - bigCount) / Math.max(1, count2 - bigCount) * 0.54 + rTime * 0.06;
      const vx0 = (rVx - 0.5) * (calm ? 0.32 : 0.65);
      const vy0 = calm ? -0.65 : -1.25;
      const hasGroundHit = g > 0.25;
      let tHit1 = 0.5;
      let tHit2 = 0.96;
      let x1 = x0;
      let vx1 = vx0;
      let vy1 = 0;
      let x2 = x0;
      let vx2 = 0;
      const bounceEff = (gameFloor ? gameFloor.bounce : bounceP) * (calm ? 0.55 : 1) * (0.88 + 0.24 * rBounce);
      const fric = gameFloor ? gameFloor.friction : 0.3;
      if (hasGroundHit) {
        const h = Math.max(0.1, y0 - yLand);
        const vDown = -vy0;
        tHit1 = (-vDown + Math.sqrt(vDown * vDown + 2 * g * h)) / g;
        x1 = x0 + vx0 * tHit1 + 0.5 * wind2 * tHit1 * tHit1;
        const vImp = vDown + g * tHit1;
        vy1 = vImp * bounceEff;
        const tAir = 2 * vy1 / g;
        const outSign = x1 >= 0 ? 1 : -1;
        const kick = outSign * (0.42 + 0.62 * rKick) * (0.5 + bounceEff) * (calm ? 0.5 : 1);
        vx1 = (vx0 + wind2 * tHit1) * (1 - fric) + kick;
        tHit2 = tHit1 + tAir;
        x2 = x1 + vx1 * tAir + 0.5 * wind2 * tAir * tAir;
        vx2 = (vx1 + wind2 * tAir) * (1 - fric) * 0.42;
      }
      const settleTime = hasGroundHit ? tStart + tHit2 + 0.32 : tStart + 0.95;
      const tEnd = Math.min(DURATION3 - 0.08, Math.max(tStart + 0.58, settleTime));
      const spinSign = rSpin < 0.5 ? -1 : 1;
      const omega0 = spinSign * (calm ? 1.8 : 4.5 + 3.4 * rSize);
      const omega1 = -spinSign * (calm ? 1.2 : 3.5 + 3 * rKick) * (0.5 + bounceEff);
      plans.push({
        x0,
        y0,
        vx0,
        vy0,
        groundY,
        rad,
        sizeClass: sizeClass2,
        tStart,
        tHit1,
        tHit2,
        tEnd,
        x1,
        vx1,
        vy1,
        x2,
        vx2,
        rot0: rRot * TAU,
        omega0,
        omega1,
        seed: 0.7 + rSeed * 14,
        squash: 0.74 + 0.2 * rSquash,
        bounceEff,
        hasGroundHit
      });
    }
    const drawOrder = [...plans].sort((a, b) => b.groundY - a.groundY);
    if (trickleAmt > 0.5) {
      const fallScale = Math.sqrt(dropH / 2.5);
      const pebbleLifeMin = 0.28 * fallScale;
      const pebbleLifeMax = 0.5 * fallScale;
      fx.sprites({
        name: "trickle",
        sprite: "shard",
        at: 0,
        count: trickleAmt * 0.52 * n,
        emit: 0.3,
        life: [pebbleLifeMin, pebbleLifeMax],
        from: { shape: "box", w: width * 0.9, h: 0.5, at: [0, dropH * 0.88] },
        dir: -Math.PI / 2,
        spread: 0.5,
        speed: calm ? [0.7, 1.4] : [1.3, 2.5],
        gravity: calm ? 7.5 : 11.5,
        drag: 0.3,
        size: [0.075, 0.13],
        aspect: [0.85, 1.35],
        rot: [0, TAU],
        spin: calm ? [-3, 3] : [-10, 10],
        sizeOver: keys([0, 0.55], [0.12, 1], [0.75, 0.9], [1, 0]),
        alphaOver: flat ? void 0 : fade(0.05, 0.24),
        color: ["primary", "secondary"],
        glow: flat ? 0 : 0.4
      });
      fx.sprites({
        name: "trickle",
        sprite: "shard",
        at: 0,
        count: Math.max(2, trickleAmt * 0.22) * n,
        emit: 0.28,
        life: [pebbleLifeMin, pebbleLifeMax * 0.92],
        from: { shape: "box", w: width * 0.85, h: 0.45, at: [0, dropH * 0.88] },
        dir: -Math.PI / 2,
        spread: 0.55,
        speed: calm ? [0.8, 1.5] : [1.4, 2.6],
        gravity: calm ? 7.5 : 11.5,
        drag: 0.3,
        size: [0.065, 0.11],
        aspect: [0.85, 1.3],
        rot: [0, TAU],
        spin: calm ? [-3, 3] : [-11, 11],
        sizeOver: keys([0, 0.55], [0.12, 1], [0.75, 0.9], [1, 0]),
        alphaOver: flat ? void 0 : fade(0.05, 0.24),
        color: "accent",
        glow: flat ? 0 : 0.5
      });
      fx.sprites({
        name: "trickle",
        sprite: "puff",
        at: 0,
        count: Math.max(3, trickleAmt * 0.28) * k,
        emit: 0.28,
        life: [0.34 * fallScale, 0.56 * fallScale],
        from: { shape: "box", w: width * 0.92, h: 0.34, at: [0, dropH * 0.92] },
        dir: -Math.PI / 2,
        spread: 0.65,
        speed: calm ? [0.35, 0.8] : [0.6, 1.35],
        gravity: calm ? 2.6 : 4.2,
        drag: 1.8,
        size: [0.13 * puffScale, 0.22 * puffScale],
        sizeOver: flat ? keys([0, 0.45], [0.18, 1], [0.7, 0.85], [1, 0]) : keys([0, 0.4], [0.22, 1.15], [1, 0.45]),
        rot: [0, TAU],
        spin: [-1.4, 1.4],
        alpha: flat ? 1 : 0.62,
        alphaOver: flat ? void 0 : fade(0.1, 0.35),
        color: ["secondary", "primary"],
        glow: flat ? 0 : 0.2
      });
      fx.sprites({
        name: "trickle",
        sprite: "mote",
        at: 0.01,
        count: trickleAmt * 0.42 * n,
        emit: 0.3,
        life: [0.32 * fallScale, 0.54 * fallScale],
        from: { shape: "box", w: width * 0.94, h: 0.38, at: [0, dropH * 0.92] },
        dir: -Math.PI / 2,
        spread: 0.6,
        speed: calm ? [0.45, 0.95] : [0.75, 1.55],
        gravity: calm ? 4.2 : 6.4,
        drag: 1.4,
        size: [0.06, 0.095],
        sizeOver: keys([0, 0.45], [0.14, 1], [0.72, 0.85], [1, 0]),
        alpha: flat ? 1 : 0.85,
        alphaOver: flat ? void 0 : fade(0.08, 0.3),
        color: ["primary", "secondary"],
        glow: flat ? 0 : 0.35
      });
    }
    if (dustAmt > 0.02) {
      const dustColor = flat ? ["secondary", "primary"] : ["secondary", "primary", "dark"];
      const flatDensity = flat ? 0.55 : 1;
      const flatSize = flat ? 0.76 : 1;
      for (const b of plans) {
        const hitTime = b.tStart + b.tHit1;
        const room = DURATION3 - 0.08 - hitTime;
        if (b.hasGroundHit && room >= 0.24) {
          const sizeMul = b.sizeClass === "big" ? 1.2 : b.sizeClass === "mid" ? 0.86 : 0.62;
          const puffs = Math.max(1, (b.sizeClass === "big" ? 6 : b.sizeClass === "mid" ? 3 : 2) * dustAmt * k * flatDensity);
          const lifeMax = Math.min(0.95, room);
          const lifeMin = Math.min(lifeMax * 0.62, 0.5);
          const pSize = (0.24 + 0.12 * rockSize) * sizeMul * puffScale * flatSize * (0.72 + 0.28 * dustAmt);
          fx.sprites({
            name: "dust",
            sprite: "puff",
            at: hitTime,
            count: puffs,
            emit: 0.06,
            life: [lifeMin, lifeMax],
            from: { shape: "box", w: b.rad * 1.4, h: 0.16, at: [b.x1, b.groundY + 0.14] },
            dir: Math.PI / 2,
            spread: 1.95,
            speed: calm ? [1.1, 2.2] : [1.8, 3.8],
            drag: 2.35,
            gravity: 1.05,
            size: [pSize * 0.7, pSize * 1.2],
            sizeOver: flat ? keys([0, 0.38], [0.2, 1.05], [0.64, 0.9], [1, 0]) : keys([0, 0.42], [0.26, 1.22], [0.76, 1.28], [1, 0.45]),
            rot: [0, TAU],
            spin: [-1.4, 1.4],
            wobble: { amp: 0.05, freq: 1.4 },
            alpha: flat ? 1 : 0.72,
            alphaOver: flat ? void 0 : keys([0, 0], [0.12, 1], [0.52, 0.78], [1, 0]),
            color: dustColor,
            glow: flat ? 0 : 0.18
          });
          if (b.sizeClass === "big") {
            const skimLife = Math.min(0.68, room);
            fx.sprites({
              name: "dust",
              sprite: "puff",
              at: hitTime,
              count: Math.max(2, 4 * dustAmt * k * flatDensity),
              emit: 0.03,
              life: [skimLife * 0.62, skimLife],
              from: { shape: "box", w: b.rad * 1.5, h: 0.08, at: [b.x1, b.groundY + 0.08] },
              dir: Math.PI / 2,
              spread: 2.85,
              speed: calm ? [1.2, 2.2] : [2, 3.8],
              drag: 3.3,
              gravity: 0.85,
              size: [pSize * 0.58, pSize * 0.92],
              sizeOver: flat ? keys([0, 0.45], [0.18, 1], [0.66, 0.86], [1, 0]) : keys([0, 0.45], [0.22, 1.15], [0.78, 1.18], [1, 0.4]),
              rot: [0, TAU],
              spin: [-1.8, 1.8],
              alpha: flat ? 1 : 0.64,
              alphaOver: flat ? void 0 : keys([0, 0], [0.1, 1], [0.55, 0.72], [1, 0]),
              color: ["primary", "secondary"],
              glow: flat ? 0 : 0.16
            });
          }
        }
      }
    }
    const bigPlans = plans.filter((b) => b.sizeClass === "big" && b.hasGroundHit).sort((a, b) => a.tStart + a.tHit1 - (b.tStart + b.tHit1));
    let lastShockEnd = -1;
    for (const b of bigPlans) {
      const hitTime = b.tStart + b.tHit1;
      const dur = 0.22;
      if (hitTime >= lastShockEnd + 0.02 && hitTime + dur <= DURATION3 - 0.08) {
        lastShockEnd = hitTime + dur;
        const ringSize = b.rad * 2.25;
        if (flat) {
          fx.shape(solidRing, {
            name: "shock",
            space: "ground",
            at: hitTime,
            dur,
            pos: [b.x1, b.groundY],
            size: ringSize,
            color: "accent",
            color2: "primary",
            glow: 0,
            alpha: 1,
            p: { radius: ramp(0.22, 0.88, ease.outCubic), width: ramp(0.2, 0) }
          });
        } else {
          fx.shape(ring, {
            name: "shock",
            space: "ground",
            at: hitTime,
            dur,
            pos: [b.x1, b.groundY],
            size: ringSize,
            color: "accent",
            color2: "primary",
            glow: 0.65,
            alpha: fall(0.15, ease.out),
            p: { radius: ramp(0.22, 0.88, ease.outCubic), width: ramp(0.16, 0.03, ease.out), bloom: 0.55 }
          });
        }
      }
    }
    for (const b of drawOrder) {
      const dur = b.tEnd - b.tStart;
      const yLand = b.groundY + b.rad * 0.44;
      const quad2 = b.rad * BOULDER_QUAD;
      const posFn = (u) => {
        const t = u * dur;
        if (!b.hasGroundHit) {
          const x = b.x0 + b.vx0 * t + 0.5 * wind2 * t * t;
          const y = b.y0 + b.vy0 * 0.35 * t - 0.5 * g * t * t;
          return [x, y];
        }
        if (t <= b.tHit1) {
          const x = b.x0 + b.vx0 * t + 0.5 * wind2 * t * t;
          const y = b.y0 + b.vy0 * t - 0.5 * g * t * t;
          return [x, Math.max(yLand, y)];
        }
        if (t <= b.tHit2) {
          const dt2 = t - b.tHit1;
          const x = b.x1 + b.vx1 * dt2 + 0.5 * wind2 * dt2 * dt2;
          const y = yLand + b.vy1 * dt2 - 0.5 * g * dt2 * dt2;
          return [x, Math.max(yLand, y)];
        }
        const dt = t - b.tHit2;
        const slide = b.vx2 / 6.5 * (1 - Math.exp(-6.5 * dt));
        const microHop = dt < 0.09 ? Math.sin(dt / 0.09 * Math.PI) * 0.035 * b.bounceEff : 0;
        return [b.x2 + slide, yLand + microHop];
      };
      const rotFn = (u) => {
        const t = u * dur;
        if (!b.hasGroundHit || t <= b.tHit1) return b.rot0 + b.omega0 * t;
        const a1 = b.rot0 + b.omega0 * b.tHit1;
        if (t <= b.tHit2) return a1 + b.omega1 * (t - b.tHit1);
        const a2 = a1 + b.omega1 * (b.tHit2 - b.tHit1);
        const dt = t - b.tHit2;
        return a2 + b.omega1 * 0.28 / 6.5 * (1 - Math.exp(-6.5 * dt));
      };
      const sizeFn = (u) => {
        const t = u * dur;
        const popIn = u < 0.06 ? 0.42 + 0.58 * ease.out(u / 0.06) : 1;
        const crumbleStart = 0.78;
        const shrinkOut = u > crumbleStart ? 1 - ease.in((u - crumbleStart) / (1 - crumbleStart)) : 1;
        let impactSquash = 1;
        if (b.hasGroundHit) {
          const dHit = Math.abs(t - b.tHit1);
          if (dHit < 0.048) impactSquash = 1 + 0.09 * (1 - dHit / 0.048);
        }
        return quad2 * popIn * shrinkOut * impactSquash;
      };
      fx.shape(boulder, {
        name: "boulders",
        at: b.tStart,
        dur,
        pos: posFn,
        rot: rotFn,
        size: sizeFn,
        color: "primary",
        color2: "secondary",
        color3: "accent",
        alpha: 1,
        glow: flat ? 0 : 0.26,
        p: {
          seed: b.seed,
          jagged: rough,
          squash: b.squash,
          cracks: 0.4 + 0.55 * rough,
          glow: flat ? 0 : 0.45
        }
      });
    }
    for (const b of plans) {
      const hitTime = b.tStart + b.tHit1;
      const room = DURATION3 - 0.08 - hitTime;
      if (b.hasGroundHit && room >= 0.2) {
        const chipBase = b.sizeClass === "big" ? 8 : b.sizeClass === "mid" ? 5 : 3;
        const chipCount = chipBase * (0.72 + 0.55 * rough) * n;
        const chipMax = Math.min(0.56, room);
        const chipMin = Math.min(chipMax * 0.58, 0.28);
        fx.sprites({
          name: "chips",
          sprite: "shard",
          at: hitTime,
          count: chipCount * 0.64,
          emit: 0.03,
          life: [chipMin, chipMax],
          from: { shape: "disc", r: b.rad * 0.6, at: [b.x1, b.groundY + 0.1] },
          dir: Math.PI / 2,
          spread: 2.35,
          speed: calm ? [1.3, 3] : [2.4, 5.4],
          gravity: calm ? 8.5 : 14,
          drag: 0.85,
          size: [0.065 * (0.75 + 0.25 * rockSize), 0.13 * (0.75 + 0.25 * rockSize)],
          aspect: [0.85, 1.4],
          rot: [0, TAU],
          spin: calm ? [-4, 4] : [-12, 12],
          sizeOver: keys([0, 0.72], [0.1, 1], [0.72, 0.88], [1, 0]),
          alphaOver: flat ? void 0 : fade(0.04, 0.34),
          color: ["primary", "secondary"],
          glow: flat ? 0 : 0.38
        });
        fx.sprites({
          name: "chips",
          sprite: "shard",
          at: hitTime,
          count: Math.max(1, chipCount * 0.36),
          emit: 0.03,
          life: [chipMin * 0.9, chipMax * 0.92],
          from: { shape: "disc", r: b.rad * 0.55, at: [b.x1, b.groundY + 0.1] },
          dir: Math.PI / 2,
          spread: 2.35,
          speed: calm ? [1.4, 3.1] : [2.6, 5.6],
          gravity: calm ? 8.5 : 14,
          drag: 0.85,
          size: [0.055 * (0.75 + 0.25 * rockSize), 0.11 * (0.75 + 0.25 * rockSize)],
          aspect: [0.85, 1.35],
          rot: [0, TAU],
          spin: calm ? [-4, 4] : [-13, 13],
          sizeOver: keys([0, 0.72], [0.1, 1], [0.72, 0.88], [1, 0]),
          alphaOver: flat ? void 0 : fade(0.04, 0.32),
          color: "accent",
          glow: flat ? 0 : 0.52
        });
        const hit2Time = b.tStart + b.tHit2;
        const room2 = DURATION3 - 0.08 - hit2Time;
        if (b.sizeClass === "big" && room2 >= 0.22) {
          const life2Max = Math.min(0.38, room2);
          fx.sprites({
            name: "chips",
            sprite: "shard",
            at: hit2Time,
            count: 4 * n,
            emit: 0.03,
            life: [life2Max * 0.6, life2Max],
            from: { shape: "disc", r: b.rad * 0.45, at: [b.x2, b.groundY + 0.08] },
            dir: Math.PI / 2,
            spread: 2.1,
            speed: calm ? [0.9, 1.9] : [1.5, 3.2],
            gravity: calm ? 8.5 : 12.5,
            drag: 0.95,
            size: [0.055, 0.1],
            aspect: [0.85, 1.3],
            rot: [0, TAU],
            spin: [-10, 10],
            sizeOver: keys([0, 0.75], [0.12, 1], [0.7, 0.85], [1, 0]),
            alphaOver: flat ? void 0 : fade(0.05, 0.35),
            color: ["primary", "secondary"],
            glow: flat ? 0 : 0.35
          });
        }
        if (dustAmt > 0.02 && b.sizeClass === "big" && !flat) {
          const fgMax = Math.min(0.75, room);
          const fgMin = Math.min(fgMax * 0.65, 0.42);
          const pSize = (0.18 + 0.08 * rockSize) * puffScale * (0.75 + 0.25 * dustAmt);
          fx.sprites({
            name: "dust",
            sprite: "puff",
            at: hitTime + 0.02,
            count: 2 * dustAmt * k,
            emit: 0.04,
            life: [fgMin, fgMax],
            from: { shape: "box", w: b.rad * 1.1, h: 0.08, at: [b.x1, b.groundY + 0.06] },
            dir: Math.PI / 2,
            spread: 2.7,
            speed: calm ? [1, 1.9] : [1.6, 3.2],
            drag: 3.1,
            gravity: 0.9,
            size: [pSize * 0.72, pSize * 1.05],
            sizeOver: keys([0, 0.42], [0.25, 1.1], [0.76, 1.15], [1, 0.4]),
            rot: [0, TAU],
            spin: [-1.5, 1.5],
            wobble: { amp: 0.04, freq: 1.5 },
            alpha: 0.48,
            alphaOver: keys([0, 0], [0.1, 1], [0.5, 0.72], [1, 0]),
            color: ["primary", "secondary"],
            glow: 0.14
          });
        }
      }
    }
    for (const b of bigPlans) {
      const hitTime = b.tStart + b.tHit1;
      const dur = Math.min(0.35, DURATION3 - 0.08 - hitTime);
      if (dur >= 0.12) {
        fx.light({
          name: "light",
          at: hitTime,
          dur,
          pos: [b.x1, b.groundY + 0.25],
          color: soft ? "primary" : "accent",
          intensity: keys([0, 0], [0.15, 1.25 * rockSize * k], [1, 0]),
          radius: 2.6 * rockSize
        });
      }
    }
    if (trickleAmt > 0.5) {
      fx.sound("hit", { at: 0.05, pitch: 1.5, volume: 0.22 });
      fx.sound("hit", { at: 0.18, pitch: 1.32, volume: 0.26 });
      fx.feel({ at: 0.05, shake: 0.07 });
    }
    let heroBoomed = false;
    for (const b of plans) {
      const hitTime = Math.min(DURATION3 - 0.15, b.tStart + b.tHit1);
      if (b.sizeClass === "big") {
        const firstHero = !heroBoomed;
        heroBoomed = true;
        fx.feel({
          at: hitTime,
          shake: (firstHero ? 0.45 : 0.35) * (0.75 + 0.25 * rockSize),
          hitstop: firstHero ? 28 : 0,
          zoom: firstHero ? 0.025 : 0
        });
        fx.sound("heavy", { at: hitTime, pitch: firstHero ? 0.72 : 0.82, volume: firstHero ? 0.9 : 0.78 });
        if (firstHero) fx.sound("explosion", { at: hitTime, pitch: 0.58, volume: 0.42 });
        const bounceTime = b.tStart + b.tHit2;
        if (bounceTime < DURATION3 - 0.2) {
          fx.sound("hit", { at: bounceTime, pitch: 0.95, volume: 0.35 });
        }
      } else if (b.sizeClass === "mid") {
        fx.feel({ at: hitTime, shake: 0.16 * (0.75 + 0.25 * rockSize) });
        fx.sound("heavy", { at: hitTime, pitch: 1.02, volume: 0.48 });
      } else {
        fx.sound("hit", { at: hitTime, pitch: 1.25, volume: 0.34 });
      }
    }
  }
  var rockfall_default = defineEffect({
    id: "earth.rockfall",
    title: "Rockfall",
    category: "earth",
    kind: "debris",
    objects: [],
    use: "Rocks tumble down from above in a cave-in, cliff collapse or earth spell: pebbles trickle as warning, then boulders slam down, bounce once and kick up settling dust. Play it at the ground centre of the impact zone.",
    find: {
      en: ["rockfall", "falling rocks", "boulders", "cave in", "landslide", "cliff collapse", "earth spell", "avalanche", "rubble"],
      zh: ["\u843D\u77F3", "\u5C71\u5D29", "\u584C\u65B9", "\u5DE8\u77F3\u5760\u843D", "\u5CA9\u5D29", "\u843D\u5CA9\u672F"]
    },
    events: ["break.stone"],
    timing: "once",
    duration: DURATION3,
    extent: 2.35,
    center: [0, 1.15],
    extentMax: 4.5,
    elemental: true,
    params: {
      rockCount: { default: 8, min: 4, max: 12, about: "Number of falling boulders in the collapse; rounded to a whole number." },
      areaWidth: { default: 2.2, min: 0.9, max: 3.8, about: "Width of the collapse zone in units where pebbles and boulders land." },
      rockSize: { default: 1, min: 0.55, max: 1.5, about: "Size scale of the falling boulders; 1 drops mixed stones up to about half a character wide." },
      dropHeight: { default: 2.5, min: 1.5, max: 3.5, about: "Height above the ground in units where the warning trickle and boulders fall from." },
      trickle: { default: 18, min: 0, max: 42, about: "Warning pebbles and dust specks that trickle down during the first 0.3 s; 0 for none." },
      dust: { default: 1, min: 0, max: 1.8, about: "Density and size of the billowing impact dust clouds that rise and settle; 0 for none." },
      bounce: { default: 0.42, min: 0.12, max: 0.64, about: "How high boulders bounce after hitting the ground: 0.12 is a dead thud, 0.64 a lively tumble." },
      roughness: { default: 0.6, min: 0.15, max: 1, about: "How jagged and fractured the boulders look: 0.15 is worn river stone, 1 is sharp craggy rock." }
    },
    variants: {
      caveIn: {
        about: "A heavy cavern collapse: twelve large slate boulders dropping tightly with dense billowing dust and stronger camera shake.",
        colors: ["#8f867c", "#453e38", "#d9c4a3"],
        params: { rockCount: 12, areaWidth: 2.8, rockSize: 1.3, dust: 1.6, bounce: 0.24 },
        shake: 1.5
      },
      volcanic: {
        about: "A shower of glowing lava rocks: jagged ember-veined boulders bouncing hard with fiery chips and no dust clouds.",
        colors: ["#ff5e1a", "#4a1208", "#ffd84d"],
        params: { rockCount: 10, roughness: 0.95, bounce: 0.54, dust: 0 },
        parts: { dust: { off: true } },
        glow: 1.4
      },
      crystal: {
        about: "A cluster of falling crystal chunks: sharp turquoise mineral stones bouncing high with crisp ground rings.",
        colors: ["#48e5ff", "#1b4fa8", "#f0ff7a"],
        params: { rockCount: 9, roughness: 1, bounce: 0.6, rockSize: 0.85, dust: 0.5 },
        speed: 1.15
      },
      pebbles: {
        about: "A light cliffside warning shower: a few small smooth stones tumbling softly with a heavier warning trickle and no shock rings.",
        colors: ["#c7a474", "#6e5033", "#f2e0b6"],
        params: { rockCount: 5, areaWidth: 1.4, rockSize: 0.6, trickle: 32, dust: 0.45, roughness: 0.2 },
        parts: { shock: { off: true } },
        shake: 0.4
      },
      avalanche: {
        about: "A wide icy scree slide: pale frost-rimmed rocks tumbling across a broad slope in thick snow-dust billows.",
        colors: ["#a6d9f7", "#3f6b99", "#ffffff"],
        params: { rockCount: 11, areaWidth: 3.5, dropHeight: 3.2, dust: 1.7, bounce: 0.46 },
        speed: 0.9
      },
      mossyPebbles: {
        about: "A mossy beard shedding its small stones: a narrow high shower of green-flecked pebbles pattering down with a heavy trickle of mossy crumbs and soft dust, with no shock rings.",
        colors: ["#6f8446", "#3b2f24", "#b6c98a"],
        params: { rockCount: 7, areaWidth: 1.1, rockSize: 0.55, dropHeight: 3.5, trickle: 42, dust: 0.28, bounce: 0.3, roughness: 0.15 },
        parts: { shock: { off: true } },
        speed: 0.85,
        shake: 0.35
      },
      conveyor: {
        about: "Rubble bouncing along a moving conveyor belt: a long low band of broken stones swept steadily to one side with trailing dust and no shock rings.",
        colors: ["#b4b7ba", "#33383d", "#ffd25e"],
        params: { rockCount: 12, areaWidth: 2.3, rockSize: 0.78, dropHeight: 1.5, trickle: 30, dust: 0.6, bounce: 0.58, roughness: 0.55 },
        parts: { shock: { off: true } },
        wind: 3.4,
        gravity: 1.08
      }
    },
    build(fx) {
      makeRockfall(fx, false);
    },
    reduced(fx) {
      makeRockfall(fx, true);
    }
  });

  // shapes/burning-ground.ts
  var scorchedGround = defineShape({
    name: "scorched-ground",
    about: "A dark scorched floor with glowing ember cracks and scattered crawling fire beds that die out one by one.",
    params: {
      /** Outer reach of the scorched ground inside the quad (well inside 1 so edges never clip). */
      radius: 0.82,
      /** Number of glowing patch hotspots inside the shader (clamped 1..8). */
      patches: 8,
      /** Visibility of the scorched floor and glowing ember fissures between patches, 0..2. */
      floor: 1,
      /** How deeply each hotspot flares and dims on its own rhythm, 0..2. */
      crawl: 1,
      /** Opening progress 0..1 (grows cleanly in flat themes so frame 0 has no translucent ghost). */
      grow: 1,
      /** Alive progress 1 while held down to 0 on stop (close.p scales 1 -> 0 so patches extinguish one by one in place). */
      alive: 1,
      /** Motion multiplier (0 for reduced motion). */
      motion: 1
    },
    glsl: `vec4 shape(vec2 uv) {
  float gr = clamp(p_grow, 0.0, 1.0);
  float die = clamp(1.0 - p_alive, 0.0, 1.0);
  if (gr < 0.01 || die > 0.78) return vec4(c0, 0.0);

  float r = length(uv);
  float ang = atan(uv.y, uv.x);
  float ph = PLAY * 6.2831853;
  float cyc = 6.2831853 * U * step(0.5, p_motion);
  vec2 seedOff = vec2(fract(PLAY * 7.13) * 5.0, fract(PLAY * 13.37) * 5.0);

  // Irregular scorched earth footprint. On stop, it breaks up and cools away in place over die = 0.22..0.72.
  float nBed = fbm(uv * 3.2 + seedOff);
  float bedFade = clamp(1.0 - max(0.0, (die - 0.22) / 0.5), 0.0, 1.0);
  float rad = p_radius * (0.45 + 0.55 * gr);
  float edgeWarp = 0.1 * sin(ang * 3.0 + ph) + 0.065 * sin(ang * 5.0 - ph * 1.6) + (nBed - 0.5) * 0.22;
  float dBed = r - (rad + edgeWarp);
  float quadFade = 1.0 - smoothstep(0.84, 0.96, r);

  // Glowing scorched fissures winding organically between the patches (rotated + domain-warped so never grid-aligned).
  vec2 warp = vec2(nBed - 0.5, fbm(uv * 2.7 + seedOff.yx + 3.1) - 0.5) * 0.95;
  vec2 crackUv = rot2(0.72) * (uv * 4.2 + warp) + seedOff * 1.4 + vec2(cos(cyc), sin(cyc)) * 0.06 * step(0.5, p_motion);
  float cr = 1.0 - abs(vnoise(crackUv) * 2.0 - 1.0);
  float fissures = pow(clamp(cr, 0.0, 1.0), 4.2);
  float floorStr = clamp(p_floor, 0.0, 2.0) * bedFade;

  // Up to 8 irregular scattered fire patch beds, flaring on independent rhythms and dying out one by one in place.
  float hotSum = 0.0;
  float hotCore = 0.0;
  float patchDist = 10.0;
  float count = clamp(floor(p_patches + 0.5), 1.0, 8.0);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    if (fi < count) {
      float a = fi * 2.39996 + ph + (hash21(vec2(fi, fract(PLAY * 31.7))) - 0.5) * 0.45;
      float rr = rad * 0.74 * sqrt((fi + 0.55) / count);
      vec2 c = vec2(cos(a), sin(a)) * rr;

      // Staggered extinguish: patches 0..count-1 die out one by one across die = 0..0.68.
      float stopAt = (fi / max(count, 1.0)) * 0.48;
      float alive = clamp(1.0 - max(0.0, (die - stopAt) / 0.2), 0.0, 1.0);

      // Independent seamless flare rhythm per patch so the fire visibly crawls across the area.
      float freq = mod(fi, 2.0) < 0.5 ? 1.0 : 2.0;
      float pPhase = hash21(vec2(fi + 3.1, fract(PLAY * 19.3))) * 6.2831853;
      float wave = 0.5 + 0.5 * sin(cyc * freq + pPhase);
      float pulse = mix(1.0, 0.22 + 0.78 * wave, clamp(p_crawl * 0.6, 0.0, 1.0) * step(0.5, p_motion));

      // Irregular organic patch shape (lobed flame bed, never a round polka dot).
      vec2 q = uv - c;
      float qa = atan(q.y, q.x);
      float qLen = length(q);
      float qLobe = 1.0 + 0.24 * sin(qa * 3.0 + pPhase + cyc * 0.5) + 0.14 * cos(qa * 5.0 - pPhase);
      float pr = (0.11 + 0.075 * pulse) * alive * gr * qLobe;
      float d = qLen - pr;
      patchDist = min(patchDist, d);
      if (alive > 0.01) {
        float g = exp(-pow(qLen / max(pr * 1.15, 0.018), 2.0)) * (0.45 + 0.55 * pulse) * alive;
        hotSum = max(hotSum, g);
        hotCore = max(hotCore, exp(-pow(qLen / max(pr * 0.48, 0.014), 2.0)) * pulse * alive);
      }
    }
  }

  // Charred dark soil tint derived strictly from c1 (so Styling.colors recolours 100% of drawn light!).
  vec3 charCol = c1 * 0.34;

  // Soft themes: dark scorched soil + glowing ember fissures + irregular crawling patch coals.
  if (EDGE > 0.2) {
    float inside = (1.0 - smoothstep(-0.18, 0.08, dBed)) * quadFade;
    float crackGlow = inside * floorStr * fissures * 0.65;
    float soilA = inside * floorStr * (0.24 + 0.16 * nBed);
    float bedA = max(soilA, crackGlow);
    float patchA = hotSum * quadFade * 0.85;
    float a = clamp(max(bedA, patchA), 0.0, 0.9);
    vec3 bedCol = mix(charCol, mix(c1, c0, 0.65), clamp(fissures * 1.35, 0.0, 1.0));
    vec3 hotCol = mix(c0, c2, clamp(hotCore * 0.82, 0.0, 1.0));
    vec3 col = mix(bedCol, hotCol, clamp(hotSum * 1.15, 0.0, 1.0));
    return vec4(col, a);
  }

  // Flat themes (toon, pixel): charred scorched ground + glowing fissures + irregular bright coal beds.
  // As bedFade drops on stop, the charred floor erodes organically into breaking islands and disappears cleanly by die = 0.72!
  float erode = 1.0 - bedFade;
  float dFloor = max(dBed + erode * 0.75 + (0.62 - nBed) * erode * 1.25, r - 0.92);
  float hasFloor = step(0.06, floorStr) * step(0.02, bedFade) * fill(dFloor);
  float dHot = max(patchDist, r - 0.92);
  float hasHot = fill(dHot);
  float cov = max(hasFloor, hasHot);
  if (cov < 0.01) return vec4(c0, 0.0);

  // Dark charred ground with thin glowing ember cracks, clearly distinct from a molten lava surface.
  float isCrack = step(0.56, fissures) * clamp(floorStr * 0.85, 0.0, 1.0);
  vec3 floorCol = mix(charCol, c1, isCrack * 0.85);
  vec3 hotCol = mix(c0, c2, step(0.46, hotCore) * 0.72);
  vec3 col = mix(floorCol, hotCol, hasHot);
  float dInk = hasFloor > 0.5 ? dFloor : dHot;
  return vec4(inked(col, dInk), cov);
}`
  });

  // effects/fire/burning-ground.ts
  var UP3 = Math.PI / 2;
  var PERIOD = 2;
  var RELEASE2 = 0.65;
  var OPEN = 0.16;
  var GROUPS = 4;
  var lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  var bedQuadClose = keys([0, 1], [0.78, 1], [0.8, 0]);
  function groupClose(group) {
    const start = group * 0.16;
    const end = start + 0.24;
    return (e) => 1 - ease.in(clamp01((e - start) / (end - start)));
  }
  function make2(fx, calm) {
    const R = fx.p.radius;
    const patchCount = Math.round(fx.p.patches);
    const fH = fx.p.flameHeight;
    const fS = fx.p.flameSize;
    const crawl = fx.p.crawl;
    const smokeStr = fx.p.smoke;
    const floorStr = fx.p.glowFloor;
    const n = fx.intensity;
    const soft = fx.look.edge > 0.2;
    const flat = fx.look.solid > 0;
    const isPixel = fx.look.theme.pixel > 0;
    const hot = lum(fx.look.rgb.core) > lum(fx.look.rgb.primary) ? "core" : "primary";
    const baseAngle = fx.rand.next() * TAU;
    const groupPatches = [[], [], [], []];
    for (let i = 0; i < patchCount; i += 1) {
      const frac = (i + 0.5) / patchCount;
      const dist = R * 0.78 * Math.sqrt(frac);
      const angle = baseAngle + i * 2.3999632 + (fx.rand.next() - 0.5) * 0.45;
      const px = Math.cos(angle) * dist;
      const py = Math.sin(angle) * dist * 0.48;
      const bucket = groupPatches[i % GROUPS];
      if (bucket) bucket.push([px, py]);
    }
    const groundSize = R * 1.24;
    const groundParams = {
      radius: 0.82,
      patches: Math.min(8, patchCount),
      floor: floorStr,
      crawl: calm ? 0.25 : crawl,
      grow: 1,
      alive: 1,
      motion: calm ? 0 : 1
    };
    const groundClose = {
      size: bedQuadClose,
      p: { alive: ramp(1, 0) }
    };
    if (flat) {
      fx.shape(scorchedGround, {
        name: "ground",
        loop: false,
        dur: OPEN,
        space: "ground",
        pos: [0, 0],
        size: groundSize,
        color: "primary",
        color2: "secondary",
        color3: fx.recoloured("ground") ? "accent" : hot,
        glow: 0.1,
        alpha: (u) => u >= 1 - 1e-8 ? 0 : 1,
        p: { ...groundParams, grow: ramp(0.28, 1, ease.outCubic) },
        close: groundClose
      });
    }
    fx.shape(scorchedGround, {
      name: "ground",
      at: flat ? OPEN : 0,
      space: "ground",
      pos: [0, 0],
      size: groundSize,
      color: "primary",
      color2: "secondary",
      color3: fx.recoloured("ground") ? "accent" : hot,
      glow: soft ? 0.55 : 0.1,
      alpha: 1,
      p: groundParams,
      close: groundClose
    });
    const emitSpan = calm ? 1.85 : clamp01(1 - (crawl - 0.2) * 0.34) * 1.15 + 0.72;
    const pointTipUp = (p) => {
      p.rot += Math.PI;
    };
    const tongue = fx.recoloured("flames") ? ["accent", "accent", "primary", "secondary"] : [hot, "primary", "secondary"];
    const tonguesPerPatch = 5.5 + 1.5 * Math.min(fH, 1.5);
    const aspectMin = 1.05 + 0.24 * fH;
    const aspectMax = 1.42 + 0.36 * fH;
    for (let g = 0; g < GROUPS; g += 1) {
      const coords = groupPatches[g];
      for (const [x, y] of coords ?? []) {
        const closeGroup = { size: groupClose(g) };
        fx.sprites({
          name: "flames",
          sprite: "drop",
          at: g * 0.26,
          dur: PERIOD,
          count: tonguesPerPatch * n,
          emit: emitSpan,
          life: [0.3, 0.5],
          from: { shape: "box", w: 0.3, h: 0.1, at: [x, y + 0.08] },
          dir: UP3,
          spread: 0.34,
          speed: [0.42 * fH, 0.92 * fH],
          gravity: -2.2 * fH,
          drag: 1.55,
          size: [0.165 * fS, 0.275 * fS],
          aspect: [aspectMin, aspectMax],
          rot: "velocity",
          sizeOver: keys([0, 0.42], [0.22, 1.08], [0.76, 0.85], [1, 0]),
          alpha: soft ? 0.94 : 1,
          alphaOver: fade(0.08, 0.28),
          wobble: calm ? void 0 : { amp: 0.07, freq: 4.5 },
          color: tongue,
          glow: soft ? 0.9 : 0.16,
          each: pointTipUp,
          close: closeGroup
        });
      }
    }
    const allPatches = groupPatches.flat();
    for (const [x, y] of allPatches) {
      fx.sprites({
        name: "flames",
        loop: false,
        sprite: "drop",
        count: Math.max(6 / patchCount, 1.8) * n,
        emit: 0.06,
        life: [0.28, 0.44],
        from: { shape: "box", w: 0.3, h: 0.1, at: [x, y + 0.08] },
        dir: UP3,
        spread: 0.36,
        speed: [0.42 * fH, 0.88 * fH],
        gravity: -2 * fH,
        drag: 1.6,
        size: [0.16 * fS, 0.25 * fS],
        aspect: [aspectMin, aspectMax],
        rot: "velocity",
        sizeOver: keys([0, 0.6], [0.2, 1], [0.78, 0.84], [1, 0]),
        alphaOver: fade(0.04, 0.28),
        color: tongue,
        glow: soft ? 0.9 : 0.16,
        each: pointTipUp
      });
    }
    const emberRate = fx.p.embers * n;
    const emberRise = 0.68 + 0.35 * fH;
    if (emberRate > 0) {
      fx.sprites({
        name: "embers",
        sprite: "spark",
        rate: emberRate,
        life: [0.65, 1],
        from: { shape: "box", w: 1.65 * R, h: 0.82 * R, at: [0, 0.1] },
        dir: UP3,
        spread: 0.52,
        speed: [0.4 * emberRise, 0.92 * emberRise],
        gravity: -1.05 * emberRise,
        drag: 0.72,
        size: [0.052, 0.084],
        aspect: [1.15, 1.9],
        sizeOver: keys([0, 0.35], [0.16, 1], [0.75, 0.85], [1, 0]),
        alphaOver: fade(0.1, 0.28),
        wobble: calm ? void 0 : { amp: 0.12, freq: 2.4 },
        color: [hot, "primary", "accent"],
        glow: soft ? 0.95 : 0.22,
        // Embers linger longer than the dying patches before shrinking cleanly away before RELEASE ends.
        close: { size: keys([0, 1], [0.62, 0.85], [0.88, 0]) }
      });
      fx.sprites({
        name: "embers",
        when: "stop",
        sprite: "mote",
        count: Math.max(8, Math.round(fx.p.embers * 0.65)) * n,
        emit: 0.3,
        life: [0.18, 0.24],
        from: { shape: "box", w: 1.55 * R, h: 0.78 * R, at: [0, 0.12] },
        dir: UP3,
        spread: 0.5,
        speed: [0.8 * emberRise, 1.5 * emberRise],
        gravity: -1.35 * emberRise,
        drag: 0.78,
        size: [0.055, 0.085],
        sizeOver: keys([0, 0.55], [0.22, 1], [0.75, 0.88], [1, 0]),
        alphaOver: fade(0.05, 0),
        wobble: calm ? void 0 : { amp: 0.08, freq: 2.2 },
        color: [hot, "primary", "secondary"],
        glow: soft ? 0.92 : 0.22
      });
    }
    if (smokeStr > 0) {
      fx.sprites({
        name: "smoke",
        sprite: "puff",
        rate: (isPixel ? 2.5 + 3 * smokeStr : 4 + 5.5 * smokeStr) * n,
        life: [0.75, 1],
        from: { shape: "box", w: 1.58 * R, h: 0.76 * R, at: [0, 0.22] },
        dir: UP3,
        spread: 0.55,
        speed: [0.35 * emberRise, 0.7 * emberRise],
        gravity: -0.82 * emberRise,
        drag: 1.12,
        size: isPixel ? [0.095 * (0.75 + 0.16 * smokeStr), 0.15 * (0.75 + 0.16 * smokeStr)] : [0.14 * (0.75 + 0.18 * smokeStr), 0.24 * (0.75 + 0.18 * smokeStr)],
        sizeOver: keys([0, 0.3], [0.24, 0.95], [0.78, 1.08], [1, 0]),
        alpha: isPixel ? 0.88 : soft ? clamp01(0.18 + 0.1 * smokeStr) : clamp01(0.68 + 0.14 * smokeStr),
        alphaOver: isPixel ? fade(0.08, 0.12) : fade(0.18, 0.4),
        rot: [0, TAU],
        spin: calm ? 0 : [-0.8, 0.8],
        wobble: calm ? void 0 : { amp: 0.12, freq: 1.4 },
        color: fx.recoloured("smoke") ? ["secondary", "primary", "secondary"] : ["secondary", "dark", "dark"],
        glow: 0,
        close: { size: keys([0, 1], [0.46, 0]) }
      });
    }
    fx.light({
      name: "light",
      pos: [0, 0.35],
      color: "primary",
      intensity: (u) => 0.7 + 0.2 * (calm ? 0 : Math.sin(u * TAU * 3) * 0.5 + 0.5 * Math.cos(u * TAU * 2)) * Math.min(crawl, 1.5),
      radius: R * 2.4 + 1.2,
      close: { alpha: fall(0.1, ease.out) }
    });
    fx.sound("whoosh", { volume: 0.55, pitch: 0.72 });
    fx.sound("rain", { loop: true, volume: 0.34, pitch: 0.75 });
    fx.sound("pop", { at: 0.35, volume: 0.26, pitch: 1.25 });
    fx.sound("whoosh", { when: "stop", volume: 0.42, pitch: 0.88 });
    if (!calm) {
      fx.feel({ shake: 0.03 });
    }
  }
  var burning_ground_default = defineEffect({
    id: "fire.burning-ground",
    title: "Burning ground",
    category: "fire",
    use: "An area of ground is ablaze with crawling patches of low fire, glowing scorched earth, drifting embers and thin smoke. Play it centred on the burning area and stop it when the fire dies out.",
    find: {
      en: ["burning ground", "fire patch", "napalm", "firebomb", "ground fire", "burning field", "scorch", "flaming floor", "hazard fire", "ember bed"],
      zh: ["\u71C3\u70E7\u5730\u9762", "\u5730\u9762\u8D77\u706B", "\u706B\u6D77", "\u707C\u70E7\u5730\u9762", "\u706B\u7130\u533A\u57DF", "\u51DD\u56FA\u6C7D\u6CB9", "\u7126\u571F"]
    },
    events: ["fire.burn", "debuff.burn"],
    timing: "loop",
    duration: PERIOD,
    release: RELEASE2,
    attack: 0.14,
    extent: 2.35,
    center: [0, 0.25],
    extentMax: 4.3,
    elemental: true,
    params: {
      radius: { default: 1.65, min: 0.8, max: 3, about: "Radius of the burning ground area in units; 1.65 covers a wide patch several characters across." },
      patches: { default: 8, min: 3, max: 16, about: "Number of small scattered flame patches crawling across the ground; rounded to a whole number." },
      flameHeight: { default: 1, min: 0.45, max: 2, about: "Height of the low dancing flames: 0.45 is smouldering low tongues, 2 is lively knee-high fire." },
      flameSize: { default: 1, min: 0.5, max: 1.8, about: "Thickness and size of each licking flame tongue." },
      crawl: { default: 1, min: 0.2, max: 2, about: "How strongly the scattered patches flare up and die down on their own rhythms." },
      embers: { default: 20, min: 0, max: 50, about: "Glowing embers drifting upward across the burning area per second, 0 for none." },
      smoke: { default: 1, min: 0, max: 2.2, about: "Amount of thin smoke rising and drifting off the burning ground; 0 leaves clean flames." },
      glowFloor: { default: 1, min: 0, max: 2, about: "Brightness of the scorched glowing floor and ember fissures between the patches; 0 hides the scorched bed." }
    },
    variants: {
      napalm: {
        about: "Sticky scorching chemical fire: wide blazing orange patches, thicker flames, dense embers and heavy drifting smoke.",
        colors: ["#ff881a", "#b31f00", "#fff07a"],
        params: { radius: 2.3, patches: 12, flameHeight: 1.45, flameSize: 1.3, smoke: 1.8, embers: 34 }
      },
      wildfire: {
        about: "Fast-crawling grassfire: a wide field of rapidly flaring patches driven sideways by wind with a shower of sparks.",
        colors: ["#ff6a00", "#9e1c00", "#ffd84a"],
        params: { radius: 2.6, patches: 15, flameHeight: 0.9, crawl: 1.8, embers: 42, smoke: 0.6 },
        speed: 1.35,
        wind: 2.2
      },
      smoulder: {
        about: "Dying coals after a blaze: very low sparse flames over a bright cracked coal bed with lazy smoke and drifting embers.",
        colors: ["#ff4d1a", "#661208", "#ffad5c"],
        params: { patches: 5, flameHeight: 0.5, flameSize: 0.75, glowFloor: 1.7, embers: 28, smoke: 1.5 },
        speed: 0.7
      },
      hellfire: {
        about: "Cursed violet-crimson ground: eerie supernatural flames with jagged diamond embers, glowing fissures and no smoke.",
        colors: ["#d63bff", "#5c0866", "#ff9cf0"],
        shapes: { spark: "diamond", mote: "diamond" },
        params: { patches: 10, flameHeight: 1.35, glowFloor: 1.5, smoke: 0 },
        parts: { smoke: { off: true } }
      },
      campfire: {
        about: "A compact burning patch: tight radius with four lively warm patches and clean sparks for a small hazard tile.",
        params: { radius: 0.9, patches: 4, flameHeight: 1.15, embers: 14, smoke: 0.7 },
        volume: 0.7
      }
    },
    build(fx) {
      make2(fx, false);
    },
    reduced(fx) {
      make2(fx, true);
    }
  });

  // shapes/flamethrower.ts
  var PERIODIC_NOISE_GLSL = `
float ftNoise(vec2 p, vec2 per) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(mod(i, per));
  float b = hash21(mod(i + vec2(1.0, 0.0), per));
  float c = hash21(mod(i + vec2(0.0, 1.0), per));
  float d = hash21(mod(i + vec2(1.0, 1.0), per));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`;
  var pilotFlame = defineShape({
    name: "pilot-flame",
    about: "A small flickering pilot flame anchored near uv.x = -0.52 and pointing along +x: c1 hot core wrapped in c0 flame and c2 rim. Rotate with the nozzle aim and shrink on stop.",
    params: {
      /** Flame length factor, 0..1.2 (shrinks to 0 on nozzle cutoff). */
      length: 1,
      /** Half-width in uv units. */
      width: 0.34,
      /** Flicker cycles per period (whole number for seamless looping; 0 holds steady). */
      flow: 3,
      /** Constant per-play offset, 0..1. */
      phase: 0,
      /** 1 for opaque flat-theme cel bands; 0 for soft glowing flame. */
      solid: 0
    },
    glsl: `${PERIODIC_NOISE_GLSL}
vec4 shape(vec2 uv) {
  float S = clamp(p_solid, 0.0, 1.0);
  if (p_length <= 0.02 || p_width <= 0.02) return vec4(0.0);

  float x0 = -0.52;
  float len = 1.08 * p_length;
  float s = clamp((uv.x - x0) / len, 0.0, 1.0);
  float nx = ((uv.x - x0) / len) * 2.0 - 1.0;

  float cycles = floor(p_flow + 0.5);
  float xOff = U * 4.0 * cycles;
  float ph = fract(p_phase) * 8.0;
  float flick = ftNoise(vec2(nx * 2.2 - xOff, ph + 1.3), vec2(4.0, 8.0)) - 0.5;
  float sway = flick * 0.16 * s * s;

  // Teardrop profile along +x: rounded base at nozzle, sharp licking tip ahead, well inside the quad border.
  float pinch = mix(1.12, 0.14, pow(s, 1.25));
  float localW = max(0.03, p_width * pinch * (1.0 + 0.18 * flick));
  float r = length(vec2(nx, (uv.y - sway) / localW));
  float d = (r - 1.0) * min(localW, len * 0.35);

  float border = (1.0 - smoothstep(0.72, 0.94, abs(uv.x))) * (1.0 - smoothstep(0.72, 0.94, abs(uv.y)));
  float body = fill(d) * mix(border, step(0.02, border), S);
  float haloA = (1.0 - S) * EDGE * 0.58 * halo(max(d, 0.0), 0.15) * border;
  float a = max(body, haloA);

  float inward = clamp(-d / max(p_width * 0.5, 0.04), 0.0, 1.0);
  vec3 softCol = mix(c2, c0, smoothstep(0.0, 0.35, inward));
  softCol = mix(softCol, c1, smoothstep(0.35, 0.85, inward + (1.0 - s) * 0.32));
  vec3 flatCol = mix(c2, c0, step(0.18, inward));
  flatCol = mix(flatCol, c1, step(0.48, inward + (1.0 - s) * 0.28));
  vec3 rgb = mix(softCol, flatCol, S);

  float inkD = d * max(1.0, 0.24 / max(localW, 0.04));
  return vec4(inked(rgb, inkD), clamp(a, 0.0, 1.0));
}`
  });
  var flameJet = defineShape({
    name: "flame-jet",
    about: "A pressurized roaring flame spear anchored at uv.x = -0.88 shooting along +x: narrow and white-hot at the nozzle, flaring into turbulent tongues ahead to bridge smoothly into a puff cone.",
    params: {
      /** Stream length factor, 0..1.1 (drops to 0 when nozzle cuts off). */
      length: 1,
      /** Widening cone half-width at the far end, in uv units. */
      spread: 0.54,
      /** Turbulence strength along the licking front edge. */
      turb: 1,
      /** Outward scroll cycles per period (whole number; 0 holds steady). */
      flow: 4,
      /** Constant per-play offset, 0..1. */
      phase: 0,
      /** 1 for opaque flat-theme cel bands; 0 for glowing soft plasma jet. */
      solid: 0
    },
    glsl: `${PERIODIC_NOISE_GLSL}
vec4 shape(vec2 uv) {
  float S = clamp(p_solid, 0.0, 1.0);
  if (p_length <= 0.02 || p_spread <= 0.02) return vec4(0.0);

  float x0 = -0.78;
  float len = 1.36 * p_length;
  float s = clamp((uv.x - x0) / len, 0.0, 1.0);
  float nx = ((uv.x - x0) / len) * 2.0 - 1.0;

  // Periodic outward-scrolling flame turbulence along +x (integer cycles of per.x = 4.0).
  float cycles = floor(p_flow + 0.5);
  float xOff = U * 4.0 * cycles;
  float ph = fract(p_phase) * 8.0;
  float n1 = ftNoise(vec2(nx * 2.1 - xOff, uv.y * 3.8 + ph), vec2(4.0, 8.0));
  float n2 = ftNoise(vec2(nx * 4.2 - xOff * 2.0, uv.y * 7.2 - ph * 0.7 + 1.9), vec2(8.0, 16.0));
  float ridge = pow(1.0 - abs(n1 * 2.0 - 1.0), 1.4);
  float turb = (0.62 * n1 + 0.38 * n2 - 0.45) * p_turb;

  // Cone widens from tight nozzle beam (s=0) into ragged forward-licking flame tongues (s=1).
  float sway = (ftNoise(vec2(nx * 1.4 - xOff, ph + 3.1), vec2(4.0, 8.0)) - 0.5) * 0.16 * p_turb * s;
  float y = uv.y - sway;
  float lick = min(0.32, (0.24 * ridge + 0.14 * max(0.0, turb)) * p_turb) * smoothstep(0.15, 0.9, s);
  float nxL = nx - lick;
  float sL = clamp(nxL * 0.5 + 0.5, 0.0, 1.0);

  float coneW = mix(0.12, p_spread, pow(sL, 0.72)) * (1.0 - 0.55 * pow(sL, 3.2));
  float sideLick = (0.28 * ridge - 0.1) * p_turb * smoothstep(0.08, 0.55, sL) * p_spread;
  float localW = max(0.035, coneW + sideLick);

  float r = length(vec2(nxL, y / localW));
  float d = (r - 1.0) * min(localW, len * 0.32);

  float border = (1.0 - smoothstep(0.76, 0.95, abs(uv.x))) * (1.0 - smoothstep(0.76, 0.95, abs(uv.y)));
  // Taper alpha gently at the far tip on soft themes so the jet melts smoothly into the puff sim.
  float tipBlend = mix(1.0 - smoothstep(0.68, 0.98, s), 1.0, S);
  float body = fill(d) * mix(border * tipBlend, step(0.02, border), S);
  float haloA = (1.0 - S) * EDGE * 0.52 * halo(max(d, 0.0), 0.16) * border * tipBlend;
  float a = max(body, haloA);

  float inward = clamp(-d / max(localW * 0.65, 0.05), 0.0, 1.0);
  float heat = clamp((1.0 - s * 0.85) * 0.72 + inward * 0.55 + 0.2 * (n2 - 0.4), 0.0, 1.0);

  vec3 softCol = mix(c2, c0, smoothstep(0.0, 0.36, heat));
  softCol = mix(softCol, c1, smoothstep(0.56, 0.96, heat));
  vec3 flatCol = mix(c2, c0, step(0.24, heat));
  flatCol = mix(flatCol, c1, step(0.62, heat));
  vec3 rgb = mix(softCol, flatCol, S);

  float inkD = d * max(1.0, 0.24 / max(localW, 0.04));
  return vec4(inked(rgb, inkD), clamp(a, 0.0, 1.0));
}`
  });

  // effects/fire/flamethrower.ts
  var PERIOD2 = 2;
  var RELEASE3 = 0.72;
  var FLAT_SHRINK = RELEASE3 * 0.37;
  function aimAngle(target) {
    if (!target) return 0;
    const len = Math.hypot(target[0], target[1]);
    return len > 0.05 ? Math.atan2(target[1], target[0]) : 0;
  }
  function make3(fx, calm) {
    const range = fx.p.range;
    const cone = fx.p.cone;
    const puffScale = fx.p.puffSize;
    const rise = fx.p.rise;
    const turb = calm ? fx.p.turbulence * 0.25 : fx.p.turbulence;
    const pilotScale = fx.p.pilot;
    const soft = fx.look.edge > 0.2;
    const flat = fx.look.solid > 0;
    const pixel = fx.look.theme.pixel > 0;
    const phase2 = fx.rand.next();
    const pilotClose = keys([0, 1], [0.14, 0]);
    const flatLeft = (io) => soft || !io.stopped ? 1 : Math.max(0, 1 - io.sinceStop / FLAT_SHRINK);
    const simAim = (io) => aimAngle(io.target);
    const liveAim = () => aimAngle(fx.target);
    const smokeColor = fx.recoloured("smoke", true) ? "primary" : fx.recoloured() ? "secondary" : "dark";
    const smokeSeed = fx.rand.int(2147483647);
    const smokeInit = () => ({ rng: new Rng(smokeSeed), items: [], owed: 0, opened: false, t: 0 });
    const smokeStep = (s, dt, t, io) => {
      const rng = s.rng;
      const curRange = Math.max(1.2, Math.min(6, io.input("range", range)));
      const a0 = simAim(io);
      const spawn = () => {
        const a = a0 + rng.range(-cone * 0.65, cone * 1.05);
        const startOff = rng.range(0.45, 0.9) * Math.min(curRange * 0.26, 0.95);
        const remRange = Math.max(0.8, curRange - startOff * 0.85);
        const spd = remRange * rng.range(2, 2.75) * (calm ? 0.8 : 1);
        const base = (0.14 + 0.08 * rng.next()) * puffScale;
        const item = {
          x: Math.cos(a0) * startOff,
          y: Math.sin(a0) * startOff + 0.08,
          z: 0,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd + 0.22 * rise * io.gravity,
          vz: 0,
          age: 0,
          life: rng.range(0.48, 0.65),
          size0: base,
          size1: base * rng.range(2.3, 3.1),
          rot: rng.angle(),
          spin: calm ? 0 : rng.range(-2.2, 2.2),
          curl: rng.sign() * rng.range(0.6, 1.3) * turb,
          phase: rng.next() * TAU,
          r: rng.next()
        };
        item.z = (item.r - 0.5) * 0.08;
        item.vz = Math.sin(item.phase + item.r * 4.7) * spd * Math.sin(cone) * 0.9;
        s.items.push(item);
      };
      if (!io.stopped && fx.p.smoke > 0) {
        s.owed += fx.p.smoke * io.intensity * io.density * dt;
        while (s.owed >= 1 && s.items.length < 70 * io.density) {
          s.owed -= 1;
          spawn();
        }
      }
      for (let i = s.items.length - 1; i >= 0; i -= 1) {
        const p = s.items[i];
        p.age += dt;
        const u = p.age / p.life;
        if (u >= 1) {
          s.items.splice(i, 1);
        } else {
          const drag = Math.exp(-2.6 * dt);
          p.vx = p.vx * drag + io.wind * dt;
          p.vy = p.vy * Math.exp(-1.55 * dt) + rise * 2.3 * io.gravity * dt;
          p.vz *= drag;
          const swirl = Math.sin(p.age * 7 + p.phase) * p.curl * u;
          p.x += (p.vx + swirl * 0.32) * dt;
          p.y += (p.vy + Math.cos(p.age * 5.5 + p.phase) * p.curl * 0.28 * u) * dt;
          p.z += (p.vz + Math.cos(p.age * 6.2 + p.phase * 1.7) * p.curl * 0.32 * u) * dt;
          p.rot += p.spin * dt;
        }
      }
      s.t = t + dt;
    };
    const smokeDraw = (s, pen, lt, io) => {
      const gone = flatLeft(io);
      if (gone <= 0) return;
      const rem = Math.max(0, Math.min(1 / 60, lt - s.t));
      for (const p of s.items) {
        const u = (p.age + rem) / p.life;
        if (u < 1) {
          const grow = ease.out(Math.min(1, u * 1.4));
          const endShrink = u > 0.72 ? 1 - ease.in((u - 0.72) / 0.28) : 1;
          const size = (p.size0 + (p.size1 - p.size0) * grow) * (soft ? 1.15 : endShrink) * gone;
          if (size > 0.015) {
            const fadeIn = Math.min(1, u / 0.24);
            const fadeOut = u > 0.55 ? 1 - (u - 0.55) / 0.45 : 1;
            pen.mark({
              x: p.x + p.vx * rem,
              y: p.y + p.vy * rem,
              z: p.z + p.vz * rem,
              size: pixel ? size * 0.78 : size,
              sprite: "puff",
              color: smokeColor,
              alpha: soft ? 0.44 * fadeIn * fadeOut : 1,
              rot: p.rot + p.spin * rem,
              glow: 0,
              rand: p.r
            });
          }
        }
      }
    };
    fx.sim({ name: "smoke", facing: "upright", init: smokeInit, step: (s, dt, t, _rng, io) => smokeStep(s, dt, t, io), draw: (s, pen, lt, io) => smokeDraw(s, pen, lt, io) });
    const flameSeed = fx.rand.int(2147483647);
    const hot = fx.recoloured("flames") ? "accent" : "core";
    const flameInit = () => ({ rng: new Rng(flameSeed), items: [], owed: 0, opened: false, t: 0 });
    const flameStep = (s, dt, t, io) => {
      const rng = s.rng;
      const curRange = Math.max(1.2, Math.min(6, io.input("range", range)));
      const rate = Math.max(0, io.input("density", fx.p.density));
      const a0 = simAim(io);
      const spawn = (ageOffset) => {
        const bias = (rng.next() + rng.next() - 1) * cone;
        const a = a0 + bias;
        const spd = curRange * rng.range(2.55, 3.35) * (calm ? 0.8 : 1);
        const startSize = rng.range(0.11, 0.17) * puffScale;
        const endSize = rng.range(0.39, 0.56) * puffScale * (0.86 + 0.3 * Math.abs(bias / Math.max(cone, 0.08)));
        const life = rng.range(0.42, 0.58);
        const p = {
          x: Math.cos(a0) * 0.12,
          y: Math.sin(a0) * 0.12,
          z: 0,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 0,
          age: 0,
          life,
          size0: startSize,
          size1: endSize,
          rot: rng.angle(),
          spin: calm ? 0 : rng.range(-4.5, 4.5),
          curl: rng.sign() * rng.range(0.8, 1.7) * turb,
          phase: rng.next() * TAU,
          r: rng.next()
        };
        p.vz = Math.sin(p.phase + p.r * 5.1) * spd * Math.sin(cone) * 0.85;
        if (ageOffset > 0 && ageOffset < life * 0.7) {
          p.age = ageOffset;
          const dFrac = (1 - Math.exp(-2.45 * ageOffset)) / 2.45;
          p.x += p.vx * dFrac;
          p.y += p.vy * dFrac + 0.5 * rise * 1.9 * io.gravity * ageOffset * ageOffset;
          p.z += p.vz * dFrac;
          p.vx *= Math.exp(-2.45 * ageOffset);
          p.vy = p.vy * Math.exp(-1.55 * ageOffset) + rise * 1.9 * io.gravity * ageOffset;
          p.vz *= Math.exp(-2.45 * ageOffset);
        }
        s.items.push(p);
      };
      if (!s.opened) {
        s.opened = true;
        const burst2 = Math.max(5, Math.round(rate * 0.15 * io.intensity * io.density));
        for (let i = 0; i < burst2; i += 1) spawn(rng.range(0, 0.06));
      }
      if (!io.stopped) {
        s.owed += rate * io.intensity * io.density * dt;
        while (s.owed >= 1 && s.items.length < 130 * io.density) {
          s.owed -= 1;
          spawn(0);
        }
      }
      for (let i = s.items.length - 1; i >= 0; i -= 1) {
        const p = s.items[i];
        p.age += dt;
        const u = p.age / p.life;
        if (u >= 1) {
          s.items.splice(i, 1);
        } else {
          const dragX = Math.exp(-2.45 * dt);
          const dragY = Math.exp(-1.55 * dt);
          p.vx = p.vx * dragX + io.wind * dt;
          p.vy = p.vy * dragY + rise * 1.95 * io.gravity * dt;
          p.vz *= dragX;
          const billow = p.curl * u * u;
          const nx = -Math.sin(a0);
          const ny = Math.cos(a0);
          const wave = Math.sin(p.age * 11 + p.phase) * billow;
          p.x += (p.vx + nx * wave * 0.62) * dt;
          p.y += (p.vy + ny * wave * 0.62) * dt;
          p.z += (p.vz + Math.cos(p.age * 9.5 + p.phase * 1.3) * billow * 0.62) * dt;
          p.rot += p.spin * dt;
        }
      }
      s.t = t + dt;
    };
    const flameDraw = (s, pen, lt, io) => {
      const gone = flatLeft(io);
      if (gone <= 0) return;
      const rem = Math.max(0, Math.min(1 / 60, lt - s.t));
      for (const p of s.items) {
        const u = (p.age + rem) / p.life;
        if (u < 1) {
          const expand = ease.outCubic(Math.min(1, u * 1.15));
          const tailShrink = u > 0.64 ? 1 - ease.in((u - 0.64) / 0.36) : 1;
          const rawSize = (p.size0 + (p.size1 - p.size0) * expand) * tailShrink * gone;
          if (rawSize > 0.015) {
            const px = p.x + p.vx * rem;
            const py = p.y + p.vy * rem;
            const pz = p.z + p.vz * rem;
            const pr = p.rot + p.spin * rem;
            const role = u < 0.34 ? hot : u < 0.64 ? "primary" : "secondary";
            if (soft) {
              const a = Math.min(1, u / 0.08) * (u > 0.56 ? 1 - ease.in((u - 0.56) / 0.44) : 1);
              const velRot = Math.atan2(p.vy, p.vx);
              const stretch = 1.38 - 0.3 * u;
              pen.mark({
                x: px,
                y: py,
                z: pz,
                size: rawSize * 1.25,
                sprite: "mote",
                color: role,
                alpha: (role === hot ? 0.52 : role === "primary" ? 0.48 : 0.44) * a,
                glow: role === "secondary" ? 0.5 : 0.78,
                rand: p.r
              });
              pen.mark({
                x: px,
                y: py,
                z: pz,
                size: rawSize * 0.88,
                aspect: stretch,
                rot: velRot,
                sprite: "disc",
                color: role,
                alpha: (role === hot ? 0.76 : role === "primary" ? 0.66 : 0.54) * a,
                glow: role === "secondary" ? 0.42 : 0.72,
                rand: p.r
              });
              if (u > 0.25) {
                pen.mark({
                  x: px,
                  y: py,
                  z: pz,
                  size: rawSize * 1.12,
                  sprite: "puff",
                  color: role,
                  alpha: 0.3 * a,
                  rot: pr,
                  glow: 0.3,
                  rand: p.r
                });
              }
            } else {
              pen.mark({
                x: px,
                y: py,
                z: pz,
                size: pixel ? rawSize * 0.88 : rawSize,
                sprite: "puff",
                color: role,
                alpha: 1,
                rot: pr,
                glow: 0,
                rand: p.r
              });
            }
          }
        }
      }
    };
    fx.sim({ name: "flames", facing: "upright", init: flameInit, step: (s, dt, t, _rng, io) => flameStep(s, dt, t, io), draw: (s, pen, lt, io) => flameDraw(s, pen, lt, io) });
    const jetLen = Math.min(range * 0.46, 2.05) * (0.72 + 0.28 * pilotScale);
    const jetQuadX = jetLen * 0.74;
    const jetQuadY = Math.max(0.32, jetLen * Math.tan(Math.max(cone, 0.14)) * 1.24);
    fx.shape(flameJet, {
      name: "jet",
      facing: "upright",
      pos: () => {
        const a = liveAim();
        const off2 = jetQuadX * 0.78;
        return [Math.cos(a) * off2, Math.sin(a) * off2, 0];
      },
      rot: () => liveAim(),
      size: [jetQuadX, jetQuadY],
      color: "primary",
      color2: fx.recoloured("jet") ? "accent" : "core",
      color3: "secondary",
      glow: soft ? 0.8 : 0,
      alpha: soft ? 0.92 : 1,
      p: {
        length: 1,
        spread: Math.min(0.68, 0.34 + cone * 0.5),
        turb: Math.min(1.5, 0.4 + turb * 0.6),
        flow: calm ? 0 : 4,
        phase: phase2,
        solid: flat ? 1 : 0
      },
      close: { size: pilotClose }
    });
    const pilotW = 0.34 * pilotScale;
    const pilotH = 0.24 * pilotScale;
    if (soft) {
      fx.shape(glow, {
        name: "pilot",
        facing: "upright",
        pos: () => {
          const a = liveAim();
          return [Math.cos(a) * 0.14 * pilotScale, Math.sin(a) * 0.14 * pilotScale, 0];
        },
        size: 0.44 * pilotScale,
        color: "primary",
        color2: "core",
        glow: 0.85,
        alpha: (u) => 0.55 + 0.15 * pulse(6)(u),
        p: { power: 1.8 },
        close: { size: pilotClose, alpha: pilotClose }
      });
    }
    fx.shape(pilotFlame, {
      name: "pilot",
      facing: "upright",
      pos: () => {
        const a = liveAim();
        const off2 = pilotW * 0.52;
        return [Math.cos(a) * off2, Math.sin(a) * off2, 0];
      },
      rot: () => liveAim(),
      size: [pilotW, pilotH],
      color: "primary",
      color2: "core",
      color3: "secondary",
      glow: soft ? 0.92 : 0,
      p: { length: 1, width: 0.34, flow: calm ? 0 : 3, phase: (phase2 + 0.41) % 1, solid: flat ? 1 : 0 },
      close: { size: pilotClose }
    });
    const emberSeed = fx.rand.int(2147483647);
    const emberInit = () => ({ rng: new Rng(emberSeed), items: [], owed: 0, opened: false, t: 0 });
    const emberStep = (s, dt, t, io) => {
      const rng = s.rng;
      const curRange = Math.max(1.2, Math.min(6, io.input("range", range)));
      const a0 = simAim(io);
      const spawn = () => {
        const a = a0 + rng.range(-cone * 0.42, cone * 0.98);
        const startOff = rng.range(0.15, 0.7) * Math.min(curRange * 0.3, 1.1);
        const remRange = Math.max(0.8, curRange - startOff * 0.85);
        const spd = remRange * rng.range(2.05, 2.95) * (calm ? 0.78 : 1);
        const item = {
          x: Math.cos(a0) * startOff,
          y: Math.sin(a0) * startOff + 0.06,
          z: 0,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd + 0.3 * rise * io.gravity,
          vz: 0,
          age: 0,
          life: rng.range(0.4, 0.62),
          size0: rng.range(0.055, 0.09),
          size1: 0.02,
          rot: a,
          spin: 0,
          curl: rng.sign() * rng.range(1, 2.2) * Math.max(0.3, turb),
          phase: rng.next() * TAU,
          r: rng.next()
        };
        item.vz = Math.sin(item.phase + item.r * 6.3) * spd * Math.sin(cone) * 1.1;
        s.items.push(item);
      };
      if (!io.stopped && fx.p.embers > 0) {
        s.owed += fx.p.embers * io.intensity * io.density * dt;
        while (s.owed >= 1 && s.items.length < 90 * io.density) {
          s.owed -= 1;
          spawn();
        }
      }
      for (let i = s.items.length - 1; i >= 0; i -= 1) {
        const p = s.items[i];
        p.age += dt;
        const u = p.age / p.life;
        if (u >= 1) {
          s.items.splice(i, 1);
        } else {
          p.vx = p.vx * Math.exp(-2.2 * dt) + io.wind * dt;
          p.vy = p.vy * Math.exp(-1.35 * dt) + rise * 2.45 * io.gravity * dt;
          p.vz *= Math.exp(-2.2 * dt);
          const jitterY = Math.sin(p.age * 16 + p.phase) * p.curl * 0.5;
          p.x += p.vx * dt;
          p.y += (p.vy + jitterY) * dt;
          p.z += (p.vz + Math.cos(p.age * 14 + p.phase * 1.5) * p.curl * 0.5) * dt;
          p.rot = Math.atan2(p.vy + jitterY, p.vx);
        }
      }
      s.t = t + dt;
    };
    const emberDraw = (s, pen, lt, io) => {
      const gone = flatLeft(io);
      if (gone <= 0) return;
      const rem = Math.max(0, Math.min(1 / 60, lt - s.t));
      for (const p of s.items) {
        const u = (p.age + rem) / p.life;
        if (u < 1) {
          const shrink = u > 0.55 ? 1 - ease.in((u - 0.55) / 0.45) : 1;
          const size = p.size0 * shrink * gone;
          if (size > 0.012) {
            const spd = Math.hypot(p.vx, p.vy);
            const role = u < 0.28 ? "core" : u < 0.68 ? "primary" : "secondary";
            pen.mark({
              x: p.x + p.vx * rem,
              y: p.y + p.vy * rem,
              z: p.z + p.vz * rem,
              size: pixel ? Math.max(size, 0.04) : size,
              aspect: pixel ? 1 : Math.min(3.2, 1.3 + spd * 0.32),
              rot: p.rot,
              sprite: u < 0.55 ? "spark" : "mote",
              color: role,
              alpha: soft ? u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1 : 1,
              glow: soft ? 1 : 0,
              rand: p.r
            });
          }
        }
      }
    };
    fx.sim({ name: "embers", facing: "upright", init: emberInit, step: (s, dt, t, _rng, io) => emberStep(s, dt, t, io), draw: (s, pen, lt, io) => emberDraw(s, pen, lt, io) });
    fx.light({
      name: "flames",
      pos: [range * 0.36, 0.22, 0],
      color: "primary",
      intensity: (u) => 1.15 + 0.25 * (calm ? 0 : pulse(4)(u)),
      radius: range * 1.4 + 1.2,
      close: { alpha: keys([0, 1], [0.65, 0]) }
    });
    fx.sound("whoosh", { volume: 0.85, pitch: 0.9 });
    fx.sound("rain", { loop: true, volume: 0.72, pitch: 0.55 });
    fx.sound("pop", { when: "stop", volume: 0.45, pitch: 0.72 });
    if (!calm) {
      fx.feel({ shake: 0.09, zoom: 0.012 });
    }
  }
  var flamethrower_default = defineEffect({
    id: "fire.flamethrower",
    title: "Flamethrower",
    category: "fire",
    use: "A continuous stream of fire sprayed from a nozzle or dragon mouth along +x or toward a live aim point; stop when the spray cuts off.",
    find: {
      en: ["flamethrower", "fire stream", "dragon breath", "flame jet", "fire cone", "blowtorch", "fire spray", "pyro"],
      zh: ["\u706B\u7130\u55B7\u5C04\u5668", "\u55B7\u706B", "\u9F99\u606F", "\u70C8\u7130\u55B7\u6D41", "\u706B\u67F1\u55B7\u5C04", "\u706B\u7130\u55B7\u96FE"]
    },
    events: ["fire.burn"],
    timing: "reactive",
    duration: PERIOD2,
    release: RELEASE3,
    attack: 0,
    extent: 2.65,
    // Directional along +x with rising smoke and embers along the upper edge.
    center: [1.85, 0.38],
    // At max range 5.2, cone 0.62, puffSize 1.6, rise 4.2 and turbulence 2, puffs reach x ~ 5.9 and y ~ 4.5 (+4.12 from center).
    extentMax: 4.5,
    elemental: true,
    params: {
      range: { default: 3.6, min: 1.8, max: 5.2, about: 'How far the fire stream reaches before burning out, in units. Also live-drivable with handle.set("range", n).' },
      cone: { default: 0.32, min: 0.1, max: 0.62, about: "Half-angle spread of the widening fire cone in radians: 0.1 is a tight torch, 0.62 a wide dragon blast." },
      density: { default: 52, min: 16, max: 95, about: 'Fire puffs emitted from the nozzle per second. Also live-drivable with handle.set("density", n).' },
      puffSize: { default: 1, min: 0.55, max: 1.6, about: "Size of the expanding fire and smoke puffs along the stream." },
      rise: { default: 2.2, min: 0.4, max: 4.2, about: "Upward thermal buoyancy on fire puffs, embers and smoke, multiplied by game gravity." },
      turbulence: { default: 1, min: 0, max: 2, about: "Billowing curl and wobble at the widening far end of the fire cone; 0 streams cleanly straight." },
      embers: { default: 22, min: 0, max: 55, about: "Bright sparks and embers peeling off the top of the flame cone per second, 0 for none." },
      smoke: { default: 14, min: 0, max: 36, about: "Smoke puffs trailing off the upper edge and far tip of the fire per second, 0 for none." },
      pilot: { default: 1, min: 0.3, max: 2, about: "Size of the flickering pilot flame and pressurized jet core at the nozzle mouth." }
    },
    variants: {
      dragon: {
        about: "A dragon's fiery breath: a wide, roaring crimson-gold torrent with huge turbulent billows and showering embers.",
        colors: ["#ff5a14", "#9e0a00", "#ffe46b"],
        params: { range: 4.8, cone: 0.54, density: 84, puffSize: 1.45, turbulence: 1.8, embers: 45 },
        shake: 1.8,
        pitch: 0.75
      },
      blowtorch: {
        about: "A tight blue-white plasma torch: a focused high-speed narrow jet with low rise and no dark smoke.",
        colors: ["#38d9ff", "#0048ff", "#e8fbff"],
        params: { range: 2.6, cone: 0.11, puffSize: 0.65, turbulence: 0.15, rise: 0.6, pilot: 1.5 },
        parts: { smoke: { off: true } },
        pitch: 1.45
      },
      wildfire: {
        about: "A toxic emerald chemical thrower: dense churning green flames that billow wide and pour out thick smoke.",
        colors: ["#52ff3d", "#0b6e1c", "#d8ff70"],
        params: { cone: 0.46, density: 74, puffSize: 1.3, smoke: 34, rise: 2.8 }
      },
      napalm: {
        about: "A heavy slow-rolling incendiary stream: deep amber flames with lingering smoke and trailing cinders.",
        colors: ["#ff7b1a", "#7a1900", "#ffb84d"],
        speed: 0.7,
        params: { range: 4.2, rise: 1.2, smoke: 32, embers: 38, puffSize: 1.35 },
        pitch: 0.8
      },
      sparkler: {
        about: "A compact crisp flame jet for a small turret or trap: short range, light density and no dark smoke.",
        params: { range: 2, cone: 0.2, density: 26, puffSize: 0.7, pilot: 0.7 },
        parts: { smoke: { off: true } },
        volume: 0.65,
        shake: 0.4
      }
    },
    build(fx) {
      make3(fx, false);
    },
    reduced(fx) {
      make3(fx, true);
    }
  });

  // effects/fire/ember-water-flare.ts
  var ember_water_flare_default = defineEffect({
    id: "fire.ember-water-flare",
    title: "Falling embers flare on water",
    category: "fire",
    use: "Place at the waterline below a fire for a shower of cinders that flare on contact and leave widening ripples.",
    find: {
      en: ["falling embers flare on water", "cinders hitting a pond", "sparks sizzling on water", "ember rain with fiery splashes", "hot coals flashing in ripples"],
      zh: ["\u4F59\u70EC\u843D\u6C34\u65F6\u95EA\u71C3", "\u706B\u661F\u843D\u5165\u6C34\u9762", "\u70AD\u706B\u5165\u6C34\u6E85\u8D77\u706B\u82B1", "\u706B\u96E8\u843D\u6C34\u6CDB\u8D77\u6D9F\u6F2A"]
    },
    events: ["water.splash"],
    timing: "once",
    duration: 1.95,
    center: [0, 0.95],
    extent: 2.65,
    extentMax: 3.65,
    kind: "spray",
    objects: [],
    elemental: true,
    params: {
      count: { default: 8, min: 4, max: 13, about: "Number of coals falling into the water." },
      spread: { default: 1.65, min: 0.8, max: 2.2, about: "Half-width of the shower along the surface." },
      height: { default: 2.85, min: 1.6, max: 3.7, about: "Height of the highest cinders over the water." },
      flight: { default: 0.56, min: 0.38, max: 0.7, about: "Seconds for a coal to accelerate down to the water." },
      size: { default: 0.125, min: 0.075, max: 0.17, about: "Radius of the glowing tip of each cinder." },
      flare: { default: 0.64, min: 0.36, max: 0.83, about: "Reach of the star of fire at each contact." },
      ripple: { default: 0.94, min: 0.55, max: 1.28, about: "Outer radius of the expanding surface rings." },
      depth: { default: 0.23, min: 0.13, max: 0.36, about: "Front to back foreshortening of the ripple ellipses." }
    },
    variants: {
      bonfire: {
        about: "A thick shower of fine orange embers strikes a wide stretch of water.",
        colors: ["#ff7927", "#cc3925", "#ffd866"],
        params: { count: 13, spread: 2.2, flight: 0.44, size: 0.08, ripple: 0.67 }
      },
      coals: {
        about: "A few heavy coals fall slowly and throw up tall incandescent fans.",
        params: { count: 4, size: 0.14, flare: 0.68, flight: 0.7, spread: 1.2 },
        speed: 0.86
      },
      moonPool: {
        about: "Low blue sparks skim a still pool and send long silvery rings across it.",
        colors: ["#32bbfa", "#4850c7", "#89fff2"],
        params: { height: 1.65, ripple: 1.28, depth: 0.16, flare: 0.37, count: 6 }
      }
    },
    build(fx) {
      const { count: count2, spread, height: height2, flight, size, flare, ripple: ripple2, depth: depth2 } = fx.p;
      const calm = fx.reduced;
      const soft = fx.look.edge > 0.2;
      const heat2 = Math.sqrt(fx.intensity);
      const n = Math.max(2, Math.round(count2 * heat2));
      const start = fx.rand.next();
      const shower = Array.from({ length: n }, (_, i) => {
        const lane = (start + i * 0.618034) % 1;
        const water2 = fx.rand.range(-1.15, 1.15) * depth2;
        const h = height2 * fx.rand.range(0.68, 1) * (calm ? 0.36 : 1);
        const travel = flight * (i === 0 ? 0.78 : fx.rand.range(0.84, 1));
        const lean = fx.rand.range(-0.34, 0.34) * (calm ? 0.3 : 1);
        return {
          birth: i === 0 ? 0 : Math.max(0, (i / (n - 1) - 0.23) * 0.79),
          x: (2 * lane - 1) * spread - lean,
          y: water2 + h,
          water: water2,
          vx: lean / travel,
          vy: 0,
          gravity: 2 * h / (travel * travel),
          weight: fx.rand.range(0.74, 1.17) * heat2,
          phase: fx.rand.angle(),
          hit: -1
        };
      });
      const loft = height2 * (calm ? 0.36 : 1);
      fx.field({
        name: "embers",
        sprite: "spark",
        count: n * 3,
        emit: 0.61,
        life: [flight * 0.48, flight * 0.79],
        from3d: { shape: "box", at: [0, loft * 0.82, 0], w: spread * 1.84, h: loft * 0.3, d: spread * (0.8 + depth2 * 2) },
        speed: [0.08 * loft, 0.24 * loft],
        drag: 0.55,
        dragZ: 0.4,
        gravity: 2 * loft / (flight * flight),
        size: [size * 0.24, size * 0.52],
        sizeOver: (u) => Math.min(1, u * 9) * (1 - u * u),
        color: ["accent", "primary", "secondary"],
        glow: 0.75
      });
      for (const name of ["ripples", "reflection", "embers", "flares", "spray"]) {
        fx.sim({
          name,
          ...name === "ripples" || name === "reflection" ? { space: "ground" } : {},
          init: () => shower.map((coal) => ({ ...coal })),
          step(coals, dt, t, _rng, io) {
            for (const c of coals) if (c.hit < 0 && t >= c.birth) {
              const step = Math.min(dt, t - c.birth);
              c.x += (c.vx + 0.5 * io.wind * step) * step;
              c.vx += io.wind * step;
              c.y += (c.vy - 0.5 * c.gravity * io.gravity * step) * step;
              c.vy -= c.gravity * io.gravity * step;
              if (io.floor && io.floor.y > c.water && c.y < io.floor.y) {
                c.y = io.floor.y;
                c.vy = Math.abs(c.vy) * io.floor.bounce;
                c.vx *= 1 - io.floor.friction;
              } else if (c.y <= c.water) {
                c.y = c.water;
                c.hit = t;
              }
            }
          },
          draw(coals, pen, t, io) {
            const limit3 = Math.round(n * io.density);
            const end = Math.min(1, Math.max(0, (1.86 - t) / 0.2));
            if (!end || !limit3) return;
            for (let i = 0; i < limit3; i++) {
              const index = Math.round(i * (n - 1) / Math.max(1, limit3 - 1));
              const c = coals[index];
              const age = t - c.birth;
              if (age < 0) return;
              const { x, y, weight, phase: phase2 } = c;
              const dt = c.hit < 0 ? fx.duration : t - c.hit;
              const fire2 = flare * weight * (calm ? 0.68 : 1);
              const tip = size * weight * Math.min(1, (age + 0.01) / 0.085) * end;
              if (c.hit < 0 && name === "embers") {
                const rot = Math.atan2(c.vy, c.vx);
                const length = Math.min(0.46, Math.hypot(c.vx, c.vy) * 0.045);
                for (let j = 3; j >= 1; j--) {
                  const d = length * j / 3;
                  pen.mark({
                    x: x - d * Math.cos(rot),
                    y: y - d * Math.sin(rot),
                    rot,
                    size: tip * (0.95 - 0.19 * j),
                    aspect: 2.7,
                    sprite: "spark",
                    color: j === 1 ? "primary" : "secondary",
                    glow: 0.65
                  });
                }
                if (soft) pen.mark({ x, y, size: tip * 2.55, sprite: "glow", color: "accent", glow: 0.8, alpha: 0.6 });
                pen.mark({ x, y, size: tip, rot, aspect: 1.45, sprite: "diamond", color: "accent", glow: 0.65 });
                pen.mark({ x, y, size: tip * 0.56, sprite: "disc", color: "core", glow: 0.8 });
              } else if (c.hit >= 0 && name === "ripples") {
                for (let j = 0; j < 2; j++) if (dt >= j * 0.085 && dt < 0.57 - j * 0.085) {
                  const u = (dt - j * 0.085) / (0.57 - j * 0.17);
                  const r = ripple2 * (1 - j * 0.36) * (0.12 + 0.88 * u * (2 - u)) * (calm ? 0.72 : 1);
                  const fade2 = end * Math.min(1, 2.4 * (1 - u));
                  const pieces = j ? 10 : 16;
                  for (let k = 0; k < pieces; k++) {
                    const a = phase2 + 2 * Math.PI * k / pieces;
                    const ca = Math.cos(a), sa = Math.sin(a);
                    const w = (0.035 + 0.014 * Math.sin(3 * a + phase2)) * fade2 * (j ? 0.72 : 1);
                    const ratio = depth2 * 1.6;
                    const arc = r * Math.hypot(sa, ca * ratio) * Math.PI / pieces;
                    pen.mark({
                      x: x + r * ca,
                      y: y + r * ratio * sa,
                      sprite: "streak",
                      rot: Math.atan2(ratio * ca, -sa),
                      size: w,
                      aspect: 1 + arc * 36 * fade2,
                      color: j ? "accent" : sa < -0.45 ? "primary" : "secondary",
                      glow: 0.48
                    });
                  }
                }
              } else if (name === "reflection" && dt < 0.38) {
                for (let j = 0; j < 5; j++) {
                  const wide = fire2 * (1 - dt / 0.38) * (1 - j * 0.14) * end;
                  const dx = Math.sin(phase2 + 2.4 * j + dt * 16) * 0.18 * fire2;
                  pen.mark({
                    x: x + dx,
                    y: y - (j + 0.6) * depth2 * fire2 * 0.77,
                    size: wide * 0.085,
                    aspect: 5.2,
                    sprite: "streak",
                    color: j < 2 ? "primary" : "secondary",
                    glow: 0.6
                  });
                }
              } else if (name === "flares" && dt < 0.24) {
                const r = fire2 * end * (1 - (dt / 0.24) ** 1.6);
                if (soft) pen.mark({ x, y, sprite: "glow", size: r * 1.8, color: "secondary", glow: 1, alpha: 0.75 });
                pen.mark({ x, y, sprite: "star", size: r, color: "primary", glow: 0.8, rot: 0.1 * Math.sin(phase2) });
                pen.mark({ x, y, sprite: "diamond", size: r * 0.135, aspect: 8.2, color: "accent", glow: 0.9 });
                pen.mark({ x, y, sprite: "flare", size: r * 0.56, color: "core", glow: 1 });
              } else if (name === "spray" && dt < 0.33) {
                const u = dt / 0.33;
                for (let j = 0; j < 5; j++) {
                  const side = (j - 2) * 0.5 + 0.15 * Math.sin(phase2 + j);
                  const high = (1.1 - 0.53 * Math.abs(side)) * (0.9 + 0.2 * Math.cos(phase2 + j * 4));
                  const rise = fire2 * 5.5 * u * (high - u * io.gravity);
                  if (rise >= 0) pen.mark({
                    x: x + fire2 * side * 1.45 * u + 0.5 * io.wind * dt * dt,
                    y: y + rise,
                    sprite: "spark",
                    size: fire2 * 0.16 * (1 - u * u) * end,
                    aspect: 1 + 2.5 * (1 - u) ** 3,
                    rot: Math.atan2(5.5 * (high - 2 * u * io.gravity), side * 1.45),
                    color: j % 2 ? "accent" : "primary",
                    glow: 0.85
                  });
                }
              }
            }
          }
        });
      }
      fx.sound("whoosh", { volume: 0.14, pitch: 1.35 });
      fx.sound("hit", { at: flight * 0.78, volume: 0.18, pitch: 1.8 });
      fx.sound("rain", { at: flight * 0.78, volume: 0.28, pitch: 1.5 });
    }
  });

  // shapes/flame-orb.ts
  var orbCrown = defineShape({
    name: "flame-orb-crown",
    about: "A round bed of fire drawn up into five uneven, curling tips.",
    params: { height: 1, curl: 1, phase: 0, motion: 1 },
    glsl: `float tongue(vec2 q, float root, float span, float h, float lean, float clock) {
    float t = clamp((q.y - 0.18) / h, 0.0, 1.0);
    float sway = sin(6.4*t-clock) + 0.36*sin(10.0*t-2.0*clock);
    float x = root + lean*t + p_curl*t*(0.13*sway - 0.09*t);
    float w = span*(1.0-t)*(1.0+0.27*sin(9.0*t-clock));
    return max(abs(q.x-x)-w, max(0.18-q.y, q.y-0.18-h));
  }
  vec4 shape(vec2 uv) {
    vec2 q = uv*2.85;
    float a = p_phase;
    float beat = 0.12*p_motion;
    float d = length(q)-1.02;
    d = min(d, tongue(q, -0.75, 0.34, p_height*(1.07+beat*sin(a)), -0.14, a));
    d = min(d, tongue(q, -0.42, 0.45, p_height*(1.59+beat*sin(2.0*a+1.5)), -0.11, a+2.3));
    d = min(d, tongue(q, 0.02, 0.57, p_height*(1.94+beat*sin(a+2.0)), 0.16, a+4.0));
    d = min(d, tongue(q, 0.49, 0.42, p_height*(1.36+beat*cos(2.0*a)), 0.28, a+1.0));
    d = min(d, tongue(q, 0.78, 0.31, p_height*(0.87+beat*cos(a)), 0.19, a+3.0));
    float heat = -d + 0.08*sin(7.0*q.y-a+4.0*q.x);
    vec3 col = mix(c2,c1,smoothstep(0.045,0.16,heat));
    col = mix(col,c0,smoothstep(0.17,0.29,heat));
    return vec4(inked(col,d/2.85),fillw(d/2.85,0.32));
  }`
  });
  var orbMantle = defineShape({
    name: "flame-orb-mantle",
    about: "A spherical shell with curved streams of fire folding around the hot centre.",
    params: { phase: 0, twist: 1 },
    glsl: `vec4 shape(vec2 uv) {
    vec2 q = uv*1.12;
    float r = length(q);
    float d = r-1.0;
    float a = p_phase + p_twist*(3.6*r + 0.5*sin(4.0*q.y-p_phase));
    vec2 v = vec2(q.x*cos(a)-q.y*sin(a),q.y*cos(a)+q.x*sin(a));
    float curl = (2.0*v.x*v.y + 0.24*v.x)*0.24;
    float heat = 1.0-r + curl + 0.05*sin(7.0*v.x-3.0*v.y);
    vec3 col = mix(c2,c1,smoothstep(0.06,0.16,heat));
    col = mix(col,c0,smoothstep(0.33,0.43,heat));
    return vec4(inked(col,d/1.12),fill(d/1.12));
  }`
  });
  var orbKernel = defineShape({
    name: "flame-orb-kernel",
    about: "An incandescent seed with a pointed lick of light on one side.",
    params: { phase: 0 },
    glsl: `vec4 shape(vec2 uv) {
    vec2 q = uv*1.6;
    float a = p_phase;
    float y = max(q.y,0.0);
    q.x += y*(0.28*sin(4.0*y-a)+0.15);
    float d = length(vec2(q.x*(1.0+0.62*y),q.y*0.8))-0.86;
    float h = smoothstep(-0.58,-0.02,d);
    return vec4(mix(c0,c1,h),fillw(d/1.6,0.6));
  }`
  });

  // effects/fire/flame-orb.ts
  var flame_orb_default = defineEffect({
    id: "fire.flame-orb",
    title: "Flame orb",
    category: "fire",
    use: "Place a hovering ball of fire above the caster\u2019s hand and set a hold time or stop it when the spell is released.",
    find: {
      en: ["flame orb", "floating fireball", "stationary fire orb", "hovering sphere of fire", "burning orb", "held fire spell"],
      zh: ["\u706B\u7130\u7403", "\u60AC\u6D6E\u706B\u7403", "\u9759\u6B62\u706B\u7403", "\u638C\u5FC3\u706B\u7403", "\u71C3\u70E7\u6CD5\u7403", "\u70C8\u7130\u5B9D\u73E0"]
    },
    events: ["spell.cast"],
    timing: "loop",
    duration: 2,
    release: 0.44,
    elemental: true,
    kind: "flame",
    objects: [],
    center: [0, 0.33],
    extent: 2.4,
    extentMax: 3,
    params: {
      radius: { default: 0.68, min: 0.46, max: 0.88, about: "Radius of the floating ball of fire." },
      height: { default: 1, min: 0.72, max: 1.21, about: "Height of the flames above the sphere." },
      curl: { default: 1, min: 0.28, max: 1.55, about: "How far the tips of the flames bend sideways." },
      twist: { default: 1, min: 0.35, max: 1.65, about: "How tightly the molten bands curl around the centre." },
      heart: { default: 0.54, min: 0.32, max: 0.75, about: "Width of the hot seed relative to the sphere." },
      embers: { default: 18, min: 6, max: 36, about: "Number of glowing embers shed per second." },
      buoyancy: { default: 8, min: 5, max: 10, about: "Upward acceleration of the embers." }
    },
    variants: {
      foxfire: { about: "A small blue spirit flame with a tall, curling crown.", colors: ["#28b6ff", "#4c43e8", "#7ffff4"], params: { radius: 0.51, height: 1.2, curl: 1.5, embers: 9 } },
      furnace: { about: "A broad orange furnace with a large white heart and showers of sparks.", colors: ["#ff780f", "#c62411", "#ffcb36"], params: { radius: 0.85, height: 0.84, heart: 0.72, embers: 35 } },
      witchlight: { about: "A slow green orb with tightly wound bands and few stray embers.", colors: ["#69df54", "#127455", "#deff68"], speed: 0.65, params: { twist: 1.6, heart: 0.34, embers: 6, curl: 0.47 } }
    },
    build(fx) {
      const { radius, height: height2, curl, twist, heart, embers, buoyancy } = fx.p;
      const r = radius * Math.sqrt(fx.intensity);
      const phase2 = (u) => u * 4 * Math.PI;
      const breath = (u) => r * (1 + 0.032 * Math.sin(phase2(u)));
      const spin0 = fx.rand.next() * Math.PI * 2;
      const close = { size: keys([0, 1], [0.13, 1.05], [0.61, 0.18], [0.76, 0]) };
      const ribClose = { alpha: keys([0, 1], [0.24, 0]) };
      fx.sprites({
        name: "embers",
        sprite: "spark",
        sheet: "ember",
        rate: embers * fx.intensity,
        life: [0.38, 0.5],
        flight: { from3d: { shape: "sphere", at: [0, 0, 0], r: 0.56 * r }, tilt: 0.16, dragZ: 0.9, flowZ: 0.15 },
        dir: Math.PI / 2,
        spread: 3.1,
        speed: [2.9 * r, 4.1 * r],
        gravity: -buoyancy,
        size: [0.078, 0.125],
        aspect: [1.25, 1.85],
        sizeOver: keys([0, 0.36], [0.42, 1], [0.78, 0.92], [1, 0]),
        color: materialPaint("embers"),
        glow: 0.8,
        close: { size: keys([0, 1], [0.32, 0]) }
      });
      fx.volume({
        name: "flames",
        size: (u) => 2.85 * breath(u),
        close,
        material: "fire",
        color: "accent",
        color2: "primary",
        color3: "secondary",
        glow: 0.34,
        fallback: orbCrown,
        thickness: 0.72,
        density: 0.95,
        turbulence: 0.3 + 0.22 * curl,
        flow: 0.45 + 0.2 * height2,
        p: { height: height2, curl, phase: phase2, motion: 1 }
      });
      fx.shape(orbCrown, {
        name: "flames",
        facing: [0.95, 0, 0.31],
        size: (u) => 2.7 * breath(u),
        close,
        alpha: 0.55,
        material: "fire",
        color: "accent",
        color2: "primary",
        color3: "secondary",
        glow: 0.22,
        p: { height: height2, curl: -curl, phase: (u) => phase2(u) + 1.6, motion: 1 }
      });
      fx.volume({
        name: "sphere",
        size: (u) => 1.12 * breath(u),
        close,
        material: "fire",
        color: "accent",
        color2: "primary",
        color3: "secondary",
        glow: 0.09,
        fallback: orbMantle,
        thickness: 1,
        density: 1,
        turbulence: 0.24 + 0.2 * twist,
        flow: 0.22,
        p: { twist, phase: (u) => phase2(u) * 0.5 }
      });
      for (const band of [0, 1]) {
        const tilt = band === 0 ? 0.62 : -0.72;
        const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
        fx.ribbon({
          name: "sphere",
          segments: 24,
          color: ["accent", "primary", "secondary"],
          glow: 0.52,
          taper: (s) => Math.sin(Math.PI * s) ** 0.68,
          width: (u) => 0.22 * breath(u),
          alpha: 0.85,
          close: ribClose,
          path: (s, u) => {
            const rad = 1.02 * breath(u);
            const a = spin0 + band * Math.PI + phase2(u) * (band === 0 ? 0.5 : -0.5) + (s - 0.5) * Math.PI * (0.95 + 0.55 * twist);
            const y0 = (s - 0.5) * 0.85 * twist * 0.55;
            const ring2 = Math.sqrt(Math.max(0.18, 1 - y0 * y0));
            const px = rad * ring2 * Math.cos(a);
            const pz = rad * ring2 * Math.sin(a);
            const py = rad * y0;
            return [px, py * cosT - pz * sinT, py * sinT + pz * cosT];
          }
        });
      }
      fx.shape(orbKernel, {
        name: "heart",
        size: (u) => heart * 1.6 * r * (1 - 0.08 * Math.sin(phase2(u))),
        close,
        material: "fire",
        color: fx.recoloured("heart", true) ? "primary" : "core",
        color2: "accent",
        glow: 0.16,
        p: { phase: phase2 }
      });
      fx.light({
        name: "heart",
        color: "accent",
        pos: [0, 0],
        radius: 2.8 * r,
        intensity: (u) => 0.55 + 0.1 * Math.sin(phase2(u)),
        close: { alpha: keys([0, 1], [0.6, 0]) }
      });
      fx.sound("fire", { loop: true });
    }
  });

  // shapes/flak.ts
  var flakStar = defineShape({
    name: "flak-star",
    about: "A razor-sharp jagged detonation star with alternating primary and secondary needle rays for an airborne flak flash.",
    params: {
      /** Outer reach of the longest rays, in quad uv units (kept under 0.82 so halo never clips the quad). */
      radius: 0.78,
      /** Number of primary needle rays around the burst. */
      rays: 6,
      /** Sharpness exponent of each ray: higher makes thinner needles. */
      sharp: 2.6,
      /** Inner core radius as a fraction of the outer radius. */
      core: 0.24,
      /** Asymmetric length variation across rays, 0..0.7. */
      jitter: 0.38,
      /** Soft outer light halo strength on glowing themes. */
      bloom: 0.8
    },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float turn = fract(atan(uv.y, uv.x) / 6.2831853 + PLAY);
  float n = max(3.0, floor(p_rays + 0.5));
  float seedTag = floor(PLAY * 97.0);

  // Primary jagged needle rays.
  float idxA = floor(turn * n);
  float triA = 1.0 - abs(fract(turn * n) - 0.5) * 2.0;
  float lenA = 1.0 - p_jitter * hash21(vec2(idxA, seedTag));
  float rayA = pow(max(0.0, triA), p_sharp) * lenA;

  // Offset shorter secondary spikes between the primary rays for a crisp ordnance burst silhouette.
  float turnB = fract(turn + 0.5 / n);
  float idxB = floor(turnB * n);
  float triB = 1.0 - abs(fract(turnB * n) - 0.5) * 2.0;
  float lenB = 0.68 - 0.35 * p_jitter * hash21(vec2(idxB + 19.0, seedTag));
  float rayB = pow(max(0.0, triB), p_sharp * 1.15) * lenB;

  float reach = max(p_core, mix(p_core, 1.0, max(rayA, rayB))) * p_radius;
  float d = r - reach;

  float rn = clamp(r / max(p_radius, 0.01), 0.0, 1.0);
  vec3 col = mix(c1, c0, smoothstep(p_core * 0.45, p_core * 1.45, rn));
  col = mix(col, c2, smoothstep(0.45, 0.92, rn));

  float body = fill(d);
  float aura = EDGE * 0.52 * p_bloom * halo(max(d, 0.0), 0.14);
  return vec4(inked(col, d), max(body, aura));
}`
  });
  var flakRing = defineShape({
    name: "flak-ring",
    about: "A clean thin mid-air shockwave ring drawn without ink outlines so thin lines keep their colour in flat themes.",
    params: {
      /** Ring radius in quad uv units. */
      radius: 0.72,
      /** Half-width of the ring line in quad uv units. */
      width: 0.035,
      /** Soft outer glow strength on glowing themes. */
      bloom: 0.5
    },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float d = r - p_radius;
  float w = max(p_width, 0.001);
  float line = stroke(d, w);
  float aura = EDGE * 0.42 * p_bloom * halo(max(abs(d) - w, 0.0), w * 2.4 + 0.03);
  float inside = clamp(0.5 - d / (2.0 * w), 0.0, 1.0);
  vec3 col = mix(c0, c1, inside * 0.65);
  return vec4(col, max(line, aura));
}`
  });

  // effects/explosion/air-burst.ts
  var DURATION4 = 2;
  var RING_ROOM2 = 1.24;
  function make4(fx, calm) {
    const R = fx.p.size * Math.sqrt(fx.intensity);
    const n = fx.intensity;
    const soft = fx.look.edge > 0.2;
    const flat = fx.look.solid > 0;
    const P = R / Math.sqrt(fx.look.chunk);
    const flashR = R * fx.p.flash;
    const flashRot = fx.rand.angle();
    fx.shape(flakStar, {
      name: "flash",
      dur: calm ? 0.22 : 0.12,
      rot: flashRot,
      size: calm ? keys([0, 0.45 * flashR], [0.28, 1.15 * flashR], [0.75, 0.78 * flashR], [1, 0]) : keys([0, 0.42 * flashR], [0.22, 1.52 * flashR], [0.68, 0.94 * flashR], [1, 0]),
      color: "primary",
      color2: "core",
      color3: "accent",
      alpha: soft ? fall(0.45, ease.out) : 1,
      glow: 0.95,
      p: {
        radius: 0.78,
        rays: calm ? 5 : 6,
        sharp: calm ? 2.1 : 2.8,
        core: ramp(0.32, 0.14, ease.out),
        jitter: calm ? 0.2 : 0.4,
        bloom: soft ? 0.85 : 0
      }
    });
    if (soft && !calm) {
      fx.shape(glow, {
        name: "flash",
        dur: 0.09,
        size: ramp(0.85 * flashR, 1.35 * flashR, ease.outExpo),
        color: "accent",
        color2: "core",
        alpha: fall(0.25, ease.out),
        glow: 1,
        p: { radius: 0.88, power: 2.2 }
      });
    }
    if (fx.p.ring > 0) {
      const waveR = fx.p.ring * (0.35 + 0.65 * R);
      fx.shape(flakRing, {
        name: "ring",
        at: 0.015,
        dur: calm ? 0.36 : soft ? 0.26 : 0.18,
        size: soft ? waveR * RING_ROOM2 : keys([0, waveR * RING_ROOM2], [0.82, waveR * RING_ROOM2], [1, 0]),
        color: "accent",
        color2: "primary",
        alpha: soft ? keys([0, 0], [0.16, calm ? 0.36 : 0.5], [1, 0]) : 1,
        glow: soft ? 0.75 : 0.15,
        p: {
          radius: ramp(0.2 / RING_ROOM2, 0.82 / RING_ROOM2, ease.outCubic),
          width: soft ? ramp(0.042 / RING_ROOM2, 0.01 / RING_ROOM2, ease.out) : ramp(0.036 / RING_ROOM2, 0.014 / RING_ROOM2, ease.out),
          bloom: soft ? 0.55 : 0
        }
      });
    }
    if (fx.p.shrapnel > 0) {
      const shrapSpeed = fx.p.throw * (0.45 + 0.55 * R) * (calm ? 0.48 : 1);
      fx.sprites({
        name: "shrapnel",
        sprite: "spark",
        at: 8e-3,
        count: fx.p.shrapnel * n,
        emit: calm ? 0.04 : 0.018,
        life: calm ? [0.18, 0.26] : [0.13, 0.21],
        from: { shape: "ring", r: 0.18 * R },
        speed: [shrapSpeed * 0.74, shrapSpeed * 1.15],
        drag: calm ? 2.4 : 1.4,
        rot: "velocity",
        size: [0.052 * (0.75 + 0.25 * R), 0.08 * (0.75 + 0.25 * R)],
        aspect: calm ? [3.5, 5.5] : [5.5, 9.5],
        sizeOver: keys([0, 0.45], [0.15, 1], [0.72, 0.78], [1, 0]),
        alphaOver: flat ? 1 : fall(0.35),
        color: ["core", "accent", "primary"],
        glow: 0.95
      });
    }
    const tinted = fx.recoloured("smoke");
    const smokeN = fx.p.smoke * n;
    const drift = fx.p.drift;
    const wobble = drift > 0 ? { amp: (calm ? 0.05 : 0.14) * drift * R, freq: calm ? 0.42 : 0.72 } : void 0;
    const smokeLift = -0.08 * drift;
    const smokeScale = flat ? keys([0, 0.36], [0.06, 0.92], [0.48, 1.16], [0.74, 0.92], [0.9, 0.44], [1, 0]) : keys([0, 0.36], [0.06, 0.9], [0.48, 1.18], [0.84, 1.14], [1, 0.2]);
    const smokeFade = flat ? 1 : keys([0, 0.2], [0.05, 1], [0.58, 0.88], [0.84, 0.48], [1, 0]);
    fx.sprites({
      name: "smoke",
      sprite: "puff",
      at: 0.018,
      count: 7 * smokeN,
      emit: 0.03,
      life: [0.32, 0.54],
      from: { shape: "disc", r: 0.16 * R },
      speed: [0.5 * R, 1.3 * R],
      drag: 3.6,
      gravity: smokeLift * 0.6,
      wobble,
      size: [0.34 * P, 0.52 * P],
      sizeOver: flat ? keys([0, 0.35], [0.16, 1], [0.7, 0.85], [1, 0]) : keys([0, 0.35], [0.16, 1], [0.75, 1.05], [1, 0.2]),
      rot: [0, TAU],
      spin: calm ? [-0.1, 0.1] : [-0.35, 0.35],
      color: ["primary", "secondary", tinted ? "accent" : "dark"],
      alpha: flat ? 1 : 0.88,
      alphaOver: flat ? 1 : keys([0, 0.3], [0.12, 1], [0.65, 0.6], [1, 0]),
      glow: 0.16
    });
    fx.sprites({
      name: "smoke",
      sprite: "puff",
      at: 0.025,
      count: 14 * smokeN,
      emit: 0.045,
      life: [1.54, 1.88],
      from: { shape: "disc", r: 0.28 * R },
      speed: [0.9 * R, 2.2 * R],
      drag: 3.3,
      gravity: smokeLift,
      wobble,
      size: [0.46 * P, 0.72 * P],
      sizeOver: smokeScale,
      rot: [0, TAU],
      spin: calm ? [-0.14, 0.14] : [-0.42, 0.42],
      color: tinted ? ["primary", "secondary", "accent"] : ["secondary", "dark"],
      alpha: flat ? 1 : 0.94,
      alphaOver: smokeFade,
      glow: 0.08
    });
    fx.sprites({
      name: "smoke",
      sprite: "puff",
      at: 0.04,
      count: 7 * smokeN,
      emit: 0.055,
      life: [1.32, 1.76],
      from: { shape: "ring", r: 0.34 * R },
      speed: [0.7 * R, 1.65 * R],
      drag: 2.8,
      gravity: smokeLift * 1.1,
      wobble,
      size: [0.22 * P, 0.36 * P],
      sizeOver: flat ? keys([0, 0.24], [0.12, 1], [0.68, 1.05], [0.88, 0.5], [1, 0]) : keys([0, 0.24], [0.12, 1], [0.7, 1.22], [1, 0.12]),
      rot: [0, TAU],
      spin: calm ? [-0.14, 0.14] : [-0.48, 0.48],
      color: ["accent", "secondary", tinted ? "primary" : "dark"],
      alpha: flat ? 1 : 0.8,
      alphaOver: flat ? 1 : keys([0, 0], [0.09, 0.92], [0.56, 0.68], [1, 0]),
      glow: 0.07
    });
    fx.sprites({
      name: "smoke",
      sprite: "puff",
      at: 0.032,
      count: 8 * smokeN,
      emit: 0.05,
      life: [1.46, 1.86],
      from: { shape: "disc", r: 0.24 * R },
      speed: [0.48 * R, 1.3 * R],
      drag: 3.5,
      gravity: smokeLift * 0.9,
      wobble,
      size: [0.35 * P, 0.56 * P],
      sizeOver: flat ? keys([0, 0.22], [0.09, 0.95], [0.52, 1.1], [0.78, 0.85], [1, 0]) : keys([0, 0.22], [0.09, 0.95], [0.52, 1.16], [1, 0.16]),
      rot: [0, TAU],
      spin: calm ? [-0.12, 0.12] : [-0.35, 0.35],
      color: tinted ? ["accent", "primary", "secondary"] : "dark",
      each(p) {
        if (tinted) p.rgb = [p.rgb[0] * 0.58, p.rgb[1] * 0.58, p.rgb[2] * 0.58];
      },
      alpha: flat ? 1 : 0.88,
      alphaOver: smokeFade,
      glow: 0
    });
    if (fx.p.fragments > 0) {
      fx.sprites({
        name: "fragments",
        sprite: "shard",
        at: 0.02,
        count: fx.p.fragments * n,
        emit: 0.04,
        life: [0.48, 0.88],
        from: { shape: "disc", r: 0.26 * R },
        speed: calm ? [1 * R, 2 * R] : [1.8 * R, 3.7 * R],
        drag: 1.75,
        gravity: calm ? 2.6 : 5.6,
        size: [0.075 * (0.8 + 0.2 * R), 0.12 * (0.8 + 0.2 * R)],
        aspect: [1.2, 1.85],
        rot: [0, TAU],
        spin: calm ? [-2, 2] : [-10, 10],
        sizeOver: flat ? keys([0, 1], [0.68, 0.85], [1, 0]) : fall(0.55),
        alphaOver: flat ? 1 : fall(0.45),
        color: ["accent", "primary", "secondary"],
        glow: 0.42
      });
    }
    fx.light({
      name: "light",
      dur: 0.26,
      color: "primary",
      radius: 5.5 * R,
      intensity: calm ? keys([0, 0], [0.2, 1.1], [1, 0]) : keys([0, 2.3], [0.16, 1.2], [1, 0])
    });
    fx.feel(calm ? { hitstop: 40 } : { shake: 0.34 * Math.min(1.5, fx.intensity), hitstop: 45, zoom: 0.025 });
    fx.sound("explosion", { at: 0, pitch: 1.35, volume: 0.78 });
    fx.sound("pop", { at: 0, pitch: 0.85, volume: 0.55 });
  }
  var air_burst_default = defineEffect({
    id: "explosion.air-burst",
    title: "Air burst",
    category: "explosion",
    use: "A shell, flak round, timed grenade or airborne mine detonates in mid-air with a sharp star flash, straight shrapnel streaks and a hanging ball of dark smoke; play it at the burst point.",
    find: {
      en: ["air burst", "flak", "shrapnel", "timed grenade", "airborne mine", "anti-aircraft", "shell burst", "smoke puff", "air explosion"],
      zh: ["\u7A7A\u7206", "\u9AD8\u5C04\u70AE", "\u9632\u7A7A\u70AE", "\u7834\u7247", "\u7A7A\u7206\u5F39", "\u7A7A\u4E2D\u7206\u70B8", "\u70DF\u56E2"]
    },
    events: ["explode.small"],
    timing: "once",
    duration: DURATION4,
    extent: 2.7,
    extentMax: 7.4,
    elemental: true,
    params: {
      size: { default: 1, min: 0.45, max: 2.2, about: "Overall size of the air burst, its star flash and its compact hanging smoke ball." },
      shrapnel: { default: 16, min: 0, max: 36, about: "Number of thin shrapnel streaks blasted straight out in every direction; 0 for none." },
      throw: { default: 9.5, min: 4.5, max: 16, about: "Speed of the straight shrapnel streaks in units per second at size 1: how far they fly." },
      smoke: { default: 1, min: 0.35, max: 2, about: "Density and fullness of the compact dark smoke ball that hangs in the air." },
      ring: { default: 1.8, min: 0, max: 3.2, about: "Radius of the faint mid-air pressure ring in units at size 1; 0 for none." },
      flash: { default: 1, min: 0.4, max: 1.8, about: "Size and reach of the sharp initial star flash." },
      drift: { default: 1, min: 0, max: 2.2, about: "How much the hanging smoke ball drifts and sways in the air; 0 holds it still." },
      fragments: { default: 10, min: 0, max: 24, about: "Number of charred shell fragments falling out beneath the cloud under gravity; 0 for none." }
    },
    variants: {
      flak: {
        about: "Heavy anti-aircraft flak: dark charcoal-amber puff with dense fast shrapnel and a crisp gold detonation star.",
        colors: ["#ffb84d", "#5c4b51", "#ffe8a3"],
        params: { size: 1.25, shrapnel: 24, throw: 13, smoke: 1.5, ring: 2.2 }
      },
      frag: {
        about: "A fragmentation grenade pop: compact smoke ball with a dense lethal fan of long shrapnel and heavy falling shards.",
        params: { size: 0.85, shrapnel: 32, throw: 15, smoke: 0.75, fragments: 20, ring: 1.4 }
      },
      smokeShell: {
        about: "A mid-air smoke canister: thick, wide lingering cloud drifting gently with no shrapnel and a tiny ignition flash.",
        colors: ["#9fb6cc", "#465466", "#dce8f2"],
        params: { size: 1.5, smoke: 2, shrapnel: 0, fragments: 0, flash: 0.45, drift: 1.6, ring: 1.1 }
      },
      arcMine: {
        about: "An electric airborne mine: bright cyan-violet star flash, wide pressure ring and crackling streaks with light smoke.",
        colors: ["#4ce8ff", "#5338ff", "#f08cff"],
        glow: 1.5,
        params: { shrapnel: 22, flash: 1.5, ring: 2.7, smoke: 0.45, fragments: 14 }
      },
      poisonCloud: {
        about: "A toxic spore burst: noxious green hanging cloud with drifting spores and no shock ring.",
        colors: ["#98e82a", "#2e6b1e", "#e8ff78"],
        shapes: { shard: "disc" },
        params: { size: 1.2, smoke: 1.6, shrapnel: 8, ring: 0, drift: 1.8 }
      }
    },
    build(fx) {
      make4(fx, false);
    },
    reduced(fx) {
      make4(fx, true);
    }
  });

  // shapes/frost-spread.ts
  var frostWeb = defineShape({
    name: "frost-web",
    about: "Dendritic window-frost creeping outward over a floor (c0 frost body, c1 bright ice veins and tips, c2 deep crystal interior). Set mode 0 for the pale sheen behind the lines and mode 1 for the branching ice veins. Animate spread 0..1 to creep outward, then melt 0..1 to melt back from the edges inward.",
    params: {
      /** 0 draws the pale frost sheen filling in behind the veins; 1 draws the crackling branching ice veins. */
      mode: 0,
      /** How far the frost has crept outward, 0..1. */
      spread: 1,
      /** How far the frost has melted back from the edges inward, 0..1. */
      melt: 0,
      /** Number of main radial frost veins around the circle; rounded to an integer. */
      branches: 8,
      /** Density of the fern-like side twigs sprouting off each main vein. */
      twigs: 1,
      /** Strength of the pale sheen (mode 0) or line thickness scale (mode 1). */
      weight: 1,
      /** Per-play angle offset in turns, 0..1. */
      phase: 0,
      /** 1 for flat/stepped themes with no translucent paint; 0 for soft glowing frost. */
      solid: 0,
      /** Bright crackling highlight at the advancing frost tips while spreading, 0..1. */
      crackle: 0
    },
    glsl: `
vec4 shape(vec2 uv) {
  const float TURN = 6.2831853;
  float S = clamp(p_solid, 0.0, 1.0);
  float r = length(uv);
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));

  float sSeed = fract(PLAY * 13.71 + p_phase * 7.13);
  vec2 nOff = vec2(sSeed * 19.3, fract(sSeed * 5.7) * 23.1);
  float nCoarse = vnoise(uv * 3.6 + nOff);
  float nFine = vnoise(uv * 9.5 + nOff * 1.4);

  // Polar sectors for N main radial frost stems (integer count guarantees a seamless wrap at -pi/+pi).
  float N = max(3.0, floor(p_branches + 0.5));
  float ang = atan(uv.y, uv.x);
  float secF = (ang / TURN + 0.5 + p_phase) * N;
  float sec = mod(floor(secF), N);
  float secRand = hash21(vec2(sec * 2.31 + 0.7, sSeed * 11.3));
  float uAng = (fract(secF) - 0.5) * (TURN / N);
  float xPerp = r * uAng;

  // Gentle organic crystalline zig-zag along each main stem using Cartesian noise (no polar seam).
  float kink = (vnoise(uv * 7.2 + nOff + 3.1) - 0.5) * 0.065 * smoothstep(0.05, 0.35, r);
  float stemX = xPerp + kink;
  float dMain = abs(stemX);

  // Organic jagged frost perimeter: main stems jut far ahead as sharp crystalline spears, with deeper notches between.
  float tipLead = 0.14 * (1.0 - smoothstep(0.0, 0.16, dMain));
  float maxR = 0.62 + 0.11 * secRand + 0.11 * nCoarse + tipLead;

  // Creep outward over spread (0..1), then melt back from the edges inward over melt (0..1).
  float growR = p_spread * maxR;
  float meltWobble = 0.16 * (nCoarse - 0.5) * p_melt * (1.0 - p_melt);
  float liveR = max(0.0, growR * (1.0 - p_melt) + meltWobble) * step(p_melt, 0.995);

  if (p_mode < 0.5) {
    // ---- Mode 0: pale frost sheen filling in behind the advancing veins, melting from edges inward.
    // Lags behind the leading crystalline vein tips so the jagged branching tips poke out past the sheen.
    float lag = mix(mix(0.15, 0.19, S), 0.08, p_melt);
    // Flat ice gets wider and picks up more light as the sheen grows stronger.
    float polish = clamp((p_weight - 0.2) / 1.6, 0.0, 1.0);
    lag = lag * mix(1.0, mix(1.58, 0.42, polish), S);
    float sheenR = max(0.0, liveR - lag * smoothstep(0.0, 0.32, liveR));
    if (sheenR <= max(0.012, 0.7 * px)) return vec4(0.0);
    float dSheen = r - sheenR;
    float cov = fillw(dSheen, 0.5);
    float edgeGlow = (1.0 - S) * EDGE * 0.42 * halo(max(dSheen, 0.0), 0.085);

    // Pale frosted crystalline surface: deeper c2 centre, pale icy c0/c1 sheen and frost grain.
    float rim = smoothstep(-0.22, 0.0, dSheen);
    float grain = 0.55 * nFine + 0.45 * vnoise(uv * 18.0 - nOff);
    vec3 col = mix(c2, c0, clamp(0.4 + 0.38 * grain + 0.32 * rim, 0.0, 1.0));
    col = mix(col, c1, clamp(0.18 * grain + 0.42 * rim * rim + 0.28 * polish * S, 0.0, 1.0));

    float softA = clamp((0.18 + 0.22 * rim + 0.14 * grain) * p_weight, 0.0, 0.76);
    float a = mix(max(cov * softA, edgeGlow * min(1.0, p_weight)), cov, S);
    return vec4(inked(col, dSheen), clamp(a, 0.0, 1.0));
  }

  // ---- Mode 1: crackling branching frost veins (main stems + 50-degree window-frost side twigs + fine needles).
  if (liveR <= max(0.012, 0.7 * px)) return vec4(0.0);

  // Taper veins smoothly as they approach the advancing/receding front.
  float inFront = smoothstep(liveR + 0.015, liveR - 0.035, r);
  float tipTaper = clamp(0.38 + 0.62 * smoothstep(liveR, max(0.0, liveR - 0.26), r), 0.0, 1.0);
  float flatBoost = 1.0 + 0.65 * S;

  // Main stem thickness: thicker near origin, sharp needle near tip; bolder in flat themes so veins read over the sheen.
  float mainW = max(0.015 * p_weight * flatBoost * (1.15 - 0.42 * r) * tipTaper, mix(0.003, 0.75 * px, S));
  float mainLine = stroke(dMain, mainW);
  float mainHalo = (1.0 - S) * EDGE * 0.75 * halo(max(dMain - mainW * 0.5, 0.0), mainW * 3.4);

  // V-shaped fern/window-frost side twigs angling outward off both sides of every main stem.
  float twigFreq = 6.2 + 7.2 * p_twigs;
  float sTwig = r * 0.84 - abs(stemX) * 0.92;
  float twigIdx = floor(sTwig * twigFreq);
  float twigFrac = fract(sTwig * twigFreq) - 0.5;
  float dTwig = abs(twigFrac) / (twigFreq * 1.24);
  float twigSeed = hash21(vec2(mod(twigIdx, 31.0) + sec * 3.7, sSeed * 13.1));
  float sectorHalf = r * (TURN / (N * 2.0));
  float twigReach = min(sectorHalf * 0.96, (0.16 + 0.2 * twigSeed) * (0.45 + 0.75 * r));
  float onTwig = smoothstep(twigReach + 0.01, twigReach - 0.045, abs(stemX)) * smoothstep(0.06, 0.14, r) * step(0.12, p_twigs);
  float twigTaper = 1.0 - 0.5 * clamp(abs(stemX) / max(twigReach, 0.02), 0.0, 1.0);
  float twigW = max(0.011 * p_weight * flatBoost * twigTaper * tipTaper, mix(0.0025, 0.68 * px, S));
  float twigLine = stroke(dTwig, twigW) * onTwig;
  float twigHalo = (1.0 - S) * EDGE * 0.55 * halo(max(dTwig - twigW * 0.5, 0.0), twigW * 2.8) * onTwig;

  // Delicate secondary crystal cross-needles inside the frozen patch for authentic window-frost texture.
  float subFreq = twigFreq * 1.65;
  float sSub = r * 1.05 + abs(stemX) * 0.85;
  float dSub = abs(fract(sSub * subFreq) - 0.5) / (subFreq * 1.35);
  float subMask = smoothstep(liveR - 0.06, liveR - 0.24, r) * smoothstep(0.18, 0.34, r) * step(0.55, p_twigs) * (1.0 - S * 0.65);
  float subW = max(0.0055 * p_weight, 0.55 * PIXEL);
  float subLine = stroke(dSub, subW) * subMask * 0.65;

  // Small central crystalline hub that vanishes cleanly as liveR melts to zero.
  float hubR = 0.065 * smoothstep(0.04, 0.22, liveR);
  float hubCov = max(fillw(r - hubR, 0.35), (1.0 - S) * EDGE * 0.55 * halo(max(r - hubR, 0.0), 0.08)) * step(0.004, hubR);

  // Crackling bright rim spark right along the advancing tip while spreading.
  float frontBand = (1.0 - smoothstep(0.0, 0.09, abs(r - liveR + 0.02))) * p_crackle;
  float lineSolid = max(max(mainLine, twigLine), max(subLine, hubCov));
  float lineGlow = max(mainHalo, twigHalo);
  float cov = clamp(max(lineSolid, lineGlow) * inFront, 0.0, 1.0);
  if (S > 0.5) cov = step(0.32, lineSolid * inFront);

  // Colour: c0 icy veins lighting up to blazing c1 core along main stems, hub and advancing crackle tips.
  float hot = clamp(0.4 * mainLine + 0.35 * twigLine + 0.35 * hubCov + 0.65 * frontBand * lineSolid + 0.2 * nFine, 0.0, 1.0);
  // Cool branch shadows separate the fine needles from the bright radial stems.
  vec3 branch = mix(c0, c2, max(subLine, twigLine) * (0.84 - 0.49 * mainLine));
  vec3 col = mix(branch, c1, clamp(0.15 + 0.85 * hot, 0.0, 1.0));
  return vec4(col, cov);
}`
  });

  // effects/ice/frost-spread.ts
  var UP4 = Math.PI / 2;
  var DURATION5 = 2.5;
  var MELT_END = 2.34;
  function make5(fx, calm) {
    const R = fx.p.radius;
    const n = fx.intensity;
    const k = Math.sqrt(fx.intensity);
    const spreadTime = fx.p.spreadTime;
    const meltStart = Math.max(spreadTime + 0.35, 1.45);
    const soft = fx.look.edge > 0.2;
    const flat = fx.look.solid > 0;
    const chunk = fx.look.chunk;
    const phase2 = fx.rand.next();
    const quad2 = R / 0.9;
    const branches = Math.round(fx.p.branches);
    const spreadCurve = (u) => {
      const t = u * MELT_END;
      if (t >= spreadTime) return 1;
      const x = t / Math.max(0.05, spreadTime);
      return 0.35 * x + 0.65 * ease.out(x);
    };
    const meltCurve = (u) => {
      const t = u * MELT_END;
      if (t <= meltStart) return 0;
      const x = Math.min(1, (t - meltStart) / Math.max(0.15, MELT_END - meltStart));
      return 0.45 * x + 0.55 * ease.inOut(x);
    };
    const crackleCurve = (u) => {
      if (calm) return 0;
      const t = u * MELT_END;
      if (t >= spreadTime + 0.12) return 0;
      return t < spreadTime ? 0.55 + 0.45 * Math.sin(t / Math.max(0.05, spreadTime) * Math.PI) : 1 - (t - spreadTime) / 0.12;
    };
    const webSize = (u) => u >= 0.99 ? 0 : quad2;
    fx.shape(frostWeb, {
      name: "sheen",
      space: "ground",
      at: 0,
      dur: MELT_END,
      size: webSize,
      color: fx.recoloured("sheen") ? "secondary" : "primary",
      color2: fx.recoloured("sheen") ? "primary" : "core",
      color3: "secondary",
      glow: soft ? 0.38 : 0,
      alpha: 1,
      p: {
        mode: 0,
        spread: spreadCurve,
        melt: meltCurve,
        branches,
        twigs: fx.p.twigs,
        weight: fx.p.sheen,
        phase: phase2,
        solid: flat ? 1 : 0,
        crackle: 0
      }
    });
    fx.shape(frostWeb, {
      name: "veins",
      space: "ground",
      at: 0,
      dur: MELT_END,
      size: webSize,
      color: "primary",
      color2: fx.recoloured("veins") ? "accent" : "core",
      color3: "secondary",
      glow: soft ? 0.88 : 0.12,
      alpha: 1,
      p: {
        mode: 1,
        spread: spreadCurve,
        melt: meltCurve,
        branches,
        twigs: fx.p.twigs,
        weight: Math.sqrt(chunk),
        phase: phase2,
        solid: flat ? 1 : 0,
        crackle: crackleCurve
      }
    });
    if (fx.p.crystals > 0) {
      const count2 = Math.max(1, Math.round(fx.p.crystals * n));
      const scale = fx.p.crystalSize * Math.sqrt(R * chunk / 3);
      const facet = fx.recoloured("crystals") ? ["secondary", "primary", "accent"] : ["primary", "core", "accent"];
      for (let i = 0; i < count2; i += 1) {
        const ang = fx.rand.angle();
        const r = Math.sqrt(fx.rand.next()) * R * 0.64;
        const x = Math.cos(ang) * r;
        const y = Math.sin(ang) * r;
        const lean = fx.rand.range(-0.28, 0.28);
        const h = scale * fx.rand.range(0.26, 0.52);
        const w = scale * fx.rand.range(0.105, 0.18);
        const dist = r / (0.77 * R);
        const born = 0.06 + spreadTime * dist * 0.9;
        const gone = meltStart + (MELT_END - meltStart) * (1 - dist * 0.91);
        const dur = gone - born;
        const growth = (u) => {
          const rise = Math.min(1, u * dur / 0.15);
          const melt = Math.max(0, 1 - (1 - u) * dur / 0.3);
          return (calm ? ease.out(rise) : ease.outBack(rise)) * (1 - ease.in(melt));
        };
        fx.ribbon({
          name: "crystals",
          space: "ground",
          at: born,
          dur,
          segments: 4,
          path: (s, u) => {
            const height2 = h * s * growth(u);
            return [x + height2 * lean, y + height2];
          },
          width: (u) => w * growth(u),
          taper: keys([0, 0.45], [0.25, 1], [0.75, 0.52], [1, 0]),
          color: facet,
          alpha: (u) => u >= 1 || u <= 0 ? 0 : 1,
          glow: soft ? 0.85 : 0.14
        });
      }
    }
    if (fx.p.mist > 0) {
      const mistCount = fx.p.mist;
      if (soft) {
        fx.sprites({
          name: "mist",
          space: "ground",
          at: 0.26,
          sprite: "puff",
          count: mistCount * 0.5 * n,
          emit: 0.85,
          life: [0.78, 1.2],
          from: { shape: "disc", r: R * 0.66 },
          dir: UP4,
          spread: 1.4,
          speed: [0.14, 0.38],
          gravity: -0.45,
          drag: 1.3,
          size: [0.5 * Math.sqrt(R / 3), 0.85 * Math.sqrt(R / 3)],
          sizeOver: keys([0, 0.35], [0.28, 1], [0.8, 1.18], [1, 0.15]),
          rot: [0, TAU],
          spin: [-0.35, 0.35],
          wobble: { amp: 0.11, freq: 1.1 },
          color: ["core", "primary", "secondary"],
          alpha: 0.32,
          alphaOver: fade(0.2, 0.45),
          glow: 0.55
        });
      }
      fx.sprites({
        name: "mist",
        space: "ground",
        at: 0.24,
        sprite: "mote",
        count: mistCount * n,
        emit: 0.88,
        life: [0.72, 1.18],
        from: { shape: "disc", r: R * 0.7 },
        dir: UP4,
        spread: 1.2,
        speed: [0.2, 0.55],
        gravity: -0.6,
        drag: 1.15,
        size: [0.075 * Math.sqrt(R / 3), 0.13 * Math.sqrt(R / 3)],
        sizeOver: keys([0, 0.25], [0.18, 1], [0.78, 0.85], [1, 0]),
        alphaOver: fade(0.14, 0.4),
        wobble: { amp: 0.09, freq: 1.6 },
        color: ["core", "primary", "secondary"],
        glow: soft ? 1 : 0.3
      });
    }
    fx.sprites({
      name: "glints",
      space: "ground",
      at: 0.04,
      sprite: "flare",
      count: Math.round(10 + branches * 1.4) * k,
      emit: spreadTime * 1.05,
      life: [0.18, 0.38],
      from: { shape: "disc", r: R * 0.86 },
      speed: [0.08, 0.32],
      gravity: -0.25,
      drag: 2.5,
      size: [0.08 * Math.sqrt(R / 3), 0.15 * Math.sqrt(R / 3)],
      sizeOver: bump(0.28),
      alphaOver: fade(0.1, 0.45),
      spin: calm ? 0 : [-2.5, 2.5],
      color: ["core", "primary", "accent"],
      glow: soft ? 1 : 0.35
    });
    fx.light({
      name: "light",
      at: 0,
      dur: MELT_END,
      color: "primary",
      intensity: (u) => {
        const s = spreadCurve(u);
        const m = meltCurve(u);
        return (0.35 + 0.95 * s) * (1 - m);
      },
      radius: R * 1.7 + 1
    });
    if (!calm) fx.feel({ at: 0.02, shake: 0.06 });
    fx.sound("charge", { at: 0, pitch: 1.55, volume: 0.42 });
    fx.sound("sparkle", { at: 0.06, pitch: 1.65, volume: 0.52 });
    fx.sound("sparkle", { at: Math.min(1.2, spreadTime * 0.65), pitch: 1.4, volume: 0.38 });
    fx.sound("whoosh", { at: meltStart + 0.1, pitch: 1.35, volume: 0.25 });
  }
  var frost_spread_default = defineEffect({
    id: "ice.frost-spread",
    title: "Frost spread",
    category: "ice",
    use: "Frost creeps outward across the floor from a cold spell or chill source, holds, then melts back from the edges inward. Place it on the ground.",
    find: {
      en: ["frost spread", "ice spread", "creeping frost", "ground frost", "frozen floor", "rime", "ice patch", "frost spell"],
      zh: ["\u51B0\u971C\u8513\u5EF6", "\u5BD2\u971C\u6269\u6563", "\u5730\u9762\u7ED3\u51B0", "\u51B0\u7EB9", "\u971C\u51BB\u5730\u9762", "\u5BD2\u51B0\u6CD5\u672F"]
    },
    events: ["spell.cast"],
    timing: "once",
    duration: DURATION5,
    extent: 3.4,
    // At radius 5 with crystalSize 2 and mist rising gently at the rim, reaches ~5.9 units.
    extentMax: 6.1,
    elemental: true,
    params: {
      radius: { default: 3, min: 1.2, max: 5, about: "Outer radius the frost creeps out to on the ground, in units; 3 is a broad frozen patch." },
      branches: { default: 8, min: 4, max: 14, about: "Density of main radial ice veins creeping out from the centre; rounded to a whole number." },
      twigs: { default: 1, min: 0.3, max: 2, about: "Density of the fern-like side frost branches sprouting off each main vein." },
      sheen: { default: 1, min: 0.2, max: 1.8, about: "Strength of the pale frosted ice sheen filling in behind the spreading lines." },
      crystals: { default: 14, min: 0, max: 32, about: "Number of small ice crystals standing up from the frozen surface, 0 for none." },
      crystalSize: { default: 1, min: 0.5, max: 2, about: "Height and thickness of the upright ice crystals standing on the frost." },
      mist: { default: 18, min: 0, max: 40, about: "Amount of light cold mist and rising frost motes hanging low over the floor, 0 for none." },
      spreadTime: { default: 0.8, min: 0.25, max: 1.3, about: "Seconds the frost takes to creep outward to full radius before holding and melting." }
    },
    variants: {
      glacier: {
        about: "Deep arctic glacier frost: heavy cobalt-cyan sheen, tall jagged ice spires and thick low-lying cold mist.",
        colors: ["#56dcff", "#1b5fd6", "#e8fcff"],
        params: { radius: 3.6, branches: 11, twigs: 1.6, sheen: 1.5, crystals: 26, crystalSize: 1.65, mist: 32 }
      },
      hoarfrost: {
        about: "Delicate white window-frost lace: many fine feathery branches with a whisper-thin sheen and no standing crystals.",
        colors: ["#d8f5ff", "#7aa9cc", "#ffffff"],
        params: { branches: 12, twigs: 1.9, sheen: 0.45, crystals: 0, mist: 12 },
        parts: { crystals: { off: true } }
      },
      blight: {
        about: "Cursed toxic rime: creeping sickly-green veins and tall jagged shards spreading quickly across the ground.",
        colors: ["#7cff52", "#1d7a36", "#e9ffd6"],
        params: { branches: 6, twigs: 1.3, spreadTime: 0.45, crystals: 22, crystalSize: 1.4, mist: 24 },
        pitch: 0.8
      },
      arcane: {
        about: "Crystalline violet rune-frost: geometric six-vein arcane crystal tendrils with bright glints and no mist.",
        colors: ["#b86bff", "#4a20a8", "#f0dcff"],
        params: { branches: 6, twigs: 0.6, sheen: 1.1, crystals: 16, mist: 0 },
        parts: { mist: { off: true } }
      },
      patch: {
        about: "A small compact frost patch under a single target: tight radius, quick creep and a handful of tiny crystals.",
        params: { radius: 1.4, branches: 6, spreadTime: 0.4, crystals: 8, crystalSize: 0.75, mist: 8 },
        volume: 0.7
      }
    },
    build(fx) {
      make5(fx, false);
    },
    reduced(fx) {
      make5(fx, true);
    }
  });

  // shapes/ice-ice-comet-ocean-splash.ts
  var iceCometBall = defineShape({
    name: "ice-comet-ball",
    about: "A rough faceted ice comet with a blazing atmospheric-entry bow shock glowing along its leading face.",
    thin: "",
    params: {
      glow: 1,
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  float u = clamp(U, 0.0, 1.0);
  // Crisp entry fade-in and immediate plunge-under cutoff at impact (u = 1).
  float rise = smoothstep(0.0, 0.1, u);
  float plunge = (1.0 - smoothstep(0.9, 1.0, u));
  float env = rise * plunge;

  float scl = p_solid > 0.5 ? (0.28 + 0.72 * env) : 1.0;
  vec2 p = uv / max(scl, 0.05);

  // Rough craggy ice-comet boulder silhouette using angular multi-frequency facet ridges.
  float ang = atan(p.y, p.x);
  float r = length(p);
  float crag = 0.45 + 0.038 * cos(ang * 4.0 + 0.4) + 0.035 * sin(ang * 5.0 - 0.8) + 0.022 * cos(ang * 7.0 + 1.3);
  float dIce = r - crag;

  // Blazing bow-shock crescent hugging the leading (+x) entry face of the plunging comet.
  float g = clamp(p_glow, 0.35, 1.9);
  float leadDir = smoothstep(-0.15, 0.72, p.x / max(r, 0.05));
  float bowR = crag + 0.1 + 0.06 * g;
  float dBow = abs(r - (crag + 0.04)) - (0.075 + 0.045 * g);
  // Subtle crystal fracture planes across the rough ice core.
  float facet = 0.5 + 0.5 * cos((p.x * 8.0 + p.y * 5.0) + sin(p.y * 9.0));

  if (p_solid > 0.5) {
    float cut = step(0.16, env);
    float mIce = fill(dIce) * cut;
    float mBow = fill(dBow) * step(0.35, leadDir) * cut;
    float mAll = clamp(max(mIce, mBow), 0.0, 1.0);

    vec3 col = mix(c1, c0, step(-0.08, p.x + 0.12 * facet));
    col = mix(col, c2, clamp(max(mBow, step(0.65, leadDir) * smoothstep(crag * 0.55, crag, r) * mIce), 0.0, 1.0));
    float inkD = min(dIce, dBow) * 1.25;
    return vec4(inked(col, inkD), mAll);
  }

  float quadSafe = (1.0 - smoothstep(0.72, 0.98, abs(uv.x))) * (1.0 - smoothstep(0.72, 0.98, abs(uv.y)));
  float aIce = (1.0 - smoothstep(-0.025, 0.055, dIce));
  float aBow = (1.0 - smoothstep(-0.02, 0.14, dBow)) * leadDir * (0.68 + 0.28 * g);
  float halo = exp(-pow(max(r - crag, 0.0) / max(0.18 + 0.1 * g, 0.1), 2.0)) * (0.38 + 0.38 * leadDir) * (0.55 + 0.3 * g);

  vec3 col = mix(c1, c0, clamp(0.45 + 0.55 * leadDir + 0.18 * facet, 0.0, 1.0));
  col = mix(col, c2, clamp(aBow * 0.95 + halo * 0.72, 0.0, 1.0));
  float a = clamp((max(aIce * 0.96, aBow) + halo * 0.52) * env * quadSafe, 0.0, 0.98);
  return vec4(col, a);
}`
  });
  var oceanSplashCrown = defineShape({
    name: "ocean-splash-crown",
    about: "A flared scalloped crown of ocean spray rising from sea impact and collapsing back into the water.",
    thin: "",
    params: {
      glow: 1,
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  float u = clamp(U, 0.0, 1.0);
  // Rapid erupting climb (0..0.28), brief dramatic hang (0.28..0.52), graceful collapse into sea (0.52..0.94).
  float rise = smoothstep(0.0, 0.24, u);
  float fall = (1.0 - smoothstep(0.44, 0.94, u));
  float hEnv = pow(max(0.0, rise * fall), 0.72);
  float clear = (1.0 - smoothstep(0.76, 0.95, u));

  // Crown base rests near uv.y = -0.64; liquid splash spires climb upward and flare outward into an organic water chalice.
  float yFromBase = (uv.y + 0.64) / max(0.2 + 0.94 * hEnv, 0.05);
  // Smooth curved trumpet flare: narrow crater throat curving gracefully outward as spray rises.
  float yClamped = clamp(yFromBase, 0.0, 1.3);
  float halfW = (0.3 + 0.44 * pow(yClamped, 1.15)) * (0.55 + 0.45 * rise);
  float xNorm = uv.x / max(halfW, 0.08);

  // Organic irregular liquid splash plumes (varied height & width, smooth rounded crests \u2014 not rigid sawtooth zigzags).
  float plumeA = cos(xNorm * 9.424778) * 0.14;
  float plumeB = cos(xNorm * 15.70796 + 0.85) * 0.095;
  float edgeLift = 0.08 * xNorm * xNorm;
  float rimHeight = 0.8 + edgeLift + (plumeA + plumeB) * smoothstep(0.05, 0.72, yFromBase);
  float topEdge = yFromBase - rimHeight;
  // Gently curved oval bottom base so the splash crown sits seamlessly inside the circular sea shockwave ring.
  float botEdge = -0.05 - 0.11 * clamp(1.0 - xNorm * xNorm * 1.25, 0.0, 1.0) - yFromBase;
  float sideEdge = abs(uv.x) - halfW;
  // Concave translucent hollow in the middle of the water chalice + vertical sheet-curtain streaks.
  float hollow = (1.0 - smoothstep(0.06, 0.62, abs(xNorm))) * smoothstep(0.16, 0.78, yFromBase);
  float curtain = 0.5 + 0.5 * cos(xNorm * 18.0);
  float dCrown = max(max(topEdge, botEdge), sideEdge);

  // Frothy white-blue foam lace crowning the curling upper splash rim.
  float foamTip = smoothstep(-0.28, -0.02, topEdge) * (1.0 - smoothstep(-0.03, 0.06, topEdge));

  if (p_solid > 0.5) {
    float cut = step(0.18, clear) * step(0.16, hEnv);
    float mCrown = fill(dCrown) * cut;
    float mFoam = step(0.32, foamTip) * mCrown;
    float mBase = step(yFromBase, 0.24) * mCrown;
    vec3 col = mix(c0, c1, clamp(max(mBase, step(0.45, hollow) * 0.65), 0.0, 1.0));
    col = mix(col, c2, mFoam);
    float inkD = dCrown * 1.25;
    return vec4(inked(col, inkD), mCrown);
  }

  float quadSafe = (1.0 - smoothstep(0.74, 0.98, abs(uv.x))) * (1.0 - smoothstep(0.74, 0.98, abs(uv.y)));
  float aCrown = (1.0 - smoothstep(-0.03, 0.09, dCrown)) * (0.94 - 0.34 * hollow) * (0.86 + 0.14 * curtain);
  float aFoam = foamTip * (0.78 + 0.25 * clamp(p_glow, 0.4, 1.8));
  vec3 col = mix(c1, c0, clamp(smoothstep(0.04, 0.68, yFromBase) * (1.0 - 0.36 * hollow), 0.0, 1.0));
  col = mix(col, c2, clamp(aFoam * 0.96, 0.0, 1.0));
  float a = clamp((aCrown * 0.9 + aFoam * 0.36) * clear * quadSafe, 0.0, 0.96);
  return vec4(col, a);
}`
  });
  var oceanImpactRing = defineShape({
    name: "ocean-impact-ring",
    about: "Concentric ocean impact wave rings expanding outward across the sea from a comet strike.",
    thin: "",
    params: {
      glow: 1,
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  float u = clamp(U, 0.0, 1.0);
  float clear = (1.0 - smoothstep(0.74, 0.96, u));
  float expU = 1.0 - pow(1.0 - u, 2.2);

  float r = length(uv);
  float r1 = 0.2 + 0.62 * expU;
  float r2 = 0.1 + 0.44 * expU;
  float w1 = (p_solid > 0.5 ? 0.16 : 0.15) * (1.0 - 0.55 * u);
  float w2 = (p_solid > 0.5 ? 0.11 : 0.1) * (1.0 - 0.55 * u);
  float d1 = abs(r - r1) - w1 * 0.5;
  float d2 = abs(r - r2) - w2 * 0.5;
  float dMin = min(d1, d2);

  if (p_solid > 0.5) {
    float cut = step(0.18, clear) * step(0.065, w1);
    float m1 = fill(d1) * cut;
    float m2 = fill(d2) * cut;
    float mAll = clamp(max(m1, m2), 0.0, 1.0);
    float mCrest = fill(abs(r - (r1 + w1 * 0.15)) - w1 * 0.28) * m1;
    vec3 col = mix(c0, c1, m1);
    col = mix(col, c2, clamp(max(mCrest, m2 * 0.72), 0.0, 1.0));
    float inkD = dMin * max(1.0, 0.14 / max(w1 * 0.5, 0.01));
    return vec4(inked(col, inkD), mAll);
  }

  float quadSafe = (1.0 - smoothstep(0.72, 0.98, abs(uv.x))) * (1.0 - smoothstep(0.72, 0.98, abs(uv.y)));
  float a1 = (1.0 - smoothstep(-0.02, 0.1, d1)) * (1.0 - 0.45 * u);
  float a2 = (1.0 - smoothstep(-0.02, 0.09, d2)) * 0.72 * (1.0 - 0.55 * u);
  float a = clamp(max(a1, a2) * clear * quadSafe, 0.0, 0.92);
  vec3 col = mix(c0, c1, clamp(a1, 0.0, 1.0));
  col = mix(col, c2, clamp((1.0 - smoothstep(-0.01, 0.06, abs(r - r1))) * (0.65 + 0.25 * clamp(p_glow, 0.4, 1.8)) + a2 * 0.5, 0.0, 1.0));
  return vec4(col, a);
}`
  });

  // effects/ice/ice-comet-ocean-splash.ts
  var DURATION6 = 1.25;
  function make6(fx, calm) {
    const { fallSpeed, iceGlow, tailLength, cometSize, splashHeight, sprayCount, chunkCount, steamCount } = fx.p;
    const n = fx.intensity;
    const k = Math.sqrt(n);
    const soft = fx.look.edge > 0.2;
    const flat = fx.look.solid > 0;
    const pixel = fx.look.theme.pixel > 0;
    const chunk = fx.look.chunk;
    const onLight = fx.look.backdrop === "light";
    const hotFor = (part, fallback) => fx.recoloured(part, true) || onLight ? fallback : "core";
    const impactAt = Math.min(0.58, Math.max(0.26, 0.43 / Math.max(0.55, 0.35 + 0.65 * fallSpeed)));
    const splashDur = Math.max(0.46, 1.16 - impactAt);
    const startX = -0.92 * k;
    const startY = 0.88 * k;
    const hitX = 0.16 * k;
    const hitY = -0.44 * k;
    const dx = hitX - startX;
    const dy = hitY - startY;
    const fallAngle = Math.atan2(dy, dx);
    const len = Math.hypot(dx, dy);
    const ux = dx / Math.max(len, 1e-3);
    const uy = dy / Math.max(len, 1e-3);
    const cometPos = (u) => {
      const t = lerp(u, ease.out(u), 0.3);
      return [lerp(startX, hitX, t), lerp(startY, hitY, t)];
    };
    const tailSpan = Math.min(0.96, 0.46 * tailLength);
    const tailDur = Math.min(0.98, impactAt + 0.14 * tailLength);
    const tailW = (flat ? 0.24 : 0.34) * cometSize * (0.72 + 0.28 * tailLength) * k;
    const tailHot = hotFor("vapourTail", "accent");
    const impactFrac = Math.min(0.86, impactAt / tailDur);
    fx.ribbon({
      name: "vapourTail",
      dur: tailDur,
      path: (s, u) => {
        const timeNow = u * tailDur;
        const rawHead = Math.min(1, timeNow / impactAt);
        const afterImpact = Math.max(0, (timeNow - impactAt) / Math.max(0.08, tailDur - impactAt));
        const rawTail = Math.max(0, rawHead - tailSpan * (1 - 0.45 * afterImpact));
        const pFrac = lerp(rawTail, rawHead, s);
        const [px, py] = cometPos(pFrac);
        const backExt = (1 - s) * 0.24 * tailLength * k * (1 - afterImpact * 0.6);
        return [px - ux * backExt, py - uy * backExt];
      },
      head: 1,
      tail: keys([0, 0], [impactFrac, 0], [1, 1]),
      width: keys([0, tailW * 0.5], [0.16, tailW], [impactFrac, tailW * 0.9], [0.96, 0]),
      taper: (s) => Math.sin(Math.min(1, s) * Math.PI * 0.92) ** 0.65 * (0.2 + 0.8 * s),
      color: flat ? "primary" : ["secondary", "primary", tailHot],
      alpha: flat ? 1 : keys([0, 0], [0.1, 0.88], [impactFrac, 0.82], [1, 0]),
      glow: soft ? Math.min(0.92, 0.52 + 0.24 * iceGlow) : 0,
      segments: 18
    });
    const cometHalf = 0.45 * cometSize * k;
    fx.shape(iceCometBall, {
      name: "cometCore",
      dur: impactAt + 0.03,
      pos: cometPos,
      rot: fallAngle,
      size: [cometHalf, cometHalf],
      color: "primary",
      color2: "secondary",
      color3: hotFor("cometCore", "accent"),
      alpha: flat ? 1 : 0.98,
      glow: soft ? Math.min(0.92, 0.45 + 0.26 * iceGlow) : 0,
      p: { glow: iceGlow, solid: flat ? 1 : 0 }
    });
    fx.signal("impact", impactAt);
    const ringW = (1.12 + 0.22 * splashHeight) * k;
    const ringH = (0.36 + 0.1 * splashHeight) * k;
    fx.shape(oceanImpactRing, {
      name: "seaRing",
      at: impactAt,
      dur: splashDur,
      pos: [hitX, hitY - 0.04 * k],
      size: [ringW, ringH],
      color: "secondary",
      color2: "primary",
      color3: "accent",
      alpha: flat ? 1 : 0.92,
      glow: soft ? Math.min(0.85, 0.42 + 0.22 * iceGlow) : 0,
      p: { glow: iceGlow, solid: flat ? 1 : 0 }
    });
    const crownW = (0.76 + 0.24 * splashHeight) * k;
    const crownH = (0.64 + 0.34 * splashHeight) * k;
    fx.shape(oceanSplashCrown, {
      name: "splashCrown",
      at: impactAt,
      dur: splashDur * 0.94,
      pos: [hitX, hitY + crownH * 0.56],
      size: [crownW, crownH],
      color: "primary",
      color2: "secondary",
      color3: "accent",
      alpha: flat ? 1 : 0.95,
      glow: soft ? Math.min(0.88, 0.46 + 0.22 * iceGlow) : 0,
      p: { glow: iceGlow, solid: flat ? 1 : 0 }
    });
    const dropHot = hotFor("sprayDrops", "accent");
    const dropSize = pixel ? [0.052, 0.08] : flat ? [0.058, 0.092] : [0.068, 0.11];
    const dropOver = flat ? keys([0, 0.5], [0.18, 1], [0.72, 0.7], [0.76, 0]) : bump(0.22);
    const sprayLift = (0.65 + 0.45 * splashHeight) * (calm ? 0.58 : 1);
    fx.sprites({
      name: "sprayDrops",
      sprite: "drop",
      at: impactAt + 0.02,
      count: sprayCount * n,
      emit: 0.14,
      life: [Math.min(0.38, splashDur * 0.55), Math.min(0.56, splashDur * 0.8)],
      from: { shape: "box", w: crownW * 1.15, h: 0.28 * k, at: [hitX, hitY + crownH * 0.42] },
      dir: Math.PI * 0.5,
      spread: 1.65,
      speed: [2.2 * sprayLift, 4.3 * sprayLift],
      drag: 1.2,
      gravity: calm ? 5.2 : 9.8,
      size: dropSize,
      aspect: pixel ? 1 : [0.72, 1.45],
      sizeOver: dropOver,
      alphaOver: flat ? fade(0, 0) : fall(0.45),
      color: flat ? "accent" : [dropHot, "accent", "primary"],
      glow: soft ? 0.84 : 0
    });
    if (chunkCount >= 1) {
      const chunkHot = hotFor("iceChunks", "accent");
      const chunkSize = pixel ? [0.054, 0.082] : flat ? [0.062, 0.098] : [0.072, 0.115];
      const chunkOver = flat ? keys([0, 0.45], [0.2, 1], [0.72, 0.65], [0.75, 0]) : bump(0.24);
      const wakeChunks = Math.max(2, Math.round(chunkCount * 0.4));
      const hitChunks = Math.max(2, chunkCount - wakeChunks);
      fx.sprites({
        name: "iceChunks",
        sprite: "shard",
        at: 0.04,
        count: wakeChunks * n,
        emit: Math.max(0.14, impactAt * 0.72),
        life: [0.24, 0.4],
        from: { shape: "line", from: [startX, startY], to: [lerp(startX, hitX, 0.78), lerp(startY, hitY, 0.78)] },
        dir: fallAngle + Math.PI,
        spread: 1.1,
        speed: calm ? [0.35, 0.75] : [0.65, 1.45],
        drag: 1.8,
        gravity: calm ? 1.8 : 3.5,
        rot: pixel ? 0 : [0, TAU],
        spin: calm || pixel ? 0 : [-5.5, 5.5],
        size: chunkSize,
        sizeOver: chunkOver,
        alphaOver: flat ? fade(0, 0) : fall(0.42),
        color: flat ? "accent" : [chunkHot, "primary", "accent"],
        glow: soft ? 0.88 : 0
      });
      fx.sprites({
        name: "iceChunks",
        sprite: "shard",
        at: impactAt + 0.02,
        count: hitChunks * n,
        emit: 0.12,
        life: [Math.min(0.36, splashDur * 0.52), Math.min(0.52, splashDur * 0.76)],
        from: { shape: "box", w: crownW * 0.8, h: 0.2 * k, at: [hitX, hitY + 0.1 * k] },
        dir: Math.PI * 0.5,
        spread: 1.75,
        speed: [1.7 * sprayLift, 3.3 * sprayLift],
        drag: 1.4,
        gravity: calm ? 4.4 : 8.2,
        rot: pixel ? 0 : [0, TAU],
        spin: calm || pixel ? 0 : [-7, 7],
        size: chunkSize,
        sizeOver: chunkOver,
        alphaOver: flat ? fade(0, 0) : fall(0.45),
        color: flat ? "accent" : [chunkHot, "accent", "primary"],
        glow: soft ? 0.88 : 0
      });
    }
    if (steamCount >= 1) {
      const themePuff = pixel ? 0.56 : soft ? 1.25 : 0.8;
      const pScale = 0.85 * splashHeight / Math.sqrt(chunk) * themePuff * Math.sqrt(k);
      const puffOver = flat ? keys([0, 0.35], [0.22, 1.05], [0.66, 0.88], [0.74, 0.48], [0.76, 0]) : keys([0, 0.28], [0.22, 1.15], [0.68, 1.04], [1, 0.28]);
      const puffAlpha = flat ? fade(0, 0) : keys([0, 0], [0.15, 0.76], [0.64, 0.65], [1, 0]);
      fx.sprites({
        name: "impactSteam",
        sprite: "puff",
        at: impactAt + 0.04,
        count: steamCount * n,
        emit: 0.16,
        life: [Math.min(0.38, splashDur * 0.52), Math.min(0.54, splashDur * 0.75)],
        from: { shape: "box", w: crownW * 1.15, h: 0.26 * k, at: [hitX, hitY + 0.16 * k] },
        dir: Math.PI * 0.5,
        spread: 1.4,
        speed: calm ? [0.35, 0.75] : [0.65, 1.35],
        drag: 2,
        gravity: calm ? -0.8 : -1.5,
        wobble: calm ? void 0 : { amp: 0.05, freq: 2 },
        size: [0.18 * pScale, 0.3 * pScale],
        sizeOver: puffOver,
        rot: pixel ? 0 : [0, TAU],
        spin: calm || pixel ? 0 : [-1, 1],
        alpha: flat ? 1 : 0.82,
        alphaOver: puffAlpha,
        color: flat ? "secondary" : ["primary", "secondary", "secondary"],
        glow: soft ? 0.4 : 0
      });
    }
    const impactU = Math.min(0.68, impactAt / 1.16);
    fx.light({
      name: "impactLight",
      dur: 1.16,
      pos: [hitX, hitY + 0.18 * k],
      color: "primary",
      intensity: keys(
        [0, 0],
        [impactU * 0.5, (calm ? 0.5 : 0.75) * (0.6 + 0.4 * iceGlow)],
        [impactU, (calm ? 0.95 : 1.55) * (0.6 + 0.4 * iceGlow)],
        [Math.min(0.92, impactU + 0.22), 0.55],
        [1, 0]
      ),
      radius: (2.4 + 0.8 * splashHeight) * k
    });
    fx.feel(calm ? { at: impactAt, hitstop: 20 } : { at: impactAt, shake: 0.2, hitstop: 28, zoom: 0.025 });
    fx.sound("whoosh", { at: 0.02, pitch: 0.72, volume: 0.56 });
    fx.sound("explosion", { at: impactAt, pitch: 0.86, volume: 0.72 });
    fx.sound("heavy", { at: impactAt + 0.03, pitch: 0.78, volume: 0.62 });
  }
  var ice_comet_ocean_splash_default = defineEffect({
    id: "ice.ice-comet-ocean-splash",
    title: "Ice Comet Ocean Splash",
    category: "ice",
    kind: "spray",
    objects: ["cometCore"],
    use: "A blazing rough ice comet drops through high air with a pale vapour trail and strikes a dark sea in a towering foaming crown of spray and expanding ocean rings. Place at the ocean impact point.",
    find: {
      en: [
        "ice comet",
        "ocean splash",
        "comet impact",
        "falling ice ball",
        "water crown",
        "meteor splash",
        "hydrogen snowball",
        "vapour trail",
        "sea impact",
        "frost meteor"
      ],
      zh: ["\u51B0\u5F57\u661F\u5165\u6D77", "\u51B0\u9668\u77F3\u6E85\u6D6A", "\u6D77\u9762\u6C34\u51A0", "\u5BD2\u51B0\u5760\u843D", "\u84B8\u6C7D\u5C3E\u8FF9", "\u51B0\u7403\u649E\u6D77"]
    },
    events: ["water.splash", "explode.large", "hit.heavy"],
    timing: "once",
    duration: DURATION6,
    extent: 1.75,
    center: [-0.08, 0.12],
    // At max splashHeight 1.6, cometSize 1.45, tailLength 1.75, all layers stay comfortably inside 2.85.
    extentMax: 2.85,
    elemental: true,
    params: {
      fallSpeed: {
        default: 1,
        min: 0.55,
        max: 1.85,
        about: "How swiftly the rough ice comet plunges through the high air before striking the sea below."
      },
      iceGlow: {
        default: 1,
        min: 0.4,
        max: 1.85,
        about: "Brilliance of the blazing atmospheric-entry glow on the comet leading face and impact splash."
      },
      tailLength: {
        default: 1,
        min: 0.45,
        max: 1.75,
        about: "Length and fullness of the pale vapour trail streaming behind the falling ice ball."
      },
      cometSize: {
        default: 1,
        min: 0.6,
        max: 1.45,
        about: "Scale of the craggy ice comet boulder and its glowing atmospheric bow shock."
      },
      splashHeight: {
        default: 1,
        min: 0.55,
        max: 1.6,
        about: "Height and spread of the erupting ocean splash crown and expanding sea shockwave ring."
      },
      sprayCount: {
        default: 20,
        min: 4,
        max: 42,
        about: "Number of arcing ocean spray droplets flung high out of the splash crown and falling back into the sea."
      },
      chunkCount: {
        default: 14,
        min: 0,
        max: 32,
        about: "Number of peeling ablation frost flakes and shattered ice chunks scattered from the comet; 0 for none."
      },
      steamCount: {
        default: 10,
        min: 0,
        max: 24,
        about: "Number of pale vapour mist puffs rising off the sea impact crater after contact; 0 for none."
      }
    },
    variants: {
      glacialImpact: {
        about: "Blazing cyan-white hydrogen ice comet plunging into a midnight ocean with a tall foaming crown of spray.",
        colors: ["#63e6ff", "#1c4480", "#e8fbff"],
        params: { iceGlow: 1.45, tailLength: 1.35, splashHeight: 1.3, sprayCount: 30 }
      },
      emberAblation: {
        about: "High-friction atmospheric entry: fiery amber bow heat, long streaking vapour tail and dense flying ice shards.",
        colors: ["#ff8a3d", "#472a4f", "#fff0a8"],
        speed: 1.18,
        params: { fallSpeed: 1.55, iceGlow: 1.75, tailLength: 1.6, chunkCount: 28, steamCount: 0 },
        parts: { impactSteam: { off: true } }
      },
      deepSeaPlunge: {
        about: "Slow monumental mountain-sized icefall: oversized rough core, deep teal swell and billowing crater steam.",
        colors: ["#38d9b8", "#15394a", "#c9fff2"],
        speed: 0.84,
        params: { fallSpeed: 0.65, cometSize: 1.38, splashHeight: 1.45, steamCount: 22, chunkCount: 0 },
        parts: { iceChunks: { off: true } }
      },
      highAirGlaze: {
        about: "Compact brisk frost-meteor drop: slender pale silver vapour trail and a crisp small splash ring.",
        colors: ["#b5d4f0", "#485d78", "#ffffff"],
        params: { cometSize: 0.72, tailLength: 0.68, splashHeight: 0.7, sprayCount: 10, chunkCount: 6, steamCount: 4 }
      },
      iceChunkTumble: {
        about: "Craggy pale ice chunks tumbling down without a blazing comet tail and splashing into cold dark water.",
        colors: ["#9be3f5", "#174869", "#eefbff"],
        speed: 0.88,
        glow: 0.1,
        density: 1.25,
        params: {
          fallSpeed: 0.72,
          iceGlow: 0.4,
          cometSize: 0.78,
          splashHeight: 0.92,
          sprayCount: 24,
          chunkCount: 32,
          steamCount: 0
        },
        parts: {
          vapourTail: { off: true },
          impactSteam: { off: true },
          cometCore: { colors: ["#bcecff", "#3f84ad", "#f0fbff"], size: 0.92, brightness: 0.92 },
          iceChunks: { colors: ["#dcf6ff", "#6cb6d9", "#ffffff"], size: 2.1 },
          seaRing: { colors: ["#5cb7d6", "#164563", "#d9f5ff"] },
          splashCrown: { colors: ["#7ad0eb", "#1d587a", "#e8faff"] },
          sprayDrops: { colors: ["#b8ecfc", "#3c8ab0", "#f5fdff"] }
        }
      },
      dustyYellowTrail: {
        about: "A wide dusty ochre-yellow trail and golden pollen motes plunging into a clear blue water splash.",
        colors: ["#dec04b", "#1d5878", "#f2e085"],
        speed: 0.92,
        glow: 0.08,
        params: {
          fallSpeed: 0.85,
          iceGlow: 0.4,
          tailLength: 1.7,
          cometSize: 0.95,
          splashHeight: 0.95,
          sprayCount: 22,
          chunkCount: 30,
          steamCount: 22
        },
        parts: {
          vapourTail: { colors: ["#dec04b", "#8f7224", "#f2e085"], size: 1.25 },
          cometCore: { colors: ["#c9a838", "#80641a", "#ebd673"], size: 0.48 },
          iceChunks: { colors: ["#e6ca53", "#9e8026", "#fae996"], size: 1.25 },
          impactSteam: { colors: ["#dec354", "#947829", "#f0df8d"], size: 1.2 },
          seaRing: { colors: ["#4fa8c9", "#194e6e", "#d6f4ff"] },
          splashCrown: { colors: ["#6cc4e3", "#1f5e80", "#e6f8ff"] },
          sprayDrops: { colors: ["#a6e2f7", "#3782a8", "#f0fbff"] }
        }
      }
    },
    source: "ice-comet-ocean-splash/odrin-hydrogen-snowball-descent",
    build(fx) {
      make6(fx, false);
    },
    reduced(fx) {
      make6(fx, true);
    }
  });

  // shapes/ice-shard.ts
  var iceShard = defineShape({
    name: "ice-shard",
    about: "A slim, faceted crystal dart pointing along +x with spinning bevel shading and a frosty glint.",
    params: {
      /** Half-length of the shard along +x, as a share of the quad half-size; leave margin for the soft glow. */
      len: 0.78,
      /** Half-width at the widest crystal shoulder, as a share of the quad half-size. */
      width: 0.24,
      /** Longitudinal position of the widest shoulder along x (-0.4..0.5). */
      shoulder: 0.16,
      /** Roll angle in radians for spinning bevel highlights and slight 3D width breathing. */
      roll: 0,
      /** Specular glint sweep position (-1.5..1.5) across the crystal bevels. */
      glint: 0,
      /** Strength of the soft icy aura in soft-edged themes. */
      bloom: 1
    },
    glsl: `float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}
vec4 shape(vec2 uv) {
  float L = clamp(p_len, 0.2, 0.88);
  // Subtle 3D prism turning: slight width breathing as the crystal rotates around its flight axis.
  float wBase = p_width * (0.82 + 0.18 * abs(cos(p_roll)));
  float W = max(wBase, PIXEL * 1.15);
  float S = clamp(p_shoulder, -L * 0.4, L * 0.55);

  vec2 q = vec2(uv.x, abs(uv.y));
  vec2 A = vec2(L, 0.0);
  vec2 B = vec2(S, W);
  vec2 C = vec2(-L * 0.84, 0.0);

  vec2 e1 = B - A;
  vec2 e2 = C - B;
  float c1s = e1.x * (q.y - A.y) - e1.y * (q.x - A.x);
  float c2s = e2.x * (q.y - B.y) - e2.y * (q.x - B.x);
  float dist = min(segDist(q, A, B), segDist(q, B, C));
  float d = (c1s >= 0.0 && c2s >= 0.0) ? -dist : dist;

  float body = fillw(d, 0.42);
  // Soft frosty aura only in soft-edged themes, faded strictly to zero before the quad border.
  float border = (1.0 - smoothstep(0.74, 0.98, max(abs(uv.x), abs(uv.y))));
  float aura = EDGE * p_bloom * border * 0.58 * halo(max(d, 0.0), 0.15);
  float a = max(body, aura);

  // Faceted crystal bevel shading: a longitudinal ridge shifts smoothly with p_roll to show spin.
  float ridgeY = sin(p_roll) * W * 0.45;
  float upper = smoothstep(-0.018, 0.018, uv.y - ridgeY);
  float fore = smoothstep(-L * 0.65, L * 0.85, uv.x);
  vec3 upperFace = mix(c0, c1, 0.48 + 0.34 * fore);
  vec3 lowerFace = mix(c2, c0, 0.45 + 0.25 * fore);
  vec3 col = mix(lowerFace, upperFace, upper);

  // Crisp bright longitudinal ridge line + sweeping diagonal specular glint.
  float ridgeLine = 1.0 - smoothstep(0.0, max(W * 0.28, PIXEL * 0.9 + 0.014), abs(uv.y - ridgeY));
  float glintBand = 1.0 - smoothstep(0.0, 0.22, abs((uv.x - uv.y * 0.7) - p_glint));
  float tipHot = smoothstep(S, L, uv.x);
  col = mix(col, c1, clamp(ridgeLine * 0.6 + glintBand * 0.7 + tipHot * 0.4, 0.0, 1.0));

  return vec4(inked(col, d), a);
}`
  });

  // effects/ice/shard-volley.ts
  var DURATION7 = 1.1;
  function make7(fx, calm) {
    const N = Math.max(3, Math.min(7, Math.round(fx.p.count)));
    const fanWidth = fx.p.fanWidth;
    const speed = fx.p.speed;
    const formTime = fx.p.formTime;
    const shardR = fx.p.shardSize;
    const k = Math.sqrt(fx.intensity);
    const soft = fx.look.edge > 0.2;
    const aimAngle2 = fx.target ? Math.atan2(fx.target[1], fx.target[0]) : 0;
    const dist = fx.target ? Math.max(0.8, Math.hypot(fx.target[0], fx.target[1])) : fx.p.reach;
    const aimDx = Math.cos(aimAngle2);
    const aimDy = Math.sin(aimAngle2);
    const maxStagger = calm ? 0.02 : 0.05;
    const maxFlight = Math.max(0.2, fx.duration - formTime - maxStagger - 0.32);
    const baseFlight = Math.min(maxFlight, Math.max(0.16, dist / speed));
    const perpX = -aimDy;
    const perpY = aimDx;
    const shards = [];
    for (let i = 0; i < N; i += 1) {
      const f = N === 1 ? 0 : i / (N - 1) * 2 - 1;
      const jitterAng = fx.rand.range(-0.022, 0.022);
      const ang = aimAngle2 + f * (fanWidth * 0.5) + jitterAng;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const formR = (0.58 + 0.16 * (1 - Math.abs(f))) * (0.85 + 0.25 * (shardR / 0.56));
      const lateral = f * 0.24 * Math.min(1.2, 0.45 + fanWidth * 0.85);
      const start = [dx * formR + perpX * lateral, dy * formR + perpY * lateral];
      const flightDist = Math.max(0.45, dist * (0.94 + 0.06 * (1 - Math.abs(f))) - formR + fx.rand.range(-0.12, 0.12));
      const end = [start[0] + dx * flightDist, start[1] + dy * flightDist];
      const stagger = Math.abs(f) * maxStagger;
      const launchAt = formTime + stagger;
      const arriveAt = Math.min(fx.duration - 0.3, launchAt + baseFlight * (0.96 + 0.06 * Math.abs(f)));
      shards.push({
        f,
        start,
        end,
        ang,
        launchAt,
        arriveAt,
        roll0: fx.rand.angle(),
        spinDir: i % 2 === 0 ? 1 : -1,
        sizeMul: 0.94 + 0.14 * (1 - Math.abs(f)) + fx.rand.range(-0.04, 0.04)
      });
    }
    const byArrival = [...shards].sort((a, b) => a.arriveAt - b.arriveAt);
    const firstArrive = byArrival[0]?.arriveAt ?? formTime + baseFlight;
    const lastArrive = byArrival[byArrival.length - 1]?.arriveAt ?? firstArrive;
    const staggerSpan = Math.max(0.01, lastArrive - firstArrive);
    const posOf = (s, t) => {
      if (t <= s.launchAt) {
        const prep = clamp01(t / Math.max(0.01, s.launchAt));
        const pullback = calm ? 0 : -0.09 * ease.in(prep);
        return [s.start[0] + Math.cos(s.ang) * pullback, s.start[1] + Math.sin(s.ang) * pullback];
      }
      const u = clamp01((t - s.launchAt) / Math.max(0.01, s.arriveAt - s.launchAt));
      const move = calm ? u : 0.25 * ease.out(u) + 0.75 * u;
      return [lerp(s.start[0], s.end[0], move), lerp(s.start[1], s.end[1], move)];
    };
    const originSpot = [aimDx * 0.26, aimDy * 0.26];
    const glintDur = formTime + 0.08;
    if (soft) {
      fx.shape(glow, {
        name: "glint",
        at: 0,
        dur: glintDur,
        pos: originSpot,
        size: (u) => (0.45 + 0.42 * ease.outCubic(u)) * k,
        color: "primary",
        color2: "core",
        glow: 1,
        alpha: keys([0, 0], [0.28, 0.52], [0.65, 0.3], [1, 0]),
        p: { radius: 0.9, power: 2.2 }
      });
    }
    fx.shape(burst, {
      name: "glint",
      at: 0,
      dur: formTime + 0.05,
      pos: originSpot,
      size: (u) => 0.56 * k * keys([0, 0.12], [0.3, 1], [0.65, 0.55], [0.95, 0])(u),
      rot: aimAngle2 + fx.rand.range(-0.18, 0.18),
      color: "primary",
      color2: "core",
      glow: 0.95,
      alpha: 1,
      p: { spikes: 6, sharp: 3.2, inner: soft ? 0.12 : 0.2, jitter: 0.3 }
    });
    fx.sprites({
      name: "glint",
      at: firstArrive,
      emit: staggerSpan,
      sprite: "flare",
      count: N * 2 * fx.intensity,
      life: [0.11, 0.19],
      from: { shape: "point" },
      spread: TAU,
      speed: [0.1, 0.42],
      drag: 4,
      size: soft ? [0.22 * (shardR / 0.56), 0.34 * (shardR / 0.56)] : [0.14 * (shardR / 0.56), 0.22 * (shardR / 0.56)],
      sizeOver: keys([0, 0.35], [0.2, 1], [0.9, 0]),
      alphaOver: fade(0.04, 0.38),
      color: ["core", "primary"],
      glow: 1,
      each(p) {
        const idx = Math.min(N - 1, Math.floor(p.i / Math.max(1, p.n) * N));
        const target = byArrival[idx];
        if (!target) return;
        p.x += target.end[0];
        p.y += target.end[1];
      }
    });
    for (let i = 0; i < N; i += 1) {
      const s = shards[i];
      if (s) {
        const dur = s.arriveAt;
        const formShare = clamp01(s.launchAt / Math.max(0.01, dur));
        const halfLen = shardR * s.sizeMul * k;
        const rollRate = calm ? 1.8 : 7.5;
        fx.shape(iceShard, {
          name: "shards",
          at: 0,
          dur,
          pos: (u) => posOf(s, u * dur),
          size: (u) => {
            if (u < formShare) {
              const fu = clamp01(u / Math.max(0.01, formShare));
              return halfLen * (0.16 + 0.84 * ease.outBack(fu));
            }
            const shrink = clamp01((u - 0.94) / 0.06);
            return halfLen * (1 - 0.35 * shrink);
          },
          rot: s.ang,
          color: "primary",
          color2: "core",
          color3: "secondary",
          glow: 0.88,
          alpha: 1,
          p: {
            len: 0.85,
            width: soft ? 0.19 : 0.23,
            shoulder: 0.22,
            roll: (u) => s.roll0 + s.spinDir * rollRate * u * dur,
            glint: (u) => lerp(-1.1, 1.2, (u * 1.6 + i * 0.23) % 1),
            bloom: 0.95
          }
        });
      }
    }
    const frostEmit = Math.max(0.08, lastArrive - formTime);
    const frostCount = N * (calm ? 6 : 10) * fx.intensity;
    const placeFrost = (p) => {
      const shardIdx = p.i % N;
      const s = shards[shardIdx];
      if (!s) return;
      const frac = (p.i + 0.5) / Math.max(1, p.n);
      const birthT = formTime + frac * frostEmit;
      const clampedT = Math.min(s.arriveAt, Math.max(s.launchAt, birthT));
      const [sx, sy] = posOf(s, clampedT);
      const back2 = shardR * 0.52;
      p.x += sx - Math.cos(s.ang) * back2;
      p.y += sy - Math.sin(s.ang) * back2;
    };
    fx.sprites({
      name: "frost",
      at: formTime,
      emit: frostEmit,
      sprite: "mote",
      count: frostCount * 0.72,
      life: [0.15, 0.26],
      from: { shape: "point" },
      spread: TAU,
      speed: calm ? [0.06, 0.2] : [0.08, 0.34],
      drag: 2.8,
      // Cold frost air sinks gently and responds to Styling.gravity and Styling.wind.
      gravity: 0.95,
      size: [0.055, 0.105],
      sizeOver: keys([0, 0.3], [0.18, 1], [0.8, 0.55], [0.96, 0]),
      alphaOver: fade(0.08, 0.35),
      color: ["core", "primary", "secondary"],
      glow: 0.95,
      each: placeFrost
    });
    fx.sprites({
      name: "frost",
      at: formTime + 0.02,
      emit: frostEmit,
      sprite: "flare",
      count: Math.max(N, frostCount * 0.28),
      life: [0.13, 0.22],
      from: { shape: "point" },
      spread: TAU,
      speed: calm ? [0.05, 0.15] : [0.08, 0.26],
      drag: 3,
      gravity: 0.75,
      size: [0.075, 0.13],
      sizeOver: keys([0, 0.25], [0.22, 1], [0.82, 0.45], [0.96, 0]),
      alphaOver: fade(0.08, 0.35),
      color: ["core", "primary"],
      glow: 1,
      each: placeFrost
    });
    const splinterLifeMax = Math.max(0.18, Math.min(0.36, fx.duration - lastArrive - 0.08));
    const splinterLifeMin = Math.max(0.12, splinterLifeMax * 0.55);
    fx.sprites({
      name: "splinters",
      at: firstArrive,
      emit: staggerSpan,
      sprite: "shard",
      count: fx.p.splinters * (calm ? 0.55 : 1) * fx.intensity,
      life: [splinterLifeMin, splinterLifeMax],
      from: { shape: "point" },
      dir: aimAngle2,
      spread: 3.1,
      speed: calm ? [1, 2.4] : [2.2, 5.2],
      drag: 3.4,
      // Real downward gravity so shattered ice chips arc and tumble naturally.
      gravity: 7,
      size: [0.062 * (shardR / 0.56), 0.115 * (shardR / 0.56)],
      aspect: [1.8, 3.2],
      sizeOver: keys([0, 0.75], [0.15, 1], [0.76, 0.65], [0.95, 0]),
      alphaOver: fade(0.04, 0.32),
      color: ["core", "primary", "secondary"],
      glow: 0.95,
      each(p) {
        const idx = Math.min(N - 1, Math.floor(p.i / Math.max(1, p.n) * N));
        const target = byArrival[idx];
        if (!target) return;
        p.x += target.end[0];
        p.y += target.end[1];
      }
    });
    if (fx.p.mist >= 1) {
      const mistLifeMax = Math.max(0.18, Math.min(0.38, fx.duration - lastArrive - 0.08));
      const mistLifeMin = Math.max(0.12, mistLifeMax * 0.58);
      fx.sprites({
        name: "mist",
        at: firstArrive,
        emit: staggerSpan,
        sprite: "puff",
        count: fx.p.mist * (calm ? 0.6 : 1) * fx.intensity,
        life: [mistLifeMin, mistLifeMax],
        from: { shape: "point" },
        spread: TAU,
        speed: calm ? [0.35, 0.85] : [0.7, 1.65],
        drag: 3.2,
        // Frost mist settles gently downward (cold heavy air), responding to gravity/wind.
        gravity: 0.7,
        size: soft ? [0.18 * (shardR / 0.56), 0.32 * (shardR / 0.56)] : [0.095 * (shardR / 0.56), 0.175 * (shardR / 0.56)],
        sizeOver: keys([0, 0.35], [0.22, 1], [0.72, 0.78], [0.95, 0]),
        alpha: soft ? 0.62 : 0.82,
        alphaOver: bump(0.22),
        color: ["core", "primary", "primary"],
        glow: soft ? 0.55 : 0.25,
        each(p) {
          const idx = Math.min(N - 1, Math.floor(p.i / Math.max(1, p.n) * N));
          const target = byArrival[idx];
          if (!target) return;
          p.x += target.end[0];
          p.y += target.end[1];
        }
      });
    }
    fx.light({
      name: "light",
      at: 0,
      dur: formTime + 0.16,
      pos: originSpot,
      color: "primary",
      intensity: keys([0, 0], [0.45, 1.2], [1, 0]),
      radius: 2.6
    });
    const impactCenter = byArrival[Math.floor(N / 2)]?.end ?? [aimDx * dist, aimDy * dist];
    fx.light({
      name: "light",
      at: firstArrive,
      dur: Math.min(0.32, fx.duration - firstArrive - 0.05),
      pos: impactCenter,
      color: "primary",
      intensity: keys([0, 1.4], [0.3, 1], [1, 0]),
      radius: 3.2
    });
    fx.sound("sparkle", { at: 0, volume: 0.55, pitch: 1.45 });
    fx.sound("shoot", { at: formTime, volume: 0.75, pitch: 1.35 });
    fx.sound("hit", { at: firstArrive, volume: 0.7, pitch: 1.4 });
    if (!calm) {
      fx.feel({ at: firstArrive, shake: 0.12 });
    }
    fx.signal("hit", firstArrive);
  }
  var shard_volley_default = defineEffect({
    id: "ice.shard-volley",
    title: "Ice shards",
    category: "ice",
    use: "A volley of slim crystal ice shards forms in a fan at the caster, streaks straight forward with frosty trails and shatters into splinters and mist on impact.",
    find: {
      en: ["ice shards", "frost volley", "ice dart", "crystal barrage", "ice lance", "frost spell", "icicle shot"],
      zh: ["\u51B0\u9525\u9F50\u5C04", "\u5BD2\u51B0\u788E\u7247", "\u51B0\u6676\u5F39\u5E55", "\u51B0\u7BAD", "\u971C\u51BB\u98DE\u5203"]
    },
    events: ["projectile.fire", "spell.cast"],
    timing: "once",
    duration: DURATION7,
    center: [2.1, 0],
    extent: 2.8,
    // At max reach (7.2), fanWidth (1.25) and shardSize (0.82), shards and shatter splinters stay within 6.4 units of center.
    extentMax: 6.4,
    elemental: true,
    params: {
      count: { default: 5, min: 3, max: 7, about: "Number of slim crystal shards in the volley; rounded to a whole number." },
      fanWidth: {
        default: 0.52,
        min: 0.1,
        max: 1.25,
        about: "Angular spread of the shard fan in radians: 0.1 is a tight lance cluster, 1.25 a wide fan."
      },
      speed: { default: 10.5, min: 5.5, max: 18, about: "Flight speed of the shards in units per second; faster volleys arrive sooner." },
      reach: { default: 4.2, min: 2, max: 7.2, about: "Distance the volley flies along +x when the game passes no target, in units." },
      shardSize: { default: 0.56, min: 0.3, max: 0.88, about: "Half-length of each slim crystal shard in units." },
      formTime: { default: 0.15, min: 0.06, max: 0.3, about: "Seconds the shards take to crystallize in a fan at the origin before launching." },
      splinters: { default: 32, min: 6, max: 64, about: "Tiny ice splinters bursting from the shattering shards on arrival." },
      mist: { default: 16, min: 0, max: 40, about: "Frosty mist puffs blooming where the shards shatter; 0 leaves a sharp splinter-only break." }
    },
    variants: {
      barrage: {
        about: "A wide seven-shard frost barrage: broad fan, larger crystal lances and heavy shattering splinters.",
        colors: ["#7ce8ff", "#2178e8", "#e6fbff", "#ffffff"],
        params: { count: 7, fanWidth: 1.1, shardSize: 0.68, splinters: 54, mist: 28 }
      },
      lance: {
        about: "A tight piercing ice lance: three long, fast shards clustered tightly forward with minimal mist.",
        colors: ["#b5f3ff", "#1652c7", "#ffffff", "#ffffff"],
        params: { count: 3, fanWidth: 0.12, speed: 16.5, reach: 6, shardSize: 0.78, mist: 6 }
      },
      glacial: {
        about: "A heavy glacial volley: deep sapphire crystals forming slowly and bursting into thick frosty mist.",
        colors: ["#4da6ff", "#14328c", "#b8e4ff", "#eef9ff"],
        params: { count: 5, speed: 7, formTime: 0.28, shardSize: 0.72, mist: 36 }
      },
      amethyst: {
        about: "Arcane crystal darts: razor-thin violet shards flying fast with sharp splinters and no frost mist.",
        colors: ["#d47aff", "#6b1cd9", "#ffe0ff", "#ffffff"],
        params: { count: 6, fanWidth: 0.75, speed: 15, shardSize: 0.48, splinters: 44, mist: 0 },
        parts: { mist: { off: true } }
      },
      hailBurst: {
        about: "A close-range scatter of seven small, snappy shards that shatter early in a dense frosty cloud.",
        params: { count: 7, fanWidth: 1.2, reach: 2.5, formTime: 0.08, shardSize: 0.38, splinters: 48, mist: 30 }
      }
    },
    build(fx) {
      make7(fx, false);
    },
    reduced(fx) {
      make7(fx, true);
    }
  });

  // shapes/ground-slam.ts
  var groundCracks = defineShape({
    name: "ground-slam-ground-cracks",
    about: "Jagged radial floor cracks with secondary fork branches and a shattered centre: glows bright c1/c0 when hot and cools to dark c2 seams as heat drops. Animate progress 0..1 to race cracks outward and width down to close.",
    params: {
      /** Number of radial cracks around the centre (rounded to a whole number). */
      cracks: 6,
      /** Maximum reach of the cracks in uv units inside the quad (leave margin for glow). */
      reach: 0.84,
      /** 0..1: how far the cracks have raced outward from the impact centre. */
      progress: 1,
      /** Half-width of the main crack root in uv units; animate to 0 to close cleanly. */
      width: 0.055,
      /** 1 = blazing hot glowing fissure (c0/c1), 0 = cooled dark seam (darkened c2). */
      heat: 1,
      /** Amplitude of the jagged fracture zig-zag in uv units. */
      jag: 0.14,
      /** Constant per-play rotation and fracture seed offset, 0..1. */
      phase: 0,
      /** 1 for hard-edged themes (fx.look.solid > 0): opaque crisp fractures and no soft outer glow. */
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  const float TURN = 6.2831853;
  float S = clamp(p_solid, 0.0, 1.0);
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  float on = step(mix(1e-4, 0.5 * px, S), p_width) * step(0.01, p_progress);
  if (on < 0.5) return vec4(0.0);

  float N = max(3.0, floor(p_cracks + 0.5));
  float cell = TURN / N;
  float ph = p_phase * TURN;
  float baseAng = atan(uv.y, uv.x) - ph;
  float baseIdx = floor(baseAng / cell);
  float d = 10.0;
  float minW = S * 0.75 * px;

  // Check this sector and its two neighbours so jagged cracks and forks never clip across sector edges.
  for (int j = -1; j <= 1; j++) {
    float idx = mod(baseIdx + float(j), N);
    float sd = fract(p_phase * 13.7 + idx * 0.271);
    float h1 = hash21(vec2(idx + 1.0, sd * 17.0));
    float h2 = hash21(vec2(idx + 5.0, sd * 29.0));
    float h3 = hash21(vec2(idx + 9.0, sd * 43.0));

    float a = (idx + 0.5 + (h1 - 0.5) * 0.42) * cell + ph;
    vec2 dir = vec2(cos(a), sin(a));
    vec2 perpV = vec2(-dir.y, dir.x);
    float along = dot(uv, dir);
    float perp = dot(uv, perpV);

    float maxL = p_reach * (0.74 + 0.26 * h2);
    float curL = maxL * clamp(p_progress, 0.0, 1.0);

    // Piecewise-linear jagged fracture displacement along the ray (continuous at every kink).
    float seg = clamp(along, 0.0, maxL) / max(p_reach, 0.05) * 5.0;
    float si = floor(seg);
    float sf = fract(seg);
    float z0 = si < 0.5 ? 0.0 : (hash21(vec2(idx * 7.0 + si, sd * 31.0)) - 0.5);
    float z1 = hash21(vec2(idx * 7.0 + si + 1.0, sd * 31.0)) - 0.5;
    float zig = mix(z0, z1, sf) * p_jag * smoothstep(0.0, 0.14, along);

    float taper = clamp(1.0 - max(along, 0.0) / max(curL, 0.001), 0.0, 1.0);
    float hw = p_width * (0.16 + 0.84 * pow(taper, 0.72));
    float endDist = max(0.0, max(-along, along - curL));
    float dMain = hw > minW ? length(vec2(perp - zig, endDist)) - hw : 10.0;
    d = min(d, dMain);

    // Secondary fork branch splitting off partway down the main crack.
    float bStart = maxL * (0.34 + 0.18 * h3);
    float bLen = max(0.0, min(curL - bStart, maxL * 0.38));
    if (bLen > 0.02) {
      float bSeg = bStart / max(p_reach, 0.05) * 5.0;
      float bsi = floor(bSeg);
      float bsf = fract(bSeg);
      float bz0 = bsi < 0.5 ? 0.0 : (hash21(vec2(idx * 7.0 + bsi, sd * 31.0)) - 0.5);
      float bz1 = hash21(vec2(idx * 7.0 + bsi + 1.0, sd * 31.0)) - 0.5;
      float bZig = mix(bz0, bz1, bsf) * p_jag * smoothstep(0.0, 0.14, bStart);
      vec2 bOrig = dir * bStart + perpV * bZig;
      float bSign = h3 > 0.5 ? 1.0 : -1.0;
      float bAng = a + bSign * (0.48 + 0.22 * h1);
      vec2 bDir = vec2(cos(bAng), sin(bAng));
      vec2 bPerp = vec2(-bDir.y, bDir.x);
      vec2 rel = uv - bOrig;
      float bAlong = dot(rel, bDir);
      float bP = dot(rel, bPerp);
      float bTaper = clamp(1.0 - max(bAlong, 0.0) / max(bLen, 0.001), 0.0, 1.0);
      float bHw = p_width * 0.58 * (0.14 + 0.86 * bTaper);
      float bEnd = max(0.0, max(-bAlong, bAlong - bLen));
      float dFork = bHw > minW ? length(vec2(bP, bEnd)) - bHw : 10.0;
      d = min(d, dFork);
    }
  }

  // Jagged shattered crater hub joining the crack roots at the contact point.
  float r = length(uv);
  float hubJag = 0.85 + 0.22 * sin(atan(uv.y, uv.x) * N + ph);
  float dHub = r - p_width * 2.2 * hubJag * clamp(p_progress * 2.5, 0.0, 1.0);
  d = min(d, dHub);

  // In pixel themes widen slightly so diagonal crack segments stay connected as whole art pixels.
  float dDraw = d - S * PIXEL * 0.32;
  float body = fillw(dDraw, max(p_width * 2.2, 0.08));

  // Inner molten/glowing fissure line cooling into a dark charred seam (derived from c2 so recolours reach it).
  float hotCore = 1.0 - smoothstep(-p_width * 0.55, -p_width * 0.05, d);
  float heat = clamp(p_heat, 0.0, 1.0);
  vec3 seamCol = mix(c2 * mix(0.46, 0.44, S), mix(c0, c1, 0.5) * 0.58, hotCore * 0.42);
  vec3 glowCol = mix(c0, c1, hotCore * 0.9);
  vec3 crackCol = mix(seamCol, glowCol, heat);

  // Scale ink distance on thin lines so toon outlines stay a fine edge instead of turning the crack all ink.
  float inkD = dDraw * max(1.0, 0.075 / max(p_width, 1e-4));
  vec3 solidRgb = inked(crackCol, inkD);

  // Glowing aura around hot cracks on soft themes, fading as the cracks cool and tapering before the quad edge.
  float outer = (1.0 - S) * EDGE * (0.22 + 0.78 * heat) * halo(max(d, 0.0), p_width * 2.6 + 0.055)
    * (1.0 - smoothstep(0.88, 1.0, r));
  float cover = max(body, outer);
  vec3 outCol = mix(mix(c2 * 0.5, c0, heat), solidRgb, clamp(body / max(cover, 0.0001), 0.0, 1.0));
  return vec4(outCol, cover);
}`
  });

  // effects/impact/ground-slam.ts
  var DURATION8 = 1.05;
  var ROOM = 1.25;
  var REACH = 0.84;
  function make8(fx, calm) {
    const R = fx.p.radius;
    const k = Math.sqrt(fx.intensity);
    const n = fx.intensity;
    const soft = fx.look.edge > 0.2;
    const flat = fx.look.solid > 0;
    const chunk = fx.look.chunk;
    const pixelTheme = fx.look.theme.pixel > 0;
    if (!calm) {
      fx.shape(burst, {
        name: "impact",
        dur: 0.11,
        size: ramp(0.45 * R * k, 1.25 * R * k, ease.outExpo),
        rot: fx.rand.angle(),
        color: "primary",
        color2: "core",
        alpha: fall(0.32),
        glow: 1,
        p: { spikes: 9, sharp: 2.3, inner: ramp(0.36, 0.1), jitter: 0.5 }
      });
      if (soft) {
        fx.shape(glow, {
          name: "impact",
          dur: 0.09,
          size: 1.15 * R * k,
          color: "primary",
          color2: "core",
          alpha: fall(0.2),
          glow: 1,
          p: { power: 1.6 }
        });
      }
    } else if (soft) {
      fx.shape(glow, {
        name: "impact",
        dur: 0.2,
        size: 1 * R * k,
        color: "primary",
        color2: "core",
        alpha: keys([0, 0.35], [0.25, 0.72], [1, 0]),
        glow: 0.85,
        p: { power: 1.7 }
      });
    }
    const crackPhase = fx.rand.next();
    const baseCrackW = (pixelTheme ? 0.06 : flat ? 0.052 * Math.sqrt(chunk) : 0.048) * fx.p.crackWidth;
    const crackW = (u) => {
      if (u >= 0.92) return 0;
      const grow = ease.outCubic(clamp01(u / 0.08));
      const shrink = u > 0.66 ? 1 - ease.in(clamp01((u - 0.66) / 0.26)) : 1;
      return baseCrackW * grow * shrink;
    };
    fx.shape(groundCracks, {
      name: "cracks",
      space: "ground",
      dur: 0.96,
      size: R * 1.05 / REACH * k,
      color: "primary",
      color2: "accent",
      color3: "secondary",
      glow: 0.72,
      // Keep solid opacity in flat themes (disappearing purely by narrowing & receding); soft themes fade gently at the tail.
      alpha: flat ? 1 : keys([0, 1], [0.74, 1], [0.94, 0]),
      p: {
        cracks: Math.round(fx.p.cracks),
        reach: REACH,
        progress: (u) => {
          const out = ease.outCubic(clamp01(u / (calm ? 0.22 : 0.15)));
          const close = u > 0.72 ? 1 - 0.75 * ease.in(clamp01((u - 0.72) / 0.2)) : 1;
          return out * close;
        },
        width: crackW,
        // Blazes hot as cracks shoot out, then dims smoothly into dark fractured seams by ~0.58 s.
        heat: keys([0, 1], [0.18, 1], [0.55, 0.12], [0.78, 0]),
        jag: 0.135,
        phase: crackPhase,
        solid: flat ? 1 : 0
      }
    });
    if (fx.p.dust >= 1) {
      const P = R / 1.8 / Math.sqrt(chunk);
      fx.sprites({
        name: "dustRing",
        space: "ground",
        sprite: "puff",
        at: 0.02,
        count: fx.p.dust * n,
        emit: 0.03,
        life: [0.34, 0.54],
        from: { shape: "ring", r: R * 0.54 },
        speed: calm ? [1.6 * R, 2.6 * R] : [2.8 * R, 4.4 * R],
        drag: 4.2,
        size: [0.22 * P, 0.34 * P],
        sizeOver: keys([0, 0.45], [0.3, 1.1], [0.72, 0.95], [1, 0]),
        rot: [0, TAU],
        spin: [-1.4, 1.4],
        color: fx.recoloured("dustRing") ? ["accent", "primary", "secondary", "secondary"] : ["primary", "secondary", "dark", "dark"],
        alpha: flat ? 0.95 : 0.72,
        alphaOver: fade(0.08, 0.28),
        glow: 0.18
      });
    }
    const shockSize = R * fx.p.shock * k * ROOM;
    if (flat) {
      fx.shape(solidRing, {
        name: "shockRing",
        space: "ground",
        at: 0.02,
        dur: calm ? 0.48 : 0.36,
        size: shockSize,
        color: "accent",
        color2: "primary",
        glow: 0,
        p: {
          radius: ramp(0.18 / ROOM, 0.96 / ROOM, ease.outCubic),
          width: ramp((pixelTheme ? 0.15 : 0.14) / ROOM, 0, ease.out)
        }
      });
    } else {
      fx.shape(ring, {
        name: "shockRing",
        space: "ground",
        at: 0.02,
        dur: calm ? 0.48 : 0.36,
        size: shockSize,
        color: "primary",
        color2: "accent",
        glow: 0.95,
        alpha: fall(0.25, ease.out),
        p: {
          radius: ramp(0.16 / ROOM, 0.96 / ROOM, ease.outCubic),
          width: ramp(0.14 / ROOM, 0.02 / ROOM, ease.out),
          bloom: 0.9
        }
      });
    }
    if (fx.p.debris >= 1) {
      const bounce = fx.p.bounce;
      const rockGrav = 15.5;
      fx.sim({
        name: "rocks",
        at: 0.01,
        init() {
          return { spawned: false, pieces: [] };
        },
        step(state, dt, _t, rng, io) {
          if (!state.spawned) {
            state.spawned = true;
            const total = Math.max(1, Math.round(fx.p.debris * io.intensity * io.density));
            const speedScale = calm ? 0.55 : 1;
            for (let i = 0; i < total; i += 1) {
              const big = i < total * 0.45;
              const ang = rng.angle();
              const r0 = rng.range(0.08, 0.42) * R;
              const x0 = Math.cos(ang) * r0;
              const floorY = Math.sin(ang) * r0 * 0.32;
              const outSpeed = (big ? rng.range(1.2, 2.6) : rng.range(1.7, 3.8)) * Math.sqrt(R / 1.8) * speedScale;
              const upSpeed = (big ? rng.range(3.8, 6.2) : rng.range(4.4, 7.2)) * Math.sqrt(R / 1.8) * speedScale;
              state.pieces.push({
                x: x0,
                y: floorY + 0.08,
                floorY,
                vx: Math.cos(ang) * outSpeed,
                vy: upSpeed,
                rot: rng.angle(),
                spin: rng.range(-10, 10) * speedScale,
                size: big ? rng.range(0.11, 0.175) : rng.range(0.058, 0.092),
                aspect: big ? rng.range(1.1, 1.55) : rng.range(1, 1.4),
                life: big ? rng.range(0.64, 0.9) : rng.range(0.54, 0.82),
                big,
                rand: rng.next()
              });
            }
          }
          for (let i = 0; i < state.pieces.length; i += 1) {
            const p = state.pieces[i];
            if (p) {
              p.vx += io.wind * dt;
              p.vy -= rockGrav * io.gravity * dt;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              p.rot += p.spin * dt;
              if (io.gravity > 0 && p.y < p.floorY && p.vy < 0) {
                p.y = p.floorY;
                const nextVy = -p.vy * bounce;
                if (nextVy > 0.45) {
                  p.vy = nextVy;
                  p.vx *= 0.68;
                  p.spin *= 0.55;
                } else {
                  p.vy = 0;
                  p.vx *= 0.82;
                  p.spin *= 0.5;
                }
              }
            }
          }
        },
        draw(state, pen, t) {
          for (let i = 0; i < state.pieces.length; i += 1) {
            const p = state.pieces[i];
            if (p && t < p.life) {
              const u = clamp01(t / p.life);
              const shrink = u > 0.72 ? 1 - ease.in((u - 0.72) / 0.28) : 1;
              const sz = p.size * shrink;
              if (sz > 4e-3) {
                const col = u < 0.14 ? "core" : p.big ? "secondary" : p.rand < 0.5 ? "primary" : "accent";
                pen.mark({
                  x: p.x,
                  y: p.y,
                  size: sz,
                  sprite: p.big ? "shard" : "mote",
                  color: col,
                  alpha: flat ? 1 : fade(0.04, 0.28)(u),
                  rot: p.rot,
                  aspect: p.aspect,
                  glow: u < 0.22 ? 0.65 : 0.15,
                  rand: p.rand
                });
              }
            }
          }
        }
      });
    }
    if (fx.p.sparks >= 1) {
      fx.sprites({
        name: "sparks",
        sprite: "spark",
        at: 0.01,
        count: fx.p.sparks * n,
        emit: 0.02,
        life: [0.22, 0.44],
        from: { shape: "disc", r: 0.2 * R },
        dir: Math.PI / 2,
        spread: 2.35,
        speed: calm ? [2.2 * R, 4.2 * R] : [4.2 * R, 7.6 * R],
        drag: 5,
        gravity: 7.5,
        size: [0.05, 0.085],
        aspect: [2.4, 4.2],
        sizeOver: fall(0.35),
        alphaOver: fall(0.45),
        color: ["core", "accent", "primary"],
        glow: 1
      });
    }
    fx.light({
      name: "light",
      dur: 0.68,
      color: "primary",
      intensity: calm ? keys([0, 0], [0.14, 1.3], [1, 0]) : keys([0, 2.4], [0.16, 1.5], [1, 0]),
      radius: 4.5 * R
    });
    fx.feel(calm ? { hitstop: 60 } : { shake: 0.55, hitstop: 80, zoom: 0.028 });
    fx.sound("heavy", { volume: 1 });
    fx.sound("explosion", { at: 0.02, pitch: 0.72, volume: 0.55 });
  }
  var ground_slam_default = defineEffect({
    id: "impact.ground-slam",
    title: "Ground slam",
    category: "impact",
    kind: "rings",
    objects: [],
    use: "A hammer, fist or heavy body smashes into the floor: play it at the point of impact.",
    find: {
      en: ["ground slam", "slam", "earth shatter", "crater", "floor cracks", "heavy strike", "smash", "stomp", "seismic impact"],
      zh: ["\u7838\u5730", "\u91CD\u51FB\u5730\u9762", "\u9707\u5730", "\u88C2\u5730", "\u5730\u9762\u88C2\u7EB9", "\u91CD\u843D"]
    },
    events: ["attack.heavy", "land.heavy"],
    timing: "once",
    duration: DURATION8,
    extent: 3.1,
    center: [0, 0.25],
    // At radius 3.4 and shock 2.0 the shock ring quad reaches 3.4 * 2.0 * 1.25 = 8.5 units.
    extentMax: 8.8,
    elemental: true,
    params: {
      radius: { default: 1.8, min: 0.9, max: 3.4, about: "Reach of the floor cracks and shock ring in units; 1.8 suits a heavy slam." },
      cracks: { default: 6, min: 4, max: 10, about: "Number of jagged crack lines racing out across the floor; rounded to a whole number." },
      crackWidth: { default: 1, min: 0.5, max: 2, about: "Thickness of the glowing floor cracks: 0.5 hairlines, 2 wide fissures." },
      debris: { default: 20, min: 0, max: 48, about: "Number of rock chunks and gravel pieces thrown up to bounce on the floor; 0 for none." },
      bounce: { default: 0.45, min: 0.1, max: 0.75, about: "How high the rock chunks rebound on landing: 0.1 dull thud, 0.75 lively bounce." },
      dust: { default: 16, min: 0, max: 36, about: "How many puffs make the outward-rolling dust ring; 0 leaves a clean shock." },
      shock: { default: 1.35, min: 0.7, max: 2, about: "How far the thin shock ring races past the cracks, as a share of radius." },
      sparks: { default: 14, min: 0, max: 32, about: "Hot sparks thrown upward from the contact point on impact; 0 for none." }
    },
    variants: {
      seismic: {
        about: "A massive earth-shatter for a boss or titan: wide cracks, broad fissures, a storm of bouncing boulders and heavy shake.",
        params: { radius: 2.8, cracks: 9, crackWidth: 1.7, debris: 40, dust: 28, sparks: 22 },
        shake: 1.6,
        pitch: 0.75
      },
      magma: {
        about: "A volcanic lava smash: blazing orange-red molten fissures, wide glowing cracks and a shower of hot sparks.",
        colors: ["#ff6a1a", "#8c1500", "#ffe04a"],
        glow: 1.4,
        params: { crackWidth: 1.8, sparks: 28, dust: 8 }
      },
      frost: {
        about: "A glacial ice shatter: eight sharp cyan-blue hairline fractures with lively bouncing ice chunks and no dust cloud.",
        colors: ["#6be6ff", "#1c5ec4", "#eefcff"],
        params: { cracks: 8, crackWidth: 0.65, bounce: 0.7, debris: 28, dust: 0 },
        parts: { dustRing: { off: true } }
      },
      holy: {
        about: "A radiant paladin hammer smash: golden cracks, a far-reaching shock ring and bright sparks with no flying rock debris.",
        colors: ["#ffd94a", "#c97b00", "#fff9d6"],
        params: { shock: 1.75, sparks: 26, debris: 0 },
        parts: { rocks: { off: true } }
      },
      light: {
        about: "A brisk fist smash or heavy stomp: a compact crack star with fewer rocks, faster timing and lighter camera shake.",
        speed: 1.35,
        shake: 0.5,
        params: { radius: 1.1, cracks: 5, debris: 10, dust: 10, sparks: 8 }
      },
      clayFissure: {
        about: "A small impact lights a thin branching fissure in dry clay that cools to a red-brown seam.",
        colors: ["#f47539", "#79321e", "#ffc174"],
        glow: 0.35,
        shake: 0.2,
        params: { radius: 2.65, cracks: 4, crackWidth: 0.5, debris: 4, bounce: 0.14, dust: 0, sparks: 0 },
        parts: { impact: { size: 0.24 }, shockRing: { off: true }, rocks: { size: 0.65, colors: ["#bb5b37", "#843722", "#db8654"] } }
      }
    },
    build(fx) {
      make8(fx, false);
    },
    reduced(fx) {
      make8(fx, true);
    }
  });

  // shapes/rift.ts
  var RIFT_PARAMS = {
    /** Vertical half-length of the slit in uv units (leave margin for tips and glow). */
    len: 0.82,
    /** Horizontal half-width of the eye opening in isotropic uv units (relative to quad height). */
    slit: 0.34,
    /** 0..1 opening multiplier (animate 0..1 on open, 1..0 on close). */
    open: 1,
    /** How ragged and toothed the torn lips are (0 smooth eye, 2 deeply jagged). */
    jag: 1,
    /** 1 for uneven edge flicker & faint inner swirl motion over U, 0 for calm/reduced motion. */
    flicker: 1,
    /** Constant per-play fracture seed in 0..1. */
    phase: 0,
    /** 1 for hard-edged themes (fx.look.solid > 0): opaque crisp silhouette and no soft outer glow. */
    solid: 0
  };
  var RIFT_SDF_GLSL = `
// Continuous piecewise-linear jagged offset along y: sharp angular fracture vertices, zero discontinuities.
float riftJag(float y, float freq, float sd, float tPhase) {
  float s = y * freq + 10.0;
  float i = floor(s);
  float f = fract(s);
  float v0 = (hash21(vec2(i, sd)) - 0.5) * (0.82 + 0.18 * sin(i * 2.3 + tPhase));
  float v1 = (hash21(vec2(i + 1.0, sd)) - 0.5) * (0.82 + 0.18 * sin((i + 1.0) * 2.3 + tPhase));
  return mix(v0, v1, f);
}
struct RiftSample { float d; float yn; float xRel; float halfW; float flick; };
RiftSample riftSdf(vec2 uv) {
  const float TURN = 6.2831853;
  vec2 q = vec2(uv.x * ASPECT, uv.y);
  float L = max(p_len, 1e-4);
  float yn = abs(q.y) / L;
  float ph = p_phase * TURN;
  float sd = fract(p_phase * 17.3) * 37.0 + 3.0;
  float t1 = TURN * U * p_flicker;

  // Angular jagged spine kink so the tear looks ripped through space.
  float spine = riftJag(q.y, 3.2, sd + 1.7, 0.0) * 0.14 * p_jag * (1.0 - 0.6 * clamp(yn, 0.0, 1.0));
  float xRel = q.x - spine;

  // Sharp-tipped vertical eye profile.
  float eye = pow(max(0.0, 1.0 - clamp(yn, 0.0, 1.0) * clamp(yn, 0.0, 1.0)), 1.32) * p_slit * clamp(p_open, 0.0, 1.4);

  // Independent angular torn teeth on left and right lips, blended smoothly across xRel = 0 so SDF has no jump.
  float jagL = (riftJag(q.y, 5.5, sd + 5.1, t1) * 0.72 + riftJag(q.y, 11.0, sd + 11.3, -t1) * 0.35) * p_jag;
  float jagR = (riftJag(q.y, 5.5, sd + 19.7, -t1) * 0.72 + riftJag(q.y, 11.0, sd + 27.9, t1) * 0.35) * p_jag;
  float sideJag = mix(jagL, jagR, smoothstep(-0.04, 0.04, xRel));
  float jagMask = (1.0 - smoothstep(0.45, 1.0, yn)) * clamp(p_open, 0.0, 1.0);
  float halfW = max(0.0, eye + sideJag * 0.14 * jagMask);

  float dx = abs(xRel) - halfW;
  float dy = abs(q.y) - L;
  float d = length(max(vec2(dx, dy), 0.0)) + min(max(dx, dy), 0.0);

  // Uneven crackle flicker along the torn edge (1..2 cycles per period, smooth and flash-safe).
  float f1 = 0.5 + 0.5 * sin(q.y * 10.0 + ph * 1.3 + t1);
  float f2 = 0.5 + 0.5 * cos(q.y * 17.0 - ph * 2.1 - t1 * 2.0);
  float flick = mix(1.0, 0.55 + 0.45 * f1 * (0.65 + 0.35 * f2), clamp(p_flicker, 0.0, 1.0));

  RiftSample s;
  s.d = d;
  s.yn = yn;
  s.xRel = xRel;
  s.halfW = halfW;
  s.flick = flick;
  return s;
}`;
  var riftTear = defineShape({
    name: "rift-tear",
    about: "The dark void interior of a vertical space tear: deep c2 darkness with a faint c1/c0 swirl inside a ragged eye-shaped slit. Put riftEdge on top for the glowing crackling rim.",
    params: { ...RIFT_PARAMS },
    glsl: `${RIFT_SDF_GLSL}
vec4 shape(vec2 uv) {
  const float TURN = 6.2831853;
  float S = clamp(p_solid, 0.0, 1.0);
  if (p_len < 0.015 || p_open < 0.015) return vec4(0.0);

  RiftSample s = riftSdf(uv);
  float body = fill(s.d);
  if (body < 0.001) return vec4(0.0);

  // Faint slow vortex swirl inside the dark abyss, stretched along the vertical slit.
  vec2 q = vec2(uv.x * ASPECT, uv.y);
  vec2 stretched = vec2(s.xRel / max(p_slit, 0.08), q.y / max(p_len, 0.1));
  float rr = length(stretched);
  float ang = atan(stretched.y, stretched.x);
  float t1 = TURN * U * p_flicker;
  float spiral = 0.5 + 0.5 * cos(2.0 * ang - t1 + 4.2 * log(max(rr, 0.06)));
  float n = fbm(rot2(t1 * 0.25) * stretched * 2.4 + vec2(3.1, 1.7));

  // Deep void darkness in the core, rich coloured swirl bands mid-void, brightening slightly near the torn lip.
  vec3 voidDark = c2 * mix(0.2, 0.24, S);
  float swirlMask = smoothstep(0.12, 0.78, rr) * (1.0 - smoothstep(0.56, 1.06, rr));
  float band = smoothstep(0.32, 0.85, spiral) * (0.55 + 0.45 * n) * swirlMask;
  vec3 col = mix(voidDark, c1, clamp(band * mix(0.76, 0.72, S) + smoothstep(0.25, 0.95, rr) * mix(0.22, 0.16, S), 0.0, 0.88));
  float nearLip = 1.0 - smoothstep(-0.1, -0.005, s.d);
  col = mix(col, c0, (1.0 - nearLip) * 0.22 * s.flick);

  return vec4(col, body);
}`
  });
  var riftEdge = defineShape({
    name: "rift-edge",
    about: "The glowing, unevenly flickering crackling rim around a vertical space tear: c0 energy edge, hot c1 filament and soft c2 outer halo on glowing themes. Shares the same geometry parameters as riftTear.",
    params: {
      ...RIFT_PARAMS,
      /** Base thickness of the glowing rim band in isotropic uv units. */
      rim: 0.058
    },
    glsl: `${RIFT_SDF_GLSL}
vec4 shape(vec2 uv) {
  float S = clamp(p_solid, 0.0, 1.0);
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  if (p_len < 0.015 || p_open < 0.015 || p_rim < mix(1e-4, 0.6 * px, S)) return vec4(0.0);

  RiftSample s = riftSdf(uv);
  // Uneven rim thickness that thickens at hot crackle knots and tapers cleanly toward the sharp tips.
  float tipMask = 0.58 + 0.42 * (1.0 - smoothstep(0.42, 1.05, s.yn));
  float rw = max(p_rim * (0.72 + 0.48 * s.flick) * tipMask, S * 0.85 * PIXEL);
  float dRim = abs(s.d) - rw * 0.5;

  float band = fillw(dRim, max(rw * 2.2, 0.08));
  float hotW = max(rw * mix(0.26, 0.23, S) * (0.7 + 0.45 * s.flick), S * 0.65 * PIXEL);
  float hot = max(stroke(s.d, hotW), (1.0 - S) * EDGE * 0.72 * halo(abs(s.d), rw * 0.92));

  // Soft outer energy halo on glowing themes, tapering before the quad edges so it never clips.
  float edgeFade = (1.0 - smoothstep(0.86, 1.0, abs(uv.x))) * (1.0 - smoothstep(0.86, 1.0, abs(uv.y)));
  float outer = (1.0 - S) * EDGE * (0.45 + 0.35 * s.flick) * halo(max(dRim, 0.0), rw * 2.8 + 0.09) * edgeFade;

  float cover = max(band, outer);
  if (cover < 0.001) return vec4(0.0);

  float hotMix = mix(clamp(hot * (0.62 + 0.38 * s.flick), 0.0, 1.0), smoothstep(0.35, 0.65, hot) * 0.96, S);
  vec3 rimRgb = mix(c0, c1, hotMix);
  // Keep toon's ink outline only as a crisp outer contour on the rim so the glowing rim colour reads bold and bright.
  float outerInkD = (s.d - rw * 0.5) * 1.4;
  vec3 solidRgb = inked(rimRgb, outerInkD);
  float haloT = clamp(0.32 + 0.68 * smoothstep(0.0, rw * 2.0 + 0.05, max(dRim, 0.0)), 0.0, 1.0);
  vec3 haloCol = mix(c0, c2, haloT);
  vec3 outCol = mix(haloCol, solidRgb, clamp(band / max(cover, 0.0001), 0.0, 1.0));
  return vec4(outCol, cover);
}`
  });

  // effects/portal/rift.ts
  var PERIOD3 = 2;
  var OPEN2 = 0.3;
  var RELEASE4 = 0.55;
  var LEN = 0.82;
  var pinchLen = (e) => {
    if (e < 0.08) return 1 + 0.03 * ease.out(e / 0.08);
    if (e >= 0.58) return 0;
    return 1.03 * (1 - ease.in(clamp01((e - 0.08) / 0.5)));
  };
  var pinchOpen = (e) => {
    if (e < 0.12) return 1 + 0.08 * ease.out(e / 0.12);
    if (e >= 0.56) return 0;
    return 1.08 * (1 - ease.in(clamp01((e - 0.12) / 0.44)));
  };
  var pinchQuad = keys([0, 1], [0.58, 1], [0.64, 0]);
  function make9(fx, calm) {
    const { height: H, width: W, crackle, jaggedness: jag, rim, motes, fragments, burst: burstCount } = fx.p;
    const recess = Math.min(0.1 * W, 0.045 * H);
    const scatter2 = (calm ? 0.45 : 1) * Math.min(H * 0.5, W * 1.3);
    const k = Math.sqrt(fx.intensity);
    const n = fx.intensity;
    const soft = fx.look.edge > 0.2;
    const flat = fx.look.solid > 0;
    const chunk = fx.look.chunk;
    const pixelTheme = fx.look.theme.pixel > 0;
    const halfH = H * 0.5 / LEN;
    const halfW = Math.max(halfH * 0.72, W * 0.5 / 0.5);
    const slitIso = W * 0.5 / halfH;
    const phase2 = fx.rand.next();
    const baseRim = (pixelTheme ? 0.075 : flat ? 0.086 * Math.sqrt(chunk) : 0.056) * rim;
    const baseGeom = {
      len: LEN,
      slit: slitIso,
      open: 1,
      jag,
      flicker: calm ? 0 : 1,
      phase: phase2,
      solid: flat ? 1 : 0
    };
    const closeTear = { size: pinchQuad, p: { len: pinchLen, open: pinchOpen } };
    const openLen = (u) => LEN * (0.22 + 0.78 * ease.outCubic(u));
    const openWide = (u) => 0.1 + 0.9 * (calm ? ease.outCubic(u) : ease.outBack(u));
    fx.shape(riftTear, {
      name: "void",
      facing: "upright",
      pos: (u) => [0, 0, -recess * openWide(u)],
      loop: false,
      dur: OPEN2,
      size: [halfW, halfH],
      color: "primary",
      color2: "secondary",
      color3: "secondary",
      glow: 0.1,
      p: { ...baseGeom, len: openLen, open: openWide, flicker: 0 },
      close: closeTear
    });
    fx.shape(riftEdge, {
      name: "edge",
      facing: "upright",
      pos: [0, 0, 0],
      loop: false,
      dur: OPEN2,
      size: [halfW, halfH],
      color: "primary",
      color2: "accent",
      color3: "secondary",
      glow: 0.9,
      p: { ...baseGeom, len: openLen, open: openWide, flicker: 0, rim: baseRim * 1.25 },
      close: closeTear
    });
    if (soft && !calm) {
      fx.shape(glow, {
        name: "edge",
        facing: "upright",
        pos: [0, 0, 0],
        loop: false,
        dur: 0.18,
        size: [W * 1.2, H * 0.7],
        color: "primary",
        color2: "accent",
        glow: 1,
        alpha: ramp(0.75, 0, ease.out),
        p: { power: 1.7 }
      });
    }
    if (burstCount >= 1) {
      fx.sprites({
        name: "fragments",
        loop: false,
        sprite: "shard",
        count: burstCount * k,
        emit: 0.05,
        life: [0.24, 0.44],
        depthOffset: (p) => scatter2 * (p.r[3] - 0.5) * 1.8 * ease.out(p.u),
        from: { shape: "box", w: W * 0.35, h: H * 0.75 },
        speed: calm ? [1.2, 2.5] : [2.8, 5.8],
        drag: 4.5,
        gravity: 4.5,
        size: [0.065, 0.115],
        aspect: [1.3, 2.3],
        rot: [0, TAU],
        spin: calm ? 0 : [-8, 8],
        sizeOver: fall(0.35),
        alphaOver: fall(0.45),
        color: ["accent", "primary", "secondary"],
        glow: 0.85
      });
    }
    fx.shape(riftTear, {
      name: "void",
      facing: "upright",
      pos: [0, 0, -recess],
      at: OPEN2,
      size: [halfW, halfH],
      color: "primary",
      color2: "secondary",
      color3: "secondary",
      glow: 0.1,
      p: baseGeom,
      close: closeTear
    });
    fx.shape(riftEdge, {
      name: "edge",
      facing: "upright",
      pos: [0, 0, 0],
      at: OPEN2,
      size: [halfW, halfH],
      color: "primary",
      color2: "accent",
      color3: "secondary",
      glow: 0.9,
      p: { ...baseGeom, rim: baseRim },
      close: closeTear
    });
    if (motes > 0) {
      fx.sprites({
        name: "motes",
        at: OPEN2,
        sprite: "mote",
        rate: motes * n,
        life: [0.65, 1],
        depthOffset: (p) => -recess + (recess + W * 0.22) * p.r[3] * ease.out(p.u),
        from: { shape: "box", w: W * 0.58, h: H * 0.62 },
        speed: [0.12, 0.36],
        drag: 1.5,
        orbit: calm ? 0 : [0.4, 0.9],
        wobble: { amp: 0.06, freq: 1.4 },
        size: [0.045, 0.085],
        sizeOver: keys([0, 0.15], [0.25, 1], [0.78, 0.85], [1, 0]),
        alphaOver: fade(0.15, 0.25),
        color: ["accent", "accent", "primary"],
        glow: 0.95,
        close: { size: keys([0, 1], [0.35, 0]) }
      });
    }
    if (fragments > 0) {
      fx.sprites({
        name: "fragments",
        at: OPEN2,
        sprite: "shard",
        rate: fragments * n,
        life: [0.7, 1],
        depthOffset: (p) => scatter2 * (p.r[3] - 0.35) * Math.sin(Math.PI * p.u) - recess * ease.in(p.u),
        from: { shape: "box", w: W * 1.05, h: H * 0.76 },
        speed: calm ? [0.7, 1.4] : [1.9, 3.6],
        drag: 2.9,
        pull: { to: [0, 0], over: (u) => ease.in(u) },
        size: [0.065, 0.115],
        aspect: [1.2, 2.1],
        rot: [0, TAU],
        spin: calm ? 0 : [-5, 5],
        sizeOver: keys([0, 0.2], [0.18, 1], [0.78, 0.85], [1, 0]),
        alphaOver: fade(0.1, 0.22),
        color: ["secondary", "primary", "accent"],
        glow: 0.7,
        close: { size: keys([0, 1], [0.3, 0]) }
      });
    }
    if (crackle > 0.02) {
      fx.sprites({
        name: "sparks",
        at: OPEN2,
        sprite: "spark",
        rate: 9 * crackle * n,
        life: [0.25, 0.5],
        depthOffset: (p) => scatter2 * (p.r[3] - 0.4) * ease.out(p.u),
        from: { shape: "box", w: W * 0.95, h: H * 0.8 },
        speed: calm ? [0.8, 1.8] : [2, 4.6],
        drag: 4,
        gravity: 5.5,
        size: [0.042, 0.072],
        aspect: [2.2, 4],
        rot: "velocity",
        sizeOver: fall(0.35),
        alphaOver: fade(0.08, 0.35),
        color: ["accent", "accent", "primary"],
        glow: 1,
        close: { size: keys([0, 1], [0.28, 0]) }
      });
    }
    const arcCount = crackle > 0.05 ? Math.min(7, Math.max(3, Math.round(2.5 + crackle * 1.8))) : 0;
    const arcBaseW = (flat ? 0.062 * Math.sqrt(chunk) : 0.054) * Math.sqrt(Math.max(0.45, crackle));
    for (let i = 0; i < arcCount; i += 1) {
      const yNorm = lerp(-0.58, 0.58, arcCount === 1 ? 0.5 : i / (arcCount - 1)) + fx.rand.range(-0.05, 0.05);
      const yPos = yNorm * H * 0.5;
      const eyeHalf = Math.pow(Math.max(0.06, 1 - yNorm * yNorm), 1.32) * W * 0.54;
      const ph = (i / Math.max(arcCount, 1) + fx.rand.range(-0.04, 0.04) + 1) % 1;
      const yTilt = fx.rand.range(-0.14, 0.14) * H * 0.5;
      const kinkA = fx.rand.range(-1, 1) * 0.15 * H * 0.5 * Math.min(1.4, jag);
      const kinkB = fx.rand.range(-1, 1) * 0.15 * H * 0.5 * Math.min(1.4, jag);
      const arcEnv = (u) => {
        const t = (u + ph) % 1;
        if (calm) return 0.55 + 0.25 * pulse(1)(t);
        if (t > 0.32) return 0;
        return keys([0, 0], [0.05, 1], [0.2, 0.88], [0.32, 0])(t);
      };
      fx.ribbon({
        name: "arcs",
        at: OPEN2,
        segments: 10,
        head: 1,
        tail: 0,
        width: (u) => arcBaseW * arcEnv(u),
        taper: (s) => 0.45 + 0.55 * Math.sin(clamp01(s) * Math.PI),
        path: (s, u) => {
          const t = (u + ph) % 1;
          const jitter = calm ? 0 : Math.sin(t * TAU * 3 + i * 2.1) * 0.055;
          const x = lerp(-eyeHalf, eyeHalf, s);
          const midJag = Math.sin(s * Math.PI) * (kinkA * Math.sin(s * TAU) + kinkB * Math.cos(s * Math.PI * 1.5) + jitter);
          const y = yPos + lerp(-yTilt * 0.5, yTilt * 0.5, s) + midJag;
          const z = Math.sin(Math.PI * s) * (eyeHalf * (0.38 + 0.24 * Math.cos(ph * TAU)) + jitter);
          return [x, y, z];
        },
        color: ["primary", "accent", "accent", "primary"],
        alpha: 1,
        glow: 1,
        // Shrink solid to 0 width first, then drop alpha to 0 once already invisible (zero ghost, zero pop).
        close: { size: keys([0, 1], [0.24, 0]), alpha: keys([0, 1], [0.24, 1], [0.28, 0]) }
      });
    }
    const snapAt = RELEASE4 * 0.44;
    if (!calm) {
      const peakSnap = Math.max(W, H * 0.44) * k;
      fx.shape(burst, {
        name: "edge",
        facing: "upright",
        pos: [0, 0, 0],
        when: "stop",
        at: snapAt,
        dur: RELEASE4 * 0.26,
        size: flat ? keys([0, peakSnap * 0.35], [0.32, peakSnap], [0.85, peakSnap * 0.25], [1, 0]) : ramp(W * 0.35, peakSnap, ease.outExpo),
        rot: fx.rand.angle(),
        color: "primary",
        color2: "accent",
        alpha: flat ? keys([0, 1], [0.88, 1], [1, 0]) : fall(0.25),
        glow: 1,
        p: { spikes: 7, sharp: 2.5, inner: ramp(0.28, 0.06), jitter: 0.6 }
      });
    } else if (soft) {
      fx.shape(glow, {
        name: "edge",
        facing: "upright",
        pos: [0, 0, 0],
        when: "stop",
        at: snapAt,
        dur: RELEASE4 * 0.26,
        size: W * 0.7,
        color: "primary",
        color2: "accent",
        alpha: keys([0, 0], [0.35, 0.7], [1, 0]),
        glow: 0.9
      });
    }
    if (burstCount >= 1) {
      fx.sprites({
        name: "fragments",
        when: "stop",
        at: snapAt,
        sprite: "shard",
        count: Math.max(3, Math.round(burstCount * 0.65 * k)),
        emit: 0.02,
        life: [0.1, 0.16],
        from: { shape: "point" },
        depthOffset: (p) => scatter2 * (p.r[3] - 0.5) * ease.out(p.u),
        speed: calm ? [1, 2] : [2.4, 5.2],
        drag: 5.5,
        gravity: 4,
        size: [0.055, 0.095],
        aspect: [1.5, 2.6],
        rot: "velocity",
        sizeOver: keys([0, 1], [0.6, 0.75], [1, 0]),
        alphaOver: fade(0.05, 0),
        color: ["accent", "primary", "secondary"],
        glow: 0.9
      });
    }
    fx.light({
      name: "light",
      color: "primary",
      intensity: (u) => 0.75 + 0.22 * Math.cos(u * TAU * 2) * (calm ? 0.3 : 1),
      radius: Math.max(H, W) * 2.1 + 0.8,
      close: { alpha: keys([0, 1], [0.55, 1.3], [0.85, 0]) }
    });
    fx.sound("portal", { loop: true, pitch: 0.92, volume: 0.75 });
    fx.sound("zap", { volume: 0.55, pitch: 0.85 });
    fx.sound("zap", { when: "stop", at: snapAt, pitch: 0.72, volume: 0.75 });
    if (!calm) {
      fx.feel({ shake: 0.1, zoom: 0.015 });
      fx.feel({ when: "stop", at: snapAt, shake: 0.14 });
    }
  }
  var rift_default = defineEffect({
    id: "portal.rift",
    title: "Rift",
    category: "portal",
    kind: "rim",
    objects: [],
    use: "A ragged vertical tear in space rips open and crackles until stopped, then pinches shut from both ends: place it where the rift hovers.",
    find: {
      en: ["rift", "space tear", "dimensional rift", "void tear", "crack in space", "portal slit", "fissure portal", "warp tear"],
      zh: ["\u7A7A\u95F4\u88C2\u9699", "\u88C2\u9699", "\u6B21\u5143\u88C2\u7F1D", "\u865A\u7A7A\u88C2\u75D5", "\u65F6\u7A7A\u88C2\u53E3"]
    },
    events: ["portal.open", "spawn.portal"],
    timing: "loop",
    duration: PERIOD3,
    release: RELEASE4,
    attack: 0.15,
    extent: 1.8,
    // At height 3.8, width 1.8, crackle 2.5: halfH = 1.9 / 0.82 = 2.32, plus outward shards/sparks reach ~3.1 units.
    extentMax: 3.4,
    elemental: true,
    params: {
      height: { default: 2.2, min: 1, max: 3.8, about: "Total height of the vertical rift slit in units; 2.2 stands taller than a character." },
      width: { default: 0.85, min: 0.35, max: 1.8, about: "Width of the eye-shaped opening at its middle in units." },
      crackle: { default: 1, min: 0, max: 2.5, about: "How intensely the edges crackle, jump arcs across the gap and spit sparks; 0 is quiet." },
      jaggedness: { default: 1, min: 0.15, max: 2, about: "How ragged and toothed the torn edges are: 0.2 nearly smooth slit, 2 deeply jagged tear." },
      rim: { default: 1, min: 0.4, max: 2.2, about: "Thickness of the glowing energy edge framing the rift." },
      motes: { default: 10, min: 0, max: 28, about: "Slowly drifting motes glowing inside the dark rift per second; 0 for none." },
      fragments: { default: 8, min: 0, max: 24, about: "Torn edge fragments drifting outward and pulled back per second." },
      burst: { default: 14, min: 0, max: 36, about: "Shards thrown out when the rift rips open and when it pinches shut." }
    },
    variants: {
      abyss: {
        about: "A deep violet-black void tear: tall and heavily jagged, churning with drifting motes and pulled-back fragments.",
        colors: ["#9b4dff", "#351078", "#e6ccff"],
        params: { height: 2.8, jaggedness: 1.6, fragments: 18, motes: 18 }
      },
      crimson: {
        about: "A fierce crimson demon tear: blazing red-orange rim spitting heavy sparks and frequent arcs across the gap.",
        colors: ["#ff3b3b", "#8c0d1f", "#ffd68a"],
        pitch: 0.82,
        params: { crackle: 2.2, rim: 1.6, burst: 26 }
      },
      slit: {
        about: "A razor-thin stealth cut: narrow, smooth-edged and quiet with no drifting fragments.",
        volume: 0.6,
        params: { width: 0.42, jaggedness: 0.25, crackle: 0.2, rim: 0.65, fragments: 0 },
        parts: { fragments: { off: true } }
      },
      storm: {
        about: "An unstable lightning rift: fast electric cyan-white tear crackling wildly with dense jumping arcs.",
        colors: ["#7df3ff", "#2c5cff", "#ffffff"],
        speed: 1.3,
        params: { crackle: 2.4, jaggedness: 1.8, width: 1.25 }
      },
      colossal: {
        about: "A towering world-tear for a raid boss: huge tall and wide opening with thick rims, heavy fragments and big shake.",
        speed: 0.78,
        shake: 1.6,
        params: { height: 3.4, width: 1.5, rim: 1.5, fragments: 20, motes: 22, burst: 30 }
      },
      starfield: {
        about: "A quiet deep-blue crack full of drifting starlight: dense glinting motes slide through the void slit with no sparks or debris.",
        colors: ["#a9d6ff", "#081028", "#ffffff"],
        speed: 0.7,
        params: { width: 1.05, height: 2.4, motes: 28, crackle: 0, fragments: 0, burst: 0, rim: 0.75, jaggedness: 0.7 },
        parts: { fragments: { off: true } }
      },
      airGap: {
        about: "A clean torn opening in the air with no dark void inside, so the mountain or landscape behind the rift shows through the ragged gap.",
        colors: ["#9fdcff", "#6fb6e6", "#ffffff"],
        speed: 0.85,
        params: { height: 3, width: 1.5, jaggedness: 1.75, rim: 0.48, crackle: 0.8, motes: 6, fragments: 0, burst: 4 },
        parts: { void: { off: true }, fragments: { off: true } }
      },
      crescent: {
        about: "A wide, low dark crescent gap: a smooth broad curved tear that opens wide like a dark horizon with a thin pale silver rim.",
        colors: ["#cfe0ff", "#0a0e24", "#ffffff"],
        stretch: [1, 1.6],
        speed: 0.9,
        params: { height: 1, width: 1.8, jaggedness: 0.15, crackle: 0.8, rim: 1.05, motes: 8, fragments: 4, burst: 10 }
      }
    },
    build(fx) {
      make9(fx, false);
    },
    reduced(fx) {
      make9(fx, true);
    }
  });

  // shapes/void-orb.ts
  var voidSphere = defineShape({
    name: "void-sphere",
    about: "A dark turbulent sphere of nothingness shading deeply into its centre, drawn without glow.",
    params: { radius: 0.72, swirl: 1.2, throb: 0, tint: 0 },
    glsl: `vec4 shape(vec2 uv) {
  float on = step(0.012, p_radius);
  float r = length(uv);
  float d = r - p_radius;
  float rn = clamp(r / max(p_radius, 0.001), 0.0, 1.0);
  // Subtle dark abyssal eddies churning inside the sphere so it reads as a 3D void rather than a flat disc.
  float spin = T * (1.2 + 0.45 * p_swirl);
  vec2 q = rot2(spin + rn * p_swirl * 1.4) * (uv / max(p_radius, 0.05)) * 2.2;
  float n = fbm(q + vec2(mod(PLAY * 29.0, 40.0), mod(PLAY * 47.0, 40.0)));
  vec3 abyss = c0 * 0.09;
  vec3 edgeShade = mix(c0 * 0.48, c1 * 0.72, smoothstep(0.68, 1.0, rn));
  vec3 col = mix(abyss, edgeShade, smoothstep(0.45, 0.98, rn) * (0.72 + 0.45 * n));
  // Keep the pupil dark while carrying the player's second colour through
  // the swirling mantle, all the way out to the brighter accent rim.
  float mantle = smoothstep(0.08, 0.64, rn + 0.18 * n);
  vec3 dye = mix(c0, c1, smoothstep(0.74, 1.0, rn)) * (0.14 + mantle * (0.43 + 0.22 * n));
  col = mix(col, dye, p_tint);
  // Subtle shadow-crescent shading gives spherical volume.
  float sphereShade = 0.84 + 0.16 * clamp(dot(uv / max(p_radius, 0.01), vec2(-0.55, 0.65)), -1.0, 1.0);
  col *= sphereShade + p_throb * 0.12 * smoothstep(0.6, 1.0, rn);
  float a = fillw(d, max(p_radius, 0.12)) * on;
  return vec4(inked(col, d), a);
}`
  });
  var voidRim = defineShape({
    name: "void-rim",
    about: "A thin bright event-horizon rim with subtle crawling ripples around a void sphere.",
    params: { radius: 0.72, width: 0.055, hot: 0.45, ripple: 0.018, halo: 0.18, glow: 1 },
    glsl: `vec4 shape(vec2 uv) {
  float on = step(0.012, p_radius) * step(0.002, p_width);
  float r = length(uv);
  float ang = atan(uv.y, uv.x);
  float wave = sin(ang * 5.0 - T * 4.5 + PLAY * 6.283) * 0.55
             + sin(ang * 9.0 + T * 6.5 - PLAY * 11.7) * 0.30
             + cos(ang * 13.0 - T * 8.0 + PLAY * 19.3) * 0.15;
  float rad = p_radius + wave * p_ripple * p_radius;
  float hw = max(p_width * 0.5, PIXEL * 0.74);
  float dr = abs(r - rad);
  float dLine = dr - hw;

  float body = fillw(dLine, 0.12) * on;
  float core = fillw(dr - hw * (0.36 + 0.32 * clamp(p_hot, 0.0, 1.0)), 0.09) * on;

  float border = (1.0 - smoothstep(0.82, 1.0, max(abs(uv.x), abs(uv.y))));
  float glowA = EDGE * p_glow * 0.82 * halo(max(dLine, 0.0), p_halo) * border * on;

  float b = max(body, 1e-4);
  vec3 band = mix(c0, c1, clamp(core / b * (0.62 + 0.38 * p_hot), 0.0, 1.0));
  float inkD = dLine * max(1.0, 0.14 / max(hw, 1e-4));
  band = inked(band, inkD);

  vec3 outRgb = mix(c2, c0, clamp(glowA * 1.45, 0.0, 1.0));
  float a = body + glowA * (1.0 - body);
  vec3 rgb = (band * body + outRgb * glowA * (1.0 - body)) / max(a, 1e-4);
  return vec4(rgb, a);
}`
  });

  // effects/shadow/void-orb.ts
  var SWELL = 0.4;
  var HOLD_END = 1;
  var COLLAPSE = 1.12;
  var DURATION9 = 1.5;
  var ROOM2 = 1.24;
  var lum2 = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  function make10(fx, calm) {
    const S = fx.p.size;
    const pullR = Math.max(fx.p.pullRadius, S * 1.35);
    const kS = S / 0.9;
    const k = Math.sqrt(fx.intensity);
    const n = fx.intensity;
    const chunk = fx.look.chunk;
    const flat = fx.look.solid > 0;
    const soft = fx.look.edge > 0.2;
    const swirl = calm ? 0 : fx.p.swirl;
    const pulseAmp = calm ? fx.p.pulse * 0.2 : fx.p.pulse;
    const burstScale = fx.p.burst;
    const pullCurve = calm ? (u) => u ** 1.5 : (u) => u ** 1.85;
    const edgeInner = S * 0.84;
    const edgeSpan = Math.max(S * 0.28, 0.14);
    const swallowStreak = (p) => {
      const dist = Math.hypot(p.x, p.y);
      const swirlTilt = calm ? 0 : Math.atan2(swirl * 0.22 * (1 - p.u), 1);
      p.rot = Math.atan2(-p.y, -p.x) + swirlTilt;
      const cut = clamp01((dist - edgeInner) / edgeSpan);
      p.size *= cut;
      p.alpha *= cut;
    };
    const swallowMote = (p) => {
      const dist = Math.hypot(p.x, p.y);
      const cut = clamp01((dist - edgeInner) / edgeSpan);
      p.size *= cut;
      p.alpha *= cut;
    };
    if (fx.p.streaks > 0) {
      fx.sprites({
        name: "streaks",
        at: 0.06,
        dur: 0.74,
        sprite: "spark",
        rate: fx.p.streaks * 1.35 * n,
        life: [0.24, 0.34],
        from: { shape: "ring", r: pullR * 0.94 },
        speed: [-0.95, 0.95],
        drag: 5.5,
        pull: { to: [0, 0], over: pullCurve },
        orbit: calm ? 0 : [swirl * 0.75, swirl * 1.15],
        rot: "radial",
        size: [0.068 * Math.sqrt(kS), 0.105 * Math.sqrt(kS)],
        aspect: [2.8, 4.6],
        sizeOver: keys([0, 0.3], [0.18, 1], [0.88, 0.92], [1, 0]),
        alphaOver: fade(0.1, 0.12),
        color: ["secondary", "accent", "core", "core"],
        glow: 1,
        each: swallowStreak
      });
    }
    if (fx.p.motes > 0) {
      fx.sprites({
        name: "motes",
        at: 0.06,
        dur: 0.72,
        sprite: "mote",
        rate: fx.p.motes * 1.35 * n,
        life: [0.26, 0.36],
        from: { shape: "ring", r: pullR * 0.92 },
        speed: [-0.9, 0.9],
        drag: 5.5,
        pull: { to: [0, 0], over: pullCurve },
        orbit: calm ? 0 : [swirl * 0.65, swirl * 1.05],
        size: [0.072 * Math.sqrt(kS), 0.12 * Math.sqrt(kS)],
        sizeOver: keys([0, 0.25], [0.18, 1], [0.86, 0.88], [1, 0]),
        alphaOver: fade(0.1, 0.14),
        color: ["accent", "secondary", "core"],
        glow: 0.95,
        each: swallowMote
      });
    }
    const orbQuad = S * 1.46;
    const maxRad = 0.68;
    const orbRadius = (u) => {
      const t = u * COLLAPSE;
      if (t < SWELL) {
        return maxRad * (0.04 + 0.96 * ease.outCubic(t / SWELL));
      }
      if (t < HOLD_END) {
        const h = (t - SWELL) / (HOLD_END - SWELL);
        const beat = Math.sin(h * TAU * 2);
        return maxRad * (1 + 0.08 * pulseAmp * beat);
      }
      const c = (t - HOLD_END) / (COLLAPSE - HOLD_END);
      return maxRad * Math.max(0, 1 - ease.inCubic(c));
    };
    const orbThrob = (u) => {
      const t = u * COLLAPSE;
      if (t < SWELL || t >= HOLD_END) return t >= HOLD_END ? 1 : 0;
      const h = (t - SWELL) / (HOLD_END - SWELL);
      return 0.5 + 0.5 * Math.sin(h * TAU * 2) * Math.min(1, pulseAmp);
    };
    const rimW = (u) => {
      const t = u * COLLAPSE;
      const base = flat ? 0.068 * Math.sqrt(chunk) : 0.048;
      if (t < SWELL) return base * (0.55 + 0.45 * ease.out(t / SWELL));
      if (t < HOLD_END) {
        const h = (t - SWELL) / (HOLD_END - SWELL);
        return base * (1 + 0.26 * pulseAmp * (0.5 + 0.5 * Math.sin(h * TAU * 2)));
      }
      const c = (t - HOLD_END) / (COLLAPSE - HOLD_END);
      return c > 0.88 ? base * 1.3 * Math.max(0, (1 - c) / 0.12) : base * (1 + 0.45 * c);
    };
    fx.shape(voidSphere, {
      name: "orb",
      dur: COLLAPSE,
      size: orbQuad,
      color: "secondary",
      color2: "accent",
      glow: 0,
      alpha: flat ? 1 : keys([0, 0.4], [0.06, 1], [0.96, 1], [1, 0]),
      p: { radius: orbRadius, swirl, throb: orbThrob, tint: fx.recoloured("orb") ? 1 : 0 }
    });
    fx.shape(voidRim, {
      name: "orb",
      dur: COLLAPSE,
      size: orbQuad,
      color: "accent",
      color2: fx.recoloured("orb") ? "primary" : "core",
      color3: "secondary",
      glow: 0.92,
      alpha: flat ? 1 : keys([0, 0.5], [0.06, 1], [0.96, 1], [1, 0]),
      p: {
        radius: orbRadius,
        width: rimW,
        hot: keys([0, 0.3], [SWELL / COLLAPSE, 0.5], [HOLD_END / COLLAPSE, 0.68], [0.96, 1]),
        ripple: calm ? 5e-3 : 0.022,
        halo: 0.18,
        glow: 0.9
      }
    });
    const flashSize = 0.96 * S * Math.sqrt(burstScale);
    if (!calm) {
      fx.shape(burst, {
        name: "flash",
        at: COLLAPSE - 0.01,
        dur: 0.15,
        rot: fx.rand.angle(),
        size: keys([0, flashSize * 0.45], [0.22, flashSize * 1.38], [0.76, flashSize * 0.92], [1, 0]),
        color: "bad",
        color2: "core",
        glow: 1,
        alpha: flat ? 1 : keys([0, 1], [0.62, 0.95], [1, 0]),
        p: { spikes: 7, sharp: 2.2, inner: 0.24, jitter: 0.45 }
      });
    }
    if (soft) {
      fx.shape(glow, {
        name: "flash",
        at: COLLAPSE - 0.01,
        dur: 0.17,
        size: ramp(flashSize * 0.85, flashSize * 1.9, ease.outExpo),
        color: "bad",
        color2: "core",
        glow: 1,
        alpha: keys([0, 0.98], [0.32, 0.78], [1, 0]),
        p: { power: 1.55 }
      });
    }
    const ringQuad = 1.72 * S * Math.sqrt(burstScale) * ROOM2;
    const hotBad = lum2(fx.look.rgb.core) > lum2(fx.look.rgb.bad) ? "core" : "bad";
    if (flat) {
      fx.shape(solidRing, {
        name: "burstRing",
        at: COLLAPSE,
        dur: 0.26,
        size: ringQuad,
        color: "bad",
        color2: "core",
        glow: 0,
        p: { radius: ramp(0.1 / ROOM2, 0.88 / ROOM2, ease.outCubic), width: ramp(0.24 / ROOM2, 0) }
      });
    } else {
      fx.shape(ring, {
        name: "burstRing",
        at: COLLAPSE,
        dur: 0.25,
        size: ringQuad,
        color: hotBad,
        color2: "bad",
        glow: 1,
        alpha: keys([0, 1], [0.42, 0.88], [1, 0]),
        p: { radius: ramp(0.1 / ROOM2, 0.88 / ROOM2, ease.outCubic), width: ramp(0.22 / ROOM2, 0.03 / ROOM2, ease.out), bloom: 1 }
      });
    }
    fx.light({
      name: "burstRing",
      dur: 1.42,
      color: "bad",
      radius: 3.4 * S + 1,
      intensity: keys([0, 0.2], [SWELL / 1.42, 0.6], [HOLD_END / 1.42, 0.75], [COLLAPSE / 1.42, 2.5], [0.88, 0.75], [1, 0])
    });
    const shardSpeed = [
      4.6 * Math.sqrt(kS) * Math.sqrt(burstScale),
      7.4 * Math.sqrt(kS) * Math.sqrt(burstScale)
    ];
    fx.sprites({
      name: "shards",
      at: COLLAPSE,
      sprite: "shard",
      count: Math.round(fx.p.shards * k),
      emit: 0.015,
      life: [0.21, 0.29],
      from: { shape: "ring", r: 0.24 * S },
      speed: shardSpeed,
      drag: 2.7,
      gravity: 5.5 * kS,
      size: [0.125 * Math.sqrt(kS), 0.2 * Math.sqrt(kS)],
      aspect: [1.35, 2.3],
      rot: [0, TAU],
      spin: calm ? 0 : [-11, 11],
      sizeOver: keys([0, 0.82], [0.16, 1.1], [0.78, 0.88], [1, 0]),
      alphaOver: flat ? fade(0.04, 0.05) : keys([0, 1], [0.68, 0.92], [1, 0]),
      color: fx.recoloured("shards") ? ["primary", "accent", "secondary", "secondary"] : flat ? ["bad", "dark", "dark", "dark", "dark"] : ["bad", "secondary", "dark", "dark"],
      glow: flat ? 0.1 : 0.38
    });
    fx.sprites({
      name: "shards",
      at: COLLAPSE,
      sprite: "spark",
      count: Math.round(fx.p.shards * 0.55 * k),
      emit: 0.015,
      life: [0.18, 0.26],
      from: { shape: "ring", r: 0.26 * S },
      speed: [shardSpeed[0] * 1.04, shardSpeed[1] * 1.12],
      drag: 2.9,
      gravity: 5.5 * kS,
      size: [0.06 * Math.sqrt(kS), 0.095 * Math.sqrt(kS)],
      aspect: [2.2, 3.8],
      sizeOver: keys([0, 1], [0.76, 0.88], [1, 0]),
      alphaOver: flat ? fade(0.04, 0.05) : fall(0.5),
      color: [hotBad, "bad", "accent"],
      glow: 1
    });
    fx.sound("charge", { at: 0, pitch: 0.72, volume: 0.7 });
    fx.sound("whoosh", { at: HOLD_END - 0.02, pitch: 1.35, volume: 0.65 });
    fx.sound("heavy", { at: COLLAPSE, pitch: 0.95, volume: 0.85 });
    if (!calm) {
      fx.feel({ at: SWELL, shake: 0.06 });
      fx.feel({ at: COLLAPSE, shake: 0.32, zoom: 0.04, hitstop: 50 });
    } else {
      fx.feel({ at: COLLAPSE, hitstop: 50 });
    }
  }
  var void_orb_default = defineEffect({
    id: "shadow.void-orb",
    title: "Void sphere",
    category: "shadow",
    use: "A sphere of nothingness swells, swallows matter around it while pulsing, then collapses and shatters into dark shards. Play it at the spell target.",
    find: {
      en: ["void sphere", "void orb", "shadow orb", "dark orb", "dark sphere", "gravity orb", "shadow bomb", "void spell", "nothingness"],
      zh: ["\u865A\u7A7A\u7403", "\u6697\u5F71\u7403", "\u9ED1\u7403", "\u865A\u7A7A\u6CD5\u7403", "\u541E\u566C\u7403", "\u6697\u9ED1\u7206\u88C2"]
    },
    events: ["spell.cast", "explode.small"],
    timing: "once",
    duration: DURATION9,
    extent: 2.6,
    extentMax: 5,
    elemental: true,
    params: {
      size: {
        default: 0.9,
        min: 0.45,
        max: 1.65,
        about: "Hanging radius of the dark void sphere in units."
      },
      pullRadius: {
        default: 2.3,
        min: 1.2,
        max: 4,
        about: "Outer radius in units from which streaks and motes are pulled in toward the sphere."
      },
      streaks: {
        default: 22,
        min: 0,
        max: 52,
        about: "Streaks pulled into the void sphere per second while it swells and hangs; 0 for none."
      },
      motes: {
        default: 18,
        min: 0,
        max: 44,
        about: "Small motes drifting inward and vanishing at the sphere edge per second; 0 for none."
      },
      pulse: {
        default: 1,
        min: 0,
        max: 2.2,
        about: "Strength of the ominous pulsing while the sphere hangs; 0 holds it still."
      },
      swirl: {
        default: 1.2,
        min: -4,
        max: 4,
        about: "How strongly pulled streaks and motes spiral around the sphere as they fall in; 0 pulls straight in."
      },
      shards: {
        default: 22,
        min: 6,
        max: 48,
        about: "Number of dark shards thrown outward in a ring when the sphere collapses and bursts."
      },
      burst: {
        default: 1,
        min: 0.45,
        max: 2,
        about: "Size of the crimson flash, shock ring and shard throw when the sphere bursts."
      }
    },
    variants: {
      abyss: {
        about: "A colossal deep-violet abyss: huge hanging sphere, tight spiral pull and a storm of shards.",
        colors: ["#8e3dff", "#260852", "#f0c8ff"],
        params: { size: 1.45, pullRadius: 3.4, swirl: 3.2, shards: 42, burst: 1.5 },
        pitch: 0.72,
        shake: 1.6
      },
      bloodMoon: {
        about: "A crimson curse orb: heavy pulsing, straight pull, blazing red burst and no motes.",
        colors: ["#ff2e4c", "#6e081c", "#ff5268"],
        params: { pulse: 2, swirl: 0, burst: 1.6, shards: 32, motes: 0 },
        parts: { motes: { off: true } },
        shake: 1.4
      },
      wisp: {
        about: "A small hex orb: compact dark bead with gentle pull and a light scatter of shards.",
        params: { size: 0.5, pullRadius: 1.35, streaks: 10, motes: 8, shards: 10, burst: 0.65 },
        volume: 0.65,
        pitch: 1.35,
        shake: 0.5
      },
      blight: {
        about: "A sickly acid-green void: swirling spore rings sucked in before bursting into toxic shards.",
        colors: ["#7dff3a", "#1b5e18", "#e6ffad"],
        shapes: { mote: "ring" },
        particleSize: 1.5,
        params: { swirl: -2.4, motes: 36, streaks: 12, shards: 28 }
      },
      silent: {
        about: "A calm, menacing void without a flash: steady unpulsing sphere with straight pull that quietly eats and shatters.",
        params: { pulse: 0, swirl: 0, streaks: 12, motes: 10, burst: 0.72 },
        parts: { flash: { off: true } },
        volume: 0.45,
        shake: 0
      }
    },
    build(fx) {
      make10(fx, false);
    },
    reduced(fx) {
      make10(fx, true);
    }
  });

  // shapes/ward.ts
  var wardRing = defineShape({
    name: "ward-ring",
    about: "A protective floor circle whose geometric ward glyphs ignite one by one around the rim and extinguish in reverse order.",
    params: {
      radius: 0.78,
      width: 0.055,
      glyphs: 8,
      inner: 0.58,
      glyphSize: 0.1,
      turn: 1,
      reveal: 1,
      bloom: 1,
      hit: 0,
      hitAng: 0,
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  float r = length(uv);
  float tau = 6.2831853;
  float count = max(floor(p_glyphs + 0.5), 1.0);
  float cell = tau / count;
  float spin = U * cell * p_turn;
  float rawAng = atan(uv.y, uv.x);
  float relAng = mod(rawAng - spin + tau * 2.0, tau);
  float aNorm = relAng / tau;

  // Slot index 0..(count-1) and local progress as reveal sweeps 0..1 (forward) or 1..0 (reverse).
  float slot = floor(aNorm * count);
  float slotStart = slot / count;
  float gProg = clamp((p_reveal - slotStart) * count, 0.0, 1.0);
  float gOn = smoothstep(0.02, 0.55, gProg);
  float gFlare = gProg * (1.0 - gProg) * 4.0 * step(p_reveal, 0.995);

  // Soft vs flat mode.
  float softMode = 1.0 - step(0.5, p_solid);
  // Smooth leading/trailing arc cut in soft themes (no razor pizza-slice through the halo); crisp cut in flat themes.
  float softArc = smoothstep(aNorm - 0.03, aNorm + 0.012, p_reveal) * smoothstep(0.0, 0.025, aNorm + step(0.99, p_reveal));
  float flatArc = step(aNorm, p_reveal) * step(0.01, p_reveal);
  float arcVis = mix(flatArc, softArc, softMode) * step(0.008, p_reveal);
  // Hot moving ember tip where the ring draws on or burns out.
  float tipDist = abs(aNorm - p_reveal);
  float tipGlow = softMode * exp(-tipDist * 55.0) * step(p_reveal, 0.992) * step(0.01, p_reveal);

  // Double protective floor ring: outer main band (c0) and inner arcane seam (c1), revealed along the circle.
  float wOut = p_width * 0.52;
  float wIn = mix(max(p_width * 0.44, 0.85 * PIXEL), p_width * 0.36, softMode);
  float innerR = p_radius * 0.72;
  float dOut = abs(r - p_radius) - wOut;
  float dIn = abs(r - innerR) - wIn;

  // Decorative guard ticks halfway between each glyph on the outer bezel (c2).
  float tickA = mod(relAng + cell * 0.5, cell) - cell * 0.5;
  vec2 tickP = vec2(r - (p_radius + p_width * 0.65), tickA * max(r, 0.05));
  float dTick = max(abs(tickP.x) - p_width * 0.46, abs(tickP.y) - p_width * 0.3);

  // Geometric protective ward glyph centred between inner and outer rings, oriented radially outward.
  float ca = (slot + 0.5) * cell + spin;
  vec2 dirR = vec2(cos(ca), sin(ca));
  vec2 dirT = vec2(-dirR.y, dirR.x);
  vec2 delta = uv - p_inner * dirR;
  float gs = max(p_glyphSize * (0.28 + 0.72 * gOn), 0.001);
  vec2 q = vec2(dot(delta, dirT), dot(delta, dirR)) / gs;

  // Bold diamond ward frame + variant inner rune stroke (spear / chevron / cross bar) per glyph slot.
  float diam = abs(q.x) + abs(q.y);
  float dFrame = abs(diam - 0.78) - 0.19;
  float kind = mod(slot, 3.0);
  float dSpear = max(abs(q.x) - 0.16, abs(q.y) - 0.66);
  float dChev = abs(q.y + abs(q.x) * 0.85 - 0.32) - 0.16;
  float dChevClip = max(dChev, max(abs(q.x) - 0.58, abs(q.y) - 0.58));
  float dCross = min(max(abs(q.x) - 0.15, abs(q.y) - 0.54), max(abs(q.y) - 0.15, abs(q.x) - 0.46));
  float dInner = mix(mix(dSpear, dChevClip, step(0.5, kind)), dCross, step(1.5, kind));
  float dGlyph = min(dFrame, dInner) * gs;
  float dCore = (diam - 0.36) * gs;

  // Hit side ripple when game sets handle.set('hit', 0..1).
  float hitAlign = smoothstep(-0.15, 1.0, cos(rawAng - p_hitAng));
  float hitPulse = p_hit * hitAlign * (0.65 + 0.35 * sin(r * 28.0 - T * 16.0));

  // Soft vs flat coverage: soft themes get luminous rim halo; flat themes stay crisp and opaque with zero ghosts.
  float outFill = mix(stroke(r - p_radius, max(wOut, 0.8 * PIXEL)) * step(0.75 * px, wOut), fill(dOut), softMode) * arcVis;
  float inFill = mix(stroke(r - innerR, max(wIn, 0.8 * PIXEL)) * step(0.75 * px, wIn), fill(dIn), softMode) * arcVis;
  float tickFill = mix(fillw(dTick, 0.12) * step(0.75 * px, p_width * 0.3), fillw(dTick, 0.12), softMode) * arcVis;
  float glyphFill = fillw(dGlyph, max(gs * 1.4, 0.04)) * step(0.08, gOn) * arcVis;
  float coreFill = fillw(dCore, max(gs, 0.04)) * step(0.25, gOn) * arcVis;

  // Radial taper guarantees zero bleed at the quad border (quad-clipped = 0%).
  float edgeGuard = 1.0 - smoothstep(0.88, 0.98, r);
  float ringHalo = softMode * EDGE * p_bloom * (0.44 + 0.45 * tipGlow + 0.35 * hitPulse) * halo(max(dOut, 0.0), p_width * 2.0 + 0.05) * arcVis * edgeGuard;
  float inHalo = softMode * EDGE * p_bloom * 0.36 * halo(max(dIn, 0.0), p_width * 1.6 + 0.04) * arcVis * edgeGuard;
  float glyphHalo = softMode * EDGE * (0.42 + 0.6 * gFlare) * halo(max(dGlyph, 0.0), gs * 0.85) * gOn * arcVis * edgeGuard;
  float rimBand = softMode * 0.13 * smoothstep(innerR * 0.72, p_radius, r) * fill(r - p_radius) * arcVis * edgeGuard;

  float solidCov = max(max(outFill, inFill), max(tickFill, glyphFill));
  float softCov = max(max(ringHalo, inHalo), max(glyphHalo, rimBand));
  float cov = max(solidCov, softCov);

  // Colour roles: c0 (primary) outer ring & glyph frame, c1 (accent) inner ring, glyph core, flare & hit, c2 (secondary) ticks & halo.
  float inkOut = dOut * max(1.0, 0.11 / max(wOut, 0.001));
  float inkIn = dIn * max(1.0, 0.11 / max(wIn, 0.001));
  vec3 outerCol = inked(mix(c0, c1, clamp(tipGlow * 0.85 + hitPulse * 0.75, 0.0, 1.0)), inkOut);
  vec3 innerCol = inked(c1, inkIn);
  vec3 tickCol = inked(c2, dTick);
  // Alternate primary (c0) and secondary (c2) glyph frames around the ring so 2- and 3-colour palettes read richly in every theme.
  vec3 frameCol = mix(c0, c2, step(0.5, mod(slot, 2.0)));
  vec3 glyphCol = mix(frameCol, c1, clamp(coreFill * 0.85 + gFlare * 0.9 + hitPulse * 0.6, 0.0, 1.0));

  vec3 solidRgb = tickCol;
  solidRgb = mix(solidRgb, outerCol, clamp(outFill, 0.0, 1.0));
  solidRgb = mix(solidRgb, innerCol, clamp(inFill, 0.0, 1.0));
  solidRgb = mix(solidRgb, glyphCol, clamp(glyphFill, 0.0, 1.0));

  vec3 haloRgb = mix(c2, c1, clamp(inHalo + glyphHalo * 0.75 + tipGlow * 0.8 + hitPulse * 0.7, 0.0, 1.0));
  vec3 col = mix(haloRgb, solidRgb, clamp(solidCov / max(cov, 0.0001), 0.0, 1.0));
  return vec4(col, clamp(cov, 0.0, 1.0));
}`
  });
  var wardCurtain = defineShape({
    name: "ward-curtain",
    about: "A low standing curtain of light rising around a ward circle, rippling on the struck side and collapsing cleanly on stop.",
    params: {
      rad: 0.82,
      height: 1,
      glyphs: 8,
      turn: 1,
      glowAmt: 1,
      hit: 0,
      hitAng: 0,
      solid: 0
    },
    glsl: `vec4 shape(vec2 uv) {
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  float tau = 6.2831853;
  float rad = max(p_rad, 0.05);
  float hx = uv.x / rad;
  float ax = abs(hx);
  float insideX = 1.0 - smoothstep(0.92, 1.02, ax);

  // Curved floor seam hugs the front arc of the floor ring without slicing harshly across a top-down view.
  float curve = sqrt(max(0.0, 1.0 - min(1.0, hx * hx)));
  float baseY = -0.64 - 0.18 * curve;
  float spanH = max(p_height * 1.42, 0.001);
  float h = (uv.y - baseY) / spanH;
  float inY = step(0.0, h) * step(h, 1.0) * step(0.02, p_height);

  // Cylindrical azimuth across the front of the circle (-pi/2 .. pi/2).
  float theta = asin(clamp(hx, -0.998, 0.998));
  float count = max(floor(p_glyphs + 0.5), 1.0);
  float cell = tau / count;
  float spin = U * cell * p_turn;
  float pAng = theta - spin;
  float pillarCell = abs(mod(pAng + cell * 0.5, cell) - cell * 0.5) / cell;

  // Hit side amplification and vertical shock ripple.
  float hitSide = smoothstep(-0.25, 1.0, cos(theta - p_hitAng));
  float hitWave = p_hit * hitSide * (0.6 + 0.4 * sin(h * 20.0 - T * 16.0));

  // Quad edge safety guard: strictly zero near all four borders so quad-clipped = 0%.
  float borderGuard = (1.0 - smoothstep(0.88, 0.97, abs(uv.x))) * (1.0 - smoothstep(0.86, 0.97, abs(uv.y)));

  // Soft-theme translucent cylindrical energy curtain (strong Fresnel walls + rising rune ribs, silky soft base so
  // there is never a hard horizontal shelf cutting across a top-down ring).
  float fresnel = 0.22 + 0.78 * pow(clamp(ax, 0.0, 1.0), 1.55);
  float vertFade = pow(max(0.0, 1.0 - h), 1.45) * smoothstep(0.0, 0.24, h);
  float rimSeat = exp(-h * 5.2) * smoothstep(0.0, 0.2, h) * (0.14 + 0.86 * pow(clamp(ax, 0.0, 1.0), 1.7));
  float riseBands = 0.74 + 0.26 * sin(h * 14.0 - U * tau * 2.0);
  float pillarSoft = 0.56 + 0.66 * exp(-pillarCell * pillarCell * 30.0);
  float softCov = clamp((fresnel * vertFade * riseBands * pillarSoft * (0.52 + 0.24 * p_glowAmt) + rimSeat * 0.44 + hitWave * vertFade * 0.72) * insideX * inY * borderGuard, 0.0, 0.9);
  vec3 softCol = mix(c2, c0, clamp(fresnel * 0.78 + rimSeat * 0.4, 0.0, 1.0));
  softCol = mix(softCol, c1, clamp(rimSeat * 0.55 + (pillarSoft - 0.58) * 0.85 + hitWave * 0.95, 0.0, 1.0));

  // Flat-theme luminous tapered light pillars & outer wall spires: coloured cleanly without dark ink wash,
  // shrinking to zero width at h = 1 so there are zero alpha ghosts or pixel checkerboards.
  float taper = pow(max(0.0, 1.0 - h), 0.92);
  float pillarW = (0.048 + 0.036 * min(p_glowAmt, 1.8)) * taper * (1.0 + 0.35 * hitWave);
  float dPillar = pillarCell - pillarW;
  float pillarSolid = step(dPillar, 0.0) * step(0.012, pillarW) * step(ax, 0.92);
  // Crisp outer left/right wall spires rising from the ring's side edges.
  float wallW = (0.048 + 0.028 * min(p_glowAmt, 1.8)) * taper;
  float dWall = abs(ax - (0.95 - wallW * 0.5)) - wallW * 0.5;
  float wallSolid = step(dWall, 0.0) * step(0.75 * px, wallW * rad);
  // Rising highlight notch travelling up each pillar (synced to 2 waves per period for seamless looping).
  float crest = smoothstep(0.35, 0.9, sin(h * 10.0 - U * tau * 2.0));
  float flatCov = max(pillarSolid, wallSolid) * inY * step(0.01, borderGuard);

  // Bright layered barrier colours: c2 (secondary) strong base, c0 (primary) mid body, c1 (accent) rising crests & tips.
  vec3 pillarCol = mix(c2, c0, smoothstep(0.35, 0.65, h));
  pillarCol = mix(pillarCol, c1, clamp(crest * 0.72 + step(0.68, h) * 0.45 + hitWave * 0.85, 0.0, 1.0));
  vec3 wallCol = mix(c2, c0, smoothstep(0.28, 0.58, h));
  wallCol = mix(wallCol, c1, clamp(step(0.62, h) * 0.55 + crest * 0.35 + hitWave * 0.8, 0.0, 1.0));
  vec3 flatCol = mix(pillarCol, wallCol, wallSolid);

  float isFlat = step(0.5, p_solid);
  return vec4(mix(softCol, flatCol, isFlat), mix(softCov, flatCov, isFlat));
}`
  });

  // effects/shield/ward.ts
  var PERIOD4 = 2;
  var RELEASE5 = 0.65;
  var OPEN3 = 0.45;
  var RING_R = 0.78;
  var PULSE_ROOM = 1.28;
  function buildWard(fx, calm) {
    const R = fx.p.radius;
    const n = fx.intensity;
    const glyphs = Math.round(fx.p.glyphs);
    const curtainH = fx.p.curtainHeight;
    const rim = fx.p.rim;
    const spin = calm ? 0 : Math.round(fx.p.spin);
    const curtainGlow = fx.p.curtainGlow;
    const moteRate = fx.p.motes * n;
    const orbitRate = fx.p.orbitGlyphs * n;
    const flat = fx.look.solid > 0;
    const pixel = fx.look.theme.pixel > 0;
    const soft = fx.look.edge > 0.2;
    const chunk = fx.look.chunk;
    const quadRing = R / RING_R;
    const hitVal = () => clamp01(fx.input("hit", 0));
    const hitAng = () => fx.target ? Math.atan2(fx.target[1], fx.target[0]) : 0;
    const glyphSize = Math.min(0.155, Math.max(0.075, 1.05 / glyphs * Math.sqrt(chunk)));
    const ringBase = {
      radius: RING_R,
      width: Math.min(0.115, 0.048 * rim * Math.sqrt(chunk)),
      glyphs,
      inner: RING_R * 0.86,
      glyphSize,
      bloom: soft ? 0.9 : 0,
      hit: hitVal,
      hitAng,
      solid: flat ? 1 : 0
    };
    fx.shape(wardRing, {
      name: "ring",
      space: "ground",
      loop: false,
      dur: OPEN3,
      size: quadRing,
      color: "primary",
      color2: "accent",
      color3: "secondary",
      glow: flat ? 0 : 0.58,
      alpha: 1,
      p: {
        ...ringBase,
        turn: 0,
        reveal: ramp(0.06, 1, ease.out)
      }
    });
    fx.shape(wardRing, {
      name: "ring",
      space: "ground",
      at: OPEN3,
      size: quadRing,
      color: "primary",
      color2: "accent",
      color3: "secondary",
      glow: flat ? 0 : 0.58,
      alpha: 1,
      p: {
        ...ringBase,
        turn: spin,
        reveal: 1
      },
      close: {
        p: {
          reveal: keys([0, 1], [0.08, 1], [0.76, 0])
        },
        size: keys([0, 1], [0.78, 1], [0.86, 0])
      }
    });
    if (soft) {
      fx.shape(glow, {
        name: "pulse",
        space: "ground",
        loop: false,
        at: OPEN3 - 0.06,
        dur: 0.28,
        size: R * 1.15,
        color: "accent",
        color2: "core",
        glow: 1,
        alpha: keys([0, 0], [0.22, 0.78], [1, 0]),
        p: { radius: 0.92, power: 1.5 }
      });
      fx.shape(ring, {
        name: "pulse",
        space: "ground",
        loop: false,
        at: OPEN3 - 0.05,
        dur: 0.34,
        size: quadRing * PULSE_ROOM,
        color: "accent",
        color2: "core",
        glow: 0.95,
        alpha: fall(0.18, ease.out),
        p: {
          radius: ramp(RING_R * 0.72 / PULSE_ROOM, RING_R * 1.06 / PULSE_ROOM, ease.outCubic),
          width: ramp(0.14 / PULSE_ROOM, 0.025 / PULSE_ROOM, ease.out),
          bloom: 0.85
        }
      });
      fx.shape(ring, {
        name: "pulse",
        space: "ground",
        at: OPEN3,
        size: quadRing * PULSE_ROOM,
        color: "secondary",
        color2: "accent",
        glow: 0.75,
        alpha: keys([0, 0], [0.12, 0.42], [0.55, 0], [1, 0]),
        p: {
          radius: (u) => RING_R * (0.76 + 0.26 * ease.outCubic(Math.min(1, u / 0.55))) / PULSE_ROOM,
          width: (u) => 0.065 * (1 - 0.7 * Math.min(1, u / 0.55)) / PULSE_ROOM,
          bloom: 0.6
        },
        close: { alpha: keys([0, 1], [0.35, 0]) }
      });
    } else {
      fx.shape(solidRing, {
        name: "pulse",
        space: "ground",
        loop: false,
        at: OPEN3 - 0.05,
        dur: 0.3,
        size: quadRing * PULSE_ROOM,
        color: "accent",
        color2: "core",
        glow: 0,
        p: {
          radius: ramp(RING_R * 0.78 / PULSE_ROOM, RING_R * 1.06 / PULSE_ROOM, ease.outCubic),
          width: ramp(0.11 / PULSE_ROOM, 0)
        }
      });
      fx.shape(solidRing, {
        name: "pulse",
        space: "ground",
        at: OPEN3,
        size: quadRing * PULSE_ROOM,
        color: "secondary",
        color2: "accent",
        glow: 0,
        p: {
          radius: (u) => RING_R * (0.78 + 0.22 * ease.outCubic(Math.min(1, u / 0.42))) / PULSE_ROOM,
          width: (u) => u < 0.42 ? 0.065 * (1 - u / 0.42) / PULSE_ROOM : 0
        },
        close: { p: { width: keys([0, 1], [0.25, 0]) }, size: keys([0, 1], [0.25, 1], [0.3, 0]) }
      });
    }
    fx.light({
      name: "pulse",
      pos: [0, 0.35],
      color: "primary",
      intensity: (u) => 0.75 + 0.22 * pulse(1)(u) + 0.6 * hitVal(),
      radius: R * 2.8,
      close: { alpha: keys([0, 1], [0.8, 0]) }
    });
    const curtainW = R * 1.18;
    const curtainHalfH = curtainH * 0.68 + 0.34;
    const curtainPos = [0, curtainH * 0.36];
    const curtainRad = R / curtainW;
    const curtainBase = {
      rad: curtainRad,
      glyphs,
      turn: spin,
      glowAmt: curtainGlow,
      hit: hitVal,
      hitAng,
      solid: flat ? 1 : 0
    };
    fx.shape(wardCurtain, {
      name: "curtain",
      loop: false,
      at: OPEN3 - 0.08,
      dur: 0.28,
      pos: curtainPos,
      size: [curtainW, curtainHalfH],
      color: "primary",
      color2: "accent",
      color3: "secondary",
      glow: flat ? 0 : 0.72,
      alpha: 1,
      p: {
        ...curtainBase,
        turn: 0,
        height: ramp(0.04, 1, ease.outCubic)
      }
    });
    fx.shape(wardCurtain, {
      name: "curtain",
      at: OPEN3 + 0.2,
      pos: curtainPos,
      size: [curtainW, curtainHalfH],
      color: "primary",
      color2: "accent",
      color3: "secondary",
      glow: flat ? 0 : 0.72,
      alpha: 1,
      p: {
        ...curtainBase,
        height: (u) => 0.94 + 0.06 * pulse(1)(u)
      },
      close: {
        p: { height: keys([0, 1], [0.46, 0]) },
        size: keys([0, 1], [0.48, 1], [0.54, 0])
      }
    });
    const spriteFit = 1 / Math.sqrt(chunk);
    fx.sprites({
      name: "glyphs",
      loop: false,
      at: 0.04,
      sprite: "flare",
      count: Math.max(4, Math.round(glyphs * Math.sqrt(n))),
      emit: OPEN3 * 0.85,
      life: [0.22, 0.34],
      from: { shape: "ring", r: R * 0.9 },
      dir: Math.PI / 2,
      spread: 0.5,
      speed: [0.25, 0.75],
      gravity: -0.9 * curtainH,
      drag: 2.2,
      size: [0.075 * spriteFit, 0.125 * spriteFit],
      sizeOver: flat ? keys([0, 0.35], [0.22, 1], [0.75, 0.8], [1, 0]) : keys([0, 0.25], [0.22, 1], [1, 0.2]),
      alpha: 1,
      alphaOver: flat ? void 0 : fade(0.08, 0.35),
      spin: calm ? 0 : [-2.5, 2.5],
      color: ["core", "accent", "primary"],
      glow: flat ? 0 : 0.9
    });
    if (orbitRate > 0) {
      fx.sprites({
        name: "glyphs",
        at: OPEN3 * 0.7,
        sprite: "shard",
        rate: orbitRate,
        life: [0.65, 1],
        from: { shape: "box", w: R * 1.88, h: curtainH * 0.42, at: [0, curtainH * 0.28] },
        dir: Math.PI / 2,
        spread: 0.35,
        speed: [0.12 * curtainH, 0.35 * curtainH],
        gravity: -0.45 * curtainH,
        drag: 1.1,
        wobble: { amp: 0.12, freq: 1.2 },
        size: [0.068 * spriteFit, 0.108 * spriteFit],
        aspect: pixel ? 1 : [1.15, 1.55],
        sizeOver: flat ? keys([0, 0.3], [0.18, 1], [0.76, 0.85], [1, 0]) : keys([0, 0.25], [0.2, 1], [0.8, 0.85], [1, 0.2]),
        alpha: flat ? 1 : 0.92,
        alphaOver: flat ? void 0 : fade(0.15, 0.3),
        rot: [0, TAU],
        spin: calm ? 0 : [-2.2, 2.2],
        color: ["accent", "primary", "secondary"],
        glow: flat ? 0 : 0.82,
        close: flat ? { size: keys([0, 1], [0.32, 0]) } : { alpha: keys([0, 1], [0.45, 0]) }
      });
    }
    if (moteRate > 0) {
      fx.sprites({
        name: "motes",
        at: OPEN3 * 0.55,
        sprite: "mote",
        rate: moteRate,
        life: [0.6, 1],
        from: { shape: "box", w: R * 1.88, h: 0.22, at: [0, 0.04] },
        dir: Math.PI / 2,
        spread: 0.24,
        speed: [0.35 * curtainH, 0.75 * curtainH],
        gravity: -1.25 * curtainH,
        drag: 1,
        wobble: { amp: 0.07, freq: 1.4 },
        size: [0.052 * spriteFit, 0.092 * spriteFit],
        sizeOver: flat ? keys([0, 0.3], [0.16, 1], [0.74, 0.85], [1, 0]) : keys([0, 0.25], [0.16, 1], [0.78, 0.8], [1, 0.2]),
        alpha: flat ? 1 : 0.9,
        alphaOver: flat ? void 0 : fade(0.12, 0.32),
        color: ["core", "accent", "secondary"],
        glow: flat ? 0 : 0.88,
        close: flat ? { size: keys([0, 1], [0.3, 0]) } : { alpha: keys([0, 1], [0.4, 0]) }
      });
    }
    if (!calm) {
      fx.feel({ at: OPEN3 - 0.04, shake: 0.05, zoom: 0.012 });
      fx.feel({ when: "stop", at: 0.12, shake: 0.03 });
    }
    fx.sound("charge", { at: 0, pitch: 1.08, volume: 0.45 });
    fx.sound("shield", { at: OPEN3 - 0.04, pitch: 1.02, volume: 0.72 });
    fx.sound("portal", { at: OPEN3, loop: true, pitch: 1.25, volume: 0.35 });
    fx.sound("sparkle", { when: "stop", at: 0.15, pitch: 0.78, volume: 0.52 });
  }
  var ward_default = defineEffect({
    id: "shield.ward",
    title: "Ward circle",
    category: "shield",
    kind: "glyph",
    objects: [],
    use: "A protective rune ring on the floor guards an area with a low standing curtain of light; play it centred on the guarded spot, send hit input when struck, and stop it when the ward expires.",
    find: {
      en: ["ward", "ward circle", "protective circle", "rune ward", "sanctuary", "barrier ring", "magic ward", "ground shield", "glyph ring"],
      zh: ["\u7ED3\u754C", "\u9632\u62A4\u7ED3\u754C", "\u7B26\u6587\u7ED3\u754C", "\u62A4\u76FE\u9635", "\u5B88\u62A4\u6CD5\u9635", "\u7ED3\u754C\u73AF"]
    },
    events: ["shield.on"],
    timing: "sustained",
    duration: PERIOD4,
    release: RELEASE5,
    attack: 0.06,
    extent: 2.35,
    center: [0, 0.2],
    extentMax: 4.5,
    elemental: true,
    source: "shields/glyph-circle-ignites",
    params: {
      radius: { default: 1.35, min: 0.6, max: 2.6, about: "Radius of the protective ward circle on the floor, in units." },
      glyphs: { default: 8, min: 4, max: 16, about: "Number of protective glyphs spaced round the floor ring; rounded to a whole number." },
      curtainHeight: { default: 1, min: 0.35, max: 2, about: "Height of the low curtain of light rising from the ring edge, in units." },
      rim: { default: 1, min: 0.45, max: 2, about: "Thickness of the floor ward ring and its inner band." },
      spin: {
        default: 1,
        min: -3,
        max: 3,
        about: "Glyph slots the ward turns by every 2 s period; negative turns the other way, 0 holds still. Rounded to a whole number."
      },
      curtainGlow: { default: 1, min: 0.3, max: 2, about: "Brightness and pillar strength of the standing light curtain." },
      motes: { default: 14, min: 0, max: 36, about: "Protective sparks and motes rising up the curtain per second; 0 for none." },
      orbitGlyphs: { default: 8, min: 0, max: 24, about: "Drifting ward sigil sparks circling the curtain edge per second; 0 for none." }
    },
    variants: {
      sanctuary: {
        about: "A warm golden sanctuary ward: wide bright circle with twelve runes and a tall glowing curtain.",
        colors: ["#ffd24c", "#c77a14", "#fff2a6"],
        params: { radius: 2, glyphs: 12, curtainHeight: 1.5, curtainGlow: 1.5 }
      },
      arcane: {
        about: "A mystical violet-magenta arcane ward spinning rapidly with dense drifting sigils and rising sparks.",
        colors: ["#a45cff", "#4b22c4", "#ff5ce1"],
        params: { glyphs: 10, spin: 2, orbitGlyphs: 18, motes: 24 }
      },
      frost: {
        about: "A still crystalline ice ward: crisp cyan-blue ring with a low sharp barrier and slow drifting frost.",
        colors: ["#4cd4ff", "#1b5cd4", "#c8f4ff"],
        params: { glyphs: 6, spin: 0, curtainHeight: 0.65, rim: 1.4 },
        speed: 0.8
      },
      runeOnly: {
        about: "A floor-only protective glyph ring with no standing curtain or rising motes, for subtle ground wards.",
        params: { glyphs: 8, rim: 1.35, motes: 0 },
        parts: { curtain: { off: true } }
      },
      fortress: {
        about: "A massive heavy defensive perimeter: thick double ring, sixteen runes and a tall fortress curtain.",
        params: { radius: 2.4, glyphs: 16, curtainHeight: 1.8, rim: 1.8, curtainGlow: 1.7 },
        shake: 1.5
      }
    },
    build(fx) {
      buildWard(fx, false);
    },
    reduced(fx) {
      buildWard(fx, true);
    }
  });

  // shapes/crescent-blade.ts
  function crescentBladeExtrude(thick, sweep = 0.05, opts) {
    const s = 0.86;
    const edgeOnly = opts?.edgeOnly === true;
    const clampedThick = Math.max(0.06, Math.min(0.56, thick));
    const clampedSweep = Math.max(0.02, Math.min(0.25, sweep));
    const bodyThick = edgeOnly ? Math.max(0.05, clampedThick * 0.44) : clampedThick;
    const thickS = bodyThick * s;
    const r1 = 0.78 * s * (edgeOnly ? 1.018 : 1);
    const cx1 = -0.36 * s;
    const r2 = r1 * (1 + clampedSweep);
    const cx2 = cx1 + r1 - thickS - r2;
    const dc = Math.max(cx1 - cx2, 1e-4);
    const dxH = (r1 * r1 - r2 * r2 + dc * dc) / (-2 * dc);
    const xH = cx1 + dxH;
    const yH = Math.sqrt(Math.max(r1 * r1 - dxH * dxH, 0.01));
    const a1 = Math.atan2(yH, xH - cx1);
    const a2 = Math.atan2(yH, xH - cx2);
    const steps = edgeOnly ? 14 : 16;
    const outline = [[xH, -yH]];
    for (let i = 1; i < steps; i++) {
      const u = i / steps * 2 - 1;
      const ang1 = u * a1;
      outline.push([cx1 + r1 * Math.cos(ang1), r1 * Math.sin(ang1)]);
    }
    outline.push([xH, yH]);
    for (let i = steps - 1; i >= 1; i--) {
      const u = i / steps * 2 - 1;
      const ang2 = u * a2;
      outline.push([cx2 + r2 * Math.cos(ang2), r2 * Math.sin(ang2)]);
    }
    const baseDepth = (0.24 + 0.62 * clampedThick) * s;
    const depth2 = Math.max(0.08, baseDepth * (opts?.depthScale ?? (edgeOnly ? 1.38 : 1)));
    return { kind: "extrude", outline, depth: depth2, bevel: 0 };
  }
  var crescentBlade = defineShape({
    name: "crescent-blade",
    about: "An upright sword-wave crescent bowed toward +x: c2 razor leading edge, c0 blade body, c1 rear bevel and horns.",
    params: { scale: 0.86, thick: 0.3, sweep: 0.05, bloom: 1, flare: 0 },
    glsl: `vec4 shape(vec2 uv) {
  float s = clamp(p_scale, 0.0, 1.0);
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  float thickS = clamp(p_thick, 0.04, 0.56) * s;
  float shown = step(0.03, s) * step(0.45 * px, thickS * 0.5);

  // Outer convex cutting edge circle shifted slightly left so the concave back meets the origin's wake trail.
  // Inner carved circle always has a larger radius than r1, guaranteeing open sharp horns and never closing into a ring.
  float r1 = 0.78 * s;
  float cx1 = -0.36 * s;
  float r2 = r1 * (1.0 + clamp(p_sweep, 0.02, 0.25));
  float cx2 = cx1 + r1 - thickS - r2;

  float d1 = length(uv - vec2(cx1, 0.0)) - r1;
  float d2 = r2 - length(uv - vec2(cx2, 0.0));
  float d = max(d1, d2);

  // Exact horn position where the two circles meet, for smooth horn shading and open-crescent halo falloff.
  float dc = max(cx1 - cx2, 1e-4);
  float dxH = (r1 * r1 - r2 * r2 + dc * dc) / (-2.0 * dc);
  float xH = cx1 + dxH;
  float yH = sqrt(max(r1 * r1 - dxH * dxH, 0.01));

  float bodyA = fill(d) * shown;
  float rQuad = length(uv);
  float openMask = smoothstep(xH - 0.16 * s, xH + 0.08 * s, uv.x);
  float haloA = EDGE * p_bloom * 0.72 * halo(max(d, 0.0), 0.16 * s + 0.05) * (1.0 - smoothstep(0.86, 1.0, rQuad)) * openMask * shown;
  float cover = max(bodyA, haloA);

  // Position across the crescent thickness: 0 at trailing concave edge, 1 at razor leading cutting edge.
  float lead = clamp(-d2 / max(-d1 - d2, 0.001), 0.0, 1.0);
  float tip = clamp(abs(uv.y) / max(yH, 0.01), 0.0, 1.0);

  // Colour bands: c1 (accent) along the rear bevel and horns, c0 (primary) through the body, c2 (core) on the cutting edge.
  float rearMask = EDGE > 0.2 ? (1.0 - smoothstep(0.08, 0.55, lead)) : step(lead, 0.38);
  float edgeMask = EDGE > 0.2 ? smoothstep(0.58, 0.94, lead) : step(0.72, lead);
  vec3 bladeCol = mix(c0, c1, clamp(rearMask * 0.88 + tip * 0.35 * (1.0 - edgeMask), 0.0, 1.0));
  bladeCol = mix(bladeCol, c2, clamp(edgeMask * (0.82 + 0.18 * EDGE) + p_flare * 0.55, 0.0, 1.0));

  float inkD = d * max(1.0, 0.12 / max(thickS * 0.5, 1e-4));
  vec3 solidRgb = inked(bladeCol, inkD);
  vec3 haloRgb = mix(c0, c1, clamp(0.45 + 0.4 * tip - 0.3 * lead, 0.0, 1.0));
  haloRgb = mix(haloRgb, c2, clamp(edgeMask * 0.5, 0.0, 1.0));
  vec3 finalRgb = mix(haloRgb, solidRgb, clamp(bodyA / max(cover, 1e-4), 0.0, 1.0));
  return vec4(finalRgb, cover);
}`
  });

  // effects/slash/crescent-wave.ts
  var DURATION10 = 0.92;
  var BLADE_QUAD_SCALE = 1.38;
  function make11(fx, calm) {
    const n = fx.intensity;
    const size = fx.p.size;
    const range = fx.p.range;
    const speed = fx.p.speed;
    const thick = fx.p.thickness;
    const growth = fx.p.growth;
    const soft = fx.look.edge > 0.2;
    const flat = fx.look.solid > 0;
    const pix = fx.look.theme.pixel > 0;
    const chunk = fx.look.chunk;
    const layerGlow = flat ? 0 : 1;
    const softLift = 1 + 0.42 * fx.look.edge;
    const endSize = size * (1 + growth);
    const startX = fx.target ? 0 : -range / 2;
    const goal = fx.target ?? [range / 2, 0];
    const dx = goal[0] - startX;
    const dy = goal[1];
    const dist = Math.hypot(dx, dy);
    const heading = Math.atan2(dy, dx);
    const cosH = Math.cos(heading);
    const sinH = Math.sin(heading);
    const flight = Math.min(DURATION10 - 0.3, Math.max(0.16, Math.max(dist, 0.5) / speed));
    const shatterDur = Math.min(0.28, DURATION10 - flight - 0.06);
    const motionAt = (age) => {
      const t = Math.min(1, age / flight);
      const k = 0.18 * ease.out(t) + 0.82 * t;
      return [lerp(startX, goal[0], k), Math.max(0, lerp(0, goal[1], k))];
    };
    fx.motion(motionAt);
    const sparkAlpha = flat ? 1 : fade(0.05, 0.36);
    const sparkSizeOver = pix ? keys([0, 0.65], [0.14, 1], [0.74, 0.84], [1, 0]) : keys([0, 0.45], [0.14, 1], [0.74, 0.8], [1, 0]);
    const dustAlpha = flat ? 1 : fade(0.08, 0.36);
    const dustSizeOver = pix ? keys([0, 0.55], [0.2, 1], [0.72, 0.82], [1, 0]) : keys([0, 0.4], [0.22, 1], [0.74, 0.78], [1, 0]);
    const wakePhase = fx.rand.angle();
    const bladeDur = flight + 0.05;
    const flyShare = flight / bladeDur;
    const wakeDur = flight + Math.min(0.16, shatterDur * 0.6);
    const wakeFly = flight / wakeDur;
    fx.trail({
      name: "wake",
      at: 0,
      dur: wakeDur,
      length: fx.p.wake,
      width: keys([0, size * 0.16], [wakeFly, endSize * 0.22], [1, 0]),
      color: ["secondary", "secondary", "primary", "accent"],
      alpha: flat ? 1 : keys([0, 0.82], [wakeFly, 0.86], [1, 0]),
      glow: flat ? 0 : 0.75,
      segments: 24
    });
    const ribLen = Math.min(size * 1.15, Math.max(0.28, speed * fx.p.wake * 0.22));
    for (const side of [-1, 1]) {
      fx.ribbon({
        name: "wake",
        at: 0,
        dur: bladeDur,
        segments: calm ? 10 : 14,
        color: ["secondary", "primary", "accent"],
        glow: flat ? 0 : 0.68,
        alpha: flat ? 1 : keys([0, 0.45], [0.14, 0.72], [flyShare, 0.68], [1, 0]),
        width: (u) => {
          const w = size * (0.08 + 0.12 * thick);
          return u <= flyShare ? w : w * Math.max(0, 1 - (u - flyShare) / (1 - flyShare));
        },
        taper: (s) => Math.sin(Math.min(1, s) * Math.PI * 0.88 + 0.12) * Math.pow(s, 0.45),
        path: (s, u) => {
          const trail = (1 - s) * ribLen * (0.4 + 0.6 * Math.min(1, u / Math.max(0.05, flyShare)));
          const lx = -0.18 * size - trail;
          const ly = side * size * (0.56 - 0.12 * (1 - s));
          const rx = lx * cosH - ly * sinH;
          const ry = lx * sinH + ly * cosH;
          const wave = calm ? 0 : Math.sin(wakePhase + s * 4.5 - u * 8) * size * 0.08 * (1 - s);
          const lz = side * (0.14 * size + (1 - s) * size * 0.58) + wave;
          return [rx, ry, lz];
        }
      });
    }
    const wakeRate = Math.max(16, Math.round((18 + 20 * fx.p.wake / 0.16) * n));
    fx.sprites({
      name: "wake",
      at: 0.01,
      dur: Math.max(0.1, flight - 0.01),
      sprite: "spark",
      rate: wakeRate,
      depthOffset: (p) => (p.r[3] - 0.5) * size * 1.1 * (0.3 + 0.7 * p.u),
      life: [0.13, 0.25],
      from: {
        shape: "line",
        from: [-size * 0.22 * cosH + size * 0.74 * sinH, -size * 0.22 * sinH - size * 0.74 * cosH],
        to: [-size * 0.22 * cosH - size * 0.74 * sinH, -size * 0.22 * sinH + size * 0.74 * cosH]
      },
      dir: heading + Math.PI,
      spread: 0.38,
      speed: [0.8, 2.2],
      drag: 3.4,
      gravity: 0.8,
      size: [0.048, 0.08],
      aspect: [2.6, 4.4],
      sizeOver: sparkSizeOver,
      alphaOver: sparkAlpha,
      color: ["core", "accent", "secondary"],
      glow: layerGlow,
      world: true
    });
    const dustRate = fx.p.dust * n;
    if (dustRate > 0) {
      fx.sprites({
        name: "dust",
        at: 0.02,
        dur: Math.max(0.1, flight - 0.01),
        sprite: "puff",
        rate: dustRate,
        depthOffset: (p) => (p.r[3] - 0.5) * size * 1.25 * (0.35 + 0.65 * p.u),
        life: [0.2, Math.min(0.36, DURATION10 - flight - 0.06)],
        from: { shape: "box", w: size * 0.55, h: 0.14, at: [-size * 0.12 * cosH, -size * 0.84] },
        dir: heading + Math.PI * 0.74,
        spread: 0.56,
        speed: calm ? [0.7, 1.4] : [1.2, 2.6],
        gravity: 4.2,
        drag: 2,
        size: [0.14 * softLift, 0.25 * softLift],
        sizeOver: dustSizeOver,
        alphaOver: dustAlpha,
        color: ["secondary", "secondary", "secondary", "primary"],
        glow: soft ? 0.55 : 0,
        world: true
      });
    }
    const launchDur = Math.min(0.15, flight * 0.58);
    fx.shape(crescentBlade, {
      name: "launch",
      at: 0,
      dur: launchDur,
      pos: (u) => {
        const m = motionAt(u * launchDur);
        return [startX - m[0], -m[1], -0.04];
      },
      rot: heading,
      size: [size * 0.95, size * 1.18],
      color: "accent",
      color2: "secondary",
      color3: "core",
      glow: flat ? 0 : 0.85,
      alpha: flat ? 1 : fall(0.15, ease.out),
      p: {
        scale: keys([0, 0.6], [0.28, 0.9], [1, 0]),
        thick: ramp(thick * 0.85, 0.06, ease.out),
        sweep: 0.06,
        bloom: soft ? 1 : 0,
        flare: ramp(0.7, 0)
      }
    });
    fx.sprites({
      name: "launch",
      at: 0,
      sprite: "spark",
      count: Math.max(4, Math.round(7 * n)),
      emit: 0.03,
      depthOffset: (p) => (p.r[3] - 0.5) * size * 0.9 * p.u,
      life: [0.12, 0.22],
      from: { shape: "line", from: [0, -size * 0.65], to: [0, size * 0.65] },
      dir: heading,
      spread: 1,
      speed: [2.4, 5.4],
      drag: 4.5,
      gravity: 2.5,
      size: [0.05, 0.082],
      aspect: [2.4, 4],
      sizeOver: sparkSizeOver,
      alphaOver: sparkAlpha,
      color: ["core", "accent", "primary"],
      glow: layerGlow,
      world: true
    });
    const bladeQuad = (u) => {
      const t = Math.min(1, u / flyShare);
      return size * (0.86 + (growth + 0.14) * ease.out(t)) * BLADE_QUAD_SCALE;
    };
    const bladeScale = (u) => {
      if (u < 0.08) return 0.55 + 0.31 * ease.out(u / 0.08);
      if (u <= flyShare) return 0.86;
      return 0.86 * Math.max(0, 1 - (u - flyShare) / (1 - flyShare));
    };
    const bladeThick = (u) => {
      const baseT = Math.min(0.52, thick * (1 + 0.14 * (chunk - 1)));
      if (u <= flyShare) return baseT;
      return baseT * Math.max(0, 1 - (u - flyShare) / (1 - flyShare));
    };
    const baseThick = Math.min(0.52, thick * (1 + 0.14 * (chunk - 1)));
    const bladeBodySpec = crescentBladeExtrude(baseThick, 0.05, { depthScale: 0.95 });
    const bladeEdgeSpec = crescentBladeExtrude(baseThick, 0.05, { edgeOnly: true, depthScale: 1.42 });
    if (soft) {
      fx.shape(glow, {
        name: "blade",
        at: 0,
        dur: bladeDur,
        pos: [0, 0, -0.06],
        size: [(u) => bladeQuad(u) * 0.62, (u) => bladeQuad(u) * 0.92],
        rot: heading,
        color: "secondary",
        color2: "primary",
        glow: 0.88,
        alpha: keys([0, 0.32], [0.12, 0.58], [flyShare, 0.64], [1, 0]),
        p: { radius: 0.96, power: 1.9 }
      });
    }
    fx.mesh({
      name: "blade",
      at: 0,
      dur: bladeDur,
      geometry: bladeBodySpec,
      variation: 0,
      tilt: -heading,
      size: (u) => bladeQuad(u) * (bladeScale(u) / 0.86),
      color: "primary",
      color2: "secondary",
      color3: "accent",
      rim: 0.85,
      emissive: flat ? 0 : 0.68,
      alpha: flat ? 1 : keys([0, 0.72], [0.08, 1], [flyShare, 1], [1, 0]),
      fallback: {
        shape: crescentBlade,
        spec: {
          name: "blade",
          at: 0,
          dur: bladeDur,
          size: bladeQuad,
          rot: heading,
          color: "primary",
          color2: "accent",
          color3: "core",
          glow: flat ? 0 : 0.9,
          alpha: flat ? 1 : keys([0, 0.72], [0.08, 1], [flyShare, 1], [1, 0]),
          p: {
            scale: bladeScale,
            thick: bladeThick,
            sweep: 0.05,
            bloom: soft ? 1 : 0,
            flare: (u) => u > flyShare * 0.84 ? ease.out((u - flyShare * 0.84) / (1 - flyShare * 0.84)) * 0.75 : 0
          }
        }
      }
    });
    fx.mesh({
      name: "blade",
      at: 0,
      dur: bladeDur,
      geometry: bladeEdgeSpec,
      variation: 0,
      tilt: -heading,
      size: (u) => bladeQuad(u) * (bladeScale(u) / 0.86),
      color: "accent",
      color2: "core",
      color3: "primary",
      rim: 0.95,
      emissive: flat ? 0 : 0.92,
      alpha: flat ? 1 : keys([0, 0.8], [0.08, 1], [flyShare, 1], [1, 0]),
      fallback: "none"
    });
    const land = { at: flight };
    fx.shape(burst, {
      ...land,
      name: "shatter",
      dur: shatterDur * 0.68,
      size: [
        keys([0, endSize * 0.22], [0.22, endSize * 0.52], [0.6, endSize * 0.3], [1, 0]),
        keys([0, endSize * 0.36], [0.22, endSize * 1.05], [0.6, endSize * 0.62], [1, 0])
      ],
      rot: heading,
      color: "accent",
      color2: "core",
      glow: flat ? 0 : 0.9,
      alpha: flat ? 1 : keys([0, 0.95], [0.42, 0.72], [1, 0]),
      p: { radius: 0.9, spikes: 6, sharp: 2.4, inner: 0.24, jitter: 0.22 }
    });
    const sparkCount = fx.p.sparks * n;
    fx.sprites({
      ...land,
      name: "shatter",
      sprite: "spark",
      count: sparkCount,
      emit: 0.02,
      depthOffset: (p) => (p.r[3] - 0.5) * endSize * 1.45 * p.u,
      life: [shatterDur * 0.55, shatterDur * 0.96],
      from: { shape: "line", from: [0, -endSize * 0.78], to: [0, endSize * 0.78] },
      dir: heading,
      spread: 1.35,
      speed: calm ? [2.2, 4.8] : [3.2, 7.6],
      gravity: 6.5,
      drag: 3.2,
      size: [0.06, 0.105],
      aspect: [2.6, 4.6],
      sizeOver: sparkSizeOver,
      alphaOver: sparkAlpha,
      color: ["core", "accent", "primary"],
      glow: layerGlow
    });
    fx.sprites({
      ...land,
      name: "shatter",
      sprite: "shard",
      count: Math.max(5, sparkCount * 0.55),
      emit: 0.02,
      depthOffset: (p) => (p.r[3] - 0.5) * endSize * 1.65 * p.u,
      life: [shatterDur * 0.6, shatterDur * 0.98],
      from: { shape: "line", from: [0, -endSize * 0.7], to: [0, endSize * 0.7] },
      dir: heading,
      spread: 1.65,
      speed: calm ? [1.4, 3.2] : [2, 5],
      gravity: 8.5,
      drag: 2,
      spin: [-10, 10],
      size: [0.085, 0.145],
      sizeOver: sparkSizeOver,
      alphaOver: sparkAlpha,
      color: ["secondary", "primary", "core"],
      glow: flat ? 0 : 0.85
    });
    fx.sprites({
      ...land,
      name: "shatter",
      sprite: "mote",
      count: Math.max(4, sparkCount * 0.4),
      emit: 0.03,
      depthOffset: (p) => (p.r[3] - 0.5) * endSize * 1.35 * p.u,
      life: [shatterDur * 0.5, shatterDur * 0.92],
      from: { shape: "line", from: [0, -endSize * 0.72], to: [0, endSize * 0.72] },
      dir: heading,
      spread: 1.8,
      speed: [0.8, 2.4],
      drag: 3,
      gravity: 2.2,
      size: [0.065 * softLift, 0.11 * softLift],
      sizeOver: sparkSizeOver,
      alphaOver: sparkAlpha,
      color: ["core", "accent", "secondary"],
      glow: layerGlow
    });
    const litDur = flight + shatterDur * 0.85;
    const litFly = flight / litDur;
    fx.light({
      name: "light",
      at: 0,
      dur: litDur,
      color: "primary",
      intensity: keys([0, 0.85], [litFly, 1.15], [Math.min(0.99, litFly + 0.08), 1.55], [1, 0]),
      radius: endSize * 2.8 + 1.2
    });
    if (!calm) {
      fx.feel({ at: flight, shake: 0.08, zoom: 0.015 });
    }
    fx.sound("slash", { at: 0, volume: 0.85 });
    fx.sound("whoosh", { at: 0.04, volume: 0.55, pitch: 1.15 });
    fx.sound("sparkle", { at: flight, volume: 0.65, pitch: 1.05 });
    fx.sound("hit", { at: flight, volume: 0.55 });
    fx.signal("hit", flight);
  }
  var crescent_wave_default = defineEffect({
    id: "slash.crescent-wave",
    title: "Sword wave",
    category: "slash",
    kind: "trail",
    use: 'A sword swing throws its crescent edge forward as a projectile. Play it on the attacker pointing along +x (or pass a target); it emits a "hit" signal when the wave breaks.',
    find: {
      en: ["sword wave", "crescent wave", "blade projectile", "energy slash", "flying slash", "moonbeam slash", "sonic blade", "air slash"],
      zh: ["\u5251\u6C14\u6CE2", "\u6708\u7259\u65A9", "\u98DE\u65A9", "\u5251\u6C14", "\u5200\u6CE2", "\u8FDC\u7A0B\u65A9\u51FB"]
    },
    events: ["attack.slash", "projectile.fire"],
    timing: "once",
    duration: DURATION10,
    extent: 4.1,
    extentMax: 6.4,
    elemental: true,
    params: {
      speed: { default: 9.8, min: 6.8, max: 16, about: "Flight speed in units per second; faster waves cross their range sooner." },
      size: { default: 1.22, min: 0.65, max: 1.85, about: "Half-height of the upright crescent blade in units; it grows slightly as it flies." },
      range: { default: 5.2, min: 2.4, max: 7.2, about: "Distance the sword wave flies along +x when no target is given, in units." },
      thickness: { default: 0.3, min: 0.16, max: 0.46, about: "Thickness of the crescent blade at its centre belly, as a share of its size." },
      growth: { default: 0.32, min: 0, max: 0.7, about: "How much larger the crescent grows over its flight; 0 holds a constant size." },
      wake: { default: 0.16, min: 0.05, max: 0.34, about: "Seconds of thin trailing wake kept behind the flying blade." },
      dust: { default: 28, min: 0, max: 60, about: "Dust puffs kicked off the floor beneath the wave per second; 0 for none." },
      sparks: { default: 18, min: 4, max: 36, about: "Sparks and blade shards bursting out when the crescent reaches the end of its range." }
    },
    variants: {
      moonbeam: {
        about: "A sweeping silver-violet lunar arc: tall, wide-growing crescent with a long ribbon wake and gentle dust.",
        colors: ["#7c9bff", "#4b2bbf", "#e6d4ff"],
        params: { size: 1.55, growth: 0.55, wake: 0.28, dust: 14, sparks: 24 }
      },
      flameEdge: {
        about: "A blazing fire-blade wave: thick orange-crimson crescent tearing forward fast and kicking heavy fiery dust.",
        colors: ["#ff7b1a", "#b81d13", "#ffe45c"],
        params: { speed: 14.5, thickness: 0.42, dust: 52, sparks: 30 }
      },
      airBlade: {
        about: "A razor-thin emerald wind slice: sleek, narrow crescent gliding cleanly with a wispy wake and no floor dust.",
        colors: ["#00b876", "#0a6354", "#72f038"],
        params: { thickness: 0.2, size: 1.25, growth: 0.45, dust: 0, wake: 0.26 }
      },
      cleaver: {
        about: "A massive greatsword shockwave: slow, towering, thick golden crescent shattering into a shower of shards.",
        colors: ["#ffc838", "#9e4710", "#fff099"],
        params: { speed: 7.2, size: 1.7, thickness: 0.44, growth: 0.5, dust: 48, sparks: 32 }
      },
      daggerFlick: {
        about: "A brisk cobalt dart-slash: fast, short-range blade wave with a tight wake and no launch flash.",
        colors: ["#2b6dff", "#182b9c", "#ff4791"],
        params: { speed: 14.5, size: 1.05, range: 3.4, thickness: 0.24, wake: 0.14, dust: 18, sparks: 18 },
        parts: { launch: { off: true } }
      }
    },
    build(fx) {
      make11(fx, false);
    },
    reduced(fx) {
      make11(fx, true);
    }
  });

  // shapes/summon.ts
  var SUMMON_HELPERS = `
const float SUMMON_TAU = 6.2831853;
const float SUMMON_PI = 3.14159265;

float summonArc(vec2 p, float r, float startAng, float sweep) {
  float span = clamp(sweep, 0.0, SUMMON_TAU);
  float halfSpan = span * 0.5;
  // rot2(a) rotates vectors clockwise by a (column-major mat2), aligning angle (startAng + halfSpan) onto +x.
  vec2 q = rot2(startAng + halfSpan) * p;
  q.y = abs(q.y);
  vec2 sc = vec2(cos(halfSpan), sin(halfSpan));
  float inside = step(q.y * sc.x, q.x * sc.y);
  float dRing = abs(length(q) - r);
  float dCap = length(q - r * sc);
  return mix(dCap, dRing, inside);
}

float summonSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

vec4 summonOver(vec4 top, vec4 under) {
  float a = top.a + under.a * (1.0 - top.a);
  vec3 c = (top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(a, 1e-4);
  return vec4(c, a);
}
`;
  var summonRings = defineShape({
    name: "summon-rings",
    about: "Concentric summoning circle rings on the floor: self-drawing outer and inner rims with a glowing scribe tip, charging energy pool, and outward radial dissolution.",
    params: {
      /** Outer ring radius in quad uv units (leave margin for glow and outward fade). */
      radius: 0.8,
      /** Stroke half-width in uv units. */
      width: 0.028,
      /** Drawing progress 0..1: scribes the outer ring, then the inner rune-band and core rings. */
      draw: 1,
      /** Rotation angle in radians. */
      rot: 0,
      /** Charge/pulse boost 0..1 that brightens the rings toward c1. */
      pulse: 0,
      /** Inner floor energy pool opacity 0..1 (set 0 in pixel themes). */
      pool: 0.16,
      /** Outward dissolution 0..1: clears from centre outward while thinning the rings to zero. */
      wipe: 0,
      /** Glow strength multiplier. */
      bloom: 1
    },
    glsl: `${SUMMON_HELPERS}
vec4 shape(vec2 uv) {
  float grow = 1.0 + 0.1 * p_wipe;
  float rOut = p_radius * grow;
  // Wide rune channel between rMid (0.62) and rOut (1.0) so runes read clearly at game scale.
  float rMid = rOut * 0.62;
  float rCore = rOut * 0.25;
  float r = length(uv);

  // Outward wipe: expanding clear front shrinks inner rings away first, then the outer rim.
  float front = p_wipe * (rOut + 0.22);
  float keepCore = smoothstep(front - 0.12, front + 0.06, rCore) * (1.0 - smoothstep(0.22, 0.52, p_wipe));
  float keepMid = smoothstep(front - 0.14, front + 0.06, rMid) * (1.0 - smoothstep(0.45, 0.8, p_wipe));
  float keepOut = smoothstep(front - 0.16, front + 0.06, rOut) * (1.0 - smoothstep(0.65, 0.98, p_wipe));

  float drawOut = clamp(p_draw * 1.12, 0.0, 1.0);
  float drawMid = clamp((p_draw - 0.12) / 0.88, 0.0, 1.0);
  float drawCore = clamp((p_draw - 0.28) / 0.72, 0.0, 1.0);

  float wBase = p_width * (1.0 + 0.26 * p_pulse);
  float wOut = wBase * keepOut * step(0.004, drawOut);
  float wMid = wBase * 0.82 * keepMid * step(0.004, drawMid);
  float wCore = wBase * 0.68 * keepCore * step(0.004, drawCore);

  float dOut = summonArc(uv, rOut, p_rot, drawOut * SUMMON_TAU);
  float dOut2 = summonArc(uv, rOut * 0.935, p_rot + 0.15, drawOut * SUMMON_TAU);
  float dMid = summonArc(uv, rMid, p_rot + SUMMON_PI, drawMid * SUMMON_TAU);
  float dCore = summonArc(uv, rCore, p_rot, drawCore * SUMMON_TAU);

  float aOut = stroke(dOut, wOut) * step(0.002, wOut);
  float aOut2 = stroke(dOut2, wOut * 0.48) * step(0.002, wOut) * mix(1.0, 0.8, EDGE);
  float aMid = stroke(dMid, wMid) * step(0.002, wMid);
  float aCore = stroke(dCore, wCore) * step(0.002, wCore);

  // Bright scribe tips at the leading ends of the outer and inner rings while drawing.
  float tipMaskOut = step(0.01, drawOut) * (1.0 - smoothstep(0.92, 1.0, drawOut)) * keepOut;
  float tipAngOut = p_rot + drawOut * SUMMON_TAU;
  float dTipOut = length(uv - rOut * vec2(cos(tipAngOut), sin(tipAngOut)));
  float tipOut = (fillw(dTipOut - wBase * 2.1, 0.18) + EDGE * halo(dTipOut, wBase * 7.0)) * tipMaskOut;

  float tipMaskMid = step(0.01, drawMid) * (1.0 - smoothstep(0.92, 1.0, drawMid)) * keepMid;
  float tipAngMid = p_rot + SUMMON_PI + drawMid * SUMMON_TAU;
  float dTipMid = length(uv - rMid * vec2(cos(tipAngMid), sin(tipAngMid)));
  float tipMid = (fillw(dTipMid - wBase * 1.65, 0.16) + EDGE * halo(dTipMid, wBase * 5.5)) * tipMaskMid;

  // Soft aura around drawn rings on glowing themes, fading out before the quad border.
  float edgeFade = 1.0 - smoothstep(0.88, 1.0, r);
  float glowOut = EDGE * p_bloom * 0.55 * halo(dOut, wOut * 4.2 + 0.04) * step(0.002, wOut);
  float glowMid = EDGE * p_bloom * 0.42 * halo(dMid, wMid * 3.8 + 0.03) * step(0.002, wMid);
  float glowCore = EDGE * p_bloom * 0.35 * halo(dCore, wCore * 3.8 + 0.025) * step(0.002, wCore);
  float glowA = max(glowOut, max(glowMid, glowCore)) * edgeFade;

  // Charging floor energy pool inside the circle (clears from centre outward on wipe).
  float inDisc = fill(r - rOut) * smoothstep(front - 0.15, front + 0.05, r);
  float poolGrad = 0.25 + 0.75 * smoothstep(0.0, rOut, r);
  float poolA = p_pool * inDisc * poolGrad * (1.0 - smoothstep(0.32, 0.82, p_wipe)) * smoothstep(0.2, 1.0, p_draw);

  // Outer main ring wears primary (c0); inner concentric rings and outer trim wear secondary (c2) so two- and three-colour palettes shine.
  float rimCore = max(stroke(dOut, wOut * 0.45) * step(0.002, wOut), stroke(dMid, wMid * 0.45) * step(0.002, wMid));
  float innerLines = max(aMid, max(aCore, aOut2));
  float lineA = max(aOut, innerLines);
  float isOuter = clamp(aOut / max(lineA, 1e-4), 0.0, 1.0);
  vec3 baseRgb = mix(c2, c0, isOuter);
  float hot = clamp(0.32 * p_pulse + 0.35 * rimCore + 0.32 * aCore, 0.0, 1.0);
  vec3 lineRgb = mix(baseRgb, c1, hot);

  vec4 col = vec4(c2, poolA);
  col = summonOver(vec4(mix(c0, c1, 0.35 * p_pulse), glowA), col);
  col = summonOver(vec4(lineRgb, lineA), col);
  col = summonOver(vec4(c1, clamp(max(tipOut, tipMid), 0.0, 1.0)), col);
  return col;
}`
  });
  var summonStar = defineShape({
    name: "summon-star",
    about: "An inscribed geometric star or polygon (3 to 8 points) whose chords scribe themselves sequentially with bright drawing tips, pulse at full charge, and dissolve radially outward.",
    params: {
      /** Outer vertex radius in quad uv units. */
      radius: 0.496,
      /** Number of vertices (3..8, rounded). */
      points: 6,
      /** Chord stroke half-width in uv units. */
      width: 0.022,
      /** Progressive chord drawing 0..1. */
      draw: 1,
      /** Rotation angle in radians. */
      rot: 0,
      /** Charge/pulse boost 0..1. */
      pulse: 0,
      /** Outward dissolution 0..1. */
      wipe: 0,
      /** Glow strength multiplier. */
      bloom: 1
    },
    glsl: `${SUMMON_HELPERS}
vec4 shape(vec2 uv) {
  float N = clamp(floor(p_points + 0.5), 3.0, 8.0);
  float hop = N > 6.5 ? 3.0 : (N > 4.5 ? 2.0 : 1.0);
  float rStar = p_radius * (1.0 + 0.09 * p_wipe);
  float r = length(uv);

  // Outward wipe clears the centre of the star first and pinches the outer tips away last.
  float wipeFront = p_wipe * rStar * 1.15;
  float radialKeep = smoothstep(wipeFront - 0.14, wipeFront + 0.06, r) * (1.0 - smoothstep(0.55, 0.9, p_wipe));
  float w = p_width * (1.0 + 0.28 * p_pulse) * radialKeep;
  float hasW = step(0.002, w);

  float dMin = 10.0;
  float tipGlow = 0.0;
  float freshLit = 0.0;
  float vertGlow = 0.0;

  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float used = step(fi, N - 0.5);
    float t0 = (fi / N) * 0.62;
    float prog = clamp((p_draw - t0) / 0.38, 0.0, 1.0);
    float drawn = used * step(0.005, prog);

    float a0 = p_rot + fi * SUMMON_TAU / N;
    float a1 = p_rot + (fi + hop) * SUMMON_TAU / N;
    vec2 pa = rStar * vec2(cos(a0), sin(a0));
    vec2 pb = rStar * vec2(cos(a1), sin(a1));
    vec2 cur = mix(pa, pb, prog);

    float dSeg = summonSeg(uv, pa, cur);
    float dEff = mix(10.0, dSeg, drawn);
    dMin = min(dMin, dEff);

    // Freshly drawn chords flash brighter right after they finish.
    float flash = drawn * (1.0 - smoothstep(0.65, 1.0, prog)) * stroke(dEff, w * 1.35) * hasW;
    freshLit = max(freshLit, flash);

    // Scribe tip spark while this chord is actively being drawn.
    float tipOn = drawn * (1.0 - smoothstep(0.92, 1.0, prog)) * hasW;
    float dTip = length(uv - cur);
    tipGlow = max(tipGlow, (fillw(dTip - w * 2.0, 0.14) + EDGE * halo(dTip, w * 6.5)) * tipOn);

    // Crisp vertex gem where each star tip meets the inner ring.
    float vOn = drawn * smoothstep(0.0, 0.2, prog) * (1.0 - smoothstep(0.58, 0.92, p_wipe));
    float vSize = w * 1.9 * vOn;
    float dVert = length(uv - pa) - vSize;
    vertGlow = max(vertGlow, fillw(dVert, 0.12) * step(0.002, vSize));
  }

  float lineA = stroke(dMin, w) * hasW;
  float edgeFade = 1.0 - smoothstep(0.88, 1.0, r);
  float haloA = EDGE * p_bloom * 0.55 * halo(dMin, w * 4.2 + 0.035) * hasW * edgeFade;

  float hot = clamp(0.32 * p_pulse + 0.6 * freshLit + 0.65 * vertGlow + tipGlow, 0.0, 1.0);
  vec3 lineRgb = mix(c0, c1, hot);

  vec4 col = vec4(mix(c0, c1, 0.35 * p_pulse), haloA);
  col = summonOver(vec4(lineRgb, max(lineA, vertGlow)), col);
  col = summonOver(vec4(c1, clamp(tipGlow, 0.0, 1.0)), col);
  return col;
}`
  });
  var summonRunes = defineShape({
    name: "summon-runes",
    about: "Procedural geometric runes arranged around a summoning circle rim: each slot has its own carved glyph that ignites sequentially, pulses, and shrinks outward.",
    params: {
      /** Mid-band radius of the rune ring in quad uv units. */
      radius: 0.65,
      /** Number of runes around the ring (4..20, rounded). */
      count: 12,
      /** Stroke thickness multiplier. */
      width: 1,
      /** Sequential lighting progress 0..1 around the ring. */
      draw: 1,
      /** Rotation angle in radians. */
      rot: 0,
      /** Charge/pulse boost 0..1. */
      pulse: 0,
      /** Outward dissolution 0..1. */
      wipe: 0,
      /** Glow strength multiplier. */
      bloom: 1
    },
    glsl: `${SUMMON_HELPERS}
vec4 shape(vec2 uv) {
  float N = clamp(floor(p_count + 0.5), 3.0, 24.0);
  float rBand = p_radius * (1.0 + 0.1 * p_wipe);
  // rot2(a) rotates vectors by -a (column-major mat2), bringing angle p_rot onto +x and slot ca onto (rBand, 0).
  vec2 q = rot2(p_rot) * uv;
  float safeX = (abs(q.x) < 1e-5 && abs(q.y) < 1e-5) ? 1.0 : q.x;
  float ang = mod(atan(q.y, safeX) + SUMMON_TAU, SUMMON_TAU);
  float cell = SUMMON_TAU / N;
  float idx = floor(ang / cell);
  float ca = (idx + 0.5) * cell;

  // Local rune frame: x tangential, y radial outward, sized generously inside the wide rune channel.
  vec2 rq = rot2(ca) * q;
  float rs = min(p_radius * 0.175, 0.36 * rBand * cell);
  float shrink = 1.0 - smoothstep(0.28, 0.88, p_wipe);
  float reveal = clamp((p_draw * N - idx) * 1.45, 0.0, 1.0);
  float scale = rs * (0.3 + 0.7 * reveal) * shrink;
  float on = step(0.005, reveal) * step(0.004, scale);
  vec2 lp = vec2(rq.y, rq.x - rBand) / max(scale, 1e-4);

  // Deterministic bits per rune slot so each glyph around the rim has a distinct carved silhouette.
  float seedF = floor(PLAY * 89.0) + 1.7;
  float h0 = hash21(vec2(idx + 1.1, seedF));
  float h1 = hash21(vec2(idx + 7.3, seedF + 3.1));
  float h2 = hash21(vec2(idx + 13.7, seedF + 7.9));
  float h3 = hash21(vec2(idx + 23.1, seedF + 11.3));

  // Bold primary spine: vertical stave, angled A-chevron, or forked pillar.
  float d = h0 < 0.62
    ? summonSeg(lp, vec2(0.0, -0.78), vec2(0.0, 0.78))
    : min(summonSeg(lp, vec2(-0.55, -0.75), vec2(0.0, 0.78)), summonSeg(lp, vec2(0.55, -0.75), vec2(0.0, 0.78)));

  // Distinct upper sigil branch.
  float dTop = h1 < 0.34
    ? summonSeg(lp, vec2(0.0, 0.08), vec2(0.66, 0.72))
    : (h1 < 0.67
      ? summonSeg(lp, vec2(-0.62, 0.68), vec2(0.62, 0.18))
      : min(summonSeg(lp, vec2(-0.58, 0.74), vec2(0.0, 0.14)), summonSeg(lp, vec2(0.58, 0.74), vec2(0.0, 0.14))));
  d = min(d, dTop);

  // Distinct lower sigil branch.
  float dBot = h2 < 0.34
    ? summonSeg(lp, vec2(0.0, -0.1), vec2(-0.64, -0.74))
    : (h2 < 0.67
      ? summonSeg(lp, vec2(-0.62, -0.2), vec2(0.62, -0.74))
      : summonSeg(lp, vec2(0.0, -0.72), vec2(0.64, -0.08)));
  d = min(d, dBot);

  // Optional crossbar or flanking rune pip for silhouette variety.
  float dAcc = h3 < 0.45
    ? summonSeg(lp, vec2(-0.56, 0.0), vec2(0.56, 0.0))
    : (h3 < 0.78
      ? length(lp - vec2(0.52 * (h3 > 0.62 ? 1.0 : -1.0), 0.0)) - 0.17
      : 10.0);
  d = min(d, dAcc);

  // Convert back to quad uv units with bold, readable glyph strokes.
  float dUv = d * scale;
  float wUv = clamp(0.19 * scale * p_width * (1.0 + 0.24 * p_pulse), 0.008, rs * 0.34) * on;
  float mask = step(abs(lp.x), 1.3) * step(abs(lp.y), 1.3) * on;
  float a = stroke(dUv, wUv) * step(0.002, wUv) * mask;
  float glowA = EDGE * p_bloom * 0.5 * halo(dUv, scale * 0.72 + 0.02) * mask;

  float ignite = (1.0 - smoothstep(0.15, 0.95, reveal)) * on;
  float hot = clamp(0.32 * p_pulse + 0.85 * ignite, 0.0, 1.0);
  vec3 rgb = mix(c0, c1, hot);

  vec4 col = vec4(mix(c0, c1, 0.35 * p_pulse), glowA);
  col = summonOver(vec4(rgb, a), col);
  return col;
}`
  });
  var summonColumn = defineShape({
    name: "summon-column",
    about: "An erupting vertical column of light with a luminous inner core, upward-surging energy ribbons and a unified base flare; pinches cleanly to zero width so flat themes leave no ghost.",
    params: {
      /** Current half-width of the column in quad uv units (0..0.46, leaving room for glow inside the quad). Take to 0 to end cleanly. */
      width: 0.36,
      /** How far up the column has shot, 0..1 (mapped inside uv.y = -0.88..+0.88 so the quad border stays clear). */
      rise: 1,
      /** Upward-scrolling energy streak strength 0..1. */
      bands: 1,
      /** Core brightness boost 0..1. */
      pulse: 0.6,
      /** Glow strength multiplier. */
      bloom: 1
    },
    glsl: `vec4 shape(vec2 uv) {
  // h runs 0 at the floor (uv.y = -0.88) to 1 at the beam top (uv.y = +0.88), leaving clean border margin on all sides.
  float hRaw = (uv.y + 0.88) / 1.76;
  float h = clamp(hRaw, 0.0, 1.0);
  float inV = step(0.0, hRaw) * step(hRaw, 1.0);
  float ax = abs(uv.x);

  // Smooth geometric taper at the rising crown and wide grounded base where the beam erupts from the floor.
  float topTaper = smoothstep(p_rise, max(0.0, p_rise - 0.24), h) * step(0.01, p_rise);
  float baseFlare = 1.0 + 0.34 * exp(-h * 7.0);
  // Rounded capsule bottom over h in [0, 0.05] so the beam seats naturally on the floor circle without a V-point.
  float botArc = sqrt(clamp(1.0 - pow(max(0.0, 0.05 - h) / 0.05, 2.0), 0.0, 1.0));
  float halfW = p_width * baseFlare * (0.18 + 0.82 * topTaper) * mix(1.0, botArc, step(h, 0.05));
  float hasW = inV * step(0.008, p_width) * step(0.01, p_rise) * step(0.002, h) * step(h, p_rise);

  float dOuter = ax - halfW;
  float dInner = ax - halfW * 0.72;
  float dCore = ax - halfW * 0.38;

  // Upward-rushing energy ribbons inside the column.
  float scroll = h * 5.2 - U * 7.5;
  float streak = 0.5 + 0.5 * sin(uv.x * 18.0 + sin(scroll * 1.3) * 1.1) * cos(scroll * 2.1);
  float noise = vnoise(vec2(uv.x * 6.5, h * 4.2 - U * 6.0 + PLAY * 7.0));
  float energy = mix(0.6, 1.0, 0.5 * streak + 0.5 * noise) * p_bands + (1.0 - p_bands);

  // Soft vertical crown fade only on soft themes; flat/pixel themes end cleanly via the geometric taper with no checkerboard.
  float softCrown = mix(1.0, 1.0 - smoothstep(0.66, 1.0, h), EDGE);
  float bodyA = fillw(dOuter, 0.26) * hasW * softCrown;
  float innerA = fillw(dInner, 0.22) * hasW;
  float coreA = fillw(dCore, 0.18) * hasW;

  // Glow decays to zero well before all four borders of the quad so it never clips.
  float quadFade = (1.0 - smoothstep(0.76, 0.96, ax)) * (1.0 - smoothstep(0.84, 0.97, abs(uv.y)));
  float glowVert = smoothstep(-0.04, 0.05, hRaw) * (1.0 - smoothstep(p_rise - 0.05, p_rise + 0.08, hRaw));
  float glowA = EDGE * p_bloom * 0.65 * halo(max(dOuter, 0.0), p_width * 0.85 + 0.12) * glowVert * step(0.008, p_width) * quadFade;

  float a = max(bodyA * mix(1.0, 0.78 + 0.22 * energy, EDGE), glowA);
  // Vivid layered light: rich c2 outer sheath, bright c0 shaft, blazing c1 core + base bloom.
  vec3 shaftRgb = mix(c2, c0, clamp(innerA * (0.6 + 0.4 * energy) + 0.25 * EDGE, 0.0, 1.0));
  float hot = clamp(coreA * (0.72 + 0.28 * p_pulse) + 0.35 * exp(-h * 5.5) * bodyA + 0.15 * energy * innerA, 0.0, 1.0);
  vec3 beamRgb = mix(shaftRgb, c1, hot);
  return vec4(beamRgb, clamp(a, 0.0, 1.0));
}`
  });
  var summonWave = defineShape({
    name: "summon-wave",
    about: "A luminous floor shockwave ring that expands outward and thins cleanly to zero with no dark ink hairline.",
    params: {
      radius: 0.5,
      width: 0.08,
      bloom: 1
    },
    glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float d = abs(r - p_radius);
  float w = p_width;
  float hasW = step(0.003, w);
  float lineA = stroke(d, w) * hasW;
  float coreA = stroke(d, w * 0.42) * hasW;
  float edgeFade = 1.0 - smoothstep(0.88, 1.0, r);
  float glowA = EDGE * p_bloom * 0.6 * halo(d, w * 3.5 + 0.04) * hasW * edgeFade;
  float a = max(lineA, glowA);
  vec3 rgb = mix(c0, c1, clamp(coreA * 0.85, 0.0, 1.0));
  return vec4(rgb, clamp(a, 0.0, 1.0));
}`
  });

  // effects/summon/magic-circle.ts
  var DURATION11 = 1.8;
  var ARRIVED = 1;
  var UP5 = Math.PI / 2;
  function make12(fx, calm) {
    const R = fx.p.radius;
    const k = Math.sqrt(fx.intensity);
    const soft = fx.look.edge > 0.2;
    const chunk = fx.look.chunk;
    const spinTurns = calm ? 0 : fx.p.spin;
    const startAngle = fx.rand.angle();
    const floorQuad = R * 1.28;
    const ringRadiusUv = 0.78;
    const starRadiusUv = ringRadiusUv * 0.62;
    const runeRadiusUv = ringRadiusUv * 0.79;
    const lineScale = fx.p.lineWidth * (soft ? 1 : 1.18 + 0.14 * chunk);
    const sigilDur = 1.72;
    const circleRot = (u) => {
      const t = u * sigilDur;
      if (spinTurns === 0) return startAngle;
      const accel = t < ARRIVED ? 0.45 * ease.in(t / ARRIVED) : 0.45 + 0.55 * ease.out((t - ARRIVED) / (sigilDur - ARRIVED));
      return startAngle + spinTurns * TAU * accel;
    };
    const chargePulse = (u) => {
      const t = u * sigilDur;
      if (t < 0.48) return 0;
      if (t < ARRIVED) {
        const p = (t - 0.48) / (ARRIVED - 0.48);
        const beat = calm ? 0.5 * p : 0.35 * (0.5 - 0.5 * Math.cos(p * TAU * 2));
        return Math.min(1, ease.in(p) * 0.85 + beat);
      }
      return Math.max(0, 1 - ease.out((t - ARRIVED) / 0.34));
    };
    const outwardWipe = (u) => {
      const t = u * sigilDur;
      if (t <= 1.1) return 0;
      return Math.min(1, ease.inOut((t - 1.1) / 0.58));
    };
    const drawRings = (u) => ease.outCubic(Math.min(1, u * sigilDur / 0.46));
    const poolCurve = (u) => {
      if (!soft) return 0;
      const t = u * sigilDur;
      const peak = 0.24;
      if (t < 0.34) return 0;
      if (t < ARRIVED) return peak * ease.in((t - 0.34) / (ARRIVED - 0.34));
      return peak * Math.max(0, 1 - ease.out((t - ARRIVED) / 0.42));
    };
    fx.shape(summonRings, {
      name: "circle",
      space: "ground",
      dur: sigilDur,
      size: floorQuad,
      color: "primary",
      color2: "core",
      color3: "secondary",
      glow: 0.78,
      p: {
        radius: ringRadiusUv,
        width: 0.025 * lineScale,
        draw: drawRings,
        rot: circleRot,
        pulse: chargePulse,
        pool: poolCurve,
        wipe: outwardWipe,
        bloom: soft ? 1 : 0
      }
    });
    const drawStar = (u) => {
      const t = u * sigilDur;
      if (t < 0.22) return 0;
      return ease.out(Math.min(1, (t - 0.22) / 0.4));
    };
    fx.shape(summonStar, {
      name: "star",
      space: "ground",
      dur: sigilDur,
      size: floorQuad,
      color: "accent",
      color2: "core",
      color3: "primary",
      glow: 0.85,
      p: {
        radius: starRadiusUv,
        points: Math.round(fx.p.points),
        width: 0.02 * lineScale,
        draw: drawStar,
        rot: circleRot,
        pulse: chargePulse,
        wipe: outwardWipe,
        bloom: soft ? 1 : 0
      }
    });
    const drawRunes = (u) => {
      const t = u * sigilDur;
      if (t < 0.34) return 0;
      return ease.out(Math.min(1, (t - 0.34) / 0.38));
    };
    fx.shape(summonRunes, {
      name: "runes",
      space: "ground",
      dur: sigilDur,
      size: floorQuad,
      color: "secondary",
      color2: "core",
      color3: "primary",
      glow: 0.85,
      p: {
        radius: runeRadiusUv,
        count: Math.round(fx.p.runes),
        width: fx.p.lineWidth * (soft ? 1.05 : 1.25),
        draw: drawRunes,
        rot: circleRot,
        pulse: chargePulse,
        wipe: outwardWipe,
        bloom: soft ? 1 : 0
      }
    });
    fx.signal("arrived", ARRIVED);
    const pillarH = fx.p.pillarHeight;
    const pillarHalfW = R * 1.02 * fx.p.pillarWidth;
    fx.shape(summonColumn, {
      name: "pillar",
      at: ARRIVED - 0.02,
      dur: 0.48,
      pos: [0, pillarH * 0.5],
      size: [pillarHalfW, pillarH / 1.76],
      color: "primary",
      color2: "core",
      color3: "secondary",
      glow: 0.9,
      p: {
        rise: ramp(0.08, 1, ease.outExpo),
        width: keys([0, 0.19], [0.14, 0.44], [0.46, 0.37], [0.88, 0.04], [1, 0]),
        bands: calm ? 0.3 : 1,
        pulse: keys([0, 1], [0.35, 0.85], [1, 0.15]),
        bloom: soft ? 1 : 0
      }
    });
    fx.shape(summonWave, {
      name: "ring",
      space: "ground",
      at: ARRIVED,
      dur: 0.42,
      size: R * 1.48,
      color: "primary",
      color2: "core",
      glow: 0.9,
      p: {
        radius: ramp(0.24, 0.9, ease.outCubic),
        width: keys([0, 0.09], [0.22, 0.075], [0.85, 0.015], [1, 0]),
        bloom: soft ? 0.9 : 0
      }
    });
    if (!calm) {
      fx.shape(burst, {
        name: "flash",
        at: ARRIVED - 0.01,
        dur: 0.24,
        pos: [0, 0.14],
        size: keys([0, R * 0.24], [0.26, R * 0.92 * k], [0.75, R * 0.62 * k], [1, 0]),
        rot: startAngle,
        color: "accent",
        color2: "core",
        alpha: soft ? fall(0.45, ease.out) : 1,
        glow: 0.95,
        p: { spikes: Math.max(6, Math.round(fx.p.points) * 2), sharp: 2.3, inner: ramp(0.32, 0.08), jitter: 0.25 }
      });
    }
    if (soft) {
      fx.shape(glow, {
        name: "flash",
        at: ARRIVED - 0.02,
        dur: 0.38,
        pos: [0, 0.35],
        size: [R * 1.15, R * 1.05],
        color: "primary",
        color2: "core",
        glow: 1,
        alpha: keys([0, 0], [0.16, calm ? 0.55 : 0.88], [1, 0]),
        p: { radius: 1, power: 2 }
      });
    }
    fx.light({
      name: "flash",
      dur: 1.65,
      pos: [0, 0.4],
      color: "primary",
      intensity: keys([0, 0], [0.28, 0.45], [0.58, 1.05], [0.62, 2.2 * k], [0.76, 0.9], [1, 0]),
      radius: R * 3.8
    });
    const riseScale = pillarH / 3.4;
    const motePaint = ["core", "primary", "accent"];
    const buildMotes = Math.max(3, Math.round(fx.p.motes * 0.35 * fx.intensity));
    const afterMotes = Math.max(5, Math.round(fx.p.motes * 0.72 * fx.intensity));
    const shrinkOut = keys([0, 0.3], [0.14, 1], [0.76, 0.85], [1, 0]);
    fx.sprites({
      name: "motes",
      sprite: "mote",
      at: 0.4,
      emit: 0.54,
      count: buildMotes,
      life: [0.42, 0.66],
      from: { shape: "ring", r: R * 0.86 },
      dir: UP5,
      spread: 0.35,
      speed: [0.35 * riseScale, 0.85 * riseScale],
      gravity: -2.4 * riseScale,
      drag: 0.4,
      orbit: calm ? 0 : spinTurns * 1.4,
      size: [0.065, 0.115],
      sizeOver: shrinkOut,
      alphaOver: fade(0.1, 0.25),
      wobble: calm ? void 0 : { amp: 0.08, freq: 1.6 },
      color: motePaint,
      glow: 1
    });
    fx.sprites({
      name: "motes",
      sprite: "mote",
      at: ARRIVED - 0.02,
      emit: 0.32,
      count: afterMotes,
      life: [0.42, 0.48],
      from: { shape: "disc", r: R * 0.94 },
      dir: UP5,
      spread: 0.42,
      speed: [0.85 * riseScale, 1.95 * riseScale],
      gravity: -3.2 * riseScale,
      drag: 0.42,
      size: [0.08, 0.14],
      sizeOver: shrinkOut,
      alphaOver: fade(0.08, 0.24),
      wobble: calm ? void 0 : { amp: 0.1, freq: 1.8 },
      color: motePaint,
      glow: 1
    });
    const sparkCount = Math.max(4, Math.round(fx.p.motes * 0.55 * fx.intensity));
    fx.sprites({
      name: "sparks",
      sprite: "spark",
      at: ARRIVED,
      emit: 0.08,
      count: sparkCount,
      life: [0.24, 0.44],
      from: { shape: "ring", r: R * 0.52 },
      dir: UP5,
      spread: 0.85,
      speed: [2.8 * riseScale, 5.4 * riseScale],
      gravity: 4.2,
      drag: 1.8,
      size: [0.05, 0.085],
      aspect: [2.4, 4.4],
      sizeOver: fall(0.35),
      alphaOver: fade(0.06, 0.28),
      color: ["core", "accent", "primary"],
      glow: 1
    });
    fx.feel({ at: ARRIVED, shake: 0.32, hitstop: 30, zoom: 0.04 });
    fx.sound("charge", { at: 0.02, volume: 0.55, pitch: 0.92 });
    fx.sound("sparkle", { at: 0.38, volume: 0.5, pitch: 1.08 });
    fx.sound("rise", { at: ARRIVED - 0.04, volume: 0.85, pitch: 1 });
    fx.sound("whoosh", { at: ARRIVED, volume: 0.65, pitch: 0.85 });
  }
  var magic_circle_default = defineEffect({
    id: "summon.magic-circle",
    title: "Summoning circle",
    category: "summon",
    kind: "glyph",
    objects: [],
    use: "A creature is summoned into the world: a floor circle scribes itself with an inner star and runes, charges up, erupts in a pillar of light on the arrived signal at 1 s, and dissolves outward. Place at the spawn point on the floor.",
    find: {
      en: ["summoning circle", "magic circle", "summon", "ritual circle", "conjure", "pentagram", "hexagram", "spawn circle", "arcane ritual"],
      zh: ["\u53EC\u5524\u9635", "\u9B54\u6CD5\u9635", "\u53EC\u5524\u6CD5\u9635", "\u4EEA\u5F0F\u6CD5\u9635", "\u53EC\u5524\u7279\u6548", "\u516D\u8292\u661F\u9635"]
    },
    events: ["spawn", "spell.cast"],
    timing: "once",
    duration: DURATION11,
    extent: 2.9,
    center: [0, 0.75],
    // At radius 2.5, pillarHeight 5.0, pillarWidth 1.7 and motes 64, the column and rising motes reach ~5.3 above y=0
    // and the ground shockwave reaches ~3.7 below y=0; from center [0, 0.75], 5.1 covers every corner.
    extentMax: 5.1,
    elemental: true,
    params: {
      radius: { default: 1.55, min: 0.75, max: 2.5, about: "Radius of the summoning circle on the floor in units; 1.55 frames a standing creature." },
      runes: { default: 12, min: 4, max: 20, about: "Number of arcane runes inscribed around the rim; rounded to a whole number." },
      points: { default: 6, min: 3, max: 8, about: "Points on the inner geometric star: 3 a triangle, 5 a pentagram, 6 a hexagram, 8 an octagram." },
      spin: { default: 0.45, min: -1.2, max: 1.2, about: "Turns the inscribed circle rotates across the ceremony; negative turns the other way, 0 holds still." },
      lineWidth: { default: 1, min: 0.55, max: 1.9, about: "Thickness of the circle rings, star chords and rim runes." },
      pillarHeight: { default: 3.3, min: 1.6, max: 5, about: "Height of the light column that erupts on arrival, in units." },
      pillarWidth: { default: 1, min: 0.45, max: 1.7, about: "Width of the erupting light column relative to the circle radius." },
      motes: { default: 30, min: 6, max: 64, about: "Number of rising motes and eruption sparks lifted from the circle." }
    },
    variants: {
      infernal: {
        about: "A demonic summoning in crimson and ember gold: a five-pointed star turning in reverse with thick lines and a wide fiery column.",
        colors: ["#ff3b1f", "#8c0d00", "#ffd24a"],
        params: { points: 5, lineWidth: 1.45, pillarWidth: 1.35, spin: -0.75 }
      },
      celestial: {
        about: "A radiant angelic arrival in gold and ivory: an eight-pointed star, eighteen runes and a tall slender beam with abundant motes.",
        colors: ["#ffd95a", "#c97b12", "#fff7d6"],
        params: { points: 8, runes: 18, pillarHeight: 4.7, pillarWidth: 0.7, motes: 48 }
      },
      necrotic: {
        about: "A slow eldritch summoning in eerie emerald: a three-pointed sigil with diamond motes and no arrival flash.",
        colors: ["#39ff7a", "#0c5c2e", "#d6ff80"],
        shapes: { mote: "diamond" },
        speed: 0.85,
        params: { points: 3, runes: 8, spin: -0.4, pillarWidth: 0.85 },
        parts: { flash: { off: true } }
      },
      compact: {
        about: "A quick, small familiar summoning: half-scale circle, four-point sigil, shorter pillar and no outer shockwave ring.",
        speed: 1.25,
        params: { radius: 0.85, runes: 6, points: 4, pillarHeight: 2.2, pillarWidth: 0.65, motes: 16 },
        parts: { ring: { off: true } }
      },
      grand: {
        about: "A massive boss summoning: wide circle with twenty runes, seven-pointed star, heavy glyphs and a towering storm of motes.",
        params: { radius: 2.1, runes: 20, points: 7, lineWidth: 1.4, pillarHeight: 4.5, pillarWidth: 1.35, motes: 52 },
        shake: 1.6
      },
      rewind: {
        about: "A failed summoning in blood red that runs backwards: the completed sigil draws back into itself and the shockwave and sparks pull inward as the cast ends.",
        colors: ["#ff3030", "#6e0d12", "#ffb3a0"],
        reverse: true,
        speed: 0.75,
        params: { lineWidth: 1.2, pillarWidth: 0.85 },
        parts: { pillar: { off: true }, flash: { off: true } }
      }
    },
    build(fx) {
      make12(fx, false);
    },
    reduced(fx) {
      make12(fx, true);
    }
  });

  // themes/neon.ts
  var neon = {
    id: "neon",
    title: "Neon",
    about: "Soft additive light, streak sparks and smooth motion. Suits dark, glowing, arcade and sci-fi games.",
    roles: {
      core: "#fff6e0",
      primary: "#3fd8ff",
      secondary: "#7a5cff",
      accent: "#ff4fd8",
      dark: "#182446",
      light: "#e8fbff",
      good: "#58f59a",
      bad: "#ff4d5e",
      gold: "#ffd54a",
      ink: "#0a0f24"
    },
    // Over a light background the light is drawn as colour, so the palette turns deep and saturated; the hot centre
    // becomes the darkest part, as ink on paper.
    onLight: {
      core: "#123a8a",
      primary: "#0a9fd6",
      secondary: "#5a3df0",
      accent: "#d4189a",
      light: "#3f7fb0",
      good: "#0e9a4c",
      bad: "#dc2238",
      gold: "#d18f00"
    },
    sprites: { spark: "streak", mote: "glow", puff: "smoke", shard: "diamond", flare: "star" },
    edge: 0.9,
    outline: 0,
    glow: 0.8,
    fps: 0,
    pixel: 0,
    chunk: 1,
    motion: { speed: 1, snap: 0.2 },
    sound: { pitch: 1.05, bright: 0.8 },
    font: { family: '"Segoe UI", "Microsoft YaHei", system-ui, sans-serif', weight: 800, outline: 0.1 },
    styles: ["neon", "synthwave", "cyberpunk", "vector", "sci-fi", "arcade", "minimal-glow"]
  };

  // elements/index.ts
  var fire = {
    id: "fire",
    title: "Fire",
    about: "Hot orange to deep red; embers drift upward.",
    roles: { core: "#fff3b0", primary: "#ff9a1f", secondary: "#ff4b14", accent: "#ffd23f", dark: "#4a1c12" },
    onLight: { core: "#c2330a", primary: "#f2730a", secondary: "#d92a0a", accent: "#e0a000" },
    lift: 1.6,
    jitter: 0.1,
    sound: { pitch: 0.9 }
  };
  var ice = {
    id: "ice",
    title: "Ice",
    about: "Pale cyan to deep blue; hard shards that sink.",
    roles: { core: "#f2fdff", primary: "#8fe6ff", secondary: "#3b9dff", accent: "#d5f7ff", dark: "#1d3a66" },
    onLight: { core: "#14509c", primary: "#2f9fe0", secondary: "#1f6fd0", accent: "#58b4ea" },
    sprites: { spark: "diamond", shard: "diamond" },
    lift: -0.8,
    jitter: 0,
    sound: { pitch: 1.35 }
  };
  var lightning = {
    id: "lightning",
    title: "Lightning",
    about: "White-violet arcs with a yellow edge; everything crackles.",
    roles: { core: "#ffffff", primary: "#c9b8ff", secondary: "#7d5cff", accent: "#fff07a", dark: "#2a1f5c" },
    onLight: { core: "#3a1fb8", primary: "#7d5cff", secondary: "#4a2fd0", accent: "#c79a00" },
    sprites: { spark: "streak" },
    lift: 0,
    jitter: 0.6,
    sound: { pitch: 1.2 }
  };
  var water = {
    id: "water",
    title: "Water",
    about: "Bright azure to deep sea blue; round drops that fall.",
    roles: { core: "#a8f4ff", primary: "#2a8cff", secondary: "#1347c8", accent: "#3fe8d8", dark: "#061a40" },
    onLight: { core: "#04245e", primary: "#0f58cc", secondary: "#08348f", accent: "#0b97ac" },
    sprites: { spark: "drop", mote: "disc", shard: "drop" },
    lift: -1.4,
    jitter: 0,
    sound: { pitch: 0.85 }
  };
  var earth = {
    id: "earth",
    title: "Earth",
    about: "Sandstone and clay browns; heavy grit and rock chips that drop fast.",
    roles: { core: "#fff0c8", primary: "#c99a5e", secondary: "#7d5230", accent: "#a3b04e", dark: "#3a2614" },
    onLight: { core: "#4a2a10", primary: "#a8682a", secondary: "#6e3f18", accent: "#6f8a22" },
    sprites: { spark: "triangle", mote: "square", shard: "triangle" },
    lift: -2.2,
    jitter: 0,
    sound: { pitch: 0.65 }
  };
  var wind = {
    id: "wind",
    title: "Wind",
    about: "Pale mint and silver gusts; light streaks that drift and hang in the air.",
    roles: { core: "#ffffff", primary: "#a8f5cc", secondary: "#4fcca6", accent: "#e9fff7", dark: "#2c5a52" },
    onLight: { core: "#1e6e5c", primary: "#3fb592", secondary: "#24886e", accent: "#7ccfb4" },
    sprites: { spark: "streak", mote: "streak" },
    lift: 0.5,
    jitter: 0,
    sound: { pitch: 1.1 }
  };
  var poison = {
    id: "poison",
    title: "Poison",
    about: "Acid green with a venom-purple edge; bubbles that rise slowly.",
    roles: { core: "#f4ffc0", primary: "#a8f02a", secondary: "#7a2fd0", accent: "#d8ff5a", dark: "#26330e" },
    onLight: { core: "#3e6e00", primary: "#6fb800", secondary: "#6a1fb8", accent: "#8fae00" },
    sprites: { spark: "disc", mote: "disc" },
    lift: 0.7,
    jitter: 0,
    sound: { pitch: 0.8 }
  };
  var holy = {
    id: "holy",
    title: "Holy",
    about: "Warm white and pale gold; radiant crosses of light that rise.",
    roles: { core: "#fffbea", primary: "#ffdc78", secondary: "#f5b82e", accent: "#fffbe8", dark: "#5a4518" },
    onLight: { core: "#8a5a00", primary: "#d9a000", secondary: "#b07800", accent: "#e8c040" },
    sprites: { spark: "cross", flare: "cross" },
    lift: 1.1,
    jitter: 0,
    sound: { pitch: 1.5 }
  };
  var shadow = {
    id: "shadow",
    title: "Shadow",
    about: "A deep violet core with a lilac rim; smoky wisps that sink and pool.",
    roles: { core: "#2a0f4a", primary: "#a585e0", secondary: "#55308a", accent: "#d6c6ff", dark: "#26143e" },
    onLight: { core: "#12061f", primary: "#4a2a7a", secondary: "#2a1048", accent: "#7a5aa8" },
    sprites: { mote: "smoke", puff: "smoke" },
    lift: -0.4,
    jitter: 0.1,
    sound: { pitch: 0.7 }
  };
  var arcane = {
    id: "arcane",
    title: "Arcane",
    about: "Hot magenta to deep violet; crystal glints that float and shimmer.",
    roles: { core: "#fff0fc", primary: "#ff5ad8", secondary: "#b01ee0", accent: "#5ae8ff", dark: "#3a0a40" },
    onLight: { core: "#7a0a8a", primary: "#d01cb0", secondary: "#7a1ad8", accent: "#0a9fc0" },
    sprites: { mote: "diamond", flare: "star" },
    lift: 0.3,
    jitter: 0.2,
    sound: { pitch: 1.3 }
  };
  var nature = {
    id: "nature",
    title: "Nature",
    about: "Fresh leaf green to deep forest; petals that flutter down.",
    roles: { core: "#f6ffd8", primary: "#6cdc4a", secondary: "#2e9a3c", accent: "#ff9ccf", dark: "#1e3a16" },
    onLight: { core: "#1f5e14", primary: "#3fa82a", secondary: "#1f7a2a", accent: "#e0559a" },
    sprites: { mote: "petal", shard: "petal" },
    lift: -0.5,
    jitter: 0,
    sound: { pitch: 1.05 }
  };
  var blood = {
    id: "blood",
    title: "Blood",
    about: "Bright crimson to near-black red; heavy drops that drip and fall.",
    roles: { core: "#ff8a8a", primary: "#d8102e", secondary: "#7a0012", accent: "#ff3a50", dark: "#3a0a0e" },
    onLight: { core: "#5a0010", primary: "#b8001e", secondary: "#7a0012", accent: "#e0203a" },
    sprites: { spark: "drop", mote: "disc", shard: "drop" },
    lift: -1.8,
    jitter: 0,
    sound: { pitch: 0.75 }
  };
  var ELEMENTS = [fire, ice, lightning, water, earth, wind, poison, holy, shadow, arcane, nature, blood];

  // hosts/lib/backdrop-probe.ts
  var WIDTH = 64;
  var HEIGHT = 40;
  var unavailable = () => null;
  function luma(r, g, b) {
    return (2126 * r + 7152 * g + 722 * b) / 1e4;
  }
  function pixelsProbe(data, width, height2, premultiplied = false) {
    return (x, y, rx, ry) => {
      const left = Math.max(0, Math.floor((x - rx) * width));
      const right = Math.min(width, Math.ceil((x + rx) * width));
      const top = Math.max(0, Math.floor((y - ry) * height2));
      const bottom = Math.min(height2, Math.ceil((y + ry) * height2));
      let total = 0;
      let weight = 0;
      for (let row = top; row < bottom; row += 1) {
        for (let col = left; col < right; col += 1) {
          const i = (row * width + col) * 4;
          const a = data[i + 3] ?? 0;
          if (!a) continue;
          total += luma(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0) * (premultiplied ? 255 : a);
          weight += a;
        }
      }
      return weight > 0 ? Math.min(1, total / (255 * weight)) : null;
    };
  }
  function through(probe, m, width = 1, height2 = 1) {
    return (x, y, rx, ry) => probe(
      (m.a * x + m.c * y + m.e) / width,
      (m.b * x + m.d * y + m.f) / height2,
      (Math.abs(m.a) * rx + Math.abs(m.c) * ry) / width,
      (Math.abs(m.b) * rx + Math.abs(m.d) * ry) / height2
    );
  }
  function inView(probe, view, bottomUp = false, sx = 1, sy = 1) {
    const k = bottomUp ? 1 : -1;
    return through(probe, {
      a: view[0] ?? 0,
      b: k * (view[1] ?? 0),
      c: view[4] ?? 0,
      d: k * (view[5] ?? 0),
      e: 1 + (view[12] ?? 0),
      f: 1 + k * (view[13] ?? 0)
    }, 2 / sx, 2 / sy);
  }
  var Snapshot = class {
    at;
    current = unavailable;
    cold({ time }) {
      return this.at === void 0 || time < this.at || time - this.at > 0.5 || this.current === unavailable;
    }
    due({ time, options }) {
      const ms = options.backdropIntervalMs ?? 200;
      const interval = Number.isFinite(ms) ? Math.max(100, Math.min(250, ms)) : 200;
      return this.at === void 0 || time < this.at || (time - this.at) * 1e3 + 1e-6 >= interval;
    }
    sample(clock, read) {
      if (this.due(clock)) {
        this.at = clock.time;
        this.current = read();
      }
      return this.current;
    }
  };
  var SceneProbe = class {
    snapshot = new Snapshot();
    sample(clock, source) {
      return this.snapshot.sample(clock, () => this.read(typeof source === "function" ? source() : source));
    }
    ctx;
    reset() {
      if (this.ctx?.canvas) {
        this.ctx.canvas.width = 0;
        this.ctx.canvas.height = 0;
      }
      this.ctx = null;
    }
    shrink(source, cpu = false) {
      try {
        if (!this.ctx) {
          const canvas = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(WIDTH, HEIGHT) : document.createElement("canvas");
          canvas.width = WIDTH;
          canvas.height = HEIGHT;
          this.ctx = canvas.getContext("2d", { willReadFrequently: cpu });
        }
        const ctx = this.ctx;
        if (!ctx) return null;
        ctx.imageSmoothingQuality = "medium";
        ctx.clearRect(0, 0, WIDTH, HEIGHT);
        ctx.drawImage(source, 0, 0, WIDTH, HEIGHT);
        return ctx;
      } catch {
        this.reset();
        return null;
      }
    }
    read(source) {
      if (!source) return unavailable;
      try {
        if (typeof ImageData !== "undefined" && source instanceof ImageData) {
          const small = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
          const nx = Math.min(8, Math.ceil(source.width / WIDTH));
          const ny = Math.min(8, Math.ceil(source.height / HEIGHT));
          const count2 = nx * ny;
          for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
              let r = 0, g = 0, b = 0, a = 0;
              for (let j = 0; j < ny; j++) {
                const row = Math.floor((y + (j + 0.5) / ny) * source.height / HEIGHT);
                for (let k = 0; k < nx; k++) {
                  const col = Math.floor((x + (k + 0.5) / nx) * source.width / WIDTH);
                  const i = (row * source.width + col) * 4;
                  const alpha = source.data[i + 3];
                  r += source.data[i] * alpha;
                  g += source.data[i + 1] * alpha;
                  b += source.data[i + 2] * alpha;
                  a += alpha;
                }
              }
              const offset = (y * WIDTH + x) * 4;
              small[offset] = r / (255 * count2);
              small[offset + 1] = g / (255 * count2);
              small[offset + 2] = b / (255 * count2);
              small[offset + 3] = a / count2;
            }
          }
          return pixelsProbe(small, WIDTH, HEIGHT, true);
        }
        const ctx = this.shrink(source, true);
        if (!ctx) return unavailable;
        return pixelsProbe(ctx.getImageData(0, 0, WIDTH, HEIGHT).data, WIDTH, HEIGHT);
      } catch {
        this.reset();
        return unavailable;
      }
    }
  };

  // core/glsl-mesh.ts
  var SAFE_NORM = `vec3 safeNorm(vec3 v, vec3 fb) { float l = dot(v, v); return l > 1e-12 ? v * inversesqrt(l) : fb; }`;
  var meshAttributes = ["aPoint", "aSmooth", "aX", "aY", "aZ"];
  function meshVertex(target) {
    return `${meshShader.header(target, "vs")}
in vec4 aPoint; in vec4 aSmooth; in vec4 aX; in vec4 aY; in vec4 aZ;
out vec3 vWorld; out vec3 vSmooth; out vec3 vLocal; out vec3 vfxClipH;
${SAFE_NORM}
void main() {
  mat3 basis = mat3(aX.xyz, aY.xyz, aZ.xyz);
  vLocal = aPoint.xyz;
  vWorld = basis * vLocal + vec3(aX.w, aY.w, aZ.w);
  vSmooth = safeNorm(basis * (aSmooth.xyz / max(vec3(dot(aX.xyz,aX.xyz), dot(aY.xyz,aY.xyz), dot(aZ.xyz,aZ.xyz)), vec3(1e-12))), vec3(0.0, 0.0, 1.0));
  vfxClipH = vec3(vWorld.xy, 1.0);
  gl_Position = VFX_VIEWPROJ * vec4(vWorld, 1.0);
  ${(FIXED_TARGET ?? target) === "gl2" ? "gl_Position.z = 0.0;" : ""}
}`;
  }
  function meshFragment(target) {
    return `${meshShader.header(target, "fs")}
in vec3 vWorld; in vec3 vSmooth; in vec3 vLocal;
${meshShader.COMMON_FS}
uniform vec4 uMesh[12];
${SAFE_NORM}
void main() {
  vec3 eye = ${(FIXED_TARGET ?? target) === "gl2" ? "vec3(0.0,0.0,1.0)" : "isOrthographic ? vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]) : safeNorm(cameraPosition - vWorld, vec3(0.0,0.0,1.0))"};
  vec3 face = safeNorm(cross(dFdx(vWorld), dFdy(vWorld)), eye);
  face *= dot(face,eye) < 0.0 ? -1.0 : 1.0;
  vec3 smoothN = safeNorm(vSmooth, face);
  bool back = dot(face, smoothN) < 0.0;
  if (back) smoothN = -smoothN;
  float facing = dot(smoothN, eye);
  float edge = 1.0 - abs(facing);
  float rim = edge * edge * uMesh[2].w;
  float flatness = 1.0 - smoothstep(0.04,0.65,uStyle.y);
  vec3 n = safeNorm(mix(smoothN, face, 0.32 + 0.68 * flatness), face);
  float key = clamp(0.38 + 0.62 * dot(n, normalize(vec3(-0.48,0.72,0.55))),0.0,1.0);
  vec3 fill = vec3(0.0);
  for (int i=0; i<4; i++) {
    vec4 light = uMesh[4+i*2];
    vec3 delta = light.xyz - vWorld;
    float d = max(length(delta),0.00001);
    float atten = max(0.0,1.0-d/max(light.w,0.00001));
    fill += uMesh[5+i*2].rgb * (atten * atten * (0.25 + 0.75 * max(0.0,dot(n,delta/d))));
  }
  key = mix(key, floor(key*3.99)/3.0, flatness);
  vec3 rgb = mix(uMesh[1].rgb * 0.47, uMesh[0].rgb, key);
  rgb += rgb * min(fill,vec3(1.5)) + uMesh[2].rgb * rim;
  float a = uMesh[0].w * vfxClip();
  float add = uMesh[1].w;
  float threshold = uMesh[3].x;
  float outline = uStyle.z * 1.6 + min(fwidth(facing),0.4) * 0.55;
  float ink = 1.0-smoothstep(outline,outline+0.045,abs(facing));
  if (threshold > 0.0) {
    vec2 uv = pixelUv(vLocal.xy * 4.7 + vLocal.z * vec2(2.3,-3.8)) + uMesh[3].z * 18.0;
    vec2 yz = pixelUv(vLocal.zy * 6.3 - vLocal.x * vec2(3.1,1.7)) - uMesh[3].z * 9.0;
    float noise = mix(fbm(uv + vec2(0.7,-1.3) * uMesh[3].y), fbm(yz + vec2(-1.5,0.6) * uMesh[3].y), 0.45);
    float d = noise - threshold;
    float width = mix(0.08,0.001,flatness);
    a *= smoothstep(-width,width,d);
    rgb += uMesh[2].rgb * (1.0-smoothstep(0.0,0.065,abs(d)));
    ink = max(ink, 1.0-smoothstep(0.0,0.035,abs(d)));
  }
  ink *= step(0.001,uStyle.z);
  rgb = mix(rgb,uInk.rgb,ink);
  add *= 1.0-ink;
  if (uStyle.x > 0.5) rgb = floor(rgb*5.0+0.5)/5.0;
  a = pixelAlpha(a);
  if (a < 0.002 || (uMesh[3].w > 0.5 && back)) discard;
  ${meshShader.emit(target)}
}`;
  }
  function meshUniforms(frame, item, data) {
    data.fill(0);
    data.set(item.colors[0]);
    data[3] = item.alpha;
    data.set(item.colors[1], 4);
    data[7] = item.add;
    data.set(item.colors[2], 8);
    data[11] = item.rim;
    data[12] = item.erode;
    data[13] = item.age;
    data[14] = item.seed;
    data[15] = item.geometry === "cracks" ? 0 : 1;
    for (let i = 0; i < Math.min(4, item.lightCount); i++) {
      const l = frame.lights[item.firstLight + i];
      if (!l) break;
      const o = 16 + i * 8;
      data[o] = l.x;
      data[o + 1] = l.y;
      data[o + 2] = l.z;
      data[o + 3] = l.radius;
      data[o + 4] = l.r * l.intensity;
      data[o + 5] = l.g * l.intensity;
      data[o + 6] = l.b * l.intensity;
    }
  }

  // render/gl2/mesh.ts
  function meshBuffers(gl) {
    const buffers = /* @__PURE__ */ new Map();
    let uploaded;
    let transforms = gl.createBuffer();
    const data = new Float32Array(48);
    const zero = new Float32Array(12);
    function bind(kind, instances) {
      if (gl.isContextLost()) return 0;
      transforms ??= gl.createBuffer();
      if (!transforms) return 0;
      const key = typeof kind === "string" ? kind : "silhouette";
      const vertices = meshGeometry(kind, true);
      const cached = buffers.get(key);
      if (!cached) {
        const vao = gl.createVertexArray(), points = gl.createBuffer();
        if (!vao || !points) {
          if (vao) gl.deleteVertexArray(vao);
          if (points) gl.deleteBuffer(points);
          return 0;
        }
        buffers.set(key, { vao, points });
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, points);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, key === "silhouette" ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        if (key === "silhouette") uploaded = vertices;
        for (let i = 0; i < 2; i++) {
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, transforms);
        for (let i = 0; i < 3; i++) {
          gl.enableVertexAttribArray(i + 2);
          gl.vertexAttribPointer(i + 2, 4, gl.FLOAT, false, 48, i * 16);
          gl.vertexAttribDivisor(i + 2, 1);
        }
      } else {
        gl.bindVertexArray(cached.vao);
        if (key === "silhouette" && uploaded !== vertices) {
          gl.bindBuffer(gl.ARRAY_BUFFER, cached.points);
          gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
          uploaded = vertices;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, transforms);
      }
      gl.bufferData(gl.ARRAY_BUFFER, instances, gl.DYNAMIC_DRAW);
      return vertices.length / 6;
    }
    return {
      draw(frame, item, location) {
        const count2 = bind(item.geometry, item.instances);
        if (!count2) return;
        meshUniforms(frame, item, data);
        gl.uniform4fv(location, data);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, count2, item.count);
      },
      prime() {
        if (!bind("shards", zero)) return;
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1);
      },
      dispose() {
        for (const { vao, points } of buffers.values()) {
          gl.deleteVertexArray(vao);
          gl.deleteBuffer(points);
        }
        buffers.clear();
        if (transforms) gl.deleteBuffer(transforms);
        transforms = null;
        uploaded = void 0;
      }
    };
  }

  // core/sheet-uniforms.ts
  var SHEET_FLOATS = (5 + 2 * MAX_SHEET_LIGHTS) * 4;
  var NO_PANEL = { sheetLightLimit: 0 };
  function asSheet(pic) {
    return "palette" in pic && "columns" in pic && "rows" in pic ? pic : null;
  }
  function sheetUniforms(out, pic, lights, frame) {
    out.fill(0);
    const sheet = asSheet(pic);
    if (!sheet) return null;
    out[0] = sheet.columns;
    out[1] = sheet.rows;
    out[2] = sheet.loop ? sheet.frames : -sheet.frames;
    if (!sheet.matter) return null;
    out[3] = 1;
    const { secondary, primary, accent, core } = sheet.palette;
    out.set(secondary, 4);
    out.set(primary, 8);
    out.set(accent, 12);
    out.set(core, 16);
    const panel = frame?.sheetLightLimit === 0 ? null : sheet.sixWay;
    const cap2 = Math.max(1, Math.min(MAX_SHEET_LIGHTS, Math.floor(frame?.sheetLightLimit || 4)));
    const end = 20 + cap2 * 8;
    const scene = panel && frame?.sheetLights;
    let i = 20;
    for (let j = 0; j < lights.length + (scene?.length ?? 0); j++) {
      const l = j < lights.length ? lights[j] : scene[j - lights.length];
      if (reducedLights.has(l) || !(l.radius > 0 && l.intensity > 0)) continue;
      if (i === end) {
        let slot = 20;
        for (let k = 28; k < end; k += 8) if (out[k + 7] <= out[slot + 7]) slot = k;
        if (Math.fround(l.intensity) <= out[slot + 7]) continue;
        out.copyWithin(slot, slot + 8, end);
        i -= 8;
      }
      out[i++] = l.x;
      out[i++] = l.y;
      out[i++] = l.z;
      out[i++] = l.radius;
      out[i++] = l.r;
      out[i++] = l.g;
      out[i++] = l.b;
      out[i++] = l.intensity;
    }
    out[7] = (i - 20) / 8;
    return i > 20 && panel ? panel : null;
  }

  // render/gl2/renderer.ts
  var LIGHT_PROGRAMS = 4;
  var LIGHT_LEVELS = 6;
  var LIGHT_GAIN = 3;
  var LIGHT_BLOOM = 0.5;
  var LIGHT_THRESHOLD = 1;
  var LIGHT_KNEE = 1.2;
  var LIGHT_SHOULDER = 0.62;
  var LIGHT_UNDER = 0.04;
  var NO_COLOUR = new Float32Array(4);
  var MARK_ATTRIBS = ["a0", "a1", "a2", "a3", "a4"];
  var RIBBON_ATTRIBS = ["b0", "b1", "b2"];
  var NO_ATTRIBS = [];
  var WARM_SLICE = 4;
  var WARM_POLL = 4;
  var WARM_AHEAD = 32;
  var COMPLETION_STATUS = 37297;
  function setLinearClamp(gl) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function recipe(use) {
    if (use.kind === "shape" && use.shape) {
      if (use.shape.warp) return [quadVertex("gl2"), warpFragment(use.shape), NO_ATTRIBS];
      return [quadVertex("gl2"), withDefine(shapeFragment("gl2", use.shape), blendDefine(use.blend)), NO_ATTRIBS];
    }
    const d = blendDefine(use.blend);
    if (use.kind === "mesh") return [meshVertex("gl2"), withDefine(meshFragment("gl2"), d), meshAttributes];
    if (use.kind === "ribbon") return [ribbonVertex("gl2"), withDefine(ribbonFragment("gl2"), d), RIBBON_ATTRIBS];
    if (use.kind === "text") return [quadVertex("gl2"), withDefine(textFragment("gl2"), d), NO_ATTRIBS];
    if (use.kind === "field") return [fieldVertex("gl2", false, use.spatial), withDefine(marksFragment("gl2"), d), NO_ATTRIBS];
    return [marksVertex("gl2"), withDefine(marksFragment("gl2"), d), MARK_ATTRIBS];
  }
  var now = () => typeof performance === "object" ? performance.now() : Date.now();
  var TEXT_PX = 64;
  var TEXT_CACHE = 96;
  var PICTURE_CACHE = 64;
  var blendOf = (item) => item.blend === "multiply" ? 1 : item.blend === "screen" ? 2 : 0;
  function withUnpack(gl, opts, fn) {
    const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    const premul = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
    const buffer = gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
    const rowLength = gl.getParameter(gl.UNPACK_ROW_LENGTH);
    const skipRows = gl.getParameter(gl.UNPACK_SKIP_ROWS);
    const skipPixels = gl.getParameter(gl.UNPACK_SKIP_PIXELS);
    const alignment = gl.getParameter(gl.UNPACK_ALIGNMENT);
    const conversion = gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL);
    const targetConversion = opts.colorspace ?? gl.NONE;
    try {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, opts.flip ?? false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, opts.premul ?? false);
      if (buffer) gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
      if (rowLength) gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      if (skipRows) gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      if (skipPixels) gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      if (typeof alignment === "number" && alignment !== 4) gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      if (typeof conversion === "number" && conversion !== targetConversion) {
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, targetConversion);
      }
      return fn();
    } finally {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
      if (buffer) gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, buffer);
      if (rowLength) gl.pixelStorei(gl.UNPACK_ROW_LENGTH, rowLength);
      if (skipRows) gl.pixelStorei(gl.UNPACK_SKIP_ROWS, skipRows);
      if (skipPixels) gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, skipPixels);
      if (typeof alignment === "number" && alignment !== 4) gl.pixelStorei(gl.UNPACK_ALIGNMENT, alignment);
      if (typeof conversion === "number" && conversion !== targetConversion) {
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, conversion);
      }
    }
  }
  function createGl2Renderer(gl) {
    const programs = /* @__PURE__ */ new Map();
    const pending2 = /* @__PURE__ */ new Map();
    const parallel = gl.getExtension("KHR_parallel_shader_compile") !== null;
    let calls = 0;
    let disposed = false;
    const compileShader = (type, source) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const linkProgram = (vs, fs, attribs) => {
      const v = compileShader(gl.VERTEX_SHADER, vs);
      const f = compileShader(gl.FRAGMENT_SHADER, fs);
      const program = v && f ? gl.createProgram() : null;
      if (program && v && f) {
        gl.attachShader(program, v);
        gl.attachShader(program, f);
        attribs?.forEach((name, i) => gl.bindAttribLocation(program, i, name));
        gl.linkProgram(program);
      }
      return { program, v, f };
    };
    const deletePending = (p) => {
      if (p.v) gl.deleteShader(p.v);
      if (p.f) gl.deleteShader(p.f);
      if (p.program) gl.deleteProgram(p.program);
    };
    const begin = (key, use) => {
      const [vs, fs, attribs] = recipe(use);
      const p = { key, use, ...linkProgram(vs, fs, attribs) };
      pending2.set(key, p);
      return p;
    };
    const finish = (p) => {
      pending2.delete(p.key);
      let result = null;
      if (p.program && p.v && p.f) {
        if (gl.getProgramParameter(p.program, gl.LINK_STATUS)) {
          result = {
            program: p.program,
            pass: -1,
            style: [NaN, NaN, NaN, NaN],
            ink: [NaN, NaN, NaN],
            clip: void 0,
            clipPass: -1,
            maskUnit: false,
            drawn: false,
            light: [0, 0]
          };
        } else if (!gl.isContextLost()) {
          const stage = !gl.getShaderParameter(p.v, gl.COMPILE_STATUS) ? p.v : !gl.getShaderParameter(p.f, gl.COMPILE_STATUS) ? p.f : null;
          if (stage) console.error(`OpenVFX: shader "${p.key}" failed to compile:
${gl.getShaderInfoLog(stage) ?? ""}`);
          else console.error(`OpenVFX: program "${p.key}" failed to link:
${gl.getProgramInfoLog(p.program) ?? ""}`);
        }
      }
      if (p.v) gl.deleteShader(p.v);
      if (p.f) gl.deleteShader(p.f);
      if (!result && p.program) gl.deleteProgram(p.program);
      if (result || !gl.isContextLost()) programs.set(p.key, result);
      return result;
    };
    const compile = (use) => {
      const key = programKey(use);
      const cached = programs.get(key);
      if (cached !== void 0) return cached;
      return finish(pending2.get(key) ?? begin(key, use));
    };
    let meshes;
    const unprimed = [];
    const zeros = new Float32Array(Math.max(MARK_FLOATS, 3 * RIBBON_FLOATS));
    const warm = (uses) => {
      const started = now();
      const report = { asked: 0, built: 0, failed: [], parallel, ms: 0 };
      const list = uses[Symbol.iterator]();
      const asked = /* @__PURE__ */ new Set();
      const mine = [];
      const shared = /* @__PURE__ */ new Set();
      const limit3 = parallel ? WARM_AHEAD : 1;
      let listed = false;
      return new Promise((resolve) => {
        const done = () => {
          report.ms = now() - started;
          resolve(report);
        };
        const step = () => {
          if (disposed) {
            done();
            return;
          }
          if (gl.isContextLost()) {
            report.lost = true;
            console.warn(`OpenVFX: the WebGL context was lost while the shaders were warming up, after ${report.asked} of them were asked for${mine.length > 0 ? ` (being built then: ${mine.map((p) => p.key).join(", ")})` : ""}.`);
            done();
            return;
          }
          for (let i = 0; i < mine.length; i += 1) {
            const p = mine[i];
            if (!p) continue;
            const taken = pending2.get(p.key) !== p;
            if (!taken && parallel && p.program && !gl.getProgramParameter(p.program, COMPLETION_STATUS)) continue;
            const result = taken ? programs.get(p.key) : finish(p);
            if (result) {
              report.built += 1;
              if (!result.drawn) unprimed.push({ use: p.use, program: result });
            } else report.failed.push(p.key);
            mine.splice(i, 1);
            i -= 1;
          }
          for (const key of shared) {
            if (pending2.has(key)) continue;
            if (!programs.get(key)) report.failed.push(key);
            shared.delete(key);
          }
          const until = now() + WARM_SLICE;
          while (!listed && pending2.size < limit3 && now() < until) {
            let next;
            try {
              next = list.next();
            } catch (error) {
              console.warn(`OpenVFX: the list of programs to warm up stopped early: ${error instanceof Error ? error.message : String(error)}`);
              next = { done: true, value: void 0 };
            }
            if (disposed) {
              done();
              return;
            }
            if (next.done) {
              listed = true;
              break;
            }
            const key = programKey(next.value);
            if (asked.has(key)) continue;
            asked.add(key);
            report.asked += 1;
            if (programs.has(key)) {
              if (!programs.get(key)) report.failed.push(key);
              continue;
            }
            if (pending2.has(key)) {
              shared.add(key);
              continue;
            }
            mine.push(begin(key, next.value));
            if (!parallel) break;
          }
          if (listed && mine.length === 0 && shared.size === 0) done();
          else setTimeout(step, parallel && (listed || pending2.size >= limit3) ? WARM_POLL : 0);
        };
        setTimeout(step, 0);
      });
    };
    const loc = (p, name) => gl.getUniformLocation(p.program, name);
    const marksVao = gl.createVertexArray();
    const marksBuffer = gl.createBuffer();
    const ribbonVao = gl.createVertexArray();
    const ribbonBuffer = gl.createBuffer();
    const quadVao = gl.createVertexArray();
    let lastMarksFirst = -1;
    gl.bindVertexArray(marksVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, marksBuffer);
    for (let i = 0; i < 5; i += 1) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuffer);
    for (let i = 0; i < 3; i += 1) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, RIBBON_FLOATS * 4, i * 16);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    let textCanvas = null;
    let textCtx = null;
    const texts = /* @__PURE__ */ new Map();
    const textTexture = (item) => {
      const key = `${item.family}|${item.weight}|${item.outline}|${item.text}`;
      const hit = texts.get(key);
      if (hit) {
        texts.delete(key);
        texts.set(key, hit);
        return hit;
      }
      if (!textCanvas) {
        textCanvas = document.createElement("canvas");
        textCtx = textCanvas.getContext("2d");
      }
      const canvas = textCanvas;
      const ctx = textCtx;
      if (!ctx) return null;
      const font = `${item.weight} ${TEXT_PX}px ${item.family}`;
      ctx.font = font;
      const pad = Math.ceil(TEXT_PX * (0.2 + item.outline));
      const tw = Math.max(4, Math.ceil(ctx.measureText(item.text).width) + pad * 2);
      const th = Math.ceil(TEXT_PX * 1.3) + pad * 2;
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      } else {
        ctx.clearRect(0, 0, tw, th);
      }
      ctx.font = font;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      if (item.outline > 0) {
        ctx.lineWidth = TEXT_PX * item.outline * 2;
        ctx.strokeStyle = "#000";
        ctx.strokeText(item.text, tw / 2, th / 2);
      }
      ctx.fillStyle = "#fff";
      ctx.fillText(item.text, tw / 2, th / 2);
      const texture = gl.createTexture();
      if (!texture) return null;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      withUnpack(gl, { flip: false, premul: false }, () => {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      });
      setLinearClamp(gl);
      const made = { texture, aspect: tw / th };
      texts.set(key, made);
      if (texts.size > TEXT_CACHE) {
        const oldest = texts.keys().next().value;
        const old = oldest === void 0 ? void 0 : texts.get(oldest);
        if (old && oldest !== void 0) {
          gl.deleteTexture(old.texture);
          texts.delete(oldest);
        }
      }
      return made;
    };
    const pictures = /* @__PURE__ */ new Map();
    const refused = /* @__PURE__ */ new WeakSet();
    const pictureTexture = (picture) => {
      const image = picture.image;
      if (typeof image !== "object" || image === null || refused.has(image)) return null;
      const hit = pictures.get(image);
      if (hit) {
        pictures.delete(image);
        pictures.set(image, hit);
        return hit;
      }
      const size = pictureSize(image);
      const texture = size ? gl.createTexture() : null;
      if (!size || !texture) return null;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      let ok = true;
      try {
        withUnpack(gl, { flip: false, premul: true, colorspace: gl.NONE }, () => {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        });
      } catch (error) {
        ok = false;
        refused.add(image);
        const why = error instanceof Error ? error.message : String(error);
        console.warn(`OpenVFX: a picture could not be made into a texture and is skipped: ${why}`);
      }
      if (!ok) {
        gl.deleteTexture(texture);
        return null;
      }
      setLinearClamp(gl);
      const made = { texture, size };
      pictures.set(image, made);
      if (pictures.size > PICTURE_CACHE) {
        const oldest = pictures.keys().next().value;
        const old = oldest === void 0 ? void 0 : pictures.get(oldest);
        if (old && oldest !== void 0) {
          gl.deleteTexture(old.texture);
          pictures.delete(oldest);
        }
      }
      return made;
    };
    let pass = 0;
    let blendNow = 0;
    let lightPass = 0;
    let lightGain = 0;
    const clipValues = new Float32Array(12);
    const planeValues = new Float32Array(9);
    const sheet = new Float32Array(SHEET_FLOATS);
    const uvValues = new Float32Array(4);
    const savedUnitTex = [void 0, void 0, void 0];
    const savedUnitSampler = [null, null, null];
    const saveTextureUnit = (unit2, isolate) => {
      gl.activeTexture(gl.TEXTURE0 + unit2);
      if (isolate && savedUnitTex[unit2 - 1] === void 0) {
        savedUnitTex[unit2 - 1] = gl.getParameter(gl.TEXTURE_BINDING_2D);
        savedUnitSampler[unit2 - 1] = gl.getParameter(gl.SAMPLER_BINDING);
        gl.bindSampler(unit2, null);
      }
    };
    const restoreTextureUnits = () => {
      for (let u = 3; u >= 1; u -= 1) {
        const tex = savedUnitTex[u - 1];
        if (tex !== void 0) {
          gl.activeTexture(gl.TEXTURE0 + u);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.bindSampler(u, savedUnitSampler[u - 1] ?? null);
          savedUnitTex[u - 1] = void 0;
          savedUnitSampler[u - 1] = null;
        }
      }
    };
    const paths = /* @__PURE__ */ new Map();
    const bindPath = (path, isolate) => {
      saveTextureUnit(3, isolate);
      let texture = paths.get(path);
      if (!texture) {
        const created = gl.createTexture();
        if (!created) {
          gl.activeTexture(gl.TEXTURE0);
          return;
        }
        texture = created;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        withUnpack(gl, { flip: false, premul: false }, () => {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, path.samples, path.particles * path.takes, 0, gl.RGBA, gl.UNSIGNED_BYTE, path.bytes);
        });
        paths.set(path, texture);
      } else gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.activeTexture(gl.TEXTURE0);
    };
    const useExtras = (p, item, o, warp) => {
      const clip = item.clip ?? null;
      const mask = clip?.mask ? pictureTexture(clip.mask) : null;
      if (clip?.mask && !mask) return false;
      const blend = warp ? 0 : blendOf(item);
      if (blend !== blendNow) {
        if (blend === 1) gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        else if (blend === 2) gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        blendNow = blend;
      }
      if (p.clip !== clip || clip !== null && p.clipPass !== pass) {
        clipUniforms(clip ?? void 0, mask ? mask.size : null, o.viewProj, clipValues);
        if (p.uClipA === void 0) {
          p.uClipA = loc(p, "uClipA");
          p.uClipB = loc(p, "uClipB");
          p.uClipUv = loc(p, "uClipUv");
        }
        gl.uniform4f(p.uClipA, clipValues[0], clipValues[1], clipValues[2], clipValues[3]);
        gl.uniform4f(p.uClipB, clipValues[4], clipValues[5], clipValues[6], clipValues[7]);
        gl.uniform4f(p.uClipUv, clipValues[8], clipValues[9], clipValues[10], clipValues[11]);
        p.clip = clip;
        p.clipPass = pass;
      }
      if (clip && item.kind === "shape" && item.screen) {
        screenToPlane(o.viewProj, item.pos[2], planeValues);
        if (p.uClipM === void 0) p.uClipM = loc(p, "uClipM");
        gl.uniformMatrix3fv(p.uClipM, false, planeValues);
      }
      if (mask) {
        if (!p.maskUnit) {
          if (p.uClipMask === void 0) p.uClipMask = loc(p, "uClipMask");
          gl.uniform1i(p.uClipMask, 1);
          p.maskUnit = true;
        }
        saveTextureUnit(1, o.isolate);
        gl.bindTexture(gl.TEXTURE_2D, mask.texture);
        gl.activeTexture(gl.TEXTURE0);
      }
      return true;
    };
    const useProgram = (p, frame, o, art) => {
      gl.useProgram(p.program);
      if (p.pass !== pass) {
        if (p.uViewProj === void 0) p.uViewProj = loc(p, "uViewProj");
        gl.uniformMatrix4fv(p.uViewProj, false, o.viewProj);
        p.pass = pass;
      }
      const x = (art ? art.pixel : frame.style[0]) * (o.pixelRatio ?? 1);
      const y = art ? art.edge : frame.style[1];
      const z = art ? art.outline : frame.style[2];
      const s = p.style;
      if (s[0] !== x || s[1] !== y || s[2] !== z || s[3] !== o.height) {
        s[0] = x;
        s[1] = y;
        s[2] = z;
        s[3] = o.height;
        if (p.uStyle === void 0) p.uStyle = loc(p, "uStyle");
        gl.uniform4f(p.uStyle, x, y, z, o.height);
      }
      const ink = art ? art.ink : frame.ink;
      const k = p.ink;
      if (k[0] !== ink[0] || k[1] !== ink[1] || k[2] !== ink[2]) {
        k[0] = ink[0];
        k[1] = ink[1];
        k[2] = ink[2];
        if (p.uInk === void 0) p.uInk = loc(p, "uInk");
        gl.uniform4f(p.uInk, ink[0], ink[1], ink[2], 1);
      }
      const l = p.light;
      if (l[0] !== lightPass || l[1] !== lightGain) {
        l[0] = lightPass;
        l[1] = lightGain;
        if (p.uLight === void 0) p.uLight = loc(p, "uLight");
        gl.uniform4f(p.uLight, lightPass, lightGain, 0, 0);
      }
    };
    let drewUnprimed = false;
    const markDrawn = (p) => {
      if (!p.drawn) {
        p.drawn = true;
        drewUnprimed = true;
      }
    };
    const drawShape = (item, frame, o) => {
      const warp = item.def.warp === true;
      if (warp && (!o.scene || lightPass === 2)) return;
      const p = compile({ kind: "shape", shape: item.def, blend: item.blend });
      if (!p) return;
      useProgram(p, frame, o, item.art);
      if (!useExtras(p, item, o, warp)) return;
      if (p.uPos === void 0) {
        p.uPos = loc(p, "uPos");
        p.uU = loc(p, "uU");
        p.uV = loc(p, "uV");
        p.uP0 = loc(p, "uP0");
        p.uP1 = loc(p, "uP1");
        p.uP2 = loc(p, "uP2");
        p.uP3 = loc(p, "uP3");
        p.uC0 = loc(p, "uC0");
        p.uC1 = loc(p, "uC1");
        p.uC2 = loc(p, "uC2");
        p.uT = loc(p, "uT");
        p.uQ = loc(p, "uQ");
      }
      let ax = 0;
      let ay = 0;
      let unit2 = item.c[11] ?? 0;
      if (item.screen) {
        const m = o.viewProj;
        const w = Math.abs((m[3] ?? 0) * item.pos[0] + (m[7] ?? 0) * item.pos[1] + (m[11] ?? 0) * item.pos[2] + (m[15] ?? 1)) || 1;
        unit2 = (item.unit ?? 0) * Math.hypot(m[1] ?? 0, m[5] ?? 0, m[9] ?? 0) / w;
        gl.uniform4f(p.uPos, 0, 0, 0, 1);
        gl.uniform3f(p.uU, 1, 0, 0);
        gl.uniform3f(p.uV, 0, 1, 0);
        if (item.anchor) {
          const [x, y, z] = item.anchor;
          const aw = (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 1) || 1;
          ax = ((m[0] ?? 0) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0)) / aw;
          ay = ((m[1] ?? 0) * x + (m[5] ?? 0) * y + (m[9] ?? 0) * z + (m[13] ?? 0)) / aw;
        }
      } else {
        gl.uniform4f(p.uPos, item.pos[0], item.pos[1], item.pos[2], 0);
        gl.uniform3f(p.uU, item.u[0], item.u[1], item.u[2]);
        gl.uniform3f(p.uV, item.v[0], item.v[1], item.v[2]);
      }
      const ip = item.p;
      const ic = item.c;
      gl.uniform4f(p.uP0, ip[0], ip[1], ip[2], ip[3]);
      gl.uniform4f(p.uP1, ip[4], ip[5], ip[6], ip[7]);
      gl.uniform4f(p.uP2, ip[8], ip[9], ip[10], ip[11]);
      gl.uniform4f(p.uP3, ip[12], ip[13], ip[14], ip[15]);
      gl.uniform4f(p.uC0, ic[0], ic[1], ic[2], ic[3]);
      gl.uniform4f(p.uC1, ic[4], ic[5], ic[6], ic[7]);
      gl.uniform4f(p.uC2, ic[8] ?? 0, ic[9] ?? 0, ic[10] ?? 0, unit2);
      gl.uniform4f(p.uT, item.t[0], item.t[1], item.t[2], item.t[3]);
      gl.uniform4f(p.uQ, item.add, item.screen ? o.width / Math.max(1, o.height) : item.aspect, ax, ay);
      if (warp && o.scene) {
        if (p.uScene === void 0) {
          p.uScene = loc(p, "uScene");
          p.uViewport = loc(p, "uViewport");
        }
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, o.scene);
        gl.uniform1i(p.uScene, 0);
        gl.uniform2f(p.uViewport, o.width, o.height);
      }
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      markDrawn(p);
      calls += 1;
    };
    const drawText = (item, frame, o) => {
      const tex = textTexture(item);
      const p = compile({ kind: "text", blend: item.blend });
      if (!tex || !p) return;
      useProgram(p, frame, o, item.art);
      if (!useExtras(p, item, o, false)) return;
      if (p.uPos === void 0) {
        p.uPos = loc(p, "uPos");
        p.uU = loc(p, "uU");
        p.uV = loc(p, "uV");
        p.uTint = loc(p, "uTint");
        p.uTex = loc(p, "uTex");
      }
      const k = tex.aspect * 1.3;
      gl.uniform4f(p.uPos, item.pos[0], item.pos[1], item.pos[2], 0);
      gl.uniform3f(p.uU, item.u[0] * k, item.u[1] * k, item.u[2] * k);
      gl.uniform3f(p.uV, item.v[0] * 1.3, item.v[1] * 1.3, item.v[2] * 1.3);
      gl.uniform4f(p.uTint, item.rgba[0], item.rgba[1], item.rgba[2], item.rgba[3]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex.texture);
      gl.uniform1i(p.uTex, 0);
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      markDrawn(p);
      calls += 1;
    };
    const prime = (marks, verts) => {
      let next = unprimed.shift();
      while (next && next.program.drawn) next = unprimed.shift();
      if (!next) return;
      const { use, program: p } = next;
      p.drawn = true;
      gl.useProgram(p.program);
      const warp = use.kind === "shape" && use.shape?.warp === true;
      const blend = warp ? 0 : use.blend === "multiply" ? 1 : use.blend === "screen" ? 2 : 0;
      if (blend === 1) gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else if (blend === 2) gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (use.kind === "field") {
        gl.bindVertexArray(quadVao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 1);
      } else if (use.kind === "marks") {
        gl.bindVertexArray(marksVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, marksBuffer);
        if (marks < 1) gl.bufferData(gl.ARRAY_BUFFER, zeros, gl.DYNAMIC_DRAW, 0, MARK_FLOATS);
        if (lastMarksFirst !== 0) {
          for (let i = 0; i < 5; i += 1) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, MARK_FLOATS * 4, i * 16);
          lastMarksFirst = 0;
        }
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 1);
      } else if (use.kind === "mesh") {
        (meshes ??= meshBuffers(gl)).prime();
      } else if (use.kind === "ribbon") {
        gl.bindVertexArray(ribbonVao);
        if (verts < 3) {
          gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, zeros.subarray(0, 3 * RIBBON_FLOATS), gl.DYNAMIC_DRAW);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        if (use.kind === "text" && use.font && typeof document === "object") {
          textTexture({ kind: "text", text: "0", ...use.font, pos: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], rgba: [1, 1, 1, 1] });
        }
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      if (blend !== 0) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };
    let light;
    let lit = false;
    let pendingLight = null;
    let lightWarmPromise = null;
    const beginLightPrograms = () => [
      linkProgram(LIGHT_VERTEX, LIGHT_FRAGMENTS.bright),
      linkProgram(LIGHT_VERTEX, LIGHT_FRAGMENTS.down),
      linkProgram(LIGHT_VERTEX, LIGHT_FRAGMENTS.up),
      linkProgram(LIGHT_VERTEX, LIGHT_FRAGMENTS.out)
    ];
    const finishLightProgram = (p) => {
      const ok = p.program !== null && gl.getProgramParameter(p.program, gl.LINK_STATUS);
      if (p.program && !ok && !gl.isContextLost()) {
        console.warn(`OpenVFX: the light path is off, one of its programs did not build:
${p.f && gl.getShaderInfoLog(p.f) || gl.getProgramInfoLog(p.program) || ""}`);
      }
      if (p.v) gl.deleteShader(p.v);
      if (p.f) gl.deleteShader(p.f);
      if (!p.program || !ok) {
        if (p.program) gl.deleteProgram(p.program);
        return null;
      }
      return {
        program: p.program,
        tex: gl.getUniformLocation(p.program, "uTex"),
        texel: gl.getUniformLocation(p.program, "uTexel"),
        k: gl.getUniformLocation(p.program, "uK"),
        bloom: gl.getUniformLocation(p.program, "uBloom")
      };
    };
    const canFloatTarget = () => !gl.isContextLost() && (!!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float"));
    const finalizeLight = (items) => {
      pendingLight = null;
      const built = items.map(finishLightProgram);
      const [bright, down, up2, out] = built;
      if (!bright || !down || !up2 || !out) {
        for (const p of built) if (p) gl.deleteProgram(p.program);
        return gl.isContextLost() ? null : light = null;
      }
      return light = { bright, down, up: up2, out, vao: gl.createVertexArray(), layer: null, chain: [], drawn: false };
    };
    const lightOf2 = () => {
      if (light !== void 0) return light;
      if (gl.isContextLost()) return null;
      if (pendingLight) return finalizeLight(pendingLight);
      if (!canFloatTarget()) return light = null;
      return finalizeLight(beginLightPrograms());
    };
    const warmHdr = () => {
      if (disposed) return Promise.resolve(false);
      if (light !== void 0) return Promise.resolve(light !== null);
      if (lightWarmPromise) return lightWarmPromise;
      lightWarmPromise = new Promise((resolve) => {
        const done = (ok) => {
          lightWarmPromise = null;
          resolve(ok);
        };
        setTimeout(() => {
          if (disposed || gl.isContextLost()) {
            done(false);
            return;
          }
          if (light !== void 0) {
            done(light !== null);
            return;
          }
          if (!canFloatTarget()) {
            light = null;
            done(false);
            return;
          }
          pendingLight ??= beginLightPrograms();
          const poll = () => {
            if (disposed || gl.isContextLost()) {
              done(false);
              return;
            }
            if (light !== void 0) {
              done(light !== null);
              return;
            }
            if (!pendingLight) {
              done(false);
              return;
            }
            if (parallel && pendingLight.some((p) => p.program && !gl.getProgramParameter(p.program, COMPLETION_STATUS))) {
              setTimeout(poll, WARM_POLL);
              return;
            }
            done(finalizeLight(pendingLight) !== null);
          };
          setTimeout(poll, parallel ? WARM_POLL : 0);
        }, 0);
      });
      return lightWarmPromise;
    };
    const freeTargets = (l) => {
      for (const t of l.layer ? [l.layer, ...l.chain] : l.chain) {
        gl.deleteFramebuffer(t.fbo);
        gl.deleteTexture(t.texture);
      }
      l.layer = null;
      l.chain.length = 0;
    };
    const lightTarget = (width, height2) => {
      const texture = gl.createTexture();
      const fbo = gl.createFramebuffer();
      if (texture && fbo) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height2, 0, gl.RGBA, gl.HALF_FLOAT, null);
        setLinearClamp(gl);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return { fbo, texture, width, height: height2 };
      }
      if (texture) gl.deleteTexture(texture);
      if (fbo) gl.deleteFramebuffer(fbo);
      return null;
    };
    const fitTargets = (l, width, height2) => {
      if (l.layer && l.layer.width === width && l.layer.height === height2) return true;
      freeTargets(l);
      l.layer = lightTarget(width, height2);
      for (let i = 0, w = width, h = height2; l.layer && i < LIGHT_LEVELS; i += 1) {
        w = Math.max(1, w >> 1);
        h = Math.max(1, h >> 1);
        const t = lightTarget(w, h);
        if (!t) {
          freeTargets(l);
          break;
        }
        l.chain.push(t);
        if (Math.min(w, h) <= 2) break;
      }
      if (l.layer) return true;
      if (!gl.isContextLost()) {
        console.warn("OpenVFX: the light path is off, this context would not draw to a half-float target.");
        disposeLight();
        light = null;
      }
      return false;
    };
    const disposeLight = () => {
      if (!light) return;
      freeTargets(light);
      for (const p of [light.bright, light.down, light.up, light.out]) gl.deleteProgram(p.program);
      gl.deleteVertexArray(light.vao);
    };
    const hasLight = (frame) => {
      for (const item of frame.items) {
        if (blendOf(item) !== 0 || item.kind === "text") continue;
        if (item.kind !== "shape" || !item.screen && item.def.warp !== true) return true;
      }
      return false;
    };
    const bloom = (l, layer, o, amount, to) => {
      const run = (p, target, from, k0, k1) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
        gl.viewport(0, 0, target.width, target.height);
        gl.useProgram(p.program);
        gl.bindTexture(gl.TEXTURE_2D, from.texture);
        gl.uniform1i(p.tex, 0);
        gl.uniform2f(p.texel, 1 / from.width, 1 / from.height);
        gl.uniform4f(p.k, k0, k1, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        calls += 1;
      };
      const chain = l.chain;
      const first = chain[0];
      gl.bindVertexArray(l.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.disable(gl.BLEND);
      if (first) {
        run(l.bright, first, layer, LIGHT_THRESHOLD, LIGHT_KNEE);
        for (let i = 1; i < chain.length; i += 1) {
          const a = chain[i - 1];
          const b = chain[i];
          if (a && b) run(l.down, b, a, 0, 0);
        }
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = chain.length - 1; i > 0; i -= 1) {
          const a = chain[i];
          const b = chain[i - 1];
          if (a && b) run(l.up, b, a, 0.85, 0);
        }
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.draw);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to.read);
      gl.viewport(to.viewport[0] ?? 0, to.viewport[1] ?? 0, to.viewport[2] ?? o.width, to.viewport[3] ?? o.height);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ZERO, gl.ONE);
      gl.useProgram(l.out.program);
      saveTextureUnit(1, o.isolate);
      gl.bindTexture(gl.TEXTURE_2D, first ? first.texture : layer.texture);
      gl.uniform1i(l.out.bloom, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, layer.texture);
      gl.uniform1i(l.out.tex, 0);
      gl.uniform2f(l.out.texel, 1 / layer.width, 1 / layer.height);
      gl.uniform4f(l.out.k, first ? LIGHT_BLOOM * amount : 0, LIGHT_SHOULDER, 1, LIGHT_UNDER);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      calls += 1;
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      blendNow = 0;
    };
    const draw = (frame, o) => {
      calls = 0;
      lit = false;
      if (disposed || gl.isContextLost()) return;
      pass += 1;
      const unlit = light !== void 0 && light !== null && !light.drawn;
      if (frame.items.length === 0 && unprimed.length === 0 && !unlit) return;
      const saved = o.isolate ? {
        program: gl.getParameter(gl.CURRENT_PROGRAM),
        vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING),
        buffer: gl.getParameter(gl.ARRAY_BUFFER_BINDING),
        unit: gl.getParameter(gl.ACTIVE_TEXTURE),
        blend: gl.isEnabled(gl.BLEND),
        depth: gl.isEnabled(gl.DEPTH_TEST),
        cull: gl.isEnabled(gl.CULL_FACE),
        scissor: gl.isEnabled(gl.SCISSOR_TEST),
        src: gl.getParameter(gl.BLEND_SRC_RGB),
        dst: gl.getParameter(gl.BLEND_DST_RGB),
        srcA: gl.getParameter(gl.BLEND_SRC_ALPHA),
        dstA: gl.getParameter(gl.BLEND_DST_ALPHA)
      } : null;
      let savedTexture = null;
      let savedTextureSampler = null;
      gl.activeTexture(gl.TEXTURE0);
      if (saved) {
        savedTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
        savedTextureSampler = gl.getParameter(gl.SAMPLER_BINDING);
        gl.bindSampler(0, null);
      }
      savedUnitTex[0] = savedUnitTex[1] = savedUnitTex[2] = void 0;
      savedUnitSampler[0] = savedUnitSampler[1] = savedUnitSampler[2] = null;
      try {
        const amount = o.hdr !== void 0 && o.hdr > 0 ? Math.min(2, o.hdr) : 0;
        const wanted = amount > 0 && hasLight(frame);
        let l = wanted || unlit ? lightOf2() : null;
        let to = null;
        if (l) {
          to = {
            draw: gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING),
            read: gl.getParameter(gl.READ_FRAMEBUFFER_BINDING),
            viewport: gl.getParameter(gl.VIEWPORT)
          };
          gl.activeTexture(gl.TEXTURE0);
          if (!fitTargets(l, Math.max(1, Math.round(o.width)), Math.max(1, Math.round(o.height)))) l = null;
          gl.bindTexture(gl.TEXTURE_2D, null);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.draw);
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to.read);
        }
        const layer = l ? l.layer : null;
        lit = wanted && layer !== null;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        blendNow = 0;
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.SCISSOR_TEST);
        if (frame.markCount > 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, marksBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, frame.marks, gl.DYNAMIC_DRAW, 0, frame.markCount * MARK_FLOATS);
        }
        if (frame.vertCount > 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, frame.verts, gl.DYNAMIC_DRAW, 0, frame.vertCount * RIBBON_FLOATS);
        }
        drewUnprimed = false;
        lightPass = lit ? 1 : 0;
        lightGain = lit ? LIGHT_GAIN * amount : 0;
        drawItems(frame, o);
        if (l && layer && to) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, layer.fbo);
          gl.viewport(0, 0, layer.width, layer.height);
          gl.clearBufferfv(gl.COLOR, 0, NO_COLOUR);
          if (lit) {
            lightPass = 2;
            drawItems(frame, o);
          }
          bloom(l, layer, o, amount, to);
          l.drawn = true;
        }
        lightPass = 0;
        lightGain = 0;
        if (!drewUnprimed && unprimed.length > 0) prime(frame.markCount, frame.vertCount);
      } finally {
        lightPass = 0;
        lightGain = 0;
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        if (saved) {
          restoreTextureUnits();
          gl.useProgram(saved.program);
          gl.bindVertexArray(saved.vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, saved.buffer);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, savedTexture);
          gl.bindSampler(0, savedTextureSampler);
          gl.activeTexture(saved.unit);
          gl.blendFuncSeparate(saved.src, saved.dst, saved.srcA, saved.dstA);
          if (!saved.blend) gl.disable(gl.BLEND);
          if (saved.depth) gl.enable(gl.DEPTH_TEST);
          if (saved.cull) gl.enable(gl.CULL_FACE);
          if (saved.scissor) gl.enable(gl.SCISSOR_TEST);
        }
      }
    };
    const drawItems = (frame, o) => {
      for (const packet of frame.items) {
        const item = packet.kind === "volume" && packet.sheet ? packet.sheet : packet;
        if (lightPass === 2 && blendOf(item) !== 0) continue;
        if (item.kind === "marks" || item.kind === "field") {
          const spatial = item.kind === "field" && !!item.data[90];
          const p = compile({ kind: item.kind, blend: item.blend, spatial });
          if (!p) continue;
          const picture = item.tex ? pictureTexture(item.tex) : null;
          if (item.tex && !picture) continue;
          useProgram(p, frame, o, item.art);
          if (!useExtras(p, item, o, false)) continue;
          if (item.tex && picture) {
            if (p.uTexUv === void 0) {
              p.uTexUv = loc(p, "uTexUv");
              p.uSheet = loc(p, "uSheet[0]");
              p.uSixWay = loc(p, "uSixWay");
            }
            const panel = sheetUniforms(sheet, item.tex, frame.lights, frame);
            if (panel) {
              saveTextureUnit(2, o.isolate);
              const six = pictureTexture(panel);
              if (six) {
                gl.bindTexture(gl.TEXTURE_2D, six.texture);
                gl.uniform1i(p.uSixWay, 2);
                sheet[3] = 2;
              } else sheetUniforms(sheet, item.tex, frame.lights, NO_PANEL);
            }
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, picture.texture);
            pictureUv(item.tex, picture.size, uvValues);
            gl.uniform4f(p.uTexUv, uvValues[0], uvValues[1], uvValues[2], uvValues[3]);
            gl.uniform4fv(p.uSheet, sheet);
          }
          if (item.kind === "field") {
            if (p.uField === void 0) {
              p.uField = loc(p, "uField[0]");
              p.uPath = loc(p, "uPath");
            }
            if (spatial) {
              if (item.path) bindPath(item.path, o.isolate);
              gl.uniform1i(p.uPath, item.path ? 3 : 0);
            }
            gl.uniform4fv(p.uField, item.data);
            gl.bindVertexArray(quadVao);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, item.count);
            if (item.path) gl.uniform1i(p.uPath, 0);
            if (item.tex && sheet[3] === 2) gl.uniform1i(p.uSixWay, 0);
            markDrawn(p);
            calls += 1;
            continue;
          }
          gl.bindVertexArray(marksVao);
          if (item.first !== lastMarksFirst) {
            gl.bindBuffer(gl.ARRAY_BUFFER, marksBuffer);
            const stride = MARK_FLOATS * 4;
            const base = item.first * stride;
            for (let i = 0; i < 5; i += 1) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride, base + i * 16);
            lastMarksFirst = item.first;
          }
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, item.count);
          if (item.tex && sheet[3] === 2) gl.uniform1i(p.uSixWay, 0);
          markDrawn(p);
          calls += 1;
        } else if (item.kind === "ribbon") {
          const p = compile({ kind: "ribbon", blend: item.blend });
          if (!p) continue;
          useProgram(p, frame, o, item.art);
          if (!useExtras(p, item, o, false)) continue;
          gl.bindVertexArray(ribbonVao);
          gl.drawArrays(gl.TRIANGLES, item.first, item.count);
          markDrawn(p);
          calls += 1;
        } else if (item.kind === "mesh") {
          if (item.silhouette && item.fallback) {
            drawShape({ ...item.fallback, art: item.art, clip: item.clip, blend: item.blend }, frame, o);
            continue;
          }
          const p = compile({ kind: "mesh", blend: item.blend });
          if (!p) continue;
          useProgram(p, frame, o, item.art);
          if (!useExtras(p, item, o, false)) continue;
          if (p.uMesh === void 0) p.uMesh = loc(p, "uMesh[0]");
          (meshes ??= meshBuffers(gl)).draw(frame, item, p.uMesh);
          markDrawn(p);
          calls += 1;
        } else if (item.kind === "volume") drawShape(item.fallback, frame, o);
        else if (item.kind === "shape") drawShape(item, frame, o);
        else drawText(item, frame, o);
      }
      if (blendNow !== 0) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        blendNow = 0;
      }
    };
    return {
      draw,
      warm,
      prepareHdr: () => !disposed && lightOf2() !== null,
      warmHdr,
      get programs() {
        let n = light ? LIGHT_PROGRAMS : 0;
        for (const p of programs.values()) if (p) n += 1;
        return n;
      },
      get unprimed() {
        let n = light && !light.drawn ? LIGHT_PROGRAMS : 0;
        for (const u of unprimed) if (!u.program.drawn) n += 1;
        return n;
      },
      get calls() {
        return calls;
      },
      get lit() {
        return lit;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        unprimed.length = 0;
        savedUnitTex.fill(void 0);
        savedUnitSampler.fill(null);
        if (pendingLight) {
          for (const p of pendingLight) deletePending(p);
          pendingLight = null;
        }
        disposeLight();
        light = null;
        if (textCanvas) {
          textCanvas.width = 0;
          textCanvas.height = 0;
          textCanvas = null;
          textCtx = null;
        }
        for (const p of pending2.values()) deletePending(p);
        pending2.clear();
        for (const p of programs.values()) if (p) gl.deleteProgram(p.program);
        for (const t of texts.values()) gl.deleteTexture(t.texture);
        for (const texture of paths.values()) gl.deleteTexture(texture);
        paths.clear();
        for (const t of pictures.values()) gl.deleteTexture(t.texture);
        pictures.clear();
        programs.clear();
        texts.clear();
        meshes?.dispose();
        gl.deleteBuffer(marksBuffer);
        gl.deleteBuffer(ribbonBuffer);
        gl.deleteVertexArray(marksVao);
        gl.deleteVertexArray(ribbonVao);
        gl.deleteVertexArray(quadVao);
      }
    };
  }

  // hosts/lib/backdrop-texture.ts
  function textureProbe(gl) {
    let src = null;
    const levels = /* @__PURE__ */ new Map();
    function level(scale) {
      const existing = levels.get(scale);
      if (existing) return existing.fb;
      const fb = gl.createFramebuffer();
      const color = gl.createRenderbuffer();
      if (!fb || !color) {
        gl.deleteFramebuffer(fb);
        gl.deleteRenderbuffer(color);
        return null;
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
      gl.bindRenderbuffer(gl.RENDERBUFFER, color);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, WIDTH * scale, HEIGHT * scale);
      gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      if (gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(fb);
        gl.deleteRenderbuffer(color);
        return null;
      }
      levels.set(scale, { fb, color });
      return fb;
    }
    const snapshot = new Snapshot();
    let bytes;
    let pbo = null;
    let pending2;
    let syncOnly = false;
    function cancel() {
      if (pending2) gl.deleteSync(pending2.fence);
      pending2 = void 0;
    }
    function cached(clock) {
      if (snapshot.cold(clock)) cancel();
      if (pending2 && bytes) {
        const status = gl.clientWaitSync(pending2.fence, 0, 0);
        if (status === gl.TIMEOUT_EXPIRED) return snapshot.current;
        if (status === gl.WAIT_FAILED) syncOnly = true;
        else {
          const pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
          try {
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
            gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
            snapshot.current = pending2.probe;
          } finally {
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
          }
        }
        cancel();
      }
      return snapshot.due(clock) ? void 0 : snapshot.current;
    }
    function read(scene, width, height2, view, defer = false) {
      if (!scene || width <= 0 || height2 <= 0 || gl.isContextLost()) return unavailable;
      const read2 = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
      const draw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
      const buffer = gl.getParameter(gl.RENDERBUFFER_BINDING);
      const scissor = gl.isEnabled(gl.SCISSOR_TEST);
      const pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
      const stride = gl.getParameter(gl.PACK_ROW_LENGTH);
      const rows = gl.getParameter(gl.PACK_SKIP_ROWS);
      const pixels = gl.getParameter(gl.PACK_SKIP_PIXELS);
      try {
        src ??= gl.createFramebuffer();
        if (!src) return unavailable;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src);
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene, 0);
        if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return unavailable;
        if (scissor) gl.disable(gl.SCISSOR_TEST);
        let scale = scene === thumbnail ? 0 : 1;
        while (scale && scale < 8 && width >= 2 * scale * WIDTH && height2 >= 2 * scale * HEIGHT) scale *= 2;
        for (; scale >= 1; scale /= 2) {
          const dst = level(scale);
          if (!dst) return unavailable;
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
          gl.blitFramebuffer(0, 0, width, height2, 0, 0, WIDTH * scale, HEIGHT * scale, gl.COLOR_BUFFER_BIT, gl.LINEAR);
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, dst);
          width = WIDTH * scale;
          height2 = HEIGHT * scale;
        }
        bytes ??= new Uint8Array(WIDTH * HEIGHT * 4);
        if (stride) gl.pixelStorei(gl.PACK_ROW_LENGTH, 0);
        if (rows) gl.pixelStorei(gl.PACK_SKIP_ROWS, 0);
        if (pixels) gl.pixelStorei(gl.PACK_SKIP_PIXELS, 0);
        const pixelsAt = pixelsProbe(bytes, WIDTH, HEIGHT, true);
        const probe = view ? inView(pixelsAt, view, true) : (x, y, rx, ry) => pixelsAt(x, 1 - y, rx, ry);
        if (defer && !syncOnly && typeof gl.fenceSync === "function" && typeof gl.clientWaitSync === "function" && typeof gl.getBufferSubData === "function") {
          const allocate = !pbo;
          pbo ??= gl.createBuffer();
          if (pbo) {
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
            if (allocate) gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes.byteLength, gl.STREAM_READ);
            gl.readPixels(0, 0, WIDTH, HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, 0);
            const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (fence) {
              cancel();
              pending2 = { fence, probe };
              gl.flush();
              return snapshot.current;
            }
            syncOnly = true;
            gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
            return probe;
          }
        }
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.readPixels(0, 0, WIDTH, HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        return probe;
      } finally {
        if (src) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src);
          gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
        }
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
        if (stride) gl.pixelStorei(gl.PACK_ROW_LENGTH, stride);
        if (rows) gl.pixelStorei(gl.PACK_SKIP_ROWS, rows);
        if (pixels) gl.pixelStorei(gl.PACK_SKIP_PIXELS, pixels);
        if (scissor) gl.enable(gl.SCISSOR_TEST);
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read2);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
      }
    }
    const cpu = new SceneProbe();
    let thumbnail = null;
    function picture(source, defer) {
      if (!source || gl.isContextLost()) return unavailable;
      if (typeof ImageData !== "undefined" && source instanceof ImageData) return cpu.read(source);
      const small = cpu.shrink(source);
      if (!small) return unavailable;
      thumbnail ??= gl.createTexture();
      if (!thumbnail) return cpu.read(source);
      const bound = gl.getParameter(gl.TEXTURE_BINDING_2D);
      try {
        gl.bindTexture(gl.TEXTURE_2D, thumbnail);
        withUnpack(gl, { flip: true, premul: true }, () => {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, small.canvas);
        });
      } catch {
        cpu.reset();
        return unavailable;
      } finally {
        gl.bindTexture(gl.TEXTURE_2D, bound);
      }
      return read(thumbnail, WIDTH, HEIGHT, void 0, defer);
    }
    return {
      read,
      cached,
      sample(clock, source, texture) {
        const cachedProbe = cached(clock);
        if (cachedProbe) return cachedProbe;
        const defer = !snapshot.cold(clock);
        return snapshot.sample(clock, () => {
          const image = typeof source === "function" ? source() : source;
          const size = texture && pictureSize(image);
          return size ? read(texture, size[0], size[1], void 0, defer) : picture(image, defer);
        });
      },
      stage(clock, draw) {
        const defer = !snapshot.cold(clock);
        return snapshot.sample(clock, () => read(draw.scene, draw.width, draw.height, draw.viewProj, defer));
      },
      dispose() {
        cancel();
        if (pbo) {
          gl.deleteBuffer(pbo);
          pbo = null;
        }
        if (thumbnail) {
          gl.deleteTexture(thumbnail);
          thumbnail = null;
        }
        if (src) {
          gl.deleteFramebuffer(src);
          src = null;
        }
        for (const { fb, color } of levels.values()) {
          gl.deleteFramebuffer(fb);
          gl.deleteRenderbuffer(color);
        }
        levels.clear();
        cpu.reset();
      }
    };
  }

  // hosts/lib/warm.ts
  function warmAdded(vfx, warm) {
    const add = vfx.add;
    if (!add) return vfx;
    vfx.add = (effects) => {
      const added = add(effects);
      if (added.length > 0) {
        try {
          void Promise.resolve(warm(added)).catch(() => void 0);
        } catch {
        }
      }
      return added;
    };
    return vfx;
  }

  // hosts/lib/canvas-util.ts
  function acquireWebgl2(canvas, preserveDrawingBuffer) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      preserveDrawingBuffer
    });
    if (!gl) throw new Error("OpenVFX needs WebGL2, which this browser or device does not provide.");
    return gl;
  }
  function releaseWebgl2(gl) {
    if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  // hosts/lib/clock.ts
  var callbacks = /* @__PURE__ */ new Set();
  var pending;
  var paint;
  function pageTick(now2) {
    pending = void 0;
    paint = now2;
    try {
      for (const callback of [...callbacks]) {
        if (!callbacks.delete(callback)) continue;
        try {
          callback(now2);
        } catch (error) {
          queueMicrotask(() => {
            throw error;
          });
        }
      }
    } finally {
      paint = void 0;
    }
  }
  function schedule(callback) {
    callbacks.add(callback);
    pending ??= requestAnimationFrame(pageTick);
  }
  function unschedule(callback) {
    callbacks.delete(callback);
    if (!callbacks.size && pending !== void 0) {
      cancelAnimationFrame(pending);
      pending = void 0;
    }
  }
  function frameClock(tick, shared = false) {
    let active;
    let disposed = false;
    return {
      get disposed() {
        return disposed;
      },
      start() {
        if (disposed) return () => {
        };
        if (active) return active;
        let last = performance.now();
        const stop = () => {
          if (active !== stop) return;
          active = void 0;
          if (shared) unschedule(loop);
          else cancelAnimationFrame(raf);
        };
        const loop = (now2) => {
          if (active !== stop) return;
          try {
            tick(Math.max(0, Math.min(0.1, (now2 - last) / 1e3)));
          } catch (error) {
            if (active === stop) active = void 0;
            throw error;
          }
          last = now2;
          if (active === stop) request();
        };
        let raf = 0;
        const request = () => {
          if (shared) schedule(loop);
          else raf = requestAnimationFrame(loop);
        };
        request();
        active = stop;
        return stop;
      },
      stop() {
        active?.();
      },
      dispose() {
        disposed = true;
        active?.();
      }
    };
  }

  // hosts/overlay.ts
  function cameraMatrix(camera, width, height2, out) {
    const z = camera.zoom ?? 1;
    const r = camera.rotation ?? 0;
    const ox = width * (camera.originX ?? 0.5);
    const oy = height2 * (camera.originY ?? 0.5);
    const cos = Math.cos(r) * z;
    const sin = Math.sin(r) * z;
    const m = out ?? { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    const tx = -camera.x - ox;
    const ty = -camera.y - oy;
    m.a = cos;
    m.b = sin;
    m.c = -sin;
    m.d = cos;
    m.e = ox + cos * tx - sin * ty;
    m.f = oy + sin * tx + cos * ty;
    return m;
  }
  function screenViewProj(m, width, height2, out = new Float32Array(16)) {
    const sx = 2 / width;
    const sy = -2 / height2;
    out.fill(0);
    out[0] = m.a * sx;
    out[1] = m.b * sy;
    out[4] = m.c * sx;
    out[5] = m.d * sy;
    out[10] = -1;
    out[12] = m.e * sx - 1;
    out[13] = m.f * sy + 1;
    out[15] = 1;
    return out;
  }
  function mean(m) {
    return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
  }
  function mountGameOverlay(target, options) {
    const { screen, maxPixelRatio, warm, ...vfxOptions } = options;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.dataset.openvfx = "overlay";
    canvas.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;margin:0;padding:0;border:0;";
    target.insertAdjacentElement("afterend", canvas);
    let gl;
    try {
      gl = acquireWebgl2(canvas, false);
    } catch (error) {
      canvas.remove();
      throw error;
    }
    const renderer = createGl2Renderer(gl);
    const vfx = warmAdded(
      createVfx({ unit: 48, ...vfxOptions, yDown: true, sceneImage: false }),
      (added) => renderer.warm(warmList({ ...vfxOptions, effects: added, sceneImage: false }, warm))
    );
    const warmed = renderer.warm(warmList({ ...vfxOptions, sceneImage: false }, warm));
    const matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    let camera = null;
    const viewProj = new Float32Array(16);
    const backdrop = textureProbe(gl);
    const box = { left: 0, top: 0, width: 0, height: 0, bufferWidth: 0, bufferHeight: 0, pixelRatio: 1, screenWidth: 1, screenHeight: 1 };
    let fixX = 0;
    let fixY = 0;
    const cs = getComputedStyle(target);
    let laidOut = "";
    let drewLast = false;
    const clock = frameClock((dt) => {
      if (!host.paused) host.update(dt);
      host.render();
    });
    const host = {
      vfx,
      renderer,
      canvas,
      target,
      box,
      warmed,
      paused: false,
      setCamera(c) {
        camera = { ...c };
      },
      setMatrix(m) {
        camera = null;
        matrix.a = m.a;
        matrix.b = m.b;
        matrix.c = m.c;
        matrix.d = m.d;
        matrix.e = m.e;
        matrix.f = m.f;
      },
      sync() {
        const px = (v) => parseFloat(v) || 0;
        const padL = px(cs.paddingLeft) + px(cs.borderLeftWidth);
        const padT = px(cs.paddingTop) + px(cs.borderTopWidth);
        const padX = padL + px(cs.paddingRight) + px(cs.borderRightWidth);
        const padY = padT + px(cs.paddingBottom) + px(cs.borderBottomWidth);
        const inset = cs.boxSizing === "border-box";
        const cssW = Math.max(0, px(cs.width) - (inset ? padX : 0));
        const cssH = Math.max(0, px(cs.height) - (inset ? padY : 0));
        const ratio = Math.min(maxPixelRatio ?? 2, typeof devicePixelRatio === "number" && devicePixelRatio > 0 ? devicePixelRatio : 1);
        const position = cs.position === "fixed" ? "fixed" : "absolute";
        const left = target.offsetLeft + padL + fixX;
        const top = target.offsetTop + padT + fixY;
        const transform = target.style.transform;
        const key = `${position}|${left}|${top}|${cssW}|${cssH}|${ratio}|${transform}`;
        if (key !== laidOut) {
          laidOut = key;
          const style = canvas.style;
          style.position = position;
          style.left = `${left}px`;
          style.top = `${top}px`;
          style.width = `${cssW}px`;
          style.height = `${cssH}px`;
          style.transform = transform;
          style.transformOrigin = target.style.transformOrigin;
          const z = cs.zIndex;
          style.zIndex = z === "auto" ? "" : z;
        }
        const bw = Math.max(1, Math.round(cssW * ratio));
        const bh = Math.max(1, Math.round(cssH * ratio));
        if (canvas.width !== bw) canvas.width = bw;
        if (canvas.height !== bh) canvas.height = bh;
        const scr = screen?.() ?? { width: cssW, height: cssH };
        box.width = cssW;
        box.height = cssH;
        box.bufferWidth = bw;
        box.bufferHeight = bh;
        box.screenWidth = Math.max(1, scr.width);
        box.screenHeight = Math.max(1, scr.height);
        box.pixelRatio = bw / box.screenWidth;
        const t = target.getBoundingClientRect();
        let o = canvas.getBoundingClientRect();
        const outerW = cssW + padX;
        const scale = outerW > 0 ? t.width / outerW : 1;
        const dx = t.left + padL * scale - o.left;
        const dy = t.top + padT * scale - o.top;
        if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
          fixX += dx / (scale || 1);
          fixY += dy / (scale || 1);
          canvas.style.left = `${target.offsetLeft + padL + fixX}px`;
          canvas.style.top = `${target.offsetTop + padT + fixY}px`;
          laidOut = "";
          o = canvas.getBoundingClientRect();
        }
        box.left = o.left;
        box.top = o.top;
      },
      resize() {
        host.sync();
      },
      update(dt) {
        if (clock.disposed || host.paused) return;
        vfx.update(dt);
      },
      render() {
        if (clock.disposed) return;
        host.sync();
        if (box.width < 1 || box.height < 1) return;
        const measure = vfx.needsBackdrop && (target instanceof HTMLCanvasElement || target instanceof HTMLImageElement || target instanceof HTMLVideoElement);
        if (measure && camera) cameraMatrix(camera, box.screenWidth, box.screenHeight, matrix);
        const frame = measure ? vfx.frame(void 0, false, { probe: through(backdrop.sample(vfx, target), matrix, box.screenWidth, box.screenHeight) }) : vfx.frame();
        if (frame.items.length === 0 && !drewLast && renderer.unprimed === 0) return;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, box.bufferWidth, box.bufferHeight);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (!measure && camera) cameraMatrix(camera, box.screenWidth, box.screenHeight, matrix);
        screenViewProj(matrix, box.screenWidth, box.screenHeight, viewProj);
        renderer.draw(frame, { viewProj, width: box.bufferWidth, height: box.bufferHeight, pixelRatio: box.pixelRatio });
        drewLast = frame.items.length > 0;
      },
      start: clock.start,
      stop: clock.stop,
      dispose() {
        if (clock.disposed) return;
        clock.dispose();
        vfx.clear();
        backdrop.dispose();
        renderer.dispose();
        releaseWebgl2(gl);
        canvas.remove();
      }
    };
    host.sync();
    const seen = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    vfx.measureScreen?.(() => {
      if (box.width < 1 || box.height < 1) return 0;
      if (camera) cameraMatrix(camera, box.screenWidth, box.screenHeight, seen);
      return Math.min(box.screenWidth, box.screenHeight) / mean(camera ? seen : matrix);
    });
    return host;
  }

  // hosts/phaser.ts
  function phaserCameraMatrix(camera, out = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) {
    const combined = camera.matrixCombined;
    if (combined) {
      out.a = combined.a;
      out.b = combined.b;
      out.c = combined.c;
      out.d = combined.d;
      out.e = combined.e;
      out.f = combined.f;
      return out;
    }
    const m = camera.matrix ?? fromFields(camera);
    out.a = m.a;
    out.b = m.b;
    out.c = m.c;
    out.d = m.d;
    out.e = m.e - m.a * camera.scrollX - m.c * camera.scrollY;
    out.f = m.f - m.b * camera.scrollX - m.d * camera.scrollY;
    return out;
  }
  function fromFields(c) {
    const zx = c.zoomX ?? 1;
    const zy = c.zoomY ?? 1;
    const r = c.rotation ?? 0;
    const ox = (c.width ?? 0) * (c.originX ?? 0.5);
    const oy = (c.height ?? 0) * (c.originY ?? 0.5);
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    const a = cos * zx;
    const b = sin * zx;
    const cc = -sin * zy;
    const d = cos * zy;
    const tx = Math.floor((c.x ?? 0) + ox + 0.5);
    const ty = Math.floor((c.y ?? 0) + oy + 0.5);
    return { a, b, c: cc, d, e: tx - a * ox - cc * oy, f: ty - b * ox - d * oy };
  }
  function mountPhaser(game, options) {
    const { camera, autoUpdate, ...rest } = options;
    const overlay = mountGameOverlay(game.canvas, { ...rest, screen: () => ({ width: game.scale.width, height: game.scale.height }) });
    const worldToScreen = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    const onStep = (_time, delta) => {
      if (autoUpdate !== false && !host.paused) overlay.update(Math.min(0.1, Math.max(0, delta) / 1e3));
    };
    const onRender = () => {
      const cam = camera();
      if (cam) phaserCameraMatrix(cam, worldToScreen);
      overlay.setMatrix(worldToScreen);
      overlay.render();
    };
    game.events.on("poststep", onStep);
    game.events.on("postrender", onRender);
    const dispose = overlay.dispose;
    const host = Object.assign(overlay, {
      worldToScreen,
      dispose() {
        game.events.off("poststep", onStep);
        game.events.off("postrender", onRender);
        dispose();
      }
    });
    return host;
  }

  // entry-deviland.ts
  var EFFECTS = [sky_beam_default, meteor_default, star_trails_default, rockfall_default, burning_ground_default, flamethrower_default, ember_water_flare_default, flame_orb_default, air_burst_default, frost_spread_default, ice_comet_ocean_splash_default, shard_volley_default, ground_slam_default, rift_default, void_orb_default, ward_default, crescent_wave_default, magic_circle_default];
  window.OpenVFX = { EFFECTS, ELEMENTS, neon, toon: neon, mountPhaser, phaserCameraMatrix };
})();
