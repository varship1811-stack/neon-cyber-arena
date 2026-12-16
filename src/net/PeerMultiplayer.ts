import Peer, { type DataConnection } from 'peerjs';
import type {
  ClassId,
  EngineSnapshot,
  GameMode,
  NetMessage,
  Obstacle,
  PlayerInput,
  SkinId,
} from '../types/game.ts';

const PEER_PREFIX = 'nca-v1-';

export type NetRole = 'offline' | 'host' | 'client';

export interface PeerHandlers {
  onStatus: (status: string) => void;
  onPeerJoined?: (id: string, name: string, classId: ClassId, skinId: SkinId) => void;
  onPeerLeft?: (id: string) => void;
  onPeerInput?: (id: string, input: PlayerInput) => void;
  onWelcome?: (playerId: string, mode: GameMode, obstacles: Obstacle[]) => void;
  onSnapshot?: (snapshot: EngineSnapshot) => void;
  onRestart?: (mode: GameMode) => void;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class PeerMultiplayer {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private hostConn: DataConnection | null = null;
  private role: NetRole = 'offline';
  private roomCode = '';
  private handlers: PeerHandlers;

  constructor(handlers: PeerHandlers) {
    this.handlers = handlers;
  }

  getRole(): NetRole {
    return this.role;
  }

  getRoomCode(): string {
    return this.roomCode;
  }

  getConnectedCount(): number {
    return this.role === 'host' ? this.connections.size : this.hostConn ? 1 : 0;
  }

  async hostRoom(
    mode: GameMode,
    getObstacles: () => Obstacle[]
  ): Promise<{ ok: boolean; roomCode: string; error?: string }> {
    this.disconnect();
    this.role = 'host';
    this.roomCode = generateRoomCode();
    const peerId = `${PEER_PREFIX}${this.roomCode}`;
    this.handlers.onStatus('Opening P2P room...');

    return new Promise((resolve) => {
      const peer = new Peer(peerId, { debug: 0 });
      this.peer = peer;

      const timeout = window.setTimeout(() => {
        this.handlers.onStatus('Signaling timeout (check network)');
        resolve({ ok: false, roomCode: this.roomCode, error: 'Connection timeout' });
      }, 10000);

      peer.on('open', () => {
        window.clearTimeout(timeout);
        this.handlers.onStatus(`Room Live: ${this.roomCode}`);
        resolve({ ok: true, roomCode: this.roomCode });
      });

      peer.on('connection', (conn) => {
        conn.on('open', () => {
          this.connections.set(conn.peer, conn);
          const welcome: NetMessage = {
            type: 'welcome',
            playerId: conn.peer,
            mode,
            obstacles: getObstacles(),
          };
          conn.send(welcome);
        });

        conn.on('data', (raw) => {
          const msg = raw as NetMessage;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'hello') {
            this.handlers.onPeerJoined?.(conn.peer, msg.name, msg.classId, msg.skinId);
          } else if (msg.type === 'input') {
            this.handlers.onPeerInput?.(conn.peer, msg.input);
          }
        });

        conn.on('close', () => {
          this.connections.delete(conn.peer);
          this.handlers.onPeerLeft?.(conn.peer);
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        this.handlers.onStatus(`P2P error: ${err.type || err.message}`);
        resolve({ ok: false, roomCode: this.roomCode, error: err.message });
      });
    });
  }

  async joinRoom(
    rawCode: string,
    profile: { name: string; classId: ClassId; skinId: SkinId }
  ): Promise<{ ok: boolean; error?: string }> {
    this.disconnect();
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      return { ok: false, error: 'Enter a valid 6-char room code' };
    }

    this.role = 'client';
    this.roomCode = code;
    this.handlers.onStatus(`Joining ${code}...`);

    return new Promise((resolve) => {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      const timeout = window.setTimeout(() => {
        this.disconnect();
        resolve({ ok: false, error: 'Room not found or signaling timed out' });
      }, 11000);

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: false });
        this.hostConn = conn;

        conn.on('open', () => {
          window.clearTimeout(timeout);
          this.handlers.onStatus(`Connected to ${code}`);
          const hello: NetMessage = {
            type: 'hello',
            name: profile.name,
            classId: profile.classId,
            skinId: profile.skinId,
          };
          conn.send(hello);
          resolve({ ok: true });
        });

        conn.on('data', (raw) => {
          const msg = raw as NetMessage;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'welcome') {
            this.handlers.onWelcome?.(msg.playerId, msg.mode, msg.obstacles);
          } else if (msg.type === 'snapshot') {
            this.handlers.onSnapshot?.(msg.snapshot);
          } else if (msg.type === 'restart') {
            this.handlers.onRestart?.(msg.mode);
          }
        });

        conn.on('close', () => {
          this.handlers.onStatus('Host disconnected');
          this.hostConn = null;
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        this.handlers.onStatus(`Join failed: ${err.type || err.message}`);
        resolve({ ok: false, error: err.message });
      });
    });
  }

  broadcastSnapshot(snapshot: EngineSnapshot): void {
    if (this.role !== 'host' || this.connections.size === 0) return;
    const msg: NetMessage = { type: 'snapshot', snapshot };
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send(msg);
    }
  }

  broadcastRestart(mode: GameMode): void {
    if (this.role !== 'host' || this.connections.size === 0) return;
    const msg: NetMessage = { type: 'restart', mode };
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send(msg);
    }
  }

  sendInput(input: PlayerInput): void {
    if (this.role !== 'client' || !this.hostConn?.open) return;
    const msg: NetMessage = { type: 'input', input };
    this.hostConn.send(msg);
  }

  disconnect(): void {
    for (const c of this.connections.values()) {
      c.close();
    }
    this.connections.clear();
    if (this.hostConn) {
      this.hostConn.close();
      this.hostConn = null;
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.role = 'offline';
    this.roomCode = '';
  }
}
