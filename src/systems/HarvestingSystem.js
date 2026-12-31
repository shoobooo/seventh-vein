import * as THREE from 'three';

// Tactile, no-QTE harvesting and structural impact resolution.
// Handles 4-tier ore vein mining, height-pivot tree felling, and village/royal StructuralImpact hooks.

export class HarvestingSystem {
  constructor({ zone, debris, audio, inventory, structuralImpact, onNotice, onHitstop }) {
    this.zone = zone;
    this.debris = debris;
    this.audio = audio;
    this.inventory = inventory;
    this.impact = structuralImpact;
    this.onNotice = onNotice;
    this.onHitstop = onHitstop;
    this._tmpPt = new THREE.Vector3();
  }

  // Returns a short hover inspection descriptor for the minimal reticle tooltip
  inspectTarget(origin, dir, range = 4.4) {
    const oreHit = this._findOreHit(origin, dir, range);
    if (oreHit) {
      const n = oreHit.node;
      return {
        kind: 'ore',
        label: n.depleted ? 'Depleted Outcrop' : `${n.tier.label}`,
        sub: n.depleted ? 'Vein regenerating' : `${n.tier.valueHint} · ${n.hp}/${n.maxHp}`,
        tierId: n.tier.id,
        dist: oreHit.dist,
      };
    }

    const treeHit = this._findTreeHit(origin, dir, range);
    if (treeHit) {
      const t = treeHit.tree;
      return {
        kind: 'tree',
        label: 'Valley Pine',
        sub: `Timber · ${t.hp}/${t.maxHp} chops`,
        dist: treeHit.dist,
      };
    }

    const structHit = this.impact.hitTest(origin, dir, range);
    if (structHit) {
      const s = structHit.structure;
      const pct = Math.round((s.durability / s.maxDurability) * 100);
      return {
        kind: 'structure',
        label: s.name,
        sub: `${s.zone === 'royal' ? 'Royal' : 'Village'} · ${s.mat} · ${pct}%`,
        dist: structHit.dist,
      };
    }

    return null;
  }

  // Resolve active tool swing hit (called mid-swing at contact frame)
  resolveSwing(origin, dir, playerPos, toolDef, swingDir) {
    const range = toolDef.range;
    const oreHit = this._findOreHit(origin, dir, range);
    const treeHit = this._findTreeHit(origin, dir, range);
    const structHit = this.impact.hitTest(origin, dir, range);

    // Choose nearest valid target along view ray
    const candidates = [];
    if (oreHit) candidates.push({ type: 'ore', dist: oreHit.dist, data: oreHit });
    if (treeHit) candidates.push({ type: 'tree', dist: treeHit.dist, data: treeHit });
    if (structHit) candidates.push({ type: 'struct', dist: structHit.dist, data: structHit });
    candidates.sort((a, b) => a.dist - b.dist);

    if (!candidates.length) return false;
    const best = candidates[0];

    if (best.type === 'ore') {
      this._handleOreHit(best.data.node, best.data.point, toolDef);
      return true;
    }
    if (best.type === 'tree') {
      this._handleTreeHit(best.data.tree, best.data.point, playerPos, toolDef);
      return true;
    }
    if (best.type === 'struct') {
      this._handleStructureHit(best.data.structure, best.data.point, toolDef, swingDir);
      return true;
    }
    return false;
  }

  _handleOreHit(node, point, toolDef) {
    const isPick = toolDef.id === 'pickaxe';
    const power = isPick ? 1 : 0;

    if (node.depleted) {
      this.debris.burstStone(point, null, 4);
      this.audio.playStoneThud(0.7);
      this.onNotice?.('Outcrop exhausted. Move to another seam.');
      return;
    }

    if (!isPick) {
      this.debris.burstStone(point, node.tier.color, 4);
      this.audio.playStoneThud(0.9);
      this.onNotice?.('Equip Pickaxe [1] to work ore seams.');
      return;
    }

    node.hp -= power;
    this.debris.burstStone(point, node.tier.color, node.hp <= 0 ? 14 : 9);
    this.audio.playPickaxeOre(node.tier.pitch, node.hp <= 0);
    this.onHitstop?.(0.036, 0.018);

    if (node.hp <= 0) {
      this.zone.resources.setOreDepleted(node, true);
      node.respawnTimer = 45;
      this.inventory.addOre(node.tier.id, node.tier.yield);
      this.audio.playPickupChime(node.tierIndex);
      this.onNotice?.(`+${node.tier.yield} ${node.tier.label}`);
    } else {
      this.onNotice?.(`${node.tier.label} cracked (${node.hp}/${node.maxHp})`);
    }
  }

  _handleTreeHit(tree, point, playerPos, toolDef) {
    const isAxe = toolDef.id === 'axe';
    if (!isAxe) {
      this.debris.burstWood(point, 3);
      this.audio.playWoodChop(0.65);
      this.onNotice?.('Equip Felling Axe [2] to fell timber.');
      return;
    }

    tree.hp -= 1;
    this.debris.burstWood(point, tree.hp <= 0 ? 14 : 8);
    this.audio.playWoodChop(tree.hp <= 0 ? 1.1 : 0.92);
    this.onHitstop?.(0.04, 0.02);

    if (tree.hp <= 0) {
      this.audio.playTreeCrack();
      this.zone.resources.fellTree(tree, point.y, playerPos, (impactPt) => {
        this.debris.burstDust(impactPt, 9, 1.45);
        this.debris.burstWood(impactPt, 12);
        this.audio.playTreeCrash();
        this.onHitstop?.(0.045, 0.032);
      });
      this.inventory.addTimber(3);
      this.audio.playPickupChime(0);
      this.onNotice?.('+3 Timber Logs (felled at cut height)');
    } else {
      this.onNotice?.(`Timber notched (${tree.hp}/${tree.maxHp})`);
    }
  }

  _handleStructureHit(structure, point, toolDef) {
    const dmg = toolDef.id === 'hands' ? 1 : (toolDef.id === 'pickaxe' ? 6 : 5);
    const ev = this.impact.applyImpact(structure, dmg, point, toolDef.id);
    if (structure.mat === 'stone') {
      this.debris.burstStone(point, null, 7);
      this.audio.playStoneThud(1.0);
    } else {
      this.debris.burstWood(point, 6);
      this.audio.playWoodChop(0.8);
    }
    this.onHitstop?.(0.025, 0.014);
    const tag = ev.zone === 'royal' ? 'Royal Penalty Logged' : 'Village Damage Logged';
    this.onNotice?.(`${ev.name} (${ev.mat}) — ${tag}`);
  }

  // Ray-sphere intersection against ore outcrops
  _findOreHit(origin, dir, maxRange) {
    const ores = this.zone.resources?.oreNodes || [];
    let best = null;
    for (const node of ores) {
      const ocx = origin.x - node.x;
      const ocy = origin.y - node.y;
      const ocz = origin.z - node.z;
      const b = ocx * dir.x + ocy * dir.y + ocz * dir.z;
      const c = ocx * ocx + ocy * ocy + ocz * ocz - node.radius * node.radius;
      const disc = b * b - c;
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t > 0.3 && t <= maxRange && (!best || t < best.dist)) {
        const pt = this._tmpPt.copy(origin).addScaledVector(dir, t).clone();
        best = { node, dist: t, point: pt };
      }
    }
    return best;
  }

  // Ray-cylinder intersection against standing harvestable trees (records exact cutY!)
  _findTreeHit(origin, dir, maxRange) {
    const trees = this.zone.resources?.trees || [];
    let best = null;
    for (const tree of trees) {
      if (tree.state !== 'standing') continue;
      const ox = origin.x - tree.x;
      const oz = origin.z - tree.z;
      const a = dir.x * dir.x + dir.z * dir.z;
      if (a < 0.0001) continue;
      const r = tree.radius + 0.24;
      const b = 2 * (ox * dir.x + oz * dir.z);
      const c = ox * ox + oz * oz - r * r;
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t > 0.3 && t <= maxRange && (!best || t < best.dist)) {
        const hitY = origin.y + dir.y * t;
        if (hitY >= tree.baseY + 0.2 && hitY <= tree.baseY + tree.trunkHeight) {
          best = {
            tree,
            dist: t,
            point: new THREE.Vector3(
              origin.x + dir.x * t,
              hitY,
              origin.z + dir.z * t
            ),
          };
        }
      }
    }
    return best;
  }
}
