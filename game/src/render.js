// Painting UPFALL: a sky with a day face above and a night face below, the island's blocks drawn
// one cell at a time from their own colours, the wayfarer (drawn upside down when their gravity is),
// particles, the HUD, and the title, pause, win and lost cards. Nothing is loaded: every mark here is
// drawn by this file.
import {
  AIR, BLOCKS, CLOUD, CRYSTAL, DARKSTONE, DIRT, GEMS, GRASS, HOTBAR, LEAVES, MODE_LOST,
  MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON, PLAYER, SAND, SKYGEM, STONE, TILE, VIEW, WOOD,
} from './config.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** A stable per-cell number in [0, 1): the same block always has the same freckles. */
function hash2(x, y, salt = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function tinted(rgb, delta, alpha = 1) {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] + delta)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] + delta)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] + delta)));
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

const RGB = {};
BLOCKS.forEach((block, id) => {
  if (block.color) RGB[id] = hexToRgb(block.color);
});

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function roundRect(g, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + radius, y);
  g.arcTo(x + w, y, x + w, y + h, radius);
  g.arcTo(x + w, y + h, x, y + h, radius);
  g.arcTo(x, y + h, x, y, radius);
  g.arcTo(x, y, x + w, y, radius);
  g.closePath();
}

function diamond(g, cx, cy, r) {
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.lineTo(cx + r * 0.72, cy);
  g.lineTo(cx, cy + r);
  g.lineTo(cx - r * 0.72, cy);
  g.closePath();
}

function trackedText(g, text, x, y, spacing, align = 'center') {
  const widths = [...text].map((ch) => g.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * (text.length - 1);
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  g.textAlign = 'left';
  [...text].forEach((ch, i) => {
    g.fillText(ch, cursor, y);
    cursor += widths[i] + spacing;
  });
  return total;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const g = canvas.getContext('2d');

  const stars = Array.from({ length: 120 }, (_, i) => ({
    x: hash2(i, 3, 7) * VIEW.width,
    y: VIEW.height * (0.5 + hash2(i, 5, 8) * 0.5),
    r: 0.7 + hash2(i, 7, 9) * 1.5,
    phase: hash2(i, 11, 10) * 6.283,
    speed: 0.5 + hash2(i, 13, 11) * 1.1,
  }));
  const motes = Array.from({ length: 26 }, (_, i) => ({
    x: hash2(i, 17, 12) * VIEW.width,
    y: VIEW.height * (0.55 + hash2(i, 19, 13) * 0.45),
    r: 0.8 + hash2(i, 23, 14) * 1.6,
    phase: hash2(i, 29, 15) * 6.283,
  }));

  // ---------------------------------------------------------------- sky

  function drawSky(game) {
    const t = game.clock;
    const h = VIEW.height;
    const camera = game.camera;

    const upper = g.createLinearGradient(0, 0, 0, h * 0.6);
    upper.addColorStop(0, '#123e68');
    upper.addColorStop(0.4, '#3d8fbe');
    upper.addColorStop(0.75, '#8ed6e8');
    upper.addColorStop(1, '#d9efea');
    g.fillStyle = upper;
    g.fillRect(0, 0, VIEW.width, h * 0.6);

    const lower = g.createLinearGradient(0, h * 0.46, 0, h);
    lower.addColorStop(0, 'rgba(44,60,112,0)');
    lower.addColorStop(0.2, '#2c3a6c');
    lower.addColorStop(0.62, '#151c42');
    lower.addColorStop(1, '#05091a');
    g.fillStyle = lower;
    g.fillRect(0, h * 0.46, VIEW.width, h * 0.54);

    const haze = g.createRadialGradient(VIEW.width * 0.52, h * 0.46, 30, VIEW.width * 0.52, h * 0.46, 520);
    haze.addColorStop(0, 'rgba(255, 236, 192, 0.30)');
    haze.addColorStop(0.55, 'rgba(255, 225, 180, 0.08)');
    haze.addColorStop(1, 'rgba(255, 225, 180, 0)');
    g.fillStyle = haze;
    g.fillRect(0, h * 0.2, VIEW.width, h * 0.5);

    // Sun, on the day side.
    const sunX = VIEW.width * 0.84;
    const sunY = 104;
    const sunGlow = g.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
    sunGlow.addColorStop(0, 'rgba(255, 244, 205, 0.75)');
    sunGlow.addColorStop(0.35, 'rgba(255, 226, 150, 0.22)');
    sunGlow.addColorStop(1, 'rgba(255, 226, 150, 0)');
    g.fillStyle = sunGlow;
    g.fillRect(sunX - 160, sunY - 160, 320, 320);
    g.fillStyle = '#fff4cb';
    g.beginPath();
    g.arc(sunX, sunY, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.5)';
    g.beginPath();
    g.arc(sunX - 9, sunY - 10, 16, 0, Math.PI * 2);
    g.fill();

    // Stars, on the night side.
    for (const star of stars) {
      const depth = clamp01((star.y - h * 0.48) / (h * 0.52));
      const twinkle = 0.55 + 0.45 * Math.sin(t * star.speed + star.phase);
      g.fillStyle = `rgba(215, 236, 255, ${(0.18 + depth * 0.5) * twinkle})`;
      g.beginPath();
      g.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      g.fill();
      if (star.r > 1.7) {
        g.strokeStyle = `rgba(200, 235, 255, ${0.12 + depth * 0.2 * twinkle})`;
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(star.x - 4, star.y);
        g.lineTo(star.x + 4, star.y);
        g.moveTo(star.x, star.y - 4);
        g.lineTo(star.x, star.y + 4);
        g.stroke();
      }
    }

    // The moon, hanging under everything.
    const moonX = VIEW.width * 0.16;
    const moonY = h * 0.8;
    const moonGlow = g.createRadialGradient(moonX, moonY, 10, moonX, moonY, 100);
    moonGlow.addColorStop(0, 'rgba(190, 210, 255, 0.25)');
    moonGlow.addColorStop(1, 'rgba(190, 210, 255, 0)');
    g.fillStyle = moonGlow;
    g.fillRect(moonX - 110, moonY - 110, 220, 220);
    g.fillStyle = '#c9d7f4';
    g.beginPath();
    g.arc(moonX, moonY, 38, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(140, 165, 215, 0.5)';
    for (let i = 0; i < 5; i += 1) {
      g.beginPath();
      g.arc(moonX - 18 + hash2(i, 41, 3) * 36, moonY - 15 + hash2(i, 43, 4) * 30, 3 + hash2(i, 47, 5) * 6, 0, Math.PI * 2);
      g.fill();
    }

    // Two faint aurora ribbons over the night half.
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.12;
    g.strokeStyle = '#57e3c3';
    g.lineWidth = 58;
    g.beginPath();
    g.moveTo(-60, h * 0.66);
    g.bezierCurveTo(280, h * 0.52, 720, h * 0.8, 1340, h * 0.62);
    g.stroke();
    g.strokeStyle = '#8a6bff';
    g.lineWidth = 34;
    g.globalAlpha = 0.09;
    g.beginPath();
    g.moveTo(-40, h * 0.76);
    g.bezierCurveTo(420, h * 0.6, 820, h * 0.86, 1320, h * 0.7);
    g.stroke();
    g.restore();

    // Distant clouds above, drifting with the camera.
    for (let i = 0; i < 6; i += 1) {
      const span = 1740;
      const x = (((hash2(i, 61, 21) * span + t * (5 + i * 1.6) - camera.x * 0.18) % span) + span) % span - 230;
      const y = 60 + hash2(i, 67, 22) * 240;
      const scale = 0.6 + hash2(i, 71, 23) * 0.8;
      g.fillStyle = `rgba(255, 255, 255, ${0.07 + hash2(i, 73, 24) * 0.08})`;
      g.beginPath();
      g.ellipse(x, y, 88 * scale, 22 * scale, 0, 0, Math.PI * 2);
      g.ellipse(x + 62 * scale, y + 6, 58 * scale, 15 * scale, 0, 0, Math.PI * 2);
      g.ellipse(x - 70 * scale, y + 10, 46 * scale, 12 * scale, 0, 0, Math.PI * 2);
      g.fill();
    }

    // Wisps below, tinted by the night.
    for (let i = 0; i < 5; i += 1) {
      const span = 1800;
      const x = (((hash2(i, 79, 31) * span - t * (4 + i) - camera.x * 0.12) % span) + span) % span - 240;
      const y = h * 0.62 + hash2(i, 83, 32) * h * 0.32;
      const scale = 0.7 + hash2(i, 89, 33) * 0.9;
      g.fillStyle = `rgba(150, 168, 255, ${0.035 + hash2(i, 97, 34) * 0.04})`;
      g.beginPath();
      g.ellipse(x, y, 110 * scale, 18 * scale, 0, 0, Math.PI * 2);
      g.ellipse(x + 80 * scale, y + 7, 62 * scale, 13 * scale, 0, 0, Math.PI * 2);
      g.fill();
    }

    // Slow motes of light in the deep sky.
    for (const mote of motes) {
      const y = (mote.y + Math.sin(t * 0.3 + mote.phase) * 18 + h) % h;
      const x = mote.x + Math.sin(t * 0.18 + mote.phase) * 24;
      g.fillStyle = `rgba(140, 255, 225, ${0.12 + 0.18 * (0.5 + 0.5 * Math.sin(t * 0.9 + mote.phase))})`;
      g.beginPath();
      g.arc(x, y, mote.r, 0, Math.PI * 2);
      g.fill();
    }
  }

  // ---------------------------------------------------------------- blocks

  const isOpen = (id) => id === AIR || id === CLOUD;

  function drawGlows(game) {
    const { world, camera } = game;
    const viewW = VIEW.width / (camera.zoom || 1);
    const viewH = VIEW.height / (camera.zoom || 1);
    const x0 = Math.max(0, Math.floor(camera.x / TILE) - 1);
    const x1 = Math.min(world.width - 1, Math.floor((camera.x + viewW) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(camera.y / TILE) - 1);
    const y1 = Math.min(world.height - 1, Math.floor((camera.y + viewH) / TILE) + 1);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        if (id !== SKYGEM && id !== CRYSTAL) continue;
        const sx = Math.round(x * TILE - camera.x);
        const sy = Math.round(y * TILE - camera.y);
        if (id === SKYGEM) {
          const pulse = 0.72 + 0.28 * Math.sin(game.clock * 3 + x * 0.9 + y * 0.5);
          const r = TILE * 2.1 * pulse;
          const glow = g.createRadialGradient(sx + TILE / 2, sy + TILE / 2, 2, sx + TILE / 2, sy + TILE / 2, r);
          glow.addColorStop(0, `rgba(92, 255, 220, ${0.30 * pulse})`);
          glow.addColorStop(0.45, `rgba(80, 235, 205, ${0.12 * pulse})`);
          glow.addColorStop(1, 'rgba(80, 235, 205, 0)');
          g.fillStyle = glow;
          g.fillRect(sx + TILE / 2 - r, sy + TILE / 2 - r, r * 2, r * 2);
        } else {
          const open = isOpen(world.get(x, y + 1)) || isOpen(world.get(x, y - 1));
          if (!open) continue;
          const glow = g.createRadialGradient(sx + TILE / 2, sy + TILE / 2, 2, sx + TILE / 2, sy + TILE / 2, TILE * 1.2);
          glow.addColorStop(0, 'rgba(150, 120, 255, 0.13)');
          glow.addColorStop(1, 'rgba(150, 120, 255, 0)');
          g.fillStyle = glow;
          g.fillRect(sx - TILE / 3, sy - TILE / 3, TILE * 1.7, TILE * 1.7);
        }
      }
    }
  }

  function drawBlocks(game) {
    const { world, camera } = game;
    const viewW = VIEW.width / (camera.zoom || 1);
    const viewH = VIEW.height / (camera.zoom || 1);
    const x0 = Math.max(0, Math.floor(camera.x / TILE) - 1);
    const x1 = Math.min(world.width - 1, Math.floor((camera.x + viewW) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(camera.y / TILE) - 1);
    const y1 = Math.min(world.height - 1, Math.floor((camera.y + viewH) / TILE) + 1);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        if (id === AIR) continue;
        const sx = Math.round(x * TILE - camera.x);
        const sy = Math.round(y * TILE - camera.y);
        if (id === CLOUD) drawCloud(x, y, sx, sy, game.clock);
        else drawBlock(id, x, y, sx, sy, world, game.clock);
      }
    }
  }

  function drawBlock(id, x, y, sx, sy, world, clock) {
    const openAbove = isOpen(world.get(x, y - 1));
    const openBelow = isOpen(world.get(x, y + 1));
    const openLeft = isOpen(world.get(x - 1, y));
    const openRight = isOpen(world.get(x + 1, y));
    const variation = hash2(x, y, 1);
    const T = TILE;

    if (id === GRASS) {
      g.fillStyle = tinted(RGB[GRASS], (variation - 0.5) * 20);
      g.fillRect(sx, sy, T, T);
      const shade = g.createLinearGradient(0, sy + T * 0.45, 0, sy + T);
      shade.addColorStop(0, 'rgba(96, 64, 40, 0)');
      shade.addColorStop(1, 'rgba(92, 60, 38, 0.75)');
      g.fillStyle = shade;
      g.fillRect(sx, sy + T * 0.45, T, T * 0.55);
      g.fillStyle = tinted(RGB[GRASS], 18 + variation * 12);
      g.fillRect(sx, sy, T, 6);
      if (openAbove) {
        g.strokeStyle = 'rgba(150, 235, 130, 0.85)';
        g.lineWidth = 1.4;
        for (let b = 0; b < 4; b += 1) {
          const bx = sx + 4 + hash2(x, b, 31) * (T - 8);
          const bh = 3 + hash2(x, b, 32) * 4;
          g.beginPath();
          g.moveTo(bx, sy + 1);
          g.quadraticCurveTo(bx + 1.5, sy - bh * 0.5, bx + (hash2(x, b, 33) - 0.5) * 3, sy - bh);
          g.stroke();
        }
        if (hash2(x, y, 35) > 0.9) {
          g.fillStyle = hash2(x, y, 36) > 0.5 ? '#ffe07a' : '#f4f7ff';
          g.beginPath();
          g.arc(sx + 6 + hash2(x, y, 37) * (T - 12), sy - 3, 1.8, 0, Math.PI * 2);
          g.fill();
        }
      }
      for (let i = 0; i < 5; i += 1) {
        g.fillStyle = i % 2 ? 'rgba(70, 120, 55, 0.4)' : 'rgba(140, 200, 110, 0.35)';
        g.fillRect(sx + 3 + hash2(x, i, 38) * (T - 6), sy + 8 + hash2(x, i, 39) * (T - 12), 2, 2);
      }
    } else if (id === DIRT) {
      g.fillStyle = tinted(RGB[DIRT], (variation - 0.5) * 18);
      g.fillRect(sx, sy, T, T);
      g.fillStyle = 'rgba(255, 230, 190, 0.06)';
      g.fillRect(sx, sy, T, 2);
      for (let i = 0; i < 7; i += 1) {
        const px = sx + 2 + hash2(x, i, 41) * (T - 5);
        const py = sy + 2 + hash2(x, i, 42) * (T - 5);
        const r = 0.8 + hash2(x, i, 43) * 1.6;
        g.fillStyle = hash2(x, i, 44) > 0.5 ? 'rgba(60, 36, 22, 0.35)' : 'rgba(214, 168, 118, 0.35)';
        g.beginPath();
        g.arc(px, py, r, 0, Math.PI * 2);
        g.fill();
      }
      if (hash2(x, y, 45) > 0.82) {
        g.strokeStyle = 'rgba(76, 48, 30, 0.45)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(sx + 6, sy + T - 3);
        g.quadraticCurveTo(sx + T * 0.5, sy + T * 0.5, sx + T - 5, sy + 6);
        g.stroke();
      }
    } else if (id === STONE) {
      g.fillStyle = tinted(RGB[STONE], (variation - 0.5) * 22);
      g.fillRect(sx, sy, T, T);
      g.fillStyle = 'rgba(255, 255, 255, 0.10)';
      g.fillRect(sx, sy, T, 2);
      g.fillStyle = 'rgba(20, 28, 42, 0.18)';
      g.fillRect(sx, sy + T - 3, T, 3);
      g.fillStyle = 'rgba(255, 255, 255, 0.05)';
      g.fillRect(sx, sy, 2, T);
      for (let i = 0; i < 3; i += 1) {
        g.fillStyle = 'rgba(40, 48, 62, 0.28)';
        g.beginPath();
        g.arc(sx + 3 + hash2(x, i, 51) * (T - 6), sy + 3 + hash2(x, i, 52) * (T - 6), 1 + hash2(x, i, 53) * 1.8, 0, Math.PI * 2);
        g.fill();
      }
      if (hash2(x, y, 54) > 0.7) {
        g.strokeStyle = 'rgba(28, 34, 46, 0.35)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(sx + 4 + hash2(x, y, 55) * 5, sy + 4);
        g.lineTo(sx + 8 + hash2(x, y, 56) * 6, sy + T * 0.5);
        g.lineTo(sx + 5 + hash2(x, y, 57) * 8, sy + T - 4);
        g.stroke();
      }
    } else if (id === WOOD) {
      g.fillStyle = tinted(RGB[WOOD], (variation - 0.5) * 14);
      g.fillRect(sx, sy, T, T);
      g.fillStyle = 'rgba(255, 220, 170, 0.10)';
      g.fillRect(sx, sy, 2, T);
      g.fillStyle = 'rgba(40, 24, 14, 0.34)';
      g.fillRect(sx + T - 3, sy, 3, T);
      for (let i = 0; i < 3; i += 1) {
        g.strokeStyle = 'rgba(56, 34, 20, 0.28)';
        g.lineWidth = 1;
        g.beginPath();
        const gx = sx + 5 + i * 6 + hash2(x, i, 61) * 2;
        g.moveTo(gx, sy + 1);
        g.bezierCurveTo(gx + 2, sy + T * 0.35, gx - 2, sy + T * 0.7, gx + 1, sy + T - 1);
        g.stroke();
      }
      if (hash2(x, y, 62) > 0.72) {
        g.fillStyle = 'rgba(48, 28, 16, 0.45)';
        g.beginPath();
        g.ellipse(sx + 6 + hash2(x, y, 63) * (T - 12), sy + 6 + hash2(x, y, 64) * (T - 12), 2.4, 3.4, hash2(x, y, 65) * 2, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = 'rgba(255, 236, 200, 0.08)';
      g.fillRect(sx, sy + T * 0.33, T, 1);
    } else if (id === LEAVES) {
      g.fillStyle = 'rgba(38, 96, 65, 0.92)';
      g.fillRect(sx, sy, T, T);
      const greens = ['#3c8f5c', '#4aa66a', '#2f7a4c', '#57b476'];
      for (let i = 0; i < 7; i += 1) {
        g.fillStyle = greens[(i + (x + y) % 3) % greens.length];
        g.globalAlpha = 0.85;
        g.beginPath();
        g.arc(sx + 4 + hash2(x, i, 71) * (T - 8), sy + 4 + hash2(x, i, 72) * (T - 8), 3.5 + hash2(x, i, 73) * 4, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(160, 230, 170, 0.18)';
      for (let i = 0; i < 3; i += 1) {
        g.beginPath();
        g.arc(sx + 4 + hash2(x, i, 74) * (T - 8), sy + 3 + hash2(x, i, 75) * (T - 8), 1.5, 0, Math.PI * 2);
        g.fill();
      }
    } else if (id === DARKSTONE) {
      g.fillStyle = tinted(RGB[DARKSTONE], (variation - 0.5) * 16);
      g.fillRect(sx, sy, T, T);
      for (let i = 0; i < 3; i += 1) {
        const px = sx + hash2(x, i, 81) * T;
        const py = sy + hash2(x, i, 82) * T;
        g.fillStyle = i % 2 ? 'rgba(95, 84, 142, 0.22)' : 'rgba(12, 10, 26, 0.32)';
        g.beginPath();
        g.moveTo(px - 8, py + 2);
        g.lineTo(px + 3, py - 7);
        g.lineTo(px + 9, py + 4);
        g.closePath();
        g.fill();
      }
      if (openAbove) {
        g.fillStyle = 'rgba(255, 255, 255, 0.07)';
        g.fillRect(sx, sy, T, 1);
      }
      if (openBelow) {
        g.fillStyle = 'rgba(160, 144, 230, 0.20)';
        g.fillRect(sx, sy + T - 3, T, 3);
        g.fillStyle = 'rgba(210, 196, 255, 0.35)';
        g.fillRect(sx, sy + T - 1, T, 1);
      }
      if (hash2(x, y, 83) > 0.75) {
        g.fillStyle = 'rgba(152, 134, 235, 0.45)';
        g.fillRect(sx + 4 + hash2(x, y, 84) * (T - 8), sy + 4 + hash2(x, y, 85) * (T - 8), 2, 2);
      }
    } else if (id === CRYSTAL) {
      g.fillStyle = tinted(RGB[CRYSTAL], (variation - 0.5) * 18);
      g.fillRect(sx, sy, T, T);
      for (let i = 0; i < 3; i += 1) {
        g.fillStyle = i % 2 ? 'rgba(190, 170, 255, 0.28)' : 'rgba(58, 42, 128, 0.32)';
        g.beginPath();
        g.moveTo(sx + hash2(x, i, 91) * T, sy + 2);
        g.lineTo(sx + T - 2, sy + hash2(x, i, 92) * T * 0.6 + 3);
        g.lineTo(sx + hash2(x, i, 93) * T * 0.7 + 3, sy + T - 2);
        g.closePath();
        g.fill();
      }
      g.fillStyle = 'rgba(255, 255, 255, 0.5)';
      g.fillRect(sx + 4 + hash2(x, y, 94) * (T - 10), sy + 4 + hash2(x, y, 95) * (T - 10), 1.6, 1.6);
      if (openBelow) {
        g.fillStyle = 'rgba(180, 160, 255, 0.4)';
        g.fillRect(sx, sy + T - 2, T, 2);
      }
    } else if (id === SKYGEM) {
      g.fillStyle = tinted(RGB[DARKSTONE], (variation - 0.5) * 12);
      g.fillRect(sx, sy, T, T);
      const pulse = 0.7 + 0.3 * Math.sin(clock * 3.2 + x + y);
      const cx = sx + T / 2;
      const cy = sy + T / 2;
      g.save();
      g.translate(cx, cy);
      g.fillStyle = `rgba(72, 231, 194, ${0.85 * pulse})`;
      diamond(g, 0, 0, T * 0.42);
      g.fill();
      g.fillStyle = `rgba(190, 255, 240, ${0.9 * pulse})`;
      diamond(g, -2, -2, T * 0.22);
      g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.85)';
      diamond(g, -3, -4, T * 0.08);
      g.fill();
      g.strokeStyle = 'rgba(20, 80, 76, 0.7)';
      g.lineWidth = 1.2;
      diamond(g, 0, 0, T * 0.42);
      g.stroke();
      g.restore();
      g.strokeStyle = `rgba(210, 255, 245, ${0.4 * pulse})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx - T * 0.38, cy);
      g.lineTo(cx + T * 0.38, cy);
      g.moveTo(cx, cy - T * 0.38);
      g.lineTo(cx, cy + T * 0.38);
      g.stroke();
    } else if (id === SAND) {
      g.fillStyle = tinted(RGB[SAND], (variation - 0.5) * 16);
      g.fillRect(sx, sy, T, T);
      g.fillStyle = 'rgba(255, 245, 200, 0.2)';
      g.fillRect(sx, sy, T, 3);
      for (let i = 0; i < 10; i += 1) {
        g.fillStyle = hash2(x, i, 101) > 0.5 ? 'rgba(150, 118, 66, 0.35)' : 'rgba(255, 248, 214, 0.45)';
        g.fillRect(sx + 2 + hash2(x, i, 102) * (T - 4), sy + 3 + hash2(x, i, 103) * (T - 6), 1.4, 1.4);
      }
      g.strokeStyle = 'rgba(168, 134, 78, 0.25)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(sx + 2, sy + T * 0.55);
      g.quadraticCurveTo(sx + T * 0.5, sy + T * 0.35, sx + T - 2, sy + T * 0.6);
      g.stroke();
    }

    if (id !== LEAVES) {
      g.fillStyle = 'rgba(8, 12, 24, 0.22)';
      if (openLeft) g.fillRect(sx, sy, 1, T);
      if (openRight) g.fillRect(sx + T - 1, sy, 1, T);
      if (openAbove) g.fillRect(sx, sy, T, 1);
      if (openBelow) g.fillRect(sx, sy + T - 1, T, 1);
    }
  }

  function drawCloud(x, y, sx, sy, clock) {
    const bob = Math.sin(clock * 1.4 + x * 0.6 + y * 0.45) * 1.4;
    const cy = sy + bob;
    const T = TILE;
    g.save();
    const glow = g.createRadialGradient(sx + T / 2, cy + T / 2, 2, sx + T / 2, cy + T / 2, T * 1.15);
    glow.addColorStop(0, 'rgba(238, 250, 255, 0.28)');
    glow.addColorStop(1, 'rgba(210, 238, 255, 0)');
    g.fillStyle = glow;
    g.fillRect(sx - T * 0.5, cy - T * 0.5, T * 2, T * 2);
    g.fillStyle = '#eef8ff';
    g.beginPath();
    g.ellipse(sx + T * 0.5, cy + T * 0.58, T * 0.56, T * 0.32, 0, 0, Math.PI * 2);
    g.arc(sx + T * 0.28, cy + T * 0.48, T * 0.3, 0, Math.PI * 2);
    g.arc(sx + T * 0.72, cy + T * 0.46, T * 0.31, 0, Math.PI * 2);
    g.arc(sx + T * 0.5, cy + T * 0.33, T * 0.32, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(168, 206, 235, 0.35)';
    g.beginPath();
    g.ellipse(sx + T * 0.5, cy + T * 0.68, T * 0.44, T * 0.15, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.beginPath();
    g.ellipse(sx + T * 0.45, cy + T * 0.3, T * 0.18, T * 0.09, -0.2, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // ---------------------------------------------------------------- wayfarer

  function drawPlayer(game) {
    const b = game.player.body;
    const w = PLAYER.width * TILE;
    const h = PLAYER.height * TILE;
    const px = (b.x + PLAYER.width / 2) * TILE - game.camera.x;
    const py = (b.y + PLAYER.height / 2) * TILE - game.camera.y;

    if (b.onGround) {
      g.save();
      g.globalAlpha = 0.16;
      g.fillStyle = '#000000';
      g.beginPath();
      g.ellipse(px, py + (b.gravityDir > 0 ? h * 0.52 : -h * 0.52), w * 0.55, 3, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    g.save();
    g.translate(px, py);
    if (b.facing < 0) g.scale(-1, 1);
    if (b.gravityDir < 0) g.scale(1, -1);
    g.scale(1, 1 - b.squash * 0.16);
    const bob = b.onGround ? Math.abs(Math.sin(b.walk)) * 1.1 : 0;
    g.translate(0, bob);

    // Lamp: the one warm thing this far above the ground.
    const lampX = w * 0.22;
    const lampY = -h * 0.36;
    const lamp = g.createRadialGradient(lampX, lampY, 1, lampX, lampY, w * 1.4);
    lamp.addColorStop(0, 'rgba(255, 236, 160, 0.42)');
    lamp.addColorStop(0.5, 'rgba(255, 220, 130, 0.12)');
    lamp.addColorStop(1, 'rgba(255, 220, 130, 0)');
    g.fillStyle = lamp;
    g.fillRect(lampX - w * 1.4, lampY - w * 1.4, w * 2.8, w * 2.8);

    // Backpack behind.
    g.fillStyle = '#1c717c';
    roundRect(g, -w * 0.52, -h * 0.16, w * 0.38, h * 0.34, 3);
    g.fill();
    g.fillStyle = '#12545d';
    roundRect(g, -w * 0.48, -h * 0.1, w * 0.2, h * 0.14, 2);
    g.fill();

    // Scarf, trailing.
    const flap = Math.sin(game.clock * 6 + b.walk) * 2.4;
    g.fillStyle = '#5fe0c0';
    g.beginPath();
    g.moveTo(-w * 0.06, -h * 0.2);
    g.lineTo(-w * 0.5, -h * 0.16 + flap);
    g.lineTo(-w * 0.34, -h * 0.05);
    g.closePath();
    g.fill();

    // Legs, swinging.
    const swing = Math.sin(b.walk) * 2.6;
    g.fillStyle = '#3d4d66';
    g.beginPath();
    g.roundRect(-w * 0.28, h * 0.06 + Math.max(0, swing), w * 0.22, h * 0.3, 2);
    g.roundRect(w * 0.06, h * 0.06 + Math.max(0, -swing), w * 0.22, h * 0.3, 2);
    g.fill();
    g.fillStyle = '#262b38';
    g.beginPath();
    g.roundRect(-w * 0.32, h * 0.33 + Math.max(0, swing), w * 0.3, h * 0.08, 2);
    g.roundRect(w * 0.04, h * 0.33 + Math.max(0, -swing), w * 0.3, h * 0.08, 2);
    g.fill();

    // Jacket.
    g.fillStyle = '#e8874a';
    roundRect(g, -w * 0.34, -h * 0.14, w * 0.68, h * 0.34, 4);
    g.fill();
    g.fillStyle = '#b75f2e';
    roundRect(g, -w * 0.34, h * 0.1, w * 0.68, h * 0.1, 3);
    g.fill();
    g.fillStyle = 'rgba(255, 220, 180, 0.35)';
    g.fillRect(-w * 0.3, -h * 0.12, w * 0.12, h * 0.24);
    g.strokeStyle = 'rgba(40, 28, 24, 0.4)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-w * 0.34, -h * 0.12);
    g.lineTo(w * 0.34, -h * 0.12);
    g.stroke();

    // Head.
    const headX = w * 0.04;
    const headY = -h * 0.32;
    const headR = w * 0.33;
    g.fillStyle = '#f3c9a0';
    g.beginPath();
    g.arc(headX, headY, headR, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(60, 36, 24, 0.4)';
    g.lineWidth = 1;
    g.stroke();

    // Hard hat and lamp.
    g.fillStyle = '#f5c948';
    g.beginPath();
    g.arc(headX, headY - 1, headR + 1.5, Math.PI, Math.PI * 2);
    g.fill();
    g.fillRect(headX - headR - 3, headY - 3, headR * 2 + 7, 3);
    g.fillStyle = '#d9a72c';
    g.fillRect(headX - headR - 3, headY - 1, headR * 2 + 7, 1.5);
    g.fillStyle = '#fff6cf';
    g.beginPath();
    g.arc(lampX, lampY, 2.4, 0, Math.PI * 2);
    g.fill();

    // Face.
    g.fillStyle = '#1d2330';
    g.beginPath();
    g.arc(headX + headR * 0.38, headY + headR * 0.1, 1.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(190, 110, 90, 0.55)';
    g.beginPath();
    g.arc(headX - headR * 0.35, headY + headR * 0.25, 1.8, 0, Math.PI * 2);
    g.fill();

    g.restore();
  }

  function drawAim(game, mouse) {
    const cell = game.cellAt(mouse.x, mouse.y);
    if (!game.world.inside(cell.x, cell.y)) return;
    const mx = game.player.body.x + PLAYER.width / 2;
    const my = game.player.body.y + PLAYER.height / 2;
    if (Math.hypot(cell.x + 0.5 - mx, cell.y + 0.5 - my) > PLAYER.reach) return;
    const sx = Math.round(cell.x * TILE - game.camera.x);
    const sy = Math.round(cell.y * TILE - game.camera.y);
    const id = game.world.get(cell.x, cell.y);
    if (id !== AIR) {
      g.fillStyle = 'rgba(140, 255, 230, 0.07)';
      g.fillRect(sx, sy, TILE, TILE);
    }
    g.strokeStyle = 'rgba(165, 255, 236, 0.9)';
    g.lineWidth = 2;
    const arm = 7;
    const corners = [
      [sx, sy, 1, 1], [sx + TILE, sy, -1, 1], [sx, sy + TILE, 1, -1], [sx + TILE, sy + TILE, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      g.beginPath();
      g.moveTo(cx + dx * arm, cy);
      g.lineTo(cx, cy);
      g.lineTo(cx, cy + dy * arm);
      g.stroke();
    }
    g.fillStyle = 'rgba(200, 255, 245, 0.9)';
    g.beginPath();
    g.arc(sx + TILE / 2, sy + TILE / 2, 1.4, 0, Math.PI * 2);
    g.fill();
  }

  function drawParticles(game) {
    const { camera } = game;
    for (const p of game.particles) {
      const alpha = clamp01(p.life / p.maxLife);
      const sx = p.x * TILE - camera.x;
      const sy = p.y * TILE - camera.y;
      if (p.kind === 'puff') {
        g.fillStyle = `rgba(238, 249, 255, ${alpha * 0.5})`;
        g.beginPath();
        g.arc(sx, sy, p.size * (1.6 - alpha * 0.5), 0, Math.PI * 2);
        g.fill();
      } else if (p.kind === 'spark') {
        g.fillStyle = p.color;
        g.globalAlpha = alpha;
        const s = p.size * 0.9;
        g.beginPath();
        g.moveTo(sx, sy - s);
        g.lineTo(sx + s * 0.35, sy);
        g.lineTo(sx, sy + s);
        g.lineTo(sx - s * 0.35, sy);
        g.closePath();
        g.fill();
        g.globalAlpha = 1;
      } else {
        g.fillStyle = p.color;
        g.globalAlpha = alpha;
        g.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
        g.globalAlpha = 1;
      }
    }
  }

  // ---------------------------------------------------------------- HUD

  function panel(x, y, w, h, r, fill = 'rgba(7, 12, 26, 0.62)') {
    roundRect(g, x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = 'rgba(170, 220, 240, 0.12)';
    g.lineWidth = 1;
    g.stroke();
  }

  function drawMiniBlock(id, cx, cy, size) {
    const half = size / 2;
    g.save();
    roundRect(g, cx - half, cy - half, size, size, 5);
    g.clip();
    g.fillStyle = tinted(RGB[id] ?? [150, 160, 180], 0);
    g.fillRect(cx - half, cy - half, size, size);
    if (id === GRASS) {
      g.fillStyle = 'rgba(120, 210, 110, 0.9)';
      g.fillRect(cx - half, cy - half, size, 7);
      g.fillStyle = 'rgba(96, 60, 38, 0.55)';
      g.fillRect(cx - half, cy + half * 0.3, size, half);
    } else if (id === STONE) {
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(cx - half, cy - half, size, 3);
      g.fillStyle = 'rgba(20,28,40,0.25)';
      g.fillRect(cx - half, cy + half - 3, size, 3);
    } else if (id === WOOD) {
      g.fillStyle = 'rgba(50, 30, 18, 0.3)';
      for (let i = 1; i < 4; i += 1) g.fillRect(cx - half + (size / 4) * i, cy - half, 1.5, size);
    } else if (id === SAND) {
      g.fillStyle = 'rgba(150, 118, 66, 0.35)';
      for (let i = 0; i < 6; i += 1) g.fillRect(cx - half + 4 + (i * 7) % (size - 8), cy - half + 6 + (i * 5) % (size - 12), 1.5, 1.5);
    } else if (id === CLOUD) {
      g.fillStyle = '#eef8ff';
      g.fillRect(cx - half, cy - half, size, size);
      g.fillStyle = 'rgba(168, 206, 235, 0.45)';
      g.beginPath();
      g.ellipse(cx, cy + half * 0.5, size * 0.35, 3, 0, 0, Math.PI * 2);
      g.fill();
    } else if (id === SKYGEM) {
      g.fillStyle = 'rgba(72, 231, 194, 0.9)';
      diamond(g, cx, cy, size * 0.3);
      g.fill();
    }
    g.restore();
    roundRect(g, cx - half, cy - half, size, size, 5);
    g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    g.lineWidth = 1;
    g.stroke();
  }

  function drawHud(game, best) {
    const { run } = game;
    g.save();
    g.textBaseline = 'middle';

    // Sky-gems.
    panel(22, 20, 320, 90, 15);
    g.fillStyle = 'rgba(168, 200, 224, 0.85)';
    g.font = `600 10px ${MONO}`;
    trackedText(g, 'SKY-GEMS', 42, 42, 2, 'left');
    for (let i = 0; i < GEMS; i += 1) {
      const cx = 48 + i * 27;
      const cy = 68;
      const got = i < run.gems;
      if (got) {
        const glow = g.createRadialGradient(cx, cy, 1, cx, cy, 12);
        glow.addColorStop(0, 'rgba(100, 255, 220, 0.4)');
        glow.addColorStop(1, 'rgba(100, 255, 220, 0)');
        g.fillStyle = glow;
        g.fillRect(cx - 12, cy - 12, 24, 24);
        g.fillStyle = '#62f3d2';
        diamond(g, cx, cy, 7.5);
        g.fill();
        g.fillStyle = 'rgba(255, 255, 255, 0.75)';
        diamond(g, cx - 1.5, cy - 2, 2.6);
        g.fill();
      } else {
        g.strokeStyle = 'rgba(180, 210, 230, 0.3)';
        g.lineWidth = 1.4;
        diamond(g, cx, cy, 7.5);
        g.stroke();
      }
    }
    g.fillStyle = '#eafaff';
    g.font = `700 24px ${MONO}`;
    g.textAlign = 'right';
    g.fillText(`${run.gems} / ${GEMS}`, 322, 66);
    g.fillStyle = 'rgba(150, 180, 205, 0.62)';
    g.font = `500 10px ${MONO}`;
    g.textAlign = 'left';
    g.fillText(`SEED ${run.seed}`, 42, 94);

    // Time and gravity.
    panel(994, 20, 264, 90, 15);
    g.font = `600 10px ${MONO}`;
    g.fillStyle = 'rgba(168, 200, 224, 0.85)';
    g.textAlign = 'left';
    trackedText(g, 'GRAVITY', 1014, 41, 2, 'left');
    const up = game.player.body.gravityDir < 0;
    g.textAlign = 'right';
    g.font = `700 13px ${MONO}`;
    g.fillStyle = up ? '#7dffe3' : '#9fd8f0';
    g.fillText(up ? 'UPFALL ↑' : 'DOWN ↓', 1238, 41);
    g.textAlign = 'left';
    g.font = `600 10px ${MONO}`;
    g.fillStyle = 'rgba(168, 200, 224, 0.85)';
    g.fillText('TIME', 1014, 66);
    g.textAlign = 'right';
    g.fillStyle = '#eafaff';
    g.font = `700 22px ${MONO}`;
    g.fillText(formatTime(run.time), 1238, 68);
    g.fillStyle = 'rgba(150, 180, 205, 0.62)';
    g.font = `500 10px ${MONO}`;
    g.textAlign = 'left';
    g.fillText(best > 0 ? `BEST ${formatTime(best)}` : 'BEST —', 1014, 94);
    g.textAlign = 'right';
    g.fillText('F FLIP · P PAUSE', 1238, 94);

    // Message.
    if (run.message && run.messageTimer > 0 && run.mode === MODE_PLAY) {
      const alpha = clamp01(run.messageTimer / 0.5);
      g.globalAlpha = alpha;
      g.font = `600 15px ${FONT}`;
      const width = g.measureText(run.message).width + 40;
      panel(VIEW.width / 2 - width / 2, 128, width, 38, 12, 'rgba(6, 24, 30, 0.7)');
      g.fillStyle = '#b9fff0';
      g.textAlign = 'center';
      g.fillText(run.message, VIEW.width / 2, 148);
      g.globalAlpha = 1;
    }

    // Hotbar.
    const slotW = 52;
    const gap = 8;
    const total = HOTBAR.length * slotW + (HOTBAR.length - 1) * gap;
    const x0 = (VIEW.width - total) / 2;
    const y0 = VIEW.height - 78;
    panel(x0 - 12, y0 - 14, total + 24, 78, 16, 'rgba(7, 12, 26, 0.66)');
    g.textAlign = 'center';
    g.font = `600 11px ${MONO}`;
    g.fillStyle = 'rgba(170, 235, 220, 0.8)';
    g.fillText(`${BLOCKS[HOTBAR[run.slot]].name.toUpperCase()} · RIGHT-CLICK TO PLACE`, VIEW.width / 2, y0 - 26);
    HOTBAR.forEach((id, i) => {
      const sx = x0 + i * (slotW + gap);
      const selected = i === run.slot;
      roundRect(g, sx, y0, slotW, slotW, 9);
      g.fillStyle = selected ? 'rgba(72, 231, 194, 0.12)' : 'rgba(255, 255, 255, 0.04)';
      g.fill();
      g.strokeStyle = selected ? 'rgba(125, 255, 227, 0.9)' : 'rgba(180, 210, 230, 0.16)';
      g.lineWidth = selected ? 2 : 1;
      g.stroke();
      const count = run.carried[id] ?? 0;
      g.globalAlpha = count > 0 ? 1 : 0.35;
      drawMiniBlock(id, sx + slotW / 2, y0 + slotW / 2 - 2, 28);
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(190, 220, 235, 0.65)';
      g.font = `600 10px ${MONO}`;
      g.textAlign = 'left';
      g.fillText(String(i + 1), sx + 6, y0 + 10);
      g.textAlign = 'right';
      g.fillStyle = count > 0 ? '#eafaff' : 'rgba(220, 235, 245, 0.35)';
      g.font = `700 12px ${MONO}`;
      g.fillText(String(count), sx + slotW - 6, y0 + slotW - 9);
    });

    // Controls, quietly.
    g.textAlign = 'left';
    g.font = `500 11px ${MONO}`;
    g.fillStyle = 'rgba(190, 218, 238, 0.5)';
    g.fillText('A D  WALK      W  JUMP', 22, VIEW.height - 112);
    g.fillText('LEFT CLICK  MINE      RIGHT CLICK  BUILD', 22, VIEW.height - 95);
    g.fillText('F  FLIP GRAVITY      CLOUDS BOUNCE YOU', 22, VIEW.height - 78);

    g.restore();
  }

  // ---------------------------------------------------------------- cards

  function pill(cx, y, key, label, width) {
    const x = cx - width / 2;
    roundRect(g, x, y, width, 44, 12);
    g.fillStyle = 'rgba(8, 18, 32, 0.66)';
    g.fill();
    g.strokeStyle = 'rgba(160, 230, 220, 0.2)';
    g.lineWidth = 1;
    g.stroke();
    g.font = `700 12px ${MONO}`;
    const keyW = g.measureText(key).width + 18;
    roundRect(g, x + 8, y + 9, keyW, 26, 7);
    g.fillStyle = 'rgba(125, 255, 227, 0.14)';
    g.fill();
    g.strokeStyle = 'rgba(125, 255, 227, 0.4)';
    g.stroke();
    g.fillStyle = '#b9fff0';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(key, x + 8 + keyW / 2, y + 22.5);
    g.fillStyle = 'rgba(225, 242, 250, 0.9)';
    g.font = `500 13px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(label, x + 18 + keyW, y + 23);
  }

  function drawTitle(game, best) {
    const { run } = game;
    g.save();
    g.textBaseline = 'middle';
    const veil = g.createLinearGradient(0, 0, 0, VIEW.height);
    veil.addColorStop(0, 'rgba(4, 9, 22, 0.66)');
    veil.addColorStop(0.5, 'rgba(4, 9, 22, 0.20)');
    veil.addColorStop(1, 'rgba(4, 9, 22, 0.74)');
    g.fillStyle = veil;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    g.textAlign = 'center';
    g.font = `600 12px ${MONO}`;
    g.fillStyle = 'rgba(150, 255, 233, 0.9)';
    trackedText(g, 'A TWO-SIDED SKY ISLAND', VIEW.width / 2, 116, 5, 'center');

    // Gems flanking the name.
    for (const side of [-1, 1]) {
      const cx = VIEW.width / 2 + side * 300;
      const cy = 212;
      const glow = g.createRadialGradient(cx, cy, 2, cx, cy, 46);
      glow.addColorStop(0, 'rgba(98, 243, 210, 0.32)');
      glow.addColorStop(1, 'rgba(98, 243, 210, 0)');
      g.fillStyle = glow;
      g.fillRect(cx - 50, cy - 50, 100, 100);
      g.fillStyle = 'rgba(98, 243, 210, 0.85)';
      diamond(g, cx, cy, 17);
      g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      diamond(g, cx - 3, cy - 4, 5);
      g.fill();
    }

    const nameGradient = g.createLinearGradient(0, 172, 0, 258);
    nameGradient.addColorStop(0, '#eaffff');
    nameGradient.addColorStop(0.45, '#9dffe8');
    nameGradient.addColorStop(1, '#7cc9ff');
    g.font = `900 116px ${FONT}`;
    g.lineWidth = 12;
    g.strokeStyle = 'rgba(4, 10, 22, 0.6)';
    g.strokeText('UPFALL', VIEW.width / 2, 220);
    g.fillStyle = nameGradient;
    g.fillText('UPFALL', VIEW.width / 2, 220);

    g.fillStyle = '#eaf8ff';
    g.font = `600 23px ${FONT}`;
    g.fillText('Mine the sky-gems that hang beneath the island.', VIEW.width / 2, 292);
    g.fillStyle = 'rgba(200, 230, 245, 0.72)';
    g.font = `400 15px ${FONT}`;
    g.fillText('F flips your gravity. Cloudstone throws you back. Sand still falls the way it always did.', VIEW.width / 2, 324);

    const pw = 206;
    const gap = 16;
    const startX = VIEW.width / 2 - (pw * 3 + gap * 2) / 2 + pw / 2;
    pill(startX, 366, 'F', 'flip gravity', pw);
    pill(startX + pw + gap, 366, 'LMB', 'mine blocks', pw);
    pill(startX + (pw + gap) * 2, 366, 'RMB', 'build blocks', pw);

    const pulse = 0.72 + 0.28 * Math.sin(game.clock * 3.2);
    g.globalAlpha = pulse;
    g.fillStyle = '#9dffe8';
    g.font = `700 19px ${MONO}`;
    g.fillText('PRESS SPACE OR CLICK TO FALL IN', VIEW.width / 2, 456);
    g.globalAlpha = 1;

    g.fillStyle = 'rgba(180, 245, 230, 0.65)';
    g.font = `600 11px ${MONO}`;
    trackedText(g, 'SIX SKY-GEMS · ONE ISLAND · THE DEEP SKY KEEPS ITS OWN', VIEW.width / 2, 492, 2.4, 'center');

    g.fillStyle = 'rgba(190, 215, 235, 0.45)';
    g.font = `500 11px ${MONO}`;
    g.fillText(`SEED ${run.seed}${best > 0 ? `   ·   BEST FALL ${formatTime(best)}` : ''}`, VIEW.width / 2, 526);
    g.fillStyle = 'rgba(190, 215, 235, 0.35)';
    g.fillText('A / D  WALK      W  JUMP      P  PAUSE', VIEW.width / 2, 552);
    g.restore();
  }

  function drawPauseCard(game, best) {
    const { run } = game;
    g.save();
    g.fillStyle = 'rgba(4, 9, 20, 0.62)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 230, VIEW.height / 2 - 96, 460, 192, 20);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#eafaff';
    g.font = `800 40px ${FONT}`;
    g.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 34);
    g.fillStyle = 'rgba(200, 230, 245, 0.75)';
    g.font = `400 15px ${FONT}`;
    g.fillText('The island is not going anywhere.', VIEW.width / 2, VIEW.height / 2 + 6);
    g.fillStyle = '#9dffe8';
    g.font = `600 14px ${MONO}`;
    g.fillText('PRESS P OR SPACE TO KEEP EXPLORING', VIEW.width / 2, VIEW.height / 2 + 52);
    g.restore();
  }

  function drawEndCard(game, best) {
    const { run } = game;
    const won = run.mode === MODE_WON;
    g.save();
    g.fillStyle = 'rgba(4, 9, 20, 0.58)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 660;
    const h = 310;
    const x = VIEW.width / 2 - w / 2;
    const y = VIEW.height / 2 - h / 2 + 14;
    panel(x, y, w, h, 22);
    const accent = won ? '#9dffe8' : '#ffbd8a';
    g.strokeStyle = won ? 'rgba(125, 255, 227, 0.3)' : 'rgba(255, 189, 138, 0.28)';
    g.lineWidth = 1.5;
    roundRect(g, x, y, w, h, 22);
    g.stroke();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = accent;
    g.font = `800 ${won ? 38 : 34}px ${FONT}`;
    g.fillText(won ? 'ALL SIX SKY-GEMS' : 'THE DEEP SKY TOOK YOU', VIEW.width / 2, y + 64);
    g.fillStyle = 'rgba(215, 238, 250, 0.78)';
    g.font = `400 16px ${FONT}`;
    g.fillText(
      won ? 'The underside gives up its light. The island keeps nothing else.' : 'You drifted past the island\'s last cloud.',
      VIEW.width / 2, y + 108,
    );

    const stats = [
      ['TIME', formatTime(run.time)],
      ['DUG', String(run.dug)],
      ['BUILT', String(run.placed)],
      ['FLIPS', String(run.flips)],
    ];
    stats.forEach(([label, value], i) => {
      const cx = x + 110 + i * ((w - 220) / 3);
      g.fillStyle = 'rgba(160, 195, 220, 0.6)';
      g.font = `600 10px ${MONO}`;
      trackedText(g, label, cx, y + 156, 2, 'center');
      g.fillStyle = '#eafaff';
      g.font = `700 22px ${MONO}`;
      g.fillText(value, cx, y + 184);
    });

    if (!won) {
      g.fillStyle = 'rgba(190, 235, 225, 0.8)';
      g.font = `500 13px ${MONO}`;
      g.fillText(`${run.gems} OF ${GEMS} SKY-GEMS RECOVERED   ·   SEED ${run.seed}`, VIEW.width / 2, y + 220);
    } else {
      g.fillStyle = 'rgba(190, 235, 225, 0.8)';
      g.font = `500 13px ${MONO}`;
      g.fillText(best > 0 ? `BEST FALL ${formatTime(best)}   ·   SEED ${run.seed}` : `SEED ${run.seed}`, VIEW.width / 2, y + 220);
    }

    const pulse = 0.7 + 0.3 * Math.sin(game.clock * 3.2);
    g.globalAlpha = pulse;
    g.fillStyle = accent;
    g.font = `700 15px ${MONO}`;
    g.fillText(won ? 'PRESS SPACE TO FALL AGAIN' : 'PRESS SPACE TO TRY A NEW DROP', VIEW.width / 2, y + 264);
    g.globalAlpha = 1;
    g.restore();
  }

  // ---------------------------------------------------------------- draw

  function draw(game, mouse, best) {
    const { run } = game;
    g.clearRect(0, 0, VIEW.width, VIEW.height);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    drawSky(game);
    const zoom = game.camera.zoom || 1;
    g.save();
    g.scale(zoom, zoom);
    drawGlows(game);
    drawBlocks(game);
    if (run.mode === MODE_PLAY) drawAim(game, mouse);
    drawPlayer(game);
    drawParticles(game);
    g.restore();
    if (run.mode === MODE_PLAY || run.mode === MODE_PAUSED || run.mode === MODE_WON || run.mode === MODE_LOST) {
      drawHud(game, best);
    }
    if (run.mode === MODE_TITLE) drawTitle(game, best);
    if (run.mode === MODE_PAUSED) drawPauseCard(game, best);
    if (run.mode === MODE_WON || run.mode === MODE_LOST) drawEndCard(game, best);
  }

  return { draw };
}
