(() => {
  "use strict";

  // Logical workshop coordinate space (16:9)
  const WORLD_W = 960;
  const WORLD_H = 540;

  const STORAGE_KEY = "ember_pyrometer_best_score_v1";

  // Station hitboxes in logical coordinates
  const STATIONS = {
    bellows: { x: 42, y: 265, w: 146, h: 175 },
    furnace: { x: 188, y: 235, w: 156, h: 195 },
    anvil: { x: 344, y: 245, w: 241, h: 215 },
    quench: { x: 730, y: 295, w: 185, h: 185 },
    pyrometer: { x: 700, y: 155, r: 105 },
    matcher: { x: 596, y: 258, w: 126, h: 134 },
  };

  // Selectable filament colours for the pyrometer colour-matching system
  const FILAMENT_COLOURS = [
    { id: "ember", name: "Ember", glow: "#ff5722", core: "#ffb347", key: "5" },
    { id: "gold", name: "Gold", glow: "#eab308", core: "#fef08a", key: "6" },
    { id: "emerald", name: "Emerald", glow: "#10b981", core: "#86efac", key: "7" },
    { id: "cyan", name: "Cyan", glow: "#0ea5e9", core: "#bae6fd", key: "8" },
    { id: "violet", name: "Violet", glow: "#9333ea", core: "#e9d5ff", key: "9" },
    { id: "crimson", name: "Crimson", glow: "#e11d48", core: "#fda4af", key: "0" },
  ];

  // Forging orders ordered roughly from beginner-friendly to advanced
  const ORDERS = [
    {
      name: "Copper Block",
      metal: "COPPER",
      badgeBg: "#6c3926",
      shape: "block",
      minTemp: 520,
      maxTemp: 740,
      strikesRequired: 3,
      coolRate: 0.042,
      heatRate: 290,
      baseColor: [186, 108, 72],
    },
    {
      name: "Iron Ingot",
      metal: "IRON",
      badgeBg: "#42464f",
      shape: "ingot",
      minTemp: 680,
      maxTemp: 890,
      strikesRequired: 4,
      coolRate: 0.048,
      heatRate: 280,
      baseColor: [110, 118, 128],
    },
    {
      name: "Bronze Gear Core",
      metal: "BRONZE",
      badgeBg: "#6b5328",
      shape: "gear",
      minTemp: 610,
      maxTemp: 810,
      strikesRequired: 4,
      coolRate: 0.046,
      heatRate: 285,
      baseColor: [176, 142, 74],
    },
    {
      name: "Steel Blade Blank",
      metal: "STEEL",
      badgeBg: "#394657",
      shape: "blade",
      minTemp: 760,
      maxTemp: 950,
      strikesRequired: 5,
      coolRate: 0.052,
      heatRate: 275,
      baseColor: [138, 148, 162],
    },
    {
      name: "Cobalt Shield Plate",
      metal: "COBALT",
      badgeBg: "#284369",
      shape: "shield",
      minTemp: 830,
      maxTemp: 1010,
      strikesRequired: 5,
      coolRate: 0.055,
      heatRate: 270,
      baseColor: [90, 128, 178],
    },
    {
      name: "Mythril Keystone",
      metal: "MYTHRIL",
      badgeBg: "#255754",
      shape: "keystone",
      minTemp: 900,
      maxTemp: 1080,
      strikesRequired: 6,
      coolRate: 0.058,
      heatRate: 265,
      baseColor: [110, 198, 192],
    },
  ];

  // DOM References
  const canvas = document.getElementById("workshop-canvas");
  const ctx = canvas.getContext("2d");

  const hudScore = document.getElementById("hud-score");
  const hudCombo = document.getElementById("hud-combo");
  const hudTimer = document.getElementById("hud-timer");
  const timerLabel = document.getElementById("timer-label");
  const timerPill = document.getElementById("timer-pill");
  const hudForged = document.getElementById("hud-forged");

  const orderBadge = document.getElementById("order-metal-badge");
  const orderName = document.getElementById("order-name");
  const orderHint = document.getElementById("order-hint");
  const hudCurrentTemp = document.getElementById("hud-current-temp");
  const orderTargetTemp = document.getElementById("order-target-temp");
  const overheatGuardPill = document.getElementById("overheat-guard-pill");
  const orderStrikes = document.getElementById("order-strikes");
  const qualityFill = document.getElementById("quality-fill");
  const coachPill = document.getElementById("coach-pill");
  const btnKilnCool = document.getElementById("btn-kiln-cool");
  const btnKilnHeat = document.getElementById("btn-kiln-heat");

  const btnSound = document.getElementById("btn-sound");
  const btnHelp = document.getElementById("btn-help");
  const btnRestart = document.getElementById("btn-restart");

  const btnBellows = document.getElementById("btn-bellows");
  const btnHammer = document.getElementById("btn-hammer");
  const btnQuench = document.getElementById("btn-quench");
  const quenchBtnTitle = document.getElementById("quench-btn-title");
  const quenchBtnSub = document.getElementById("quench-btn-sub");

  const overlayStart = document.getElementById("overlay-start");
  const overlayHelp = document.getElementById("overlay-help");
  const overlayGameover = document.getElementById("overlay-gameover");

  const bestScoreDisplay = document.getElementById("best-score-display");
  const endScore = document.getElementById("end-score");
  const endForged = document.getElementById("end-forged");
  const endPerfect = document.getElementById("end-perfect");
  const endBest = document.getElementById("end-best");

  document.getElementById("btn-play-shift").addEventListener("click", () => startGame("shift"));
  document.getElementById("btn-play-zen").addEventListener("click", () => startGame("zen"));
  document.getElementById("btn-retry-shift").addEventListener("click", () => startGame("shift"));
  document.getElementById("btn-switch-zen").addEventListener("click", () => startGame("zen"));
  document.getElementById("btn-close-help").addEventListener("click", closeHelp);

  // Procedural Web Audio Synthesizer
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.noiseBuffer = null;
    }

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (!this.noiseBuffer && this.ctx) {
        const len = this.ctx.sampleRate * 1.2;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }
      return this.ctx;
    }

    playBellows() {
      const ac = this.ensure();
      if (!ac || !this.noiseBuffer) return;
      const now = ac.currentTime;
      const src = ac.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(240, now);
      filter.frequency.exponentialRampToValueAtTime(620, now + 0.14);
      filter.Q.value = 1.6;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      src.connect(filter).connect(gain).connect(ac.destination);
      src.start(now);
      src.stop(now + 0.24);
    }

    playHammer(kind) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;

      if (kind === "perfect" || kind === "good") {
        const freqs = kind === "perfect" ? [740, 1110, 1480] : [580, 870];
        freqs.forEach((f, idx) => {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = idx === 0 ? "triangle" : "sine";
          osc.frequency.setValueAtTime(f, now);
          osc.frequency.exponentialRampToValueAtTime(f * 0.98, now + 0.35);

          gain.gain.setValueAtTime(0.15 / (idx + 1), now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

          osc.connect(gain).connect(ac.destination);
          osc.start(now);
          osc.stop(now + 0.38);
        });
      } else {
        // Dull cold clunk or hot splash
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = kind === "hot" ? "sawtooth" : "square";
        osc.frequency.setValueAtTime(kind === "hot" ? 260 : 140, now);
        osc.frequency.exponentialRampToValueAtTime(65, now + 0.16);

        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

        osc.connect(gain).connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      }
    }

    playQuench(completed) {
      const ac = this.ensure();
      if (!ac || !this.noiseBuffer) return;
      const now = ac.currentTime;

      const src = ac.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(1100, now);

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(completed ? 0.16 : 0.1, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (completed ? 0.55 : 0.3));

      src.connect(filter).connect(gain).connect(ac.destination);
      src.start(now);
      src.stop(now + 0.58);

      if (completed) {
        [523.25, 659.25, 783.99].forEach((freq, i) => {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + i * 0.06);
          g.gain.setValueAtTime(0.001, now + i * 0.06);
          g.gain.linearRampToValueAtTime(0.09, now + i * 0.06 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.42);
          osc.connect(g).connect(ac.destination);
          osc.start(now + i * 0.06);
          osc.stop(now + i * 0.06 + 0.45);
        });
      }
    }

    playShiftEnd() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      [440, 554.37, 659.25].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.12);
        g.gain.setValueAtTime(0.11, now + i * 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.55);
        osc.connect(g).connect(ac.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.58);
      });
    }

    playNodeAdjust(level, isDamper) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = isDamper ? "sine" : "triangle";
      const baseFreq = isDamper ? 420 + level * 260 : 280 + level * 240;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.055);
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g).connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    }

    playMatch(correct) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      if (correct) {
        [587.33, 880].forEach((freq, i) => {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + i * 0.06);
          g.gain.setValueAtTime(0.09, now + i * 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.24);
          osc.connect(g).connect(ac.destination);
          osc.start(now + i * 0.06);
          osc.stop(now + i * 0.06 + 0.26);
        });
      } else {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(175, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(g).connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      }
    }
  }

  const sfx = new SoundEngine();

  // Player bounds inside the workshop screen (anchor: bottom-center of 42x54 sprite)
  const PLAYER_BOUNDS = {
    minX: 30,
    maxX: WORLD_W - 30,
    minY: 345,
    maxY: WORLD_H - 12,
  };

  // Game State
  const state = {
    phase: "start", // start | playing | help | gameover
    previousPhase: "start",
    mode: "shift", // shift | zen
    score: 0,
    bestScore: loadBestScore(),
    combo: 1,
    forgedCount: 0,
    perfectHits: 0,
    timeLeft: 90,

    orderIndex: 0,
    order: ORDERS[0],
    strikesDone: 0,
    quality: 100,
    temp: 260,
    needleTemp: 260,
    hearthHeat: 0.25,

    bellowsHeld: false,
    bellowsSquish: 0,
    bellowsCooldown: 0,
    furnaceStoked: false,
    furnaceBurst: 0,
    kilnHeatHeld: false,
    kilnCoolHeld: false,
    overheatGuardTimer: 0,
    guardAudioCooldown: 0,
    tempVelocity: 0,
    cinderNode: 0.45, // 0..1 lower kiln zone / cinder heat floor & draft
    damperNode: 0.45, // 0..1 upper kiln zone / flue vent & cooling rate
    nodeAudioCooldown: 0,
    filamentMatch: {
      targetIndex: 0,
      target: FILAMENT_COLOURS[0],
      streak: 0,
      matchesTotal: 0,
      feedbackKind: null, // "correct" | "wrong" | null
      feedbackTime: 0,
      selectedIndex: -1,
      pendingNext: false,
      ringPulse: 0,
    },
    hammerAnim: 0, // 0..1 swing timer
    quenchAnim: 0,
    shakeTime: 0,
    shakeMag: 0,

    player: {
      x: 372,
      y: 468,
      w: 42,
      h: 54,
      speed: 230,
      facing: 1, // 1 = right, -1 = left
      moving: false,
      walkTimer: 0,
    },
    heldKeys: new Set(),

    particles: [],
    floatingTexts: [],
    ambientEmbers: [],
    waterRipples: [],
    lastTime: performance.now(),
    elapsed: 0,
  };

  // Seed ambient rising embers (furnace mouth + workshop air)
  for (let i = 0; i < 42; i++) {
    const inAir = i >= 24;
    state.ambientEmbers.push({
      x: inAir ? 40 + Math.random() * 880 : 195 + Math.random() * 120,
      y: inAir ? 60 + Math.random() * 400 : 255 + Math.random() * 115,
      vy: inAir ? 10 + Math.random() * 20 : 22 + Math.random() * 34,
      size: inAir ? (Math.random() < 0.7 ? 3 : 6) : (Math.random() < 0.55 ? 3 : 6),
      alpha: 0.4 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      inAir,
      tone: Math.random() < 0.45 ? "#ffd166" : Math.random() < 0.75 ? "#ff7b25" : "#ff451f",
    });
  }

  function loadBestScore() {
    try {
      const val = Number(localStorage.getItem(STORAGE_KEY) || 0);
      return Number.isFinite(val) ? val : 0;
    } catch {
      return 0;
    }
  }

  function saveBestScore(score) {
    try {
      localStorage.setItem(STORAGE_KEY, String(score));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  // Responsive canvas transform state
  const view = {
    cssW: 960,
    cssH: 540,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  function resizeCanvas() {
    const stage = canvas.parentElement;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const cssW = Math.max(1, Math.floor(rect.width));
    const cssH = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    view.scale = Math.min(cssW / WORLD_W, cssH / WORLD_H);
    view.offsetX = (cssW - WORLD_W * view.scale) * 0.5;
    view.offsetY = (cssH - WORLD_H * view.scale) * 0.5;

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left - view.offsetX) / view.scale;
    const y = (clientY - rect.top - view.offsetY) / view.scale;
    return { x, y };
  }

  function pointInRect(pt, r) {
    return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
  }

  function pickNextOrder(initial = false) {
    if (initial) {
      state.orderIndex = 0;
    } else {
      const poolLimit = Math.min(ORDERS.length, 2 + Math.floor(state.forgedCount / 1.5));
      let nextIdx = Math.floor(Math.random() * poolLimit);
      if (poolLimit > 1 && nextIdx === state.orderIndex) {
        nextIdx = (nextIdx + 1) % poolLimit;
      }
      state.orderIndex = nextIdx;
    }
    state.order = ORDERS[state.orderIndex];
    state.strikesDone = 0;
    state.quality = 100;
    state.temp = Math.max(240, state.order.minTemp - 250);
    state.needleTemp = state.temp;
    state.tempVelocity = 0;
    state.furnaceBurst = 0;
    state.overheatGuardTimer = 0;
    updateHUD();
  }

  function startGame(mode) {
    state.mode = mode;
    state.phase = "playing";
    state.score = 0;
    state.combo = 1;
    state.forgedCount = 0;
    state.perfectHits = 0;
    state.timeLeft = 90;
    state.bellowsHeld = false;
    state.furnaceStoked = false;
    state.furnaceBurst = 0;
    state.kilnHeatHeld = false;
    state.kilnCoolHeld = false;
    state.overheatGuardTimer = 0;
    state.guardAudioCooldown = 0;
    state.tempVelocity = 0;
    state.cinderNode = 0.45;
    state.damperNode = 0.45;
    state.nodeAudioCooldown = 0;
    state.filamentMatch.streak = 0;
    state.filamentMatch.matchesTotal = 0;
    state.filamentMatch.feedbackKind = null;
    state.filamentMatch.feedbackTime = 0;
    state.filamentMatch.selectedIndex = -1;
    state.filamentMatch.pendingNext = false;
    state.filamentMatch.ringPulse = 0;
    rollNextFilamentColour(true);
    eHeldStation = null;
    state.heldKeys.clear();
    state.player.x = 372;
    state.player.y = 468;
    state.player.facing = 1;
    state.player.moving = false;
    state.player.walkTimer = 0;
    state.particles = [];
    state.floatingTexts = [];
    state.waterRipples = [];

    pickNextOrder(true);
    hideAllOverlays();
    updateHUD();
    sfx.ensure();
  }

  function hideAllOverlays() {
    overlayStart.classList.remove("active");
    overlayHelp.classList.remove("active");
    overlayGameover.classList.remove("active");
  }

  function openHelp() {
    if (state.phase === "help") {
      closeHelp();
      return;
    }
    state.previousPhase = state.phase;
    state.phase = "help";
    state.bellowsHeld = false;
    state.furnaceStoked = false;
    state.kilnHeatHeld = false;
    state.kilnCoolHeld = false;
    eHeldStation = null;
    state.heldKeys.clear();
    btnBellows.classList.remove("is-active");
    btnKilnHeat.classList.remove("is-active");
    btnKilnCool.classList.remove("is-active");
    overlayHelp.classList.add("active");
  }

  function closeHelp() {
    overlayHelp.classList.remove("active");
    state.phase = state.previousPhase || "start";
  }

  function endShift() {
    state.phase = "gameover";
    state.bellowsHeld = false;
    state.furnaceStoked = false;
    state.kilnHeatHeld = false;
    state.kilnCoolHeld = false;
    eHeldStation = null;
    state.heldKeys.clear();
    btnBellows.classList.remove("is-active");
    btnKilnHeat.classList.remove("is-active");
    btnKilnCool.classList.remove("is-active");

    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      saveBestScore(state.bestScore);
    }

    endScore.textContent = String(state.score);
    endForged.textContent = String(state.forgedCount);
    endPerfect.textContent = String(state.perfectHits);
    endBest.textContent = String(state.bestScore);
    bestScoreDisplay.textContent = String(state.bestScore);

    overlayGameover.classList.add("active");
    sfx.playShiftEnd();
  }

  function getPyrometerNodes() {
    const p = STATIONS.pyrometer;
    return {
      cinder: { id: "cinder", x: p.x - 102, y: p.y + 44, r: 18, hitR: 25 },
      damper: { id: "damper", x: p.x + 102, y: p.y + 44, r: 18, hitR: 25 },
    };
  }

  function getKilnRegulation() {
    const cinder = state.cinderNode;
    const damper = state.damperNode;
    const kilnLowTemp = Math.round(180 + cinder * 760);
    const kilnHighTemp = Math.max(kilnLowTemp + 160, Math.round(1140 - damper * 520));
    const heatMult = 0.72 + cinder * 0.78;
    const coolMult = 0.38 + damper * 1.47;
    const scorchBuffer = Math.round(damper * 65);
    const ord = state.order;
    const overlapMin = Math.max(ord.minTemp, kilnLowTemp);
    const overlapMax = Math.min(ord.maxTemp, kilnHighTemp);
    const zoneAligned = overlapMax - overlapMin >= Math.min(90, (ord.maxTemp - ord.minTemp) * 0.45);
    return { kilnLowTemp, kilnHighTemp, heatMult, coolMult, scorchBuffer, zoneAligned };
  }

  function setPyrometerNode(which, value, silent = false) {
    if (state.phase !== "playing") return;
    const clamped = Math.max(0, Math.min(1, Math.round(value * 100) / 100));
    const prev = which === "cinder" ? state.cinderNode : state.damperNode;
    if (Math.abs(clamped - prev) < 0.005) return;

    if (which === "cinder") {
      state.cinderNode = clamped;
    } else {
      state.damperNode = clamped;
    }

    const nodes = getPyrometerNodes();
    const node = nodes[which];
    if (which === "cinder") {
      spawnSparks(node.x, node.y, 4, "#ffe066", "#ff6b1a");
    } else {
      spawnSparks(node.x, node.y, 4, "#7dd3fc", "#a78bfa");
    }

    if (!silent && state.nodeAudioCooldown <= 0) {
      sfx.playNodeAdjust(clamped, which === "damper");
      state.nodeAudioCooldown = 0.07;
    }
    updateHUD();
  }

  function rollNextFilamentColour(initial = false) {
    const fm = state.filamentMatch;
    let nextIdx = Math.floor(Math.random() * FILAMENT_COLOURS.length);
    if (!initial && FILAMENT_COLOURS.length > 1 && nextIdx === fm.targetIndex) {
      nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (FILAMENT_COLOURS.length - 1))) % FILAMENT_COLOURS.length;
    }
    fm.targetIndex = nextIdx;
    fm.target = FILAMENT_COLOURS[nextIdx];
    fm.selectedIndex = -1;
  }

  function getFilamentSwatches() {
    const m = STATIONS.matcher;
    const sw = 32;
    const sh = 34;
    const gapX = 7;
    const gapY = 7;
    const startX = m.x + 8;
    const startY = m.y + 25;
    return FILAMENT_COLOURS.map((colour, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      return {
        index: idx,
        colour,
        x: startX + col * (sw + gapX),
        y: startY + row * (sh + gapY),
        w: sw,
        h: sh,
      };
    });
  }

  function selectFilamentColour(index) {
    if (state.phase !== "playing") return;
    if (index < 0 || index >= FILAMENT_COLOURS.length) return;

    const fm = state.filamentMatch;
    if (fm.pendingNext) return; // wait briefly during correct match flash

    const swatches = getFilamentSwatches();
    const sw = swatches[index];
    const cx = sw.x + sw.w * 0.5;
    const cy = sw.y + sw.h * 0.5;
    const p = STATIONS.pyrometer;

    fm.selectedIndex = index;

    if (index === fm.targetIndex) {
      fm.streak += 1;
      fm.matchesTotal += 1;
      fm.feedbackKind = "correct";
      fm.feedbackTime = 0.6;
      fm.pendingNext = true;
      fm.ringPulse = 1;

      const pts = 50 + Math.min(5, fm.streak - 1) * 25;
      state.score += pts;
      state.quality = Math.min(100, state.quality + 6);

      // Gentle temperature stabilization nudge toward active order's sweet spot center
      const mid = (state.order.minTemp + state.order.maxTemp) * 0.5;
      state.temp += (mid - state.temp) * 0.14;

      if (state.mode === "shift" && fm.streak % 3 === 0) {
        state.timeLeft = Math.min(99, state.timeLeft + 3);
        spawnFloatingText(p.x, p.y - p.r - 32, "+3s Match Streak!", "#81e6d9");
      }

      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        saveBestScore(state.bestScore);
      }

      spawnSparks(p.x, p.y, 14, sw.colour.core, "#38d399");
      spawnSparks(cx, cy, 10, sw.colour.core, "#38d399");
      spawnFloatingText(p.x, p.y - p.r - 12, `MATCH! +${pts}`, "#38d399");
      sfx.playMatch(true);
    } else {
      fm.streak = 0;
      fm.feedbackKind = "wrong";
      fm.feedbackTime = 0.55;
      state.quality = Math.max(10, state.quality - 6);

      spawnSparks(cx, cy, 10, "#ff5252", "#ff8a80");
      spawnFloatingText(cx, mTopLabelY(), "WRONG COLOUR!", "#ff6b6b");
      triggerShake(0.14, 4);
      sfx.playMatch(false);
    }
    updateHUD();
  }

  function mTopLabelY() {
    return STATIONS.matcher.y - 10;
  }

  // Player Actions
  function setBellowsHeld(held) {
    if (state.phase !== "playing") {
      state.bellowsHeld = false;
      btnBellows.classList.remove("is-active");
      return;
    }
    if (held && !state.bellowsHeld) {
      sfx.playBellows();
      state.bellowsCooldown = 0.24;
    }
    state.bellowsHeld = held;
    btnBellows.classList.toggle("is-active", held);
  }

  function setFurnaceStoked(held) {
    if (state.phase !== "playing") {
      state.furnaceStoked = false;
      return;
    }
    if (held && !state.furnaceStoked) {
      sfx.playBellows();
      state.bellowsCooldown = 0.22;
      state.furnaceBurst = Math.max(state.furnaceBurst, 0.35);
      spawnSparks(258 + (Math.random() - 0.5) * 38, 342, 6, "#ffe066", "#ff6b1a");
    }
    state.furnaceStoked = held;
  }

  function setKilnHeatHeld(held) {
    if (state.phase !== "playing") {
      state.kilnHeatHeld = false;
      btnKilnHeat.classList.remove("is-active");
      return;
    }
    if (held && !state.kilnHeatHeld) {
      nudgeKilnTemp(30);
    }
    state.kilnHeatHeld = held;
    btnKilnHeat.classList.toggle("is-active", held);
  }

  function setKilnCoolHeld(held) {
    if (state.phase !== "playing") {
      state.kilnCoolHeld = false;
      btnKilnCool.classList.remove("is-active");
      return;
    }
    if (held && !state.kilnCoolHeld) {
      nudgeKilnTemp(-30);
    }
    state.kilnCoolHeld = held;
    btnKilnCool.classList.toggle("is-active", held);
  }

  function nudgeKilnTemp(delta) {
    if (state.phase !== "playing") return;
    const ord = state.order;
    const safeCeiling = ord.maxTemp;
    if (delta > 0) {
      if (state.temp >= safeCeiling) {
        state.temp = safeCeiling;
        state.overheatGuardTimer = 0.6;
        spawnSteam(258, 224, 6);
        spawnFloatingText(258, 212, "MAX SAFE TEMP!", "#ffbe4d");
      } else {
        state.temp = Math.min(safeCeiling, state.temp + delta);
        if (state.temp >= safeCeiling) {
          state.overheatGuardTimer = 0.5;
        }
        sfx.playBellows();
        spawnSparks(258 + (Math.random() - 0.5) * 30, 340, 4, "#ffe066", "#ff6b1a");
      }
    } else {
      state.temp = Math.max(25, state.temp + delta);
      spawnSteam(258, 318, 8);
      if (state.guardAudioCooldown <= 0) {
        sfx.playQuench(false);
        state.guardAudioCooldown = 0.16;
      }
    }
    updateHUD();
  }

  function triggerHammer() {
    if (state.phase !== "playing") return;
    if (state.hammerAnim > 0.45) return; // avoid double-trigger on same frame

    state.hammerAnim = 1;
    const ord = state.order;
    const blockX = 455;
    const blockY = 335;

    if (state.strikesDone >= ord.strikesRequired) {
      spawnFloatingText(blockX, blockY - 40, "Already shaped! Quench!", "#4fc3f7");
      sfx.playHammer("good");
      return;
    }

    const mid = (ord.minTemp + ord.maxTemp) * 0.5;
    const halfSpan = (ord.maxTemp - ord.minTemp) * 0.5;
    const distFromCenter = Math.abs(state.temp - mid);

    if (state.temp >= ord.minTemp && state.temp <= ord.maxTemp) {
      const isPerfect = distFromCenter <= halfSpan * 0.45;
      state.strikesDone += 1;

      if (isPerfect) {
        state.perfectHits += 1;
        state.combo = Math.min(8, state.combo + 1);
        const pts = Math.round(120 * (1 + (state.combo - 1) * 0.2));
        state.score += pts;
        spawnFloatingText(blockX, blockY - 42, `PERFECT! +${pts}`, "#38d399");
        spawnSparks(blockX, blockY, 22, "#ffe270", "#ff8c2b");
        sfx.playHammer("perfect");
      } else {
        const pts = Math.round(85 * (1 + (state.combo - 1) * 0.2));
        state.score += pts;
        spawnFloatingText(blockX, blockY - 42, `GOOD! +${pts}`, "#ffbe4d");
        spawnSparks(blockX, blockY, 15, "#ffae42", "#ff621f");
        sfx.playHammer("good");
      }

      // Heat transfers to the anvil on strike
      state.temp = Math.max(25, state.temp - 48);
      triggerShake(0.14, isPerfect ? 5.5 : 3.5);
    } else if (state.temp < ord.minTemp) {
      state.combo = 1;
      state.quality = Math.max(0, state.quality - 14);
      spawnFloatingText(blockX, blockY - 42, "TOO COLD! Pump Bellows", "#90caf9");
      spawnSparks(blockX, blockY, 7, "#9ea7b3", "#646c78");
      sfx.playHammer("cold");
      triggerShake(0.12, 3);
    } else {
      state.combo = 1;
      state.quality = Math.max(0, state.quality - 16);
      spawnFloatingText(blockX, blockY - 42, "TOO HOT! Let Cool", "#ff6b6b");
      spawnSparks(blockX, blockY, 16, "#ff5252", "#ff1744");
      sfx.playHammer("hot");
      triggerShake(0.18, 6);
    }

    if (state.quality <= 0) {
      handleBlockCracked();
    }
    updateHUD();
  }

  function triggerQuench() {
    if (state.phase !== "playing") return;

    const ord = state.order;
    const barrelX = 822;
    const barrelY = 330;
    state.quenchAnim = 1;
    state.waterRipples.push({ r: 8, maxR: 52, alpha: 0.9 });

    if (state.strikesDone >= ord.strikesRequired) {
      // Complete order!
      const qualityMult = Math.max(0.25, state.quality / 100);
      const comboMult = 1 + (state.combo - 1) * 0.25;
      const bonus = Math.round((180 + ord.strikesRequired * 35) * qualityMult * comboMult);
      state.score += bonus;
      state.forgedCount += 1;

      let tierLabel = "Rough Finish";
      let color = "#ffbe4d";
      let timeBonus = 0;

      if (state.quality >= 85) {
        tierLabel = "MASTERWORK!";
        color = "#38d399";
        timeBonus = 6;
      } else if (state.quality >= 55) {
        tierLabel = "FINE CRAFT!";
        color = "#4fc3f7";
        timeBonus = 3;
      }

      if (state.mode === "shift" && timeBonus > 0) {
        state.timeLeft = Math.min(99, state.timeLeft + timeBonus);
        spawnFloatingText(barrelX, barrelY - 58, `+${timeBonus}s Shift Time`, "#81e6d9");
      }

      spawnFloatingText(barrelX, barrelY - 30, `${tierLabel} +${bonus}`, color);
      spawnSteam(barrelX, barrelY, 26);
      sfx.playQuench(true);

      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        saveBestScore(state.bestScore);
      }

      pickNextOrder(false);
    } else {
      // Emergency mid-forge cooling dip
      const wasOverheated = state.temp > ord.maxTemp;
      state.temp = Math.max(ord.minTemp - 90, state.temp - 200);
      if (!wasOverheated) {
        state.quality = Math.max(10, state.quality - 4);
      }
      spawnSteam(barrelX, barrelY, 16);
      spawnFloatingText(
        barrelX,
        barrelY - 32,
        wasOverheated ? "Overheat Saved! (-200°C)" : "Cooled (-200°C)",
        "#4fc3f7"
      );
      sfx.playQuench(false);
      updateHUD();
    }
  }

  function handleBlockCracked() {
    state.combo = 1;
    spawnFloatingText(455, 290, "BLOCK CRACKED! Fresh Blank", "#ff6b6b");
    triggerShake(0.25, 8);
    pickNextOrder(false);
  }

  function triggerShake(duration, mag) {
    state.shakeTime = Math.max(state.shakeTime, duration);
    state.shakeMag = Math.max(state.shakeMag, mag);
  }

  function spawnSparks(x, y, count, colorA, colorB) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI + Math.random() * Math.PI * 1.4 - Math.PI * 0.2;
      const speed = 90 + Math.random() * 240;
      state.particles.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 0.35 + Math.random() * 0.4,
        maxLife: 0.75,
        size: 2 + Math.random() * 2.5,
        color: Math.random() < 0.5 ? colorA : colorB,
      });
    }
  }

  function spawnSteam(x, y, count) {
    for (let i = 0; i < count; i++) {
      state.particles.push({
        kind: "steam",
        x: x + (Math.random() - 0.5) * 70,
        y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 32,
        vy: -45 - Math.random() * 65,
        life: 0.65 + Math.random() * 0.55,
        maxLife: 1.2,
        size: 10 + Math.random() * 18,
        color: "#d9f3ff",
      });
    }
  }

  function spawnFloatingText(x, y, text, color) {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.15,
      maxLife: 1.15,
    });
  }

  // Update Loop
  function update(dt) {
    state.elapsed += dt;

    // Ambient embers (hearth + floating workshop embers)
    for (const e of state.ambientEmbers) {
      e.y -= e.vy * dt * (e.inAir ? 0.65 + state.hearthHeat * 0.45 : 0.75 + state.hearthHeat * 0.95);
      e.x += Math.sin(state.elapsed * 2.4 + e.phase) * (e.inAir ? 18 : 12) * dt;
      if (e.inAir) {
        if (e.y < 36) {
          e.y = 390 + Math.random() * 90;
          e.x = 40 + Math.random() * 880;
        }
      } else if (e.y < 210) {
        e.y = 345 + Math.random() * 24;
        e.x = 195 + Math.random() * 120;
      }
    }

    // Water ripples
    for (let i = state.waterRipples.length - 1; i >= 0; i--) {
      const rp = state.waterRipples[i];
      rp.r += 65 * dt;
      rp.alpha -= 1.2 * dt;
      if (rp.alpha <= 0 || rp.r >= rp.maxR) {
        state.waterRipples.splice(i, 1);
      }
    }

    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      if (p.kind === "spark") {
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.size += 16 * dt;
      }
    }

    // Floating feedback labels
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 36 * dt;
      if (ft.life <= 0) {
        state.floatingTexts.splice(i, 1);
      }
    }

    if (state.hammerAnim > 0) {
      state.hammerAnim = Math.max(0, state.hammerAnim - dt * 4.5);
    }
    if (state.quenchAnim > 0) {
      state.quenchAnim = Math.max(0, state.quenchAnim - dt * 2.5);
    }
    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
    }

    const fm = state.filamentMatch;
    if (fm.feedbackTime > 0) {
      fm.feedbackTime = Math.max(0, fm.feedbackTime - dt);
      if (fm.feedbackTime <= 0) {
        if (fm.pendingNext) {
          fm.pendingNext = false;
          rollNextFilamentColour(false);
        }
        fm.feedbackKind = null;
        fm.selectedIndex = -1;
      }
    }
    if (fm.ringPulse > 0) {
      fm.ringPulse = Math.max(0, fm.ringPulse - dt * 1.9);
    }

    if (state.phase !== "playing") {
      // Gentle living workshop idle animation on start/menu screens
      state.hearthHeat = 0.36 + Math.sin(state.elapsed * 1.6) * 0.14;
      const ord = state.order;
      const mid = (ord.minTemp + ord.maxTemp) * 0.5;
      const idleTarget = state.phase === "start"
        ? mid + Math.sin(state.elapsed * 1.1) * 160
        : state.temp;
      state.needleTemp += (idleTarget - state.needleTemp) * Math.min(1, dt * 6);
      return;
    }

    // Shift timer
    if (state.mode === "shift") {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        updateHUD();
        endShift();
        return;
      }
    }

    const ord = state.order;
    const prevTemp = state.temp;
    const kiln = getKilnRegulation();
    const safeCeiling = ord.maxTemp;

    if (state.nodeAudioCooldown > 0) {
      state.nodeAudioCooldown = Math.max(0, state.nodeAudioCooldown - dt);
    }
    if (state.overheatGuardTimer > 0) {
      state.overheatGuardTimer = Math.max(0, state.overheatGuardTimer - dt);
    }
    if (state.guardAudioCooldown > 0) {
      state.guardAudioCooldown = Math.max(0, state.guardAudioCooldown - dt);
    }

    if (state.furnaceBurst > 0) {
      state.furnaceBurst = Math.max(0, state.furnaceBurst - dt);
    }

    const stoking = state.bellowsHeld || state.furnaceStoked || state.furnaceBurst > 0 || state.kilnHeatHeld;
    const tempRatio = Math.max(0, Math.min(1, state.temp / 1150));

    // Bellows, interactive furnace stoking, player cool/heat actions & overheat prevention
    if (state.kilnCoolHeld) {
      state.bellowsSquish = Math.max(0, state.bellowsSquish - dt * 5);
      const baseHeat = Math.min(0.8, 0.14 + tempRatio * 0.52);
      state.hearthHeat += (baseHeat - state.hearthHeat) * Math.min(1, dt * 4);
      state.temp = Math.max(25, state.temp - 240 * dt);
      if (Math.random() < 0.35) {
        spawnSteam(258, 318, 1);
      }
    } else if (stoking) {
      if (state.bellowsHeld) {
        state.bellowsSquish = Math.min(1, state.bellowsSquish + dt * 7);
      } else {
        state.bellowsSquish = Math.max(0, state.bellowsSquish - dt * 5);
      }
      const heatTarget = Math.min(1, 0.45 + tempRatio * 0.55);
      state.hearthHeat += (heatTarget - state.hearthHeat) * Math.min(1, dt * 6);
      const boost = state.furnaceStoked || state.furnaceBurst > 0 ? 1.15 : 1.0;

      // Throttle heating smoothly near the safe upper limit and clamp to prevent overheating
      const headroom = Math.max(0, safeCeiling - state.temp);
      const throttle = headroom < 22 ? Math.max(0.2, headroom / 22) : 1.0;
      const nextTemp = state.temp + ord.heatRate * boost * kiln.heatMult * throttle * dt;

      if (nextTemp >= safeCeiling) {
        state.temp = safeCeiling;
        state.overheatGuardTimer = 0.55;
        if (Math.random() < 0.32) {
          spawnSteam(258, 224, 1);
        }
        if (state.guardAudioCooldown <= 0) {
          sfx.playBellows();
          state.guardAudioCooldown = 0.38;
        }
      } else {
        state.temp = nextTemp;
      }

      state.bellowsCooldown -= dt;
      if (state.bellowsCooldown <= 0 && state.temp < safeCeiling) {
        state.bellowsCooldown = 0.28;
        sfx.playBellows();
      }
      if (Math.random() < 0.42) {
        spawnSparks(240 + Math.random() * 48, 338, 1, "#ffbe4d", "#ff6b2b");
      }
    } else {
      state.bellowsSquish = Math.max(0, state.bellowsSquish - dt * 5);
      const baseHeat = Math.min(0.92, 0.14 + state.cinderNode * 0.2 + tempRatio * 0.56);
      state.hearthHeat += (baseHeat - state.hearthHeat) * Math.min(1, dt * 3.5);

      const safeFloor = Math.min(kiln.kilnLowTemp, safeCeiling);
      if (state.temp > safeFloor) {
        const excess = state.temp - safeFloor;
        const inZoneStability = kiln.zoneAligned && state.temp >= ord.minTemp && state.temp <= safeCeiling ? 0.55 : 1.0;
        state.temp = Math.max(
          safeFloor,
          state.temp - excess * ord.coolRate * kiln.coolMult * inZoneStability * dt
        );
      } else if (state.temp < safeFloor) {
        const deficit = safeFloor - state.temp;
        state.temp = Math.min(
          safeFloor,
          state.temp + deficit * (0.08 + state.cinderNode * 0.14) * dt
        );
      }
    }

    // Hard safety cap: prevent the furnace from ever overheating past the metal's safe range
    if (state.temp > safeCeiling) {
      state.temp = safeCeiling;
      state.overheatGuardTimer = Math.max(state.overheatGuardTimer, 0.45);
    }

    // Track smoothed temperature trend (°C/sec) for visual furnace response
    if (dt > 0) {
      const instantVel = (state.temp - prevTemp) / dt;
      state.tempVelocity += (instantVel - state.tempVelocity) * Math.min(1, dt * 7);
    }

    // Spawn faint cooling smoke when furnace is dropping noticeably or venting hard
    if ((state.tempVelocity < -35 || (state.damperNode > 0.75 && state.temp > 550)) && Math.random() < 0.22) {
      state.particles.push({
        kind: "steam",
        x: 242 + Math.random() * 34,
        y: 318 + Math.random() * 14,
        vx: (Math.random() - 0.5) * 14,
        vy: -28 - Math.random() * 24,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        size: 6 + Math.random() * 7,
        color: state.damperNode > 0.75 ? "#9cc3dc" : "#8e98a8",
      });
    }

    // Smooth needle spring
    state.needleTemp += (state.temp - state.needleTemp) * Math.min(1, dt * 12);

    // 2D Blacksmith Player Movement (WASD / Arrow Keys, clamped inside screen)
    updatePlayer(dt);

    // Release E-key hold if the blacksmith walks out of station reach
    if (eHeldStation) {
      const nearNow = getNearbyStation();
      if (nearNow !== eHeldStation) {
        if (eHeldStation === "bellows") setBellowsHeld(false);
        else if (eHeldStation === "furnace") setFurnaceStoked(false);
        eHeldStation = null;
      }
    }

    updateHUD();
  }

  function updatePlayer(dt) {
    const p = state.player;
    const keys = state.heldKeys;
    let dx = 0;
    let dy = 0;

    if (keys.has("arrowleft") || keys.has("a")) dx -= 1;
    if (keys.has("arrowright") || keys.has("d")) dx += 1;
    if (keys.has("arrowup") || keys.has("w")) dy -= 1;
    if (keys.has("arrowdown") || keys.has("s")) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;

      p.x += dx * p.speed * dt;
      p.y += dy * p.speed * dt;

      // Clamp strictly within the visible workshop screen
      p.x = Math.max(PLAYER_BOUNDS.minX, Math.min(PLAYER_BOUNDS.maxX, p.x));
      p.y = Math.max(PLAYER_BOUNDS.minY, Math.min(PLAYER_BOUNDS.maxY, p.y));

      if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
      p.moving = true;
      p.walkTimer += dt * 9;
    } else {
      p.moving = false;
      p.walkTimer = 0;
    }
  }

  function getNearbyStation() {
    const p = state.player;
    const bx = STATIONS.bellows.x + STATIONS.bellows.w * 0.5;
    const fx = STATIONS.furnace.x + STATIONS.furnace.w * 0.5;
    const ax = STATIONS.anvil.x + STATIONS.anvil.w * 0.5;
    const qx = STATIONS.quench.x + STATIONS.quench.w * 0.5;
    const dB = Math.abs(p.x - bx);
    const dF = Math.abs(p.x - fx);
    const dA = Math.abs(p.x - ax);
    const dQ = Math.abs(p.x - qx);
    const minD = Math.min(dB, dF, dA, dQ);
    if (minD > 165) return null;
    if (minD === dB) return "bellows";
    if (minD === dF) return "furnace";
    if (minD === dA) return "anvil";
    return "quench";
  }

  function updateHUD() {
    const ord = state.order;
    hudScore.textContent = String(state.score);
    hudCombo.textContent = `x${state.combo}`;
    hudForged.textContent = String(state.forgedCount);

    if (state.mode === "zen") {
      timerLabel.textContent = "Mode";
      hudTimer.textContent = "ZEN";
      timerPill.classList.remove("urgent");
    } else {
      timerLabel.textContent = "Shift";
      const secs = Math.ceil(state.timeLeft);
      hudTimer.textContent = `${secs}s`;
      timerPill.classList.toggle("urgent", secs <= 15 && state.phase === "playing");
    }

    orderBadge.textContent = ord.metal;
    orderBadge.style.backgroundColor = ord.badgeBg;
    orderName.textContent = ord.name;
    hudCurrentTemp.textContent = `${Math.round(state.temp)}°C`;
    orderTargetTemp.textContent = `${ord.minTemp}°C – ${ord.maxTemp}°C`;
    orderStrikes.textContent = `${state.strikesDone} / ${ord.strikesRequired}`;
    qualityFill.style.width = `${Math.max(0, Math.round(state.quality))}%`;

    const readyToQuench = state.strikesDone >= ord.strikesRequired;
    const inSweetSpot = state.temp >= ord.minTemp && state.temp <= ord.maxTemp;
    const isOverheated = state.temp > ord.maxTemp;
    const guardLimiting = state.overheatGuardTimer > 0 || state.temp >= ord.maxTemp - 2;

    hudCurrentTemp.classList.toggle("is-cold", state.temp < ord.minTemp);
    hudCurrentTemp.classList.toggle("is-safe", inSweetSpot && !guardLimiting);
    hudCurrentTemp.classList.toggle("is-guarded", guardLimiting);

    overheatGuardPill.textContent = guardLimiting ? "CAPPED" : "ACTIVE";
    overheatGuardPill.classList.toggle("limiting", guardLimiting && state.phase === "playing");

    btnHammer.classList.toggle("sweet-ready", !readyToQuench && inSweetSpot && state.phase === "playing");
    btnQuench.classList.toggle("finish-ready", readyToQuench && state.phase === "playing");

    if (readyToQuench) {
      quenchBtnTitle.textContent = "Quench to Finish!";
      quenchBtnSub.textContent = "Tap · Q";
      orderHint.textContent = "All strikes complete! Quench the piece in water.";
      coachPill.className = "coach-pill quench-ready";
      coachPill.innerHTML = "<strong>Forged!</strong> Tap <strong>Quench</strong> (or <code>Q</code>) to seal the piece!";
    } else if (isOverheated) {
      quenchBtnTitle.textContent = "Quench (-200°C)";
      quenchBtnSub.textContent = "Emergency Cool · Q";
      orderHint.textContent = "Too hot! Stop pumping or tap Quench to cool safely.";
      coachPill.className = "coach-pill danger";
      coachPill.innerHTML = `<strong>Too Hot (${Math.round(state.temp)}°C)!</strong> Let cool or tap <strong>Quench</strong>!`;
    } else if (inSweetSpot) {
      quenchBtnTitle.textContent = "Quench (-200°C)";
      quenchBtnSub.textContent = "Cool · Q";
      orderHint.textContent = guardLimiting
        ? `Overheat Guard active at ${ord.maxTemp}°C max! Safe to hammer.`
        : `Safe range reached! Strike ${ord.strikesRequired - state.strikesDone} more time(s).`;
      coachPill.className = "coach-pill sweet";
      coachPill.innerHTML = guardLimiting
        ? `<strong>Max Safe Temp (${Math.round(state.temp)}°C · Guarded)!</strong> Tap <strong>Hammer</strong> (<code>Space</code>)!`
        : `<strong>In Safe Range (${Math.round(state.temp)}°C)!</strong> Tap <strong>Hammer</strong> (<code>Space</code>)!`;
    } else {
      quenchBtnTitle.textContent = "Quench (-200°C)";
      quenchBtnSub.textContent = "Cool · Q";
      orderHint.textContent = `Heat into safe range ${ord.minTemp}°C – ${ord.maxTemp}°C before hammering.`;
      coachPill.className = "coach-pill";
      const kiln = getKilnRegulation();
      if (state.kilnCoolHeld) {
        coachPill.innerHTML = `<strong>Venting Kiln...</strong> Cooling toward <strong>${ord.minTemp}°C – ${ord.maxTemp}°C</strong>.`;
      } else if (kiln.kilnLowTemp > ord.maxTemp + 30) {
        coachPill.innerHTML = `Cinder floor capped at ${ord.maxTemp}°C! Lower <strong>Cinder Node</strong> (<code>1</code>) if needed.`;
      } else if (state.furnaceStoked || state.kilnHeatHeld) {
        coachPill.innerHTML = `<strong>Stoking Kiln...</strong> Heating toward <strong>${ord.minTemp}°C+</strong>`;
      } else if (state.bellowsHeld) {
        coachPill.innerHTML = `<strong>Pumping Bellows...</strong> Heating toward <strong>${ord.minTemp}°C+</strong>`;
      } else {
        coachPill.innerHTML = `Use <strong>Bellows</strong> (<code>F</code>) or <strong>− / +</strong> to keep temp in <strong>${ord.minTemp}–${ord.maxTemp}°C</strong>`;
      }
    }
  }

  // Color helpers for glowing metal block
  function getMetalColors(temp, baseRGB) {
    // Interpolate from cold alloy -> cherry red -> ember orange -> gold -> white-hot
    let glowRGB = baseRGB;
    let glowAlpha = 0;

    if (temp > 420) {
      const t = Math.min(1, (temp - 420) / 760);
      glowAlpha = t;
      if (t < 0.35) {
        const k = t / 0.35;
        glowRGB = [
          lerp(baseRGB[0], 195, k),
          lerp(baseRGB[1], 45, k),
          lerp(baseRGB[2], 25, k),
        ];
      } else if (t < 0.72) {
        const k = (t - 0.35) / 0.37;
        glowRGB = [
          lerp(195, 255, k),
          lerp(45, 165, k),
          lerp(25, 38, k),
        ];
      } else {
        const k = (t - 0.72) / 0.28;
        glowRGB = [
          255,
          lerp(165, 244, k),
          lerp(38, 195, k),
        ];
      }
    }

    return {
      fill: `rgb(${Math.round(glowRGB[0])}, ${Math.round(glowRGB[1])}, ${Math.round(glowRGB[2])})`,
      glowAlpha,
    };
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Canvas Rendering
  function render() {
    ctx.save();
    ctx.scale(view.dpr, view.dpr);

    // Fill entire canvas backdrop first so wide/tall screens have zero letterbox bars
    drawWorkshopWallBackdrop(view.cssW, view.cssH);

    // Apply responsive world transform + impact shake
    let sx = 0;
    let sy = 0;
    if (state.shakeTime > 0) {
      sx = (Math.random() - 0.5) * state.shakeMag * 2;
      sy = (Math.random() - 0.5) * state.shakeMag * 2;
    }

    ctx.translate(view.offsetX + sx, view.offsetY + sy);
    ctx.scale(view.scale, view.scale);

    drawFloorAndBench();
    drawHearthAndFire();
    drawBellows();
    drawAnvilAndWorkpiece();
    drawQuenchBarrel();
    drawEmberPyrometer();
    drawFilamentMatcher();
    drawHammer();
    drawBlacksmith();
    drawParticlesAndTexts();

    ctx.restore();
  }

  // Dark-Fantasy Pixel-Art Workshop Background (320x180 virtual pixel grid @ 3x)
  const PX = 3;
  const PW = WORLD_W / PX; // 320
  const PH = WORLD_H / PX; // 180
  let bgPixelCanvas = null;

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function pxSet(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
  }

  function pxBevelBox(g, x, y, w, h, base, hi, lo, border = "#0e0a0e") {
    pxSet(g, x, y, w, h, border);
    if (w > 2 && h > 2) {
      pxSet(g, x + 1, y + 1, w - 2, h - 2, base);
      pxSet(g, x + 1, y + 1, w - 2, 1, hi);
      pxSet(g, x + 1, y + 1, 1, h - 2, hi);
      pxSet(g, x + 1, y + h - 2, w - 2, 1, lo);
      pxSet(g, x + w - 2, y + 1, 1, h - 2, lo);
    }
  }

  function buildPixelWorkshopBackground() {
    const off = document.createElement("canvas");
    off.width = PW;
    off.height = PH;
    const g = off.getContext("2d");
    g.imageSmoothingEnabled = false;

    // 1. Stone Wall Masonry (0..138)
    pxSet(g, 0, 0, PW, 138, "#0f0b10");
    const brickW = 20;
    const brickH = 10;
    const wallShades = ["#1b141a", "#221920", "#291e25", "#1f171d", "#2f2228"];

    for (let row = 0; row < 14; row++) {
      const y = row * brickH;
      const offset = (row % 2) * 10;
      for (let col = -1; col < 17; col++) {
        const x = col * brickW + offset;
        const n = hash2(col + row * 19, row);
        const shade = wallShades[Math.floor(n * wallShades.length)];

        // Warmth falloff toward furnace (cx ~85, cy ~105) and sconces
        const cx = x + brickW * 0.5;
        const cy = y + brickH * 0.5;
        const distFurnace = Math.hypot(cx - 86, cy - 102);
        const distSconceL = Math.hypot(cx - 16, cy - 28);
        const distSconceR = Math.hypot(cx - 270, cy - 30);
        const warm = distFurnace < 82 || distSconceL < 34 || distSconceR < 34;

        pxSet(g, x + 1, y + 1, brickW - 2, brickH - 2, shade);
        // Top highlight edge
        pxSet(g, x + 1, y + 1, brickW - 2, 1, warm ? "#4c3228" : "#352831");
        // Bottom shadow edge
        pxSet(g, x + 1, y + brickH - 2, brickW - 2, 1, "#130d12");

        // Occasional chipped stone / crack / soot pixel texture
        if (n > 0.72) {
          pxSet(g, x + 4, y + 4, 3, 1, "#120c10");
          pxSet(g, x + 6, y + 5, 2, 1, "#120c10");
        } else if (n < 0.22) {
          pxSet(g, x + 11, y + 3, 4, 2, warm ? "#3b2520" : "#251c24");
        }
      }
    }

    // 2. Gothic Arched Slit Window (right alcove: x=284..304, y=20..68)
    pxBevelBox(g, 281, 18, 26, 52, "#241b22", "#473335", "#130d12", "#0b080c");
    pxSet(g, 285, 22, 18, 44, "#0b1124");
    pxSet(g, 287, 24, 14, 40, "#111a36");
    // Faint moon sliver & stars
    pxSet(g, 296, 28, 3, 4, "#f4d58d");
    pxSet(g, 295, 29, 2, 2, "#111a36");
    pxSet(g, 289, 34, 1, 1, "#ffdca8");
    pxSet(g, 293, 42, 1, 1, "#b8c7ff");
    // Wrought iron window bars
    pxSet(g, 291, 22, 1, 44, "#25262e");
    pxSet(g, 297, 22, 1, 44, "#25262e");
    pxSet(g, 285, 38, 18, 1, "#25262e");
    pxSet(g, 285, 52, 18, 1, "#25262e");
    // Warm golden rim on inner stone sill
    pxSet(g, 284, 65, 20, 2, "#63412b");

    // 3. Heavy Timber Ceiling Beam & Left/Right Stone Pilasters
    pxSet(g, 0, 0, PW, 9, "#2d1b14");
    pxSet(g, 0, 0, PW, 2, "#462b1f");
    pxSet(g, 0, 7, PW, 2, "#170d0a");
    for (let bx = 6; bx < PW; bx += 38) {
      pxSet(g, bx, 0, 4, 10, "#242730");
      pxSet(g, bx + 1, 2, 2, 1, "#706659");
      pxSet(g, bx + 1, 6, 2, 1, "#706659");
    }
    // Woodgrain streaks
    for (let gx = 12; gx < PW; gx += 23) {
      pxSet(g, gx, 3, 9, 1, "#1e110c");
      pxSet(g, gx + 4, 5, 7, 1, "#3b2318");
    }

    // Left & right dark-fantasy stone pilasters
    for (let py = 9; py < 138; py += 12) {
      pxBevelBox(g, 0, py, 7, 12, "#241b22", "#3d2d34", "#120d12", "#0b080c");
      pxBevelBox(g, PW - 7, py, 7, 12, "#241b22", "#3d2d34", "#120d12", "#0b080c");
    }

    // Hanging iron chains from ceiling beam
    const drawChain = (cx, len) => {
      for (let cy = 9; cy < 9 + len; cy += 3) {
        pxSet(g, cx, cy, 2, 2, "#393d47");
        pxSet(g, cx, cy, 1, 1, "#6b7280");
      }
    };
    drawChain(38, 18);
    drawChain(148, 14);
    drawChain(277, 22);

    // 4. Cobblestone Workshop Floor (138..180)
    pxSet(g, 0, 138, PW, 42, "#130e12");
    pxSet(g, 0, 138, PW, 1, "#57392a"); // warm rim along wall base
    const tiers = [
      { y: 139, h: 7, w: 18, shades: ["#261d22", "#2f2226", "#1f171c"] },
      { y: 147, h: 9, w: 22, shades: ["#21191e", "#2a2024", "#1b1419"] },
      { y: 157, h: 10, w: 28, shades: ["#1b151a", "#241b20", "#161116"] },
      { y: 168, h: 12, w: 34, shades: ["#161115", "#1d161b", "#110d11"] },
    ];
    tiers.forEach((tier, ti) => {
      const offX = (ti % 2) * Math.floor(tier.w * 0.5);
      for (let x = -tier.w; x < PW + tier.w; x += tier.w) {
        const px = x + offX;
        const n = hash2(x, ti * 31);
        const base = tier.shades[Math.floor(n * tier.shades.length)];
        const warmFloor = px + tier.w * 0.5 > 50 && px + tier.w * 0.5 < 175 && ti < 2;
        pxSet(g, px + 1, tier.y, tier.w - 2, tier.h, base);
        pxSet(g, px + 1, tier.y, tier.w - 2, 1, warmFloor ? "#6b3e26" : "#382b33");
      }
    });

    // 5. Left Timber Wall Shelf with Ingots, Ember Jar & Crucible (x=9..48, y=38..66)
    pxSet(g, 9, 58, 39, 3, "#4d2f1e");
    pxSet(g, 9, 58, 39, 1, "#7c4c30");
    pxSet(g, 13, 61, 3, 6, "#25272e");
    pxSet(g, 41, 61, 3, 6, "#25272e");
    // Stacked golden bronze & steel ingots
    pxBevelBox(g, 12, 53, 12, 5, "#b7853b", "#ffd166", "#6b471b", "#140d09");
    pxBevelBox(g, 14, 48, 10, 5, "#d49a45", "#ffe28a", "#7c5320", "#140d09");
    pxBevelBox(g, 25, 53, 10, 5, "#646d7a", "#9aa5b5", "#383e47", "#140d09");
    // Glowing ember lantern on shelf
    pxSet(g, 37, 46, 8, 12, "#1c1f26");
    pxSet(g, 38, 48, 6, 8, "#ff7b25");
    pxSet(g, 39, 50, 4, 4, "#ffe066");
    pxSet(g, 39, 44, 4, 2, "#805a2b");

    // 6. Central Wall Tool Rack (x=123..188, y=28..72 -> world 369..564, 84..216)
    pxBevelBox(g, 123, 30, 65, 5, "#45291a", "#6e4229", "#24140c", "#110a08");
    // Pegs
    [129, 141, 154, 168, 180].forEach((px) => pxSet(g, px, 32, 2, 2, "#a8793e"));

    // Tool 1: Heavy Forging Hammer (x=127..134)
    pxSet(g, 129, 35, 2, 21, "#7c4c2b");
    pxSet(g, 129, 35, 1, 21, "#a66c41");
    pxBevelBox(g, 125, 51, 10, 6, "#58606d", "#9aa4b2", "#2d323a", "#110e12");

    // Tool 2: Crucible Tongs (x=139..145)
    pxSet(g, 140, 35, 1, 18, "#58606d");
    pxSet(g, 143, 35, 1, 18, "#58606d");
    pxSet(g, 141, 41, 2, 2, "#b7853b"); // brass pivot
    pxSet(g, 139, 53, 2, 5, "#788292");
    pxSet(g, 143, 53, 2, 5, "#788292");

    // Tool 3: Broadsword Blank (x=151..159)
    pxSet(g, 154, 34, 2, 4, "#b7853b"); // pommel
    pxSet(g, 154, 38, 2, 6, "#5e2b20"); // grip
    pxSet(g, 150, 44, 10, 2, "#9c7036"); // crossguard
    pxSet(g, 153, 46, 4, 20, "#6d7787"); // blade
    pxSet(g, 154, 46, 1, 19, "#aab6c7"); // edge shine
    pxSet(g, 154, 66, 2, 3, "#8a95a6"); // tip

    // Tool 4: Metal Rasp / File (x=167..171)
    pxSet(g, 168, 35, 2, 5, "#7c4c2b");
    pxSet(g, 167, 40, 4, 18, "#4c535e");
    for (let fy = 42; fy < 56; fy += 2) {
      pxSet(g, 168, fy, 2, 1, "#7c8594");
    }

    // Tool 5: Golden-Trimmed Horseshoe (x=177..185)
    pxSet(g, 178, 36, 6, 2, "#8f6735");
    pxSet(g, 177, 38, 2, 7, "#6e7685");
    pxSet(g, 183, 38, 2, 7, "#6e7685");
    pxSet(g, 178, 44, 2, 2, "#d49a45");
    pxSet(g, 182, 44, 2, 2, "#d49a45");

    // 7. Right-Side Hanging Axe Head & Hook (x=274..304, y=75..94)
    pxSet(g, 274, 76, 30, 3, "#3b2317");
    pxSet(g, 279, 79, 2, 14, "#6e4326");
    pxBevelBox(g, 276, 86, 8, 7, "#5e6775", "#9da8b8", "#2e333c", "#100c10");

    // 8. Dark-Fantasy Stone Furnace & Chimney (x=55..116, y=9..141)
    // Stepped brick chimney hood
    for (let cy = 9; cy < 80; cy += 6) {
      const t = (cy - 9) / 71;
      const hw = Math.round(19 + t * 11);
      const lx = 86 - hw;
      const rw = hw * 2;
      pxBevelBox(g, lx, cy, rw, 6, "#2c2227", "#483538", "#171115", "#0d090d");
      // Alternating mortar joint
      const mx = lx + ((cy / 6) % 2 === 0 ? Math.round(rw * 0.35) : Math.round(rw * 0.62));
      pxSet(g, mx, cy + 1, 1, 4, "#0d090d");
    }
    // Iron chimney strap & brass rivets
    pxSet(g, 63, 33, 46, 3, "#1f222a");
    pxSet(g, 66, 34, 2, 1, "#d49a45");
    pxSet(g, 103, 34, 2, 1, "#d49a45");
    pxSet(g, 58, 63, 56, 3, "#1f222a");
    pxSet(g, 61, 64, 2, 1, "#d49a45");
    pxSet(g, 108, 64, 2, 1, "#d49a45");

    // Stone furnace main body
    pxBevelBox(g, 55, 80, 62, 61, "#302429", "#5c3d34", "#181115", "#0d090d");
    // Individual carved stone blocks on furnace shoulders
    pxBevelBox(g, 56, 81, 18, 9, "#37292e", "#634136", "#1d1519", "#0e0a0e");
    pxBevelBox(g, 98, 81, 18, 9, "#37292e", "#634136", "#1d1519", "#0e0a0e");
    pxBevelBox(g, 74, 81, 24, 9, "#3d2d31", "#70493a", "#21171b", "#0e0a0e");

    // Arch keystone surround
    pxSet(g, 61, 89, 50, 36, "#140e12");
    pxSet(g, 63, 91, 46, 32, "#0d080b");
    // Carved arch shoulder bevels
    pxSet(g, 61, 89, 50, 2, "#7c4c33");
    pxSet(g, 61, 89, 2, 36, "#5c3728");
    pxSet(g, 109, 89, 2, 36, "#5c3728");

    // Iron furnace apron & ash pit beneath fire arch
    pxSet(g, 63, 123, 46, 3, "#242730");
    pxSet(g, 63, 123, 46, 1, "#82553a");
    pxSet(g, 70, 128, 32, 10, "#120c10");
    for (let vx = 73; vx < 100; vx += 4) {
      pxSet(g, vx, 129, 2, 8, "#252830");
    }

    // Small iron coal scuttle beside furnace (x=47..55, y=132..143)
    pxBevelBox(g, 46, 134, 9, 8, "#262932", "#4b5263", "#15171d", "#0b090c");
    pxSet(g, 47, 132, 7, 2, "#ff6b1a");
    pxSet(g, 49, 131, 3, 2, "#ffd166");

    // 9. Wall Sconce Brackets (actual flames animated live)
    const drawSconceBase = (sx, sy) => {
      pxSet(g, sx - 2, sy + 2, 5, 2, "#242730");
      pxSet(g, sx - 1, sy, 3, 8, "#353a47");
      pxSet(g, sx - 2, sy, 5, 2, "#704c2b");
    };
    drawSconceBase(16, 26);
    drawSconceBase(270, 29);

    bgPixelCanvas = off;
  }

  function drawWorkshopWallBackdrop(w, h) {
    // Seamless dark-fantasy stone brick backdrop for margins outside 16:9 world
    ctx.fillStyle = "#0e0a0e";
    ctx.fillRect(0, 0, w, h);

    const brickH = 30;
    const brickW = 60;
    for (let row = 0; row * brickH < h; row++) {
      const y = row * brickH;
      const offset = (row % 2) * 30;
      for (let col = -1; col * brickW < w + brickW; col++) {
        const x = col * brickW + offset;
        const n = hash2(col + row * 13, row);
        ctx.fillStyle = n > 0.6 ? "#1b141a" : n > 0.28 ? "#171116" : "#130e13";
        ctx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
        ctx.fillStyle = "rgba(255, 165, 95, 0.04)";
        ctx.fillRect(x + 2, y + 2, brickW - 4, 2);
      }
    }

    // Warm radial center glow behind the workshop stage
    const aura = ctx.createRadialGradient(w * 0.35, h * 0.55, 20, w * 0.45, h * 0.52, Math.max(w, h) * 0.72);
    aura.addColorStop(0, "rgba(255, 122, 36, 0.16)");
    aura.addColorStop(0.5, "rgba(180, 65, 20, 0.07)");
    aura.addColorStop(1, "rgba(0, 0, 0, 0.45)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);
  }

  function drawFloorAndBench() {
    if (!bgPixelCanvas) {
      buildPixelWorkshopBackground();
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bgPixelCanvas, 0, 0, WORLD_W, WORLD_H);
    ctx.restore();
  }

  function drawPixelTorch(px, py) {
    // Flickering pixel-art sconce flame at virtual pixel coordinates (px, py)
    const tick = Math.floor(state.elapsed * 10 + px);
    const sway = (tick % 3) - 1;
    const hBonus = tick % 2;

    // Warm golden-orange halo
    const wx = px * PX;
    const wy = py * PX;
    const halo = ctx.createRadialGradient(wx, wy, 4, wx, wy, 78 + (tick % 3) * 5);
    halo.addColorStop(0, "rgba(255, 188, 66, 0.34)");
    halo.addColorStop(0.5, "rgba(255, 102, 28, 0.12)");
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(wx - 90, wy - 90, 180, 180);

    // Snapped pixel flame blocks
    const p = (dx, dy, pw, ph, col) => {
      ctx.fillStyle = col;
      ctx.fillRect((px + dx) * PX, (py + dy) * PX, pw * PX, ph * PX);
    };
    p(-2, -3 - hBonus, 5, 4 + hBonus, "#e8451e");
    p(-1, -5 - hBonus, 3, 3, "#ff8b26");
    p(sway, -7 - hBonus, 1, 2, "#ffae38");
    p(-1, -2, 3, 2, "#ffd166");
    p(0, -1, 1, 1, "#fff6bd");
  }

  function drawHearthAndFire() {
    const ord = state.order;
    const kiln = getKilnRegulation();
    const displayTemp = state.phase === "start" ? state.needleTemp : state.temp;
    const tempNorm = Math.max(0, Math.min(1, displayTemp / 1150));
    const intensity = Math.max(0.15, Math.min(1.15, state.hearthHeat * 0.55 + tempNorm * 0.65));
    const isHot = displayTemp > ord.maxTemp;
    const isScorching = displayTemp > ord.maxTemp + 75 + kiln.scorchBuffer;
    const inSweet = displayTemp >= ord.minTemp && displayTemp <= ord.maxTemp;
    const stoking = state.bellowsHeld || state.furnaceStoked || state.furnaceBurst > 0;
    const nearStation = state.phase === "playing" ? getNearbyStation() : null;
    const fHovered = hoveredStation === "furnace" || nearStation === "furnace" || stoking;

    // Animated wall sconces
    drawPixelTorch(16, 25);
    drawPixelTorch(270, 28);

    // Warm furnace radial glow pulsing with temperature & stoking
    const glowRadius = 190 + intensity * 165 + Math.sin(state.elapsed * (7 + tempNorm * 6)) * 10;
    const glow = ctx.createRadialGradient(258, 330, 14, 258, 330, glowRadius);
    const glowColor = isHot
      ? `rgba(255, 110, 48, ${0.42 + intensity * 0.35})`
      : `rgba(255, 160, 52, ${0.24 + intensity * 0.42})`;
    glow.addColorStop(0, glowColor);
    glow.addColorStop(0.45, `rgba(235, 88, 22, ${0.12 + tempNorm * 0.14})`);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 80, 560, 440);

    // Interactive highlight frame around stone arch when hovered, nearby, stoked, or scorching
    if (fHovered || isScorching) {
      ctx.save();
      ctx.strokeStyle = isScorching
        ? `rgba(255, 82, 82, ${0.55 + 0.35 * Math.sin(state.elapsed * 14)})`
        : stoking
        ? "rgba(255, 200, 75, 0.85)"
        : "rgba(255, 145, 56, 0.65)";
      ctx.lineWidth = 3;
      ctx.strokeRect(184, 268, 148, 106);
      ctx.restore();
    }

    // Pixel-art glowing coal bed inside furnace arch (world 189..324, 345..369)
    const p = (vx, vy, vw, vh, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(vx * PX, vy * PX, vw * PX, vh * PX);
    };
    const tick = Math.floor(state.elapsed * (8 + tempNorm * 10));

    // Ash & ember base bed responding to temperature
    p(64, 117, 44, 6, tempNorm < 0.25 ? "#291212" : "#4d1410");
    for (let i = 0; i < 11; i++) {
      const cx = 64 + i * 4;
      const hot = (i + tick) % 3 === 0;
      const bright = (i + tick) % 4 === 1;
      const baseCoal = tempNorm < 0.22 ? "#6e1c14" : hot ? "#ff6b1a" : "#b82a14";
      p(cx, 118 + (i % 2), 3, 3, baseCoal);
      if (tempNorm > 0.28 && (bright || intensity > 0.65)) {
        const emberTop = isHot ? "#fff6bd" : inSweet ? "#ffe066" : "#ff9e38";
        p(cx + 1, 117 + (i % 2), 2, 2, emberTop);
      }
    }

    // Animated pixel-art fire tongues responding to temperature & stoking
    const flameSpeed = 9 + tempNorm * 8 + (stoking ? 4 : 0);
    const flameLevel = 0.35 + tempNorm * 0.88 + (stoking ? 0.28 : 0);
    const columns = 9;
    for (let i = 0; i < columns; i++) {
      const fx = 66 + i * 4.6;
      const wave = Math.sin(state.elapsed * flameSpeed + i * 1.5);
      const sway = Math.round(wave * (1.1 + tempNorm * 0.9));
      const fh = Math.max(3, Math.min(24, Math.round((5 + ((i * 3) % 5) + wave * 2.1) * flameLevel)));

      // Outer flame tongue shifts deeper crimson when cool, blazing red-orange when hot
      p(Math.round(fx) - 1, 118 - fh, 4, fh, tempNorm < 0.25 ? "#a32215" : "#e8451e");
      if (fh >= 5) {
        p(Math.round(fx + sway), 118 - fh - 2, 2, 3, isHot ? "#ffae38" : "#ff6b1a");
      }
      // Mid fiery orange body
      const midH = Math.max(2, Math.round(fh * 0.72));
      p(Math.round(fx), 118 - midH, 2, midH, tempNorm < 0.2 ? "#d94e1f" : "#ff9924");
      // Golden / white-hot core
      if (tempNorm > 0.24 || stoking) {
        const coreH = Math.max(1, Math.round(fh * 0.45));
        p(Math.round(fx), 118 - coreH, 2, coreH, isHot ? "#fff2a6" : "#ffd866");
      }
      if ((isHot || stoking) && i % 2 === 0 && fh >= 8) {
        p(Math.round(fx), 117 - Math.max(1, Math.round(fh * 0.35)), 1, 2, "#ffffff");
      }
    }

    // Safe Temperature Range Plaque on Furnace Hood (y = 220..238)
    const guardActive = state.phase === "playing" && (state.overheatGuardTimer > 0 || displayTemp >= ord.maxTemp - 2);
    roundRect(ctx, 186, 220, 144, 19, 5, "rgba(18, 13, 17, 0.92)", guardActive ? "#ffbe4d" : "#38d399", 1.3);
    ctx.save();
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = guardActive ? "#ffe08a" : "#86efac";
    ctx.fillText(`SAFE: ${ord.minTemp}–${ord.maxTemp}°C`, 258, 229.5);
    ctx.restore();

    // 5 Keystone Thermal Indicator Runes across furnace lintel (y = 247..256)
    const thresholds = [200, 450, 650, 850, 1050];
    for (let i = 0; i < thresholds.length; i++) {
      const lit = displayTemp >= thresholds[i];
      const rx = 205 + i * 24;
      const ry = 247;
      ctx.fillStyle = "#161014";
      ctx.fillRect(rx - 2, ry - 2, 12, 10);
      if (lit) {
        const pulse = isHot ? 0.65 + 0.35 * Math.sin(state.elapsed * 14 + i) : 1;
        ctx.fillStyle = isHot
          ? `rgba(255, 92, 64, ${pulse})`
          : inSweet
          ? "#38d399"
          : "#ffbe4d";
      } else {
        ctx.fillStyle = "#3a2c31";
      }
      ctx.fillRect(rx, ry, 8, 6);
    }

    // Vertical Furnace Temperature Column Gauge on right stone pillar (x = 328..338, y = 266..370)
    const gx = 328;
    const gy = 266;
    const gw = 10;
    const gh = 104;
    ctx.fillStyle = "#120d11";
    ctx.fillRect(gx - 2, gy - 2, gw + 4, gh + 4);
    ctx.strokeStyle = isScorching ? "#ff5252" : "#5c4237";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gx - 2, gy - 2, gw + 4, gh + 4);

    // Sweet-spot bracket on gauge
    const minY = gy + gh - (ord.maxTemp / 1200) * gh;
    const maxY = gy + gh - (ord.minTemp / 1200) * gh;
    ctx.fillStyle = "rgba(56, 211, 153, 0.28)";
    ctx.fillRect(gx, minY, gw, Math.max(4, maxY - minY));
    ctx.fillStyle = "#38d399";
    ctx.fillRect(gx - 3, minY, 3, 2);
    ctx.fillRect(gx - 3, maxY - 2, 3, 2);

    // Overheat Prevention Cap Bar across gauge at ord.maxTemp
    ctx.fillStyle = guardActive ? "#ffe066" : "#4fc3f7";
    ctx.fillRect(gx - 4, minY - 1, gw + 8, 2.5);

    // Regulated kiln zone ticks on right edge of column gauge (amber floor, cyan ceiling)
    const kilnLowY = Math.round(gy + gh - (kiln.kilnLowTemp / 1200) * gh);
    const kilnHighY = Math.round(gy + gh - (kiln.kilnHighTemp / 1200) * gh);
    ctx.fillStyle = "#ff9e38";
    ctx.fillRect(gx + gw, kilnLowY - 1, 4, 2);
    ctx.fillStyle = "#4fc3f7";
    ctx.fillRect(gx + gw, kilnHighY - 1, 4, 2);

    // Molten fill height
    const fillFrac = Math.max(0, Math.min(1, displayTemp / 1200));
    const fillH = Math.round(fillFrac * gh);
    const fillCol = isHot ? "#ff5252" : inSweet ? "#38d399" : displayTemp > 420 ? "#ff9924" : "#5c85b8";
    ctx.fillStyle = fillCol;
    ctx.fillRect(gx + 2, gy + gh - fillH, gw - 4, fillH);

    // Glowing needle marker
    const markerY = Math.round(gy + gh - fillH);
    ctx.fillStyle = "#fff6cc";
    ctx.fillRect(gx - 3, markerY - 1, gw + 6, 3);

    // Temperature trend arrow (▲ heating / ▼ cooling)
    if (state.phase === "playing" && Math.abs(state.tempVelocity) > 12) {
      ctx.save();
      ctx.font = "800 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = state.tempVelocity > 0 ? "#ffbe4d" : "#7dd3fc";
      ctx.fillText(state.tempVelocity > 0 ? "▲" : "▼", gx + gw * 0.5, gy - 8);
      ctx.restore();
    }

    // Furnace Temperature Readout & Status Pill
    const isCooling = state.phase === "playing" && !stoking && (state.kilnCoolHeld || state.tempVelocity < -8);
    const statusText = isHot
      ? "OVERHEAT"
      : guardActive
      ? "GUARDED"
      : inSweet
      ? "SAFE ZONE"
      : stoking
      ? "HEATING"
      : isCooling
      ? "COOLING"
      : state.phase === "playing"
      ? "LOW HEAT"
      : "WARMING";
    const statusColor = isHot
      ? "#ff6b6b"
      : guardActive
      ? "#ffe08a"
      : inSweet
      ? "#38d399"
      : isCooling
      ? "#7dd3fc"
      : "#ffbe4d";
    roundRect(ctx, 190, 382, 136, 22, 6, "rgba(18, 13, 17, 0.9)", statusColor, 1.5);
    ctx.save();
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = statusColor;
    ctx.fillText(`${Math.round(displayTemp)}°C · ${statusText}`, 258, 393.5);
    ctx.restore();

    const furnaceBadgeLabel = guardActive
      ? "OVERHEAT GUARD!"
      : stoking
      ? "STOKING FIRE!"
      : nearStation === "furnace"
      ? "FURNACE [E / CLICK]"
      : "FURNACE (CLICK/E)";
    drawStationBadge(258, 424, furnaceBadgeLabel, guardActive ? "#ffe08a" : fHovered ? "#ffbe4d" : "#78533b");

    // Ambient pixel-art embers (hearth + workshop air)
    for (const e of state.ambientEmbers) {
      const flicker = 0.55 + 0.45 * Math.sin(state.elapsed * 9 + e.phase);
      const heightFade = e.inAir ? 1 : Math.max(0, Math.min(1, (e.y - 210) / 65));
      ctx.save();
      ctx.globalAlpha = e.alpha * flicker * heightFade * (e.inAir ? 0.85 : 1);
      ctx.fillStyle = e.tone;
      const sx = Math.round(e.x / PX) * PX;
      const sy = Math.round(e.y / PX) * PX;
      ctx.fillRect(sx, sy, e.size, e.size);
      ctx.restore();
    }

    // Pixel-art heat pipe connecting furnace to anvil
    p(108, 115, 24, 5, "#232630");
    p(108, 115, 24, 1, "#4e5566");
    ctx.fillStyle = `rgba(255, 136, 36, ${0.22 + intensity * 0.55})`;
    ctx.fillRect(109 * PX, 116 * PX + 1, 22 * PX, 2 * PX);
  }

  function drawBellows() {
    const b = STATIONS.bellows;
    const squish = state.bellowsSquish * 24;

    ctx.save();
    // Wooden stand
    ctx.fillStyle = "#4d3221";
    ctx.fillRect(b.x + 28, b.y + 115, 16, 48);
    ctx.fillRect(b.x + 112, b.y + 115, 16, 48);

    // Brass nozzle into hearth
    ctx.fillStyle = "#b7853b";
    ctx.beginPath();
    ctx.moveTo(b.x + 145, b.y + 82);
    ctx.lineTo(b.x + 190, b.y + 88);
    ctx.lineTo(b.x + 190, b.y + 98);
    ctx.lineTo(b.x + 145, b.y + 104);
    ctx.closePath();
    ctx.fill();

    // Leather pleated body
    const topY = b.y + 26 + squish;
    const botY = b.y + 116;
    ctx.fillStyle = "#6c392b";
    ctx.strokeStyle = "#3b1d15";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x + 22, topY + 12);
    ctx.lineTo(b.x + 146, b.y + 78);
    ctx.lineTo(b.x + 146, b.y + 108);
    ctx.lineTo(b.x + 22, botY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top & bottom oak paddles
    ctx.strokeStyle = state.bellowsHeld ? "#ff9b42" : "#9c6b3f";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(b.x + 8, topY);
    ctx.lineTo(b.x + 146, b.y + 78);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(b.x + 12, botY + 4);
    ctx.lineTo(b.x + 146, b.y + 108);
    ctx.stroke();

    // Station label
    const nearBellows = state.phase === "playing" && getNearbyStation() === "bellows";
    const bActive = state.bellowsHeld || hoveredStation === "bellows" || nearBellows;
    drawStationBadge(b.x + 85, b.y + 162, nearBellows ? "BELLOWS [F / E]" : "BELLOWS (F)", bActive ? "#ff8c38" : "#6c5d63");
    ctx.restore();
  }

  function drawAnvilAndWorkpiece() {
    // Oak Stump Base
    roundRect(ctx, 405, 392, 100, 68, 8, "#563826", "#352014", 2);
    ctx.fillStyle = "#3e424b";
    ctx.fillRect(405, 412, 100, 8);
    ctx.fillRect(405, 438, 100, 8);

    // Classic Iron Anvil
    ctx.save();
    ctx.fillStyle = "#484d57";
    ctx.strokeStyle = "#6e7685";
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Base foot
    ctx.moveTo(395, 394);
    ctx.lineTo(515, 394);
    ctx.lineTo(498, 376);
    ctx.lineTo(486, 355);
    // Right heel
    ctx.lineTo(534, 355);
    ctx.lineTo(534, 336);
    // Anvil face
    ctx.lineTo(398, 336);
    // Horn
    ctx.quadraticCurveTo(352, 338, 344, 348);
    ctx.quadraticCurveTo(372, 356, 416, 356);
    ctx.lineTo(412, 376);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Glowing Metal Workpiece on Anvil Face
    drawWorkpiece(455, 326);

    // Strike Progress Pips below stump
    const ord = state.order;
    const pipSpacing = 22;
    const startX = 455 - ((ord.strikesRequired - 1) * pipSpacing) / 2;
    for (let i = 0; i < ord.strikesRequired; i++) {
      const done = i < state.strikesDone;
      ctx.beginPath();
      ctx.arc(startX + i * pipSpacing, 476, 6, 0, Math.PI * 2);
      ctx.fillStyle = done ? "#38d399" : "#282228";
      ctx.fill();
      ctx.strokeStyle = done ? "#a7f3d0" : "#5c5059";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const nearAnvil = state.phase === "playing" && getNearbyStation() === "anvil";
    const inSweet = state.temp >= ord.minTemp && state.temp <= ord.maxTemp && state.strikesDone < ord.strikesRequired;
    const anvilAccent = inSweet ? "#38d399" : hoveredStation === "anvil" || nearAnvil ? "#ffbe4d" : "#6c5d63";
    drawStationBadge(455, 504, nearAnvil ? "ANVIL [SPACE / E]" : "ANVIL (SPACE)", anvilAccent);
  }

  function drawWorkpiece(cx, cy) {
    const ord = state.order;
    const progress = state.strikesDone / ord.strikesRequired;
    const { fill, glowAlpha } = getMetalColors(state.temp, ord.baseColor);

    ctx.save();
    ctx.translate(cx, cy);

    // Heat halo around glowing metal
    if (glowAlpha > 0.08) {
      const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 58 + glowAlpha * 30);
      halo.addColorStop(0, `rgba(255, 160, 50, ${glowAlpha * 0.55})`);
      halo.addColorStop(1, "rgba(255, 90, 20, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 86, 0, Math.PI * 2);
      ctx.fill();
    }

    // Squish slightly as hammer strikes progress
    const width = 76 + progress * 20;
    const height = 28 - progress * 8;

    ctx.fillStyle = fill;
    ctx.strokeStyle = glowAlpha > 0.5 ? "#fff1c1" : "#252026";
    ctx.lineWidth = 2;

    if (ord.shape === "gear") {
      // Block morphs into chamfered octagonal gear core
      const r = 24;
      ctx.beginPath();
      const teeth = progress >= 0.5 ? 8 : 4;
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i * Math.PI) / teeth;
        const rad = i % 2 === 0 ? r + progress * 6 : r - 4;
        const px = Math.cos(a) * rad * 1.3;
        const py = Math.sin(a) * rad * 0.68;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (ord.shape === "blade") {
      // Block elongates and tapers to a blade point
      const tip = progress * 24;
      ctx.beginPath();
      ctx.moveTo(-width * 0.5, -height * 0.5);
      ctx.lineTo(width * 0.4, -height * 0.5 + progress * 3);
      ctx.lineTo(width * 0.5 + tip, 0);
      ctx.lineTo(width * 0.4, height * 0.5 - progress * 3);
      ctx.lineTo(-width * 0.5, height * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (ord.shape === "shield") {
      // Curved heater shield blank
      const hw = width * 0.5;
      const hh = height * 0.52;
      ctx.beginPath();
      ctx.moveTo(-hw, -hh);
      ctx.lineTo(hw, -hh);
      ctx.lineTo(hw * (1 - progress * 0.18), hh * 0.35);
      ctx.lineTo(0, hh + progress * 5);
      ctx.lineTo(-hw * (1 - progress * 0.18), hh * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (ord.shape === "keystone") {
      // Tapered architectural keystone
      const topHalf = width * (0.48 + progress * 0.08);
      const botHalf = width * (0.38 - progress * 0.08);
      const hh = height * 0.52;
      ctx.beginPath();
      ctx.moveTo(-topHalf, -hh);
      ctx.lineTo(topHalf, -hh);
      ctx.lineTo(botHalf, hh);
      ctx.lineTo(-botHalf, hh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Classic beveled ingot / block
      const bevel = 4 + progress * 8;
      ctx.beginPath();
      ctx.moveTo(-width * 0.5 + bevel, -height * 0.5);
      ctx.lineTo(width * 0.5 - bevel, -height * 0.5);
      ctx.lineTo(width * 0.5, height * 0.5);
      ctx.lineTo(-width * 0.5, height * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawHammer() {
    // Swings down from raised rest position onto the anvil workpiece when triggered
    const swing = state.hammerAnim; // 1 -> 0
    const restAngle = 0.38;
    const hitAngle = -0.72;
    const t = swing > 0.5 ? (1 - swing) * 2 : swing * 2;
    const angle = swing > 0 ? lerp(restAngle, hitAngle, Math.sin(t * Math.PI * 0.5)) : restAngle;

    ctx.save();
    ctx.translate(532, 248);
    ctx.rotate(angle);

    // Ash handle
    roundRect(ctx, -95, -5, 96, 10, 4, "#8b5a34", "#472c18", 1.5);
    // Steel hammer head
    roundRect(ctx, -112, -22, 34, 42, 5, "#6c7482", "#9aa3b2", 2);
    ctx.restore();
  }

  function drawQuenchBarrel() {
    const q = STATIONS.quench;
    const cx = q.x + q.w * 0.5;
    const ready = state.strikesDone >= state.order.strikesRequired;

    ctx.save();

    if (ready) {
      const pulse = 0.5 + Math.sin(state.elapsed * 6) * 0.35;
      ctx.strokeStyle = `rgba(79, 195, 247, ${pulse})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, q.y + 38, 78, 28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Oak barrel body
    ctx.fillStyle = "#5c3b28";
    ctx.strokeStyle = "#362115";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(q.x + 28, q.y + 35);
    ctx.quadraticCurveTo(q.x + 12, q.y + 98, q.x + 32, q.y + 158);
    ctx.lineTo(q.x + 152, q.y + 158);
    ctx.quadraticCurveTo(q.x + 172, q.y + 98, q.x + 156, q.y + 35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Iron barrel hoops
    ctx.fillStyle = "#414650";
    ctx.fillRect(q.x + 24, q.y + 62, 136, 9);
    ctx.fillRect(q.x + 25, q.y + 125, 134, 9);

    // Water top ellipse
    ctx.fillStyle = "#2b1c14";
    ctx.beginPath();
    ctx.ellipse(cx, q.y + 35, 64, 21, 0, 0, Math.PI * 2);
    ctx.fill();

    const waterGrad = ctx.createRadialGradient(cx - 10, q.y + 32, 6, cx, q.y + 36, 58);
    waterGrad.addColorStop(0, "#6ee2ff");
    waterGrad.addColorStop(1, "#18628a");
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.ellipse(cx, q.y + 36, 57, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active water ripples
    for (const rp of state.waterRipples) {
      ctx.strokeStyle = `rgba(210, 247, 255, ${rp.alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, q.y + 36, rp.r, rp.r * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const nearQuench = state.phase === "playing" && getNearbyStation() === "quench";
    const quenchAccent = ready ? "#4fc3f7" : hoveredStation === "quench" || nearQuench ? "#81e6d9" : "#6c5d63";
    const quenchLabel = ready ? "QUENCH NOW! (Q)" : nearQuench ? "QUENCH [Q / E]" : "QUENCH (Q)";
    drawStationBadge(cx, q.y + 180, quenchLabel, quenchAccent);
    ctx.restore();
  }

  function drawEmberPyrometer() {
    const p = STATIONS.pyrometer;
    const ord = state.order;
    const kiln = getKilnRegulation();
    const nodes = getPyrometerNodes();
    const minScale = 0;
    const maxScale = 1200;
    const startAng = Math.PI * 0.78;
    const endAng = Math.PI * 2.22;
    const spanAng = endAng - startAng;

    const tempToAng = (t) => {
      const clamped = Math.max(minScale, Math.min(maxScale, t));
      return startAng + ((clamped - minScale) / (maxScale - minScale)) * spanAng;
    };

    const dialTemp = state.phase === "start" ? state.needleTemp : state.temp;
    const inZone = dialTemp >= ord.minTemp && dialTemp <= ord.maxTemp;
    const hot = dialTemp > ord.maxTemp;
    const stoking = state.bellowsHeld || state.furnaceStoked || state.furnaceBurst > 0;

    ctx.save();
    // Brass mounting bracket
    ctx.fillStyle = "#6c4e24";
    ctx.fillRect(p.x - 16, p.y + p.r - 8, 32, 36);

    // Brass conduit arms linking the two cinder-hearth regulator nodes to the pyrometer housing
    ctx.lineCap = "round";
    ctx.strokeStyle = "#4d3517";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(p.x - 64, p.y + 52);
    ctx.lineTo(nodes.cinder.x, nodes.cinder.y);
    ctx.moveTo(p.x + 64, p.y + 52);
    ctx.lineTo(nodes.damper.x, nodes.damper.y);
    ctx.stroke();

    ctx.strokeStyle = "#c88d3a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.x - 64, p.y + 52);
    ctx.lineTo(nodes.cinder.x, nodes.cinder.y);
    ctx.moveTo(p.x + 64, p.y + 52);
    ctx.lineTo(nodes.damper.x, nodes.damper.y);
    ctx.stroke();

    // Outer brass bezel
    const bezelGrad = ctx.createLinearGradient(p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r);
    bezelGrad.addColorStop(0, "#e1b464");
    bezelGrad.addColorStop(0.5, "#9c6d2c");
    bezelGrad.addColorStop(1, "#5c3d15");
    ctx.fillStyle = bezelGrad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();

    // Dark dial face
    ctx.fillStyle = "#161317";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r - 11, 0, Math.PI * 2);
    ctx.fill();

    // Recessed inner filament glass chamber
    const chamberR = 46;
    const chamberGrad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, chamberR);
    chamberGrad.addColorStop(0, "#1d1421");
    chamberGrad.addColorStop(0.75, "#110d16");
    chamberGrad.addColorStop(1, "#09070c");
    ctx.fillStyle = chamberGrad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, chamberR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5a4124";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Different coloured glowing filaments inside the pyrometer glass chamber
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, chamberR - 2, 0, Math.PI * 2);
    ctx.clip();

    const drawFilament = (pts, glowCol, coreCol, alpha, pulseSpeed) => {
      const shimmer = 0.78 + 0.22 * Math.sin(state.elapsed * pulseSpeed);
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalAlpha = Math.max(0.18, Math.min(1, alpha * shimmer));

      ctx.strokeStyle = glowCol;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 3) {
        ctx.bezierCurveTo(
          pts[i][0], pts[i][1],
          pts[i + 1][0], pts[i + 1][1],
          pts[i + 2][0], pts[i + 2][1]
        );
      }
      ctx.stroke();

      ctx.strokeStyle = coreCol;
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.restore();
    };

    const cinderPower = 0.35 + state.cinderNode * 0.65;
    const damperPower = 0.35 + state.damperNode * 0.65;
    const waveA = Math.sin(state.elapsed * 4.5) * 3;
    const waveB = Math.cos(state.elapsed * 5.2) * 3;

    // 1. Crimson-Amber Cinder Filament (left intake coil)
    drawFilament(
      [
        [p.x - 38, p.y + 18],
        [p.x - 34, p.y - 12 + waveA],
        [p.x - 16, p.y - 26],
        [p.x, p.y - 6],
        [p.x - 12, p.y + 14 - waveA],
        [p.x - 28, p.y + 4],
        [p.x - 8, p.y + 2],
      ],
      "#ff5722",
      "#ffb347",
      cinderPower,
      7.5
    );

    // 2. Solar Gold Surge Filament (upper crown arc)
    drawFilament(
      [
        [p.x - 28, p.y - 16],
        [p.x - 12, p.y - 38 + waveB],
        [p.x + 12, p.y - 38 - waveB],
        [p.x + 28, p.y - 16],
      ],
      "#ff9800",
      "#fff1a8",
      stoking ? 1 : 0.38 + (dialTemp / 1200) * 0.55,
      10
    );

    // 3. Emerald Sweet-Spot Bridge Filament (central harmonic coil)
    drawFilament(
      [
        [p.x - 34, p.y + 4],
        [p.x - 14, p.y - 14 - waveA],
        [p.x + 14, p.y + 16 + waveA],
        [p.x + 34, p.y + 4],
      ],
      "#10b981",
      "#86efac",
      kiln.zoneAligned || inZone ? 0.96 : 0.32,
      6
    );

    // 4. Cyan & Violet Damper Vent Filaments (right exhaust coil)
    drawFilament(
      [
        [p.x + 38, p.y + 18],
        [p.x + 32, p.y - 10 - waveB],
        [p.x + 14, p.y - 24],
        [p.x + 2, p.y - 4],
      ],
      "#38bdf8",
      "#bae6fd",
      damperPower,
      8.5
    );
    drawFilament(
      [
        [p.x + 34, p.y + 22],
        [p.x + 18, p.y + 28 + waveA],
        [p.x - 16, p.y + 26 - waveA],
        [p.x - 32, p.y + 20],
      ],
      "#a855f7",
      "#e9d5ff",
      kiln.zoneAligned ? 0.88 : 0.42 + state.damperNode * 0.4,
      6.8
    );

    // Traveling glowing charge beads along the filaments
    const beadT1 = (state.elapsed * (0.6 + state.cinderNode * 0.9)) % 1;
    const bx1 = lerp(p.x - 34, p.x, beadT1);
    const by1 = p.y - Math.sin(beadT1 * Math.PI) * 22;
    ctx.fillStyle = "#ffe08a";
    ctx.beginPath();
    ctx.arc(bx1, by1, 2.5, 0, Math.PI * 2);
    ctx.fill();

    const beadT2 = (state.elapsed * (0.6 + state.damperNode * 0.9) + 0.5) % 1;
    const bx2 = lerp(p.x + 34, p.x, beadT2);
    const by2 = p.y - Math.sin(beadT2 * Math.PI) * 20;
    ctx.fillStyle = "#7dd3fc";
    ctx.beginPath();
    ctx.arc(bx2, by2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Central Randomly Generated Target Filament Bulb inside the Pyrometer
    const targetCol = state.filamentMatch.target;
    const targetBulbR = 20;
    const bulbAura = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, targetBulbR + 4);
    bulbAura.addColorStop(0, targetCol.glow);
    bulbAura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.save();
    ctx.globalAlpha = 0.34 + 0.14 * Math.sin(state.elapsed * 5);
    ctx.fillStyle = bulbAura;
    ctx.beginPath();
    ctx.arc(p.x, p.y, targetBulbR + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "rgba(14, 10, 18, 0.9)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, targetBulbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = targetCol.glow;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Prominent coiled target filament inside the central bulb
    const fWave = Math.sin(state.elapsed * 6.5) * 2.5;
    drawFilament(
      [
        [p.x - 14, p.y + 6],
        [p.x - 10, p.y - 14 + fWave],
        [p.x - 2, p.y - 14 - fWave],
        [p.x, p.y - 2],
        [p.x + 2, p.y + 12 + fWave],
        [p.x + 10, p.y - 14 - fWave],
        [p.x + 14, p.y + 6],
      ],
      targetCol.glow,
      targetCol.core,
      1.0,
      8.5
    );

    ctx.restore();

    // Match feedback ring pulse around outer pyrometer bezel
    const fmState = state.filamentMatch;
    if (fmState.feedbackTime > 0 && fmState.feedbackKind) {
      const fbAlpha = Math.min(1, fmState.feedbackTime * 2);
      const fbCol = fmState.feedbackKind === "correct" ? "#38d399" : "#ff5252";
      ctx.save();
      ctx.globalAlpha = fbAlpha * 0.75;
      ctx.strokeStyle = fbCol;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 3 + (1 - fmState.ringPulse) * 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const trackR = p.r - 24;

    // Cold zone arc
    drawDialArc(p.x, p.y, trackR, tempToAng(0), tempToAng(ord.minTemp), "#3b4c63", 12);

    // Sweet Spot Green Zone arc
    drawDialArc(p.x, p.y, trackR, tempToAng(ord.minTemp), tempToAng(ord.maxTemp), "#38d399", 15);

    // Perfect Center Bullseye Gold Highlight
    const midTemp = (ord.minTemp + ord.maxTemp) * 0.5;
    const halfSpan = (ord.maxTemp - ord.minTemp) * 0.5;
    drawDialArc(
      p.x,
      p.y,
      trackR,
      tempToAng(midTemp - halfSpan * 0.42),
      tempToAng(midTemp + halfSpan * 0.42),
      "#ffe066",
      8
    );

    // Overheat Danger Arc
    drawDialArc(p.x, p.y, trackR, tempToAng(ord.maxTemp), tempToAng(maxScale), "#e8453c", 12);

    // Regulated Kiln Zone Band inside main track (r = 65)
    const kilnBandR = p.r - 40;
    const aKilnLow = tempToAng(kiln.kilnLowTemp);
    const aKilnHigh = tempToAng(kiln.kilnHighTemp);
    drawDialArc(
      p.x,
      p.y,
      kilnBandR,
      aKilnLow,
      aKilnHigh,
      kiln.zoneAligned ? "rgba(192, 132, 252, 0.72)" : "rgba(255, 190, 77, 0.48)",
      4.5
    );
    // Lower (Cinder) & Upper (Damper) Kiln Zone endpoint markers
    [
      { ang: aKilnLow, col: "#ff9e38" },
      { ang: aKilnHigh, col: "#4fc3f7" },
    ].forEach((mk) => {
      const mx = p.x + Math.cos(mk.ang) * kilnBandR;
      const my = p.y + Math.sin(mk.ang) * kilnBandR;
      ctx.fillStyle = mk.col;
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#161317";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Major tick marks & labels
    ctx.fillStyle = "#cfc3b6";
    ctx.font = "600 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let t = 0; t <= 1200; t += 200) {
      const a = tempToAng(t);
      const ix = p.x + Math.cos(a) * (p.r - 36);
      const iy = p.y + Math.sin(a) * (p.r - 36);
      const ox = p.x + Math.cos(a) * (p.r - 17);
      const oy = p.y + Math.sin(a) * (p.r - 17);
      ctx.strokeStyle = "#d9cbb8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ox, oy);
      ctx.stroke();

      const lx = p.x + Math.cos(a) * (p.r - 48);
      const ly = p.y + Math.sin(a) * (p.r - 48);
      ctx.fillText(String(t), lx, ly);
    }

    // Pyrometer Title
    ctx.fillStyle = "#d9a95b";
    ctx.font = "700 9px 'Segoe UI', sans-serif";
    ctx.fillText("CINDER PYROMETER", p.x, p.y - 31);

    // Needle
    const nAng = tempToAng(state.needleTemp);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(nAng);
    ctx.fillStyle = "#ff5b37";
    ctx.beginPath();
    ctx.moveTo(-14, -3.5);
    ctx.lineTo(p.r - 22, 0);
    ctx.lineTo(-14, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Brass center cap
    ctx.fillStyle = "#e1b464";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
    ctx.fill();

    // Digital Brass Plaque below center
    roundRect(ctx, p.x - 42, p.y + 34, 84, 24, 5, "#241d22", "#b7853b", 1.5);
    ctx.fillStyle = hot ? "#ff7675" : inZone ? "#38d399" : "#f6ede2";
    ctx.font = "700 13px 'Segoe UI', sans-serif";
    ctx.fillText(`${Math.round(dialTemp)}°C`, p.x, p.y + 47);

    // Kiln Zone Alignment Status Chip
    const kilnBadgeText = kiln.zoneAligned
      ? `KILN TUNED (${kiln.kilnLowTemp}-${kiln.kilnHighTemp}°C)`
      : `KILN ZONE ${kiln.kilnLowTemp}-${kiln.kilnHighTemp}°C`;
    const kilnBadgeCol = kiln.zoneAligned ? "#c084fc" : "#b7853b";
    roundRect(ctx, p.x - 66, p.y + 63, 132, 18, 9, "rgba(18, 13, 20, 0.92)", kilnBadgeCol, 1.3);
    ctx.fillStyle = kiln.zoneAligned ? "#e9d5ff" : "#d6c8bc";
    ctx.font = "700 9.5px 'Segoe UI', sans-serif";
    ctx.fillText(kilnBadgeText, p.x, p.y + 72.5);

    // Two Interactive Regulator Nodes (Cinder Intake & Damper Vent)
    drawPyrometerNode(nodes.cinder, {
      title: "CINDER",
      hotkey: "1/2",
      value: state.cinderNode,
      accent: "#ff9e38",
      core: "#ff5722",
      active: hoveredNode === "cinder" || (draggingNode && draggingNode.which === "cinder"),
    });
    drawPyrometerNode(nodes.damper, {
      title: "DAMPER",
      hotkey: "3/4",
      value: state.damperNode,
      accent: "#4fc3f7",
      core: "#818cf8",
      active: hoveredNode === "damper" || (draggingNode && draggingNode.which === "damper"),
    });

    ctx.restore();
  }

  function drawFilamentMatcher() {
    const m = STATIONS.matcher;
    const fm = state.filamentMatch;
    const swatches = getFilamentSwatches();

    const isCorrectFb = fm.feedbackTime > 0 && fm.feedbackKind === "correct";
    const isWrongFb = fm.feedbackTime > 0 && fm.feedbackKind === "wrong";
    const panelBorder = isCorrectFb ? "#38d399" : isWrongFb ? "#ff5252" : "#b7853b";

    ctx.save();
    // Brass & dark slate housing mounted under the pyrometer pedestal
    roundRect(ctx, m.x, m.y, m.w, m.h, 10, "rgba(20, 15, 22, 0.94)", panelBorder, isCorrectFb || isWrongFb ? 2.2 : 1.5);

    // Header title & streak counter
    ctx.fillStyle = "#e1b464";
    ctx.font = "700 9.5px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const headerLabel = fm.streak > 0 ? `FILAMENTS · x${fm.streak}` : "MATCH FILAMENT";
    ctx.fillText(headerLabel, m.x + m.w * 0.5, m.y + 13);

    // 6 selectable glowing filament colour swatches
    for (const sw of swatches) {
      const hovered = hoveredSwatch === sw.index;
      const isSelected = fm.selectedIndex === sw.index && fm.feedbackTime > 0;
      const shakeX = isSelected && isWrongFb ? Math.sin(state.elapsed * 55) * 3 : 0;
      const sx = sw.x + shakeX;
      const sy = sw.y;

      const borderCol = isSelected && isCorrectFb
        ? "#38d399"
        : isSelected && isWrongFb
        ? "#ff5252"
        : hovered
        ? "#fff0b8"
        : sw.colour.glow;

      const fillCol = isSelected && isCorrectFb
        ? "rgba(22, 58, 45, 0.95)"
        : isSelected && isWrongFb
        ? "rgba(64, 20, 26, 0.95)"
        : hovered
        ? "rgba(38, 30, 44, 0.95)"
        : "rgba(14, 11, 17, 0.95)";

      roundRect(ctx, sx, sy, sw.w, sw.h, 6, fillCol, borderCol, hovered || isSelected ? 2 : 1.4);

      // Glowing mini-filament inside each swatch
      const cx = sx + sw.w * 0.5;
      const cy = sy + sw.h * 0.5 - 1;
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = sw.colour.glow;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy + 5);
      ctx.bezierCurveTo(cx - 5, cy - 10, cx + 5, cy - 10, cx + 9, cy + 5);
      ctx.stroke();

      ctx.strokeStyle = sw.colour.core;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Keybind hint in bottom-right corner
      ctx.fillStyle = "rgba(246, 237, 226, 0.72)";
      ctx.font = "700 8px 'Segoe UI', sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(sw.colour.key, sx + sw.w - 3, sy + sw.h - 5);

      // Visual checkmark or X badge during feedback
      if (isSelected && (isCorrectFb || isWrongFb)) {
        ctx.fillStyle = isCorrectFb ? "#38d399" : "#ff6b6b";
        ctx.font = "900 13px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(isCorrectFb ? "✓" : "✕", cx, cy);
      }
    }

    // Bottom visual feedback / hover status strip
    const stripBg = isCorrectFb
      ? "rgba(18, 52, 38, 0.95)"
      : isWrongFb
      ? "rgba(62, 18, 22, 0.95)"
      : "rgba(14, 11, 16, 0.9)";
    const stripBorder = isCorrectFb ? "#38d399" : isWrongFb ? "#ff5252" : "#4a3a45";
    roundRect(ctx, m.x + 8, m.y + m.h - 24, m.w - 16, 17, 5, stripBg, stripBorder, 1);

    let statusTxt = "CLICK / KEYS 5-0";
    let statusCol = "#bfb1a4";
    if (isCorrectFb) {
      statusTxt = "CORRECT MATCH!";
      statusCol = "#6ee7b7";
    } else if (isWrongFb) {
      statusTxt = "MISMATCH! TRY AGAIN";
      statusCol = "#fca5a5";
    } else if (hoveredSwatch !== null && swatches[hoveredSwatch]) {
      statusTxt = `${swatches[hoveredSwatch].colour.name.toUpperCase()} [${swatches[hoveredSwatch].colour.key}]`;
      statusCol = swatches[hoveredSwatch].colour.core;
    }

    ctx.fillStyle = statusCol;
    ctx.font = "700 9px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(statusTxt, m.x + m.w * 0.5, m.y + m.h - 15.5);

    ctx.restore();
  }

  function drawPyrometerNode(node, opts) {
    const { title, hotkey, value, accent, core, active } = opts;
    const nStart = Math.PI * 0.75;
    const nEnd = Math.PI * 2.25;
    const valAng = nStart + value * (nEnd - nStart);

    ctx.save();
    // Soft aura when active or high
    if (active || value > 0.2) {
      const aura = ctx.createRadialGradient(node.x, node.y, 4, node.x, node.y, node.r + 14);
      aura.addColorStop(0, active ? accent : core);
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalAlpha = active ? 0.42 : 0.18;
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r + 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Outer brass socket
    ctx.fillStyle = "#2b201c";
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = active ? "#fff0b8" : "#b7853b";
    ctx.lineWidth = active ? 2.5 : 1.8;
    ctx.stroke();

    // Node progress arc
    drawDialArc(node.x, node.y, node.r + 1, nStart, nEnd, "#1a141b", 4);
    if (value > 0.01) {
      drawDialArc(node.x, node.y, node.r + 1, nStart, valAng, accent, 4);
    }

    // Inner crystal & brass rotary knob
    ctx.fillStyle = "#161119";
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.r - 4, 0, Math.PI * 2);
    ctx.fill();

    const coreGrad = ctx.createRadialGradient(node.x - 2, node.y - 2, 1, node.x, node.y, node.r - 6);
    coreGrad.addColorStop(0, "#fff4d6");
    coreGrad.addColorStop(0.45, accent);
    coreGrad.addColorStop(1, core);
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.r - 7, 0, Math.PI * 2);
    ctx.fill();

    // Rotary pointer notch
    const px = node.x + Math.cos(valAng) * (node.r - 3);
    const py = node.y + Math.sin(valAng) * (node.r - 3);
    ctx.strokeStyle = "#fff6cc";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(node.x, node.y);
    ctx.lineTo(px, py);
    ctx.stroke();

    // Node readout pill below pod
    const pct = Math.round(value * 100);
    const label = active ? `${title} ${pct}% [${hotkey}]` : `${title} ${pct}%`;
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    const w = ctx.measureText(label).width + 14;
    roundRect(ctx, node.x - w * 0.5, node.y + node.r + 7, w, 18, 9, "rgba(18, 14, 20, 0.92)", active ? accent : "#6b543a", 1.4);
    ctx.fillStyle = "#f6ede2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, node.x, node.y + node.r + 16.5);

    ctx.restore();
  }

  function drawDialArc(cx, cy, r, a0, a1, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();
  }

  function drawStationBadge(cx, cy, label, accent) {
    ctx.save();
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    const w = ctx.measureText(label).width + 20;
    roundRect(ctx, cx - w * 0.5, cy - 11, w, 22, 11, "rgba(18, 14, 18, 0.88)", accent, 1.5);
    ctx.fillStyle = "#f6ede2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, cx, cy + 0.5);
    ctx.restore();
  }

  // Simple 14x17 Pixel-Art Blacksmith Player Sprite
  const BLACKSMITH_PALETTE = {
    O: "#140d11",
    H: "#36201a",
    G: "#d49a45",
    L: "#ffe08a",
    S: "#f0b384",
    s: "#cc865c",
    E: "#1f1419",
    R: "#b83527",
    r: "#e05336",
    A: "#5a3723",
    a: "#7c4d30",
    B: "#282228",
    b: "#4a424d",
  };

  const BLACKSMITH_UPPER = [
    "....OOOOOO....",
    "...OHHHHHHO...",
    "..OHHHGGHHHO..",
    "..OHGGLGGLGO..",
    "..OHSSSSSSHO..",
    "...OSSESSEO...",
    "...OSSSSssO...",
    "..OORRRRRROO..",
    ".ORrOAAAAOrRO.",
    ".OSSOaAAaOSSO.",
    ".OBBOAGGGABBO.",
    "...OAAAAAAO...",
    "...OAAaaAAO...",
    "...OAAAAAAO...",
  ];

  const BLACKSMITH_LEGS = [
    ["...OBBOOBBO...", "...OBbOOBbO...", "...OOOO.OOOO.."],
    ["..OBBO..OBBO..", "..OBbO..OBbO..", "..OOOO..OOOO.."],
    ["....OBBOOBBO..", "....OBbOOBbO..", "....OOOOOOOO.."],
  ];

  function drawBlacksmith() {
    const p = state.player;
    const sx = Math.round(p.x / PX) * PX;
    const sy = Math.round(p.y / PX) * PX;

    const legIdx = p.moving ? (Math.floor(p.walkTimer) % 2 === 0 ? 1 : 2) : 0;
    const bob = p.moving && Math.floor(p.walkTimer) % 2 === 1 ? -PX : 0;
    const rows = BLACKSMITH_UPPER.concat(BLACKSMITH_LEGS[legIdx]);

    ctx.save();
    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle warm furnace rim aura under feet
    if (sx < 560) {
      ctx.fillStyle = "rgba(255, 136, 40, 0.16)";
      ctx.beginPath();
      ctx.ellipse(sx, sy, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw sprite anchored at bottom-center (sx, sy)
    ctx.translate(sx, sy + bob);
    if (p.facing < 0) ctx.scale(-1, 1);

    const spriteW = 14 * PX;
    const spriteH = rows.length * PX;
    const ox = -Math.floor(spriteW * 0.5);
    const oy = -spriteH;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ".") continue;
        ctx.fillStyle = BLACKSMITH_PALETTE[ch];
        ctx.fillRect(ox + c * PX, oy + r * PX, PX, PX);
      }
    }

    // Hand-held pixel forging hammer
    const swingOff = state.hammerAnim > 0.35 ? 1 : 0;
    const hx = ox + 12 * PX;
    const hy = oy + (7 + swingOff * 2) * PX;
    ctx.fillStyle = "#140d11";
    ctx.fillRect(hx - PX, hy - PX, PX * 4, PX * 6);
    ctx.fillStyle = "#7c4c2b";
    ctx.fillRect(hx, hy, PX, PX * 4);
    ctx.fillStyle = "#8f99a8";
    ctx.fillRect(hx - PX, hy - PX, PX * 3, PX * 2);
    ctx.fillStyle = "#c9d2e0";
    ctx.fillRect(hx - PX, hy - PX, PX * 2, PX);

    ctx.restore();
  }

  function drawParticlesAndTexts() {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = p.kind === "steam" ? alpha * 0.45 : alpha;
      ctx.fillStyle = p.color;
      if (p.kind === "spark") {
        // Crisp pixel-art spark block
        const sx = Math.round(p.x / PX) * PX;
        const sy = Math.round(p.y / PX) * PX;
        const sz = p.size > 3.2 ? PX * 2 : PX;
        ctx.fillRect(sx, sy, sz, sz);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 16px 'Segoe UI', sans-serif";
    for (const ft of state.floatingTexts) {
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r, fill, stroke, lineWidth = 1) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lineWidth;
      c.stroke();
    }
  }

  // Input Bindings: Canvas Pointer, Bottom Buttons, Keyboard
  let activePointerStation = null;
  let hoveredStation = null;
  let hoveredNode = null;
  let hoveredSwatch = null;
  let draggingNode = null;
  let eHeldStation = null;

  function getSwatchAtPoint(pt) {
    const swatches = getFilamentSwatches();
    for (const sw of swatches) {
      if (pointInRect(pt, sw)) return sw.index;
    }
    return null;
  }

  function getNodeAtPoint(pt) {
    const nodes = getPyrometerNodes();
    for (const key of ["cinder", "damper"]) {
      const n = nodes[key];
      if (Math.hypot(pt.x - n.x, pt.y - n.y) <= n.hitR) {
        return key;
      }
    }
    return null;
  }

  function getStationAtPoint(pt) {
    if (pointInRect(pt, STATIONS.bellows)) return "bellows";
    if (pointInRect(pt, STATIONS.furnace)) return "furnace";
    if (pointInRect(pt, STATIONS.anvil)) return "anvil";
    if (pointInRect(pt, STATIONS.quench)) return "quench";
    return null;
  }

  canvas.addEventListener("pointermove", (e) => {
    if (state.phase !== "playing") {
      hoveredStation = null;
      hoveredNode = null;
      hoveredSwatch = null;
      draggingNode = null;
      canvas.style.cursor = "default";
      return;
    }
    const pt = clientToWorld(e.clientX, e.clientY);
    if (draggingNode) {
      const dx = pt.x - draggingNode.startX;
      const dy = draggingNode.startY - pt.y;
      if (Math.hypot(dx, dy) > 4) {
        draggingNode.moved = true;
      }
      const nextVal = draggingNode.startVal + dy * 0.0085 + dx * 0.0045;
      setPyrometerNode(draggingNode.which, nextVal);
      canvas.style.cursor = "ns-resize";
      return;
    }

    hoveredNode = getNodeAtPoint(pt);
    hoveredSwatch = hoveredNode ? null : getSwatchAtPoint(pt);
    hoveredStation = hoveredNode || hoveredSwatch !== null ? null : getStationAtPoint(pt);
    canvas.style.cursor = hoveredNode || hoveredSwatch !== null || hoveredStation ? "pointer" : "default";
  });

  canvas.addEventListener("pointerleave", () => {
    hoveredStation = null;
    hoveredSwatch = null;
    if (!draggingNode) {
      hoveredNode = null;
      canvas.style.cursor = "default";
    }
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (state.phase !== "playing") return;
    canvas.setPointerCapture(e.pointerId);
    const pt = clientToWorld(e.clientX, e.clientY);
    const nodeKey = getNodeAtPoint(pt);
    if (nodeKey) {
      draggingNode = {
        which: nodeKey,
        startX: pt.x,
        startY: pt.y,
        startVal: nodeKey === "cinder" ? state.cinderNode : state.damperNode,
        moved: false,
      };
      hoveredNode = nodeKey;
      canvas.style.cursor = "ns-resize";
      return;
    }

    const swIdx = getSwatchAtPoint(pt);
    if (swIdx !== null) {
      hoveredSwatch = swIdx;
      selectFilamentColour(swIdx);
      return;
    }

    const station = getStationAtPoint(pt);

    if (station === "bellows") {
      activePointerStation = "bellows";
      setBellowsHeld(true);
    } else if (station === "furnace") {
      activePointerStation = "furnace";
      setFurnaceStoked(true);
    } else if (station === "anvil") {
      activePointerStation = "anvil";
      triggerHammer();
    } else if (station === "quench") {
      activePointerStation = "quench";
      triggerQuench();
    }
  });

  const releaseCanvasPointer = () => {
    if (draggingNode) {
      if (!draggingNode.moved) {
        const cur = draggingNode.which === "cinder" ? state.cinderNode : state.damperNode;
        const stepped = Math.round(cur * 4) / 4 + 0.25;
        setPyrometerNode(draggingNode.which, stepped > 1.01 ? 0 : Math.min(1, stepped));
      }
      draggingNode = null;
      canvas.style.cursor = hoveredNode || hoveredStation ? "pointer" : "default";
    }
    if (activePointerStation === "bellows") {
      setBellowsHeld(false);
    } else if (activePointerStation === "furnace") {
      setFurnaceStoked(false);
    }
    activePointerStation = null;
  };
  canvas.addEventListener("pointerup", releaseCanvasPointer);
  canvas.addEventListener("pointercancel", releaseCanvasPointer);

  // Tactile control deck & kiln stepper buttons
  btnBellows.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    setBellowsHeld(true);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => {
    btnBellows.addEventListener(ev, () => setBellowsHeld(false));
  });

  btnKilnHeat.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    setKilnHeatHeld(true);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => {
    btnKilnHeat.addEventListener(ev, () => setKilnHeatHeld(false));
  });

  btnKilnCool.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    setKilnCoolHeld(true);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => {
    btnKilnCool.addEventListener(ev, () => setKilnCoolHeld(false));
  });

  btnHammer.addEventListener("click", () => triggerHammer());
  btnQuench.addEventListener("click", () => triggerQuench());

  // Header action buttons
  btnSound.addEventListener("click", () => {
    sfx.enabled = !sfx.enabled;
    btnSound.textContent = sfx.enabled ? "🔊" : "🔇";
  });
  btnHelp.addEventListener("click", openHelp);
  btnRestart.addEventListener("click", () => {
    startGame(state.mode === "zen" ? "zen" : "shift");
  });

  // Keyboard Controls (WASD + Arrow keys for movement; F / Space / Q / E for stations)
  window.addEventListener("keydown", (e) => {
    if (e.key === "m" || e.key === "M") {
      sfx.enabled = !sfx.enabled;
      btnSound.textContent = sfx.enabled ? "🔊" : "🔇";
      return;
    }
    if (e.key === "h" || e.key === "H") {
      openHelp();
      return;
    }
    if (e.key === "Escape" && state.phase === "help") {
      closeHelp();
      return;
    }

    if (state.phase !== "playing") return;

    const k = e.key.toLowerCase();
    if (k === "w" || k === "a" || k === "s" || k === "d" || k === "arrowup" || k === "arrowdown" || k === "arrowleft" || k === "arrowright") {
      e.preventDefault();
      state.heldKeys.add(k);
      return;
    }

    if (k === "1") {
      e.preventDefault();
      setPyrometerNode("cinder", state.cinderNode - 0.15);
      return;
    } else if (k === "2") {
      e.preventDefault();
      setPyrometerNode("cinder", state.cinderNode + 0.15);
      return;
    } else if (k === "3") {
      e.preventDefault();
      setPyrometerNode("damper", state.damperNode - 0.15);
      return;
    } else if (k === "4") {
      e.preventDefault();
      setPyrometerNode("damper", state.damperNode + 0.15);
      return;
    } else if (k === "5" || k === "6" || k === "7" || k === "8" || k === "9" || k === "0") {
      e.preventDefault();
      if (!e.repeat) {
        const keyMap = { "5": 0, "6": 1, "7": 2, "8": 3, "9": 4, "0": 5 };
        selectFilamentColour(keyMap[k]);
      }
      return;
    }

    if (k === "-" || k === "_" || k === "v") {
      e.preventDefault();
      if (!e.repeat) setKilnCoolHeld(true);
      return;
    } else if (k === "=" || k === "+") {
      e.preventDefault();
      if (!e.repeat) setKilnHeatHeld(true);
      return;
    }

    if (k === "f") {
      e.preventDefault();
      if (!e.repeat) setBellowsHeld(true);
    } else if (e.code === "Space" || e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) triggerHammer();
    } else if (k === "q") {
      e.preventDefault();
      if (!e.repeat) triggerQuench();
    } else if (k === "e") {
      e.preventDefault();
      if (!e.repeat) {
        const near = getNearbyStation();
        if (near === "bellows") {
          eHeldStation = "bellows";
          setBellowsHeld(true);
        } else if (near === "furnace") {
          eHeldStation = "furnace";
          setFurnaceStoked(true);
        } else if (near === "anvil") {
          triggerHammer();
        } else if (near === "quench") {
          triggerQuench();
        }
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    state.heldKeys.delete(k);
    if (k === "f" || (k === "e" && eHeldStation === "bellows")) {
      setBellowsHeld(false);
    }
    if (k === "e" && eHeldStation === "furnace") {
      setFurnaceStoked(false);
    }
    if (k === "-" || k === "_" || k === "v") {
      setKilnCoolHeld(false);
    }
    if (k === "=" || k === "+") {
      setKilnHeatHeld(false);
    }
    if (k === "e") {
      eHeldStation = null;
    }
  });

  window.addEventListener("blur", () => {
    state.heldKeys.clear();
    eHeldStation = null;
    draggingNode = null;
    setBellowsHeld(false);
    setFurnaceStoked(false);
    setKilnHeatHeld(false);
    setKilnCoolHeld(false);
  });
  window.addEventListener("resize", resizeCanvas);
  if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
    new ResizeObserver(resizeCanvas).observe(canvas.parentElement);
  }

  // Main Animation Loop
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - state.lastTime) / 1000));
    state.lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Boot
  bestScoreDisplay.textContent = String(state.bestScore);
  resizeCanvas();
  rollNextFilamentColour(true);
  pickNextOrder(true);
  requestAnimationFrame(loop);
})();
