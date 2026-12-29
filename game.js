const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const movesEl = document.getElementById("moves");
const timerEl = document.getElementById("timer");
const strobeFreqEl = document.getElementById("strobe-freq");
const livesEl = document.getElementById("lives");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const menuView = document.getElementById("menu-view");
const howtoView = document.getElementById("howto-view");
const settingsView = document.getElementById("settings-view");
const gameoverView = document.getElementById("gameover-view");
const gameoverScore = document.getElementById("gameover-score");
const levelcompleteView = document.getElementById("levelcomplete-view");
const levelcompleteScore = document.getElementById("levelcomplete-score");
const pauseView = document.getElementById("pause-view");
const victoryView = document.getElementById("victory-view");
const victoryStats = document.getElementById("victory-stats");

const playBtn = document.getElementById("play-btn");
const howtoBtn = document.getElementById("howto-btn");
const settingsBtn = document.getElementById("settings-btn");
const howtoBackBtn = document.getElementById("howto-back-btn");
const settingsBackBtn = document.getElementById("settings-back-btn");
const restartBtn = document.getElementById("restart-btn");
const mainmenuBtn = document.getElementById("mainmenu-btn");
const continueBtn = document.getElementById("continue-btn");
const pauseBtn = document.getElementById("pause-btn");
const resumeBtn = document.getElementById("resume-btn");
const pauseRestartBtn = document.getElementById("pause-restart-btn");
const pauseMenuBtn = document.getElementById("pause-menu-btn");
const playagainBtn = document.getElementById("playagain-btn");
const soundBtn = document.getElementById("sound-btn");

const settingFlash = document.getElementById("setting-flash");
const settingFreq = document.getElementById("setting-freq");
const settingFreqVal = document.getElementById("setting-freq-val");

const GAME_STATE = {
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  VICTORY: "VICTORY",
  GAME_OVER: "GAME_OVER",
};

const state = {
  mode: GAME_STATE.MENU,
  level: 1,
  score: 0,
  moves: 15,
  maxMoves: 15,
  timeLeft: 45,
  totalPlayTime: 0,
  lives: 3,
  strobeFreq: 4.0, // Hz
  strobeTimer: 0,
  strobeFlashAlpha: 0,
  spawnTimer: 0,
  lastTime: 0,
  time: 0,
  keys: new Set(),
};

const player = {
  x: canvas.width / 2,
  y: canvas.height - 54,
  width: 84,
  height: 16,
  speed: 440,
  invulnTimer: 0,
};

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function circleRectOverlap(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

function getArenaColliders() {
  const cx = canvas.width / 2;
  const cy = 310;
  const colliders = [
    // Central solenoid machine
    { x: cx - 72, y: cy - 46, w: 144, h: 92 },
  ];

  if (state.level >= 2) {
    colliders.push(
      { x: cx - 185 - 26, y: cy - 24, w: 52, h: 48 },
      { x: cx + 185 - 26, y: cy - 24, w: 52, h: 48 }
    );
  }

  // Magnetic plungers
  const headXOffset = 28 + solenoid.plungerOffset;
  const plungerList =
    state.level >= 2
      ? [
          { x: 115, y: cy - 34, dir: 1 },
          { x: 115, y: cy + 34, dir: 1 },
          { x: canvas.width - 115, y: cy - 34, dir: -1 },
          { x: canvas.width - 115, y: cy + 34, dir: -1 },
        ]
      : [
          { x: 115, y: cy, dir: 1 },
          { x: canvas.width - 115, y: cy, dir: -1 },
        ];

  for (const p of plungerList) {
    const hx = p.dir === 1 ? p.x + headXOffset : p.x - headXOffset - 16;
    colliders.push({ x: hx, y: p.y - 20, w: 16, h: 40 });
  }

  // Pin-locks
  for (const lock of solenoid.pinLocks) {
    colliders.push({ x: lock.x - 14, y: lock.y - 12, w: 28, h: 24 });
  }

  return colliders;
}

const geyser = {
  x: canvas.width / 2,
  y: canvas.height - 16,
  width: 90,
};

const solenoid = {
  x: canvas.width / 2,
  y: 310,
  cooldown: 0,
  maxCooldown: 0.35,
  pulseWaves: [], // { radius, maxRadius, alpha, color }
  lastPulseType: "attract",
  plungerOffset: 0,
  plungerTarget: 0,
  pinLocks: [],
  lockIndex: 0,
  movesUsedInSequence: 0,
  beatPhase: 0, // 0..1 rhythmic cycle
  feedbackText: "",
  feedbackColor: "#22d3ee",
  feedbackTimer: 0,
  feedbackFlashAlpha: 0,
  resonantShards: [],
};

function generatePinLockSequence() {
  const cx = canvas.width / 2;
  const cy = 310;
  // Level 1: 3 pin-locks; Level 2+: 6 pin-locks connected to left/center/right solenoid nodes
  const positions =
    state.level === 1
      ? [
          { x: cx - 105, y: cy - 52, node: "center" },
          { x: cx, y: cy - 68, node: "center" },
          { x: cx + 105, y: cy - 52, node: "center" },
        ]
      : [
          { x: cx - 150, y: cy - 58, node: "left" },
          { x: cx - 55, y: cy - 72, node: "center" },
          { x: cx + 55, y: cy - 72, node: "center" },
          { x: cx + 150, y: cy - 58, node: "right" },
          { x: cx - 105, y: cy + 56, node: "left" },
          { x: cx + 105, y: cy + 56, node: "right" },
        ];
  solenoid.pinLocks = positions.map((pos) => ({
    x: pos.x,
    y: pos.y,
    node: pos.node,
    required: Math.random() < 0.5 ? "attract" : "repel",
    unlocked: false,
  }));
  solenoid.lockIndex = 0;

  // Level 2+: 2 resonant crystal shard hazards that cycle active/dormant
  if (state.level >= 2) {
    solenoid.resonantShards = [
      { x: cx - 140, y: cy + 8, phase: 0, active: false },
      { x: cx + 140, y: cy + 8, phase: Math.PI, active: false },
    ];
  } else {
    solenoid.resonantShards = [];
  }
}

let droplets = [];

// Pre-generated cave environment elements for consistent 2D rendering
const crystalClusters = [
  // Left wall & floor clusters
  { x: 42, y: 540, scale: 1.1, angle: -0.25, shards: 3 },
  { x: 95, y: 575, scale: 0.85, angle: 0.15, shards: 2 },
  { x: 24, y: 260, scale: 0.9, angle: 1.2, shards: 3 },
  // Right wall & floor clusters
  { x: 858, y: 540, scale: 1.1, angle: 0.25, shards: 3 },
  { x: 805, y: 575, scale: 0.85, angle: -0.15, shards: 2 },
  { x: 876, y: 250, scale: 0.9, angle: -1.2, shards: 3 },
  // Ceiling clusters
  { x: 170, y: 18, scale: 0.95, angle: Math.PI + 0.15, shards: 3 },
  { x: 450, y: 12, scale: 0.8, angle: Math.PI, shards: 2 },
  { x: 730, y: 18, scale: 0.95, angle: Math.PI - 0.15, shards: 3 },
];

const ambientMotes = Array.from({ length: 24 }, (_, i) => ({
  x: (i * 137) % canvas.width,
  y: (i * 89) % canvas.height,
  r: 1.2 + (i % 3) * 0.8,
  speed: 12 + (i % 5) * 6,
  phase: i * 0.7,
}));

const settings = {
  strobeFlash: true,
  defaultFreq: 4.0,
  soundEnabled: true,
};

// --- Web Audio API Synthesizer (Background Music & SFX) ---
let audioCtx = null;
let bgmInterval = null;
const bgmNotes = [130.81, 164.81, 196.0, 246.94]; // C3, E3, G3, B3
let bgmStep = 0;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTone(freqStart, freqEnd, duration, type = "sine", volume = 0.12) {
  if (!settings.soundEnabled) return;
  ensureAudio();
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
  }
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function playPulseSound(type) {
  if (type === "attract") {
    playTone(320, 640, 0.16, "sine", 0.12);
  } else {
    playTone(520, 240, 0.16, "triangle", 0.12);
  }
}

function playPinLockSound() {
  playTone(880, 1320, 0.18, "sine", 0.14);
}

function playHazardSound() {
  playTone(170, 75, 0.28, "sawtooth", 0.13);
}

function playVictorySound() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    setTimeout(() => playTone(n, n, 0.22, "triangle", 0.14), idx * 110);
  });
}

function playGameOverSound() {
  const notes = [329.63, 246.94, 196.0];
  notes.forEach((n, idx) => {
    setTimeout(() => playTone(n, n * 0.9, 0.28, "sawtooth", 0.11), idx * 150);
  });
}

function startBgm() {
  if (bgmInterval || !settings.soundEnabled) return;
  ensureAudio();
  bgmInterval = setInterval(() => {
    if (settings.soundEnabled && state.mode === GAME_STATE.PLAYING) {
      const freq = bgmNotes[bgmStep % bgmNotes.length];
      bgmStep += 1;
      playTone(freq, freq, 0.45, "sine", 0.035);
    }
  }, 550);
}

function stopBgm() {
  if (bgmInterval) {
    clearInterval(bgmInterval);
    bgmInterval = null;
  }
}

function toggleSound() {
  settings.soundEnabled = !settings.soundEnabled;
  soundBtn.textContent = settings.soundEnabled ? "Sound: On" : "Sound: Off";
  if (settings.soundEnabled) {
    startBgm();
  } else {
    stopBgm();
  }
}

function showPanel(panel) {
  menuView.classList.add("hidden");
  howtoView.classList.add("hidden");
  settingsView.classList.add("hidden");
  gameoverView.classList.add("hidden");
  levelcompleteView.classList.add("hidden");
  pauseView.classList.add("hidden");
  victoryView.classList.add("hidden");
  panel.classList.remove("hidden");
}

function resetGame() {
  state.level = 1;
  state.score = 0;
  state.moves = state.maxMoves;
  state.timeLeft = 45;
  state.totalPlayTime = 0;
  state.lives = 3;
  state.strobeFreq = settings.defaultFreq;
  state.strobeTimer = 0;
  state.strobeFlashAlpha = 0;
  state.spawnTimer = 0;
  player.x = canvas.width / 2;
  droplets = [];
  solenoid.cooldown = 0;
  solenoid.pulseWaves = [];
  solenoid.movesUsedInSequence = 0;
  generatePinLockSequence();
  updateHud();
}

function updateHud() {
  scoreEl.textContent = state.score;
  movesEl.textContent = state.moves;
  timerEl.textContent = `${Math.ceil(state.timeLeft)}s`;
  strobeFreqEl.textContent = `${state.strobeFreq.toFixed(1)} Hz`;
  livesEl.textContent = state.lives;
}

function startGame() {
  resetGame();
  state.mode = GAME_STATE.PLAYING;
  overlay.classList.remove("visible");
  startBgm();
}

function showMainMenu() {
  state.mode = GAME_STATE.MENU;
  overlayTitle.textContent = "GEODE SOLENOID";
  showPanel(menuView);
  overlay.classList.add("visible");
}

function showLevelComplete() {
  state.mode = GAME_STATE.LEVEL_COMPLETE;
  overlayTitle.textContent = `LEVEL ${state.level} COMPLETE`;
  levelcompleteScore.innerHTML = `Score: <strong>${state.score}</strong>`;
  showPanel(levelcompleteView);
  overlay.classList.add("visible");
}

function continueGame() {
  state.level += 1;
  state.moves = state.maxMoves;
  state.lives = 3;
  state.timeLeft = 60;
  solenoid.movesUsedInSequence = 0;
  generatePinLockSequence();
  updateHud();
  state.mode = GAME_STATE.PLAYING;
  overlay.classList.remove("visible");
}

function pauseGame() {
  if (state.mode !== GAME_STATE.PLAYING) return;
  state.mode = GAME_STATE.PAUSED;
  overlayTitle.textContent = "GEODE SOLENOID";
  showPanel(pauseView);
  overlay.classList.add("visible");
}

function resumeGame() {
  if (state.mode !== GAME_STATE.PAUSED) return;
  state.mode = GAME_STATE.PLAYING;
  overlay.classList.remove("visible");
}

function restartCurrentLevel() {
  state.moves = state.maxMoves;
  state.lives = 3;
  state.timeLeft = state.level === 1 ? 45 : 60;
  state.strobeFreq = settings.defaultFreq;
  state.strobeTimer = 0;
  state.strobeFlashAlpha = 0;
  state.spawnTimer = 0;
  player.x = canvas.width / 2;
  player.invulnTimer = 0;
  droplets = [];
  solenoid.cooldown = 0;
  solenoid.pulseWaves = [];
  solenoid.movesUsedInSequence = 0;
  generatePinLockSequence();
  updateHud();
  state.mode = GAME_STATE.PLAYING;
  overlay.classList.remove("visible");
}

function showVictory() {
  state.mode = GAME_STATE.VICTORY;
  overlayTitle.textContent = "VICTORY!";
  victoryStats.innerHTML = `Total Score: <strong>${state.score}</strong><br />Completion Time: <strong>${state.totalPlayTime.toFixed(1)}s</strong>`;
  showPanel(victoryView);
  overlay.classList.add("visible");
  playVictorySound();
}

function endGame() {
  state.mode = GAME_STATE.GAME_OVER;
  overlayTitle.textContent = "GAME OVER";
  gameoverScore.innerHTML = `Level <strong>${state.level}</strong> &mdash; Final Score: <strong>${state.score}</strong>`;
  showPanel(gameoverView);
  overlay.classList.add("visible");
  playGameOverSound();
}

function spawnDroplet() {
  if (droplets.length >= 25) return;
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

function triggerMagneticPulse(type = "attract") {
  if (state.mode !== GAME_STATE.PLAYING || solenoid.cooldown > 0 || state.moves <= 0) return;

  state.moves -= 1;
  solenoid.movesUsedInSequence += 1;
  solenoid.cooldown = solenoid.maxCooldown;
  solenoid.lastPulseType = type;
  solenoid.plungerTarget = type === "attract" ? 42 : -22;
  playPulseSound(type);

  // Level 2+: Check if pulsing near an active resonant crystal shard
  const hitActiveShard = solenoid.resonantShards.some((s) => s.active);
  if (hitActiveShard) {
    playHazardSound();
    state.lives -= 1;
    state.score = Math.max(0, state.score - 50);
    for (const lock of solenoid.pinLocks) {
      lock.unlocked = false;
    }
    solenoid.lockIndex = 0;
    solenoid.movesUsedInSequence = 0;
    solenoid.feedbackText = "SHARD BACKLASH! -50 PTS";
    solenoid.feedbackColor = "#f87171";
    solenoid.feedbackTimer = 1.0;
    solenoid.feedbackFlashAlpha = 1.0;
    solenoid.pulseWaves.push({
      radius: 18,
      maxRadius: 240,
      alpha: 0.95,
      color: "#f87171",
    });
    updateHud();
    if (state.lives <= 0 || state.moves <= 0) {
      endGame();
    }
    return;
  }

  // Check rhythmic pin-lock sequence (order + timing)
  const targetLock = solenoid.pinLocks[solenoid.lockIndex];
  let waveColor = type === "attract" ? "#22d3ee" : "#a855f7";
  const beatWindow = state.level >= 2 ? 0.18 : 0.3;
  if (targetLock) {
    const onBeat = solenoid.beatPhase <= beatWindow || solenoid.beatPhase >= 1 - beatWindow;
    if (type === targetLock.required && onBeat) {
      targetLock.unlocked = true;
      solenoid.lockIndex += 1;
      state.score += 40;
      playPinLockSound();
      solenoid.feedbackText = "ON BEAT +40";
      solenoid.feedbackColor = "#4ade80";
      solenoid.feedbackTimer = 0.8;
      solenoid.feedbackFlashAlpha = 0.85;
      waveColor = "#4ade80";
      if (solenoid.lockIndex >= solenoid.pinLocks.length) {
        const efficiencyBonus = state.moves * 10;
        state.score += 100 + efficiencyBonus;
        state.moves = Math.min(state.maxMoves, state.moves + solenoid.movesUsedInSequence);
        solenoid.movesUsedInSequence = 0;
        solenoid.feedbackText = `SEQUENCE +100 | EFFICIENCY +${efficiencyBonus}`;
        solenoid.feedbackColor = "#22d3ee";
        waveColor = "#22d3ee";
        updateHud();
        if (state.level >= 2) {
          showVictory();
        } else {
          showLevelComplete();
        }
        return;
      }
    } else {
      for (const lock of solenoid.pinLocks) {
        lock.unlocked = false;
      }
      solenoid.lockIndex = 0;
      solenoid.movesUsedInSequence = 0;
      state.score = Math.max(0, state.score - 20);
      solenoid.feedbackText = !onBeat ? "OFF BEAT! -20" : "WRONG PULSE! -20";
      solenoid.feedbackColor = "#f87171";
      solenoid.feedbackTimer = 0.8;
      solenoid.feedbackFlashAlpha = 0.9;
      waveColor = "#f87171";
      playHazardSound();
    }
    updateHud();
    if (state.moves <= 0) {
      endGame();
      return;
    }
  }

  solenoid.pulseWaves.push({
    radius: 18,
    maxRadius: 240,
    alpha: 0.95,
    color: waveColor,
  });

  for (const d of droplets) {
    d.illuminated = true;
    if (type === "attract") {
      const dx = player.x - d.x;
      d.vx += Math.sign(dx) * Math.min(180, Math.abs(dx) * 0.9);
    } else {
      d.vy = Math.min(d.vy, -180) - 120;
    }
  }
}

function update(dt) {
  if (state.mode !== GAME_STATE.PLAYING) return;

  // Countdown timer & total completion time
  state.totalPlayTime += dt;
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.timeLeft <= 0 || state.lives <= 0) {
    updateHud();
    endGame();
    return;
  }

  // Update resonant crystal shards (Level 2+)
  for (const shard of solenoid.resonantShards) {
    shard.phase = (shard.phase + dt * 1.4) % (Math.PI * 2);
    shard.active = Math.sin(shard.phase) > 0.35;
  }
  const beatSpeed = state.level >= 2 ? 1.45 : 0.9;
  solenoid.beatPhase = (solenoid.beatPhase + dt * beatSpeed) % 1;
  if (solenoid.feedbackTimer > 0) {
    solenoid.feedbackTimer = Math.max(0, solenoid.feedbackTimer - dt);
  }
  if (solenoid.feedbackFlashAlpha > 0) {
    solenoid.feedbackFlashAlpha = Math.max(0, solenoid.feedbackFlashAlpha - 2.4 * dt);
  }
  if (solenoid.cooldown > 0) {
    solenoid.cooldown = Math.max(0, solenoid.cooldown - dt);
  } else {
    solenoid.plungerTarget = 0;
  }
  solenoid.plungerOffset += (solenoid.plungerTarget - solenoid.plungerOffset) * Math.min(1, 14 * dt);
  for (let i = solenoid.pulseWaves.length - 1; i >= 0; i--) {
    const w = solenoid.pulseWaves[i];
    w.radius += 420 * dt;
    w.alpha = Math.max(0, 1 - w.radius / w.maxRadius);
    if (w.radius >= w.maxRadius) {
      solenoid.pulseWaves.splice(i, 1);
    }
  }

  // Player movement
  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }
  const prevPlayerX = player.x;
  if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) {
    player.x -= player.speed * dt;
  }
  if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) {
    player.x += player.speed * dt;
  }
  player.x = Math.max(player.width / 2, Math.min(canvas.width - player.width / 2, player.x));

  const playerRect = {
    x: player.x - player.width / 2,
    y: player.y - player.height / 2,
    w: player.width,
    h: player.height,
  };
  const colliders = getArenaColliders();
  for (const box of colliders) {
    if (rectsOverlap(playerRect, box)) {
      player.x = prevPlayerX;
      break;
    }
  }

  // Player vs active resonant crystal shards
  if (player.invulnTimer <= 0) {
    for (const shard of solenoid.resonantShards) {
      if (shard.active && circleRectOverlap(shard.x, shard.y, 14, playerRect)) {
        state.lives -= 1;
        player.invulnTimer = 1.0;
        solenoid.feedbackText = "CRYSTAL HAZARD! -1 LIFE";
        solenoid.feedbackColor = "#f87171";
        solenoid.feedbackTimer = 0.9;
        updateHud();
        if (state.lives <= 0) {
          endGame();
          return;
        }
        break;
      }
    }
  }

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

  // Spawn geyser droplets (relaxed Level 1 rate)
  state.spawnTimer += dt;
  if (state.spawnTimer >= 0.65) {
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

    // Collide droplets with machines, plungers, and pin-locks
    for (const box of colliders) {
      if (circleRectOverlap(d.x, d.y, d.radius, box)) {
        d.vy *= -0.75;
        d.vx += (Math.random() - 0.5) * 60;
        d.y = d.vy < 0 ? box.y - d.radius : box.y + box.h + d.radius;
        break;
      }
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

function renderCaveBackground() {
  // Deep crystalline cavern gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, "#070514");
  bgGrad.addColorStop(0.55, "#110a24");
  bgGrad.addColorStop(1, "#080c18");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Distant rock silhouettes (ceiling & floor)
  ctx.fillStyle = "#0b081a";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 75);
  ctx.lineTo(90, 45);
  ctx.lineTo(190, 82);
  ctx.lineTo(310, 38);
  ctx.lineTo(450, 62);
  ctx.lineTo(590, 35);
  ctx.lineTo(710, 78);
  ctx.lineTo(820, 42);
  ctx.lineTo(900, 70);
  ctx.lineTo(900, 0);
  ctx.closePath();
  ctx.fill();

  // Cave floor rock bed
  ctx.fillStyle = "#0d111d";
  ctx.beginPath();
  ctx.moveTo(0, canvas.height);
  ctx.lineTo(0, canvas.height - 32);
  ctx.lineTo(140, canvas.height - 18);
  ctx.lineTo(320, canvas.height - 26);
  ctx.lineTo(580, canvas.height - 26);
  ctx.lineTo(760, canvas.height - 18);
  ctx.lineTo(900, canvas.height - 32);
  ctx.lineTo(900, canvas.height);
  ctx.closePath();
  ctx.fill();
}

function renderCrystalCluster(cluster) {
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 2.2 + cluster.x * 0.02);
  ctx.save();
  ctx.translate(cluster.x, cluster.y);
  ctx.rotate(cluster.angle);
  ctx.scale(cluster.scale, cluster.scale);

  // Soft purple radial glow behind cluster
  const glow = ctx.createRadialGradient(0, -18, 4, 0, -18, 52);
  glow.addColorStop(0, `rgba(168, 85, 247, ${0.32 * pulse})`);
  glow.addColorStop(1, "rgba(168, 85, 247, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -18, 52, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < cluster.shards; i++) {
    const offset = (i - (cluster.shards - 1) / 2) * 14;
    const h = 34 + (i % 2 === 0 ? 14 : 0);
    const w = 11;

    ctx.save();
    ctx.translate(offset, 0);
    ctx.rotate((i - (cluster.shards - 1) / 2) * 0.18);

    // Main crystal body
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(-w * 0.65, -h * 0.65);
    ctx.lineTo(0, -h);
    ctx.lineTo(w * 0.65, -h * 0.65);
    ctx.lineTo(w / 2, 0);
    ctx.closePath();
    ctx.fillStyle = "#7e22ce";
    ctx.fill();

    // Brighter left facet
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(-w * 0.65, -h * 0.65);
    ctx.lineTo(0, -h);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = "#a855f7";
    ctx.fill();

    // Crisp specular edge
    ctx.strokeStyle = `rgba(233, 213, 255, ${0.65 * pulse})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

function renderMetallicMachines() {
  const cx = canvas.width / 2;
  const cy = 310;
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 4.0);
  const plungerOffset = solenoid.plungerOffset;

  // --- Conduit Rails Connecting Plungers to Solenoid ---
  ctx.fillStyle = "#0f172a";
  ctx.strokeStyle = solenoid.cooldown > 0 ? "#22d3ee" : "#334155";
  ctx.lineWidth = 2;
  ctx.fillRect(115, cy - 10, cx - 72 - 115, 20);
  ctx.strokeRect(115, cy - 10, cx - 72 - 115, 20);
  ctx.fillRect(cx + 72, cy - 10, canvas.width - 115 - (cx + 72), 20);
  ctx.strokeRect(cx + 72, cy - 10, canvas.width - 115 - (cx + 72), 20);

  // --- Central Solenoid Machine ---
  ctx.save();
  ctx.translate(cx, cy);

  // Outer metallic frame
  ctx.fillStyle = "#1e293b";
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2.5;
  ctx.fillRect(-72, -46, 144, 92);
  ctx.strokeRect(-72, -46, 144, 92);

  // Solenoid electromagnetic coil windings (left & right)
  for (let side of [-1, 1]) {
    const baseX = side * 40;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(baseX - 18, -32, 36, 64);
    for (let i = -24; i <= 24; i += 8) {
      ctx.fillStyle = i % 16 === 0 ? "#06b6d4" : "#334155";
      ctx.fillRect(baseX - 16, i - 2, 32, 4);
    }
  }

  // Central pulsing quartz-facet core
  const coreGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, 36);
  const glowColor = solenoid.lastPulseType === "repel" && solenoid.cooldown > 0
    ? "rgba(168, 85, 247, 0.55)"
    : "rgba(34, 211, 238, 0.5)";
  coreGlow.addColorStop(0, `rgba(224, 242, 254, ${0.85 + 0.15 * pulse})`);
  coreGlow.addColorStop(0.5, glowColor);
  coreGlow.addColorStop(1, "rgba(34, 211, 238, 0)");
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(0, 0, 36, 0, Math.PI * 2);
  ctx.fill();

  // Quartz-facet diamond crystal
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(14, -6);
  ctx.lineTo(10, 14);
  ctx.lineTo(0, 20);
  ctx.lineTo(-10, 14);
  ctx.lineTo(-14, -6);
  ctx.closePath();
  ctx.fillStyle = solenoid.cooldown > 0 ? "#67e8f9" : "#22d3ee";
  ctx.fill();
  ctx.strokeStyle = "#f0f9ff";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner quartz facet lines
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, 20);
  ctx.moveTo(-14, -6);
  ctx.lineTo(14, -6);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Expanding glowing magnetic pulse waves
  for (const w of solenoid.pulseWaves) {
    ctx.save();
    ctx.shadowBlur = 18;
    ctx.shadowColor = w.color;
    ctx.beginPath();
    ctx.arc(0, 0, w.radius, 0, Math.PI * 2);
    ctx.strokeStyle = w.color;
    ctx.globalAlpha = w.alpha;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner trailing glow ring
    if (w.radius > 28) {
      ctx.beginPath();
      ctx.arc(0, 0, w.radius - 14, 0, Math.PI * 2);
      ctx.globalAlpha = w.alpha * 0.45;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Feedback aura around solenoid (green/cyan for correct, red for incorrect)
  if (solenoid.feedbackFlashAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = solenoid.feedbackFlashAlpha * 0.35;
    ctx.fillStyle = solenoid.feedbackColor;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Corner rivets
  ctx.fillStyle = "#94a3b8";
  for (const [rx, ry] of [[-64, -38], [60, -38], [-64, 34], [60, 34]]) {
    ctx.fillRect(rx, ry, 4, 4);
  }
  ctx.restore();

  // --- Magnetic Plungers (2 in Level 1, 4 in Level 2+) ---
  const plungers =
    state.level >= 2
      ? [
          { x: 115, y: cy - 34, dir: 1 },
          { x: 115, y: cy + 34, dir: 1 },
          { x: canvas.width - 115, y: cy - 34, dir: -1 },
          { x: canvas.width - 115, y: cy + 34, dir: -1 },
        ]
      : [
          { x: 115, y: cy, dir: 1 },
          { x: canvas.width - 115, y: cy, dir: -1 },
        ];

  // --- Auxiliary Solenoid Nodes (Level 2+) ---
  if (state.level >= 2) {
    const activeNode = solenoid.pinLocks[solenoid.lockIndex]?.node;
    const nodes = [
      { id: "left", x: cx - 185 },
      { id: "right", x: cx + 185 },
    ];
    for (const n of nodes) {
      const isActive = activeNode === n.id;
      ctx.save();
      ctx.translate(n.x, cy);
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = isActive ? "#fde047" : "#475569";
      ctx.lineWidth = isActive ? 2.8 : 2;
      ctx.fillRect(-26, -24, 52, 48);
      ctx.strokeRect(-26, -24, 52, 48);

      ctx.fillStyle = solenoid.cooldown > 0 ? "#a855f7" : "#22d3ee";
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f0f9ff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Conduit lines connecting each pin-lock to its assigned solenoid node
    for (let i = 0; i < solenoid.pinLocks.length; i++) {
      const lock = solenoid.pinLocks[i];
      const nodeX = lock.node === "left" ? cx - 185 : lock.node === "right" ? cx + 185 : cx;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(nodeX, cy);
      ctx.lineTo(lock.x, lock.y);
      ctx.strokeStyle = i === solenoid.lockIndex ? "rgba(253, 224, 71, 0.55)" : "rgba(56, 189, 248, 0.2)";
      ctx.lineWidth = i === solenoid.lockIndex ? 2 : 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  for (const p of plungers) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.dir, 1);

    // Anchor housing
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.fillRect(-35, -28, 42, 56);
    ctx.strokeRect(-35, -28, 42, 56);

    // Animated piston rod & magnetic head
    const headX = 28 + plungerOffset;
    ctx.fillStyle = "#64748b";
    ctx.fillRect(7, -7, headX - 7, 14);

    // Magnetic plunger head
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.fillRect(headX, -20, 16, 40);
    ctx.strokeRect(headX, -20, 16, 40);

    // Cyan magnetic tip
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(headX + 12, -14, 4, 28);
    ctx.restore();
  }

  // --- Resonant Crystal Shards (Level 2+ Hazards) ---
  for (const shard of solenoid.resonantShards) {
    ctx.save();
    ctx.translate(shard.x, shard.y);

    if (shard.active) {
      ctx.beginPath();
      ctx.arc(0, 0, 24 + Math.sin(state.time * 10) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(248, 113, 113, 0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fillStyle = shard.active ? "#f43f5e" : "#581c87";
    ctx.fill();
    ctx.strokeStyle = shard.active ? "#fecdd3" : "#a855f7";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // --- Pin Locks (4 metallic pin-lock mechanisms with pulse sequence) ---
  for (let i = 0; i < solenoid.pinLocks.length; i++) {
    const lock = solenoid.pinLocks[i];
    const isNext = i === solenoid.lockIndex;
    ctx.save();
    ctx.translate(lock.x, lock.y);

    // Lock body (highlighted if next in sequence)
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = lock.unlocked ? "#4ade80" : isNext ? "#f8fafc" : "#64748b";
    ctx.lineWidth = isNext ? 2.5 : 1.8;
    ctx.fillRect(-14, -12, 28, 24);
    ctx.strokeRect(-14, -12, 28, 24);

    // Sliding metallic pin (retracts when unlocked)
    ctx.fillStyle = lock.unlocked ? "#4ade80" : "#cbd5e1";
    const pinY = lock.unlocked ? -10 : -18;
    ctx.fillRect(-4, pinY, 8, 12);

    // Required pulse LED (cyan = attract, purple = repel, green = unlocked)
    ctx.fillStyle = lock.unlocked
      ? "#4ade80"
      : lock.required === "attract"
      ? "#22d3ee"
      : "#a855f7";
    ctx.beginPath();
    ctx.arc(0, 2, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Shrinking rhythm timing ring on the active pin-lock
    if (isNext && !lock.unlocked) {
      const beatWindow = state.level >= 2 ? 0.18 : 0.3;
      const onBeat = solenoid.beatPhase <= beatWindow || solenoid.beatPhase >= 1 - beatWindow;
      const ringRadius = 14 + (1 - solenoid.beatPhase) * 20;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = onBeat ? "#fde047" : "rgba(148, 163, 184, 0.55)";
      ctx.lineWidth = onBeat ? 2.5 : 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Rhythm feedback text
  if (solenoid.feedbackTimer > 0) {
    ctx.save();
    ctx.font = "bold 15px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = solenoid.feedbackColor;
    ctx.globalAlpha = Math.min(1, solenoid.feedbackTimer * 1.5);
    ctx.fillText(solenoid.feedbackText, cx, cy - 68);
    ctx.restore();
  }

  // --- Bottom Geyser Emitter ---
  const gx = geyser.x;
  const gy = geyser.y;

  ctx.fillStyle = "#1e293b";
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gx - 56, gy + 16);
  ctx.lineTo(gx - 42, gy - 14);
  ctx.lineTo(gx + 42, gy - 14);
  ctx.lineTo(gx + 56, gy + 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(gx - 28, gy - 12, 56, 12);
  ctx.fillStyle = "#22d3ee";
  ctx.fillRect(gx - 22, gy - 15, 44, 5);
}

function renderMagneticEnergy() {
  // Subtle cyan magnetic field arcs from wall pylons toward center
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 4.5);
  ctx.save();
  ctx.strokeStyle = `rgba(34, 211, 238, ${0.14 + 0.1 * pulse})`;
  ctx.lineWidth = 1.5;

  for (let i = 0; i < 2; i++) {
    const startX = i === 0 ? 150 : canvas.width - 150;
    const ctrlX = i === 0 ? 280 : canvas.width - 280;
    ctx.beginPath();
    ctx.moveTo(startX, 310);
    ctx.quadraticCurveTo(ctrlX, 260 + Math.sin(state.time * 3 + i) * 18, canvas.width / 2, 310);
    ctx.stroke();
  }

  // Ambient cyan energy motes
  for (const m of ambientMotes) {
    const y = (m.y - state.time * m.speed) % canvas.height;
    const drawY = y < 0 ? y + canvas.height : y;
    const alpha = 0.25 + 0.25 * Math.sin(state.time * 2 + m.phase);
    ctx.fillStyle = `rgba(103, 232, 249, ${alpha})`;
    ctx.beginPath();
    ctx.arc(m.x, drawY, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function render() {
  renderCaveBackground();

  for (const cluster of crystalClusters) {
    renderCrystalCluster(cluster);
  }

  renderMagneticEnergy();
  renderMetallicMachines();

  // Strobe flash overlay
  if (settings.strobeFlash && state.strobeFlashAlpha > 0) {
    ctx.fillStyle = `rgba(165, 243, 252, ${state.strobeFlashAlpha * 0.7})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Droplets
  for (const d of droplets) {
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
    ctx.fillStyle = d.illuminated ? "#67e8f9" : "rgba(34, 211, 238, 0.35)";
    ctx.fill();
    if (d.illuminated) {
      ctx.strokeStyle = "#cffafe";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Player metallic magnetic collector with cyan thruster glow
  const thrusterAlpha = 0.45 + 0.35 * Math.sin(state.time * 12);
  ctx.fillStyle = `rgba(34, 211, 238, ${thrusterAlpha})`;
  ctx.fillRect(player.x - player.width / 2 + 12, player.y + player.height / 2, player.width - 24, 5);

  ctx.fillStyle = player.invulnTimer > 0 && Math.floor(state.time * 16) % 2 === 0 ? "#f87171" : "#1e293b";
  ctx.fillRect(
    player.x - player.width / 2,
    player.y - player.height / 2,
    player.width,
    player.height
  );
  ctx.fillStyle = "#22d3ee";
  ctx.fillRect(
    player.x - player.width / 2 + 6,
    player.y - player.height / 2 - 2,
    player.width - 12,
    4
  );
  ctx.strokeStyle = "#64748b";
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
  state.time += dt;

  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", (e) => {
  state.keys.add(e.code);
  if (e.code === "Space" || e.code === "KeyE") {
    e.preventDefault();
    triggerMagneticPulse("attract");
  } else if (e.code === "KeyQ" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
    triggerMagneticPulse("repel");
  } else if (e.code === "Escape" || e.code === "KeyP") {
    if (state.mode === GAME_STATE.PLAYING) {
      pauseGame();
    } else if (state.mode === GAME_STATE.PAUSED) {
      resumeGame();
    }
  }
});

canvas.addEventListener("mousedown", (e) => {
  if (e.button === 0) {
    triggerMagneticPulse("attract");
  } else if (e.button === 2) {
    triggerMagneticPulse("repel");
  }
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("keyup", (e) => {
  state.keys.delete(e.code);
});

playBtn.addEventListener("click", startGame);
howtoBtn.addEventListener("click", () => showPanel(howtoView));
settingsBtn.addEventListener("click", () => showPanel(settingsView));
howtoBackBtn.addEventListener("click", () => showPanel(menuView));
settingsBackBtn.addEventListener("click", () => showPanel(menuView));
restartBtn.addEventListener("click", restartCurrentLevel);
mainmenuBtn.addEventListener("click", showMainMenu);
continueBtn.addEventListener("click", continueGame);
pauseBtn.addEventListener("click", pauseGame);
resumeBtn.addEventListener("click", resumeGame);
pauseRestartBtn.addEventListener("click", restartCurrentLevel);
pauseMenuBtn.addEventListener("click", showMainMenu);
playagainBtn.addEventListener("click", startGame);
soundBtn.addEventListener("click", toggleSound);

settingFlash.addEventListener("change", (e) => {
  settings.strobeFlash = e.target.checked;
});

settingFreq.addEventListener("input", (e) => {
  settings.defaultFreq = parseFloat(e.target.value);
  settingFreqVal.textContent = `${settings.defaultFreq.toFixed(1)} Hz`;
});

generatePinLockSequence();
updateHud();
requestAnimationFrame(gameLoop);
