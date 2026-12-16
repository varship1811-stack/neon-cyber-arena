import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BOT_NAMES,
  CLASSES,
  MATCH_DURATION_MS,
  SKINS,
  createArenaObstacles,
} from './constants.ts';
import type {
  ClassId,
  EngineSnapshot,
  Fighter,
  FloatingText,
  GameMode,
  KillFeedItem,
  MatchSummary,
  Obstacle,
  Particle,
  PlayerInput,
  PowerUp,
  PowerUpType,
  Projectile,
  Shockwave,
  SkinId,
} from '../types/game.ts';

export interface EngineCallbacks {
  onSound?: (kind: 'pulse' | 'rail' | 'shotgun' | 'dash' | 'ability' | 'hit' | 'explosion' | 'pickup' | 'wave') => void;
  onShake?: (amount: number) => void;
  onLocalDamage?: () => void;
}

const EMPTY_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  aimX: 1,
  aimY: 0,
  firing: false,
  dash: false,
  ability: false,
};

export class ArenaEngine {
  mode: GameMode;
  obstacles: Obstacle[];
  fighters: Fighter[] = [];
  projectiles: Projectile[] = [];
  powerUps: PowerUp[] = [];
  particles: Particle[] = [];
  shockwaves: Shockwave[] = [];
  floatingTexts: FloatingText[] = [];
  killFeed: KillFeedItem[] = [];

  timeRemainingMs = MATCH_DURATION_MS;
  elapsedMs = 0;
  wave = 1;
  wavePauseMs = 0;
  matchOver = false;
  winnerId: string | null = null;
  winnerName = '';
  usedRevive = false;
  localPlayerId = 'local';

  private nextId = 1;
  private powerUpSpawnTimerMs = 4500;
  private lastDamageAt = new Map<string, number>();
  private callbacks: EngineCallbacks;

  constructor(mode: GameMode, callbacks: EngineCallbacks = {}) {
    this.mode = mode;
    this.obstacles = createArenaObstacles();
    this.callbacks = callbacks;
  }

  setupSoloOrHost(
    localPlayer: { id: string; name: string; classId: ClassId; skinId: SkinId },
    remotePeers: Array<{ id: string; name: string; classId: ClassId; skinId: SkinId }> = []
  ): void {
    this.localPlayerId = localPlayer.id;
    this.fighters = [];
    this.projectiles = [];
    this.powerUps = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.elapsedMs = 0;
    this.timeRemainingMs = MATCH_DURATION_MS;
    this.wave = 1;
    this.wavePauseMs = 0;
    this.matchOver = false;
    this.winnerId = null;
    this.winnerName = '';
    this.usedRevive = false;
    this.lastDamageAt.clear();

    const humans = [localPlayer, ...remotePeers];
    humans.forEach((h, idx) => {
      const team = this.mode === 'survival' ? 0 : idx + 1;
      this.fighters.push(this.createFighter(h.id, h.name, h.classId, h.skinId, team, false, false));
    });

    if (this.mode === 'brawl') {
      const targetFighters = Math.max(6, humans.length);
      const classIds: ClassId[] = ['vortex', 'spectre', 'titan'];
      const skinIds: SkinId[] = ['crimson_viper', 'solar_gold', 'violet_void', 'emerald_ghost'];
      for (let i = humans.length; i < targetFighters; i++) {
        this.fighters.push(
          this.createFighter(
            `bot-${i}`,
            BOT_NAMES[i % BOT_NAMES.length],
            classIds[i % classIds.length],
            skinIds[i % skinIds.length],
            i + 1,
            true,
            false
          )
        );
      }
    } else if (this.mode === 'duel') {
      if (humans.length < 2) {
        this.fighters.push(
          this.createFighter('bot-duel', 'APEX_RIVAL', 'spectre', 'crimson_viper', 2, true, false)
        );
      }
    } else if (this.mode === 'survival') {
      this.spawnWave(1);
    }

    // Seed initial arena pickups
    this.spawnPowerUp('shield');
    this.spawnPowerUp('overcharge');
  }

  addRemoteFighter(peer: { id: string; name: string; classId: ClassId; skinId: SkinId }): void {
    if (this.fighters.some((f) => f.id === peer.id)) return;
    const team = this.mode === 'survival' ? 0 : this.fighters.length + 10;
    // In brawl, replace one bot if arena already crowded
    if (this.mode === 'brawl') {
      const botIdx = this.fighters.findIndex((f) => f.isBot && !f.isEnemyMob);
      if (botIdx >= 0 && this.fighters.length >= 6) {
        this.fighters.splice(botIdx, 1);
      }
    }
    this.fighters.push(
      this.createFighter(peer.id, peer.name, peer.classId, peer.skinId, team, false, false)
    );
  }

  removeFighter(id: string): void {
    this.fighters = this.fighters.filter((f) => f.id !== id);
  }

  private createFighter(
    id: string,
    name: string,
    classId: ClassId,
    skinId: SkinId,
    team: number,
    isBot: boolean,
    isEnemyMob: boolean,
    mobKind?: Fighter['mobKind']
  ): Fighter {
    const spec = CLASSES[classId];
    const spawn = this.findSafeSpawn(isEnemyMob);
    let maxHp = spec.maxHp;
    let maxShield = spec.maxShield;
    let radius = spec.radius;

    if (isEnemyMob) {
      const waveScale = 1 + (this.wave - 1) * 0.14;
      if (mobKind === 'drone') {
        maxHp = Math.round(45 * waveScale);
        maxShield = 0;
        radius = 16;
      } else if (mobKind === 'charger') {
        maxHp = Math.round(85 * waveScale);
        maxShield = 20;
        radius = 21;
      } else if (mobKind === 'sniper') {
        maxHp = Math.round(60 * waveScale);
        maxShield = 30;
        radius = 18;
      } else if (mobKind === 'boss') {
        maxHp = Math.round(420 * waveScale);
        maxShield = Math.round(140 * waveScale);
        radius = 38;
      }
    }

    return {
      id,
      name,
      isBot,
      isEnemyMob,
      mobKind,
      team,
      classId,
      skinId,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      radius,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      alive: true,
      respawnTimerMs: 0,
      invulnTimerMs: isEnemyMob ? 350 : 1200,
      dashTimerMs: 0,
      dashCooldownMs: 0,
      abilityCooldownMs: 0,
      aegisTimerMs: 0,
      overchargeTimerMs: 0,
      speedBoostTimerMs: 0,
      fireCooldownMs: isEnemyMob ? 700 + Math.random() * 500 : 0,
      kills: 0,
      deaths: 0,
      score: 0,
      creditsEarned: 0,
      streak: 0,
      aiThinkTimerMs: 0,
      aiStrafeDir: Math.random() < 0.5 ? -1 : 1,
    };
  }

  private findSafeSpawn(edgePreferred: boolean): { x: number; y: number } {
    for (let attempt = 0; attempt < 30; attempt++) {
      let x = 140 + Math.random() * (ARENA_WIDTH - 280);
      let y = 140 + Math.random() * (ARENA_HEIGHT - 280);
      if (edgePreferred) {
        const edge = attempt % 4;
        if (edge === 0) x = 90 + Math.random() * 140;
        else if (edge === 1) x = ARENA_WIDTH - 90 - Math.random() * 140;
        else if (edge === 2) y = 90 + Math.random() * 140;
        else y = ARENA_HEIGHT - 90 - Math.random() * 140;
      }
      if (!this.collidesAnyObstacle(x, y, 42)) {
        return { x, y };
      }
    }
    return { x: ARENA_WIDTH * 0.5, y: ARENA_HEIGHT * 0.5 };
  }

  private collidesAnyObstacle(x: number, y: number, radius: number): boolean {
    for (const o of this.obstacles) {
      const cx = Math.max(o.x, Math.min(x, o.x + o.w));
      const cy = Math.max(o.y, Math.min(y, o.y + o.h));
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < radius * radius) return true;
    }
    return false;
  }

  private resolveObstaclesAndBounds(f: Fighter): void {
    f.x = Math.max(f.radius + 16, Math.min(ARENA_WIDTH - f.radius - 16, f.x));
    f.y = Math.max(f.radius + 16, Math.min(ARENA_HEIGHT - f.radius - 16, f.y));

    for (const o of this.obstacles) {
      const cx = Math.max(o.x, Math.min(f.x, o.x + o.w));
      const cy = Math.max(o.y, Math.min(f.y, o.y + o.h));
      const dx = f.x - cx;
      const dy = f.y - cy;
      const distSq = dx * dx + dy * dy;
      if (distSq < f.radius * f.radius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = f.radius - dist;
        if (distSq > 0.0001) {
          f.x += (dx / dist) * overlap;
          f.y += (dy / dist) * overlap;
        } else {
          f.y -= f.radius;
        }
      }
    }
  }

  spawnWave(waveNum: number): void {
    this.wave = waveNum;
    const count = 3 + waveNum * 2;
    for (let i = 0; i < count; i++) {
      let kind: Fighter['mobKind'] = 'drone';
      let classId: ClassId = 'vortex';
      let skinId: SkinId = 'crimson_viper';
      if (i % 4 === 2) {
        kind = 'charger';
        classId = 'titan';
        skinId = 'solar_gold';
      } else if (i % 5 === 4) {
        kind = 'sniper';
        classId = 'spectre';
        skinId = 'violet_void';
      }
      const mob = this.createFighter(
        `mob-w${waveNum}-${i}-${this.nextId++}`,
        kind.toUpperCase(),
        classId,
        skinId,
        99,
        true,
        true,
        kind
      );
      this.fighters.push(mob);
    }

    if (waveNum % 5 === 0) {
      const boss = this.createFighter(
        `boss-w${waveNum}-${this.nextId++}`,
        `OVERLORD MK.${waveNum / 5}`,
        'titan',
        'crimson_viper',
        99,
        true,
        true,
        'boss'
      );
      this.fighters.push(boss);
    }
    this.callbacks.onSound?.('wave');
  }

  revivePlayer(playerId: string): boolean {
    const p = this.fighters.find((f) => f.id === playerId && !f.isEnemyMob);
    if (!p) return false;
    this.usedRevive = true;
    this.matchOver = false;
    this.winnerId = null;
    this.winnerName = '';
    const spawn = this.findSafeSpawn(false);
    p.x = spawn.x;
    p.y = spawn.y;
    p.alive = true;
    p.hp = p.maxHp;
    p.shield = p.maxShield;
    p.invulnTimerMs = 2400;
    p.aegisTimerMs = 2400;
    this.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 10,
      maxRadius: 240,
      color: '#00ff9d',
      lifeMs: 360,
      maxLifeMs: 360,
    });
    this.floatingTexts.push({
      x: p.x,
      y: p.y - 36,
      vy: -55,
      text: 'SECOND WIND!',
      color: '#00ff9d',
      lifeMs: 1100,
      maxLifeMs: 1100,
    });
    return true;
  }

  step(dtMs: number, humanInputs: Map<string, PlayerInput>): void {
    const dt = Math.min(dtMs, 50) / 1000;
    const clampedMs = Math.min(dtMs, 50);

    // Always animate visual particles even if match ended
    this.updateVisuals(clampedMs, dt);
    if (this.matchOver) return;

    this.elapsedMs += clampedMs;

    if (this.mode !== 'survival') {
      this.timeRemainingMs = Math.max(0, this.timeRemainingMs - clampedMs);
    }

    // Periodic power-ups
    this.powerUpSpawnTimerMs -= clampedMs;
    if (this.powerUpSpawnTimerMs <= 0) {
      this.powerUpSpawnTimerMs = 6500;
      if (this.powerUps.length < 7) {
        const types: PowerUpType[] = ['medkit', 'shield', 'overcharge', 'speed', 'credits'];
        this.spawnPowerUp(types[Math.floor(Math.random() * types.length)]);
      }
    }

    // Update fighters
    for (const f of this.fighters) {
      if (!f.alive) {
        if (!f.isEnemyMob && this.mode !== 'survival') {
          f.respawnTimerMs -= clampedMs;
          if (f.respawnTimerMs <= 0) {
            const sp = this.findSafeSpawn(false);
            f.x = sp.x;
            f.y = sp.y;
            f.hp = f.maxHp;
            f.shield = f.maxShield;
            f.alive = true;
            f.invulnTimerMs = 1300;
          }
        }
        continue;
      }

      f.invulnTimerMs = Math.max(0, f.invulnTimerMs - clampedMs);
      f.dashTimerMs = Math.max(0, f.dashTimerMs - clampedMs);
      f.dashCooldownMs = Math.max(0, f.dashCooldownMs - clampedMs);
      f.abilityCooldownMs = Math.max(0, f.abilityCooldownMs - clampedMs);
      f.aegisTimerMs = Math.max(0, f.aegisTimerMs - clampedMs);
      f.overchargeTimerMs = Math.max(0, f.overchargeTimerMs - clampedMs);
      f.speedBoostTimerMs = Math.max(0, f.speedBoostTimerMs - clampedMs);
      f.fireCooldownMs = Math.max(0, f.fireCooldownMs - clampedMs);

      // Shield passive regen after 4s out of combat
      const lastHit = this.lastDamageAt.get(f.id) ?? -10000;
      if (this.elapsedMs - lastHit > 4000 && f.shield < f.maxShield) {
        f.shield = Math.min(f.maxShield, f.shield + 10 * dt);
      }

      const input = f.isBot
        ? this.computeBotInput(f, clampedMs)
        : humanInputs.get(f.id) ?? EMPTY_INPUT;

      this.applyFighterInput(f, input, dt);
      this.resolveObstaclesAndBounds(f);
    }

    // Update projectiles
    this.updateProjectiles(clampedMs, dt);

    // Update power-ups
    this.updatePowerUps(clampedMs);

    // Survival wave progression
    if (this.mode === 'survival') {
      const aliveMobs = this.fighters.filter((f) => f.isEnemyMob && f.alive).length;
      if (aliveMobs === 0) {
        if (this.wavePauseMs <= 0) {
          this.wavePauseMs = 2400;
          // Award wave clear bonus
          for (const p of this.fighters) {
            if (!p.isEnemyMob) {
              p.score += 150 * this.wave;
              p.creditsEarned += 15 + this.wave * 3;
              if (p.alive) {
                p.hp = Math.min(p.maxHp, p.hp + 20);
                p.shield = Math.min(p.maxShield, p.shield + 20);
              }
            }
          }
        } else {
          this.wavePauseMs -= clampedMs;
          if (this.wavePauseMs <= 0) {
            this.fighters = this.fighters.filter((f) => !f.isEnemyMob);
            this.spawnWave(this.wave + 1);
          }
        }
      }

      const anyHumanAlive = this.fighters.some((f) => !f.isEnemyMob && f.alive);
      if (!anyHumanAlive) {
        this.finishMatch('SURVIVAL OVER', null);
      }
    } else {
      const targetKills = this.mode === 'duel' ? 7 : 15;
      const topFighter = [...this.fighters].sort((a, b) => b.kills - a.kills || b.score - a.score)[0];
      if (topFighter && (topFighter.kills >= targetKills || this.timeRemainingMs <= 0)) {
        this.finishMatch(topFighter.name, topFighter.id);
      }
    }
  }

  private applyFighterInput(f: Fighter, input: PlayerInput, dt: number): void {
    const spec = CLASSES[f.classId];
    let mx = input.moveX;
    let my = input.moveY;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    if (Math.hypot(input.aimX, input.aimY) > 0.05) {
      f.aimAngle = Math.atan2(input.aimY, input.aimX);
    }

    // Dash
    if (input.dash && f.dashCooldownMs <= 0 && !f.isEnemyMob) {
      const dashDirX = len > 0.1 ? mx : Math.cos(f.aimAngle);
      const dashDirY = len > 0.1 ? my : Math.sin(f.aimAngle);
      f.vx = dashDirX * 920;
      f.vy = dashDirY * 920;
      f.dashTimerMs = 170;
      f.invulnTimerMs = Math.max(f.invulnTimerMs, 190);
      f.dashCooldownMs = spec.dashCooldownMs;
      this.spawnParticles(f.x, f.y, SKINS[f.skinId].primary, 12, 220);
      if (f.id === this.localPlayerId) this.callbacks.onSound?.('dash');
    }

    // Special Ability
    if (input.ability && f.abilityCooldownMs <= 0 && !f.isEnemyMob) {
      this.triggerAbility(f);
    }

    const baseSpeed = f.isEnemyMob
      ? f.mobKind === 'charger'
        ? 300
        : f.mobKind === 'boss'
          ? 200
          : f.mobKind === 'sniper'
            ? 205
            : 235
      : spec.speed;
    const boost = f.speedBoostTimerMs > 0 ? 1.35 : 1;

    if (f.dashTimerMs > 0) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      this.spawnParticles(f.x, f.y, SKINS[f.skinId].primary, 1, 90);
    } else {
      f.vx = mx * baseSpeed * boost;
      f.vy = my * baseSpeed * boost;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }

    // Firing
    if (input.firing && f.fireCooldownMs <= 0) {
      this.fireWeapon(f);
    }
  }

  private triggerAbility(f: Fighter): void {
    const spec = CLASSES[f.classId];
    f.abilityCooldownMs = spec.abilityCooldownMs;
    if (f.id === this.localPlayerId) this.callbacks.onSound?.('ability');

    if (f.classId === 'vortex') {
      // EMP Nova
      this.shockwaves.push({
        x: f.x,
        y: f.y,
        radius: 15,
        maxRadius: 230,
        color: '#00f5ff',
        lifeMs: 320,
        maxLifeMs: 320,
      });
      this.callbacks.onShake?.(9);
      for (const other of this.fighters) {
        if (!other.alive || other.team === f.team) continue;
        const dx = other.x - f.x;
        const dy = other.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d < 230) {
          this.applyDamage(other, 45, f);
          const nx = d > 0 ? dx / d : 1;
          const ny = d > 0 ? dy / d : 0;
          other.x += nx * 42;
          other.y += ny * 42;
          this.resolveObstaclesAndBounds(other);
        }
      }
    } else if (f.classId === 'spectre') {
      // Blink Strike: teleport forward safely + 3 piercing shards
      const stepDist = 230;
      const cos = Math.cos(f.aimAngle);
      const sin = Math.sin(f.aimAngle);
      for (let t = stepDist; t >= 40; t -= 25) {
        const tx = Math.max(40, Math.min(ARENA_WIDTH - 40, f.x + cos * t));
        const ty = Math.max(40, Math.min(ARENA_HEIGHT - 40, f.y + sin * t));
        if (!this.collidesAnyObstacle(tx, ty, f.radius + 4)) {
          this.spawnParticles(f.x, f.y, '#ff2e93', 14, 240);
          f.x = tx;
          f.y = ty;
          break;
        }
      }
      f.invulnTimerMs = Math.max(f.invulnTimerMs, 250);
      for (const offset of [-0.16, 0, 0.16]) {
        const ang = f.aimAngle + offset;
        this.projectiles.push({
          id: this.nextId++,
          ownerId: f.id,
          team: f.team,
          x: f.x + Math.cos(ang) * (f.radius + 8),
          y: f.y + Math.sin(ang) * (f.radius + 8),
          vx: Math.cos(ang) * 1400,
          vy: Math.sin(ang) * 1400,
          radius: 6,
          damage: 34,
          color: '#ff2e93',
          lifeMs: 850,
          maxLifeMs: 850,
          piercing: true,
          hitIds: [],
        });
      }
    } else {
      // Titan Aegis Core
      f.shield = Math.min(f.maxShield, f.shield + 50);
      f.aegisTimerMs = 3000;
      this.shockwaves.push({
        x: f.x,
        y: f.y,
        radius: 10,
        maxRadius: 145,
        color: '#ffb800',
        lifeMs: 280,
        maxLifeMs: 280,
      });
    }
  }

  private fireWeapon(f: Fighter): void {
    const spec = CLASSES[f.classId];
    const rateMult = f.overchargeTimerMs > 0 ? 0.56 : 1;

    if (f.isEnemyMob) {
      if (f.mobKind === 'boss') {
        f.fireCooldownMs = 820;
        const count = 8;
        for (let i = 0; i < count; i++) {
          const ang = f.aimAngle + (i * Math.PI * 2) / count;
          this.projectiles.push({
            id: this.nextId++,
            ownerId: f.id,
            team: f.team,
            x: f.x + Math.cos(ang) * (f.radius + 8),
            y: f.y + Math.sin(ang) * (f.radius + 8),
            vx: Math.cos(ang) * 520,
            vy: Math.sin(ang) * 520,
            radius: 8,
            damage: 18,
            color: '#ff2a5f',
            lifeMs: 1800,
            maxLifeMs: 1800,
            piercing: false,
            hitIds: [],
          });
        }
        return;
      }

      f.fireCooldownMs = f.mobKind === 'sniper' ? 1350 : 950;
      const speed = f.mobKind === 'sniper' ? 760 : 480;
      const dmg = f.mobKind === 'sniper' ? 22 : 12;
      this.projectiles.push({
        id: this.nextId++,
        ownerId: f.id,
        team: f.team,
        x: f.x + Math.cos(f.aimAngle) * (f.radius + 6),
        y: f.y + Math.sin(f.aimAngle) * (f.radius + 6),
        vx: Math.cos(f.aimAngle) * speed,
        vy: Math.sin(f.aimAngle) * speed,
        radius: 6,
        damage: dmg,
        color: '#ff3b6b',
        lifeMs: 1600,
        maxLifeMs: 1600,
        piercing: false,
        hitIds: [],
      });
      return;
    }

    f.fireCooldownMs = spec.fireRateMs * rateMult;
    const color = SKINS[f.skinId]?.primary ?? spec.color;

    for (let i = 0; i < spec.pellets; i++) {
      const jitter = (Math.random() - 0.5) * spec.spreadRad;
      const ang = f.aimAngle + jitter;
      this.projectiles.push({
        id: this.nextId++,
        ownerId: f.id,
        team: f.team,
        x: f.x + Math.cos(ang) * (f.radius + 8),
        y: f.y + Math.sin(ang) * (f.radius + 8),
        vx: Math.cos(ang) * spec.bulletSpeed,
        vy: Math.sin(ang) * spec.bulletSpeed,
        radius: f.classId === 'spectre' ? 5 : 4.5,
        damage: spec.bulletDamage,
        color,
        lifeMs: spec.bulletLifeMs,
        maxLifeMs: spec.bulletLifeMs,
        piercing: spec.piercing,
        hitIds: [],
      });
    }

    if (f.id === this.localPlayerId) {
      const soundKind = f.classId === 'spectre' ? 'rail' : f.classId === 'titan' ? 'shotgun' : 'pulse';
      this.callbacks.onSound?.(soundKind);
    }
  }

  private computeBotInput(bot: Fighter, dtMs: number): PlayerInput {
    // Find nearest hostile fighter
    let target: Fighter | null = null;
    let bestDist = Infinity;
    for (const other of this.fighters) {
      if (!other.alive || other.team === bot.team) continue;
      const d = Math.hypot(other.x - bot.x, other.y - bot.y);
      if (d < bestDist) {
        bestDist = d;
        target = other;
      }
    }

    if (!target) {
      return EMPTY_INPUT;
    }

    bot.aiThinkTimerMs = (bot.aiThinkTimerMs ?? 0) - dtMs;
    if (bot.aiThinkTimerMs <= 0) {
      bot.aiThinkTimerMs = 600 + Math.random() * 600;
      bot.aiStrafeDir = Math.random() < 0.5 ? -1 : 1;
    }

    const dx = target.x - bot.x;
    const dy = target.y - bot.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = dx / dist;
    const ny = dy / dist;

    // Seek nearby pickup if low HP and not an enemy mob
    let moveX = 0;
    let moveY = 0;
    if (!bot.isEnemyMob && bot.hp < bot.maxHp * 0.45 && this.powerUps.length > 0) {
      const p = this.powerUps[0];
      const pd = Math.max(1, Math.hypot(p.x - bot.x, p.y - bot.y));
      moveX = (p.x - bot.x) / pd;
      moveY = (p.y - bot.y) / pd;
    } else if (bot.isEnemyMob && bot.mobKind === 'charger') {
      moveX = nx;
      moveY = ny;
    } else {
      const idealDist = bot.classId === 'titan' ? 210 : bot.classId === 'spectre' ? 460 : 310;
      const approach = dist > idealDist ? 0.8 : dist < idealDist * 0.65 ? -0.7 : 0;
      const strafe = bot.aiStrafeDir ?? 1;
      moveX = nx * approach - ny * strafe * 0.75;
      moveY = ny * approach + nx * strafe * 0.75;
    }

    const shouldShoot = dist < 860;
    const shouldDash = !bot.isEnemyMob && bot.dashCooldownMs <= 0 && dist < 240 && Math.random() < 0.04;
    const shouldAbility = !bot.isEnemyMob && bot.abilityCooldownMs <= 0 && dist < 240 && Math.random() < 0.05;

    return {
      moveX,
      moveY,
      aimX: nx,
      aimY: ny,
      firing: shouldShoot,
      dash: shouldDash,
      ability: shouldAbility,
    };
  }

  private updateProjectiles(clampedMs: number, dt: number): void {
    const aliveProjectiles: Projectile[] = [];

    for (const p of this.projectiles) {
      p.lifeMs -= clampedMs;
      if (p.lifeMs <= 0) continue;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < 10 || p.x > ARENA_WIDTH - 10 || p.y < 10 || p.y > ARENA_HEIGHT - 10) {
        this.spawnParticles(p.x, p.y, p.color, 4, 130);
        continue;
      }

      if (this.collidesAnyObstacle(p.x, p.y, p.radius)) {
        this.spawnParticles(p.x, p.y, p.color, 5, 140);
        continue;
      }

      let consumed = false;
      for (const f of this.fighters) {
        if (!f.alive || f.team === p.team || f.invulnTimerMs > 0) continue;
        if (p.hitIds.includes(f.id)) continue;

        const dx = f.x - p.x;
        const dy = f.y - p.y;
        const hitR = f.radius + p.radius;
        if (dx * dx + dy * dy <= hitR * hitR) {
          p.hitIds.push(f.id);
          const owner = this.fighters.find((o) => o.id === p.ownerId);
          this.applyDamage(f, p.damage, owner);
          this.spawnParticles(p.x, p.y, p.color, 7, 170);
          if (!p.piercing) {
            consumed = true;
            break;
          }
        }
      }

      if (!consumed) {
        aliveProjectiles.push(p);
      }
    }

    this.projectiles = aliveProjectiles;
  }

  applyDamage(victim: Fighter, rawAmount: number, attacker?: Fighter): void {
    if (!victim.alive || victim.invulnTimerMs > 0) return;

    const damageMult = victim.aegisTimerMs > 0 ? 0.55 : 1;
    let remaining = Math.max(1, Math.round(rawAmount * damageMult));
    this.lastDamageAt.set(victim.id, this.elapsedMs);

    if (victim.shield > 0) {
      const absorbed = Math.min(victim.shield, remaining);
      victim.shield -= absorbed;
      remaining -= absorbed;
    }
    victim.hp = Math.max(0, victim.hp - remaining);

    this.floatingTexts.push({
      x: victim.x + (Math.random() - 0.5) * 16,
      y: victim.y - victim.radius - 6,
      vy: -48,
      text: `-${Math.round(rawAmount * damageMult)}`,
      color: victim.shield > 0 ? '#00f5ff' : '#ff477e',
      lifeMs: 550,
      maxLifeMs: 550,
    });

    if (attacker?.id === this.localPlayerId) {
      this.callbacks.onSound?.('hit');
    }
    if (victim.id === this.localPlayerId) {
      this.callbacks.onLocalDamage?.();
      this.callbacks.onShake?.(5);
    }

    if (victim.hp <= 0) {
      this.handleDeath(victim, attacker);
    }
  }

  private handleDeath(victim: Fighter, attacker?: Fighter): void {
    victim.alive = false;
    victim.deaths += 1;
    victim.streak = 0;
    victim.respawnTimerMs = 2600;

    this.spawnParticles(victim.x, victim.y, SKINS[victim.skinId].primary, 24, 310);
    this.shockwaves.push({
      x: victim.x,
      y: victim.y,
      radius: 10,
      maxRadius: victim.mobKind === 'boss' ? 220 : 100,
      color: '#ff2e93',
      lifeMs: 320,
      maxLifeMs: 320,
    });
    this.callbacks.onSound?.('explosion');
    this.callbacks.onShake?.(victim.mobKind === 'boss' ? 16 : 8);

    // Drop credits pickup
    this.powerUps.push({
      id: this.nextId++,
      type: 'credits',
      x: victim.x,
      y: victim.y,
      radius: 13,
      lifeMs: 14000,
      value: victim.mobKind === 'boss' ? 80 : 12,
    });

    if (attacker) {
      attacker.kills += 1;
      attacker.streak += 1;
      const pts = victim.mobKind === 'boss' ? 600 : victim.isEnemyMob ? 100 : 250;
      attacker.score += pts + attacker.streak * 25;
      attacker.creditsEarned += victim.mobKind === 'boss' ? 50 : victim.isEnemyMob ? 6 : 18;
    }

    this.killFeed.unshift({
      id: this.nextId++,
      killer: attacker ? attacker.name : 'ARENA',
      victim: victim.name,
      color: attacker ? SKINS[attacker.skinId].primary : '#ff2e93',
      ttlMs: 4200,
    });
    if (this.killFeed.length > 4) this.killFeed.length = 4;
  }

  private spawnPowerUp(type: PowerUpType): void {
    const pos = this.findSafeSpawn(false);
    this.powerUps.push({
      id: this.nextId++,
      type,
      x: pos.x,
      y: pos.y,
      radius: 15,
      lifeMs: 18000,
      value: type === 'credits' ? 20 : 45,
    });
  }

  private updatePowerUps(clampedMs: number): void {
    const keep: PowerUp[] = [];
    for (const p of this.powerUps) {
      p.lifeMs -= clampedMs;
      if (p.lifeMs <= 0) continue;

      let picked = false;
      for (const f of this.fighters) {
        if (!f.alive || f.isEnemyMob) continue;
        const dx = f.x - p.x;
        const dy = f.y - p.y;
        const r = f.radius + p.radius + 6;
        if (dx * dx + dy * dy <= r * r) {
          picked = true;
          this.applyPowerUp(f, p);
          break;
        }
      }
      if (!picked) keep.push(p);
    }
    this.powerUps = keep;
  }

  private applyPowerUp(f: Fighter, p: PowerUp): void {
    let label = '';
    let color = '#00ff9d';
    if (p.type === 'medkit') {
      f.hp = Math.min(f.maxHp, f.hp + p.value);
      label = `+${p.value} HP`;
      color = '#00ff9d';
    } else if (p.type === 'shield') {
      f.shield = Math.min(f.maxShield, f.shield + p.value);
      label = `+${p.value} SHIELD`;
      color = '#00f5ff';
    } else if (p.type === 'overcharge') {
      f.overchargeTimerMs = 5500;
      label = 'OVERCHARGE!';
      color = '#ff2e93';
    } else if (p.type === 'speed') {
      f.speedBoostTimerMs = 5500;
      label = 'HYPER SPEED!';
      color = '#b44cff';
    } else if (p.type === 'credits') {
      f.creditsEarned += p.value;
      f.score += p.value * 3;
      label = `+${p.value} CR`;
      color = '#ffd000';
    }

    this.floatingTexts.push({
      x: f.x,
      y: f.y - 28,
      vy: -45,
      text: label,
      color,
      lifeMs: 850,
      maxLifeMs: 850,
    });
    if (f.id === this.localPlayerId) this.callbacks.onSound?.('pickup');
  }

  private spawnParticles(x: number, y: number, color: string, count: number, maxSpeed: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 260) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * maxSpeed;
      const life = 220 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 2 + Math.random() * 3,
        color,
        lifeMs: life,
        maxLifeMs: life,
      });
    }
  }

  private updateVisuals(clampedMs: number, dt: number): void {
    this.particles = this.particles.filter((pt) => {
      pt.lifeMs -= clampedMs;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      return pt.lifeMs > 0;
    });

    this.shockwaves = this.shockwaves.filter((sw) => {
      sw.lifeMs -= clampedMs;
      const t = 1 - Math.max(0, sw.lifeMs) / sw.maxLifeMs;
      sw.radius = sw.maxRadius * t;
      return sw.lifeMs > 0;
    });

    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.lifeMs -= clampedMs;
      ft.y += ft.vy * dt;
      return ft.lifeMs > 0;
    });

    this.killFeed = this.killFeed.filter((kf) => {
      kf.ttlMs -= clampedMs;
      return kf.ttlMs > 0;
    });
  }

  private finishMatch(winnerName: string, winnerId: string | null): void {
    this.matchOver = true;
    this.winnerName = winnerName;
    this.winnerId = winnerId;
  }

  getMatchSummary(playerId: string): MatchSummary {
    const p = this.fighters.find((f) => f.id === playerId) ?? this.fighters[0];
    const victory =
      this.mode === 'survival'
        ? this.wave >= 5
        : this.winnerId === playerId;
    const baseCredits = Math.max(
      20,
      (p?.creditsEarned ?? 0) + (victory ? 45 : 15) + (this.mode === 'survival' ? this.wave * 12 : 0)
    );
    return {
      mode: this.mode,
      victory,
      winnerName: this.winnerName,
      waveReached: this.wave,
      kills: p?.kills ?? 0,
      deaths: p?.deaths ?? 0,
      score: p?.score ?? 0,
      baseCredits,
      durationSec: Math.round(this.elapsedMs / 1000),
      usedRevive: this.usedRevive,
    };
  }

  getSnapshot(): EngineSnapshot {
    return {
      mode: this.mode,
      timeRemainingMs: this.timeRemainingMs,
      elapsedMs: this.elapsedMs,
      wave: this.wave,
      wavePauseMs: this.wavePauseMs,
      matchOver: this.matchOver,
      winnerId: this.winnerId,
      winnerName: this.winnerName,
      fighters: this.fighters.map((f) => ({ ...f })),
      projectiles: this.projectiles.map((p) => ({ ...p, hitIds: [...p.hitIds] })),
      powerUps: this.powerUps.map((p) => ({ ...p })),
      shockwaves: this.shockwaves.map((s) => ({ ...s })),
      killFeed: this.killFeed.map((k) => ({ ...k })),
    };
  }

  applySnapshot(snap: EngineSnapshot): void {
    this.mode = snap.mode;
    this.timeRemainingMs = snap.timeRemainingMs;
    this.elapsedMs = snap.elapsedMs;
    this.wave = snap.wave;
    this.wavePauseMs = snap.wavePauseMs;
    this.matchOver = snap.matchOver;
    this.winnerId = snap.winnerId;
    this.winnerName = snap.winnerName;
    this.fighters = snap.fighters;
    this.projectiles = snap.projectiles;
    this.powerUps = snap.powerUps;
    this.shockwaves = snap.shockwaves;
    this.killFeed = snap.killFeed;
  }
}
