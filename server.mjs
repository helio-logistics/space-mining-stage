import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = fileURLToPath(new URL('.', import.meta.url));
const publicDir = join(__dirname, 'public');
const port = Number(process.env.PORT || 4179);
const host = process.env.HOST || '127.0.0.1';
const cache = new Map();

const NASA = {
  cad: 'https://ssd-api.jpl.nasa.gov/cad.api',
  sbdb: 'https://ssd-api.jpl.nasa.gov/sbdb.api',
  sbdbQuery: 'https://ssd-api.jpl.nasa.gov/sbdb_query.api',
  horizons: 'https://ssd.jpl.nasa.gov/api/horizons.api',
  donki: 'https://api.nasa.gov/DONKI/notifications'
};

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

export const CURATED_TARGETS = [
  {
    designation: '101955', name: 'Bennu', featured: true,
    diameterKm: 0.492, h: 20.54,
    orbit: { epoch: 2460600.5, a: 1.1264, e: 0.2037, i: 6.0349, om: 2.0609, w: 66.2231, ma: 101.7039 },
    model: { type: 'nasa-glb', url: '/assets/models/bennu.glb', credit: 'NASA/JPL 3D Resources' },
    spectral: { class: 'B', system: 'SMASSII', status: 'measured', source: 'NASA/JPL SBDB + OSIRIS-REx' }
  },
  {
    designation: '25143', name: 'Itokawa', featured: true,
    diameterKm: 0.33, h: 19.2,
    orbit: { epoch: 2460600.5, a: 1.324, e: 0.280, i: 1.622, om: 69.08, w: 162.81, ma: 112.4 },
    model: { type: 'nasa-glb', url: '/assets/models/itokawa.glb', credit: 'NASA/JPL 3D Resources' },
    spectral: { class: 'S', system: 'SMASSII', status: 'measured', source: 'NASA/JPL SBDB' }
  },
  {
    designation: '433', name: 'Eros', featured: true,
    diameterKm: 16.84, h: 10.38,
    orbit: { epoch: 2460600.5, a: 1.458, e: 0.223, i: 10.829, om: 304.32, w: 178.90, ma: 263.1 },
    model: { type: 'nasa-glb', url: '/assets/models/eros.glb', credit: 'NASA/JPL 3D Resources' },
    spectral: { class: 'S', system: 'SMASSII', status: 'measured', source: 'NASA/JPL SBDB' }
  },
  {
    designation: '4', name: 'Vesta', featured: true,
    diameterKm: 525.4, h: 3.25,
    orbit: { epoch: 2460600.5, a: 2.362, e: 0.089, i: 7.142, om: 103.71, w: 151.20, ma: 250.0 },
    model: { type: 'nasa-glb', url: '/assets/models/vesta.glb', credit: 'NASA/JPL 3D Resources' },
    spectral: { class: 'V', system: 'SMASSII', status: 'measured', source: 'NASA/JPL SBDB + Dawn VIR' }
  }
];

export function safeNumber(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function readField(row, fields, field) {
  const index = fields.indexOf(field);
  return index >= 0 ? row[index] : null;
}

export function estimateDiameterKm(h) {
  if (!Number.isFinite(h)) return null;
  return 1329 / Math.sqrt(0.14) * 10 ** (-0.2 * h);
}

export function seededHash(text = '') {
  let hash = 2166136261;
  for (const char of String(text)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function resourceProfileForTaxonomy(taxonomy) {
  const tax = String(taxonomy || '').trim().toUpperCase();
  let profile = { dominant: 'unknown', volatiles: 18, silicates: 35, ironNickel: 22, pgm: 14, carbonaceous: 20, rareEarth: 18 };
  if (/^(B|C|CB|CH|CG|CGB|F)/.test(tax)) profile = { dominant: 'volatiles', volatiles: 82, silicates: 44, ironNickel: 28, pgm: 20, carbonaceous: 88, rareEarth: 31 };
  else if (/^(S|SA|SK|SL|SQ|SR|Q|A|R)/.test(tax)) profile = { dominant: 'silicates', volatiles: 12, silicates: 88, ironNickel: 61, pgm: 42, carbonaceous: 12, rareEarth: 38 };
  else if (/^(V)/.test(tax)) profile = { dominant: 'silicates', volatiles: 7, silicates: 96, ironNickel: 52, pgm: 24, carbonaceous: 6, rareEarth: 56 };
  else if (/^(X|XC|XE|XK|M|E)/.test(tax)) profile = { dominant: 'metals', volatiles: 9, silicates: 48, ironNickel: 91, pgm: 79, carbonaceous: 14, rareEarth: 34 };
  else if (/^(D|P|T)/.test(tax)) profile = { dominant: 'carbonaceous', volatiles: 75, silicates: 31, ironNickel: 18, pgm: 13, carbonaceous: 92, rareEarth: 24 };
  return {
    dominant: profile.dominant,
    values: { volatiles: profile.volatiles, silicates: profile.silicates, ironNickel: profile.ironNickel, pgm: profile.pgm, goldPgm: profile.pgm, rareEarth: profile.rareEarth, hydration: profile.volatiles, carbonaceous: profile.carbonaceous },
    confidence: tax ? 0.58 : 0.18,
    basis: tax ? 'taxonomic-inference' : 'unknown-composition'
  };
}

function spectralRecord({ bus, tholen, albedo, rotationHours, fallback }) {
  const spectralClass = String(bus || tholen || fallback?.class || '').trim() || null;
  return {
    class: spectralClass,
    system: bus ? 'SMASSII' : tholen ? 'Tholen' : fallback?.system || null,
    status: bus || tholen ? 'measured-classification' : fallback?.status || 'unknown',
    albedo: safeNumber(albedo, fallback?.albedo ?? null),
    rotationHours: safeNumber(rotationHours, fallback?.rotationHours ?? null),
    source: bus || tholen ? 'NASA/JPL SBDB' : fallback?.source || null
  };
}

export async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

async function fetchJson(url, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' }
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function withCache(key, ttlMs, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.time < ttlMs) return { value: hit.value, state: 'cached' };
  try {
    const value = await loader();
    cache.set(key, { time: Date.now(), value });
    return { value, state: 'live' };
  } catch (error) {
    if (hit) return { value: hit.value, state: 'stale', error };
    throw error;
  }
}

export function normalizeCad(payload) {
  const fields = payload.fields || [];
  const rows = Array.isArray(payload.data) ? payload.data : [];
  return rows.slice(0, 20).map((row, index) => {
    const h = safeNumber(readField(row, fields, 'h'));
    const measuredDiameter = safeNumber(readField(row, fields, 'diameter'));
    const distanceAu = safeNumber(readField(row, fields, 'dist'));
    const designation = String(readField(row, fields, 'des') || index);
    return {
      id: `neo-${designation.replace(/\s+/g, '-').toLowerCase()}`,
      kind: 'asteroid',
      name: String(readField(row, fields, 'fullname') || designation).trim(),
      designation,
      featured: false,
      closeApproach: {
        date: readField(row, fields, 'cd') || null,
        distanceAu,
        distanceLd: distanceAu ? distanceAu * 389.174 : null,
        velocityKms: safeNumber(readField(row, fields, 'v_rel')),
        timeUncertainty: readField(row, fields, 't_sigma_f') || null
      },
      diameterKm: measuredDiameter ?? estimateDiameterKm(h),
      h,
      orbit: null,
      model: { type: 'procedural', seed: seededHash(designation), credit: 'Illustrative procedural model' },
      quality: {
        orbit: 'pending',
        diameter: measuredDiameter ? 'measured' : h ? 'estimated-from-H' : 'unknown'
      },
      provenance: { source: 'NASA/JPL CNEOS CAD', retrievedAt: new Date().toISOString() }
    };
  });
}

function parameterMap(entries = []) {
  return Object.fromEntries(entries.map((entry) => [entry.name, safeNumber(entry.value, entry.value)]));
}

export function mergeSbdb(target, payload) {
  if (!payload?.orbit) return target;
  const elements = parameterMap(payload.orbit.elements);
  const physical = parameterMap(payload.phys_par);
  const measuredDiameter = safeNumber(physical.diameter);
  const spectral = spectralRecord({ bus: physical.spec_B, tholen: physical.spec_T, albedo: physical.albedo, rotationHours: physical.rot_per, fallback: target.spectral });
  return {
    ...target,
    name: payload.object?.shortname || target.name,
    orbit: {
      epoch: safeNumber(payload.orbit.epoch),
      a: safeNumber(elements.a), e: safeNumber(elements.e), i: safeNumber(elements.i),
      om: safeNumber(elements.om), w: safeNumber(elements.w), ma: safeNumber(elements.ma)
    },
    diameterKm: measuredDiameter ?? target.diameterKm,
    h: safeNumber(physical.H, target.h),
    spectral,
    resourceProfile: resourceProfileForTaxonomy(spectral.class),
    quality: {
      orbit: payload.orbit.condition_code === '0' ? 'well-constrained' : 'measured',
      diameter: measuredDiameter ? 'measured' : target.quality?.diameter || 'unknown',
      conditionCode: payload.orbit.condition_code ?? null,
      dataArcDays: safeNumber(payload.orbit.data_arc),
      observations: safeNumber(payload.orbit.n_obs_used)
    },
    provenance: {
      source: 'NASA/JPL SBDB',
      orbitSolution: payload.orbit.orbit_id || null,
      solutionDate: payload.orbit.soln_date || null,
      retrievedAt: new Date().toISOString()
    }
  };
}

export function mergeTargets(liveTargets, curatedTargets = CURATED_TARGETS) {
  const byDesignation = new Map();
  for (const item of [...curatedTargets, ...liveTargets]) {
    const key = String(item.designation).replace(/^0+/, '');
    const existing = byDesignation.get(key);
    const curated = curatedTargets.find((entry) => String(entry.designation).replace(/^0+/, '') === key);
    byDesignation.set(key, {
      ...(existing || {}),
      ...item,
      id: item.id || `neo-${String(item.designation).replace(/\s+/g, '-').toLowerCase()}`,
      kind: 'asteroid',
      featured: Boolean(curated),
      model: curated?.model || item.model,
      orbit: item.orbit || curated?.orbit || null,
      spectral: item.spectral || existing?.spectral || curated?.spectral || null,
      resourceProfile: item.resourceProfile || existing?.resourceProfile || (item.spectral || existing?.spectral || curated?.spectral ? resourceProfileForTaxonomy((item.spectral || existing?.spectral || curated?.spectral).class) : resourceProfileForTaxonomy(null)),
      quality: { ...(curated ? { curatedFallback: true } : {}), ...(existing?.quality || {}), ...(item.quality || {}) }
    });
  }
  return [...byDesignation.values()];
}

async function getCloseApproaches() {
  const url = new URL(NASA.cad);
  url.searchParams.set('date-min', 'now');
  url.searchParams.set('date-max', '+180');
  url.searchParams.set('dist-max', '0.2');
  url.searchParams.set('neo', 'true');
  url.searchParams.set('sort', 'date');
  url.searchParams.set('limit', '20');
  url.searchParams.set('fullname', 'true');
  url.searchParams.set('diameter', 'true');
  return normalizeCad(await fetchJson(url));
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getSbdbBatch(targets) {
  const url = new URL(NASA.sbdbQuery);
  url.searchParams.set('fields', 'pdes,full_name,epoch,a,e,i,om,w,ma,H,diameter,condition_code,data_arc,n_obs_used,orbit_id,spec_B,spec_T,albedo,rot_per');
  url.searchParams.set('sb-cdata', JSON.stringify({ OR: targets.map((target) => `pdes|RE|^${escapeRegex(target.designation)}$`) }));
  return fetchJson(url, 16000);
}

export function mergeSbdbQueryRow(target, row, fields) {
  const value = (field) => readField(row, fields, field);
  const measuredDiameter = safeNumber(value('diameter'));
  const spectral = spectralRecord({ bus: value('spec_B'), tholen: value('spec_T'), albedo: value('albedo'), rotationHours: value('rot_per'), fallback: target.spectral });
  return {
    ...target,
    name: String(value('full_name') || target.name).trim(),
    orbit: {
      epoch: safeNumber(value('epoch')), a: safeNumber(value('a')), e: safeNumber(value('e')),
      i: safeNumber(value('i')), om: safeNumber(value('om')), w: safeNumber(value('w')), ma: safeNumber(value('ma'))
    },
    diameterKm: measuredDiameter ?? target.diameterKm,
    h: safeNumber(value('H'), target.h),
    spectral,
    resourceProfile: resourceProfileForTaxonomy(spectral.class),
    quality: {
      ...target.quality,
      orbit: value('condition_code') === '0' ? 'well-constrained' : 'measured',
      diameter: measuredDiameter ? 'measured' : target.quality?.diameter || 'unknown',
      conditionCode: value('condition_code') ?? null,
      dataArcDays: safeNumber(value('data_arc')),
      observations: safeNumber(value('n_obs_used'))
    },
    provenance: {
      source: 'NASA/JPL SBDB Query', orbitSolution: value('orbit_id') || null,
      retrievedAt: new Date().toISOString()
    }
  };
}

async function enrichTargets(targets) {
  const chunks = [];
  for (let index = 0; index < targets.length; index += 6) chunks.push(targets.slice(index, index + 6));
  const payloads = await mapLimit(chunks, 2, async (chunk) => {
    const cacheKey = `sbdb-batch:${chunk.map((target) => target.designation).sort().join(',')}`;
    try {
      return await withCache(cacheKey, 6 * 60 * 60 * 1000, () => getSbdbBatch(chunk));
    } catch (error) {
      return { error };
    }
  });
  const rowMap = new Map();
  for (const result of payloads) {
    const fields = result.value?.fields || [];
    for (const row of result.value?.data || []) rowMap.set(String(readField(row, fields, 'pdes')).replace(/^0+/, ''), { row, fields, state: result.state });
  }
  return targets.map((target) => {
    const match = rowMap.get(String(target.designation).replace(/^0+/, ''));
    if (match) return { ...mergeSbdbQueryRow(target, match.row, match.fields), cacheState: match.state };
    return {
      ...target,
      quality: { ...target.quality, orbit: target.orbit ? 'curated-fallback' : 'unavailable' },
      sourceError: payloads.find((item) => item.error)?.error?.message || 'No SBDB match'
    };
  });
}

async function getHorizonsCraft() {
  const now = new Date();
  const start = now.toISOString().slice(0, 10);
  const stop = new Date(now.getTime() + 36 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const crafts = [
    { id: 'osiris', name: 'OSIRIS-APEX', command: '-64', role: 'asteroid survey mission' },
    { id: 'lucy', name: 'Lucy', command: '-49', role: 'Trojan asteroid explorer' }
  ];
  return mapLimit(crafts, 2, async (craft) => {
    const url = new URL(NASA.horizons);
    for (const [key, value] of Object.entries({ format: 'json', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'VECTORS', COMMAND: `'${craft.command}'`, CENTER: "'500@0'", START_TIME: `'${start}'`, STOP_TIME: `'${stop}'`, STEP_SIZE: "'1 d'", OUT_UNITS: 'AU-D', VEC_TABLE: '2', OBJ_DATA: 'NO' })) url.searchParams.set(key, value);
    const payload = await fetchJson(url, 7500);
    const text = payload.result || '';
    const section = text.match(/\$\$SOE([\s\S]*?)\$\$EOE/)?.[1] || '';
    const value = (name) => safeNumber(section.match(new RegExp(`\\b${name}\\s*=\\s*([+\\-\\d.E]+)`))?.[1]);
    return { ...craft, kind: 'spacecraft', vector: { xAu: value('X'), yAu: value('Y'), zAu: value('Z') }, source: 'NASA/JPL Horizons' };
  });
}

async function getDonkiStatus() {
  const url = new URL(NASA.donki);
  url.searchParams.set('type', 'all');
  url.searchParams.set('api_key', process.env.NASA_API_KEY || 'DEMO_KEY');
  const raw = await fetchJson(url, 7500);
  return (Array.isArray(raw) ? raw : []).slice(0, 4).map((item, index) => ({
    id: item.messageID || `donki-${index}`,
    type: item.messageType || 'Space weather',
    issuedAt: item.messageIssueTime || null,
    url: item.messageURL || null
  }));
}

export async function missionDataset() {
  const generatedAt = new Date().toISOString();
  const sources = [];
  let liveTargets = [];
  try {
    const cad = await withCache('cad', 10 * 60 * 1000, getCloseApproaches);
    liveTargets = cad.value;
    sources.push({ name: 'NASA/JPL CNEOS CAD', status: cad.state });
  } catch (error) {
    sources.push({ name: 'NASA/JPL CNEOS CAD', status: 'fallback', detail: error.message });
  }

  const merged = mergeTargets(liveTargets);
  const targets = await enrichTargets(merged);
  sources.push({ name: 'NASA/JPL SBDB', status: targets.some((item) => item.quality?.orbit === 'measured' || item.quality?.orbit === 'well-constrained') ? 'live' : 'fallback' });

  const [craftResult, weatherResult] = await Promise.allSettled([
    withCache('horizons', 30 * 60 * 1000, getHorizonsCraft),
    withCache('donki', 15 * 60 * 1000, getDonkiStatus)
  ]);
  sources.push({ name: 'NASA/JPL Horizons', status: craftResult.status === 'fulfilled' ? craftResult.value.state : 'fallback' });
  sources.push({ name: 'NASA DONKI', status: weatherResult.status === 'fulfilled' ? weatherResult.value.state : 'fallback' });

  return {
    generatedAt,
    mode: liveTargets.length ? 'live-curated' : 'curated-fallback',
    scaleNote: 'Orbital geometry is data-driven; body sizes and scene distances use nonlinear display scaling.',
    sources,
    targets,
    spacecraft: craftResult.status === 'fulfilled' ? craftResult.value.value : [],
    spaceWeather: weatherResult.status === 'fulfilled' ? weatherResult.value.value : []
  };
}

function sendJson(response, status, data) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(data, null, 2));
}

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const normalized = normalize(pathname).replace(/^([/\\]*\.\.[/\\])+/, '');
  const filePath = join(publicDir, normalized);
  if (!filePath.startsWith(publicDir)) {
    response.writeHead(403); response.end('Forbidden'); return;
  }
  try {
    const body = await readFile(filePath);
    response.writeHead(200, { 'content-type': mime[extname(filePath)] || 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  }
}

export function createServer() {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/api/nasa/mission-data') return sendJson(response, 200, await missionDataset());
      if (url.pathname === '/api/health') return sendJson(response, 200, { ok: true, generatedAt: new Date().toISOString() });
      await serveStatic(request, response);
    } catch (error) {
      sendJson(response, 500, { ok: false, error: error.message });
    }
  });
}

if (process.argv[1] === __filename) {
  createServer().listen(port, host, () => console.log(`Space Mining Stage listening on http://${host}:${port}`));
}
