// StructuralImpact hook registry.
// Tags Millbrook village and Aurelia royal structures with zone, material, and durability
// so Phase 3 crime, repair fines, and royal penalties plug straight into onImpact().

export class StructuralImpact {
  constructor() {
    this.structures = [];
    this.listeners = new Set();
    this.incidentLog = [];
  }

  register({ id, name, zone = 'village', mat = 'stone', maxDurability = 120, bounds }) {
    this.structures.push({
      id,
      name,
      zone, // 'village' | 'royal'
      mat,  // 'stone' | 'timber' | 'plaster' | 'thatch' | 'iron'
      maxDurability,
      durability: maxDurability,
      bounds, // { min: Vector3, max: Vector3 }
    });
  }

  onImpact(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // Test a point along the player's swing ray against registered structures
  hitTest(origin, direction, maxRange) {
    let best = null;
    let bestDist = maxRange + 1;
    const step = 0.25;
    for (let d = 0.6; d <= maxRange; d += step) {
      const px = origin.x + direction.x * d;
      const py = origin.y + direction.y * d;
      const pz = origin.z + direction.z * d;
      for (const s of this.structures) {
        const b = s.bounds;
        if (
          px >= b.min.x && px <= b.max.x &&
          py >= b.min.y && py <= b.max.y &&
          pz >= b.min.z && pz <= b.max.z
        ) {
          if (d < bestDist) {
            bestDist = d;
            best = { structure: s, point: { x: px, y: py, z: pz }, dist: d };
          }
          break;
        }
      }
      if (best) return best;
    }
    return null;
  }

  applyImpact(structure, damage = 4, point = null, toolId = 'hands') {
    if (!structure) return null;
    const actual = structure.mat === 'stone' ? Math.max(1, damage * 0.6) : damage;
    structure.durability = Math.max(0, structure.durability - actual);
    const event = {
      id: structure.id,
      name: structure.name,
      zone: structure.zone,
      mat: structure.mat,
      damage: actual,
      durability: structure.durability,
      maxDurability: structure.maxDurability,
      toolId,
      point,
      timestamp: Date.now(),
    };
    this.incidentLog.push(event);
    if (this.incidentLog.length > 64) this.incidentLog.shift();
    for (const fn of this.listeners) fn(event);
    return event;
  }

  clear() {
    this.structures.length = 0;
  }
}
