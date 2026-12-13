import * as THREE from 'three';

const CHUNK_SIZE = 64;
const CHUNK_RES = 32;
const MOBILE_RADIUS = 2;
const DESKTOP_RADIUS = 3;
const WATER_LEVEL = -2.5;
const TREE_ATTEMPTS = 22;

function hash2(x, z) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
function random01(seed, index) {
  return hash2(seed ^ index, index * 31 + seed) / 4294967295;
}

class WorldNoise {
  constructor(seed = 2026) {
    this.perm = new Uint8Array(512);
    this.flatAreas = [];
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let s = seed;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }
  fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  lerp(t, a, b) { return a + t * (b - a); }
  grad(hash, x, y) {
    const h = hash & 7, u = h < 4 ? x : y, v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v);
  }
  noise2D(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = this.fade(x), v = this.fade(y);
    const A = this.perm[X] + Y, B = this.perm[X + 1] + Y;
    return this.lerp(v,
      this.lerp(u, this.grad(this.perm[A], x, y), this.grad(this.perm[B], x - 1, y)),
      this.lerp(u, this.grad(this.perm[A + 1], x, y - 1), this.grad(this.perm[B + 1], x - 1, y - 1))
    ) * 0.45;
  }
  getHeight(wx, wz) {
    const continent = this.noise2D(wx * .0012, wz * .0012);
    let hills = 0, amp = 1, freq = .0045;
    for (let i = 0; i < 4; i++) {
      hills += this.noise2D(wx * freq, wz * freq) * amp;
      freq *= 2.05; amp *= .48;
    }
    let ridge = 0, rAmp = 1, rFreq = .0025;
    for (let i = 0; i < 4; i++) {
      let n = 1 - Math.abs(this.noise2D(wx * rFreq + 41.2, wz * rFreq - 19.8) * 1.6);
      n = Math.max(0, n);
      ridge += n * n * rAmp;
      rFreq *= 2.15; rAmp *= .45;
    }
    const mountainMask = Math.max(0, continent + .15);
    let height = continent * 45 + hills * 24 + ridge * 68 * mountainMask;
    height += this.noise2D(wx * .04, wz * .04) * 1.4;
    if(this.flatAreas.length){
      let nearest=null,nearestDistance=Infinity;
      for(const area of this.flatAreas){const distance=Math.hypot(wx-area.x,wz-area.z);if(distance<area.radius+area.feather&&distance<nearestDistance){nearest=area;nearestDistance=distance;}}
      if(nearest){if(nearestDistance<=nearest.radius)return nearest.height;const t=Math.min(1,(nearestDistance-nearest.radius)/nearest.feather),smooth=t*t*(3-2*t);height=nearest.height+(height-nearest.height)*smooth;}
    }
    return height;
  }
  getMoisture(wx, wz) {
    return this.noise2D(wx * .0018 + 120.5, wz * .0018 - 84.3) + .6;
  }
}

function surfaceAt(noise, x, z) {
  const h = noise.getHeight(x, z);
  const dx = noise.getHeight(x + 1, z) - noise.getHeight(x - 1, z);
  const dz = noise.getHeight(x, z + 1) - noise.getHeight(x, z - 1);
  const slope = 1 - 1 / Math.sqrt(1 + dx * dx * .25 + dz * dz * .25);
  const moisture = noise.getMoisture(x, z);
  let color, biome;
  if (h < WATER_LEVEL + 1.4) { color = new THREE.Color(0xc2b280); biome = h < WATER_LEVEL ? 'Océan' : 'Plage'; }
  else if (slope > .45) { color = new THREE.Color(0x6b6964); biome = 'Roches'; }
  else if (h > 42 - slope * 18) { color = new THREE.Color(0xeef3f7); biome = 'Neige'; }
  else if (h > 28) { color = new THREE.Color(0x77736b); biome = 'Haute montagne'; }
  else if (moisture < .30) { color = new THREE.Color(0xb99a62); biome = 'Terres sèches'; }
  else if (moisture < .42) { color = new THREE.Color(0x77734a); biome = 'Lande'; }
  else if (moisture > .55) { color = new THREE.Color(0x295c24); biome = 'Forêt'; }
  else { color = new THREE.Color(0x477830); biome = 'Plaine'; }
  return { height: h, slope, moisture, color, biome };
}

export class InfiniteWorld {
  constructor(THREERef, scene, isTouch, onStats) {
    this.THREE = THREERef;
    this.scene = scene;
    this.radius = isTouch ? MOBILE_RADIUS : DESKTOP_RADIUS;
    this.onStats = onStats || (() => {});
    this.noise = new WorldNoise(2026);
    this.chunks = new Map();
    this.lastCenter = null;
    this.statsElapsed = 0;
    this.pending = [];
    this.wanted = new Set();
    this.shared = {
      trunk: new THREE.CylinderGeometry(.16, .24, 2.2, 5),
      leaves: new THREE.ConeGeometry(1.35, 3.4, 6)
    };
    this.waterMaterial = new THREE.MeshStandardMaterial({
      color: 0x167eaa, roughness: .2, metalness: .16,
      transparent: true, opacity: .86, depthWrite: false
    });
    this.waterMaterial.onBeforeCompile = shader => {
      shader.uniforms.uWorldTime = { value: 0 };
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>', '#include <common>\nuniform float uWorldTime;'
      ).replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed.z += sin(position.x * .25 + uWorldTime * 1.6) * .14 + cos(position.y * .22 + uWorldTime * 1.3) * .14;'
      );
      this.waterShader = shader;
    };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(640, 640, 64, 64), this.waterMaterial);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER_LEVEL;
    this.water.frustumCulled = false;
    this.scene.add(this.water);
  }

  addFlatArea(x,z,radius,feather=6){
    const existing=this.noise.flatAreas.find(a=>Math.hypot(a.x-x,a.z-z)<Math.min(a.radius,radius)*.45);
    if(existing){existing.radius=Math.max(existing.radius,radius);existing.feather=Math.max(existing.feather,feather);return;}
    this.noise.flatAreas.push({x,z,radius,feather,height:this.noise.getHeight(x,z)});
  }
  rebuildTerrain(){
    for(const group of this.chunks.values()){this.scene.remove(group);group.userData.geometry?.dispose();for(const material of group.userData.materials||[])material.dispose();}
    this.chunks.clear();this.pending=[];this.wanted.clear();this.lastCenter=null;
  }
  getHeight(x, z) { return this.noise.getHeight(x, z); }
  getSurface(x, z) { return surfaceAt(this.noise, x, z); }
  key(x, z) { return x + ',' + z; }

  biomeColor(h, slope, moisture) {
    if (h < WATER_LEVEL + 1.4) return 0xc2b280;
    if (slope > .45) return 0x6b6964;
    if (h > 42 - slope * 18) return 0xeef3f7;
    if (h > 28) return 0x77736b;
    return moisture > .55 ? 0x295c24 : 0x477830;
  }

  createChunk(cx, cz) {
    const T = this.THREE, positions = [], colors = [], indices = [];
    const step = CHUNK_SIZE / CHUNK_RES;
    const startX = cx * CHUNK_SIZE, startZ = cz * CHUNK_SIZE;
    for (let z = 0; z <= CHUNK_RES; z++) {
      for (let x = 0; x <= CHUNK_RES; x++) {
        const wx = startX + x * step, wz = startZ + z * step;
        const h = this.noise.getHeight(wx, wz);
        const hL = this.noise.getHeight(wx - step, wz), hR = this.noise.getHeight(wx + step, wz);
        const hD = this.noise.getHeight(wx, wz - step), hU = this.noise.getHeight(wx, wz + step);
        const nx = hL - hR, ny = 2 * step, nz = hD - hU;
        const len = Math.hypot(nx, ny, nz);
        const slope = 1 - ny / len, moisture = this.noise.getMoisture(wx, wz);
        const c = new T.Color(this.biomeColor(h, slope, moisture));
        const detail = (this.noise.noise2D(wx * .04, wz * .04) * .035);
        c.offsetHSL(0, 0, detail);
        positions.push(x * step, h, z * step);
        colors.push(c.r, c.g, c.b);
        if (x < CHUNK_RES && z < CHUNK_RES) {
          const i = z * (CHUNK_RES + 1) + x, row = CHUNK_RES + 1;
          indices.push(i, i + row, i + 1, i + 1, i + row, i + row + 1);
        }
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const groundMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    const ground = new T.Mesh(geometry, groundMaterial);
    ground.receiveShadow = false;
    const group = new T.Group();
    group.position.set(startX, 0, startZ);
    group.add(ground);

    const seed = hash2(cx, cz);
    const trunkMaterial = new T.MeshStandardMaterial({ color: 0x65442b, roughness: 1 });
    const leafMaterial = new T.MeshStandardMaterial({ color: 0x28552e, roughness: 1 });
    const trunks = new T.InstancedMesh(this.shared.trunk, trunkMaterial, TREE_ATTEMPTS);
    const leaves = new T.InstancedMesh(this.shared.leaves, leafMaterial, TREE_ATTEMPTS);
    const dummy = new T.Object3D();
    let treeCount = 0;
    for (let i = 0; i < TREE_ATTEMPTS; i++) {
      const x = 3 + random01(seed, i + 1) * (CHUNK_SIZE - 6);
      const z = 3 + random01(seed, i + 101) * (CHUNK_SIZE - 6);
      const wx = startX + x, wz = startZ + z;
      const s = surfaceAt(this.noise, wx, wz);
      if (s.height <= WATER_LEVEL + 2 || s.height >= 30 || s.moisture <= .42 || s.slope > .35) continue;
      const scale = .85 + random01(seed, i + 201) * .85;
      dummy.position.set(x, s.height + .9 * scale, z);
      dummy.scale.setScalar(scale);
      dummy.rotation.y = random01(seed, i + 301) * Math.PI * 2;
      dummy.updateMatrix(); trunks.setMatrixAt(treeCount, dummy.matrix);
      dummy.position.y = s.height + 3.15 * scale;
      dummy.scale.setScalar(scale); dummy.updateMatrix();
      leaves.setMatrixAt(treeCount, dummy.matrix);
      treeCount++;
    }
    trunks.count = treeCount; leaves.count = treeCount;
    trunks.instanceMatrix.needsUpdate = true; leaves.instanceMatrix.needsUpdate = true;
    group.add(trunks, leaves);
    group.userData.biome = this.getSurface(startX + CHUNK_SIZE / 2, startZ + CHUNK_SIZE / 2).biome;
    group.userData.materials = [groundMaterial, trunkMaterial, leafMaterial];
    group.userData.geometry = geometry;
    this.scene.add(group);
    this.chunks.set(this.key(cx, cz), group);
  }

  update(position, dt = 0) {
    this.statsElapsed += dt;
    const cx = Math.floor(position.x / CHUNK_SIZE), cz = Math.floor(position.z / CHUNK_SIZE);
    const sameCenter = this.lastCenter && this.lastCenter.x === cx && this.lastCenter.z === cz;
    if (!sameCenter) {
      this.lastCenter = { x: cx, z: cz };
      this.wanted.clear();
      const coords = [];
      for (let dz = -this.radius; dz <= this.radius; dz++) {
        for (let dx = -this.radius; dx <= this.radius; dx++) {
          if (dx * dx + dz * dz > this.radius * this.radius) continue;
          const key = this.key(cx + dx, cz + dz);
          this.wanted.add(key);
          if (!this.chunks.has(key)) coords.push([cx + dx, cz + dz, dx * dx + dz * dz]);
        }
      }
      coords.sort((a, b) => a[2] - b[2]);
      this.pending = coords;
      for (const [key, group] of this.chunks) {
        if (this.wanted.has(key)) continue;
        this.scene.remove(group);
        group.userData.geometry?.dispose();
        for (const material of group.userData.materials || []) material.dispose();
        this.chunks.delete(key);
      }
    }
    for (let built = 0; built < 2 && this.pending.length; built++) {
      const [x, z] = this.pending.shift();
      if (this.wanted.has(this.key(x, z)) && !this.chunks.has(this.key(x, z))) this.createChunk(x, z);
    }
    const snap = 20;
    this.water.position.x = Math.floor(position.x / snap) * snap;
    this.water.position.z = Math.floor(position.z / snap) * snap;
    if (this.waterShader) this.waterShader.uniforms.uWorldTime.value += dt;
    if (!sameCenter || this.statsElapsed >= .15) {
      this.statsElapsed = 0;
      const surface = this.getSurface(position.x, position.z);
      this.onStats({ x: position.x, z: position.z, chunkX: cx, chunkZ: cz,
        count: this.chunks.size, biome: surface.biome });
    }
  }

  dispose() {
    for (const group of this.chunks.values()) {
      this.scene.remove(group);
      group.userData.geometry?.dispose();
      for (const material of group.userData.materials || []) material.dispose();
    }
    this.chunks.clear();
    this.scene.remove(this.water);
    this.water.geometry.dispose();
    this.waterMaterial.dispose();
    this.shared.trunk.dispose();
    this.shared.leaves.dispose();
  }
}
