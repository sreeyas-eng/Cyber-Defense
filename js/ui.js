/**
 * Connects game state to DOM HUD and overlay elements.
 */
export class UI {
  constructor() {
    this.integrityEl = document.getElementById('hud-integrity');
    this.resourcesEl = document.getElementById('hud-resources');
    this.levelEl = document.getElementById('hud-level');
    this.statusEl = document.getElementById('hud-status');
    this.overlayEl = document.getElementById('ui-overlay');
  }

  /**
   * Sync HUD readouts with the latest game state.
   * @param {{ integrity: number, resources: number, level: number, status: string }} state
   */
  update({ integrity, resources, level, status }) {
    if (this.integrityEl) {
      this.integrityEl.textContent = `${integrity}%`;
    }
    if (this.resourcesEl) {
      this.resourcesEl.textContent = String(resources);
    }
    if (this.levelEl) {
      this.levelEl.textContent = String(level);
    }
    if (this.statusEl) {
      this.statusEl.textContent = status;
    }
  }
}
