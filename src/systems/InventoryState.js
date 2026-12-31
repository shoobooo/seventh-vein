import { ORE_TIERS } from '../config/GameConstants.js';

export class InventoryState {
  constructor() {
    this.activeTool = 'pickaxe';
    this.ores = {
      impure: 0,
      standard: 0,
      fine: 0,
      pure: 0,
    };
    this.timber = 0;
    this.listeners = new Set();
  }

  setTool(toolId) {
    if (this.activeTool === toolId) return;
    this.activeTool = toolId;
    this._emit();
  }

  addOre(tierId, amount = 1) {
    if (tierId in this.ores) {
      this.ores[tierId] += amount;
      this._emit();
    }
  }

  addTimber(amount = 1) {
    this.timber += amount;
    this._emit();
  }

  getTotalOre() {
    return ORE_TIERS.reduce((sum, t) => sum + (this.ores[t.id] || 0), 0);
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this);
  }
}
