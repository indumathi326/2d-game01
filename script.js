(() => {
  "use strict";

  // Logical workshop coordinate space (16:9)
  const WORLD_W = 960;
  const WORLD_H = 540;

  const STORAGE_KEY = "ember_pyrometer_best_score_v1";

  // Station hitboxes in logical coordinates
  const STATIONS = {
    bellows: { x: 42, y: 265, w: 185, h: 175 },
    anvil: { x: 330, y: 245, w: 255, h: 215 },
    quench: { x: 730, y: 295, w: 185, h: 185 },
    pyrometer: { x: 700, y: 155, r: 105 },
  };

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
  const orderTargetTemp = document.getElementById("order-target-temp");
  const orderStrikes = document.getElementById("order-strikes");
  const qualityFill = document.getElementById("quality-fill");
  const coachPill = document.getElementById("coach-pill");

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
  }

  const sfx = new SoundEngine();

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
    hammerAnim: 0, // 0..1 swing timer
    quenchAnim: 0,
    shakeTime: 0,
    shakeMag: 0,

    particles: [],
    floatingTexts: [],
    ambientEmbers: [],
    waterRipples: [],
    lastTime: performance.now(),
    elapsed: 0,
  };

  // Seed ambient rising embers
  for (let i = 0; i < 22; i++) {
    state.ambientEmbers.push({
      x: 205 + Math.random() * 105,
      y: 250 + Math.random() * 115,
      vy: 16 + Math.random() * 28,
      size: 1.5 + Math.random() * 2.5,
      alpha: 0.3 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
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
    btnBellows.classList.remove("is-active");
    overlayHelp.classList.add("active");
  }

  function closeHelp() {
    overlayHelp.classList.remove("active");
    state.phase = state.previousPhase || "start";
  }

  function endShift() {
    state.phase = "gameover";
    state.bellowsHeld = false;
    btnBellows.classList.remove("is-active");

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

    // Ambient embers
    for (const e of state.ambientEmbers) {
      e.y -= e.vy * dt * (0.7 + state.hearthHeat * 0.9);
      e.x += Math.sin(state.elapsed * 2.2 + e.phase) * 14 * dt;
      if (e.y < 140) {
        e.y = 350 + Math.random() * 35;
        e.x = 200 + Math.random() * 110;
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

    if (state.phase !== "playing") {
      // Gentle idle needle drift on start screen
      state.needleTemp += (state.temp - state.needleTemp) * Math.min(1, dt * 8);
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

    // Bellows & thermal physics
    if (state.bellowsHeld) {
      state.bellowsSquish = Math.min(1, state.bellowsSquish + dt * 7);
      state.hearthHeat = Math.min(1, state.hearthHeat + dt * 2.4);
      state.temp = Math.min(1200, state.temp + ord.heatRate * dt);
      state.bellowsCooldown -= dt;
      if (state.bellowsCooldown <= 0) {
        state.bellowsCooldown = 0.28;
        sfx.playBellows();
      }
      if (Math.random() < 0.35) {
        spawnSparks(250 + Math.random() * 40, 340, 1, "#ffbe4d", "#ff6b2b");
      }
    } else {
      state.bellowsSquish = Math.max(0, state.bellowsSquish - dt * 5);
      state.hearthHeat = Math.max(0.22, state.hearthHeat - dt * 0.7);
      const excess = Math.max(0, state.temp - 25);
      state.temp = Math.max(25, state.temp - excess * ord.coolRate * dt);
    }

    // Overheat scorching penalty above danger threshold
    if (state.temp > ord.maxTemp + 75) {
      state.quality = Math.max(0, state.quality - 11 * dt);
      if (Math.random() < 0.18) {
        spawnSparks(455 + (Math.random() - 0.5) * 40, 330, 1, "#ff4d4d", "#ff9e40");
      }
      if (state.quality <= 0) {
        handleBlockCracked();
      }
    }

    // Smooth needle spring
    state.needleTemp += (state.temp - state.needleTemp) * Math.min(1, dt * 12);

    updateHUD();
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
    orderTargetTemp.textContent = `${ord.minTemp}°C – ${ord.maxTemp}°C`;
    orderStrikes.textContent = `${state.strikesDone} / ${ord.strikesRequired}`;
    qualityFill.style.width = `${Math.max(0, Math.round(state.quality))}%`;

    const readyToQuench = state.strikesDone >= ord.strikesRequired;
    const inSweetSpot = state.temp >= ord.minTemp && state.temp <= ord.maxTemp;
    const isOverheated = state.temp > ord.maxTemp;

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
      orderHint.textContent = `Sweet spot reached! Strike ${ord.strikesRequired - state.strikesDone} more time(s).`;
      coachPill.className = "coach-pill sweet";
      coachPill.innerHTML = `<strong>In Sweet Spot (${Math.round(state.temp)}°C)!</strong> Tap <strong>Hammer</strong> (<code>Space</code>)!`;
    } else {
      quenchBtnTitle.textContent = "Quench (-200°C)";
      quenchBtnSub.textContent = "Cool · Q";
      orderHint.textContent = `Heat into ${ord.minTemp}°C – ${ord.maxTemp}°C before hammering.`;
      coachPill.className = "coach-pill";
      coachPill.innerHTML = `Hold <strong>Bellows</strong> (<code>W</code>) to reach <strong>${ord.minTemp}°C+</strong>`;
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
    drawHammer();
    drawParticlesAndTexts();

    ctx.restore();
  }

  function drawWorkshopWallBackdrop(w, h) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#1c171b");
    grad.addColorStop(0.65, "#261d21");
    grad.addColorStop(1, "#171215");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle stone masonry lines across full viewport
    ctx.strokeStyle = "rgba(255, 220, 190, 0.035)";
    ctx.lineWidth = 1;
    const brickH = 38;
    const brickW = 84;
    for (let row = 0; row * brickH < h; row++) {
      const y = row * brickH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      const offset = (row % 2) * (brickW * 0.5);
      for (let x = offset; x < w; x += brickW) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + brickH);
        ctx.stroke();
      }
    }
  }

  function drawFloorAndBench() {
    // Timber ceiling beam & hanging tools
    ctx.fillStyle = "#2b1f1a";
    ctx.fillRect(0, 0, WORLD_W, 28);
    ctx.fillStyle = "#19110e";
    ctx.fillRect(0, 28, WORLD_W, 4);

    // Hanging tongs silhouette on wall
    ctx.save();
    ctx.strokeStyle = "#4d444b";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(510, 62);
    ctx.lineTo(500, 128);
    ctx.moveTo(516, 62);
    ctx.lineTo(526, 128);
    ctx.stroke();
    ctx.restore();

    // Stone floor
    const floorGrad = ctx.createLinearGradient(0, 415, 0, WORLD_H);
    floorGrad.addColorStop(0, "#292225");
    floorGrad.addColorStop(1, "#141013");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 415, WORLD_W, WORLD_H - 415);

    ctx.fillStyle = "rgba(255, 165, 80, 0.08)";
    ctx.fillRect(0, 415, WORLD_W, 3);
  }

  function drawHearthAndFire() {
    // Warm hearth radial glow
    const glowRadius = 210 + state.hearthHeat * 110 + Math.sin(state.elapsed * 9) * 8;
    const glow = ctx.createRadialGradient(255, 330, 18, 255, 330, glowRadius);
    glow.addColorStop(0, `rgba(255, 145, 45, ${0.35 + state.hearthHeat * 0.35})`);
    glow.addColorStop(0.55, "rgba(220, 75, 20, 0.14)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(20, 110, 500, 380);

    // Brick Chimney Hood
    ctx.fillStyle = "#362b2c";
    ctx.beginPath();
    ctx.moveTo(195, 28);
    ctx.lineTo(318, 28);
    ctx.lineTo(342, 240);
    ctx.lineTo(170, 240);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#4d3e3f";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Stone Forge Base
    roundRect(ctx, 165, 240, 185, 185, 10, "#3b2f31", "#574648", 2);

    // Fire Arch Pit
    ctx.fillStyle = "#171113";
    ctx.beginPath();
    ctx.roundRect(188, 268, 138, 100, [48, 48, 10, 10]);
    ctx.fill();

    // Glowing coal bed
    const flicker = Math.sin(state.elapsed * 14) * 0.08 + state.hearthHeat * 0.55;
    for (let i = 0; i < 7; i++) {
      const cx = 206 + i * 17;
      const cy = 352 + (i % 2) * 5;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255, 115, 30, ${0.65 + flicker})` : `rgba(255, 195, 65, ${0.55 + flicker})`;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated Flames
    const flameScale = 0.65 + state.hearthHeat * 0.75;
    for (let i = 0; i < 5; i++) {
      const fx = 212 + i * 22;
      const sway = Math.sin(state.elapsed * 11 + i * 1.4) * 6;
      const fh = (36 + (i % 2) * 14) * flameScale;

      ctx.fillStyle = i % 2 === 0 ? "rgba(255, 110, 28, 0.88)" : "rgba(255, 200, 72, 0.9)";
      ctx.beginPath();
      ctx.moveTo(fx - 13, 354);
      ctx.quadraticCurveTo(fx - 8 + sway, 354 - fh * 0.6, fx + sway, 354 - fh);
      ctx.quadraticCurveTo(fx + 10 + sway, 354 - fh * 0.55, fx + 13, 354);
      ctx.closePath();
      ctx.fill();
    }

    // Ambient rising embers inside hearth
    for (const e of state.ambientEmbers) {
      ctx.fillStyle = `rgba(255, 190, 70, ${e.alpha})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Heat Pipe connecting hearth to anvil block
    ctx.fillStyle = "#2b2427";
    ctx.fillRect(324, 344, 72, 16);
    ctx.fillStyle = `rgba(255, 120, 35, ${0.22 + state.hearthHeat * 0.4})`;
    ctx.fillRect(326, 348, 68, 8);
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
    const bActive = state.bellowsHeld || hoveredStation === "bellows";
    drawStationBadge(b.x + 85, b.y + 162, "BELLOWS (W)", bActive ? "#ff8c38" : "#6c5d63");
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

    const inSweet = state.temp >= ord.minTemp && state.temp <= ord.maxTemp && state.strikesDone < ord.strikesRequired;
    const anvilAccent = inSweet ? "#38d399" : hoveredStation === "anvil" ? "#ffbe4d" : "#6c5d63";
    drawStationBadge(455, 504, "ANVIL (SPACE)", anvilAccent);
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

    const quenchAccent = ready ? "#4fc3f7" : hoveredStation === "quench" ? "#81e6d9" : "#6c5d63";
    drawStationBadge(cx, q.y + 180, ready ? "QUENCH NOW! (Q)" : "QUENCH (Q)", quenchAccent);
    ctx.restore();
  }

  function drawEmberPyrometer() {
    const p = STATIONS.pyrometer;
    const ord = state.order;
    const minScale = 0;
    const maxScale = 1200;
    const startAng = Math.PI * 0.78;
    const endAng = Math.PI * 2.22;
    const spanAng = endAng - startAng;

    const tempToAng = (t) => {
      const clamped = Math.max(minScale, Math.min(maxScale, t));
      return startAng + ((clamped - minScale) / (maxScale - minScale)) * spanAng;
    };

    ctx.save();
    // Brass mounting bracket
    ctx.fillStyle = "#6c4e24";
    ctx.fillRect(p.x - 16, p.y + p.r - 8, 32, 36);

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
    ctx.fillStyle = "#b7853b";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.fillText("EMBER PYROMETER", p.x, p.y - 24);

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
    ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    ctx.fill();

    // Digital Brass Plaque below center
    roundRect(ctx, p.x - 42, p.y + 34, 84, 24, 5, "#241d22", "#b7853b", 1.5);
    const inZone = state.temp >= ord.minTemp && state.temp <= ord.maxTemp;
    const hot = state.temp > ord.maxTemp;
    ctx.fillStyle = hot ? "#ff7675" : inZone ? "#38d399" : "#f6ede2";
    ctx.font = "700 13px 'Segoe UI', sans-serif";
    ctx.fillText(`${Math.round(state.temp)}°C`, p.x, p.y + 47);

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

  function drawParticlesAndTexts() {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = p.kind === "steam" ? alpha * 0.45 : alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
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

  function getStationAtPoint(pt) {
    if (pointInRect(pt, STATIONS.bellows)) return "bellows";
    if (pointInRect(pt, STATIONS.anvil)) return "anvil";
    if (pointInRect(pt, STATIONS.quench)) return "quench";
    return null;
  }

  canvas.addEventListener("pointermove", (e) => {
    if (state.phase !== "playing") {
      hoveredStation = null;
      canvas.style.cursor = "default";
      return;
    }
    const pt = clientToWorld(e.clientX, e.clientY);
    hoveredStation = getStationAtPoint(pt);
    canvas.style.cursor = hoveredStation ? "pointer" : "default";
  });

  canvas.addEventListener("pointerleave", () => {
    hoveredStation = null;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (state.phase !== "playing") return;
    canvas.setPointerCapture(e.pointerId);
    const pt = clientToWorld(e.clientX, e.clientY);
    const station = getStationAtPoint(pt);

    if (station === "bellows") {
      activePointerStation = "bellows";
      setBellowsHeld(true);
    } else if (station === "anvil") {
      activePointerStation = "anvil";
      triggerHammer();
    } else if (station === "quench") {
      activePointerStation = "quench";
      triggerQuench();
    }
  });

  const releaseCanvasPointer = () => {
    if (activePointerStation === "bellows") {
      setBellowsHeld(false);
    }
    activePointerStation = null;
  };
  canvas.addEventListener("pointerup", releaseCanvasPointer);
  canvas.addEventListener("pointercancel", releaseCanvasPointer);

  // Tactile control deck buttons
  btnBellows.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    setBellowsHeld(true);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => {
    btnBellows.addEventListener(ev, () => setBellowsHeld(false));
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

  // Keyboard Controls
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

    if (e.key === "w" || e.key === "W" || e.key === "ArrowUp" || e.key === "f" || e.key === "F") {
      e.preventDefault();
      if (!e.repeat) setBellowsHeld(true);
    } else if (e.code === "Space" || e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) triggerHammer();
    } else if (e.key === "q" || e.key === "Q" || e.key === "e" || e.key === "E") {
      e.preventDefault();
      if (!e.repeat) triggerQuench();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "w" || e.key === "W" || e.key === "ArrowUp" || e.key === "f" || e.key === "F") {
      setBellowsHeld(false);
    }
  });

  window.addEventListener("blur", () => setBellowsHeld(false));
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
  pickNextOrder(true);
  requestAnimationFrame(loop);
})();
