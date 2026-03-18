import type * as THREE from 'three';
import type { IWorldProvider } from './IWorldProvider';
import type { RemotePlayer, RoomData } from './types';

/**
 * 大世界空实现 —— 后续替换为 WebSocket 真实实现
 */
export class WorldStub implements IWorldProvider {
  async connect(_userId: string, _roomId: string): Promise<void> {
    console.log('[WorldStub] connect (no-op)');
  }

  disconnect(): void {
    console.log('[WorldStub] disconnect (no-op)');
  }

  updatePlayerPosition(_position: THREE.Vector3, _rotation: number): void {
    // no-op
  }

  onPlayerJoined(_callback: (player: RemotePlayer) => void): void {
    // no-op
  }

  onPlayerLeft(_callback: (playerId: string) => void): void {
    // no-op
  }

  onPlayerMoved(_callback: (playerId: string, position: THREE.Vector3, rotation: number) => void): void {
    // no-op
  }

  async visitRoom(_ownerId: string): Promise<RoomData> {
    return {
      ownerId: 'stub',
      furniture: [],
      wallStyle: 'default',
      floorStyle: 'wood',
    };
  }

  sendMessage(_message: string): void {
    // no-op
  }

  onMessage(_callback: (senderId: string, message: string) => void): void {
    // no-op
  }
}
