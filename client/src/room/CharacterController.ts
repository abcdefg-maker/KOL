import * as THREE from 'three';
import type { AvatarLoader } from '../avatar/AvatarLoader';
import type { RoomScene } from './RoomScene';

/**
 * WASD 角色控制器（等轴测视角）
 * W=左上, S=右下, A=左下, D=右上（匹配 45° 等轴测相机）
 */
export class CharacterController {
  private avatarLoader: AvatarLoader;
  private roomScene: RoomScene;
  private enabled = false;
  private speed = 3; // 单位/秒
  private keys = { w: false, a: false, s: false, d: false };

  // 等轴测方向向量（相机 45° 旋转，投影到 XZ 平面）
  private readonly DIR_FORWARD = new THREE.Vector3(-1, 0, -1).normalize(); // W
  private readonly DIR_BACK    = new THREE.Vector3(1, 0, 1).normalize();   // S
  private readonly DIR_LEFT    = new THREE.Vector3(-1, 0, 1).normalize();  // A
  private readonly DIR_RIGHT   = new THREE.Vector3(1, 0, -1).normalize(); // D

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;

  constructor(avatarLoader: AvatarLoader, roomScene: RoomScene) {
    this.avatarLoader = avatarLoader;
    this.roomScene = roomScene;
    this.onKeyDownBound = this.onKeyDown.bind(this);
    this.onKeyUpBound = this.onKeyUp.bind(this);
  }

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    this.keys = { w: false, a: false, s: false, d: false };
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
  }

  disable() {
    if (!this.enabled) return;
    this.enabled = false;
    this.keys = { w: false, a: false, s: false, d: false };
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.avatarLoader.playAnimation('idle');
  }

  /** 每帧调用 */
  update(dt: number) {
    if (!this.enabled) return;

    const model = this.avatarLoader.getModel();
    if (!model) return;

    // 合成移动方向
    const dir = new THREE.Vector3();
    if (this.keys.w) dir.add(this.DIR_FORWARD);
    if (this.keys.s) dir.add(this.DIR_BACK);
    if (this.keys.a) dir.add(this.DIR_LEFT);
    if (this.keys.d) dir.add(this.DIR_RIGHT);

    const isMoving = dir.lengthSq() > 0;

    if (isMoving) {
      dir.normalize();

      // 移动
      const delta = dir.clone().multiplyScalar(this.speed * dt);
      model.position.add(delta);

      // 边界约束
      const half = this.roomScene.getSize() / 2;
      const margin = 0.3;
      model.position.x = THREE.MathUtils.clamp(model.position.x, -half + margin, half - margin);
      model.position.z = THREE.MathUtils.clamp(model.position.z, -half + margin, half - margin);

      // 朝向移动方向
      const angle = Math.atan2(dir.x, dir.z);
      model.rotation.y = angle;

      this.avatarLoader.playAnimation('run');
    } else {
      this.avatarLoader.playAnimation('idle');
    }
  }

  private onKeyDown(e: KeyboardEvent) {
    if (!this.enabled) return;
    const key = e.key.toLowerCase();
    if (key in this.keys) {
      this.keys[key as keyof typeof this.keys] = true;
      e.preventDefault();
    }
  }

  private onKeyUp(e: KeyboardEvent) {
    if (!this.enabled) return;
    const key = e.key.toLowerCase();
    if (key in this.keys) {
      this.keys[key as keyof typeof this.keys] = false;
    }
  }
}
