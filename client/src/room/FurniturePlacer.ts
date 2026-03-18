import * as THREE from 'three';
import type { SceneManager } from '../core/SceneManager';
import type { RoomScene } from './RoomScene';
import type { FurnitureManager } from './FurnitureManager';

export class FurniturePlacer {
  private sceneManager: SceneManager;
  private roomScene: RoomScene;
  private furnitureManager: FurnitureManager;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private enabled = false;
  private placingModelId: string | null = null;
  private ghostObject: THREE.Group | null = null;
  private selectedId: string | null = null;

  private onMouseMoveBound: (e: MouseEvent) => void;
  private onClickBound: (e: MouseEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;

  constructor(sceneManager: SceneManager, roomScene: RoomScene, furnitureManager: FurnitureManager) {
    this.sceneManager = sceneManager;
    this.roomScene = roomScene;
    this.furnitureManager = furnitureManager;

    this.onMouseMoveBound = this.onMouseMove.bind(this);
    this.onClickBound = this.onClick.bind(this);
    this.onKeyDownBound = this.onKeyDown.bind(this);
  }

  enable() {
    this.enabled = true;
    const canvas = this.sceneManager.getCanvas();
    canvas.addEventListener('mousemove', this.onMouseMoveBound);
    canvas.addEventListener('click', this.onClickBound);
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  disable() {
    this.enabled = false;
    this.cancelPlacing();
    const canvas = this.sceneManager.getCanvas();
    canvas.removeEventListener('mousemove', this.onMouseMoveBound);
    canvas.removeEventListener('click', this.onClickBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
  }

  /** 开始放置模式 */
  startPlacing(modelId: string) {
    this.cancelPlacing();
    this.placingModelId = modelId;
    // ghost 预览会在 mousemove 中创建
  }

  cancelPlacing() {
    if (this.ghostObject) {
      this.sceneManager.scene.remove(this.ghostObject);
      this.ghostObject = null;
    }
    this.placingModelId = null;
  }

  getSelectedId(): string | null {
    return this.selectedId;
  }

  deselectFurniture() {
    this.selectedId = null;
  }

  private onMouseMove(e: MouseEvent) {
    if (!this.enabled) return;
    const rect = this.sceneManager.getCanvas().getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.placingModelId && this.ghostObject) {
      const pos = this.getFloorIntersection();
      if (pos) {
        const gridSize = 0.5;
        this.ghostObject.position.set(
          Math.round(pos.x / gridSize) * gridSize,
          0,
          Math.round(pos.z / gridSize) * gridSize,
        );
      }
    }
  }

  private async onClick(_e: MouseEvent) {
    if (!this.enabled) return;

    if (this.placingModelId) {
      // 放置家具
      const pos = this.getFloorIntersection();
      if (pos) {
        await this.furnitureManager.place(this.placingModelId, pos);
        this.furnitureManager.saveLayout();
        if (this.ghostObject) {
          this.sceneManager.scene.remove(this.ghostObject);
          this.ghostObject = null;
        }
        this.placingModelId = null;
      }
    } else {
      // 选择已放置的家具
      const objects = this.furnitureManager.getPlacedObjects();
      this.raycaster.setFromCamera(this.mouse, this.sceneManager.getActiveCamera());
      const hits = this.raycaster.intersectObjects(objects, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj.parent && !obj.userData.furnitureId) {
          obj = obj.parent;
        }
        if (obj.userData.furnitureId) {
          this.selectedId = obj.userData.furnitureId;
        }
      } else {
        this.selectedId = null;
      }
    }
  }

  private onKeyDown(e: KeyboardEvent) {
    if (!this.enabled) return;

    if (e.key === 'Escape') {
      this.cancelPlacing();
      this.selectedId = null;
    }
    if (e.key === 'r' && this.selectedId) {
      this.furnitureManager.rotate(this.selectedId, 45);
      this.furnitureManager.saveLayout();
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.selectedId) {
      this.furnitureManager.remove(this.selectedId);
      this.furnitureManager.saveLayout();
      this.selectedId = null;
    }
  }

  private getFloorIntersection(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.mouse, this.sceneManager.getActiveCamera());
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const target = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(floorPlane, target);
    return hit ? target : null;
  }
}
