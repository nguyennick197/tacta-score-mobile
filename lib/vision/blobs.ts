/** A connected group of bright pixels. */
export interface Blob {
  /** Index of its first pixel in reading order. */
  first: number;
  area: number;
  /** Bounding box, all inclusive. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Sums over all pixels, for the centre and the shape. */
  sx: number;
  sy: number;
  sxx: number;
  syy: number;
  sxy: number;
}

/**
 * Groups touching pixels that are at least `threshold`. Works on horizontal runs
 * of pixels and joins them row by row, which is far cheaper than visiting every
 * pixel's neighbours.
 */
export function findBlobs(
  values: Uint8Array,
  width: number,
  height: number,
  threshold: number,
  minArea: number,
  maxArea: number,
): Blob[] {
  const blobs: Blob[] = [];
  // Blobs that turn out to touch are merged by union-find.
  const parent: number[] = [];
  const find = (a: number) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };

  // Runs as flat [start, end, label] triples for the previous and current row.
  let prev: number[] = [];
  let cur: number[] = [];
  for (let y = 0; y < height; y++) {
    cur.length = 0;
    let pi = 0;
    const row = y * width;
    let x = 0;
    while (x < width) {
      while (x < width && values[row + x] < threshold) x++;
      if (x >= width) break;
      const start = x;
      while (x < width && values[row + x] >= threshold) x++;
      const end = x; // exclusive

      let label = -1;
      while (pi < prev.length && prev[pi + 1] <= start) pi += 3;
      for (let k = pi; k < prev.length && prev[k] < end; k += 3) {
        const other = find(prev[k + 2]);
        if (label < 0) label = other;
        else if (other !== label) {
          parent[other] = label;
          merge(blobs[label], blobs[other]);
        }
      }
      if (label < 0) {
        label = parent.length;
        parent.push(label);
        blobs.push({ first: row + start, area: 0, x0: start, y0: y, x1: start, y1: y, sx: 0, sy: 0, sxx: 0, syy: 0, sxy: 0 });
      }
      addRun(blobs[label], start, end, y);
      cur.push(start, end, label);
    }
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  return blobs.filter((b, i) => parent[i] === i && b.area >= minArea && b.area <= maxArea);
}

function addRun(b: Blob, start: number, end: number, y: number) {
  const n = end - start;
  const sumX = ((start + end - 1) * n) / 2;
  const mean = sumX / n;
  b.area += n;
  b.sx += sumX;
  b.sy += y * n;
  b.sxx += n * mean * mean + (n * (n * n - 1)) / 12;
  b.syy += y * y * n;
  b.sxy += sumX * y;
  if (start < b.x0) b.x0 = start;
  if (end - 1 > b.x1) b.x1 = end - 1;
  b.y1 = y;
}

function merge(into: Blob, b: Blob) {
  if (b.first < into.first) into.first = b.first;
  into.area += b.area;
  into.sx += b.sx;
  into.sy += b.sy;
  into.sxx += b.sxx;
  into.syy += b.syy;
  into.sxy += b.sxy;
  if (b.x0 < into.x0) into.x0 = b.x0;
  if (b.x1 > into.x1) into.x1 = b.x1;
  if (b.y0 < into.y0) into.y0 = b.y0;
  if (b.y1 > into.y1) into.y1 = b.y1;
}

/** Calls `visit` with the index of every pixel in a blob found at `threshold`. */
export function forEachPixel(
  values: Uint8Array,
  width: number,
  threshold: number,
  { first, x0, y0, x1, y1 }: Blob,
  visit: (index: number) => void,
) {
  const columns = x1 - x0 + 1;
  const seen = new Uint8Array(columns * (y1 - y0 + 1));
  const stack: number[] = [];
  const reach = (x: number, y: number) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return;
    const at = (y - y0) * columns + x - x0;
    if (seen[at] || values[y * width + x] < threshold) return;
    seen[at] = 1;
    stack.push(x, y);
  };
  reach(first % width, Math.floor(first / width));
  while (stack.length) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    visit(y * width + x);
    reach(x - 1, y);
    reach(x + 1, y);
    reach(x, y - 1);
    reach(x, y + 1);
  }
}
