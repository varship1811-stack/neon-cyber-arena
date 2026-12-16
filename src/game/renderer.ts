import { ARENA_HEIGHT, ARENA_WIDTH, SKINS } from './constants.ts';
import type { ArenaEngine } from './engine.ts';
import type { Fighter, PowerUp } from '../types/game.ts';

export class ArenaRenderer {
  private camX = ARENA_WIDTH * 0.5;
  private camY = ARENA_HEIGHT * 0.5;
  private shake = 0;

  addShake(amount: number): void {
    this.shake = Math.min(22, this.shake + amount);
  }

  getCamera(): { x: number; y: number } {
    return { x: this.camX, y: this.camY };
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: ArenaEngine,
    width: number,
    height: number,
    localPlayerId: string,
    nowMs: number
  ): void {
    const local = engine.fighters.find((f) => f.id === localPlayerId) ?? engine.fighters[0];
    if (local) {
      this.camX += (local.x - this.camX) * 0.14;
      this.camY += (local.y - this.camY) * 0.14;
    }

    this.shake *= 0.86;
    const shakeX = this.shake > 0.3 ? (Math.random() - 0.5) * this.shake : 0;
    const shakeY = this.shake > 0.3 ? (Math.random() - 0.5) * this.shake : 0;

    // Background void
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(
      Math.round(width * 0.5 - this.camX + shakeX),
      Math.round(height * 0.5 - this.camY + shakeY)
    );

    // Arena floor & neon grid
    this.drawGrid(ctx);

    // Obstacles
    for (const o of engine.obstacles) {
      ctx.fillStyle = 'rgba(13, 21, 44, 0.92)';
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.strokeStyle = o.accent;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(o.x, o.y, o.w, o.h);

      ctx.fillStyle = `${o.accent}1a`;
      ctx.fillRect(o.x + 6, o.y + 6, o.w - 12, o.h - 12);
    }

    // Power-ups
    for (const p of engine.powerUps) {
      this.drawPowerUp(ctx, p, nowMs);
    }

    // Shockwaves
    for (const sw of engine.shockwaves) {
      const alpha = Math.max(0, sw.lifeMs / sw.maxLifeMs);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const pt of engine.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.lifeMs / pt.maxLifeMs);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Projectiles
    for (const pr of engine.projectiles) {
      ctx.save();
      ctx.fillStyle = pr.color;
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();

      // Tail
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = pr.piercing ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y);
      ctx.lineTo(pr.x - pr.vx * 0.022, pr.y - pr.vy * 0.022);
      ctx.stroke();
      ctx.restore();
    }

    // Fighters
    for (const f of engine.fighters) {
      if (!f.alive) continue;
      this.drawFighter(ctx, f, f.id === localPlayerId, nowMs);
    }

    // Floating combat text
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of engine.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.lifeMs / ft.maxLifeMs);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();

    // Minimap in bottom-right corner (compact on small screens)
    if (width >= 480) {
      this.drawMinimap(ctx, engine, width, height, localPlayerId);
    }
  }

  private drawGrid(ctx: CanvasRenderingContext2D): void {
    const step = 80;
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= ARENA_WIDTH; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA_HEIGHT);
    }
    for (let y = 0; y <= ARENA_HEIGHT; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_WIDTH, y);
    }
    ctx.stroke();

    // Glowing arena boundary
    ctx.strokeStyle = '#ff2e93';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, ARENA_WIDTH - 8, ARENA_HEIGHT - 8);
  }

  private drawPowerUp(ctx: CanvasRenderingContext2D, p: PowerUp, nowMs: number): void {
    const pulse = 1 + Math.sin(nowMs * 0.008) * 0.14;
    const colorMap: Record<PowerUp['type'], string> = {
      medkit: '#00ff9d',
      shield: '#00f5ff',
      overcharge: '#ff2e93',
      speed: '#b44cff',
      credits: '#ffd000',
    };
    const labelMap: Record<PowerUp['type'], string> = {
      medkit: '+',
      shield: 'S',
      overcharge: '⚡',
      speed: '»',
      credits: '$',
    };
    const color = colorMap[p.type];

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = `${color}28`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelMap[p.type], 0, 1);
    ctx.restore();
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    f: Fighter,
    isLocal: boolean,
    nowMs: number
  ): void {
    const skin = SKINS[f.skinId];
    const primary = f.isEnemyMob
      ? f.mobKind === 'boss'
        ? '#ff1e56'
        : f.mobKind === 'sniper'
          ? '#c74cff'
          : f.mobKind === 'charger'
            ? '#ff9f1c'
            : '#ff477e'
      : skin.primary;

    ctx.save();
    ctx.translate(f.x, f.y);

    // Invulnerability / Aegis ring
    if (f.invulnTimerMs > 0 || f.aegisTimerMs > 0) {
      ctx.strokeStyle = f.aegisTimerMs > 0 ? '#ffb800' : '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.55 + Math.sin(nowMs * 0.02) * 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, f.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Overcharge aura
    if (f.overchargeTimerMs > 0) {
      ctx.strokeStyle = '#ff2e93';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, f.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotate ship toward aim
    ctx.save();
    ctx.rotate(f.aimAngle);
    ctx.shadowColor = primary;
    ctx.shadowBlur = isLocal ? 16 : 10;
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;

    ctx.beginPath();
    if (f.mobKind === 'boss') {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? f.radius : f.radius * 0.72;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
    } else if (f.classId === 'titan') {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        if (i === 0) ctx.moveTo(Math.cos(a) * f.radius, Math.sin(a) * f.radius);
        else ctx.lineTo(Math.cos(a) * f.radius, Math.sin(a) * f.radius);
      }
      ctx.closePath();
    } else if (f.classId === 'spectre') {
      ctx.moveTo(f.radius + 6, 0);
      ctx.lineTo(-f.radius, -f.radius * 0.75);
      ctx.lineTo(-f.radius * 0.45, 0);
      ctx.lineTo(-f.radius, f.radius * 0.75);
      ctx.closePath();
    } else {
      // Vortex delta fighter
      ctx.moveTo(f.radius + 3, 0);
      ctx.lineTo(-f.radius * 0.85, -f.radius * 0.9);
      ctx.lineTo(-f.radius * 0.35, 0);
      ctx.lineTo(-f.radius * 0.85, f.radius * 0.9);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    // Cockpit / Core dot
    ctx.fillStyle = '#060814';
    ctx.beginPath();
    ctx.arc(2, 0, f.radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Nameplate & HP / Shield bar
    const barW = f.mobKind === 'boss' ? 84 : 46;
    const barY = -f.radius - 14;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(-barW / 2, barY, barW, 6);

    const hpPct = Math.max(0, f.hp / f.maxHp);
    ctx.fillStyle = isLocal ? '#00ff9d' : f.isEnemyMob ? '#ff3b6b' : '#00f5ff';
    ctx.fillRect(-barW / 2, barY, barW * hpPct, 6);

    if (f.shield > 0 && f.maxShield > 0) {
      const shPct = Math.max(0, f.shield / f.maxShield);
      ctx.fillStyle = '#38d9ff';
      ctx.fillRect(-barW / 2, barY - 4, barW * shPct, 3);
    }

    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isLocal ? '#ffffff' : 'rgba(255,255,255,0.82)';
    ctx.fillText(f.name, 0, barY - 7);

    ctx.restore();
  }

  private drawMinimap(
    ctx: CanvasRenderingContext2D,
    engine: ArenaEngine,
    width: number,
    height: number,
    localPlayerId: string
  ): void {
    const mapW = 154;
    const mapH = 105;
    const mx = width - mapW - 14;
    const my = height - mapH - 14;
    const sx = mapW / ARENA_WIDTH;
    const sy = mapH / ARENA_HEIGHT;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 24, 0.78)';
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(mx, my, mapW, mapH);
    ctx.strokeRect(mx, my, mapW, mapH);

    for (const o of engine.obstacles) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(mx + o.x * sx, my + o.y * sy, Math.max(2, o.w * sx), Math.max(2, o.h * sy));
    }

    for (const f of engine.fighters) {
      if (!f.alive) continue;
      ctx.fillStyle =
        f.id === localPlayerId
          ? '#00ff9d'
          : f.isEnemyMob
            ? '#ff2e93'
            : '#00f5ff';
      ctx.beginPath();
      ctx.arc(
        mx + f.x * sx,
        my + f.y * sy,
        f.mobKind === 'boss' ? 4 : f.id === localPlayerId ? 3.5 : 2.5,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }
}
