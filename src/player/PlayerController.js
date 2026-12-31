import * as THREE from 'three';
import { WORLD, TOOLS, SWING_DIRS } from '../config/GameConstants.js';
import { PlayerModel } from './PlayerModel.js';
import { FirstPersonViewmodel } from './FirstPersonViewmodel.js';

// First-person default movement & camera with V toggle to Third-Person,
// Pointer Lock + drag-look fallback, collision handling, and 4-way swing direction tracking.

export class PlayerController {
  constructor(camera, canvas, zone, inventory, audio, harvesting, onHudEvent) {
    this.camera = camera;
    this.canvas = canvas;
    this.zone = zone;
    this.inventory = inventory;
    this.audio = audio;
    this.harvesting = harvesting;
    this.onHudEvent = onHudEvent;

    this.position = new THREE.Vector3(WORLD.spawn.x, 0, WORLD.spawn.z);
    this.position.y = this.zone.terrain.getWalkHeight(this.position.x, this.position.z);
    this.velocity = new THREE.Vector3();
    this.yaw = WORLD.spawn.yaw;
    this.pitch = 0.03; // Gentle level gaze toward forge, bridge, and castle
    this.eyeHeight = 1.66;
    this.radius = 0.42;

    this.thirdPerson = false;
    this.grounded = true;
    this.isLocked = false;
    this.enabled = false;
    this.uiOpen = false;
    this.keys = new Set();

    // Drag fallback when pointer lock is unavailable/declined
    this._dragging = false;
    this._lastDragX = 0;
    this._lastDragY = 0;

    // 4-way swing state
    this.swing = {
      active: false,
      dir: 'overhead',
      elapsed: 0,
      duration: 0.36,
      progress: 0,
      hitFired: false,
      cooldown: 0,
    };
    this._recentDX = 0;
    this._recentDY = 0;
    this._swingCycle = 0;

    // Subtle kick/hitstop feedback
    this._kickPitch = 0;
    this._hitstopTimer = 0;
    this._stepTimer = 0;
    this._speed = 0;

    // Camera rigs
    this.playerModel = new PlayerModel();
    this.playerModel.root.visible = false;
    this.zone.scene.add(this.playerModel.root);

    this.viewmodel = new FirstPersonViewmodel(this.camera);

    this._rayOrigin = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();
    this._bindEvents();
    this.syncCamera(0);
  }

  _bindEvents() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    window.addEventListener('mousemove', this._onMouseMove);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    window.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    this.zone.scene.remove(this.playerModel.root);
    this.camera.remove(this.viewmodel.root);
  }

  _onKeyDown = (e) => {
    const code = e.code;
    this.keys.add(code);
    if (!this.enabled) return;

    if (code === 'Tab') {
      e.preventDefault();
      this.onHudEvent?.('toggleSettings');
      return;
    }
    if (code === 'KeyG') {
      this.onHudEvent?.('togglePerf');
      return;
    }
    if (this.uiOpen) return;

    if (code === 'KeyV') {
      this.toggleCameraMode();
    } else if (code === 'Digit1') {
      this.selectTool('pickaxe');
    } else if (code === 'Digit2') {
      this.selectTool('axe');
    } else if (code === 'Digit3') {
      this.selectTool('hands');
    } else if (code === 'KeyF') {
      this.triggerSwing();
    }
  };

  _onKeyUp = (e) => {
    this.keys.delete(e.code);
  };

  _onPointerLockChange = () => {
    this.isLocked = document.pointerLockElement === this.canvas;
    this.onHudEvent?.('lockChange', this.isLocked);
  };

  _onMouseMove = (e) => {
    if (!this.enabled || this.uiOpen) return;
    let dx = 0;
    let dy = 0;
    if (this.isLocked) {
      dx = e.movementX || 0;
      dy = e.movementY || 0;
    } else if (this._dragging) {
      dx = e.clientX - this._lastDragX;
      dy = e.clientY - this._lastDragY;
      this._lastDragX = e.clientX;
      this._lastDragY = e.clientY;
    } else {
      return;
    }
    const sens = 0.0023;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.25, 1.25);
    this._recentDX = this._recentDX * 0.5 + dx * 0.5;
    this._recentDY = this._recentDY * 0.5 + dy * 0.5;
  };

  _onMouseDown = (e) => {
    if (!this.enabled || this.uiOpen || e.button !== 0) return;
    this.audio.unlock();
    if (!this.isLocked) {
      this._dragging = true;
      this._lastDragX = e.clientX;
      this._lastDragY = e.clientY;
      this.triggerSwing();
      try {
        this.canvas.requestPointerLock?.();
      } catch {
        // Fallback drag look remains active
      }
      return;
    }
    this.triggerSwing();
  };

  _onMouseUp = () => {
    this._dragging = false;
  };

  selectTool(toolId) {
    this.inventory.setTool(toolId);
    this.viewmodel.setTool(toolId);
    this.playerModel.setTool(toolId);
  }

  toggleCameraMode() {
    this.thirdPerson = !this.thirdPerson;
    this.playerModel.root.visible = this.thirdPerson;
    this.viewmodel.setVisible(!this.thirdPerson);
    this.onHudEvent?.('cameraMode', this.thirdPerson ? 'third' : 'first');
  }

  _pickSwingDirection() {
    const ax = Math.abs(this._recentDX);
    const ay = Math.abs(this._recentDY);
    if (ax > 6 && ax > ay * 1.15) {
      return this._recentDX < 0 ? 'left' : 'right';
    }
    if (ay > 6 && ay >= ax) {
      return this._recentDY > 0 ? 'overhead' : 'thrust';
    }
    const dir = SWING_DIRS[this._swingCycle % SWING_DIRS.length];
    this._swingCycle++;
    return dir;
  }

  triggerSwing() {
    if (this.swing.active || this.swing.cooldown > 0) return;
    const tool = TOOLS[this.inventory.activeTool] || TOOLS.pickaxe;
    this.swing.active = true;
    this.swing.dir = this._pickSwingDirection();
    this.swing.elapsed = 0;
    this.swing.duration = tool.swingDuration;
    this.swing.progress = 0;
    this.swing.hitFired = false;
    this.swing.cooldown = tool.cooldown;
    this.audio.playSwingWhoosh(tool.id === 'axe' ? 0.88 : (tool.id === 'hands' ? 1.25 : 1.0));
    this.onHudEvent?.('swingDir', this.swing.dir);
  }

  applyHitstop(duration, kick = 0.018) {
    this._hitstopTimer = Math.max(this._hitstopTimer, duration);
    this._kickPitch = Math.min(0.06, this._kickPitch + kick);
  }

  getAimRay() {
    this._rayOrigin.set(this.position.x, this.position.y + this.eyeHeight, this.position.z);
    const cp = Math.cos(this.pitch);
    this._rayDir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp).normalize();
    return { origin: this._rayOrigin, dir: this._rayDir };
  }

  update(dt, time) {
    if (this._hitstopTimer > 0) {
      this._hitstopTimer -= dt;
      dt *= 0.25;
    }

    // Decay recent mouse delta
    this._recentDX *= Math.pow(0.05, dt);
    this._recentDY *= Math.pow(0.05, dt);
    this._kickPitch = THREE.MathUtils.lerp(this._kickPitch, 0, Math.min(1, dt * 14));

    if (this.enabled) {
      this._updateMovement(dt);
      this._updateSwing(dt);
    }

    // Keep audio river proximity updated
    const distRiver = Math.abs(this.position.x - this.zone.terrain.riverCenterX(this.position.z));
    this.audio.updateAmbience(distRiver);

    // Sync viewmodel & 3rd-person model
    this.viewmodel.update(time, this._speed, this.swing);
    this.playerModel.root.position.copy(this.position);
    this.playerModel.root.rotation.y = this.yaw + Math.PI;
    this.playerModel.update(dt, time, this._speed, this.swing);

    this.syncCamera(dt);
  }

  _updateMovement(dt) {
    let f = 0;
    let r = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) f += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) f -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) r += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) r -= 1;

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const maxSpeed = sprinting ? 9.2 : 5.6;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let mx = fwdX * f + rightX * r;
    let mz = fwdZ * f + rightZ * r;
    const len = Math.hypot(mx, mz);
    if (len > 0) {
      mx = (mx / len) * maxSpeed;
      mz = (mz / len) * maxSpeed;
    }

    const accel = this.grounded ? 14 : 5;
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, mx, Math.min(1, dt * accel));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, mz, Math.min(1, dt * accel));

    // Jump & gravity
    if (this.keys.has('Space') && this.grounded) {
      this.velocity.y = 6.2;
      this.grounded = false;
    }
    this.velocity.y -= 16.5 * dt;

    let nx = this.position.x + this.velocity.x * dt;
    let nz = this.position.z + this.velocity.z * dt;

    // World boundary clamp (keep inside valley rim)
    const bound = WORLD.halfSize - 18;
    nx = THREE.MathUtils.clamp(nx, -bound, bound);
    nz = THREE.MathUtils.clamp(nz, -bound, bound);

    // Resolve horizontal collisions against buildings & trees/outcrops
    for (const b of this.zone.boxColliders) {
      if (this.position.y > b.maxY) continue;
      if (nx + this.radius > b.minX && nx - this.radius < b.maxX &&
          nz + this.radius > b.minZ && nz - this.radius < b.maxZ) {
        const dLeft = Math.abs(nx + this.radius - b.minX);
        const dRight = Math.abs(b.maxX - (nx - this.radius));
        const dBack = Math.abs(nz + this.radius - b.minZ);
        const dFront = Math.abs(b.maxZ - (nz - this.radius));
        const minPen = Math.min(dLeft, dRight, dBack, dFront);
        if (minPen === dLeft) nx = b.minX - this.radius;
        else if (minPen === dRight) nx = b.maxX + this.radius;
        else if (minPen === dBack) nz = b.minZ - this.radius;
        else nz = b.maxZ + this.radius;
      }
    }

    for (const c of this.zone.circleColliders) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const minD = c.r + this.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }

    this.position.x = nx;
    this.position.z = nz;

    const groundY = Math.max(WORLD.waterLevel - 0.85, this.zone.terrain.getWalkHeight(nx, nz));
    this.position.y += this.velocity.y * dt;
    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    this._speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && this._speed > 0.8) {
      this._stepTimer -= dt * (sprinting ? 1.45 : 1.0);
      if (this._stepTimer <= 0) {
        this._stepTimer = 0.44;
        const surf = this.zone.terrain.getSurfaceType(this.position.x, this.position.z);
        this.audio.playFootstep(surf);
      }
    } else {
      this._stepTimer = 0.1;
    }
  }

  _updateSwing(dt) {
    if (this.swing.cooldown > 0) this.swing.cooldown -= dt;
    if (!this.swing.active) return;

    this.swing.elapsed += dt;
    this.swing.progress = Math.min(1, this.swing.elapsed / this.swing.duration);

    if (!this.swing.hitFired && this.swing.progress >= 0.44) {
      this.swing.hitFired = true;
      const { origin, dir } = this.getAimRay();
      const tool = TOOLS[this.inventory.activeTool] || TOOLS.pickaxe;
      this.harvesting.resolveSwing(origin, dir, this.position, tool, this.swing.dir);
    }

    if (this.swing.progress >= 1) {
      this.swing.active = false;
      this.swing.progress = 0;
    }
  }

  syncCamera() {
    const eyeY = this.position.y + this.eyeHeight;
    const pitchOut = this.pitch - this._kickPitch;
    if (!this.thirdPerson) {
      this.camera.position.set(this.position.x, eyeY, this.position.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = pitchOut;
      this.camera.rotation.z = 0;
    } else {
      const dist = 4.25;
      const rightX = Math.cos(this.yaw) * 0.96;
      const rightZ = -Math.sin(this.yaw) * 0.96;
      const camX = this.position.x + Math.sin(this.yaw) * dist * Math.cos(this.pitch * 0.5) + rightX;
      const camZ = this.position.z + Math.cos(this.yaw) * dist * Math.cos(this.pitch * 0.5) + rightZ;
      const idealY = eyeY + 0.88 - Math.sin(this.pitch) * dist * 0.45;
      const groundAtCam = this.zone.terrain.getWalkHeight(camX, camZ) + 0.5;
      this.camera.position.set(camX, Math.max(groundAtCam, idealY), camZ);
      const lookX = this.position.x - Math.sin(this.yaw) * 4.5 + rightX * 0.82;
      const lookZ = this.position.z - Math.cos(this.yaw) * 4.5 + rightZ * 0.82;
      const lookY = eyeY + 0.25 + Math.sin(this.pitch) * 2.5;
      this.camera.lookAt(lookX, lookY, lookZ);
    }
  }
}
