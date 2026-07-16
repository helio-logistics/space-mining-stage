const DEG = Math.PI / 180;
const GAUSSIAN_K = 0.01720209895;

export function julianDate(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

export function solveKepler(meanAnomaly, eccentricity, iterations = 12) {
  let eccentricAnomaly = meanAnomaly;
  for (let index = 0; index < iterations; index += 1) {
    eccentricAnomaly -= (eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly) / (1 - eccentricity * Math.cos(eccentricAnomaly));
  }
  return eccentricAnomaly;
}

export function orbitalPosition(orbit, date = new Date()) {
  if (!orbit || !Number.isFinite(Number(orbit.a)) || !Number.isFinite(Number(orbit.e))) return null;
  const a = Number(orbit.a);
  const e = Number(orbit.e);
  const epoch = Number(orbit.epoch) || 2451545;
  const elapsedDays = julianDate(date) - epoch;
  const meanMotion = GAUSSIAN_K / Math.pow(a, 1.5);
  const mean = ((Number(orbit.ma) || 0) * DEG + meanMotion * elapsedDays) % (Math.PI * 2);
  const E = solveKepler(mean, e);
  const xOrbital = a * (Math.cos(E) - e);
  const yOrbital = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const node = (Number(orbit.om) || 0) * DEG;
  const periapsis = (Number(orbit.w) || 0) * DEG;
  const inclination = (Number(orbit.i) || 0) * DEG;
  const cosO = Math.cos(node);
  const sinO = Math.sin(node);
  const cosW = Math.cos(periapsis);
  const sinW = Math.sin(periapsis);
  const cosI = Math.cos(inclination);
  const sinI = Math.sin(inclination);
  return {
    x: (cosO * cosW - sinO * sinW * cosI) * xOrbital + (-cosO * sinW - sinO * cosW * cosI) * yOrbital,
    y: (sinO * cosW + cosO * sinW * cosI) * xOrbital + (-sinO * sinW + cosO * cosW * cosI) * yOrbital,
    z: sinW * sinI * xOrbital + cosW * sinI * yOrbital
  };
}

export function displayDistance(au) {
  return 10 + Math.log1p(Math.max(0, au) * 1.5) * 24;
}

export function displayPosition(position) {
  if (!position) return null;
  const distance = Math.hypot(position.x, position.y, position.z) || 1;
  const radius = displayDistance(distance);
  return { x: position.x / distance * radius, y: position.z / distance * radius, z: position.y / distance * radius };
}

export function orbitPath(orbit, segments = 180) {
  if (!orbit) return [];
  const points = [];
  for (let index = 0; index <= segments; index += 1) {
    const copy = { ...orbit, ma: index / segments * 360 };
    const raw = orbitalPosition(copy, new Date((Number(copy.epoch) - 2440587.5) * 86400000));
    const point = displayPosition(raw);
    if (point) points.push(point);
  }
  return points;
}
