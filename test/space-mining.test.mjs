import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_TARGETS, estimateDiameterKm, mergeSbdb, mergeSbdbQueryRow, mergeTargets, normalizeCad, resourceProfileForTaxonomy, seededHash } from '../server.mjs';
import { displayPosition, julianDate, orbitPath, orbitalPosition, solveKepler } from '../public/orbit.js';
import { estimateEconomics, estimateTransfer, launchPriceUsd } from '../public/economics.js';
import { RTL_LOCALES, SUPPORTED_LOCALES, languageOptions, normalizeLocale } from '../public/ui.js';

test('normalizeCad preserves measured values and estimates missing diameter', () => {
  const fields = ['des', 'fullname', 'cd', 'dist', 'v_rel', 'h', 'diameter', 't_sigma_f'];
  const targets = normalizeCad({ fields, data: [
    ['A1', '  Asteroid A1 ', '2027-Jan-01 00:00', '0.01', '7.2', '20', '0.4', '< 00:01'],
    ['B2', 'Asteroid B2', '2027-Feb-01 00:00', '0.02', '5.1', '22', null, null]
  ] });
  assert.equal(targets.length, 2);
  assert.equal(targets[0].diameterKm, 0.4);
  assert.equal(targets[0].quality.diameter, 'measured');
  assert.equal(targets[1].quality.diameter, 'estimated-from-H');
  assert.ok(targets[1].diameterKm > 0);
  assert.equal(targets[0].closeApproach.distanceLd, 3.89174);
});

test('mergeSbdb adds orbit, provenance, and measurement quality', () => {
  const target = normalizeCad({ fields: ['des'], data: [['101955']] })[0];
  const merged = mergeSbdb(target, {
    object: { shortname: '101955 Bennu' },
    orbit: {
      epoch: '2460000.5', orbit_id: '123', condition_code: '0', data_arc: '7000', n_obs_used: '300',
      elements: ['a', 'e', 'i', 'om', 'w', 'ma'].map((name, index) => ({ name, value: String(index + 1) }))
    },
    phys_par: [{ name: 'diameter', value: '0.492' }, { name: 'H', value: '20.5' }]
  });
  assert.equal(merged.orbit.a, 1);
  assert.equal(merged.orbit.ma, 6);
  assert.equal(merged.diameterKm, 0.492);
  assert.equal(merged.quality.orbit, 'well-constrained');
  assert.equal(merged.provenance.orbitSolution, '123');
});

test('mergeTargets deduplicates a live target while retaining curated model', () => {
  const live = [{ id: 'neo-101955', designation: '101955', name: 'Live Bennu', model: { type: 'procedural' }, quality: { orbit: 'pending' } }];
  const merged = mergeTargets(live, CURATED_TARGETS);
  const bennu = merged.find((target) => target.designation === '101955');
  assert.equal(merged.length, 4);
  assert.equal(bennu.name, 'Live Bennu');
  assert.equal(bennu.featured, true);
  assert.equal(bennu.model.type, 'nasa-glb');
  assert.ok(bennu.orbit);
});

test('curated fallback always yields four orbit-ready targets', () => {
  const targets = mergeTargets([], CURATED_TARGETS);
  assert.equal(targets.length, 4);
  assert.ok(targets.every((target) => target.orbit && target.model.url.endsWith('.glb')));
});

test('seed hash and diameter estimates are deterministic', () => {
  assert.equal(seededHash('Bennu'), seededHash('Bennu'));
  assert.notEqual(seededHash('Bennu'), seededHash('Eros'));
  assert.equal(estimateDiameterKm(20), estimateDiameterKm(20));
  assert.equal(estimateDiameterKm(null), null);
});

test('spectral taxonomy maps to stable, explicitly inferred resource potential', () => {
  const carbonaceous = resourceProfileForTaxonomy('B');
  const metallic = resourceProfileForTaxonomy('Xk');
  assert.equal(carbonaceous.dominant, 'volatiles');
  assert.ok(carbonaceous.values.carbonaceous > carbonaceous.values.ironNickel);
  assert.equal(metallic.dominant, 'metals');
  assert.equal(metallic.basis, 'taxonomic-inference');
});

test('SBDB query spectral fields are merged with provenance and heatmap inputs', () => {
  const target = normalizeCad({ fields: ['des'], data: [['TEST']] })[0];
  const fields = ['full_name', 'epoch', 'a', 'e', 'i', 'om', 'w', 'ma', 'diameter', 'condition_code', 'spec_B', 'spec_T', 'albedo', 'rot_per'];
  const row = ['Test body', '2460000.5', '1.2', '.1', '2', '3', '4', '5', '.6', '0', 'S', null, '.21', '7.5'];
  const merged = mergeSbdbQueryRow(target, row, fields);
  assert.equal(merged.spectral.class, 'S');
  assert.equal(merged.spectral.system, 'SMASSII');
  assert.equal(merged.spectral.albedo, .21);
  assert.equal(merged.resourceProfile.dominant, 'silicates');
});

test('Kepler propagation returns finite 3D positions and closed paths', () => {
  const orbit = CURATED_TARGETS[0].orbit;
  assert.equal(julianDate(new Date('2000-01-01T12:00:00Z')), 2451545);
  assert.ok(Number.isFinite(solveKepler(1, 0.2)));
  const position = orbitalPosition(orbit, new Date('2026-07-16T00:00:00Z'));
  assert.ok(Object.values(position).every(Number.isFinite));
  assert.ok(Object.values(displayPosition(position)).every(Number.isFinite));
  const path = orbitPath(orbit, 36);
  assert.equal(path.length, 37);
  assert.ok(Math.hypot(path[0].x - path.at(-1).x, path[0].y - path.at(-1).y, path[0].z - path.at(-1).z) < 1e-8);
});

test('SpaceX published pricing rules are applied without hiding deep-space costs', () => {
  assert.equal(launchPriceUsd('rideshare', 50), 350000);
  assert.equal(launchPriceUsd('rideshare', 200), 1400000);
  assert.equal(launchPriceUsd('falcon9', 1000), 74000000);
});

test('mission economics separates transfer, process cost, and recovered fair value', () => {
  const transfer = estimateTransfer({ a: 1.1264, e: .2037, i: 6.0349 });
  assert.ok(transfer.roundTripDeltaVKms > transfer.oneWayDeltaVKms);
  const result = estimateEconomics({ orbit: { a: 1.1264, e: .2037, i: 6.0349 }, launchProduct: 'rideshare', payloadKg: 600, ispSeconds: 450, spacecraftUsd: 120e6, captureUsd: 80e6, operationsUsd: 45e6, returnUsd: 75e6, contingencyPct: 30, oreReturnKg: 1000, gradePpm: 10, recoveryPct: 70, priceUsdKg: 100000 });
  assert.ok(result.totalCostUsd > result.launch);
  assert.ok(Math.abs(result.recoveredCommodityKg - .007) < 1e-12);
  assert.ok(Math.abs(result.fairValueUsd - 700) < 1e-9);
});

test('UI exposes the selected 27 RE8CH locales including four RTL languages', () => {
  assert.equal(SUPPORTED_LOCALES.length, 27);
  assert.deepEqual([...RTL_LOCALES], ['ar', 'fa', 'ur', 'he']);
  assert.equal(languageOptions('/mission.html').length, 27);
  assert.ok(languageOptions('/mission.html').every((item) => item.href.startsWith('/mission.html?lang=')));
});

test('locale normalization tolerates missing browser and query values', () => {
  assert.equal(normalizeLocale(null), null);
  assert.equal(normalizeLocale(undefined), null);
  assert.equal(normalizeLocale('zh-cn'), 'zh-CN');
  assert.equal(normalizeLocale('en-US'), 'en');
});
