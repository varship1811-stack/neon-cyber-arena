import { MONETIZATION_CONFIG } from '../config/monetization.config.ts';

export type AdProvider = 'crazygames' | 'gamepix' | 'adsense' | 'standalone';

export interface AdResult {
  success: boolean;
  provider: AdProvider;
  simulated: boolean;
}

interface CrazyGamesGlobal {
  SDK?: {
    init?: () => Promise<void>;
    game?: {
      gameplayStart?: () => void;
      gameplayStop?: () => void;
    };
    ad?: {
      requestAd?: (
        type: 'midgame' | 'rewarded',
        callbacks: {
          adStarted?: () => void;
          adFinished?: () => void;
          adError?: (error: unknown, data?: unknown) => void;
        }
      ) => void;
    };
  };
}

interface GamePixGlobal {
  interstitialAd?: () => Promise<{ success: boolean }>;
  rewardAd?: () => Promise<{ success: boolean }>;
  updateScore?: (score: number) => void;
}

interface AdSenseGlobal {
  adBreak?: (opts: {
    type: 'next' | 'reward' | 'browse';
    name: string;
    beforeAd?: () => void;
    afterAd?: () => void;
    beforeReward?: (showAdFn: () => void) => void;
    adDismissed?: () => void;
    adViewed?: () => void;
    adBreakDone?: (info: { breakStatus: string }) => void;
  }) => void;
}

export interface HostGlobals {
  CrazyGames?: CrazyGamesGlobal;
  GamePix?: GamePixGlobal;
  adBreak?: AdSenseGlobal['adBreak'];
}

export class AdManager {
  private provider: AdProvider = 'standalone';
  private lastInterstitialAt = 0;
  private initialized = false;
  private globals: HostGlobals;
  private onPauseAudio?: (paused: boolean) => void;

  constructor(globals?: HostGlobals, onPauseAudio?: (paused: boolean) => void) {
    this.globals =
      globals ??
      (typeof window !== 'undefined' ? (window as unknown as HostGlobals) : {});
    this.onPauseAudio = onPauseAudio;
  }

  async init(): Promise<AdProvider> {
    if (this.initialized) return this.provider;
    this.initialized = true;

    if (this.globals.CrazyGames?.SDK) {
      this.provider = 'crazygames';
      try {
        await this.globals.CrazyGames.SDK.init?.();
      } catch {
        // SDK may already be initialized or running offline
      }
      return this.provider;
    }

    if (this.globals.GamePix) {
      this.provider = 'gamepix';
      return this.provider;
    }

    if (typeof this.globals.adBreak === 'function') {
      this.provider = 'adsense';
      return this.provider;
    }

    this.provider = 'standalone';
    return this.provider;
  }

  getProvider(): AdProvider {
    return this.provider;
  }

  gameplayStart(): void {
    if (this.provider === 'crazygames') {
      this.globals.CrazyGames?.SDK?.game?.gameplayStart?.();
    }
  }

  gameplayStop(): void {
    if (this.provider === 'crazygames') {
      this.globals.CrazyGames?.SDK?.game?.gameplayStop?.();
    }
  }

  updateScore(score: number): void {
    if (this.provider === 'gamepix' && Number.isFinite(score)) {
      this.globals.GamePix?.updateScore?.(Math.floor(score));
    }
  }

  async showInterstitial(nowMs = Date.now()): Promise<AdResult> {
    const cooldownMs = MONETIZATION_CONFIG.interstitialCooldownSec * 1000;
    if (this.lastInterstitialAt > 0 && nowMs - this.lastInterstitialAt < cooldownMs) {
      return { success: false, provider: this.provider, simulated: false };
    }
    this.lastInterstitialAt = nowMs;

    if (this.provider === 'crazygames' && this.globals.CrazyGames?.SDK?.ad?.requestAd) {
      this.gameplayStop();
      return new Promise((resolve) => {
        this.globals.CrazyGames!.SDK!.ad!.requestAd!('midgame', {
          adStarted: () => this.onPauseAudio?.(true),
          adFinished: () => {
            this.onPauseAudio?.(false);
            resolve({ success: true, provider: 'crazygames', simulated: false });
          },
          adError: () => {
            this.onPauseAudio?.(false);
            resolve({ success: false, provider: 'crazygames', simulated: false });
          },
        });
      });
    }

    if (this.provider === 'gamepix' && this.globals.GamePix?.interstitialAd) {
      this.onPauseAudio?.(true);
      try {
        const res = await this.globals.GamePix.interstitialAd();
        return { success: Boolean(res?.success), provider: 'gamepix', simulated: false };
      } catch {
        return { success: false, provider: 'gamepix', simulated: false };
      } finally {
        this.onPauseAudio?.(false);
      }
    }

    if (this.provider === 'adsense' && this.globals.adBreak) {
      return new Promise((resolve) => {
        let done = false;
        this.globals.adBreak!({
          type: 'next',
          name: 'match_transition',
          beforeAd: () => this.onPauseAudio?.(true),
          afterAd: () => this.onPauseAudio?.(false),
          adBreakDone: (info) => {
            if (done) return;
            done = true;
            this.onPauseAudio?.(false);
            resolve({
              success: info.breakStatus === 'viewed',
              provider: 'adsense',
              simulated: false,
            });
          },
        });
      });
    }

    return { success: false, provider: 'standalone', simulated: true };
  }

  async showRewarded(placementName = 'bonus_reward'): Promise<AdResult> {
    if (this.provider === 'crazygames' && this.globals.CrazyGames?.SDK?.ad?.requestAd) {
      this.gameplayStop();
      return new Promise((resolve) => {
        this.globals.CrazyGames!.SDK!.ad!.requestAd!('rewarded', {
          adStarted: () => this.onPauseAudio?.(true),
          adFinished: () => {
            this.onPauseAudio?.(false);
            resolve({ success: true, provider: 'crazygames', simulated: false });
          },
          adError: () => {
            this.onPauseAudio?.(false);
            resolve({ success: false, provider: 'crazygames', simulated: false });
          },
        });
      });
    }

    if (this.provider === 'gamepix' && this.globals.GamePix?.rewardAd) {
      this.onPauseAudio?.(true);
      try {
        const res = await this.globals.GamePix.rewardAd();
        return { success: Boolean(res?.success), provider: 'gamepix', simulated: false };
      } catch {
        return { success: false, provider: 'gamepix', simulated: false };
      } finally {
        this.onPauseAudio?.(false);
      }
    }

    if (this.provider === 'adsense' && this.globals.adBreak) {
      return new Promise((resolve) => {
        let granted = false;
        this.globals.adBreak!({
          type: 'reward',
          name: placementName,
          beforeAd: () => this.onPauseAudio?.(true),
          afterAd: () => this.onPauseAudio?.(false),
          beforeReward: (showAdFn) => showAdFn(),
          adViewed: () => {
            granted = true;
          },
          adDismissed: () => {
            granted = false;
          },
          adBreakDone: () => {
            this.onPauseAudio?.(false);
            resolve({ success: granted, provider: 'adsense', simulated: false });
          },
        });
      });
    }

    // Standalone / GitHub Pages / Itch.io mode grants bonus cleanly so the game feels rewarding everywhere
    return { success: true, provider: 'standalone', simulated: true };
  }
}
