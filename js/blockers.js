import { COLORS, clamp, createId, entitiesCollide } from './utils.js';
import { drawGlowEffect, drawPolygonPath } from './renderer.js';

/**
 * Safe playfield bounds within the 1280x720 Canvas that keep moving blockers
 * clear of the top status banner, bottom feedback toast, and border framing.
 */
export const BLOCKER_SAFE_BOUNDS = Object.freeze({
  minX: 76,
  maxX: 1204,
  minY: 82,
  maxY: 632,
});

export const BLOCKER_DEFAULTS = Object.freeze({
  speed: 100,
  radius: 20,
  mode: 'pingpong',
  obstructDuration: 0.24,
  slowFactor: 0.25,
  redirectSpeed: 125,
  redirectDuration: 0.72,
  interactionCooldown: 1.25,
  minNodeClearance: 68,
});

/**
 * Normalize and clamp a waypoint coordinate inside configured UI-safe Canvas bounds.
 * @param {{ x: number, y: number } | [number, number]} point
 * @param {{ minX: number, maxX: number, minY: number, maxY: number }} [bounds=BLOCKER_SAFE_BOUNDS]
 * @returns {{ x: number, y: number }}
 */
export function clampPointToSafeBounds(point, bounds = BLOCKER_SAFE_BOUNDS) {
  const rawX = Array.isArray(point) ? point[0] : point?.x;
  const rawY = Array.isArray(point) ? point[1] : point?.y;
  const x = Number.isFinite(rawX) ? rawX : (bounds.minX + bounds.maxX) * 0.5;
  const y = Number.isFinite(rawY) ? rawY : (bounds.minY + bounds.maxY) * 0.5;

  return {
    x: clamp(x, bounds.minX, bounds.maxX),
    y: clamp(y, bounds.minY, bounds.maxY),
  };
}

/**
 * Reusable moving kinetic obstacle patrolling configured network corridors.
 * Temporarily obstructs and laterally redirects cyber threats on contact.
 */
export class MovingBlocker {
  /**
   * @param {object} [config]
   * @param {string} [config.id]
   * @param {string} [config.label]
   * @param {Array<{ x: number, y: number } | [number, number]>} [config.waypoints]
   * @param {number} [config.speed]
   * @param {number} [config.radius]
   * @param {'pingpong' | 'loop'} [config.mode='pingpong']
   * @param {number} [config.initialProgress=0] - Normalized [0, 1] starting position along path.
   * @param {boolean} [config.enabled=true]
   * @param {number} [config.obstructDuration]
   * @param {number} [config.slowFactor]
   * @param {number} [config.redirectSpeed]
   * @param {number} [config.redirectDuration]
   * @param {number} [config.interactionCooldown]
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} [config.safeBounds]
   */
  constructor(config = {}) {
    this.id = config.id ? String(config.id) : createId('blocker');
    this.label = config.label || 'SENTINEL';
    this.safeBounds = config.safeBounds || BLOCKER_SAFE_BOUNDS;

    const rawWaypoints =
      Array.isArray(config.waypoints) && config.waypoints.length > 0
        ? config.waypoints
        : [
            { x: 420, y: 180 },
            { x: 420, y: 540 },
          ];

    this.waypoints = rawWaypoints.map((pt) => clampPointToSafeBounds(pt, this.safeBounds));
    this.mode = config.mode === 'loop' ? 'loop' : 'pingpong';
    this.speed = Math.max(10, Number.isFinite(config.speed) ? config.speed : BLOCKER_DEFAULTS.speed);
    this.radius = clamp(
      Number.isFinite(config.radius) ? config.radius : BLOCKER_DEFAULTS.radius,
      12,
      36
    );
    this.enabled = config.enabled !== false;

    this.obstructDuration = clamp(
      config.obstructDuration ?? BLOCKER_DEFAULTS.obstructDuration,
      0.08,
      0.6
    );
    this.slowFactor = clamp(config.slowFactor ?? BLOCKER_DEFAULTS.slowFactor, 0.1, 0.75);
    this.redirectSpeed = clamp(
      config.redirectSpeed ?? BLOCKER_DEFAULTS.redirectSpeed,
      40,
      260
    );
    this.redirectDuration = clamp(
      config.redirectDuration ?? BLOCKER_DEFAULTS.redirectDuration,
      0.25,
      1.4
    );
    this.interactionCooldown = clamp(
      config.interactionCooldown ?? BLOCKER_DEFAULTS.interactionCooldown,
      0.4,
      3.0
    );

    this.segmentIndex = 0;
    this.segmentDirection = 1;
    this.x = this.waypoints[0].x;
    this.y = this.waypoints[0].y;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;
    this.hitFlashTimer = 0;

    /** @type {Map<string, number>} */
    this.threatCooldowns = new Map();

    this.setInitialProgress(config.initialProgress ?? 0);
  }

  /**
   * Position the blocker at a normalized fraction along its waypoint path.
   * @param {number} progress
   */
  setInitialProgress(progress = 0) {
    if (this.waypoints.length < 2) {
      this.x = this.waypoints[0].x;
      this.y = this.waypoints[0].y;
      return;
    }

    const segmentLengths = [];
    let totalLength = 0;
    const segmentCount =
      this.mode === 'loop' ? this.waypoints.length : this.waypoints.length - 1;

    for (let i = 0; i < segmentCount; i += 1) {
      const a = this.waypoints[i];
      const b = this.waypoints[(i + 1) % this.waypoints.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      segmentLengths.push(len);
      totalLength += len;
    }

    if (totalLength <= 0.001) {
      this.x = this.waypoints[0].x;
      this.y = this.waypoints[0].y;
      return;
    }

    const clamped = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    let targetDist = clamped * totalLength;

    for (let i = 0; i < segmentLengths.length; i += 1) {
      const segLen = segmentLengths[i];
      if (targetDist <= segLen || i === segmentLengths.length - 1) {
        const a = this.waypoints[i];
        const b = this.waypoints[(i + 1) % this.waypoints.length];
        const t = segLen > 0.001 ? clamp(targetDist / segLen, 0, 1) : 0;
        this.x = clamp(a.x + (b.x - a.x) * t, this.safeBounds.minX, this.safeBounds.maxX);
        this.y = clamp(a.y + (b.y - a.y) * t, this.safeBounds.minY, this.safeBounds.maxY);
        this.segmentIndex = this.mode === 'loop' ? (i + 1) % this.waypoints.length : i + 1;
        this.segmentDirection = 1;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.hypot(dx, dy) > 0.001) {
          this.angle = Math.atan2(dy, dx);
          this.vx = dx / Math.hypot(dx, dy);
          this.vy = dy / Math.hypot(dx, dy);
        }
        return;
      }
      targetDist -= segLen;
    }
  }

  /**
   * Advance blocker position smoothly along configured waypoints using delta time.
   * @param {number} dt
   */
  update(dt) {
    if (!this.enabled || dt <= 0) return;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    if (this.threatCooldowns.size > 0) {
      for (const [threatId, remaining] of this.threatCooldowns.entries()) {
        const nextRemaining = Math.max(0, remaining - dt);
        if (nextRemaining === 0) {
          this.threatCooldowns.delete(threatId);
        } else {
          this.threatCooldowns.set(threatId, nextRemaining);
        }
      }
    }

    if (this.waypoints.length < 2 || this.speed <= 0) {
      return;
    }

    let remainingDistance = this.speed * dt;
    let safetyIterations = 0;

    while (remainingDistance > 0.0001 && safetyIterations < this.waypoints.length * 2 + 2) {
      safetyIterations += 1;
      const target = this.waypoints[this.segmentIndex];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.001) {
        this.vx = dx / dist;
        this.vy = dy / dist;
        this.angle = Math.atan2(dy, dx);
      }

      if (dist <= remainingDistance) {
        this.x = target.x;
        this.y = target.y;
        remainingDistance -= dist;
        this.advanceWaypointTarget();
      } else {
        this.x += (dx / dist) * remainingDistance;
        this.y += (dy / dist) * remainingDistance;
        remainingDistance = 0;
      }
    }

    this.x = clamp(this.x, this.safeBounds.minX, this.safeBounds.maxX);
    this.y = clamp(this.y, this.safeBounds.minY, this.safeBounds.maxY);
  }

  /**
   * Select the next waypoint index according to ping-pong or closed-loop patrol mode.
   */
  advanceWaypointTarget() {
    if (this.waypoints.length < 2) return;

    if (this.mode === 'loop') {
      this.segmentIndex = (this.segmentIndex + 1) % this.waypoints.length;
      return;
    }

    const nextIndex = this.segmentIndex + this.segmentDirection;
    if (nextIndex >= this.waypoints.length) {
      this.segmentDirection = -1;
      this.segmentIndex = this.waypoints.length - 2;
    } else if (nextIndex < 0) {
      this.segmentDirection = 1;
      this.segmentIndex = 1;
    } else {
      this.segmentIndex = nextIndex;
    }
  }

  /**
   * Verify whether this blocker may obstruct/redirect the specified threat right now.
   * Prevents infinite bounce loops against the same threat.
   * @param {string} threatId
   * @returns {boolean}
   */
  canInteractWithThreat(threatId) {
    if (!this.enabled || !threatId) return false;
    return (this.threatCooldowns.get(threatId) ?? 0) <= 0;
  }

  /**
   * Record interaction cooldown and trigger visual deflection pulse.
   * @param {string} threatId
   */
  markThreatInteraction(threatId) {
    if (!threatId) return;
    this.threatCooldowns.set(threatId, this.interactionCooldown);
    this.hitFlashTimer = 0.38;
  }

  /**
   * Compute non-clipping separation coordinates and lateral deflection impulse
   * to temporarily obstruct and redirect a colliding threat around this blocker.
   * @param {{ x: number, y: number, radius: number, angle?: number }} threat
   * @returns {{
   *   pushX: number,
   *   pushY: number,
   *   redirectVx: number,
   *   redirectVy: number,
   *   obstructDuration: number,
   *   redirectDuration: number,
   *   slowFactor: number
   * }}
   */
  computeRedirection(threat) {
    let nx = threat.x - this.x;
    let ny = threat.y - this.y;
    let len = Math.hypot(nx, ny);

    if (len < 0.001) {
      const threatAngle = Number.isFinite(threat.angle) ? threat.angle : 0;
      nx = -Math.cos(threatAngle);
      ny = -Math.sin(threatAngle);
      len = 1;
    } else {
      nx /= len;
      ny /= len;
    }

    // Tangential deflection direction biases threats laterally around the moving patrol lane
    const tAx = -ny;
    const tAy = nx;
    const tBx = ny;
    const tBy = -nx;
    const useTangentA = tAx * this.vx + tAy * this.vy >= 0;
    const tangentX = useTangentA ? tAx : tBx;
    const tangentY = useTangentA ? tAy : tBy;

    const minSeparation = this.radius + (threat.radius ?? 8) + 3;
    const pushX = clamp(this.x + nx * minSeparation, this.safeBounds.minX, this.safeBounds.maxX);
    const pushY = clamp(this.y + ny * minSeparation, this.safeBounds.minY, this.safeBounds.maxY);

    // Blend outward repel with tangential steering so the threat weaves around without getting trapped
    const steerX = nx * 0.42 + tangentX * 0.88;
    const steerY = ny * 0.42 + tangentY * 0.88;
    const steerLen = Math.hypot(steerX, steerY) || 1;

    return {
      pushX,
      pushY,
      redirectVx: (steerX / steerLen) * this.redirectSpeed,
      redirectVy: (steerY / steerLen) * this.redirectSpeed,
      obstructDuration: this.obstructDuration,
      redirectDuration: this.redirectDuration,
      slowFactor: this.slowFactor,
    };
  }
}

/**
 * Coordinates level-configured moving blockers, threat obstruction/redirection,
 * interface-safe bounds, and visual rendering.
 */
export class BlockerManager {
  /**
   * @param {object} [options]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} [options.safeBounds=BLOCKER_SAFE_BOUNDS]
   */
  constructor({ eventBus = null, safeBounds = BLOCKER_SAFE_BOUNDS } = {}) {
    /** @type {MovingBlocker[]} */
    this.blockers = [];
    /** @type {Array<{ x: number, y: number, targetX: number, targetY: number, timer: number, duration: number }>} */
    this.deflectionEffects = [];
    /** @type {Array<{ x: number, y: number, targetX: number, targetY: number, timer: number, duration: number }>} */
    this._effectPool = [];
    this.enabled = false;
    this.eventBus = eventBus;
    this.safeBounds = safeBounds;
  }

  /**
   * Clear all active blockers and transient visual effects (recycling effect objects).
   */
  reset() {
    this.blockers.length = 0;
    for (let i = 0; i < this.deflectionEffects.length; i += 1) {
      if (this._effectPool.length < 20) {
        this._effectPool.push(this.deflectionEffects[i]);
      }
    }
    this.deflectionEffects.length = 0;
    this.enabled = false;
  }

  /**
   * Load blockers configured for the active level.
   * Disabled levels (such as Level 1) clear all blockers.
   * @param {object} [blockerConfig={}]
   * @param {import('./network.js').Network | null} [network=null]
   */
  loadForLevel(blockerConfig = {}, network = null) {
    this.reset();

    const enabled = Boolean(blockerConfig && blockerConfig.enabled);
    const entries = Array.isArray(blockerConfig?.blockers) ? blockerConfig.blockers : [];
    if (!enabled || entries.length === 0) {
      this.enabled = false;
      return;
    }

    this.enabled = true;
    const nodes = network && Array.isArray(network.nodes) ? network.nodes : [];

    for (const entry of entries) {
      if (entry?.enabled === false) continue;

      const blocker = new MovingBlocker({
        ...entry,
        safeBounds: this.safeBounds,
      });

      // Verify waypoints do not directly overlap clickable node centers
      if (nodes.length > 0) {
        blocker.waypoints = blocker.waypoints.map((wp) => {
          for (const node of nodes) {
            const dx = wp.x - node.x;
            const dy = wp.y - node.y;
            const dist = Math.hypot(dx, dy);
            const minClearance = node.radius + blocker.radius + 16;
            if (dist < minClearance) {
              const ux = dist > 0.001 ? dx / dist : 1;
              const uy = dist > 0.001 ? dy / dist : 0;
              return clampPointToSafeBounds(
                { x: node.x + ux * minClearance, y: node.y + uy * minClearance },
                this.safeBounds
              );
            }
          }
          return wp;
        });
        blocker.setInitialProgress(entry.initialProgress ?? 0);
      }

      this.blockers.push(blocker);
    }

    this.enabled = this.blockers.length > 0;
  }

  /**
   * Check whether blockers are currently active for the loaded level.
   * @returns {boolean}
   */
  areBlockersEnabled() {
    return this.enabled && this.blockers.length > 0;
  }

  /**
   * Return currently enabled moving blockers.
   * @returns {MovingBlocker[]}
   */
  getActiveBlockers() {
    if (!this.enabled) return [];
    return this.blockers.filter((blocker) => blocker.enabled);
  }

  /**
   * Update blocker patrol positions, visual effects, and threat obstruction interactions.
   * @param {number} dt
   * @param {import('./enemies.js').EnemyManager | null} [enemyManager=null]
   */
  update(dt, enemyManager = null) {
    if (dt <= 0) return;

    this.updateDeflectionEffects(dt);

    if (!this.areBlockersEnabled()) return;

    for (const blocker of this.blockers) {
      blocker.update(dt);
    }

    if (enemyManager) {
      this.detectThreatInteractions(enemyManager);
    }
  }

  /**
   * Tick active deflection arc visual effects and recycle expired items in-place.
   * @param {number} dt
   */
  updateDeflectionEffects(dt) {
    const effects = this.deflectionEffects;
    if (effects.length === 0) return;

    let write = 0;
    for (let i = 0; i < effects.length; i += 1) {
      const effect = effects[i];
      effect.timer = Math.max(0, effect.timer - dt);
      if (effect.timer > 0) {
        effects[write] = effect;
        write += 1;
      } else if (this._effectPool.length < 20) {
        this._effectPool.push(effect);
      }
    }
    effects.length = write;
  }

  /**
   * Detect collisions between active moving blockers and active cyber threats,
   * temporarily obstructing and redirecting threats without trapping them.
   * @param {import('./enemies.js').EnemyManager} enemyManager
   */
  detectThreatInteractions(enemyManager) {
    if (!enemyManager || !this.areBlockersEnabled()) return;

    const threats = enemyManager.enemies;
    if (!Array.isArray(threats) || threats.length === 0) return;

    for (let b = 0; b < this.blockers.length; b += 1) {
      const blocker = this.blockers[b];
      if (!blocker.enabled) continue;

      for (let t = 0; t < threats.length; t += 1) {
        const threat = threats[t];
        if (!threat || !threat.isAlive()) continue;
        if (!blocker.canInteractWithThreat(threat.id)) continue;

        if (entitiesCollide(threat, blocker)) {
          blocker.markThreatInteraction(threat.id);
          const redirection = blocker.computeRedirection(threat);

          if (typeof threat.applyObstruction === 'function') {
            threat.applyObstruction(redirection, this.safeBounds);
          }

          if (this.deflectionEffects.length >= 20) {
            const oldest = this.deflectionEffects.shift();
            if (oldest && this._effectPool.length < 20) {
              this._effectPool.push(oldest);
            }
          }
          const fx = this._effectPool.pop() || {
            x: 0,
            y: 0,
            targetX: 0,
            targetY: 0,
            timer: 0,
            duration: 0.35,
          };
          fx.x = blocker.x;
          fx.y = blocker.y;
          fx.targetX = redirection.pushX;
          fx.targetY = redirection.pushY;
          fx.timer = 0.35;
          fx.duration = 0.35;
          this.deflectionEffects.push(fx);

          if (this.eventBus) {
            this.eventBus.emit('blocker:threatInteraction', {
              blocker,
              threat,
              redirection,
            });
          }
        }
      }
    }
  }

  /**
   * Render patrol corridors, armored violet kinetic blockers, and deflection arcs.
   * Visually distinct from both red/orange threats and cyan/blue nodes.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [elapsedTime=0]
   */
  render(ctx, elapsedTime = 0) {
    if (!ctx || !this.areBlockersEnabled()) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.2);
    ctx.save();

    for (const blocker of this.blockers) {
      if (!blocker.enabled) continue;

      this.renderPatrolTrack(ctx, blocker);
      this.renderBlockerBody(ctx, blocker, elapsedTime, pulse);
    }

    this.renderDeflectionEffects(ctx);
    ctx.restore();
  }

  /**
   * Render faint dashed patrol rail and anchor pins so players can anticipate blocker paths.
   * @param {CanvasRenderingContext2D} ctx
   * @param {MovingBlocker} blocker
   */
  renderPatrolTrack(ctx, blocker) {
    if (blocker.waypoints.length < 2) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(blocker.waypoints[0].x, blocker.waypoints[0].y);
    for (let i = 1; i < blocker.waypoints.length; i += 1) {
      ctx.lineTo(blocker.waypoints[i].x, blocker.waypoints[i].y);
    }
    if (blocker.mode === 'loop') {
      ctx.closePath();
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Small diamond rail anchor nodes
    ctx.fillStyle = 'rgba(192, 132, 252, 0.45)';
    for (const wp of blocker.waypoints) {
      drawPolygonPath(ctx, wp.x, wp.y, 4, 4, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Render an armored gunmetal-and-violet kinetic obstacle clearly distinct from threats and nodes.
   * @param {CanvasRenderingContext2D} ctx
   * @param {MovingBlocker} blocker
   * @param {number} elapsedTime
   * @param {number} pulse
   */
  renderBlockerBody(ctx, blocker, elapsedTime, pulse) {
    const { x, y, radius } = blocker;
    const flash = blocker.hitFlashTimer > 0 ? Math.min(1, blocker.hitFlashTimer / 0.38) : 0;

    drawGlowEffect(
      ctx,
      x,
      y,
      radius * 0.35,
      radius * 1.9,
      `rgba(168, 85, 247, ${(0.24 + pulse * 0.1 + flash * 0.26).toFixed(2)})`,
      'rgba(168, 85, 247, 0)'
    );

    ctx.save();
    ctx.translate(x, y);

    // Outer rotating kinetic barrier ring
    ctx.save();
    ctx.rotate(-elapsedTime * 0.9);
    ctx.strokeStyle =
      flash > 0
        ? `rgba(250, 204, 21, ${(0.65 + flash * 0.35).toFixed(2)})`
        : `rgba(192, 132, 252, ${(0.45 + pulse * 0.25).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, radius + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Main armored chamfered-hexagon metallic hull
    drawPolygonPath(ctx, 0, 0, radius, 6, Math.PI / 6);
    ctx.fillStyle = '#1e1b3a';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = flash > 0 ? '#fde047' : '#a855f7';
    ctx.stroke();

    // Inner armored deflector bar oriented across patrol direction
    ctx.save();
    ctx.rotate(blocker.angle);
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.4;
    const barW = radius * 0.62;
    const barH = radius * 1.2;
    ctx.fillRect(-barW / 2, -barH / 2, barW, barH);
    ctx.strokeRect(-barW / 2, -barH / 2, barW, barH);

    // Dual violet core emitters
    ctx.fillStyle = flash > 0 ? '#fef08a' : '#d8b4fe';
    ctx.fillRect(-2.5, -barH * 0.28, 5, 4);
    ctx.fillRect(-2.5, barH * 0.28 - 4, 5, 4);

    // Subtle kinetic wake chevrons trailing patrol velocity
    ctx.strokeStyle = `rgba(192, 132, 252, ${(0.22 + pulse * 0.2).toFixed(2)})`;
    ctx.lineWidth = 1.4;
    for (let k = 1; k <= 2; k += 1) {
      const offset = -radius - k * 7;
      ctx.beginPath();
      ctx.moveTo(offset + 4, -5);
      ctx.lineTo(offset, 0);
      ctx.lineTo(offset + 4, 5);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();

    // Compact blocker identifier badge directly below hull
    ctx.save();
    ctx.font = '600 10px ui-monospace, "Cascadia Code", Consolas, monospace';
    ctx.textAlign = 'center';
    const badgeY = y + radius + 15;
    const textWidth = ctx.measureText(blocker.label).width;
    ctx.fillStyle = 'rgba(15, 12, 34, 0.84)';
    ctx.fillRect(x - textWidth / 2 - 5, badgeY - 9, textWidth + 10, 12);
    ctx.fillStyle = '#d8b4fe';
    ctx.fillText(blocker.label, x, badgeY);
    ctx.restore();
  }

  /**
   * Render short-lived kinetic deflection arcs when blockers redirect threats.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderDeflectionEffects(ctx) {
    if (this.deflectionEffects.length === 0) return;

    for (const effect of this.deflectionEffects) {
      const progress = 1 - Math.min(1, effect.timer / effect.duration);
      const alpha = Math.max(0, 1 - progress);

      ctx.save();
      ctx.strokeStyle = `rgba(216, 180, 254, ${(0.85 * alpha).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(effect.x, effect.y);
      ctx.lineTo(effect.targetX, effect.targetY);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(effect.targetX, effect.targetY, 6 + progress * 14, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.75 * alpha).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }
}
