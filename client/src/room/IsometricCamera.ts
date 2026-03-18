import * as THREE from 'three';

export class IsometricCamera {
  private camera: THREE.OrthographicCamera;
  private viewSize = 10;

  constructor(viewSize = 10) {
    this.viewSize = viewSize;
    const aspect = window.innerWidth / window.innerHeight;

    this.camera = new THREE.OrthographicCamera(
      -viewSize * aspect / 2,
      viewSize * aspect / 2,
      viewSize / 2,
      -viewSize / 2,
      0.1, 100
    );

    this.setupIsometricView();
    window.addEventListener('resize', () => this.onResize());
  }

  private setupIsometricView() {
    // 标准等轴测视角：从右上方 45 度俯视
    const distance = 20;
    const angle = Math.PI / 4; // 45 度水平旋转
    const elevation = Math.atan(1 / Math.sqrt(2)); // ~35.264 度俯仰

    this.camera.position.set(
      distance * Math.cos(elevation) * Math.sin(angle),
      distance * Math.sin(elevation),
      distance * Math.cos(elevation) * Math.cos(angle)
    );
    this.camera.lookAt(0, 0, 0);
  }

  getCamera(): THREE.OrthographicCamera {
    return this.camera;
  }

  setZoom(level: number) {
    this.camera.zoom = Math.max(0.5, Math.min(3, level));
    this.camera.updateProjectionMatrix();
  }

  private onResize() {
    const aspect = window.innerWidth / window.innerHeight;
    this.camera.left = -this.viewSize * aspect / 2;
    this.camera.right = this.viewSize * aspect / 2;
    this.camera.top = this.viewSize / 2;
    this.camera.bottom = -this.viewSize / 2;
    this.camera.updateProjectionMatrix();
  }
}
