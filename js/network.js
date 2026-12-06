import { clamp, createId, distance } from './utils.js';
import { drawGlowingConnection, drawNetworkNode } from './renderer.js';

export const NODE_TYPES = Object.freeze({
  ENTRY: 'entry',
  RELAY: 'relay',
  CORE: 'core',
});

export const NODE_STATES = Object.freeze({
  HEALTHY: 'healthy',
  PROTECTED: 'protected',
  UNDER_ATTACK: 'under_attack',
  DAMAGED: 'damaged',
  DESTROYED: 'destroyed',
});

export const NODE_SHAPES = Object.freeze({
  CIRCLE: 'circle',
  HEXAGON: 'hexagon',
});

const NODE_RADIUS_BY_TYPE = Object.freeze({
  [NODE_TYPES.ENTRY]: 18,
  [NODE_TYPES.RELAY]: 17,
  [NODE_TYPES.CORE]: 25,
});

const ALL_NODE_STATES = new Set(Object.values(NODE_STATES));

/**
 * Reusable data structure representing a single interactive node in the network topology.
 */
export class NetworkNode {
  /**
   * @param {object} config
   * @param {string} [config.id]
   * @param {number} config.x
   * @param {number} config.y
   * @param {string} [config.type='relay'] - 'entry' | 'relay' | 'core'
   * @param {'circle' | 'hexagon'} [config.shape]
   * @param {string} [config.label]
   * @param {number} [config.maxHealth=100]
   * @param {number} [config.health]
   * @param {number} [config.radius]
   * @param {boolean} [config.protected=false]
   * @param {boolean} [config.underAttack=false]
   * @param {string} [config.state]
   */
  constructor({
    id,
    x,
    y,
    type = NODE_TYPES.RELAY,
    shape,
    label,
    maxHealth = 100,
    health,
    baseDefense = 0,
    radius,
    critical,
    protected: isProtected = false,
    underAttack = false,
    state,
  }) {
    this.id = id ? String(id) : createId('node');
    this.label = label || this.id;
    this.x = x;
    this.y = y;
    this.type = type;
    this.critical = Boolean(critical ?? type === NODE_TYPES.CORE);
    this.shape = shape || (type === NODE_TYPES.ENTRY ? NODE_SHAPES.CIRCLE : NODE_SHAPES.HEXAGON);
    this.radius = radius ?? NODE_RADIUS_BY_TYPE[type] ?? 17;

    this.maxHealth = Math.max(1, maxHealth);
    this.health = clamp(health ?? this.maxHealth, 0, this.maxHealth);
    this.compromised = this.health === 0;

    this.baseDefense = clamp(baseDefense, 0, 85);
    this.firewallDefense = 0;
    this.defense = this.compromised ? 0 : this.baseDefense;

    this.isProtected = Boolean(isProtected);
    this.underAttack = Boolean(underAttack);
    this.underAttackTimer = 0;
    this.shieldHitTimer = 0;
    this.allocSuccessTimer = 0;
    this.damageFlashTimer = 0;
    this.lastDamageAmount = 0;
    this.hovered = false;
    this.selected = false;
    this.hoverAnim = 0;
    this.selectionAnim = 0;
    this.invalidFlashTimer = 0;

    /** @type {string | null} */
    this.firewallId = null;
    /** @type {Set<string>} */
    this.neighbors = new Set();

    if (state) {
      this.setState(state);
    }
  }

  /**
   * Compute the node's current visual & operational state.
   * Priority: DESTROYED > UNDER_ATTACK > PROTECTED > DAMAGED > HEALTHY.
   * @returns {string}
   */
  getState() {
    if (this.health <= 0 || this.compromised) {
      return NODE_STATES.DESTROYED;
    }
    if (this.underAttack) {
      return NODE_STATES.UNDER_ATTACK;
    }
    if (this.isProtected || this.hasFirewall()) {
      return NODE_STATES.PROTECTED;
    }
    if (this.health < this.maxHealth) {
      return NODE_STATES.DAMAGED;
    }
    return NODE_STATES.HEALTHY;
  }

  /**
   * Explicitly transition the node into one of the five supported states.
   * @param {string} nextState
   * @returns {boolean}
   */
  setState(nextState) {
    if (!ALL_NODE_STATES.has(nextState)) {
      return false;
    }

    if (nextState === NODE_STATES.DESTROYED) {
      this.health = 0;
      this.compromised = true;
      this.underAttack = false;
      this.underAttackTimer = 0;
      this.shieldHitTimer = 0;
      this.damageFlashTimer = 0;
      this.lastDamageAmount = 0;
      this.isProtected = false;
      this.firewallId = null;
      this.firewallDefense = 0;
      this.defense = 0;
      this.selected = false;
      this.hovered = false;
      return true;
    }

    // Non-destroyed states require positive health
    if (this.health <= 0) {
      this.health = this.maxHealth;
    }
    this.compromised = false;

    if (nextState === NODE_STATES.UNDER_ATTACK) {
      this.underAttack = true;
    } else if (nextState === NODE_STATES.PROTECTED) {
      this.underAttack = false;
      this.isProtected = true;
    } else if (nextState === NODE_STATES.DAMAGED) {
      this.underAttack = false;
      this.isProtected = false;
      if (this.health >= this.maxHealth) {
        this.health = Math.max(1, Math.round(this.maxHealth * 0.5));
      }
    } else {
      // HEALTHY
      this.underAttack = false;
      this.isProtected = false;
      this.health = this.maxHealth;
    }

    return true;
  }

  /**
   * Whether the node has been destroyed and rendered non-interactive.
   * @returns {boolean}
   */
  isDestroyed() {
    return this.getState() === NODE_STATES.DESTROYED;
  }

  /**
   * Destroyed nodes cannot be selected by the player.
   * @returns {boolean}
   */
  canSelect() {
    return !this.isDestroyed();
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
   * Recompute effective node defense from base defense plus active firewall bonus.
   * Destroyed nodes always have 0 defense.
   */
  syncDefense() {
    if (this.isDestroyed()) {
      this.defense = 0;
      return;
    }
    this.defense = clamp(this.baseDefense + this.firewallDefense, 0, 90);
  }

  /**
   * Retrieve the node's current effective defense value (0-90).
   * @returns {number}
   */
  getDefenseValue() {
    return this.isDestroyed() ? 0 : this.defense;
  }

  /**
   * Update firewall defense contribution on this node.
   * @param {number} defenseBonus
   */
  setFirewallDefense(defenseBonus) {
    if (this.isDestroyed()) return;
    this.firewallDefense = Math.max(0, defenseBonus);
    this.syncDefense();
  }

  /**
   * Attach a firewall identifier and apply its defense bonus.
   * @param {string} firewallId
   * @param {number} [defenseBonus=50]
   */
  attachFirewall(firewallId, defenseBonus = 50) {
    if (this.isDestroyed()) return;
    this.firewallId = firewallId;
    this.isProtected = true;
    this.setFirewallDefense(defenseBonus);
  }

  /**
   * Remove any attached firewall and revert defense to baseDefense.
   */
  detachFirewall() {
    this.firewallId = null;
    this.isProtected = false;
    this.firewallDefense = 0;
    this.syncDefense();
  }

  /**
   * Trigger a brief shield deflection flash when a protected node absorbs an attack.
   * @param {number} [duration=0.45]
   */
  triggerShieldHit(duration = 0.45) {
    if (this.isDestroyed() || (!this.isProtected && this.defense <= 0)) return;
    this.shieldHitTimer = Math.max(this.shieldHitTimer, duration);
  }

  /**
   * Trigger a glowing cyan activation wave when a firewall is deployed or upgraded.
   * @param {number} [duration=0.55]
   */
  triggerAllocationFlash(duration = 0.55) {
    if (this.isDestroyed()) return;
    this.allocSuccessTimer = Math.max(this.allocSuccessTimer, duration);
  }

  /**
   * Trigger a visual damage flash and floating impact indicator when hit by a threat.
   * @param {number} amount
   * @param {number} [duration=0.65]
   */
  triggerDamageFeedback(amount, duration = 0.65) {
    this.lastDamageAmount = Math.max(0, Math.round(amount));
    this.damageFlashTimer = Math.max(this.damageFlashTimer, duration);
  }

  /**
   * Toggle active attack alert status (ignored if destroyed).
   * @param {boolean} active
   * @param {number} [duration=0] - Optional auto-clear duration in seconds.
   */
  setUnderAttack(active, duration = 0) {
    if (this.isDestroyed()) {
      this.underAttack = false;
      this.underAttackTimer = 0;
      return;
    }
    this.underAttack = Boolean(active);
    this.underAttackTimer = active && duration > 0 ? duration : 0;
  }

  /**
   * Toggle manual protection status (ignored if destroyed).
   * @param {boolean} active
   */
  setProtected(active) {
    if (this.isDestroyed()) {
      this.isProtected = false;
      return;
    }
    this.isProtected = Boolean(active);
  }

  /**
   * Apply damage to the node, updating state and stripping protection if destroyed.
   * @param {number} amount
   * @returns {number} Remaining node health.
   */
  takeDamage(amount) {
    this.health = clamp(this.health - Math.max(0, amount), 0, this.maxHealth);
    this.compromised = this.health === 0;
    if (this.compromised) {
      this.underAttack = false;
      this.underAttackTimer = 0;
      this.shieldHitTimer = 0;
      this.isProtected = false;
      this.firewallId = null;
      this.firewallDefense = 0;
      this.defense = 0;
      this.selected = false;
      this.hovered = false;
    }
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
    this.syncDefense();
    return this.health;
  }

  /**
   * Check whether a canvas coordinate falls within this node's clickable area.
   * Uses a slight +4px padding so nodes are easy to click accurately.
   * @param {number} px
   * @param {number} py
   * @returns {boolean}
   */
  containsPoint(px, py) {
    return distance(px, py, this.x, this.y) <= this.radius + 4;
  }

  /**
   * Trigger a brief red visual flash when a user attempts an invalid action on this node.
   * @param {number} [duration=0.45]
   */
  triggerInvalidFlash(duration = 0.45) {
    this.invalidFlashTimer = Math.max(this.invalidFlashTimer, duration);
  }

  /**
   * Reset node runtime state while preserving topology metadata.
   */
  reset() {
    this.health = this.maxHealth;
    this.compromised = false;
    this.isProtected = false;
    this.underAttack = false;
    this.underAttackTimer = 0;
    this.shieldHitTimer = 0;
    this.allocSuccessTimer = 0;
    this.damageFlashTimer = 0;
    this.lastDamageAmount = 0;
    this.hovered = false;
    this.selected = false;
    this.hoverAnim = 0;
    this.selectionAnim = 0;
    this.invalidFlashTimer = 0;
    this.firewallId = null;
    this.firewallDefense = 0;
    this.defense = this.baseDefense;
  }
}

/**
 * Manages network nodes, unique ID validation, links, and mouse interaction.
 */
export class Network {
  constructor() {
    /** @type {NetworkNode[]} */
    this.nodes = [];
    /** @type {Map<string, NetworkNode>} */
    this.nodeMap = new Map();
    /** @type {Array<[string, string]>} */
    this.links = [];
    this._linkStyle = { outerColor: '', innerColor: '', pulseProgress: -1 };
    this._criticalCounts = { total: 0, alive: 0 };
  }

  /**
   * Load nodes and edges from level configuration, enforcing unique node IDs.
   * @param {{ nodes?: Array<object>, links?: Array<[string, string]> }} topology
   */
  loadTopology(topology = {}) {
    this.nodes = [];
    this.nodeMap = new Map();

    for (const nodeConfig of topology.nodes || []) {
      const node = new NetworkNode(nodeConfig);
      if (this.nodeMap.has(node.id)) {
        throw new Error(`Duplicate NetworkNode id detected: "${node.id}"`);
      }
      this.nodes.push(node);
      this.nodeMap.set(node.id, node);
    }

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
   * Find a node by its unique identifier.
   * @param {string} id
   * @returns {NetworkNode | undefined}
   */
  getNodeById(id) {
    return this.nodeMap.get(id);
  }

  /**
   * Return all designated entry nodes in the current topology.
   * @returns {NetworkNode[]}
   */
  getEntryNodes() {
    return this.nodes.filter((node) => node.type === NODE_TYPES.ENTRY);
  }

  /**
   * Return all core destination nodes in the current topology.
   * @returns {NetworkNode[]}
   */
  getCoreNodes() {
    return this.nodes.filter((node) => node.type === NODE_TYPES.CORE);
  }

  /**
   * Return all critical network nodes required for sector survival.
   * Falls back to core nodes if none are explicitly tagged critical.
   * @returns {NetworkNode[]}
   */
  getCriticalNodes() {
    const marked = this.nodes.filter((node) => node.critical);
    return marked.length > 0 ? marked : this.getCoreNodes();
  }

  /**
   * Compute total and operational critical node counts without allocating arrays per frame.
   * @returns {{ total: number, alive: number }}
   */
  getCriticalNodeCounts() {
    let total = 0;
    let alive = 0;
    let hasMarked = false;

    for (let i = 0; i < this.nodes.length; i += 1) {
      const node = this.nodes[i];
      if (node.critical) {
        hasMarked = true;
        total += 1;
        if (!node.isDestroyed()) {
          alive += 1;
        }
      }
    }

    if (!hasMarked) {
      for (let i = 0; i < this.nodes.length; i += 1) {
        const node = this.nodes[i];
        if (node.type === NODE_TYPES.CORE) {
          total += 1;
          if (!node.isDestroyed()) {
            alive += 1;
          }
        }
      }
    }

    this._criticalCounts.total = total;
    this._criticalCounts.alive = alive;
    return this._criticalCounts;
  }

  /**
   * Check whether at least one critical network node remains operational.
   * @returns {boolean}
   */
  hasAliveCriticalNodes() {
    const critical = this.getCriticalNodes();
    if (critical.length === 0) {
      return this.nodes.some((node) => !node.isDestroyed());
    }
    return critical.some((node) => !node.isDestroyed());
  }

  /**
   * Check whether every required critical node has been destroyed.
   * @returns {boolean}
   */
  areAllCriticalNodesDestroyed() {
    const critical = this.getCriticalNodes();
    return critical.length > 0 && critical.every((node) => node.isDestroyed());
  }

  /**
   * Compute a shortest node-ID path from startId to targetId using BFS.
   * Prefers non-destroyed intermediate nodes, falling back to any path if all routes are breached.
   * @param {string} startId
   * @param {string} targetId
   * @param {number} [branchOffset=0]
   * @returns {string[]}
   */
  findPath(startId, targetId, branchOffset = 0) {
    const livePath = this._bfsPath(startId, targetId, branchOffset, true);
    if (livePath.length > 0) {
      return livePath;
    }
    return this._bfsPath(startId, targetId, branchOffset, false);
  }

  /**
   * @private
   */
  _bfsPath(startId, targetId, branchOffset, avoidDestroyed) {
    if (!startId || !targetId || !this.nodeMap.has(startId) || !this.nodeMap.has(targetId)) {
      return [];
    }
    if (startId === targetId) {
      return [startId];
    }

    const queue = [[startId]];
    const visited = new Set([startId]);

    while (queue.length > 0) {
      const path = queue.shift();
      const currentId = path[path.length - 1];
      const currentNode = this.getNodeById(currentId);
      if (!currentNode) continue;

      const neighbors = currentNode.getNeighbors();
      const count = neighbors.length;
      for (let i = 0; i < count; i += 1) {
        const neighborId = neighbors[(i + branchOffset) % count];
        if (visited.has(neighborId)) continue;

        if (avoidDestroyed && neighborId !== targetId) {
          const neighborNode = this.getNodeById(neighborId);
          if (neighborNode && neighborNode.isDestroyed()) {
            continue;
          }
        }

        const nextPath = [...path, neighborId];
        if (neighborId === targetId) {
          return nextPath;
        }
        visited.add(neighborId);
        queue.push(nextPath);
      }
    }

    return [];
  }

  /**
   * Find the topmost node containing the given canvas coordinates.
   * @param {number} x
   * @param {number} y
   * @param {object} [options]
   * @param {boolean} [options.includeDestroyed=true]
   * @returns {NetworkNode | null}
   */
  getNodeAt(x, y, { includeDestroyed = true } = {}) {
    for (let i = this.nodes.length - 1; i >= 0; i -= 1) {
      const node = this.nodes[i];
      if (!includeDestroyed && node.isDestroyed()) {
        continue;
      }
      if (node.containsPoint(x, y)) {
        return node;
      }
    }
    return null;
  }

  /**
   * Return the currently selected non-destroyed node, if any.
   * @returns {NetworkNode | null}
   */
  getSelectedNode() {
    return this.nodes.find((node) => node.selected && node.canSelect()) || null;
  }

  /**
   * Return the currently hovered non-destroyed node, if any.
   * @returns {NetworkNode | null}
   */
  getHoveredNode() {
    return this.nodes.find((node) => node.hovered && node.canSelect()) || null;
  }

  /**
   * Update hover highlight for interactive (non-destroyed) nodes at (x, y).
   * @param {number} x
   * @param {number} y
   * @returns {NetworkNode | null} The newly hovered node, or null.
   */
  hoverNodeAt(x, y) {
    const hovered = this.getNodeAt(x, y, { includeDestroyed: false });
    for (const node of this.nodes) {
      node.hovered = Boolean(hovered && node.id === hovered.id);
    }
    return hovered;
  }

  /**
   * Clear hover highlight from all nodes.
   */
  clearHover() {
    for (const node of this.nodes) {
      node.hovered = false;
    }
  }

  /**
   * Clear selection from all nodes.
   */
  clearSelection() {
    for (const node of this.nodes) {
      node.selected = false;
    }
  }

  /**
   * Select a node by ID if it exists and is not destroyed.
   * @param {string} id
   * @param {object} [options]
   * @param {boolean} [options.toggle=false]
   * @returns {boolean}
   */
  selectNodeById(id, { toggle = false } = {}) {
    const target = this.getNodeById(id);
    if (!target || !target.canSelect()) {
      return false;
    }

    const shouldSelect = toggle ? !target.selected : true;
    for (const node of this.nodes) {
      node.selected = shouldSelect && node.id === target.id;
    }
    return shouldSelect;
  }

  /**
   * Cycle single-node selection across selectable nodes via keyboard navigation.
   * @param {number} [step=1] - +1 for next, -1 for previous.
   * @returns {NetworkNode | null}
   */
  selectAdjacentNode(step = 1) {
    const selectable = this.nodes.filter((node) => node.canSelect());
    if (selectable.length === 0) {
      this.clearSelection();
      return null;
    }

    const current = this.getSelectedNode();
    const currentIndex = current ? selectable.findIndex((node) => node.id === current.id) : -1;
    let nextIndex;

    if (currentIndex === -1) {
      nextIndex = step >= 0 ? 0 : selectable.length - 1;
    } else {
      nextIndex = (currentIndex + step + selectable.length) % selectable.length;
    }

    const nextNode = selectable[nextIndex];
    for (const node of this.nodes) {
      node.selected = node.id === nextNode.id;
    }
    return nextNode;
  }

  /**
   * Select or toggle a node by 0-based topology index for keyboard number shortcuts.
   * @param {number} index
   * @param {object} [options]
   * @param {boolean} [options.toggle=true]
   * @returns {{ status: 'selected' | 'cleared' | 'invalid', node: NetworkNode | null, reason?: string }}
   */
  selectNodeByIndex(index, { toggle = true } = {}) {
    const target = this.nodes[index] || null;
    if (!target) {
      return { status: 'invalid', node: null, reason: 'out_of_range' };
    }
    if (!target.canSelect()) {
      return { status: 'invalid', node: target, reason: 'destroyed' };
    }

    const shouldSelect = toggle ? !target.selected : true;
    for (const node of this.nodes) {
      node.selected = shouldSelect && node.id === target.id;
    }

    return {
      status: shouldSelect ? 'selected' : 'cleared',
      node: shouldSelect ? target : null,
    };
  }

  /**
   * Handle mouse click selection at logical Canvas coordinates (x, y).
   * Clicking an unselected valid node selects it; clicking the selected node deselects it;
   * clicking empty space clears selection; clicking a destroyed node never selects it.
   * @param {number} x
   * @param {number} y
   * @param {object} [options]
   * @param {boolean} [options.toggle=true]
   * @returns {NetworkNode | null} The newly selected node, or null if deselected/none/destroyed.
   */
  selectNodeAt(x, y, { toggle = true } = {}) {
    const clicked = this.getNodeAt(x, y);
    if (clicked && !clicked.canSelect()) {
      return null;
    }

    const shouldSelect = Boolean(clicked && (!toggle || !clicked.selected));
    for (const node of this.nodes) {
      node.selected = shouldSelect && node.id === clicked.id;
    }
    return shouldSelect ? clicked : null;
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
   * @param {number} dt
   */
  /**
   * Update network state per frame.
   * @param {number} dt
   * @returns {boolean} True if any node's under-attack status expired this frame.
   */
  update(dt) {
    let alertExpired = false;
    const animStep = dt > 0 ? 1 - Math.exp(-11 * dt) : 0;

    // Tick node timers and ensure destroyed nodes never remain selected or hovered.
    for (const node of this.nodes) {
      const targetHover = node.hovered && !node.isDestroyed() ? 1 : 0;
      const targetSelect = node.selected && !node.isDestroyed() ? 1 : 0;
      node.hoverAnim += (targetHover - node.hoverAnim) * animStep;
      node.selectionAnim += (targetSelect - node.selectionAnim) * animStep;

      if (node.invalidFlashTimer > 0) {
        node.invalidFlashTimer = Math.max(0, node.invalidFlashTimer - dt);
      }
      if (node.allocSuccessTimer > 0) {
        node.allocSuccessTimer = Math.max(0, node.allocSuccessTimer - dt);
      }
      if (node.shieldHitTimer > 0) {
        node.shieldHitTimer = Math.max(0, node.shieldHitTimer - dt);
      }
      if (node.damageFlashTimer > 0) {
        node.damageFlashTimer = Math.max(0, node.damageFlashTimer - dt);
      }
      if (node.underAttackTimer > 0) {
        node.underAttackTimer = Math.max(0, node.underAttackTimer - dt);
        if (node.underAttackTimer === 0) {
          node.underAttack = false;
          alertExpired = true;
        }
      }
      if (node.isDestroyed()) {
        node.selected = false;
        node.hovered = false;
      }
    }

    return alertExpired;
  }

  /**
   * Render glowing network links and interactive nodes onto the canvas.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [elapsedTime=0]
   */
  render(ctx, elapsedTime = 0) {
    ctx.save();

    // Render connections between nodes
    const linkStyle = this._linkStyle;
    for (let i = 0; i < this.links.length; i += 1) {
      const [fromId, toId] = this.links[i];
      const from = this.getNodeById(fromId);
      const to = this.getNodeById(toId);
      if (!from || !to) continue;

      const linkBroken = from.isDestroyed() || to.isDestroyed();
      linkStyle.outerColor = linkBroken ? 'rgba(255, 59, 92, 0.14)' : 'rgba(37, 99, 235, 0.28)';
      linkStyle.innerColor = linkBroken ? 'rgba(100, 116, 139, 0.4)' : 'rgba(0, 229, 255, 0.72)';
      linkStyle.pulseProgress = linkBroken ? -1 : (elapsedTime * 0.42 + i * 0.21) % 1;

      drawGlowingConnection(ctx, from.x, from.y, to.x, to.y, linkStyle);
    }

    // Render nodes (hover/selected nodes drawn cleanly with state visuals, health bars, labels)
    for (const node of this.nodes) {
      drawNetworkNode(ctx, node, elapsedTime);
    }

    ctx.restore();
  }
}
