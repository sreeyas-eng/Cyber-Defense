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
 * Pre-render static background layers onto an offscreen canvas for fast per-frame blitting.
 * @param {number} width
 * @param {number} height
 * @returns {HTMLCanvasElement}
 */
export function createBackgroundLayer(width, height) {
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  const ctx = layer.getContext('2d');
  if (ctx) {
    drawBackgroundBackdrop(ctx, width, height);
    drawBackgroundGrid(ctx, width, height);
    drawCircuitPatterns(ctx, width, height);
    drawDigitalDecorations(ctx, width, height);
  }
  return layer;
}
