import { describe, expect, it } from 'vitest';
import { ProgressionStore } from '../src/storage/ProgressionStore.ts';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe('ProgressionStore', () => {
  it('claims daily crate once per calendar day and buys skins', () => {
    const store = new ProgressionStore(makeMemoryStorage());
    const day = new Date('2026-12-16T10:00:00Z');

    const first = store.claimDailyCrate(day);
    expect(first.ok).toBe(true);
    expect(first.credits).toBe(150);

    const second = store.claimDailyCrate(day);
    expect(second.ok).toBe(false);

    // Initial 120 + 150 = 270 -> enough to buy Crimson Viper (250 CR)
    const buy = store.selectOrBuySkin('crimson_viper');
    expect(buy.ok).toBe(true);
    expect(store.getData().selectedSkin).toBe('crimson_viper');
    expect(store.getData().credits).toBe(20);
  });

  it('records match summary and updates best score and wave', () => {
    const store = new ProgressionStore(makeMemoryStorage());
    const earned = store.recordMatch({
      mode: 'survival',
      victory: true,
      winnerName: 'P1',
      waveReached: 7,
      kills: 24,
      deaths: 1,
      score: 3400,
      baseCredits: 140,
      durationSec: 185,
      usedRevive: false,
    });

    expect(earned).toBe(140);
    const data = store.getData();
    expect(data.bestScore).toBe(3400);
    expect(data.bestWave).toBe(7);
    expect(data.totalKills).toBe(24);
    expect(data.matchesPlayed).toBe(1);
  });
});
