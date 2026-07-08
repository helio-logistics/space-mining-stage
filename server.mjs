import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const publicDir = join(__dirname, 'public');
const port = Number(process.env.PORT || 4179);
const host = process.env.HOST || '127.0.0.1';
const cache = new Map();

const NASA = {
  cad: 'https://ssd-api.jpl.nasa.gov/cad.api',
  horizons: 'https://ssd.jpl.nasa.gov/api/horizons.api',
  eonet: 'https://eonet.gsfc.nasa.gov/api/v3/events',
  donki: 'https://api.nasa.gov/DONKI/notifications'
};

const horizonCraft = [
  { id: 'jwst', name: 'JWST', command: '-170', agency: 'NASA/ESA/CSA', role: 'infrared survey relay' },
  { id: 'parker', name: 'Parker Solar Probe', command: '-96', agency: 'NASA', role: 'solar wind scout' },
  { id: 'juno', name: 'Juno', command: '-61', agency: 'NASA', role: 'outer-belt comms geometry' },
  { id: 'osiris', name: 'OSIRIS-APEX', command: '-64', agency: 'NASA', role: 'asteroid sample-return heritage' }
];

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

async function withCache(key, ttlMs, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.time < ttlMs) return { ...hit.value, cached: true };
  const value = await loader();
  cache.set(key, { time: Date.now(), value });
  return { ...value, cached: false };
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

function safeNumber(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function readField(row, fields, field) {
  const index = fields.indexOf(field);
  return index >= 0 ? row[index] : null;
}

function estimateDiameterKm(h) {
  if (!Number.isFinite(h)) return null;
  return 1329 / Math.sqrt(0.14) * 10 ** (-0.2 * h);
}

function normalizeCad(payload) {
  const fields = payload.fields || [];
  const rows = Array.isArray(payload.data) ? payload.data : [];
  return rows.slice(0, 36).map((row, index) => {
    const h = safeNumber(readField(row, fields, 'h'));
    const diameter = safeNumber(readField(row, fields, 'diameter')) ?? estimateDiameterKm(h);
    const distanceAu = safeNumber(readField(row, fields, 'dist'), 0);
    const vRel = safeNumber(readField(row, fields, 'v_rel'), 0);
    const uncertainty = readField(row, fields, 't_sigma_f') || 'n/a';
    const date = readField(row, fields, 'cd') || '';
    const score = Math.max(4, Math.min(99, Math.round((diameter || 0.035) * 38 + vRel * 1.6 + Math.max(0, 0.16 - distanceAu) * 230)));

    return {
      id: `neo-${readField(row, fields, 'des') || index}`,
      kind: 'asteroid',
      name: (readField(row, fields, 'fullname') || readField(row, fields, 'des') || `NEO ${index + 1}`).trim(),
      designation: readField(row, fields, 'des') || '',
      closeApproach: date,
      distanceAu,
      distanceLd: distanceAu ? distanceAu * 389.17 : null,
      velocityKms: vRel,
      h,
      diameterKm: diameter,
      uncertainty,
      miningScore: score,
      source: 'NASA/JPL CNEOS CAD'
    };
  });
}

async function getCloseApproaches() {
  const url = new URL(NASA.cad);
  url.searchParams.set('date-min', 'now');
  url.searchParams.set('date-max', '+180');
  url.searchParams.set('dist-max', '0.2');
  url.searchParams.set('neo', 'true');
  url.searchParams.set('sort', 'date');
  url.searchParams.set('limit', '36');
  url.searchParams.set('fullname', 'true');
  url.searchParams.set('diameter', 'true');
  const raw = await fetchJson(url);
  return {
    status: 'live',
    fetchedAt: new Date().toISOString(),
    signature: raw.signature || null,
    targets: normalizeCad(raw)
  };
}

function parseHorizonsVector(text) {
  const section = text.match(/\$\$SOE([\s\S]*?)\$\$EOE/);
  if (!section) return null;
  const vector = section[1];
  const x = vector.match(/\bX\s*=\s*([+\-\d.E]+)/);
  const y = vector.match(/\bY\s*=\s*([+\-\d.E]+)/);
  const z = vector.match(/\bZ\s*=\s*([+\-\d.E]+)/);
  const vx = vector.match(/\bVX\s*=\s*([+\-\d.E]+)/);
  const vy = vector.match(/\bVY\s*=\s*([+\-\d.E]+)/);
  const vz = vector.match(/\bVZ\s*=\s*([+\-\d.E]+)/);
  if (!x || !y || !z) return null;
  return {
    xAu: Number(x[1]),
    yAu: Number(y[1]),
    zAu: Number(z[1]),
    vxAuDay: vx ? Number(vx[1]) : null,
    vyAuDay: vy ? Number(vy[1]) : null,
    vzAuDay: vz ? Number(vz[1]) : null
  };
}

async function getHorizonsCraft() {
  const now = new Date();
  const start = now.toISOString().slice(0, 10);
  const stop = new Date(now.getTime() + 36 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const results = await Promise.allSettled(horizonCraft.map(async (craft, index) => {
    const url = new URL(NASA.horizons);
    url.searchParams.set('format', 'text');
    url.searchParams.set('MAKE_EPHEM', 'YES');
    url.searchParams.set('EPHEM_TYPE', 'VECTORS');
    url.searchParams.set('COMMAND', `'${craft.command}'`);
    url.searchParams.set('CENTER', "'500@0'");
    url.searchParams.set('START_TIME', `'${start}'`);
    url.searchParams.set('STOP_TIME', `'${stop}'`);
    url.searchParams.set('STEP_SIZE', "'1 d'");
    url.searchParams.set('OUT_UNITS', 'AU-D');
    url.searchParams.set('VEC_TABLE', '2');
    url.searchParams.set('OBJ_DATA', 'YES');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(url, { signal: controller.signal, headers: { accept: 'text/plain' } });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const text = await response.text();
      const vector = parseHorizonsVector(text);
      if (!vector) throw new Error('No vector section in Horizons response');
      return {
        ...craft,
        kind: 'spacecraft',
        vector,
        source: 'NASA/JPL Horizons',
        trackIndex: index
      };
    } finally {
      clearTimeout(timer);
    }
  }));

  const spacecraft = results
    .filter((result) => result.status === 'fulfilled')
    .map((result) => result.value);

  if (!spacecraft.length) throw new Error('No Horizons spacecraft vectors returned');

  return {
    status: 'live',
    fetchedAt: new Date().toISOString(),
    spacecraft
  };
}

async function getEonetEvents() {
  const url = new URL(NASA.eonet);
  url.searchParams.set('status', 'open');
  url.searchParams.set('limit', '14');
  const raw = await fetchJson(url);
  const events = (raw.events || []).map((event) => {
    const geometry = Array.isArray(event.geometry) ? event.geometry.at(-1) : null;
    return {
      id: event.id,
      title: event.title,
      category: event.categories?.[0]?.title || 'Event',
      date: geometry?.date || null,
      coordinates: geometry?.coordinates || null,
      magnitude: event.magnitudeValue ?? null,
      source: 'NASA EONET'
    };
  });
  return {
    status: 'live',
    fetchedAt: new Date().toISOString(),
    events
  };
}

function extractDonkiSummary(body = '') {
  const summary = body.match(/## Summary:\s*([\s\S]*?)(?:\n\n##|\nActivity ID:|$)/i)?.[1] || body;
  return summary.replace(/\s+/g, ' ').trim().slice(0, 240);
}

async function getDonkiNotifications() {
  const url = new URL(NASA.donki);
  url.searchParams.set('type', 'all');
  url.searchParams.set('api_key', process.env.NASA_API_KEY || 'DEMO_KEY');
  const raw = await fetchJson(url);
  const notifications = (Array.isArray(raw) ? raw : []).slice(0, 12).map((message, index) => ({
    id: message.messageID || `donki-${index}`,
    title: `${message.messageType || 'DONKI'} ${message.messageID || ''}`.trim(),
    category: 'Space Weather',
    date: message.messageIssueTime || null,
    coordinates: null,
    magnitude: message.messageType || null,
    summary: extractDonkiSummary(message.messageBody),
    url: message.messageURL || null,
    source: 'NASA DONKI'
  }));
  return {
    status: 'live',
    fetchedAt: new Date().toISOString(),
    events: notifications
  };
}

function sampleDataset(reason = 'NASA source temporarily unavailable') {
  const fetchedAt = new Date().toISOString();
  return {
    generatedAt: fetchedAt,
    mode: 'sample',
    reason,
    sources: [
      { name: 'NASA/JPL CNEOS CAD', status: 'sample' },
      { name: 'NASA/JPL Horizons', status: 'sample' },
      { name: 'NASA EONET', status: 'sample' }
    ],
    targets: [
      { id: 'neo-apophis', kind: 'asteroid', name: '99942 Apophis', designation: '99942', closeApproach: '2029-Apr-13 21:46', distanceAu: 0.000254, distanceLd: 0.099, velocityKms: 7.42, h: 19.7, diameterKm: 0.34, uncertainty: '< 00:01', miningScore: 72, source: 'NASA/JPL CNEOS CAD sample' },
      { id: 'neo-eros', kind: 'asteroid', name: '433 Eros', designation: '433', closeApproach: 'next survey window', distanceAu: 0.18, distanceLd: 70.0, velocityKms: 5.58, h: 10.4, diameterKm: 16.84, uncertainty: 'catalog', miningScore: 99, source: 'NASA/JPL small-body sample' },
      { id: 'neo-bennu', kind: 'asteroid', name: '101955 Bennu', designation: '101955', closeApproach: 'mission heritage', distanceAu: 0.11, distanceLd: 42.8, velocityKms: 6.1, h: 20.6, diameterKm: 0.49, uncertainty: 'catalog', miningScore: 81, source: 'NASA/JPL small-body sample' },
      { id: 'neo-ryugu', kind: 'asteroid', name: '162173 Ryugu', designation: '162173', closeApproach: 'mission heritage', distanceAu: 0.16, distanceLd: 62.3, velocityKms: 5.9, h: 19.2, diameterKm: 0.90, uncertainty: 'catalog', miningScore: 78, source: 'NASA/JPL small-body sample' },
      { id: 'neo-2001wn5', kind: 'asteroid', name: '153814 (2001 WN5)', designation: '153814', closeApproach: '2028-Jun-26 05:23', distanceAu: 0.00166, distanceLd: 0.65, velocityKms: 10.24, h: 18.33, diameterKm: 0.93, uncertainty: '< 00:01', miningScore: 88, source: 'NASA/JPL CNEOS CAD sample' }
    ],
    spacecraft: [
      { id: 'jwst', kind: 'spacecraft', name: 'JWST', agency: 'NASA/ESA/CSA', role: 'infrared survey relay', source: 'NASA/JPL Horizons sample', trackIndex: 0, vector: { xAu: 0.95, yAu: 0.22, zAu: 0.01, vxAuDay: -0.004, vyAuDay: 0.016, vzAuDay: 0.0 } },
      { id: 'parker', kind: 'spacecraft', name: 'Parker Solar Probe', agency: 'NASA', role: 'solar wind scout', source: 'NASA/JPL Horizons sample', trackIndex: 1, vector: { xAu: 0.22, yAu: -0.18, zAu: 0.02, vxAuDay: 0.02, vyAuDay: 0.03, vzAuDay: 0.0 } },
      { id: 'juno', kind: 'spacecraft', name: 'Juno', agency: 'NASA', role: 'outer-belt comms geometry', source: 'NASA/JPL Horizons sample', trackIndex: 2, vector: { xAu: -3.9, yAu: 2.7, zAu: 0.08, vxAuDay: -0.002, vyAuDay: -0.006, vzAuDay: 0.0 } },
      { id: 'osiris', kind: 'spacecraft', name: 'OSIRIS-APEX', agency: 'NASA', role: 'asteroid sample-return heritage', source: 'NASA/JPL Horizons sample', trackIndex: 3, vector: { xAu: 1.26, yAu: -0.52, zAu: -0.02, vxAuDay: 0.006, vyAuDay: 0.012, vzAuDay: 0.0 } }
    ],
    events: [
      { id: 'sample-solar', title: 'Open space weather watch', category: 'Space weather context', date: fetchedAt, coordinates: null, magnitude: null, source: 'NASA EONET sample' },
      { id: 'sample-dust', title: 'Atmospheric dust risk corridor', category: 'Dust and Haze', date: fetchedAt, coordinates: [35, 21], magnitude: 2.1, source: 'NASA EONET sample' }
    ]
  };
}

async function missionDataset() {
  const sourceStates = [];
  const results = await Promise.allSettled([
    withCache('cad', 10 * 60 * 1000, getCloseApproaches),
    withCache('horizons', 30 * 60 * 1000, getHorizonsCraft),
    withCache('eonet', 15 * 60 * 1000, getEonetEvents),
    withCache('donki', 10 * 60 * 1000, getDonkiNotifications)
  ]);

  const sample = sampleDataset();
  const cad = results[0].status === 'fulfilled' ? results[0].value : null;
  const horizons = results[1].status === 'fulfilled' ? results[1].value : null;
  const eonet = results[2].status === 'fulfilled' ? results[2].value : null;
  const donki = results[3].status === 'fulfilled' ? results[3].value : null;

  sourceStates.push({ name: 'NASA/JPL CNEOS CAD', status: cad ? (cad.cached ? 'cached' : cad.status) : 'fallback', detail: results[0].reason?.message || null });
  sourceStates.push({ name: 'NASA/JPL Horizons', status: horizons ? (horizons.cached ? 'cached' : horizons.status) : 'fallback', detail: results[1].reason?.message || null });
  sourceStates.push({ name: 'NASA EONET', status: eonet ? (eonet.cached ? 'cached' : eonet.status) : 'fallback', detail: results[2].reason?.message || null });
  sourceStates.push({ name: 'NASA DONKI', status: donki ? (donki.cached ? 'cached' : donki.status) : 'fallback', detail: results[3].reason?.message || null });

  return {
    generatedAt: new Date().toISOString(),
    mode: cad || horizons || eonet || donki ? 'live-mixed' : 'sample',
    sources: sourceStates,
    targets: cad?.targets?.length ? cad.targets : sample.targets,
    spacecraft: horizons?.spacecraft?.length ? horizons.spacecraft : sample.spacecraft,
    events: eonet?.events?.length ? eonet.events : donki?.events?.length ? donki.events : sample.events
  };
}

function sendJson(response, status, data) {
  const body = JSON.stringify(data, null, 2);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  });
  response.end(body);
}

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';
  const normalized = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const filePath = join(publicDir, normalized);
  if (!filePath.startsWith(publicDir)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }
  try {
    const body = await readFile(filePath);
    response.writeHead(200, {
      'content-type': mime[extname(filePath)] || 'application/octet-stream',
      'cache-control': 'no-store'
    });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  }
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    if (url.pathname === '/api/nasa/mission-data') {
      sendJson(response, 200, await missionDataset());
      return;
    }
    if (url.pathname === '/api/health') {
      sendJson(response, 200, { ok: true, generatedAt: new Date().toISOString() });
      return;
    }
    await serveStatic(request, response);
  } catch (error) {
    sendJson(response, 500, { ok: false, error: error.message });
  }
});

server.listen(port, host, () => {
  console.log(`Space Mining Stage listening on http://${host}:${port}`);
});
