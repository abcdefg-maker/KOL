import type * as THREE from 'three';
import type { AvatarConfig } from '../avatar/AccessoryManager';

export interface PlayerProfile {
  id: string;
  name: string;
  avatarConfig: AvatarConfig;
  roomConfig: RoomConfig;
}

export interface RoomConfig {
  wallStyle: string;
  floorStyle: string;
  furniture: FurnitureItem[];
}

export interface FurnitureItem {
  id: string;
  modelId: string;
  position: [number, number, number];
  rotation: number;
}

export interface RemotePlayer {
  id: string;
  name: string;
  avatarConfig: AvatarConfig;
  position: THREE.Vector3;
  rotation: number;
}

export interface RoomData {
  ownerId: string;
  furniture: FurnitureItem[];
  wallStyle: string;
  floorStyle: string;
}
