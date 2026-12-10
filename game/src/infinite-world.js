import * as THREE from 'three';

const CHUNK_SIZE = 64;
const VERTICES = 16;
const MOBILE_RADIUS = 2;
const DESKTOP_RADIUS = 3;

function hash2(x, z) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
function random01(seed, index) {
  return hash2(seed ^ index, index * 31 + seed) / 4294967295;
}
function biomeFor(cx, cz) {
  const n = hash2(cx, cz) % 5;
  return [
    { name: 'Plaine', ground: 0x596f58, leaf: 0x315d3e, trunk: 0x654a32 },
    { name: 'Forêt', ground: 0x405b48, leaf: 0x244b36, trunk: 0x59432f },
    { name: 'Terres sèches', ground: 0x8b7550, leaf: 0x697343, trunk: 0x70523a },
    { name: 'Roches', ground: 0x686c68, leaf: 0x53645b, trunk: 0x59534b },
    { name: 'Lande', ground: 0x59646a, leaf: 0x3d5a59, trunk: 0x64513f }
  ][n];
}

export class InfiniteWorld {
  constructor(THREE, scene, isTouch, onStats) {
    this.THREE = THREE;
    this.scene = scene;
    this.radius = isTouch ? MOBILE_RADIUS : DESKTOP_RADIUS;
    this.onStats = onStats || (() => {});
    this.chunks = new Map();
    this.lastCenter = null;
    this.statsElapsed = 0;
    this.geometry = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, VERTICES, VERTICES);
    this.geometry.rotateX(-Math.PI / 2);
    this.trunkGeometry = new THREE.CylinderGeometry(0.16, 0.24, 2.2, 5);
    this.leafGeometry = new THREE.ConeGeometry(1.35, 3.4, 6);
  }

  key(x, z) { return x + ',' + z; }

  createChunk(cx, cz) {
    const T = this.THREE;
    const biome = biomeFor(cx, cz);
    const group = new T.Group();
    group.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
    const ground = new T.Mesh(this.geometry, new T.MeshStandardMaterial({
      color: biome.ground, roughness: 1, metalness: 0
    }));
    ground.position.y = -0.12;
    ground.receiveShadow = false;
    group.add(ground);

    const seed = hash2(cx, cz);
    const count = biome.name === 'Forêt' ? 13 : 6;
    const trunks = new T.InstancedMesh(this.trunkGeometry,
      new T.MeshStandardMaterial({ color: biome.trunk, roughness: 1 }), count);
    const leaves = new T.InstancedMesh(this.leafGeometry,
      new T.MeshStandardMaterial({ color: biome.leaf, roughness: 1 }), count);
    const dummy = new T.Object3D();
    for (let i = 0; i < count; i++) {
      const x = (random01(seed, i + 1) - 0.5) * (CHUNK_SIZE - 8);
      const z = (random01(seed, i + 101) - 0.5) * (CHUNK_SIZE - 8);
      const scale = 0.75 + random01(seed, i + 201) * 0.85;
      dummy.position.set(x, 1.1 * scale, z);
      dummy.scale.setScalar(scale);
      dummy.rotation.y = random01(seed, i + 301) * Math.PI * 2;
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 3.15 * scale;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    group.add(trunks, leaves);
    group.userData.biome = biome.name;
    group.userData.materials = [ground.material, trunks.material, leaves.material];
    this.scene.add(group);
    this.chunks.set(this.key(cx, cz), group);
  }

  update(position, dt = 0) {
    this.statsElapsed += dt;
    const cx = Math.floor(position.x / CHUNK_SIZE);
    const cz = Math.floor(position.z / CHUNK_SIZE);
    const sameChunk = this.lastCenter && this.lastCenter.x === cx && this.lastCenter.z === cz;
    if (!sameChunk) this.lastCenter = { x: cx, z: cz };
    if (sameChunk) {
      if (this.statsElapsed >= 0.15) {
        this.statsElapsed = 0;
        this.onStats({x:position.x,z:position.z,chunkX:cx,chunkZ:cz,count:this.chunks.size,biome:this.chunks.get(this.key(cx,cz))?.userData.biome||'—'});
      }
      return;
    }
    const wanted = new Set();
    for (let x = cx - this.radius; x <= cx + this.radius; x++) {
      for (let z = cz - this.radius; z <= cz + this.radius; z++) {
        const key = this.key(x, z);
        wanted.add(key);
        if (!this.chunks.has(key)) this.createChunk(x, z);
      }
    }
    for (const [key, group] of this.chunks) {
      if (wanted.has(key)) continue;
      this.scene.remove(group);
      for (const material of group.userData.materials || []) material.dispose();
      this.chunks.delete(key);
    }
    this.onStats({
      x: position.x, z: position.z, chunkX: cx, chunkZ: cz,
      count: this.chunks.size, biome: this.chunks.get(this.key(cx, cz))?.userData.biome || '—'
    });
  }

  dispose() {
    for (const group of this.chunks.values()) {
      this.scene.remove(group);
      for (const material of group.userData.materials || []) material.dispose();
    }
    this.chunks.clear();
    this.geometry.dispose();
    this.trunkGeometry.dispose();
    this.leafGeometry.dispose();
  }
}
