const BASE_GRID_COLS = 548;
const BASE_GRID_ROWS = 548;
const RESOLUTION_SCALES = [1, 1.5, 2, 2.5, 3];
let simulationScaleIndex = 2;
let SIMULATION_SCALE = RESOLUTION_SCALES[simulationScaleIndex];
let GRID_COLS = BASE_GRID_COLS * SIMULATION_SCALE;
let GRID_ROWS = BASE_GRID_ROWS * SIMULATION_SCALE;
const MIN_STEPS_PER_FRAME = 1;
const MAX_STEPS_PER_FRAME = 12;
let stepsPerFrame = 6;

// Brush distances are measured in number of simulation cells.
const BRUSH_REFERENCE_COLS = BASE_GRID_COLS;
let BRUSH_SCALE = GRID_COLS / BRUSH_REFERENCE_COLS;
let BRUSH = createBrush();

function createBrush() {
  return {
    directionRadius: 24 * BRUSH_SCALE,
    widthRadius: 20 * BRUSH_SCALE,
    spacingMaxRadius: 62 * BRUSH_SCALE,
    spacingRadiusPerGap: 0.5,
    pathSampleStep: 3 * BRUSH_SCALE,
    widthSampleStep: 4 * BRUSH_SCALE,
    spacingGuideSamples: Math.round(24 * BRUSH_SCALE),
    minSpacingGap: 0.2 * BRUSH_SCALE,
    minValidGuideRatio: 0.5,
  };
}
const WIDTH_HOLD = {
  initialAmount: 0.04,
  growthPerSecond: 0.256,
};

// Approximate periods at diffusion scale 1, in grid cells.
const PATTERNS = {
  stripes: { feed: 0.034, kill: 0.059, period: 17 },
  spots: { feed: 0.032, kill: 0.063, period: 18 },
  coral: { feed: 0.0545, kill: 0.062, period: 18 },
};
const DIRECTIONS = {
  boundary: 'Draw a loop to add an area. Existing cells change pattern only where the loop overlaps them.',
  direction: 'Draw a curve for nearby stripes to follow.',
  width: 'Use the slider for overall width. Hold the mouse button or drag to increase local width; longer holds keep increasing it.',
  spacing: 'Draw two roughly parallel guides. Their gap sets the local stripe spacing.',
};

let canvas, stage, artboard, hint, toolButtons;
let simulation, patternBuffer, patternContext, patternPixels;
let tool = 'boundary';
let pattern = PATTERNS.stripes;
let running = true;
let showGuides = false;
let activeStroke, firstSpacingGuide;
let boundaries = [];
let directionGuides = [];
let spacingGuides = [];
let stripeWidth = 0.44;
let ink = '#ece9dc';
let paper = '#131413';
let inkRGB = [236, 233, 220];
let backgroundImage;
let imageOpacity = 0.65;
let imageRequest = 0;
let patternDirty = true;

function setup() {
  stage = document.getElementById('stage');
  artboard = document.getElementById('artboard');
  hint = document.getElementById('hint');
  toolButtons = document.querySelectorAll('[data-mode]');
  pixelDensity(1);
  const size = fitCanvas();
  canvas = createCanvas(size.w, size.h);
  canvas.parent(artboard);
  canvas.elt.setAttribute('aria-label', 'Reaction–diffusion drawing surface');
  frameRate(60);

  initializePatternBuffer();

  simulation = new ReactionDiffusion(GRID_COLS, GRID_ROWS);
  startExample();
  setupInterface();
  canvas.elt.addEventListener('pointerdown', beginStroke);
  canvas.elt.addEventListener('pointermove', extendStroke);
  canvas.elt.addEventListener('pointerup', finishStroke);
  canvas.elt.addEventListener('lostpointercapture', cancelStroke);
  canvas.elt.addEventListener('pointercancel', cancelStroke);
  new ResizeObserver(windowResized).observe(stage);
}

function startExample() {
  // A starting outline with a curved inlet, based on the shoreline reference.
  const shape = [
    [.98,.23], [.91,.15], [.81,.12], [.71,.15], [.61,.13], [.52,.09],
    [.40,.11], [.32,.20], [.30,.32], [.36,.39], [.48,.39], [.54,.45],
    [.51,.53], [.40,.57], [.30,.56], [.24,.61], [.22,.69], [.27,.76],
    [.38,.80], [.49,.77], [.57,.78], [.65,.87], [.76,.91], [.88,.84],
    [.94,.74], [.92,.63], [.96,.52], [.99,.40],
  ].map(([x, y]) => ({ x: x * GRID_COLS, y: y * GRID_ROWS }));
  boundaries = [smoothClosedOutline(shape)];
  simulation.addBoundary(boundaries[0], pattern);
  simulation.regrow();
  for (let step = 0; step < BASE_GRID_COLS; step++) simulation.step();
}

function smoothClosedOutline(points) {
  let result = points;
  for (let pass = 0; pass < 3; pass++) {
    result = result.flatMap((point, i) => {
      const next = result[(i + 1) % result.length];
      return [interpolatePoint(point, next, 0.25), interpolatePoint(point, next, 0.75)];
    });
  }
  return result;
}

function fitCanvas() {
  const scale = Math.min(stage.clientWidth / GRID_COLS, stage.clientHeight / GRID_ROWS);
  return { w: Math.max(1, Math.floor(GRID_COLS * scale)), h: Math.max(1, Math.floor(GRID_ROWS * scale)) };
}

function initializePatternBuffer() {
  patternBuffer = document.createElement('canvas');
  patternBuffer.width = GRID_COLS;
  patternBuffer.height = GRID_ROWS;
  patternContext = patternBuffer.getContext('2d');
  patternPixels = patternContext.createImageData(GRID_COLS, GRID_ROWS);
}

function resampleField(field, source, x, y, target) {
  const sourceX = (x + 0.5) * source.cols / target.cols - 0.5;
  const sourceY = (y + 0.5) * source.rows / target.rows - 0.5;
  const x0 = Math.max(0, Math.floor(sourceX));
  const y0 = Math.max(0, Math.floor(sourceY));
  const x1 = Math.min(source.cols - 1, x0 + 1);
  const y1 = Math.min(source.rows - 1, y0 + 1);
  const tx = Math.max(0, Math.min(1, sourceX - x0));
  const ty = Math.max(0, Math.min(1, sourceY - y0));
  const top = field[source.index(x0, y0)] * (1 - tx) + field[source.index(x1, y0)] * tx;
  const bottom = field[source.index(x0, y1)] * (1 - tx) + field[source.index(x1, y1)] * tx;
  return top * (1 - ty) + bottom * ty;
}

function resampleSimulation(source, target) {
  for (let y = 0; y < target.rows; y++) {
    const sourceY = Math.min(source.rows - 1, Math.floor((y + 0.5) * source.rows / target.rows));
    for (let x = 0; x < target.cols; x++) {
      const sourceX = Math.min(source.cols - 1, Math.floor((x + 0.5) * source.cols / target.cols));
      const sourceIndex = source.index(sourceX, sourceY);
      if (!source.region[sourceIndex]) continue;

      const targetIndex = target.index(x, y);
      target.region[targetIndex] = 1;
      target.a[targetIndex] = resampleField(source.a, source, x, y, target);
      target.b[targetIndex] = resampleField(source.b, source, x, y, target);
      target.nextA[targetIndex] = target.a[targetIndex];
      target.nextB[targetIndex] = target.b[targetIndex];
      target.diffusionScale[targetIndex] = source.diffusionScale[sourceIndex];
      target.directionX[targetIndex] = source.directionX[sourceIndex];
      target.directionY[targetIndex] = source.directionY[sourceIndex];
      target.widthOffset[targetIndex] = source.widthOffset[sourceIndex];
      target.feedRates[targetIndex] = source.feedRates[sourceIndex];
      target.killRates[targetIndex] = source.killRates[sourceIndex];
    }
  }
  target.rebuildDiffusion();
}

function scaleGuide(points, scaleX, scaleY) {
  return points.map((point) => ({ x: point.x * scaleX, y: point.y * scaleY }));
}

function changeSimulationScale(nextIndex) {
  const nextScale = RESOLUTION_SCALES[nextIndex];
  if (nextScale === undefined || nextIndex === simulationScaleIndex) return;
  if (activeStroke) cancelStroke({ pointerId: activeStroke.pointer });

  const previousCols = GRID_COLS;
  const previousRows = GRID_ROWS;
  const previousSimulation = simulation;
  simulationScaleIndex = nextIndex;
  SIMULATION_SCALE = nextScale;
  GRID_COLS = BASE_GRID_COLS * SIMULATION_SCALE;
  GRID_ROWS = BASE_GRID_ROWS * SIMULATION_SCALE;
  BRUSH_SCALE = GRID_COLS / BRUSH_REFERENCE_COLS;
  BRUSH = createBrush();

  const resizedSimulation = new ReactionDiffusion(GRID_COLS, GRID_ROWS);
  resampleSimulation(previousSimulation, resizedSimulation);
  simulation = resizedSimulation;

  const scaleX = GRID_COLS / previousCols;
  const scaleY = GRID_ROWS / previousRows;
  boundaries = boundaries.map((points) => scaleGuide(points, scaleX, scaleY));
  directionGuides = directionGuides.map((points) => scaleGuide(points, scaleX, scaleY));
  spacingGuides = spacingGuides.map((pair) => pair.map(
    (points) => scaleGuide(points, scaleX, scaleY),
  ));
  if (firstSpacingGuide) firstSpacingGuide = scaleGuide(firstSpacingGuide, scaleX, scaleY);

  initializePatternBuffer();
  const size = fitCanvas();
  resizeCanvas(size.w, size.h);
  patternDirty = true;
  updateResolutionControls();
  setHint(`Resolution changed to ${GRID_COLS} × ${GRID_ROWS}; drawing and guides preserved.`);
}

function windowResized() {
  const size = fitCanvas();
  if (width !== size.w || height !== size.h) resizeCanvas(size.w, size.h);
}

function draw() {
  if (activeStroke?.mode === 'width') paintWidth();
  if (running) {
    for (let i = 0; i < stepsPerFrame; i++) simulation.step();
    patternDirty = true;
  }
  if (patternDirty) renderPattern();
  drawArtwork(drawingContext, width, height);
  drawGuides(drawingContext);
}

function renderPattern() {
  const data = patternPixels.data;
  const { b, region, widthOffset, stride } = simulation;
  const [red, green, blue] = inkRGB;
  for (let y = 0; y < GRID_ROWS; y++) {
    let i = (y + 1) * stride + 1;
    let pixel = y * GRID_COLS * 4;
    for (let x = 0; x < GRID_COLS; x++, i++, pixel += 4) {
      // Map concentration to ink coverage. Width changes the cutoff, not the PDE.
      const localWidth = Math.max(0.15, stripeWidth + widthOffset[i]);
      const threshold = 0.36 - localWidth * 0.25;
      const coverage = Math.max(0, Math.min(1, (b[i] - threshold) / 0.06 + 0.5));
      data[pixel] = red;
      data[pixel + 1] = green;
      data[pixel + 2] = blue;
      data[pixel + 3] = region[i] ? 255 * coverage * coverage * (3 - 2 * coverage) : 0;
    }
  }
  patternContext.putImageData(patternPixels, 0, 0);
  patternDirty = false;
}

function drawArtwork(ctx, w, h) {
  ctx.save();
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  if (backgroundImage) {
    const scale = Math.max(w / backgroundImage.naturalWidth, h / backgroundImage.naturalHeight);
    const imageWidth = backgroundImage.naturalWidth * scale;
    const imageHeight = backgroundImage.naturalHeight * scale;
    ctx.globalAlpha = imageOpacity;
    ctx.drawImage(backgroundImage, (w - imageWidth) / 2, (h - imageHeight) / 2, imageWidth, imageHeight);
    ctx.globalAlpha = 1;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(patternBuffer, 0, 0, w, h);
  ctx.restore();
}

function drawGuides(ctx) {
  if (showGuides) {
    for (const points of boundaries) drawGuide(ctx, points, '#d4c7a6', true, [5, 5]);
    for (const points of directionGuides) drawGuide(ctx, points, '#ced6c2');
    for (const pair of spacingGuides) {
      for (const points of pair) drawGuide(ctx, points, '#d6b38e', false, [4, 4]);
    }
  }

  if (firstSpacingGuide) drawGuide(ctx, firstSpacingGuide, '#f0c99b', false, [4, 4]);
  if (activeStroke && activeStroke.mode !== 'width') {
    const closed = activeStroke.mode === 'boundary' && activeStroke.points.length > 2;
    drawGuide(ctx, activeStroke.points, '#f2e6cd', closed, closed ? [5, 5] : []);
  }
}

function drawGuide(ctx, points, color, closed = false, dash = []) {
  if (points.length < 2) return;
  const xScale = width / GRID_COLS;
  const yScale = height / GRID_ROWS;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x * xScale, points[0].y * yScale);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x * xScale, points[i].y * yScale);
  if (closed) ctx.closePath();
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#171713b3';
  ctx.stroke();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = color;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

// Pointer input stays tied to the artwork, even when its display size changes.
function gridPoint(event) {
  const rect = canvas.elt.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(GRID_COLS, (event.clientX - rect.left) * GRID_COLS / rect.width)),
    y: Math.max(0, Math.min(GRID_ROWS, (event.clientY - rect.top) * GRID_ROWS / rect.height)),
  };
}

function beginStroke(event) {
  if (event.button !== 0 || activeStroke) return;
  const point = gridPoint(event);
  const smoothing = new KalmanFilter2D(0.08, 0.12);
  smoothing.update(point.x, point.y);
  activeStroke = {
    pointer: event.pointerId,
    mode: tool,
    points: [point],
    smoothing,
    start: performance.now(),
    widthBaseline: tool === 'width' ? simulation.widthOffset.slice() : null,
  };
  canvas.elt.setPointerCapture(event.pointerId);
}

function extendStroke(event) {
  if (activeStroke?.pointer !== event.pointerId) return;
  const point = gridPoint(event);
  appendPoint(activeStroke.smoothing.update(point.x, point.y));
}

function appendPoint(point) {
  const points = activeStroke.points;
  const previous = points[points.length - 1];
  if (Math.hypot(point.x - previous.x, point.y - previous.y) >= 1) points.push(point);
}

function finishStroke(event) {
  if (activeStroke?.pointer !== event.pointerId) return;
  appendPoint(gridPoint(event));
  const { mode, points } = activeStroke;
  const length = pathLength(points);

  if (mode === 'boundary' && points.length >= 3 && length >= 12 && simulation.addBoundary(points, pattern)) {
    boundaries.push(points);
    setHint('Growth area added. New cells use the selected pattern; existing cells change only in the overlap.');
    patternDirty = true;
  } else if (mode === 'boundary') {
    setHint('Draw an outline with enough area for the pattern to grow.');
  } else if (mode === 'direction' && length >= 5) {
    applyDirection(points);
    directionGuides.push(points);
    setHint('Direction applied. Stripes will adjust as the simulation runs.');
  } else if (mode === 'width') {
    paintWidth();
    setHint('Local width applied. Longer holds create thicker strokes; there is no fixed size cap.');
  } else if (mode === 'spacing' && length >= 8) {
    finishSpacingGuide(points);
  } else {
    setHint('Draw a longer guide to apply this edit.');
  }

  activeStroke = null;
}

function cancelStroke(event) {
  if (activeStroke?.pointer !== event.pointerId) return;
  if (activeStroke.mode === 'width') {
    simulation.widthOffset.set(activeStroke.widthBaseline);
    patternDirty = true;
  }
  activeStroke = null;
}

function interpolatePoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function pathLength(points) {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return length;
}

function resamplePath(points, count) {
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) {
    const distance = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumulative.push(cumulative[i - 1] + distance);
  }
  const total = cumulative[cumulative.length - 1];
  if (total === 0) return [points[0]];

  const samples = [];
  let segment = 1;
  for (let i = 0; i < count; i++) {
    const target = total * i / (count - 1);
    while (segment < cumulative.length - 1 && cumulative[segment] < target) segment++;
    const span = cumulative[segment] - cumulative[segment - 1];
    const t = span > 0 ? (target - cumulative[segment - 1]) / span : 0;
    samples.push(interpolatePoint(points[segment - 1], points[segment], t));
  }
  return samples;
}

function brushAlongPath(points, radius) {
  const strength = new Float32Array(simulation.region.length);
  const directionX = new Float32Array(strength.length);
  const directionY = new Float32Array(strength.length);
  const sampleCount = Math.max(2, Math.ceil(pathLength(points) / BRUSH.pathSampleStep) + 1);
  const samples = resamplePath(points, sampleCount);

  for (let i = 0; i < samples.length; i++) {
    const before = samples[Math.max(0, i - 2)];
    const after = samples[Math.min(samples.length - 1, i + 2)];
    const angle = Math.atan2(after.y - before.y, after.x - before.x);
    const directionXAtSample = Math.cos(2 * angle);
    const directionYAtSample = Math.sin(2 * angle);
    simulation.paintCells(samples[i].x, samples[i].y, radius, (j, value) => {
      if (value <= strength[j]) return;
      strength[j] = value;
      directionX[j] = directionXAtSample;
      directionY[j] = directionYAtSample;
    });
  }
  return { strength, directionX, directionY };
}

function applyDirection(points) {
  const { strength, directionX, directionY } = brushAlongPath(points, BRUSH.directionRadius);
  for (let i = 0; i < strength.length; i++) {
    const influence = strength[i];
    if (!influence) continue;
    simulation.directionX[i] += (directionX[i] - simulation.directionX[i]) * influence;
    simulation.directionY[i] += (directionY[i] - simulation.directionY[i]) * influence;
  }
  simulation.rebuildDiffusion();
}

function paintWidth() {
  const { points, start, widthBaseline } = activeStroke;
  const held = Math.max(0, performance.now() - start);
  const amount = WIDTH_HOLD.initialAmount + held / 1000 * WIDTH_HOLD.growthPerSecond;
  // The strongest dab controls each cell, so pointer speed does not compound ink.
  const samples = points.length < 2 ? points : resamplePath(
    points,
    Math.max(2, Math.ceil(pathLength(points) / BRUSH.widthSampleStep) + 1),
  );
  for (const point of samples) {
    simulation.paintCells(point.x, point.y, BRUSH.widthRadius, (i, weight) => {
      simulation.widthOffset[i] = Math.max(
        simulation.widthOffset[i], widthBaseline[i] + amount * weight,
      );
    });
  }
  patternDirty = true;
}

function finishSpacingGuide(points) {
  if (!firstSpacingGuide) {
    firstSpacingGuide = points;
    setHint('First guide set. Draw the second roughly parallel to it.');
    return;
  }

  //find the distance between the midpoint of each stroke
  const firstGuide = resamplePath(firstSpacingGuide, BRUSH.spacingGuideSamples);
  const secondGuide = resamplePath(points, BRUSH.spacingGuideSamples);
  const lastSample = firstGuide.length - 1;
  const distanceBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const sameDirectionDistance = distanceBetween(firstGuide[0], secondGuide[0])
    + distanceBetween(firstGuide[lastSample], secondGuide[lastSample]);
  const oppositeDirectionDistance = distanceBetween(firstGuide[0], secondGuide[lastSample])
    + distanceBetween(firstGuide[lastSample], secondGuide[0]);
  if (oppositeDirectionDistance < sameDirectionDistance) secondGuide.reverse();

  const validGaps = [];
  let previousSide = 0;
  let guidesCross = false;
  for (let i = 1; i < lastSample; i++) {
    const tangentX = firstGuide[i + 1].x - firstGuide[i - 1].x;
    const tangentY = firstGuide[i + 1].y - firstGuide[i - 1].y;
    const tangentLength = Math.hypot(tangentX, tangentY);
    if (!tangentLength) continue;

    const secondTangentX = secondGuide[i + 1].x - secondGuide[i - 1].x;
    const secondTangentY = secondGuide[i + 1].y - secondGuide[i - 1].y;
    const tangentAlignment = (tangentX * secondTangentX + tangentY * secondTangentY)
      / (tangentLength * Math.hypot(secondTangentX, secondTangentY));
    if (tangentAlignment < 0.6 || !Number.isFinite(tangentAlignment)) continue;

    const gapX = secondGuide[i].x - firstGuide[i].x;
    const gapY = secondGuide[i].y - firstGuide[i].y;
    const signedGap = (tangentX * gapY - tangentY * gapX) / tangentLength;
    // Offset guides should mainly be separated across their tangent.
    if (Math.abs(signedGap) < Math.hypot(gapX, gapY) * 0.55) continue;
    if (Math.abs(signedGap) < BRUSH.minSpacingGap) continue;
    if (previousSide && Math.sign(signedGap) !== previousSide) guidesCross = true;
    previousSide = Math.sign(signedGap);
    validGaps.push(Math.abs(signedGap));
  }
  const minValidGaps = Math.ceil(
    (BRUSH.spacingGuideSamples - 2) * BRUSH.minValidGuideRatio,
  );
  if (validGaps.length < minValidGaps || guidesCross) {
    setHint('Draw the second guide alongside the first, without crossing it.');
    return;
  }

  validGaps.sort((a, b) => a - b);
  const medianGap = validGaps[Math.floor(validGaps.length / 2)];
  const requestedScale = (medianGap / pattern.period) ** 2;
  const diffusionScale = Math.max(0.22, Math.min(4, requestedScale));
  const centerLine = firstGuide.map((point, i) => interpolatePoint(point, secondGuide[i], 0.5));
  const brushRadius = Math.min(
    BRUSH.spacingMaxRadius,
    medianGap * BRUSH.spacingRadiusPerGap,
  );
  const { strength } = brushAlongPath(centerLine, brushRadius);

  for (let i = 0; i < strength.length; i++) {
    if (!strength[i]) continue;
    simulation.diffusionScale[i] += (diffusionScale - simulation.diffusionScale[i]) * strength[i];
  }
  simulation.rebuildDiffusion();
  spacingGuides.push([firstSpacingGuide, points]);
  firstSpacingGuide = null;
  const target = Math.round(pattern.period * Math.sqrt(diffusionScale) * width / GRID_COLS);
  setHint(diffusionScale === requestedScale
    ? `Spacing target about ${target} px. The pattern adjusts as it runs.`
    : `Guide gap is outside the range. Using a target of about ${target} px.`);
}

function setHint(message) {
  hint.textContent = message;
}

function selectTool(mode) {
  if (tool !== mode) firstSpacingGuide = null;
  tool = mode;
  toolButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  });
  setHint(firstSpacingGuide
    ? 'First guide set. Draw the second roughly parallel to it.'
    : DIRECTIONS[mode]);
}

function setupInterface() {
  setupDrawingTools();
  setupSimulationControls();
  setupResolutionControls();
  setupSpeedControls();
  setupAppearanceControls();
  setupBackgroundImageControls();
  setupKeyboardShortcuts();
}

function setupDrawingTools() {
  const guidesButton = document.getElementById('guides');

  toolButtons.forEach((button) => {
    button.addEventListener('click', () => selectTool(button.dataset.mode));
  });

  guidesButton.addEventListener('click', () => {
    showGuides = !showGuides;
    guidesButton.textContent = showGuides ? 'Hide guides' : 'Show guides';
    guidesButton.setAttribute('aria-pressed', String(showGuides));
  });
}

function setupSimulationControls() {
  const runButton = document.getElementById('run');
  const canvasStatus = document.getElementById('canvas-status');
  const runDot = document.getElementById('run-dot');

  runButton.addEventListener('click', () => {
    running = !running;
    runButton.textContent = running ? 'Pause' : 'Resume';
    runButton.setAttribute('aria-pressed', String(running));
    canvasStatus.textContent = running ? 'Simulation live' : 'Simulation paused';
    runDot.classList.toggle('paused', !running);
  });

  document.getElementById('regrow').addEventListener('click', () => {
    simulation.regrow();
    // Show visibly established seeds even when regrowing from a paused state.
    for (let step = 0; step < 75; step++) simulation.step();
    patternDirty = true;
    setHint(running ? 'Reseeded within the current boundary.' : 'Reseeded. Resume to watch the pattern grow.');
  });
  document.getElementById('reset-boundary').addEventListener('click', resetBoundary);
  document.getElementById('export').addEventListener('click', exportPattern);

  document.getElementById('preset').addEventListener('change', (event) => {
    pattern = PATTERNS[event.target.value];
    setHint('Preset selected. New cells and cells overlapped by a new boundary use it.');
  });
}

function setupResolutionControls() {
  document.getElementById('resolution-down').addEventListener('click', () => {
    changeSimulationScale(simulationScaleIndex - 1);
  });
  document.getElementById('resolution-up').addEventListener('click', () => {
    changeSimulationScale(simulationScaleIndex + 1);
  });
  updateResolutionControls();
}

function updateResolutionControls() {
  document.getElementById('resolution-value').textContent = `${SIMULATION_SCALE}x`;
  document.getElementById('resolution-dimensions').textContent = `${GRID_COLS} x ${GRID_ROWS}`;
  document.getElementById('resolution-down').disabled = simulationScaleIndex === 0;
  document.getElementById('resolution-up').disabled = simulationScaleIndex === RESOLUTION_SCALES.length - 1;
}

function setupSpeedControls() {
  document.getElementById('speed-down').addEventListener('click', () => {
    stepsPerFrame = Math.max(MIN_STEPS_PER_FRAME, stepsPerFrame - 1);
    updateSpeedControls();
  });
  document.getElementById('speed-up').addEventListener('click', () => {
    stepsPerFrame = Math.min(MAX_STEPS_PER_FRAME, stepsPerFrame + 1);
    updateSpeedControls();
  });
  updateSpeedControls();
}

function updateSpeedControls() {
  document.getElementById('speed-value').textContent = `${stepsPerFrame} steps/frame`;
  document.getElementById('speed-down').disabled = stepsPerFrame === MIN_STEPS_PER_FRAME;
  document.getElementById('speed-up').disabled = stepsPerFrame === MAX_STEPS_PER_FRAME;
}

function resetBoundary() {
  simulation.resetBoundary();
  boundaries = [];
  directionGuides = [];
  spacingGuides = [];
  firstSpacingGuide = null;
  activeStroke = null;
  patternDirty = true;
  setHint('Boundary reset. Draw a loop to add a growth area.');
}

function setupAppearanceControls() {
  const widthInput = document.getElementById('stripe-width');
  const widthValue = document.getElementById('width-value');
  const inkInput = document.getElementById('ink');
  const paperInput = document.getElementById('paper');

  widthInput.addEventListener('input', () => {
    stripeWidth = Number(widthInput.value) / 100;
    widthValue.value = widthInput.value + '%';
    patternDirty = true;
  });

  const updateColors = () => {
    ink = inkInput.value;
    paper = paperInput.value;
    inkRGB = [1, 3, 5].map((index) => parseInt(ink.slice(index, index + 2), 16));
    stage.style.backgroundColor = paper;
    patternDirty = true;
  };
  inkInput.addEventListener('input', updateColors);
  paperInput.addEventListener('input', updateColors);
  document.getElementById('invert').addEventListener('click', () => {
    const previousInk = inkInput.value;
    inkInput.value = paperInput.value;
    paperInput.value = previousInk;
    updateColors();
  });
}

function setupBackgroundImageControls() {
  const imageInput = document.getElementById('image-file');
  const imageOpacityWrap = document.getElementById('image-opacity-wrap');
  const imageOpacityInput = document.getElementById('image-opacity');
  const removeImageButton = document.getElementById('remove-image');

  document.getElementById('upload').addEventListener('click', () => imageInput.click());
  imageInput.addEventListener('change', async () => {
    const file = imageInput.files[0];
    if (!file) return;
    const request = ++imageRequest;
    const source = URL.createObjectURL(file);
    const uploadedImage = new Image();
    try {
      uploadedImage.src = source;
      await uploadedImage.decode();
      if (request !== imageRequest) return;
      backgroundImage = uploadedImage;
      imageOpacityWrap.hidden = false;
      removeImageButton.hidden = false;
    } catch {
      if (request === imageRequest) setHint('This image could not be opened. Try a PNG, JPEG, or WebP.');
    } finally {
      URL.revokeObjectURL(source);
      if (request === imageRequest) imageInput.value = '';
    }
  });
  imageOpacityInput.addEventListener('input', () => {
    imageOpacity = Number(imageOpacityInput.value) / 100;
  });
  removeImageButton.addEventListener('click', () => {
    imageRequest++;
    imageInput.value = '';
    backgroundImage = null;
    imageOpacityWrap.hidden = true;
    removeImageButton.hidden = true;
  });
}

function setupKeyboardShortcuts() {
  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat
      || event.target.matches?.('input, textarea, select, [contenteditable]')) return;
    const modes = Object.keys(DIRECTIONS);
    const mode = modes[Number(event.key) - 1];
    if (mode && !activeStroke) selectTool(mode);
    if (event.key === 'Escape' && firstSpacingGuide) {
      firstSpacingGuide = null;
      setHint(DIRECTIONS[tool]);
    }
  });
}

function exportPattern() {
  if (patternDirty) renderPattern();
  const output = document.createElement('canvas');
  output.width = GRID_COLS * 4;
  output.height = GRID_ROWS * 4;
  drawArtwork(output.getContext('2d'), output.width, output.height);
  output.toBlob((blob) => {
    if (!blob) {
      setHint('The PNG could not be exported.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'morphogenesis.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
