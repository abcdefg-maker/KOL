import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { RoomScene } from './RoomScene';

export interface FurnitureCatalogItem {
  id: string;
  name: string;
  file: string;
  thumbnail: string;
  size: [number, number, number];
}

export interface FurnitureCatalogCategory {
  id: string;
  name: string;
  items: FurnitureCatalogItem[];
}

export interface FurnitureCatalog {
  categories: FurnitureCatalogCategory[];
}

export interface PlacedFurniture {
  id: string;
  modelId: string;
  object: THREE.Group;
  position: THREE.Vector3;
  rotation: number;
}

interface FurnitureLayout {
  items: Array<{
    id: string;
    modelId: string;
    position: [number, number, number];
    rotation: number;
  }>;
}

const STORAGE_KEY = 'kol_room_layout';

export class FurnitureManager {
  private loader = new GLTFLoader();
  private roomScene: RoomScene;
  private catalog: FurnitureCatalog | null = null;
  private placed = new Map<string, PlacedFurniture>();
  private modelCache = new Map<string, THREE.Group>();
  private gridSize = 0.5;

  constructor(roomScene: RoomScene) {
    this.roomScene = roomScene;
  }

  async loadCatalog(): Promise<FurnitureCatalog> {
    const res = await fetch('/models/furniture/catalog.json');
    this.catalog = await res.json();
    return this.catalog!;
  }

  getCatalog(): FurnitureCatalog | null {
    return this.catalog;
  }

  /** 放置家具 */
  async place(modelId: string, position: THREE.Vector3): Promise<string> {
    const item = this.findCatalogItem(modelId);
    if (!item) throw new Error(`Furniture "${modelId}" not found in catalog`);

    let template = this.modelCache.get(modelId);
    if (!template) {
      const gltf = await this.loader.loadAsync(item.file);
      template = gltf.scene;
      this.modelCache.set(modelId, template);
    }

    const obj = template.clone();
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // 自动缩放：根据 catalog 中定义的目标尺寸归一化模型
    const box = new THREE.Box3().setFromObject(obj);
    const modelSize = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(modelSize.x, modelSize.y, modelSize.z);
    if (maxDim > 0) {
      const targetMax = Math.max(item.size[0], item.size[1], item.size[2]);
      const scale = targetMax / maxDim;
      obj.scale.setScalar(scale);
    }
    // 确保模型底部对齐地面
    const scaledBox = new THREE.Box3().setFromObject(obj);
    if (scaledBox.min.y < 0) {
      obj.position.y = -scaledBox.min.y;
    }

    // 吸附到网格
    const snapped = this.snapToGrid(position);
    obj.position.x = snapped.x;
    obj.position.z = snapped.z;

    const id = `furn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    obj.userData.furnitureId = id;

    this.roomScene.getGroup().add(obj);

    const placed: PlacedFurniture = {
      id,
      modelId,
      object: obj,
      position: snapped.clone(),
      rotation: 0,
    };
    this.placed.set(id, placed);

    return id;
  }

  /** 移动家具 */
  move(id: string, position: THREE.Vector3): void {
    const item = this.placed.get(id);
    if (!item) return;
    const snapped = this.snapToGrid(position);
    item.object.position.copy(snapped);
    item.position.copy(snapped);
  }

  /** 旋转家具 */
  rotate(id: string, angleDeg: number): void {
    const item = this.placed.get(id);
    if (!item) return;
    item.rotation = (item.rotation + angleDeg) % 360;
    item.object.rotation.y = THREE.MathUtils.degToRad(item.rotation);
  }

  /** 删除家具 */
  remove(id: string): void {
    const item = this.placed.get(id);
    if (!item) return;
    this.roomScene.getGroup().remove(item.object);
    this.placed.delete(id);
  }

  /** 获取所有已放置家具 */
  getPlaced(): Map<string, PlacedFurniture> {
    return this.placed;
  }

  /** 获取所有家具的3D对象（用于 raycasting） */
  getPlacedObjects(): THREE.Object3D[] {
    return Array.from(this.placed.values()).map(p => p.object);
  }

  /** 保存布局 */
  saveLayout(): void {
    const layout: FurnitureLayout = {
      items: Array.from(this.placed.values()).map(p => ({
        id: p.id,
        modelId: p.modelId,
        position: [p.position.x, p.position.y, p.position.z],
        rotation: p.rotation,
      })),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  }

  /** 加载布局 */
  async loadLayout(): Promise<void> {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const layout: FurnitureLayout = JSON.parse(raw);
    for (const item of layout.items) {
      const pos = new THREE.Vector3(...item.position);
      const id = await this.place(item.modelId, pos);
      if (item.rotation) {
        this.rotate(id, item.rotation);
      }
    }
  }

  private snapToGrid(pos: THREE.Vector3): THREE.Vector3 {
    const half = this.roomScene.getSize() / 2;
    return new THREE.Vector3(
      Math.round(pos.x / this.gridSize) * this.gridSize,
      0,
      Math.round(pos.z / this.gridSize) * this.gridSize,
    ).clamp(
      new THREE.Vector3(-half + 0.5, 0, -half + 0.5),
      new THREE.Vector3(half - 0.5, 0, half - 0.5),
    );
  }

  private findCatalogItem(modelId: string): FurnitureCatalogItem | undefined {
    if (!this.catalog) return undefined;
    for (const cat of this.catalog.categories) {
      const found = cat.items.find(i => i.id === modelId);
      if (found) return found;
    }
    return undefined;
  }
}
