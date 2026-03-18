import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { AvatarLoader } from '../avatar/AvatarLoader';
import type { RoomScene } from '../room/RoomScene';
import type { IsometricCamera } from '../room/IsometricCamera';

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  private perspectiveCamera: THREE.PerspectiveCamera;
  private orbitControls: OrbitControls;
  private activeCamera: THREE.Camera;
  private clock = new THREE.Clock();
  private updateCallbacks: Array<(dt: number) => void> = [];
  private animationId = 0;

  constructor(canvas: HTMLCanvasElement) {
    // 渲染器
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    // 场景
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1a2e);

    // 默认透视相机（角色定制用）
    this.perspectiveCamera = new THREE.PerspectiveCamera(
      45, window.innerWidth / window.innerHeight, 0.1, 100
    );
    this.perspectiveCamera.position.set(0, 1.2, 3);
    this.perspectiveCamera.lookAt(0, 1, 0);

    this.activeCamera = this.perspectiveCamera;

    // 轨道控制器
    this.orbitControls = new OrbitControls(this.perspectiveCamera, canvas);
    this.orbitControls.target.set(0, 1, 0);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.minDistance = 1.5;
    this.orbitControls.maxDistance = 8;
    this.orbitControls.maxPolarAngle = Math.PI * 0.85;
    this.orbitControls.update();

    window.addEventListener('resize', () => this.onResize());
  }

  /** 角色定制模式：透视相机 + 简单灯光 */
  setAvatarMode(avatarLoader: AvatarLoader) {
    this.clearScene();
    this.activeCamera = this.perspectiveCamera;
    this.orbitControls.enabled = true;

    // 灯光
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(3, 5, 4);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(ambient, dirLight);

    // 地面圆盘
    const groundGeom = new THREE.CircleGeometry(2, 64);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x2a2a4a, roughness: 0.8 });
    const ground = new THREE.Mesh(groundGeom, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 添加角色模型
    const model = avatarLoader.getModel();
    if (model) {
      this.scene.add(model);
    }

    // 动画更新
    this.updateCallbacks = [(dt) => avatarLoader.update(dt)];
  }

  /** 房间模式：正交相机 + 房间场景 */
  setRoomMode(roomScene: RoomScene, isoCamera: IsometricCamera, avatarLoader: AvatarLoader) {
    this.clearScene();
    this.activeCamera = isoCamera.getCamera();
    this.orbitControls.enabled = false;

    // 灯光
    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    const dirLight = new THREE.DirectionalLight(0xfff5e6, 1.0);
    dirLight.position.set(5, 8, 3);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.left = -10;
    dirLight.shadow.camera.right = 10;
    dirLight.shadow.camera.top = 10;
    dirLight.shadow.camera.bottom = -10;
    this.scene.add(ambient, dirLight);

    // 房间
    this.scene.add(roomScene.getGroup());

    // 角色放入房间
    const model = avatarLoader.getModel();
    if (model) {
      model.position.set(0, 0, 0);
      this.scene.add(model);
    }

    this.updateCallbacks = [(dt) => avatarLoader.update(dt)];
  }

  private clearScene() {
    while (this.scene.children.length > 0) {
      const child = this.scene.children[0];
      this.scene.remove(child);
    }
    this.updateCallbacks = [];
  }

  onUpdate(callback: (dt: number) => void) {
    this.updateCallbacks.push(callback);
  }

  start() {
    const animate = () => {
      this.animationId = requestAnimationFrame(animate);
      const dt = Math.min(this.clock.getDelta(), 0.05);

      for (const cb of this.updateCallbacks) {
        cb(dt);
      }

      if (this.orbitControls.enabled) {
        this.orbitControls.update();
      }

      this.renderer.render(this.scene, this.activeCamera);
    };
    animate();
  }

  stop() {
    cancelAnimationFrame(this.animationId);
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  getActiveCamera(): THREE.Camera {
    return this.activeCamera;
  }

  private onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);

    this.perspectiveCamera.aspect = w / h;
    this.perspectiveCamera.updateProjectionMatrix();

    // 正交相机 resize 由 IsometricCamera 自己处理
  }
}
