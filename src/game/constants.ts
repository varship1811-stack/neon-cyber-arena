import type { ClassId, ClassSpec, Obstacle, SkinId, SkinSpec } from '../types/game.ts';

export const ARENA_WIDTH = 2200;
export const ARENA_HEIGHT = 1500;
export const MATCH_DURATION_MS = 180_000; // 3 minutes for Brawl / Duel

export const CLASSES: Record<ClassId, ClassSpec> = {
  vortex: {
    id: 'vortex',
    name: 'VORTEX',
    tagline: 'Rapid Pulse Striker • EMP Shockwave',
    color: '#00f5ff',
    maxHp: 120,
    maxShield: 60,
    speed: 350,
    radius: 20,
    fireRateMs: 135,
    bulletSpeed: 980,
    bulletDamage: 16,
    pellets: 1,
    spreadRad: 0.04,
    piercing: false,
    bulletLifeMs: 1050,
    dashCooldownMs: 1600,
    abilityName: 'EMP NOVA',
    abilityDesc: 'Blasts a 220px shockwave dealing 45 dmg & knocking back foes.',
    abilityCooldownMs: 6500,
  },
  spectre: {
    id: 'spectre',
    name: 'SPECTRE',
    tagline: 'Piercing Railgun • Phase Blink',
    color: '#ff2e93',
    maxHp: 95,
    maxShield: 50,
    speed: 385,
    radius: 18,
    fireRateMs: 420,
    bulletSpeed: 1450,
    bulletDamage: 48,
    pellets: 1,
    spreadRad: 0.005,
    piercing: true,
    bulletLifeMs: 1100,
    dashCooldownMs: 1350,
    abilityName: 'BLINK STRIKE',
    abilityDesc: 'Teleports forward, firing a 3-bolt fan of piercing rail shards.',
    abilityCooldownMs: 5500,
  },
  titan: {
    id: 'titan',
    name: 'TITAN',
    tagline: 'Plasma Scattergun • Energy Aegis',
    color: '#ffb800',
    maxHp: 175,
    maxShield: 90,
    speed: 295,
    radius: 24,
    fireRateMs: 460,
    bulletSpeed: 840,
    bulletDamage: 13,
    pellets: 5,
    spreadRad: 0.34,
    piercing: false,
    bulletLifeMs: 540,
    dashCooldownMs: 2100,
    abilityName: 'AEGIS CORE',
    abilityDesc: 'Restores +50 Shield and grants 3s of heavy damage reduction.',
    abilityCooldownMs: 8000,
  },
};

export const SKINS: Record<SkinId, SkinSpec> = {
  cyan_default: {
    id: 'cyan_default',
    name: 'Cyber Default',
    primary: '#00f5ff',
    accent: '#ffffff',
    cost: 0,
  },
  crimson_viper: {
    id: 'crimson_viper',
    name: 'Crimson Viper',
    primary: '#ff2a5f',
    accent: '#ff9e00',
    cost: 250,
  },
  solar_gold: {
    id: 'solar_gold',
    name: 'Solar Prestige',
    primary: '#ffd000',
    accent: '#fff4b8',
    cost: 500,
  },
  violet_void: {
    id: 'violet_void',
    name: 'Void Phantom',
    primary: '#b44cff',
    accent: '#00f5ff',
    cost: 750,
  },
  emerald_ghost: {
    id: 'emerald_ghost',
    name: 'Emerald Matrix',
    primary: '#00ff9d',
    accent: '#b8ffe6',
    cost: 1000,
  },
};

export const BOT_NAMES = [
  'CYBER_KAI',
  'NOVA_77',
  'ZERO_COOL',
  'HEX_BLADE',
  'PULSE_BOT',
  'VALKYRIE',
  'SHADOW_OS',
  'APEX_NODE',
];

export function createArenaObstacles(): Obstacle[] {
  return [
    // Four symmetrical tactical cover blocks around center
    { x: 640, y: 420, w: 150, h: 90, accent: '#00f5ff' },
    { x: 1410, y: 420, w: 150, h: 90, accent: '#00f5ff' },
    { x: 640, y: 990, w: 150, h: 90, accent: '#ff2e93' },
    { x: 1410, y: 990, w: 150, h: 90, accent: '#ff2e93' },
    // Center Split Pillars
    { x: 1055, y: 540, w: 90, h: 120, accent: '#b44cff' },
    { x: 1055, y: 840, w: 90, h: 120, accent: '#b44cff' },
    // Flank Cover
    { x: 300, y: 690, w: 110, h: 120, accent: '#ffb800' },
    { x: 1790, y: 690, w: 110, h: 120, accent: '#ffb800' },
  ];
}
