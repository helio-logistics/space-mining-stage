const canvas = document.querySelector('#stage');
const ctx = canvas.getContext('2d');
const sourceStrip = document.querySelector('#sourceStrip');
const focusSelect = document.querySelector('#focusSelect');
const speedRange = document.querySelector('#speedRange');
const refreshButton = document.querySelector('#refreshButton');
const targetCount = document.querySelector('#targetCount');
const craftCount = document.querySelector('#craftCount');
const refreshAge = document.querySelector('#refreshAge');
const entityList = document.querySelector('#entityList');
const detailPanel = document.querySelector('#detailPanel');
const tabs = [...document.querySelectorAll('.tab')];

const state = {
  data: null,
  activeTab: 'targets',
  selectedId: null,
  entities: [],
  points: [],
  time: 0,
  speed: 0.44,
  stars: [],
  mouse: { x: -9999, y: -9999 }
};

const orbitPalette = {
  mercury: 'rgba(148, 166, 184, 0.25)',
  venus: 'rgba(242, 184, 75, 0.22)',
  earth: 'rgba(63, 246, 212, 0.42)',
  mars: 'rgba(255, 107, 88, 0.28)',
  belt: 'rgba(242, 184, 75, 0.12)'
};

const sampleClientData = {
  generatedAt: new Date().toISOString(),
  mode: 'client-sample',
  sources: [{ name: 'Client fallback', status: 'sample' }],
  targets: [
    { id: 'fallback-bennu', kind: 'asteroid', name: '101955 Bennu', closeApproach: 'mission heritage', distanceAu: 0.11, distanceLd: 42.8, velocityKms: 6.1, diameterKm: 0.49, miningScore: 81, source: 'client sample' }
  ],
  spacecraft: [
    { id: 'fallback-craft', kind: 'spacecraft', name: 'Surveyor Relay', agency: 'Demo', role: 'local fallback craft', vector: { xAu: 1.1, yAu: -0.36, zAu: 0, vxAuDay: 0.01, vyAuDay: 0.006, vzAuDay: 0 }, source: 'client sample' }
  ],
  events: []
};

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  makeStars(rect.width, rect.height);
}

function makeStars(width, height) {
  const count = Math.max(130, Math.floor((width * height) / 7200));
  state.stars = Array.from({ length: count }, (_, index) => {
    const seed = Math.sin(index * 999.17) * 10000;
    const x = (seed - Math.floor(seed)) * width;
    const seed2 = Math.sin(index * 617.31 + 14) * 10000;
    const y = (seed2 - Math.floor(seed2)) * height;
    return { x, y, r: 0.4 + ((index * 7) % 11) / 12, twinkle: (index % 9) / 9 };
  });
}

function formatNumber(value, digits = 2) {
  if (!Number.isFinite(value)) return 'n/a';
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: digits }).format(value);
}

function dateAge(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff)) return '--';
  const minutes = Math.max(0, Math.round(diff / 60000));
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}m`;
  return `${Math.round(minutes / 60)}h`;
}

function daysUntil(dateText) {
  if (!dateText || !/\d{4}/.test(dateText)) return null;
  const parsed = Date.parse(dateText.replace(/^(\d{4})-([A-Za-z]{3})-/, (_, y, m) => `${m} ${y} `));
  if (!Number.isFinite(parsed)) return null;
  return (parsed - Date.now()) / 86400000;
}

function sourceClass(status) {
  if (status === 'live') return 'live';
  if (status === 'cached') return 'cached';
  if (status === 'sample') return 'sample';
  return 'fallback';
}

function computeAsteroidPosition(target, index, center, scale) {
  const days = daysUntil(target.closeApproach);
  const phase = Number.isFinite(days) ? days * 0.028 : index * 1.71;
  const base = state.time * 0.08 + phase + index * 0.43;
  const distance = Number(target.distanceAu || 0.08);
  const corridor = 1 + Math.min(1.65, Math.max(0.04, Math.sqrt(distance * 8))) * (index % 2 ? 1 : -1) * 0.24;
  const eccentric = 1 + Math.sin(base * 1.7) * 0.055;
  const x = center.x + Math.cos(base) * scale * corridor * eccentric;
  const y = center.y + Math.sin(base) * scale * corridor * 0.72;
  return { x, y, auRadius: corridor };
}

function computeCraftPosition(craft, index, center, scale) {
  const vector = craft.vector || {};
  const xAu = Number(vector.xAu ?? 0.7 + index * 0.3);
  const yAu = Number(vector.yAu ?? 0.2 - index * 0.2);
  const vx = Number(vector.vxAuDay ?? 0.004);
  const vy = Number(vector.vyAuDay ?? 0.006);
  const drift = state.time * 0.06;
  const x = center.x + (xAu + Math.sin(drift + index) * Math.abs(vx) * 80) * scale;
  const y = center.y + (yAu + Math.cos(drift * 0.8 + index) * Math.abs(vy) * 80) * scale * 0.72;
  return { x, y, auRadius: Math.hypot(xAu, yAu) };
}

function drawOrbit(center, scale, au, color, label) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = au === 1 ? 1.4 : 1;
  ctx.setLineDash(au > 1.8 ? [5, 9] : []);
  ctx.beginPath();
  ctx.ellipse(center.x, center.y, scale * au, scale * au * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color.replace(/[\d.]+\)$/u, '0.7)');
  ctx.font = '11px Avenir Next, sans-serif';
  ctx.fillText(label, center.x + scale * au + 8, center.y - 4);
  ctx.restore();
}

function drawBackground(width, height, center, scale) {
  ctx.clearRect(0, 0, width, height);
  const gradient = ctx.createRadialGradient(center.x, center.y, 12, center.x, center.y, Math.max(width, height) * 0.72);
  gradient.addColorStop(0, 'rgba(242,184,75,0.13)');
  gradient.addColorStop(0.32, 'rgba(20,29,31,0.28)');
  gradient.addColorStop(1, 'rgba(2,4,5,0.96)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  for (const star of state.stars) {
    const alpha = 0.22 + Math.sin(state.time * 2 + star.twinkle * 9) * 0.12;
    ctx.fillStyle = `rgba(227, 246, 240, ${alpha})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawOrbit(center, scale, 0.39, orbitPalette.mercury, 'Mercury');
  drawOrbit(center, scale, 0.72, orbitPalette.venus, 'Venus');
  drawOrbit(center, scale, 1, orbitPalette.earth, 'Earth');
  drawOrbit(center, scale, 1.52, orbitPalette.mars, 'Mars');
  drawOrbit(center, scale, 2.4, orbitPalette.belt, 'Belt');

  ctx.save();
  ctx.shadowColor = 'rgba(242,184,75,0.85)';
  ctx.shadowBlur = 35;
  ctx.fillStyle = '#f2b84b';
  ctx.beginPath();
  ctx.arc(center.x, center.y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRoute(from, to, color, offset = 0) {
  const midX = (from.x + to.x) / 2 + Math.sin(state.time + offset) * 44;
  const midY = (from.y + to.y) / 2 - 78 - Math.cos(state.time * 0.7 + offset) * 18;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([8, 9]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(midX, midY, to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const t = (state.time * 0.14 + offset) % 1;
  const px = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * midX + t * t * to.x;
  const py = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * midY + t * t * to.y;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(px, py, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAsteroid(target, point, selected) {
  const size = Math.max(4, Math.min(18, Math.sqrt(Number(target.diameterKm || 0.05)) * 9));
  const threat = Number(target.miningScore || 0);
  const color = threat > 84 ? '#f2b84b' : threat > 62 ? '#3ff6d4' : '#94a6b8';
  ctx.save();
  ctx.strokeStyle = selected ? '#ffffff' : color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = selected ? 26 : 12;
  ctx.globalAlpha = selected ? 1 : 0.86;
  ctx.beginPath();
  ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.58;
  ctx.beginPath();
  ctx.arc(point.x, point.y, size + 8 + Math.sin(state.time * 2) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (selected) {
    ctx.fillStyle = '#edf8f4';
    ctx.font = '12px Avenir Next, sans-serif';
    ctx.fillText(target.name, point.x + size + 12, point.y - 8);
    ctx.fillStyle = '#88a29d';
    ctx.fillText(`${formatNumber(target.distanceLd, 1)} LD · ${formatNumber(target.velocityKms, 1)} km/s`, point.x + size + 12, point.y + 8);
  }
  ctx.restore();
}

function drawCraft(craft, point, selected) {
  const color = selected ? '#ffffff' : '#ff6b58';
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(Math.atan2(Number(craft.vector?.vyAuDay || 0.003), Number(craft.vector?.vxAuDay || 0.004)) + Math.PI / 5);
  ctx.shadowColor = color;
  ctx.shadowBlur = selected ? 22 : 10;
  ctx.strokeStyle = color;
  ctx.fillStyle = 'rgba(255,107,88,0.2)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (selected) {
    ctx.fillStyle = '#edf8f4';
    ctx.font = '12px Avenir Next, sans-serif';
    ctx.fillText(craft.name, point.x + 16, point.y - 10);
    ctx.fillStyle = '#88a29d';
    ctx.fillText(craft.role || craft.agency || 'spacecraft', point.x + 16, point.y + 7);
  }
}

function draw() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const sidePanelBias = width > 760 ? -40 : 0;
  const center = { x: width * 0.48 + sidePanelBias, y: height * 0.53 };
  const scale = Math.max(70, Math.min(width, height) * 0.21);
  state.points = [];

  drawBackground(width, height, center, scale);

  if (!state.data) {
    ctx.fillStyle = '#edf8f4';
    ctx.font = '15px Avenir Next, sans-serif';
    ctx.fillText('Loading NASA mission feed...', center.x - 92, center.y + 42);
    requestAnimationFrame(draw);
    return;
  }

  const earthAngle = state.time * 0.06;
  const earth = {
    x: center.x + Math.cos(earthAngle) * scale,
    y: center.y + Math.sin(earthAngle) * scale * 0.72
  };
  ctx.save();
  ctx.fillStyle = '#3ff6d4';
  ctx.shadowColor = '#3ff6d4';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(earth.x, earth.y, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const targets = [...state.data.targets].sort((a, b) => (b.miningScore || 0) - (a.miningScore || 0));
  const craft = state.data.spacecraft || [];
  const craftPoints = craft.map((item, index) => ({ item, point: computeCraftPosition(item, index, center, scale) }));
  const targetPoints = targets.map((item, index) => ({ item, point: computeAsteroidPosition(item, index, center, scale) }));

  targetPoints.slice(0, 8).forEach(({ point }, index) => {
    const from = craftPoints[index % Math.max(1, craftPoints.length)]?.point || earth;
    drawRoute(from, point, index % 2 ? 'rgba(63,246,212,0.44)' : 'rgba(242,184,75,0.42)', index / 7);
  });

  targetPoints.forEach(({ item, point }) => {
    state.points.push({ id: item.id, kind: 'target', x: point.x, y: point.y, item });
    drawAsteroid(item, point, state.selectedId === item.id);
  });

  craftPoints.forEach(({ item, point }) => {
    state.points.push({ id: item.id, kind: 'craft', x: point.x, y: point.y, item });
    drawCraft(item, point, state.selectedId === item.id);
  });

  const focus = state.points.find((point) => point.id === state.selectedId);
  if (focus) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(focus.x - 18, focus.y);
    ctx.lineTo(focus.x - 42, focus.y);
    ctx.moveTo(focus.x + 18, focus.y);
    ctx.lineTo(focus.x + 42, focus.y);
    ctx.moveTo(focus.x, focus.y - 18);
    ctx.lineTo(focus.x, focus.y - 42);
    ctx.moveTo(focus.x, focus.y + 18);
    ctx.lineTo(focus.x, focus.y + 42);
    ctx.stroke();
    ctx.restore();
  }

  state.time += 0.008 + state.speed * 0.018;
  requestAnimationFrame(draw);
}

function entitySubtitle(item, tab) {
  if (tab === 'targets') {
    return `${formatNumber(item.distanceLd, 1)} LD · ${formatNumber(item.velocityKms, 1)} km/s · ${item.closeApproach || '窗口待定'}`;
  }
  if (tab === 'craft') {
    const radius = Math.hypot(Number(item.vector?.xAu || 0), Number(item.vector?.yAu || 0));
    return `${item.agency || 'NASA'} · ${formatNumber(radius, 2)} AU · ${item.role || 'tracking'}`;
  }
  return `${item.category || 'Event'} · ${item.date ? new Date(item.date).toLocaleDateString('zh-CN') : 'open'}`;
}

function renderSources() {
  sourceStrip.innerHTML = '';
  for (const source of state.data.sources || []) {
    const pill = document.createElement('span');
    pill.className = `source-pill ${sourceClass(source.status)}`;
    pill.title = source.detail || source.name;
    pill.textContent = `${source.name.replace('NASA/', '')}: ${source.status}`;
    sourceStrip.append(pill);
  }
}

function currentList() {
  if (!state.data) return [];
  if (state.activeTab === 'craft') return state.data.spacecraft || [];
  if (state.activeTab === 'events') return state.data.events || [];
  return [...(state.data.targets || [])].sort((a, b) => (b.miningScore || 0) - (a.miningScore || 0));
}

function ensureSelectionInActiveTab() {
  const items = currentList();
  if (!items.some((item) => item.id === state.selectedId)) {
    state.selectedId = items[0]?.id || null;
  }
}

function renderList() {
  ensureSelectionInActiveTab();
  const items = currentList();
  entityList.innerHTML = '';
  if (!items.length) {
    entityList.innerHTML = '<div class="empty-state">暂无数据</div>';
    return;
  }
  for (const item of items) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `entity-row ${state.selectedId === item.id ? 'active' : ''}`;
    row.dataset.id = item.id;
    const score = state.activeTab === 'events' ? (item.magnitude ?? '•') : state.activeTab === 'craft' ? 'NAV' : item.miningScore;
    row.innerHTML = `
      <span>
        <strong>${item.name || item.title}</strong>
        <span>${entitySubtitle(item, state.activeTab)}</span>
      </span>
      <span class="score">${score ?? '--'}</span>
    `;
    row.addEventListener('click', () => selectEntity(item.id));
    entityList.append(row);
  }
}

function renderFocusOptions() {
  const options = [
    ...((state.data?.targets || []).map((item) => ({ value: item.id, label: `矿点 · ${item.name}` }))),
    ...((state.data?.spacecraft || []).map((item) => ({ value: item.id, label: `飞行器 · ${item.name}` })))
  ];
  focusSelect.innerHTML = '';
  for (const option of options) {
    const node = document.createElement('option');
    node.value = option.value;
    node.textContent = option.label;
    focusSelect.append(node);
  }
  if (state.selectedId) focusSelect.value = state.selectedId;
}

function findEntity(id) {
  const all = [
    ...(state.data?.targets || []),
    ...(state.data?.spacecraft || []),
    ...(state.data?.events || [])
  ];
  return all.find((item) => item.id === id);
}

function renderDetail() {
  const selected = currentList().find((item) => item.id === state.selectedId) || currentList()[0];
  if (!selected) {
    detailPanel.innerHTML = '<div class="empty-state">选择一个目标查看详情</div>';
    return;
  }
  state.selectedId = selected.id;
  const isCraft = selected.kind === 'spacecraft';
  const isEvent = !selected.kind && selected.title;
  const radius = isCraft ? Math.hypot(Number(selected.vector?.xAu || 0), Number(selected.vector?.yAu || 0)) : null;
  const detailRows = isCraft ? [
    ['任务', selected.role || 'tracking'],
    ['机构', selected.agency || 'NASA'],
    ['日心距离', `${formatNumber(radius, 3)} AU`],
    ['来源', selected.source || 'NASA/JPL Horizons']
  ] : isEvent ? [
    ['类别', selected.category || 'Event'],
    ['日期', selected.date ? new Date(selected.date).toLocaleString('zh-CN') : 'open'],
    ['强度', selected.magnitude ?? 'n/a'],
    ['来源', selected.source || 'NASA EONET']
  ] : [
    ['矿采评分', selected.miningScore ?? 'n/a'],
    ['直径', `${formatNumber(selected.diameterKm, 3)} km`],
    ['接近距离', `${formatNumber(selected.distanceLd, 2)} LD`],
    ['相对速度', `${formatNumber(selected.velocityKms, 2)} km/s`],
    ['接近时间', selected.closeApproach || 'n/a'],
    ['不确定性', selected.uncertainty || 'n/a']
  ];

  detailPanel.innerHTML = `
    <h3>${selected.name || selected.title}</h3>
    <div class="detail-grid">
      ${detailRows.map(([label, value]) => `
        <div class="detail-item">
          <span>${label}</span>
          <strong>${value}</strong>
        </div>
      `).join('')}
    </div>
  `;
}

function renderUi() {
  targetCount.textContent = String(state.data?.targets?.length || 0);
  craftCount.textContent = String(state.data?.spacecraft?.length || 0);
  refreshAge.textContent = dateAge(state.data?.generatedAt);
  renderSources();
  renderFocusOptions();
  renderList();
  renderDetail();
}

function selectEntity(id) {
  state.selectedId = id;
  const entity = findEntity(id);
  if (entity?.kind === 'spacecraft') state.activeTab = 'craft';
  if (entity?.kind === 'asteroid') state.activeTab = 'targets';
  tabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === state.activeTab));
  renderList();
  renderDetail();
  focusSelect.value = id;
}

async function loadData() {
  refreshButton.disabled = true;
  refreshButton.textContent = '…';
  try {
    const response = await fetch('/api/nasa/mission-data', { cache: 'no-store' });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    state.data = await response.json();
  } catch (error) {
    state.data = { ...sampleClientData, reason: error.message };
  } finally {
    const firstTarget = [...(state.data.targets || [])].sort((a, b) => (b.miningScore || 0) - (a.miningScore || 0))[0];
    state.selectedId = state.selectedId && findEntity(state.selectedId) ? state.selectedId : firstTarget?.id || state.data.spacecraft?.[0]?.id || null;
    renderUi();
    refreshButton.disabled = false;
    refreshButton.textContent = '↻';
  }
}

window.addEventListener('resize', resize);
canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  state.mouse.x = event.clientX - rect.left;
  state.mouse.y = event.clientY - rect.top;
});
canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const nearest = state.points
    .map((point) => ({ point, distance: Math.hypot(point.x - x, point.y - y) }))
    .filter((entry) => entry.distance < 34)
    .sort((a, b) => a.distance - b.distance)[0];
  if (nearest) selectEntity(nearest.point.id);
});
focusSelect.addEventListener('change', () => selectEntity(focusSelect.value));
speedRange.addEventListener('input', () => {
  state.speed = Number(speedRange.value) / 100;
});
refreshButton.addEventListener('click', loadData);
tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    state.activeTab = tab.dataset.tab;
    ensureSelectionInActiveTab();
    if ([...focusSelect.options].some((option) => option.value === state.selectedId)) {
      focusSelect.value = state.selectedId;
    }
    tabs.forEach((item) => item.classList.toggle('active', item === tab));
    renderList();
    renderDetail();
  });
});

resize();
loadData();
draw();
