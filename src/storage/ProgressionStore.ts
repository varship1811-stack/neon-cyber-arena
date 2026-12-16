import { MONETIZATION_CONFIG } from '../config/monetization.config.ts';
import { SKINS } from '../game/constants.ts';
import type { ClassId, MatchSummary, SaveData, SkinId } from '../types/game.ts';

const STORAGE_KEY = 'neon_cyber_arena_save_v1';

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageBackend {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  const memory = new Map<string, string>();
  return {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, v),
  };
}

export function createDefaultSave(): SaveData {
  return {
    nickname: 'CYBER_' + Math.floor(100 + Math.random() * 900),
    credits: 120,
    xp: 0,
    bestScore: 0,
    bestWave: 0,
    totalKills: 0,
    matchesPlayed: 0,
    selectedClass: 'vortex',
    selectedSkin: 'cyan_default',
    unlockedSkins: ['cyan_default'],
    sfxVolume: 0.7,
    musicVolume: 0.3,
    lastDailyCrateIso: '',
    supporterUnlocked: false,
  };
}

export class ProgressionStore {
  private storage: StorageBackend;
  private data: SaveData;

  constructor(storage?: StorageBackend) {
    this.storage = storage ?? getDefaultStorage();
    this.data = this.load();
  }

  private load(): SaveData {
    const def = createDefaultSave();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        ...def,
        ...parsed,
        unlockedSkins: Array.isArray(parsed.unlockedSkins)
          ? Array.from(new Set<SkinId>(['cyan_default', ...parsed.unlockedSkins]))
          : ['cyan_default'],
      };
    } catch {
      return def;
    }
  }

  private save(): void {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota errors in restricted webviews
    }
  }

  getData(): SaveData {
    return { ...this.data, unlockedSkins: [...this.data.unlockedSkins] };
  }

  setNickname(name: string): void {
    const cleaned = name.trim().slice(0, 14).toUpperCase();
    if (cleaned) {
      this.data.nickname = cleaned;
      this.save();
    }
  }

  setSelectedClass(classId: ClassId): void {
    this.data.selectedClass = classId;
    this.save();
  }

  setAudioVolumes(sfx: number, music: number): void {
    this.data.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.data.musicVolume = Math.max(0, Math.min(1, music));
    this.save();
  }

  selectOrBuySkin(skinId: SkinId): { ok: boolean; reason?: string } {
    const spec = SKINS[skinId];
    if (!spec) return { ok: false, reason: 'Unknown skin' };

    if (this.data.unlockedSkins.includes(skinId)) {
      this.data.selectedSkin = skinId;
      this.save();
      return { ok: true };
    }

    if (this.data.credits < spec.cost) {
      return { ok: false, reason: `Need ${spec.cost} Credits` };
    }

    this.data.credits -= spec.cost;
    this.data.unlockedSkins.push(skinId);
    this.data.selectedSkin = skinId;
    this.save();
    return { ok: true };
  }

  addCredits(amount: number): number {
    if (amount <= 0) return this.data.credits;
    this.data.credits += Math.floor(amount);
    this.save();
    return this.data.credits;
  }

  recordMatch(summary: MatchSummary, creditMultiplier = 1): number {
    const earned = Math.max(10, Math.floor(summary.baseCredits * creditMultiplier));
    this.data.credits += earned;
    this.data.xp += Math.max(25, Math.floor(summary.score * 0.25) + summary.kills * 15);
    this.data.totalKills += summary.kills;
    this.data.matchesPlayed += 1;
    if (summary.score > this.data.bestScore) this.data.bestScore = summary.score;
    if (summary.waveReached > this.data.bestWave) this.data.bestWave = summary.waveReached;
    this.save();
    return earned;
  }

  canClaimDailyCrate(now = new Date()): boolean {
    if (!this.data.lastDailyCrateIso) return true;
    const today = now.toISOString().slice(0, 10);
    return this.data.lastDailyCrateIso !== today;
  }

  claimDailyCrate(now = new Date()): { ok: boolean; credits: number } {
    if (!this.canClaimDailyCrate(now)) {
      return { ok: false, credits: 0 };
    }
    this.data.lastDailyCrateIso = now.toISOString().slice(0, 10);
    const reward = MONETIZATION_CONFIG.dailyCrateCredits;
    this.data.credits += reward;
    this.save();
    return { ok: true, credits: reward };
  }

  unlockSupporterPack(): void {
    if (!this.data.supporterUnlocked) {
      this.data.supporterUnlocked = true;
      this.data.credits += 500;
      for (const id of Object.keys(SKINS) as SkinId[]) {
        if (!this.data.unlockedSkins.includes(id)) {
          this.data.unlockedSkins.push(id);
        }
      }
      this.save();
    }
  }
}
