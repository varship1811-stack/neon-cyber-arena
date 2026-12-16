export type ClassId = 'vortex' | 'spectre' | 'titan';
export type GameMode = 'brawl' | 'survival' | 'duel';
export type SkinId = 'cyan_default' | 'crimson_viper' | 'solar_gold' | 'violet_void' | 'emerald_ghost';

export type PowerUpType = 'medkit' | 'shield' | 'overcharge' | 'speed' | 'credits';

export interface ClassSpec {
  id: ClassId;
  name: string;
  tagline: string;
  color: string;
  maxHp: number;
  maxShield: number;
  speed: number;
  radius: number;
  fireRateMs: number;
  bulletSpeed: number;
  bulletDamage: number;
  pellets: number;
  spreadRad: number;
  piercing: boolean;
  bulletLifeMs: number;
  dashCooldownMs: number;
  abilityName: string;
  abilityDesc: string;
  abilityCooldownMs: number;
}

export interface SkinSpec {
  id: SkinId;
  name: string;
  primary: string;
  accent: string;
  cost: number;
}

export interface PlayerInput {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  firing: boolean;
  dash: boolean;
  ability: boolean;
}

export interface Fighter {
  id: string;
  name: string;
  isBot: boolean;
  isEnemyMob: boolean;
  mobKind?: 'drone' | 'charger' | 'sniper' | 'boss';
  team: number; // 0 = players in survival, unique per fighter in brawl/duel, 99 = wave mobs
  classId: ClassId;
  skinId: SkinId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  respawnTimerMs: number;
  invulnTimerMs: number;
  dashTimerMs: number;
  dashCooldownMs: number;
  abilityCooldownMs: number;
  aegisTimerMs: number;
  overchargeTimerMs: number;
  speedBoostTimerMs: number;
  fireCooldownMs: number;
  kills: number;
  deaths: number;
  score: number;
  creditsEarned: number;
  streak: number;
  aiThinkTimerMs?: number;
  aiStrafeDir?: number;
}

export interface Projectile {
  id: number;
  ownerId: string;
  team: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
  piercing: boolean;
  hitIds: string[];
}

export interface PowerUp {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  radius: number;
  lifeMs: number;
  value: number;
}

export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  accent: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface KillFeedItem {
  id: number;
  killer: string;
  victim: string;
  color: string;
  ttlMs: number;
}

export interface MatchSummary {
  mode: GameMode;
  victory: boolean;
  winnerName: string;
  waveReached: number;
  kills: number;
  deaths: number;
  score: number;
  baseCredits: number;
  durationSec: number;
  usedRevive: boolean;
}

export interface EngineSnapshot {
  mode: GameMode;
  timeRemainingMs: number;
  elapsedMs: number;
  wave: number;
  wavePauseMs: number;
  matchOver: boolean;
  winnerId: string | null;
  winnerName: string;
  fighters: Fighter[];
  projectiles: Projectile[];
  powerUps: PowerUp[];
  shockwaves: Shockwave[];
  killFeed: KillFeedItem[];
}

export type NetMessage =
  | { type: 'hello'; name: string; classId: ClassId; skinId: SkinId }
  | { type: 'welcome'; playerId: string; mode: GameMode; obstacles: Obstacle[] }
  | { type: 'input'; input: PlayerInput }
  | { type: 'snapshot'; snapshot: EngineSnapshot }
  | { type: 'event'; kind: 'kill' | 'wave' | 'revive' | 'hit'; payload?: string }
  | { type: 'restart'; mode: GameMode };

export interface SaveData {
  nickname: string;
  credits: number;
  xp: number;
  bestScore: number;
  bestWave: number;
  totalKills: number;
  matchesPlayed: number;
  selectedClass: ClassId;
  selectedSkin: SkinId;
  unlockedSkins: SkinId[];
  sfxVolume: number;
  musicVolume: number;
  lastDailyCrateIso: string;
  supporterUnlocked: boolean;
}
