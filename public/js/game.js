import { ASSETS, GAME_CONFIG, getBottleWidth } from './config.js';
import { AudioEngine } from './audio.js';
import { DialogueManager } from './dialogues.js';
import { Renderer } from './renderer.js';
import { Storage } from './storage.js';

const OBSTACLE_THEMES = [
  { body: '#2e7d32', highlight: '#66bb6a', shadow: '#1b5e20', label: '#ffd54f', cap: '#ff3d00' },
  { body: '#d81b60', highlight: '#f06292', shadow: '#880e4f', label: '#fff176', cap: '#00e5ff' },
  { body: '#1565c0', highlight: '#42a5f5', shadow: '#0d47a1', label: '#ffeb3b', cap: '#ff9100' },
  { body: '#6a1b9a', highlight: '#ab47bc', shadow: '#4a148c', label: '#aeea00', cap: '#ff4081' },
];

class FlappyPaanaGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new Renderer(this.canvas);
    this.audio = new AudioEngine();
    this.dialogues = new DialogueManager();

    // UI Elements
    this.menuScreen = document.getElementById('menu-screen');
    this.hudLayer = document.getElementById('hud-layer');
    this.readyHint = document.getElementById('ready-hint');
    this.gameOverScreen = document.getElementById('gameover-screen');

    this.startBtn = document.getElementById('start-btn');
    this.menuSoundBtn = document.getElementById('menu-sound-btn');
    this.hudSoundBtn = document.getElementById('hud-sound-btn');
    this.playAgainBtn = document.getElementById('play-again-btn');
    this.homeBtn = document.getElementById('home-btn');

    this.hudScoreEl = document.getElementById('hud-score');
    this.menuBestEl = document.getElementById('menu-best-score');
    this.finalScoreEl = document.getElementById('final-score');
    this.bestScoreEl = document.getElementById('best-score');
    this.newRecordBadge = document.getElementById('new-record-badge');
    this.dialogueBubble = document.getElementById('dialogue-bubble');
    this.dialogueText = document.getElementById('dialogue-text');
    this.gameOverDialogueEl = document.getElementById('gameover-dialogue');
    this.menuHeroImg = document.getElementById('menu-hero-photo');
    this.gameOverHeroImg = document.getElementById('gameover-photo');
    this.gameOverMissingHint = document.getElementById('gameover-missing-hint');

    // Game State
    this.phase = 'MENU'; // MENU | READY | PLAYING | DYING | GAME_OVER
    this.score = 0;
    this.bestScore = Storage.getBestScore();
    this.runStartBest = this.bestScore;
    this.beatRecordThisRun = false;
    this.elapsed = 0;
    this.dyingTimer = 0;
    this.gameOverShownAt = 0;
    this.dialogueTimer = 0;
    this.distanceSinceSpawn = 0;
    this.themeCursor = 0;

    this.player = this.createInitialPlayer();
    this.obstacles = [];

    this.lastFrameTime = performance.now();

    this.initAssets();
    this.bindEvents();
    this.syncSoundButtons();
    this.updateMenuBest();
    this.showMenu();

    requestAnimationFrame((ts) => this.loop(ts));
  }

  createInitialPlayer() {
    return {
      x: GAME_CONFIG.playerX,
      y: GAME_CONFIG.logicalHeight * 0.44,
      vy: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    };
  }

  initAssets() {
    const wireImageFallback = (imgEl, src, label, missingHintEl = null) => {
      const onErr = () => {
        imgEl.classList.add('is-missing');
        imgEl.alt = `${label} missing`;
        if (missingHintEl) {
          missingHintEl.hidden = false;
        }
      };
      const onOk = () => {
        imgEl.classList.remove('is-missing');
        if (missingHintEl) {
          missingHintEl.hidden = true;
        }
      };
      imgEl.addEventListener('error', onErr);
      imgEl.addEventListener('load', onOk);
      if (imgEl.complete) {
        if (imgEl.naturalWidth > 0) {
          onOk();
        } else {
          onErr();
        }
      } else {
        imgEl.src = src;
      }
    };

    wireImageFallback(this.menuHeroImg, ASSETS.heroPhoto, 'friend-photo.png');
    wireImageFallback(
      this.gameOverHeroImg,
      ASSETS.gameOverPhoto,
      'friend-photo-2.png',
      this.gameOverMissingHint
    );

    // Preload audio buffers so playback starts immediately on Space / tap
    this.audio.preloadAll();
  }

  bindEvents() {
    this.startBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.ensureContext();
      this.audio.playUiClick();
      this.startRun();
    });

    this.playAgainBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.ensureContext();
      this.audio.playUiClick();
      this.startRun();
    });

    this.homeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.ensureContext();
      this.audio.playUiClick();
      this.showMenu();
    });

    const handleMuteToggle = (e) => {
      e.stopPropagation();
      this.audio.ensureContext();
      const muted = this.audio.toggleMute();
      this.syncSoundButtons();
      if (!muted) {
        this.audio.playUiClick();
        if (this.phase === 'PLAYING') {
          this.audio.startMusic();
        }
      }
    };

    this.menuSoundBtn.addEventListener('click', handleMuteToggle);
    this.hudSoundBtn.addEventListener('click', handleMuteToggle);

    // Unified Pointer Input (touch + mouse) on canvas
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) {
        return;
      }
      e.preventDefault();
      this.handleFlapInput();
    });

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (e.repeat) {
          return;
        }
        if (this.phase === 'MENU') {
          this.audio.ensureContext();
          this.startRun();
        } else if (this.phase === 'GAME_OVER') {
          if (performance.now() - this.gameOverShownAt > 450) {
            this.audio.ensureContext();
            this.startRun();
          }
        } else {
          this.handleFlapInput();
        }
      } else if (e.code === 'KeyM') {
        handleMuteToggle(e);
      }
    });

    window.addEventListener('resize', () => this.renderer.resize());

    // Pause background music cleanly if tab loses visibility
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.audio.stopMusic();
      } else if (!this.audio.isMuted() && this.phase === 'PLAYING') {
        this.audio.startMusic();
      }
    });
  }

  syncSoundButtons() {
    const muted = this.audio.isMuted();
    const label = muted ? 'SOUND: OFF' : 'SOUND: ON';
    const icon = muted ? '🔇' : '🔊';

    this.menuSoundBtn.textContent = `${icon} ${label}`;
    this.menuSoundBtn.setAttribute('aria-pressed', String(!muted));
    this.menuSoundBtn.classList.toggle('is-muted', muted);

    this.hudSoundBtn.textContent = icon;
    this.hudSoundBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    this.hudSoundBtn.setAttribute('aria-pressed', String(!muted));
    this.hudSoundBtn.classList.toggle('is-muted', muted);
  }

  updateMenuBest() {
    this.menuBestEl.textContent = String(this.bestScore);
  }

  showDialogue(text, durationSec = 2.0) {
    if (!text) {
      return;
    }
    this.dialogueText.textContent = text;
    this.dialogueBubble.hidden = false;
    this.dialogueBubble.classList.remove('pop-in');
    // Force animation restart cleanly
    void this.dialogueBubble.offsetWidth;
    this.dialogueBubble.classList.add('pop-in');
    this.dialogueTimer = durationSec;
  }

  hideDialogue() {
    this.dialogueBubble.hidden = true;
    this.dialogueTimer = 0;
  }

  showMenu() {
    this.phase = 'MENU';
    this.audio.stopMusic();
    this.obstacles = [];
    this.player = this.createInitialPlayer();
    this.renderer.resetEffects();
    this.hideDialogue();

    this.menuScreen.hidden = false;
    this.hudLayer.hidden = true;
    this.readyHint.hidden = true;
    this.gameOverScreen.hidden = true;
    this.updateMenuBest();
  }

  startRun() {
    this.audio.ensureContext();
    this.audio.preloadAll();

    this.phase = 'READY';
    this.score = 0;
    this.runStartBest = this.bestScore;
    this.beatRecordThisRun = false;
    this.distanceSinceSpawn = GAME_CONFIG.baseSpawnDistance * 0.72;
    this.obstacles = [];
    this.player = this.createInitialPlayer();
    this.renderer.resetEffects();

    this.hudScoreEl.textContent = '0';
    this.menuScreen.hidden = true;
    this.gameOverScreen.hidden = true;
    this.hudLayer.hidden = false;
    this.readyHint.hidden = false;

    this.audio.playStartVoice();
    this.showDialogue(this.dialogues.pick('start'), 2.3);
  }

  handleFlapInput() {
    if (this.phase === 'READY') {
      this.phase = 'PLAYING';
      this.readyHint.hidden = true;
      this.distanceSinceSpawn = 0;
      this.audio.ensureContext();
      this.audio.startMusic();
      this.spawnObstacle();
      this.performFlap();
      return;
    }

    if (this.phase === 'PLAYING') {
      this.performFlap();
    }
  }

  performFlap() {
    this.player.vy = GAME_CONFIG.flapImpulse;
    this.player.scaleX = 1.18;
    this.player.scaleY = 0.84;

    this.renderer.spawnFlapParticles(this.player.x, this.player.y);
    this.audio.playJumpVoice();

    // Occasional funny Telugu hop bubble without cluttering screen
    if (Math.random() < 0.16 && this.dialogueTimer <= 0.1) {
      this.showDialogue(this.dialogues.pick('jump'), 0.9);
    }
  }

  getCurrentScrollSpeed() {
    return Math.min(
      GAME_CONFIG.maxSpeed,
      GAME_CONFIG.baseSpeed + this.score * GAME_CONFIG.speedIncreasePerPoint
    );
  }

  getCurrentGapHeight() {
    return Math.max(
      GAME_CONFIG.minGap,
      GAME_CONFIG.baseGap - this.score * GAME_CONFIG.gapShrinkPerPoint
    );
  }

  getCurrentSpawnDistance() {
    return Math.max(
      GAME_CONFIG.minSpawnDistance,
      GAME_CONFIG.baseSpawnDistance - this.score * GAME_CONFIG.spawnDistanceShrinkPerPoint
    );
  }

  spawnObstacle() {
    const groundY = GAME_CONFIG.logicalHeight - GAME_CONFIG.groundHeight;
    const gapHeight = this.getCurrentGapHeight();
    const minTop = GAME_CONFIG.minObstacleTop;
    const maxTop = groundY - GAME_CONFIG.groundBuffer - gapHeight;
    const gapTop = minTop + Math.random() * Math.max(20, maxTop - minTop);

    const canMove =
      this.score >= GAME_CONFIG.movingObstacleStartScore &&
      Math.random() < GAME_CONFIG.movingObstacleChance;

    const theme = OBSTACLE_THEMES[this.themeCursor % OBSTACLE_THEMES.length];
    const topBottleIdx = this.themeCursor % ASSETS.campaBottles.length;
    const bottomBottleIdx = (this.themeCursor + 1) % ASSETS.campaBottles.length;
    this.themeCursor += 1;

    this.obstacles.push({
      x: GAME_CONFIG.logicalWidth + 24,
      width: GAME_CONFIG.obstacleWidth,
      baseGapTop: gapTop,
      gapTop,
      gapHeight,
      passed: false,
      theme,
      topBottleIdx,
      bottomBottleIdx,
      isMoving: canMove,
      movePhase: Math.random() * Math.PI * 2,
      minTop,
      maxTop,
    });
  }

  onScorePoint(obstacle) {
    this.score += 1;
    this.hudScoreEl.textContent = String(this.score);
    this.hudScoreEl.classList.remove('score-pop');
    void this.hudScoreEl.offsetWidth;
    this.hudScoreEl.classList.add('score-pop');

    this.audio.playScoreTick();
    this.renderer.addFloatingText('+1', obstacle.x + obstacle.width / 2, obstacle.gapTop + obstacle.gapHeight / 2);

    // Check if player just broke an existing best score mid-run
    if (this.runStartBest > 0 && !this.beatRecordThisRun && this.score > this.runStartBest) {
      this.beatRecordThisRun = true;
      this.audio.playNewRecordFanfare();
      this.renderer.spawnScoreConfetti(this.player.x, this.player.y, 26);
      this.renderer.addFloatingText('NEW RECORD!', GAME_CONFIG.logicalWidth / 2, 160, '#00e5ff', 1.15);
      this.showDialogue(this.dialogues.pick('newRecord'), 2.2);
    } else if (this.score % 5 === 0) {
      this.renderer.spawnScoreConfetti(this.player.x, this.player.y, 16);
      this.showDialogue(this.dialogues.pick('milestone'), 1.8);
    }

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      Storage.setBestScore(this.bestScore);
    }
  }

  triggerCollision() {
    if (this.phase !== 'PLAYING') {
      return;
    }
    this.phase = 'DYING';
    this.dyingTimer = 0.26;
    this.player.vy = -210;

    this.renderer.triggerImpact();
    this.renderer.spawnCollisionStars(this.player.x, this.player.y);
    // Fire defeat audio immediately on impact so there is zero lag
    this.audio.playGameOverVoice();
    this.showDialogue(this.dialogues.pick('collision'), 1.2);
  }

  enterGameOver() {
    this.phase = 'GAME_OVER';
    this.gameOverShownAt = performance.now();
    Storage.incrementGamesPlayed();

    const isNewRecord = this.score > this.runStartBest && this.score > 0;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      Storage.setBestScore(this.bestScore);
    }

    this.finalScoreEl.textContent = String(this.score);
    this.bestScoreEl.textContent = String(this.bestScore);
    this.newRecordBadge.hidden = !isNewRecord;
    this.gameOverDialogueEl.textContent = isNewRecord
      ? this.dialogues.pick('newRecord')
      : this.dialogues.pick('gameOver');

    this.hudLayer.hidden = true;
    this.readyHint.hidden = true;
    this.hideDialogue();
    this.gameOverScreen.hidden = false;

    if (isNewRecord && !this.beatRecordThisRun) {
      this.audio.playNewRecordFanfare();
    }
  }

  checkCollisions(groundY) {
    const r = Math.max(10, GAME_CONFIG.playerRadius - GAME_CONFIG.hitboxPadding);
    const px = this.player.x;
    const py = this.player.y;

    // Ground collision
    if (py + r >= groundY) {
      this.player.y = groundY - r;
      return true;
    }

    // Ceiling clamp (smooth, does not unfairly kill at top edge)
    if (py - r < 4) {
      this.player.y = 4 + r;
      if (this.player.vy < 0) {
        this.player.vy = 0;
      }
    }

    // Circle vs top/bottom Campa bottle bounding boxes (matching rendered bottle width)
    const bottleEdgeInset = 6;
    for (const obs of this.obstacles) {
      const topW = Math.max(24, getBottleWidth(obs.gapTop) - bottleEdgeInset * 2);
      const topX = obs.x + (obs.width - topW) / 2;
      if (this.circleIntersectsRect(px, py, r, topX, -200, topW, obs.gapTop + 200)) {
        return true;
      }

      const bottomY = obs.gapTop + obs.gapHeight;
      const bottomH = groundY - bottomY;
      const bottomW = Math.max(24, getBottleWidth(bottomH) - bottleEdgeInset * 2);
      const bottomX = obs.x + (obs.width - bottomW) / 2;
      if (this.circleIntersectsRect(px, py, r, bottomX, bottomY, bottomW, bottomH)) {
        return true;
      }
    }

    return false;
  }

  circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  update(dt) {
    this.elapsed += dt;

    if (this.dialogueTimer > 0) {
      this.dialogueTimer -= dt;
      if (this.dialogueTimer <= 0) {
        this.hideDialogue();
      }
    }

    // Relax squash & stretch smoothly back to 1
    this.player.scaleX += (1 - this.player.scaleX) * Math.min(1, dt * 12);
    this.player.scaleY += (1 - this.player.scaleY) * Math.min(1, dt * 12);

    const groundY = GAME_CONFIG.logicalHeight - GAME_CONFIG.groundHeight;
    const scrollSpeed = this.getCurrentScrollSpeed();

    if (this.phase === 'MENU' || this.phase === 'READY') {
      // Cheerful idle hover animation
      this.player.y = GAME_CONFIG.logicalHeight * 0.44 + Math.sin(this.elapsed * 4.2) * 10;
      this.player.rotation = Math.sin(this.elapsed * 4.2) * 0.08;
      this.renderer.updateEffects(dt, GAME_CONFIG.baseSpeed * 0.45, true);
      return;
    }

    if (this.phase === 'PLAYING') {
      // Player physics
      this.player.vy = Math.min(
        GAME_CONFIG.maxFallSpeed,
        Math.max(GAME_CONFIG.maxRiseSpeed, this.player.vy + GAME_CONFIG.gravity * dt)
      );
      this.player.y += this.player.vy * dt;

      // Gentle tilt so his face stays clearly recognizable during flight
      const targetRot =
        this.player.vy < 0
          ? -0.26
          : Math.min(0.62, (this.player.vy / GAME_CONFIG.maxFallSpeed) * 0.62);
      this.player.rotation += (targetRot - this.player.rotation) * Math.min(1, dt * 10);

      // Move obstacles & check scoring
      for (const obs of this.obstacles) {
        obs.x -= scrollSpeed * dt;
        if (obs.isMoving) {
          obs.movePhase += GAME_CONFIG.movingObstacleSpeed * dt;
          const offset = Math.sin(obs.movePhase) * GAME_CONFIG.movingObstacleAmplitude;
          obs.gapTop = Math.max(obs.minTop, Math.min(obs.maxTop, obs.baseGapTop + offset));
        }

        if (!obs.passed && obs.x + obs.width / 2 < this.player.x) {
          obs.passed = true;
          this.onScorePoint(obs);
        }
      }

      // Prune off-screen obstacles
      while (this.obstacles.length > 0 && this.obstacles[0].x + this.obstacles[0].width < -20) {
        this.obstacles.shift();
      }

      // Spawn next obstacle at progressive interval
      this.distanceSinceSpawn += scrollSpeed * dt;
      if (this.distanceSinceSpawn >= this.getCurrentSpawnDistance()) {
        this.distanceSinceSpawn = 0;
        this.spawnObstacle();
      }

      this.renderer.updateEffects(dt, scrollSpeed, true);

      if (this.checkCollisions(groundY)) {
        this.triggerCollision();
      }
      return;
    }

    if (this.phase === 'DYING') {
      this.dyingTimer -= dt;
      this.player.vy = Math.min(GAME_CONFIG.maxFallSpeed, this.player.vy + GAME_CONFIG.gravity * dt);
      this.player.y = Math.min(
        groundY - GAME_CONFIG.playerRadius,
        this.player.y + this.player.vy * dt
      );
      this.player.rotation = Math.min(1.45, this.player.rotation + dt * 5.5);

      this.renderer.updateEffects(dt, 0, false);

      if (this.dyingTimer <= 0) {
        this.enterGameOver();
      }
      return;
    }

    // GAME_OVER: keep particles settling cleanly
    this.renderer.updateEffects(dt, 0, false);
  }

  loop(now) {
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    // Clamp delta-time to prevent physics tunneling on tab switch
    const dt = Math.min(rawDt, 0.05);

    this.update(dt);
    this.renderer.render({
      phase: this.phase,
      score: this.score,
      elapsed: this.elapsed,
      player: this.player,
      obstacles: this.obstacles,
    });

    requestAnimationFrame((ts) => this.loop(ts));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__flappyPaana = new FlappyPaanaGame();
});
