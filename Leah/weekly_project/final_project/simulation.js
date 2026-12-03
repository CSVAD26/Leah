// Gray–Scott reaction–diffusion model on a grid.
// this grid while the concentration buffers continue from their current state.
class ReactionDiffusion {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.stride = cols + 2; // One padded cell on each side of the stencil.
    const size = this.stride * (rows + 2);

    this.a = new Float32Array(size).fill(1);  //concentration of chemical A
    this.b = new Float32Array(size);          //concentration of chemical B
    this.nextA = new Float32Array(size).fill(1);
    this.nextB = new Float32Array(size);
    this.region = new Uint8Array(size);
    this.diffusionScale = new Float32Array(size).fill(0.5);
    this.directionX = new Float32Array(size);
    this.directionY = new Float32Array(size);
    this.widthOffset = new Float32Array(size);
    this.feedRates = new Float32Array(size);
    this.killRates = new Float32Array(size);

    // Each shared edge has one conductance, so diffusion is symmetric
    // even when direction and scale differ from one cell to the next.
    this.east = new Float32Array(size);
    this.south = new Float32Array(size);
    this.southEast = new Float32Array(size);
    this.southWest = new Float32Array(size);

    this.dt = 0.65;
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = cols;
    this.maskCanvas.height = rows;
    this.maskContext = this.maskCanvas.getContext('2d', { willReadFrequently: true });
  }

  index(x, y) {
    return (y + 1) * this.stride + x + 1;
  }

  addBoundary(points, selectedPattern) {
    const ctx = this.maskContext;
    ctx.clearRect(0, 0, this.cols, this.rows);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.fill('evenodd');

    const pixels = ctx.getImageData(0, 0, this.cols, this.rows).data;
    const opened = [];
    const newCells = new Uint8Array(this.region.length);
    const overlappedCells = [];
    const overlapRegion = new Uint8Array(this.region.length);
    let count = 0;
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (pixels[(y * this.cols + x) * 4 + 3] >= 128) count++;
      }
    }
    if (count < 20) return false;

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const i = this.index(x, y);
        const insideNewBoundary = pixels[(y * this.cols + x) * 4 + 3] >= 128;
        if (!insideNewBoundary) continue;
        if (this.region[i]) {
          overlappedCells.push(i);
          overlapRegion[i] = 1;
          this.feedRates[i] = selectedPattern.feed;
          this.killRates[i] = selectedPattern.kill;
          this.a[i] = 1;
          this.b[i] = 0;
          this.nextA[i] = 1;
          this.nextB[i] = 0;
          continue;
        }
        this.region[i] = 1;
        this.feedRates[i] = selectedPattern.feed;
        this.killRates[i] = selectedPattern.kill;
        opened.push(i);
        newCells[i] = 1;
      }
    }

    // Reseed only the intersection; other cells in connected regions keep their state.
    this.seedCells(overlappedCells, 2, overlapRegion);
    this.seedCells(opened, 1, newCells);
    this.rebuildDiffusion();
    return true;
  }

  resetBoundary() {
    this.region.fill(0);
    this.a.fill(1);
    this.b.fill(0);
    this.nextA.fill(1);
    this.nextB.fill(0);
    this.diffusionScale.fill(0.5);
    this.directionX.fill(0);
    this.directionY.fill(0);
    this.widthOffset.fill(0);
    this.feedRates.fill(0);
    this.killRates.fill(0);
    this.maskContext.clearRect(0, 0, this.cols, this.rows);
    this.rebuildDiffusion();
  }

  regrow() {
    this.a.fill(1);
    this.b.fill(0);
    this.nextA.fill(1);
    this.nextB.fill(0);
    const cells = [];
    for (let i = 0; i < this.region.length; i++) {
      if (this.region[i]) cells.push(i);
    }
    this.seedCells(cells, 2);
  }

  seedCells(cells, density, seedRegion = this.region) {
    if (!cells.length) return;
    const count = Math.max(1, Math.ceil(cells.length * density / 600));
    for (let n = 0; n < count; n++) {
      const i = cells[Math.floor(Math.random() * cells.length)];
      const x = i % this.stride - 1;
      const y = Math.floor(i / this.stride) - 1;
      const radius = 1.9 + Math.random() * 2.1;
      this.paintCells(x + 0.5, y + 0.5, radius, (j) => {
        if (!seedRegion[j]) return;
        this.a[j] = 0.49 + Math.random() * 0.05;
        this.b[j] = 0.26 + Math.random() * 0.06;
      });
    }
  }

  paintCells(x, y, radius, paint) {
    const minX = Math.max(0, Math.floor(x - radius));
    const maxX = Math.min(this.cols - 1, Math.ceil(x + radius));
    const minY = Math.max(0, Math.floor(y - radius));
    const maxY = Math.min(this.rows - 1, Math.ceil(y + radius));
    for (let row = minY; row <= maxY; row++) {
      for (let col = minX; col <= maxX; col++) {
        const distance = Math.hypot(col + 0.5 - x, row + 0.5 - y) / radius;
        if (distance >= 1) continue;
        const strength = (1 - distance) ** 2 * (1 + 2 * distance);
        paint(this.index(col, row), strength);
      }
    }
  }

  rebuildDiffusion() {
    const edges = [
      [1, 0.20, 1, 0, this.east],
      [this.stride, 0.20, -1, 0, this.south],
      [this.stride + 1, 0.05, 0, 1, this.southEast],
      [this.stride - 1, 0.05, 0, -1, this.southWest],
    ];
    let maxRate = 1;

    for (const [offset, weight, axisX, axisY, values] of edges) {
      values.fill(0);
      for (let i = this.stride + 1; i < this.region.length - this.stride; i++) {
        const j = i + offset;
        if (!this.region[i] || !this.region[j]) continue; // No flux across the outline.
        const scale = 0.5 * (this.diffusionScale[i] + this.diffusionScale[j]);
        // Doubled angles let opposite stroke directions describe the same axis.
        const alignment = (this.directionX[i] + this.directionX[j]) * axisX
          + (this.directionY[i] + this.directionY[j]) * axisY;
        values[i] = weight * scale * (1 + 0.425 * alignment);
      }
    }

    const stride = this.stride;
    for (let i = stride + 1; i < this.region.length - stride; i++) {
      if (!this.region[i]) continue;
      const total = this.east[i] + this.east[i - 1] + this.south[i] + this.south[i - stride]
        + this.southEast[i] + this.southEast[i - stride - 1]
        + this.southWest[i] + this.southWest[i - stride + 1];
      maxRate = Math.max(maxRate, total);
    }
    this.dt = Math.min(0.65, 0.85 / maxRate);
  }

  step() {
    const {
      a, b, nextA, nextB, region, stride, east, south, southEast, southWest,
      feedRates, killRates,
    } = this;
    const dt = this.dt;
    for (let i = stride + 1; i < region.length - stride; i++) {
      if (!region[i]) continue;
      const feed = feedRates[i];
      const drain = feed + killRates[i];

      const right = i + 1;
      const left = i - 1;
      const down = i + stride;
      const up = i - stride;
      const e = east[i], w = east[left];
      const s = south[i], n = south[up];
      const se = southEast[i], nw = southEast[up - 1];
      const sw = southWest[i], ne = southWest[up + 1];
      const sum = e + w + s + n + se + nw + sw + ne;

      const u = a[i], v = b[i];
      const lapA = e * a[right] + w * a[left] + s * a[down] + n * a[up]
        + se * a[down + 1] + nw * a[up - 1] + sw * a[down - 1] + ne * a[up + 1] - sum * u;
      const lapB = e * b[right] + w * b[left] + s * b[down] + n * b[up]
        + se * b[down + 1] + nw * b[up - 1] + sw * b[down - 1] + ne * b[up + 1] - sum * v;
      const reaction = u * v * v;

      nextA[i] = Math.max(0, Math.min(1, u + dt * (lapA - reaction + feed * (1 - u))));
      nextB[i] = Math.max(0, Math.min(1, v + dt * (0.5 * lapB + reaction - drain * v)));
    }
    this.a = nextA;
    this.b = nextB;
    this.nextA = a;
    this.nextB = b;
  }
}
