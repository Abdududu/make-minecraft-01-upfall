// Every tuning number of UPFALL, and the blocks themselves, in one place: the geometry of the sky
// island, the palette of its two faces, the wayfarer's body and the way their private gravity turns.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** The drawing surface, in pixels; the canvas scales to fit the window. */
export const VIEW = { width: 1280, height: 720 };
/** One block on screen, in pixels. */
export const TILE = 26;

/** The island lives in a 120 by 60 block world: open sky above it and deep sky below it. */
export const WORLD = { width: 120, height: 60 };

/** How many sky-gems hide in the island's inverted underside. */
export const GEMS = 6;
/** How often an unsupported sand block drops one cell. */
export const SAND_FALL_EVERY = 0.14;
/** The shortest gap between two gravity flips, in seconds. */
export const FLIP_COOLDOWN = 0.28;
/** How often a held mouse button mines or builds, in seconds. */
export const HAND_EVERY = 0.13;

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAVES = 5;
export const DARKSTONE = 6;
export const CRYSTAL = 7;
export const SKYGEM = 8;
export const SAND = 9;
export const CLOUD = 10;

/**
 * Each block: its original name, its colour, whether it stops the wayfarer, whether it is loose
 * (sand), and what it leaves in the pack when mined (AIR for nothing).
 */
export const BLOCKS = [
  { name: 'Air', color: null, solid: false, loose: false, drop: AIR },
  { name: 'Verdant', color: '#5fb45d', solid: true, loose: false, drop: DIRT },
  { name: 'Loam', color: '#9a6a46', solid: true, loose: false, drop: DIRT },
  { name: 'Slate', color: '#75808e', solid: true, loose: false, drop: STONE },
  { name: 'Timber', color: '#81553b', solid: true, loose: false, drop: WOOD },
  { name: 'Canopy', color: '#3f9660', solid: true, loose: false, drop: AIR },
  { name: 'Umbra', color: '#353150', solid: true, loose: false, drop: STONE },
  { name: 'Glimmerstone', color: '#7361cf', solid: true, loose: false, drop: STONE },
  { name: 'Sky-gem', color: '#48e7c2', solid: true, loose: false, drop: AIR },
  { name: 'Dune', color: '#e2ca86', solid: true, loose: true, drop: SAND },
  { name: 'Cloudstone', color: '#eef7ff', solid: true, loose: false, drop: CLOUD },
];

/** What the wayfarer digs into their pack, keyed by block id. */
export const DROPS = (() => {
  const drops = {};
  BLOCKS.forEach((block, id) => {
    if (block.drop !== AIR) drops[id] = block.drop;
  });
  return drops;
})();

/** The hotbar, keys 1 to 5: build with what you mine, or with a cloud you carried up. */
export const HOTBAR = [DIRT, STONE, WOOD, SAND, CLOUD];

/** The blocks the wayfarer starts with. Sky-gems must be mined, never placed. */
export const START_CARRIED = { [DIRT]: 12, [STONE]: 0, [WOOD]: 0, [SAND]: 3, [CLOUD]: 8 };

/** The wayfarer: a small body with its own idea of down. */
export const PLAYER = {
  width: 0.72,
  height: 1.55,
  speed: 6.4,
  jump: 11.6,
  gravity: 30,
  maxFall: 27,
  bounce: 18.5,
  reach: 5,
};

/** Where the best fall is kept (local only; the game never reaches the network). */
export const BEST_KEY = 'upfall-best';
