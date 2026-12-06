import { COLORS, clamp, distance } from './utils.js';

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
   * Render network links and nodes onto the canvas.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();

    // Render links
    ctx.strokeStyle = COLORS.cyanSoft;
    ctx.lineWidth = 2;
    for (const [fromId, toId] of this.links) {
      const from = this.getNodeById(fromId);
      const to = this.getNodeById(toId);
      if (!from || !to) continue;

      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    // Render nodes
    for (const node of this.nodes) {
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = node.compromised ? '#2a0f18' : '#0d1526';
      ctx.fill();
      ctx.lineWidth = node.selected ? 3 : 2;
      ctx.strokeStyle = node.compromised
        ? COLORS.danger
        : node.type === NODE_TYPES.CORE
          ? COLORS.green
          : COLORS.cyan;
      ctx.stroke();

      // Node label
      ctx.fillStyle = COLORS.muted;
      ctx.font = '500 11px "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(node.label, node.x, node.y + node.radius + 15);
    }

    ctx.restore();
  }
}
