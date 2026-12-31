import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Helper to collect transformed primitives into material buckets and merge each bucket
// into a single draw call while keeping StructuralImpact metadata separate.
export class GeometryBatch {
  constructor() {
    this.buckets = new Map();
  }

  add(matKey, geometry, matrix = null) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes like tangent/color so mergeGeometries never mismatches
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    if (matrix) g.applyMatrix4(matrix);

    if (!this.buckets.has(matKey)) {
      this.buckets.set(matKey, []);
    }
    this.buckets.get(matKey).push(g);
  }

  addBox(matKey, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, parentMatrix = null) {
    const g = new THREE.BoxGeometry(w, h, d);
    // Scale UVs proportionally so masonry/timber textures don't stretch oddly
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 4);
      const u = uv.getX(i);
      const v = uv.getY(i);
      if (face === 0 || face === 1) uv.setXY(i, u * Math.max(0.5, d * 0.45), v * Math.max(0.5, h * 0.45));
      else if (face === 2 || face === 3) uv.setXY(i, u * Math.max(0.5, w * 0.45), v * Math.max(0.5, d * 0.45));
      else uv.setXY(i, u * Math.max(0.5, w * 0.45), v * Math.max(0.5, h * 0.45));
    }
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    if (parentMatrix) m.premultiply(parentMatrix);
    this.add(matKey, g, m);
    g.dispose();
  }

  addCylinder(matKey, rt, rb, h, segs, x, y, z, rx = 0, ry = 0, rz = 0, parentMatrix = null) {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    if (parentMatrix) m.premultiply(parentMatrix);
    this.add(matKey, g, m);
    g.dispose();
  }

  addCone(matKey, r, h, segs, x, y, z, ry = 0, parentMatrix = null) {
    const g = new THREE.ConeGeometry(r, h, segs);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    if (parentMatrix) m.premultiply(parentMatrix);
    this.add(matKey, g, m);
    g.dispose();
  }

  // Pitched gable prism roof (triangular cross-section running along X axis)
  addGableRoof(matKey, lengthX, widthZ, ridgeH, x, y, z, parentMatrix = null) {
    const hw = widthZ * 0.5;
    const hl = lengthX * 0.5;
    const verts = new Float32Array([
      // Left/south slope
      -hl, 0, hw,   hl, 0, hw,   hl, ridgeH, 0,
      -hl, 0, hw,   hl, ridgeH, 0, -hl, ridgeH, 0,
      // Right/north slope
      hl, 0, -hw,  -hl, 0, -hw,  -hl, ridgeH, 0,
      hl, 0, -hw,  -hl, ridgeH, 0,  hl, ridgeH, 0,
      // Front gable (+X)
      hl, 0, hw,    hl, 0, -hw,   hl, ridgeH, 0,
      // Back gable (-X)
      -hl, 0, -hw, -hl, 0, hw,   -hl, ridgeH, 0,
    ]);
    const uvs = new Float32Array([
      0, 0, lengthX * 0.4, 0, lengthX * 0.4, widthZ * 0.35,
      0, 0, lengthX * 0.4, widthZ * 0.35, 0, widthZ * 0.35,
      0, 0, lengthX * 0.4, 0, lengthX * 0.4, widthZ * 0.35,
      0, 0, lengthX * 0.4, widthZ * 0.35, 0, widthZ * 0.35,
      0, 0, 1, 0, 0.5, 1,
      0, 0, 1, 0, 0.5, 1,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (parentMatrix) m.premultiply(parentMatrix);
    this.add(matKey, g, m);
    g.dispose();
  }

  buildGroup(materials, name = 'batched_group', castShadow = true, receiveShadow = true) {
    const group = new THREE.Group();
    group.name = name;
    for (const [key, list] of this.buckets.entries()) {
      if (!list.length) continue;
      const mat = materials[key];
      if (!mat) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow && key !== 'ember' && key !== 'lantern';
      mesh.receiveShadow = receiveShadow;
      mesh.name = `${name}_${key}`;
      group.add(mesh);
    }
    this.buckets.clear();
    return group;
  }
}
