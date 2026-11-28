// UPFALL's one loop and its rules. The wayfarer carries their own gravity: press F and their
// "down" flips, so the island's inverted underside becomes a floor and the sky becomes a pit. They
// mine sky-gems from that underside, build with what they mine, and bounce on cloudstone whenever
// the sky catches them. Fixed 1/60 s steps; drawing lives in render.js.
//
// ?seed=N fixes the island. ?shot=title|play|upfall|win stages that scene, paints it twice and sets
// window.__shotReady for a real screenshot of the game's own code.
import {
  AIR, BEST_KEY, BLOCKS, CLOUD, DIRT, DROPS, FLIP_COOLDOWN, GEMS, HAND_EVERY, HOTBAR, MODE_LOST,
  MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON, PLAYER, SKYGEM, START_CARRIED, STEP, TILE, VIEW,
} from './config.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';

const ACTION_CONFIRM = 1;
const ACTION_PAUSE = 2;
const ACTION_FLIP = 4;
const MAX_STEPS = 5;
const MAX_PARTICLES = 260;

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
const epsilon = 1e-4;

function createGame(seed) {
  const world = createWorld(seed);
  const player = {
    body: {
      x: 0, y: 0, vx: 0, vy: 0, onGround: false, facing: 1,
      gravityDir: 1, flipTimer: 0, walk: 0, squash: 0,
    },
  };
  const run = {
    mode: MODE_TITLE,
    time: 0,
    gems: 0,
    slot: 0,
    carried: { ...START_CARRIED },
    dug: 0,
    placed: 0,
    flips: 0,
    message: '',
    messageTimer: 0,
    handClock: 0,
    seed,
  };
  const camera = { x: 0, y: 0, zoom: 1 };
  const particles = [];
  let flipRequested = false;
  const game = { world, player, run, camera, particles, clock: 0 };

  const body = player.body;

  function spawn() {
    const x = world.spawnX;
    const y = world.groundAt(x);
    body.x = x + 0.5 - PLAYER.width / 2;
    body.y = y - PLAYER.height - 0.001;
    body.vx = 0;
    body.vy = 0;
    body.onGround = true;
    body.facing = 1;
    body.gravityDir = 1;
    body.flipTimer = 0;
    body.walk = 0;
    body.squash = 0;
  }

  function clampCamera() {
    const viewW = VIEW.width / camera.zoom;
    const viewH = VIEW.height / camera.zoom;
    camera.x = clamp(camera.x, 0, Math.max(0, world.width * TILE - viewW));
    camera.y = clamp(camera.y, 0, Math.max(0, world.height * TILE - viewH));
  }

  function focusOn(wx, wy) {
    camera.x = wx * TILE - VIEW.width / (2 * camera.zoom);
    camera.y = wy * TILE - VIEW.height / (2 * camera.zoom);
    clampCamera();
  }

  function follow(rate) {
    const targetX = (body.x + PLAYER.width / 2) * TILE - VIEW.width / (2 * camera.zoom);
    const targetY = (body.y + PLAYER.height / 2) * TILE - VIEW.height / (2 * camera.zoom);
    camera.x += (targetX - camera.x) * rate;
    camera.y += (targetY - camera.y) * rate;
    clampCamera();
  }

  function reset() {
    world.regenerate();
    Object.assign(run, {
      mode: MODE_TITLE, time: 0, gems: 0, slot: 0, carried: { ...START_CARRIED },
      dug: 0, placed: 0, flips: 0, message: '', messageTimer: 0, handClock: 0,
    });
    game.clock = 0;
    particles.length = 0;
    camera.zoom = 1;
    flipRequested = false;
    spawn();
    focusOn(body.x + PLAYER.width / 2, body.y + PLAYER.height / 2);
  }

  function say(text, seconds = 1.6) {
    run.message = text;
    run.messageTimer = seconds;
  }

  function addParticle(wx, wy, vx, vy, life, color, size, kind = 'dust') {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({ x: wx, y: wy, vx, vy, life, maxLife: life, color, size, kind });
  }

  function burst(wx, wy, color, count, speed = 6, size = 2.2, life = 0.8, kind = 'dust') {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const power = speed * (0.3 + Math.random() * 0.7);
      addParticle(
        wx, wy, Math.cos(angle) * power, Math.sin(angle) * power,
        life * (0.5 + Math.random() * 0.5), color, size * (0.5 + Math.random()), kind,
      );
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'spark') {
        p.vx *= 0.98;
        p.vy = p.vy * 0.98 + 2.5 * dt;
      } else {
        p.vy += 14 * dt;
        p.vx *= 0.985;
      }
    }
  }

  function cellAt(px, py) {
    return {
      x: Math.floor((px / camera.zoom + camera.x) / TILE),
      y: Math.floor((py / camera.zoom + camera.y) / TILE),
    };
  }

  function reaches(cx, cy) {
    const mx = body.x + PLAYER.width / 2;
    const my = body.y + PLAYER.height / 2;
    return Math.hypot(cx + 0.5 - mx, cy + 0.5 - my) <= PLAYER.reach;
  }

  function overlapsBody(cx, cy) {
    return cx + 1 > body.x && cx < body.x + PLAYER.width && cy + 1 > body.y && cy < body.y + PLAYER.height;
  }

  function win() {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_WON;
    run.message = '';
    const wx = body.x + PLAYER.width / 2;
    const wy = body.y + PLAYER.height / 2;
    burst(wx, wy, '#7dffe3', 26, 8, 3, 1.4, 'spark');
    burst(wx, wy, '#ffffff', 12, 5, 2, 1, 'spark');
  }

  function digAt(cx, cy) {
    if (run.mode !== MODE_PLAY) return false;
    if (!reaches(cx, cy) || !world.inside(cx, cy)) return false;
    const id = world.dig(cx, cy);
    if (id === AIR) return false;
    run.dug += 1;
    const wx = cx + 0.5;
    const wy = cy + 0.5;
    if (id === SKYGEM) {
      run.gems += 1;
      burst(wx, wy, '#5affd8', 20, 7, 2.8, 1.1, 'spark');
      burst(wx, wy, '#ffffff', 8, 4, 2, 0.8, 'spark');
      if (run.gems >= GEMS) {
        win();
      } else {
        say(`Sky-gem ${run.gems} of ${GEMS} — its light is yours`, 2.2);
      }
      return true;
    }
    const drop = DROPS[id];
    if (drop && run.carried[drop] !== undefined) run.carried[drop] += 1;
    if (id === CLOUD) burst(wx, wy, '#eef8ff', 12, 3.5, 3, 0.8, 'puff');
    else burst(wx, wy, BLOCKS[id].color ?? '#ffffff', 8, 4, 2, 0.6);
    return true;
  }

  function placeAt(cx, cy) {
    if (run.mode !== MODE_PLAY) return false;
    const id = HOTBAR[run.slot];
    if (!id || run.carried[id] <= 0) return false;
    if (!reaches(cx, cy) || overlapsBody(cx, cy)) return false;
    if (!world.place(cx, cy, id)) return false;
    run.carried[id] -= 1;
    run.placed += 1;
    if (id === CLOUD) burst(cx + 0.5, cy + 0.5, '#eef8ff', 9, 3, 2.6, 0.7, 'puff');
    return true;
  }

  function requestFlip() {
    flipRequested = true;
  }

  function applyFlip() {
    if (run.mode !== MODE_PLAY || body.flipTimer > 0) return false;
    body.gravityDir *= -1;
    body.vy *= 0.25;
    body.onGround = false;
    body.flipTimer = FLIP_COOLDOWN;
    run.flips += 1;
    const wx = body.x + PLAYER.width / 2;
    const wy = body.y + PLAYER.height / 2;
    burst(wx, wy, body.gravityDir < 0 ? '#7dffe3' : '#8fd8ff', 16, 4.5, 2.2, 0.8, 'spark');
    say(body.gravityDir < 0 ? 'GRAVITY UP — fall up to the underside' : 'GRAVITY DOWN', 1.3);
    return true;
  }

  function blockedAt(x, y) {
    const x0 = Math.floor(x);
    const x1 = Math.floor(x + PLAYER.width - epsilon);
    const y0 = Math.floor(y);
    const y1 = Math.floor(y + PLAYER.height - epsilon);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) if (world.solid(cx, cy)) return true;
    }
    return false;
  }

  function cloudInRow(y, x0, x1) {
    for (let cx = Math.floor(x0); cx <= Math.floor(x1 - epsilon); cx += 1) {
      if (world.get(cx, Math.floor(y)) === CLOUD) return true;
    }
    return false;
  }

  function updatePlayer(dt, controls) {
    if (body.flipTimer > 0) body.flipTimer = Math.max(0, body.flipTimer - dt);
    if (body.squash > 0) body.squash = Math.max(0, body.squash - dt * 5);

    body.vx = controls.move * PLAYER.speed;
    if (controls.move !== 0) body.facing = controls.move;
    if (body.onGround && controls.jump) {
      body.vy = -body.gravityDir * PLAYER.jump;
      body.onGround = false;
    }
    body.vy = clamp(body.vy + body.gravityDir * PLAYER.gravity * dt, -PLAYER.maxFall, PLAYER.maxFall);

    // Horizontal: stop against solid blocks.
    const nx = body.x + body.vx * dt;
    if (!blockedAt(nx, body.y)) {
      body.x = nx;
    } else if (body.vx !== 0) {
      const edge = body.vx > 0 ? Math.floor(nx + PLAYER.width - epsilon) : Math.floor(nx) + 1;
      body.x = body.vx > 0 ? edge - PLAYER.width - 0.001 : edge + 0.001;
      body.vx = 0;
    }

    // Vertical: land, bump, or be thrown back by cloudstone.
    const ny = body.y + body.vy * dt;
    body.onGround = false;
    if (!blockedAt(body.x, ny)) {
      body.y = ny;
    } else {
      const falling = body.vy > 0;
      const feetRow = falling ? ny + PLAYER.height : ny;
      const cloud = cloudInRow(feetRow, body.x, body.x + PLAYER.width);
      if (falling) body.y = Math.floor(ny + PLAYER.height) - PLAYER.height - 0.001;
      else body.y = Math.floor(ny) + 1.001;
      if (cloud) {
        body.vy = falling ? -PLAYER.bounce : PLAYER.bounce;
        body.onGround = false;
        body.squash = 1;
        const wx = body.x + PLAYER.width / 2;
        const wy = falling ? body.y + PLAYER.height : body.y;
        burst(wx, wy, '#f2faff', 14, 5, 3, 0.85, 'puff');
        burst(wx, wy, '#8fe6ff', 6, 3, 2, 0.7, 'spark');
      } else {
        body.vy = 0;
        body.onGround = (body.gravityDir > 0 && falling) || (body.gravityDir < 0 && !falling);
        if (body.onGround) body.squash = Math.max(body.squash, 0.35);
      }
    }
    body.walk += Math.abs(body.vx) * dt * 1.8;

    if (body.x + PLAYER.width < -4 || body.x > world.width + 4 || body.y + PLAYER.height < -5 || body.y > world.height + 5) {
      run.mode = MODE_LOST;
      run.message = 'The deep sky took you';
    }
  }

  function step(dt, controls) {
    game.clock += dt;
    if (run.messageTimer > 0) run.messageTimer = Math.max(0, run.messageTimer - dt);
    updateParticles(dt);
    world.settleSand(dt);
    if (run.mode !== MODE_PLAY) return;

    run.time += dt;
    if (run.handClock > 0) run.handClock = Math.max(0, run.handClock - dt);
    if (flipRequested) {
      flipRequested = false;
      applyFlip();
    }
    updatePlayer(dt, controls);
    if (run.mode !== MODE_PLAY) return;

    if (controls.slot >= 0) run.slot = controls.slot;
    const cell = cellAt(controls.mouse.x, controls.mouse.y);
    if (controls.dig && run.handClock <= 0) {
      if (digAt(cell.x, cell.y)) run.handClock = HAND_EVERY;
    }
    if (run.mode === MODE_PLAY && controls.place && run.handClock <= 0) {
      if (placeAt(cell.x, cell.y)) run.handClock = HAND_EVERY;
    }
    follow(0.14);
  }

  reset();

  return {
    world, player, run, camera, particles,
    get clock() { return game.clock; },
    reset, step, follow, focusOn, cellAt, digAt, placeAt, requestFlip, burst,
    spawn,
  };
}

// ------------------------------------------------------------------ input

/** Keyboard and mouse, mapped onto the fixed 1280 by 720 surface. */
function createInput(canvas) {
  const held = new Set();
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, dig: false, place: false };
  let actions = 0;
  let slot = -1;

  function toView(event) {
    const box = canvas.getBoundingClientRect();
    const scale = Math.min(box.width / VIEW.width, box.height / VIEW.height);
    const offsetX = (box.width - VIEW.width * scale) / 2;
    const offsetY = (box.height - VIEW.height * scale) / 2;
    mouse.x = clamp((event.clientX - box.left - offsetX) / scale, 0, VIEW.width);
    mouse.y = clamp((event.clientY - box.top - offsetY) / scale, 0, VIEW.height);
  }

  window.addEventListener('keydown', (event) => {
    if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat) actions |= ACTION_CONFIRM;
    if ((event.code === 'KeyP' || event.code === 'Escape') && !event.repeat) actions |= ACTION_PAUSE;
    if (event.code === 'KeyF' && !event.repeat) actions |= ACTION_FLIP;
    const digit = /^Digit([1-5])$/.exec(event.code);
    if (digit) slot = Number(digit[1]) - 1;
    held.add(event.code);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouse.dig = false;
    mouse.place = false;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) mouse.dig = false;
    if (event.button === 2) mouse.place = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointermove', toView);
  canvas.addEventListener('pointerdown', (event) => {
    toView(event);
    if (event.button === 0) mouse.dig = true;
    if (event.button === 2) mouse.place = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    mouse,
    move() {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    jump() {
      return held.has('KeyW') || held.has('ArrowUp') || held.has('Space');
    },
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

// ------------------------------------------------------------------ best time

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(seconds) {
  try {
    window.localStorage.setItem(BEST_KEY, String(seconds));
  } catch {
    // Storage off: the best lasts this visit only.
  }
}

// ------------------------------------------------------------------ screenshot scenes

/** Put the body standing on the first solid block of column x, feet on top. */
function standOn(game, x) {
  const game1 = game;
  game1.player.body.x = x + 0.5 - PLAYER.width / 2;
  game1.player.body.y = game1.world.groundAt(x) - PLAYER.height - 0.001;
  game1.player.body.vx = 0;
  game1.player.body.vy = 0;
  game1.player.body.gravityDir = 1;
  game1.player.body.onGround = true;
  game1.player.body.facing = 1;
  game1.player.body.flipTimer = 0;
}

function stageShot(name, game) {
  game.reset();
  const { world, run, player, camera } = game;
  const body = player.body;

  if (name === 'play') {
    run.mode = MODE_PLAY;
    standOn(game, world.spawnX - 5);
    body.facing = 1;
    const x = world.spawnX - 5;
    const top = world.topAt(x);
    // A shaft dug down beside the wayfarer, with the spoil stacked at its lip.
    for (let d = 0; d < 5; d += 1) world.set(x + 3, top + d, AIR);
    for (let d = 0; d < 3; d += 1) world.set(x + 4, top + d, AIR);
    world.set(x + 2, top - 1, DIRT);
    world.set(x + 2, top - 2, DIRT);
    world.set(x + 1, top - 1, CLOUD);
    // One sky-gem already lifted from the underside, so the HUD has a story.
    const first = world.state.gems[0];
    if (first) world.set(first[0], first[1], AIR);
    run.gems = 1;
    run.time = 96.4;
    run.dug = 18;
    run.placed = 6;
    run.message = 'Sky-gem 1 of 6 — its light is yours';
    run.messageTimer = 99;
    game.burst(x + 3.5, top + 0.5, '#9a6a46', 10, 4, 2, 0.9);
    game.burst(x + 4.5, top + 0.5, '#75808e', 6, 3, 2, 0.8);
    game.focusOn(x + 2, top - 2);
    return 0;
  }

  if (name === 'upfall') {
    run.mode = MODE_PLAY;
    run.time = 158.2;
    run.dug = 37;
    run.placed = 11;
    run.flips = 4;
    run.gems = 2;
    const x = world.spawnX + 8;
    const underside = world.bottomAt(x);
    body.x = x + 0.5 - PLAYER.width / 2;
    body.y = underside + 1.002;
    body.vx = 0;
    body.vy = 0;
    body.gravityDir = -1;
    body.onGround = true;
    body.facing = -1;
    body.flipTimer = 0;

    // Two gems already in the pack; expose a third in a mined pocket beside the wayfarer.
    const nearest = world.state.gems
      .slice(2)
      .filter(([gx]) => Math.abs(gx - x) < 12)
      .sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))[0];
    for (let i = 0; i < 2; i += 1) {
      const gem = world.state.gems[i];
      if (gem) world.set(gem[0], gem[1], AIR);
    }
    let exposed = null;
    if (nearest) {
      exposed = nearest;
      for (let dy = -1; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const cx = nearest[0] + dx;
          const cy = nearest[1] + dy;
          if (cx === nearest[0] && cy === nearest[1]) continue;
          if (Math.abs(dx) + Math.abs(dy) > 2) continue;
          world.set(cx, cy, AIR);
        }
      }
      world.set(nearest[0], nearest[1], SKYGEM);
      game.burst(nearest[0] + 0.5, nearest[1] + 0.5, '#5affd8', 16, 5, 2.6, 1.2, 'spark');
    }
    // A cloudstone shelf in the deep sky below, and a second one further out.
    for (let k = -4; k <= 4; k += 1) {
      if (world.get(x + k, underside + 7) === AIR) world.set(x + k, underside + 7, CLOUD);
    }
    for (let k = -2; k <= 3; k += 1) {
      if (world.get(x + 15 + k, underside + 3) === AIR) world.set(x + 15 + k, underside + 3, CLOUD);
    }
    run.message = exposed ? 'A sky-gem seam — mind the drop' : 'Upfall';
    run.messageTimer = 99;
    game.burst(body.x + 0.36, body.y, '#7dffe3', 14, 4, 2.2, 0.9, 'spark');
    game.focusOn(x + 1, underside + 4);
    return 0;
  }

  if (name === 'win') {
    run.mode = MODE_WON;
    run.time = 247.6;
    run.dug = 74;
    run.placed = 23;
    run.flips = 9;
    run.gems = GEMS;
    for (const [gx, gy] of world.state.gems) world.set(gx, gy, AIR);
    standOn(game, world.spawnX - 2);
    body.facing = 1;
    run.message = '';
    game.burst(body.x + 0.36, body.y + 0.6, '#7dffe3', 22, 7, 3, 1.6, 'spark');
    camera.zoom = 0.44;
    game.focusOn(world.width / 2, 30);
    return 0;
  }

  // title (and any unknown name)
  run.mode = MODE_TITLE;
  standOn(game, world.spawnX - 2);
  body.facing = 1;
  camera.zoom = 0.44;
  game.focusOn(world.width / 2, 30);
  return 142;
}

// ------------------------------------------------------------------ boot

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const game = createGame(seed);

function runShot(name) {
  const best = stageShot(name, game);
  const mouse = { x: VIEW.width / 2 + 90, y: VIEW.height / 2 + 30 };
  let painted = 0;
  function paint() {
    renderer.draw(game, mouse, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let wasWon = false;

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    const actions = input.takeActions();
    const { run } = game;

    if (actions & ACTION_CONFIRM) {
      if (run.mode === MODE_TITLE || run.mode === MODE_WON || run.mode === MODE_LOST) {
        game.reset();
        run.mode = MODE_PLAY;
        run.message = 'Dig through the island, then press F to fall up onto its underside';
        run.messageTimer = 4;
        input.mouse.dig = false;
        input.mouse.place = false;
        accumulator = 0;
        wasWon = false;
      } else if (run.mode === MODE_PAUSED) {
        run.mode = MODE_PLAY;
      }
    }
    if (actions & ACTION_PAUSE) {
      if (run.mode === MODE_PLAY) run.mode = MODE_PAUSED;
      else if (run.mode === MODE_PAUSED) run.mode = MODE_PLAY;
    }
    if (actions & ACTION_FLIP) game.requestFlip();

    let steps = 0;
    while (accumulator >= STEP && steps < MAX_STEPS) {
      game.step(STEP, {
        move: input.move(),
        jump: input.jump(),
        slot: input.takeSlot(),
        dig: input.mouse.dig,
        place: input.mouse.place,
        mouse: input.mouse,
      });
      accumulator -= STEP;
      steps += 1;
      if (game.run.mode !== MODE_PLAY) {
        accumulator = 0;
        break;
      }
    }

    if (game.run.mode === MODE_WON && !wasWon) {
      wasWon = true;
      const time = Math.floor(game.run.time);
      if (best === 0 || time < best) {
        best = time;
        writeBest(best);
      }
    }

    renderer.draw(game, input.mouse, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
