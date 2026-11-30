export const NO_LAKE = -Infinity;

const OUTLET = -1;
const OUTSIDE = -1;
const NEIGHBOUR_X = [-1, 0, 1, -1, 1, -1, 0, 1];
const NEIGHBOUR_Y = [-1, -1, -1, 0, 0, 1, 1, 1];
const NEIGHBOUR_COUNT = NEIGHBOUR_X.length;
const NEIGHBOUR_DISTANCE = NEIGHBOUR_X.map((dx, k) => Math.hypot(dx, NEIGHBOUR_Y[k]));

export interface DrainageRouting {
  heights: Float32Array;
  spillLevel: Float32Array;
  receiver: Int32Array;
  rank: Uint32Array;
  downhillOrder: Uint32Array;
}

export function routeDrainage(
  heights: Float32Array,
  size: number,
  isOutlet: (cell: number) => boolean,
): DrainageRouting {
  const cellCount = size * size;
  const receiver = new Int32Array(cellCount).fill(OUTLET);
  const spillLevel = new Float32Array(cellCount);
  const rank = new Uint32Array(cellCount);
  const visited = new Uint8Array(cellCount);
  const queue = new LowestCellQueue(heights, cellCount);
  const uphillOrder = new Uint32Array(cellCount);

  for (let cell = 0; cell < cellCount; cell++) {
    if (isBorder(cell, size) || isOutlet(cell)) {
      visited[cell] = 1;
      queue.push(cell);
    }
  }

  for (let processed = 0; queue.length > 0; processed++) {
    const cell = queue.pop();
    rank[cell] = processed;
    uphillOrder[processed] = cell;
    spillLevel[cell] =
      receiver[cell] === OUTLET
        ? heights[cell]
        : Math.max(heights[cell], spillLevel[receiver[cell]]);

    const x = cell % size;
    const y = (cell - x) / size;
    for (let k = 0; k < NEIGHBOUR_COUNT; k++) {
      const neighbour = neighbourOf(x, y, k, size);
      if (neighbour !== OUTSIDE && !visited[neighbour]) {
        visited[neighbour] = 1;
        receiver[neighbour] = cell;
        queue.push(neighbour);
      }
    }
  }

  return { heights, spillLevel, receiver, rank, downhillOrder: uphillOrder.reverse() };
}

export function accumulateFlow(
  routing: DrainageRouting,
  size: number,
  convergence: number,
  channelFlow: number,
) {
  const { receiver, downhillOrder } = routing;
  const flow = new Float32Array(size * size).fill(1);
  const neighbours = new Int32Array(NEIGHBOUR_COUNT);
  const weights = new Float64Array(NEIGHBOUR_COUNT);

  for (const cell of downhillOrder) {
    if (receiver[cell] === OUTLET) {
      continue;
    }
    const total = weighDownstreamNeighbours(routing, cell, size, convergence, neighbours, weights);
    if (total === 0) {
      flow[receiver[cell]] += flow[cell];
    } else if (flow[cell] >= channelFlow) {
      flow[neighbours[steepestOf(weights)]] += flow[cell];
    } else {
      for (let k = 0; k < NEIGHBOUR_COUNT; k++) {
        if (weights[k] > 0) {
          flow[neighbours[k]] += (flow[cell] * weights[k]) / total;
        }
      }
    }
  }

  return flow;
}

export function findLakes(
  { heights, spillLevel }: DrainageRouting,
  size: number,
  minDepth: number,
  minCells: number,
  maxCells: number,
) {
  const cellCount = size * size;
  const lakeLevels = new Float32Array(cellCount).fill(NO_LAKE);
  const visited = new Uint8Array(cellCount);
  const basin = new Uint32Array(cellCount);
  const isSubmerged = (cell: number) => spillLevel[cell] > heights[cell];

  for (let start = 0; start < cellCount; start++) {
    if (visited[start] || !isSubmerged(start)) {
      continue;
    }
    const members = basin.subarray(0, collectBasin(start, size, isSubmerged, visited, basin));
    const deepest = members.reduce(
      (depth, cell) => Math.max(depth, spillLevel[cell] - heights[cell]),
      0,
    );
    if (members.length >= minCells && members.length <= maxCells && deepest >= minDepth) {
      members.forEach((cell) => (lakeLevels[cell] = spillLevel[cell]));
    }
  }

  return lakeLevels;
}

function weighDownstreamNeighbours(
  { heights, rank }: DrainageRouting,
  cell: number,
  size: number,
  convergence: number,
  neighbours: Int32Array,
  weights: Float64Array,
) {
  const x = cell % size;
  const y = (cell - x) / size;
  let total = 0;
  for (let k = 0; k < NEIGHBOUR_COUNT; k++) {
    const neighbour = neighbourOf(x, y, k, size);
    const isDownstream = neighbour !== OUTSIDE && rank[neighbour] < rank[cell];
    const drop = isDownstream ? (heights[cell] - heights[neighbour]) / NEIGHBOUR_DISTANCE[k] : 0;
    neighbours[k] = neighbour;
    weights[k] = drop > 0 ? drop ** convergence : 0;
    total += weights[k];
  }
  return total;
}

function steepestOf(weights: Float64Array) {
  let steepest = 0;
  for (let k = 1; k < weights.length; k++) {
    if (weights[k] > weights[steepest]) {
      steepest = k;
    }
  }
  return steepest;
}

function collectBasin(
  start: number,
  size: number,
  isSubmerged: (cell: number) => boolean,
  visited: Uint8Array,
  basin: Uint32Array,
) {
  visited[start] = 1;
  basin[0] = start;
  let count = 1;
  for (let next = 0; next < count; next++) {
    const x = basin[next] % size;
    const y = (basin[next] - x) / size;
    for (let k = 0; k < NEIGHBOUR_COUNT; k++) {
      const neighbour = neighbourOf(x, y, k, size);
      if (neighbour !== OUTSIDE && !visited[neighbour] && isSubmerged(neighbour)) {
        visited[neighbour] = 1;
        basin[count++] = neighbour;
      }
    }
  }
  return count;
}

function neighbourOf(x: number, y: number, k: number, size: number) {
  const nx = x + NEIGHBOUR_X[k];
  const ny = y + NEIGHBOUR_Y[k];
  return nx >= 0 && ny >= 0 && nx < size && ny < size ? nx + ny * size : OUTSIDE;
}

function isBorder(cell: number, size: number) {
  const x = cell % size;
  const y = (cell - x) / size;
  return x === 0 || y === 0 || x === size - 1 || y === size - 1;
}

class LowestCellQueue {
  length = 0;
  private readonly cells: Uint32Array;

  constructor(
    private readonly heights: Float32Array,
    capacity: number,
  ) {
    this.cells = new Uint32Array(capacity);
  }

  push(cell: number) {
    let index = this.length++;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.heightAt(parent) <= this.heights[cell]) {
        break;
      }
      this.cells[index] = this.cells[parent];
      index = parent;
    }
    this.cells[index] = cell;
  }

  pop() {
    const lowest = this.cells[0];
    const last = this.cells[--this.length];
    let index = 0;
    let child = 1;
    while (child < this.length) {
      if (child + 1 < this.length && this.heightAt(child + 1) < this.heightAt(child)) {
        child++;
      }
      if (this.heights[last] <= this.heightAt(child)) {
        break;
      }
      this.cells[index] = this.cells[child];
      index = child;
      child = index * 2 + 1;
    }
    this.cells[index] = last;
    return lowest;
  }

  private heightAt(index: number) {
    return this.heights[this.cells[index]];
  }
}
