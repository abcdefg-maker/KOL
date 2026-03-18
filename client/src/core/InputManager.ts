import * as THREE from 'three';

export class InputManager {
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
  }

  private onMouseMove(e: MouseEvent) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  /** 获取当前鼠标归一化坐标 */
  getMouse(): THREE.Vector2 {
    return this.mouse.clone();
  }

  /** 对指定平面做 Raycast，返回交点 */
  raycastPlane(camera: THREE.Camera, plane: THREE.Plane): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.mouse, camera);
    const target = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(plane, target);
    return hit ? target : null;
  }

  /** 对场景中的对象做 Raycast */
  raycastObjects(camera: THREE.Camera, objects: THREE.Object3D[]): THREE.Intersection[] {
    this.raycaster.setFromCamera(this.mouse, camera);
    return this.raycaster.intersectObjects(objects, true);
  }
}
