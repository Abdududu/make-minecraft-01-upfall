// The block world: one floating island 120 by 60 blocks, grown from a seed. Its top face is the
// usual way up (verdant, loam, slate, timber and canopy); its underside is the island turned over
// (umbra stone at the very bottom, then glimmerstone, with sky-gems buried in the seam). This file
// generates that grid, keeps it, answers reads, mines and places blocks, drops loose sand, and
// scatters the cloudstone platforms that throw the wayfarer back into the sky.
import {
  AIR, BLOCKS, CLOUD, CRYSTAL, DARKSTONE, DIRT, GEMS, GRASS, LEAVES, SAND,
  SAND_FALL_EVERY, SKYGEM, STONE, WOOD, WORLD,
} from './config.js';

/** Mulberry32: one seed, one island, every time. */
export function createRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
const insideWorld = (x, y) => x >= 0 && y >= 0 && x < WORLD.width && y < WORLD.height;

export function createWorld(seed) {
  const width = WORLD.width;
  const height = WORLD.height;
  const cells = new Uint8Array(width * height);
  const state = {
    seed,
    gems: [],
    top: new Int16Array(width).fill(-1),
    bottom: new Int16Array(width).fill(-1),
    fallClock: 0,
    spawnX: Math.floor(width / 2),
    clouds: 0,
  };
  let random = createRandom(seed);

  const index = (x, y) => y * width + x;
  const inside = (x, y) => insideWorld(x, y);
  const get = (x, y) => (inside(x, y) ? cells[index(x, y)] : AIR);
  const set = (x, y, id) => {
    if (inside(x, y)) cells[index(x, y)] = id;
  };
  const solid = (x, y) => BLOCKS[get(x, y)].solid;

  /** The seed's own island: a lens of stone under a meadow, its bottom face inverted. */
  function carveIsland() {
    const cx = width / 2;
    const cy = 30.5;
    const halfW = 55.4;
    const halfH = 15.1;
    const phase = [random() * 6.283, random() * 6.283, random() * 6.283, random() * 6.283, random() * 6.283];
    state.top.fill(-1);
    state.bottom.fill(-1);

    for (let x = 0; x < width; x += 1) {
      const nx = (x + 0.5 - cx) / halfW;
      if (Math.abs(nx) >= 0.997) continue;
      const span = halfH * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(nx), 2.7)), 0.62);
      if (span < 2.1) continue;
      const topWobble = 1.4 * Math.sin(x * 0.21 + phase[0]) + 0.9 * Math.sin(x * 0.53 + phase[1]) + 1.1 * Math.sin(x * 0.067 + phase[2]);
      const bottomWobble = 1.1 * Math.sin(x * 0.17 + phase[3]) + 0.7 * Math.sin(x * 0.41 + phase[4]);
      const top = clamp(Math.round(cy - span + topWobble), 3, height - 12);
      const bottom = clamp(Math.round(cy + span + bottomWobble), top + 6, height - 2);
      state.top[x] = top;
      state.bottom[x] = bottom;

      for (let y = top; y <= bottom; y += 1) {
        const fromTop = y - top;
        const fromBottom = bottom - y;
        let id = STONE;
        if (fromTop === 0) id = GRASS;
        else if (fromTop <= 3) id = DIRT;
        else if (fromBottom <= 1) id = DARKSTONE;
        else if (fromBottom <= 4) id = random() < 0.74 ? CRYSTAL : DARKSTONE;
        else if (fromBottom <= 7) id = random() < 0.18 ? CRYSTAL : STONE;
        else if (random() < 0.015) id = CRYSTAL;
        // A few umbra veins run up into the slate so the inversion reads from the side.
        if (id === STONE && random() < 0.006) id = DARKSTONE;
        cells[index(x, y)] = id;
      }
    }
  }

  /** Sun-warmed dunes caught on the meadow; they fall when the ground under them is opened. */
  function scatterSand() {
    for (let patch = 0; patch < 7; patch += 1) {
      const sx = 8 + Math.floor(random() * (width - 18));
      if (state.top[sx] < 0) continue;
      const run = 2 + Math.floor(random() * 3);
      const base = state.top[sx];
      for (let x = sx; x < sx + run && x < width - 4; x += 1) {
        if (state.top[x] < 0 || Math.abs(state.top[x] - base) > 1) continue;
        for (let d = 0; d < 3; d += 1) set(x, base + d, SAND);
      }
    }
  }

  /** Timber and canopy on the meadow; the spawn clearing stays open. */
  function growTrees() {
    const trunks = [];
    for (let attempt = 0; attempt < 80 && trunks.length < 10; attempt += 1) {
      const x = 7 + Math.floor(random() * (width - 14));
      const top = state.top[x];
      if (top < 4 || state.bottom[x] < 0) continue;
      if (get(x, top) !== GRASS) continue;
      if (Math.abs(x - state.spawnX) < 7) continue;
      if (trunks.some((tx) => Math.abs(tx - x) < 8)) continue;
      const trunk = 3 + Math.floor(random() * 3);
      for (let i = 1; i <= trunk; i += 1) if (get(x, top - i) === AIR) set(x, top - i, WOOD);
      const crownY = top - trunk;
      for (let dy = -3; dy <= 2; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          const round = (dx * dx) / 9 + (dy * dy) / 7;
          if (round > 1.15) continue;
          if (get(x + dx, crownY + dy) === AIR) set(x + dx, crownY + dy, LEAVES);
        }
      }
      trunks.push(x);
    }
  }

  /** Six sky-gems spaced across the seam where the inverted underside meets the stone. */
  function buryGems() {
    state.gems.length = 0;
    let guard = 0;
    while (state.gems.length < GEMS && guard < 240) {
      guard += 1;
      const slot = state.gems.length;
      const target = Math.round(12 + ((slot + 0.5) * (width - 24)) / GEMS);
      const x = clamp(target + Math.round((random() - 0.5) * 9), 6, width - 7);
      const top = state.top[x];
      const bottom = state.bottom[x];
      if (top < 0 || bottom < 0 || bottom - top < 10) continue;
      const y = bottom - 2 - Math.floor(random() * 3);
      if (get(x, y) === SKYGEM || get(x, y) === AIR) continue;
      set(x, y, SKYGEM);
      state.gems.push([x, y]);
    }
  }

  /** Cloudstone shelves above and below the island: the only footholds in open sky. */
  function scatterClouds() {
    state.clouds = 0;
    for (let bank = 0; bank < 10; bank += 1) {
      const x = 5 + Math.floor(random() * (width - 14));
      const run = 3 + Math.floor(random() * 4);
      const above = bank % 2 === 0;
      const y = above ? 3 + Math.floor(random() * 8) : height - 13 + Math.floor(random() * 10);
      for (let k = 0; k < run; k += 1) {
        if (get(x + k, y) === AIR) {
          set(x + k, y, CLOUD);
          state.clouds += 1;
        }
      }
      if (random() < 0.35) {
        for (let k = 1; k < run - 1; k += 1) {
          if (get(x + k, y + 1) === AIR) {
            set(x + k, y + 1, CLOUD);
            state.clouds += 1;
          }
        }
      }
    }
  }

  function generate() {
    random = createRandom(seed);
    cells.fill(AIR);
    state.fallClock = 0;
    state.spawnX = Math.floor(width / 2);
    carveIsland();
    scatterSand();
    growTrees();
    buryGems();
    scatterClouds();
    // A guaranteed cloud shelf below the spawn: dig through, fall, and it throws you back up
    // beside the island's underside instead of letting the deep sky take you.
    const under = state.bottom[state.spawnX];
    if (under > 0) {
      for (let k = -3; k <= 3; k += 1) {
        if (get(state.spawnX + k, under + 6) === AIR) set(state.spawnX + k, under + 6, CLOUD);
      }
    }
    // A small level shelf at the spawn so a run starts on its feet.
    const sx = state.spawnX;
    const top = topAt(sx);
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dy = 1; dy <= 4; dy += 1) {
        if (get(sx + dx, top - dy) !== CLOUD) set(sx + dx, top - dy, AIR);
      }
      if (state.top[sx + dx] >= 0 && get(sx + dx, top - 1) === AIR) state.top[sx + dx] = top - 1;
    }
  }

  /** Dig a block; returns the block id removed (AIR when nothing could be dug). */
  function dig(x, y) {
    if (!inside(x, y)) return AIR;
    const id = get(x, y);
    if (id === AIR) return AIR;
    set(x, y, AIR);
    return id;
  }

  /** Place a block in an empty cell; false when the cell is taken or outside the world. */
  function place(x, y, id) {
    if (!inside(x, y) || id === AIR || get(x, y) !== AIR) return false;
    set(x, y, id);
    return true;
  }

  /** Loose sand drops one cell wherever nothing solid holds it up. Returns how many fell. */
  function settleSand(dt) {
    state.fallClock += dt;
    if (state.fallClock < SAND_FALL_EVERY) return 0;
    state.fallClock -= SAND_FALL_EVERY;
    let fell = 0;
    for (let y = height - 2; y >= 0; y -= 1) {
      for (let x = 0; x < width; x += 1) {
        if (get(x, y) !== SAND) continue;
        if (get(x, y + 1) === AIR) {
          set(x, y, AIR);
          set(x, y + 1, SAND);
          fell += 1;
        }
      }
    }
    return fell;
  }

  /** The first solid, walkable block from the sky down (clouds are stood on separately). */
  function topAt(x) {
    for (let y = 0; y < height; y += 1) {
      const id = get(x, y);
      if (id !== AIR && id !== CLOUD && BLOCKS[id].solid) return y;
    }
    return height - 1;
  }

  /** The first ground block from the sky down: meadow, earth or stone, never a tree or a cloud. */
  function groundAt(x) {
    for (let y = 0; y < height; y += 1) {
      const id = get(x, y);
      if (id === GRASS || id === DIRT || id === STONE || id === SAND || id === DARKSTONE || id === CRYSTAL || id === SKYGEM) return y;
    }
    return height - 1;
  }

  /** The first solid, walkable block from the deep sky up; clouds are not the underside. */
  function bottomAt(x) {
    for (let y = height - 1; y >= 0; y -= 1) {
      const id = get(x, y);
      if (id !== AIR && id !== CLOUD && BLOCKS[id].solid) return y;
    }
    return 0;
  }

  generate();

  return {
    width,
    height,
    cells,
    state,
    get,
    set,
    solid,
    inside,
    dig,
    place,
    settleSand,
    topAt,
    bottomAt,
    groundAt,
    generate,
    regenerate: generate,
    get spawnX() {
      return state.spawnX;
    },
  };
}
