import { describe, expect, it } from 'vitest';
import { ArenaEngine } from '../src/game/engine.ts';
import type { PlayerInput } from '../src/types/game.ts';

describe('ArenaEngine', () => {
  it('sets up brawl mode with local player and AI bots', () => {
    const engine = new ArenaEngine('brawl');
    engine.setupSoloOrHost({
      id: 'local',
      name: 'TESTER',
      classId: 'vortex',
      skinId: 'cyan_default',
    });

    expect(engine.fighters.length).toBe(6);
    expect(engine.fighters[0].id).toBe('local');
    expect(engine.fighters.slice(1).every((f) => f.isBot)).toBe(true);
    expect(engine.powerUps.length).toBeGreaterThanOrEqual(2);
  });

  it('moves player, fires projectiles, and applies damage', () => {
    const engine = new ArenaEngine('duel');
    engine.setupSoloOrHost({
      id: 'local',
      name: 'P1',
      classId: 'spectre',
      skinId: 'cyan_default',
    });

    const p1 = engine.fighters[0];
    const rival = engine.fighters[1];
    p1.invulnTimerMs = 0;
    rival.invulnTimerMs = 0;

    // Position rival directly to the right of P1 with clear line of sight
    p1.x = 200;
    p1.y = 200;
    rival.x = 320;
    rival.y = 200;
    rival.isBot = false; // Freeze rival so test is deterministic

    const startHp = rival.hp + rival.shield;
    const inputs = new Map<string, PlayerInput>([
      [
        'local',
        {
          moveX: 1,
          moveY: 0,
          aimX: 1,
          aimY: 0,
          firing: true,
          dash: false,
          ability: false,
        },
      ],
    ]);

    for (let i = 0; i < 12; i++) {
      engine.step(20, inputs);
    }

    expect(p1.x).toBeGreaterThan(200);
    expect(rival.hp + rival.shield).toBeLessThan(startHp);
  });

  it('triggers Vortex EMP Nova ability and knocks back nearby foes', () => {
    const engine = new ArenaEngine('duel');
    engine.setupSoloOrHost({
      id: 'local',
      name: 'P1',
      classId: 'vortex',
      skinId: 'cyan_default',
    });

    const p1 = engine.fighters[0];
    const rival = engine.fighters[1];
    rival.invulnTimerMs = 0;
    rival.isBot = false;
    p1.x = 500;
    p1.y = 500;
    rival.x = 580;
    rival.y = 500;

    const beforeTotal = rival.hp + rival.shield;
    engine.step(
      16,
      new Map([
        [
          'local',
          { moveX: 0, moveY: 0, aimX: 1, aimY: 0, firing: false, dash: false, ability: true },
        ],
      ])
    );

    expect(rival.hp + rival.shield).toBeLessThan(beforeTotal);
    expect(rival.x).toBeGreaterThan(580);
    expect(p1.abilityCooldownMs).toBeGreaterThan(0);
  });

  it('spawns Overlord Boss on wave 5 and supports Second Wind revive in Survival', () => {
    const engine = new ArenaEngine('survival');
    engine.setupSoloOrHost({
      id: 'local',
      name: 'SURVIVOR',
      classId: 'titan',
      skinId: 'solar_gold',
    });

    engine.spawnWave(5);
    expect(engine.fighters.some((f) => f.mobKind === 'boss')).toBe(true);

    const p1 = engine.fighters[0];
    p1.invulnTimerMs = 0;
    engine.applyDamage(p1, 999);
    expect(p1.alive).toBe(false);

    const revived = engine.revivePlayer('local');
    expect(revived).toBe(true);
    expect(p1.alive).toBe(true);
    expect(p1.hp).toBe(p1.maxHp);
    expect(engine.usedRevive).toBe(true);
  });

  it('serializes and restores snapshots cleanly for P2P networking', () => {
    const host = new ArenaEngine('brawl');
    host.setupSoloOrHost({
      id: 'local',
      name: 'HOST',
      classId: 'vortex',
      skinId: 'cyan_default',
    });
    host.step(30, new Map());

    const snap = JSON.parse(JSON.stringify(host.getSnapshot()));
    const client = new ArenaEngine('brawl');
    client.applySnapshot(snap);

    expect(client.fighters.length).toBe(host.fighters.length);
    expect(client.elapsedMs).toBeCloseTo(host.elapsedMs, 3);
  });
});
