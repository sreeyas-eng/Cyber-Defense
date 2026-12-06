import { COLORS, clamp, createId, distance } from './utils.js';
import { drawGlowEffect, drawPolygonPath } from './renderer.js';

export const FIREWALL_CONFIG = Object.freeze({
  deployCost: 25,
  upgradeCost: 30,
  refundRate: 1.0,
  maxLevel: 3,
  maxInvestedUnits: 85,
  baseRange: 64,
  rangePerLevel: 14,
  baseDps: 20,
  dpsPerLevel: 12,
  maxDefense: 90,
  // Attack threshold factor: attacks above (defense * 0.35) partially pierce weak shields
  shieldThresholdFactor: 0.35,
  pierceFactor: 0.5,
  // Defense bonus per firewall level (50, 65, 80)
  reductionByLevel: Object.freeze({
    1: 0.5,
    2: 0.65,
    3: 0.8,
  }),
});

/**
 * Reusable, balanced defense-based damage calculation.
 * Higher node defense mitigates a greater fraction of incoming damage, while
 * heavy attacks exceeding the shield's threshold deal partial breakthrough damage—
 * requiring upgraded firewalls against stronger threats.
 *
 * @param {number} rawAttackStrength
 * @param {number} [nodeDefense=0] - Effective defense value in [0, 90].
 * @returns {{ finalDamage: number, blockedDamage: number, breakthrough: number }}
 */
export function calculateNodeDamage(rawAttackStrength, nodeDefense = 0) {
  const safeAttack = Math.max(0, Number.isFinite(rawAttackStrength) ? rawAttackStrength : 0);
  if (safeAttack === 0) {
    return { finalDamage: 0, blockedDamage: 0, breakthrough: 0 };
  }

  const effectiveDefense = clamp(Number.isFinite(nodeDefense) ? nodeDefense : 0, 0, FIREWALL_CONFIG.maxDefense);
  const mitigation = effectiveDefense / 100;
  const mitigatedBase = safeAttack * (1 - mitigation);

  // Heavy attacks that exceed the shield's containment threshold partially pierce
  const shieldThreshold = effectiveDefense * FIREWALL_CONFIG.shieldThresholdFactor;
  const excessAttack = Math.max(0, safeAttack - shieldThreshold);
  const breakthrough = effectiveDefense > 0 ? excessAttack * FIREWALL_CONFIG.pierceFactor : 0;

  const finalDamage = Math.max(1, Math.min(safeAttack, Math.round(mitigatedBase + breakthrough)));
  const blockedDamage = Math.max(0, safeAttack - finalDamage);

  return { finalDamage, blockedDamage, breakthrough: Math.round(breakthrough) };
}

/**
 * Represents a firewall unit allocated to defend a network node.
 */
export class Firewall {
  /**
   * @param {object} config
   * @param {string} [config.id]
   * @param {string} config.nodeId
   * @param {number} [config.level=1]
   */
  constructor({ id, nodeId, level = 1 }) {
    this.id = id || createId('fw');
    this.nodeId = nodeId;
    this.level = Math.max(1, Math.min(FIREWALL_CONFIG.maxLevel, level));
    this.investedUnits =
      FIREWALL_CONFIG.deployCost + (this.level - 1) * FIREWALL_CONFIG.upgradeCost;
    this._beam = { fromX: 0, fromY: 0, toX: 0, toY: 0 };
    this.activeBeam = null;
    this.syncStats();
  }

  /**
   * Recompute defensive capabilities from current firewall level.
   */
  syncStats() {
    this.range = FIREWALL_CONFIG.baseRange + (this.level - 1) * FIREWALL_CONFIG.rangePerLevel;
    this.dps = FIREWALL_CONFIG.baseDps + (this.level - 1) * FIREWALL_CONFIG.dpsPerLevel;
    this.damageReduction = FIREWALL_CONFIG.reductionByLevel[this.level] ?? 0.5;
    this.strength = Math.round(this.damageReduction * 100);
  }

  /**
   * Check whether this firewall can be upgraded further.
   * @returns {boolean}
   */
  canUpgrade() {
    return this.level < FIREWALL_CONFIG.maxLevel;
  }

  /**
   * Upgrade firewall level and recalculate defense stats.
   * @returns {boolean}
   */
  upgrade() {
    if (!this.canUpgrade()) {
      return false;
    }
    this.level += 1;
    this.investedUnits += FIREWALL_CONFIG.upgradeCost;
    this.syncStats();
    return true;
  }

  /**
   * Downgrade firewall by one level and return the reclaimed unit count.
   * @returns {number} Units reclaimed (0 if already at level 1).
   */
  downgrade() {
    if (this.level <= 1) {
      return 0;
    }
    this.level -= 1;
    this.investedUnits = Math.max(
      FIREWALL_CONFIG.deployCost,
      this.investedUnits - FIREWALL_CONFIG.upgradeCost
    );
    this.syncStats();
    return Math.max(0, Math.round(FIREWALL_CONFIG.upgradeCost * FIREWALL_CONFIG.refundRate));
  }

  /**
   * Compute firewall resource units reclaimed when this firewall is removed.
   * @returns {number}
   */
  getRefundAmount() {
    return Math.max(0, Math.round(this.investedUnits * FIREWALL_CONFIG.refundRate));
  }

  /**
   * Calculate mitigated node damage using this firewall's defense strength (plus optional base defense).
   * @param {number} rawDamage
   * @param {number} [baseDefense=0]
   * @returns {number}
   */
  mitigateDamage(rawDamage, baseDefense = 0) {
    return calculateNodeDamage(rawDamage, this.strength + baseDefense).finalDamage;
  }
}

/**
 * Manages deployed firewalls, threat interception, damage mitigation, and shield visuals.
 */
export class FirewallManager {
  /**
   * @param {object} [options]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ eventBus = null } = {}) {
    /** @type {Firewall[]} */
    this.firewalls = [];
    /** @type {Map<string, Firewall>} */
    this.firewallByNodeId = new Map();
    this.eventBus = eventBus;
  }

  /**
   * Clear all deployed firewalls.
   */
  reset() {
    this.firewalls = [];
    this.firewallByNodeId.clear();
  }

  /**
   * Retrieve the firewall protecting a given node, if any.
   * @param {string} nodeId
   * @returns {Firewall | undefined}
   */
  getByNodeId(nodeId) {
    return this.firewallByNodeId.get(nodeId);
  }

  /**
   * Deploy a new level-1 firewall onto an unprotected node.
   * @param {string} nodeId
   * @returns {Firewall | null}
   */
  deploy(nodeId) {
    if (!nodeId || this.firewallByNodeId.has(nodeId)) {
      return null;
    }
    const firewall = new Firewall({ nodeId, level: 1 });
    this.firewalls.push(firewall);
    this.firewallByNodeId.set(nodeId, firewall);
    return firewall;
  }

  /**
   * Upgrade an existing firewall on the specified node.
   * @param {string} nodeId
   * @returns {boolean}
   */
  upgrade(nodeId) {
    const firewall = this.firewallByNodeId.get(nodeId);
    if (!firewall) return false;
    return firewall.upgrade();
  }

  /**
   * Decrease firewall allocation by 1 level, or remove completely if at level 1.
   * @param {string} nodeId
   * @returns {{ action: 'downgraded' | 'removed', refund: number, releasedUnits: number, firewall: Firewall } | null}
   */
  downgradeOrRemove(nodeId) {
    const firewall = this.firewallByNodeId.get(nodeId);
    if (!firewall) return null;

    if (firewall.level > 1) {
      const refund = firewall.downgrade();
      return {
        action: 'downgraded',
        refund,
        releasedUnits: FIREWALL_CONFIG.upgradeCost,
        firewall,
      };
    }

    const removed = this.removeForNode(nodeId);
    if (!removed) return null;

    return {
      action: 'removed',
      refund: removed.getRefundAmount(),
      releasedUnits: removed.investedUnits,
      firewall: removed,
    };
  }

  /**
   * Remove firewall assigned to a node and return it for resource accounting.
   * @param {string} nodeId
   * @returns {Firewall | null}
   */
  removeForNode(nodeId) {
    const firewall = this.firewallByNodeId.get(nodeId);
    if (!firewall) return null;

    this.firewallByNodeId.delete(nodeId);
    this.firewalls = this.firewalls.filter((item) => item.id !== firewall.id);
    return firewall;
  }

  /**
   * Sum all firewall resource units currently invested across active firewalls.
   * @returns {number}
   */
  getTotalAllocatedUnits() {
    return this.firewalls.reduce((sum, fw) => sum + fw.investedUnits, 0);
  }

  /**
   * Compute actual damage received by a node from its effective defense and firewall protection.
   * @param {import('./network.js').NetworkNode | string} nodeOrId
   * @param {number} rawDamage
   * @returns {{ damage: number, blockedDamage: number, breakthrough: number, mitigated: boolean, firewall: Firewall | null }}
   */
  resolveNodeDamage(nodeOrId, rawDamage) {
    const isNodeObject = typeof nodeOrId === 'object' && nodeOrId !== null;
    const nodeId = isNodeObject ? nodeOrId.id : nodeOrId;
    const firewall = this.firewallByNodeId.get(nodeId) || null;
    const baseDefense = isNodeObject ? nodeOrId.baseDefense ?? 0 : 0;
    const nodeDefense = isNodeObject
      ? Math.max(nodeOrId.getDefenseValue(), baseDefense + (firewall ? firewall.strength : 0))
      : firewall
        ? firewall.strength
        : 0;

    const { finalDamage, blockedDamage, breakthrough } = calculateNodeDamage(
      rawDamage,
      nodeDefense
    );

    return {
      damage: finalDamage,
      blockedDamage,
      breakthrough,
      mitigated: nodeDefense > 0,
      firewall,
    };
  }

  /**
   * Update active firewalls: intercept nearby threats and emit neutralization events.
   * @param {number} dt
   * @param {import('./network.js').Network | null} [network=null]
   * @param {import('./enemies.js').EnemyManager | null} [enemyManager=null]
   */
  update(dt, network = null, enemyManager = null) {
    if (!network || !enemyManager || dt <= 0) {
      for (const firewall of this.firewalls) {
        firewall.activeBeam = null;
      }
      return;
    }

    const activeThreats = enemyManager.enemies;

    for (let f = 0; f < this.firewalls.length; f += 1) {
      const firewall = this.firewalls[f];
      const node = network.getNodeById(firewall.nodeId);
      if (!node || node.isDestroyed()) {
        firewall.activeBeam = null;
        continue;
      }

      // Engage closest active threat within defense perimeter
      let closestThreat = null;
      let closestDistance = Infinity;

      for (let t = 0; t < activeThreats.length; t += 1) {
        const threat = activeThreats[t];
        if (!threat || !threat.isAlive()) continue;
        const dist = distance(node.x, node.y, threat.x, threat.y);
        if (dist <= firewall.range && dist < closestDistance) {
          closestDistance = dist;
          closestThreat = threat;
        }
      }

      if (!closestThreat) {
        firewall.activeBeam = null;
        continue;
      }

      firewall._beam.fromX = node.x;
      firewall._beam.fromY = node.y;
      firewall._beam.toX = closestThreat.x;
      firewall._beam.toY = closestThreat.y;
      firewall.activeBeam = firewall._beam;

      const neutralized = closestThreat.takeDamage(firewall.dps * dt);
      if (neutralized && this.eventBus) {
        this.eventBus.emit('threat:neutralized', {
          threat: closestThreat,
          firewall,
          node,
        });
      }
    }
  }

  /**
   * Render firewall defense perimeters, level pips, and active interception beams.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [elapsedTime=0]
   * @param {import('./network.js').Network | null} [network=null]
   */
  render(ctx, elapsedTime = 0, network = null) {
    if (!ctx || !network || this.firewalls.length === 0) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.5);
    ctx.save();

    for (const firewall of this.firewalls) {
      const node = network.getNodeById(firewall.nodeId);
      if (!node || node.isDestroyed()) continue;

      // Subtle defense range perimeter
      ctx.save();
      ctx.beginPath();
      ctx.arc(node.x, node.y, firewall.range, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.05)';
      ctx.fill();
      ctx.setLineDash([4, 6]);
      ctx.lineDashOffset = -elapsedTime * 14;
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.18 + pulse * 0.14).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Rotating hexagonal firewall shield around protected node
      ctx.save();
      ctx.translate(node.x, node.y);
      ctx.rotate(elapsedTime * 0.45);
      drawPolygonPath(ctx, 0, 0, node.radius + 7, 6, 0);
      ctx.strokeStyle = `rgba(0, 229, 255, ${(0.45 + pulse * 0.3).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Firewall level indicator pips above health bar
      const pipSpacing = 8;
      const startX = node.x - ((firewall.level - 1) * pipSpacing) / 2;
      const pipY = node.y - node.radius - 20;
      for (let i = 0; i < firewall.level; i += 1) {
        ctx.beginPath();
        ctx.arc(startX + i * pipSpacing, pipY, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.cyan;
        ctx.fill();
      }

      // Active firewall interception beam
      if (firewall.activeBeam) {
        const { fromX, fromY, toX, toY } = firewall.activeBeam;
        ctx.save();
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.stroke();

        ctx.strokeStyle = '#e0faff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.stroke();

        drawGlowEffect(ctx, toX, toY, 1, 12, 'rgba(0, 229, 255, 0.7)', 'rgba(0, 229, 255, 0)');
        ctx.restore();
      }
    }

    ctx.restore();
  }
}
