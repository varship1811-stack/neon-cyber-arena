import { SoundEngine } from './audio/SoundEngine.ts';
import { MONETIZATION_CONFIG } from './config/monetization.config.ts';
import { CLASSES, SKINS } from './game/constants.ts';
import { ArenaEngine } from './game/engine.ts';
import { ArenaRenderer } from './game/renderer.ts';
import { AdManager } from './monetization/AdManager.ts';
import { PeerMultiplayer } from './net/PeerMultiplayer.ts';
import { ProgressionStore } from './storage/ProgressionStore.ts';
import type { ClassId, GameMode, MatchSummary, PlayerInput, SkinId } from './types/game.ts';
import { VirtualControls } from './ui/VirtualControls.ts';

// Register PWA Service Worker if supported
if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

const canvas = document.getElementById('arena-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const hudEl = document.getElementById('hud')!;
const lobbyOverlay = document.getElementById('lobby-overlay')!;
const shopModal = document.getElementById('shop-modal')!;
const settingsModal = document.getElementById('settings-modal')!;
const summaryModal = document.getElementById('summary-modal')!;
const toastEl = document.getElementById('toast')!;

const inputNickname = document.getElementById('input-nickname') as HTMLInputElement;
const inputRoomCode = document.getElementById('input-room-code') as HTMLInputElement;
const netStatusEl = document.getElementById('net-status')!;
const uiCredits = document.getElementById('ui-credits')!;
const uiBestScore = document.getElementById('ui-best-score')!;
const providerBadge = document.getElementById('provider-badge')!;
const settingsAdInfo = document.getElementById('settings-ad-info')!;

const hudHpFill = document.getElementById('hud-hp-fill')!;
const hudHpText = document.getElementById('hud-hp-text')!;
const hudShFill = document.getElementById('hud-sh-fill')!;
const hudShText = document.getElementById('hud-sh-text')!;
const hudDashCd = document.getElementById('hud-dash-cd')!;
const hudAbilCd = document.getElementById('hud-abil-cd')!;
const hudModeBadge = document.getElementById('hud-mode-badge')!;
const hudRoomBadge = document.getElementById('hud-room-badge')!;
const hudRoomCode = document.getElementById('hud-room-code')!;
const hudLeaderboard = document.getElementById('hud-leaderboard')!;
const hudKillfeed = document.getElementById('hud-killfeed')!;

const store = new ProgressionStore();
const sound = new SoundEngine();
const renderer = new ArenaRenderer();
const touchControls = new VirtualControls(document.getElementById('touch-controls')!);
const adManager = new AdManager(undefined, (paused) => sound.muteAll(paused));

let selectedMode: GameMode = 'brawl';
let inMatch = false;
let muted = false;
let lastSummary: MatchSummary | null = null;
let doubledCreditsClaimed = false;

const remoteInputs = new Map<string, PlayerInput>();
const keys = new Set<string>();
let mouseX = window.innerWidth * 0.6;
let mouseY = window.innerHeight * 0.5;
let mouseDown = false;

let engine = new ArenaEngine('brawl', {
  onSound: (kind) => {
    if (!inMatch) return;
    if (kind === 'pulse' || kind === 'rail' || kind === 'shotgun') sound.playShoot(kind);
    else if (kind === 'dash') sound.playDash();
    else if (kind === 'ability') sound.playAbility();
    else if (kind === 'hit') sound.playHit();
    else if (kind === 'explosion') sound.playExplosion();
    else if (kind === 'pickup') sound.playPickup();
    else if (kind === 'wave') sound.playWave();
  },
  onShake: (amt) => {
    if (inMatch) renderer.addShake(amt);
  },
});

const net = new PeerMultiplayer({
  onStatus: (msg) => {
    netStatusEl.textContent = msg;
  },
  onPeerJoined: (id, name, classId, skinId) => {
    engine.addRemoteFighter({ id, name, classId, skinId });
    showToast(`${name} joined the arena!`);
  },
  onPeerLeft: (id) => {
    engine.removeFighter(id);
    remoteInputs.delete(id);
  },
  onPeerInput: (id, inp) => {
    remoteInputs.set(id, inp);
  },
  onWelcome: (playerId, mode, obstacles) => {
    selectedMode = mode;
    engine = new ArenaEngine(mode);
    engine.obstacles = obstacles;
    engine.localPlayerId = playerId;
    enterMatchUI();
    showToast(`Joined ${mode.toUpperCase()} match!`);
  },
  onSnapshot: (snap) => {
    engine.applySnapshot(snap);
    if (snap.matchOver && inMatch && summaryModal.classList.contains('hidden')) {
      presentMatchSummary();
    }
  },
  onRestart: (mode) => {
    selectedMode = mode;
    summaryModal.classList.add('hidden');
    inMatch = true;
    adManager.gameplayStart();
  },
});

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  window.clearTimeout((showToast as unknown as { t?: number }).t);
  (showToast as unknown as { t?: number }).t = window.setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2600);
}

function resizeCanvas(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Demo bots fighting behind lobby
function startLobbyPreview(): void {
  inMatch = false;
  engine = new ArenaEngine('brawl');
  engine.setupSoloOrHost({
    id: 'preview-bot',
    name: 'SPECTATOR',
    classId: 'vortex',
    skinId: 'cyan_default',
  });
  engine.fighters[0].isBot = true;
}

function renderLobbyData(): void {
  const data = store.getData();
  sound.setVolumes(data.sfxVolume, data.musicVolume);
  inputNickname.value = data.nickname;
  uiCredits.textContent = String(data.credits);
  uiBestScore.textContent = String(data.bestScore);

  const crateBtn = document.getElementById('btn-daily-crate') as HTMLButtonElement;
  crateBtn.disabled = !store.canClaimDailyCrate();
  crateBtn.style.opacity = store.canClaimDailyCrate() ? '1' : '0.5';

  // Classes
  const classContainer = document.getElementById('class-cards')!;
  classContainer.innerHTML = '';
  for (const spec of Object.values(CLASSES)) {
    const btn = document.createElement('button');
    btn.className = `select-card ${data.selectedClass === spec.id ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="select-card-head">
        <span style="color:${spec.color}">${spec.name}</span>
        <span style="font-size:11px;color:#8ea4c8">HP ${spec.maxHp} • SH ${spec.maxShield}</span>
      </div>
      <div class="select-card-sub">${spec.tagline}</div>
      <div class="select-card-sub"><strong>${spec.abilityName}:</strong> ${spec.abilityDesc}</div>
    `;
    btn.onclick = () => {
      store.setSelectedClass(spec.id);
      renderLobbyData();
    };
    classContainer.appendChild(btn);
  }

  // Modes
  const modes: Array<{ id: GameMode; title: string; desc: string }> = [
    { id: 'brawl', title: 'CYBER BRAWL (PvP / Bots)', desc: '6-fighter arena deathmatch • First to 15 kills or 3:00.' },
    { id: 'survival', title: 'SURVIVAL SURGE (Co-op / Solo)', desc: 'Endless cyber waves + OVERLORD BOSS every 5 waves.' },
    { id: 'duel', title: '1v1 CYBER DUEL', desc: 'High-stakes duel • First to 7 eliminations.' },
  ];
  const modeContainer = document.getElementById('mode-cards')!;
  modeContainer.innerHTML = '';
  for (const m of modes) {
    const btn = document.createElement('button');
    btn.className = `select-card ${selectedMode === m.id ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="select-card-head"><span>${m.title}</span></div>
      <div class="select-card-sub">${m.desc}</div>
    `;
    btn.onclick = () => {
      selectedMode = m.id;
      renderLobbyData();
    };
    modeContainer.appendChild(btn);
  }
}

function renderShop(): void {
  const data = store.getData();
  const grid = document.getElementById('skin-grid')!;
  grid.innerHTML = '';
  for (const skin of Object.values(SKINS)) {
    const unlocked = data.unlockedSkins.includes(skin.id);
    const equipped = data.selectedSkin === skin.id;
    const card = document.createElement('div');
    card.className = `skin-card ${equipped ? 'equipped' : ''}`;
    card.innerHTML = `
      <div class="skin-swatch" style="background:${skin.primary};box-shadow:0 0 14px ${skin.primary}"></div>
      <div style="font-weight:800;font-size:13px">${skin.name}</div>
      <div style="font-size:12px;margin-top:4px;color:${equipped ? '#00ff9d' : unlocked ? '#00f5ff' : '#ffd000'}">
        ${equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `⚡ ${skin.cost} CR`}
      </div>
    `;
    card.onclick = () => {
      const res = store.selectOrBuySkin(skin.id as SkinId);
      if (!res.ok) showToast(res.reason || 'Cannot equip');
      else showToast(`Equipped ${skin.name}`);
      renderShop();
      renderLobbyData();
    };
    grid.appendChild(card);
  }
  const supLink = document.getElementById('link-supporter') as HTMLAnchorElement;
  supLink.href = MONETIZATION_CONFIG.supporterUrl;
}

function startLocalOrHostedMatch(hostMultiplayer: boolean): void {
  sound.resume();
  sound.startMusic();
  store.setNickname(inputNickname.value);
  const data = store.getData();

  if (!hostMultiplayer) {
    net.disconnect();
  }

  engine = new ArenaEngine(selectedMode, {
    onSound: (kind) => {
      if (!inMatch) return;
      if (kind === 'pulse' || kind === 'rail' || kind === 'shotgun') sound.playShoot(kind);
      else if (kind === 'dash') sound.playDash();
      else if (kind === 'ability') sound.playAbility();
      else if (kind === 'hit') sound.playHit();
      else if (kind === 'explosion') sound.playExplosion();
      else if (kind === 'pickup') sound.playPickup();
      else if (kind === 'wave') sound.playWave();
    },
    onShake: (amt) => {
      if (inMatch) renderer.addShake(amt);
    },
  });

  engine.setupSoloOrHost({
    id: 'local',
    name: data.nickname,
    classId: data.selectedClass as ClassId,
    skinId: data.selectedSkin,
  });

  enterMatchUI();

  if (hostMultiplayer) {
    void net.hostRoom(selectedMode, () => engine.obstacles).then((res) => {
      if (res.ok) {
        hudRoomCode.textContent = res.roomCode;
        hudRoomBadge.classList.remove('hidden');
        showToast(`Room ${res.roomCode} live! Click badge to copy invite.`);
      } else {
        showToast('Offline fallback active (P2P signaling unavailable).');
      }
    });
  } else {
    hudRoomBadge.classList.add('hidden');
  }
}

function enterMatchUI(): void {
  inMatch = true;
  doubledCreditsClaimed = false;
  lobbyOverlay.classList.add('hidden');
  summaryModal.classList.add('hidden');
  hudEl.classList.remove('hidden');
  adManager.gameplayStart();
}

function leaveToLobby(): void {
  inMatch = false;
  net.disconnect();
  sound.stopMusic();
  adManager.gameplayStop();
  hudEl.classList.add('hidden');
  summaryModal.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
  startLobbyPreview();
  renderLobbyData();
}

function presentMatchSummary(): void {
  adManager.gameplayStop();
  const summary = engine.getMatchSummary(engine.localPlayerId);
  lastSummary = summary;
  const earned = store.recordMatch(summary, 1);
  adManager.updateScore(summary.score);
  renderLobbyData();

  document.getElementById('summary-badge')!.textContent = `${summary.mode.toUpperCase()} • ${summary.durationSec}s`;
  document.getElementById('summary-title')!.textContent =
    summary.mode === 'survival'
      ? `REACHED WAVE ${summary.waveReached}`
      : summary.victory
        ? 'VICTORY!'
        : `WINNER: ${summary.winnerName}`;

  document.getElementById('summary-stats')!.innerHTML = `
    <div class="stat-box"><div class="k">SCORE</div><div class="v">${summary.score}</div></div>
    <div class="stat-box"><div class="k">CREDITS EARNED</div><div class="v">+${earned}</div></div>
    <div class="stat-box"><div class="k">KILLS / DEATHS</div><div class="v">${summary.kills} / ${summary.deaths}</div></div>
    <div class="stat-box"><div class="k">WAVE</div><div class="v">${summary.waveReached}</div></div>
  `;

  const reviveBtn = document.getElementById('btn-revive')!;
  if (summary.mode === 'survival' && !summary.usedRevive && net.getRole() !== 'client') {
    reviveBtn.classList.remove('hidden');
  } else {
    reviveBtn.classList.add('hidden');
  }

  const doubleBtn = document.getElementById('btn-double-credits') as HTMLButtonElement;
  doubleBtn.disabled = false;
  doubleBtn.textContent = '⚡ 2X CREDITS BONUS (REWARD)';
  summaryModal.classList.remove('hidden');

  void adManager.showInterstitial();
}

function collectLocalInput(): PlayerInput {
  if (touchControls.state.active) {
    return {
      moveX: touchControls.state.moveX,
      moveY: touchControls.state.moveY,
      aimX: touchControls.state.aimX,
      aimY: touchControls.state.aimY,
      firing: touchControls.state.firing,
      dash: touchControls.state.dash,
      ability: touchControls.state.ability,
    };
  }

  let mx = 0;
  let my = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;

  const local = engine.fighters.find((f) => f.id === engine.localPlayerId);
  const cam = renderer.getCamera();
  const worldMouseX = mouseX - window.innerWidth * 0.5 + cam.x;
  const worldMouseY = mouseY - window.innerHeight * 0.5 + cam.y;
  const aimX = local ? worldMouseX - local.x : 1;
  const aimY = local ? worldMouseY - local.y : 0;

  return {
    moveX: mx,
    moveY: my,
    aimX,
    aimY,
    firing: mouseDown || keys.has('KeyJ'),
    dash: keys.has('Space') || keys.has('ShiftLeft'),
    ability: keys.has('KeyE') || keys.has('KeyQ'),
  };
}

function updateHUD(): void {
  const local = engine.fighters.find((f) => f.id === engine.localPlayerId) ?? engine.fighters[0];
  if (local) {
    hudHpFill.style.width = `${Math.max(0, (local.hp / local.maxHp) * 100)}%`;
    hudHpText.textContent = String(Math.ceil(local.hp));
    hudShFill.style.width = `${local.maxShield > 0 ? Math.max(0, (local.shield / local.maxShield) * 100) : 0}%`;
    hudShText.textContent = String(Math.ceil(local.shield));

    hudDashCd.classList.toggle('cooling', local.dashCooldownMs > 0);
    hudDashCd.textContent =
      local.dashCooldownMs > 0 ? `DASH ${(local.dashCooldownMs / 1000).toFixed(1)}s` : 'DASH [SPACE]';

    hudAbilCd.classList.toggle('cooling', local.abilityCooldownMs > 0);
    hudAbilCd.textContent =
      local.abilityCooldownMs > 0
        ? `SKILL ${(local.abilityCooldownMs / 1000).toFixed(1)}s`
        : `${CLASSES[local.classId].abilityName} [E]`;
  }

  if (engine.mode === 'survival') {
    const aliveMobs = engine.fighters.filter((f) => f.isEnemyMob && f.alive).length;
    hudModeBadge.textContent = `WAVE ${engine.wave} • HOSTILES: ${aliveMobs}`;
  } else {
    const secs = Math.ceil(engine.timeRemainingMs / 1000);
    const m = Math.floor(secs / 60);
    const s = String(secs % 60).padStart(2, '0');
    hudModeBadge.textContent = `${engine.mode.toUpperCase()} • ${m}:${s}`;
  }

  const top = [...engine.fighters]
    .filter((f) => !f.isEnemyMob)
    .sort((a, b) => b.kills - a.kills || b.score - a.score)
    .slice(0, 4);
  hudLeaderboard.innerHTML = top
    .map(
      (f) =>
        `<div class="board-row ${f.id === engine.localPlayerId ? 'me' : ''}"><span>${f.name}</span><span>${f.kills}K • ${f.score}</span></div>`
    )
    .join('');

  hudKillfeed.innerHTML = engine.killFeed
    .map((k) => `<div class="kf-item"><strong style="color:${k.color}">${k.killer}</strong> ➔ ${k.victim}</div>`)
    .join('');
}

// Input listeners
window.addEventListener('keydown', (e) => keys.add(e.code));
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
});
canvas.addEventListener('mousedown', () => {
  mouseDown = true;
  sound.resume();
});
window.addEventListener('mouseup', () => {
  mouseDown = false;
});

// UI Buttons
document.getElementById('btn-play-solo')!.onclick = () => startLocalOrHostedMatch(false);
document.getElementById('btn-host-room')!.onclick = () => startLocalOrHostedMatch(true);
document.getElementById('btn-join-room')!.onclick = async () => {
  sound.resume();
  sound.startMusic();
  store.setNickname(inputNickname.value);
  const data = store.getData();
  const res = await net.joinRoom(inputRoomCode.value, {
    name: data.nickname,
    classId: data.selectedClass,
    skinId: data.selectedSkin,
  });
  if (!res.ok) {
    showToast(res.error || 'Could not join room');
  } else {
    hudRoomCode.textContent = inputRoomCode.value.trim().toUpperCase();
    hudRoomBadge.classList.remove('hidden');
  }
};

hudRoomBadge.onclick = () => {
  const code = net.getRoomCode();
  if (!code) return;
  const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
  void navigator.clipboard?.writeText(url);
  showToast(`Copied invite link for room ${code}!`);
};

document.getElementById('btn-mute')!.onclick = () => {
  muted = !muted;
  sound.muteAll(muted);
  document.getElementById('btn-mute')!.textContent = muted ? '🔇' : '🔊';
};

document.getElementById('btn-leave')!.onclick = leaveToLobby;
document.getElementById('btn-back-lobby')!.onclick = leaveToLobby;

document.getElementById('btn-play-again')!.onclick = () => {
  if (net.getRole() === 'host') {
    const data = store.getData();
    engine.setupSoloOrHost({
      id: 'local',
      name: data.nickname,
      classId: data.selectedClass,
      skinId: data.selectedSkin,
    });
    net.broadcastRestart(selectedMode);
    enterMatchUI();
  } else if (net.getRole() === 'offline') {
    startLocalOrHostedMatch(false);
  } else {
    leaveToLobby();
  }
};

document.getElementById('btn-double-credits')!.onclick = async () => {
  if (doubledCreditsClaimed || !lastSummary) return;
  const res = await adManager.showRewarded('double_credits');
  if (res.success) {
    doubledCreditsClaimed = true;
    const bonus = lastSummary.baseCredits;
    store.addCredits(bonus);
    renderLobbyData();
    const btn = document.getElementById('btn-double-credits') as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = `✓ +${bonus} BONUS CREDITS CLAIMED`;
    showToast(`Claimed +${bonus} bonus Neon Credits!`);
  }
};

document.getElementById('btn-revive')!.onclick = async () => {
  const res = await adManager.showRewarded('survival_revive');
  if (res.success && engine.revivePlayer(engine.localPlayerId)) {
    summaryModal.classList.add('hidden');
    adManager.gameplayStart();
    showToast('SECOND WIND! Fight on!');
  }
};

document.getElementById('btn-daily-crate')!.onclick = () => {
  const res = store.claimDailyCrate();
  if (res.ok) {
    sound.playPickup();
    showToast(`Daily Cyber Crate opened: +${res.credits} CR!`);
    renderLobbyData();
  } else {
    showToast('Daily Crate already claimed today!');
  }
};

document.getElementById('btn-shop')!.onclick = () => {
  renderShop();
  shopModal.classList.remove('hidden');
};
document.getElementById('btn-close-shop')!.onclick = () => shopModal.classList.add('hidden');

document.getElementById('btn-settings')!.onclick = () => {
  const data = store.getData();
  (document.getElementById('range-sfx') as HTMLInputElement).value = String(data.sfxVolume);
  (document.getElementById('range-music') as HTMLInputElement).value = String(data.musicVolume);
  settingsAdInfo.textContent = `Active Provider: ${adManager.getProvider().toUpperCase()}. Supports CrazyGames SDK v3, GamePix SDK, Google H5 AdSense, and Standalone itch.io/GitHub Pages.`;
  settingsModal.classList.remove('hidden');
};
document.getElementById('btn-close-settings')!.onclick = () => settingsModal.classList.add('hidden');

(document.getElementById('range-sfx') as HTMLInputElement).oninput = (e) => {
  const sfx = Number((e.target as HTMLInputElement).value);
  const data = store.getData();
  store.setAudioVolumes(sfx, data.musicVolume);
  sound.setVolumes(sfx, data.musicVolume);
};
(document.getElementById('range-music') as HTMLInputElement).oninput = (e) => {
  const music = Number((e.target as HTMLInputElement).value);
  const data = store.getData();
  store.setAudioVolumes(data.sfxVolume, music);
  sound.setVolumes(data.sfxVolume, music);
};

// Initialize Ad SDK & URL ?room= auto-fill
void adManager.init().then((provider) => {
  providerBadge.textContent = `Monetization: ${provider.toUpperCase()} Ready`;
});

const params = new URLSearchParams(window.location.search);
const roomParam = params.get('room');
if (roomParam) {
  inputRoomCode.value = roomParam.toUpperCase();
  netStatusEl.textContent = `Invite detected for room ${roomParam.toUpperCase()} — click JOIN ROOM!`;
}

startLobbyPreview();
renderLobbyData();

// Main 60Hz animation & simulation loop
let lastFrameMs = performance.now();
let netSyncAccumMs = 0;

function loop(nowMs: number): void {
  const dtMs = Math.min(50, Math.max(1, nowMs - lastFrameMs));
  lastFrameMs = nowMs;

  if (inMatch) {
    const localInput = collectLocalInput();
    if (net.getRole() === 'client') {
      netSyncAccumMs += dtMs;
      if (netSyncAccumMs >= 33) {
        netSyncAccumMs = 0;
        net.sendInput(localInput);
      }
      // Client still animates local visuals smoothly while receiving host snapshots
      engine.step(0, new Map());
    } else {
      const inputs = new Map<string, PlayerInput>(remoteInputs);
      inputs.set(engine.localPlayerId, localInput);
      engine.step(dtMs, inputs);

      if (net.getRole() === 'host') {
        netSyncAccumMs += dtMs;
        if (netSyncAccumMs >= 40) {
          netSyncAccumMs = 0;
          net.broadcastSnapshot(engine.getSnapshot());
        }
      }

      if (engine.matchOver && summaryModal.classList.contains('hidden')) {
        presentMatchSummary();
      }
    }
    updateHUD();
  } else {
    engine.step(dtMs, new Map());
    if (engine.matchOver) startLobbyPreview();
  }

  renderer.render(
    ctx,
    engine,
    window.innerWidth,
    window.innerHeight,
    engine.localPlayerId,
    nowMs
  );

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
