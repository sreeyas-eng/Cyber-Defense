import { COLORS, clamp, distance } from './utils.js';
import { drawGlowEffect, drawGlowingConnection } from './renderer.js';

export const NODE_TYPES = Object.freeze({
  ENTRY: 'entry',
  RELAY: 'relay',
  CORE: 'core',
});

const NODE_RADIUS_BY_TYPE = Object.freeze({
  [NODE_TYPES.ENTRY]: 18,
  [NODE_TYPES.RELAY]: 16,
  [NODE_TYPES.CORE]: 24,
});

/**
 * Reusable data structure representing a single node in the network topology.
 */
export class NetworkNode {
  /**
   * @param {object} config
   * @param {string} config.id
   * @param {number} config.x
   * @param {number} config.y
   * @param {string} [config.type='relay'] - 'entry' | 'relay' | 'core'
   * @param {string} [config.label]
   * @param {number} [config.maxHealth=100]
   * @param {number} [config.radius]
   */
  constructor({ id, x, y, type = NODE_TYPES.RELAY, label, maxHealth = 100, radius }) {
    if (!id) {
      throw new Error('NetworkNode requires a non-empty id.');
    }

    this.id = id;
    this.label = label || id;
    this.x = x;
    this.y = y;
    this.type = type;
    this.radius = radius ?? NODE_RADIUS_BY_TYPE[type] ?? 16;

    this.maxHealth = maxHealth;
    this.health = maxHealth;
    this.compromised = false;
    this.selected = false;

    /** @type {string | null} */
    this.firewallId = null;
    /** @type {Set<string>} */
    this.neighbors = new Set();
  }

  /**
   * Register a connected neighbor node identifier.
   * @param {string} neighborId
   */
  addNeighbor(neighborId) {
    if (neighborId && neighborId !== this.id) {
      this.neighbors.add(neighborId);
    }
  }

  /**
   * Return connected neighbor IDs as an array.
   * @returns {string[]}
   */
  getNeighbors() {
    return [...this.neighbors];
  }

  /**
   * Check whether a firewall is currently deployed on this node.
   * @returns {boolean}
   */
  hasFirewall() {
    return this.firewallId !== null;
  }

  /**
   * Attach a firewall identifier to this node.
   * @param {string} firewallId
   */
  attachFirewall(firewallId) {
    this.firewallId = firewallId;
  }

  /**
   * Remove any attached firewall from this node.
   */
  detachFirewall() {
    this.firewallId = null;
  }

  /**
   * Apply damage to the node and update its compromised status.
   * @param {number} amount
   * @returns {number} Remaining node health.
   */
  takeDamage(amount) {
    this.health = clamp(this.health - Math.max(0, amount), 0, this.maxHealth);
    this.compromised = this.health === 0;
    return this.health;
  }

  /**
   * Restore node health up to maxHealth.
   * @param {number} amount
   * @returns {number}
   */
  repair(amount) {
    this.health = clamp(this.health + Math.max(0, amount), 0, this.maxHealth);
    this.compromised = this.health === 0;
    return this.health;
  }

  /**
   * Check whether a canvas coordinate falls within this node's hit radius.
   * @param {number} px
   * @param {number} py
   * @returns {boolean}
   */
  containsPoint(px, py) {
    return distance(px, py, this.x, this.y) <= this.radius;
  }

  /**
   * Reset node runtime state while preserving topology metadata.
   */
  reset() {
    this.health = this.maxHealth;
    this.compromised = false;
    this.selected = false;
    this.firewallId = null;
  }
}

/**
 * Manages network nodes and links forming the strategy map.
 */
export class Network {
  constructor() {
    /** @type {NetworkNode[]} */
    this.nodes = [];
    /** @type {Map<string, NetworkNode>} */
    this.nodeMap = new Map();
    /** @type {Array<[string, string]>} */
    this.links = [];
  }

  /**
   * Load nodes and edges from level configuration and populate neighbor links.
   * @param {{ nodes?: Array<object>, links?: Array<[string, string]> }} topology
   */
  loadTopology(topology = {}) {
    this.nodes = (topology.nodes || []).map((node) => new NetworkNode(node));
    this.nodeMap = new Map(this.nodes.map((node) => [node.id, node]));
    this.links = [...(topology.links || [])];

    for (const [fromId, toId] of this.links) {
      const from = this.getNodeById(fromId);
      const to = this.getNodeById(toId);
      if (from && to) {
        from.addNeighbor(toId);
        to.addNeighbor(fromId);
      }
    }
  }

  /**
   * Find a node by its identifier.
   * @param {string} id
   * @returns {NetworkNode | undefined}
   */
  getNodeById(id) {
    return this.nodeMap.get(id);
  }

  /**
   * Find the topmost node containing the given canvas coordinates.
   * @param {number} x
   * @param {number} y
   * @returns {NetworkNode | null}
   */
  getNodeAt(x, y) {
    for (let i = this.nodes.length - 1; i >= 0; i -= 1) {
      if (this.nodes[i].containsPoint(x, y)) {
        return this.nodes[i];
      }
    }
    return null;
  }

  /**
   * Reset all nodes in the current topology.
   */
  reset() {
    for (const node of this.nodes) {
      node.reset();
    }
  }

  /**
   * Update network state per frame.
   * @param {number} _dt
   */
  update(_dt) {
    // Placeholder for packet routing and node telemetry updates.
  }

  /**
   * Render glowing network links, nodes, and threat ingress indicators onto the canvas.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [elapsedTime=0]
   */
  render(ctx, elapsedTime = 0) {
    ctx.save();

    // Render glowing connections with subtle traveling data pulses
    for (let i = 0; i < this.links.length; i += 1) {
      const [fromId, toId] = this.links[i];
      const from = this.getNodeById(fromId);
      const to = this.getNodeById(toId);
      if (!from || !to) continue;

      const pulseProgress = (elapsedTime * 0.42 + i * 0.21) % 1;
      drawGlowingConnection(ctx, from.x, from.y, to.x, to.y, {
        pulseProgress,
      });
    }

    // Render nodes with type-specific glow halos and clean typography
    for (const node of this.nodes) {
      const isCore = node.type === NODE_TYPES.CORE;
      const isEntry = node.type === NODE_TYPES.ENTRY;

      const glowColor = node.compromised || isEntry
        ? 'rgba(255, 59, 92, 0.34)'
        : isCore
          ? 'rgba(34, 197, 94, 0.36)'
          : 'rgba(0, 229, 255, 0.30)';

      drawGlowEffect(
        ctx,
        node.x,
        node.y,
        node.radius * 0.4,
        node.radius * 2.15,
        glowColor,
        'rgba(4, 8, 20, 0)'
      );

      // Red cyberattack ingress pulse ring on entry nodes
      if (isEntry && !node.compromised) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.2);
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + 5 + pulse * 3, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 59, 92, ${(0.25 + pulse * 0.45).toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Main node body
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = node.compromised ? '#2a0f18' : '#081328';
      ctx.fill();

      ctx.lineWidth = node.selected ? 3 : 2;
      ctx.strokeStyle = node.compromised || isEntry
        ? COLORS.danger
        : isCore
          ? COLORS.green
          : COLORS.cyan;
      ctx.stroke();

      // Inner structural ring
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = isEntry
        ? 'rgba(255, 59, 92, 0.65)'
        : isCore
          ? 'rgba(34, 197, 94, 0.7)'
          : 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Selection targeting reticle
      if (node.selected) {
        ctx.save();
        ctx.strokeStyle = COLORS.cyan;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Readable node label with subtle dark backdrop
      ctx.font = '600 12px "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      const labelY = node.y + node.radius + 18;
      const metrics = ctx.measureText(node.label);
      const padX = 6;
      ctx.fillStyle = 'rgba(4, 8, 20, 0.78)';
      ctx.fillRect(
        node.x - metrics.width / 2 - padX,
        labelY - 11,
        metrics.width + padX * 2,
        15
      );
      ctx.fillStyle = isEntry ? '#fda4af' : COLORS.text;
      ctx.fillText(node.label, node.x, labelY);
    }

    ctx.restore();
  }
}
