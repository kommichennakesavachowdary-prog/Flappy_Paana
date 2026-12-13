import { ASSETS, GAME_CONFIG, getBottleWidth } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    this.heroImg = new Image();
    this.heroLoaded = false;
    this.heroMissing = false;
    this.heroImg.onload = () => {
      this.heroLoaded = true;
      this.heroMissing = false;
    };
    this.heroImg.onerror = () => {
      this.heroLoaded = false;
      this.heroMissing = true;
    };
    this.heroImg.src = ASSETS.heroPhoto;

    this.bottleSprites = ASSETS.campaBottles.map((src) => {
      const img = new Image();
      const entry = { img, loaded: false };
      img.onload = () => {
        entry.loaded = true;
      };
      img.src = src;
      return entry;
    });

    this.particles = [];
    this.floatingTexts = [];
    this.clouds = this.createClouds();
    this.skyline = this.createSkyline();

    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
    this.groundOffset = 0;

    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = GAME_CONFIG.logicalWidth * dpr;
    this.canvas.height = GAME_CONFIG.logicalHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  createClouds() {
    return [
      { x: 65, y: 185, scale: 1.05, speed: 12 },
      { x: 175, y: 105, scale: 0.9, speed: 9 },
      { x: 350, y: 205, scale: 0.95, speed: 14 },
      { x: 460, y: 130, scale: 1.15, speed: 10 },
    ];
  }

  createSkyline() {
    // Dark slate rectangular city skyline silhouettes matching Flying Balaya
    return [
      { x: 0, w: 68, h: 66 },
      { x: 64, w: 42, h: 108 },
      { x: 104, w: 72, h: 82 },
      { x: 172, w: 48, h: 122 },
      { x: 218, w: 86, h: 84 },
      { x: 300, w: 62, h: 136 },
      { x: 358, w: 68, h: 96 },
    ];
  }

  resetEffects() {
    this.particles = [];
    this.floatingTexts = [];
    this.shakeTimer = 0;
    this.flashAlpha = 0;
  }

  triggerImpact() {
    this.shakeTimer = 0.28;
    this.shakeIntensity = 9;
    this.flashAlpha = 0.45;
  }

  spawnFlapParticles(x, y) {
    for (let i = 0; i < 4; i += 1) {
      this.particles.push({
        x: x - 16 + (Math.random() - 0.5) * 10,
        y: y + 8 + (Math.random() - 0.5) * 10,
        vx: -45 - Math.random() * 60,
        vy: 25 + (Math.random() - 0.5) * 50,
        size: 3 + Math.random() * 3.5,
        color: 'rgba(203, 213, 225, 0.55)',
        life: 0.38,
        maxLife: 0.38,
      });
    }
  }

  spawnScoreConfetti(x, y, count = 14) {
    const colors = ['#38bdf8', '#fbbf24', '#f8fafc', '#60a5fa', '#f87171'];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const speed = 70 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 3 + Math.random() * 3.5,
        color: colors[i % colors.length],
        life: 0.68,
        maxLife: 0.68,
        gravity: 260,
      });
    }
  }

  spawnCollisionStars(x, y) {
    const colors = ['#f87171', '#fbbf24', '#f8fafc', '#ef4444'];
    for (let i = 0; i < 16; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 170;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        size: 3.5 + Math.random() * 4,
        color: colors[i % colors.length],
        life: 0.6,
        maxLife: 0.6,
        gravity: 320,
      });
    }
  }

  addFloatingText(text, x, y, color = '#fbbf24', scale = 1) {
    this.floatingTexts.push({
      text,
      x,
      y,
      vy: -52,
      color,
      scale,
      life: 0.8,
      maxLife: 0.8,
    });
  }

  updateEffects(dt, scrollSpeed, isWorldMoving) {
    for (const cloud of this.clouds) {
      cloud.x -= (cloud.speed + (isWorldMoving ? scrollSpeed * 0.06 : 0)) * dt;
      if (cloud.x < -100) {
        cloud.x = GAME_CONFIG.logicalWidth + 90;
      }
    }

    if (isWorldMoving) {
      this.groundOffset = (this.groundOffset + scrollSpeed * dt) % 34;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.6);
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.gravity) {
        p.vy += p.gravity * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  render(state) {
    const { ctx } = this;
    const W = GAME_CONFIG.logicalWidth;
    const H = GAME_CONFIG.logicalHeight;
    const groundY = H - GAME_CONFIG.groundHeight;

    ctx.save();

    if (this.shakeTimer > 0) {
      const mag = this.shakeIntensity * (this.shakeTimer / 0.28);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    this.drawBackground(ctx, W, H, groundY);
    this.drawObstacles(ctx, state.obstacles, groundY);
    this.drawGround(ctx, W, H, groundY);
    this.drawParticles(ctx);
    this.drawPlayer(ctx, state.player, state.phase, state.elapsed);
    this.drawFloatingTexts(ctx);

    if (this.flashAlpha > 0) {
      ctx.fillStyle = `rgba(248, 113, 113, ${this.flashAlpha})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  drawBackground(ctx, W, H, groundY) {
    // Deep slate-navy night gradient matching Flying Balaya
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, '#0f172a');
    skyGrad.addColorStop(0.58, '#172338');
    skyGrad.addColorStop(1, '#1e2c44');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, groundY);

    // Subtle soft horizon radial glow behind the city skyline
    const glow = ctx.createRadialGradient(
      W * 0.52,
      groundY - 75,
      10,
      W * 0.52,
      groundY - 75,
      240
    );
    glow.addColorStop(0, 'rgba(148, 163, 184, 0.22)');
    glow.addColorStop(0.55, 'rgba(71, 85, 105, 0.08)');
    glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, groundY);

    // Translucent dark-slate clouds
    for (const c of this.clouds) {
      this.drawCloud(ctx, c.x, c.y, c.scale);
    }

    // Flat-topped dark slate city skyline silhouettes along the horizon
    ctx.fillStyle = 'rgba(20, 30, 48, 0.85)';
    for (const b of this.skyline) {
      ctx.fillRect(b.x, groundY - b.h, b.w, b.h);
    }
  }

  drawCloud(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.arc(22, -7, 26, 0, Math.PI * 2);
    ctx.arc(46, 0, 20, 0, Math.PI * 2);
    ctx.arc(22, 9, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawObstacles(ctx, obstacles, groundY) {
    for (const obs of obstacles) {
      const w = obs.width;
      const topH = obs.gapTop;
      const bottomY = obs.gapTop + obs.gapHeight;
      const bottomH = groundY - bottomY;

      this.drawBottleObstacle(ctx, obs.x, 0, w, topH, true, obs.topBottleIdx ?? 0);
      this.drawBottleObstacle(ctx, obs.x, bottomY, w, bottomH, false, obs.bottomBottleIdx ?? 1);
    }
  }

  drawBottleObstacle(ctx, x, y, w, h, isTop, bottleIdx = 0) {
    if (h <= 0) {
      return;
    }

    const sprite = this.bottleSprites[bottleIdx % this.bottleSprites.length];
    const bottleH = h;
    const bottleW = getBottleWidth(bottleH);
    const bottleX = x + (w - bottleW) / 2;

    ctx.save();

    if (isTop) {
      ctx.translate(bottleX + bottleW / 2, y + bottleH / 2);
      ctx.rotate(Math.PI);
      this.drawCampaSprite(ctx, sprite, -bottleW / 2, -bottleH / 2, bottleW, bottleH);
    } else {
      this.drawCampaSprite(ctx, sprite, bottleX, y, bottleW, bottleH);
    }

    ctx.restore();
  }

  drawCampaSprite(ctx, sprite, x, y, w, h) {
    if (sprite && sprite.loaded && sprite.img.naturalWidth > 0) {
      ctx.drawImage(sprite.img, x, y, w, h);
    } else {
      this.drawBottleShape(ctx, x, y, w, h);
    }
  }

  drawPedestal(ctx, x, y, w, h) {
    const cylGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    cylGrad.addColorStop(0, '#0f172a');
    cylGrad.addColorStop(0.25, '#334155');
    cylGrad.addColorStop(0.45, '#64748b');
    cylGrad.addColorStop(0.75, '#1e293b');
    cylGrad.addColorStop(1, '#090d16');

    ctx.fillStyle = cylGrad;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);

    // Subtle top/bottom metallic rim
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(x + 2, y, w - 4, 2);
  }

  drawBottleShape(ctx, x, y, w, h) {
    const cx = x + w / 2;
    const bodyTop = y + h * 0.34;
    const shoulderTop = y + h * 0.21;
    const neckW = w * 0.28;
    const bodyW = w * 0.88;
    const bodyLeft = cx - bodyW / 2;
    const bodyRight = cx + bodyW / 2;

    ctx.save();

    // Bottle glass silhouette (classic Mansion House brandy profile)
    ctx.beginPath();
    ctx.moveTo(cx - neckW / 2, y + 6);
    ctx.lineTo(cx + neckW / 2, y + 6);
    ctx.lineTo(cx + neckW / 2 + 2, shoulderTop);
    ctx.quadraticCurveTo(bodyRight, shoulderTop + 8, bodyRight, bodyTop + 10);
    ctx.lineTo(bodyRight - 2, y + h - 4);
    ctx.quadraticCurveTo(cx, y + h + 2, bodyLeft + 2, y + h - 4);
    ctx.lineTo(bodyLeft, bodyTop + 10);
    ctx.quadraticCurveTo(bodyLeft, shoulderTop + 8, cx - neckW / 2 - 2, shoulderTop);
    ctx.closePath();

    // Rich amber-copper brandy gradient
    const glassGrad = ctx.createLinearGradient(bodyLeft, 0, bodyRight, 0);
    glassGrad.addColorStop(0, '#451a03');
    glassGrad.addColorStop(0.22, '#b45309');
    glassGrad.addColorStop(0.44, '#f59e0b');
    glassGrad.addColorStop(0.68, '#9a3412');
    glassGrad.addColorStop(1, '#3b1102');
    ctx.fillStyle = glassGrad;
    ctx.fill();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#1c0a00';
    ctx.stroke();

    // Ribbed crystal base fluting
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
    ctx.lineWidth = 1.2;
    const baseTop = y + h - 18;
    for (let i = -3; i <= 3; i += 1) {
      const rx = cx + i * 6;
      ctx.beginPath();
      ctx.moveTo(rx, baseTop);
      ctx.lineTo(rx, y + h - 4);
      ctx.stroke();
    }

    // Glossy glass specular streak on left shoulder & side
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.roundRect(bodyLeft + 5, bodyTop + 8, 5, h * 0.45, 3);
    ctx.fill();

    // Royal blue foil cap & neck sleeve
    const foilGrad = ctx.createLinearGradient(cx - neckW / 2, 0, cx + neckW / 2, 0);
    foilGrad.addColorStop(0, '#172554');
    foilGrad.addColorStop(0.45, '#3b82f6');
    foilGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = foilGrad;
    ctx.beginPath();
    ctx.roundRect(cx - neckW / 2 - 1, y + 1, neckW + 2, h * 0.19, 3);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Gold neck band
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(cx - neckW / 2 - 1, y + h * 0.14, neckW + 2, 3);

    // Royal blue & gold shield label on bottle chest
    const lblW = bodyW * 0.72;
    const lblH = h * 0.35;
    const lblX = cx - lblW / 2;
    const lblY = bodyTop + 14;

    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.roundRect(lblX, lblY, lblW, lblH, 5);
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();

    // Gold crest + label text
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cx, lblY + 10, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 7.5px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAANA', cx, lblY + lblH * 0.56);
    ctx.fillStyle = '#fde047';
    ctx.font = '700 5.5px "Outfit", sans-serif';
    ctx.fillText('SPECIAL', cx, lblY + lblH * 0.8);

    ctx.restore();
  }

  drawGround(ctx, W, H, groundY) {
    // Dark navy asphalt road base matching Flying Balaya
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, groundY, W, H - groundY);

    // Metallic slate-blue top curb bevel
    const curbGrad = ctx.createLinearGradient(0, groundY, 0, groundY + 7);
    curbGrad.addColorStop(0, '#334155');
    curbGrad.addColorStop(0.5, '#94a3b8');
    curbGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = curbGrad;
    ctx.fillRect(0, groundY, W, 7);

    // Scrolling dashed road lane stripes
    ctx.fillStyle = '#334155';
    const dashY = groundY + 23;
    for (let sx = -34 - this.groundOffset; sx < W + 34; sx += 34) {
      ctx.beginPath();
      ctx.roundRect(sx, dashY, 16, 4, 2);
      ctx.fill();
    }
  }

  drawPlayer(ctx, player, phase, elapsed) {
    const size = GAME_CONFIG.playerVisualSize;
    const radius = size / 2;

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.rotation);
    ctx.scale(player.scaleX, player.scaleY);

    // Soft pale-blue radial aura around character head (matches Flying Balaya)
    const aura = ctx.createRadialGradient(0, 0, radius * 0.65, 0, 0, radius * 1.48);
    aura.addColorStop(0, 'rgba(148, 163, 184, 0.34)');
    aura.addColorStop(0.6, 'rgba(148, 163, 184, 0.12)');
    aura.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.48, 0, Math.PI * 2);
    ctx.fill();

    // Clean circular face cutout (strictly uses friend-photo.png)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();

    if (this.heroLoaded && this.heroImg.naturalWidth > 0) {
      const iw = this.heroImg.naturalWidth;
      const ih = this.heroImg.naturalHeight;
      const side = Math.min(iw, ih);
      const sx = (iw - side) / 2;
      const sy = (ih - side) / 2;
      const d = radius * 2;
      ctx.drawImage(this.heroImg, sx, sy, side, side, -d / 2, -d / 2, d, d);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-radius, -radius, size, size);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('friend-photo', 0, -5);
      ctx.fillText('.png', 0, 7);
    }
    ctx.restore();

    // Subtle crisp dark edge for clean separation against night sky
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.stroke();

    // Dizzy stars on collision
    if (phase === 'DYING') {
      for (let i = 0; i < 3; i += 1) {
        const angle = elapsed * 9 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(angle) * 28;
        const sy = -34 + Math.sin(angle) * 8;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawFloatingTexts(ctx) {
    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.x, ft.y);
      ctx.scale(ft.scale, ft.scale);
      ctx.font = '400 20px "Bungee", "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
  }
}
