import * as THREE from 'three';

// Pooled InstancedMesh micro-debris (stone chips, ore glints, wood splinters, soft dust puffs).
// Zero per-frame allocations after construction — keeps Low preset draw calls tiny (3 draw calls).

class ParticlePool {
  constructor(maxCount, geometry, material, name) {
    this.max = maxCount;
    this.mesh = new THREE.InstancedMesh(geometry, material, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.name = name;

    this.active = new Uint8Array(maxCount);
    this.px = new Float32Array(maxCount);
    this.py = new Float32Array(maxCount);
    this.pz = new Float32Array(maxCount);
    this.vx = new Float32Array(maxCount);
    this.vy = new Float32Array(maxCount);
    this.vz = new Float32Array(maxCount);
    this.rx = new Float32Array(maxCount);
    this.ry = new Float32Array(maxCount);
    this.rz = new Float32Array(maxCount);
    this.vrx = new Float32Array(maxCount);
    this.vry = new Float32Array(maxCount);
    this.scale = new Float32Array(maxCount);
    this.life = new Float32Array(maxCount);
    this.maxLife = new Float32Array(maxCount);
    this.gravity = new Float32Array(maxCount);
    this.cursor = 0;

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);

    for (let i = 0; i < maxCount; i++) {
      this.mesh.setMatrixAt(i, this._zero);
      this.mesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  spawn(x, y, z, vx, vy, vz, colorHex, scale, life, gravity = 12.0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.active[i] = 1;
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.rx[i] = Math.random() * 6.28;
    this.ry[i] = Math.random() * 6.28;
    this.rz[i] = Math.random() * 6.28;
    this.vrx[i] = (Math.random() - 0.5) * 11;
    this.vry[i] = (Math.random() - 0.5) * 11;
    this.scale[i] = scale;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.gravity[i] = gravity;
    this._color.setHex(colorHex);
    this.mesh.setColorAt(i, this._color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt, getGroundY) {
    let dirty = false;
    for (let i = 0; i < this.max; i++) {
      if (!this.active[i]) continue;
      dirty = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.active[i] = 0;
        this.mesh.setMatrixAt(i, this._zero);
        continue;
      }

      this.vy[i] -= this.gravity[i] * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;

      if (this.gravity[i] > 0 && getGroundY) {
        const gy = getGroundY(this.px[i], this.pz[i]) + 0.03;
        if (this.py[i] < gy) {
          this.py[i] = gy;
          this.vy[i] *= -0.32;
          this.vx[i] *= 0.62;
          this.vz[i] *= 0.62;
        }
      }

      this.rx[i] += this.vrx[i] * dt;
      this.ry[i] += this.vry[i] * dt;

      const t = this.life[i] / this.maxLife[i];
      const s = this.scale[i] * (this.gravity[i] < 0 ? 1.0 + (1.0 - t) * 1.4 : Math.min(1, t * 2.2));
      this._dummy.position.set(this.px[i], this.py[i], this.pz[i]);
      this._dummy.rotation.set(this.rx[i], this.ry[i], this.rz[i]);
      this._dummy.scale.setScalar(s);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class DebrisPool {
  constructor(scene) {
    this.scene = scene;

    const chipGeo = new THREE.DodecahedronGeometry(0.08, 0);
    const chipMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.18,
      flatShading: true,
    });
    this.chips = new ParticlePool(96, chipGeo, chipMat, 'debris_chips');

    const woodGeo = new THREE.BoxGeometry(0.04, 0.04, 0.22);
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    this.splinters = new ParticlePool(72, woodGeo, woodMat, 'debris_splinters');

    const dustGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xbfb4a1,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.dust = new ParticlePool(48, dustGeo, dustMat, 'debris_dust');

    scene.add(this.chips.mesh, this.splinters.mesh, this.dust.mesh);
  }

  burstStone(point, oreColor = null, count = 9) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.8;
      const col = oreColor && i % 3 === 0 ? oreColor : (i % 2 === 0 ? 0x625f58 : 0x4b4943);
      this.chips.spawn(
        point.x, point.y, point.z,
        Math.cos(a) * spd, 1.8 + Math.random() * 2.6, Math.sin(a) * spd,
        col, 0.7 + Math.random() * 0.65, 0.55 + Math.random() * 0.45, 13.5
      );
    }
    this.burstDust(point, 3, 0.7);
  }

  burstWood(point, count = 9) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.4;
      const col = i % 3 === 0 ? 0xc0a070 : (i % 2 === 0 ? 0x5c4631 : 0x403123);
      this.splinters.spawn(
        point.x, point.y, point.z,
        Math.cos(a) * spd, 1.4 + Math.random() * 2.2, Math.sin(a) * spd,
        col, 0.7 + Math.random() * 0.6, 0.6 + Math.random() * 0.5, 11.5
      );
    }
    this.burstDust(point, 2, 0.55);
  }

  burstDust(point, count = 4, scale = 1.0) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.4 + Math.random() * 1.1;
      this.dust.spawn(
        point.x + (Math.random() - 0.5) * 0.4,
        point.y,
        point.z + (Math.random() - 0.5) * 0.4,
        Math.cos(a) * spd, 0.6 + Math.random() * 0.8, Math.sin(a) * spd,
        0xc4b8a4, scale * (0.8 + Math.random() * 0.6), 0.55 + Math.random() * 0.35, -0.8
      );
    }
  }

  update(dt, getGroundY) {
    this.chips.update(dt, getGroundY);
    this.splinters.update(dt, getGroundY);
    this.dust.update(dt, null);
  }

  dispose() {
    for (const pool of [this.chips, this.splinters, this.dust]) {
      pool.mesh.geometry.dispose();
      pool.mesh.material.dispose();
      this.scene.remove(pool.mesh);
    }
  }
}
