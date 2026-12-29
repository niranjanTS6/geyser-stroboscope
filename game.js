const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const strobeFreqEl = document.getElementById("strobe-freq");
const livesEl = document.getElementById("lives");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlaySubtitle = document.getElementById("overlay-subtitle");
const startBtn = document.getElementById("start-btn");

const GAME_STATE = {
  MENU: "MENU",
  PLAYING: "PLAYING",
  GAME_OVER: "GAME_OVER",
};

const state = {
  mode: GAME_STATE.MENU,
  score: 0,
  lives: 3,
  strobeFreq: 4.0, // Hz
  strobeTimer: 0,
  strobeFlashAlpha: 0,
  spawnTimer: 0,
  lastTime: 0,
  keys: new Set(),
};

const player = {
  x: canvas.width / 2,
  y: canvas.height - 54,
  width: 84,
  height: 16,
  speed: 440,
};

const geyser = {
  x: canvas.width / 2,
  y: canvas.height - 16,
  width: 90,
};

let droplets = [];

function resetGame() {
  state.score = 0;
  state.lives = 3;
  state.strobeFreq = 4.0;
  state.strobeTimer = 0;
  state.strobeFlashAlpha = 0;
  state.spawnTimer = 0;
  player.x = canvas.width / 2;
  droplets = [];
  updateHud();
}

function updateHud() {
  scoreEl.textContent = state.score;
  strobeFreqEl.textContent = `${state.strobeFreq.toFixed(1)} Hz`;
  livesEl.textContent = state.lives;
}

function startGame() {
  resetGame();
  state.mode = GAME_STATE.PLAYING;
  overlay.classList.remove("visible");
}

function endGame() {
  state.mode = GAME_STATE.GAME_OVER;
  overlayTitle.textContent = "GAME OVER";
  overlaySubtitle.innerHTML = `Final Score: <strong>${state.score}</strong><br />Press Start to try again.`;
  startBtn.textContent = "Play Again";
  overlay.classList.add("visible");
}

function spawnDroplet() {
  const spread = (Math.random() - 0.5) * 260;
  const speedY = -(420 + Math.random() * 180);
  droplets.push({
    x: geyser.x + (Math.random() - 0.5) * 28,
    y: geyser.y - 10,
    vx: spread,
    vy: speedY,
    radius: 7 + Math.random() * 4,
    illuminated: false,
  });
}

function update(dt) {
  if (state.mode !== GAME_STATE.PLAYING) return;

  // Player movement
  if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) {
    player.x -= player.speed * dt;
  }
  if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) {
    player.x += player.speed * dt;
  }
  player.x = Math.max(player.width / 2, Math.min(canvas.width - player.width / 2, player.x));

  // Strobe frequency tuning
  if (state.keys.has("ArrowUp") || state.keys.has("KeyW")) {
    state.strobeFreq = Math.min(12.0, state.strobeFreq + 4.0 * dt);
  }
  if (state.keys.has("ArrowDown") || state.keys.has("KeyS")) {
    state.strobeFreq = Math.max(1.0, state.strobeFreq - 4.0 * dt);
  }

  // Strobe flash cycle
  const period = 1 / state.strobeFreq;
  state.strobeTimer += dt;
  if (state.strobeTimer >= period) {
    state.strobeTimer -= period;
    state.strobeFlashAlpha = 0.35;
    for (const d of droplets) {
      d.illuminated = true;
    }
  } else {
    state.strobeFlashAlpha = Math.max(0, state.strobeFlashAlpha - 1.8 * dt);
  }

  // Spawn geyser droplets
  state.spawnTimer += dt;
  if (state.spawnTimer >= 0.45) {
    state.spawnTimer = 0;
    spawnDroplet();
  }

  // Update droplets
  const gravity = 520;
  for (let i = droplets.length - 1; i >= 0; i--) {
    const d = droplets[i];
    d.vy += gravity * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;

    // Bounce off side walls
    if (d.x - d.radius < 0) {
      d.x = d.radius;
      d.vx *= -0.8;
    } else if (d.x + d.radius > canvas.width) {
      d.x = canvas.width - d.radius;
      d.vx *= -0.8;
    }

    // Check catch by player
    const hitX = Math.abs(d.x - player.x) <= player.width / 2 + d.radius;
    const hitY = Math.abs(d.y - player.y) <= player.height / 2 + d.radius;
    if (d.vy > 0 && hitX && hitY) {
      state.score += d.illuminated ? 10 : 5;
      droplets.splice(i, 1);
      continue;
    }

    // Missed droplet
    if (d.y - d.radius > canvas.height) {
      droplets.splice(i, 1);
      state.lives -= 1;
      if (state.lives <= 0) {
        updateHud();
        endGame();
        return;
      }
    }
  }

  updateHud();
}

function render() {
  // Background
  ctx.fillStyle = "#050811";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Strobe flash overlay
  if (state.strobeFlashAlpha > 0) {
    ctx.fillStyle = `rgba(186, 230, 253, ${state.strobeFlashAlpha})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Geyser vent
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(geyser.x - geyser.width / 2, geyser.y, geyser.width, 16);
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(geyser.x - 24, geyser.y - 3, 48, 4);

  // Droplets
  for (const d of droplets) {
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
    ctx.fillStyle = d.illuminated ? "#7dd3fc" : "rgba(56, 189, 248, 0.35)";
    ctx.fill();
  }

  // Player collector
  ctx.fillStyle = "#0ea5e9";
  ctx.fillRect(
    player.x - player.width / 2,
    player.y - player.height / 2,
    player.width,
    player.height
  );
  ctx.strokeStyle = "#bae6fd";
  ctx.lineWidth = 2;
  ctx.strokeRect(
    player.x - player.width / 2,
    player.y - player.height / 2,
    player.width,
    player.height
  );
}

function gameLoop(timestamp) {
  if (!state.lastTime) state.lastTime = timestamp;
  const dt = Math.min(0.05, (timestamp - state.lastTime) / 1000);
  state.lastTime = timestamp;

  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", (e) => {
  state.keys.add(e.code);
});

window.addEventListener("keyup", (e) => {
  state.keys.delete(e.code);
});

startBtn.addEventListener("click", startGame);

updateHud();
requestAnimationFrame(gameLoop);
