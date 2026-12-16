# Zero-Cost Publishing & Monetization Guide ($0 Subscription)

Every tool and platform below has **$0 monthly subscription fees** (only Google Play Store charges a one-time $25 registration fee if you choose to list there later).

---

## 1. GitHub Pages (Instant Live URL — $0)
Already automated via `.github/workflows/deploy-and-build.yml`:
1. Every push to `main` builds `dist/`, runs all Vitest tests, deploys **GitHub Pages**, and creates a **GitHub Release** (`v1.0-latest`) containing:
   - `neon-cyber-arena-web.zip` (for Itch.io / CrazyGames / GamePix)
   - `neon-cyber-arena-android.apk` (for Android sideloading / Uptodown)
2. Ensure GitHub Pages source is set to **GitHub Actions** in repo **Settings → Pages**.

---

## 2. Itch.io ($0 Upfront, $0 Subscription — Donations & Paid Builds)
**Revenue model:** You choose the split (default 90% you / 10% itch.io, adjustable 0%–100%).
1. Create a free account at `https://itch.io/register`.
2. Go to **Dashboard → Create new project**.
3. Set **Kind of project** to `HTML`.
4. Upload `neon-cyber-arena-web.zip` from your GitHub Release (or `release/neon-cyber-arena-web.zip`) and check **"This file will be played in the browser"**.
5. Optionally also upload `neon-cyber-arena-android.apk` as a downloadable Android build!
6. Under **Pricing**, choose **$0 or donate** (or set a price for a Supporter edition) and connect PayPal/Stripe in Account Settings to receive payouts.
7. Paste your itch.io page URL into `src/config/monetization.config.ts` (`supporterUrl`).

---

## 3. CrazyGames ($0 Upfront, $0 Subscription — Ad Revenue Share)
**Revenue model:** Ad revenue share (~60% developer / 40% CrazyGames depending on agreement) from CrazyGames' 50M+ monthly players.
1. Sign up free at `https://developer.crazygames.com`.
2. Before uploading your zip for CrazyGames review, add their v3 script to `index.html` `<head>`:
   ```html
   <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>
   ```
   (`src/monetization/AdManager.ts` already detects `window.CrazyGames.SDK`, calls `gameplayStart()` / `gameplayStop()`, and triggers `midgame` and `rewarded` ads!)
3. Run `pnpm package:web` and upload `release/neon-cyber-arena-web.zip` in the CrazyGames Developer Portal.

---

## 4. GamePix ($0 Upfront, $0 Subscription — Ad Revenue Share)
**Revenue model:** ~50% net ad revenue share across GamePix + partner portals (non-exclusive!).
1. Register free at `https://partners.gamepix.com`.
2. Include GamePix's SDK script in `index.html` when preparing your GamePix zip (`AdManager.ts` already calls `GamePix.interstitialAd()`, `GamePix.rewardAd()`, and `GamePix.updateScore()`).
3. Upload `release/neon-cyber-arena-web.zip`.

---

## 5. Google AdSense for H5 Games (Self-Hosted / GitHub Pages — $0)
1. Apply free at `https://www.google.com/adsense` with your own custom domain or eligible site.
2. Add your AdSense H5 Games script and set `adsenseClientId` in `src/config/monetization.config.ts`. `AdManager.ts` already supports `window.adBreak` (`next` & `reward`).

---

## 6. Android Distribution ($0 Options vs. Google Play Store)
### Option A: Uptodown & Itch.io ($0 Fee)
1. Download `neon-cyber-arena-android.apk` from your repo's **GitHub Releases** (`v1.0-latest`).
2. Publish it for **$0** on **Itch.io** or **Uptodown Developer Console** (`https://developer.uptodown.com`).

### Option B: F-Droid ($0 Fee, Open Source)
- F-Droid requires 100% open-source builds with no proprietary ad SDK binaries. Because our base APK has zero proprietary ad SDK binaries, it is F-Droid-friendly if you remove closed external scripts.

### Option C: Google Play Store ($25 One-Time Fee, No Subscription)
- Google charges a **one-time $25 USD** registration fee at `https://play.google.com/console`.
- Once registered, generate a **signed release AAB** (`./gradlew bundleRelease` with your own upload keystore) and upload it to Play Console.
