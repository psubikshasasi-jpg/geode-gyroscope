(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const hud = document.getElementById('hud');
  const titleScreen = document.getElementById('title-screen');
  const pauseScreen = document.getElementById('pause-screen');
  const victoryScreen = document.getElementById('victory-screen');
  const gameoverScreen = document.getElementById('gameover-screen');

  const levelEl = document.getElementById('level-val');
  const scoreEl = document.getElementById('score-val');
  const timerEl = document.getElementById('timer-val');
  const comboEl = document.getElementById('combo-val');
  const bestEl = document.getElementById('best-val');
  const heartsEl = document.getElementById('core-hearts').children;
  const balanceBar = document.getElementById('balance-bar');
  const resonanceBar = document.getElementById('resonance-bar');
  const finalScoreEl = document.getElementById('final-score');
  const finalBestEl = document.getElementById('final-best');
  const victoryScoreEl = document.getElementById('victory-score');
  const victoryNextLvlEl = document.getElementById('victory-next-lvl');
  const nextLevelBtn = document.getElementById('next-level-btn');
  const victoryRestartBtn = document.getElementById('victory-restart-btn');
  const victoryMenuBtn = document.getElementById('victory-menu-btn');
  const gameoverMenuBtn = document.getElementById('gameover-menu-btn');

  const startBtn = document.getElementById('start-btn');
  const mainMenuPanel = document.getElementById('main-menu-panel');
  const levelSelectPanel = document.getElementById('level-select-panel');
  const instructionsPanel = document.getElementById('instructions-panel');
  const levelSelectBtn = document.getElementById('level-select-btn');
  const instructionsBtn = document.getElementById('instructions-btn');
  const levelBackBtn = document.getElementById('level-back-btn');
  const instructionsBackBtn = document.getElementById('instructions-back-btn');
  const levelPickBtns = document.querySelectorAll('.level-pick-btn');
  const resumeBtn = document.getElementById('resume-btn');
  const restartPauseBtn = document.getElementById('restart-pause-btn');
  const retryBtn = document.getElementById('retry-btn');
  const muteBtn = document.getElementById('mute-btn');
  const pauseBtn = document.getElementById('pause-btn');

  const sound = new window.SoundEngine();

  // Logical coordinate system (800x800 centered at 400,400)
  const SIZE = 800;
  const CX = SIZE / 2;
  const CY = SIZE / 2;
  const RING_RADII = [115, 195, 275];
  const CORE_RADIUS = 44;
  const OUTER_WALL = 365;

  // Game State
  let state = 'TITLE'; // TITLE, PLAYING, PAUSED, GAMEOVER
  let score = 0;
  let highScore = Number(localStorage.getItem('geode_gyro_best') || 0);
  let combo = 1;
  let comboTimer = 0;
  let coreHp = 3;
  let resonance = 0; // 0..100
  let shakeTime = 0;
  let shakeMag = 0;
  let elapsed = 0;

  // Player Gyroscope (Outer & Inner rings respond independently)
  let angle = -Math.PI / 2;
  let targetAngle = -Math.PI / 2;
  let angularVelocity = 0;

  let innerAngle = 0;
  let innerTargetAngle = 0;
  let innerVelocity = 0;

  let precessionAngle = 0;
  let precessionTilt = 0;
  let platformBalance = 100; // 0..100%
  let joltTimer = 7.0;
  let overTiltTimer = 0;
  let stabilityRewardTimer = 0;
  let victoryStableTimer = 0;

  // Level 1 Tutorial & Level 2 Bumper-Wall Challenge State
  let level = 1; // 1 = Tutorial, 2 = Bumper-Wall Challenge, 3+ = Endless Arcade
  let tutorialStep = 0; // 0: rotate & catch 3 crystals, 1: hold balance > 65%, 2: complete
  let tutorialCatches = 0;
  let tutorialBalanceTime = 0;
  let tutorialBannerTimer = 0;
  let challengeRebounds = 0;

  let targetRingIdx = 1;
  let currentRadius = RING_RADII[1];
  let ringRotations = [0, 0, 0];

  // Entities
  let items = []; // crystals & hazards
  let particles = [];
  let popups = [];
  let shockwaves = [];
  let spawnTimer = 0;

  // Underground Geode Environment
  const caveCrystals = [];
  const caveSpores = [];
  const caveVeins = [];
  const platforms = [];
  const bumpers = [];

  function initBumpers(lvl = 1) {
    bumpers.length = 0;
    // Complicated multi-layered angled bumper-wall arrangements
    platforms.forEach((p) => {
      const offsets = lvl >= 2 ? [-0.28, 0.28, 0] : [-0.26, 0.26];
      offsets.forEach((angOff, j) => {
        const a = p.baseAngle + angOff;
        const r = p.dist + (j === 0 ? 34 : (j === 1 ? -30 : 54));
        const tilt = j === 0 ? 0.65 : (j === 1 ? -0.65 : 0.92);
        bumpers.push({
          x: CX + Math.cos(a) * r,
          y: CY + Math.sin(a) * r,
          angle: a + Math.PI / 2 + tilt,
          length: lvl >= 2 ? 46 : 52,
          thickness: 8,
          flash: 0
        });
      });
    });

    // Additional mid-arena ricochet chevrons for Level 2+
    if (lvl >= 2) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        bumpers.push({
          x: CX + Math.cos(a) * 195,
          y: CY + Math.sin(a) * 195,
          angle: a + (i % 2 === 0 ? 0.78 : -0.78),
          length: 44,
          thickness: 7,
          flash: 0
        });
      }
    }
  }

  function initPlatforms(lvl = 1) {
    platforms.length = 0;
    const configs = lvl >= 2
      ? [
          { angle: 0, dist: 145, width: 54, freq: 1.55, dir: 1 },
          { angle: Math.PI * 0.33, dist: 245, width: 56, freq: 1.4, dir: -1 },
          { angle: Math.PI * 0.66, dist: 145, width: 54, freq: 1.7, dir: 1 },
          { angle: Math.PI, dist: 245, width: 56, freq: 1.5, dir: -1 },
          { angle: Math.PI * 1.33, dist: 145, width: 54, freq: 1.85, dir: 1 },
          { angle: Math.PI * 1.66, dist: 245, width: 56, freq: 1.45, dir: -1 }
        ]
      : [
          { angle: Math.PI * 0.25, dist: 155, width: 64, freq: 1.1, dir: 1 },
          { angle: Math.PI * 0.75, dist: 235, width: 72, freq: 0.9, dir: -1 },
          { angle: Math.PI * 1.25, dist: 155, width: 64, freq: 1.25, dir: 1 },
          { angle: Math.PI * 1.75, dist: 235, width: 72, freq: 0.85, dir: -1 }
        ];
    configs.forEach((cfg, idx) => {
      platforms.push({
        baseAngle: cfg.angle,
        dist: cfg.dist,
        width: cfg.width,
        thickness: 12,
        tilt: 0,
        tiltVel: 0,
        targetTilt: 0,
        freq: cfg.freq,
        dir: cfg.dir,
        phase: idx * 1.4
      });
    });
    initBumpers(lvl);
  }
  initPlatforms(1);

  function generateCaveEnvironment() {
    const palette = [
      { base: '#a855f7', light: '#e9d5ff', dark: '#581c87' }, // Amethyst
      { base: '#22d3ee', light: '#cffafe', dark: '#155e75' }, // Cyan Quartz
      { base: '#f472b6', light: '#fce7f3', dark: '#831843' }, // Rose Quartz
      { base: '#34d399', light: '#d1fae5', dark: '#065f46' }, // Emerald
      { base: '#fbbf24', light: '#fef3c7', dark: '#78350f' }  // Citrine
    ];

    // Perimeter crystal clusters jutting inward from the cavern rim
    const clusterCount = 26;
    for (let i = 0; i < clusterCount; i++) {
      const baseAngle = (i / clusterCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const colorSet = palette[i % palette.length];
      const shardsInCluster = 2 + Math.floor(Math.random() * 3);
      for (let s = 0; s < shardsInCluster; s++) {
        const a = baseAngle + (s - shardsInCluster / 2) * 0.08;
        const len = 26 + Math.random() * 38;
        const width = 9 + Math.random() * 10;
        const rimDist = OUTER_WALL + 14 + Math.random() * 14;
        caveCrystals.push({
          angle: a,
          rimDist,
          len,
          width,
          tilt: (Math.random() - 0.5) * 0.35,
          phase: Math.random() * Math.PI * 2,
          colorSet
        });
      }
    }

    // Floating bioluminescent cave spores
    for (let i = 0; i < 45; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 60 + Math.random() * (OUTER_WALL - 40);
      caveSpores.push({
        x: CX + Math.cos(a) * r,
        y: CY + Math.sin(a) * r,
        vx: (Math.random() - 0.5) * 10,
        vy: (Math.random() - 0.5) * 10,
        size: 1.2 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        color: palette[Math.floor(Math.random() * palette.length)].light
      });
    }

    // Subtle mineral veins in the deep cavern background
    for (let i = 0; i < 10; i++) {
      const startA = (i / 10) * Math.PI * 2;
      caveVeins.push({
        angle: startA,
        innerR: 75 + Math.random() * 40,
        outerR: OUTER_WALL + 20,
        curve: (Math.random() - 0.5) * 0.4,
        color: palette[i % palette.length].base
      });
    }
  }
  generateCaveEnvironment();

  // Input
  const keys = {};
  let pointerActive = false;

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform((canvas.width / SIZE), 0, 0, (canvas.height / SIZE), 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function resetGame() {
    score = 0;
    combo = 1;
    comboTimer = 0;
    coreHp = 3;
    resonance = 0;
    shakeTime = 0;
    elapsed = 0;
    angle = -Math.PI / 2;
    targetAngle = -Math.PI / 2;
    angularVelocity = 0;
    innerAngle = 0;
    innerTargetAngle = 0;
    innerVelocity = 0;
    precessionAngle = 0;
    precessionTilt = 0;
    platformBalance = 100;
    joltTimer = 7.0;
    overTiltTimer = 0;
    stabilityRewardTimer = 0;
    level = 1;
    tutorialStep = 0;
    tutorialCatches = 0;
    tutorialBalanceTime = 0;
    tutorialBannerTimer = 0;
    challengeRebounds = 0;
    targetRingIdx = 1;
    initPlatforms(1);
    currentRadius = RING_RADII[1];
    items = [];
    particles = [];
    popups = [];
    shockwaves = [];
    spawnTimer = 0.5;
    updateHUD();
  }

  function startGame(startLevel = 1) {
    sound.init();
    resetGame();
    level = startLevel;
    initPlatforms(level);
    updateHUD();
    state = 'PLAYING';
    titleScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    victoryScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    hud.classList.remove('hidden');
  }

  function togglePause() {
    if (state === 'PLAYING') {
      state = 'PAUSED';
      pauseScreen.classList.remove('hidden');
    } else if (state === 'PAUSED') {
      state = 'PLAYING';
      pauseScreen.classList.add('hidden');
    }
  }

  function triggerVictory() {
    state = 'VICTORY';
    sound.playPulse();
    spawnParticles(CX, CY, '#22d3ee', 28, 260);
    spawnParticles(CX, CY, '#a855f7', 24, 220);
    spawnParticles(CX, CY, '#34d399', 20, 180);
    victoryScoreEl.textContent = score.toLocaleString();
    victoryNextLvlEl.textContent = String(level + 1);
    victoryScreen.classList.remove('hidden');
  }

  function startNextLevel() {
    level++;
    victoryStableTimer = 0;
    overTiltTimer = 0;
    joltTimer = 4.5;
    items = [];
    initPlatforms(level);
    victoryScreen.classList.add('hidden');
    state = 'PLAYING';
    addPopup(CX, CY - 70, `LEVEL ${level}: HARDER ARENA`, '#22d3ee');
  }

  function triggerGameOver() {
    state = 'GAMEOVER';
    if (score > highScore) {
      highScore = score;
      localStorage.setItem('geode_gyro_best', String(highScore));
    }
    finalScoreEl.textContent = score.toLocaleString();
    finalBestEl.textContent = highScore.toLocaleString();
    hud.classList.add('hidden');
    gameoverScreen.classList.remove('hidden');
  }

  function updateHUD() {
    levelEl.textContent = String(level);
    scoreEl.textContent = score.toLocaleString();
    const mins = Math.floor(elapsed / 60);
    const secs = Math.floor(elapsed % 60);
    timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    comboEl.textContent = `x${combo}`;
    bestEl.textContent = highScore.toLocaleString();
    for (let i = 0; i < 3; i++) {
      heartsEl[i].classList.toggle('active', i < coreHp);
    }
    balanceBar.style.width = `${Math.max(0, Math.min(100, platformBalance))}%`;
    balanceBar.classList.toggle('unstable', platformBalance < 45);
    resonanceBar.style.width = `${Math.min(100, resonance)}%`;
    resonanceBar.classList.toggle('ready', resonance >= 100);
  }

  function spawnParticles(x, y, color, count = 12, speed = 180) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 2 + Math.random() * 3.5,
        color
      });
    }
  }

  function addPopup(x, y, text, color = '#fff') {
    popups.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  }

  function triggerResonancePulse() {
    if (state !== 'PLAYING' || resonance < 100) return;
    resonance = 0;
    sound.playPulse();
    shakeTime = 0.25;
    shakeMag = 8;
    shockwaves.push({ r: CORE_RADIUS, maxR: OUTER_WALL + 20, alpha: 1 });

    // Shatter all hazards, collect all crystals
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.type === 'hazard') {
        spawnParticles(it.x, it.y, '#f43f5e', 16, 220);
        score += 50 * combo;
        addPopup(it.x, it.y, `+${50 * combo}`, '#fda4af');
        items.splice(i, 1);
      } else {
        spawnParticles(it.x, it.y, it.color, 12, 160);
        score += 100 * combo;
        addPopup(it.x, it.y, `+${100 * combo}`, it.color);
        items.splice(i, 1);
      }
    }
    updateHUD();
  }

  function spawnItem() {
    const a = Math.random() * Math.PI * 2;
    const dist = OUTER_WALL;
    const roll = Math.random();
    const isResonanceShard = level >= 2 && roll < 0.16;
    const isHazard = !isResonanceShard && (level === 1 ? false : roll < Math.min(0.55, 0.35 + elapsed * 0.003));
    const speed = (level === 1 ? 62 : 78 + Math.min(130, elapsed * 1.6)) + Math.random() * 25;
    const spiral = isResonanceShard ? (Math.random() > 0.5 ? 1 : -1) * 1.15 : (Math.random() - 0.5) * 0.45;

    const crystalColors = ['#22d3ee', '#a855f7', '#34d399', '#fbbf24'];
    const color = isResonanceShard
      ? '#ff1e56'
      : (isHazard ? '#f43f5e' : crystalColors[Math.floor(Math.random() * crystalColors.length)]);

    items.push({
      type: isResonanceShard ? 'resonanceShard' : (isHazard ? 'hazard' : 'crystal'),
      x: CX + Math.cos(a) * dist,
      y: CY + Math.sin(a) * dist,
      vx: -Math.cos(a) * speed,
      vy: -Math.sin(a) * speed,
      angle: a,
      dist,
      speed,
      spiral,
      radius: isHazard ? 13 : 11,
      rot: Math.random() * Math.PI * 2,
      bounced: false,
      bounceCount: 0,
      color
    });
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function update(dt) {
    if (state !== 'PLAYING') return;

    elapsed += dt;
    const mins = Math.floor(elapsed / 60);
    const secs = Math.floor(elapsed % 60);
    timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    levelEl.textContent = String(level);
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    // Combo decay
    if (combo > 1) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 1;
        updateHUD();
      }
    }

    // Rotate Outer Ring (A/D, Left/Right, or Mouse)
    const maxSpinSpeed = 4.2;
    let keyDir = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) keyDir -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) keyDir += 1;

    if (keyDir !== 0) {
      pointerActive = false;
      const targetVel = keyDir * maxSpinSpeed;
      angularVelocity += (targetVel - angularVelocity) * Math.min(1, dt * 18);
      angle += angularVelocity * dt;
      targetAngle = angle;
    } else if (pointerActive && !keys['ShiftLeft'] && !keys['ShiftRight']) {
      angularVelocity *= Math.max(0, 1 - dt * 16);
      const diff = normalizeAngle(targetAngle - angle);
      angle += diff * (1 - Math.exp(-24 * dt));
    } else {
      angularVelocity *= Math.max(0, 1 - dt * 14);
      angle += angularVelocity * dt;
      targetAngle = angle;
    }

    // Rotate Inner Ring independently (Q/E, Z/C, or Shift + Mouse)
    let innerDir = 0;
    if (keys['KeyQ'] || keys['KeyZ']) innerDir -= 1;
    if (keys['KeyE'] || keys['KeyC']) innerDir += 1;

    if (innerDir !== 0) {
      const targetInnerVel = innerDir * maxSpinSpeed * 1.15;
      innerVelocity += (targetInnerVel - innerVelocity) * Math.min(1, dt * 18);
      innerAngle += innerVelocity * dt;
      innerTargetAngle = innerAngle;
    } else if (pointerActive && (keys['ShiftLeft'] || keys['ShiftRight'])) {
      innerVelocity *= Math.max(0, 1 - dt * 16);
      const diff = normalizeAngle(innerTargetAngle - innerAngle);
      innerAngle += diff * (1 - Math.exp(-24 * dt));
    } else {
      innerVelocity *= Math.max(0, 1 - dt * 14);
      innerAngle += innerVelocity * dt;
      innerTargetAngle = innerAngle;
    }

    // Smoothly interpolate ring radius
    const targetR = RING_RADII[targetRingIdx];
    currentRadius += (targetR - currentRadius) * Math.min(1, dt * 16);

    // Gyroscopic Precession: combined ring spin shifts gyroscope orientation
    const netSpin = angularVelocity * 0.6 + innerVelocity * 0.4;
    precessionAngle += (0.25 + netSpin * 0.35) * dt;
    const targetPrecessionTilt = Math.max(-0.45, Math.min(0.45, netSpin * 0.12));
    precessionTilt += (targetPrecessionTilt - precessionTilt) * Math.min(1, dt * 6);

    // Update tilting platforms: faster tilting & accuracy-dependent stabilization
    let totalAbsTilt = 0;
    let allPlatformsStable = true;
    const rawSpin = Math.abs(angularVelocity) + Math.abs(innerVelocity);
    // Accurate stabilization peaks when spin is controlled (not over-spinning wildly)
    const accuracyFactor = rawSpin > 0.2 ? Math.max(0.15, 1 - Math.abs(rawSpin - 3.6) * 0.18) : 0;
    const stabilizeFactor = Math.min(1, rawSpin * 0.1) * accuracyFactor;
    platforms.forEach(p => {
      const gyroTorque = Math.sin(precessionAngle - p.baseAngle) * (Math.abs(netSpin) * 0.18 + 0.24);
      const rawTarget = Math.sin(elapsed * p.freq * 1.35 + p.phase) * 0.42 * p.dir + gyroTorque + precessionTilt * 0.52 * p.dir;
      // Counter-acting stabilization when player accurately controls gyroscope
      p.targetTilt = rawTarget * (1 - stabilizeFactor * 0.48);
      const springForce = (p.targetTilt - p.tilt) * 22;
      const damping = -p.tiltVel * (3.2 + stabilizeFactor * 3.8);
      p.tiltVel += (springForce + damping) * dt;
      p.tilt += p.tiltVel * dt;
      totalAbsTilt += Math.abs(p.tilt);
      if (1 - Math.abs(p.tilt) / 0.55 < 0.78) {
        allPlatformsStable = false;
      }
    });
    const avgTilt = totalAbsTilt / platforms.length;
    platformBalance = Math.max(0, Math.min(100, Math.round((1 - avgTilt / 0.55) * 100)));
    balanceBar.style.width = `${platformBalance}%`;
    balanceBar.classList.toggle('unstable', platformBalance < 45);

    // Reward players for keeping platforms stable (>= 80% balance)
    if (platformBalance >= 80) {
      stabilityRewardTimer += dt;
      if (stabilityRewardTimer >= 1.5) {
        stabilityRewardTimer = 0;
        const bonus = 25 * combo;
        score += bonus;
        resonance = Math.min(100, resonance + 4);
        addPopup(CX, CY + 75, `STABLE +${bonus}`, '#34d399');
        updateHUD();
      }
      if (level >= 2 && allPlatformsStable) {
        victoryStableTimer += dt;
        if (victoryStableTimer >= 3.0) {
          triggerVictory();
          return;
        }
      } else {
        victoryStableTimer = 0;
      }
    } else {
      stabilityRewardTimer = 0;
      victoryStableTimer = 0;
    }

    // Occasional External Seismic Jolts (stronger & more frequent in Level 2+)
    if (level >= 2) {
      joltTimer -= dt;
      if (joltTimer <= 0) {
        joltTimer = 4.5 + Math.random() * 3.0;
        shakeTime = 0.32;
        shakeMag = 9;
        sound.playDeflect();
        addPopup(CX, CY - 110, 'STRONG SEISMIC JOLT!', '#fbbf24');
        platforms.forEach(p => {
          p.tiltVel += (Math.random() > 0.5 ? 1 : -1) * (5.5 + Math.random() * 2.5);
        });
      }

      // Over-tilt danger: if platforms tilt too far (< 25% balance) for too long, Core takes damage
      if (platformBalance < 25) {
        overTiltTimer += dt;
        if (overTiltTimer >= 2.5) {
          overTiltTimer = 0;
          coreHp -= 1;
          shakeTime = 0.3;
          shakeMag = 10;
          sound.playHit();
          addPopup(CX, CY - 60, 'OVER-TILT! CORE HIT!', '#f43f5e');
          updateHUD();
          if (coreHp <= 0) {
            triggerGameOver();
            return;
          }
        }
      } else {
        overTiltTimer = Math.max(0, overTiltTimer - dt * 1.5);
      }
    }

    // Decorative ring rotations
    ringRotations[0] += dt * 0.35;
    ringRotations[1] -= dt * 0.22;
    ringRotations[2] += dt * 0.14;

    // Level 1 Tutorial progression
    if (level === 1) {
      if (tutorialStep === 1 && platformBalance >= 65) {
        tutorialBalanceTime += dt;
        if (tutorialBalanceTime >= 3.0) {
          tutorialStep = 2;
          tutorialBannerTimer = 2.5;
          sound.playPulse();
          addPopup(CX, CY - 80, 'TUTORIAL COMPLETE!', '#34d399');
        }
      } else if (tutorialStep === 2) {
        tutorialBannerTimer -= dt;
        if (tutorialBannerTimer <= 0) {
          level = 2;
        }
      }
    }

    // Spawning (Level 1 Tutorial spawns slower, friendly crystals only)
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnItem();
      const baseInterval = level === 1 ? 1.45 : Math.max(0.38, 1.15 - elapsed * 0.012);
      spawnTimer = baseInterval * (0.75 + Math.random() * 0.5);
    }

    // Collector & Deflector positions (Two Gyroscope Nodes: Outer & Inner)
    const colX = CX + Math.cos(angle) * currentRadius;
    const colY = CY + Math.sin(angle) * currentRadius;
    const innerColX = CX + Math.cos(innerAngle) * RING_RADII[0];
    const innerColY = CY + Math.sin(innerAngle) * RING_RADII[0];
    const shieldAngle = angle + Math.PI; // Opposite side

    // Decay bumper hit flashes
    bumpers.forEach(b => {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 4);
    });

    // Update items
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (!it.bounced) {
        it.dist -= it.speed * dt;
        it.angle += it.spiral * dt;
        it.x = CX + Math.cos(it.angle) * it.dist;
        it.y = CY + Math.sin(it.angle) * it.dist;
      } else {
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.dist = Math.hypot(it.x - CX, it.y - CY);
        it.angle = Math.atan2(it.y - CY, it.x - CX);
      }
      it.rot += dt * 2.5;

      // Check Angled Bumper Wall collision (exact Circle-vs-OBB + restitution)
      for (let bi = 0; bi < bumpers.length; bi++) {
        const b = bumpers[bi];
        const dx = it.x - b.x;
        const dy = it.y - b.y;
        const cosA = Math.cos(-b.angle);
        const sinA = Math.sin(-b.angle);
        const lx = dx * cosA - dy * sinA;
        const ly = dx * sinA + dy * cosA;

        const hw = b.length * 0.5;
        const ht = b.thickness * 0.5;
        const cx = Math.max(-hw, Math.min(hw, lx));
        const cy = Math.max(-ht, Math.min(ht, ly));
        const dlx = lx - cx;
        const dly = ly - cy;
        const distSq = dlx * dlx + dly * dly;

        if (distSq < it.radius * it.radius) {
          let nlx = 0;
          let nly = 0;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            nlx = dlx / dist;
            nly = dly / dist;
          } else {
            // Center inside OBB: push out along shallowest axis
            if (hw - Math.abs(lx) < ht - Math.abs(ly)) {
              nlx = lx >= 0 ? 1 : -1;
            } else {
              nly = ly >= 0 ? 1 : -1;
            }
          }

          // Rotate local normal back to world space
          const cosW = Math.cos(b.angle);
          const sinW = Math.sin(b.angle);
          const nx = nlx * cosW - nly * sinW;
          const ny = nlx * sinW + nly * cosW;

          // Resolve penetration
          const penetration = it.radius - dist;
          it.x += nx * (penetration + 1.5);
          it.y += ny * (penetration + 1.5);

          const vx = it.bounced ? it.vx : -Math.cos(it.angle) * it.speed;
          const vy = it.bounced ? it.vy : -Math.sin(it.angle) * it.speed;
          const dot = vx * nx + vy * ny;
          if (dot < 0) {
            const restitution = 0.92;
            it.vx = vx - (1 + restitution) * dot * nx;
            it.vy = vy - (1 + restitution) * dot * ny;
          } else {
            it.vx = vx;
            it.vy = vy;
          }

          it.bounced = true;
          it.bounceCount++;
          b.flash = 1;
          sound.playShift();
          spawnParticles(it.x, it.y, '#e879f9', 6, 120);
          break;
        }
      }

      // Outer Geode Wall rebound for bounced objects
      if (it.bounced && it.dist > OUTER_WALL - it.radius) {
        const nx = -Math.cos(it.angle);
        const ny = -Math.sin(it.angle);
        const dot = it.vx * nx + it.vy * ny;
        if (dot < 0) {
          it.vx -= 1.9 * dot * nx;
          it.vy -= 1.9 * dot * ny;
        }
        it.x = CX + Math.cos(it.angle) * (OUTER_WALL - it.radius - 1);
        it.y = CY + Math.sin(it.angle) * (OUTER_WALL - it.radius - 1);
      }

      // Check Collector collision (either Outer or Inner Gyroscope Node; crystals collectible after rebound, or directly in Level 1 tutorial)
      const dxC = it.x - colX;
      const dyC = it.y - colY;
      const dxI = it.x - innerColX;
      const dyI = it.y - innerColY;
      const hitOuter = dxC * dxC + dyC * dyC < (it.radius + 18) * (it.radius + 18);
      const hitInner = dxI * dxI + dyI * dyI < (it.radius + 16) * (it.radius + 16);
      if (hitOuter || hitInner) {
        const minBounces = level >= 2 ? 2 : 0;
        if (it.type === 'crystal' && (it.bounceCount >= minBounces || level === 1)) {
          if (level === 1 && tutorialStep === 0) {
            tutorialCatches++;
            if (tutorialCatches >= 3) {
              tutorialStep = 1;
              addPopup(CX, CY - 80, 'GREAT! NOW STABILIZE BALANCE', '#22d3ee');
            }
          } else if (level === 2) {
            challengeRebounds++;
            if (challengeRebounds >= 3) {
              level = 3;
              sound.playPulse();
              addPopup(CX, CY - 80, 'CHALLENGE COMPLETE! ENDLESS MODE', '#34d399');
            }
          }
          combo = Math.min(10, combo + 1);
          comboTimer = 3.2;
          const pts = 100 * combo;
          score += pts;
          resonance = Math.min(100, resonance + 14);
          sound.playCrystal(combo);
          spawnParticles(it.x, it.y, it.color, 14, 180);
          addPopup(it.x, it.y, `+${pts}`, it.color);
          items.splice(i, 1);
          updateHUD();
          continue;
        } else if (it.type === 'resonanceShard') {
          // Dangerous Resonance Crystal Shard: must be avoided! Damages Core on contact
          coreHp -= 1;
          combo = 1;
          sound.playHit();
          shakeTime = 0.3;
          shakeMag = 10;
          spawnParticles(it.x, it.y, '#ff1e56', 22, 240);
          addPopup(it.x, it.y, 'RESONANCE HIT! -1 HP', '#ff1e56');
          items.splice(i, 1);
          updateHUD();
          if (coreHp <= 0) {
            triggerGameOver();
            return;
          }
          continue;
        } else {
          // Hazard hit collector -> minor knockback/combo break
          combo = 1;
          sound.playHit();
          shakeTime = 0.15;
          shakeMag = 5;
          spawnParticles(it.x, it.y, '#f43f5e', 14, 200);
          addPopup(it.x, it.y, 'COMBO LOST', '#f43f5e');
          items.splice(i, 1);
          updateHUD();
          continue;
        }
      }

      // Check Deflector Shield Arc collision (opposite side of active ring)
      if (Math.abs(it.dist - currentRadius) < 16) {
        const diff = Math.abs(normalizeAngle(it.angle - shieldAngle));
        if (diff < 0.58) {
          if (it.type === 'hazard') {
            const pts = 75 * combo;
            score += pts;
            resonance = Math.min(100, resonance + 10);
            sound.playDeflect();
            spawnParticles(it.x, it.y, '#d8b4fe', 14, 210);
            addPopup(it.x, it.y, `SHATTER +${pts}`, '#d8b4fe');
            items.splice(i, 1);
            updateHUD();
            continue;
          }
        }
      }

      // Check Tilting Platform collision (realistic bounce & impulse)
      for (let pi = 0; pi < platforms.length; pi++) {
        const p = platforms[pi];
        const px = CX + Math.cos(p.baseAngle) * p.dist;
        const py = CY + Math.sin(p.baseAngle) * p.dist;
        const worldAngle = p.baseAngle + Math.PI / 2 + p.tilt;
        const dx = it.x - px;
        const dy = it.y - py;
        // Project into platform local space
        const cosA = Math.cos(-worldAngle);
        const sinA = Math.sin(-worldAngle);
        const lx = dx * cosA - dy * sinA;
        const ly = dx * sinA + dy * cosA;
        if (Math.abs(lx) < p.width * 0.5 + it.radius && Math.abs(ly) < p.thickness * 0.5 + it.radius) {
          // Deflect item outward & impart realistic tilt impulse
          const nx = -Math.sin(worldAngle);
          const ny = Math.cos(worldAngle);
          const vx = it.bounced ? it.vx : -Math.cos(it.angle) * it.speed;
          const vy = it.bounced ? it.vy : -Math.sin(it.angle) * it.speed;
          const dot = vx * nx + vy * ny;
          it.vx = vx - 2 * dot * nx;
          it.vy = vy - 2 * dot * ny;
          it.bounced = true;
          it.bounceCount++;
          p.tiltVel += (lx / p.width) * 3.2;
          spawnParticles(it.x, it.y, '#94a3b8', 5, 90);
          break;
        }
      }

      // Check Core collision
      if (it.dist <= CORE_RADIUS + it.radius * 0.6) {
        if (it.type === 'hazard') {
          coreHp -= 1;
          combo = 1;
          shakeTime = 0.3;
          shakeMag = 10;
          sound.playHit();
          spawnParticles(it.x, it.y, '#f43f5e', 24, 240);
          addPopup(CX, CY - 50, 'CORE HIT!', '#f43f5e');
          items.splice(i, 1);
          updateHUD();
          if (coreHp <= 0) {
            triggerGameOver();
            return;
          }
        } else {
          // Missed crystal absorbed by core (no points, resets combo)
          spawnParticles(it.x, it.y, it.color, 6, 90);
          items.splice(i, 1);
        }
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y -= 36 * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }

    // Update shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += 540 * dt;
      sw.alpha = Math.max(0, 1 - sw.r / sw.maxR);
      if (sw.r >= sw.maxR) shockwaves.splice(i, 1);
    }
  }

  function drawCaveEnvironment(timeSec) {
    // Deep underground cavern radial gradient
    const bgGrad = ctx.createRadialGradient(CX, CY, 30, CX, CY, OUTER_WALL + 60);
    bgGrad.addColorStop(0, '#17102e');
    bgGrad.addColorStop(0.55, '#0c081c');
    bgGrad.addColorStop(0.88, '#070512');
    bgGrad.addColorStop(1, '#030208');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Subtle glowing mineral veins in the cavern floor
    caveVeins.forEach(v => {
      ctx.save();
      ctx.beginPath();
      const x1 = CX + Math.cos(v.angle) * v.innerR;
      const y1 = CY + Math.sin(v.angle) * v.innerR;
      const midA = v.angle + v.curve;
      const midR = (v.innerR + v.outerR) * 0.5;
      const cx = CX + Math.cos(midA) * midR;
      const cy = CY + Math.sin(midA) * midR;
      const x2 = CX + Math.cos(v.angle + v.curve * 0.5) * v.outerR;
      const y2 = CY + Math.sin(v.angle + v.curve * 0.5) * v.outerR;
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.strokeStyle = v.color;
      ctx.globalAlpha = 0.08;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });

    // Floating bioluminescent cave spores
    caveSpores.forEach(sp => {
      sp.x += sp.vx * 0.016;
      sp.y += sp.vy * 0.016;
      const dx = sp.x - CX;
      const dy = sp.y - CY;
      if (dx * dx + dy * dy > OUTER_WALL * OUTER_WALL) {
        sp.x = CX - dx * 0.9;
        sp.y = CY - dy * 0.9;
      }
      const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + sp.phase));
      ctx.save();
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = sp.color;
      ctx.shadowColor = sp.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Rocky geode crust rim
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, OUTER_WALL + 28, 0, Math.PI * 2);
    ctx.strokeStyle = '#1e1638';
    ctx.lineWidth = 42;
    ctx.stroke();
    ctx.restore();

    // Glowing quartz & crystal clusters around the cavern perimeter
    caveCrystals.forEach(c => {
      const pulse = 0.7 + 0.3 * Math.sin(timeSec * 1.8 + c.phase);
      const baseX = CX + Math.cos(c.angle) * c.rimDist;
      const baseY = CY + Math.sin(c.angle) * c.rimDist;
      const inwardAngle = c.angle + Math.PI + c.tilt;

      ctx.save();
      ctx.translate(baseX, baseY);
      ctx.rotate(inwardAngle);

      ctx.shadowColor = c.colorSet.base;
      ctx.shadowBlur = 14 * pulse;

      // Left facet
      ctx.beginPath();
      ctx.moveTo(0, -c.width * 0.5);
      ctx.lineTo(c.len * 0.72, -c.width * 0.32);
      ctx.lineTo(c.len, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = c.colorSet.light;
      ctx.globalAlpha = 0.75 * pulse;
      ctx.fill();

      // Right facet
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(c.len, 0);
      ctx.lineTo(c.len * 0.72, c.width * 0.32);
      ctx.lineTo(0, c.width * 0.5);
      ctx.closePath();
      ctx.fillStyle = c.colorSet.base;
      ctx.globalAlpha = 0.82 * pulse;
      ctx.fill();

      // Crisp crystal edge highlight
      ctx.beginPath();
      ctx.moveTo(0, -c.width * 0.5);
      ctx.lineTo(c.len * 0.72, -c.width * 0.32);
      ctx.lineTo(c.len, 0);
      ctx.lineTo(c.len * 0.72, c.width * 0.32);
      ctx.lineTo(0, c.width * 0.5);
      ctx.strokeStyle = c.colorSet.light;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    });
  }

  function drawCentralGyroscope(timeSec) {
    const isLowHp = coreHp <= 1;
    const isPulseReady = resonance >= 100;
    const primaryColor = isLowHp ? '#f43f5e' : (isPulseReady ? '#fbbf24' : '#22d3ee');
    const secondaryColor = isLowHp ? '#fda4af' : '#a855f7';
    const breathe = 1 + Math.sin(timeSec * 3.2) * 0.04;

    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(precessionAngle * 0.25);

    // Outer Gimbal Ring (driven independently by Outer Ring input `angle` + precession)
    ctx.save();
    ctx.rotate(angle + timeSec * 0.15);
    ctx.scale(1, Math.max(0.22, 0.42 + 0.18 * Math.sin(timeSec * 1.1) + precessionTilt * 0.35));
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS * 1.18, 0, Math.PI * 2);
    ctx.strokeStyle = secondaryColor;
    ctx.lineWidth = 3.5;
    ctx.shadowColor = secondaryColor;
    ctx.shadowBlur = 14;
    ctx.stroke();

    // Gimbal pivot nodes
    for (let p = 0; p < 2; p++) {
      const px = p === 0 ? -CORE_RADIUS * 1.18 : CORE_RADIUS * 1.18;
      ctx.beginPath();
      ctx.arc(px, 0, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.restore();

    // Inner Gimbal Ring (driven independently by Inner Ring input `innerAngle` + precession)
    ctx.save();
    ctx.rotate(innerAngle - timeSec * 0.2 + Math.PI / 3);
    ctx.scale(Math.max(0.22, 0.45 + 0.18 * Math.cos(timeSec * 1.4) - precessionTilt * 0.35), 1);
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS * 0.92, 0, Math.PI * 2);
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 3;
    ctx.shadowColor = primaryColor;
    ctx.shadowBlur = 14;
    ctx.stroke();

    for (let p = 0; p < 2; p++) {
      const py = p === 0 ? -CORE_RADIUS * 0.92 : CORE_RADIUS * 0.92;
      ctx.beginPath();
      ctx.arc(0, py, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.restore();

    // Central Multi-Faceted Crystal Core
    ctx.save();
    ctx.scale(breathe, breathe);
    ctx.rotate(timeSec * 0.4);
    const r = CORE_RADIUS * 0.62;

    // Outer crystal silhouette
    ctx.shadowColor = primaryColor;
    ctx.shadowBlur = isPulseReady ? 28 : 18;

    // Top-left bright facet
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(-r * 0.85, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = '#e0f2fe';
    ctx.fill();

    // Top-right mid facet
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = primaryColor;
    ctx.fill();

    // Bottom-left mid facet
    ctx.beginPath();
    ctx.moveTo(0, r * 1.25);
    ctx.lineTo(-r * 0.85, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = secondaryColor;
    ctx.fill();

    // Bottom-right deep facet
    ctx.beginPath();
    ctx.moveTo(0, r * 1.25);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = isLowHp ? '#9f1239' : '#4c1d95';
    ctx.fill();

    // Crisp crystal edge outline
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, r * 1.25);
    ctx.lineTo(-r * 0.85, 0);
    ctx.closePath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.restore();
    // Level 1 Tutorial & Level 2 Bumper-Wall Challenge Banner
    if (state === 'PLAYING' && (level === 1 || level === 2)) {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 9, 24, 0.82)';
      ctx.strokeStyle = level === 2 ? 'rgba(232, 121, 249, 0.65)' : 'rgba(34, 211, 238, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(CX - 230, 82, 460, 46, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 13px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e0f2fe';
      let msg = '';
      if (level === 1) {
        if (tutorialStep === 0) {
          msg = `LEVEL 1 TUTORIAL: Rotate Outer (A/D or Mouse) & Inner (Q/E) — Catch ${tutorialCatches}/3 Crystals`;
        } else if (tutorialStep === 1) {
          msg = `STABILIZE: Keep BALANCE > 65% by rotating rings (${tutorialBalanceTime.toFixed(1)}s / 3.0s)`;
        } else {
          msg = 'TUTORIAL COMPLETE! Starting Bumper-Wall Challenge...';
        }
      } else {
        msg = `BUMPER-WALL CHALLENGE: Bank ${challengeRebounds}/3 Double-Rebound Crystals (2+ Bounces)!`;
      }
      ctx.fillText(msg, CX, 110);
      ctx.restore();
    }

    // Victory stability countdown indicator when all platforms are stabilized
    if (state === 'PLAYING' && level >= 2 && victoryStableTimer > 0) {
      ctx.save();
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#34d399';
      ctx.fillText(`ALL PLATFORMS STABILIZED: ${victoryStableTimer.toFixed(1)}s / 3.0s`, CX, 148);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawBumpers() {
    bumpers.forEach(b => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);

      const glow = b.flash > 0 ? 18 : 8;
      ctx.shadowColor = b.flash > 0 ? '#ffffff' : '#e879f9';
      ctx.shadowBlur = glow;

      ctx.fillStyle = b.flash > 0 ? '#fdf4ff' : '#701a75';
      ctx.beginPath();
      ctx.roundRect(-b.length * 0.5, -b.thickness * 0.5, b.length, b.thickness, 3);
      ctx.fill();

      ctx.strokeStyle = b.flash > 0 ? '#ffffff' : '#e879f9';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();
    });
  }

  function drawPlatforms(timeSec) {
    platforms.forEach(p => {
      const bob = Math.sin(timeSec * 2.4 + p.phase) * 2.5;
      const px = CX + Math.cos(p.baseAngle) * p.dist;
      const py = CY + Math.sin(p.baseAngle) * p.dist + bob;
      const worldAngle = p.baseAngle + Math.PI / 2 + p.tilt;
      const hw = p.width * 0.5;
      const ht = p.thickness * 0.5;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(worldAngle);

      // Subtle levitation glow underneath
      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 12 + 4 * Math.sin(timeSec * 3 + p.phase);

      // 3D-style underside / depth edge
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.roundRect(-hw, -ht + 4, p.width, p.thickness, 4);
      ctx.fill();

      // Top crystalline slab surface
      const grad = ctx.createLinearGradient(-hw, -ht, hw, ht);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.5, '#6366f1');
      grad.addColorStop(1, '#a855f7');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-hw, -ht, p.width, p.thickness, 4);
      ctx.fill();

      // Crisp highlight rim
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Center pivot indicator so tilt angle is immediately readable
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Per-platform mini balance meter
      const platBal = Math.max(0, Math.min(1, 1 - Math.abs(p.tilt) / 0.55));
      const meterW = 36;
      const meterH = 4;
      ctx.save();
      ctx.translate(px, py + 18);
      ctx.fillStyle = 'rgba(10, 9, 24, 0.75)';
      ctx.fillRect(-meterW * 0.5, 0, meterW, meterH);
      ctx.fillStyle = platBal >= 0.45 ? '#34d399' : '#f43f5e';
      ctx.fillRect(-meterW * 0.5, 0, meterW * platBal, meterH);
      ctx.restore();
    });
  }

  function draw() {
    const timeSec = performance.now() * 0.001;
    ctx.save();
    ctx.clearRect(0, 0, SIZE, SIZE);

    drawCaveEnvironment(timeSec);

    // Screen shake
    if (shakeTime > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * 2;
      const sy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(sx, sy);
    }

    // Outer Geode Octagon/Dodecagon Frame
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(ringRotations[2] * 0.25);
    ctx.beginPath();
    const sides = 12;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const x = Math.cos(a) * OUTER_WALL;
      const y = Math.sin(a) * OUTER_WALL;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.22)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // 3 Concentric Gyroscope Rings
    RING_RADII.forEach((r, idx) => {
      const isActive = idx === targetRingIdx;
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(ringRotations[idx]);

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = isActive ? 'rgba(34, 211, 238, 0.35)' : 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = isActive ? 2.5 : 1.5;
      ctx.setLineDash(isActive ? [] : [8, 12]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    });

    // Shockwaves
    shockwaves.forEach(sw => {
      ctx.beginPath();
      ctx.arc(CX, CY, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(34, 211, 238, ${sw.alpha})`;
      ctx.lineWidth = 6;
      ctx.stroke();
    });

    // Angled Bumper Walls & Floating Tilting Platforms
    drawBumpers();
    drawPlatforms(timeSec);

    // Central Gyroscope with two gimbal rings & faceted crystal core
    drawCentralGyroscope(timeSec);

    // Player Deflector Shield Arc (opposite side of collector)
    const shieldAngle = angle + Math.PI;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, currentRadius, shieldAngle - 0.52, shieldAngle + 0.52);
    ctx.strokeStyle = '#d8b4fe';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 16;
    ctx.stroke();
    ctx.restore();

    // Player Collector Node
    const colX = CX + Math.cos(angle) * currentRadius;
    const colY = CY + Math.sin(angle) * currentRadius;
    ctx.save();
    ctx.translate(colX, colY);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    // Player Inner Gyroscope Node (driven by innerAngle on Inner Ring)
    const innerColX = CX + Math.cos(innerAngle) * RING_RADII[0];
    const innerColY = CY + Math.sin(innerAngle) * RING_RADII[0];
    ctx.save();
    ctx.translate(innerColX, innerColY);
    ctx.rotate(innerAngle);
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#a855f7';
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    // Items (Crystals & Hazards)
    items.forEach(it => {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.rot);
      ctx.shadowColor = it.color;
      ctx.shadowBlur = 12;

      if (it.type === 'crystal') {
        // Diamond crystal
        ctx.beginPath();
        ctx.moveTo(0, -it.radius);
        ctx.lineTo(it.radius * 0.75, 0);
        ctx.lineTo(0, it.radius);
        ctx.lineTo(-it.radius * 0.75, 0);
        ctx.closePath();
        ctx.fillStyle = it.color;
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (it.type === 'resonanceShard') {
        // Dangerous moving Resonance Crystal Shard (jagged crimson-magenta)
        ctx.beginPath();
        ctx.moveTo(0, -it.radius * 1.45);
        ctx.lineTo(it.radius * 0.7, -it.radius * 0.3);
        ctx.lineTo(it.radius * 1.15, it.radius * 0.5);
        ctx.lineTo(0, it.radius * 1.35);
        ctx.lineTo(-it.radius * 1.15, it.radius * 0.5);
        ctx.lineTo(-it.radius * 0.7, -it.radius * 0.3);
        ctx.closePath();
        ctx.fillStyle = '#ff1e56';
        ctx.fill();
        ctx.strokeStyle = '#ffe4e6';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // Spiky obsidian hazard
        ctx.beginPath();
        const spikes = 5;
        for (let s = 0; s < spikes * 2; s++) {
          const r = s % 2 === 0 ? it.radius * 1.15 : it.radius * 0.5;
          const a = (s / (spikes * 2)) * Math.PI * 2;
          if (s === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = '#f43f5e';
        ctx.fill();
        ctx.strokeStyle = '#fecdd3';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    });

    // Glowing Crystal Particles
    particles.forEach(p => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Floating Popups
    popups.forEach(pop => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = 'bold 16px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    });

    // Level 1 Tutorial & Level 2 Bumper-Wall Challenge Banner
    if (state === 'PLAYING' && (level === 1 || level === 2)) {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 9, 24, 0.82)';
      ctx.strokeStyle = level === 2 ? 'rgba(232, 121, 249, 0.65)' : 'rgba(34, 211, 238, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(CX - 230, 82, 460, 46, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 13px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e0f2fe';
      let msg = '';
      if (level === 1) {
        if (tutorialStep === 0) {
          msg = `LEVEL 1 TUTORIAL: Rotate Outer (A/D or Mouse) & Inner (Q/E) — Catch ${tutorialCatches}/3 Crystals`;
        } else if (tutorialStep === 1) {
          msg = `STABILIZE: Keep BALANCE > 65% by rotating rings (${tutorialBalanceTime.toFixed(1)}s / 3.0s)`;
        } else {
          msg = 'TUTORIAL COMPLETE! Starting Bumper-Wall Challenge...';
        }
      } else {
        msg = `BUMPER-WALL CHALLENGE: Bank ${challengeRebounds}/3 Double-Rebound Crystals (2+ Bounces)!`;
      }
      ctx.fillText(msg, CX, 110);
      ctx.restore();
    }

    // Victory stability countdown indicator when all platforms are stabilized
    if (state === 'PLAYING' && level >= 2 && victoryStableTimer > 0) {
      ctx.save();
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#34d399';
      ctx.fillText(`ALL PLATFORMS STABILIZED: ${victoryStableTimer.toFixed(1)}s / 3.0s`, CX, 148);
      ctx.restore();
    }

    ctx.restore();
  }

  // Main Loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Keyboard Controls
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;

    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (state === 'PLAYING' && targetRingIdx < 2) {
        targetRingIdx++;
        sound.playShift();
      }
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      if (state === 'PLAYING' && targetRingIdx > 0) {
        targetRingIdx--;
        sound.playShift();
      }
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (state === 'PLAYING') triggerResonancePulse();
      else if (state === 'TITLE' || state === 'GAMEOVER') startGame();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state === 'PLAYING' || state === 'PAUSED') togglePause();
    } else if (e.code === 'KeyM') {
      const muted = sound.toggleMute();
      muteBtn.textContent = muted ? '🔇' : '🔊';
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  // Mouse / Pointer Controls
  canvas.addEventListener('pointermove', (e) => {
    if (state !== 'PLAYING') return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SIZE - CX;
    const y = ((e.clientY - rect.top) / rect.height) * SIZE - CY;
    const pointerAngle = Math.atan2(y, x);
    if (e.shiftKey) {
      innerTargetAngle = pointerAngle;
    } else {
      targetAngle = pointerAngle;
    }
    pointerActive = true;
  });

  canvas.addEventListener('wheel', (e) => {
    if (state !== 'PLAYING') return;
    e.preventDefault();
    if (e.deltaY < 0 && targetRingIdx < 2) {
      targetRingIdx++;
      sound.playShift();
    } else if (e.deltaY > 0 && targetRingIdx > 0) {
      targetRingIdx--;
      sound.playShift();
    }
  }, { passive: false });

  canvas.addEventListener('pointerdown', () => {
    if (state === 'PLAYING') {
      triggerResonancePulse();
    }
  });

  // Button Listeners
  function goToMainMenu() {
    state = 'TITLE';
    hud.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    victoryScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    levelSelectPanel.classList.add('hidden');
    instructionsPanel.classList.add('hidden');
    mainMenuPanel.classList.remove('hidden');
    titleScreen.classList.remove('hidden');
  }

  startBtn.addEventListener('click', () => startGame(1));
  retryBtn.addEventListener('click', () => startGame(level));
  nextLevelBtn.addEventListener('click', startNextLevel);
  victoryRestartBtn.addEventListener('click', () => startGame(level));
  victoryMenuBtn.addEventListener('click', goToMainMenu);
  gameoverMenuBtn.addEventListener('click', goToMainMenu);
  resumeBtn.addEventListener('click', togglePause);
  restartPauseBtn.addEventListener('click', () => startGame(1));

  levelSelectBtn.addEventListener('click', () => {
    mainMenuPanel.classList.add('hidden');
    levelSelectPanel.classList.remove('hidden');
  });
  levelBackBtn.addEventListener('click', () => {
    levelSelectPanel.classList.add('hidden');
    mainMenuPanel.classList.remove('hidden');
  });
  instructionsBtn.addEventListener('click', () => {
    mainMenuPanel.classList.add('hidden');
    instructionsPanel.classList.remove('hidden');
  });
  instructionsBackBtn.addEventListener('click', () => {
    instructionsPanel.classList.add('hidden');
    mainMenuPanel.classList.remove('hidden');
  });
  levelPickBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const picked = Number(btn.getAttribute('data-level')) || 1;
      levelSelectPanel.classList.add('hidden');
      mainMenuPanel.classList.remove('hidden');
      startGame(picked);
    });
  });
  pauseBtn.addEventListener('click', togglePause);
  muteBtn.addEventListener('click', () => {
    const muted = sound.toggleMute();
    muteBtn.textContent = muted ? '🔇' : '🔊';
  });

  // Initialize best score display
  bestEl.textContent = highScore.toLocaleString();
})();
