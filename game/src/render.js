// Drawing only: the race state and the current screen in, pixels out. The camera
// follows the player's car over the world; the HUD (lap, position, time, speed,
// minimap) is drawn in a fixed 1280x720 logical space scaled to the window. Flat
// vector art, canvas text, no images — nothing to load, nothing to fail offline.

import { BOOST_PADS, KMH_PER_PX, LAPS, PALETTE, PLAYER_CARS, ROAD_HALF, VIEW } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { formatMs, playerPosition, positions } from './race.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MINIMAP = { x: VIEW.width - 268, y: 16, width: 252, height: 164 };

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function edgePoints(track, side) {
  const pts = [];
  for (const s of track.samples) {
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    pts.push([s.x + nx * side * (ROAD_HALF + 2), s.y + ny * side * (ROAD_HALF + 2)]);
  }
  return pts;
}

function tracePath(context, points, close) {
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) context.lineTo(points[i][0], points[i][1]);
  if (close) context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let trees = [];
  let mapBounds = null;
  let trackCache = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = 700) {
    if (!fonts.has(size + weight)) fonts.set(size + weight, `${weight} ${size}px ${'system-ui, -apple-system, "Segoe UI", sans-serif'}`);
    context.font = fonts.get(size + weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function buildTrackCache(track) {
    if (trackCache && trackCache.track === track) return trackCache;
    const centre = track.samples.map((s) => [s.x, s.y]);
    const left = edgePoints(track, -1);
    const right = edgePoints(track, 1);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of track.samples) {
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x);
      maxY = Math.max(maxY, s.y);
    }
    mapBounds = { minX, minY, maxX, maxY };
    // Trees and bushes: deterministic scatter, kept clear of the asphalt.
    const rng = createRandom(20261202);
    trees = [];
    for (let i = 0; i < 160; i += 1) {
      const x = minX - 120 + rng() * (maxX - minX + 240);
      const y = minY - 120 + rng() * (maxY - minY + 240);
      let near = Infinity;
      for (let k = 0; k < track.count; k += 4) {
        const s = track.samples[k];
        const d = Math.hypot(x - s.x, y - s.y);
        if (d < near) near = d;
      }
      if (near > ROAD_HALF + 90) trees.push({ x, y, r: 14 + rng() * 22, shade: rng() });
    }
    trackCache = { track, centre, left, right, padSamples };
    return trackCache;
  }

  // Boost pad chevrons: the centreline sample nearest each chevron, computed once.
  let padSamples = null;
  function getPadSamples(track) {
    if (padSamples) return padSamples;
    padSamples = [];
    for (const pad of BOOST_PADS) {
      const start = pad.at * track.length;
      const spots = [];
      for (let d = 0; d < pad.length; d += 70) {
        const dist = start + d;
        let idx = 0;
        let best = Infinity;
        for (let i = 0; i < track.count; i += 1) {
          const dd = Math.abs(track.samples[i].dist - dist);
          if (dd < best) {
            best = dd;
            idx = i;
          }
        }
        spots.push(idx);
      }
      padSamples.push(spots);
    }
    return padSamples;
  }

  function drawGrass(track) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(-400, -400, 4400, 3400);
    // Mowed stripes.
    context.fillStyle = PALETTE.grassLight;
    for (let x = -400; x < 4000; x += 420) {
      context.fillRect(x, -400, 210, 3400);
    }
    context.fillStyle = PALETTE.grassDark;
    for (const t of trees) {
      context.beginPath();
      context.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = t.shade > 0.5 ? PALETTE.grassLight : PALETTE.grassDark;
      context.beginPath();
      context.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.grassDark;
    }
  }

  function drawTrack(track) {
    const { centre, left, right } = buildTrackCache(track);
    // Shoulder, then asphalt.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = (ROAD_HALF + 12) * 2;
    tracePath(context, centre, true);
    context.stroke();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = ROAD_HALF * 2;
    tracePath(context, centre, true);
    context.stroke();
    // Red/white kerbs on both edges.
    for (const edge of [left, right]) {
      context.strokeStyle = PALETTE.kerbRed;
      context.lineWidth = 10;
      context.setLineDash([26, 26]);
      context.lineDashOffset = 0;
      tracePath(context, edge, true);
      context.stroke();
      context.strokeStyle = PALETTE.kerbWhite;
      context.lineDashOffset = 26;
      tracePath(context, edge, true);
      context.stroke();
      context.setLineDash([]);
    }
    // Centre dashes.
    context.strokeStyle = 'rgba(245, 240, 220, 0.5)';
    context.lineWidth = 4;
    context.setLineDash([34, 44]);
    tracePath(context, centre, true);
    context.stroke();
    context.setLineDash([]);

    // Boost pads: cyan chevrons across the road (sample indices cached at boot).
    for (const spots of getPadSamples(track)) {
      for (const idx of spots) {
        const s = track.samples[idx];
        const nx = -Math.sin(s.angle);
        const ny = Math.cos(s.angle);
        context.save();
        context.translate(s.x, s.y);
        context.rotate(s.angle);
        context.fillStyle = 'rgba(55, 200, 255, 0.75)';
        for (const off of [-46, 0, 46]) {
          context.beginPath();
          context.moveTo(off - 16, -26);
          context.lineTo(off + 16, 0);
          context.lineTo(off - 16, 26);
          context.lineTo(off - 2, 0);
          context.closePath();
          context.fill();
        }
        context.restore();
      }
    }

    // Start/finish: a checkered band across the road at sample 0.
    const s0 = track.samples[0];
    context.save();
    context.translate(s0.x, s0.y);
    context.rotate(s0.angle);
    const cell = 11;
    for (let row = -4; row < 4; row += 1) {
      for (let col = -8; col < 8; col += 1) {
        context.fillStyle = (row + col) % 2 === 0 ? '#f2ede2' : '#16181c';
        context.fillRect(col * cell, row * cell, cell, cell);
      }
    }
    context.restore();
  }

  function drawSkids(race) {
    for (const skid of race.skids) {
      context.save();
      context.translate(skid.x, skid.y);
      context.rotate(skid.angle);
      context.fillStyle = `rgba(20, 20, 22, ${0.5 * skid.life})`;
      context.fillRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2 - 2, CAR_LENGTH, 4);
      context.fillRect(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 2, CAR_LENGTH, 4);
      context.restore();
    }
  }

  function drawPuffs(race) {
    for (const p of race.puffs) {
      context.globalAlpha = 0.55 * p.life;
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.big ? 12 : 7, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.beginPath();
    context.ellipse(2, 4, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, 0, 0, Math.PI * 2);
    context.fill();
    // Body.
    context.fillStyle = car.color;
    context.beginPath();
    const r = 7;
    const hw = CAR_WIDTH / 2;
    const hl = CAR_LENGTH / 2;
    context.moveTo(-hl + r, -hw);
    context.lineTo(hl - r - 6, -hw);
    context.quadraticCurveTo(hl, -hw, hl, -hw + r);
    context.lineTo(hl, hw - r);
    context.quadraticCurveTo(hl, hw, hl - r - 6, hw);
    context.lineTo(-hl + r, hw);
    context.quadraticCurveTo(-hl, hw, -hl, hw - r);
    context.lineTo(-hl, -hw + r);
    context.quadraticCurveTo(-hl, -hw, -hl + r, -hw);
    context.fill();
    // Nose stripe and roof.
    context.fillStyle = car.accent;
    context.fillRect(-4, -hw + 2, 8, (hw - 2) * 2);
    context.fillStyle = 'rgba(10, 14, 18, 0.85)';
    context.fillRect(-8, -hw + 5, 18, (hw - 5) * 2);
    // Spoiler.
    context.fillStyle = 'rgba(10, 14, 18, 0.9)';
    context.fillRect(-hl - 2, -hw - 2, 6, (hw + 2) * 2);
    // Headlights.
    context.fillStyle = '#fff8c8';
    context.fillRect(hl - 3, -hw + 3, 3, 5);
    context.fillRect(hl - 3, hw - 8, 3, 5);
    // Name tag above the car.
    context.rotate(-car.angle);
    context.font = '700 13px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillStyle = isPlayer ? PALETTE.gold : '#ffffff';
    context.fillText(isPlayer ? 'KAMU' : car.name.toUpperCase(), 0, -hw - 8);
    context.restore();
  }

  function drawMinimap(race) {
    const { x, y, width, height } = MINIMAP;
    const b = mapBounds;
    const scale = Math.min(width / (b.maxX - b.minX), height / (b.maxY - b.minY));
    const ox = x + (width - (b.maxX - b.minX) * scale) / 2;
    const oy = y + (height - (b.maxY - b.minY) * scale) / 2;
    context.fillStyle = 'rgba(10, 16, 12, 0.78)';
    context.fillRect(x - 6, y - 6, width + 12, height + 12);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x - 6, y - 6, width + 12, height + 12);
    context.strokeStyle = '#9aa39a';
    context.lineWidth = 5;
    context.lineJoin = 'round';
    context.beginPath();
    race.track.samples.forEach((s, i) => {
      const px = ox + (s.x - b.minX) * scale;
      const py = oy + (s.y - b.minY) * scale;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.closePath();
    context.stroke();
    for (const car of race.cars) {
      const px = ox + (car.x - b.minX) * scale;
      const py = oy + (car.y - b.minY) * scale;
      context.fillStyle = car.isPlayer ? PALETTE.gold : car.color;
      context.beginPath();
      context.arc(px, py, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
      context.fill();
      if (car.isPlayer) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
    text('SIRKUIT', x + width / 2, y + height + 24, 13, PALETTE.muted, 'center', 600);
  }

  function drawHud(race, screen) {
    const player = race.player;
    const pos = playerPosition(race);
    const lap = Math.min(player.lap, LAPS);
    // Top-left: lap, position, time.
    context.fillStyle = 'rgba(10, 16, 12, 0.78)';
    context.fillRect(14, 14, 300, 108);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(14, 14, 300, 108);
    text(`LAP ${lap}/${LAPS}`, 30, 52, 34, PALETTE.text, 'left');
    text(ordinal(pos), 30, 96, 30, pos === 1 ? PALETTE.gold : PALETTE.text, 'left');
    text(`dari 5`, 118, 96, 20, PALETTE.muted, 'left');
    text(formatMs(race.timeMs), 298, 52, 26, PALETTE.text, 'right');
    text(`Terbaik ${formatMs(player.bestLapMs)}`, 298, 88, 16, PALETTE.muted, 'right');
    text(`Terakhir ${formatMs(player.lastLapMs)}`, 298, 110, 16, PALETTE.muted, 'right');
    if (race.lapFlash > 0) {
      context.globalAlpha = Math.min(1, race.lapFlash);
      text(player.lap === LAPS ? 'FINAL LAP!' : `LAP ${player.lap}`, VIEW.width / 2, 120, 44, PALETTE.gold, 'center');
      context.globalAlpha = 1;
    }

    drawMinimap(race);

    // Bottom-right: speedometer.
    const kmh = Math.round(player.speed * KMH_PER_PX);
    context.fillStyle = 'rgba(10, 16, 12, 0.78)';
    context.fillRect(VIEW.width - 254, VIEW.height - 118, 240, 104);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(VIEW.width - 254, VIEW.height - 118, 240, 104);
    text(`${kmh}`, VIEW.width - 40, VIEW.height - 46, 56, PALETTE.text, 'right');
    text('km/h', VIEW.width - 38, VIEW.height - 46, 20, PALETTE.muted, 'left');
    const ratio = Math.min(1, player.speed / 700);
    context.fillStyle = 'rgba(255,255,255,0.15)';
    context.fillRect(VIEW.width - 240, VIEW.height - 34, 212, 10);
    context.fillStyle = ratio > 0.85 ? PALETTE.red : ratio > 0.6 ? PALETTE.gold : PALETTE.green;
    context.fillRect(VIEW.width - 240, VIEW.height - 34, 212 * ratio, 10);
    if (player.boosting) text('BOOST!', VIEW.width - 240, VIEW.height - 86, 22, PALETTE.boost, 'left');
    else if (player.drifting) text('DRIFT!', VIEW.width - 240, VIEW.height - 86, 22, PALETTE.gold, 'left');
    else if (player.offTrack) text('OFF-TRACK', VIEW.width - 240, VIEW.height - 86, 22, PALETTE.red, 'left');

    // Bottom-left: controls + standings.
    context.fillStyle = 'rgba(10, 16, 12, 0.6)';
    context.fillRect(14, VIEW.height - 118, 300, 104);
    const order = positions(race);
    order.forEach((car, i) => {
      const yy = VIEW.height - 96 + i * 19;
      context.fillStyle = car.color;
      context.fillRect(26, yy - 11, 12, 12);
      text(`${i + 1}. ${car.isPlayer ? 'Kamu' : car.name}`, 46, yy, 15, car.isPlayer ? PALETTE.gold : PALETTE.text, 'left', car.isPlayer ? 800 : 500);
      text(car.finished ? formatMs(car.finishTime) : `Lap ${Math.min(car.lap, LAPS)}`, 300, yy, 15, PALETTE.muted, 'right', 500);
    });

    // Centre messages.
    if (race.message && screen !== SCREEN_OVER) {
      text(race.message, VIEW.width / 2, 200, 52, race.message === 'GO!' ? PALETTE.green : PALETTE.gold, 'center');
    }
    if (player.wrongWay > 1.2 && race.phase === 'race') {
      text('SALAH ARAH — PUTAR BALIK!', VIEW.width / 2, 260, 30, PALETTE.red, 'center');
    }
    if (screen === SCREEN_COUNTDOWN) {
      const elapsed = 3.2 - race.countdown;
      const lit = elapsed < 1 ? 3 : elapsed < 2 ? 2 : elapsed < 3 ? 1 : 0;
      const cy = 300;
      for (let i = 0; i < 3; i += 1) {
        const cx = VIEW.width / 2 + (i - 1) * 84;
        context.fillStyle = i < lit ? PALETTE.red : 'rgba(255,255,255,0.18)';
        context.beginPath();
        context.arc(cx, cy, 30, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = 'rgba(255,255,255,0.4)';
        context.lineWidth = 2;
        context.stroke();
      }
      const num = Math.max(1, Math.ceil(race.countdown - 0.2));
      text(String(num), VIEW.width / 2, cy + 110, 64, PALETTE.text, 'center');
    }
    if (screen === SCREEN_PAUSED) {
      text('JEDA — tekan P untuk lanjut', VIEW.width / 2, VIEW.height - 150, 26, PALETTE.text, 'center');
    }
  }

  function drawSpeedLines(race) {
    const ratio = Math.min(1, race.player.speed / 700);
    if (ratio < 0.55) return;
    context.save();
    context.strokeStyle = `rgba(255, 255, 255, ${(ratio - 0.5) * 0.7})`;
    context.lineWidth = 2;
    const dir = Math.atan2(race.player.vy, race.player.vx);
    for (let i = 0; i < 16; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 320 + Math.random() * 260;
      const x = VIEW.width / 2 + Math.cos(a) * r;
      const y = VIEW.height / 2 + Math.sin(a) * r;
      const len = 26 + ratio * 60;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + Math.cos(dir) * len, y + Math.sin(dir) * len);
      context.stroke();
    }
    context.restore();
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(10, 16, 12, 0.92)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, VIEW.width / 2, y + 64, 46, PALETTE.text, 'center');
    lines.forEach((line, i) => {
      text(line.text, VIEW.width / 2, y + 112 + i * 34, line.size || 21, line.color || PALETTE.muted, 'center', line.weight || 500);
    });
    text(prompt, VIEW.width / 2, y + height - 30, 22, PALETTE.gold, 'center');
  }

  function drawTitle(race, ui) {
    const def = PLAYER_CARS[ui.selectedCar];
    drawPanel(
      'EMBER CIRCUIT',
      [
        { text: 'Balapan 3 lap di Sirkuit Ember — rem lebih awal, drift di tikungan,', size: 20 },
        { text: 'kejar 4 rival dan rebut garis finish. Boost biru memberi dorongan.', size: 20 },
        { text: `Mobil: ${def.name} — ${def.tag}`, size: 20, color: def.color, weight: 700 },
        { text: 'Pilih mobil: tombol 1 / 2 / 3 — Komet (seimbang) · Rajawali (cepat) · Badak (grip)', size: 18 },
        { text: 'Kontrol: ↑/W gas · ↓/S rem · ←→/AD setir · Spasi drift · P jeda · R restart', size: 18 },
        { text: ui.bestMs > 0 ? `Waktu terbaikmu: ${formatMs(ui.bestMs)}` : 'Belum ada waktu terbaik — jadilah yang pertama!', size: 18, color: PALETTE.gold },
      ],
      'Tekan Spasi atau klik untuk start',
      PALETTE.gold,
    );
    // Car cards under the panel.
    const cardY = VIEW.height / 2 + 190;
    PLAYER_CARS.forEach((car, i) => {
      const cx = VIEW.width / 2 + (i - 1) * 210;
      context.fillStyle = i === ui.selectedCar ? 'rgba(255, 210, 60, 0.2)' : 'rgba(10, 16, 12, 0.8)';
      context.fillRect(cx - 95, cardY, 190, 56);
      context.strokeStyle = i === ui.selectedCar ? PALETTE.gold : PALETTE.panelEdge;
      context.lineWidth = i === ui.selectedCar ? 2 : 1;
      context.strokeRect(cx - 95, cardY, 190, 56);
      context.fillStyle = car.color;
      context.fillRect(cx - 80, cardY + 18, 34, 18);
      text(`${i + 1}. ${car.name}`, cx - 38, cardY + 32, 20, PALETTE.text, 'left');
      text(`Top ${Math.round(car.topSpeed * KMH_PER_PX)} km/h`, cx - 38, cardY + 50, 14, PALETTE.muted, 'left');
    });
  }

  function drawResults(race, ui) {
    const player = race.player;
    const win = race.finalPosition === 1;
    const lines = race.results.map((r) => ({
      text: `${r.pos}. ${r.name} — ${r.timeMs ? formatMs(r.timeMs) : 'belum finish'}${r.bestLapMs ? `  ·  lap terbaik ${formatMs(r.bestLapMs)}` : ''}`,
      size: 20,
      color: r.isPlayer ? PALETTE.gold : PALETTE.text,
      weight: r.isPlayer ? 800 : 500,
    }));
    lines.push({ text: `Waktumu: ${formatMs(player.finishTime)}  ·  Lap terbaik: ${formatMs(player.bestLapMs)}`, size: 19, color: PALETTE.muted });
    drawPanel(
      win ? 'KAMU MENANG!' : `FINISH — POSISI ${race.finalPosition}`,
      lines,
      'Tekan R atau Spasi untuk balapan lagi',
      win ? PALETTE.gold : PALETTE.panelEdge,
    );
  }

  function draw(race, screen, ui) {
    buildTrackCache(race.track);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    // Camera: follow the player, look a little ahead, zoom out slightly with speed.
    const player = race.player;
    const speedRatio = Math.min(1, player.speed / 700);
    const zoom = 1.14 - speedRatio * 0.24;
    const lookX = Math.cos(player.angle) * 70;
    const lookY = Math.sin(player.angle) * 70;
    const shake = player.offTrack && player.speed > 150 ? 3 : speedRatio > 0.9 ? 1.5 : 0;
    const camX = VIEW.width / 2 - (player.x + lookX) * zoom + (Math.random() - 0.5) * shake;
    const camY = VIEW.height / 2 - (player.y + lookY) * zoom + (Math.random() - 0.5) * shake;
    context.save();
    context.translate(camX, camY);
    context.scale(zoom, zoom);
    drawGrass(race.track);
    drawTrack(race.track);
    drawSkids(race);
    drawPuffs(race);
    for (const car of race.cars) {
      if (!car.isPlayer) drawCar(car, false);
    }
    drawCar(player, true);
    context.restore();

    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(8, 12, 9, 0.45)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
      drawTitle(race, ui);
      return;
    }
    drawHud(race, screen);
    drawSpeedLines(race);
    if (screen === SCREEN_OVER) {
      context.fillStyle = 'rgba(8, 12, 9, 0.55)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
      drawResults(race, ui);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
