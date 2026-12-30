#!/usr/bin/env node
// OpenVFX fetch tool: find ready-made game effects and copy them into a game as source, pinned and checksummed.
// One file, Node built-ins only, so it can be copied into any repository. Nothing fetched is ever executed: the
// registry is read as JSON and every file is checked against its sha256 before anything is written.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_SOURCE = 'https://openvfx.ai/registry/';
export { WEAK_P };
/** Where to request an effect if no match fits. */
export const BUILD_URL = 'https://github.com/open-era/OpenVFX/issues/new?template=effect-idea.md';
const FORMAT = 1;
const LOCK = 'vfx.lock.json';
const INDEX_TS = 'effects/index.ts';
const INDEX_JS = 'effects/index.js';
/** A registry's plain JavaScript mirror is in its js/ folder; the mirror's index.json and a lock say `language: 'js'`. */
const PLAIN = 'js';
const MAX_FILE = 4 * 1024 * 1024;
/** Metadata files may be large: the index of 5,000+ effects passed 16 MB on 20 Dec 2026. */
const MAX_JSON = 64 * 1024 * 1024;
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

export const HELP = `OpenVFX: ready-made game effects, copied into your game as checksummed source.

  node vfx.mjs search <words> [--lang es] [--limit 10] [--json]     find effects
  node vfx.mjs find --each "red explosion" "coin pickup" --code [--char 60]  or --each-file <path|->
  node vfx.mjs find <words> [--lang es] [--code] [--char 60] [--limit 5] [--json]  the best effects and links for words, with the options
                                                        their colour, style and element words ask for; --code
                                                        prints a whole page that plays the first, inline;
                                                        --char <px> scales sizes to your character height (default 60);
                                                        --revision <r> pins the answers to one index revision
  node vfx.mjs find <words> --code --host three        snippet for an existing three.js scene instead of a canvas page
  node vfx.mjs find <words> --view top --look real      rank for the game; or give --profile '<json>'
                                                        --size, --backdrop, --ambient, --quality and --theme
                                                        can refine the profile; flags override JSON
  node vfx.mjs info <id> [--brief] [--json] [--host three] [--char 60]   parameters, events and snippet; --brief omits examples
  node vfx.mjs info --brief <id> <id>...                 describe several effects; common options appear once
  node vfx.mjs add <id>... [--to <dir>] [--host canvas] [--theme neon] [--events] [--elements] [--js] [--force] [--sheet <name|preset.json>] [--sixway] [--volume <name>] [--path <name>]
                                                        copy effects and the runtime they need into <dir>/vfx/
  node tools/vfx.mjs add <id> --local --to <game>       copy one checkout effect into an existing install, outside the lock
  node vfx.mjs list [--to <dir>] [--json]               what is installed
  node vfx.mjs verify [--to <dir>]                      re-check every file against vfx/vfx.lock.json
  node vfx.mjs update [--to <dir>] [--force]            re-install everything in the lock from the registry

--to defaults to the current folder. --host and --theme take a comma-separated list; --theme all installs every
theme. --from <folder or URL> reads another registry. Default: a local registry beside the source if present,
else ${DEFAULT_SOURCE}
--js installs plain JavaScript in place of TypeScript, for a game with no build step: the same files, converted
when the registry was built. A vfx folder holds one of the two; later commands in a JavaScript one need no flag.
Exit codes: 0 done, 1 failed or files differ, 2 unknown id or bad arguments.`;

class Fail extends Error {
  constructor(message, code = 1) {
    super(message);
    this.code = code;
  }
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const isUrl = (s) => /^https?:\/\//i.test(s);
const ID = /^[a-z]+\.[a-z0-9]+(-[a-z0-9]+)*$/;
const SET = /^[a-z0-9]+(:[a-z0-9-]+)?$/;
const HEX = /^[0-9a-f]{64}$/;
const SAFE_PATH = /^[A-Za-z0-9_][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*)*$/;
const SAFE_EXT = /\.(ts|js|mjs|json|glsl|wgsl)$/;
// Keep the standalone installer's binary exception limited to shipped sheet and path assets.
const PATH_NAMES = new Set(['debris', 'sparks', 'vortex', 'fountain', 'swarm', 'flutter', 'spiral-rise', 'splash-crown', 'orbit-shell', 'drift']);
const SHEET_NAMES = new Set(['puff', 'rolling-smoke', 'plume', 'fireball', 'flame', 'ember', 'dust', 'steam', 'energy', 'wisp', 'crown', 'droplets', 'dust-ring', 'shock']);
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

/**
 * A registry path must be a plain relative path with forward slashes: no '..', no absolute or drive paths, no
 * backslashes, no device names. The files this tool generates itself can never come from a registry.
 */
export function checkPath(p, { generated = false } = {}) {
  const path = generated && typeof p === 'string' && PATH_NAMES.has(/^paths\/([a-z-]+)\.bin$/.exec(p)?.[1]);
  const sheet = generated && typeof p === 'string' && SHEET_NAMES.has(/^sheets\/([a-z][a-z0-9-]*)(?:\.six)?\.png$/.exec(p)?.[1]);
  const ok = typeof p === 'string' && p.length > 0 && p.length <= 200 && SAFE_PATH.test(p) && (SAFE_EXT.test(p) || sheet || path)
    && !p.split('/').some((s) => s === '.' || s === '..' || DEVICE.test(s));
  if (!ok) throw new Fail(`Refused an unsafe path from the registry: ${JSON.stringify(p)}`);
  if (!generated && (p === LOCK || p === INDEX_TS || p === INDEX_JS)) throw new Fail(`Refused: the registry may not supply ${p}`);
  return p;
}

function checkedBytes(f) {
  if (!f || typeof f !== 'object' || !HEX.test(f.sha256) || !Number.isInteger(f.bytes) || f.bytes < 0 || f.bytes > MAX_FILE) {
    throw new Fail(`Refused a malformed file entry in the registry: ${JSON.stringify(f)?.slice(0, 120)}`);
  }
  return { sha256: f.sha256, bytes: f.bytes };
}

function checkFileEntry(f) {
  const info = checkedBytes(f);
  return { path: checkPath(f.path), ...info };
}

/** Same rule as tools/lib/registry.mjs contentHash: one hash over every path, checksum and size. */
export function contentHash(files) {
  return sha256([...files].sort((a, b) => (a.path < b.path ? -1 : 1)).map((f) => `${f.path} ${f.sha256} ${f.bytes}\n`).join(''));
}

/**
 * The installed vfx/effects/index.ts: the same shape as the repository's generated effects/index.ts. With `js`, the
 * installed vfx/effects/index.js of a plain JavaScript install: the same list with no types.
 */
export function effectIndexSource(files, js = false) {
  const names = files.map((_, i) => `e${i}`);
  return [
    '// Generated by vfx.mjs from the effects in vfx.lock.json. Do not edit; run node vfx.mjs add <id> to add one.',
    ...(js ? [] : ["import type { EffectDef } from '../core/types.ts';"]),
    ...files.map((file, i) => `import ${names[i]} from './${file.replace(/^effects\//, '')}';`),
    '',
    `export const EFFECTS${js ? '' : ': readonly EffectDef[]'} = [${names.join(', ')}];`,
    '',
  ].join('\n');
}

const fileOfEffect = (id, js = false) => `effects/${id.split('.')[0]}/${id.split('.')[1]}.${js ? 'js' : 'ts'}`;

// ---------------------------------------------------------------- arguments

const PROFILE_FIELDS = {
  view: ['side', 'top', 'iso', '3d'], look: ['game', 'real'], size: ['tiny', 'small', 'normal', 'large', 'huge'],
  backdrop: ['dark', 'light', 'auto'], quality: ['low', 'mid', 'high'], ambient: [],
};

function findProfile(flags) {
  const fields = Object.keys(PROFILE_FIELDS);
  if (flags.profile === undefined && flags.theme.length === 0 && !fields.some((key) => flags[key] !== undefined)) return undefined;
  let profile;
  try { profile = JSON.parse(flags.profile ?? '{}'); } catch { throw new Fail('--profile needs a JSON object', 2); }
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Fail('--profile needs a JSON object', 2);
  for (const key of fields) if (flags[key] !== undefined) profile[key] = flags[key];
  if (flags.theme.length > 1) throw new Fail('find takes a single --theme', 2);
  if (flags.theme.length) profile.theme = flags.theme[0];
  if (flags.size !== undefined && Number.isFinite(Number(flags.size))) profile.size = Number(flags.size);
  for (const [key, value] of Object.entries(profile)) {
    if (key === 'theme' && typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value)) continue;
    if (key === 'ambient' && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) continue;
    if (key === 'size' && Number.isFinite(value) && value > 0) continue;
    if (Object.hasOwn(PROFILE_FIELDS, key) && PROFILE_FIELDS[key].includes(value)) continue;
    throw new Fail(`Invalid profile field ${JSON.stringify(key)}: ${JSON.stringify(value)}`, 2);
  }
  return Object.fromEntries([...fields, 'theme'].filter((key) => Object.hasOwn(profile, key)).map((key) => [key, profile[key]]));
}

function parseArgs(argv, command) {
  const words = [];
  const flags = { host: [], theme: [], sheet: [], volume: [], path: [] };
  const valued = new Set(['to', 'from', 'host', 'theme', 'limit']);
  if (command === 'add') { valued.add('sheet'); valued.add('volume'); valued.add('path'); }
  if (command === 'find' || command === 'search') valued.add('lang');
  if (command === 'find' || command === 'info') valued.add('char');
  if (command === 'find') for (const key of ['each-file', 'profile', 'revision', ...Object.keys(PROFILE_FIELDS)]) valued.add(key);
  const switches = new Set([...(command === 'find' ? ['each'] : []), 'json', 'events', 'elements', 'force', 'help', 'js', 'code']);
  if (command === 'add') switches.add('sixway').add('local');
  if (command === 'info') switches.add('brief');
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      words.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    const key = arg.slice(2, eq > 0 ? eq : undefined);
    if (switches.has(key)) {
      if (eq > 0) throw new Fail(`--${key} does not take a value`, 2);
      flags[key] = true;
      continue;
    }
    if (!valued.has(key)) throw new Fail(`Unknown option ${arg}. Run: node vfx.mjs help`, 2);
    const value = eq > 0 ? arg.slice(eq + 1) : argv[(i += 1)];
    if (value === undefined || value === '' || value.startsWith('--')) throw new Fail(`${arg} needs a value`, 2);
    if (key === 'sheet' || key === 'volume' || key === 'path') flags[key].push(value);
    else if (key === 'host' || key === 'theme') flags[key].push(...value.split(',').map((s) => s.trim()).filter(Boolean));
    else flags[key] = value;
  }
  if (flags.limit !== undefined && !(Number.isInteger(Number(flags.limit)) && Number(flags.limit) > 0)) throw new Fail('--limit needs a whole number', 2);
  if (flags.char !== undefined) {
    const n = Number(flags.char);
    if (!/^\d+(?:\.\d+)?$/.test(String(flags.char)) || !isValidCharHeight(n)) {
      throw new Fail(`--char needs a number from ${MIN_CHAR_HEIGHT} to ${MAX_CHAR_HEIGHT} (character height in pixels)`, 2);
    }
    flags.char = n;
  }
  return { words, flags };
}

// ---------------------------------------------------------------- sources

/** Read a response body, stopping at `limit` bytes so a hostile server cannot fill the memory. */
async function readLimited(response, limit, what) {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) throw new Fail(`${what} is larger than ${limit} bytes`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > limit) throw new Fail(`${what} is larger than ${limit} bytes`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function urlSource(base) {
  let root;
  try {
    root = new URL(base.endsWith('/') ? base : `${base}/`);
  } catch {
    throw new Fail(`Not a URL: ${base}`, 2);
  }
  if (root.username || root.password) throw new Fail('Refused a registry URL with a user name or password in it', 2);
  if (root.protocol !== 'https:' && !(root.protocol === 'http:' && LOOPBACK.has(root.hostname))) {
    throw new Fail(`Refused ${root.protocol}//${root.host}: use https (plain http only for this computer)`, 2);
  }
  const get = async (rel, limit) => {
    let url = new URL(rel.split('/').map(encodeURIComponent).join('/'), root);
    for (let hop = 0; hop < 5; hop += 1) {
      let response;
      for (let attempt = 0; !response; attempt += 1) {
        try {
          response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(60_000) });
        } catch (error) {
          // One more try after a dropped connection (a kept socket the server had already closed). A timeout is final.
          if (attempt === 0 && error?.name !== 'TimeoutError' && error?.name !== 'AbortError') continue;
          throw new Fail(`Could not fetch ${url.href}: ${error?.cause?.code ?? error?.message ?? error}`);
        }
      }
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        await response.body?.cancel();
        const next = location ? new URL(location, url) : null;
        // Only same-origin redirects: a registry must not hand the download to another host.
        if (!next || next.origin !== root.origin) throw new Fail(`Refused a redirect from ${url.href} to ${next?.href ?? '(nowhere)'}`);
        url = next;
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw Object.assign(new Fail(`${url.href} answered HTTP ${response.status}`), { status: response.status });
      }
      return readLimited(response, limit, url.href);
    }
    throw new Fail(`Too many redirects from ${root.href}`);
  };
  return { label: root.href, record: root.href, url: root.href, meta: (rel) => get(rel, MAX_JSON), file: (path) => get(`files/${path}`, MAX_FILE) };
}

function dirSource(dir) {
  const root = resolve(dir);
  // A checkout keeps the registry in registry/ and the files in place; a published folder has files/ beside index.json.
  let metaRoot;
  let fileRoot;
  if (existsSync(join(root, 'index.json')) && existsSync(join(root, 'files'))) {
    metaRoot = root;
    fileRoot = join(root, 'files');
  } else if (existsSync(join(root, 'registry', 'index.json'))) {
    metaRoot = join(root, 'registry');
    fileRoot = root;
  } else if (existsSync(join(root, 'index.json')) && existsSync(join(root, '..', 'core'))) {
    metaRoot = root;
    fileRoot = resolve(root, '..');
  } else throw new Fail(`No OpenVFX registry in ${dir}: expected index.json with files/, or a checkout with registry/index.json`, 2);
  const inside = (base, rel) => {
    const full = resolve(base, ...rel.split('/'));
    if (!full.startsWith(base + sep)) throw new Fail(`Refused a path outside the registry: ${rel}`);
    return full;
  };
  const read = (full, limit) => {
    let size;
    try {
      size = statSync(full).size;
    } catch {
      throw new Fail(`Missing in the registry: ${full}`);
    }
    if (size > limit) throw new Fail(`${full} is larger than ${limit} bytes`);
    return readFileSync(full);
  };
  // A checkout's registry/ is generated from its files by tools/registry.mjs, so a mismatch there usually means stale.
  const checkout = fileRoot !== join(root, 'files') ? fileRoot : null;
  return { label: root, record: 'local folder', checkout, metaRoot, meta: (rel) => read(inside(metaRoot, rel), MAX_JSON), file: (path) => read(inside(fileRoot, path), MAX_FILE) };
}

/** What to do about a registry whose checksums do not match. */
function staleHint(src) {
  if (src.mirrorOf?.checkout) return `This checkout's plain JavaScript files are stale: run node tools/plain.mjs in ${src.mirrorOf.checkout}, then run this command again.`;
  return src.checkout
    ? `This checkout's generated registry is older than its files: run node tools/registry.mjs in ${src.checkout}, then run this command again.`
    : 'The registry may be stale or tampered with.';
}

/** Where to read from: --from, else the checkout this file sits in, else the public registry. */
function defaultSource() {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const checkout = ['registry/index.json', 'core/types.ts', 'tools/vfx.mjs'].every((p) => existsSync(join(repo, p)));
  return checkout ? repo : DEFAULT_SOURCE;
}

function openSource(from) {
  const where = from ?? defaultSource();
  return isUrl(where) ? urlSource(where) : dirSource(where);
}

async function metaJson(src, rel) {
  const bytes = await src.meta(rel);
  try {
    return { bytes, value: JSON.parse(bytes.toString('utf8')) };
  } catch {
    throw new Fail(`${rel} from ${src.label} is not valid JSON`);
  }
}

async function loadIndex(src) {
  const { value } = await metaJson(src, 'index.json');
  if (value?.name !== 'openvfx' || value.format !== FORMAT || !Array.isArray(value.effects)) {
    throw new Fail(`${src.label} is not an OpenVFX registry this tool can read (format ${FORMAT})`);
  }
  for (const e of value.effects) if (!ID.test(e?.id ?? '')) throw new Fail(`Refused a malformed effect id in the registry: ${JSON.stringify(e?.id)}`);
  return value;
}

async function loadRuntime(src, index) {
  const { bytes, value } = await metaJson(src, 'runtime.json');
  if (sha256(bytes) !== index.runtime?.sha256) throw new Fail(`runtime.json does not match the checksum in index.json; the registry is stale or was changed. ${src.checkout || src.mirrorOf?.checkout ? staleHint(src) : ''}`.trim());
  const sets = {};
  for (const [name, set] of Object.entries(value.sets ?? {})) {
    if (!SET.test(name)) throw new Fail(`Refused a malformed runtime set name: ${JSON.stringify(name)}`);
    sets[name] = { requires: (set.requires ?? []).map(String), packages: (set.packages ?? []).map(String), files: (set.files ?? []).map(checkFileEntry), about: String(set.about ?? '') };
  }
  return sets;
}

async function loadRecord(src, entry) {
  const { value } = await metaJson(src, `effects/${entry.id}.json`);
  if (value?.id !== entry.id || !Array.isArray(value.files)) throw new Fail(`effects/${entry.id}.json does not describe ${entry.id}`);
  const files = value.files.map(checkFileEntry);
  if (contentHash(files) !== entry.hash) throw new Fail(`effects/${entry.id}.json does not match its hash in index.json; the registry is stale or was changed. ${src.checkout || src.mirrorOf?.checkout ? staleHint(src) : ''}`.trim());
  return { ...value, files };
}

/**
 * Open the registry to read and load its index. With `js`, the registry's plain JavaScript mirror is opened in its
 * place: the js/ folder beside its index.json, a registry of the same shape whose files are JavaScript (tools/plain.mjs
 * writes it when the registry is built). Nothing is converted here. A `from` that already names a mirror is used as it is.
 */
async function openRegistry(from, js = false) {
  const src = openSource(from);
  const index = await loadIndex(src);
  if (!js || index.language === PLAIN) return { src, index };
  const none = 'Use a registry that publishes them, or install the TypeScript files instead: no --js, in a folder that holds no JavaScript install.';
  const again = `run node tools/plain.mjs in ${src.checkout}, then run this command again.`;
  let mirror;
  if (src.url) mirror = urlSource(new URL(`${PLAIN}/`, src.url).href);
  else if (existsSync(join(src.metaRoot, PLAIN, 'index.json'))) mirror = dirSource(join(src.metaRoot, PLAIN));
  else throw new Fail(src.checkout ? `This checkout has no plain JavaScript files yet: ${again}` : `${src.label} has no plain JavaScript files (no ${PLAIN}/index.json). ${none}`);
  mirror.mirrorOf = src;
  let plain;
  try {
    plain = await loadIndex(mirror);
  } catch (error) {
    if (error?.status !== 404) throw error;
    throw new Fail(`${src.label} has no plain JavaScript files (${error.message}). ${none}`);
  }
  if (plain.language !== PLAIN) throw new Fail(`${mirror.label} is not a plain JavaScript registry`);
  if (src.checkout) {
    // A checkout's mirror is generated from its registry and its files, so it can be older than either. sources.json
    // says which registry revision and which TypeScript file each JavaScript file was made from.
    const { value: made } = await metaJson(mirror, 'sources.json');
    if (made?.revision !== index.revision) throw new Fail(`This checkout's plain JavaScript files were made from an older registry: ${again}`);
    mirror.fresh = (path) => {
      const from_ = made.files?.[path];
      let now = null;
      try {
        now = from_ ? sha256(src.file(checkPath(from_.from))) : null;
      } catch {
        now = null;
      }
      if (now === null || now !== from_.sha256) {
        throw new Fail(`${path} was made from an older ${from_?.from ?? 'file'}: nothing was written. This checkout's plain JavaScript files are older than its TypeScript files: run node tools/registry.mjs and then node tools/plain.mjs in ${src.checkout}, then run this command again.`);
      }
    };
  }
  return { src: mirror, index: plain };
}

// ---------------------------------------------------------------- search

// ---- core/find.ts, copied as JavaScript by node tools/find-sync.mjs: do not edit here ----
const FIND_FORMAT = 1;
const WEAK_P = 0.5;
const MIN_NEAR_P = 0.35;
const FIND_CALIBRATION = {
  v: 3,
  matchP: 0.86,
  closestP: 0.32,
  fitP: 0.61,
  rank: {
    topIdfCov: 2.2814,
    phenomCov: 1.0081,
    mainNpCov: 1.7064,
    meaningCovKnown: 2.691,
    matchedFrac: 2.4195,
    titleHitCov: -0.2923,
    semTitleCov: 1.8743,
    fullMultiTitle: 0.4558,
    pidsQueryCov: 0.8971,
    exactFeat: 1.4272,
    subExact: 1.7047,
    singleExact: 1.1331,
    exLink: 1.7494,
    linkEv: 0.9212,
    evtHit: 0.5229,
    ngSim: 0.9393,
    varMatch: 1.2954,
    unreqMass: -0.6504,
    maxUnreq: -0.9381,
    elemMis: -0.2518,
    catMis: -0.3585,
    isHighQ: 0.3203,
    headCov: 0.3158,
    isPlain: 0.6026,
    shortPlain: -0.0488
  },
  prob: {
    b: -5.1693,
    w: {
      rarestCovAll: 0.3969,
      meaningCov: 0.3817,
      semTitleCov: 0.3254,
      unreqMass: -0.5239,
      lead12: 0.1171,
      leadMed: 0.3141,
      headUnknown: -0.6301,
      unkRatio: -0.5439,
      rankNorm: 1.3545,
      headCov: 0.3426,
      headNonVfxNoTitle: -0.8238,
      headTitleMissed: -0.1366,
      shortWeakHead: -0.554,
      logQlen: 0.3313
    }
  },
  fit: {
    b: -4.0738,
    w: {
      rankNorm: 1.119,
      top3EffNorm: 1.1565,
      oovRankPenalty: -1.0884,
      meaningCov: 0.2243,
      unreqMass: -0.5717,
      headCov: 0.4014,
      headNonVfxNoTitle: -1.2348,
      headTitleMissed: -0.3329,
      headUnknown: -0.4718,
      unkRatio: -0.4921,
      shortWeakHead: -0.7398,
      logQlen: 0.1803
    }
  }
};
const SCOPE_STOP = /* @__PURE__ */ new Set(["a", "an", "the", "and", "of", "for", "with", "on", "in", "to", "at", "from", "over", "under", "into", "by", "as", "up", "down", "off", "out"]);
const scopeWords = (s) => words(s).filter((w) => !SCOPE_STOP.has(w));
const scopeWordMatch = (a, b) => {
  const sa = stem(a), sb = stem(b);
  return sa === sb || sa.length >= 4 && (sb.startsWith(sa) || sb.includes(sa)) || sb.length >= 4 && (sa.startsWith(sb) || sa.includes(sb));
};
const scopeOverlap = (a, b) => a.some((x) => b.some((y) => scopeWordMatch(x, y)));
function deriveScope(row) {
  if (row.scope === "plain" || row.scope === "special" || row.scope === "scene") return row.scope;
  const dot = row.id.indexOf(".");
  const cat = dot >= 0 ? row.id.slice(0, dot) : row.category ?? "";
  const slug = dot >= 0 ? row.id.slice(dot + 1) : row.id;
  const sw = scopeWords(slug), tw = scopeWords(row.title), idWords = scopeWords(`${cat} ${slug}`);
  const f0 = scopeWords(row.find?.en?.[0] ?? "");
  const findAllExact = new Set((row.find?.en ?? []).map((p) => String(p).toLowerCase().trim()));
  const objs = Array.isArray(row.objects) ? row.objects : [];
  const bare = row.bare ?? null;
  const src = typeof row.source === "string" && row.source ? row.source : null;
  const srcDom = src ? src.split("/")[0] : null;
  const isDom = Boolean(row.isDomainSlug);
  const slugMatchesTitle = scopeOverlap(sw, tw);
  const idMatchesTitle = scopeOverlap(idWords, tw);
  const f0MatchesIdOrTitle = !f0.length || scopeOverlap(f0, [...idWords, ...tw]);
  const selfWords = [...idWords, ...tw];
  const foreignObjs = objs.filter((o) => !scopeOverlap(scopeWords(String(o).replace(/([a-z0-9])([A-Z])/g, "$1 $2")), selfWords));
  const domainStyleTitle = /,/.test(row.title ?? "") || /\band\b/i.test(row.title ?? "") && tw.length >= 3;
  const coreSingleWordObj = cat !== "ambient" && !src && sw.length === 1 && tw.length === 1 && slugMatchesTitle && objs.length === 2;
  const multiProp = objs.length >= 3 || objs.length >= 2 && !coreSingleWordObj;
  const bareBlocked = bare === "n" && !coreSingleWordObj && (foreignObjs.length >= 1 || objs.length >= 2 || cat === "ambient" || sw.length >= 3);
  const coreNonAmbSlugInFind = cat !== "ambient" && sw.length === 1 && objs.length <= 1 && (findAllExact.has(slug) || scopeOverlap(sw, (row.find?.en ?? []).slice(0, 2).flatMap(scopeWords)));
  const domainShowcase = !idMatchesTitle && (isDom || Boolean(src) || cat === "ambient") && !coreNonAmbSlugInFind || /-games$/.test(slug) || srcDom === slug && !slugMatchesTitle && !coreNonAmbSlugInFind || cat === "ambient" && isDom && (srcDom === slug || domainStyleTitle || !slugMatchesTitle) || isDom && !f0MatchesIdOrTitle || domainStyleTitle && (cat === "ambient" || isDom);
  if (multiProp || bareBlocked || domainShowcase || cat === "ambient" && objs.length >= 1 || srcDom === slug && foreignObjs.length >= 1) {
    return "scene";
  }
  const f0Len = f0.length;
  if (objs.length === 0) {
    if (cat === "ambient") return sw.length <= 2 && tw.length <= 2 && f0Len <= 2 && !src && f0MatchesIdOrTitle ? "plain" : "special";
    if (srcDom === slug) return sw.length === 1 && tw.length === 1 && f0Len <= 1 && slugMatchesTitle && f0MatchesIdOrTitle ? "plain" : "special";
    if (sw.length <= 2 && tw.length <= 2 && f0Len <= 3 && f0MatchesIdOrTitle) return "plain";
    if (sw.length === 1 && tw.length <= 3 && !src && slugMatchesTitle && f0MatchesIdOrTitle) return "plain";
    if (f0Len >= 1 && f0Len <= 2 && tw.length <= 2 && f0MatchesIdOrTitle && (row.events?.length ?? 0) >= 1 && !src) return "plain";
    return "special";
  }
  if (coreSingleWordObj && f0Len <= 2 && f0MatchesIdOrTitle) return "plain";
  if (objs.length === 1 && cat !== "ambient" && !src && sw.length <= 2 && tw.length <= 2) {
    if (foreignObjs.length === 0 && f0Len <= 3 || sw.length === 1 || foreignObjs.length === 0 && f0Len <= 2 && bare !== "c") return "plain";
  }
  return "special";
}
function fallbackScope(entry) {
  const dot = entry.id.indexOf(".");
  const cat = dot >= 0 ? entry.id.slice(0, dot) : "";
  const slug = dot >= 0 ? entry.id.slice(dot + 1) : entry.id;
  const sw = scopeWords(slug), tw = scopeWords(entry.title), idWords = scopeWords(`${cat} ${slug}`);
  const idMatchesTitle = scopeOverlap(idWords, tw);
  const domainStyleTitle = /,/.test(entry.title ?? "") || /\band\b/i.test(entry.title ?? "") && tw.length >= 3;
  const settingPrep = cat === "ambient" && /(?:^|-)(?:in|on|at|by|under|over|through|across|around|near)-/.test(slug);
  if (!idMatchesTitle || domainStyleTitle || settingPrep || /-games$/.test(slug)) return "scene";
  if (cat === "ambient") return sw.length <= 2 && tw.length <= 2 ? "plain" : "special";
  return sw.length <= 2 && tw.length <= 2 ? "plain" : "special";
}
const SCOPE_TO_CODE = { plain: "p", special: "s", scene: "c" };
const CODE_TO_SCOPE = { p: "plain", s: "special", c: "scene" };
function effectSummary(title, use, kind, maxChars = 18) {
  const raw = String(title ?? "").replace(/[\r\n\s]+/g, " ").replace(/[.!?:;,\s]+$/, "").trim();
  const formatCase = (s) => /^[A-Z0-9]{2,}\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
  const trimWords = (s, cap = maxChars) => {
    const clean = s.replace(/[\r\n\s]+/g, " ").trim();
    const rawCut = clean.length <= cap ? clean : clean.slice(0, cap).replace(/\s+\S*$/, "").trim() || clean.slice(0, cap).trim();
    return rawCut.replace(/(?:\s+(?:to|of|in|on|at|for|with|from|by|as|into|onto|a|an|the|and|or))+$/i, "").trim() || rawCut;
  };
  const titleWords = raw ? raw.split(/\s+/) : [];
  if (titleWords.length >= 2) return trimWords(formatCase(raw), maxChars);
  if (use) {
    const clause = String(use).replace(/[\r\n\s]+/g, " ").trim().split(/[.:;—]/, 1)[0]?.split(",")[0]?.trim() ?? "";
    const m = /^(?:an?\s+)?(.+)$/i.exec(clause);
    if (m?.[1]) {
      const ws = m[1].trim().split(/\s+/);
      if (ws.length >= 2 && ws.length <= 5) return trimWords(formatCase(m[1].trim()), maxChars);
      if (ws.length > 5 && /^(?:a|an)\s/i.test(clause)) {
        const short = ws.slice(0, 4).join(" ").replace(/\b(?:of|with|in|on|at|to|from|that|which|for|and|or)$/i, "").trim();
        if (short.split(/\s+/).length >= 2) return trimWords(formatCase(short), maxChars);
      }
    }
  }
  if (raw && kind && kind !== "other" && stem(raw.toLowerCase()) !== stem(kind.toLowerCase())) {
    return trimWords(`${formatCase(raw)} ${kind}`, maxChars);
  }
  return trimWords(formatCase(raw || kind || "effect"), maxChars);
}
const ONE_SHOT_SUFFIX = /(?:^|-)(?:burst|flash|blast|break|release|pulse|pop|strike|splash|ignite|shock)$/;
const CONTINUOUS_TIMING_SET = /* @__PURE__ */ new Set(["loop", "sustained", "reactive"]);
function pickOneShot(winner, shortlist, info) {
  const meta = info?.get(winner.effect);
  const timing = (winner.steps?.length ?? 0) > 1 ? winner.timing : meta?.timing ?? winner.timing;
  if (!CONTINUOUS_TIMING_SET.has(timing)) return void 0;
  const cat = meta?.category ?? winner.effect.split(".")[0] ?? "";
  const scopeOf = (id, m) => info?.get(id)?.scope ?? m?.scope ?? fallbackScope({ id, title: info?.get(id)?.title ?? m?.title ?? "" });
  for (const suffix of ["burst", "release"]) {
    const id = `${cat}.${suffix}`;
    const direct = info?.get(id);
    if (direct && direct.timing === "once" && id !== winner.effect && scopeOf(id) === "plain") return id;
  }
  const winStems = new Set(scopeWords(`${winner.effect.slice(winner.effect.indexOf(".") + 1)} ${winner.title}`).map(stem));
  const cands = (shortlist ?? []).filter((m) => {
    if (m.effect === winner.effect || (m.steps?.length ?? 0) > 1) return false;
    if (m.outcome === "nothing_fits" || m.p < Math.max(0.45, (winner.p ?? 0) - 0.3)) return false;
    const mInfo = info?.get(m.effect);
    const mTiming = mInfo?.timing ?? m.timing;
    if (mTiming !== "once") return false;
    if ((mInfo?.category ?? m.effect.split(".")[0]) !== cat) return false;
    if (scopeOf(m.effect, m) !== "plain") return false;
    const slug = m.effect.split(".")[1] ?? "";
    const cWords = scopeWords(`${slug} ${mInfo?.title ?? m.title}`);
    return ONE_SHOT_SUFFIX.test(slug) || cWords.some((w) => winStems.has(stem(w)));
  });
  if (!cands.length) return void 0;
  cands.sort((a, b) => {
    const aSlug = a.effect.split(".")[1] ?? "", bSlug = b.effect.split(".")[1] ?? "";
    const aBurst = ONE_SHOT_SUFFIX.test(aSlug) ? 1 : 0, bBurst = ONE_SHOT_SUFFIX.test(bSlug) ? 1 : 0;
    if (aBurst !== bBurst) return bBurst - aBurst;
    const aWords = aSlug.split("-").length, bWords = bSlug.split("-").length;
    if (aWords !== bWords) return aWords - bWords;
    return b.p - a.p;
  });
  return cands[0].effect;
}
function classifyOutcome(matches, _query) {
  const best = matches[0];
  const missed = best?.missed?.length ? best.missed : void 0;
  if (!best || best.outcome === "nothing_fits") return { outcome: "nothing_fits", ...missed ? { missed } : {} };
  if (best.outcome === "match") return { outcome: "match", match: best, ...missed ? { missed } : {} };
  const what = effectSummary(best.effectTitle ?? best.title);
  const differs = missed ? `${what}; missing: ${missed.slice(0, 2).join(", ")}` : what;
  const alternatives2 = [];
  const seen = /* @__PURE__ */ new Set([best.effect]);
  for (const m of matches.slice(1)) {
    if (alternatives2.length >= 2) break;
    if (!m.effect || seen.has(m.effect)) continue;
    if (m.chain || (m.steps?.length ?? 0) > 1) continue;
    if (m.level === "kind" && m.matched === 0) continue;
    seen.add(m.effect);
    alternatives2.push({ id: m.effect, summary: effectSummary(m.effectTitle ?? m.title, void 0, void 0, 15), p: m.p });
  }
  return {
    outcome: "closest",
    match: best,
    differs,
    ...missed ? { missed } : {},
    ...alternatives2.length ? { alternatives: alternatives2 } : {}
  };
}
const SYNONYMS = {
  boom: ["explosion"],
  explode: ["explosion"],
  bomb: ["explosion"],
  grenade: ["explosion"],
  kaboom: ["explosion"],
  destroy: ["death", "explosion", "destruction"],
  destroyed: ["death", "explosion", "destruction"],
  destruction: ["explosion", "death"],
  poof: ["puff"],
  puff: ["poof"],
  built: ["build"],
  constructed: ["build", "construct"],
  jetpack: ["thruster", "afterburner"],
  afterburner: ["thruster"],
  thruster: ["exhaust", "afterburner"],
  boost: ["thruster", "afterburner"],
  rotating: ["sweeping", "spinning"],
  coin: ["coin", "pickup"],
  money: ["coin"],
  gold: ["coin"],
  loot: ["pickup"],
  gem: ["coin"],
  score: ["coin"],
  hit: ["impact"],
  damage: ["impact"],
  punch: ["impact"],
  sword: ["slash"],
  blade: ["slash"],
  attack: ["slash"],
  shatter: ["break"],
  shattered: ["break"],
  smash: ["break", "impact"],
  upgrade: ["level", "levelup"],
  tire: ["tyre"],
  tyre: ["tire"],
  vapor: ["vapour"],
  vapour: ["vapor"],
  bullet: ["projectile"],
  gun: ["projectile"],
  missile: ["projectile"],
  arrow: ["projectile"],
  spell: ["projectile", "lightning"],
  health: ["heal"],
  hp: ["heal"],
  potion: ["heal"],
  electric: ["lightning"],
  electricity: ["lightning"],
  shock: ["lightning"],
  teleport: ["portal"],
  gate: ["portal"],
  barrier: ["shield"],
  protect: ["shield"],
  armor: ["shield", "armour"],
  armour: ["shield", "armor"],
  wipe: ["transition"],
  fade: ["transition"],
  scene: ["transition"],
  storm: ["rain", "lightning"],
  water: ["rain"],
  爆炸: ["explosion"],
  爆: ["explosion"],
  金币: ["coin"],
  硬币: ["coin"],
  钱: ["coin"],
  拾取: ["pickup"],
  打击: ["impact"],
  命中: ["impact"],
  受伤: ["impact"],
  刀: ["slash"],
  剑: ["slash"],
  斩: ["slash"],
  子弹: ["projectile"],
  射击: ["projectile"],
  治疗: ["heal"],
  加血: ["heal"],
  闪电: ["lightning"],
  雷: ["lightning"],
  护盾: ["shield"],
  传送: ["portal"],
  雨: ["rain"],
  转场: ["transition"],
  过场: ["transition"]
};
const COLOR_WORDS = {
  red: "#ff3030",
  orange: "#ff8800",
  yellow: "#ffff00",
  gold: "#ffd700",
  green: "#22dd55",
  cyan: "#00ffff",
  blue: "#0080ff",
  violet: "#8800ff",
  purple: "#9800ff",
  pink: "#ff66c4",
  white: "#ffffff",
  black: "#000000",
  silver: "#c0c0c0",
  teal: "#00b3b3",
  magenta: "#ff00ff",
  brown: "#99552b",
  grey: "#888888",
  gray: "#888888",
  golden: "#ffd700",
  lime: "#bfff00",
  amber: "#ffbf00",
  turquoise: "#40e0d0",
  aqua: "#00ffff"
};
const THEME_ALIASES = { cartoon: "toon", pixelated: "pixel" };
const ELEMENT_ALIASES = {
  electric: "lightning",
  electrical: "lightning",
  electricity: "lightning",
  fiery: "fire",
  flaming: "fire",
  icy: "ice",
  frost: "ice",
  frozen: "ice",
  toxic: "poison",
  acid: "poison",
  acidic: "poison",
  venom: "poison",
  venomous: "poison",
  magical: "arcane"
};
const MATERIALS = {
  fire: { element: "fire", tint: "#ff881a" },
  smoke: { element: "shadow", tint: "#999999" },
  sparks: { element: "lightning", tint: "#ffcc55" },
  electricity: { element: "lightning", tint: "#aa99ff" },
  ice: { element: "ice", tint: "#99eeff" },
  water: { element: "water", tint: "#3399ff" },
  steam: { element: "water", tint: "#dceeff" },
  dust: { element: "earth", tint: "#ca9966" },
  poison: { element: "poison", tint: "#99dd22" },
  holy: { element: "holy", tint: "#ffdd77" },
  shadow: { element: "shadow", tint: "#7755aa" },
  blood: { element: "blood", tint: "#cc1122" }
};
const own = (map, key) => Object.hasOwn(map, key) ? map[key] : void 0;
function materialId(word) {
  const id = own(ELEMENT_ALIASES, word) ?? word;
  return id === "lightning" ? "electricity" : Object.hasOwn(MATERIALS, id) ? id : void 0;
}
function materialOf(all) {
  for (const word of all) {
    const id = materialId(word);
    if (id) return id;
  }
  return void 0;
}
const MANNER = {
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
const manner = (w) => Object.hasOwn(MANNER, w);
const EVENT_WORDS = {
  "hit.light": "hit|hits|struck",
  "hit.heavy": "hit|hits|struck|smack|wallop",
  "hit.crit": "crit|critical hit",
  "hit.blocked": "parry|parried|deflect|deflected|blocked",
  "hit.miss": "dodged|evade|evaded",
  "bullet.impact": "ricochet",
  "attack.slash": "slash|slashes|slashing",
  "attack.melee": "melee",
  "attack.heavy": "heavy attack",
  "attack.shoot": "shoot|shoots|shooting",
  "projectile.fire": "launch|launched|fires a",
  "spell.cast": "cast|casts|casting",
  "spell.lightning": "",
  "strike.lightning": "",
  "explode.small": "explode|explodes|exploding|detonate|detonates|blow up|blows up",
  "explode.large": "explode|explodes|exploding|detonate|detonates|blow up|blows up",
  "barrel.explode": "",
  "attack.warning": "telegraph|incoming attack",
  spawn: "spawn|spawns|spawned|spawning|appears",
  "spawn.enemy": "enemy spawn|enemy spawns|enemy appears",
  "spawn.portal": "",
  "death.enemy": "dies|died|dying|death|killed|kill|slain|defeated|defeat|destroyed|destroy|destroying|destruction|perish|perishes",
  "death.boss": "boss dies|boss death|boss killed|boss defeated|boss destroyed",
  "player.hurt": "hurt|hurts|damaged|wounded|injured|take damage|takes damage|taking damage",
  "player.lowhealth": "low health|low hp|near death",
  "player.death": "player dies|player death|you died|you die",
  respawn: "respawn|respawns|respawning|revive|revived|resurrect|resurrection",
  "enemy.alert": "alerted|enemy spots|spotted",
  "enemy.lost": "loses sight|loses track",
  heal: "heal|heals|healed|healing|recover|recovers|restore health",
  "buff.regen": "regen|regenerate|regeneration",
  "buff.defense": "defence up|defense up",
  "buff.attack": "attack up|enrage|enraged",
  "buff.speed": "speed up|speed boost|haste",
  "buff.luck": "luck up",
  "debuff.poison": "poisoned",
  "debuff.slow": "slowed",
  "debuff.burn": "set on fire|catches fire",
  "debuff.freeze": "frozen solid|freezes",
  "debuff.stun": "stunned",
  "debuff.sleep": "asleep|falls asleep",
  "debuff.confuse": "confused",
  "debuff.charm": "charmed",
  "debuff.silence": "silenced",
  "debuff.curse": "cursed",
  "debuff.bleed": "bleeding",
  "debuff.blind": "blinded",
  "debuff.petrify": "petrified|turned to stone",
  "debuff.clear": "cleanse|cleansed|purify",
  "shield.on": "shield up",
  "shield.hit": "shield hit",
  "shield.break": "shield break|shield breaks",
  invincible: "invincible|invulnerable",
  levelup: "level up|levels up|levelup|leveled up|rank up",
  "charge.gather": "charging up|charge up",
  "charge.release": "charged release",
  absorb: "absorb|absorbs|absorbing",
  graze: "graze|near miss",
  "pickup.coin": "pickup|pick up|picked up|collect|collects|collected|collecting|obtain|acquire",
  "pickup.gem": "pickup|pick up|picked up|collect|collects|collected|collecting|obtain|acquire",
  "pickup.health": "health pickup",
  "pickup.item": "pickup|pick up|picked up|collect|collects|collected|collecting|obtain|acquire",
  "pickup.key": "pickup|pick up|picked up|collect|collects|collected|collecting|obtain|acquire",
  "pickup.powerup": "power up|powerup",
  "score.gain": "bank|banks|banked|banking|deposit|deposits|deposited|deliver|delivers|delivered|delivery|cash in|cashed in|turn in|score points|points scored",
  combo: "combo",
  "chest.open": "open chest|chest opens|opening chest",
  "reward.big": "reward|jackpot|bank|banked|banking|deposit|deposited|cash in|cashed in",
  achievement: "achievement|unlock|unlocked|unlocks",
  "item.drop": "item drop|loot drop",
  jump: "jump|jumps|jumping|leap|leaps|double jump",
  land: "land|lands|landing|touchdown",
  "land.heavy": "ground pound|hard landing",
  dash: "dash|dashes|dashing|dodge roll",
  footstep: "footstep|footsteps",
  slide: "slides|sliding",
  "teleport.out": "teleport|teleports|blink away|vanishes",
  "teleport.in": "teleport|teleports|warp in",
  "teleport.gate": "",
  "portal.open": "",
  "weather.rain": "",
  "weather.storm": "",
  "weather.snow": "",
  "weather.thunder": "",
  "weather.fog": "",
  "world.quake": "earthquake|quake",
  "ambient.dust": "",
  "ambient.fireflies": "",
  "fire.burn": "",
  "water.splash": "splash|splashes|splashing",
  "break.wood": "smash|smashed|shatter|shatters",
  "break.glass": "smash|smashed|shatter|shatters",
  "break.stone": "smash|smashed|shatter|shatters",
  "scene.change": "scene change|change scene",
  "level.start": "level start|wave start|round start",
  "level.complete": "level complete|level clear|stage clear|wave clear|level cleared|stage cleared",
  "game.over": "game over|lose|lost the game|defeat",
  victory: "victory|win|wins|won|winning|victorious",
  checkpoint: "checkpoint|save point",
  "ui.confirm": "confirm|confirmed",
  "ui.error": "invalid|denied|not allowed",
  "ui.select": "selected|hover",
  "ui.ready": "cooldown ready|ability ready|recharged",
  "ui.target": "lock on|locked on",
  objective: "objective"
};
const LOOK_WORDS = new Set("soft moody painterly cinematic elegant subtle gentle dreamy gritty grim cute stylised stylized realistic retro dark dim bright vivid pastel dramatic calm cozy cosy muted atmospheric juicy satisfying beautiful pretty".split(" "));
const LATER_LOOK_WORDS = new Set("glow glowing light shimmer sheen sparkle sparkles sparkly shine shiny art mood style styled look nice clean crisp minimal flat warm cool cold deep sea lowpoly anime fantasy scifi noir vintage watercolor watercolour handdrawn comic colour color colored coloured tone toned palette theme themed".split(" "));
function eventsSaid(all) {
  const text = ` ${all.join(" ")} `;
  const events = /* @__PURE__ */ new Set();
  const said = /* @__PURE__ */ new Set();
  let named = false;
  for (const [name, phrases] of Object.entries(EVENT_WORDS)) {
    const own2 = name.split(".");
    for (const phrase of phrases ? phrases.split("|") : []) {
      if (!text.includes(` ${phrase} `)) continue;
      named = true;
      const content = phrase.split(" ").filter((w) => !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w));
      if (content.some((w) => own2.some((part) => w.startsWith(part)))) continue;
      events.add(name);
      for (const w of content) said.add(w);
    }
  }
  return named ? { events: [...events], said: [...said] } : void 0;
}
function eventClause(query, themes) {
  const [first = "", ...rest] = query.split(/[,;]/);
  if (!rest.length || !eventsSaid(words(first))) return;
  const later = words(rest.join(" "));
  const look = (w) => STOP_WORDS.has(w) || Object.hasOwn(COLOR_WORDS, w) || manner(w) || themes.includes(own(THEME_ALIASES, w) ?? w) || LOOK_WORDS.has(w) || LATER_LOOK_WORDS.has(w);
  return later.length && later.every(look) ? first.trim() : void 0;
}
const STOP_WORDS = /* @__PURE__ */ new Set(["a", "an", "the", "and", "of", "for", "with", "on", "vfx", "effects", "effect"]);
const CJK = "[\\u3400-\\u9fff\\uf900-\\ufaff]";
const CJK_RUN = new RegExp(`${CJK}+`, "g");
const HAS_CJK = new RegExp(CJK);
const ZH_SUB_MAX = 12;
const MARKS = new RegExp("[\\u0300-\\u036f]", "g");
const words = (text) => String(text ?? "").normalize("NFD").replace(MARKS, "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
function stem(w) {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}
const nameWords = (name) => [.../* @__PURE__ */ new Set([...words(name), ...words(String(name).replace(/([a-z0-9])([A-Z])/g, "$1 $2"))])];
const phraseOf = (text) => String(text ?? "").toLowerCase().trim().replace(/\s+/g, " ");
const LOCAL_STOP = {
  es: ["que", "se", "efecto", "a", "al", "con", "de", "del", "el", "en", "la", "las", "los", "para", "por", "un", "una", "y"],
  pt: ["se", "ao", "aos", "efeito", "por", "ate", "nas", "que", "numa", "a", "as", "com", "da", "das", "de", "do", "dos", "e", "em", "na", "no", "o", "os", "para", "um", "uma"],
  fr: ["qui", "se", "dans", "s", "effet", "a", "au", "aux", "avec", "d", "de", "des", "du", "en", "et", "l", "la", "le", "les", "pour", "un", "une"],
  de: ["sich", "einem", "einer", "beim", "wird", "eines", "vom", "werden", "effekt", "am", "an", "auf", "aus", "das", "dem", "den", "der", "des", "die", "ein", "eine", "im", "in", "mit", "und", "von", "zu", "zum"],
  ru: ["в", "от", "по", "и", "с", "из", "при", "со", "эффект"],
  ar: ["من", "في", "مع", "عند", "عن"],
  ja: [],
  ko: ["이펙트", "효과"]
};
const LOCAL_RUNS = {
  ja: new RegExp(`[${CJK.slice(1, -1)}\\u3040-\\u30ff\\u31f0-\\u31ff]+`, "g"),
  ko: new RegExp(`[${CJK.slice(1, -1)}\\u1100-\\u11ff\\u3130-\\u318f\\uac00-\\ud7af]+`, "g")
};
const phraseLanguage = (locale) => {
  const lang = locale?.toLowerCase().split("-")[0];
  return lang && Object.hasOwn(LOCAL_STOP, lang) ? lang : void 0;
};
function localWords(text, locale) {
  const lang = phraseLanguage(locale);
  if (!lang) return [];
  const p = text.normalize("NFKC").toLowerCase();
  const keep = (w) => !LOCAL_STOP[lang].includes(w);
  if (lang === "ru") return (p.replace(/\u0451/g, "е").match(/[\p{Script=Cyrillic}0-9]+/gu) ?? []).filter(keep);
  if (lang === "ar") return (p.replace(/[\p{M}\u0640]/gu, "").match(/[\p{Script=Arabic}0-9]+/gu) ?? []).filter(keep);
  const runs = LOCAL_RUNS[lang];
  if (runs) return (p.match(runs) ?? []).filter(keep);
  return words(p.replace(/\u00df/g, "ss").replace(/\u0153/g, "oe")).filter(keep);
}
const PRIORS = { own: 0.8, kind: 0.2, none: 0.05 };
const variantsOf = (row) => (Array.isArray(row.variants) ? row.variants : []).map((v) => typeof v === "string" ? { name: v, about: "" } : { name: String(v?.name ?? ""), about: String(v?.about ?? "") });
const paramNames = (row) => Array.isArray(row.params) ? [...row.params] : Object.keys(row.params ?? {});
const paramAbouts = (row) => Array.isArray(row.params) ? [] : Object.values(row.params ?? {}).map((v) => v && typeof v === "object" && "about" in v ? String(v.about ?? "") : "");
const positiveAbout = (text) => text.replace(/\b(?:no|without)\s+\w+(?:\s+(?:or|and)\s+\w+)?/gi, " ");
const unit = (x, fallback2) => typeof x === "number" && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : fallback2;
function put(keys, key, weight) {
  if (key && (keys.get(key) ?? 0) < weight) keys.set(key, weight);
}
function putZh(keys, phrase, ns = "") {
  put(keys, `${ns}Z:${phrase}`, 10);
  if (phrase.length > ZH_SUB_MAX) return;
  for (let i = 0; i < phrase.length; i += 1) for (let j = i + 1; j <= phrase.length; j += 1) put(keys, `${ns}z:${phrase.slice(i, j)}`, 8);
}
const PRESET_ID = 101;
function standardKeys(row) {
  const keys = /* @__PURE__ */ new Map();
  const latin = (list, weight) => {
    for (const w of list) if (!STOP_WORDS.has(w)) put(keys, stem(w), weight);
  };
  latin([...words(row.id.replace(/[.-]/g, " ")), ...words(row.title)], 10);
  latin((row.find?.en ?? []).flatMap(words), 8);
  latin([...(row.events ?? []).flatMap(words), ...words(row.category)], 6);
  latin([...paramNames(row), ...variantsOf(row).map((v) => v.name)].flatMap(nameWords), 5);
  latin((Array.isArray(row.parts) ? row.parts : []).flatMap(nameWords), 4);
  latin([...variantsOf(row).flatMap((v) => words(v.about)), ...paramAbouts(row).flatMap((t) => words(positiveAbout(t)))], 3);
  latin(words(row.use), 2);
  put(keys, `=${phraseOf(row.id)}`, 100);
  for (const alias of row.aliases ?? []) put(keys, `=${phraseOf(alias)}`, row.aliasVariants?.[alias] ? PRESET_ID : 100);
  const idSegs = row.id.split(".");
  const short = idSegs.length === 2 ? words(idSegs[1]).join(" ") : "";
  const idParts = idSegs.length === 2 ? words(row.id.replace(/[.-]/g, " ")) : [];
  const idStemKey = idParts.length ? [...new Set(idParts.map(stem))].sort().join(" ") : "";
  if (row.title) put(keys, `=${phraseOf(row.title)}`, 20);
  for (const p of [...row.find?.en ?? [], ...row.find?.zh ?? []]) {
    const key = phraseOf(p);
    if (!key) continue;
    const pw = words(key);
    const matchesId = !!(short && (key === short || pw.length === idParts.length && [...new Set(pw.map(stem))].sort().join(" ") === idStemKey));
    put(keys, `=${key}`, matchesId ? 22 : 20);
  }
  for (const first of [row.find?.en?.[0], row.find?.zh?.[0]]) {
    if (first) put(keys, `=${phraseOf(first)}`, phraseOf(first) === short ? 22 : 21);
  }
  for (const p of row.find?.zh ?? []) putZh(keys, phraseOf(p));
  return keys;
}
function addLocalKeys(keys, lang, phrases) {
  const ns = `${lang}:`;
  for (const phrase of phrases) {
    const parts = localWords(phrase, lang);
    if (!parts.length) continue;
    put(keys, `${ns}=${parts.join(" ")}`, phrase === phrases[0] ? 22 : 20);
    for (const word of parts) {
      if (LOCAL_RUNS[lang]) putZh(keys, word, ns);
      else {
        put(keys, ns + word, 8);
        if (word.length >= 3) put(keys, ns + "~" + formOf(word, lang), 8);
      }
    }
  }
}
function effectKeys(row) {
  const keys = standardKeys(row);
  for (const [lang, phrases] of Object.entries(row.find ?? {})) {
    if (Object.hasOwn(LOCAL_STOP, lang) && phrases) addLocalKeys(keys, lang, phrases);
  }
  return keys;
}
function linkKeys(l) {
  const keys = /* @__PURE__ */ new Map();
  for (const phrase of l.k) {
    for (const w of words(phrase)) if (!STOP_WORDS.has(w)) put(keys, stem(w), 10);
    put(keys, `=${phraseOf(phrase)}`, 20);
    for (const run of phraseOf(phrase).match(CJK_RUN) ?? []) putZh(keys, run);
  }
  for (const w of (l.more ?? []).flatMap(words)) if (!STOP_WORDS.has(w)) put(keys, stem(w), 4);
  return keys;
}
function blockedKeys(terms) {
  const out = /* @__PURE__ */ new Set();
  for (const term of terms) {
    const phrase = phraseOf(term);
    if (!phrase) continue;
    out.add(`=${phrase}`);
    const latin = words(phrase);
    if (latin.length === 1) out.add(stem(latin[0]));
    for (const run of phrase.match(CJK_RUN) ?? []) {
      out.add(`Z:${run}`);
      out.add(`z:${run}`);
    }
  }
  return out;
}
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const effectsOf = (l) => typeof l.e === "string" ? [l.e] : [...l.e].map(String);
const effectOrder = (a, b) => words(a.id.replace(/[.-]/g, " ")).length - words(b.id.replace(/[.-]/g, " ")).length || cmp(a.id, b.id);
const linkTie = (a, b) => cmp(a.id, b.id) || cmp(typeof a.e === "string" ? a.e : a.e.join(" "), typeof b.e === "string" ? b.e : b.e.join(" "));
const linkOrder = (a, b) => words(a.k[0]).length - words(b.k[0]).length || linkTie(a, b);
function expandObjects(o, objects) {
  if (o.objects !== false || !objects || objects.length === 0) return o;
  const { objects: _off, ...rest } = o;
  const parts = { ...rest.parts && typeof rest.parts === "object" ? rest.parts : {} };
  for (const name of objects) parts[name] = { ...parts[name] && typeof parts[name] === "object" ? parts[name] : {}, off: true };
  return { ...rest, parts };
}
const LINK_CAP = 256;
const EFFECT_CAP = 2048;
const PRIOR_SCALE = 1e3;
const encode = (weight, prior, size = 0) => (size > 0 ? weight * 16 + Math.min(15, size) : weight) * PRIOR_SCALE + Math.round(unit(prior, 0) * (PRIOR_SCALE - 1));
const titleSize = (title) => Math.max(1, words(title).filter((w) => !STOP_WORDS.has(w) && !Object.hasOwn(COLOR_WORDS, w)).length + (phraseOf(title).match(CJK_RUN) ?? []).length);
const findEntryOf = (row) => ({
  id: row.id,
  title: row.title,
  timing: String(row.timing ?? "once"),
  duration: Number(row.duration ?? 1),
  needs: [...row.needs ?? []],
  elemental: row.elemental === true,
  variants: variantsOf(row).map((v) => v.name),
  target: row.target === true,
  q: unit(row.quality, 1),
  scope: row.scope ?? deriveScope(row),
  ...row.aliasVariants ? { aliasVariants: row.aliasVariants } : {}
});
function buildIndex(rows, input = {}) {
  return buildParts(rows.filter((r) => r.quality !== 0).sort(effectOrder), input, true);
}
function buildParts(sorted, input, complete) {
  const number = new Map(sorted.map((r, i) => [r.id, i]));
  const aliases = {};
  const alias = (from, to) => {
    if (!number.has(from) && number.has(to)) aliases[from] = to;
  };
  for (const row of sorted) for (const a of row.aliases ?? []) alias(String(a), row.id);
  for (const [from, to] of Object.entries(input.aliases ?? {})) alias(from, String(to));
  const ordOf = (id) => number.get(id) ?? number.get(aliases[id] ?? "");
  const blocked = blockedKeys(input.block ?? []), postings = /* @__PURE__ */ new Map();
  const add = (into, key, ord, value, cap2) => {
    if (cap2 === 0 || blocked.has(key)) return;
    let list = into.get(key);
    if (!list) into.set(key, list = []);
    list.push([ord, value]);
    if (cap2 > 0 && list.length >= cap2 * 2) list.sort(postingOrder).length = cap2;
  };
  const addEffects = (keysOfRow) => {
    const byKey = /* @__PURE__ */ new Map();
    sorted.forEach((row, ord) => {
      for (const [key, w] of keysOfRow(row)) add(byKey, key, ord, encode(w, unit(row.quality, 1)), EFFECT_CAP);
    });
    for (const [key, list] of byKey) postings.set(key, capped(list, EFFECT_CAP));
  };
  addEffects(complete ? effectKeys : standardKeys);
  const entries = sorted.map(findEntryOf), dropped = [], kept = [];
  for (const row of input.links ?? []) {
    const ids = effectsOf(row), ords = ids.map(ordOf), unknown = ids.find((_, i) => ords[i] === void 0);
    if (unknown !== void 0 || ids.length === 0 || ids.length > 2) dropped.push({ id: row.id, e: unknown ?? ids.join("+") });
    else kept.push({ row, ords, length: words(row.k[0]).length });
  }
  kept.sort((a, b) => a.length - b.length || linkTie(a.row, b.row));
  const extra = /* @__PURE__ */ new Map(), cap = Math.max(0, Math.trunc(input.cap ?? LINK_CAP));
  let previous, keys = /* @__PURE__ */ new Map(), size = 0;
  const links = kept.map(({ row, ords }, i) => {
    const title = String(row.k[0] ?? ""), p = unit(row.p, 0), prior = p * ords.reduce((q, ord) => q * entries[ord].q, 1);
    if (row.k !== previous?.k || row.more !== previous.more) {
      keys = linkKeys(row);
      size = titleSize(title);
      previous = row;
    }
    for (const [key, w] of keys) add(extra, key, sorted.length + i, encode(w, prior, size), cap);
    const given = Array.isArray(row.o) ? row.o : [row.o ?? {}];
    return {
      id: row.id,
      e: ords,
      title,
      p,
      level: row.level === "judged" ? "judged" : "compiled",
      o: ords.map((ord, j) => {
        const o = { ...given[j] ?? {} };
        const former = entries[ord]?.aliasVariants?.[effectsOf(row)[j]];
        if (former && o.variant === void 0) o.variant = former;
        if (sorted[ord]?.bare === "n" && o.objects === false) delete o.objects;
        return expandObjects(o, sorted[ord]?.objects);
      })
    };
  });
  kept.length = 0;
  for (const [key, list] of extra) postings.set(key, [...postings.get(key) ?? [], ...capped(list, cap)]);
  extra.clear();
  addTranslations(postings, input.i18n, blocked, EFFECT_CAP + cap);
  let kinds = [];
  for (const k of input.kinds ?? []) {
    const lead = ordOf(k.lead);
    if (lead === void 0) dropped.push({ id: `kind:${k.id}`, e: k.lead });
    else {
      const vocabulary2 = [...words(k.id), ...k.words.flatMap(words)];
      const modes = k.modes?.map((mode) => words(mode).map(stem).join(" ")).filter(Boolean).sort((a, b) => b.length - a.length);
      kinds.push({ id: k.id, words: [...new Set(vocabulary2.filter((w) => !STOP_WORDS.has(w)).map(stem))], lead, ...modes?.length ? { modes } : {} });
    }
  }
  if (kinds.length === 0) {
    const lead = /* @__PURE__ */ new Map();
    entries.forEach((e, ord) => {
      const cat = String(sorted[ord]?.category ?? e.id.split(".")[0]), best = lead.get(cat);
      if (best === void 0 || e.q > entries[best].q) lead.set(cat, ord);
    });
    kinds = [...lead].sort((a, b) => cmp(a[0], b[0])).map(([cat, ord]) => ({ id: cat, words: words(cat).map(stem), lead: ord }));
  }
  const graded = sorted.filter((r) => r.fit), fit = graded.length ? Object.fromEntries(graded.map((r) => [r.id, r.fit])) : void 0;
  const index = { effects: entries, links, kinds, postings, aliases, priors: { ...PRIORS, ...input.priors }, dropped, ...fit ? { fit } : {} };
  if (complete) {
    const hints = languageHints(sorted, input.dictionaries);
    if (Object.keys(hints).length) {
      index.hints = hints;
      index.clues = tieClues(sorted, input, postings, entries.length);
    }
    if (input.dictionaries) index.dictionaries = input.dictionaries.ja ? { ...input.dictionaries, ja: japaneseDictionary(sorted, input.dictionaries.ja) } : input.dictionaries;
  } else {
    const loaded = /* @__PURE__ */ new Set();
    const load = (lang) => {
      if (loaded.has(lang)) return;
      input.phrases?.require(lang);
      addEffects((row) => {
        const k = /* @__PURE__ */ new Map();
        if (row.find?.[lang]) addLocalKeys(k, lang, row.find[lang]);
        return k;
      });
      loaded.add(lang);
    };
    if (input.dictionaries) {
      const dictionaries = input.dictionaries;
      let ja;
      const lazy = {};
      for (const lang of Object.keys(dictionaries)) Object.defineProperty(lazy, lang, { enumerable: true, get: () => lang === "ja" ? ja ??= japaneseDictionary(sorted, dictionaries.ja) : dictionaries[lang] });
      index.dictionaries = lazy;
    }
    pending.set(index, { sorted, input, load });
  }
  return index;
}
function japaneseDictionary(rows, dictionary) {
  const ja = { ...dictionary };
  for (const row of rows) for (const phrase of row.find?.ja ?? []) {
    for (const run of localWords(phrase, "ja")) ja[run] ??= [""];
  }
  return ja;
}
const pending = /* @__PURE__ */ new WeakMap();
function addTranslations(postings, tables, blocked, cap) {
  const put2 = (key, found) => {
    if (blocked.has(key) || found.length === 0) return;
    const merged = new Map(found);
    const had = postings.get(key) ?? [];
    for (let i = 0; i + 1 < had.length; i += 2) merged.set(had[i], Math.max(merged.get(had[i]) ?? 0, had[i + 1]));
    postings.set(key, capped([...merged], cap));
  };
  const pairs = (list = []) => {
    const out = [];
    for (let i = 0; i + 1 < list.length; i += 2) out.push([list[i], list[i + 1]]);
    return out;
  };
  for (const table of Object.values(tables ?? {})) {
    for (const [term, tokens] of Object.entries(table ?? {})) {
      if (!Array.isArray(tokens)) continue;
      const english = tokens.flatMap(words).filter((w) => !STOP_WORDS.has(w));
      if (english.length === 0) continue;
      const best = /* @__PURE__ */ new Map();
      const seen = /* @__PURE__ */ new Map();
      for (const w of english) {
        for (const [ord, v] of pairs(postings.get(stem(w)))) {
          seen.set(ord, (seen.get(ord) ?? 0) + 1);
          if (v > (best.get(ord) ?? -1)) best.set(ord, v);
        }
      }
      const every = [...best].filter(([ord]) => seen.get(ord) === english.length);
      const found = every.length > 0 ? every : [...best];
      const phrase = phraseOf(term);
      const latin = words(phrase);
      const exact = pairs(postings.get(`=${phraseOf(tokens.join(" "))}`));
      if (HAS_CJK.test(phrase)) for (const run of phrase.match(CJK_RUN) ?? []) put2(`Z:${run}`, found);
      else if (latin.length === 1 && !STOP_WORDS.has(latin[0])) {
        const key = stem(latin[0]);
        if (!english.some((w) => stem(w) === key)) put2(key, found);
      }
      put2(`=${phrase}`, exact.length > 0 || latin.length <= 1 ? exact : found);
    }
  }
}
const postingOrder = (a, b) => b[1] - a[1] || a[0] - b[0];
function capped(list, cap) {
  list.sort(postingOrder);
  const out = [];
  for (const [ord, value] of list.slice(0, cap)) out.push(ord, value);
  return out;
}
function fnv1a(text, seed = 2166136261) {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
const hex8 = (n) => n.toString(16).padStart(8, "0");
const bucketOf = (key, buckets) => {
  const start = /^(?:ja:|ko:)?[zZ]:/.exec(key)?.[0];
  return fnv1a(start ? start.toLowerCase() + key.charAt(start.length) : key) % buckets;
};
const QUERY_LOOK_WORDS = new Set("medieval storybook fairytale painterly handpainted handdrawn illustrated cartoon cartoony toon comic kawaii cozy cosy whimsical anime manga jrpg shonen celshaded pixel pixelated pixelart retro 8bit 16bit lofi voxel scifi cyber cyberpunk synthwave vaporwave futuristic steampunk gothic grim grimdark noir gritty cinematic filmic realistic photoreal photorealistic lowpoly minimalist vintage rustic sumi sumie watercolor watercolour calligraphy woodcut monochrome".split(" "));
const STRONG_VISIBLE_HEADS = new Set("puff poof smoke dust mist fog haze steam vapor vapour cloud plume billow ash soot cinder ember pollen spore mote speck fleck wisp spark sparkle glint glitter twinkle shimmer starburst flare flash glow aura halo pillar beam ray shaft ripple shockwave arc bolt lightning flame blaze inferno tendril ribbon streak swirl vortex whirl whirlwind tornado cyclone spiral glare sheen radiance caustic afterimage mirage debris rubble clod chunk shard fragment splinter chip pebble gravel splash splatter splat droplet drip foam froth bubble spray shower fountain geyser ooze confetti petal leaf feather flutter firefly butterfly moth snowflake flake flurry swarm drift snowfall blizzard hail firework".split(" "));
const CONTEXT_VISIBLE_HEADS = new Set("burst ring wave shock pulse star pop shatter crumble drop trail orb sphere dome light fire ice frost snow rain water ink blood mud dirt sand stone rock wood glass crystal metal shadow energy plasma poison toxic acid arcane slime coin rune sigil glyph slash swipe crack fissure rift vine root thorn stream jet spill puddle explosion blast".split(" "));
const VISIBLE_MODIFIERS = new Set("red orange yellow gold golden green cyan blue violet purple pink white black silver teal magenta brown grey gray crimson scarlet ruby emerald jade sapphire indigo azure lavender ivory bronze brass copper turquoise amber lime pastel rainbow prismatic iridescent chromatic warm cool cold hot bright dark dim pale deep vivid vibrant muted faint soft gentle subtle fiery icy frosty frozen molten tiny small big huge giant slow fast quick lingering intense violent sparse dense wide narrow upward downward leftward rightward clockwise counterclockwise radial expanding floating falling rising drifting swirling spinning rotating glowing shimmering flaming blazing burning smoldering cracking shattering splashing bursting popping flickering pulsing sparkling glittering cascading billowing wispy thick thin heavy light sharp jagged wet muddy dusty sandy smoky misty foggy steamy metallic wooden stony rocky glassy crystalline healing soothing ethereal spectral ghostly shadowy mystic magical magic holy sacred divine celestial cosmic solar lunar astral static kinetic electric electrical toxic acidic venomous poisonous dust smoke steam ash sand dirt mud water foam ice frost snow fire flame ember spark metal wood stone rock glass crystal ink blood slime poison acid venom shadow light energy plasma lightning leaf petal feather pollen firefly coin star bubble shock shimmer glitter confetti rune sigil glyph arcane void wind earth nature lava magma iron steel".split(" "));
const STANDALONE_VISIBLE_TAIL = new Set("petals confetti bubbles droplets splinters shards debris feathers leaves fireflies snowflakes ripples tendrils wisps motes cinders pollen spores poof puff".split(" "));
const OCCASION_TRIGGERS = new Set("build built building construct constructed construction place placed placement deploy deployed deployment erect erected install installed upgrade upgraded upgrading repair repaired repairing fix fixed craft crafted crafting smelt smelted smelting brew brewed brewing finish finished finishing complete completed completing online ready awaken awakened awakening hatch hatched hatching plant planted planting socket socketed enchant enchanted enchanting learn learned research researched summon summoned summoning spawn spawned spawning appear appeared appearing entrance enter entered entering lit activate activated activating activation trigger triggered triggering proc procced tick ticking death die died dying defeat defeated kill killed slay slain destroy destroyed destruction banish banished vanish vanished collapse collapsed collapsing defuse defused clear cleared capture captured drain drained consume consumed drink drank chop chopped harvest harvested catch caught collect collected pickup picked unlock unlocked unlocking pull pulled bounce bounced dock docked launch launched boil boiled boiling read pray prayed rest rested smite success succeed reach reached attack strike struck hit crit critical parry parried block blocked counter counterattack cast casting shot shoot reload reloaded overcharge overcharged raise raised jump jumped land landed landing dash dashed sprint sprinted dodge dodged step stepped blink teleport teleported attach attached slam slammed revive revived resurrect resurrected levelup respawn respawned stun stunned".split(" "));
const PURE_SINGLE_OCCASION_TRIGGERS = new Set("counterattack upgrade upgraded built constructed construction deployed deployment placement defeated destroyed unlocked triggered parried resurrected crafted harvested levelup respawn checkpoint waypoint achievement lockpick overcharge".split(" "));
const OCCASION_ACTORS_OBJECTS = new Set("player hero ally teammate character unit npc entity actor caster fighter warrior knight mage wizard archer rogue paladin priest alchemist ranger assassin monk druid pet mount companion enemy foe mob minion creep monster boss goblin orc troll skeleton zombie slime golem demon ghost phantom spirit vampire spider dragon drone mech robot elemental creature bandit raider guard sentinel soldier troop squad horde decoy bee fish sniper tower turret building base castle fortress fort outpost barracks farmhouse windmill shrine altar temple bridge wall gate door hatch chest crate barrel box pot urn jar mirror statue furnace forge anvil workshop sawmill reactor generator mine ore quarry tree crop seed garden hive camp campfire cauldron beacon lantern bell scroll book card deck flag banner wagon boat ship vehicle tank car trap spike lever switch button pressure plate lock lockpick key checkpoint waypoint portal warp egg puddle pit cliff ledge weapon sword blade bow gun rifle cannon bomb grenade armor armour shield barrier potion elixir gem item loot bounty quest mission stage wave round level rank skill talent ability spell curse rune ritual achievement trade research combo ultimate mana health hp stamina status alchemy grapple stealth secret ground iron rare double heavy tool rockslide landslide avalanche earthquake quake".split(" "));
const OCCASION_PREFIX_MODS = new Set("fire frost ice snow water wind earth mud sand stone wood iron steel crystal poison toxic burn freeze bleed arcane holy shadow lightning healing dark light big small large heavy light rare epic common magic magical fireball".split(" "));
const OCCASION_PREPS = /* @__PURE__ */ new Set(["on", "when", "upon", "after", "during", "for"]);
const MODIFIER_CONJ = /* @__PURE__ */ new Set(["with", "featuring", "plus", "having"]);
const SPATIAL_NON_OCC_PREPS = new Set("under over above below around behind near beside beneath underneath across inside outside from into onto through between against where".split(" "));
const NON_OCCASION_PREPS = /* @__PURE__ */ new Set([...SPATIAL_NON_OCC_PREPS, ...MODIFIER_CONJ]);
const SPATIAL_SURFACE_WORDS = new Set("ground floor screen surface water ice wall ceiling air sky roof table desk".split(" "));
const SPATIAL_OBJECT_ENDINGS = new Set("sword blade weapon staff bow axe spear shield armor armour helmet button icon card tile slot tower wall door gate chest floor ground surface water ice character hero player enemy boss unit building tree rock stone plant crop flower pot anvil forge bridge boat ship".split(" "));
const TRIGGER_CONJ_WORDS = /* @__PURE__ */ new Set(["and"]);
const PURE_SUFFIX_TRIGGERS = new Set("build built upgrade upgraded death defeat defeated unlock unlocked spawn spawned".split(" "));
const NARRATIVE_CLAUSE_RE = /\b(?:the|a|an)\s+[a-z]+\s+[a-z]{3,}s\b.*\band\b.*\b[a-z]{3,}s\b|\bis\s+an?\b|\band\s+(?:reappears|disappears|spreads|fades|vanishes)\b/i;
function isStrongVisWord(w) {
  if (w === "leaves" || w === "leaf") return true;
  if (w === "leave") return false;
  const st = stem(w);
  return STRONG_VISIBLE_HEADS.has(w) || STRONG_VISIBLE_HEADS.has(st);
}
function isContextVisWord(w) {
  const st = stem(w);
  return CONTEXT_VISIBLE_HEADS.has(w) || CONTEXT_VISIBLE_HEADS.has(st);
}
function isVisModWord(w) {
  if (w === "leaves" || w === "leaf") return true;
  if (w === "leave") return false;
  const st = stem(w);
  return VISIBLE_MODIFIERS.has(w) || VISIBLE_MODIFIERS.has(st) || Object.hasOwn(COLOR_WORDS, w) || manner(w) || Object.hasOwn(ELEMENT_ALIASES, w);
}
function isOccasionObjWord(w) {
  const st = stem(w);
  return OCCASION_ACTORS_OBJECTS.has(w) || OCCASION_ACTORS_OBJECTS.has(st);
}
function isDirectOccTrigger(w, allowThirdPersonS = false) {
  if (OCCASION_TRIGGERS.has(w)) return true;
  if (allowThirdPersonS) return OCCASION_TRIGGERS.has(stem(w));
  return false;
}
function isContextualOccTrigger(tokens, idx) {
  const w = tokens[idx], st = stem(w), prev = idx > 0 ? tokens[idx - 1] : "", next = idx + 1 < tokens.length ? tokens[idx + 1] : "";
  if (w === "up" && (prev === "level" || prev === "rank" || prev === "power")) return true;
  if (st === "drop" && (prev === "loot" || prev === "item" || prev === "coin" || prev === "boss" || prev === "enemy" || prev === "supply" || prev === "air")) return true;
  if (st === "break" || w === "broken" || w === "breaking") {
    if (idx > 0 && (prev === "shield" || prev === "guard" || prev === "armor" || prev === "armour" || prev === "barrier" || prev === "mirror" || prev === "wall" || prev === "gate" || prev === "door" || prev === "crate" || prev === "barrel" || prev === "pot" || prev === "lock" || prev === "tool" || prev === "weapon")) return true;
  }
  if (st === "open" || w === "opened" || w === "opening") {
    if (idx > 0 && (prev === "chest" || prev === "door" || prev === "gate" || prev === "wall" || prev === "portal" || prev === "crate" || prev === "box" || prev === "vault" || prev === "hatch")) return true;
  }
  if (st === "spring" && (prev === "trap" || prev === "spike" || prev === "snare" || prev === "plate" || prev === "lock")) return true;
  if (st === "bloom" && (prev === "tree" || prev === "flower" || prev === "crop" || prev === "plant" || prev === "vine" || prev === "bush")) return true;
  if (st === "fade" && (prev === "spirit" || prev === "ghost" || prev === "phantom" || prev === "enemy" || prev === "boss" || prev === "minion" || prev === "ally" || prev === "hero" || prev === "vampire")) return true;
  if (st === "cut" && (prev === "sawmill" || prev === "wood" || prev === "tree" || prev === "gem" || prev === "sword" || prev === "blade")) return true;
  if (st === "start" && (prev === "dash" || prev === "wave" || prev === "level" || prev === "round" || prev === "battle" || prev === "match" || prev === "race" || prev === "sprint" || prev === "stage")) return true;
  if (st === "mine" && (prev === "crystal" || prev === "ore" || prev === "gold" || prev === "gem" || prev === "rock" || prev === "stone" || next === "ore" || next === "crystal" || next === "gem" || next === "gold" || next === "rock" || next === "stone")) return true;
  if (st === "roll" && (prev === "dodge" || prev === "tumble" || prev === "dice")) return true;
  if (st === "slide" && (prev === "wall" || prev === "ground" || prev === "dash" || prev === "power")) return true;
  if (st === "dive" && (prev === "water" || prev === "dodge" || prev === "sky" || prev === "air" || prev === "bomb")) return true;
  if (st === "ring" && (prev === "bell" || prev === "alarm" || prev === "gong")) return true;
  if (st === "light" && (prev === "lantern" || prev === "torch" || prev === "candle" || prev === "beacon" || prev === "lamp" || prev === "campfire" || prev === "brazier")) return true;
  if (st === "pop" && (prev === "decoy" || prev === "balloon" || prev === "trap")) return true;
  if (st === "explosion" && idx > 0 && isOccasionObjWord(prev) && !Object.hasOwn(ELEMENT_ALIASES, prev) && prev !== "fire" && prev !== "energy" && prev !== "plasma" && prev !== "magic") return true;
  if (st === "shatter" && idx > 0 && (prev === "armor" || prev === "armour" || prev === "shield" || prev === "barrier" || prev === "mirror" || prev === "wall" || prev === "gate" || prev === "door" || prev === "statue")) return true;
  if (st === "burst" && idx > 0 && (prev === "sprint" || prev === "dash" || prev === "speed")) return true;
  if (w === "water" && (next === "garden" || next === "crop" || next === "crops" || next === "plant" || next === "plants" || next === "farm" || next === "flower" || next === "flowers")) return true;
  return false;
}
function isValidVisibleSlice(slice, kindStems, allowSingleGeneric = false) {
  if (!slice.length || slice[0] === "with" || slice[0] === "and" || NON_OCCASION_PREPS.has(slice[0])) return false;
  const content = slice.filter((w) => !STOP_WORDS.has(w) && !TRIGGER_CONJ_WORDS.has(w) && !MODIFIER_CONJ.has(w) && !QUERY_LOOK_WORDS.has(w));
  if (!content.length) return false;
  const nonManner = content.filter((w) => !manner(w));
  if (!nonManner.length) return false;
  if (nonManner.length === 1 && !allowSingleGeneric && !STANDALONE_VISIBLE_TAIL.has(nonManner[0])) return false;
  let hasStrong = false, hasContextHead = false, hasVisMod = false;
  for (const w of content) {
    const st = stem(w);
    const strong = isStrongVisWord(w) || Boolean(kindStems?.has(st));
    const ctx = isContextVisWord(w);
    const mod = isVisModWord(w);
    if (!strong && !ctx && !mod) return false;
    if (strong) hasStrong = true;
    if (ctx) hasContextHead = true;
    if (mod && !strong) hasVisMod = true;
  }
  if (hasStrong) return true;
  if (nonManner.length >= 2 && hasContextHead && (hasVisMod || nonManner.filter(isContextVisWord).length >= 2)) {
    return true;
  }
  return false;
}
function isKnownOccasionPrefixWord(tokens, idx, allowThirdPersonS = false) {
  const w = tokens[idx];
  if (STOP_WORDS.has(w) || QUERY_LOOK_WORDS.has(w)) return true;
  if (isDirectOccTrigger(w, allowThirdPersonS) || isContextualOccTrigger(tokens, idx) || isOccasionObjWord(w)) return true;
  const st = stem(w);
  return OCCASION_PREFIX_MODS.has(w) || OCCASION_PREFIX_MODS.has(st);
}
function isValidOccasionPrefix(tokens, end) {
  if (end <= 0) return false;
  const rawPrefix = tokens.slice(0, end);
  for (let i = 0; i < end; i++) {
    if (!isKnownOccasionPrefixWord(tokens, i)) return false;
  }
  const prefix = rawPrefix.filter((w) => !STOP_WORDS.has(w) && !QUERY_LOOK_WORDS.has(w));
  if (!prefix.length) return false;
  if (prefix.length === 1) {
    return PURE_SINGLE_OCCASION_TRIGGERS.has(prefix[0]) || PURE_SINGLE_OCCASION_TRIGGERS.has(stem(prefix[0]));
  }
  const last = prefix.at(-1), lastIdx = end - 1;
  if (last === "strike" && (prefix[0] === "lightning" || prefix[0] === "meteor" || prefix[0] === "orbital" || prefix[0] === "air")) return false;
  if (isDirectOccTrigger(last) || isContextualOccTrigger(tokens, lastIdx)) {
    return true;
  }
  if (isOccasionObjWord(last)) {
    for (let i = 0; i < end - 1; i++) {
      if (isDirectOccTrigger(tokens[i]) || isContextualOccTrigger(tokens, i)) return true;
    }
  }
  return false;
}
function isValidOccasionSuffix(tokens, start) {
  if (start > 0 && (NON_OCCASION_PREPS.has(tokens[start - 1]) || tokens[start - 1] === "of")) return false;
  const suffix = tokens.slice(start).filter((w) => !STOP_WORDS.has(w) && !QUERY_LOOK_WORDS.has(w));
  if (suffix.length !== 2) return false;
  if (suffix.some((w) => isStrongVisWord(w) || w.endsWith("ing"))) return false;
  const [a, b] = suffix;
  return isOccasionObjWord(a) && (PURE_SUFFIX_TRIGGERS.has(b) || a === "level" && b === "up") || PURE_SUFFIX_TRIGGERS.has(a) && isOccasionObjWord(b);
}
function classifyQueryRoles(input, themes = [], kindStems) {
  const rawStr = typeof input === "string" ? input : input.join(" ");
  const raw = typeof input === "string" ? words(input) : [...input];
  const themeSet = new Set(themes);
  const isLook = (w) => QUERY_LOOK_WORDS.has(w) || themeSet.has(own(THEME_ALIASES, w) ?? w);
  const defaultResult = () => {
    const terms2 = [];
    const visible2 = [], look2 = [];
    for (const w of raw) {
      if (STOP_WORDS.has(w) || FUNCTION_WORDS.has(w)) continue;
      const role = isLook(w) ? "look" : "visible";
      terms2.push({ word: w, stem: stem(w), role });
      (role === "look" ? look2 : visible2).push(w);
    }
    return { hasVisibleAndOccasion: false, terms: terms2, visible: visible2, look: look2, occasion: [], visibleQuery: visible2.join(" ") };
  };
  if (raw.length < 2 || HAS_CJK.test(rawStr) || /^[a-z0-9-]+\.[a-z0-9-]+$/i.test(rawStr.trim())) return defaultResult();
  if (NARRATIVE_CLAUSE_RE.test(rawStr)) return defaultResult();
  let visSlice = null;
  let occSlice = null;
  for (let p = 1; p < raw.length - 1; p++) {
    const prep = raw[p];
    if (!OCCASION_PREPS.has(prep)) continue;
    const left = raw.slice(0, p);
    const right = raw.slice(p + 1);
    const rightContent = right.filter((w) => !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w) && !isLook(w));
    if (!rightContent.length) continue;
    if (prep === "on") {
      if (rightContent.every((w) => SPATIAL_SURFACE_WORDS.has(w) || SPATIAL_SURFACE_WORDS.has(stem(w)))) continue;
      const lastRight = rightContent.at(-1);
      if (SPATIAL_OBJECT_ENDINGS.has(lastRight) || SPATIAL_OBJECT_ENDINGS.has(stem(lastRight))) continue;
    }
    const allowThirdPerson = prep === "when" || prep === "upon" || prep === "after";
    const rightAllKnownOcc = rightContent.every((_, idx) => isKnownOccasionPrefixWord(rightContent, idx, allowThirdPerson));
    const rightHasTrig = rightContent.some((w, idx) => isDirectOccTrigger(w, allowThirdPerson) || isContextualOccTrigger(rightContent, idx));
    const allowSingle = allowThirdPerson;
    if (rightAllKnownOcc && rightHasTrig && isValidVisibleSlice(left, kindStems, allowSingle)) {
      visSlice = left;
      occSlice = right;
      break;
    }
  }
  const body = !visSlice && OCCASION_PREPS.has(raw[0]) && raw.length >= 4 ? raw.slice(1) : raw;
  const hasSpatialPrep = body.some((w) => SPATIAL_NON_OCC_PREPS.has(w) || w === "of");
  if (!visSlice && !hasSpatialPrep && body.length >= 2) {
    let bestK = -1;
    for (let k = 1; k < body.length; k++) {
      if (body.slice(0, k).some((w) => MODIFIER_CONJ.has(w))) break;
      const tailSlice = body.slice(k);
      const modIdxInTail = tailSlice.findIndex((w) => MODIFIER_CONJ.has(w));
      const visHeadCheck = modIdxInTail > 0 ? tailSlice.slice(0, modIdxInTail) : tailSlice;
      if (isValidOccasionPrefix(body, k) && isValidVisibleSlice(visHeadCheck, kindStems, false)) {
        bestK = k;
      }
    }
    if (bestK > 0) {
      occSlice = body.slice(0, bestK);
      visSlice = body.slice(bestK);
    }
  }
  if (!visSlice && !raw.some((w) => NON_OCCASION_PREPS.has(w) || OCCASION_PREPS.has(w) || w === "of") && raw.length >= 3) {
    for (let k = 1; k <= raw.length - 2; k++) {
      if (isValidVisibleSlice(raw.slice(0, k), kindStems, false) && isValidOccasionSuffix(raw, k)) {
        visSlice = raw.slice(0, k);
        occSlice = raw.slice(k);
        break;
      }
    }
  }
  if (!visSlice || !occSlice) return defaultResult();
  const visible = [], look = [], occasion = [];
  const terms = [];
  for (const w of occSlice) {
    if (STOP_WORDS.has(w) || FUNCTION_WORDS.has(w)) continue;
    const role = isLook(w) ? "look" : "occasion";
    terms.push({ word: w, stem: stem(w), role });
    (role === "look" ? look : occasion).push(w);
  }
  for (const w of visSlice) {
    if (STOP_WORDS.has(w) || FUNCTION_WORDS.has(w) || MODIFIER_CONJ.has(w)) continue;
    const role = isLook(w) ? "look" : "visible";
    terms.push({ word: w, stem: stem(w), role });
    (role === "look" ? look : visible).push(w);
  }
  if (!visible.length || !occasion.length) return defaultResult();
  return { hasVisibleAndOccasion: true, terms, visible, visibleRaw: visSlice, look, occasion, visibleQuery: visible.join(" ") };
}
const LOOK_FAMILY_KEYWORDS = {
  medieval_fantasy: new Set("medieval storybook fantasy fairytale feudal knightly rustic parchment painted handpainted illustrated pastoral woodland tavern castle kingdom watercolor watercolour".split(" ")),
  cozy_cartoon: new Set("cozy cosy cartoon cartoony toon kawaii cute whimsical cheerful wholesome kids playful candy bubbly celshaded comic farming".split(" ")),
  dark_gothic: new Set("gothic grim grimdark horror souls soulslike eldritch macabre bleak creepy haunted noir gritty occult vampire".split(" ")),
  scifi_neon: new Set("scifi cyber cyberpunk neon synthwave vaporwave futuristic hologram holographic tron mecha outrun tech digital".split(" ")),
  pixel_retro: new Set("pixel pixelated pixelart retro 8bit 16bit gameboy voxel lofi chiptune".split(" ")),
  anime_bright: new Set("anime manga jrpg shonen".split(" ")),
  ink_brush: new Set("ink sumi sumie brush brushwork calligraphy woodcut inkwash ukiyo".split(" "))
};
const CLASH_SCIFI_TECH = new Set("tech hologram holographic cyber cyberpunk scifi neon glitch circuit circuitry digital laser hud scanline wireframe matrix synthwave vaporwave tron keycard terminal crt lcd binary telemetry radar drone mech robot cyborg spaceship starship arcade vhs cctv modem microchip".split(" "));
const CLASH_SCIFI_TECH_COZY = new Set("tech hologram holographic cyber cyberpunk glitch circuit digital matrix wireframe scanline crt keycard terminal binary".split(" "));
const CLASH_GORE_HORROR = new Set("gore gory blood bloody skull skulls horror demonic demon hellish eldritch macabre corpse viscera grimdark necrotic gruesome brutal".split(" "));
const CLASH_GORE_GRITTY = new Set("gore gory horror skull skulls gritty realism realistic photoreal photorealistic rustic corpse viscera macabre bleak grimdark".split(" "));
const CLASH_FESTIVE_COZY = new Set("confetti rainbow candy pastel kawaii cute cheerful party balloon balloons unicorn birthday pinata bubblegum cupcake lollipop cartoon toon".split(" "));
const CLASH_PAINTERLY_PHOTO = new Set("watercolor watercolour oil photoreal photorealistic sumi sumie calligraphy brushstroke gouache impasto fresco charcoal etching woodcut photographic".split(" "));
const CLASH_MEDIEVAL_RUSTIC = new Set("medieval parchment woodcut rustic hay haystack storybook fairytale feudal quill thatch barn plough wagon tavern peasant cottage pastoral farmhouse windmill cauldron heraldic catapult trebuchet".split(" "));
const CLASH_PIXEL_DIGITAL = new Set("pixel pixelated pixelart 8bit 16bit voxel lowpoly".split(" "));
function normalizeStyleText(text) {
  const s = String(text ?? "").toLowerCase().replace(/\bsci[- ]?fi\b/g, "scifi").replace(/\bcel[- ]?(?:shaded|shading)\b/g, "celshaded").replace(/\b(8|16)[- ]?bit\b/g, "$1bit").replace(/\blo[- ]?fi\b/g, "lofi").replace(/\blow[- ]?poly\b/g, "lowpoly").replace(/\bhand[- ]?(painted|drawn)\b/g, "hand$1").replace(/\bsumi[- ]?e\b/g, "sumie").replace(/\bink[- ]?brush\b/g, "ink brush").replace(/\boil[- ]?paint(?:ing|ed)?\b/g, "oil").replace(/\bpixel[- ]?art\b/g, "pixelart");
  return words(s);
}
function parseLookFamilies(lookText) {
  const fams = /* @__PURE__ */ new Set();
  if (!lookText || typeof lookText !== "string") return fams;
  const ws = normalizeStyleText(lookText);
  const wSet = new Set(ws);
  for (const [fam, vocab] of Object.entries(LOOK_FAMILY_KEYWORDS)) {
    if (ws.some((w) => vocab.has(w))) fams.add(fam);
  }
  if (wSet.has("dark") && !fams.has("scifi_neon") && !fams.has("cozy_cartoon") && !fams.has("anime_bright")) {
    if (fams.has("dark_gothic") || !fams.size) fams.add("dark_gothic");
  }
  if (wSet.has("cel") && wSet.has("bright")) fams.add("anime_bright");
  return fams;
}
function forbiddenClashMarkers(lookText, queryText = "") {
  const fams = parseLookFamilies(lookText);
  if (!fams.size) return /* @__PURE__ */ new Set();
  const forbidden = /* @__PURE__ */ new Set();
  const addAll = (s) => {
    for (const x of s) forbidden.add(x);
  };
  if (fams.has("medieval_fantasy") && !fams.has("scifi_neon")) addAll(CLASH_SCIFI_TECH);
  if (fams.has("cozy_cartoon")) {
    if (!fams.has("scifi_neon")) addAll(CLASH_SCIFI_TECH_COZY);
    if (!fams.has("dark_gothic")) addAll(CLASH_GORE_HORROR);
  }
  if (fams.has("dark_gothic")) {
    if (!fams.has("scifi_neon")) addAll(CLASH_SCIFI_TECH);
    if (!fams.has("cozy_cartoon")) addAll(CLASH_FESTIVE_COZY);
  }
  if (fams.has("scifi_neon") && !fams.has("medieval_fantasy")) addAll(CLASH_MEDIEVAL_RUSTIC);
  if (fams.has("pixel_retro") && !fams.has("ink_brush") && !fams.has("medieval_fantasy")) addAll(CLASH_PAINTERLY_PHOTO);
  if (fams.has("anime_bright") && !fams.has("dark_gothic")) addAll(CLASH_GORE_GRITTY);
  if (fams.has("ink_brush")) {
    if (!fams.has("scifi_neon")) addAll(CLASH_SCIFI_TECH);
    if (!fams.has("pixel_retro")) addAll(CLASH_PIXEL_DIGITAL);
  }
  if (queryText) {
    const qNorm = normalizeStyleText(queryText);
    const qSet = /* @__PURE__ */ new Set();
    for (const w of qNorm) {
      qSet.add(w);
      qSet.add(stem(w));
      for (const s of own(SYNONYMS, w) ?? own(SYNONYMS, stem(w)) ?? []) {
        qSet.add(s);
        qSet.add(stem(s));
      }
    }
    for (const m of [...forbidden]) {
      if (qSet.has(m) || qSet.has(stem(m))) forbidden.delete(m);
    }
    if (qSet.has("hologram") || qSet.has("cyber") || qSet.has("scifi") || qSet.has("neon") || qSet.has("tech") || qSet.has("laser") || qSet.has("glitch") || qSet.has("circuit") || qSet.has("digital")) {
      for (const x of CLASH_SCIFI_TECH) forbidden.delete(x);
    }
    if (qSet.has("blood") || qSet.has("bleed") || qSet.has("skull") || qSet.has("gore") || qSet.has("horror") || qSet.has("demon")) {
      for (const x of CLASH_GORE_HORROR) forbidden.delete(x);
    }
    if (qSet.has("confetti") || qSet.has("rainbow") || qSet.has("candy") || qSet.has("pastel")) {
      for (const x of CLASH_FESTIVE_COZY) forbidden.delete(x);
    }
    if (qSet.has("mud") || qSet.has("rustic")) forbidden.delete("rustic");
  }
  return forbidden;
}
function effectStyleClash(cand, lookText, queryText = "", precomputedForbidden) {
  const forbidden = precomputedForbidden ?? forbiddenClashMarkers(lookText, queryText);
  if (!forbidden.size) return 0;
  const dot = cand.id.indexOf(".");
  const cat = (cand.category ?? (dot >= 0 ? cand.id.slice(0, dot) : "")).toLowerCase();
  if (cat && (forbidden.has(cat) || forbidden.has(stem(cat)))) return 1;
  const slug = dot >= 0 ? cand.id.slice(dot + 1) : cand.id;
  const primary = normalizeStyleText(`${slug.replace(/-/g, " ")} ${cand.title ?? ""}`);
  for (const w of primary) {
    if (forbidden.has(w) || forbidden.has(stem(w))) return 1;
  }
  if (cand.text) {
    const secondary = normalizeStyleText(cand.text);
    for (const w of secondary) {
      if (forbidden.has(w) || forbidden.has(stem(w))) return 0.6;
    }
  }
  return 0;
}
const STAGE = new RegExp([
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
const EXTRA_STAGE = /,?\s+(?:leaving(?=\s+(?:an?|the)\b)|and(?=\s+(?:landing|takeoff|arrival|departure)\s+\w))\s+/i;
const hasStageSubject = (part) => words(part).some((w) => !STOP_WORDS.has(w));
const stageModifier = (w) => Object.hasOwn(COLOR_WORDS, w) || manner(w) || /^(?:bright|dark|dim|pale)$/.test(w);
function sharedStageSubject(before, right) {
  const left = words(before).filter((w) => !STOP_WORDS.has(w));
  const next = words(right.replace(/\s+again$/i, "")).filter((w) => !STOP_WORDS.has(w));
  return left.length > 0 && left.every(stageModifier) || next.length > 0 && next.every(stageModifier);
}
function splitQuery(query) {
  let text = query.trim();
  const whole = [text];
  if (/[^\x00-\x7f\s→’“”–—]/u.test(text)) return whole;
  text = text.replace(/\bleaving\s+((?:an?|the)(?:\s+[\w'-]+){1,6})\s+behind$/i, "leaving behind $1").replace(/\band\s+((?:an?|the)(?:\s+[\w'-]+){1,6})\s+afterwards?$/i, "and finally $1");
  const clauses = [];
  let start = 0;
  for (const match of text.matchAll(STAGE)) {
    const before = text.slice(start, match.index).trim();
    const end = match.index + match[0].length;
    if (/^then$/i.test(match[0]) && !before.endsWith(",")) {
      const right = text.slice(end, end + 100).trim().split(/[,;]|\bthen\b/i, 1)[0].trim();
      if (/^(?:resume\b|darkness$|(?:fade|dim|flicker|flatten|stop|return|scatter|recede|reappear|darken|brighten|disappear)s?$)/i.test(right)) continue;
      if (sharedStageSubject(before, right)) continue;
      if (/\s\w+s$/i.test(before) && /^\w+s(?:\s+\w+)?$/i.test(right)) continue;
      if (/^(?:\w+ing|dark|bright|dim|light)\s/i.test(before) && /^(?:bright|dark|dim|light|flash)\b/i.test(right)) continue;
      if (/\s\w+ing\b/i.test(before) && /^(?!lightning\b)\w+ing\b/i.test(right)) continue;
    }
    if (/^(?:on\s+(?:impact|hit)|when)\b/i.test(match[0])) {
      const after = text.slice(end);
      if (/^(?:-\w|\s+(?:with|against|from|of|by|in|at|to|the|for|resistant|proof|absorbing|sensitive|activated|testing)\b)/i.test(after)) continue;
      if (/\b(?:at|on)\s+\w+\s+and\b/i.test(before) || /^,?\s+and\s+(?:finally|lastly|then)\b/i.test(after)) {
        const timed = before.split(/\s+(?:and|with)\s+(?=(?:an?|the)(?:\s+[\w'-]+){1,6}$)/i);
        if (timed.length === 2 && timed.every(hasStageSubject)) {
          clauses.push(...timed);
          start = end;
          continue;
        }
      }
    }
    if (before) clauses.push(before);
    start = end;
  }
  if (!start) return whole;
  clauses.push(text.slice(start));
  const parts = clauses.map((part) => part.trim().replace(/^[,:\s]+|[,:\s]+$/g, "").replace(/^(?:and\s+)?(?:it\s+)?(?:(?:splits|bursts|explodes)\s+into|leaves(?:\s+behind)?)\s+/i, "")).filter(hasStageSubject);
  if (parts.length < 2) return whole;
  return parts.flatMap((part) => {
    const extra = part.split(EXTRA_STAGE);
    return extra.every(hasStageSubject) ? extra : [part];
  });
}
const FUNCTION_WORDS = new Set("at to in into onto from over under up down out off through by as across around along between above below behind front near toward towards it its itself that this these those them their they he she his her him you your we our me my then where when while if before after during until once upon which who is are was were be being been has have had does do can will would should some few about just only each every all any or but also there here".split(" "));
const ACTOR_SCENE = new Set("player hero heroes mage wizard knight enemy monster boss zombie character ally caster opponent npc unit units entity actor creature foe mob minion fighter avatar teammate".split(" "));
const PLACE_SCENE = new Set("arena room level scene world battlefield path floor ground screen sky target".split(" "));
const SCENE_WORDS = /* @__PURE__ */ new Set([...ACTOR_SCENE, ...PLACE_SCENE]);
const SPATIAL_PREP = new Set("around over under above below behind near beside beneath underneath across inside outside against during at".split(" "));
const CLAUSE_SPLIT_PREP = /* @__PURE__ */ new Set([...SPATIAL_PREP, "from", "off", "onto", "into", "through", ...MODIFIER_CONJ, "on"]);
const NP_END_PREP = /* @__PURE__ */ new Set([...CLAUSE_SPLIT_PREP, "for", "in", "of", "by", "to", "toward", "towards", "between", "after", "before", "while", "when", "as", "until", "upon", "that", "which"]);
const STYLE_PREP = new Set("to from into in".split(" "));
const COUNT = /^(?:\d+(?:ms|s|sec|min)?|one|two|three|four|five|six|seven|eight|nine|ten|several|couple|seconds?|secs?|milliseconds?|ms|minutes?|times)$/;
const UK_NORM = { tyre: "tire", tire: "tyre", vapour: "vapor", vapor: "vapour", armour: "armor", armor: "armour", colour: "color", color: "colour", centre: "center", grey: "gray" };
const NON_PARTICIPLE_ING = new Set("lightning ring spring string wing king thing sing sting swing bling fling cling sling wring".split(" "));
function forms(word) {
  const base = stem(word), out = [base], alt = own(UK_NORM, base);
  if (alt) out.push(alt);
  if (/^[a-z]{3,}(?:ing|ed)$/.test(base)) {
    const r = base.replace(/(?:ing|ed)$/, "");
    out.push(r, /(.)\1$/.test(r) ? r.slice(0, -1) : r + "e");
  } else if (/^[a-z]{4,}y$/.test(base) && !/(?:ey|ay|oy|uy|ly)$/.test(base)) {
    const r = base.slice(0, -1);
    out.push(r, /(.)\1$/.test(r) ? r.slice(0, -1) : r + "e");
  }
  return [...new Set(out)];
}
const scene = (w) => SCENE_WORDS.has(w) || SCENE_WORDS.has(stem(w));
const framing = (w) => FUNCTION_WORDS.has(w) || scene(w) || COUNT.test(w);
const isContent = (w) => !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w) && !manner(w) && !Object.hasOwn(COLOR_WORDS, w);
function spatialTail(all) {
  const span = /* @__PURE__ */ new Set();
  for (let i = 0, seen = 0; i < all.length; i++) {
    const w = all[i];
    if (SPATIAL_PREP.has(w) && (seen >= 2 || seen >= 1 && all.slice(i + 1).length > 0 && all.slice(i + 1).every((u) => STOP_WORDS.has(u) || scene(u)))) {
      for (let j = i; j < all.length && all[j] !== "with"; j++) span.add(all[j]);
      break;
    }
    if (isContent(w)) seen++;
  }
  return span;
}
function probePhrases(all, tokens, prose) {
  const phrases = /* @__PURE__ */ new Set(), slice = all.slice(0, 32), max = prose ? 48 : 24;
  const content = slice.filter((w) => !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w) && !COUNT.test(w) && (prose || !Object.hasOwn(COLOR_WORDS, w)));
  const req = new Set(tokens.flatMap((t) => t.optional ? [] : t.alternatives ?? [t.token]));
  if (prose) {
    for (const w of req) if (phrases.size < 16) {
      phrases.add(w);
      for (const f of forms(w)) phrases.add(f);
    }
  }
  for (let i = 0; i + 1 < slice.length && phrases.size < max; i++) {
    const a = slice[i], b = slice[i + 1];
    if (!STOP_WORDS.has(a) && !STOP_WORDS.has(b) && (req.has(a) || req.has(b))) {
      phrases.add(`${a} ${b}`);
      phrases.add(`${stem(a)} ${stem(b)}`);
      const sa = own(SYNONYMS, a) ?? own(SYNONYMS, stem(a)), sb = own(SYNONYMS, b) ?? own(SYNONYMS, stem(b));
      if (sa?.length === 1) phrases.add(`${stem(sa[0])} ${stem(b)}`);
      if (sb?.length === 1) phrases.add(`${stem(a)} ${stem(sb[0])}`);
    }
    if (i + 2 < slice.length && req.has(a) && !STOP_WORDS.has(slice[i + 2])) phrases.add(`${stem(a)} ${b} ${stem(slice[i + 2])}`);
  }
  for (const gap of [1, 2]) for (let i = gap; i < content.length && phrases.size < max; i++) {
    const a = content[i - gap], b = content[i];
    if (req.has(a) || req.has(b)) {
      phrases.add(`${stem(a)} ${stem(b)}`);
      if (gap === 1 || prose) phrases.add(`${stem(b)} ${stem(a)}`);
    }
  }
  return [...phrases].slice(0, max);
}
const alternatives = /\b(?:[a-z0-9]+,\s*)*[a-z0-9]+,?\s+or\s+(?:(?:an?|the)\s+)?[a-z0-9]+\b/gi;
const AMOUNT_WORDS = new Set("lots lot plenty more less fewer few many extra tons heaps loads much bit little slight barely minimal abundant additional higher lower stronger weaker heavier lighter thicker thinner longer shorter taller wider narrower deeper farther further faster slower".split(" "));
const DIM_WORDS = new Set("tall long short thick thin heavy high low subtle gentle massive large enormous colossal mini miniature compact rapid swift snappy brisk".split(" "));
const QUERY_NEG = /\b(?:no|without)\s+(?:(?:an?|the)\s+)?(?!only\b)([a-z0-9]+)(?:\s+or\s+(?:(?:an?|the)\s+)?([a-z0-9]+))?/gi;
function sentence(p) {
  const excluded = [...p.excluded ?? []];
  const positive = p.phrase.replace(/['’]s\b/g, "").replace(/\bnot\s+(?:(?:an?|the)\s+)?(?!only\b)([a-z0-9]+)\b/gi, (_, w) => {
    excluded.push(w);
    return " ";
  });
  if (excluded.length > (p.excluded?.length ?? 0)) {
    p.all = words(positive);
    p.tokens = p.tokens.filter(({ token }) => p.all.includes(token));
    p.excluded = [...new Set(excluded)].filter((w) => !p.all.includes(w));
  }
  for (const list of positive.matchAll(alternatives)) {
    const choices = words(list[0]).filter((w) => w !== "or" && !STOP_WORDS.has(w)), group = p.tokens.filter(({ token }) => choices.includes(token));
    if (group.length < 2) continue;
    group[0].alts = group.flatMap((t) => t.alts);
    group[0].alternatives = choices;
    const drop = new Set(group.slice(1));
    p.tokens = p.tokens.filter((t) => !drop.has(t));
  }
  const intros = new Set([...positive.matchAll(/\b([a-z]+) (casts?|raises?|creates?|summons?) (?:an?|the)\b/g)].filter((m) => SCENE_WORDS.has(m[1])).map((m) => m[2]));
  const tail = spatialTail(p.all);
  for (const t of p.tokens) if (!t.alternatives && (framing(t.token) || intros.has(t.token) || tail.has(t.token) || t.token === "plus")) {
    t.optional = true;
    if (t.queryRole === "extra") delete t.queryRole;
  }
  if (p.tokens.every((t) => t.optional)) {
    const s = p.tokens.find((t) => scene(t.token)) ?? p.tokens[0];
    if (s) delete s.optional;
  }
  for (const t of p.tokens) if (!t.optional) for (const w of t.alternatives ?? [t.token]) for (const key of forms(w).slice(1)) t.alts.push({ key, factor: 0.9, group: "s" });
  const basePhrases = probePhrases(p.roles?.hasVisibleAndOccasion ? p.roles.visible : p.all, p.tokens, true);
  p.phrases = p.modMain ? [.../* @__PURE__ */ new Set([...basePhrases, ...probePhrases(p.modMain, p.tokens, true)])] : basePhrases;
  return p;
}
function plan(query, themes = []) {
  const phrase = phraseOf(query), all = words(phrase);
  return queryPlan(query, themes, phrase.split(" ").length > 5 || all.length >= 4 && spatialTail(all).size > 0);
}
function clausePlan(query, themes = []) {
  const p = plan(query, themes);
  return p.phrases === void 0 && p.tokens.some(({ token }) => framing(token)) ? queryPlan(query, themes, true) : p;
}
function queryPlan(query, themes, prose) {
  const phrase = phraseOf(query), cjk = [...new Set(phrase.match(CJK_RUN) ?? [])], excluded = [];
  let positivePhrase = phrase;
  if (!cjk.length) {
    const found = [], stripped = phrase.replace(QUERY_NEG, (_, a, b) => {
      found.push(a);
      if (b) found.push(b);
      return " ";
    });
    if (found.length && words(stripped).some((w) => !STOP_WORDS.has(w))) {
      positivePhrase = phraseOf(stripped);
      excluded.push(...found);
    }
  }
  const all = words(prose ? positivePhrase.replace(/['’]s\b/g, "") : positivePhrase), themeSet = new Set(themes);
  const roles = cjk.length ? void 0 : classifyQueryRoles(all, themes);
  const hasOccSplit = Boolean(roles?.hasVisibleAndOccasion);
  const visWordSet = hasOccSplit ? new Set(roles.visible) : void 0;
  const occWordSet = hasOccSplit ? new Set(roles.occasion) : void 0;
  const lookWordSet = hasOccSplit ? new Set(roles.look) : void 0;
  const events = cjk.length ? void 0 : eventsSaid(hasOccSplit ? roles.visible : all);
  const occasionEvents = hasOccSplit ? eventsSaid(roles.occasion) : void 0;
  const isStyle = (w) => STOP_WORDS.has(w) || Object.hasOwn(COLOR_WORDS, w) || themeSet.has(own(THEME_ALIASES, w) ?? w) || !!events && LOOK_WORDS.has(w);
  const isMod = (w) => (AMOUNT_WORDS.has(w) || DIM_WORDS.has(w)) && !events?.said.includes(w);
  const modSource = hasOccSplit ? roles.visibleRaw ?? roles.visible : all;
  let modSplitAt = -1;
  if (modSource.length <= 5 && !cjk.length && !/^[a-z0-9-]+\.[a-z0-9-]+$/i.test(query.trim())) {
    const isMainContent = (w) => !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w) && !MODIFIER_CONJ.has(w) && !isStyle(w) && !manner(w) && !isMod(w);
    const isExtraContent = (w) => !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w) && !MODIFIER_CONJ.has(w);
    const BARE_INSTRUMENTAL = new Set("hit strike attack impact cast shoot cut burn freeze slash blast burst effect vfx magic energy particle particles spell power glow flash ring aura beam wave trail screen".split(" "));
    for (let i = 1; i < modSource.length - 1; i++) {
      if (!MODIFIER_CONJ.has(modSource[i])) continue;
      const leftMain = modSource.slice(0, i).filter(isMainContent);
      const rightRaw = modSource.slice(i + 1);
      const rightExtra = rightRaw.filter(isExtraContent);
      if (!leftMain.length || !rightExtra.length) continue;
      if (rightExtra.length > 3 || rightRaw.includes("and")) continue;
      if (leftMain.every((w) => SCENE_WORDS.has(w) || framing(w) || isOccasionObjWord(w))) continue;
      if (leftMain.length === 1 && (hasOccSplit || BARE_INSTRUMENTAL.has(leftMain[0]))) continue;
      modSplitAt = i;
      break;
    }
  }
  const hasModSplit = modSplitAt > 0;
  const modMainRaw = hasModSplit ? modSource.slice(0, modSplitAt) : void 0;
  const modExtraRaw = hasModSplit ? modSource.slice(modSplitAt + 1).filter((w) => !MODIFIER_CONJ.has(w)) : void 0;
  const modMainSet = modMainRaw ? new Set(modMainRaw) : void 0;
  const modExtraSet = modExtraRaw ? new Set(modExtraRaw) : void 0;
  const modConnIdx = /* @__PURE__ */ new Set();
  if (hasModSplit) {
    for (let i = 0; i < all.length; i++) if (MODIFIER_CONJ.has(all[i])) modConnIdx.add(i);
  }
  const latin = [...new Set(all)], hasSubject = latin.some((w) => !isStyle(w) && !manner(w) && !isMod(w) && !(hasModSplit && MODIFIER_CONJ.has(w)));
  const search = (w) => !isStyle(w) && !(hasSubject && manner(w)) && !(hasModSplit && MODIFIER_CONJ.has(w));
  const dangling = /* @__PURE__ */ new Set();
  if (hasSubject) {
    for (let i = 0; i < all.length; i++) if (STYLE_PREP.has(all[i])) {
      let j = i + 1;
      while (j < all.length && STOP_WORDS.has(all[j])) j++;
      if (j < all.length && !STOP_WORDS.has(all[j]) && !search(all[j])) dangling.add(i);
    }
  }
  const active = all.filter((w, i) => !dangling.has(i) && !modConnIdx.has(i) && search(w));
  const subject = active.length ? [...new Set(active)] : latin.filter(search);
  const terms = subject.length || cjk.length ? [...subject, ...cjk] : latin;
  const tokens = terms.map((token) => {
    const isOccOnly = Boolean(hasOccSplit && occWordSet.has(token) && !visWordSet.has(token));
    const isLookOnly = Boolean(hasOccSplit && lookWordSet.has(token) && !visWordSet.has(token));
    const isModTok = hasSubject && isMod(token);
    const isExtraOnly = Boolean(hasModSplit && !isOccOnly && !isLookOnly && !isModTok && modExtraSet.has(token) && !modMainSet.has(token));
    const queryRole = isExtraOnly ? "extra" : hasOccSplit ? isOccOnly ? "occasion" : isLookOnly ? "look" : "visible" : void 0;
    const opt = isOccOnly || isLookOnly || isExtraOnly || isModTok;
    return { token, alts: altsOf(token), ...opt ? { optional: true } : {}, ...queryRole ? { queryRole } : {} };
  });
  if (!cjk.length && tokens.length >= 2) {
    const stems = new Set(terms.map(stem));
    for (const t of tokens) {
      const st = stem(t.token);
      t.alts = t.alts.filter((a) => a.group !== "s" || a.key === st || !stems.has(a.key));
    }
  }
  if (!prose && !cjk.length && !hasOccSplit && !hasModSplit) for (let req = tokens.filter((t) => !t.optional).length, i = 0; i < tokens.length; i++) {
    if (!tokens[i].optional && req >= 4 && scene(tokens[i].token)) {
      tokens[i].optional = true;
      req--;
    }
  }
  const kept = [];
  for (let i = 0; i < all.length; i++) {
    const w = all[i];
    if (dangling.has(i) || hasSubject && isMod(w)) continue;
    if (search(w)) kept.push(w);
    else if (STOP_WORDS.has(w) && kept.length && !STOP_WORDS.has(kept.at(-1))) kept.push(w);
  }
  while (kept.length > 1 && STOP_WORDS.has(kept[0])) kept.shift();
  while (kept.length > 1 && STOP_WORDS.has(kept.at(-1))) kept.pop();
  const coreText = kept.join(" "), core = !cjk.length && coreText && coreText !== phrase ? coreText : void 0;
  const visibleKept = hasOccSplit ? roles.visible.filter((w) => search(w) && !isMod(w) && !QUERY_LOOK_WORDS.has(w)) : [];
  const visibleCore = hasOccSplit ? visibleKept.join(" ") || roles.visibleQuery : void 0;
  const mainKept = modMainRaw ? modMainRaw.filter((w) => search(w) && !isMod(w) && !QUERY_LOOK_WORDS.has(w)) : [];
  const mainCore = modMainRaw ? mainKept.join(" ") || modMainRaw.filter((w) => !STOP_WORDS.has(w)).join(" ") : void 0;
  const cleanExcluded = excluded.length ? [...new Set(excluded)].filter((w) => !all.includes(w)) : [];
  const baseProbeSource = hasOccSplit ? roles.visible : all;
  const baseSubPhrases = !prose && !cjk.length && (hasOccSplit ? baseProbeSource.length >= 2 : tokens.filter((t) => !t.optional || t.queryRole === "extra").length >= 2) ? probePhrases(baseProbeSource, tokens, false) : [];
  const mainSubPhrases = !prose && !cjk.length && modMainRaw && modMainRaw.length >= 2 ? probePhrases(modMainRaw, tokens, false) : [];
  const subPhrases = [.../* @__PURE__ */ new Set([...baseSubPhrases, ...mainSubPhrases])];
  const p = {
    phrase,
    all,
    tokens,
    ...core ? { core } : {},
    ...events ? { events } : {},
    ...occasionEvents ? { occasionEvents } : {},
    ...hasOccSplit ? { roles, visibleCore } : {},
    ...hasModSplit ? { modMain: modMainRaw, modExtra: modExtraRaw, ...mainCore ? { mainCore } : {} } : {},
    ...cleanExcluded.length ? { excluded: cleanExcluded } : {},
    ...subPhrases.length ? { subPhrases } : {}
  };
  return prose && !cjk.length ? sentence(p) : p;
}
function latinAlts(word, factor, group) {
  const s = stem(word);
  return [{ key: s, factor, group }, ...s.length >= 3 ? [{ key: s, factor: factor / 3, group, prefix: true }] : []];
}
function altsOf(token) {
  if (!HAS_CJK.test(token)) {
    const syns = own(SYNONYMS, token) ?? own(SYNONYMS, stem(token)) ?? [];
    return [...latinAlts(token, 1, "a"), ...syns.flatMap((syn) => latinAlts(syn, 0.7, "s"))];
  }
  const alts = runAlts(token, "");
  for (const [key, syns] of Object.entries(SYNONYMS)) {
    if (/^[a-z]/.test(key) || !token.includes(key)) continue;
    for (const syn of syns) alts.push(...latinAlts(syn, 0.7, "s"));
  }
  return alts;
}
function runAlts(token, ns) {
  const alts = [{ key: `${ns}Z:${token}`, factor: 1, group: "a" }, { key: `${ns}z:${token}`, factor: 1, group: "a" }];
  if (token.length <= ZH_SUB_MAX + 8) {
    for (let i = 0; i < token.length; i += 1) for (let j = i + 1; j <= token.length; j += 1) {
      if (j - i < token.length) alts.push({ key: `${ns}Z:${token.slice(i, j)}`, factor: 0, value: 8, group: "a" });
    }
  }
  for (let i = 0; i + 2 <= token.length; i += 1) alts.push({ key: `${ns}z:${token.slice(i, i + 2)}`, factor: 0, value: 3, group: "b" });
  return alts;
}
function localPlan(query, locale) {
  const lang = phraseLanguage(locale);
  if (!lang || /^[a-z0-9-]+\.[a-z0-9-]+$/i.test(query.trim())) return;
  const parts = localWords(query, lang);
  if (!parts.length) return;
  const ns = `${lang}:`;
  const tokens = [...new Set(parts)].map((token) => ({ token, alts: localAlts(token, lang) }));
  return { ns, phrase: parts.join(" "), all: [], tokens };
}
function formOf(w, lang) {
  if (lang === "ar") return w.replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  if (w.length < 4) return w;
  if (lang === "ru") return w.replace(/(?<=.{3})(?:иями|ами|ями|ого|его|ому|ему|ая|яя|ое|ее|ие|ые|ий|ый|ой|ую|юю|ах|ях|ов|ев|ей|ом|ем|ам|ям|ым|им|ых|их|а|я|ы|и|е|у|ю|о|ь)$/u, "");
  if (lang === "de") return w.replace(/(?<=.{3})(?:en|er|e|n|s)$/, "");
  if (lang === "fr") return w.replace(/(?<!e)aux$/, "al").replace(/[sx]$/, "").replace(/(?<=.{3})e$/, "");
  if (lang === "pt") w = w.replace(/(?:oes|aes)$/, "ao");
  if (lang === "es" || lang === "pt") return w.replace(/(?<=[lnrsz])es$|s$/, "").replace(/(?<=.{3})[ao]$/, "");
  return w;
}
function localAlts(word, lang) {
  const ns = `${lang}:`;
  if (LOCAL_RUNS[lang]) return runAlts(word, ns);
  const alts = [{ key: ns + word, factor: 1, group: "a" }];
  if (word.length >= 3) alts.push({ key: `${ns}~${formOf(word, lang)}`, factor: 0.94, group: "a" });
  return alts;
}
function wordParts(word, lang, map) {
  if (map.has(word)) return [word];
  if (lang === "ja") return segments(word, map);
  if (lang === "ko") {
    const base = word.replace(/(?:으로|은|는|이|가|을|를|의|에|로|와|과|도)$/, "");
    if (map.has(base)) return [base];
    if (map.get(base + "색")?.some((w) => Object.hasOwn(COLOR_WORDS, w))) return [base + "색"];
  } else if (lang === "ar") {
    const norm = formOf(word, lang);
    for (const prefix of ["ال", "وال", "فال", "بال", "كال", "لل", "و", "ف", "ب", "ل", "ك"]) {
      if (!norm.startsWith(prefix)) continue;
      const base = norm.slice(prefix.length);
      if (map.has(base) || map.has("~" + base)) return [base];
    }
  } else if (lang === "de") {
    for (let i = word.length - 3; i >= 3; i--) {
      const right = word.slice(i), left = word.slice(0, i);
      if (!map.has(right)) continue;
      for (const base of [left, left.replace(/[ns]$/, ""), left.replace(/en$/, "")]) if (map.has(base)) return [base, right];
    }
  }
  return [word];
}
const prepared = /* @__PURE__ */ new WeakMap();
function vocabulary(dict, lang) {
  let map = prepared.get(dict);
  if (map) return map;
  map = /* @__PURE__ */ new Map();
  for (const [foreign, english] of Object.entries(dict)) {
    const key = localWords(foreign, lang).join(" ");
    if (!key) continue;
    const keys = !LOCAL_RUNS[lang] && !key.includes(" ") && english.length ? [key, "~" + formOf(key, lang)] : [key];
    for (const k of keys) {
      if (!english.length || !map.has(k)) map.set(k, [...english]);
      else if (map.get(k).length) map.set(k, [.../* @__PURE__ */ new Set([...map.get(k), ...english])]);
    }
  }
  prepared.set(dict, map);
  return map;
}
function segments(word, map) {
  const out = [];
  let unknown = 0;
  for (let at = 0; at < word.length; ) {
    let end = Math.min(at + 32, word.length);
    while (end > at && !map.has(word.slice(at, end))) end--;
    if (end === at) {
      at++;
      continue;
    }
    if (unknown < at) out.push(word.slice(unknown, at));
    out.push(word.slice(at, end));
    unknown = at = end;
  }
  if (unknown < word.length) out.push(word.slice(unknown));
  return out;
}
function dictionaryGroups(phrase, lang, map) {
  const parts = phrase.split(" "), groups = [];
  for (let i = 0; i < parts.length; i++) {
    const pair = parts[i] + " " + (parts[i + 1] ?? ""), ws = map.has(pair) ? [pair] : wordParts(parts[i], lang, map);
    if (ws[0] === pair) i++;
    for (const word of ws) {
      const english = map.get(word) ?? map.get("~" + formOf(word, lang));
      if (english?.length !== 0) groups.push({ word, english: english?.filter(Boolean) ?? [] });
    }
  }
  return groups;
}
function unmappedWords(query, lang, dict) {
  const parts = localWords(query, lang);
  if (!dict || !parts.length) return parts;
  return dictionaryGroups(parts.join(" "), lang, vocabulary(dict, lang)).filter((g) => !g.english.length).map((g) => g.word);
}
function translate(p, dict, themes) {
  if (!p.ns || !dict) return p;
  const lang = p.ns.slice(0, -1);
  const groups = dictionaryGroups(p.phrase, lang, dict);
  if (!groups.length) return { ...p, tokens: [] };
  const modifier = (w) => manner(w) || Object.hasOwn(COLOR_WORDS, w) || themes.includes(own(THEME_ALIASES, w) ?? w);
  const subjects = groups.filter((g) => !g.english.some(modifier));
  const search = subjects.length ? subjects : groups;
  const all = groups.flatMap(({ english }) => {
    const style = english.find(modifier) ?? english.find((w) => materialId(w) || Object.hasOwn(ELEMENT_ALIASES, w));
    return style ? [style] : english;
  });
  const tokens = search.map(({ word, english }) => {
    const alts = word.split(" ").flatMap((w) => LOCAL_RUNS[lang] && english.length ? localAlts(w, lang).slice(0, 2) : localAlts(w, lang));
    for (const w of english) for (const alt of altsOf(w)) {
      if (!alt.prefix) alts.push({ ...alt, factor: alt.factor * 0.98, group: "s" });
    }
    return { token: english[0] ?? word, alts };
  });
  const core = search.map((g) => g.word).join(" ");
  const sources = search.map(({ word }, index) => ({ word, index }));
  return { ...p, translated: true, all, tokens, sources, ...core !== p.phrase ? { core } : {} };
}
function glossPlan(raw, map, themes, lookup) {
  const code = raw.ns.slice(0, -1);
  if ((code === "es" || code === "pt") && !lookup.get(exactKey(raw))) {
    const source = dictionaryGroups(raw.phrase, code, map);
    const groups = source.filter((g) => g.english.length);
    const english = queryPlan(groups.map((g) => g.english[0]).join(" "), themes, false);
    if (english.tokens.length) {
      for (const token of english.tokens) for (const g of groups) {
        if (g.english[0] !== token.token) continue;
        for (const w of g.english.slice(1)) token.alts.push(...altsOf(w));
      }
      const positions = new Map(english.tokens.map(({ token }, i) => [token, i]));
      const sources = source.flatMap(({ word, english: [term] }) => {
        const index = term ? positions.get(term) : -1;
        return index === void 0 ? [] : [{ word, index }];
      });
      return { ...english, ns: raw.ns, translated: true, gloss: true, sources };
    }
  }
}
function scriptLanguage(query) {
  if (/\p{Script=Cyrillic}/u.test(query)) return "ru";
  if (/\p{Script=Arabic}/u.test(query)) return "ar";
  if (/\p{Script=Hangul}/u.test(query)) return "ko";
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(query)) return "ja";
  return void 0;
}
const LATIN_LANGS = ["es", "pt", "fr", "de"];
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function probes(word, length) {
  const h = fnv1a(word);
  const step = (fnv1a(word, 2654435769) | 1) >>> 0;
  return [0, 1, 2, 3].map((i) => (h + i * step) % length);
}
function membership(tokens, bitsPerWord) {
  const bits = new Uint8Array(Math.max(64, Math.ceil(tokens.size * bitsPerWord / 6)));
  for (const word of tokens) for (const at of probes(word, bits.length * 6)) bits[Math.floor(at / 6)] |= 1 << at % 6;
  return Array.from(bits, (b) => ALPHABET[b]).join("");
}
function containsWord(bits, word) {
  return probes(word, bits.length * 6).every((at) => (ALPHABET.indexOf(bits[Math.floor(at / 6)]) & 1 << at % 6) !== 0);
}
const literalProbes = (key) => [key, "!" + key, "#" + key];
const routeKey = (alts) => fnv1a(alts.at(-1).key).toString(36);
function phraseRoutes(rows) {
  const live = rows.filter((r) => r.quality !== 0);
  const literals = {}, overlap = {};
  for (const code of [...LATIN_LANGS, "ja"]) {
    const phrases = tieClues(live, {}, /* @__PURE__ */ new Map(), live.length, [code], "phrase");
    if (phrases.size) literals[code] = membership(new Set([...phrases.keys()].flatMap(literalProbes)), 9);
    if (code === "ja") continue;
    live.forEach((row, i) => {
      const slot = String.fromCharCode(1024 + i % 1024);
      for (const phrase of row.find?.[code] ?? []) for (const word of localWords(phrase, code)) {
        const key = routeKey(localAlts(word, code));
        if (!(overlap[key] ??= "").includes(slot)) overlap[key] += slot;
      }
    });
  }
  return { words: languageHints(live), literals, overlap };
}
function couldBeat(p, routes, own2, best) {
  const counts = /* @__PURE__ */ new Map();
  let high = 0;
  for (const token of p.tokens) for (const slot of routes.overlap[routeKey(token.alts)] ?? "") {
    const count = (counts.get(slot) ?? 0) + 1;
    counts.set(slot, count);
    high = Math.max(high, count);
  }
  return high === p.tokens.length || own2 * ownFit(high * 8, p.tokens.length) ** 2 > best;
}
function languageHints(rows, dictionaries, languages = [...LATIN_LANGS, "ja"]) {
  const hints = {};
  for (const lang of languages) {
    const tokens = /* @__PURE__ */ new Set(), short = /* @__PURE__ */ new Set();
    const add = (phrase) => {
      for (const w of localWords(phrase, lang)) if (lang !== "ja" || /^\p{Script=Han}+$/u.test(w)) tokens.add(w);
    };
    for (const row of rows) for (const phrase of row.find?.[lang] ?? []) {
      add(phrase);
      if (lang !== "ja") {
        const literal = localWords(phrase, lang).join(" ");
        if (literal && literal.length <= 3) short.add(literal);
      }
    }
    if (short.size) hints[lang + "Short"] = [...short].sort().join(" ");
    for (const key of Object.keys(dictionaries?.[lang] ?? {})) add(key);
    if (!tokens.size) continue;
    for (const word of LOCAL_STOP[lang]) tokens.add(formOf(word, lang));
    hints[lang] = membership(tokens, 7);
  }
  return hints;
}
function knows(hints, lang, word) {
  const bits = hints[lang];
  return !!bits && (LOCAL_STOP[lang].includes(word) || containsWord(bits, word));
}
function rareStem(list, effects) {
  if (!list) return false;
  let count = 0;
  for (let i = 0; i < list.length && count < 2; i += 2) if (list[i] < effects) count++;
  return count < 2;
}
function tieClues(rows, input, postings, effects, languages = [...LATIN_LANGS, "ja"], part) {
  const clues = /* @__PURE__ */ new Map();
  const add = (key, value) => {
    const list = clues.get(key) ?? [];
    if (!list.includes(value)) list.push(value);
    clues.set(key, list);
  };
  for (const lang of languages) {
    if (part !== "style") for (const row of rows) for (const phrase of row.find?.[lang] ?? []) {
      const literal = phraseOf(phrase);
      if (lang === "ja" && !/^[\p{Script=Han}\s]+$/u.test(literal)) continue;
      if (localWords(phrase, lang).length) add("=" + literal, lang);
    }
    if (lang === "ja" || part === "phrase") continue;
    for (const [foreign, english] of Object.entries(input.dictionaries?.[lang] ?? {})) {
      const word = localWords(foreign, lang).join(" ");
      if (!english[0] || !word || word.includes(" ") || foreign.includes(" ")) continue;
      const key = stem(word);
      if (!rareStem(postings.get(key), effects)) continue;
      add(key, `${word}:${lang}:${english[0]}`);
    }
  }
  for (const table of Object.values(input.i18n ?? {})) for (const term of Object.keys(table ?? {})) {
    clues.set("=" + phraseOf(term), ["en"]);
  }
  return clues;
}
function styleWord(w, themes, elements) {
  return manner(w) || Object.hasOwn(COLOR_WORDS, w) || !!materialId(w) || themes.includes(own(THEME_ALIASES, w) ?? w) || elements.includes(own(ELEMENT_ALIASES, w) ?? w);
}
function languageCheck(query, standard, lookup, themes, elements, deferClues = false) {
  if (/^[a-z0-9-]+\.[a-z0-9-]+$/i.test(query.trim())) return;
  const han = /^[\p{Script=Han}\s]+$/u.test(query);
  if (!han && !/\p{Script=Latin}/u.test(query)) return;
  const tokens = han ? standard.tokens.map((t) => t.token) : words(query.toLowerCase().replace(/ß/g, "ss").replace(/œ/g, "oe"));
  if (!tokens.length || lookup.get(exactKey(standard))) return;
  const exact = deferClues ? [] : lookup.clues?.(exactKey(standard)) ?? [];
  if (exact.includes("en")) return;
  const content = new Set(standard.tokens.map((t) => t.token));
  const known = (word) => han ? !!lookup.get(`Z:${word}`) || !!lookup.get(`z:${word}`) : !content.has(word) || !!lookup.get(stem(word)) || STOP_WORDS.has(word);
  const accented = !han && /[^\x00-\x7f]/.test(query.replace(/[^\p{Script=Latin}]/gu, ""));
  const count = tokens.filter(known).length;
  const covered = count === tokens.length && !accented;
  const styles = /* @__PURE__ */ new Map();
  if (!han && tokens.length > 1) for (const word of content) {
    if (styleWord(word, themes, elements)) continue;
    for (const entry of lookup.clues?.(stem(word)) ?? []) {
      const [source, code, primary] = entry.split(":");
      if (source !== word || !code || !primary || !styleWord(primary, themes, elements)) continue;
      if (!styles.has(word)) styles.set(word, /* @__PURE__ */ new Set());
      styles.get(word).add(code);
    }
  }
  if (!deferClues && covered && !exact.length && !styles.size) return;
  return { tokens, han, covered, exact, styles, count: accented && tokens.length > 1 ? Math.min(count, tokens.length - 1) : count };
}
function identify(hints, check) {
  const { tokens, exact, covered, styles } = check;
  const candidates = [{ code: "en", hits: check.count }];
  for (const code of check.han ? ["ja"] : LATIN_LANGS) {
    if (!hints[code]) continue;
    if (!check.han && tokens.length === 1 && tokens[0].length <= 3 && !hints[code + "Short"]?.split(" ").includes(tokens[0])) continue;
    const hits = tokens.filter((word) => {
      if (knows(hints, code, word)) return true;
      if (code === "de") for (let i = 3; i <= word.length - 3; i++) {
        if (knows(hints, code, word.slice(i)) && knows(hints, code, word.slice(0, i))) return true;
      }
      return false;
    }).length;
    if (hits) candidates.push({ code, hits });
  }
  const high = Math.max(...candidates.map((c) => c.hits));
  const tied = candidates.filter(({ hits }) => hits >= high - 1);
  const unique = /* @__PURE__ */ new Set();
  for (const codes2 of styles.values()) {
    const matching = tied.filter(({ code }) => codes2.has(code));
    if (matching.length === 1) unique.add(matching[0].code);
  }
  const style = unique.size === 1 ? [...unique][0] : void 0;
  const codes = tied.sort((a, b) => Number(exact.includes(b.code)) - Number(exact.includes(a.code)) || b.hits - a.hits).slice(0, 3).map((c) => c.code);
  if (tied.some((c) => c.code === "en") && !codes.includes("en")) codes[2] = "en";
  if (style && !codes.includes(style)) codes[codes[2] === "en" ? 1 : 2] = style;
  const standardLeads = candidates.slice(1).every((c) => c.hits < check.count);
  return { codes, covered, standardLeads, ...style ? { style } : {} };
}
function candidate(code, out, exact) {
  return { code, out, exact, best: out.reduce((p, m) => Math.max(p, m.p), 0) };
}
function choose(decision, answers2) {
  const standard = answers2.find((a) => a.code === "en");
  const order = ["en", ...LATIN_LANGS, "ja"];
  const best = answers2.sort((a, b) => Number(b.exact) - Number(a.exact) || b.best - a.best || order.indexOf(a.code) - order.indexOf(b.code))[0];
  const same = decision.standardLeads && !best?.exact && best?.out[0]?.effect === standard?.out[0]?.effect;
  if (standard && (same || best === standard || decision.covered && (!best?.exact || standard.best >= WEAK_P))) {
    return answers2.find((a) => a.code === decision.style)?.out ?? standard.out;
  }
  return best?.out ?? [];
}
function searchPlans(query, standard, lang, decision) {
  if (decision) return decision.codes.map((code) => code === "en" ? standard : localPlan(query, code)).filter((p) => !!p);
  const preferred = localPlan(query, lang);
  return preferred ? [preferred, standard] : [standard];
}
const exactKey = (p, phrase = p.phrase) => `${p.gloss ? "" : p.ns ?? ""}=${phrase}`;
function singularCore(p) {
  if (p.ns || subjectCount(p) !== 1) return "";
  const single = p.core ?? p.phrase;
  if (!single || single.includes(" ")) return "";
  const s = stem(single);
  return s !== single ? s : "";
}
function keysOf(p) {
  const keys = /* @__PURE__ */ new Set([exactKey(p), ...p.core ? [exactKey(p, p.core)] : []]);
  if (p.roles?.hasVisibleAndOccasion) {
    if (p.roles.visibleQuery) keys.add(exactKey(p, p.roles.visibleQuery));
    if (p.visibleCore) {
      keys.add(exactKey(p, p.visibleCore));
      if (!p.visibleCore.includes(" ")) {
        const s = stem(p.visibleCore);
        if (s !== p.visibleCore) keys.add(exactKey(p, s));
      }
    }
  }
  if (p.modMain?.length) {
    const mainRaw = p.modMain.join(" ");
    if (mainRaw) keys.add(exactKey(p, mainRaw));
    if (p.mainCore) {
      keys.add(exactKey(p, p.mainCore));
      if (!p.mainCore.includes(" ")) {
        const s = stem(p.mainCore);
        if (s !== p.mainCore) keys.add(exactKey(p, s));
      }
    }
  }
  const singular = singularCore(p);
  if (singular) keys.add(exactKey(p, singular));
  for (const pr of [...p.phrases ?? [], ...p.subPhrases ?? []]) keys.add("=" + pr);
  for (const w of p.excluded ?? []) keys.add(stem(w));
  for (const t of p.tokens) {
    for (const a of t.alts) if (!a.prefix) keys.add(a.key);
    if (!p.ns && !HAS_CJK.test(t.token)) {
      for (const f of forms(t.token)) {
        keys.add(f);
        keys.add("=" + f);
      }
      keys.add("=" + t.token);
      const el = own(ELEMENT_ALIASES, t.token) ?? own(ELEMENT_ALIASES, stem(t.token));
      if (el) keys.add(stem(el));
    }
  }
  if (!p.ns) {
    const textPad = ` ${p.all.join(" ")} `;
    for (const w of p.all) {
      const el = own(ELEMENT_ALIASES, w) ?? own(ELEMENT_ALIASES, stem(w));
      if (el) keys.add(stem(el));
    }
    for (const [ev, phs] of Object.entries(EVENT_WORDS)) if (phs && phs.split("|").some((ph) => textPad.includes(` ${ph} `))) for (const part of ev.split(".")) keys.add(stem(part));
  }
  for (const name of [...p.events?.events ?? [], ...p.occasionEvents?.events ?? []]) for (const w of name.split(".")) keys.add(stem(w));
  if (p.events?.events.length || p.occasionEvents?.events.length) keys.add("ambient");
  return [...keys];
}
const NEAR_LINK = 0.5;
const ownFit = (score2, tokens) => Math.min(1, score2 / (10 * Math.max(1, tokens)));
const specificity = (weight) => weight >= 22 ? 4 : weight === 21 ? 2.5 : weight ? 1.5 : 1;
function score(p, lookup, effects = Infinity, priors = PRIORS) {
  return scoring(p, lookup, effects, priors).top;
}
const subjectCount = (p) => p.tokens.filter((t) => !t.optional).length || p.tokens.length;
const isIdWord = (w) => !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w) && !manner(w) && !DIM_WORDS.has(w) && !Object.hasOwn(COLOR_WORDS, w);
const sigmoid = (z) => z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
let revSynMap;
function revSynonyms() {
  if (!revSynMap) {
    revSynMap = /* @__PURE__ */ new Map();
    for (const [k, list] of Object.entries(SYNONYMS)) if (/^[a-z]/.test(k)) for (const s of list) {
      const ss = stem(s);
      (revSynMap.get(ss) ?? revSynMap.set(ss, /* @__PURE__ */ new Set()).get(ss)).add(stem(k));
    }
  }
  return revSynMap;
}
let eventActionCache, baseCatTrigs;
function eventVocab() {
  if (!eventActionCache || !baseCatTrigs) {
    eventActionCache = /* @__PURE__ */ new Set();
    baseCatTrigs = /* @__PURE__ */ new Map();
    const add = (c, st) => (baseCatTrigs.get(c) ?? baseCatTrigs.set(c, /* @__PURE__ */ new Set()).get(c)).add(st);
    for (const [ev, phrases] of Object.entries(EVENT_WORDS)) {
      const parts = ev.split("."), prefix = parts[0];
      for (const part of parts) add(prefix, stem(part));
      for (const ph of phrases ? phrases.split("|") : []) {
        const ws = words(ph);
        for (const w of ws) add(prefix, stem(w));
        if (ws.length === 1) eventActionCache.add(stem(ws[0]));
      }
    }
  }
  return { eventActionStems: eventActionCache, baseCatTrigs };
}
function makeCorpusStats(lookup, effects) {
  const dfCache = /* @__PURE__ */ new Map(), qStrong = /* @__PURE__ */ new Map(), pidsCache = /* @__PURE__ */ new Map(), logN = Math.log(effects + 1);
  const dfInfo = (st) => {
    const hit = dfCache.get(st);
    if (hit) return hit;
    const list = lookup.get(st);
    let all = 0, title = 0, evt = 0, strong = 0;
    if (list) {
      for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects) {
        const raw = Math.floor(list[i + 1] / PRIOR_SCALE);
        all++;
        if (raw >= 6) strong++;
        if (raw >= 10) title++;
        else if (raw === 6) evt++;
      }
    }
    const info = { all, title, evt, strong, idfAll: Math.log((effects + 1) / (all + 1)) / logN, idfTitle: Math.log((effects + 1) / (title + 1)) / logN };
    dfCache.set(st, info);
    return info;
  };
  const qSetOf = (qs) => {
    let s = qStrong.get(qs);
    if (!s) {
      s = /* @__PURE__ */ new Set();
      const list = lookup.get(qs);
      if (list) for (let i = 0; i + 1 < list.length; i += 2) {
        const ord = list[i], val = list[i + 1];
        if (ord < effects) {
          if (val < 6e3) break;
          s.add(ord);
        }
      }
      qStrong.set(qs, s);
    }
    return s;
  };
  const distSim = (qs, st) => {
    if (qs === st) return 1;
    const key = `${qs}\0${st}`, cached = pidsCache.get(key);
    if (cached !== void 0) return cached;
    const qa = qSetOf(qs), bSize = dfInfo(st).strong, list = lookup.get(st);
    if (!qa.size || !bSize || !list) {
      pidsCache.set(key, 0);
      return 0;
    }
    let inter = 0;
    for (let i = 0; i + 1 < list.length; i += 2) {
      const ord = list[i], val2 = list[i + 1];
      if (ord < effects) {
        if (val2 < 6e3) break;
        if (qa.has(ord)) inter++;
      }
    }
    const pmi = inter >= 2 || inter === 1 && Math.min(qa.size, bSize) <= 3 ? Math.log(inter * effects / (qa.size * bSize + 1)) : 0;
    const val = pmi > 0.4 ? Math.min(1, inter / Math.sqrt(qa.size * bSize) * Math.min(2.5, pmi) * 1.1) : 0;
    pidsCache.set(key, val);
    return val;
  };
  return { dfInfo, distSim };
}
function ngramVec(wordList) {
  const v = /* @__PURE__ */ new Map();
  let sq = 0;
  for (const w of wordList) if (w.length >= 3) {
    const s = `^${stem(w)}$`;
    for (let i = 0; i + 4 <= s.length; i++) {
      const g = s.slice(i, i + 4);
      v.set(g, (v.get(g) ?? 0) + 1);
    }
  }
  for (const x of v.values()) sq += x * x;
  return { v, mag: Math.sqrt(sq) || 1 };
}
const ngramCos = (a, b) => {
  let dot = 0;
  for (const [k, x] of a.v) {
    const y = b.v.get(k);
    if (y) dot += x * y;
  }
  return dot / (a.mag * b.mag);
};
function assignWordRoles(rawWords, lookup, effects, kinds = [], themes = [], elements = []) {
  const { dfInfo, distSim } = makeCorpusStats(lookup, effects), { eventActionStems, baseCatTrigs: baseCatTrigs2 } = eventVocab();
  const kindStems = /* @__PURE__ */ new Set(), catTriggers = /* @__PURE__ */ new Map();
  for (const [c, set] of baseCatTrigs2) catTriggers.set(c, new Set(set));
  const addTrig = (c, st) => (catTriggers.get(c) ?? catTriggers.set(c, /* @__PURE__ */ new Set()).get(c)).add(st);
  for (const k of kinds) for (const w of [k.id, ...k.words, ...(k.modes ?? []).flatMap(words)]) if (!STOP_WORDS.has(w)) {
    const st = stem(w);
    kindStems.add(st);
    addTrig(k.id, st);
  }
  for (const [f, ts] of [["hud", ["ui", "text"]], ["glyph", ["text"]], ["transition", ["screen"]], ["wash", ["screen"]], ["jolt", ["screen"]]]) {
    for (const st of catTriggers.get(f) ?? []) for (const t of ts) addTrig(t, st);
  }
  const elemSet = new Set(elements), themeSet = new Set(themes), elemWordMap = /* @__PURE__ */ new Map();
  for (const el of elements) {
    elemWordMap.set(el, el);
    elemWordMap.set(stem(el), el);
  }
  for (const [al, el] of Object.entries(ELEMENT_ALIASES)) if (elemSet.has(el)) {
    elemWordMap.set(al, el);
    elemWordMap.set(stem(al), el);
  }
  const rawAll = [];
  for (const w of rawWords) {
    let split = null;
    const wDf = dfInfo(stem(w));
    if (w.length >= 7 && wDf.title <= 1 && wDf.all <= 6) for (let i = 3; i <= w.length - 3; i++) {
      const minT = i === 3 || w.length - i === 3 ? 5 : 3;
      if (dfInfo(stem(w.slice(0, i))).title >= minT && dfInfo(stem(w.slice(i))).title >= minT) {
        split = [w.slice(0, i), w.slice(i)];
        break;
      }
    }
    if (split) rawAll.push(...split);
    else rawAll.push(w);
  }
  const isColorOrTheme = (w) => Object.hasOwn(COLOR_WORDS, w) || themeSet.has(own(THEME_ALIASES, w) ?? w);
  const elementOf = (w, i) => w === "fire" && (GUNFIRE_BEFORE.has(rawAll[i - 1] ?? "") || rawAll[i + 1] === "rate") ? void 0 : elemWordMap.get(w) ?? elemWordMap.get(stem(w));
  const isParticiple = (w) => w.length >= 5 && w.endsWith("ing") && !NON_PARTICIPLE_ING.has(w) && !kindStems.has(stem(w));
  let splitIdx = rawAll.length, prepIdx = rawAll.length, seenHead = 0, seenC = 0;
  const inPrepTail = new Array(rawAll.length).fill(false);
  for (let i = 0; i < rawAll.length; i++) {
    const w = rawAll[i];
    if (prepIdx === rawAll.length && seenHead >= 1 && NP_END_PREP.has(w)) prepIdx = i;
    if (splitIdx === rawAll.length && seenHead >= 1 && (CLAUSE_SPLIT_PREP.has(w) || isParticiple(w))) splitIdx = i;
    if (seenC >= 2 && SPATIAL_PREP.has(w) && !inPrepTail[i]) for (let j = i; j < rawAll.length && rawAll[j] !== "with"; j++) inPrepTail[j] = true;
    if (!STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w) && !manner(w) && !isColorOrTheme(w)) {
      seenC++;
      if (!isParticiple(w)) seenHead++;
    }
  }
  const textPad = ` ${rawAll.join(" ")} `, declaredEvents = /* @__PURE__ */ new Set(), eventProtected = /* @__PURE__ */ new Set();
  for (const [ev, phrases] of Object.entries(EVENT_WORDS)) for (const ph of phrases ? phrases.split("|") : []) if (textPad.includes(` ${ph} `)) {
    declaredEvents.add(ev);
    for (const pw of ph.split(" ")) eventProtected.add(pw);
  }
  const isLong = rawAll.filter((w) => !STOP_WORDS.has(w) && !FUNCTION_WORDS.has(w)).length >= 5;
  const tokens = [], seenSt = /* @__PURE__ */ new Set();
  for (let i = 0; i < rawAll.length; i++) {
    const w = rawAll[i];
    if (STOP_WORDS.has(w) || FUNCTION_WORDS.has(w)) continue;
    const st = stem(w);
    if (seenSt.has(st)) continue;
    seenSt.add(st);
    const fs = forms(w);
    let df = dfInfo(st);
    for (const f of fs.slice(1)) {
      const fi = dfInfo(f);
      if (fi.title > df.title || fi.title === df.title && fi.all > df.all) df = fi;
    }
    const inKind = fs.some((f) => kindStems.has(f)), elId = elementOf(w, i) ?? fs.map((f) => elementOf(f, i)).find(Boolean);
    const colTheme = isColorOrTheme(w), isManner = manner(w), isPart = isParticiple(w);
    const isActor = ACTOR_SCENE.has(w) || ACTOR_SCENE.has(st) || df.evt >= 30 && df.title <= 2;
    const isScene = !eventProtected.has(w) && !inKind && (inPrepTail[i] && !elId || isLong && (isActor || PLACE_SCENE.has(w) || PLACE_SCENE.has(st)) || !isLong && isActor && rawAll.length >= 3);
    const isEvtAct = fs.some((f) => eventActionStems.has(f)) || df.evt >= 50 && df.evt > df.title * 2;
    const isOov = df.title <= 1 && df.all <= 6 && !elId && !colTheme && !isManner && !inKind && !Object.hasOwn(SYNONYMS, w) && !Object.hasOwn(SYNONYMS, st);
    const role = isManner ? "size_speed" : colTheme ? "element_color" : isScene ? "scene" : elId ? "element_color" : isEvtAct || isPart ? "action" : "main";
    tokens.push({ w, st, fs, i, inMainNp: i < splitIdx, df, inKind, elId, colTheme, isManner, isScene, isPart, isOov, role });
  }
  if (!tokens.some((t) => t.role === "main")) {
    for (const t of tokens) if (!t.isManner && !t.colTheme && !t.isScene) t.role = "main";
  }
  const nonScene = tokens.filter((t) => !t.isManner && !t.colTheme && t.role !== "scene"), mainNp = nonScene.filter((t) => t.inMainNp);
  const isNounHead = (t) => !t.isPart && !DIM_WORDS.has(t.w) && !AMOUNT_WORDS.has(t.w) && !(t.w.length >= 5 && t.w.endsWith("ly"));
  const preSplitHead = mainNp.filter(isNounHead).at(-1) ?? mainNp.at(-1) ?? nonScene.at(-1);
  const prePrepHead = nonScene.filter((t) => t.i < prepIdx && isNounHead(t)).at(-1) ?? preSplitHead;
  const headTok = preSplitHead && (preSplitHead.inKind || preSplitHead.elId || preSplitHead.df.title >= 15) ? preSplitHead : prePrepHead ?? preSplitHead;
  const isUnk = (t) => Boolean(t && !t.isPart && t.df.title <= 1 && t.df.all <= 7 && !t.inKind && !t.elId && !Object.hasOwn(SYNONYMS, t.w) && !Object.hasOwn(SYNONYMS, t.st));
  return { rawAll, tokens, splitIdx, headTok, declaredEvents, catTriggers, elemSet, elemWordMap, dfInfo, distSim, headUnknown: isUnk(headTok), oovCount: nonScene.filter((t) => t.isOov).length };
}
function corpusRankAndCalibrate(scan, shortlist, rows, allOut, effects, linkTargets, calibration, capture) {
  const { analysis, tokMaps, fullEx, subEx, singleEx, eventOrdHits, coveredStem, hasOccSplit = false, occMaps = [], occEventOrdHits, occCoveredStem, hasModSplit = false, extraMaps = [], extraWords = [], extraCoveredStem, forbiddenClash } = scan;
  const { rawAll, tokens, splitIdx, headTok, catTriggers, elemSet, elemWordMap, dfInfo, distSim, headUnknown, oovCount } = analysis;
  const nonScene = tokens.filter((t) => !t.isManner && !t.colTheme && t.role !== "scene"), knownNonScene = nonScene.filter((t) => !t.isOov);
  const topSpecToks = [...knownNonScene].sort((a, b) => b.df.idfAll - a.df.idfAll).slice(0, Math.min(2, knownNonScene.length));
  const phenomToks = nonScene.filter((t) => !t.isOov && (t.inKind || t.df.title >= 25));
  const mainNpToks = splitIdx < rawAll.length ? nonScene.filter((t) => t.inMainNp && !t.isOov) : [];
  const rarestAll = [...nonScene].sort((a, b) => b.df.idfAll - a.df.idfAll).slice(0, Math.min(2, nonScene.length));
  const unkRatio = nonScene.length ? oovCount / nonScene.length : 0, reqElems = new Set(tokens.filter((t) => t.elId).map((t) => t.elId));
  if (hasModSplit && reqElems.size === 0) {
    for (const ew of extraWords) if (ew.elId) reqElems.add(ew.elId);
  }
  const headIdx = headTok ? tokens.indexOf(headTok) : -1;
  const isShortQuery = hasOccSplit ? nonScene.length <= 3 : !hasModSplit && nonScene.length <= 3 && !tokens.some((t) => t.role === "scene");
  const isShortQ = nonScene.length <= 2 ? 1 : 0;
  const logQlen = Math.log(nonScene.length + 1);
  const shortHasOov = nonScene.length <= 3 && oovCount >= 1 ? 1 : 0;
  const exactLinkByEff = /* @__PURE__ */ new Map(), linkScoreByEff = /* @__PURE__ */ new Map(), judgedCustomLink = /* @__PURE__ */ new Map();
  const byOrd = /* @__PURE__ */ new Map();
  shortlist.forEach((s, i) => {
    if (rows[i]) byOrd.set(s.ord, { s, e: rows[i] });
  });
  for (const lt of linkTargets) {
    const { s, link, target } = lt;
    if (link.e.length !== 1 || !target) continue;
    const eOrd = link.e[0], lvl = link.level === "judged" ? 1 : 0.72;
    if (s.exact) {
      if (lvl * link.p > (exactLinkByEff.get(eOrd) ?? 0)) exactLinkByEff.set(eOrd, lvl * link.p);
      if (link.level === "judged" && Object.keys(link.o[0] ?? {}).length > 0) judgedCustomLink.set(eOrd, lt);
    } else {
      const adj = Math.min(1, s.share * 2) * link.p * lvl;
      if (adj > (linkScoreByEff.get(eOrd) ?? 0)) linkScoreByEff.set(eOrd, adj);
    }
    if (!byOrd.has(eOrd)) {
      const added = { ord: eOrd, matched: s.matched, score: s.score, pq: s.pq, order: s.order, share: 1, exact: false };
      allOut.push(added);
      byOrd.set(eOrd, { s: added, e: target });
    }
  }
  const queryTriggeredCat = (cat) => coveredStem(stem(cat)) || Boolean(catTriggers.get(cat) && tokens.some((t) => t.fs.some((f) => catTriggers.get(cat).has(f))));
  const qNg = ngramVec(nonScene.map((t) => t.w)), qDistStems = nonScene.map((t) => t.st), saidSpace = ` ${rawAll.join(" ")} `;
  const rw = calibration.rank, pw = calibration.prob, fw = calibration.fit;
  const scoredItems = [];
  for (const { s, e } of byOrd.values()) {
    const dot = e.id.indexOf("."), cat = dot >= 0 ? e.id.slice(0, dot) : e.id, slug = dot >= 0 ? e.id.slice(dot + 1) : e.id;
    const titleWords = words(e.title).filter(isContent), slugWords = words(slug.replace(/-/g, " ")).filter(isContent);
    const titleStems = [...new Set(titleWords.map(stem))], slugStems = [...new Set(slugWords.map(stem))], checkStems = titleStems.length ? titleStems : slugStems;
    const fe = fullEx.get(s.ord) ?? 0, se = subEx.get(s.ord) ?? 0, sge = singleEx.get(s.ord) ?? 0;
    const exLink = exactLinkByEff.get(s.ord) ?? 0, linkEv = linkScoreByEff.get(s.ord) ?? 0, evtHit = eventOrdHits.has(s.ord) ? 1 : 0;
    const styleClash = fe >= 100 || !forbiddenClash?.size ? 0 : effectStyleClash({ id: e.id, title: e.title, category: cat }, void 0, "", forbiddenClash);
    const scope = e.scope ?? fallbackScope(e);
    const idMatchesTitle = scopeOverlap(scopeWords(`${cat} ${slug}`), scopeWords(e.title));
    const slugCovCnt = slugStems.filter((st) => coveredStem(st)).length;
    const titleCovCnt = checkStems.filter((st) => coveredStem(st)).length;
    const slugCovWithOcc = hasOccSplit ? slugStems.filter((st) => coveredStem(st) || Boolean(occCoveredStem?.(st))).length : slugCovCnt;
    const titleCovWithOcc = hasOccSplit ? checkStems.filter((st) => coveredStem(st) || Boolean(occCoveredStem?.(st))).length : titleCovCnt;
    const effSlugCovCnt = slugCovCnt > 0 ? slugCovWithOcc : slugCovCnt;
    const effTitleCovCnt = titleCovCnt > 0 ? titleCovWithOcc : titleCovCnt;
    const slugCovFrac = slugStems.length ? effSlugCovCnt / slugStems.length : 0;
    const titleCovFrac = checkStems.length ? effTitleCovCnt / checkStems.length : 0;
    const unreqSlugCnt = slugStems.length - effSlugCovCnt;
    const catUnreqElem = elemSet.has(cat) && !reqElems.has(cat) && !coveredStem(stem(cat)) ? 1 : 0;
    const unreqSpecialWords = unreqSlugCnt + catUnreqElem;
    const exactCoreCompound = scope !== "scene" && isShortQuery && slugStems.length === 2 && unreqSlugCnt === 0 && nonScene.length <= 3;
    const domainMismatchScene = scope === "scene" && !idMatchesTitle && fe < 100 && nonScene.length <= 4 && !(isShortQuery ? slugStems.length >= 2 && slugCovFrac >= 0.5 : slugCovFrac >= 0.5);
    const propScenePartial = scope === "scene" && idMatchesTitle && isShortQuery && fe < 100 && !(slugCovFrac >= 0.75 && titleCovFrac >= 0.75);
    const propSceneStrongOverlap = propScenePartial && unreqSlugCnt <= 1 && slugCovFrac >= 0.5 && (effSlugCovCnt >= 2 || titleCovFrac >= 0.5);
    const shortPropScene = propScenePartial && !propSceneStrongOverlap;
    const unaskedScene = domainMismatchScene || shortPropScene ? 1 : 0;
    const specialRequestedShort = exactCoreCompound || slugStems.length > 0 && unreqSlugCnt === 0 && catUnreqElem === 0 && titleCovFrac >= 0.65 || effSlugCovCnt >= 2 && slugCovFrac >= 0.65 && catUnreqElem === 0;
    const specialUncovered = scope === "special" && fe < 100 && (isShortQuery ? !specialRequestedShort : !(slugCovFrac >= 0.75 && titleCovFrac >= 0.75) && !(slugCovFrac >= 1 && titleCovFrac >= 0.65));
    const unaskedSpecial = specialUncovered ? isShortQuery ? 1 : 0.25 : 0;
    const catElemConflict = elemSet.has(cat) && !reqElems.has(cat);
    const directElemConflict = fe < 100 && catElemConflict && reqElems.size > 0 && !coveredStem(stem(cat));
    const exactTrusted = fe >= 100 || styleClash === 0 && !directElemConflict && (scope === "plain" && (fe >= 20 || exLink >= 0.6) || !unaskedScene && !unaskedSpecial && (fe >= 22 || exLink >= 0.6));
    const tokVal = (ti, t) => {
      let v = tokMaps[ti].get(s.ord) ?? 0;
      if (v < 8 && t.elId && !catElemConflict && (e.elemental || e.variants.some((vn) => vn.toLowerCase() === t.elId))) v = Math.max(v, 8);
      return exactTrusted ? Math.max(v, 10) : v;
    };
    let mainNum = 0, mainDen = 0, meanNum = 0, meanDen = 0, meanKnownDen = 0, titleHitNum = 0, matchedKnownCnt = 0, minNonSceneCov = 1;
    const missedWords = [];
    for (let ti = 0; ti < tokens.length; ti++) {
      const t = tokens[ti];
      if (t.isManner || t.colTheme || t.role === "scene") continue;
      const wIdf = 0.35 + 1.25 * t.df.idfAll, wt = wIdf * (t.role === "main" ? 1.25 : t.role === "element_color" ? 0.9 : 0.72), v = tokVal(ti, t), frac = Math.min(1, v / 10);
      meanDen += wt;
      meanNum += wt * frac;
      if (frac < minNonSceneCov) minNonSceneCov = frac;
      if (!t.isOov) {
        meanKnownDen += wt;
        if (v >= 6) matchedKnownCnt++;
      }
      if (v >= 9.2) titleHitNum += wt;
      if (t.role === "main") {
        mainDen += wIdf;
        mainNum += wIdf * frac;
      }
      if (v < 4 && !t.elId && !exactTrusted) missedWords.push(t.w);
    }
    const mainCov = mainDen ? mainNum / mainDen : meanDen ? meanNum / meanDen : 0, meaningCov = meanDen ? meanNum / meanDen : 0;
    const meaningCovKnown = meanKnownDen ? Math.min(1, meanNum / meanKnownDen) : 0, titleHitCov = meanDen ? titleHitNum / meanDen : 0;
    const matchedFrac = knownNonScene.length ? matchedKnownCnt / knownNonScene.length : 0;
    const headRawVal = headTok && headIdx >= 0 ? tokVal(headIdx, headTok) : 10;
    const headCov = headTok && headIdx >= 0 ? Math.min(1, headRawVal / 10) : meaningCov;
    const headTitleHit = headTok && headIdx >= 0 ? headRawVal >= 9.2 ? 1 : 0 : 1;
    const candHeadUnk = headUnknown && !(headRawVal >= 9.2 || fe >= 21) ? 1 : 0;
    const headLowDfMiss = headTok && !headTok.inKind && !headTok.elId && !headTok.isPart && headTok.df.title <= 4 && headRawVal < 6 ? 1 : 0;
    const headTitleMissed = headTok && headRawVal < 6 ? 1 : 0;
    const headNoTitle = headTok && headRawVal < 9.2 ? 1 : 0;
    const headTitleShare = headTok ? Math.min(1, (headTok.df.title + 0.5) / (headTok.df.all + 5) * 4) : 1;
    const shortMinTokCov = nonScene.length <= 3 ? minNonSceneCov : 1;
    const covFor = (list, fb) => {
      let num = 0, den = 0;
      for (const t of list) {
        const wt = 0.35 + 1.25 * t.df.idfAll;
        den += wt;
        num += wt * Math.min(1, tokVal(tokens.indexOf(t), t) / 10);
      }
      return den ? num / den : fb;
    };
    const topIdfCov = covFor(topSpecToks, meaningCovKnown), rarestCovAll = covFor(rarestAll, meaningCov), mainNpCov = covFor(mainNpToks, mainCov), phenomCov = covFor(phenomToks, mainCov);
    const visStrong = !hasOccSplit || meaningCov >= 0.55 && headCov >= 0.55;
    let maxVisDirect = 0;
    if (hasOccSplit) {
      for (let ti = 0; ti < tokens.length; ti++) {
        const t = tokens[ti];
        if (t.isManner || t.colTheme || t.role === "scene") continue;
        const rawV = tokMaps[ti].get(s.ord) ?? 0;
        if (rawV > maxVisDirect) maxVisDirect = rawV;
      }
    }
    let occCov = 0;
    let occEvtHit = false;
    if (hasOccSplit && fe < 100) {
      let occHitSum = 0;
      for (const om of occMaps) occHitSum += Math.min(1, (om.get(s.ord) ?? 0) / 10);
      occCov = occMaps.length ? occHitSum / occMaps.length : 0;
      occEvtHit = Boolean(occEventOrdHits?.has(s.ord));
    }
    const isBothMatch = hasOccSplit && fe < 100 && styleClash === 0 && maxVisDirect >= 9.5 && (occCov >= 0.45 || occCov >= 0.25 && occEvtHit);
    const visMissed = hasOccSplit && fe < 100 && !isBothMatch && (meaningCov < 0.35 || headCov < 0.35 && fe < 20);
    let extraCov = 0;
    if (hasModSplit && fe < 100 && extraMaps.length) {
      let extraSum = 0;
      for (let ei = 0; ei < extraMaps.length; ei++) {
        const ev = extraMaps[ei].get(s.ord) ?? 0;
        extraSum += Math.min(1, ev / 10);
        const ew = extraWords[ei];
        if (ew && ev < 4 && !ew.elId && !exactTrusted) missedWords.push(ew.w);
      }
      extraCov = extraSum / extraMaps.length;
    }
    const mainStrong = !hasModSplit || meaningCov >= 0.5 && headCov >= 0.5;
    const mainMissed = hasModSplit && fe < 100 && meaningCov < 0.25 && headCov < 0.25 && rarestCovAll < 0.25 && fe < 20;
    let unreqMass = 0, matchedTitle = 0, maxUnreq = 0, semTitleSum = 0;
    const titleSet = new Set(titleStems);
    const scoreUnreq = (st, weight, inTitle) => {
      if (coveredStem(st)) {
        if (inTitle) {
          matchedTitle++;
          semTitleSum += 1;
        }
        return;
      }
      const info = dfInfo(st), r = 0.35 * info.idfAll + 0.65 * info.idfTitle;
      let bestDist = 0;
      for (const qs of qDistStems) {
        const d = distSim(qs, st);
        if (d > bestDist) bestDist = d;
      }
      if (inTitle) semTitleSum += bestDist;
      let disc = 1 - Math.min(0.85, bestDist * 1.4);
      if (hasOccSplit && (visStrong || isBothMatch) && occCoveredStem?.(st)) disc *= 0.25;
      if (hasModSplit && mainStrong && (titleCovCnt > 0 || slugCovCnt > 0 || fe >= 20) && extraCoveredStem?.(st)) {
        if (inTitle) semTitleSum += Math.max(0, 0.85 - bestDist);
        disc *= 0.05;
      }
      unreqMass += weight * disc * r * r;
      if (disc * r > maxUnreq) maxUnreq = disc * r;
    };
    for (const st of checkStems) scoreUnreq(st, 1, true);
    for (const st of slugStems) if (!titleSet.has(st)) scoreUnreq(st, 0.45, false);
    if (exactTrusted) {
      unreqMass *= 0.15;
      maxUnreq *= 0.15;
    }
    const semTitleCov = checkStems.length ? semTitleSum / checkStems.length : 0, fullMultiTitle = checkStems.length >= 2 && matchedTitle === checkStems.length ? 1 : 0;
    const headNonVfxNoTitle = headTok && !headTok.inKind && !headTok.elId && !headTok.isPart && headTok.df.title <= 5 && (headRawVal < 9.2 || unreqMass >= 0.6) ? 1 : 0;
    let qSemNum = 0, qSemDen = 0;
    const candStems = [.../* @__PURE__ */ new Set([...checkStems, ...slugStems, stem(cat)])];
    for (const t of nonScene) {
      const wIdf = 0.35 + 1.25 * t.df.idfAll;
      qSemDen += wIdf;
      if (candStems.includes(t.st)) {
        qSemNum += wIdf;
        continue;
      }
      let best = 0;
      for (const cs of candStems) {
        const d = distSim(t.st, cs);
        if (d > best) best = d;
      }
      qSemNum += wIdf * best;
    }
    let elemMis = 0, catMis = 0;
    if (!exactTrusted) {
      const effElems = /* @__PURE__ */ new Set();
      if (elemSet.has(cat)) effElems.add(cat);
      for (const w of [...titleWords, ...slugWords]) {
        const el = elemWordMap.get(w) ?? elemWordMap.get(stem(w));
        if (el) effElems.add(el);
      }
      for (const el of effElems) if (!reqElems.has(el) && !coveredStem(stem(el))) elemMis += reqElems.size > 0 ? 1 : 0.45;
      if ((cat === "debuff" || cat === "status" || cat === "transition" || cat === "footstep") && !queryTriggeredCat(cat)) catMis += 1;
      if ((cat === "screen" || cat === "ui" || cat === "text") && !queryTriggeredCat(cat) && titleCovFrac < 0.5) catMis += 0.6;
    }
    const rawExactFeat = fe >= 100 ? 3 : fe >= 22 ? 1 : fe === 21 ? 0.85 : fe >= 20 ? 0.72 : 0;
    const exactFeat = fe < 100 && unaskedScene > 0 ? rawExactFeat * 0.25 : rawExactFeat;
    const ngSim = ngramCos(qNg, ngramVec([...titleWords, ...slugWords, ...e.variants.flatMap(nameWords), cat]));
    const varMatch = e.variants.some((v) => {
      const vp = words(String(v).replace(/([a-z0-9])([A-Z])/g, "$1 $2"));
      return vp.length > 0 && !vp.every((w) => manner(w) || Object.hasOwn(COLOR_WORDS, w)) && saidSpace.includes(` ${vp.join(" ")} `);
    }) ? 1 : 0;
    const effectivePlain = scope === "plain" || exactCoreCompound && !catUnreqElem;
    const f = {
      topIdfCov,
      phenomCov,
      mainNpCov,
      meaningCovKnown,
      matchedFrac,
      titleHitCov,
      semTitleCov,
      fullMultiTitle,
      pidsQueryCov: qSemDen ? qSemNum / qSemDen : 0,
      exactFeat,
      subExact: se,
      singleExact: sge,
      exLink,
      linkEv,
      evtHit,
      ngSim,
      varMatch,
      unreqMass: Math.min(3.5, unreqMass),
      maxUnreq,
      elemMis: Math.min(2, elemMis),
      catMis: Math.min(1.5, catMis),
      isHighQ: e.q >= 0.85 ? 1 : 0,
      headCov,
      isPlain: effectivePlain ? 1 : 0,
      shortPlain: isShortQuery && effectivePlain ? 1 : 0,
      unaskedScene
    };
    const compoundBoost = exactCoreCompound && !catUnreqElem && nonScene.length >= 2 ? 0.45 : 0;
    const elemConflictBias = directElemConflict ? -0.85 : 0;
    let occAdj = 0;
    if (hasOccSplit && fe < 100) {
      if (visMissed) {
        occAdj = -2.8;
      } else if (isBothMatch) {
        occAdj = Math.min(1.6, 1.35 * occCov + (occEvtHit ? 0.35 : 0));
      } else if (visStrong) {
        occAdj = Math.min(0.55, 0.45 * occCov + (occEvtHit ? 0.18 : 0));
      }
    }
    const extraDirectMatch = hasModSplit && fe < 100 && mainStrong && (titleCovCnt > 0 || slugCovCnt > 0 || fe >= 20) && (checkStems.some((st) => extraCoveredStem?.(st)) || slugStems.some((st) => extraCoveredStem?.(st)));
    let extraAdj = 0;
    if (hasModSplit && fe < 100) {
      if (mainMissed) {
        extraAdj = -2.6;
      } else if (extraDirectMatch && extraCov >= 0.35) {
        extraAdj = Math.min(1.5, 1.35 * extraCov);
      } else if (mainStrong && (titleCovCnt > 0 || slugCovCnt > 0 || fe >= 20)) {
        extraAdj = Math.min(0.65, 0.65 * extraCov);
      }
    }
    const clashBias = styleClash > 0 ? -2.8 * styleClash : 0;
    const weakVisOnlyMatch = hasOccSplit && fe < 100 && !isBothMatch && occCov === 0 && !occEvtHit && titleHitCov < 0.45 && fe < 21;
    const scopeBias = fe >= 100 ? 20 : (isShortQuery ? domainMismatchScene ? -2.4 : shortPropScene ? -2 : propSceneStrongOverlap ? -0.7 : unaskedSpecial > 0 ? -0.6 : compoundBoost : domainMismatchScene ? -1 : 0) + elemConflictBias + occAdj + extraAdj + clashBias;
    let rankScore = scopeBias;
    for (const [k, w] of Object.entries(rw)) rankScore += w * (f[k] ?? 0);
    scoredItems.push({ s, e, cat, slugCovCnt, scope, scopeBias, unaskedSpecial, unreqSpecialWords, styleClash, visMissed: visMissed || false, weakVisOnlyMatch, f, rankScore, rawMainCov: mainCov, rarestCovAll, meaningCov, semTitleCov, unreqMass: f.unreqMass, headCov, headTitleHit, headNonVfxNoTitle, headTitleMissed, headNoTitle, headTitleShare, headLowDfMiss, shortMinTokCov, candHeadUnk, missed: missedWords });
  }
  scoredItems.sort((a, b) => b.rankScore - a.rankScore || b.e.q - a.e.q || a.s.ord - b.s.ord);
  const s0 = scoredItems[0]?.rankScore ?? 0, s1 = scoredItems[1]?.rankScore ?? s0 - 1, sMed = scoredItems[Math.min(4, scoredItems.length - 1)]?.rankScore ?? s0 - 1;
  const top3Slice = scoredItems.slice(0, 3);
  const top3AvgNorm = top3Slice.length ? Math.max(-2, Math.min(4, top3Slice.reduce((sum, x) => sum + x.rankScore, 0) / top3Slice.length / 3)) : -2;
  const inspectedOrds = new Set(scoredItems.map((x) => x.s.ord)), snapshots = [];
  const prelim = scoredItems.map((item, idx) => {
    const { s, f, rankScore, rawMainCov, rarestCovAll, meaningCov, semTitleCov, unreqMass, headCov, headNonVfxNoTitle, headTitleMissed, candHeadUnk } = item;
    const isExactId = (fullEx.get(s.ord) ?? 0) >= 100;
    const rankNorm = Math.max(-2, Math.min(4, rankScore / 3));
    const top3EffNorm = Math.max(top3AvgNorm, rankNorm - 0.5);
    const effUnkRatio = candHeadUnk === 0 && headUnknown && oovCount === 1 ? 0 : unkRatio;
    const effShortHasOov = candHeadUnk === 0 && headUnknown && oovCount === 1 ? 0 : shortHasOov;
    const shortWeakHead = isShortQ && (item.headNoTitle || effShortHasOov) ? 1 : 0;
    const probFeat = {
      rarestCovAll,
      meaningCov,
      semTitleCov,
      unreqMass,
      lead12: idx === 0 ? Math.max(0, Math.min(2, s0 - s1)) : 0,
      leadMed: Math.max(-1, Math.min(3, rankScore - sMed)),
      headUnknown: candHeadUnk,
      unkRatio: effUnkRatio,
      rankNorm,
      headCov,
      headNonVfxNoTitle,
      headTitleMissed,
      shortWeakHead,
      logQlen
    };
    const fitFeat = {
      rankNorm,
      top3EffNorm,
      oovRankPenalty: effUnkRatio * rankNorm,
      meaningCov,
      unreqMass,
      headCov,
      headNonVfxNoTitle,
      headTitleMissed,
      headUnknown: candHeadUnk,
      unkRatio: effUnkRatio,
      shortWeakHead,
      logQlen
    };
    let z = pw.b;
    for (const [k, w] of Object.entries(pw.w)) z += w * (probFeat[k] ?? 0);
    const pCal = isExactId ? 0.99 : Math.round(sigmoid(z) * 1e4) / 1e4;
    let pFit = pCal;
    if (fw) {
      let zf = fw.b;
      for (const [k, w] of Object.entries(fw.w)) zf += w * (fitFeat[k] ?? 0);
      pFit = isExactId ? 0.99 : Math.round(sigmoid(zf) * 1e4) / 1e4;
    }
    const headBlocked = candHeadUnk === 1 && !(oovCount <= 1 && f.titleHitCov >= 0.45 && pCal >= 0.68 && !(f.unaskedScene > 0));
    const tooUnknown = oovCount >= 2 && effUnkRatio >= 0.45 && meaningCov < 0.28 && f.titleHitCov < 0.22 && headCov < 0.75;
    const covOk = rarestCovAll >= 0.3 || rawMainCov >= 0.4 || f.mainNpCov >= 0.38 || f.phenomCov >= 0.45 || f.titleHitCov >= 0.25 || f.singleExact >= 0.22 || f.subExact >= 0.45 || f.exactFeat >= 0.5 || f.exLink >= 0.5 || headCov >= 0.8;
    const mainCovered = isExactId || !headBlocked && !tooUnknown && covOk;
    const passesClosest = fw ? pFit >= (calibration.fitP ?? 0.55) : pCal >= calibration.closestP;
    return { item, isExactId, probFeat, fitFeat, pCal, pFit, mainCovered, passesClosest };
  });
  const activePlains = isShortQuery ? prelim.filter((x) => x.item.scope === "plain" && x.mainCovered && x.passesClosest) : [];
  const sameCatPlains = isShortQuery ? prelim.filter((x) => x.item.scope === "plain" && x.pCal >= 0.15) : [];
  for (const x of prelim) {
    const { item } = x;
    if (item.unaskedSpecial <= 0 || x.isExactId) continue;
    const sameCatZeroSlug = item.slugCovCnt === 0 && sameCatPlains.some((pl) => pl.item.cat === item.cat);
    const strongPlainMatch = activePlains.some(
      (pl) => pl.item.meaningCov >= item.meaningCov - 0.1 && pl.item.rarestCovAll >= item.rarestCovAll - 0.08 && pl.item.headCov >= item.headCov - 0.15 && pl.pCal >= x.pCal - 0.3
    );
    if (sameCatZeroSlug || strongPlainMatch) {
      const extra = -0.55 - 0.3 * Math.min(3, Math.max(1, item.unreqSpecialWords));
      item.scopeBias += extra;
      item.rankScore += extra;
      x.demoted = true;
    }
  }
  for (const row of prelim) {
    const { item, isExactId, probFeat, fitFeat, pCal, pFit, mainCovered, passesClosest } = row;
    const { s, e, scopeBias, styleClash, visMissed, weakVisOnlyMatch, f, rankScore, missed } = item;
    const sceneCapped = !isExactId && ((f.unaskedScene ?? 0) > 0 || Boolean(row.demoted) || styleClash > 0 || visMissed || weakVisOnlyMatch);
    const effMainCovered = mainCovered && !visMissed;
    const outcome = effMainCovered && !sceneCapped && pCal >= calibration.matchP && passesClosest ? "match" : effMainCovered && passesClosest ? "closest" : "nothing_fits";
    s.sentenceP = pCal;
    s.pq = pCal * e.q;
    s.order = 1e3 + rankScore;
    s.mainCovered = effMainCovered;
    s.outcome = outcome;
    s.corpusMissed = missed;
    const customLt = judgedCustomLink.get(s.ord);
    if (customLt) {
      customLt.s.sentenceP = pCal;
      customLt.s.pq = pCal * e.q;
      customLt.s.order = 1e3 + rankScore + 0.01;
      customLt.s.mainCovered = mainCovered;
      customLt.s.outcome = outcome;
      customLt.s.corpusMissed = missed;
    }
    if (capture) snapshots.push({ ord: s.ord, id: e.id, title: e.title, scope: e.scope ?? fallbackScope(e), scopeBias, rank: f, prob: probFeat, fit: fitFeat, rankScore, p: pCal, pFit, mainCovered, outcome });
  }
  for (const s of allOut) {
    if (s.preserved || inspectedOrds.has(s.ord)) continue;
    if (s.ord >= effects) {
      const lt = linkTargets.find((x) => x.s === s);
      if (lt && lt.link.level === "judged" && lt.link.e.length === 2 && lt.s.exact) {
        s.order = 1e3 + s0 + 0.5;
        s.mainCovered = true;
        s.outcome = lt.link.p >= WEAK_P ? "match" : "closest";
        continue;
      }
      if (lt && judgedCustomLink.get(lt.link.e[0]) === lt) continue;
    }
    s.order = -1e3 + s.order;
    s.mainCovered = false;
    s.outcome = "nothing_fits";
  }
  if (capture) capture(snapshots);
}
function smallFixtureRefine(p, hits, subjects, shortlist, rows, prior, priors, lookup, effects, elements, linkTargets, forbiddenClash) {
  const said = /* @__PURE__ */ new Set();
  for (const w of p.all) {
    said.add(w);
    for (const f of forms(w)) said.add(f);
    for (const s of own(SYNONYMS, w) ?? own(SYNONYMS, stem(w)) ?? []) {
      said.add(s);
      said.add(stem(s));
    }
  }
  const covered = (st) => said.has(st) || forms(st).some((f) => said.has(f));
  const reqTokens = p.tokens.map((t, i) => ({ t, i })).filter(({ t }) => !t.optional);
  const subjectsSet = new Set(reqTokens.flatMap(({ t }) => (t.alternatives ?? [t.token]).flatMap(forms)));
  const pStr = (n, hi) => n >= 2 ? Math.min(1, (hi ? 0.9 : 0.68) + (n - 2) * 0.08) : hi ? 0.82 : 0.55;
  const names = /* @__PURE__ */ new Map();
  for (const pr of [...p.phrases ?? [], ...p.subPhrases ?? []]) {
    const list = lookup.get("=" + pr) ?? [], n = pr.split(" ").filter((w) => !STOP_WORDS.has(w)).length;
    if (n) for (let i = 0; i + 1 < list.length; i += 2) {
      const ord = list[i], w = Math.floor(list[i + 1] / PRIOR_SCALE);
      if (ord < effects && w >= 20 && w <= 22) names.set(ord, Math.max(names.get(ord) ?? 0, pStr(n, w >= 21) * (w === 21 && n > 1 ? 0.8 : 1)));
    }
  }
  const verbs = /* @__PURE__ */ new Set();
  for (const m of p.all.join(" ").matchAll(/\b(\w+) (\w{3,}s) (?:\w+ ){0,8}and (\w{3,}s)\b/g)) if (SCENE_WORDS.has(m[1])) {
    verbs.add(m[2]);
    verbs.add(m[3]);
  }
  const actions = p.tokens.flatMap((t, i) => !t.optional && verbs.has(t.token) ? [i] : []);
  const elTokens = reqTokens.flatMap(({ t, i }) => {
    const w = t.token, at = w === "fire" ? p.all.indexOf("fire") : -1;
    if (at >= 0 && (GUNFIRE_BEFORE.has(p.all[at - 1] ?? "") || p.all[at + 1] === "rate")) return [];
    const elId = own(ELEMENT_ALIASES, w) ?? w;
    return elements.includes(elId) ? [{ i, elId }] : [];
  });
  for (const { s, link, target } of linkTargets) if (link.level === "compiled" && target) {
    const unm = [...new Set(words(target.title).filter(isIdWord).map(stem))].filter((st) => !covered(st)).length;
    if (unm >= 2) {
      const sc = 1 / (1 + 0.35 * unm);
      s.share *= sc;
      s.pq *= sc;
      s.order *= sc;
    }
  }
  shortlist.forEach((s, i) => {
    const e = rows[i];
    if (!e || s.preserved) return;
    const q = prior.get(s.ord) ?? e.q, qMod = 0.75 + 0.25 * q;
    if (!s.exact && subjects >= 2 && elTokens.length) {
      const missEl = elTokens.filter(({ i: idx, elId }) => !hits[idx]?.has(s.ord) && (e.elemental || e.variants.some((v) => v.toLowerCase() === elId)));
      if (missEl.length && reqTokens.some(({ i: idx }) => !elTokens.some((et) => et.i === idx) && (hits[idx]?.get(s.ord) ?? 0) >= 8)) {
        s.score += missEl.length * 8;
        s.matched += missEl.length;
        s.sentenceP = Math.max(s.sentenceP ?? 0, priors.own * ownFit(s.score, subjects) ** 2);
        s.pq = s.sentenceP * q;
        s.order = Math.max(s.order, s.pq);
      }
    }
    const fit = ownFit(s.score, subjects), tParts = words(e.title).filter((w) => !STOP_WORDS.has(w)), foundT = tParts.filter((w) => forms(w).some((f) => said.has(f)));
    const titleFit = foundT.some((w) => forms(w).some((f) => subjectsSet.has(f))) ? tParts.length === foundT.length ? pStr(tParts.length, true) : foundT.length >= 2 && foundT.every((w) => said.has(stem(w))) ? 0.9 * foundT.length / tParts.length : 0 : 0;
    const phraseId = names.get(s.ord) ?? 0, tStems = [...new Set(words(e.title).filter(isIdWord).map(stem))];
    const tUnm = tStems.filter((st) => !covered(st)).length;
    if (p.phrases && !s.exact) {
      const id = actions.length >= 2 && actions.every((idx) => !hits[idx]?.has(s.ord)) ? 0 : Math.max(titleFit, phraseId, phraseId && titleFit ? Math.min(0.9, phraseId + 0.2 * titleFit) : 0);
      s.sentenceP = priors.own * Math.max(fit ** 2, 0.65 * id + 0.35 * fit);
      s.pq = s.sentenceP * q;
      s.order = priors.own * (0.55 * id + 0.45 * fit) * qMod;
    } else if (!p.phrases && !s.exact) {
      const strongSubj = subjects >= 3 || s.score >= 8 * subjects;
      const id = Math.max(tUnm === 0 && strongSubj && s.matched >= 2 && s.matched * 2 >= subjects && tParts.length <= 2 && foundT.length === tParts.length ? titleFit : 0, phraseId >= 0.63 ? phraseId : 0);
      if (id > 0) {
        const np = priors.own * Math.max(fit ** 2, 0.55 * id + 0.45 * fit);
        if (np > (s.sentenceP ?? priors.own * fit ** 2)) {
          s.sentenceP = np;
          s.pq = np * q;
          s.order = Math.max(s.order, np * qMod);
        }
      }
    }
    if (!s.exact) {
      const ctx = [...p.all, ...p.context ?? []];
      if ((tStems.includes("heal") || tStems.includes("healing")) && !ctx.some((w) => /^(?:heal|healing|cure|regen|ally|restore)/.test(w))) {
        s.sentenceP = (s.sentenceP ?? priors.own * fit ** 2) * 0.4;
        s.pq = s.sentenceP * q;
        s.order *= 0.4;
      }
    }
    if (!s.exact && subjects >= 2) {
      const sStems = [...new Set(words(e.id.slice(e.id.indexOf(".") + 1).replace(/-/g, " ")).filter(isIdWord).map(stem))];
      const minUnm = Math.min(tUnm, sStems.filter((st) => !covered(st)).length);
      if (minUnm >= 2) {
        const sc = 1 / (1 + 0.35 * Math.min(4, minUnm));
        s.sentenceP = (s.sentenceP ?? priors.own * fit ** 2) * sc;
        s.pq = s.sentenceP * q;
        s.order *= sc / (1 + 0.25 * Math.min(4, minUnm - 1));
      } else if (tUnm >= 1 && (subjects >= 3 || s.score >= 8 * subjects)) {
        s.order *= 0.88;
      }
      if (!p.phrases && e.variants.length && s.matched >= subjects) {
        const saidSp = ` ${p.all.join(" ")} `;
        if (e.variants.some((v) => {
          const vp = words(String(v).replace(/([a-z0-9])([A-Z])/g, "$1 $2"));
          return vp.length > 0 && !vp.every((w) => manner(w) || Object.hasOwn(COLOR_WORDS, w)) && saidSp.includes(` ${vp.join(" ")} `);
        })) s.order *= 1.2;
      }
    }
    if (p.modExtra?.length && s.matched >= subjects) {
      const extraIdxs = p.tokens.flatMap((t, idx) => t.queryRole === "extra" ? [idx] : []);
      if (extraIdxs.length) {
        let extraSum = 0;
        for (const idx of extraIdxs) {
          const v = hits[idx]?.get(s.ord) ?? 0;
          if (v >= 6) extraSum += 1;
          else if (v >= 4) extraSum += 0.85;
          else if (v > 0) extraSum += 0.6;
        }
        if (extraSum > 0) s.order *= 1 + 0.35 * (extraSum / extraIdxs.length);
      }
    }
    if (e.id !== p.phrase && forbiddenClash?.size) {
      const clash = effectStyleClash({ id: e.id, title: e.title }, void 0, "", forbiddenClash);
      if (clash > 0) {
        s.exact = false;
        s.sentenceP = (s.sentenceP ?? priors.own * fit ** 2) * 0.25;
        s.pq = s.sentenceP * q;
        s.order *= 0.25;
      }
    }
  });
}
const EVENT_WEIGHT = 6, EVENT_MATCH_WEIGHT = 8;
function answering(events, lookup, effects) {
  const out = /* @__PURE__ */ new Map(), scenery = /* @__PURE__ */ new Set();
  const ambient = lookup.get("ambient") ?? [];
  for (let i = 0; i + 1 < ambient.length; i += 2) if (Math.floor(ambient[i + 1] / PRIOR_SCALE) >= 10) scenery.add(ambient[i]);
  for (const name of events) {
    let both;
    for (const word of name.split(".")) {
      const list = lookup.get(stem(word)) ?? [], next = /* @__PURE__ */ new Map();
      for (let i = 0; i + 1 < list.length; i += 2) {
        const ord = list[i];
        if (ord < effects && Math.floor(list[i + 1] / PRIOR_SCALE) >= EVENT_WEIGHT && (!both || both.has(ord))) next.set(ord, list[i + 1]);
      }
      both = next;
    }
    for (const [ord, value] of both ?? []) if (!scenery.has(ord)) out.set(ord, value);
  }
  return out;
}
function scoring(p, lookup, effects, priors, kinds = [], themes = [], elements = [], calibration = FIND_CALIBRATION, capture, look) {
  if (p.events && effects < 50) {
    const { events: _named, ...wordsOnly } = p;
    const plain = scoring(wordsOnly, lookup, effects, priors, kinds, themes, elements, calibration, void 0, look);
    if (plain.top.some((s) => (s.ord < effects ? s.sentenceP ?? priors.own * ownFit(s.score, subjectCount(p)) ** 2 : s.pq) >= WEAK_P)) return plain;
  }
  const hasOccSplit = Boolean(p.roles?.hasVisibleAndOccasion);
  const corpusMode = effects >= 50 && !p.ns && !p.tokens.some((t) => HAS_CJK.test(t.token));
  let hasModSplit = Boolean(p.modMain?.length && p.modExtra?.length);
  if (hasModSplit && corpusMode) {
    for (const w of p.modExtra) {
      if (STOP_WORDS.has(w) || FUNCTION_WORDS.has(w) || MODIFIER_CONJ.has(w) || manner(w) || Object.hasOwn(COLOR_WORDS, w)) continue;
      let df = 0;
      const probeKeys = /* @__PURE__ */ new Set([stem(w), ...forms(w)]);
      for (const syn of own(SYNONYMS, w) ?? own(SYNONYMS, stem(w)) ?? []) {
        probeKeys.add(syn);
        probeKeys.add(stem(syn));
      }
      for (const k of probeKeys) {
        const list = lookup.get(k);
        if (!list) continue;
        let cnt = 0;
        for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects) cnt++;
        if (cnt > df) df = cnt;
      }
      if (df < 5) {
        hasModSplit = false;
        break;
      }
    }
  }
  const forbiddenClash = look ? forbiddenClashMarkers(look, p.phrase) : void 0;
  const hits = [], matched = /* @__PURE__ */ new Map(), total = /* @__PURE__ */ new Map(), prior = /* @__PURE__ */ new Map(), size = /* @__PURE__ */ new Map();
  const note = (ord, value) => {
    if (!prior.has(ord)) prior.set(ord, value % PRIOR_SCALE / (PRIOR_SCALE - 1));
    const raw = Math.floor(value / PRIOR_SCALE);
    if (ord < effects) return raw;
    size.set(ord, raw % 16);
    return Math.floor(raw / 16);
  };
  const subjects = hasModSplit ? subjectCount(p) : Math.max(1, p.tokens.filter((t) => !t.optional || t.queryRole === "extra").length);
  const context = subjects < p.tokens.length ? /* @__PURE__ */ new Map() : void 0;
  const excluded = /* @__PURE__ */ new Set();
  for (const word of p.excluded ?? []) {
    const list = lookup.get(stem(word)) ?? [];
    for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects && Math.floor(list[i + 1] / PRIOR_SCALE) === 10) excluded.add(list[i]);
  }
  const declared = p.events && answering(p.events.events, lookup, effects);
  const strong = /* @__PURE__ */ new Set(), paramHits = /* @__PURE__ */ new Map(), aboutHits = /* @__PURE__ */ new Map();
  const stage1 = /* @__PURE__ */ new Map(), stage1Occ = /* @__PURE__ */ new Map(), stage1Extra = /* @__PURE__ */ new Map(), effByStem = /* @__PURE__ */ new Map();
  const logN = Math.log(effects + 1);
  for (const { token, alts, optional: rawOptional, alternatives: altWords, queryRole: rawQueryRole } of p.tokens) {
    const queryRole = !hasModSplit && rawQueryRole === "extra" ? void 0 : rawQueryRole;
    const optional = !hasModSplit && rawQueryRole === "extra" ? false : rawOptional;
    const a = /* @__PURE__ */ new Map(), b = /* @__PURE__ */ new Map(), s = /* @__PURE__ */ new Map(), direct = /* @__PURE__ */ new Map();
    const effMap = corpusMode && !altWords ? /* @__PURE__ */ new Map() : void 0;
    const into = (m, ord, v) => {
      if (v > (m.get(ord) ?? 0)) m.set(ord, v);
    };
    const extraAlts = corpusMode ? forms(token).slice(1).map((key) => ({ key, factor: 0.94, group: "s" })) : [];
    const elAlias = corpusMode ? own(ELEMENT_ALIASES, token) ?? own(ELEMENT_ALIASES, stem(token)) : void 0;
    if (elAlias && stem(elAlias) !== stem(token)) extraAlts.push({ key: stem(elAlias), factor: 0.85, group: "s" });
    for (const alt of [...alts, ...extraAlts]) {
      const target = alt.group === "a" ? a : alt.group === "b" ? b : s;
      const isDirect = alt.group === "a" && !alt.prefix && alt.factor === 1 && alt.value === void 0;
      for (const key of alt.prefix ? [...lookup.prefixes?.(alt.key) ?? []].filter((k) => k !== alt.key) : [alt.key]) {
        const list = lookup.get(key);
        if (!list) continue;
        for (let i = 0; i + 1 < list.length; i += 2) {
          const ord = list[i], raw = note(ord, list[i + 1]), v = alt.value ?? raw * alt.factor;
          into(target, ord, v);
          if (ord < effects) {
            if (effMap) into(effMap, ord, v);
            if (isDirect) into(direct, ord, raw);
          }
        }
      }
    }
    for (const [ord, v] of b) if (!a.has(ord)) a.set(ord, v);
    for (const [ord, v] of s) into(a, ord, v);
    if (effMap) effByStem.set(stem(token), effMap);
    if (declared && p.events.said.includes(token)) for (const [ord, value] of declared) {
      note(ord, value);
      into(a, ord, EVENT_MATCH_WEIGHT);
    }
    hits.push(a);
    const isOccOrLook = queryRole === "occasion" || queryRole === "look" || queryRole === "extra";
    const optWeight = isOccOrLook ? 0 : optional ? 0.3 : 1;
    const idfBase = corpusMode ? 0.35 + 1.25 * Math.log((effects + 1) / ((effMap?.size ?? a.size) + 1)) / logN : 1;
    const idfW = idfBase * optWeight;
    for (const [ord, v] of a) {
      if (v <= 0) continue;
      if (corpusMode && ord < effects) {
        if (queryRole === "occasion") stage1Occ.set(ord, (stage1Occ.get(ord) ?? 0) + idfBase * 0.35 * Math.min(1, v / 10));
        else if (queryRole === "extra") stage1Extra.set(ord, (stage1Extra.get(ord) ?? 0) + idfBase * 0.6 * Math.min(1, v / 10));
        else if (idfW > 0) stage1.set(ord, (stage1.get(ord) ?? 0) + idfW * Math.min(1, v / 10));
      }
      if (optional && context) {
        if (v >= 8) context.set(ord, (context.get(ord) ?? 0) + 1);
        continue;
      }
      matched.set(ord, (matched.get(ord) ?? 0) + 1);
      total.set(ord, (total.get(ord) ?? 0) + v);
      if (ord < effects) {
        if (v >= 7) strong.add(ord);
        const raw = direct.get(ord);
        if (raw === 5 && v === 5) paramHits.set(ord, (paramHits.get(ord) ?? 0) + 1);
        else if (raw === 3 && v === 3) aboutHits.set(ord, (aboutHits.get(ord) ?? 0) + 1);
      }
    }
  }
  if (hasOccSplit && corpusMode) {
    for (const [ord, occBonus] of stage1Occ) {
      if ((stage1.get(ord) ?? 0) > 0) stage1.set(ord, stage1.get(ord) + occBonus);
    }
  }
  if (hasModSplit && corpusMode) {
    for (const [ord, extraBonus] of stage1Extra) {
      if ((stage1.get(ord) ?? 0) > 0) stage1.set(ord, stage1.get(ord) + extraBonus);
    }
  }
  const literal = lookup.get(exactKey(p)) ?? [], coreExact = p.core && !(p.ns && !p.gloss && literal.length) ? lookup.get(exactKey(p, p.core)) ?? [] : [];
  const singular = singularCore(p), singularExact = singular ? lookup.get(exactKey(p, singular)) ?? [] : [];
  const exact = [...literal, ...coreExact, ...singularExact], whole = /* @__PURE__ */ new Map();
  for (let i = 0; i + 1 < exact.length; i += 2) {
    const ord = exact[i], w = note(ord, exact[i + 1]);
    if (ord < effects && w === PRESET_ID && p.phrase.includes(".")) {
      const pq = priors.own * (prior.get(ord) ?? 1);
      return { hits, top: [{ ord, matched: p.tokens.length, score: w, pq, order: pq * specificity(w), share: 1, exact: true, preserved: true, mainCovered: true, outcome: "match" }] };
    }
    whole.set(ord, Math.max(w, whole.get(ord) ?? 0));
    matched.set(ord, p.tokens.length);
    total.set(ord, Math.max(total.get(ord) ?? 0, 10 * p.tokens.length) + w);
    if (corpusMode && ord < effects) stage1.set(ord, (stage1.get(ord) ?? 0) + 3);
  }
  if ((hasOccSplit || hasModSplit) && corpusMode && !p.ns) {
    const visProbes = new Set([
      ...hasOccSplit ? [p.roles.visibleQuery, p.visibleCore ?? ""] : [],
      ...hasModSplit ? [p.modMain.join(" "), p.mainCore ?? ""] : []
    ].filter(Boolean));
    for (const single of [p.visibleCore, p.mainCore]) {
      if (single && !single.includes(" ")) {
        const sv = stem(single);
        if (sv !== single) visProbes.add(sv);
      }
    }
    for (const vp of visProbes) {
      const list = lookup.get(exactKey(p, vp));
      if (!list) continue;
      for (let i = 0; i + 1 < list.length; i += 2) {
        const ord = list[i], raw = note(ord, list[i + 1]);
        if (ord < effects && raw >= 20 && raw <= 22) {
          stage1.set(ord, (stage1.get(ord) ?? 0) + 2.8);
          if (!matched.has(ord)) {
            matched.set(ord, 1);
            total.set(ord, raw);
          }
        }
      }
    }
  }
  const subEx = /* @__PURE__ */ new Map();
  if (corpusMode) {
    for (const pr of [...p.phrases ?? [], ...p.subPhrases ?? []]) {
      const list = lookup.get("=" + pr);
      if (!list) continue;
      const multi = pr.includes(" "), prW = multi ? pr.split(" ").length : 1;
      for (let i = 0; i + 1 < list.length; i += 2) {
        const ord = list[i], raw = note(ord, list[i + 1]);
        if (ord < effects && raw >= 20 && raw <= 22) {
          stage1.set(ord, (stage1.get(ord) ?? 0) + (multi ? 1.2 : 0.7));
          if (!matched.has(ord)) {
            matched.set(ord, 1);
            total.set(ord, raw);
          }
          if (multi && pr !== p.phrase && pr !== p.core && (!hasOccSplit || pr !== p.roles.visibleQuery && pr !== p.visibleCore)) {
            const v = (raw >= 22 ? 0.92 : raw === 21 ? 0.8 : 0.7) * (prW >= 3 ? 1.15 : 1);
            if (v > (subEx.get(ord) ?? 0)) subEx.set(ord, v);
          }
        }
      }
    }
    if (declared) for (const [ord, val] of declared) {
      note(ord, val);
      stage1.set(ord, (stage1.get(ord) ?? 0) + 0.7);
      if (!matched.has(ord)) {
        matched.set(ord, 1);
        total.set(ord, EVENT_MATCH_WEIGHT);
      }
    }
  }
  const out = [];
  for (const [ord, m] of matched) {
    if (excluded.has(ord) && !whole.has(ord)) continue;
    let sc = total.get(ord) ?? 0;
    const q = prior.get(ord) ?? 1;
    if (ord < effects && !whole.has(ord) && subjects >= 2 && strong.has(ord)) {
      const ph = paramHits.get(ord) ?? 0, ah = aboutHits.get(ord) ?? 0;
      if (ph > 0) sc += ph * 3;
      if (ah > 0) sc += ah * (ph > 0 ? 4 : 3);
    }
    const rawFit = ownFit(sc, subjects);
    const share = whole.has(ord) ? 1 : NEAR_LINK * Math.min(1, m / Math.max(1, size.get(ord) ?? 1)) * rawFit;
    const pq = ord < effects ? priors.own * rawFit ** 2 * q : q * share;
    out.push({ ord, matched: whole.has(ord) ? m : m + (context?.get(ord) ?? 0), score: sc, pq, order: pq * specificity(whole.get(ord) ?? 0), share, exact: whole.has(ord) });
  }
  if (p.ns || !out.length) return { hits, top: out.sort(byScore) };
  out.sort(byScore);
  if (corpusMode) {
    const shortlist2 = out.filter((s) => s.ord < effects).sort((a, b) => (stage1.get(b.ord) ?? 0) - (stage1.get(a.ord) ?? 0) || byScore(a, b)).slice(0, 80);
    const linksOnly = out.filter((s) => s.ord >= effects);
    const linkCandidates2 = [.../* @__PURE__ */ new Set([...linksOnly.filter((s) => s.exact), ...linksOnly.slice(0, 50)])].slice(0, 50);
    const analysisWords = hasModSplit ? p.modMain : hasOccSplit ? p.roles.visible : p.all;
    const analysis = assignWordRoles(analysisWords, lookup, effects, kinds, themes, elements);
    const { rawAll, tokens, declaredEvents, elemWordMap } = analysis, revSyn = revSynonyms(), said = /* @__PURE__ */ new Set(), qStems = new Set(tokens.map((t) => t.st));
    for (const w of rawAll) {
      said.add(w);
      for (const f of forms(w)) said.add(f);
      for (const s of own(SYNONYMS, w) ?? own(SYNONYMS, stem(w)) ?? []) {
        said.add(s);
        said.add(stem(s));
      }
      const el = elemWordMap.get(w) ?? elemWordMap.get(stem(w));
      if (el) {
        said.add(el);
        said.add(stem(el));
      }
    }
    const coveredStem = (st) => said.has(st) || forms(st).some((f) => said.has(f)) || Boolean(revSyn.get(st) && [...revSyn.get(st)].some((rs) => said.has(rs)));
    const occSaid = /* @__PURE__ */ new Set();
    const occMaps = [];
    const occEventOrdHits = /* @__PURE__ */ new Set();
    if (hasOccSplit) {
      for (const w of p.roles.occasion) {
        occSaid.add(w);
        for (const f of forms(w)) occSaid.add(f);
        for (const s of own(SYNONYMS, w) ?? own(SYNONYMS, stem(w)) ?? []) {
          occSaid.add(s);
          occSaid.add(stem(s));
        }
        const st = stem(w);
        const reused = effByStem.get(st);
        if (reused) {
          occMaps.push(reused);
          continue;
        }
        const m = /* @__PURE__ */ new Map();
        for (const f of /* @__PURE__ */ new Set([st, ...forms(w)])) {
          const list = lookup.get(f);
          if (list) {
            for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects) {
              const v = Math.floor(list[i + 1] / PRIOR_SCALE);
              if (v > (m.get(list[i]) ?? 0)) m.set(list[i], v);
            }
          }
        }
        if (m.size) occMaps.push(m);
      }
      for (const ev of p.occasionEvents?.events ?? []) {
        let both = null;
        for (const part of ev.split(".")) {
          const list = lookup.get(stem(part)) ?? [], next = /* @__PURE__ */ new Set();
          for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects && Math.floor(list[i + 1] / PRIOR_SCALE) >= EVENT_WEIGHT && (!both || both.has(list[i]))) next.add(list[i]);
          both = next;
        }
        for (const ord of both ?? []) occEventOrdHits.add(ord);
      }
    }
    const occCoveredStem = hasOccSplit ? (st) => occSaid.has(st) || forms(st).some((f) => occSaid.has(f)) : void 0;
    const extraSaid = /* @__PURE__ */ new Set();
    const extraMaps = [];
    const extraWords = [];
    if (hasModSplit) {
      const seenExtra = /* @__PURE__ */ new Set();
      for (const w of p.modExtra) {
        if (STOP_WORDS.has(w) || FUNCTION_WORDS.has(w) || MODIFIER_CONJ.has(w) || manner(w) || Object.hasOwn(COLOR_WORDS, w)) continue;
        extraSaid.add(w);
        for (const f of forms(w)) extraSaid.add(f);
        for (const s of own(SYNONYMS, w) ?? own(SYNONYMS, stem(w)) ?? []) {
          extraSaid.add(s);
          extraSaid.add(stem(s));
        }
        const st = stem(w);
        if (seenExtra.has(st)) continue;
        seenExtra.add(st);
        const elId = elemWordMap.get(w) ?? elemWordMap.get(st) ?? (elements.includes(w) ? w : elements.includes(st) ? st : own(ELEMENT_ALIASES, w) ?? own(ELEMENT_ALIASES, st));
        extraWords.push({ w, ...elId ? { elId } : {} });
        const reused = effByStem.get(st);
        if (reused) {
          extraMaps.push(reused);
          continue;
        }
        const m = /* @__PURE__ */ new Map();
        for (const f of /* @__PURE__ */ new Set([st, ...forms(w)])) {
          const list = lookup.get(f);
          if (list) {
            for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects) {
              const v = Math.floor(list[i + 1] / PRIOR_SCALE);
              if (v > (m.get(list[i]) ?? 0)) m.set(list[i], v);
            }
          }
        }
        extraMaps.push(m);
      }
    }
    const extraCoveredStem = hasModSplit ? (st) => extraSaid.has(st) || forms(st).some((f) => extraSaid.has(f)) : void 0;
    const tokMaps = tokens.map((t) => {
      if (t.isManner || t.colTheme || t.role === "scene") return /* @__PURE__ */ new Map();
      const reused = effByStem.get(t.st);
      if (reused) return reused;
      const m = /* @__PURE__ */ new Map(), seen = /* @__PURE__ */ new Set();
      const ks = [[t.st, 1], ...t.fs.slice(1).map((f) => [f, 0.94])];
      for (const s of own(SYNONYMS, t.w) ?? own(SYNONYMS, t.st) ?? []) {
        const ss = stem(s);
        if (ss === t.st || !qStems.has(ss)) ks.push([ss, 0.7]);
      }
      if (t.elId && stem(t.elId) !== t.st && !qStems.has(stem(t.elId))) ks.push([stem(t.elId), 0.85]);
      for (const [k, fac] of ks) if (!seen.has(k)) {
        seen.add(k);
        const list = lookup.get(k);
        if (list) {
          for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects) {
            const v = Math.floor(list[i + 1] / PRIOR_SCALE) * fac;
            if (v > (m.get(list[i]) ?? 0)) m.set(list[i], v);
          }
        }
      }
      return m;
    });
    const fullEx = /* @__PURE__ */ new Map(), singleEx = /* @__PURE__ */ new Map(), eventOrdHits = /* @__PURE__ */ new Set();
    for (const [ord, raw] of whole) if (ord < effects && raw >= 20) fullEx.set(ord, raw);
    const nonStyle = tokens.filter((t) => !t.isManner && !t.colTheme), coreStr = nonStyle.map((t) => t.w).join(" ");
    for (const pr of new Set([rawAll.join(" "), coreStr, nonStyle.length === 1 ? stem(coreStr) : ""].filter((x) => x && x !== p.phrase && x !== p.core))) {
      const list = lookup.get("=" + pr);
      if (list) {
        for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects) {
          const raw = Math.floor(list[i + 1] / PRIOR_SCALE);
          if (raw >= 20 && raw > (fullEx.get(list[i]) ?? 0)) fullEx.set(list[i], raw);
        }
      }
    }
    for (const t of nonStyle) if (t.role !== "scene") {
      const mul = (t.role === "main" ? 1 : t.role === "action" ? 0.72 : 0.65) * (1 / (1 + t.df.all / 450)) * (0.4 + 0.6 * t.df.idfAll);
      for (const f of /* @__PURE__ */ new Set([t.w, t.st, ...t.fs])) {
        const list = lookup.get("=" + f);
        if (list) {
          for (let k = 0; k + 1 < list.length; k += 2) if (list[k] < effects) {
            const raw = Math.floor(list[k + 1] / PRIOR_SCALE);
            if (raw >= 20 && raw <= 22) {
              const v = (raw >= 22 ? 1 : raw === 21 ? 0.85 : 0.68) * mul;
              if (v > (singleEx.get(list[k]) ?? 0)) singleEx.set(list[k], v);
            }
          }
        }
      }
    }
    for (const ev of declaredEvents) {
      let both = null;
      for (const part of ev.split(".")) {
        const list = lookup.get(stem(part)) ?? [], next = /* @__PURE__ */ new Set();
        for (let i = 0; i + 1 < list.length; i += 2) if (list[i] < effects && Math.floor(list[i + 1] / PRIOR_SCALE) >= EVENT_WEIGHT && (!both || both.has(list[i]))) next.add(list[i]);
        both = next;
      }
      for (const ord of both ?? []) eventOrdHits.add(ord);
    }
    const scan = { analysis, tokMaps, fullEx, subEx, singleEx, eventOrdHits, coveredStem, hasOccSplit, occMaps, occEventOrdHits, occCoveredStem, hasModSplit, extraMaps, extraWords, extraCoveredStem, forbiddenClash };
    const keysFor = (rows, lts) => {
      const keys = /* @__PURE__ */ new Set();
      for (const e of [...rows, ...lts.map((x) => x.target).filter(Boolean)]) {
        for (const w of [...words(e.title), ...words(e.id.slice(e.id.indexOf(".") + 1).replace(/-/g, " "))]) {
          if (isContent(w)) {
            const st = stem(w);
            if (!coveredStem(st)) keys.add(st);
          }
        }
      }
      return [...keys];
    };
    return {
      hits,
      top: out,
      titles: { candidates: shortlist2, linkCandidates: linkCandidates2, keysFor, apply(rows, _els, lts = []) {
        corpusRankAndCalibrate(scan, shortlist2, rows, out, effects, lts, calibration, capture);
        out.sort(byScore);
      } }
    };
  }
  const shortlist = out.filter((s) => s.ord < effects).slice(0, 24);
  const linkCandidates = [.../* @__PURE__ */ new Set([...out.filter((s) => s.ord >= effects && s.exact), ...out.slice(0, 12).filter((s) => s.ord >= effects)])].slice(0, 16);
  return {
    hits,
    top: out,
    titles: {
      candidates: shortlist,
      linkCandidates,
      keysFor: () => [],
      apply(rows, els = elements, linkTargets = []) {
        smallFixtureRefine(p, hits, subjects, shortlist, rows, prior, priors, lookup, effects, els, linkTargets, forbiddenClash);
        out.sort(byScore);
      }
    }
  };
}
const byScore = (x, y) => y.order - x.order || y.matched - x.matched || Number(y.exact) - Number(x.exact) || y.score - x.score || x.ord - y.ord;
const KIND_WORDS = {
  tornado: "vortex",
  twister: "vortex",
  whirlpool: "vortex",
  whirlwind: "vortex",
  cyclone: "vortex",
  spark: "spray",
  burst: "spray",
  halo: "glow",
  ribbon: "trail",
  ember: "motes"
};
const shapeWords = (p) => p.tokens.map((t) => t.token).filter((w) => !materialId(w) || w === "sparks");
const namesKind = (w, kind) => w === stem(kind.id) || own(KIND_WORDS, w) === kind.id;
function nearestKind(p, kinds) {
  const said = ` ${p.all.map(stem).join(" ")} `;
  const subject = shapeWords(p);
  const stems = (subject.length ? subject : p.tokens.map((t) => t.token)).map(stem);
  let best = null;
  let high = -1;
  for (const kind of kinds) {
    const mode = kind.modes?.find((m) => said.includes(` ${m} `));
    const named = stems.some((w) => namesKind(w, kind));
    const hits = stems.filter((w) => kind.words.includes(w) || namesKind(w, kind)).length;
    const overlap = Math.max(hits, mode ? mode.split(" ").length : 0);
    const value = overlap + (named ? 2 : 0) + (mode ? 2 : 0);
    if (value > high) {
      best = { kind, overlap, ...mode ? { mode } : {} };
      high = value;
    }
  }
  return best;
}
const GUNFIRE_BEFORE = new Set("rapid gun friendly muzzle rifle turret shotgun burst auto suppressing open return cross cease pistol".split(" "));
function styleFromWords(all, effect, themes = [], elements = []) {
  const style = {};
  for (const w of all) if (manner(w)) Object.assign(style, MANNER[w]);
  if (Array.isArray(style.stretch)) style.stretch = [...style.stretch];
  const palette = [...new Set(all.map((w) => own(COLOR_WORDS, w)).filter((c) => typeof c === "string"))].slice(0, 4);
  if (palette.length > 0) style.colors = palette;
  const theme = all.map((w) => own(THEME_ALIASES, w) ?? w).find((w) => themes.includes(w));
  if (theme) style.theme = theme;
  const element = all.filter((w, i) => !(w === "fire" && (GUNFIRE_BEFORE.has(all[i - 1] ?? "") || all[i + 1] === "rate"))).map((w) => own(ELEMENT_ALIASES, w) ?? w).find((w) => elements.includes(w));
  if (effect.elemental && element) style.element = element;
  const said = ` ${all.join(" ")} `;
  let bestVariant;
  let bestRank = -1;
  for (const name of effect.variants) {
    const parts = words(String(name).replace(/([a-z0-9])([A-Z])/g, "$1 $2"));
    if (!parts.length || !said.includes(` ${parts.join(" ")} `)) continue;
    const isManner = parts.length === 1 && manner(parts[0]);
    const rank2 = (isManner ? 0 : 1e3) + parts.length * 100 + name.length;
    if (rank2 > bestRank) {
      bestVariant = name;
      bestRank = rank2;
    }
  }
  if (bestVariant) style.variant = bestVariant;
  return style;
}
function missing(p, themes, elements, covered) {
  const missed = /* @__PURE__ */ new Set();
  const check = (word, i) => {
    const term = p.tokens[i];
    const token = term?.token;
    if (term?.optional && term.queryRole !== "extra" || term && (term.alternatives ?? [term.token]).some((w) => covered(i, w))) return;
    if (token && (!p.ns || p.translated)) {
      if (STOP_WORDS.has(token) || manner(token) || Object.hasOwn(COLOR_WORDS, token)) return;
      if (themes.includes(own(THEME_ALIASES, token) ?? token) || elements.includes(own(ELEMENT_ALIASES, token) ?? token)) return;
    }
    for (const part of word.split(" ")) missed.add(part);
  };
  if (p.sources) for (const { word, index } of p.sources) check(word, index);
  else p.tokens.forEach(({ token }, i) => check(token, i));
  return missed.size ? { missed: [...missed] } : {};
}
const REPLAY = /* @__PURE__ */ new Map([
  ["reverse", "reverse"],
  ["reversed", "reverse"],
  ["reversing", "reverse"],
  ["backward", "reverse"],
  ["backwards", "reverse"],
  ["rewind", "reverse"],
  ["rewinding", "reverse"],
  ["rewound", "reverse"],
  ["twice", 2],
  ["thrice", 3],
  ["x2", 2],
  ["x3", 3],
  ["x4", 4],
  ["x5", 5],
  ["2x", 2],
  ["3x", 3],
  ["4x", 4],
  ["5x", 5]
]);
function applyReplay(m, effects, all) {
  if (!m.missed?.some((word) => REPLAY.has(word))) return;
  m.missed = m.missed.filter((word) => {
    const replay = REPLAY.get(word);
    if (replay === void 0 || !all.includes(word)) return true;
    let applied = false;
    for (const [i, { timing, duration }] of effects.entries()) {
      const { options } = m.steps[i];
      if (replay === "reverse") {
        if (timing !== "once" && timing !== "transition" && timing !== "loop") continue;
        options.reverse ??= true;
      } else {
        if (timing !== "once") continue;
        options.repeat ??= { count: replay, delay: Math.round(Math.min(0.4, duration * 0.4) * 100) / 100 };
      }
      applied = true;
    }
    return !applied;
  });
  if (!m.missed.length) delete m.missed;
}
function replayPlans(p, ranking, standard, themes, elements) {
  const replay = standard.all.filter((w) => REPLAY.has(w));
  if (!replay.length || ranking.top[0]?.preserved) return;
  const original = { plan: p, drop: [] };
  const plans = /* @__PURE__ */ new Map();
  const readingFor = (s) => {
    if (s?.exact) return original;
    const drop = missing(p, themes, elements, (i) => !!s && !!ranking.hits[i]?.has(s.ord)).missed?.filter((w) => replay.includes(w));
    if (!drop?.length) return original;
    const key = drop.join(" ");
    if (!plans.has(key)) {
      const phrase = phraseOf(standard.phrase.replace(/[\p{Script=Latin}\p{M}0-9]+/gu, (w) => drop.includes(words(w)[0] ?? "") ? "" : w));
      const shorter = p.ns ? localPlan(phrase, p.ns.slice(0, -1)) : queryPlan(phrase, themes, standard.phrases !== void 0);
      if (!shorter?.tokens.length) return original;
      plans.set(key, { plan: shorter, drop });
    }
    return plans.get(key);
  };
  const unmatched = readingFor();
  const byOrd = new Map(ranking.top.map((s) => [s.ord, readingFor(s)]));
  if (!plans.size) return;
  const score2 = (lookup, n, priors, kinds = [], cal = FIND_CALIBRATION) => {
    const scored = [original, ...plans.values()].map((row) => ({
      row,
      ranking: row === original ? ranking : scoring(row.plan, row.lookup ?? lookup, n, priors, kinds, themes, elements, cal)
    }));
    const titles = scored.flatMap(({ row, ranking: r }) => row !== original && r.titles ? [r.titles] : []);
    const groups = () => scored.map(({ row, ranking: r }) => {
      const reading = { ...row, hits: r.hits };
      return r.top.filter((s) => (byOrd.get(s.ord) ?? unmatched) === row).map((s) => ({ ...s, reading }));
    }).filter((group) => group.length);
    return { titles, groups };
  };
  return { plans: [...plans.values()], score: score2 };
}
const categoryElement = /* @__PURE__ */ new WeakMap();
function withFirstElement(matches) {
  const first = matches[0];
  if (first) {
    const element = categoryElement.get(first);
    if (element && !first.options.theme && !first.options.colors && !first.options.element) first.options.element = element;
  }
  return matches;
}
function matchOf(s, p, priors, effects, link, themes, elements, hits) {
  const request = p;
  if (s.reading) ({ plan: p, hits } = s.reading);
  const steps = effects.map((e, i) => {
    const variant = !link && e.aliasVariants && Object.hasOwn(e.aliasVariants, p.phrase) ? e.aliasVariants[p.phrase] : void 0;
    return { effect: e.id, options: variant ? { variant } : { ...link?.o[i] ?? {}, ...styleFromWords(p.all, e, themes, elements) } };
  });
  const first = effects[0];
  const q = effects.reduce((x, e) => x * e.q, 1);
  const pVal = link ? s.sentenceP ?? link.p * s.share : s.sentenceP ?? priors.own * ownFit(s.score, subjectCount(p)) ** 2;
  const mainCovered = s.mainCovered ?? (s.matched > 0 && (pVal >= MIN_NEAR_P || p.all.length >= 3 && p.all.includes(first.id.split(".", 1)[0])));
  const outcome = s.outcome ?? (mainCovered && pVal >= WEAK_P ? "match" : mainCovered ? "closest" : "nothing_fits");
  const missedObj = s.corpusMissed !== void 0 ? s.corpusMissed.length ? { missed: s.corpusMissed } : {} : missing(p, themes, elements, (i) => s.exact || !!hits[i]?.has(s.ord));
  const match = {
    ...p.ns ? { lang: p.ns.slice(0, -1) } : {},
    kind: link ? "link" : "effect",
    id: link ? link.id : first.id,
    effect: first.id,
    title: link ? link.title : first.title,
    ...link ? { effectTitle: first.title } : {},
    scope: first.scope ?? fallbackScope(first),
    matched: s.matched,
    score: s.score,
    p: pVal,
    mainCovered,
    outcome,
    q,
    level: link ? link.level : "own",
    why: link ? `${link.level === "judged" ? "judged link" : "compiled"} ${link.id}` : "own keyword",
    options: steps[0].options,
    steps,
    ...missedObj,
    timing: first.timing,
    duration: Math.max(...effects.map((e) => e.duration)),
    needs: [...new Set(effects.flatMap((e) => e.needs))],
    target: effects.some((e) => e.target)
  };
  if (!link && first.elemental && !s.preserved && !match.options.colors && !match.options.theme && !match.options.element) {
    const category = first.id.split(".", 1)[0];
    if (elements.includes(category) && !p.excluded?.includes(category)) categoryElement.set(match, category);
  }
  if (s.reading?.drop.length) {
    const original = request.sources?.flatMap(({ word }) => word.split(" ")) ?? request.tokens.map(({ token }) => token);
    const missed = /* @__PURE__ */ new Set([...match.missed ?? [], ...s.reading.drop]);
    match.missed = [...missed].sort((a, b) => original.indexOf(a) - original.indexOf(b));
  }
  return { match, effects };
}
function replayMatches(groups) {
  const queues = groups.map((group) => group.reverse());
  const heads = /* @__PURE__ */ new Map();
  const needed = () => queues.map((q) => q.at(-1)).filter((s) => !heads.has(s));
  const take = () => {
    const compare = (a, b) => heads.get(b).match.p - heads.get(a).match.p || byScore(a, b);
    queues.sort((a, b) => compare(a.at(-1), b.at(-1)));
    const score2 = queues[0].pop();
    if (!queues[0].length) queues.shift();
    const built2 = heads.get(score2);
    heads.delete(score2);
    return { built: built2, score: score2 };
  };
  const done = (full) => queues.every((q) => full(q.at(-1)));
  return { heads, needed, take, done };
}
function fallback(p, kinds, best) {
  if (p.ns && !p.translated || best && (best.p >= 0.7 || best.p >= WEAK_P && !best.missed?.length)) return null;
  const near = nearestKind(p, kinds);
  if (!best) return near;
  if (!near?.overlap) return null;
  const subject = shapeWords(p).map(stem);
  if (!subject.length) return null;
  if (best.p < 0.2 && near.overlap * 2 >= subject.length) return near;
  const mode = near.mode?.split(" ").filter((w) => !materialId(w) && !STOP_WORDS.has(w)).join(" ");
  const named = subject.length === 1 && namesKind(subject[0], near.kind);
  return materialOf(p.all) && (named || mode === subject.join(" ")) ? near : null;
}
function kindMatch(p, near, lead, priors, themes, elements) {
  const options = styleFromWords(p.all, lead, themes, elements);
  const material = materialOf(p.all);
  if (near.overlap && material) {
    const hint = MATERIALS[material];
    if (!options.element && lead.elemental && elements.includes(hint.element)) options.element = hint.element;
    if (!options.colors && (!options.element || ["smoke", "steam", "dust", "sparks"].includes(material))) options.colors = [hint.tint];
  }
  const pk = near.overlap > 0 ? priors.kind : priors.none;
  const why = near.overlap ? [
    `composed kind ${near.kind.id}`,
    near.mode && `mode ${near.mode}`,
    material && `material ${material}`
  ].filter(Boolean).join(" ") : `nearest kind ${near.kind.id} (no word matched)`;
  const match = {
    ...p.ns ? { lang: p.ns.slice(0, -1) } : {},
    kind: "kind",
    id: near.kind.id,
    effect: lead.id,
    title: lead.title,
    scope: lead.scope ?? fallbackScope(lead),
    matched: near.overlap,
    score: 0,
    p: pk,
    mainCovered: false,
    outcome: "nothing_fits",
    q: lead.q,
    level: "kind",
    why,
    options,
    steps: [{ effect: lead.id, options }],
    ...missing(p, themes, elements, (_, word) => {
      const w = stem(word);
      return near.kind.words.includes(w) || namesKind(w, near.kind) || !!near.mode?.split(" ").includes(w) || !!near.overlap && !!material && materialId(word) === material;
    }),
    timing: lead.timing,
    duration: lead.duration,
    needs: lead.needs,
    target: lead.target
  };
  return { match, effects: [lead] };
}
const built = /* @__PURE__ */ new WeakMap();
const NO_INPUT = {};
function memoryIndex(rows, input = NO_INPUT) {
  let byInput = built.get(rows);
  if (!byInput) built.set(rows, byInput = /* @__PURE__ */ new WeakMap());
  let made = byInput.get(input);
  if (!made) {
    const sorted = rows.filter((r) => r.quality !== 0).sort(effectOrder), index = buildParts(sorted, input, false);
    const { load } = pending.get(index), clues = /* @__PURE__ */ new Map(), source = input.phrases;
    let styles;
    const hints = /* @__PURE__ */ new Map(), languages = (han) => han ? ["ja"] : LATIN_LANGS;
    const get = (key) => {
      if (key[2] === ":" && Object.hasOwn(LOCAL_STOP, key.slice(0, 2))) load(key.slice(0, 2));
      return index.postings.get(key);
    };
    const cluesFor = (key) => {
      if (!key.startsWith("=")) {
        if (!input.dictionaries || !rareStem(index.postings.get(key), index.effects.length)) return;
        return (styles ??= tieClues(sorted, input, index.postings, index.effects.length, LATIN_LANGS, "style")).get(key);
      }
      const han = /^=[\p{Script=Han}\s]+$/u.test(key);
      if (source) return languages(han).filter((code) => {
        const bits = source.routes.literals[code];
        if (!bits || !literalProbes(key).every((probe) => containsWord(bits, probe))) return false;
        source.require(code);
        if (!clues.has(code)) clues.set(code, tieClues(sorted, input, index.postings, index.effects.length, [code], "phrase"));
        return clues.get(code).has(key);
      });
      if (!clues.has(han)) clues.set(han, tieClues(sorted, input, index.postings, index.effects.length, languages(han), "phrase"));
      return clues.get(han).get(key);
    };
    const hintsFor = (han) => source ? source.routes.words : hints.get(han) ?? hints.set(han, languageHints(sorted, input.dictionaries, languages(han))).get(han);
    const latin = [...index.postings.keys()].filter((k) => /^[a-z0-9]+$/.test(k)).sort();
    const prefixes = (s) => {
      let lo = 0, hi = latin.length;
      while (lo < hi) {
        const mid = lo + hi >> 1;
        if (latin[mid] < s) lo = mid + 1;
        else hi = mid;
      }
      const out = [];
      for (let i = lo; i < latin.length && latin[i].startsWith(s); i += 1) out.push(latin[i]);
      return out;
    };
    byInput.set(input, made = { index, lookup: { get, clues: cluesFor, prefixes }, hintsFor });
  }
  return made;
}
function standardReading(standard, hits, o) {
  if (!hits[0]?.lang || !standard.tokens.length || (o.limit ?? 10) <= 1) return;
  const name = /^[a-z][a-z0-9_-]*$/i.test(standard.phrase);
  if (!name && (o.lang !== void 0 || hits.length >= (o.limit ?? 10))) return;
  return { ...standard, tokens: standard.tokens.map(({ token, alts }) => ({
    token,
    alts: alts.filter((a) => !a.prefix && a.group === "a" && a.value === void 0)
  })) };
}
function includeStandard(hits, other, p, o) {
  const seen = new Set(hits.map(answerOf));
  const effects = new Set(hits.filter((m) => m.kind === "effect").map((m) => m.id));
  const extra = other.filter((m) => m.kind === "effect" && !effects.has(m.id) && !seen.has(answerOf(m)));
  if (!extra.length) return hits;
  if (/^[a-z][a-z0-9_-]*$/i.test(p.phrase) && extra[0].score >= 4) hits.splice(1, 0, extra.shift());
  return hits.concat(extra).slice(0, Math.ceil(o.limit ?? 10));
}
const canonical = (v) => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
};
const answerOf = (m) => canonical(m.steps.map((s) => m.chain ? [s.effect, s.options, s.after ?? "end"] : [s.effect, s.options]));
function withProfile(m, o) {
  if (!o.profile) return m;
  m.profile = o.profile;
  const theme = (typeof o.theme === "string" ? o.theme : o.theme?.id) ?? o.profile.theme;
  if (theme) for (const step of m.steps) step.options.theme = theme;
  return m;
}
function fitFactor(m, fit, profile) {
  const { view, look, backdrop } = profile;
  const px = profile.size;
  const size = typeof px !== "number" ? px : !Number.isFinite(px) || px < 0 ? void 0 : px < 12 ? "tiny" : px >= 160 ? "huge" : void 0;
  let factor = 1;
  for (const { effect, options } of m.steps) {
    const f = fit[effect];
    if (!f) continue;
    const grades = [
      view && f.view?.[view],
      look && f.look?.[look],
      (backdrop === "dark" || backdrop === "light") && f.backdrop?.[backdrop],
      (size === "tiny" || size === "huge") && f.size?.[size],
      typeof options.theme === "string" && f.themes?.[options.theme]
    ];
    if (grades.includes("n")) return 0.1;
    if (grades.includes("c")) factor = 0.9;
  }
  return factor;
}
function answers(all, o, fit, orders, maxCollect) {
  const limit = maxCollect ?? Math.ceil(o.limit ?? 10), out = [], seen = /* @__PURE__ */ new Set(), values = [];
  const add = ({ match, effects }, scored) => {
    const order = scored?.order ?? 0, m = withProfile(match, o);
    if (m.kind === "kind" && m.matched) m.why += ` ${JSON.stringify(m.options)}`;
    const key = answerOf(m);
    if (seen.has(key)) return;
    seen.add(key);
    const value = o.profile && fit ? order * fitFactor(m, fit, o.profile) : order;
    applyReplay(m, effects, all);
    orders?.set(m, { order: value, matched: m.matched, score: m.score, exact: scored?.exact ?? false, ord: scored?.ord ?? -1 });
    if (!o.profile || !fit) {
      if (out.length < limit) out.push(m);
      return;
    }
    let i = out.length;
    while (i > 0 && value > values[i - 1]) i--;
    if (i >= limit) return;
    out.splice(i, 0, m);
    values.splice(i, 0, value);
    if (out.length > limit) {
      out.pop();
      values.pop();
    }
  };
  return { out, add, full: (next) => !(out.length < limit) && next.order <= (values.at(-1) ?? Infinity) };
}
const partSubjects = (p) => p.tokens.filter((t) => (!t.optional || t.queryRole === "extra") && !framing(t.token) && !stageModifier(t.token) && !STOP_WORDS.has(t.token));
function simultaneous(query, p) {
  if (!p.phrases || /[^\x00-\x7f\s’“”–—]/u.test(query)) return;
  const subjects = new Set(partSubjects(p).flatMap((t) => t.alternatives ?? [t.token]));
  const hasSubject = (s) => words(s).some((w) => subjects.has(w));
  const masked = query.replace(alternatives, (list) => list.replaceAll(",", " ")), starts = [0], pieces = [];
  for (const join of masked.matchAll(/(?:[,:]\s*)?\b(?:and|with|while|as|plus)\b|[,:]/gi)) {
    const end = join.index + join[0].length, left = query.slice(starts.at(-1), join.index).trim();
    if (!hasSubject(left)) continue;
    if (/^with$/i.test(join[0])) {
      const rest = query.slice(end);
      if (/^\s+(?:a\s+)?trail\s+\w+ing\b/i.test(rest) || !/[,:]|\band\b|\b(?:around|above|over|under|across|behind)\b/i.test(rest)) continue;
    }
    if (/^and$/i.test(join[0]) && !/[,:]/.test(masked) && !/^\s+(?:an?|the)\b/i.test(query.slice(end))) continue;
    pieces.push(left);
    starts.push(end);
    if (pieces.length >= 8) return;
  }
  if (!hasSubject(query.slice(starts.at(-1)))) {
    pieces.pop();
    starts.pop();
  }
  pieces.push(query.slice(starts.at(-1)).trim());
  const colon = query.indexOf(":");
  return { clauses: pieces, context: starts.filter((start) => start <= colon).length };
}
function stages(query, o, standard, themes = []) {
  if (o.lang && !/^en(?:-|$)/i.test(o.lang)) return;
  const ordered = splitQuery(query), chain = ordered.length > 1;
  const split = chain ? { clauses: ordered, context: 0 } : simultaneous(query, standard);
  if (!split || split.clauses.length < 2) return;
  return { chain, ...split, plans: split.clauses.map((q) => partPlan(q, chain, themes, standard.all)), orders: /* @__PURE__ */ new Map() };
}
function read(query, o, themes = []) {
  const clause = o.lang && !/^en(?:-|$)/i.test(o.lang) ? void 0 : eventClause(query, themes);
  const standard = plan(clause ?? query, themes);
  if (clause !== void 0) standard.all = words(phraseOf(query));
  return [clause ?? query, standard];
}
function partPlan(q, chain, themes = [], context) {
  const p = clausePlan(chain ? q : q.replace(/\b(?:a few|several|\d+)\s+(?:steps|feet|metres|meters)\s+away\b/gi, "").trim(), themes);
  if (context) p.context = context;
  return p;
}
function compoundAnswer(request, whole, parts, themes, o, fit) {
  const { clauses, orders, chain, plans, context } = request;
  let candidates = parts.map((ms, i) => ({ label: clauses[i], one: ms.find((m) => m.steps.length === 1), subjects: partSubjects(plans[i]) }));
  if (context && candidates.slice(context).filter(({ one }) => one && one.p >= 0.3).length >= 2) candidates = candidates.slice(context);
  const subjects = new Set(candidates.flatMap(({ label }) => words(label)));
  for (const m of whole) if (m.missed) {
    m.missed = m.missed.filter((word) => subjects.has(word));
    if (!m.missed.length) delete m.missed;
  }
  const single = !chain && whole.find((m) => m.steps.length === 1);
  if (single) {
    const covered = candidates.filter(({ subjects: subjects2, one }) => subjects2.length && subjects2.every((t) => !single.missed?.includes(t.token) && (!t.alternatives || one?.effect === single.effect || orders.get(single)?.exact)));
    if (covered.length >= 2) {
      if (covered.length === candidates.length) return whole;
      const first2 = covered[0];
      first2.one = single;
      first2.label = covered.map((c) => c.label).join(" and ");
      first2.subjects = covered.flatMap((c) => c.subjects);
      candidates = candidates.filter((c) => c === first2 || !covered.includes(c));
    }
  }
  const strong = !chain && candidates.filter(({ one }) => one && one.p >= WEAK_P).length >= 2;
  const selected = [], labels = [], gaps = /* @__PURE__ */ new Set();
  for (const { label, one, subjects: subjects2 } of candidates) {
    if (!one || !chain && one.p < (strong ? WEAK_P : 0.3)) {
      if (chain) return whole;
      for (const t of subjects2) gaps.add(t.token);
      continue;
    }
    if (one !== single) for (const word of one.missed ?? []) gaps.add(word);
    if (!chain && selected.some((m) => m.effect === one.effect)) continue;
    selected.push(one);
    labels.push(label);
  }
  if (!chain) {
    const isLasting = (m) => m.timing !== "once" || /^(?:debuff|status|aura|ambient|weather)\./.test(m.effect);
    if (selected.some((m) => m.timing === "once") && selected.some(isLasting) && selected.filter((m) => !isLasting(m)).length < 2) return whole;
  }
  if (selected.length < 2) return whole;
  const first = selected[0];
  const theme = (o.profile && ((typeof o.theme === "string" ? o.theme : o.theme?.id) ?? o.profile.theme)) ?? words(clauses.join(" ")).map((w) => own(THEME_ALIASES, w) ?? w).find((w) => themes.includes(w));
  const steps = selected.map((m, i) => {
    const prev = selected[i - 1], loop = prev && ["loop", "sustained", "reactive"].includes(prev.timing) && prev.options.hold === void 0;
    const dest = !chain && i > 0 && !m.target && /\b(?:enemy|opponent|target|away|destination)\b/i.test(labels[i]);
    return { q: labels[i], effect: m.effect, options: theme ? { ...m.options, theme } : m.options, p: m.p, ...chain ? { after: loop ? prev.duration : "end" } : {}, ...dest ? { at: "target" } : {} };
  });
  const missed = [...gaps], compP = Math.min(...selected.map((m) => m.p)), compMain = selected.every((m) => m.mainCovered);
  const compOutcome = compMain && selected.every((m) => m.outcome === "match") ? "match" : compMain && compP >= MIN_NEAR_P ? "closest" : "nothing_fits";
  const answer = {
    kind: first.kind,
    id: first.id,
    effect: first.effect,
    options: steps[0].options,
    steps,
    ...chain ? { chain: true } : {},
    title: selected.map((m) => m.title).join(chain ? " → " : " + "),
    level: first.level,
    why: `${chain ? "sequence" : "compose"} of ${steps.length} effects`,
    matched: selected.reduce((n, m) => n + m.matched, 0),
    score: selected.reduce((n, m) => n + m.score, 0),
    p: compP,
    mainCovered: compMain,
    outcome: compOutcome,
    q: selected.reduce((q, m) => q * m.q, 1),
    timing: chain ? selected.at(-1).timing : first.timing,
    duration: chain ? selected.reduce((n, m) => n + m.duration, 0) : Math.max(...selected.map((m) => m.duration)),
    needs: [...new Set(selected.flatMap((m) => m.needs))],
    target: selected.some((m) => m.target),
    ...missed.length ? { missed } : {},
    ...o.profile ? { profile: o.profile } : {}
  };
  const order = Math.min(...selected.map((m) => m.p * (0.75 + 0.25 * m.q))) * (o.profile && fit ? fitFactor(answer, fit, o.profile) : 1);
  const key = { order, matched: answer.matched, exact: false, score: answer.score, ord: Infinity };
  const redundant = single && selected.includes(single) && single.missed?.every((word) => gaps.has(word));
  const at = whole.findIndex((m) => {
    if (redundant && m === single) return false;
    if (!chain && !m.missed?.length && (m.steps.length > 1 && m.level === "judged" || m.steps.length === 1 && m.p >= answer.p && m.q >= answer.q)) return false;
    return m.steps.length === 1 && m.missed?.some((w) => !missed.includes(w)) || byScore(key, orders.get(m)) < 0;
  });
  whole.splice(at < 0 ? whole.length : at, 0, answer);
  return whole.slice(0, Math.ceil(o.limit ?? 10));
}
function filterNear(matches, minP = MIN_NEAR_P) {
  return matches.filter((m) => m.p >= minP && !(m.level === "kind" && m.matched === 0));
}
function applyMinP(matches, minP) {
  return minP === void 0 ? matches : filterNear(matches, minP);
}
function rank(rows, query, o = {}) {
  const [subject, standard] = read(query, o, o.themes);
  query = subject;
  const request = stages(query, o, standard, o.themes);
  const inner = o.minP === void 0 ? o : { ...o, minP: void 0 };
  const whole = rankSingle(rows, query, inner, standard, request?.orders);
  if (!request || !whole.length || whole[0]?.lang) return applyMinP(withFirstElement(whole), o.minP);
  const parts = request.clauses.map((q, i) => rankSingle(rows, q, { ...inner, limit: void 0 }, request.plans[i]));
  return applyMinP(withFirstElement(compoundAnswer(request, whole, parts, o.themes ?? [], inner, memoryIndex(rows, o.input).index.fit)), o.minP);
}
function sortNearByP(out, o, effects = 0) {
  const limit = Math.ceil(o.limit ?? 10);
  if (!o.profile && effects < 50 && out.length >= 2) {
    const firstNear = out.findIndex((m) => m.p < WEAK_P);
    if (firstNear >= 0 && firstNear < out.length - 1) {
      out.splice(firstNear, out.length - firstNear, ...out.slice(firstNear).sort((a, b) => Math.round((b.p - a.p) * 1e6) || Math.round((b.q - a.q) * 1e4)));
    }
  }
  return out.length > limit ? out.slice(0, limit) : out;
}
function rankSingle(rows, query, o, standard, orders) {
  const { index, lookup, hintsFor } = memoryIndex(rows, o.input ?? NO_INPUT);
  const use = o.prefix === false ? { get: lookup.get, clues: lookup.clues } : lookup;
  const n = index.effects.length, themes = o.themes ?? [], elements = o.elements ?? [];
  const lang = o.lang ?? scriptLanguage(query), routes = o.input?.phrases?.routes;
  const check = lang === void 0 ? languageCheck(query, standard, use, themes, elements, !!routes) : void 0;
  const scorePlan = (p, lk) => scoring(p, lk, n, index.priors, index.kinds, themes, elements, FIND_CALIBRATION, void 0, o.look);
  const applyTitles = (t) => t?.apply(
    t.candidates.map((s) => index.effects[s.ord]),
    elements,
    t.linkCandidates.map((s) => {
      const link = index.links[s.ord - n];
      return { s, link, target: index.effects[link.e[0]] };
    })
  );
  const results = (p, ranking) => {
    applyTitles(ranking.titles);
    const { out, full, add } = answers(standard.all, o, index.fit, orders);
    const matchAt = (s) => {
      const link = s.ord >= n ? index.links[s.ord - n] : void 0;
      return matchOf(s, p, index.priors, (link ? link.e : [s.ord]).map((ord) => index.effects[ord]), link, themes, elements, ranking.hits);
    };
    const replay = replayPlans(p, ranking, standard, themes, elements);
    if (replay && p.ns && p.translated) {
      const code = p.ns.slice(0, -1), map = vocabulary(index.dictionaries[code], code);
      for (const row of replay.plans) row.plan = p.gloss && glossPlan(row.plan, map, themes, use) || translate(row.plan, map, themes);
    }
    const replayed = replay?.score(p.gloss ? { get: use.get } : use, n, index.priors, index.kinds);
    if (replayed) for (const t of replayed.titles) applyTitles(t);
    const groups = replayed?.groups(), top = groups?.[0] ?? ranking.top;
    const compose = (best, score2) => {
      const near = score2?.preserved ? null : fallback(p, index.kinds, best);
      if (near) add(kindMatch(p, near, index.effects[near.kind.lead], index.priors, themes, elements), score2);
    };
    if (groups && groups.length > 1) {
      const merge = replayMatches(groups);
      while (!merge.done(full)) {
        for (const s of merge.needed()) merge.heads.set(s, matchAt(s));
        const { built: built2, score: score2 } = merge.take();
        if (!out.length) compose(built2.match, score2);
        add(built2, score2);
      }
      return sortNearByP(out, o, n);
    }
    const first = top[0] && matchAt(top[0]);
    compose(first?.match, top[0]);
    for (const s of top) {
      if (full(s)) break;
      add(s === top[0] ? first : matchAt(s), s);
    }
    return sortNearByP(out, o, n);
  };
  const finish = (hits) => {
    const p = standardReading(standard, hits, o);
    return p ? includeStandard(hits, results(p, scorePlan(p, use)), p, o) : hits;
  };
  const choices = [], glosses = /* @__PURE__ */ new Map();
  if (check?.covered && !check.styles.size) {
    const out = results(standard, scorePlan(standard, use)), hit = candidate("en", out, false);
    if (hit.best >= WEAK_P) return out;
    choices.push(hit);
  }
  if (routes && check) {
    check.exact = use.clues?.(exactKey(standard)) ?? [];
    if (check.covered && !check.exact.length && !check.styles.size) return choices[0].out;
  }
  const decision = check ? identify(hintsFor(check.han), check) : void 0;
  if (routes && decision?.codes.includes("en") && !choices.length) choices.push(candidate("en", results(standard, scorePlan(standard, use)), false));
  for (const raw of searchPlans(query, standard, lang, decision)) {
    if (!raw.ns && choices[0]?.code === "en") continue;
    const code = raw.ns?.slice(0, -1);
    if (routes && code && LATIN_LANGS.includes(code) && choices[0]?.code === "en" && !decision?.style && !couldBeat(raw, routes, index.priors.own, choices[0].best)) continue;
    const dict = code && index.dictionaries?.[code], map = code && dict ? vocabulary(dict, code) : void 0;
    const gloss = map && glossPlan(raw, map, themes, use);
    if (gloss && code) glosses.set(code, gloss);
    const p = gloss && (!decision || decision.codes.length === 1) ? gloss : map ? translate(raw, map, themes) : raw;
    const ranking = p.tokens.length ? scorePlan(p, p.gloss ? { get: use.get } : use) : { top: [], hits: [] };
    if (!ranking.top.length && p.ns && !p.gloss) continue;
    const out = results(p, ranking);
    if (!decision) return finish(out);
    choices.push(candidate(code ?? "en", out, !p.gloss && !!use.get(exactKey(p))));
  }
  if (decision && choices.length) {
    const chosen = choose(decision, choices), gloss = decision.codes.length > 1 && glosses.get(chosen[0]?.lang ?? "");
    return finish(gloss ? results(gloss, scorePlan(gloss, { get: use.get })) : chosen);
  }
  return results(standard, scorePlan(standard, use));
}
const INLINE_HASHES = 512;
const TABLE = 256;
const filePath = (group, n, hash) => `${group}/${n}.${hash}.json`;
const pageOf = (ord, page) => Math.floor(ord / page);
const effectRow = (e) => {
  const row = [e.id, e.title, e.timing, e.duration, e.needs, e.elemental ? 1 : 0, e.variants, e.target ? 1 : 0, e.q];
  const sc = SCOPE_TO_CODE[e.scope ?? fallbackScope(e)];
  if (e.aliasVariants) {
    row[9] = e.aliasVariants;
    row[10] = sc;
  } else row[9] = sc;
  return row;
};
const linkRow = (l) => [l.id, l.e, l.o, l.title, l.p, l.level === "judged" ? "j" : "c"];
const fromEffectRow = (r) => {
  const aliasVariants = r[9] && typeof r[9] === "object" ? r[9] : void 0;
  const rawScope = typeof r[9] === "string" ? r[9] : typeof r[10] === "string" ? r[10] : void 0;
  const scope = rawScope && CODE_TO_SCOPE[rawScope] || fallbackScope({ id: r[0], title: r[1] });
  return { id: r[0], title: r[1], timing: r[2], duration: r[3], needs: r[4], elemental: r[5] === 1, variants: r[6], target: r[7] === 1, q: r[8] ?? 1, scope, ...aliasVariants ? { aliasVariants } : {} };
};
const fromLinkRow = (r) => ({ id: r[0], e: r[1], o: r[2], title: r[3], p: r[4], level: r[5] === "j" ? "judged" : "compiled" });
function bucketsFor(index, target = 2048) {
  let numbers = 0;
  for (const list of index.postings.values()) numbers += list.length;
  let n = 16;
  while (numbers / n > target && n < 65536) n *= 2;
  return n;
}
function splitIndex(index, o) {
  const partial = pending.get(index);
  if (partial) index = buildParts(partial.sorted, partial.input, true);
  const buckets = o.buckets ?? bucketsFor(index), page = o.page ?? 64, out = /* @__PURE__ */ new Map();
  const groups = { t: [], e: [], l: [] };
  const write = (group, value) => {
    const text2 = JSON.stringify(value), hash = hex8(fnv1a(text2));
    out.set(filePath(group, groups[group].length, hash), text2);
    groups[group].push(hash);
  };
  const byBucket = Array.from({ length: buckets }, () => ({}));
  for (const key of [...index.postings.keys()].sort()) {
    if (key[2] === ":" && index.dictionaries?.[key.slice(0, 2)] && Object.hasOwn(LOCAL_STOP, key.slice(0, 2))) continue;
    byBucket[bucketOf(key, buckets)][key] = index.postings.get(key);
  }
  for (const [key, clues] of index.clues ?? []) byBucket[bucketOf(key, buckets)]["?" + key] = clues;
  for (const b of byBucket) write("t", b);
  for (let i = 0; i < index.effects.length; i += page) write("e", index.effects.slice(i, i + page).map(effectRow));
  for (let i = 0; i < index.links.length; i += page) write("l", index.links.slice(i, i + page).map(linkRow));
  const files = {}, tables = {};
  for (const group of ["t", "e", "l"]) {
    const hashes = groups[group];
    if (hashes.length <= INLINE_HASHES) {
      files[group] = hashes;
      continue;
    }
    tables[group] = [];
    for (let i = 0; i < hashes.length; i += TABLE) {
      const text2 = JSON.stringify(hashes.slice(i, i + TABLE)), hash = hex8(fnv1a(text2));
      out.set(filePath(`x/${group}`, i / TABLE, hash), text2);
      tables[group].push(hash);
    }
  }
  const slices = splitDictionaries(index, out), hintText = index.hints && JSON.stringify(index.hints), hints = hintText && hex8(fnv1a(hintText));
  if (hints && hintText) out.set(`dict/id.${hints}.json`, hintText);
  const body = {
    ...hints ? { hints } : {},
    ...Object.keys(slices).length ? { slices } : {},
    effects: index.effects.length,
    links: index.links.length,
    buckets,
    page,
    themes: [...o.themes],
    elements: [...o.elements],
    cap: LINK_CAP,
    priors: index.priors,
    kinds: index.kinds.map((k) => k.modes ? [k.id, k.lead, k.words, k.modes] : [k.id, k.lead, k.words]),
    aliases: index.aliases,
    files,
    tables
  };
  const fit = index.fit ? JSON.stringify(index.fit) : "", text = JSON.stringify(body) + fit;
  const revision = hex8(fnv1a(text)) + hex8(fnv1a(text, 16777619));
  if (fit) out.set(`fit/${revision}.json`, fit);
  const json = JSON.stringify({ format: FIND_FORMAT, revision, registry: o.registry, ...body });
  out.set("manifest.json", json);
  out.set(`m/${revision}.json`, json);
  return out;
}
async function pathIn(store, group, n) {
  const m = store.manifest, inline = m.files?.[group];
  if (inline) {
    if (n >= inline.length) throw new Error(`OpenVFX: the keyword index has no file ${group}/${n}.`);
    return filePath(group, n, inline[n]);
  }
  const t = Math.floor(n / TABLE), tableHash = m.tables?.[group]?.[t];
  if (!tableHash) throw new Error(`OpenVFX: the keyword index has no file ${group}/${n}.`);
  const hash = (await store.get(filePath(`x/${group}`, t, tableHash)))[n % TABLE];
  if (!hash) throw new Error(`OpenVFX: the keyword index has no file ${group}/${n}.`);
  return filePath(group, n, hash);
}
function packList(list) {
  let text = "";
  const put2 = (n) => {
    while (n >= 32) {
      text += ALPHABET[(n & 31) + 32];
      n >>>= 5;
    }
    text += ALPHABET[n];
  };
  for (let i = 0; i < list.length; ) {
    const weight = list[i + 1];
    let end = i + 2;
    while (end < list.length && list[end + 1] === weight && list[end] >= list[end - 2]) end += 2;
    put2((end - i) / 2);
    put2(weight);
    for (let prev = 0; i < end; i += 2) {
      put2(list[i] - prev);
      prev = list[i];
    }
  }
  return text;
}
function unpackList(text) {
  let at = 0;
  const get = () => {
    let n = 0;
    for (let shift = 0; shift <= 30 && at < text.length; shift += 5) {
      const digit = ALPHABET.indexOf(text[at++]);
      if (digit < 0) break;
      n |= (digit & 31) << shift;
      if (digit < 32) return n >>> 0;
    }
    throw new Error("Invalid posting number");
  };
  const list = [];
  while (at < text.length) {
    const count = get(), weight = get();
    for (let j = 0, ord = 0; j < count; j++) list.push(ord += get(), weight);
  }
  return list;
}
const slicePath = (lang, hash, n) => `dict/${lang}${n === void 0 ? "" : "/" + n}.${hash}.json`;
function sliceOf(lang, key, count, map) {
  if (lang === "ja" && count > 1) {
    count = Math.floor(count / 2);
    if (/^[zZ]:/.test(key) && !map.get(key.slice(2))?.length) return count + fnv1a(key.slice(2)) % count;
  }
  if (lang === "en" || key.startsWith("=")) return fnv1a(key) % count;
  const word = key.replace(/^[zZ]:/, "").split(" ")[0], form = word.startsWith("~") ? word.slice(1) : formOf(word, lang);
  if (lang === "ja" || lang === "ko") return fnv1a(form.charAt(0)) % count;
  return fnv1a(lang === "ar" ? form.slice(-2) : lang === "de" ? form.slice(0, 3) : form) % count;
}
function splitDictionaries(index, out) {
  const tables = {}, languages = Object.keys(index.dictionaries ?? {}).filter((l) => Object.hasOwn(LOCAL_STOP, l)).sort();
  if (!languages.length) return tables;
  const byLang = /* @__PURE__ */ new Map();
  for (const [key, list] of index.postings) {
    const lang = /^[a-z0-9]+$/.test(key) ? "en" : key[2] === ":" ? key.slice(0, 2) : "";
    if (!lang || lang !== "en" && !languages.includes(lang)) continue;
    (byLang.get(lang) ?? byLang.set(lang, []).get(lang)).push([lang === "en" ? key : key.slice(3), list]);
  }
  for (const lang of ["en", ...languages]) {
    const entries = byLang.get(lang) ?? [], map = lang === "en" ? /* @__PURE__ */ new Map() : vocabulary(index.dictionaries[lang], lang);
    const bundle = lang === "es" || lang === "pt";
    const n = Math.min(lang === "ja" || bundle ? 2048 : 1024, Math.max(1, Math.ceil((entries.length + map.size) / (bundle ? 24 : 48))));
    const slices = Array.from({ length: n }, () => ({ words: /* @__PURE__ */ Object.create(null), keys: /* @__PURE__ */ Object.create(null), ...bundle ? { senses: /* @__PURE__ */ Object.create(null) } : {} }));
    for (const [key, ws] of map) {
      const slice = slices[sliceOf(lang, key, n, map)];
      slice.words[key] = ws;
      if (slice.senses) for (const word of ws) for (const alt of altsOf(word)) {
        if (alt.prefix || Object.hasOwn(slice.senses, alt.key)) continue;
        const list = index.postings.get(alt.key);
        if (list) slice.senses[alt.key] = packList(list);
      }
    }
    for (const [key, list] of entries) slices[sliceOf(lang, key, n, map)].keys[key] = packList(list);
    const hashes = slices.map((slice, i) => {
      const text2 = JSON.stringify(slice), hash2 = hex8(fnv1a(text2));
      out.set(slicePath(lang, hash2, i), text2);
      return hash2;
    });
    const text = JSON.stringify(hashes), hash = hex8(fnv1a(text));
    out.set(slicePath(lang, hash), text);
    tables[lang] = hash;
  }
  return tables;
}
async function translatedPlan(store, raw, tables) {
  const lang = raw.ns.slice(0, -1), cache = /* @__PURE__ */ new Map(), loaded = /* @__PURE__ */ new Set();
  let bundled = false;
  const map = /* @__PURE__ */ new Map(), postings = /* @__PURE__ */ new Map(), lookup = { get: (key) => postings.get(key) };
  const load = async (code, keys2) => {
    if (!keys2.length) return;
    let table = cache.get(code);
    if (!table) {
      const hash = tables[code];
      if (!hash || !/^[0-9a-f]{8}$/.test(hash)) throw new Error("Invalid dictionary table");
      cache.set(code, table = store.get(slicePath(code, hash)));
    }
    const hashes = await table;
    await Promise.all([...new Set(keys2.map((k) => sliceOf(code, k, hashes.length, map)))].map(async (i) => {
      const hash = hashes[i];
      if (!hash || !/^[0-9a-f]{8}$/.test(hash)) throw new Error("Invalid dictionary slice");
      const path = slicePath(code, hash, i);
      if (loaded.has(path)) return;
      loaded.add(path);
      const slice = await store.get(path);
      if (slice.senses) {
        bundled = true;
        for (const [k, v] of Object.entries(slice.senses)) postings.set(k, unpackList(v));
      }
      for (const [k, v] of Object.entries(slice.words)) map.set(k, v);
      for (const [k, v] of Object.entries(slice.keys)) postings.set(code === "en" ? k : raw.ns + k, unpackList(v));
    }));
  };
  const parts = raw.phrase.split(" "), terms = lang === "ja" ? parts.flatMap((w) => w.split("")) : [...parts];
  if (lang === "ar") {
    for (const word of parts) if (word.length <= 4 && /^(?:ال|وال|فال|بال|كال|لل|و|ف|ب|ل|ك)/.test(formOf(word, lang))) terms.push(word.slice(-1));
  }
  await load(lang, ["=" + raw.phrase, ...terms]);
  if (lang === "de") {
    const short = [];
    for (const word of parts) if (!map.has(word) && word.length >= 6) {
      if (/[ns]/.test(word[2])) short.push(word.slice(0, 2));
      if (word.slice(1, 3) === "en") short.push(word[0]);
      if (word.slice(2, 4) === "en") short.push(word.slice(0, 2));
    }
    await load(lang, short);
    const right = [];
    for (const word of parts) if (!map.has(word)) for (let i = 3; i <= word.length - 3; i++) {
      const left = word.slice(0, i);
      if ([left, left.replace(/[ns]$/, ""), left.replace(/en$/, "")].some((base) => map.has(base))) right.push(word.slice(i));
    }
    await load(lang, right);
  }
  const p = translate(raw, map, store.manifest.themes), gloss = bundled && glossPlan(raw, map, store.manifest.themes, lookup), keys = keysOf(p);
  await Promise.all([load(lang, keys.filter((k) => k.startsWith(raw.ns)).map((k) => k.slice(3))), bundled ? void 0 : load("en", keys.filter((k) => !k.startsWith(raw.ns)))]);
  return { p, lookup, ...gloss ? { gloss } : {} };
}
async function readFit(store) {
  const { revision } = store.manifest;
  if (!/^[0-9a-f]{16}$/.test(revision)) return void 0;
  try {
    const data = await store.get(`fit/${revision}.json`);
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {
  }
  return void 0;
}
async function findIndexed(query, store, o = {}) {
  const [subject, standard] = read(query, o, store.manifest.themes);
  query = subject;
  const request = stages(query, o, standard, store.manifest.themes);
  const inner = o.minP === void 0 ? o : { ...o, minP: void 0 };
  if (!request) return applyMinP(withFirstElement(await indexedSingle(query, store, inner, standard)), o.minP);
  const cache = /* @__PURE__ */ new Map();
  const shared = { manifest: store.manifest, get(path) {
    if (!cache.has(path)) cache.set(path, store.get(path));
    return cache.get(path);
  } };
  const whole = await indexedSingle(query, shared, inner, standard, request.orders);
  if (!whole.length || whole[0]?.lang) return applyMinP(withFirstElement(whole), o.minP);
  const parts = await Promise.all(request.clauses.map((q, i) => indexedSingle(q, shared, { ...inner, limit: void 0 }, request.plans[i])));
  return applyMinP(withFirstElement(compoundAnswer(request, whole, parts, store.manifest.themes, inner, o.profile ? await readFit(shared) : void 0)), o.minP);
}
function storeReader(store) {
  const m = store.manifest;
  const pages = /* @__PURE__ */ new Map(), tables = /* @__PURE__ */ new Map();
  const buckets = /* @__PURE__ */ new Map();
  const cached = {
    manifest: m,
    get: (p) => p.startsWith("x/") ? tables.get(p) ?? tables.set(p, store.get(p)).get(p) : store.get(p)
  };
  const page = (group, n) => pages.get(`${group}${n}`) ?? pages.set(`${group}${n}`, pathIn(cached, group, n).then((p) => store.get(p))).get(`${group}${n}`);
  const effectAt = async (ord) => fromEffectRow((await page("e", pageOf(ord, m.page)))[ord % m.page]);
  const linkAt = async (ord) => fromLinkRow((await page("l", pageOf(ord - m.effects, m.page)))[(ord - m.effects) % m.page]);
  const lookup = {
    clues: (key) => buckets.get(bucketOf(key, m.buckets))?.[`?${key}`],
    get: (key) => {
      const b = buckets.get(bucketOf(key, m.buckets));
      return b && Object.hasOwn(b, key) ? b[key] : void 0;
    }
  };
  const fetchKeys = async (keys) => {
    await Promise.all([...new Set(keys.map((k) => bucketOf(k, m.buckets)))].filter((n) => !buckets.has(n)).map(async (n) => {
      buckets.set(n, await store.get(await pathIn(cached, "t", n)));
    }));
  };
  const applyTitles = async (t) => {
    if (!t) return;
    const [effs, links] = await Promise.all([Promise.all(t.candidates.map((s) => effectAt(s.ord))), Promise.all(t.linkCandidates.map((s) => linkAt(s.ord)))]);
    const targets = await Promise.all(links.map((l) => effectAt(l.e[0])));
    const lts = t.linkCandidates.map((s, i) => ({ s, link: links[i], target: targets[i] }));
    const extra = t.keysFor(effs, lts);
    if (extra.length) await fetchKeys(extra);
    t.apply(effs, m.elements, lts);
  };
  const kindEntries = (m.kinds ?? []).map(([id, lead, w, modes]) => ({ id, lead, words: w, ...modes ? { modes } : {} }));
  const cal = m.calibration && m.calibration.v >= FIND_CALIBRATION.v ? m.calibration : FIND_CALIBRATION;
  return { m, effectAt, linkAt, lookup, fetchKeys, applyTitles, kindEntries, cal };
}
async function indexedSingle(query, store, o, standard, orders) {
  if (store.manifest.format !== FIND_FORMAT) throw new Error(`OpenVFX: this keyword index is format ${store.manifest.format}; this runtime reads format ${FIND_FORMAT}.`);
  const { m, effectAt, linkAt, lookup, fetchKeys, applyTitles, kindEntries, cal } = storeReader(store);
  const lang = o.lang ?? scriptLanguage(query), choices = [], fit = o.profile ? await readFit(store) : void 0;
  const scorePlan = (p, lk) => scoring(p, lk, m.effects, m.priors, kindEntries, m.themes, m.elements, cal, void 0, o.look);
  let decision;
  const results = async (p, ranking) => {
    await applyTitles(ranking.titles);
    const { hits } = ranking, replay = replayPlans(p, ranking, standard, m.themes, m.elements);
    if (replay) {
      const code = p.ns?.slice(0, -1);
      for (const row of replay.plans) {
        if (code && m.slices?.[code]) {
          const local = await translatedPlan(store, row.plan, m.slices);
          row.plan = p.gloss && local.gloss || local.p;
          row.lookup = row.plan.gloss ? { get: (k) => k.startsWith("=") ? lookup.get(k) : local.lookup.get(k) } : local.lookup;
        } else if (code && p.translated && m.dict?.[code]) {
          row.plan = translate(row.plan, vocabulary(await store.get(`dict/${code}.${m.dict[code]}.json`), code), m.themes);
        }
      }
      await fetchKeys(replay.plans.flatMap((row) => keysOf(row.plan).filter((key) => !row.lookup || key.startsWith("="))));
    }
    const replayed = replay?.score(lookup, m.effects, m.priors, kindEntries, cal);
    if (replayed?.titles.length) await Promise.all(replayed.titles.map(applyTitles));
    const groups = replayed?.groups(), top = groups?.[0] ?? ranking.top;
    const matchAt = async (s) => {
      if (s.ord < m.effects) return matchOf(s, p, m.priors, [await effectAt(s.ord)], void 0, m.themes, m.elements, hits);
      const link = await linkAt(s.ord);
      return matchOf(s, p, m.priors, await Promise.all(link.e.map(effectAt)), link, m.themes, m.elements, hits);
    };
    const collect = Math.ceil(o.limit ?? 10), { out, add, full } = answers(standard.all, o, fit, orders, collect);
    const compose = async (first, score2) => {
      const near = score2?.preserved ? null : fallback(p, kindEntries, first);
      if (near) add(kindMatch(p, near, await effectAt(near.kind.lead), m.priors, m.themes, m.elements), score2);
    };
    if (groups && groups.length > 1) {
      const merge = replayMatches(groups);
      while (!merge.done(full)) {
        await Promise.all(merge.needed().map(async (s) => merge.heads.set(s, await matchAt(s))));
        const { built: built2, score: score2 } = merge.take();
        if (!out.length) await compose(built2.match, score2);
        add(built2, score2);
      }
      return sortNearByP(out, o, m.effects);
    }
    if (!top.length) await compose();
    for (let i = 0; i < top.length && !full(top[i]); ) {
      const batch = top.slice(i, i + Math.max(1, collect - out.length) + (p.ns ? 0 : 2));
      const matches = await Promise.all(batch.map(matchAt));
      if (i === 0) await compose(matches[0]?.match, top[0]);
      i += batch.length;
      matches.forEach((match, j) => add(match, batch[j]));
    }
    return sortNearByP(out, o, m.effects);
  };
  if (lang === void 0 && m.hints && /^[0-9a-f]{8}$/.test(m.hints)) {
    if (standard.tokens.length) await fetchKeys(keysOf(standard));
    const check = languageCheck(query, standard, lookup, m.themes, m.elements);
    if (check?.covered && !check.styles.size) {
      const out = await results(standard, scorePlan(standard, lookup)), hit = candidate("en", out, false);
      if (hit.best >= WEAK_P) return out;
      choices.push(hit);
    }
    if (check) decision = identify(await store.get(`dict/id.${m.hints}.json`), check);
  }
  const finish = async (hits) => {
    const p = standardReading(standard, hits, o);
    if (!p) return hits;
    await fetchKeys(keysOf(p));
    return includeStandard(hits, await results(p, scorePlan(p, lookup)), p, o);
  };
  const glosses = /* @__PURE__ */ new Map();
  const glossResults = async (p, local) => {
    await fetchKeys(keysOf(p).filter((k) => k.startsWith("=")));
    return finish(await results(p, scorePlan(p, { get: (k) => k.startsWith("=") ? lookup.get(k) : local.get(k) })));
  };
  for (let p of searchPlans(query, standard, lang, decision)) {
    if (!p.ns && choices[0]?.code === "en") continue;
    let use = lookup;
    if (p.ns) {
      const code = p.ns.slice(0, -1);
      if (m.slices?.[code]) {
        const local = await translatedPlan(store, p, m.slices);
        p = local.p;
        use = local.lookup;
        if (local.gloss) {
          if (!decision || decision.codes.length === 1) return glossResults(local.gloss, use);
          glosses.set(code, { p: local.gloss, lookup: use });
        }
      } else if (m.dict?.[code] && /^[0-9a-f]{8}$/.test(m.dict[code])) {
        p = translate(p, vocabulary(await store.get(`dict/${code}.${m.dict[code]}.json`), code), m.themes);
      }
    }
    if (p.tokens.length && use === lookup) await fetchKeys(keysOf(p));
    const ranking = p.tokens.length ? scorePlan(p, use) : { top: [], hits: [] };
    if (!ranking.top.length && p.ns && !p.gloss) continue;
    const out = await results(p, ranking);
    if (!decision) return finish(out);
    choices.push(candidate(p.ns?.slice(0, -1) ?? "en", out, !p.gloss && !!use.get(exactKey(p))));
  }
  if (decision && choices.length) {
    const chosen = choose(decision, choices), gloss = glosses.get(chosen[0]?.lang ?? "");
    return gloss ? glossResults(gloss.p, gloss.lookup) : finish(chosen);
  }
  return results(standard, scorePlan(standard, lookup));
}
async function inspectIndexed(query, store) {
  const { m, lookup, fetchKeys, applyTitles, kindEntries, cal } = storeReader(store);
  const [, standard] = read(query, {}, m.themes);
  await fetchKeys(keysOf(standard));
  let captured = [];
  const ranking = scoring(standard, lookup, m.effects, m.priors, kindEntries, m.themes, m.elements, cal, (items) => {
    captured = items;
  });
  await applyTitles(ranking.titles);
  return captured;
}
const liveId = (id, aliases) => aliases && Object.hasOwn(aliases, id) ? aliases[id] : id;
const targetOffset = (rotation) => {
  const angle = typeof rotation === "number" ? rotation : 0;
  return [Math.round(120 * Math.cos(angle)), Math.round(120 * Math.sin(angle))];
};
function playOptions(match, extra = {}, themes = [], elements = []) {
  const o = { ...match.options };
  for (const [k, list] of [["theme", themes], ["element", elements]]) {
    if (typeof o[k] === "string") {
      const hit = list.find((t) => t.id === o[k]);
      if (hit) o[k] = hit;
      else delete o[k];
    }
  }
  const x = typeof extra.x === "number" ? extra.x : 0, y = typeof extra.y === "number" ? extra.y : 0;
  if (match.target && extra.target === void 0) {
    const [dx, dy] = targetOffset(extra.rotation ?? o.rotation);
    o.target = [x + dx, y + dy];
  }
  if (match.needs.includes("text") && extra.text === void 0) o.text = "+10";
  return { ...o, ...extra };
}
const worldDirection = (angle) => [Number(Math.cos(angle).toFixed(6)), -Number(Math.sin(angle).toFixed(6)), 0];
const worldOptions = (options) => {
  if (typeof options.rotation !== "number") return options;
  const { rotation, ...rest } = options;
  return { direction: worldDirection(rotation), ...rest };
};
const safeJsString = (s) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r/g, "\\r").replace(/\n/g, "\\n").replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
const safeJson = (v) => JSON.stringify(v).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
const optionCode = (options, three, ns = "OpenVFX.") => Object.entries(three ? worldOptions(options) : options).map(([k, v]) => (k === "theme" || k === "element") && typeof v === "string" ? `${k}: ${ns}${k === "theme" ? "ALL_THEMES" : "ELEMENTS"}.find((t) => t.id === '${safeJsString(v)}')` : `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : safeJson(k)}: ${safeJson(v)}`);
function playCode(match, fx = "fx", profile = match.profile, host = "canvas", setup, ns = "OpenVFX.") {
  const three = host === "three";
  const mount = profile && three ? `const host = mountThree(THREE, { scene, camera, theme: neon, effects: EFFECTS, profile: ${safeJson(profile)} });
const ${fx} = host.vfx;
` : profile ? `const host = OpenVFX.mountCanvas(canvas, { theme: OpenVFX.neon, effects: OpenVFX.EFFECTS, profile: ${safeJson(profile)} });
host.start();
const ${fx} = host.vfx;
` : "";
  const before = setup === void 0 ? mount : setup && `${setup.replace(/\n$/, "")}
`;
  const place = three ? ["x", "y", "z"] : ["x", "y"];
  if (match.target) {
    const angle = match.options.rotation;
    const [dx, dy] = three ? worldDirection(typeof angle === "number" ? angle : 0) : targetOffset(angle);
    const shift = (d) => d ? ` ${d > 0 ? "+" : "-"} ${Math.abs(d)}` : "";
    const units = three ? 3 : 1;
    place.push(`target: [x${shift(dx * units)}, y${shift(dy * units)}${three ? ", z" : ""}]`);
  }
  if (match.needs.includes("text")) place.push("text: '+10'");
  if (match.steps && match.steps.length > 1) {
    const steps = match.steps.map((s) => {
      const after = match.chain && s.after !== void 0 && s.after !== "end" ? [`after: ${safeJson(s.after)}`] : [];
      const anchor = three && !match.chain && s.q && s.placement !== "screen" ? [s.at === "target" ? "x: x + 3" : "x", s.placement === "floor" ? "y: 0" : "y", "z"] : [];
      return `{ ${[`effect: '${safeJsString(s.effect)}'`, ...anchor, ...optionCode(s.options, three, ns), ...after].join(", ")} }`;
    });
    return `${before}${fx}.${match.chain ? "sequence" : "compose"}([${steps.join(", ")}], { ${place.join(", ")} });`;
  }
  return `${before}${fx}.play('${safeJsString(match.effect)}', { ${[...place, ...optionCode(match.options, three, ns)].join(", ")} });`;
}
{
  COLOR_WORDS,
  EFFECT_CAP,
  ELEMENT_ALIASES,
  EVENT_WORDS,
  FIND_CALIBRATION,
  FIND_FORMAT,
  INLINE_HASHES,
  LINK_CAP,
  MIN_NEAR_P,
  NEAR_LINK,
  PRIORS,
  PRIOR_SCALE,
  STOP_WORDS,
  SYNONYMS,
  TABLE,
  THEME_ALIASES,
  WEAK_P,
  answerOf,
  assignWordRoles,
  blockedKeys,
  bucketOf,
  bucketsFor,
  buildIndex,
  classifyOutcome,
  classifyQueryRoles,
  deriveScope,
  effectKeys,
  effectOrder,
  effectRow,
  effectStyleClash,
  effectSummary,
  expandObjects,
  fallbackScope,
  filePath,
  filterNear,
  findIndexed,
  fnv1a,
  forbiddenClashMarkers,
  inspectIndexed,
  keysOf,
  linkKeys,
  linkOrder,
  linkRow,
  liveId,
  localWords,
  memoryIndex,
  nameWords,
  nearestKind,
  ownFit,
  pageOf,
  parseLookFamilies,
  pathIn,
  phraseRoutes,
  pickOneShot,
  plan,
  playCode,
  playOptions,
  rank,
  score,
  splitIndex,
  splitQuery,
  stem,
  styleFromWords,
  titleSize,
  unmappedWords,
  words
};
// ---- end of the copy of core/find.ts ----

// ---- core/snippet.ts, copied as JavaScript by node tools/snippet-sync.mjs: do not edit here ----
const { DEFAULT_CHAR_HEADER, DEFAULT_CHAR_HEADER_3D, DEFAULT_CHAR_HEIGHT, MAX_CHAR_HEIGHT, MIN_CHAR_HEIGHT, RADIUS_PX_COMMENT, RADIUS_WORLD_COMMENT, TARGET_RADIUS_PX_COMMENT, TARGET_RADIUS_WORLD_COMMENT, areaRadiusHint, buildMatchCode, buildPlayCode, classifyNone, formatFallbackForBatch, isValidCharHeight, isWholeScreenEffect, resolveNaturalElement, resolveNothingFitsFallback, sizeRelOf } = (() => {
// core/radius-hint.ts
var DEFAULT_AREA_EXTENT = 2.4;
var DEFAULT_CHAR_HEIGHT = 60;
var DEFAULT_CHAR_HEIGHT_3D = 1.8;
var MIN_CHAR_HEIGHT = 12;
var MAX_CHAR_HEIGHT = 400;
var VALID_SIZE_REL = /* @__PURE__ */ new Set(["item", "character", "area", "screen"]);
var isPos = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
var clamp = (lo, hi, v) => Math.min(hi, Math.max(lo, v));
function isValidCharHeight(v) {
  return typeof v === "number" && Number.isFinite(v) && v >= MIN_CHAR_HEIGHT && v <= MAX_CHAR_HEIGHT;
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
    const names = typeof options.variant === "string" ? [options.variant] : options.variant;
    for (const name of names) {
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
var WHOLE_SCREEN_PLACEMENTS = /* @__PURE__ */ new Set(["screen", "screen + camera-facing"]);
var WHOLE_SCREEN_CATEGORIES = /* @__PURE__ */ new Set(["screen", "transition", "weather"]);
var WHOLE_SCREEN_KINDS = /* @__PURE__ */ new Set(["wash", "transition", "sky", "jolt", "shimmer"]);
var ITEM_CATEGORIES = /* @__PURE__ */ new Set(["pickup", "impact", "muzzle", "footstep", "text", "ui", "jump"]);
var AREA_CATEGORIES = /* @__PURE__ */ new Set(["explosion", "celebration", "portal", "summon", "destruction", "cosmic", "wind", "vehicle"]);
var CHARACTER_CATEGORIES = /* @__PURE__ */ new Set([
  "shield",
  "heal",
  "aura",
  "buff",
  "debuff",
  "status",
  "slash",
  "dash",
  "charge",
  "spawn",
  "teleport",
  "reward",
  "death",
  "beam",
  "projectile",
  "lightning",
  "trail",
  "signature"
]);
var AREA_EVENTS = /* @__PURE__ */ new Set([
  "death.boss",
  "explode.large",
  "barrel.explode",
  "world.quake",
  "portal.open",
  "teleport.gate",
  "spawn.portal",
  "weather.storm",
  "weather.thunder",
  "weather.fog",
  "weather.rain",
  "weather.snow"
]);
var FLOOR_HAZARD_EVENTS = /* @__PURE__ */ new Set(["fire.burn", "debuff.poison", "debuff.slow", "debuff.freeze"]);
var ITEM_EVENTS = /* @__PURE__ */ new Set([
  "pickup.coin",
  "pickup.gem",
  "pickup.item",
  "pickup.key",
  "pickup.health",
  "score.gain",
  "item.drop",
  "hit.light",
  "bullet.impact",
  "footstep",
  "graze",
  "hit.miss",
  "ui.select",
  "ui.confirm",
  "ui.error",
  "ui.target"
]);
var CHARACTER_DEATH_EVENTS = /* @__PURE__ */ new Set(["death.enemy", "player.death"]);
var MILESTONE_EVENTS = /* @__PURE__ */ new Set(["levelup", "achievement", "reward.big", "chest.open"]);
var AREA_KINDS = /* @__PURE__ */ new Set(["fog", "wave", "flock", "vortex", "sky"]);
var CONTINUOUS_TIMING_SET = /* @__PURE__ */ new Set(["loop", "sustained", "reactive"]);
function isWholeScreenEffect(record) {
  if (!record) return true;
  if (record.sizeRel === "screen") return true;
  const placement = typeof record.placement === "string" ? record.placement.trim().toLowerCase() : "";
  if (WHOLE_SCREEN_PLACEMENTS.has(placement)) return true;
  const cat = record.category?.toLowerCase() ?? (record.id?.split(".")[0]?.toLowerCase() ?? "");
  if (WHOLE_SCREEN_CATEGORIES.has(cat)) return true;
  if (placement) return false;
  const kind = typeof record.kind === "string" ? record.kind.toLowerCase() : "";
  if (WHOLE_SCREEN_KINDS.has(kind)) return true;
  return false;
}
function sizeRelOf(record) {
  if (!record || isWholeScreenEffect(record)) return "screen";
  if (typeof record.sizeRel === "string" && VALID_SIZE_REL.has(record.sizeRel)) {
    return record.sizeRel;
  }
  const cat = record.category?.toLowerCase() ?? (record.id?.split(".")[0]?.toLowerCase() ?? "");
  const kind = typeof record.kind === "string" ? record.kind.toLowerCase() : "";
  const placement = typeof record.placement === "string" ? record.placement.trim().toLowerCase() : "";
  const timing = typeof record.timing === "string" ? record.timing.toLowerCase() : "";
  const events = Array.isArray(record.events) ? record.events : [];
  const ext = isPos(record.extent) ? record.extent : DEFAULT_AREA_EXTENT;
  if (record.target) return ITEM_CATEGORIES.has(cat) ? "item" : "character";
  if (events.some((e) => AREA_EVENTS.has(e))) return "area";
  if (AREA_CATEGORIES.has(cat)) return "area";
  if (cat === "poison" && (placement === "floor" || CONTINUOUS_TIMING_SET.has(timing) || ext >= 2.6)) return "area";
  if (ITEM_CATEGORIES.has(cat)) {
    if (ext >= 4 && events.some((e) => e === "victory" || e === "death.boss")) return "area";
    return "item";
  }
  if (CHARACTER_CATEGORIES.has(cat)) {
    return "character";
  }
  if (CONTINUOUS_TIMING_SET.has(timing) && ((placement === "floor" || !placement) && events.some((e) => FLOOR_HAZARD_EVENTS.has(e)) || placement === "floor" && ext >= 2.6)) {
    return "area";
  }
  if (AREA_KINDS.has(kind)) return "area";
  if (ext >= 3.4) return "area";
  if (events.some((e) => CHARACTER_DEATH_EVENTS.has(e))) return "character";
  if (events.length > 0 && events.every((e) => ITEM_EVENTS.has(e)) || ext <= 1.5) return "item";
  return "character";
}
function isThreeEngine(engine) {
  if (!engine) return false;
  const low = engine.toLowerCase().replace(/[\s._-]+/g, "");
  return low === "three" || low === "threejs" || low === "3d" || low === "opengames3d";
}
function explicitQueryRadius(query, three) {
  const unitRe = three ? /\b(\d+(?:\.\d+)?)\s*(?:m|meters?|metres?|units?)\b/i : /\b(\d+(?:\.\d+)?)\s*(?:px|pixels?)\b/i;
  const m = unitRe.exec(query);
  if (m && m[1]) {
    const n = Number(m[1]);
    if (isPos(n)) return three ? Number(n.toFixed(2)) : Math.round(n);
  }
  const rad = /\bradius\s*(?:of\s*)?(\d+(?:\.\d+)?)(?!\s*(?:s|ms|fps|deg|%|[a-z]))/i.exec(query);
  if (rad && rad[1]) {
    const n = Number(rad[1]);
    if (isPos(n)) return three ? Number(n.toFixed(2)) : Math.round(n);
  }
  return void 0;
}
function charMultiplier(record, sizeRel, baseExt) {
  const cat = record.category?.toLowerCase() ?? (record.id?.split(".")[0]?.toLowerCase() ?? "");
  const events = Array.isArray(record.events) ? record.events : [];
  if (sizeRel === "item") {
    return clamp(0.45, 0.75, 0.65 * Math.pow(baseExt / 1.85, 0.55));
  }
  if (sizeRel === "character") {
    const milestone = !record.target && (cat === "reward" || events.some((e) => MILESTONE_EVENTS.has(e)));
    return milestone ? clamp(1.25, 1.55, 1.38 * Math.pow(baseExt / 2.5, 0.35)) : clamp(0.9, 1.25, 1 * Math.pow(baseExt / 2.5, 0.35));
  }
  const isBoss = events.includes("death.boss");
  return isBoss ? clamp(3.8, 5.2, 4.4 * Math.pow(baseExt / 4.5, 0.45)) : clamp(1.6, 3.2, 2.1 * Math.pow(baseExt / 3.5, 0.55));
}
function areaRadiusHint(query, record, engine, options) {
  if (!record) return null;
  const sizeRel = sizeRelOf(record);
  if (sizeRel === "screen") return null;
  const three = isThreeEngine(engine);
  const option = three ? "radius" : "radiusPx";
  const text = typeof query === "string" ? query : "";
  const explicit = explicitQueryRadius(text, three);
  let value;
  if (explicit !== void 0) {
    value = explicit;
  } else {
    const charPx = isPos(options?.char) ? options.char : DEFAULT_CHAR_HEIGHT;
    const charScale = three ? charPx / DEFAULT_CHAR_HEIGHT * DEFAULT_CHAR_HEIGHT_3D : charPx;
    const baseExt = isPos(record.extent) ? record.extent : DEFAULT_AREA_EXTENT;
    const effExt = effectiveExtent(record, {
      variant: options?.variant,
      params: options?.params,
      includeVariantScale: true
    }) ?? baseExt;
    const varFactor = baseExt > 0 && isPos(effExt) ? effExt / baseExt : 1;
    const raw = charScale * charMultiplier(record, sizeRel, baseExt) * varFactor;
    value = three ? Math.max(0.1, Number(raw.toFixed(2))) : Math.max(1, Math.round(raw));
  }
  return { area: true, sizeRel, option, value, snippet: `${option}: ${value}` };
}

// core/fallback.ts
var safeComment = (s) => String(s ?? "").replace(/[\r\n\u2028\u2029\s]+/g, " ").replaceAll("<", "\\u003c").trim();
var MARKS = /[\u0300-\u036f]/g;
var fbWords = (text) => String(text ?? "").normalize("NFD").replace(MARKS, "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
var fbStem = (w) => {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
};
var STOP = /* @__PURE__ */ new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "for",
  "with",
  "on",
  "in",
  "to",
  "at",
  "from",
  "by",
  "as",
  "into",
  "onto",
  "over",
  "under",
  "up",
  "down",
  "out",
  "off",
  "through",
  "around",
  "across",
  "it",
  "its",
  "that",
  "this",
  "is",
  "are",
  "when",
  "where",
  "while",
  "vfx",
  "effect",
  "effects",
  "visual",
  "fx",
  "game",
  "in-game",
  "style",
  "look"
]);
var COLORS = /* @__PURE__ */ new Set([
  "red",
  "crimson",
  "scarlet",
  "ruby",
  "orange",
  "amber",
  "yellow",
  "gold",
  "golden",
  "green",
  "emerald",
  "jade",
  "lime",
  "mint",
  "cyan",
  "aqua",
  "teal",
  "turquoise",
  "blue",
  "azure",
  "sapphire",
  "indigo",
  "purple",
  "violet",
  "lavender",
  "magenta",
  "pink",
  "rose",
  "white",
  "silver",
  "grey",
  "gray",
  "brown",
  "black"
]);
var SIMPLE_SHAPE_NOUNS = /* @__PURE__ */ new Set([
  "dot",
  "point",
  "pixel",
  "circle",
  "disc",
  "disk",
  "ring",
  "outline",
  "line",
  "stroke",
  "rect",
  "rectangle",
  "square",
  "box",
  "triangle",
  "oval",
  "ellipse",
  "cross",
  "plus",
  "marker",
  "reticle",
  "crosshair",
  "border",
  "frame",
  "flash",
  "blink",
  "tint",
  "bar",
  "fill"
]);
var SIMPLE_CUES = /* @__PURE__ */ new Set([
  "simple",
  "plain",
  "basic",
  "flat",
  "solid",
  "single",
  "just",
  "minimal",
  "minimalist",
  "thin",
  "hollow",
  "static",
  "bare",
  "1px",
  "2px",
  "hairline",
  "clean",
  "small",
  "tiny",
  "big",
  "large",
  "quick",
  "brief",
  "short"
]);
var NON_VFX_TECH = /* @__PURE__ */ new Set([
  "api",
  "rest",
  "http",
  "https",
  "graphql",
  "websocket",
  "server",
  "client",
  "backend",
  "frontend",
  "netcode",
  "multiplayer",
  "matchmaking",
  "rollback",
  "tickrate",
  "latency",
  "sync",
  "serializer",
  "serialization",
  "deserializer",
  "parser",
  "loader",
  "scheduler",
  "calculator",
  "validator",
  "validation",
  "auth",
  "oauth",
  "oauth2",
  "jwt",
  "database",
  "sql",
  "sqlite",
  "json",
  "xml",
  "yaml",
  "csv",
  "excel",
  "binary",
  "telemetry",
  "analytics",
  "metrics",
  "dps",
  "profiler",
  "compiler",
  "transpiler",
  "bundler",
  "router",
  "cache",
  "queue",
  "config",
  "configuration",
  "plugin",
  "sdk",
  "cli",
  "algorithm",
  "pathfinding",
  "navmesh",
  "astar",
  "heightmap",
  "simplex",
  "perlin",
  "probability",
  "formula",
  "pity",
  "receipt",
  "purchase",
  "billing",
  "invoice",
  "tax",
  "spreadsheet",
  "ledger",
  "accounting",
  "payroll",
  "budget",
  "report",
  "leaderboard",
  "standings",
  "scoreboard",
  "roster",
  "morale",
  "fatigue",
  "inventory",
  "equipment",
  "dialogue",
  "relationship",
  "prerequisite",
  "talent",
  "questlog",
  "calendar",
  "login",
  "signup",
  "checkout",
  "keyboard",
  "form",
  "widget",
  "panel",
  "menu",
  "slider",
  "sliders",
  "dropdown",
  "checkbox",
  "button",
  "modal",
  "sidebar",
  "navbar",
  "toolbar",
  "tooltip",
  "scrollbar",
  "scroll",
  "layout",
  "dashboard",
  "chart",
  "table",
  "graph",
  "editor",
  "inspector",
  "debugger",
  "scrubber",
  "timeline",
  "toggle",
  "toggles",
  "minimap",
  "tilemap",
  "tileset",
  "hitbox",
  "hurtbox",
  "collision",
  "kinematics",
  "ik",
  "rigging",
  "skeleton",
  "morph",
  "blendshape",
  "rigidbody",
  "buoyancy",
  "friction",
  "suspension",
  "grip",
  "handling",
  "solver",
  "cloth",
  "simulation",
  "navigation",
  "mesh",
  "geometry",
  "glb",
  "gltf",
  "fbx",
  "uv",
  "atlas",
  "ssr",
  "reflections",
  "audio",
  "sound",
  "sounds",
  "sfx",
  "music",
  "song",
  "track",
  "melody",
  "synthesizer",
  "synth",
  "oscillator",
  "adsr",
  "envelope",
  "stem",
  "crossfader",
  "equalizer",
  "reverb",
  "midi",
  "mp3",
  "wav",
  "ogg",
  "foley",
  "soundtrack",
  "jingle",
  "voice",
  "podcast",
  "cctv",
  "playback",
  "strategy",
  "tactical",
  "middleware",
  "migration",
  "exporter",
  "script",
  "utility",
  "token",
  "refresh"
]);
var STATIC_ASSET_NOUNS = /* @__PURE__ */ new Set([
  "building",
  "tavern",
  "house",
  "castle",
  "tower",
  "bridge",
  "chair",
  "desk",
  "sofa",
  "bed",
  "cabinet",
  "shelf",
  "character",
  "npc",
  "villager",
  "goblin",
  "knight",
  "wizard",
  "portrait",
  "avatar",
  "logo",
  "photograph",
  "photo",
  "document",
  "book",
  "recipe",
  "sandwich",
  "furniture",
  "foliage",
  "terrain",
  "tree",
  "oak",
  "car",
  "truck",
  "ship",
  "boat",
  "cape",
  "skirt",
  "facial",
  "expression",
  "widget",
  "spreadsheet",
  "form",
  "menu"
]);
var VFX_SIGNAL_WORDS = /* @__PURE__ */ new Set([
  "fire",
  "flame",
  "flames",
  "fiery",
  "blaze",
  "ember",
  "embers",
  "cinder",
  "lava",
  "magma",
  "molten",
  "burn",
  "burning",
  "ignite",
  "inferno",
  "pyro",
  "torch",
  "campfire",
  "bonfire",
  "candle",
  "smoke",
  "smoky",
  "smog",
  "fume",
  "ash",
  "soot",
  "puff",
  "plume",
  "exhaust",
  "steam",
  "vapor",
  "vapour",
  "mist",
  "fog",
  "haze",
  "cloud",
  "clouds",
  "spark",
  "sparks",
  "sparkle",
  "sparkles",
  "glint",
  "gleam",
  "shimmer",
  "glitter",
  "twinkle",
  "explosion",
  "explode",
  "blast",
  "burst",
  "boom",
  "detonate",
  "nova",
  "eruption",
  "shockwave",
  "ripple",
  "wave",
  "pulse",
  "pulsing",
  "strobe",
  "flash",
  "flare",
  "glow",
  "glowing",
  "aura",
  "halo",
  "radiant",
  "beam",
  "laser",
  "ray",
  "rays",
  "sunbeam",
  "godray",
  "lightning",
  "thunder",
  "electric",
  "electrical",
  "electricity",
  "volt",
  "arc",
  "arcs",
  "zap",
  "static",
  "plasma",
  "energy",
  "charge",
  "charging",
  "water",
  "splash",
  "splatter",
  "spray",
  "sweat",
  "droplet",
  "droplets",
  "drop",
  "drops",
  "rain",
  "raindrop",
  "drizzle",
  "waterfall",
  "geyser",
  "foam",
  "bubble",
  "bubbles",
  "puddle",
  "ice",
  "icy",
  "frost",
  "frosty",
  "freeze",
  "frozen",
  "snow",
  "snowfall",
  "snowflake",
  "blizzard",
  "hail",
  "icicle",
  "crystal",
  "shard",
  "shards",
  "shatter",
  "shattering",
  "crack",
  "cracks",
  "fissure",
  "splinter",
  "splinters",
  "debris",
  "rubble",
  "rock",
  "rocks",
  "stone",
  "stones",
  "boulder",
  "boulders",
  "dust",
  "sand",
  "grit",
  "dirt",
  "mud",
  "poison",
  "toxic",
  "acid",
  "acidic",
  "venom",
  "venomous",
  "blight",
  "miasma",
  "slime",
  "ooze",
  "goo",
  "blood",
  "bleed",
  "bleeding",
  "gore",
  "heal",
  "healing",
  "regen",
  "holy",
  "blessing",
  "revive",
  "shield",
  "barrier",
  "dome",
  "ward",
  "portal",
  "vortex",
  "swirl",
  "spiral",
  "whirlpool",
  "tornado",
  "cyclone",
  "whirlwind",
  "rift",
  "warp",
  "teleport",
  "blink",
  "dash",
  "slash",
  "swipe",
  "slice",
  "cut",
  "strike",
  "impact",
  "hit",
  "slam",
  "smash",
  "punch",
  "sweep",
  "trail",
  "trails",
  "streak",
  "streaks",
  "ribbon",
  "meteor",
  "comet",
  "fireball",
  "projectile",
  "bolt",
  "missile",
  "rocket",
  "muzzle",
  "thruster",
  "afterburner",
  "jet",
  "wind",
  "gust",
  "breeze",
  "storm",
  "leaf",
  "leaves",
  "petal",
  "petals",
  "confetti",
  "firework",
  "fireworks",
  "mote",
  "motes",
  "firefly",
  "fireflies",
  "magic",
  "magical",
  "arcane",
  "spell",
  "rune",
  "runes",
  "sigil",
  "glyph",
  "curse",
  "cursed",
  "shadow",
  "void",
  "ghost",
  "spectral",
  "soul",
  "spirit",
  "chain",
  "chains",
  "snap",
  "snapping",
  "dissolve",
  "disintegrate",
  "melt",
  "evaporate",
  "aurora",
  "rainbow",
  "glitch",
  "scanline",
  "chromatic",
  "distortion",
  "mirage",
  "vignette",
  "wipe",
  "iris",
  "transition",
  "fade",
  "scorch",
  "crater",
  "orbit",
  "ring",
  "rings",
  "orb",
  "sphere",
  "cone",
  "fountain",
  "shower",
  "cascade"
]);
var AMBIGUOUS_TECH_VFX = /* @__PURE__ */ new Set([
  "wave",
  "drop",
  "drops",
  "fade",
  "ring",
  "rings",
  "bar",
  "chain",
  "chains",
  "cloud",
  "clouds",
  "flash",
  "hit",
  "impact",
  "spark",
  "wind",
  "water",
  "dust",
  "stream",
  "flow",
  "grid",
  "trail",
  "screen",
  "light",
  "glow",
  "shadow",
  "blur",
  "bloom",
  "smoke",
  "fire",
  "pulse",
  "sweep",
  "charge",
  "shield",
  "heal",
  "aura",
  "burst",
  "splash",
  "ice",
  "snow",
  "rain",
  "fog",
  "mist",
  "beam",
  "laser",
  "bolt",
  "arc",
  "orb",
  "slash",
  "crack"
]);
function classifyNone(query) {
  const clean = safeComment(query);
  const ws = fbWords(query);
  const content = ws.filter((w) => !STOP.has(w));
  if (content.length === 0) {
    return { kind: "not_vfx", reason: "not a visual effect; draw directly", code: `// ${clean} (none — not a visual effect; draw directly)` };
  }
  const nonColorContent = content.filter((w) => !COLORS.has(w));
  const hasSimpleCue = content.some((w) => SIMPLE_CUES.has(w));
  const nonSimpleNonColor = nonColorContent.filter((w) => !SIMPLE_CUES.has(w));
  const hasComplexVfx = content.some((w) => VFX_SIGNAL_WORDS.has(w) && !SIMPLE_SHAPE_NOUNS.has(w) && !SIMPLE_CUES.has(w));
  if (nonSimpleNonColor.length >= 1 && nonSimpleNonColor.length <= 2 && nonSimpleNonColor.every((w) => SIMPLE_SHAPE_NOUNS.has(w) || SIMPLE_SHAPE_NOUNS.has(fbStem(w))) && !hasComplexVfx && (hasSimpleCue || content.length <= 2 || nonSimpleNonColor.every((w) => ["dot", "point", "pixel", "circle", "disc", "square", "rect", "rectangle", "line", "box", "oval", "triangle"].includes(fbStem(w))))) {
    return {
      kind: "simple_shape",
      reason: "simple shape; draw directly",
      code: `// ${clean} (none — simple shape; draw directly)`
    };
  }
  const techHits = content.filter((w) => NON_VFX_TECH.has(w) || NON_VFX_TECH.has(fbStem(w)));
  const staticAssetHits = content.filter((w) => STATIC_ASSET_NOUNS.has(w) || STATIC_ASSET_NOUNS.has(fbStem(w)));
  const strongVfxHits = content.filter((w) => VFX_SIGNAL_WORDS.has(w) && !AMBIGUOUS_TECH_VFX.has(w) && !NON_VFX_TECH.has(w));
  const anyVfxHits = content.filter((w) => VFX_SIGNAL_WORDS.has(w) && !NON_VFX_TECH.has(w));
  const head = content[content.length - 1] ?? "";
  const headIsTech = NON_VFX_TECH.has(head) || NON_VFX_TECH.has(fbStem(head));
  const headIsAsset = STATIC_ASSET_NOUNS.has(head) || STATIC_ASSET_NOUNS.has(fbStem(head));
  if (headIsTech && strongVfxHits.length === 0) {
    return { kind: "not_vfx", reason: "not a visual effect; draw directly", code: `// ${clean} (none — not a visual effect; draw directly)` };
  }
  if (techHits.length >= 2 && strongVfxHits.length === 0) {
    return { kind: "not_vfx", reason: "not a visual effect; draw directly", code: `// ${clean} (none — not a visual effect; draw directly)` };
  }
  if (techHits.length >= 1 && anyVfxHits.length === 0) {
    return { kind: "not_vfx", reason: "not a visual effect; draw directly", code: `// ${clean} (none — not a visual effect; draw directly)` };
  }
  if (/\b(?:audio|sound\s+effects?|sfx|music\s+stem|synthesizer|oscillator|netcode|pathfinding|navmesh|heightmap|tileset|tilemap|spreadsheet|database|leaderboard|matchmaking|shader\s+pass|buoyancy|friction|kinematics|morph\s+targets?|cloth\s+simulation|crowd\s+navigation|drop\s+table|loot\s+table|dialogue\s+tree|pause\s+menu|equipment\s+screen|replay\s+(?:inspector|telemetry)|scrubber)\b/i.test(query)) {
    return { kind: "not_vfx", reason: "not a visual effect; draw directly", code: `// ${clean} (none — not a visual effect; draw directly)` };
  }
  if (headIsAsset && anyVfxHits.length === 0) {
    return { kind: "not_vfx", reason: "not a visual effect; draw directly", code: `// ${clean} (none — not a visual effect; draw directly)` };
  }
  if (staticAssetHits.length >= 1 && anyVfxHits.length === 0 && !content.some((w) => COLORS.has(w))) {
    return { kind: "not_vfx", reason: "not a visual effect; draw directly", code: `// ${clean} (none — not a visual effect; draw directly)` };
  }
  if (anyVfxHits.length === 0) {
    return { kind: "not_vfx", reason: "not a visual effect; draw directly", code: `// ${clean} (none — not a visual effect; draw directly)` };
  }
  return null;
}
async function resolveNothingFitsFallback(query) {
  const none = classifyNone(query);
  if (none) {
    return {
      step: "none",
      reason: none.reason,
      code: none.code,
      effectIds: [],
      needsBlocks: false
    };
  }
  const clean = safeComment(query);
  return {
    step: "none",
    reason: "no matching effect; draw directly",
    code: `// ${clean} (none — no matching effect; draw directly)`,
    effectIds: [],
    needsBlocks: false
  };
}
function formatFallbackForBatch(_query, fb) {
  return fb.code;
}

// core/snippet.ts
var RADIUS_PX_COMMENT = "visible radius in pixels; set it to your gameplay radius";
var RADIUS_WORLD_COMMENT = "visible radius in world units; set it to your gameplay radius";
var TARGET_RADIUS_PX_COMMENT = "beam/bolt thickness & burst scale in px (length comes from target)";
var TARGET_RADIUS_WORLD_COMMENT = "beam/bolt thickness & burst scale in world units (length comes from target)";
var DEFAULT_CHAR_HEADER = `// Sized for ~${DEFAULT_CHAR_HEIGHT}px characters (1280x720); pass char=<px> to match yours`;
var DEFAULT_CHAR_HEADER_3D = `// Sized for ~${DEFAULT_CHAR_HEIGHT_3D}u characters (char=${DEFAULT_CHAR_HEIGHT}); pass char=<px> to scale`;
var DIRECTED_CATEGORIES = /* @__PURE__ */ new Set([
  "slash",
  "projectile",
  "impact",
  "dash",
  "beam",
  "muzzle"
]);
var CONTINUOUS_TIMINGS = /* @__PURE__ */ new Set([
  "loop",
  "sustained",
  "reactive"
]);
var MATERIAL_ELEMENTS = [
  "fire",
  "ice",
  "poison",
  "lightning",
  "water",
  "blood"
];
var KNOWN_PLAY_AND_STYLE_KEYS = /* @__PURE__ */ new Set([
  "x",
  "y",
  "z",
  "seed",
  "rotation",
  "direction",
  "target",
  "text",
  "hold",
  "offset",
  "anchor",
  "follow",
  "onEnd",
  "onSignal",
  "shared",
  "element",
  "theme",
  "colors",
  "hue",
  "saturation",
  "brightness",
  "backdrop",
  "edge",
  "outline",
  "pixel",
  "fps",
  "chunk",
  "solid",
  "font",
  "shapes",
  "blend",
  "scale",
  "radiusPx",
  "radius",
  "stretch",
  "mirror",
  "spin",
  "order",
  "clip",
  "depthLayout",
  "intensity",
  "level",
  "speed",
  "delay",
  "reverse",
  "repeat",
  "opacity",
  "glow",
  "density",
  "particleSize",
  "gravity",
  "wind",
  "lift",
  "jitter",
  "floor",
  "volume",
  "pitch",
  "sounds",
  "shake",
  "zoom",
  "hitstop",
  "flash",
  "flashMax",
  "light",
  "reduced",
  "variant",
  "parts",
  "objects",
  "params",
  "vary"
]);
var DIRECT_MATERIAL_CATS = new Set(MATERIAL_ELEMENTS);
var NATURAL_ELEMENT_COLORS = {
  fire: ["#ff9a1f", "#ff4b14", "#ffd23f"],
  ice: ["#8fe6ff", "#3b9dff", "#d5f7ff"],
  poison: ["#a8f02a", "#7a2fd0", "#d8ff5a"],
  lightning: ["#c9b8ff", "#7d5cff", "#fff07a"],
  water: ["#2a8cff", "#1347c8", "#3fe8d8"],
  blood: ["#d8102e", "#7a0012", "#ff3a50"]
};
var ENGINE_ALIASES = {
  canvas2d: "canvas2d",
  canvas: "canvas2d",
  "2d": "canvas2d",
  webgl: "webgl",
  webgl2: "webgl",
  three: "three",
  threejs: "three",
  "3d": "three",
  phaser: "phaser",
  phaser3: "phaser",
  phaser4: "phaser",
  pixi: "pixi",
  pixijs: "pixi",
  overlay: "overlay"
};
var ID_RE = /^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/;
var SCORE_CURRENCY_QUERY_RE = /\b(?:score|scores|scoring|point|points|pts|coin|coins|currency|cash|money|credit|credits|bounty|earnings?|payout|fare|jackpot|deposit|bank(?:ed|ing)?|xp|exp)\b/i;
var CURRENCY_NOUN_RE = /\b(?:gold|silver|gem|gems|jewel|jewels|treasure|loot)\b/i;
var PICKUP_ACTION_RE = /\b(?:pickup|pick\s*up|collect\w*|gain|drop|grab|pop\s*up|popup|float\w*|number|reward|counter|earn\w*)\b/i;
var DAMAGE_QUERY_RE = /\b(?:damage|dmg|crit|critical|hurt|wound|hp\s*loss|hit\s*number|minus)\b/i;
var HEAL_NUMBER_QUERY_RE = /\b(?:heal|healing|hp|health|restore|regen)\b/i;
var DAMAGE_EFFECT_RE = /\b(?:damage|critical-hit|minus-sign)\b/i;
var SCORE_CURRENCY_EFFECT_RE = /\b(?:coin|score|earnings|fare)\b/i;
var NON_SCORE_TEXT_EFFECT_RE = /\b(?:level-up|extra-life|achievement|game-over|countdown|miss-word|finish-slam|stage-banner|title-reveal|boss-fights|insert-coin|notification|waypoint|error|combo)\b/i;
var EXPLICIT_ONE_SHOT_QUERY_RE = /\b(?:brief|short|quick|momentary|one-?shot|oneshot|single\s+pulse|single\s+burst)\b/i;
var EXPLICIT_CONTINUOUS_QUERY_RE = /\b(?:loop|looping|loops|continuous|continuously|persistent|persisting|sustained|sustain|ongoing|ambient|forever|endless|infinite|steady|constant|idle|aura|auras|weather|rain|snow|snowfall|fog|mist|storm|blizzard|drizzle|cloud|clouds|dome|bubble|field|patch|burning|campfire|torch|candle|candles|fireplace|thruster|afterburner|jetpack|exhaust|vortex|beacon|waypoint|orbit|orbiting|hovering|floating|drifting|zone|barrier|beam|laser|channel|channeling|channelling|prompt|prompts)\b/i;
var BRIEF_USE_QUERY_RE = /\b(?:pulse|pulsing|burst|bursting|flash|flashing|pop|popping|ping|blip|wave|ripple|shockwave|blast|bang|boom|explode|explosion|detonate|strike|hit|impact|slam|slash|swipe|splash|splatter|poof|puff|sparks?|flare|victory|win|won|celebration|celebrate|fanfare|fireworks?|level\s*-?\s*up|levelup|rank\s*-?\s*up|upgrade|upgraded|built|construction|spawn|spawned|death|die|died|kill|killed|destroyed|pickup|pick\s*up|collect\w*|reward|unlock\w*|achievement|break|breaks|shatter\w*|trigger\w*|cast|release|teleport|blink|warp|dash|jump|land|landing|revive|respawn|cleanse|purify|confirm|alert)\b/i;
var SIGNAL_REQUEST_RE = /\b(?:onSignal|on\s+signal|signal\s+callback|callback|callbacks|when\s+(?:it\s+|screen\s+is\s+)?(?:covers?|covered|hits?|impacts?|lands?|peaks?|opens?|closes?|finishes?|triggers?)|react\s+to\s+(?:the\s+|a\s+)?(?:moment|signal|impact|cover|phase|trigger)|swap\s+(?:scenes?|screens?|characters?|sprites?)\s+(?:when|on)|notify\s+(?:when|on)|hook\s+(?:when|on)|moment\s+callback|transition\s+callback)\b/i;
var QUERY_COLOR_RE = /(?:^|[\s,(])(?:#(?:[0-9a-f]{3}|[0-9a-f]{6})\b|(?:red|crimson|scarlet|ruby|orange|amber|gold|golden|yellow|green|emerald|jade|mint|lime|cyan|teal|aqua|turquoise|blue|azure|sapphire|navy|indigo|cobalt|purple|violet|lavender|magenta|pink|rose|white|ivory|silver|grey|gray|brown|sepia|black|rainbow|prismatic)\b)/i;
var NON_NATURAL_HUE = {
  fire: /\b(?:blue|cyan|teal|aqua|green|emerald|lime|toxic|poison|purple|violet|magenta|pink|ice|frost|snow|shadow|void|arcane|ghost|spectral|witch|neon|rainbow|prismatic)\b/i,
  ice: /\b(?:red|crimson|scarlet|orange|amber|gold|golden|yellow|green|emerald|lime|toxic|poison|fire|flame|lava|purple|violet|magenta|pink|rainbow|prismatic|black|shadow|void)\b/i,
  poison: /\b(?:blue|cyan|red|crimson|orange|gold|golden|amber|pink|white|ice|frost|fire|holy)\b/i,
  lightning: /\b(?:green|emerald|red|crimson|orange|pink|black|shadow|blood|poison|toxic|fire|ice)\b/i,
  water: /\b(?:red|crimson|blood|lava|fire|flame|orange|yellow|gold|golden|green|toxic|poison|acid|purple|violet|magenta|pink|ink|oil|mud|tar|black|rainbow|prismatic)\b/i,
  blood: /\b(?:blue|cyan|green|yellow|gold|golden|purple|violet|pink|white|rainbow|ink|paint|dye)\b/i
};
var BLOOD_RE = /\b(?:blood|bloody|bloodstain\w*|bloodshed|arterial|viscera|hemorrhage)\b/i;
var GORE_RE = /\b(?:gore|gory)\b/i;
var BLEED_RE = /\bbleed(?:ing)?\b/i;
var BLEED_EXCLUDE_RE = /\b(?:ink|paint|dye|seam|postmark|speech|text|colou?r|light|edge|halo|print|paper|book|page)\b/i;
var POISON_RE = /\b(?:poison|poisonous|toxic|toxin|venom|venomous|acid|acidic|blight|plague|miasma|noxious|corrosive|biohazard)\b/i;
var FIRE_RE = /\b(?:fire|fires|fiery|flame|flames|flaming|blaze|blazing|ember|embers|lava|magma|inferno|meteor|meteorite|fireball|burning|burn|flamethrower|campfire|bonfire|torch|candle|candles|napalm|pyro|incinerat\w*|cinder|cinders|molten|volcanic|hearth|brazier|wildfire|furnace|combustion|ignition|ignite|igniting)\b/i;
var FIRE_USE_CATS = /* @__PURE__ */ new Set(["explosion", "cosmic", "debuff", "projectile"]);
var FIRE_USE_RE = /\b(?:fireball|burning\s+meteor|fiery\s+blast|molten\s+lava|tongues\s+of\s+flame|sheets?\s+of\s+flame)\b/i;
var ICE_RE = /\b(?:ice|icy|frost|frosty|frosted|frozen|freeze|freezing|snow|snowy|snowfall|snowflake|snowflakes|blizzard|glacier|glacial|icicle|icicles|hail|hailstone|sleet|rime|cryo|permafrost|subzero|frostbite)\b/i;
var LIGHTNING_RE = /\b(?:lightning|thunder|thunderbolt|thunderstorm|electric|electrical|electricity|electrocut\w*|voltage|volts?|tesla|taser)\b/i;
var WATER_RE = /\b(?:water|waters|watery|waterfall|raindrop|raindrops|drizzle|downpour|puddle|puddles|tsunami|ocean|oceans|river|rivers|geyser|aquatic|hydro|seawater|tidal|whirlpool|underwater|submerged|drench\w*|monsoon|deluge|surf)\b/i;
var FOUNTAIN_RE = /\bfountains?\b/i;
var FOUNTAIN_EXCLUDE_RE = /\b(?:spark|sparks|light|fire|flame|lava|gold|coin|confetti|blood|slime|acid|poison|magic|arcane|star|stars)\b/i;
var SPLASH_RE = /\bsplash(?:ing|es)?\b/i;
var SPLASH_EXCLUDE_RE = /\b(?:paint|ink|blood|lava|crystal|spark|colou?r|acid|poison|slime|mud|oil|gold|neon|magic|wax)\b/i;
var RAIN_RE = /\brain(?:y|ing)?\b/i;
var RAIN_EXCLUDE_RE = /\b(?:debris|spark|arrow|ash|ember|meteor|acid|petal|gold|coin|star|fire|blood|confetti|laser|bullet|bomb|rock|stone|shard|gem|leaf|leaves|candy|flower)\b/i;
var RESERVED_HANDLES = new Set(
  "break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof let new null return static super switch this throw true try typeof var void while with yield await arguments eval host fx x y z tx ty tz rotation value name canvas ctx scene camera app THREE OpenVFX vfxTheme".split(" ")
);
var safeJsString = (s) => String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r/g, "\\r").replace(/\n/g, "\\n").replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
var safeJson = (v) => JSON.stringify(v).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
var jsKey = (k) => /^[A-Za-z_$][\w$]*$/.test(k) ? k : safeJson(k);
var worldDirection = (angle) => [
  Number(Math.cos(angle).toFixed(6)),
  -Number(Math.sin(angle).toFixed(6)),
  0
];
function normalizeSnippetEngine(raw) {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase().replace(/[\s._-]+/g, "");
  return Object.hasOwn(ENGINE_ALIASES, key) ? ENGINE_ALIASES[key] : null;
}
function naturalElement(record) {
  if (!record || typeof record.id !== "string" || !record.id) return null;
  const dot = record.id.indexOf(".");
  const cat = (record.category || (dot > 0 ? record.id.slice(0, dot) : "")).toLowerCase();
  const slug = (dot > 0 ? record.id.slice(dot + 1) : record.id).replace(/-/g, " ");
  const title = typeof record.title === "string" ? record.title : "";
  const slugTitle = `${slug} ${title}`;
  if (DIRECT_MATERIAL_CATS.has(cat)) {
    return cat;
  }
  const ok = (el) => !NON_NATURAL_HUE[el].test(slug);
  if ((BLOOD_RE.test(slugTitle) || GORE_RE.test(slugTitle) && !/\bglobe\b/i.test(slugTitle) || BLEED_RE.test(slugTitle) && !BLEED_EXCLUDE_RE.test(slugTitle)) && ok("blood")) return "blood";
  if (POISON_RE.test(slugTitle) && ok("poison")) return "poison";
  if ((FIRE_RE.test(slugTitle) || record.kind === "flame") && ok("fire")) return "fire";
  if (ICE_RE.test(slugTitle) && ok("ice")) return "ice";
  if (LIGHTNING_RE.test(slugTitle) && ok("lightning")) return "lightning";
  if (!/watercolou?r/i.test(slugTitle) && ok("water")) {
    if (WATER_RE.test(slugTitle)) return "water";
    if (FOUNTAIN_RE.test(slugTitle) && !FOUNTAIN_EXCLUDE_RE.test(slugTitle)) return "water";
    if (SPLASH_RE.test(slugTitle) && !SPLASH_EXCLUDE_RE.test(slugTitle)) return "water";
    if (RAIN_RE.test(slugTitle) && !RAIN_EXCLUDE_RE.test(slugTitle)) return "water";
  }
  if (FIRE_USE_CATS.has(cat) && FIRE_USE_RE.test(String(record.use ?? "")) && ok("fire")) return "fire";
  return null;
}
function variantSetsColors(record, variantName) {
  if (typeof variantName !== "string" || !Array.isArray(record?.variants)) return false;
  const hit = record.variants.find((v) => v?.name === variantName);
  return Boolean(hit?.style && (hit.style.colors !== void 0 || hit.style.element !== void 0));
}
function queryGivesColor(query) {
  if (typeof query !== "string") return false;
  const q = query.trim();
  if (!q || ID_RE.test(q)) return false;
  return QUERY_COLOR_RE.test(q);
}
function resolveNaturalElement(record, options, query) {
  if (options && typeof options === "object") {
    if ("element" in options && options.element !== void 0) return null;
    if (options.colors !== void 0) return null;
    if (variantSetsColors(record, options.variant)) return null;
  }
  if (queryGivesColor(query)) return null;
  return naturalElement(record);
}
function wantsSignalCallback(query) {
  if (typeof query !== "string") return false;
  const q = query.trim();
  if (!q || ID_RE.test(q)) return false;
  return SIGNAL_REQUEST_RE.test(q);
}
function signalCallbackCode(record) {
  const first = Array.isArray(record?.signals) ? record.signals[0]?.name : void 0;
  if (typeof first !== "string" || !first) return null;
  const comment = first === "covered" ? "swap scene here" : `react to '${safeJsString(first)}'`;
  return `onSignal: (name) => { if (name === '${safeJsString(first)}') { /* ${comment} */ } }`;
}
function isScoreCurrencyQuery(query) {
  if (typeof query !== "string" || !query.trim()) return false;
  return SCORE_CURRENCY_QUERY_RE.test(query) || CURRENCY_NOUN_RE.test(query) && PICKUP_ACTION_RE.test(query);
}
function resolveSnippetText(record, query) {
  const id = String(record?.id ?? "");
  const title = String(record?.title ?? "");
  const events = Array.isArray(record?.events) ? record.events : [];
  const q = typeof query === "string" ? query.trim() : "";
  const exactId = q !== "" && ID_RE.test(q);
  const meta = `${id} ${title}`;
  if (DAMAGE_EFFECT_RE.test(meta)) {
    if (q && !exactId && HEAL_NUMBER_QUERY_RE.test(q) && !DAMAGE_QUERY_RE.test(q)) return "+25";
    return "-25";
  }
  if (/\bcombo-counter\b/i.test(id)) return "12";
  const isScoreEffect = !NON_SCORE_TEXT_EFFECT_RE.test(id) && (events.includes("pickup.coin") || events.includes("score.gain") || SCORE_CURRENCY_EFFECT_RE.test(meta));
  if (isScoreEffect) {
    if (!q || exactId || isScoreCurrencyQuery(q)) return "+25";
    return null;
  }
  if (q && !exactId && !NON_SCORE_TEXT_EFFECT_RE.test(id) && isScoreCurrencyQuery(q)) {
    return "+25";
  }
  return null;
}
function isBriefQuery(query) {
  if (typeof query !== "string") return false;
  const q = query.trim();
  if (!q || ID_RE.test(q)) return false;
  if (EXPLICIT_ONE_SHOT_QUERY_RE.test(q)) return true;
  if (EXPLICIT_CONTINUOUS_QUERY_RE.test(q)) return false;
  return BRIEF_USE_QUERY_RE.test(q);
}
function briefHoldSeconds(record) {
  const dur = Number(record?.duration);
  if (!Number.isFinite(dur) || dur <= 0) return 0.8;
  return Number(Math.min(1.5, Math.max(0.8, Math.round(dur * 0.6 * 10) / 10)).toFixed(1));
}
function timingNote(timing) {
  if (timing === "loop") return "loops until stopped";
  if (timing === "sustained") return "sustained until stopped";
  if (timing === "reactive") return "reactive: loops until stopped";
  return "when it should end";
}
function stopNoteBody(handleName, timing) {
  const prefix = timing === "loop" ? "loops: " : timing === "sustained" ? "sustained: " : timing === "reactive" ? "reactive: " : "";
  return `${prefix}call ${handleName}.stop() later when it ends`;
}
function stopComment(handleName, timing) {
  return `// ${stopNoteBody(handleName, timing)}`;
}
function handleVarName(effectId, used = /* @__PURE__ */ new Set()) {
  const [cat = "fx", rawName = ""] = String(effectId ?? "").split(".");
  const nameParts = rawName.split("-").filter(Boolean);
  const parts = nameParts.length >= 2 && !/^\d/.test(nameParts[0]) ? nameParts : [cat, ...nameParts].filter(Boolean);
  let base = parts.map((p, i) => i === 0 ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join("").replace(/[^A-Za-z0-9_$]/g, "");
  if (!base || !/^[A-Za-z_$]/.test(base)) base = `fx${base.charAt(0).toUpperCase()}${base.slice(1)}`;
  if (RESERVED_HANDLES.has(base)) base = `${base}Fx`;
  let candidate = base;
  let n = 2;
  while (used.has(candidate) || RESERVED_HANDLES.has(candidate)) {
    candidate = `${base}${n++}`;
  }
  used.add(candidate);
  return candidate;
}
function renameHandle(code, varName) {
  if (!varName || varName === "handle") return code;
  return String(code).replace(/^const handle = /m, () => `const ${varName} = `).replace(/^handle\./gm, () => `${varName}.`).replace(/(\/\/[^\n]*)\bhandle\.stop\(\)/g, (_, pre) => `${pre}${varName}.stop()`);
}
function formatRefValue(kind, id, style) {
  if (style === "opengames") return `'${safeJsString(id)}'`;
  if (style === "module") return /^[a-z][a-z0-9]*$/i.test(id) ? id : `'${safeJsString(id)}'`;
  return /^[a-z][a-z0-9]*$/i.test(id) ? `OpenVFX.${id}` : `OpenVFX.${kind === "theme" ? "ALL_THEMES" : "ELEMENTS"}.find((t) => t.id === '${safeJsString(id)}')`;
}
function hoistBareParams(record, opts) {
  const paramSpecs = record?.params;
  if (!paramSpecs || Array.isArray(paramSpecs) || typeof paramSpecs !== "object") return;
  let paramsObj = opts.params && typeof opts.params === "object" && !Array.isArray(opts.params) ? { ...opts.params } : null;
  let hoisted = false;
  for (const k of Object.keys(opts)) {
    if (KNOWN_PLAY_AND_STYLE_KEYS.has(k)) continue;
    if (!Object.hasOwn(paramSpecs, k)) continue;
    const val = opts[k];
    if (typeof val !== "number" || !Number.isFinite(val)) continue;
    paramsObj ??= {};
    if (!Object.hasOwn(paramsObj, k)) paramsObj[k] = val;
    delete opts[k];
    hoisted = true;
  }
  if (hoisted && paramsObj) opts.params = paramsObj;
}
function formatParamsLiteral(obj) {
  const entries = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === void 0) continue;
    entries.push(`${jsKey(k)}: ${safeJson(v)}`);
  }
  return entries.length > 0 ? `{ ${entries.join(", ")} }` : null;
}
function formatOptionEntries(opts, style, quoteStrings) {
  const out = [];
  for (const [k, v] of Object.entries(opts)) {
    if (v === void 0 || k === "x" || k === "y" || k === "z") continue;
    if ((k === "theme" || k === "element") && v === null) continue;
    if (k === "params" && v && typeof v === "object" && !Array.isArray(v)) {
      const lit = formatParamsLiteral(v);
      if (lit) out.push(`params: ${lit}`);
    } else if ((k === "theme" || k === "element") && typeof v === "string") {
      out.push(`${k}: ${formatRefValue(k, v, style)}`);
    } else if (quoteStrings === "single" && typeof v === "string") {
      out.push(`${jsKey(k)}: '${safeJsString(v)}'`);
    } else {
      out.push(`${jsKey(k)}: ${safeJson(v)}`);
    }
  }
  return out;
}
function categoryOf(record) {
  if (record?.category) return record.category;
  const id = String(record?.id ?? "");
  const dot = id.indexOf(".");
  return dot > 0 ? id.slice(0, dot) : "";
}
function numericParamsOf(opts) {
  if (!opts.params || typeof opts.params !== "object" || Array.isArray(opts.params)) return void 0;
  const entries = Object.entries(opts.params).filter((kv) => typeof kv[1] === "number" && Number.isFinite(kv[1]));
  return entries.length > 0 ? Object.fromEntries(entries) : void 0;
}
function radiusCommentFor(option, isTarget = false) {
  if (option === "radiusPx") return isTarget ? TARGET_RADIUS_PX_COMMENT : RADIUS_PX_COMMENT;
  if (option === "radius") return isTarget ? TARGET_RADIUS_WORLD_COMMENT : RADIUS_WORLD_COMMENT;
  return null;
}
function applyWorldSize(record, opts, engine, query, char) {
  if (opts.radiusPx !== void 0) return "radiusPx";
  if (opts.radius !== void 0) return "radius";
  if (!record) return null;
  const trimmedQuery = typeof query === "string" ? query.trim() : "";
  const isExactIdQuery = Boolean(trimmedQuery && ID_RE.test(trimmedQuery));
  const hasNumericScale = typeof opts.scale === "number" && Number.isFinite(opts.scale) && opts.scale > 0;
  if (opts.scale !== void 0 && !(hasNumericScale && trimmedQuery && !isExactIdQuery)) {
    return null;
  }
  const variant = typeof opts.variant === "string" ? opts.variant : void 0;
  const params = numericParamsOf(opts);
  const hintOpts = {
    ...char !== void 0 ? { char } : {},
    variant,
    params
  };
  const areaHint = areaRadiusHint(trimmedQuery, record, engine, hintOpts);
  if (!areaHint) return null;
  if (hasNumericScale && trimmedQuery && !isExactIdQuery) {
    const scale = opts.scale;
    const baseHint = areaRadiusHint("", record, engine, hintOpts);
    const explicitInQuery = baseHint !== null && areaHint.value !== baseHint.value;
    if (explicitInQuery) {
      opts[areaHint.option] = areaHint.value;
    } else {
      const baseExt = typeof record.extent === "number" && record.extent > 0 ? record.extent : void 0;
      const effExt = baseExt ? effectiveExtent(record, { variant, params, includeVariantScale: true }) : void 0;
      const varFactor = baseExt && effExt ? effExt / baseExt : 1;
      let extraScale = scale;
      if (varFactor > 1.15 && scale > 1) extraScale = Math.max(1, scale / varFactor);
      else if (varFactor < 0.85 && scale < 1) extraScale = Math.min(1, scale / varFactor);
      const isBoss = Array.isArray(record.events) && record.events.includes("death.boss");
      if (isBoss && extraScale > 1) extraScale = Math.min(1.15, extraScale);
      const raw = areaHint.value * extraScale;
      opts[areaHint.option] = areaHint.option === "radius" ? Math.max(0.1, Number(raw.toFixed(2))) : Math.max(1, Math.round(raw));
    }
    delete opts.scale;
    return areaHint.option;
  }
  opts[areaHint.option] = areaHint.value;
  return areaHint.option;
}
function buildPlayCode(record, options = {}, config = {}) {
  const {
    engine,
    char,
    handleName = "handle",
    query,
    callee = "fx.play",
    style = "classic",
    position,
    targetExpr,
    defaultRotation,
    directedRotation = true,
    briefHold,
    includeInputs = true,
    quoteStrings = "json"
  } = config;
  const three = normalizeSnippetEngine(engine) === "three";
  const timing = record?.timing;
  const isContinuous = Boolean(timing && CONTINUOUS_TIMINGS.has(timing));
  const inputs = includeInputs && Array.isArray(record?.inputs) ? record.inputs.filter((n) => typeof n === "string" && n.length > 0) : [];
  const hasLiveSet = inputs.length > 0;
  const opts = options && typeof options === "object" ? { ...options } : {};
  hoistBareParams(record, opts);
  const hasExplicitHold = typeof opts.hold === "number" && Number.isFinite(opts.hold) && opts.hold > 0;
  const useBriefHold = briefHold === false ? false : isContinuous && !hasLiveSet && (hasExplicitHold || briefHold === true || isBriefQuery(query));
  if (useBriefHold && !hasExplicitHold) {
    opts.hold = briefHoldSeconds(record);
  }
  const needsHandle = !useBriefHold && (hasLiveSet || isContinuous);
  let numericRotationConverted = false;
  if (three && typeof opts.rotation === "number") {
    opts.direction = worldDirection(opts.rotation);
    delete opts.rotation;
    numericRotationConverted = true;
  }
  const fields = [position ?? (three ? "x, y, z" : "x, y")];
  const directed = directedRotation && DIRECTED_CATEGORIES.has(categoryOf(record));
  if ("rotation" in opts && opts.rotation !== void 0) {
    fields.push(`rotation: ${safeJson(opts.rotation)}`);
    delete opts.rotation;
  } else if (numericRotationConverted && "direction" in opts && opts.direction !== void 0) {
    fields.push(`direction: ${safeJson(opts.direction)}`);
    delete opts.direction;
  } else if (directed && opts.direction === void 0) {
    fields.push(defaultRotation !== void 0 ? `rotation: ${safeJson(defaultRotation)}` : "rotation");
  } else if (defaultRotation !== void 0 && !record?.target && opts.direction === void 0) {
    fields.push(`rotation: ${safeJson(defaultRotation)}`);
  }
  let hasTarget = Boolean(record?.target);
  if ("target" in opts && opts.target !== void 0) {
    fields.push(`target: ${safeJson(opts.target)}`);
    delete opts.target;
    hasTarget = true;
  } else if (record?.target) {
    fields.push(`target: ${targetExpr ?? (three ? "[tx, ty, tz]" : "[tx, ty]")}`);
  }
  if ("text" in opts && opts.text !== void 0) {
    fields.push(`text: ${quoteStrings === "single" && typeof opts.text === "string" ? `'${safeJsString(opts.text)}'` : safeJson(opts.text)}`);
    delete opts.text;
  } else if (Array.isArray(record?.needs) && record.needs.includes("text")) {
    const defaultText = resolveSnippetText(record, query);
    if (defaultText !== null) fields.push(`text: '${safeJsString(defaultText)}'`);
  }
  const natural = resolveNaturalElement(record, opts, query);
  if (natural) {
    if (record?.elemental === true || categoryOf(record) === natural) opts.element = natural;
    else if (opts.colors === void 0) opts.colors = [...NATURAL_ELEMENT_COLORS[natural]];
  }
  const emittedRadius = applyWorldSize(record, opts, engine, query, char);
  fields.push(...formatOptionEntries(opts, style, quoteStrings));
  if (wantsSignalCallback(query) && !("onSignal" in opts)) {
    const sig = signalCallbackCode(record);
    if (sig) fields.push(sig);
  }
  const playLine = `${needsHandle ? `const ${handleName} = ` : ""}${callee}('${safeJsString(record?.id ?? "")}', { ${fields.join(", ")} });`;
  const out = [playLine];
  if (!useBriefHold) {
    for (const input of inputs) {
      out.push(`${handleName}.set('${safeJsString(input)}', value);`);
    }
  }
  const sizeNote = radiusCommentFor(emittedRadius, hasTarget);
  if (useBriefHold) {
    const parts = [...sizeNote ? [sizeNote] : [], "auto-stops after hold; do not call .stop()"];
    out[0] = `${out[0]} // ${parts.join("; ")}`;
  } else if (needsHandle) {
    if (out.length === 1) {
      const parts = [...sizeNote ? [sizeNote] : [], stopNoteBody(handleName, timing)];
      out[0] = `${out[0]} // ${parts.join("; ")}`;
    } else {
      if (sizeNote) out[0] = `${out[0]} // ${sizeNote}`;
      out.push(stopComment(handleName, timing));
    }
  } else if (sizeNote) {
    out[0] = `${out[0]} // ${sizeNote}`;
  }
  return out.join("\n");
}
function buildMatchCode(match, records, config = {}) {
  const { engine, char, handleName = "handle", query, style = "classic", quoteStrings = "json", fallback } = config;
  const steps = Array.isArray(match?.steps) ? match.steps : [];
  if (steps.length <= 1) {
    const rec = records?.[0];
    if (rec) return buildPlayCode(rec, match.options, config);
    return fallback ? fallback() : "";
  }
  const three = normalizeSnippetEngine(engine) === "three";
  const place = three ? ["x", "y", "z"] : ["x", "y"];
  const anyTarget = Boolean(match.target) || (records ?? []).some((r) => Boolean(r?.target));
  if (anyTarget) {
    const angle = typeof match.options?.rotation === "number" ? match.options.rotation : 0;
    const [dx, dy] = three ? worldDirection(angle) : [Math.round(120 * Math.cos(angle)), Math.round(120 * Math.sin(angle))];
    const shift = (d) => d ? ` ${d > 0 ? "+" : "-"} ${Math.abs(d)}` : "";
    const units = three ? 3 : 1;
    place.push(`target: [x${shift(dx * units)}, y${shift(dy * units)}${three ? ", z" : ""}]`);
  }
  const setLines = [];
  let emittedRadius = null;
  const stepParts = steps.map((s, i) => {
    const rec = records?.[i];
    const stepQuery = s.q ?? query;
    const opts = s.options && typeof s.options === "object" ? { ...s.options } : {};
    hoistBareParams(rec, opts);
    if (three && typeof opts.rotation === "number") {
      opts.direction = worldDirection(opts.rotation);
      delete opts.rotation;
    }
    const fields = [`effect: '${safeJsString(s.effect)}'`];
    if (three && !match.chain && s.q && s.placement !== "screen") {
      fields.push(s.at === "target" ? "x: x + 3" : "x", s.placement === "floor" ? "y: 0" : "y", "z");
    }
    if (DIRECTED_CATEGORIES.has(categoryOf(rec)) && opts.rotation === void 0 && opts.direction === void 0) {
      fields.push("rotation");
    }
    if (Array.isArray(rec?.needs) && rec.needs.includes("text") && opts.text === void 0) {
      const defaultText = resolveSnippetText(rec, stepQuery);
      if (defaultText !== null) fields.push(`text: '${safeJsString(defaultText)}'`);
    }
    const natural = resolveNaturalElement(rec, opts, stepQuery);
    if (natural) {
      if (rec?.elemental === true || categoryOf(rec) === natural) opts.element = natural;
      else if (opts.colors === void 0) opts.colors = [...NATURAL_ELEMENT_COLORS[natural]];
    }
    const stepRadius = applyWorldSize(rec, opts, engine, stepQuery, char);
    if (stepRadius && !emittedRadius) emittedRadius = stepRadius;
    fields.push(...formatOptionEntries(opts, style, quoteStrings));
    if (wantsSignalCallback(stepQuery) && opts.onSignal === void 0) {
      const sig = signalCallbackCode(rec);
      if (sig) fields.push(sig);
    }
    if (match.chain && s.after !== void 0 && s.after !== "end") {
      fields.push(`after: ${safeJson(s.after)}`);
    }
    if (Array.isArray(rec?.inputs)) {
      for (const input of rec.inputs) {
        if (typeof input === "string" && input.length > 0) {
          setLines.push(`${handleName}.set('${safeJsString(input)}', value);`);
        }
      }
    }
    return `{ ${fields.join(", ")} }`;
  });
  const continuousRec = match.chain ? records?.[records.length - 1] : (records ?? []).find((r) => Boolean(r?.timing && CONTINUOUS_TIMINGS.has(r.timing)));
  const effectiveTiming = continuousRec?.timing ?? match.timing;
  const isContinuous = Boolean(effectiveTiming && CONTINUOUS_TIMINGS.has(effectiveTiming));
  const useBriefHold = isContinuous && setLines.length === 0 && isBriefQuery(query);
  if (useBriefHold) {
    place.push(`hold: ${briefHoldSeconds(continuousRec)}`);
  }
  const needsHandle = !useBriefHold && (isContinuous || setLines.length > 0);
  const call = `fx.${match.chain ? "sequence" : "compose"}([${stepParts.join(", ")}], { ${place.join(", ")} });`;
  const sizeNote = radiusCommentFor(emittedRadius, anyTarget);
  if (useBriefHold) {
    const parts = [...sizeNote ? [sizeNote] : [], "auto-stops after hold; do not call .stop()"];
    return `${call} // ${parts.join("; ")}`;
  }
  if (!needsHandle) {
    return sizeNote ? `${call} // ${sizeNote}` : call;
  }
  if (!setLines.length) {
    const parts = [...sizeNote ? [sizeNote] : [], stopNoteBody(handleName, effectiveTiming)];
    return `const ${handleName} = ${call} // ${parts.join("; ")}`;
  }
  return [
    `const ${handleName} = ${call}${sizeNote ? ` // ${sizeNote}` : ""}`,
    ...setLines,
    stopComment(handleName, effectiveTiming)
  ].join("\n");
}
  return { DEFAULT_CHAR_HEADER, DEFAULT_CHAR_HEADER_3D, DEFAULT_CHAR_HEIGHT, MAX_CHAR_HEIGHT, MIN_CHAR_HEIGHT, RADIUS_PX_COMMENT, RADIUS_WORLD_COMMENT, TARGET_RADIUS_PX_COMMENT, TARGET_RADIUS_WORLD_COMMENT, areaRadiusHint, buildMatchCode, buildPlayCode, classifyNone, formatFallbackForBatch, isValidCharHeight, isWholeScreenEffect, resolveNaturalElement, resolveNothingFitsFallback, sizeRelOf };
})();
// ---- end of the copy of core/snippet.ts ----

/**
 * Rank effects for a query (core/find.ts): most query words matched first, then the strongest matches, then the
 * effect whose id says the least else, so "coin" gives pickup.coin before death.coin-burst however many effects there
 * are. Here a word also scores against longer words it begins ("expl" finds explosions).
 */
export function search(index, query, limit = 10, lang = undefined) {
  return searchRows(index, rank(index.effects, query, { limit, lang, themes: index.themes ?? [] }));
}

function searchRows(index, matches) {
  const byId = new Map(index.effects.map((e) => [e.id, e]));
  return matches.filter((m) => m.kind === 'effect').map((m) => byId.get(m.id)).filter(Boolean);
}

export { rank, findIndexed, buildIndex, splitIndex, splitQuery, playCode, buildPlayCode, buildMatchCode, EFFECT_CAP };

// The mirror shares its parent registry's text. Never resolve a URL or path from a manifest field.
async function readPhraseFile(src, index, code) {
  const spec = index.phrases.files[code];
  if (!Object.hasOwn(LOCAL_STOP, code) || !HEX.test(spec?.sha256) || !Number.isSafeInteger(spec?.bytes) || spec.bytes < 1 || spec.bytes > MAX_JSON) {
    throw new Fail(`Invalid phrase file metadata for ${code}`);
  }
  const source = index.language !== PLAIN ? src : src.mirrorOf ?? (src.url ? urlSource(new URL('../', src.url).href) : dirSource(dirname(src.metaRoot)));
  const path = `phrases/${code}.json`;
  const { bytes, value } = await metaJson(source, path);
  if (bytes.length !== spec.bytes || sha256(bytes) !== spec.sha256) throw new Fail(`${path} does not match index.json`);
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.entries(value).some(([id, list]) =>
    !ID.test(id) || !Array.isArray(list) || !list.length || list.length > 8 || list.some((s) => typeof s !== 'string' || !s.trim()))) {
    throw new Fail(`Invalid effect phrases in ${path}`);
  }
  return value;
}

function addPhrases(rows, code, phrases) {
  for (const row of rows) if (Object.hasOwn(phrases, row.id)) row.find[code] = phrases[row.id];
}
const copyRows = (index) => index.effects.map((e) => ({ ...e, find: { ...e.find } }));

/** Attach all languages once before synchronous search() or rank(). A new row array invalidates any previous memory index. */
export async function attachPhrases(index, from) {
  if (!index.phrases) return index;
  const src = openSource(from);
  const rows = copyRows(index);
  for (const code of Object.keys(index.phrases.files)) addPhrases(rows, code, await readPhraseFile(src, index, code));
  index.effects = rows;
  return index;
}

// Let rank (including its compound clauses) drive I/O. Resume on the same cached
// standard index after a missing language arrives. Never partially attach to the caller's rows.
const phraseReaders = new WeakMap();
async function sourceRank(src, index, query, options) {
  const o = { ...options, themes: index.themes ?? [] };
  if (!index.phrases) return rank(index.effects, query, o);
  let reader = phraseReaders.get(index.effects);
  if (!reader) {
    const { files, routes } = index.phrases;
    if (!files || !routes?.words || !routes.literals || !routes.overlap) throw new Fail('Invalid phrase directory in index.json');
    const rows = copyRows(index);
    const pending = new Map();
    const loaded = new Set();
    const input = { phrases: { routes, require(code) {
      if (!Object.hasOwn(files, code) || loaded.has(code)) return;
      throw new MissingPhrases(code);
    } } };
    reader = { rows, input, load(code) {
      if (!pending.has(code)) pending.set(code, readPhraseFile(src, index, code).then((phrases) => {
        addPhrases(rows, code, phrases);
        loaded.add(code);
      }));
      return pending.get(code);
    } };
    phraseReaders.set(index.effects, reader);
  }
  for (;;) {
    try { return rank(reader.rows, query, { ...o, input: reader.input }); }
    catch (error) {
      if (!(error instanceof MissingPhrases)) throw error;
      await reader.load(error.code);
    }
  }
}
class MissingPhrases { constructor(code) { this.code = code; } }

/**
 * The registry's split keyword index (k/v1/), or null when it has none. Its numbers are checked before use. With a
 * revision, that revision's pinned manifest (k/v1/m/<revision>.json), which must exist.
 */
async function keywordStore(src, revision) {
  let manifest;
  if (revision !== undefined && !/^[0-9a-f]{8,32}$/.test(String(revision))) throw new Fail(`--revision takes a keyword index revision (hex), not ${JSON.stringify(revision)}`, 2);
  try {
    manifest = (await metaJson(src, revision ? `k/v1/m/${revision}.json` : 'k/v1/manifest.json')).value;
  } catch (error) {
    if (revision) throw new Fail(`${src.label} has no keyword index revision ${revision}`);
    return null;
  }
  const whole = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
  const names = (l) => Array.isArray(l) && l.every((t) => typeof t === 'string' && /^[a-z0-9-]{1,40}$/.test(t));
  if (!manifest || !whole(manifest.buckets, 1 << 20) || manifest.buckets < 1 || !whole(manifest.page, 1 << 16) || manifest.page < 1
    || !whole(manifest.effects, 1e7) || !whole(manifest.links, 1e9) || !names(manifest.themes) || !names(manifest.elements)) {
    throw new Fail(`k/v1/manifest.json from ${src.label} is not a keyword index this tool can read`);
  }
  if (manifest.format !== FIND_FORMAT) throw new Fail(`The keyword index of ${src.label} is format ${manifest.format}; this tool reads format ${FIND_FORMAT}. Update vfx.mjs.`);
  const cache = new Map();
  const FILE = /^(t|e|l|x\/[tel])\/\d{1,7}\.[0-9a-f]{8}\.json$/;
  return {
    manifest,
    get: async (path) => {
      if (!FILE.test(path) && !/^dict\/[a-z]{2}(?:\/\d{1,5})?\.[0-9a-f]{8}\.json$/.test(path) && !/^fit\/[0-9a-f]{16}\.json$/.test(path)) throw new Fail(`Refused a malformed keyword index file name: ${JSON.stringify(path)}`);
      if (!cache.has(path)) cache.set(path, metaJson(src, `k/v1/${path}`));
      return (await cache.get(path)).value;
    },
  };
}

/**
 * Matches for words: through the registry's keyword index (links too) when it has one, else over index.json. With a
 * revision, through that pinned revision of the index. `revision` in the answer names the index revision used.
 */
export async function findMatches(src, index, query, limit = 5, revision = undefined, profile = undefined, lang = undefined) {
  return searchStore(src, await keywordStore(src, revision), index, query, limit, profile, lang);
}

async function searchStore(src, store, index, query, limit, profile, lang = undefined) {
  const matches = store ? await findIndexed(query, store, { limit, profile, lang }) : await sourceRank(src, index, query, { limit, profile, lang });
  for (const m of matches) for (const step of m.steps) if (!ID.test(step.effect)) throw new Fail(`Refused a malformed effect id from the keyword index: ${JSON.stringify(step.effect)}`);
  return { matches, indexed: store !== null, revision: store?.manifest.revision };
}

/**
 * Whether the matches for some words are weak: none at all, or none with p at or above WEAK_P. `best` is the
 * highest p among them (undefined when there are none).
 */
export function weakness(matches) {
  if (matches.length === 0) return { weak: true, best: undefined };
  const best = Math.max(...matches.map((m) => Number(m.p) || 0));
  return { weak: best < WEAK_P, best };
}

/** The line find prints after nothing_fits results (honest none first; optional library link second). */
export function buildHint(_best, query = '', fallback = undefined) {
  const retry = query.trim().split(/\s+/).length > 6 ? 'Try asking again with the two or three words that name the effect, for example "lightning strike". ' : '';
  if (fallback?.code) return fallback.code;
  return `${retry}Outcome nothing_fits: draw directly in your game, or optionally request it at ${BUILD_URL}.`;
}

const safeScriptJson = (v) => JSON.stringify(v).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
const safeComment = (s) => String(s).replace(/[\r\n\u2028\u2029]+/g, ' ').replaceAll('<', '\\u003c');
const escapeAttr = (s) => s.replace(/[&"<>]/g, (ch) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[ch]));

function pageStart(index, steps, profile) {
  const raw = String(index.registry ?? DEFAULT_SOURCE);
  let origin;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('unsupported protocol');
    origin = index.language === PLAIN ? new URL('../', u.href.endsWith('/') ? u.href : `${u.href}/`).href : u.href;
  } catch {
    throw new Fail(`Refused a malformed registry URL: ${JSON.stringify(raw)}`);
  }
  const major = String(index.version ?? '0').split('.')[0];
  if (!/^\d+$/.test(major)) throw new Fail(`Refused a malformed registry version: ${JSON.stringify(index.version)}`);
  const base = escapeAttr(`${origin.replace(/\/?$/, '/')}dist/v${major}/`);
  const scripts = steps.map((s) => {
    const [category, name] = s.effect.split('.');
    return `<script src="${base}classic/effects/${category}/${name}.js"></script>`;
  });
  return [
    '<canvas id="fx" width="640" height="360"></canvas>',
    `<script src="${base}openvfx.js"></script>`,
    ...new Set(scripts),
    '<script>',
    ...(profile ? ["const canvas = document.getElementById('fx'), x = 320, y = 180;"] : [
      "const host = OpenVFX.mountCanvas(document.getElementById('fx'), { theme: OpenVFX.neon, effects: OpenVFX.EFFECTS });",
      'host.start();',
      'const fx = host.vfx, x = 320, y = 180;',
    ]),
  ];
}

function profileMount(profile, fx = 'fx') {
  if (!profile) return '';
  return `const host = OpenVFX.mountCanvas(canvas, { theme: OpenVFX.neon, effects: OpenVFX.EFFECTS, profile: ${safeJson(profile)} });\nhost.start();\nconst ${fx} = host.vfx;\n`;
}

/** A whole page that plays a match: the runtime, that effect's script, a canvas and the play call. */
export function pageCode(match, index, query, revision = undefined, hint = undefined, lang = undefined, extras = [], records = null, char = undefined) {
  const safeRevision = revision ? safeComment(revision) : undefined;
  const where = [lang && `lang: ${safeScriptJson(lang)}`, revision && `revision: '${safeJsString(String(revision))}'`, match.profile && `profile: ${safeScriptJson(match.profile)}`].filter(Boolean);
  const recs = records ?? (match.steps ?? [{ effect: match.effect }]).map((s) => index?.effects?.find((e) => e.id === s.effect));
  const snippetCall = buildMatchCode(match, recs, {
    engine: 'canvas2d',
    ...(char !== undefined ? { char } : {}),
    query: query === undefined ? undefined : String(query),
    fallback: () => playCode(match, 'fx', null),
  });
  const charNote = char === undefined && /\bradiusPx:\s*\d/.test(snippetCall) ? [DEFAULT_CHAR_HEADER] : [];
  return [
    ...pageStart(index, match.steps, match.profile),
    ...charNote,
    `// The answer to ${safeScriptJson(String(query))}${safeRevision ? ` (keyword index revision ${safeRevision})` : ''}, inline: this line needs no index at run time.`,
    ...(hint ? [`// ${safeComment(hint)}`] : []),
    `${profileMount(match.profile)}${snippetCall}`,
    ...extras.filter(Boolean).map((line) => safeComment(line)),
    `// Or by words, loading the effect when asked${safeRevision ? ', pinned to the same answers' : ''}: OpenVFX.play(host.vfx, ${safeScriptJson(String(query))}, { x, y }${where.length ? `, { ${where.join(', ')} }` : ''});`,
    '</script>',
  ].join('\n');
}

// ---- words-to-settings finishing & one-line tuning hint (mirrors core/look.ts for standalone CLI) ----
const wset = (s) => new Set(s.split(' '));
const whas = (o, k) => Object.hasOwn(o, k);
const W_NEG = wset('no not without never');
const W_SMALL = { tiny: 0.45, small: 0.65, little: 0.7, mini: 0.55, miniature: 0.5, compact: 0.75 };
const W_BIG = { big: 1.4, large: 1.4, huge: 1.8, massive: 2, giant: 2, gigantic: 2, enormous: 2, colossal: 2 };
const W_WEAK = { faint: 0.55, subtle: 0.65, dim: 0.7, soft: 0.75, gentle: 0.75 };
const W_STRONG = { strong: 1.2, powerful: 1.25, intense: 1.3, fierce: 1.3, violent: 1.35 };
const W_SLOW = { slow: 0.5, slowly: 0.5, lingering: 0.45, sluggish: 0.5 };
const W_FAST = { fast: 1.6, quick: 1.6, quickly: 1.6, rapid: 1.6, swift: 1.6, swiftly: 1.6, snappy: 1.6, brisk: 1.5 };
const W_EXTRA_COLOURS = { crimson: '#dc143c', scarlet: '#ff2400', ruby: '#e0115f', emerald: '#2ecc71', sapphire: '#2563eb', indigo: '#4b32c3', azure: '#2f9bff', lavender: '#b497ff' };
const W_FAMILIES = Object.fromEntries([
  ['red', 'red crimson scarlet ruby vermilion oxblood'], ['gold', 'gold golden amber yellow orange copper brass honey gilded'],
  ['blue', 'blue cyan teal aqua turquoise sapphire azure indigo cobalt'], ['green', 'green emerald jade mint lime'],
  ['purple', 'purple violet lavender amethyst magenta'], ['pink', 'pink rose'], ['white', 'white ivory silver'],
  ['grey', 'grey gray ash'], ['brown', 'brown sepia'], ['black', 'black'],
].flatMap(([f, l]) => l.split(' ').map((w) => [w, f])));
const W_HIGH_QTY = wset('lots lot plenty more extra many tons heaps loads abundant additional much');
const W_LOW_QTY = wset('less few fewer slight barely minimal sparse');
const W_DIM_HIGH = { tall: 'height', taller: 'height', high: 'height', higher: 'height', long: 'length', longer: 'length', far: 'length', farther: 'length', further: 'length', wide: 'width', wider: 'width', broad: 'width', broader: 'width', thick: 'thickness', thicker: 'thickness', heavy: 'density', heavier: 'density', dense: 'density', denser: 'density', deep: 'depth', deeper: 'depth' };
const W_DIM_LOW = { low: 'height', lower: 'height', short: 'length', shorter: 'length', brief: 'length', narrow: 'width', narrower: 'width', slim: 'width', tight: 'width', tighter: 'width', thin: 'width', thinner: 'width', light: 'density', lighter: 'density', shallow: 'depth' };
const W_AXIS_PRIMARY = { height: wset('height rise lift'), length: wset('length range reach span dur duration time'), width: wset('width thickness spread sweep cone radius'), thickness: wset('thickness width density size'), density: wset('density amount count rate strength'), depth: wset('depth') };
const W_AXIS_WORDS = { height: wset('height tall rise lift climb altitude elevation'), length: wset('length range reach span distance travel dur duration time linger hang flight scar'), width: wset('width thickness thick thin spread breadth sweep angle radius cone gauge band'), thickness: wset('thickness width density thick dense heavy size gauge band smoke puff'), density: wset('density amount count rate strength weight heavy dense'), depth: wset('depth deep') };
const W_BRIDGE = wset('of a an the some very really super');
const W_BOUNDARY = wset('with without no not zero and or in on at to for over under around by');
const W_FILLER = wset('a an and the of with in on at to for into onto over under up down out off through by as across around along between above below behind front near toward towards it its that this these those is are was were be been has have had does do can will would should some about just only each every all any or but also there here play make give game look looks style styled art theme themed colour colours color colors palette vibe feel mood very bit slightly tones tone accents accent like vfx effect effects');
const W_THEMES = wset('neon toon pixel cinematic ink storybook anime grim');
const W_REPLAY = wset('reverse reversed reversing backward backwards rewind rewinding rewound twice thrice x2 x3 x4 x5 2x 3x 4x 5x');
const W_DIR = wset('upward downward leftward rightward clockwise counterclockwise');
const W_PRIMARY_PARAM = wset('radius size scale height width length range reach count amount density speed debris smoke sparks embers dust hops forks cuts shards flames droplets foam bubbles sparkles streaks motes arms flakes thickness spread sweep cone');
const W_QTY_RE = /\b(?:how many|number of|amount of|per second|count|density|puffs|pieces|0 for none|0 leaves|0 removes)\b/i;
const W_INT_RE = /\b(?:rounded to a whole number|how many|number of)\b/i;

function paramIndex(params) {
  if (!params || typeof params !== 'object') return [];
  return Object.entries(params)
    .filter(([, p]) => p && typeof p.default === 'number' && typeof p.min === 'number' && typeof p.max === 'number' && p.max > p.min)
    .map(([key, spec], idx) => {
      const about = String(spec.about ?? '');
      const first = about.split(/[.;:]/)[0] ?? '';
      return {
        key, spec, idx,
        nameStems: new Set([key.toLowerCase(), stem(key.toLowerCase()), ...nameWords(key).map(stem)]),
        firstStems: new Set(words(first).map(stem)),
        aboutStems: new Set(words(about).map(stem)),
        qtyAbout: W_QTY_RE.test(about),
      };
    });
}

function tuneParamValue(spec, dir) {
  const isInt = ([spec.default, spec.min, spec.max].every(Number.isInteger) && spec.max - spec.min >= 2) || W_INT_RE.test(String(spec.about ?? ''));
  if (dir === 'high') {
    const raw = spec.default + (spec.max - spec.default) * 0.75;
    if (isInt) return Math.min(spec.max, Math.max(spec.default + 1, Math.round(raw)));
    const v = Number(raw.toFixed(2));
    return v > spec.default && v <= spec.max ? v : spec.max;
  }
  const raw = spec.default - (spec.default - spec.min) * 0.7;
  if (isInt) {
    const floor = spec.min === 0 && spec.default >= 2 ? 1 : spec.min;
    return Math.max(floor, Math.min(spec.default - 1, Math.round(raw)));
  }
  const v = Number(raw.toFixed(2));
  return v < spec.default && v >= spec.min ? v : spec.min;
}

/** One short comment line naming 2-3 most useful settings in exact `params: { name: default }` placement and variant names of THIS ONE effect. */
export function tuningHint(facts) {
  if (!facts) return undefined;
  const entries = paramIndex(facts.params);
  const ranked = entries.map((e) => {
    const primary = [...e.nameStems].some((w) => W_PRIMARY_PARAM.has(w)) ? 20 : 0;
    const toggle = e.spec.min === 0 ? 8 : 0;
    const early = Math.max(0, 10 - e.idx * 2);
    return { e, score: primary + toggle + early };
  }).sort((a, b) => b.score - a.score || a.e.idx - b.e.idx);
  const topParams = ranked.slice(0, 3).map(({ e }) => `${e.key}: ${Number(e.spec.default.toFixed(2))}`);
  const variants = (Array.isArray(facts.variants) ? facts.variants : [])
    .map((v) => (typeof v === 'string' ? v : v?.name)).filter((n) => typeof n === 'string' && n.length > 0);
  const segments = [];
  if (topParams.length) segments.push(`params: { ${topParams.join(', ')} }`);
  if (variants.length) {
    const shown = variants.slice(0, 6);
    segments.push(`variants: ${shown.join(', ')}${variants.length > 6 ? ` (+${variants.length - 6})` : ''}`);
  }
  return segments.length ? `// tune: ${segments.join('; ')}`.replace(/[\r\n\u2028\u2029]+/g, ' ') : undefined;
}

function finishStepOptions(query, facts, options) {
  const out = { ...options };
  if (typeof query !== 'string' || !facts) return { options: out, unhandled: [] };
  const raw = words(query.slice(0, 2000));
  const all = raw.filter((w, i) => !W_NEG.has(w) && !W_NEG.has(raw[i - 1] ?? ''));
  const titled = new Set(words(`${facts.id} ${facts.title ?? ''}`).map(stem));
  const own = new Set([...titled, ...words([facts.category, ...(facts.events ?? []), facts.use, ...(facts.find?.en ?? [])].join(' ')).map(stem)]);
  const prose = all.length > 14;
  const vList = Array.isArray(facts.variants) ? facts.variants : [];
  const activeV = typeof out.variant === 'string' ? vList.find((v) => v?.name === out.variant) : undefined;
  const activeSaid = activeV ? words(activeV.name.replace(/([a-z0-9])([A-Z])/g, '$1 $2')) : [];
  const activeRawAbout = String(activeV?.about ?? '');
  const activeAbout = activeV ? [...activeSaid, ...words(activeRawAbout.replace(/\b(?:no|without)\s+\w+(?:\s+(?:or|and)\s+\w+)?/gi, ' '))] : [];
  const fresh = prose ? [] : all.filter((w, i) => !titled.has(stem(w)) && !(w === 'little' && all[i - 1] === 'a'));
  const pickVal = (map) => { const w = fresh.find((x) => whas(map, x)); return w === undefined ? undefined : map[w]; };
  const small = pickVal(W_SMALL), big = pickVal(W_BIG), weak = pickVal(W_WEAK), strong = pickVal(W_STRONG);
  const slow = pickVal(W_SLOW), fast = pickVal(W_FAST);
  if (out.scale === undefined && !['screen', 'transition'].includes(facts.category ?? '') && !activeSaid.some((w) => whas(W_SMALL, w) || whas(W_BIG, w))) {
    if (small !== undefined && big === undefined) out.scale = small;
    else if (big !== undefined && small === undefined) out.scale = big;
  }
  if (out.intensity === undefined && (weak === undefined) !== (strong === undefined)) out.intensity = weak ?? strong;
  if (out.speed === undefined && (slow === undefined) !== (fast === undefined)) {
    if (slow !== undefined && !activeSaid.some((w) => whas(W_SLOW, w))) out.speed = slow;
    else if (fast !== undefined && !activeSaid.some((w) => whas(W_FAST, w) || w === 'snap')) out.speed = fast;
  }
  const colourHex = (w) => (whas(COLOR_WORDS, w) ? COLOR_WORDS[w] : whas(W_EXTRA_COLOURS, w) ? W_EXTRA_COLOURS[w] : undefined);
  const fam = (w) => (whas(W_FAMILIES, w) ? W_FAMILIES[w] : undefined);
  const worn = new Set(activeAbout.map(fam).filter(Boolean));
  if (out.colors === undefined) {
    const named = fresh.filter((w) => colourHex(w) !== undefined && w !== 'black' && !worn.has(fam(w)));
    if (named.length) out.colors = [...new Set(named.map((w) => colourHex(w)))].slice(0, 4);
  }
  const entries = paramIndex(facts.params);
  const partNames = (Array.isArray(facts.parts) ? facts.parts : []).map((p) => (typeof p === 'string' ? p : p?.name ?? '')).filter(Boolean);
  const nextParams = out.params && typeof out.params === 'object' ? { ...out.params } : {};
  const nextParts = out.parts && typeof out.parts === 'object' ? { ...out.parts } : {};
  let addedParam = false, addedPart = false;
  const consumed = new Set(), handled = new Set(), unhandled = [];
  const noteMiss = (s) => { if (s && !unhandled.includes(s)) unhandled.push(s); };
  const findTargetParam = (target, dir, axis, qtyMod) => {
    const tLow = target.toLowerCase(), tStem = stem(tLow);
    let best, bestScore = 0;
    for (const e of entries) {
      if (dir === 'off' && !(e.spec.min <= 0 && e.spec.max >= 0)) continue;
      if (dir === 'high' && !(e.spec.max > e.spec.default)) continue;
      if (dir === 'low' && !(e.spec.min < e.spec.default)) continue;
      let sc = 0;
      if (e.key.toLowerCase() === tLow || stem(e.key.toLowerCase()) === tStem) sc = 100;
      else if (e.nameStems.has(tStem)) sc = 60;
      else if (!titled.has(tStem) && e.firstStems.has(tStem)) sc = 40;
      else if (!titled.has(tStem) && e.aboutStems.has(tStem)) sc = 25;
      if (!sc) continue;
      if (axis) {
        if ([...e.nameStems].some((w) => W_AXIS_PRIMARY[axis].has(w))) sc += 35;
        else if ([...e.nameStems].some((w) => W_AXIS_WORDS[axis].has(w))) sc += 25;
        else if ([...e.firstStems].some((w) => W_AXIS_WORDS[axis].has(w))) sc += 15;
      }
      if ((qtyMod || dir === 'off' || axis === 'density') && e.qtyAbout) sc += 10;
      if (dir === 'off' && e.spec.min === 0 && e.spec.default > 0) sc += 5;
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    return bestScore >= 25 ? best : undefined;
  };
  const findAxisParam = (axis, dir) => {
    let best, bestScore = 0;
    for (const e of entries) {
      if (dir === 'high' && !(e.spec.max > e.spec.default)) continue;
      if (dir === 'low' && !(e.spec.min < e.spec.default)) continue;
      let sc = 0;
      if ([...e.nameStems].some((w) => W_AXIS_PRIMARY[axis].has(w))) sc = 80;
      else if ([...e.nameStems].some((w) => W_AXIS_WORDS[axis].has(w))) sc = 55;
      else if ([...e.firstStems].some((w) => W_AXIS_WORDS[axis].has(w))) sc = 30;
      if (!sc) continue;
      const tie = Math.max(0, 6 - e.idx * 0.5);
      if (sc + tie > bestScore) { bestScore = sc + tie; best = e; }
    }
    return bestScore >= 30 ? best : undefined;
  };
  if (!prose) {
    for (let i = 0; i < raw.length; i += 1) {
      const w = raw[i];
      const isZero = w === 'zero' && raw[i - 1] !== 'at' && raw[i + 1] !== 'gravity';
      if (!W_NEG.has(w) && !isZero) continue;
      let j = i + 1;
      while (j < raw.length && (raw[j] === 'a' || raw[j] === 'an' || raw[j] === 'the')) j += 1;
      if (j >= raw.length || raw[j] === 'only' || W_BOUNDARY.has(raw[j])) continue;
      const targets = [{ word: raw[j], idx: j }];
      consumed.add(i); consumed.add(j);
      if (raw[j + 1] === 'or' && j + 2 < raw.length) {
        let k = j + 2;
        while (k < raw.length && (raw[k] === 'a' || raw[k] === 'an' || raw[k] === 'the')) k += 1;
        if (k < raw.length && !W_BOUNDARY.has(raw[k])) { targets.push({ word: raw[k], idx: k }); consumed.add(j + 1); consumed.add(k); }
      }
      for (const { word: target, idx: tIdx } of targets) {
        const hp = findTargetParam(target, 'off', undefined, true);
        if (hp) { if (!Object.hasOwn(nextParams, hp.key)) { nextParams[hp.key] = 0; addedParam = true; } handled.add(i); handled.add(tIdx); continue; }
        const tStem = stem(target.toLowerCase());
        const part = partNames.find((n) => n.toLowerCase() === target.toLowerCase() || stem(n.toLowerCase()) === tStem)
          ?? partNames.find((n) => nameWords(n).map(stem).includes(tStem));
        if (part) { const prev = nextParts[part] && typeof nextParts[part] === 'object' ? nextParts[part] : {}; if (prev.off !== true) { nextParts[part] = { ...prev, off: true }; addedPart = true; } handled.add(i); handled.add(tIdx); continue; }
        if (activeV && new RegExp(`\\b(?:no|without)\\s+(?:\\w+\\s+){0,2}${tStem}\\w*\\b`, 'i').test(activeRawAbout)) { handled.add(i); handled.add(tIdx); continue; }
        noteMiss(`${w} ${target}`);
      }
    }
    for (let i = 0; i < raw.length; i += 1) {
      if (consumed.has(i)) continue;
      const w = raw[i];
      const isHQ = W_HIGH_QTY.has(w), isLQ = W_LOW_QTY.has(w);
      const hA = whas(W_DIM_HIGH, w) ? W_DIM_HIGH[w] : undefined;
      const lA = whas(W_DIM_LOW, w) ? W_DIM_LOW[w] : undefined;
      if (!isHQ && !isLQ && !hA && !lA) continue;
      if (titled.has(stem(w))) continue;
      const dir = isHQ || hA ? 'high' : 'low', axis = hA ?? lA, qtyMod = isHQ || isLQ, skipSolo = w === 'light';
      let tIdx = -1, sawOf = false;
      for (let j = i + 1; j < Math.min(raw.length, i + 4); j += 1) {
        if (consumed.has(j)) break;
        const next = raw[j];
        if (next === 'of') { sawOf = true; continue; }
        if (W_BRIDGE.has(next)) continue;
        if (W_BOUNDARY.has(next)) break;
        if (colourHex(next) !== undefined || whas(W_SMALL, next) || whas(W_BIG, next) || whas(W_WEAK, next) || whas(W_STRONG, next) || whas(W_SLOW, next) || whas(W_FAST, next) || whas(W_DIM_HIGH, next) || whas(W_DIM_LOW, next)) continue;
        tIdx = j; break;
      }
      const target = tIdx >= 0 ? raw[tIdx] : undefined;
      if (skipSolo && (!target || titled.has(stem(target)) || activeSaid.includes(target))) continue;
      let mapped = false;
      if (target) {
        const hit = findTargetParam(target, dir, axis, qtyMod);
        if (hit) { if (!Object.hasOwn(nextParams, hit.key)) { nextParams[hit.key] = tuneParamValue(hit.spec, dir); addedParam = true; } mapped = true; handled.add(i); handled.add(tIdx); }
      }
      if (!mapped && axis && !skipSolo) {
        const hit = findAxisParam(axis, dir);
        if (hit) { if (!Object.hasOwn(nextParams, hit.key)) { nextParams[hit.key] = tuneParamValue(hit.spec, dir); addedParam = true; } mapped = true; handled.add(i); }
      }
      if (!mapped) {
        const byOpt = (axis === 'width' && Array.isArray(out.stretch)) || (axis === 'density' && typeof out.density === 'number') || activeSaid.includes(w);
        if (byOpt) handled.add(i);
        else if (qtyMod && target && !titled.has(stem(target))) { noteMiss(`${w}${sawOf ? ' of' : ''} ${target}`); consumed.add(tIdx); }
        else if (qtyMod) noteMiss(w);
        else if (!skipSolo && entries.length > 0) {
          noteMiss(target && !titled.has(stem(target)) && !own.has(stem(target)) ? `${w} ${target}` : w);
          if (target && !titled.has(stem(target)) && !own.has(stem(target))) consumed.add(tIdx);
        }
      }
    }
    const known = new Set([...own, ...entries.flatMap((e) => [...e.nameStems, ...e.aboutStems]), ...partNames.flatMap((n) => nameWords(n).map(stem)), ...activeAbout.map(stem)]);
    for (let i = 0; i < raw.length; i += 1) {
      if (consumed.has(i) || handled.has(i)) continue;
      const w = raw[i], ws = stem(w);
      if (w.length <= 1 || /^\d+$/.test(w)) continue;
      if (STOP_WORDS.has(w) || W_FILLER.has(w) || W_BRIDGE.has(w) || W_BOUNDARY.has(w) || known.has(ws)) continue;
      const syns = whas(SYNONYMS, w) ? SYNONYMS[w] : whas(SYNONYMS, ws) ? SYNONYMS[ws] : undefined;
      if (syns?.some((s) => known.has(stem(s)))) continue;
      if ((whas(W_SMALL, w) || whas(W_BIG, w))) { if (out.scale === undefined && !activeSaid.includes(w)) noteMiss(w); continue; }
      if ((whas(W_WEAK, w) || whas(W_STRONG, w))) { if (out.intensity === undefined && !activeSaid.includes(w)) noteMiss(w); continue; }
      if ((whas(W_SLOW, w) || whas(W_FAST, w))) { if (out.speed === undefined && !activeSaid.includes(w)) noteMiss(w); continue; }
      if (colourHex(w) !== undefined || w === 'black') { if (out.colors === undefined && !worn.has(fam(w))) noteMiss(w); continue; }
      if (W_REPLAY.has(w)) { if (out.reverse === undefined && out.repeat === undefined) noteMiss(w); continue; }
      if (W_DIR.has(w)) { if (out.rotation === undefined && out.spin === undefined && out.direction === undefined) noteMiss(w); continue; }
    }
  }
  if (addedParam) out.params = nextParams;
  if (addedPart) out.parts = nextParts;
  const note = unhandled.length ? `// note: ${unhandled.slice(0, 5).join(', ')} not configurable on ${facts.id}`.replace(/[\r\n\u2028\u2029]+/g, ' ') : undefined;
  return { options: out, unhandled, ...(note ? { note } : {}) };
}

async function finishMatches(src, entries, matches, query, recordCache = new Map()) {
  const getRecord = async (id) => {
    if (recordCache.has(id)) return recordCache.get(id);
    const entry = entries.get(id);
    let rec = entry ?? null;
    if (entry && src) {
      try { rec = { ...entry, ...(await loadRecord(src, entry)) }; } catch { /* fall back to index entry */ }
    }
    recordCache.set(id, rec);
    return rec;
  };
  const extras = new Map();
  for (const m of matches) {
    if (m.level === 'kind' && m.matched === 0) continue;
    const notes = [];
    let firstRec = null;
    for (const step of m.steps) {
      const rec = await getRecord(step.effect);
      if (!rec) continue;
      firstRec ??= rec;
      const stepQ = m.steps.length > 1 ? step.q ?? query : query;
      const ex = finishStepOptions(stepQ, rec, step.options);
      step.options = ex.options;
      if (ex.note && !notes.includes(ex.note)) notes.push(ex.note);
    }
    if (m.steps.length === 1) m.options = m.steps[0].options;
    const tune = tuningHint(firstRec);
    extras.set(m, [...notes, ...(tune ? [tune] : [])]);
  }
  return extras;
}

// Keep the standalone CLI compatible with old registries and pinned search indexes.
// The current registry supplies authored layer space; kinds are only a fallback.
function placementOf(record) {
  if (record.placement) return record.placement;
  if (record.layers?.length && record.layers.every(k => k === 'post')) return 'screen';
  if (record.layers?.includes('post') && ['transition', 'wash', 'jolt', 'sky', 'hud'].includes(record.kind)) return 'screen + camera-facing';
  if (['shadow', 'creep', 'growth'].includes(record.kind)) return 'floor';
  return 'camera-facing';
}

function placementText(record, size = true) {
  const placement = placementOf(record);
  const anchor = { floor: 'floor (XZ, y at ground level)', screen: 'screen overlay', world: 'world (3D)' }[placement] ?? placement;
  if (placement === 'screen') return anchor;
  const area = record.params?.area ?? record.area;
  const reach = size && Number.isFinite(record.extent) ? `; reach ${num(record.extent)} units` : '';
  return `${anchor}${reach}${area ? `; area ${area.default} (${area.min}..${area.max})` : ''}`;
}

function describeMatches(matches, entries) {
  for (const m of matches) for (const step of m.steps) {
    const e = entries.get(step.effect);
    if (!e?.timing || !Number.isFinite(e.duration)) continue;
    Object.assign(step, { placement: placementOf(e), timing: e.timing, duration: e.duration, extent: e.extent,
      ...(e.params?.area && { area: e.params.area }) });
  }
}

// The scene, camera and render loop already belong to the game. Unlike the canvas
// page this is a module snippet, not a second renderer or an extra copy of three.
function threeSnippet(steps, plays, profile, js = false) {
  const ext = js ? 'js' : 'ts';
  const ids = [...new Set(steps.map(s => s.effect))];
  const playText = plays.join('\n');
  const namedThemes = [...new Set([...playText.matchAll(/\btheme:\s*([a-z][a-z0-9]*)\b/gi)].map((m) => m[1]))];
  const namedElements = [...new Set([...playText.matchAll(/\belement:\s*([a-z][a-z0-9]*)\b/gi)].map((m) => m[1]))];
  const theme = steps.some(s => typeof s.options?.theme === 'string') || namedThemes.length > 0;
  const element = steps.some(s => typeof s.options?.element === 'string') || namedElements.length > 0;
  const themeImports = namedThemes.filter((t) => t !== 'neon').map((t) => `import { ${t} } from './vfx/themes/${t}.${ext}';`);
  const elementImports = namedElements.length > 0
    ? [`import { ${[...(playText.includes('ELEMENTS') ? ['ELEMENTS'] : []), ...namedElements].join(', ')} } from './vfx/elements/index.${ext}';`]
    : element ? [`import { ELEMENTS } from './vfx/elements/index.${ext}';`] : [];
  const options = profile ? `, profile: ${safeScriptJson(profile)}` : '';
  return [
    `// node vfx.mjs add ${ids.join(' ') || '<id>'} --host three${theme ? ' --theme all' : ' --theme neon'}${element ? ' --elements' : ''}${js ? ' --js' : ''}`,
    "import * as THREE from 'three';",
    `import { mountThree } from './vfx/hosts/three.${ext}';`,
    `import { neon } from './vfx/themes/neon.${ext}';`,
    ...themeImports,
    `import { EFFECTS } from './vfx/effects/index.${ext}';`,
    ...(theme && playText.includes('ALL_THEMES') ? [`import { ALL_THEMES } from './vfx/themes/index.${ext}';`] : []),
    ...elementImports,
    `const host = mountThree(THREE, { scene, camera, theme: neon, effects: EFFECTS${options} });`,
    'const fx = host.vfx;',
    `const x = 0, y = ${steps.some(s => s.placement === 'floor' && (!s.q || s.after !== undefined)) ? 0 : 1}, z = 0; // world units, y up`,
    ...plays,
    '// Each frame, before renderer.render(scene, camera):',
    'host.update(dt);',
  ].join('\n');
}

function threePlay(m, records = null, query = undefined, char = undefined) {
  return buildMatchCode(m, records, {
    engine: 'three',
    style: 'module',
    ...(char !== undefined ? { char } : {}),
    query,
    fallback: () => playCode(m, 'fx', null, 'three', undefined, ''),
  });
}

function threeInfo(record, js, char = undefined) {
  const options = {};
  if (record.timing === 'loop') options.offset = record.duration;
  if (/\brotation\b/.test(record.snippet ?? '')) options.direction = [1, 0, 0];
  const step = { effect: record.id, options, placement: placementOf(record) };
  const call = buildPlayCode(record, options, {
    engine: 'three',
    style: 'module',
    ...(char !== undefined ? { char } : {}),
    targetExpr: '[x + 3, y, z]',
  });
  return threeSnippet([step], call.split('\n'), undefined, js);
}

function matchLine(m, i, three = false) {
  const label = m.chain ? m.steps.map((s) => `${JSON.stringify(s.q)}: ${s.effect} p ${s.p.toFixed(2)}`).join(' → ')
    : m.steps.map((s) => s.effect).join(' + ');
  const details = m.steps.filter(s => s.placement).map(s => {
    const live = ['loop', 'sustained', 'reactive'].includes(s.timing);
    const life = live ? '/cycle; ' + (s.options.hold !== undefined ? 'hold ' + s.options.hold + 's' : 'until stop or hold') : '';
    return '  ' + s.effect + ': ' + s.timing + ' ' + num(s.duration) + 's' + life + '; ' + placementText(s);
  });
  const styles = m.steps.map(s => three ? worldOptions(s.options) : s.options);
  const options = styles.some(s => Object.keys(s).length) ? '  ' + JSON.stringify(styles.length > 1 ? styles : styles[0]) : '';
  const missing = m.missed?.length ? `  missing: ${m.missed.join(', ')}` : '';
  return [`${String(i + 1).padStart(2)}. ${label}  ${m.title}  p ${m.p.toFixed(2)} q ${m.q.toFixed(2)}  (${m.why})${options}${missing}`, ...details].join('\n');
}

function bulkQueries(args, file) {
  const queries = args.filter((arg) => arg.trim());
  if (file) {
    const lines = readFileSync(file === '-' ? 0 : file, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const query = line.trim();
      if (query && !query.startsWith('#')) queries.push(query);
    }
  }
  if (!queries.length) throw new Fail('Give at least one query: node vfx.mjs find --each "red explosion" "coin pickup" --code', 2);
  if (queries.length > 100) throw new Fail('Bulk find accepts at most 100 queries.', 2);
  return queries;
}

function closestLines(oc, entries, includedIds) {
  if (oc.outcome !== 'closest') return [];
  const best = oc.match;
  const bestEntry = best ? entries.get(best.effect) : undefined;
  const what = best ? effectSummary(bestEntry?.title ?? best.effectTitle ?? best.title, bestEntry?.use, bestEntry?.kind) : '';
  const differs = oc.missed?.length ? `${what}; missing: ${oc.missed.slice(0, 2).join(', ')}` : (what || oc.differs || 'partial match');
  const lines = [`// closest: ${safeComment(differs)}`];
  const alts = (oc.alternatives ?? []).slice(0, 2).map((a) => {
    const e = entries.get(a.id);
    const summary = e ? effectSummary(e.title ?? a.id, e.use, e.kind, 15) : a.summary;
    return { id: a.id, summary };
  });
  if (alts.length) {
    const parts = alts.map((a) => `${safeComment(a.id)} (${safeComment(a.summary)})`).join(', ');
    const needsAdd = !includedIds || alts.some((a) => !includedIds.has(a.id));
    lines.push(`// or: ${parts}${needsAdd ? ' (add ID to bundle)' : ''}`);
  }
  return lines;
}

async function bulkFind(src, index, queries, flags, profile, emit) {
  const store = await keywordStore(src, flags.revision);
  const revision = store?.manifest.revision ?? null;
  const results = [], blocks = [], steps = [], plays = [];
  const three = flags.host.includes('three');
  const entries = new Map(index.effects.map(e => [e.id, e]));
  const recordCache = new Map();
  const displayLimit = Number(flags.limit ?? 1);
  let first;
  for (const query of queries) {
    const { matches: shortlist } = await searchStore(src, store, index, query, Math.max(5, displayLimit), profile, flags.lang);
    const matches = shortlist.slice(0, displayLimit);
    const extras = await finishMatches(src, entries, matches, query, recordCache);
    const oc = classifyOutcome(shortlist, query);
    const alts = (oc.alternatives ?? []).slice(0, 2).map((a) => {
      const e = entries.get(a.id);
      return { id: a.id, summary: e ? effectSummary(e.title ?? a.id, e.use, e.kind, 15) : a.summary };
    });
    const { weak, best } = weakness(matches);
    const fb = oc.outcome === 'nothing_fits' ? await resolveNothingFitsFallback(query) : undefined;
    const hint = oc.outcome === 'nothing_fits' ? buildHint(best, query, fb) : undefined;
    const cLines = closestLines(oc, entries);
    results.push({
      query,
      outcome: oc.outcome,
      ...(oc.differs ? { differs: oc.differs } : {}),
      ...(oc.outcome === 'closest' && alts.length ? { alternatives: alts } : {}),
      ...(fb ? { fallback: fb } : {}),
      matches,
      weak,
      ...(weak ? { build: BUILD_URL } : {}),
    });
    describeMatches(matches, entries);
    blocks.push([query, ...matches.map((m, i) => matchLine(m, i, three)), ...cLines, ...(hint ? [hint] : [])].join('\n'));
    if (!flags.code) continue;
    const match = oc.outcome === 'nothing_fits' ? null : matches[0];
    if (!match) {
      plays.push(fb ? formatFallbackForBatch(query, fb) : `// ${safeComment(query)} (none — no matching effect; draw directly)`);
      continue;
    }
    plays.push(`// ${safeScriptJson(query)}`);
    if (cLines[0]) plays.push(cLines[0]);
    steps.push(...match.steps);
    const matchRecords = match.steps.map((s) => recordCache.get(s.effect) ?? entries.get(s.effect));
    // With a profile, mount the host on the first playable line.
    if (three) {
      plays.push(threePlay(match, matchRecords, query, flags.char));
    } else {
      const mount = first ? '' : profileMount(match.profile);
      plays.push(`${mount}${buildMatchCode(match, matchRecords, { engine: 'canvas2d', ...(flags.char !== undefined ? { char: flags.char } : {}), query, fallback: () => playCode(match, 'fx', null) })}`);
    }
    if (cLines[1]) plays.push(cLines[1]);
    for (const line of extras.get(match) ?? []) plays.push(safeComment(line));
    first ??= match;
  }
  const hasSizedPlay = plays.some((p) => /\bradius(?:Px)?:\s*[\d.]/.test(p));
  const charNote = flags.char === undefined && hasSizedPlay ? [three ? DEFAULT_CHAR_HEADER_3D : DEFAULT_CHAR_HEADER] : [];
  const hasRunnableCode = Boolean(first || steps.length);
  const code = !flags.code ? undefined
    : three ? (hasRunnableCode ? threeSnippet(steps, [...charNote, ...plays], first?.profile, flags.js) : plays.join('\n'))
    : hasRunnableCode ? [...pageStart(index, steps, first?.profile), ...charNote, ...plays, '</script>'].join('\n')
    : plays.join('\n');
  if (code) blocks.push(code);
  emit({ revision, results, code }, blocks.join('\n\n'));
  return 0;
}

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

/** Ids close to a mistyped one: by spelling, by the name after the dot, then by search. */
export function nearest(index, given, count = 3) {
  const g = String(given).toLowerCase();
  const scored = index.effects.map((e) => ({ id: e.id, d: Math.min(distance(g, e.id), distance(g, e.id.split('.')[1]) + 1) }));
  const close = scored.filter((s) => s.d <= Math.max(2, Math.floor(g.length * 0.3))).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1)).map((s) => s.id);
  // Spelling first; a search on the words only when nothing is spelt alike.
  if (close.length === 0) for (const e of search(index, g.replace(/[.-]/g, ' '), count)) close.push(e.id);
  return close.slice(0, count);
}

function entryOf(index, id) {
  const entry = index.effects.find((e) => e.id === id) ?? index.effects.find((e) => e.id === liveId(id, index.aliases));
  if (entry) return entry;
  const near = nearest(index, id);
  throw new Fail(`Unknown effect "${id}".${near.length > 0 ? ` Did you mean: ${near.join(', ')}?` : ''}\nFind effects with: node vfx.mjs search <words>`, 2);
}

// ---------------------------------------------------------------- installing

function readLock(vfxDir) {
  const path = join(vfxDir, LOCK);
  if (!existsSync(path)) return null;
  let lock;
  try {
    lock = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Fail(`${path} is not valid JSON; fix it or delete the vfx folder and add again`);
  }
  if (lock?.format !== FORMAT || typeof lock.files !== 'object' || typeof lock.effects !== 'object' || (lock.language !== undefined && lock.language !== PLAIN)) throw new Fail(`${path} is not a lock this tool can read`);
  for (const [p, f] of Object.entries(lock.files)) {
    checkPath(p, { generated: true });
    if (!HEX.test(f?.sha256 ?? '')) throw new Fail(`${path} has a malformed entry for ${p}`);
  }
  for (const id of Object.keys(lock.effects)) if (!ID.test(id)) throw new Fail(`${path} names a malformed effect id ${JSON.stringify(id)}`);
  return lock;
}

const sortKeys = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));

function diskHash(full) {
  try {
    return sha256(readFileSync(full));
  } catch {
    return null;
  }
}

/** Write through a temporary file in the same folder, so a file is either the old one or the whole new one. */
function writeAtomic(vfxDir, rel, data) {
  const full = resolve(vfxDir, ...rel.split('/'));
  if (!full.startsWith(vfxDir + sep)) throw new Fail(`Refused a path outside ${vfxDir}: ${rel}`);
  const realRoot = realpathSync(vfxDir);
  // Check the deepest existing ancestor before creating directories, so a symlinked folder inside vfx/
  // cannot cause mkdirSync to create directories outside vfxDir.
  let ancestor = dirname(full);
  while (!existsSync(ancestor)) {
    const parent = dirname(ancestor);
    if (parent === ancestor) break;
    ancestor = parent;
  }
  const realAncestor = realpathSync(ancestor);
  if (realAncestor !== realRoot && !realAncestor.startsWith(realRoot + sep)) throw new Fail(`Refused: ${rel} leads outside ${vfxDir}`);
  mkdirSync(dirname(full), { recursive: true });
  // A symlinked folder inside vfx/ must not lead the write somewhere else.
  const realDir = realpathSync(dirname(full));
  if (realDir !== realRoot && !realDir.startsWith(realRoot + sep)) throw new Fail(`Refused: ${rel} leads outside ${vfxDir}`);
  const tmp = `${full}.${randomBytes(6).toString('hex')}.tmp`;
  writeFileSync(tmp, data);
  try {
    renameSync(tmp, full);
  } catch (error) {
    rmSync(tmp, { force: true });
    throw error;
  }
}

/**
 * A module of the development checkout's tools/lib. The published repository and the npm package ship this file
 * alone, so there add --local says what it needs instead of failing on a missing module.
 */
async function checkoutModule(name) {
  try {
    return await import(new URL(`./lib/${name}`, import.meta.url).href);
  } catch (error) {
    if (error?.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    throw new Fail('add --local needs the full OpenVFX development checkout (its tools/lib). The published repository and the npm package can add registry effects only.', 2);
  }
}

/** A checkout-only addition, registered by the game, not by the published registry or its lock. */
async function addLocal(ids, flags) {
  const [id] = ids;
  if (ids.length !== 1 || !ID.test(id) || !flags.to || flags.from || flags.host.length || flags.theme.length || flags.sheet.length || flags.volume.length || flags.path.length || flags.sixway || flags.events || flags.elements) {
    throw new Fail('Usage in a checkout: node tools/vfx.mjs add <id> --local --to <game> [--force]', 2);
  }
  const vfxDir = resolve(flags.to, 'vfx');
  const lock = readLock(vfxDir);
  if (!lock) throw new Fail(`--local needs an existing install in ${vfxDir}. Run add without --local first.`, 2);
  const js = lock.language === PLAIN;
  if (flags.js && !js) throw new Fail('This install is TypeScript. Omit --js.', 2);
  const root = resolve(import.meta.dirname, '..');
  const source = checkPath(fileOfEffect(id));
  if (!existsSync(join(root, source))) throw new Fail(`No ${source} in this checkout. Run tools/vfx.mjs from the clone containing the effect.`, 2);
  // Keep the downloadable CLI independent of the checkout and its compiler for every other command.
  const { importsOf } = await checkoutModule('registry.mjs');
  const { jsPath, toJavaScript } = await checkoutModule('plain.mjs');
  const plan = new Map();
  function collect(file) {
    const dest = checkPath(js ? jsPath(file) : file);
    if (plan.has(dest)) return;
    const full = join(vfxDir, dest);
    if (file !== source && existsSync(full)) return;
    if (file !== source && !/^(shapes|blocks)\//.test(file)) throw new Fail(`Missing ${dest} in the game. Update the installed runtime first.`);
    if (lock.files[dest]) throw new Fail(`${dest} belongs to the installed registry. Choose a new id or shape name.`);
    const text = readFileSync(join(root, file), 'utf8');
    const data = js ? toJavaScript(file, text) : text;
    if (existsSync(full) && !flags.force && diskHash(full) !== sha256(data)) throw new Fail(`${dest} already exists. Use --force to replace this local effect.`);
    plan.set(dest, data);
    for (const dep of importsOf(file).files) if (!js || !dep.typeOnly) collect(dep.path);
  }
  collect(source);
  for (const [path, data] of plan) writeAtomic(vfxDir, path, data);
  return { vfxDir, files: [...plan.keys()], lines: [
    `import { EFFECTS } from './vfx/${js ? INDEX_JS : INDEX_TS}';`,
    `import localEffect from './vfx/${fileOfEffect(id, js)}';`,
    'effects: [...EFFECTS, localEffect],',
  ] };
}

function setsFor(sets, hosts, themes, extra) {
  const names = ['core'];
  for (const h of hosts) {
    if (!sets[`host:${h}`]) throw new Fail(`No host "${h}". Hosts: ${Object.keys(sets).filter((n) => n.startsWith('host:')).map((n) => n.slice(5)).join(', ')}`, 2);
    names.push(`host:${h}`);
  }
  for (const t of themes) {
    if (t === 'all') {
      if (!sets.themes) throw new Fail(`No theme "${t}". Themes: ${Object.keys(sets).filter((n) => n.startsWith('theme:')).map((n) => n.slice(6)).join(', ')}, all`, 2);
      names.push('themes');
      for (const n of Object.keys(sets)) if (n.startsWith('theme:')) names.push(n);
    } else {
      const name = `theme:${t}`;
      if (!sets[name]) throw new Fail(`No theme "${t}". Themes: ${Object.keys(sets).filter((n) => n.startsWith('theme:')).map((n) => n.slice(6)).join(', ')}, all`, 2);
      names.push(name);
    }
  }
  for (const n of extra) if (sets[n]) names.push(n);
  const out = new Set();
  const visit = (n) => {
    if (out.has(n)) return;
    if (!sets[n]) throw new Fail(`The registry's runtime set "${n}" is missing`);
    out.add(n);
    for (const r of sets[n].requires) visit(r);
  };
  names.forEach(visit);
  return Object.keys(sets).filter((n) => out.has(n));
}

/**
 * Install effects and runtime sets into <to>/vfx/. Plans every file first, fetches and checks every checksum,
 * and only then writes, so a bad download leaves the folder as it was.
 */
async function install({ ids, to, from, hosts, themes, events, elements, force, js = false, sheets = [], sixway = false, sixwaySheets = null, lockedAssets = false, volumes = [], paths = [] }) {
  if (sixway && !sheets.length) throw new Fail('--sixway needs --sheet', 2);
  const target = resolve(to ?? '.');
  const vfxDir = join(target, 'vfx');
  const lock = readLock(vfxDir);
  // One vfx folder holds one kind of file. A JavaScript install stays JavaScript with no flag; a TypeScript one is never mixed.
  const lockJs = lock?.language === PLAIN;
  const mixed = (asked, fix) => new Fail(`${vfxDir} holds TypeScript files and ${asked}: one vfx folder holds one of the two. ${fix}`, 2);
  if (lock && js && !lockJs) throw mixed('--js asks for JavaScript', `To add to it, run the command again without --js. To change it to JavaScript, delete ${vfxDir} and add its effects again with --js.`);
  const { src, index } = await openRegistry(from, js || lockJs);
  const isJs = index.language === PLAIN;
  if (lock && isJs && !lockJs) throw mixed(`${src.label} is a plain JavaScript registry`, `Give the TypeScript registry with --from, or delete ${vfxDir} and add its effects again with --js.`);
  const indexPath = isJs ? INDEX_JS : INDEX_TS;
  const entries = ids.map((id) => entryOf(index, id));
  const sets = await loadRuntime(src, index);
  const lockedSets = lock?.sets ?? [];
  const pick = (given, prefix, fallback) => (given.length > 0 ? given : lockedSets.some((s) => s.startsWith(prefix)) ? [] : fallback ? [fallback] : []);
  const chosenHosts = pick(hosts, 'host:', index.defaults?.host);
  const chosenThemes = pick(themes, 'theme', index.defaults?.theme);
  const extra = [...lockedSets, ...(events ? ['events'] : []), ...(elements ? ['elements'] : [])];
  const setNames = setsFor(sets, chosenHosts, chosenThemes, extra);

  // The plan: path -> wanted checksum, from the runtime sets and every requested effect.
  const plan = new Map();
  const want = (f, from_) => {
    const had = plan.get(f.path);
    if (had && had.sha256 !== f.sha256) throw new Fail(`The registry lists ${f.path} twice with different checksums (${had.from} and ${from_})`);
    plan.set(f.path, { ...f, from: from_ });
  };
  for (const n of setNames) for (const f of sets[n].files) want(f, n);
  const assetSource = () => src.mirrorOf ?? (!isJs ? src : src.url ? urlSource(new URL('../', src.url).href) : dirSource(dirname(src.metaRoot)));
  for (const name of new Set(paths)) {
    if (!PATH_NAMES.has(name)) throw new Fail(`No shipped field path ${name}`, 2);
    for (const ext of ['json', 'bin']) {
      const rel = checkPath(`paths/${name}.${ext}`, { generated: true });
      const entry = index.fieldPaths?.find(f => f.path === rel);
      if (!entry) throw new Fail(`No shipped field path ${name} in ${src.label}`, 2);
      want({ path: rel, ...checkedBytes(entry), asset: assetSource() }, 'pathbake');
    }
  }
  for (const name of new Set(volumes)) {
    if (!['rolling-smoke', 'plume', 'fireball', 'flame', 'puff', 'steam', 'wisp', 'dust', 'dust-ring', 'ember'].includes(name)) throw new Fail('--volume expects a shipped density preset', 2);
    const path = checkPath(`sheets/volumes/${name}.json`);
    const entry = index.volumes?.find(f => f.path === path);
    if (!entry) throw new Fail(`No volume ${name} in ${src.label}`, 2);
    want({ path, ...checkedBytes(entry), asset: assetSource() }, 'volume');
  }
  for (const path of new Set(sheets)) {
    const named = /^[a-z][a-z0-9-]*$/.test(path);
    const match = /(?:^|[\\/])([a-z][a-z0-9-]*)\.json$/.exec(path);
    if (!named && !SHEET_NAMES.has(match?.[1])) throw new Fail('--sheet needs a shipped name or a local simbake preset.json', 2);
    const name = named ? path : match[1];
    if (!SHEET_NAMES.has(name)) throw new Fail(`No shipped sheet ${name} in ${src.label}`, 2);
    const wantSix = sixway || sixwaySheets?.has(name);
    for (const ext of wantSix ? ['json', 'png', 'six.png'] : ['json', 'png']) {
      const file = name + '.' + ext;
      const rel = checkPath('sheets/' + file, { generated: true });
      if (named) {
        const entry = index.sheets?.find(f => f.path === rel);
        if (!entry) {
          if (lockedAssets) continue;
          throw new Fail(`No shipped sheet ${name} in ${src.label}`, 2);
        }
        // Optional data is published once beside the TypeScript sources, even for --js.
        const asset = assetSource();
        want({ path: rel, ...checkedBytes(entry), asset }, 'simbake');
        continue;
      }
      const local = join(dirname(path), file);
      if (!existsSync(local) || !statSync(local).isFile()) throw new Fail('Missing sheet file: ' + local);
      const bytes = readFileSync(local);
      if (ext === 'json') {
        let meta;
        try {
          meta = JSON.parse(bytes);
        } catch {
          throw new Fail('Invalid sheet JSON: ' + local, 2);
        }
        if (!meta || typeof meta !== 'object' || meta.preset !== name) throw new Fail('Sheet preset mismatch: ' + local);
      }
      want({ path: 'sheets/' + file, local, bytes: bytes.length, sha256: sha256(bytes) }, 'simbake');
    }
  }
  const records = [];
  for (const entry of entries) {
    const record = await loadRecord(src, entry);
    if (!record.files.some((f) => f.path === fileOfEffect(entry.id, isJs))) throw new Fail(`effects/${entry.id}.json does not include ${fileOfEffect(entry.id, isJs)}`);
    for (const f of record.files) want(f, entry.id);
    records.push(record);
  }

  const effects = { ...(lock?.effects ?? {}) };
  for (const r of records) {
    // An older install must not shadow a variant alias. Leave direct imports and local files intact.
    for (const old of Object.keys(r.aliasVariants ?? {})) if (index.aliases?.[old] === r.id) delete effects[old];
    effects[r.id] = { hash: r.hash, title: String(r.title ?? ''), files: r.files.map((f) => f.path), ...(r.roles ? { roles: r.roles } : {}),
      ...(r.kindFrom === 'tags' && typeof r.kind === 'string' ? { taggedKind: r.kind } : {}) };
  }
  // Keep direct imports and the index on the same definitions. Generate only this install's data, including
  // earlier adds at their locked versions. Older registries without the data module still install as before.
  const installData = (path, text) => {
    const data = Buffer.from(text);
    plan.set(path, { path, source: plan.get(path), data, sha256: sha256(data), bytes: data.length });
  };
  const installMap = (name, field, valueType) => {
    const path = `core/${name}-data.${isJs ? 'js' : 'ts'}`;
    if (!plan.has(path)) return;
    const maps = Object.fromEntries(Object.keys(effects).sort().filter(id => effects[id][field]).map(id => [id, effects[id][field]]));
    if (!Object.keys(maps).length) return;
    const type = isJs ? '' : `: Readonly<Record<string, ${valueType}>>`;
    installData(path, `export const ${name}Data${type} = ${JSON.stringify(maps)};\n`);
  };
  installMap('role', 'roles', "import('./types.ts').EffectDef['roles']");
  installMap('kind', 'taggedKind', 'string');
  // Include earlier adds and manually supplied pairs, but never probe absent files from the browser.
  const pathData = `hosts/lib/path-data.${isJs ? 'js' : 'ts'}`;
  if (plan.has(pathData)) {
    const present = rel => plan.has(rel) || statSync(join(vfxDir, rel), { throwIfNoEntry: false })?.isFile();
    const names = [...PATH_NAMES].filter(name => present(`paths/${name}.json`) && present(`paths/${name}.bin`));
    const type = isJs ? '' : ': readonly string[]';
    installData(pathData, `export const installedPaths${type} = ${JSON.stringify(names)};\n`);
  }
  const indexText = effectIndexSource(Object.keys(effects).map((id) => fileOfEffect(id, isJs)).sort(), isJs);
  const indexHash = sha256(indexText);

  const lockFiles = { ...(lock?.files ?? {}) };
  const toFetch = [];
  const conflicts = [];
  const kept = [];
  /** Files already installed that the registry has changed since: replaced by this run. */
  const updated = [];
  let unchanged = 0;
  const decide = (rel, wanted, onWrite) => {
    const disk = diskHash(join(vfxDir, ...rel.split('/')));
    const locked = lock?.files?.[rel]?.sha256 ?? null;
    if (disk === wanted) unchanged += 1;
    else if (disk === null || disk === locked) {
      if (disk !== null && rel !== indexPath) updated.push(rel);
      onWrite();
    }
    else if (locked === wanted && !force) kept.push(rel); // edited here, unchanged upstream: keep the edit
    else if (force) onWrite();
    else conflicts.push(rel);
  };
  for (const f of plan.values()) {
    decide(f.path, f.sha256, () => toFetch.push(f));
    lockFiles[f.path] = { sha256: f.sha256, bytes: f.bytes, ...(f.data ? { generated: true } : {}) };
  }
  let writeIndex = false;
  decide(indexPath, indexHash, () => {
    writeIndex = true;
  });
  lockFiles[indexPath] = { sha256: indexHash, bytes: Buffer.byteLength(indexText), generated: true };
  if (conflicts.length > 0) {
    throw new Fail(`Not overwriting ${conflicts.length} file(s) changed in ${vfxDir} that the registry also changed:\n${conflicts.map((c) => `  ${c}`).join('\n')}\nKeep a copy of your edits, then run again with --force to replace them.`);
  }

  // Fetch and check everything before writing anything.
  if (src.fresh) for (const f of plan.values()) if (!f.local && !f.asset) src.fresh(f.path);
  const data = new Map();
  for (const f of toFetch) {
    const bytes = f.local ? readFileSync(f.local) : await (f.asset ?? src).file(f.path);
    const source = f.source ?? f;
    if (bytes.length !== source.bytes || sha256(bytes) !== source.sha256) {
      throw new Fail(`Checksum mismatch for ${f.path} from ${src.label}: nothing was written. ${staleHint(src)}`);
    }
    data.set(f.path, f.data ?? bytes);
  }
  mkdirSync(vfxDir, { recursive: true });
  for (const [rel, bytes] of data) writeAtomic(vfxDir, rel, bytes);
  if (writeIndex) writeAtomic(vfxDir, indexPath, indexText);
  const newLock = {
    format: FORMAT,
    ...(isJs ? { language: PLAIN } : {}),
    registry: { name: 'openvfx', version: String(index.version ?? ''), revision: String(index.revision ?? ''), source: src.record },
    sets: [...new Set([...lockedSets, ...setNames])].sort(),
    effects: sortKeys(effects),
    files: sortKeys(lockFiles),
  };
  writeAtomic(vfxDir, LOCK, `${JSON.stringify(newLock, null, 2)}\n`);
  const packages = [...new Set(newLock.sets.flatMap((n) => sets[n]?.packages ?? []))].sort();
  return { vfxDir, source: src.label, index, sets: newLock.sets, effects: Object.keys(newLock.effects), written: data.size + (writeIndex ? 1 : 0), unchanged, kept, updated, previous: String(lock?.registry?.revision ?? ''), packages, js: isJs, defaulted: { host: hosts.length === 0 && chosenHosts.length > 0, theme: themes.length === 0 && chosenThemes.length > 0 } };
}

function verifyInstall(to) {
  const vfxDir = join(resolve(to ?? '.'), 'vfx');
  const lock = readLock(vfxDir);
  if (!lock) throw new Fail(`No ${LOCK} in ${vfxDir}. Install something first: node vfx.mjs add <id> --to ${to ?? '.'}`);
  const problems = [];
  for (const [rel, f] of Object.entries(lock.files)) {
    const disk = diskHash(join(vfxDir, ...rel.split('/')));
    if (disk === null) problems.push({ path: rel, problem: 'missing' });
    else if (disk !== f.sha256) problems.push({ path: rel, problem: 'changed' });
  }
  return { vfxDir, files: Object.keys(lock.files).length, problems };
}

// ---------------------------------------------------------------- output

function printEntry(e) {
  return `${e.id.padEnd(30)} ${e.title} (${e.timing}${e.verified ? '' : ', not verified'}): ${e.use}`;
}

/**
 * What every effect takes, whatever its file declares, and what each named part takes: the members of Styling and
 * PartStyle in core/types.ts, which the registry lists in index.json. Null for a registry too old to list them.
 */
export function customiseOptions(index) {
  const names = (list) => (Array.isArray(list) && list.length > 0 && list.every((n) => typeof n === 'string' && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(n)) ? list : null);
  const groups = Array.isArray(index?.customise?.groups) && index.customise.groups.every((g) => g && typeof g.name === 'string' && g.name.length <= 60 && names(g.options))
    ? index.customise.groups.map((g) => ({ name: g.name, options: g.options }))
    : null;
  return { options: names(index?.customise?.options), partOptions: names(index?.customise?.partOptions), groups };
}

const num = (n) => String(Number(Number(n).toFixed(3)));
const quote = (s) => `'${safeJsString(String(s))}'`;
const key = (s) => (/^[A-Za-z_$][\w$]*$/.test(s) ? s : quote(s));

/**
 * The parts a game sees drawn in the effect's normal build whatever the play options: not a light or a text alone (a
 * text part draws the play's `text`), not a part only the reduced build has.
 */
function drawnParts(record, withText = false) {
  return (Array.isArray(record.parts) ? record.parts : []).filter((p) => p && !p.reducedOnly && (p.kinds ?? []).some((k) => k !== 'light' && (withText || k !== 'text')));
}

/**
 * Show two colours, dim the first drawn part and switch off the last one. Dimming also works on shadows and
 * white highlights, where a white tint can leave a part unchanged. Move one parameter toward its far end.
 * For continuous positive ranges choose the larger proportional change, as for doubling or halving
 * a radius. For counts choose the direction that adds or removes the most particles.
 */
export function customiseExample(record) {
  const text = Array.isArray(record.needs) && record.needs.includes('text');
  const opts = ['x', 'y', ...(text ? ["text: '+25'"] : []), "colors: ['#ff2d95', '#7a00ff']"];
  const parts = drawnParts(record, text);
  if (parts.length > 0) {
    const style = [`${key(parts[0].name)}: { opacity: 0.5 }`];
    if (parts.length >= 2) style.push(`${key(parts[parts.length - 1].name)}: { off: true }`);
    opts.push(`parts: { ${style.join(', ')} }`);
  }
  const param = Object.entries(record.params ?? {}).find(([, p]) => p.max > p.min);
  if (param) {
    const [name, p] = param;
    const discrete = [p.default, p.min, p.max].every(Number.isInteger);
    const increase = !discrete && p.min > 0 ? p.max / p.default >= p.default / p.min : p.max - p.default >= p.default - p.min;
    const to = increase ? p.max : p.min;
    const v = p.default + (to - p.default) / 2;
    // Keep counts integral. Rounding a narrow range can give the default or a number outside the range.
    const rounded = discrete ? Math.round(v) : Number(v.toPrecision(2));
    const value = rounded !== p.default && rounded >= p.min && rounded <= p.max ? rounded : to;
    opts.push(`params: { ${key(name)}: ${value} }`);
  }
  return `fx.play(${quote(record.id)}, { ${opts.join(', ')} });`;
}

/** One play call that picks the effect's first ready-made variant, or null when it has none. */
export function variantExample(record) {
  const [first] = Array.isArray(record.variants) ? record.variants : [];
  if (!first || typeof first.name !== 'string') return null;
  const text = Array.isArray(record.needs) && record.needs.includes('text') ? ", text: '+25'" : '';
  return `fx.play(${quote(record.id)}, { x, y${text}, variant: ${quote(first.name)} });`;
}

/**
 * Two of the effect's variants that change different things, so a stack of them shows both: the pair whose styles
 * share the fewest options (each parameter and part counted on its own), the earlier pair on a tie. Of the two, the
 * one that sets more options the other leaves alone goes first, since the second is laid over it: the stack then
 * differs from its second variant alone. Null for fewer than two, and null when every pair would play as its second
 * variant alone (see laidOverHides): a stack of those shows nothing a single variant does not.
 */
export function variantPair(record) {
  const list = (Array.isArray(record.variants) ? record.variants : []).filter((v) => v && typeof v.name === 'string');
  const keysOf = (style) => Object.entries(style && typeof style === 'object' ? style : {})
    .flatMap(([k, v]) => (['params', 'parts'].includes(k) && v && typeof v === 'object' ? Object.keys(v).map((n) => `${k}.${n}`) : [k]));
  const hides = (style) => Object.values(style && typeof style.parts === 'object' && style.parts ? style.parts : {}).some((p) => p && p.off === true);
  let best = null;
  for (let i = 0; i < list.length; i += 1) {
    const a = keysOf(list[i].style);
    for (let j = i + 1; j < list.length; j += 1) {
      const b = keysOf(list[j].style);
      const shared = b.filter((k) => a.includes(k)).length;
      // The second is laid over the first, so the first shows only in what the second leaves alone: the one that sets
      // more of its own goes first. A pair in which each sets only what the other does comes last.
      // A variant that switches a part off hides whatever the other one set for that part, so it goes first: laid
      // over it, the other still shows its own colours and settings on what is left.
      const hidesA = hides(list[i].style); const hidesB = hides(list[j].style);
      const turned = hidesA !== hidesB ? hidesB : b.length - shared > a.length - shared;
      const covered = shared === a.length && shared === b.length ? 1 : 0;
      const [under, over] = turned ? [list[j], list[i]] : [list[i], list[j]];
      const hidden = laidOverHides(under.style, over.style) ? 1 : 0;
      if (!best || hidden < best.hidden || (hidden === best.hidden && (covered < best.covered || (covered === best.covered && shared < best.shared)))) {
        best = { hidden, covered, shared, pair: [under.name, over.name] };
      }
    }
  }
  return best && !best.hidden ? best.pair : null;
}

/**
 * Whether style `over`, laid over style `under`, plays exactly as `over` alone (core/style.ts mergeStyles): `under`
 * sets only parameters and colours, `over` sets every one of those parameters, and when `under` sets colours `over`
 * sets them as one colour or a list too, which recolours every role a colour or a list can reach (core/style.ts
 * recolour). Anything else (scale, speed, parts, sounds, colours by role) may still show `under`: not hidden.
 */
export function laidOverHides(under, over) {
  const u = under && typeof under === 'object' ? under : {};
  const o = over && typeof over === 'object' ? over : {};
  const onlyReplaced = (s) => Object.keys(s).every((k) => k === 'params' || k === 'colors');
  if (!onlyReplaced(u) || !onlyReplaced(o)) return false;
  const up = u.params && typeof u.params === 'object' ? u.params : {};
  const op = o.params && typeof o.params === 'object' ? o.params : {};
  if (!Object.keys(up).every((n) => Object.hasOwn(op, n))) return false;
  const whole = (c) => typeof c === 'string' || typeof c === 'number' || Array.isArray(c);
  return u.colors === undefined || (whole(u.colors) && whole(o.colors));
}

/** One play call that stacks two of the effect's variants, the second laid over the first, or null with fewer than two. */
export function stackedExample(record) {
  const pair = variantPair(record);
  if (!pair) return null;
  const text = Array.isArray(record.needs) && record.needs.includes('text') ? ", text: '+25'" : '';
  return `fx.play(${quote(record.id)}, { x, y${text}, variant: [${pair.map(quote).join(', ')}] });`;
}

/** Words a JavaScript variable cannot be named. */
const RESERVED = new Set(('await break case catch class const continue debugger default delete do else enum export extends false finally for function if '
  + 'implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void '
  + 'while with yield arguments eval fx x y').split(' '));

/**
 * A play kept by its handle and restyled while it runs: fainter, and its last drawn part (the one that lingers, more
 * often than not) recoloured and larger. The handle is named after the effect (`impact.hit-spark` is `hitSpark`); a
 * name JavaScript keeps for itself gets `Fx` after it (`shield.break` is `breakFx`), one that starts with a digit `fx` before it.
 */
export function restyleExample(record) {
  const text = Array.isArray(record.needs) && record.needs.includes('text');
  const bare = String(record.id).split('.').pop().replace(/-(\w)/g, (_, c) => c.toUpperCase()).replace(/[^\w$]/g, '') || 'played';
  const name = RESERVED.has(bare) ? `${bare}Fx` : /^\d/.test(bare) ? `fx${bare}` : bare;
  const part = drawnParts(record, text).pop();
  const parts = part ? `, parts: { ${key(part.name)}: { colors: '#7cff6b', size: 1.5 } }` : '';
  return `const ${name} = fx.play(${quote(record.id)}, { x, y${text ? ", text: '+25'" : ''} }); ${name}.style({ opacity: 0.6${parts} });`;
}

/** One play call that plays take 7 of the effect (Styling.vary), or null when it declares no parameters to move. */
export function takeExample(record) {
  if (Object.keys(record.params ?? {}).length === 0) return null;
  const text = Array.isArray(record.needs) && record.needs.includes('text') ? ", text: '+25'" : '';
  return `fx.play(${quote(record.id)}, { x, y${text}, vary: 7 });`;
}

/**
 * A combo of two takes of the effect, the second a moment later (VfxOptions.combos): the `combos` entry for the
 * options of createVfx, and the play call that starts it by its name, `<id>.twice`.
 */
export function comboExample(record) {
  const name = `${record.id}.twice`;
  const takes = Object.keys(record.params ?? {}).length > 0;
  const steps = [`{ effect: ${quote(record.id)}${takes ? ', vary: 1' : ''} }`, `{ effect: ${quote(record.id)}${takes ? ', vary: 2' : ''}, delay: 0.3 }`];
  const text = Array.isArray(record.needs) && record.needs.includes('text') ? ", text: '+25'" : '';
  return { options: `combos: { ${quote(name)}: { steps: [${steps.join(', ')}] } }`, play: `fx.play(${quote(name)}, { x, y${text} });` };
}

/**
 * The effect in made styles and elements (core/mix.ts): `mix` in a style half way between the first two themes of the
 * registry, `element` in an element made from one colour (null unless the effect is elemental), `generated` in
 * generated style number 7, and for an elemental effect generated element number 7 too.
 */
export function endlessExamples(record, themes = []) {
  const [a, b] = themes;
  const text = Array.isArray(record.needs) && record.needs.includes('text') ? ", text: '+25'" : '';
  const play = (o) => `fx.play(${quote(record.id)}, { x, y${text}, ${o} });`;
  return {
    mix: a && b ? play(`theme: mixThemes(${a}, ${b}, 0.5)`) : null,
    element: record.elemental === true ? play("element: makeElement({ color: '#7cff6b' })") : null,
    generated: play(`theme: themeFrom(7, THEMES)${record.elemental === true ? ', element: elementFrom(7)' : ''}`),
  };
}

/** The camera feel an effect asks for, in numbers: what on.feel receives at intensity 1 with no shake, zoom or hitstop option. */
function feelText(feel) {
  if (!Array.isArray(feel) || feel.length === 0) return 'none';
  return feel.map((f) => {
    const what = [f.shake > 0 ? `shake ${num(f.shake)}` : '', f.zoom > 0 ? `zoom ${num(f.zoom)}` : '', f.hitstop > 0 ? `hit-stop ${num(f.hitstop)} ms` : ''].filter(Boolean);
    return `${what.join(', ') || 'nothing'} ${f.when === 'stop' ? `${num(f.at)} s after stop` : `at ${num(f.at)} s`}`;
  }).join('; ');
}

const preRollHint = (record) => `Loops: add \`offset: ${record.duration}\` (one cycle in effect seconds) to start full.`;

function briefInfo(record, entry, index, three, common = true) {
  const lines = [`${record.id}: ${record.title}`, record.use];
  const cyclic = ['loop', 'sustained', 'reactive'].includes(record.timing);
  const screen = placementOf(record) === 'screen';
  const center = record.center?.some((n) => n !== 0) ? ` at [${record.center.join(',')}]` : '';
  const max = typeof record.extentMax === 'number' && record.extentMax !== record.extent ? ` (max ${num(record.extentMax)})` : '';
  lines.push(`${record.timing} ${num(record.duration)}s${cyclic ? `/cycle until stop or hold; release ${record.release}s` : ''}; ${screen ? 'full screen' : `reach ${record.extent}${max} units${center}`}; elemental: ${record.elemental ? 'yes' : 'no'}; verified: ${entry.verified ? 'yes' : 'no'}`);
  lines.push(`Placement: ${placementText(record, false)}`);
  if (record.timing === 'loop') lines.push(preRollHint(record));
  lines.push(`Needs: ${record.needs?.join(', ') || 'none'}${record.target ? (three ? '; target [x,y,z]' : '; target [x,y]') : ''}`);
  if (record.inputs?.length) lines.push(`Inputs (handle.set): ${record.inputs.join(', ')}`);
  if (record.bindings?.length) lines.push(`Events: ${record.bindings.map((b) => b.event).join(', ')}`);
  if (record.signals?.length) lines.push(`Signals: ${record.signals.map((s) => `${s.name} at ${num(s.at)}s`).join(', ')}`);
  const sounds = [...new Set((record.sounds ?? []).map((s) => s.name))];
  lines.push(`Sounds: ${sounds.join(', ') || 'none'}; full-screen flash: ${record.flashes ? 'yes' : 'no'}; camera: ${feelText(record.feel)}`);
  lines.push(`Files: ${record.files.map((f) => f.path).join(', ')}; runtime: ${record.requires?.join(', ') || 'none'}`);
  lines.push(`Install: node vfx.mjs add ${record.id} --to .${three ? ' --host three' : ''}${index?.language === PLAIN ? ' --js' : ''}`);
  if (common) {
    const { options, groups, partOptions } = customiseOptions(index);
    const names = groups?.flatMap((g) => g.options) ?? options;
    if (names?.length) lines.push(`Options: ${names.join(',')}`);
    if (partOptions) lines.push(`Part options: ${partOptions.join(',')}`);
  }
  const params = Object.entries(record.params ?? {});
  if (params.length) lines.push('Params:');
  for (const [name, p] of params) lines.push(`${name} ${p.default} [${p.min} to ${p.max}]: ${p.about}`);
  if (Array.isArray(record.variants)) {
    lines.push(record.variants.length ? 'Variants:' : 'Variants: none');
    for (const v of record.variants) lines.push(`${v.name}: ${v.about}`);
  }
  const parts = record.parts?.map((p) => `${p.name} (${(p.kinds ?? []).join(',')}${p.reducedOnly ? ', reduced motion only' : ''})`);
  lines.push(`Parts: ${parts ? parts.join(', ') || 'none named' : 'not listed'}${record.unnamedLayers > 0 ? `; unnamed: ${record.unnamedLayers}` : ''}`);
  lines.push('Snippet:', String(record.snippet ?? ''));
  return lines.join('\n');
}

function printInfo(record, entry, index, three) {
  const L = [`${record.id}: ${record.title}`, record.use, ''];
  const cyclic = ['loop', 'sustained', 'reactive'].includes(record.timing);
  L.push(`Timing: ${record.timing}, ${Number(record.duration.toFixed(3))} s${cyclic ? ` per cycle; runs until handle.stop() or the hold option (ends over ${record.release} s)` : ''}.`);
  L.push(`Placement: ${placementText(record, false)}.`);
  if (record.timing === 'loop') L.push(preRollHint(record));
  const screenOnly = placementOf(record) === 'screen';
  const reach = typeof record.extentMax === 'number' && record.extentMax !== record.extent ? `; largest reach ${num(record.extentMax)} units, with its parameters at their largest` : '';
  L.push(`Size: ${screenOnly ? 'covers the whole screen' : `about ${record.extent} units from its centre${record.center?.some((n) => n !== 0) ? ` at [${record.center.join(', ')}]` : ''}${reach}`}. Elemental: ${record.elemental ? 'yes' : 'no'}. Needs: ${record.needs?.length ? record.needs.join(', ') : 'nothing beyond drawing'}.`);
  L.push(`Verified: ${entry.verified ? 'yes' : 'no'}.`);
  const params = Object.entries(record.params ?? {});
  if (params.length > 0) {
    L.push('', 'Parameters (play option params):');
    for (const [name, p] of params) L.push(`  ${name.padEnd(14)} default ${p.default}, ${p.min}..${p.max}: ${p.about}`);
  }
  if (record.inputs?.length) L.push(`Live inputs (handle.set while it runs): ${record.inputs.join(', ')}`);
  if (record.target) L.push(three ? 'Aims at target: [x, y, z] in world units.' : 'Aims at the target play option ([x, y] in host coordinates).');
  const { options, partOptions, groups } = customiseOptions(index);
  L.push('', 'Customise (any effect; in the play or cue options, an event binding, or styles for the whole game; llms.txt explains each):');
  if (groups) for (const g of groups) L.push(`  ${g.name}: ${g.options.join(', ')}`);
  else L.push(`  ${options ? options.join(', ') : 'see "Customise any effect" in llms.txt'}`);
  if (Array.isArray(record.parts)) {
    const parts = record.parts.map((p) => `${p.name} (${(p.kinds ?? []).join(', ')}${p.reducedOnly ? ', reduced motion only' : ''})`);
    L.push(`  Parts${partOptions ? `, each taking { ${partOptions.join(', ')} }` : ''}: ${parts.join(', ') || 'none named'}`);
    if (record.unnamedLayers > 0) L.push(`  ${record.unnamedLayers} layer${record.unnamedLayers > 1 ? 's have' : ' has'} no name, so the parts option cannot reach ${record.unnamedLayers > 1 ? 'them' : 'it'}.`);
  } else L.push('  Parts: this registry does not list them.');
  if (Array.isArray(record.variants) && record.variants.length > 0) {
    L.push('  Variants (the variant option, a ready-made restyle):');
    for (const v of record.variants) L.push(`    ${v.name}: ${v.about}`);
  } else if (Array.isArray(record.variants)) L.push('  Variants: none.');
  const coords = (line) => three ? line.replace('{ x, y', '{ x, y, z') : line;
  L.push(`  Example: ${coords(customiseExample(record))}`);
  const variant = variantExample(record);
  if (variant) L.push(`  Variant example: ${coords(variant)}`);
  const stacked = stackedExample(record);
  if (stacked) L.push(`  Stacked variants: ${coords(stacked)}`);
  L.push(`  Restyle while it plays: ${coords(restyleExample(record))}`);
  const take = takeExample(record);
  if (take) L.push(`  A take by number (each parameter moved inside its range, the same for the same number): ${coords(take)}`);
  const combo = comboExample(record);
  L.push(`  In a combo, in the options of createVfx: ${combo.options}`, `  Then play the combo by its name: ${coords(combo.play)}`);
  const endless = endlessExamples(record, index?.themes ?? []);
  if (endless.mix) L.push(`  In a style between two (mixThemes, from ./vfx/core/mix.${index?.language === PLAIN ? 'js' : 'ts'} like the others here): ${coords(endless.mix)}`);
  if (endless.element) L.push(`  In an element made from one colour (makeElement): ${coords(endless.element)}`);
  L.push(`  In generated style ${record.elemental === true ? 'and element ' : ''}number 7 (themeFrom${record.elemental === true ? ', elementFrom' : ''}; THEMES needs --theme all): ${coords(endless.generated)}`);
  if (record.bindings?.length) L.push('', `Game events that play it (fx.cue): ${record.bindings.map((b) => b.event).join(', ')}`);
  if (record.signals?.length) L.push(`Signals (the onSignal play option, or on.signal for every effect): ${record.signals.map((s) => `${s.name} at ${Number(s.at.toFixed(3))} s`).join(', ')}`);
  const sounds = [...new Set((record.sounds ?? []).map((s) => s.name))];
  L.push(`Sounds: ${sounds.join(', ') || 'none'}. Full-screen flash: ${record.flashes ? 'yes' : 'no'}.`);
  L.push(`Camera feel: ${feelText(record.feel)}.${record.feel?.length ? ' Sent to on.feel (--host feel applies it). Shake and zoom grow with intensity (up to 1.5x); the shake, zoom and hitstop options each scale their own, 0 for none.' : ''}`);
  L.push('', `Files: ${record.files.map((f) => f.path).join(', ')} (plus the shared runtime: ${(record.requires ?? []).join(', ') || 'none'})`);
  L.push(`Install: node vfx.mjs add ${record.id} --to .${three ? ' --host three' : ''}${index?.language === PLAIN ? ' --js' : ''}`, '', 'Snippet (fx is the player, host.vfx):', ...String(record.snippet ?? '').split('\n').map((l) => `  ${l}`));
  return L.join('\n');
}

// ---------------------------------------------------------------- commands

export async function main(argv, out = console.log) {
  const [command, ...rest] = argv;
  const { words: args, flags } = parseArgs(rest, command);
  if (flags.help) {
    out(HELP);
    return 0;
  }
  const emit = (value, text) => out(flags.json ? JSON.stringify(value, null, 2) : text);
  switch (command) {
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      out(HELP);
      return 0;
    case 'search': {
      if (args.length === 0) throw new Fail('Give some words to search for: node vfx.mjs search explosion', 2);
      const src = openSource(flags.from);
      const index = await loadIndex(src);
      const matches = await sourceRank(src, index, args.join(' '), { limit: Number(flags.limit ?? 10), lang: flags.lang });
      const hits = searchRows(index, matches);
      emit(hits, hits.length > 0 ? hits.map(printEntry).join('\n') : `No effect matches "${args.join(' ')}". Try a plainer word, such as hit, pickup, rain or explosion.`);
      return 0;
    }
    case 'find': {
      const queries = flags.each || flags['each-file'] ? bulkQueries(args, flags['each-file']) : null;
      if (!queries && args.length === 0) throw new Fail('Give some words to find: node vfx.mjs find "red explosion" --code', 2);
      const profile = findProfile(flags);
      const src = openSource(flags.from);
      const index = await loadIndex(src);
      if (queries) return bulkFind(src, index, queries, flags, profile, emit);
      const query = args.join(' ');
      const store = await keywordStore(src, flags.revision);
      const { matches, indexed, revision } = await searchStore(src, store, index, query, Number(flags.limit ?? 5), profile, flags.lang);
      // Keep the request URL in the build field for existing clients.
      const oc = classifyOutcome(matches, query);
      const { weak, best } = weakness(matches);
      const three = flags.host.includes('three');
      const entries = new Map(index.effects.map(e => [e.id, e]));
      const recordCache = new Map();
      const fb = oc.outcome === 'nothing_fits' ? await resolveNothingFitsFallback(query) : undefined;
      const hint = oc.outcome === 'nothing_fits' ? buildHint(best, query, fb) : undefined;
      if (matches.length === 0) {
        const emptyCode = !flags.code ? undefined : (fb?.code ?? `// ${safeComment(query)} (none — no matching effect; draw directly)`);
        emit({ query, outcome: 'nothing_fits', ...(fb ? { fallback: fb } : {}), matches, weak, build: BUILD_URL, ...(emptyCode ? { code: emptyCode } : {}) }, [hint, ...(emptyCode && emptyCode !== hint ? ['', emptyCode] : [])].join('\n'));
        return 0;
      }
      const extras = await finishMatches(src, entries, matches, query, recordCache);
      describeMatches(matches, entries);
      const lines = matches.map((m, i) => matchLine(m, i, three));
      if (!indexed) lines.push('(searched index.json: this registry has no keyword index, so no links)');
      else lines.push(`(keyword index revision ${revision}; pin it with --revision ${revision})`);
      const cLines = closestLines(oc, entries);
      const alts = (oc.alternatives ?? []).slice(0, 2).map((a) => {
        const e = entries.get(a.id);
        return { id: a.id, summary: e ? effectSummary(e.title ?? a.id, e.use, e.kind) : a.summary };
      });
      if (cLines.length) lines.push(...cLines);
      else if (hint) lines.push(hint);
      const topExtras = [
        ...cLines,
        ...(extras.get(matches[0]) ?? []),
      ];
      const topRecords = matches[0].steps.map((s) => recordCache.get(s.effect) ?? entries.get(s.effect));
      const threePlayCode = three && flags.code && oc.outcome !== 'nothing_fits' ? threePlay(matches[0], topRecords, query, flags.char) : '';
      const threeCharNote = flags.char === undefined && /\bradius:\s*[\d.]/.test(threePlayCode) ? [DEFAULT_CHAR_HEADER_3D] : [];
      const code = !flags.code ? undefined
        : oc.outcome === 'nothing_fits'
          ? (fb?.code ?? `// ${safeComment(query)} (none — no matching effect; draw directly)`)
        : three
          ? threeSnippet(matches[0].steps, [...threeCharNote, threePlayCode, ...topExtras.map((line) => safeComment(line))], matches[0].profile, flags.js)
          : pageCode(matches[0], index, query, revision, oc.outcome === 'closest' ? undefined : hint, flags.lang, topExtras, topRecords, flags.char);
      if (code) lines.push('', code);
      emit({
        query, revision, outcome: oc.outcome,
        ...(oc.differs ? { differs: oc.differs } : {}),
        ...(oc.outcome === 'closest' && alts.length ? { alternatives: alts } : {}),
        ...(fb ? { fallback: fb } : {}),
        matches, weak, ...(weak ? { build: BUILD_URL } : {}), ...(code ? { code } : {}),
      }, lines.join('\n'));
      return 0;
    }
    case 'info': {
      if (!args.length || (!flags.brief && args.length !== 1)) throw new Fail('Give one effect id, or use info --brief for several: node vfx.mjs info impact.hit-spark', 2);
      // With --js, or in a folder whose install is JavaScript, the record and its file names are the JavaScript ones.
      let lockJs = false;
      try {
        lockJs = readLock(join(resolve(flags.to ?? '.'), 'vfx'))?.language === PLAIN;
      } catch {
        lockJs = false;
      }
      const { src, index } = await openRegistry(flags.from, flags.js === true || lockJs);
      const three = flags.host.includes('three');
      const entries = args.map(id => entryOf(index, id));
      const records = [], descriptions = [];
      for (const entry of entries) {
        const record = await loadRecord(src, entry);
        record.snippet = three ? threeInfo(record, index.language === PLAIN, flags.char) : buildPlayCode(record, {}, flags.char !== undefined ? { char: flags.char } : {});
        if (flags.json) {
          const customise = { ...customiseOptions(index), example: customiseExample(record), variantExample: variantExample(record), stackedExample: stackedExample(record), restyleExample: restyleExample(record), takeExample: takeExample(record), comboExample: comboExample(record), endlessExamples: endlessExamples(record, index?.themes ?? []) };
          records.push({ ...record, verified: entry.verified, customise });
        } else descriptions.push(flags.brief ? briefInfo(record, entry, index, three, !descriptions.length) : printInfo(record, entry, index, three));
      }
      emit(records.length === 1 ? records[0] : records, descriptions.join('\n\n'));
      return 0;
    }
    case 'add':
    case 'update': {
      if (flags.local) {
        const r = await addLocal(args, flags);
        emit(r, [`Copied to ${r.vfxDir} (outside the lock): ${r.files.join(', ')}`,
          'Imports from the game root (keep an existing EFFECTS import):', ...r.lines.slice(0, 2),
          'In the host options:', r.lines[2]].join('\n'));
        return 0;
      }
      let ids = args;
      let source = flags.from;
      let sheets = flags.sheet;
      let volumes = flags.volume;
      let paths = flags.path;
      let sixwaySheets = null;
      let lockedAssets = false;
      if (command === 'update') {
        if (args.length > 0) throw new Fail('update takes no ids; it re-installs everything in the lock', 2);
        const lock = readLock(join(resolve(flags.to ?? '.'), 'vfx'));
        if (!lock) throw new Fail(`Nothing installed in ${resolve(flags.to ?? '.')}`, 2);
        ids = Object.keys(lock.effects);
        source ??= isUrl(lock.registry?.source ?? '') ? lock.registry.source : undefined;
        const lockedFiles = Object.keys(lock.files);
        const lockedPaths = [...PATH_NAMES].filter((n) => lockedFiles.includes(`paths/${n}.json`) && lockedFiles.includes(`paths/${n}.bin`));
        const lockedVolumes = lockedFiles.map((f) => /^sheets\/volumes\/([a-z][a-z0-9-]*)\.json$/.exec(f)?.[1]).filter(Boolean);
        const lockedSheets = [...SHEET_NAMES].filter((n) => lockedFiles.includes(`sheets/${n}.json`) && lockedFiles.includes(`sheets/${n}.png`));
        const lockedSixway = new Set(lockedSheets.filter((n) => lockedFiles.includes(`sheets/${n}.six.png`)));
        paths = [...new Set([...lockedPaths, ...paths])];
        volumes = [...new Set([...lockedVolumes, ...volumes])];
        sheets = [...new Set([...lockedSheets, ...sheets])];
        if (lockedSixway.size > 0) sixwaySheets = lockedSixway;
        lockedAssets = true;
      } else if (ids.length === 0 && flags.host.length === 0 && flags.theme.length === 0 && flags.sheet.length === 0 && flags.volume.length === 0 && flags.path.length === 0 && !flags.events && !flags.elements) {
        throw new Fail('Give at least one effect id: node vfx.mjs add impact.hit-spark --to .', 2);
      }
      for (const id of ids) if (!ID.test(id)) {
        const index = await loadIndex(openSource(source));
        entryOf(index, id);
      }
      const r = await install({ ids, to: flags.to, from: source, hosts: flags.host, themes: flags.theme, sheets, sixway: flags.sixway, sixwaySheets, lockedAssets, volumes, paths, events: flags.events, elements: flags.elements, force: flags.force, js: flags.js === true });
      const lines = [
        `Installed into ${r.vfxDir} from ${r.source} (registry ${r.index.version}, revision ${r.index.revision}).`,
        `Effects: ${r.effects.join(', ') || 'none'}`,
        `Runtime: ${r.sets.join(', ')}${r.defaulted.host || r.defaulted.theme ? ' (default host/theme; choose with --host and --theme)' : ''}`,
        `${r.written} file(s) written, ${r.unchanged} already up to date${r.kept.length ? `, ${r.kept.length} kept with your local edits: ${r.kept.join(', ')}` : ''}.`,
      ];
      // Never replace installed files silently: say which ones moved to a newer registry revision.
      if (r.updated.length > 0) {
        lines.push(`${r.updated.length} of the written file(s) were already installed and are now updated to registry revision ${r.index.revision}${r.previous && r.previous !== String(r.index.revision) ? ` (was ${r.previous})` : ''}: ${r.updated.slice(0, 8).join(', ')}${r.updated.length > 8 ? `, and ${r.updated.length - 8} more` : ''}.`);
      }
      if (r.packages.includes('three')) {
        lines.push(`Pass your game's own three.js to mountThree(THREE, ...). Import it from wherever your game gets it. The host needs no bare 'three' import or import map at runtime.${r.js ? '' : ' TypeScript reads its types from the three package, so keep it installed for type checking.'}`);
      }
      const otherPackages = r.packages.filter((pkg) => pkg !== 'three');
      if (otherPackages.length > 0) lines.push(`Your game must also provide the package(s): ${otherPackages.join(', ')}`);
      if (r.js) {
        lines.push('The files are plain JavaScript modules: a page loads them with <script type="module"> and no build step, served over http (not opened as a file).');
        lines.push("Next: import { EFFECTS } from './vfx/effects/index.js' and pass it to your host; node vfx.mjs info <id> prints a snippet.");
      } else lines.push("Next: import { EFFECTS } from './vfx/effects/index.ts' and pass it to your host; node vfx.mjs info <id> prints a snippet.");
      emit({ vfx: r.vfxDir, source: r.source, version: r.index.version, revision: r.index.revision, ...(r.js ? { language: PLAIN } : {}), effects: r.effects, sets: r.sets, written: r.written, unchanged: r.unchanged, kept: r.kept, updated: r.updated, packages: r.packages }, lines.join('\n'));
      return 0;
    }
    case 'verify': {
      const r = verifyInstall(flags.to);
      emit(r, r.problems.length === 0 ? `OK: all ${r.files} files in ${r.vfxDir} match ${LOCK}.` : `${r.problems.length} of ${r.files} files differ from ${LOCK}:\n${r.problems.map((p) => `  ${p.problem}: ${p.path}`).join('\n')}`);
      return r.problems.length === 0 ? 0 : 1;
    }
    case 'list': {
      const vfxDir = join(resolve(flags.to ?? '.'), 'vfx');
      const lock = readLock(vfxDir);
      if (!lock) throw new Fail(`Nothing installed in ${vfxDir}`, 2);
      const effects = Object.entries(lock.effects).map(([id, e]) => `  ${id.padEnd(30)} ${e.title ?? ''}`);
      emit(lock, [`${vfxDir}: registry ${lock.registry?.version} revision ${lock.registry?.revision}${lock.language === PLAIN ? ', plain JavaScript' : ''}`, `Effects (${effects.length}):`, ...effects, `Runtime: ${lock.sets.join(', ')}`, `${Object.keys(lock.files).length} files`].join('\n'));
      return 0;
    }
    default:
      throw new Fail(`Unknown command "${command}". Commands: search, find, info, add, list, verify, update. Run: node vfx.mjs help`, 2);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }, (error) => {
    const json = process.argv.includes('--json');
    const message = error instanceof Fail ? error.message : `Failed: ${error instanceof Error ? error.message : String(error)}`;
    console.error(json ? JSON.stringify({ error: message }) : message);
    process.exitCode = error instanceof Fail ? error.code : 1;
  });
}
