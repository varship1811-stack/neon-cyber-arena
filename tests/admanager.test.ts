import { describe, expect, it, vi } from 'vitest';
import { AdManager } from '../src/monetization/AdManager.ts';

describe('AdManager', () => {
  it('defaults to standalone and grants simulated rewarded ads', async () => {
    const mgr = new AdManager({});
    const provider = await mgr.init();
    expect(provider).toBe('standalone');

    const reward = await mgr.showRewarded('double_credits');
    expect(reward.success).toBe(true);
    expect(reward.provider).toBe('standalone');
  });

  it('integrates with CrazyGames SDK v3 lifecycle and rewarded ads', async () => {
    const gameplayStart = vi.fn();
    const gameplayStop = vi.fn();
    const requestAd = vi.fn((_type, cb) => {
      cb.adStarted?.();
      cb.adFinished?.();
    });

    const mgr = new AdManager({
      CrazyGames: {
        SDK: {
          init: async () => {},
          game: { gameplayStart, gameplayStop },
          ad: { requestAd },
        },
      },
    });

    expect(await mgr.init()).toBe('crazygames');
    mgr.gameplayStart();
    expect(gameplayStart).toHaveBeenCalledTimes(1);

    const res = await mgr.showRewarded('revive');
    expect(res.success).toBe(true);
    expect(res.provider).toBe('crazygames');
    expect(gameplayStop).toHaveBeenCalled();
  });

  it('integrates with GamePix SDK and enforces interstitial cooldown', async () => {
    const interstitialAd = vi.fn(async () => ({ success: true }));
    const rewardAd = vi.fn(async () => ({ success: true }));
    const updateScore = vi.fn();

    const mgr = new AdManager({
      GamePix: { interstitialAd, rewardAd, updateScore },
    });

    expect(await mgr.init()).toBe('gamepix');
    mgr.updateScore(1234.9);
    expect(updateScore).toHaveBeenCalledWith(1234);

    const first = await mgr.showInterstitial(1_000_000);
    expect(first.success).toBe(true);

    // Within cooldown window -> skipped
    const second = await mgr.showInterstitial(1_010_000);
    expect(second.success).toBe(false);
    expect(interstitialAd).toHaveBeenCalledTimes(1);
  });
});
