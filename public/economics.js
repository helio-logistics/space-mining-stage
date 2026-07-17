const AU_KM = 149597870.7;
const EARTH_SPEED_KMS = 29.7847;
const G0 = 9.80665;

export const LAUNCH_PRODUCTS = {
  rideshare: { label: 'SpaceX Rideshare / SSO', sourceDate: '2026-07', baseUsd: 350000, includedKg: 50, extraUsdKg: 7000, scope: '仅覆盖进入 SSO/近地轨道' },
  falcon9: { label: 'Falcon 9 标准任务', sourceDate: 'through 2026', baseUsd: 74000000, includedKg: 5500, extraUsdKg: 0, scope: '官方标准 GTO 付款计划；任务适配另议' }
};

export const COMMODITIES = {
  gold: { label: '黄金', priceUsdKg: 100000, defaultGradePpm: 10, source: '可编辑市场情景（非实时 LBMA 授权价）' },
  pgm: { label: '铂族金属篮子', priceUsdKg: 32000, defaultGradePpm: 50, source: '可编辑市场情景' },
  heavyRee: { label: '重稀土氧化物（镝参考）', priceUsdKg: 239, defaultGradePpm: 10000, source: 'USGS MCS 2026：2025 年均价' },
  iron: { label: '铁矿产品', priceUsdKg: 0.12, defaultGradePpm: 300000, source: '可编辑市场情景' }
};

export function launchPriceUsd(productId, payloadKg) {
  const product = LAUNCH_PRODUCTS[productId] || LAUNCH_PRODUCTS.rideshare;
  const mass = Math.max(0, Number(payloadKg) || 0);
  return product.baseUsd + Math.max(0, mass - product.includedKg) * product.extraUsdKg;
}

export function estimateTransfer(orbit = {}) {
  const a = Math.max(.25, Number(orbit.a) || 1);
  const eccentricity = Math.max(0, Number(orbit.e) || 0);
  const inclination = Math.abs(Number(orbit.i) || 0) * Math.PI / 180;
  const transferA = (1 + a) / 2;
  const depart = Math.abs(EARTH_SPEED_KMS * (Math.sqrt(2 * a / (1 + a)) - 1));
  const targetCircular = EARTH_SPEED_KMS / Math.sqrt(a);
  const arriveTransfer = EARTH_SPEED_KMS * Math.sqrt(Math.max(0, 2 / a - 1 / transferA));
  const arrive = Math.abs(targetCircular - arriveTransfer);
  const planeChangeProxy = targetCircular * Math.sin(inclination) * .35;
  const eccentricityProxy = eccentricity * 3.2;
  const oneWayDeltaVKms = depart + arrive + planeChangeProxy + eccentricityProxy + 1.4;
  const roundTripDeltaVKms = oneWayDeltaVKms * 2.25;
  const oneWayMonths = Math.max(1, .5 * Math.sqrt(transferA ** 3) * 12);
  return { oneWayDeltaVKms, roundTripDeltaVKms, oneWayMonths, distanceScaleKm: Math.abs(a - 1) * AU_KM };
}

export function propellantMassKg(dryMassKg, deltaVKms, ispSeconds = 450) {
  const dry = Math.max(1, Number(dryMassKg) || 1);
  const ratio = Math.exp(Math.max(0, Number(deltaVKms) || 0) * 1000 / (Math.max(1, ispSeconds) * G0));
  return dry * (ratio - 1);
}

export function estimateEconomics(input) {
  const transfer = estimateTransfer(input.orbit);
  const payloadKg = Math.max(1, Number(input.payloadKg) || 1);
  const launch = launchPriceUsd(input.launchProduct, payloadKg);
  const propellantKg = propellantMassKg(payloadKg, transfer.roundTripDeltaVKms, input.ispSeconds || 450);
  const propulsion = 20000000 + Math.min(propellantKg, 250000) * 20000;
  const direct = launch + propulsion + Number(input.spacecraftUsd || 0) + Number(input.captureUsd || 0) + Number(input.operationsUsd || 0) + Number(input.returnUsd || 0);
  const totalCostUsd = direct * (1 + Math.max(0, Number(input.contingencyPct) || 0) / 100);
  const recoveredCommodityKg = Math.max(0, Number(input.oreReturnKg) || 0) * Math.max(0, Number(input.gradePpm) || 0) / 1e6 * Math.max(0, Math.min(100, Number(input.recoveryPct) || 0)) / 100;
  const fairValueUsd = recoveredCommodityKg * Math.max(0, Number(input.priceUsdKg) || 0);
  return { transfer, launch, propulsion, propellantKg, totalCostUsd, recoveredCommodityKg, fairValueUsd, valueCostRatio: totalCostUsd ? fairValueUsd / totalCostUsd : 0, netUsd: fairValueUsd - totalCostUsd };
}
