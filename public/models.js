import * as THREE from 'three';
import { GLTFLoader } from '/vendor/GLTFLoader.js';

const loader = new GLTFLoader();

export function seededRandom(seed) {
  let value = Number(seed) >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let result = value;
    result = Math.imul(result ^ result >>> 15, result | 1);
    result ^= result + Math.imul(result ^ result >>> 7, result | 61);
    return ((result ^ result >>> 14) >>> 0) / 4294967296;
  };
}

function asteroidScale(diameterKm) {
  const diameter = Number(diameterKm);
  return Number.isFinite(diameter) ? THREE.MathUtils.clamp(0.42 + Math.log10(diameter + 1) * 0.32, 0.42, 1.9) : 0.55;
}

function makeMaterial(featured = false) {
  return new THREE.MeshStandardMaterial({
    color: featured ? 0x8f8068 : 0x756c61,
    roughness: 0.96,
    metalness: 0.04,
    flatShading: true,
    emissive: featured ? 0x171b16 : 0x0c0b09,
    emissiveIntensity: 0.2
  });
}

export function createProceduralAsteroid(target, detail = 3) {
  const random = seededRandom(target.model?.seed ?? target.designation ?? 1);
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const position = geometry.attributes.position;
  const stretch = [0.78 + random() * 0.46, 0.72 + random() * 0.4, 0.76 + random() * 0.44];
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const wave = 1 + Math.sin(x * 4.7 + random()) * 0.07 + Math.sin(y * 7.3) * 0.035 + (random() - 0.5) * 0.11;
    position.setXYZ(index, x * stretch[0] * wave, y * stretch[1] * wave, z * stretch[2] * wave);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, makeMaterial(target.featured));
  const scale = asteroidScale(target.diameterKm);
  mesh.scale.setScalar(scale);
  mesh.userData.targetId = target.id;
  mesh.userData.procedural = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function normalizeModel(root, target) {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  root.position.sub(center);
  const normalizer = 1 / Math.max(size.x, size.y, size.z, 0.001);
  root.scale.setScalar(normalizer * asteroidScale(target.diameterKm) * 2);
  root.traverse((child) => {
    if (!child.isMesh) return;
    child.material = makeMaterial(true);
    child.userData.targetId = target.id;
  });
  root.userData.targetId = target.id;
  root.userData.modelCredit = target.model?.credit;
  return root;
}

export async function loadAsteroidModel(target, lowPower = false) {
  if (target.model?.type !== 'nasa-glb' || !target.model.url) return createProceduralAsteroid(target, lowPower ? 2 : 3);
  try {
    const gltf = await Promise.race([
      loader.loadAsync(target.model.url),
      new Promise((_, reject) => setTimeout(() => reject(new Error('MODEL_TIMEOUT')), 6000))
    ]);
    return normalizeModel(gltf.scene, target);
  } catch {
    return createProceduralAsteroid(target, lowPower ? 2 : 3);
  }
}
