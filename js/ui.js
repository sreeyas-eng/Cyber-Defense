/**
 * Connects game state to DOM HUD and overlay elements.
 */
export class UI {
  constructor() {
    this.titleEl = document.getElementById('hud-title');
    this.scoreEl = document.getElementById('hud-score');
    this.integrityEl = document.getElementById('hud-integrity');
    this.resourcesEl = document.getElementById('hud-resources');
    this.levelEl = document.getElementById('hud-level');
    this.difficultyEl = document.getElementById('hud-difficulty');
    this.statusEl = document.getElementById('hud-status');
    this.overlayEl = document.getElementById('ui-overlay');
  }

  /**
   * Sync HUD readouts with the latest game state.
   * @param {{ title?: string, score: number, integrity: number, resources: number, level: number, difficulty: string, status: string }} state
   */
  update({ title, score, integrity, resources, level, difficulty, status }) {
    if (this.titleEl && title) {
      this.titleEl.textContent = title.toUpperCase();
    }
    if (this.scoreEl) {
      this.scoreEl.textContent = String(score);
    }
    if (this.integrityEl) {
      this.integrityEl.textContent = `${integrity}%`;
    }
    if (this.resourcesEl) {
      this.resourcesEl.textContent = String(resources);
    }
    if (this.levelEl) {
      this.levelEl.textContent = String(level);
    }
    if (this.difficultyEl && difficulty) {
      this.difficultyEl.textContent = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
    }
    if (this.statusEl) {
      this.statusEl.textContent = status;
    }
  }
}
