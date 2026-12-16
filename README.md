# Neon Cyber Arena ⚡

Fast-paced **P2P multiplayer top-down cyber shooter & brawler** built with HTML5 Canvas, TypeScript, Web Audio API synth, and PeerJS WebRTC — designed for **$0 hosting, $0 subscriptions**, and multi-platform monetization.

## Features
- **3 Playable Cyber Classes**:
  - **VORTEX**: Rapid Pulse Striker + **EMP Nova** shockwave knockback
  - **SPECTRE**: Piercing Railgun Sniper + **Blink Strike** teleport fan
  - **TITAN**: Plasma Scattergun Juggernaut + **Aegis Core** shield & damage reduction
- **3 Game Modes**:
  - **Cyber Brawl**: 6-fighter arena PvP + smart AI bots (first to 15 kills or 3:00)
  - **Survival Surge**: Solo or Co-op wave defense with Drones, Chargers, Snipers & **OVERLORD Boss** every 5 waves
  - **1v1 Cyber Duel**: High-stakes arena duel
- **Zero-Cost P2P Multiplayer**:
  - Host generates a 6-character Room Code (`?room=XXXXXX` shareable invite link) powered by PeerJS WebRTC.
  - Seamless AI bot backfill + offline solo play.
- **Cross-Platform Controls**:
  - Desktop: `WASD` / Arrows + Mouse Aim/Click + `Space` (Dash) + `E`/`Q` (Skill)
  - Mobile / Android APK: Auto-activating dual virtual joysticks + Dash/Skill touch buttons
- **Built-in Monetization Adapters**:
  - Auto-detects **CrazyGames SDK v3**, **GamePix SDK**, **Google H5 Games AdSense (`adBreak`)**, or runs in **Standalone** mode (Itch.io / GitHub Pages / APK).
  - Rewarded placements: **2x Match Credits**, **Survival Second Wind Revive**, **Daily Cyber Crate**, and **Cyber Vault Skins**.

## Quick Commands
```bash
pnpm install
pnpm dev          # Start local dev server
pnpm test         # Run Vitest unit & engine tests
pnpm build        # Typecheck + production build in dist/
pnpm package:web  # Build + create release/neon-cyber-arena-web.zip
```

See [PUBLISHING_GUIDE.md](./PUBLISHING_GUIDE.md) for step-by-step **$0 (no subscription)** instructions to publish and monetize on GitHub Pages, Itch.io, CrazyGames, GamePix, Uptodown, and Google Play Store.
