/**
 * Zero-cost monetization & portal configuration.
 * Replace placeholder IDs/URLs with your own free publisher accounts once registered.
 */
export const MONETIZATION_CONFIG = {
  // Optional Google AdSense / H5 Games Publisher ID (e.g. 'ca-pub-xxxxxxxxxxxxxxxx')
  adsenseClientId: '',
  // Optional itch.io / Ko-fi / BuyMeACoffee supporter tip link
  supporterUrl: 'https://itch.io',
  // Set true to test CrazyGames / GamePix simulated fallback logs in console
  debugAds: false,
  // Minimum seconds between automatic midgame interstitials (respects players)
  interstitialCooldownSec: 150,
  // Reward multipliers
  doubleCreditsMultiplier: 2,
  dailyCrateCredits: 150,
} as const;
