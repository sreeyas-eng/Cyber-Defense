import { COLORS } from './utils.js';

/**
 * Draw a deep navy-to-midnight radial/linear cyber backdrop.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 */
export function drawBackgroundBackdrop(ctx, width, height) {
  ctx.save();

  const linear = ctx.createLinearGradient(0, 0, 0, height);
  linear.addColorStop(0, COLORS.backgroundDeep);
  linear.addColorStop(0.5, COLORS.background);
  linear.addColorStop(1, '#050d21');
  ctx.fillStyle = linear;
  ctx.fillRect(0, 0, width, height);

  const radial = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    width * 0.05,
    width * 0.5,
    height * 0.5,
    width * 0.65
  );
  radial.addColorStop(0, 'rgba(14, 58, 120, 0.28)');
  radial.addColorStop(0.6, 'rgba(8, 25, 60, 0.14)');
  radial.addColorStop(1, 'rgba(2, 5, 13, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

/**
 * Reusable drawing function for the dual-tier background grid.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {object} [options]
 * @param {number} [options.minorStep=40]
 * @param {number} [options.majorEvery=4]
 */
export function drawBackgroundGrid(ctx, width, height, { minorStep = 40, majorEvery = 4 } = {}) {
  ctx.save();
  ctx.lineWidth = 1;

  // Minor grid lines
  ctx.strokeStyle = COLORS.grid;
  ctx.beginPath();
  for (let x = 0; x <= width; x += minorStep) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = 0; y <= height; y += minorStep) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();

  // Major sector grid lines & intersection crosshairs
  const majorStep = minorStep * majorEvery;
  ctx.strokeStyle = COLORS.gridMajor;
  ctx.beginPath();
  for (let x = majorStep; x < width; x += majorStep) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = majorStep; y < height; y += majorStep) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 229, 255, 0.22)';
  for (let x = majorStep; x < width; x += majorStep) {
    for (let y = majorStep; y < height; y += majorStep) {
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }
  }

  ctx.restore();
}

const DEFAULT_CIRCUIT_TRACES = Object.freeze([
  // Top-left perimeter bus
  [[24, 92], [110, 92], [142, 124], [240, 124]],
  [[24, 114], [96, 114], [128, 146], [190, 146]],
  // Bottom-left perimeter bus
  [[24, 628], [130, 628], [166, 592], [290, 592]],
  [[24, 650], [116, 650], [150, 616], [230, 616]],
  // Top-right perimeter bus
  [[1256, 98], [1148, 98], [1110, 136], [1005, 136]],
  [[1256, 122], [1166, 122], [1132, 156], [1060, 156]],
  // Bottom-right perimeter bus
  [[1256, 620], [1130, 620], [1092, 582], [970, 582]],
  [[1256, 646], [1152, 646], [1116, 610], [1035, 610]],
  // Subtle mid-frame traces
  [[340, 24], [380, 64], [520, 64], [552, 96]],
  [[940, 696], [898, 654], [750, 654], [718, 622]],
]);

/**
 * Reusable drawing function for subtle PCB-inspired circuit patterns.
 * Kept along the margins so the center playfield stays uncluttered.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {Array<Array<[number, number]>>} [traces]
 */
export function drawCircuitPatterns(ctx, width, height, traces = DEFAULT_CIRCUIT_TRACES) {
  const scaleX = width / 1280;
  const scaleY = height / 720;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < traces.length; i += 1) {
    const trace = traces[i];
    if (trace.length < 2) continue;

    ctx.beginPath();
    ctx.moveTo(trace[0][0] * scaleX, trace[0][1] * scaleY);
    for (let j = 1; j < trace.length; j += 1) {
      ctx.lineTo(trace[j][0] * scaleX, trace[j][1] * scaleY);
    }

    ctx.strokeStyle = i % 2 === 0 ? COLORS.circuitBright : COLORS.circuit;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Terminal via pad at trace end
    const end = trace[trace.length - 1];
    const ex = end[0] * scaleX;
    const ey = end[1] * scaleY;

    ctx.beginPath();
    ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#071429';
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = COLORS.circuitBright;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Reusable radial glow effect for nodes, indicators, and shields.
 * Uses radial gradients instead of expensive shadowBlur filters.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} innerRadius
 * @param {number} outerRadius
 * @param {string} rgbaInner - CSS color at center/inner radius
 * @param {string} [rgbaOuter='rgba(0, 229, 255, 0)']
 */
export function drawGlowEffect(
  ctx,
  x,
  y,
  innerRadius,
  outerRadius,
  rgbaInner,
  rgbaOuter = 'rgba(0, 229, 255, 0)'
) {
  if (outerRadius <= 0 || innerRadius < 0 || outerRadius <= innerRadius) {
    return;
  }
  ctx.save();
  const gradient = ctx.createRadialGradient(x, y, innerRadius, x, y, outerRadius);
  gradient.addColorStop(0, rgbaInner);
  gradient.addColorStop(1, rgbaOuter);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, outerRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Reusable drawing function for glowing network connection lines and optional signal pulses.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 * @param {object} [options]
 * @param {string} [options.outerColor='rgba(37, 99, 235, 0.28)']
 * @param {string} [options.innerColor='rgba(0, 229, 255, 0.72)']
 * @param {number} [options.width=2]
 * @param {number} [options.pulseProgress=-1] - Normalized [0, 1] pulse position; negative disables pulse
 */
export function drawGlowingConnection(
  ctx,
  x1,
  y1,
  x2,
  y2,
  {
    outerColor = 'rgba(37, 99, 235, 0.28)',
    innerColor = 'rgba(0, 229, 255, 0.72)',
    width = 2,
    pulseProgress = -1,
  } = {}
) {
  ctx.save();
  ctx.lineCap = 'round';

  // Soft outer electric-blue halo stroke
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = width * 4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Mid glow stroke
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
  ctx.lineWidth = width * 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Crisp cyan core line
  ctx.strokeStyle = innerColor;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Animated signal packet pulse along the connection
  if (pulseProgress >= 0 && pulseProgress <= 1) {
    const px = x1 + (x2 - x1) * pulseProgress;
    const py = y1 + (y2 - y1) * pulseProgress;
    drawGlowEffect(ctx, px, py, 0.5, 11, 'rgba(0, 229, 255, 0.75)', 'rgba(0, 229, 255, 0)');

    ctx.fillStyle = '#e0faff';
    ctx.beginPath();
    ctx.arc(px, py, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Reusable drawing function for subtle digital HUD brackets, edge ticks, and framing elements.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {object} [options]
 * @param {number} [options.margin=16]
 * @param {number} [options.bracketLength=22]
 */
export function drawDigitalDecorations(
  ctx,
  width,
  height,
  { margin = 16, bracketLength = 22 } = {}
) {
  ctx.save();

  // Corner targeting brackets
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
  ctx.lineWidth = 1.5;

  const corners = [
    [margin, margin, 1, 1],
    [width - margin, margin, -1, 1],
    [margin, height - margin, 1, -1],
    [width - margin, height - margin, -1, -1],
  ];

  ctx.beginPath();
  for (const [cx, cy, dx, dy] of corners) {
    ctx.moveTo(cx + dx * bracketLength, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * bracketLength);
  }
  ctx.stroke();

  // Subtle horizontal & vertical scale ticks along borders
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 160; x <= width - 160; x += 80) {
    ctx.moveTo(x + 0.5, margin);
    ctx.lineTo(x + 0.5, margin + 5);
    ctx.moveTo(x + 0.5, height - margin);
    ctx.lineTo(x + 0.5, height - margin - 5);
  }
  for (let y = 120; y <= height - 120; y += 80) {
    ctx.moveTo(margin, y + 0.5);
    ctx.lineTo(margin + 5, y + 0.5);
    ctx.moveTo(width - margin, y + 0.5);
    ctx.lineTo(width - margin - 5, y + 0.5);
  }
  ctx.stroke();

  // Micro telemetry coordinate tags in lower corners
  ctx.fillStyle = 'rgba(140, 166, 203, 0.55)';
  ctx.font = '600 10px ui-monospace, "Cascadia Code", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`NET-GRID // ${width}x${height}`, margin + 10, height - margin - 8);
  ctx.textAlign = 'right';
  ctx.fillText('SEC-OPS // ACTIVE MONITOR', width - margin - 10, height - margin - 8);

  ctx.restore();
}

/**
 * Trace a regular polygon path (e.g., hexagon with sides = 6) centered at (x, y).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {number} [sides=6]
 * @param {number} [rotation=-Math.PI / 2]
 */
export function drawPolygonPath(ctx, x, y, radius, sides = 6, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const angle = rotation + (i * Math.PI * 2) / sides;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

/**
 * Trace either a circle or hexagon path for a network node.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {'circle' | 'hexagon'} [shape='hexagon']
 */
export function traceNodeShape(ctx, x, y, radius, shape = 'hexagon') {
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  } else {
    drawPolygonPath(ctx, x, y, radius, 6, -Math.PI / 6);
  }
}

/**
 * Reusable drawing function for a crisp cyber-styled node health bar.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x - Center X
 * @param {number} y - Top-left Y of the bar
 * @param {number} health
 * @param {number} maxHealth
 * @param {object} [options]
 * @param {number} [options.width=46]
 * @param {number} [options.height=5]
 * @param {string} [options.fillColor]
 */
export function drawNodeHealthBar(
  ctx,
  x,
  y,
  health,
  maxHealth,
  { width = 46, height = 5, fillColor } = {}
) {
  const ratio = maxHealth > 0 ? Math.max(0, Math.min(1, health / maxHealth)) : 0;
  const left = x - width / 2;

  const barColor =
    fillColor ||
    (ratio <= 0
      ? COLORS.destroyed
      : ratio <= 0.35
        ? COLORS.danger
        : ratio < 0.75
          ? COLORS.amber
          : COLORS.green);

  ctx.save();
  // Dark track background
  ctx.fillStyle = 'rgba(4, 8, 20, 0.88)';
  ctx.fillRect(left - 1, y - 1, width + 2, height + 2);

  ctx.strokeStyle = 'rgba(140, 166, 203, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(left - 0.5, y - 0.5, width + 1, height + 1);

  if (ratio > 0) {
    ctx.fillStyle = barColor;
    ctx.fillRect(left, y, width * ratio, height);
  }
  ctx.restore();
}

const NODE_STYLE_BY_STATE = Object.freeze({
  healthy: Object.freeze({
    stroke: COLORS.cyan,
    innerStroke: 'rgba(56, 189, 248, 0.6)',
    glow: 'rgba(0, 229, 255, 0.32)',
    fill: '#081328',
    barColor: COLORS.green,
    barOptions: Object.freeze({ fillColor: COLORS.green }),
    labelColor: COLORS.text,
  }),
  protected: Object.freeze({
    stroke: COLORS.electricBlueBright,
    innerStroke: 'rgba(0, 229, 255, 0.85)',
    glow: 'rgba(37, 99, 235, 0.48)',
    fill: '#0a1c3d',
    barColor: COLORS.cyan,
    barOptions: Object.freeze({ fillColor: COLORS.cyan }),
    labelColor: '#bae6fd',
  }),
  under_attack: Object.freeze({
    stroke: COLORS.danger,
    innerStroke: 'rgba(255, 110, 134, 0.85)',
    glow: 'rgba(255, 59, 92, 0.48)',
    fill: '#240b16',
    barColor: COLORS.danger,
    barOptions: Object.freeze({ fillColor: COLORS.danger }),
    labelColor: '#fecdd3',
  }),
  damaged: Object.freeze({
    stroke: COLORS.amber,
    innerStroke: 'rgba(251, 191, 36, 0.65)',
    glow: 'rgba(245, 158, 11, 0.34)',
    fill: '#1f160a',
    barColor: COLORS.amber,
    barOptions: Object.freeze({ fillColor: COLORS.amber }),
    labelColor: '#fde68a',
  }),
  destroyed: Object.freeze({
    stroke: COLORS.destroyed,
    innerStroke: 'rgba(71, 85, 105, 0.45)',
    glow: 'rgba(71, 85, 105, 0)',
    fill: '#090d16',
    barColor: COLORS.destroyed,
    barOptions: Object.freeze({ fillColor: COLORS.destroyed }),
    labelColor: '#64748b',
  }),
});

/**
 * Reusable drawing function for a network node with state styling, glow, health bar, and label.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} node
 * @param {number} [elapsedTime=0]
 */
export function drawNetworkNode(ctx, node, elapsedTime = 0) {
  const state = typeof node.getState === 'function' ? node.getState() : node.state || 'healthy';
  const palette = NODE_STYLE_BY_STATE[state] || NODE_STYLE_BY_STATE.healthy;
  const isDestroyed = state === 'destroyed';
  const isEntry = node.type === 'entry';
  const isCore = node.type === 'core';
  const shape = node.shape || (isEntry ? 'circle' : 'hexagon');

  const strokeColor =
    state === 'healthy' && isCore
      ? COLORS.green
      : state === 'healthy' && isEntry
        ? COLORS.danger
        : palette.stroke;
  const glowColor =
    state === 'healthy' && isCore
      ? 'rgba(34, 197, 94, 0.36)'
      : state === 'healthy' && isEntry
        ? 'rgba(255, 59, 92, 0.30)'
        : palette.glow;

  ctx.save();

  // Outer glow halo (smoothly intensifies with hover/selection animation)
  if (!isDestroyed) {
    const hoverAmt = node.hoverAnim ?? (node.hovered ? 1 : 0);
    const selectAmt = node.selectionAnim ?? (node.selected ? 1 : 0);
    const boost = Math.max(hoverAmt * 0.65, selectAmt);
    const glowRadius = node.radius * (2.1 + boost * 0.55);
    drawGlowEffect(ctx, node.x, node.y, node.radius * 0.35, glowRadius, glowColor, 'rgba(4, 8, 20, 0)');
  }

  // Smoothly faded hover highlight ring
  const hoverAmt = node.hoverAnim ?? (node.hovered ? 1 : 0);
  if (hoverAmt > 0.03 && !isDestroyed) {
    traceNodeShape(ctx, node.x, node.y, node.radius + 3 + hoverAmt * 2.5, shape);
    ctx.strokeStyle = `rgba(0, 229, 255, ${(0.55 * hoverAmt).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Pulsing alert ring for entry nodes or nodes under attack
  if (!isDestroyed && (state === 'under_attack' || (isEntry && state === 'healthy'))) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 4);
    traceNodeShape(ctx, node.x, node.y, node.radius + 5 + pulse * 3.5, shape);
    ctx.strokeStyle = `rgba(255, 59, 92, ${(0.28 + pulse * 0.52).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // Visual shield dome & barrier ring for protected nodes (persists during under_attack if firewall active)
  const hasShield = !isDestroyed && (state === 'protected' || node.isProtected || Boolean(node.firewallId));
  if (hasShield) {
    const shieldPulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3);
    const shieldRadius = node.radius + 6;
    const shieldGradient = ctx.createRadialGradient(
      node.x,
      node.y,
      node.radius * 0.4,
      node.x,
      node.y,
      shieldRadius + 3
    );
    shieldGradient.addColorStop(0, 'rgba(37, 99, 235, 0.04)');
    shieldGradient.addColorStop(0.75, `rgba(56, 189, 248, ${(0.12 + shieldPulse * 0.08).toFixed(2)})`);
    shieldGradient.addColorStop(1, 'rgba(0, 229, 255, 0.28)');

    ctx.save();
    traceNodeShape(ctx, node.x, node.y, shieldRadius, shape);
    ctx.fillStyle = shieldGradient;
    ctx.fill();
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.55 + shieldPulse * 0.28).toFixed(2)})`;
    ctx.lineWidth = 1.75;
    ctx.stroke();
    ctx.restore();
  }

  // Firewall shield activation pulse wave on successful deploy/upgrade
  if (!isDestroyed && node.allocSuccessTimer > 0) {
    const progress = 1 - Math.min(1, node.allocSuccessTimer / 0.55);
    const alpha = Math.max(0, 1 - progress);
    ctx.save();
    traceNodeShape(ctx, node.x, node.y, node.radius + 6 + progress * 16, shape);
    ctx.strokeStyle = `rgba(103, 232, 249, ${(0.9 * alpha).toFixed(2)})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }

  // Shield deflection flash when a protected node absorbs an attack
  if (!isDestroyed && node.shieldHitTimer > 0) {
    const hitAlpha = Math.min(1, node.shieldHitTimer / 0.45);
    ctx.save();
    traceNodeShape(ctx, node.x, node.y, node.radius + 8 + (1 - hitAlpha) * 5, shape);
    ctx.strokeStyle = `rgba(186, 230, 253, ${(0.9 * hitAlpha).toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  // Node body
  traceNodeShape(ctx, node.x, node.y, node.radius, shape);
  ctx.fillStyle = palette.fill;
  ctx.fill();
  ctx.lineWidth = node.selected ? 3 : 2;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  // Inner structural accent or destroyed cross-mark
  if (isDestroyed) {
    const cross = node.radius * 0.45;
    ctx.strokeStyle = 'rgba(255, 59, 92, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(node.x - cross, node.y - cross);
    ctx.lineTo(node.x + cross, node.y + cross);
    ctx.moveTo(node.x + cross, node.y - cross);
    ctx.lineTo(node.x - cross, node.y + cross);
    ctx.stroke();
  } else {
    traceNodeShape(ctx, node.x, node.y, node.radius * 0.5, shape);
    ctx.strokeStyle =
      state === 'healthy' && isCore
        ? 'rgba(34, 197, 94, 0.72)'
        : state === 'healthy' && isEntry
          ? 'rgba(255, 59, 92, 0.65)'
          : palette.innerStroke;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  // Smoothly animated selection targeting reticle
  const selectAmt = node.selectionAnim ?? (node.selected ? 1 : 0);
  if (selectAmt > 0.03 && !isDestroyed) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, selectAmt);
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 1.75;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -elapsedTime * 22;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius + 5 + selectAmt * 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Brief red alert flash on invalid action (e.g., clicking a destroyed node)
  if (node.invalidFlashTimer > 0) {
    const intensity = Math.min(1, node.invalidFlashTimer / 0.45);
    ctx.save();
    traceNodeShape(ctx, node.x, node.y, node.radius + 7 + (1 - intensity) * 4, shape);
    ctx.strokeStyle = `rgba(255, 59, 92, ${(0.85 * intensity).toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  // Visual damage impact flash, spark bursts, & floating damage readout
  if (node.damageFlashTimer > 0 && node.lastDamageAmount > 0) {
    const progress = 1 - Math.min(1, node.damageFlashTimer / 0.65);
    const alpha = Math.max(0, 1 - progress);
    ctx.save();
    if (!isDestroyed) {
      traceNodeShape(ctx, node.x, node.y, node.radius + 2 + progress * 10, shape);
      ctx.strokeStyle = `rgba(255, 59, 92, ${(0.85 * alpha).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Lightweight 4-spark kinetic impact lines
      ctx.strokeStyle = `rgba(254, 202, 202, ${(0.8 * alpha).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i += 1) {
        const ang = Math.PI / 4 + (i * Math.PI) / 2;
        const inner = node.radius + 2 + progress * 4;
        const outer = inner + 6;
        ctx.beginPath();
        ctx.moveTo(node.x + Math.cos(ang) * inner, node.y + Math.sin(ang) * inner);
        ctx.lineTo(node.x + Math.cos(ang) * outer, node.y + Math.sin(ang) * outer);
        ctx.stroke();
      }
    }
    ctx.font = '700 12px ui-monospace, "Cascadia Code", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255, 110, 134, ${alpha.toFixed(2)})`;
    ctx.fillText(`-${node.lastDamageAmount}`, node.x, node.y - node.radius - 22 - progress * 14);
    ctx.restore();
  }

  // Visual health bar above the node
  drawNodeHealthBar(ctx, node.x, node.y - node.radius - 13, node.health, node.maxHealth, palette.barOptions);

  // Node label pill below the node
  ctx.font = '600 12px "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  const labelY = node.y + node.radius + 20;
  const metrics = ctx.measureText(node.label);
  const padX = 6;
  ctx.fillStyle = 'rgba(4, 8, 20, 0.82)';
  ctx.fillRect(node.x - metrics.width / 2 - padX, labelY - 11, metrics.width + padX * 2, 15);
  ctx.fillStyle = isEntry && state === 'healthy' ? '#fda4af' : palette.labelColor;
  ctx.fillText(node.label, node.x, labelY);

  // Protection level / defense value badge on non-destroyed nodes with defense > 0
  const defenseValue = typeof node.getDefenseValue === 'function' ? node.getDefenseValue() : node.defense || 0;
  if (!isDestroyed && defenseValue > 0) {
    const defText = node.critical && !isCore ? `CRIT · DEF ${defenseValue}` : `DEF ${defenseValue}`;
    ctx.font = '600 10px ui-monospace, "Cascadia Code", Consolas, monospace';
    const defMetrics = ctx.measureText(defText);
    const defY = labelY + 14;
    ctx.fillStyle = node.critical && !isCore ? 'rgba(34, 24, 6, 0.9)' : 'rgba(7, 24, 52, 0.88)';
    ctx.fillRect(node.x - defMetrics.width / 2 - 5, defY - 9, defMetrics.width + 10, 13);
    ctx.fillStyle = node.critical && !isCore ? '#fbbf24' : COLORS.cyan;
    ctx.fillText(defText, node.x, defY);
  } else if (!isDestroyed && node.critical && !isCore) {
    const critText = 'CRITICAL';
    ctx.font = '700 10px ui-monospace, "Cascadia Code", Consolas, monospace';
    const critMetrics = ctx.measureText(critText);
    const critY = labelY + 14;
    ctx.fillStyle = 'rgba(34, 24, 6, 0.9)';
    ctx.fillRect(node.x - critMetrics.width / 2 - 5, critY - 9, critMetrics.width + 10, 13);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(critText, node.x, critY);
  }

  // Subtle amber priority halo around critical infrastructure relays
  if (!isDestroyed && node.critical && !isCore) {
    ctx.save();
    traceNodeShape(ctx, node.x, node.y, node.radius + 4, shape);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draw a temporary non-blocking visual feedback toast on the Canvas (e.g. for invalid actions).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {{ message: string, tone?: string, timer: number, duration: number } | null} feedback
 */
export function drawFeedbackBanner(ctx, width, height, feedback) {
  if (!feedback || feedback.timer <= 0 || !feedback.message) return;

  const alpha = Math.min(1, feedback.timer / Math.min(0.4, feedback.duration));
  const isDanger = feedback.tone !== 'cyan';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '600 13px ui-monospace, "Cascadia Code", Consolas, monospace';
  const metrics = ctx.measureText(feedback.message);
  const boxWidth = Math.min(width - 80, metrics.width + 36);
  const boxHeight = 32;
  const x = (width - boxWidth) / 2;
  const y = height - 62;

  ctx.fillStyle = isDanger ? 'rgba(34, 8, 18, 0.92)' : 'rgba(7, 20, 42, 0.92)';
  ctx.fillRect(x, y, boxWidth, boxHeight);

  ctx.strokeStyle = isDanger ? 'rgba(255, 59, 92, 0.85)' : 'rgba(0, 229, 255, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, boxWidth - 1, boxHeight - 1);

  ctx.fillStyle = isDanger ? '#fecdd3' : '#cffafe';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(feedback.message, width / 2, y + boxHeight / 2 + 0.5);
  ctx.restore();
}

/**
 * Draw a non-overlapping guided training / objective bar cleanly near the top of the Canvas.
 * Positioned below telemetry header and well above network nodes.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {{ tag?: string, text: string, tone?: 'cyan' | 'amber' } | null} trainingBanner
 */
export function drawTrainingBanner(ctx, width, trainingBanner) {
  if (!ctx || !trainingBanner || !trainingBanner.text) return;

  const isAmber = trainingBanner.tone === 'amber';
  const label = trainingBanner.tag
    ? `${trainingBanner.tag} · ${trainingBanner.text}`
    : trainingBanner.text;

  ctx.save();
  ctx.font = '600 12px ui-monospace, "Cascadia Code", Consolas, monospace';
  const metrics = ctx.measureText(label);
  const boxWidth = Math.min(width - 96, metrics.width + 32);
  const boxHeight = 28;
  const x = (width - boxWidth) / 2;
  const y = 60;

  ctx.fillStyle = isAmber ? 'rgba(28, 20, 8, 0.88)' : 'rgba(6, 20, 44, 0.88)';
  ctx.fillRect(x, y, boxWidth, boxHeight);

  ctx.strokeStyle = isAmber ? 'rgba(245, 158, 11, 0.72)' : 'rgba(0, 229, 255, 0.62)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(x + 0.5, y + 0.5, boxWidth - 1, boxHeight - 1);

  ctx.fillStyle = isAmber ? '#fde68a' : '#cffafe';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, y + boxHeight / 2 + 0.5);
  ctx.restore();
}

const AMBIENT_BEACONS = Object.freeze([
  Object.freeze([240, 124]),
  Object.freeze([1005, 136]),
  Object.freeze([290, 592]),
  Object.freeze([970, 582]),
]);

/**
 * Draw lightweight ambient cyber background animations (soft radar scan band + perimeter node pulses).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {number} elapsedTime
 */
export function drawBackgroundAmbient(ctx, width, height, elapsedTime) {
  if (!ctx) return;

  const scanProgress = (elapsedTime * 0.11) % 1;
  const scanY = scanProgress * (height + 120) - 60;

  ctx.save();
  const scanGrad = ctx.createLinearGradient(0, scanY - 45, 0, scanY + 45);
  scanGrad.addColorStop(0, 'rgba(0, 229, 255, 0)');
  scanGrad.addColorStop(0.5, 'rgba(0, 229, 255, 0.045)');
  scanGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
  ctx.fillStyle = scanGrad;
  ctx.fillRect(0, scanY - 45, width, 90);

  // Subtle corner via-pad breathing lights
  const pulse = 0.35 + 0.35 * Math.sin(elapsedTime * 2.2);
  ctx.fillStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
  for (let i = 0; i < AMBIENT_BEACONS.length; i += 1) {
    const beacon = AMBIENT_BEACONS[i];
    ctx.beginPath();
    ctx.arc(beacon[0], beacon[1], 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw a non-blocking Canvas sector transition scan wipe when initializing a new level.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {{ timer: number, duration: number, label?: string } | null} transition
 */
export function drawLevelTransition(ctx, width, height, transition) {
  if (!ctx || !transition || transition.timer <= 0) return;

  const progress = 1 - Math.min(1, transition.timer / transition.duration);
  const alpha = Math.max(0, 1 - progress);
  const sweepX = progress * width;

  ctx.save();
  const bandGrad = ctx.createLinearGradient(sweepX - 90, 0, sweepX + 30, 0);
  bandGrad.addColorStop(0, 'rgba(0, 229, 255, 0)');
  bandGrad.addColorStop(0.75, `rgba(0, 229, 255, ${(0.22 * alpha).toFixed(2)})`);
  bandGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(sweepX - 90, 0, 120, height);

  if (transition.label) {
    ctx.font = '700 14px ui-monospace, "Cascadia Code", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(165, 243, 252, ${(0.85 * alpha).toFixed(2)})`;
    ctx.fillText(transition.label, width / 2, height - 30);
  }
  ctx.restore();
}

/**
 * Draw lightweight Victory or Game Over atmospheric overlays on Canvas.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {string} state
 * @param {number} elapsedTime
 */
export function drawEndStateCanvasEffect(ctx, width, height, state, elapsedTime) {
  if (!ctx) return;

  if (state === 'VICTORY') {
    const ringProgress = (elapsedTime * 0.45) % 1;
    const radius = 80 + ringProgress * (width * 0.36);
    const alpha = Math.max(0, (1 - ringProgress) * 0.22);
    ctx.save();
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.5, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(34, 197, 94, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  } else if (state === 'GAME_OVER') {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.5);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 59, 92, ${(0.18 + pulse * 0.14).toFixed(2)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    ctx.restore();
  }
}

/**
 * Pre-render static background layers onto an offscreen canvas for fast per-frame blitting.
 * Supports HiDPI backing dimensions while drawing layout geometry in logical coordinates.
 * @param {number} pixelWidth
 * @param {number} pixelHeight
 * @param {number} [logicalWidth=pixelWidth]
 * @param {number} [logicalHeight=pixelHeight]
 * @returns {HTMLCanvasElement}
 */
export function createBackgroundLayer(
  pixelWidth,
  pixelHeight,
  logicalWidth = pixelWidth,
  logicalHeight = pixelHeight
) {
  const layer = document.createElement('canvas');
  layer.width = Math.max(1, Math.round(pixelWidth));
  layer.height = Math.max(1, Math.round(pixelHeight));
  const ctx = layer.getContext('2d');
  if (ctx) {
    const scaleX = logicalWidth > 0 ? layer.width / logicalWidth : 1;
    const scaleY = logicalHeight > 0 ? layer.height / logicalHeight : 1;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    drawBackgroundBackdrop(ctx, logicalWidth, logicalHeight);
    drawBackgroundGrid(ctx, logicalWidth, logicalHeight);
    drawCircuitPatterns(ctx, logicalWidth, logicalHeight);
    drawDigitalDecorations(ctx, logicalWidth, logicalHeight);
  }
  return layer;
}
