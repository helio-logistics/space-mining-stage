import * as THREE from 'three';
import { OrbitControls } from '/vendor/OrbitControls.js';
import { displayPosition, orbitalPosition, orbitPath } from './orbit.js';
import { loadAsteroidModel, seededRandom } from './models.js';

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch { return false; }
}

function makeCircleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 1, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,247,210,1)');
  gradient.addColorStop(.18, 'rgba(241,180,76,.95)');
  gradient.addColorStop(.48, 'rgba(241,149,64,.28)');
  gradient.addColorStop(1, 'rgba(241,149,64,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function makeStars(count) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const random = seededRandom(772109);
  for (let index = 0; index < count; index += 1) {
    const radius = 120 + random() * 260;
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(2 * random() - 1);
    positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[index * 3 + 1] = radius * Math.cos(phi);
    positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xbdd4ce, size: 0.24, transparent: true, opacity: 0.72, sizeAttenuation: true }));
}

function makePlanet(radius, color, orbitRadius, label) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 24), new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.02 }));
  mesh.position.x = orbitRadius;
  mesh.userData.planet = label;
  group.add(mesh);
  const curve = new THREE.EllipseCurve(0, 0, orbitRadius, orbitRadius, 0, Math.PI * 2);
  const points = curve.getPoints(160).map((point) => new THREE.Vector3(point.x, 0, point.y));
  group.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: label === 'Earth' ? 0x2e8173 : 0x544d45, transparent: true, opacity: label === 'Earth' ? 0.34 : 0.2 })));
  return { group, mesh };
}

function heatColor(value) {
  const t = THREE.MathUtils.clamp(Number(value || 0) / 100, 0, 1);
  const stops = [new THREE.Color(0x18364a), new THREE.Color(0x37b9ba), new THREE.Color(0xf2d45c), new THREE.Color(0xff625f)];
  const scaled = t * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  return stops[index].clone().lerp(stops[index + 1], scaled - index).getHex();
}

export class SpaceScene {
  constructor(canvas, { onSelect, onClear }) {
    if (!hasWebGL()) throw new Error('WEBGL_UNAVAILABLE');
    this.canvas = canvas;
    this.onSelect = onSelect;
    this.onClear = onClear;
    this.lowPower = matchMedia('(max-width: 760px)').matches || navigator.hardwareConcurrency <= 4;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x020405, 0.006);
    this.camera = new THREE.PerspectiveCamera(47, 1, 0.05, 900);
    this.camera.position.set(1, 52, 83);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: window.devicePixelRatio < 2, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x020405);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.25 : 1.7));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.045;
    this.controls.minDistance = 9;
    this.controls.maxDistance = 190;
    this.controls.target.set(0, 0, 0);
    this.controls.maxPolarAngle = Math.PI * 0.82;
    this.controls.minPolarAngle = Math.PI * 0.08;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.targetObjects = new Map();
    this.targetGroup = new THREE.Group();
    this.orbitGroup = new THREE.Group();
    this.scene.add(this.targetGroup, this.orbitGroup);
    this.simulationDate = new Date();
    this.selectedId = null;
    this.cameraTween = null;
    this.visibleIds = null;
    this.resourceView = false;
    this.heatMetric = 'ironNickel';
    this.clock = new THREE.Clock();
    this.#buildEnvironment();
    this.#bind();
    this.resize();
    this.animate();
  }

  #buildEnvironment() {
    const ambient = new THREE.HemisphereLight(0x9bbab2, 0x11100d, 0.75);
    const sunLight = new THREE.PointLight(0xffcf81, 62, 180, 1.4);
    this.ambient = ambient;
    this.sunLight = sunLight;
    this.scene.add(ambient, sunLight);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(2.15, 42, 32), new THREE.MeshBasicMaterial({ color: 0xf6bb55 }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeCircleTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(17, 17, 1);
    this.scene.add(sun, glow);
    this.sun = sun;
    this.stars = makeStars(this.lowPower ? 1100 : 2700);
    this.scene.add(this.stars);

    const earth = makePlanet(0.82, 0x2c756c, 30.4, 'Earth');
    earth.group.rotation.y = 1.1;
    earth.mesh.material.emissive = new THREE.Color(0x09201c);
    const mars = makePlanet(0.58, 0x8f4939, 39.5, 'Mars');
    mars.group.rotation.y = -0.72;
    this.planets = [earth.group, mars.group];
    this.scene.add(earth.group, mars.group);

    if (!this.lowPower) {
      const dust = new THREE.BufferGeometry();
      const random = seededRandom(1103);
      const positions = new Float32Array(650 * 3);
      for (let i = 0; i < 650; i += 1) {
        const r = 46 + random() * 22;
        const angle = random() * Math.PI * 2;
        positions[i * 3] = Math.cos(angle) * r;
        positions[i * 3 + 1] = (random() - .5) * 5;
        positions[i * 3 + 2] = Math.sin(angle) * r;
      }
      dust.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.scene.add(new THREE.Points(dust, new THREE.PointsMaterial({ color: 0x8b7457, size: .08, transparent: true, opacity: .36 })));
    }
  }

  #bind() {
    this.handleResize = () => this.resize();
    this.handlePointer = (event) => {
      if (event.button !== 0 || event.target !== this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = (event.clientX - rect.left) / rect.width * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height * 2 - 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects([...this.targetObjects.values()].map((entry) => entry.object), true);
      const id = hits.map((hit) => {
        let object = hit.object;
        while (object && !object.userData.targetId) object = object.parent;
        return object?.userData.targetId || hit.object.userData.targetId;
      }).find(Boolean);
      if (id) this.selectTarget(id);
      else this.clearSelection();
    };
    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('pointerup', this.handlePointer);
  }

  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  async setTargets(targets) {
    this.targets = targets;
    for (const entry of this.targetObjects.values()) {
      this.targetGroup.remove(entry.anchor);
      this.orbitGroup.remove(entry.orbitLine);
    }
    this.targetObjects.clear();
    const batches = targets.map(async (target, index) => {
      if (!target.orbit) return;
      const anchor = new THREE.Group();
      anchor.userData.targetId = target.id;
      const object = await loadAsteroidModel(target, this.lowPower);
      object.userData.targetId = target.id;
      object.traverse((child) => {
        if (!child.isMesh) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (material?.color && !material.userData.baseColor) material.userData.baseColor = material.color.getHex();
        }
      });
      object.rotation.set(index * .27, index * .41, index * .13);
      anchor.add(object);
      const halo = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.23, 42), new THREE.MeshBasicMaterial({ color: target.featured ? 0x57f0cb : 0xe9ae55, transparent: true, opacity: target.featured ? .4 : .2, side: THREE.DoubleSide, depthWrite: false }));
      halo.rotation.x = Math.PI / 2;
      halo.userData.targetId = target.id;
      anchor.add(halo);
      const path = orbitPath(target.orbit, this.lowPower ? 90 : 160).map((point) => new THREE.Vector3(point.x, point.y, point.z));
      const orbitLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(path), new THREE.LineBasicMaterial({ color: target.featured ? 0x377f71 : 0x5e5548, transparent: true, opacity: target.featured ? .26 : .12, depthWrite: false }));
      orbitLine.userData.targetId = target.id;
      this.targetGroup.add(anchor);
      this.orbitGroup.add(orbitLine);
      this.targetObjects.set(target.id, { target, anchor, object, halo, orbitLine });
      this.updateTargetPosition(target.id);
    });
    await Promise.all(batches);
    this.setResourceView(this.resourceView);
  }

  setTheme(theme = 'dark') {
    this.theme = theme === 'light' ? 'light' : 'dark';
    const light = this.theme === 'light';
    this.renderer.setClearColor(light ? 0xe8f0ed : 0x020405);
    this.scene.fog.color.setHex(light ? 0xe8f0ed : 0x020405);
    this.scene.fog.density = light ? .0032 : .006;
    this.stars?.material.color.setHex(light ? 0x5f7e75 : 0xbdd4ce);
    if (this.stars) this.stars.material.opacity = light ? .28 : .72;
    this.ambient?.color.setHex(light ? 0xffffff : 0x9bbab2);
    this.ambient?.groundColor.setHex(light ? 0x9db8af : 0x11100d);
    if (this.ambient) this.ambient.intensity = light ? 1.25 : .75;
    this.renderer.toneMappingExposure = light ? .9 : 1.05;
    for (const [id, entry] of this.targetObjects) {
      const active = id === this.selectedId;
      entry.orbitLine.material.color.setHex(active ? (light ? 0x087d68 : 0x57f0cb) : light ? (entry.target.featured ? 0x5f8e82 : 0x91a69f) : (entry.target.featured ? 0x377f71 : 0x5e5548));
      entry.orbitLine.material.opacity = active ? .78 : light ? (entry.target.featured ? .42 : .24) : (entry.target.featured ? .26 : .12);
    }
  }

  setResourceView(enabled, metric = this.heatMetric) {
    this.resourceView = Boolean(enabled);
    this.heatMetric = metric;
    for (const entry of this.targetObjects.values()) {
      const color = heatColor(entry.target.resourceProfile?.values?.[metric] || 0);
      entry.object.traverse((child) => {
        if (!child.isMesh) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (!material?.color) continue;
          material.color.setHex(this.resourceView ? color : (material.userData.baseColor ?? 0x8f806d));
          material.needsUpdate = true;
        }
      });
    }
  }

  updateTargetPosition(id) {
    const entry = this.targetObjects.get(id);
    if (!entry) return;
    const point = displayPosition(orbitalPosition(entry.target.orbit, this.simulationDate));
    if (point) entry.anchor.position.set(point.x, point.y, point.z);
  }

  setDate(date) {
    this.simulationDate = date;
    for (const id of this.targetObjects.keys()) this.updateTargetPosition(id);
  }

  setVisibleTargets(ids) {
    this.visibleIds = ids ? new Set(ids) : null;
    for (const [id, entry] of this.targetObjects) {
      const visible = !this.visibleIds || this.visibleIds.has(id);
      entry.anchor.visible = visible;
      entry.orbitLine.visible = visible;
    }
  }

  selectTarget(id, notify = true) {
    const entry = this.targetObjects.get(id);
    if (!entry) return;
    this.selectedId = id;
    for (const [targetId, item] of this.targetObjects) {
      const active = targetId === id;
      item.orbitLine.material.opacity = active ? .78 : (item.target.featured ? .18 : .07);
      item.orbitLine.material.color.setHex(active ? 0x57f0cb : item.target.featured ? 0x377f71 : 0x5e5548);
      item.halo.material.opacity = active ? .95 : (item.target.featured ? .36 : .16);
      item.halo.scale.setScalar(active ? 1.4 : 1);
    }
    const destination = entry.anchor.position.clone().add(new THREE.Vector3(5.5, 3.3, 7.5));
    if (this.reducedMotion) {
      this.camera.position.copy(destination);
      this.controls.target.copy(entry.anchor.position);
    } else {
      this.cameraTween = { start: performance.now(), duration: 1050, from: this.camera.position.clone(), to: destination, targetFrom: this.controls.target.clone(), targetTo: entry.anchor.position.clone() };
    }
    if (notify) this.onSelect?.(entry.target);
  }

  clearSelection(notify = true) {
    this.selectedId = null;
    for (const item of this.targetObjects.values()) {
      item.orbitLine.material.opacity = item.target.featured ? .26 : .12;
      item.halo.material.opacity = item.target.featured ? .4 : .2;
      item.halo.scale.setScalar(1);
    }
    const destination = new THREE.Vector3(1, 52, 83);
    if (this.reducedMotion) {
      this.camera.position.copy(destination); this.controls.target.set(0, 0, 0);
    } else {
      this.cameraTween = { start: performance.now(), duration: 850, from: this.camera.position.clone(), to: destination, targetFrom: this.controls.target.clone(), targetTo: new THREE.Vector3() };
    }
    if (notify) this.onClear?.();
  }

  #updateTween(now) {
    if (!this.cameraTween) return;
    const t = Math.min(1, (now - this.cameraTween.start) / this.cameraTween.duration);
    const eased = 1 - Math.pow(1 - t, 3);
    this.camera.position.lerpVectors(this.cameraTween.from, this.cameraTween.to, eased);
    this.controls.target.lerpVectors(this.cameraTween.targetFrom, this.cameraTween.targetTo, eased);
    if (t >= 1) this.cameraTween = null;
  }

  animate = (now = performance.now()) => {
    this.animationFrame = requestAnimationFrame(this.animate);
    const elapsed = this.clock.getElapsedTime();
    this.sun.rotation.y = elapsed * .08;
    for (let index = 0; index < this.planets.length; index += 1) this.planets[index].rotation.y += index ? .00012 : .0002;
    for (const [id, entry] of this.targetObjects) {
      entry.object.rotation.y += .0012 + (id.length % 5) * .0002;
      entry.halo.lookAt(this.camera.position);
    }
    this.#updateTween(now);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}

export { hasWebGL };
