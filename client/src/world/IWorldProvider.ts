import type * as THREE from 'three';
import type { RemotePlayer, RoomData } from './types';

export interface IWorldProvider {
  connect(userId: string, roomId: string): Promise<void>;
  disconnect(): void;

  updatePlayerPosition(position: THREE.Vector3, rotation: number): void;

  onPlayerJoined(callback: (player: RemotePlayer) => void): void;
  onPlayerLeft(callback: (playerId: string) => void): void;
  onPlayerMoved(callback: (playerId: string, position: THREE.Vector3, rotation: number) => void): void;

  visitRoom(ownerId: string): Promise<RoomData>;

  sendMessage(message: string): void;
  onMessage(callback: (senderId: string, message: string) => void): void;
}
