import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SceneManager } from '../core/SceneManager';

export class AvatarLoader {
  private loader = new GLTFLoader();
  private model: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private bones = new Map<string, THREE.Bone>();
  private sceneManager: SceneManager;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: string = '';

  constructor(sceneManager: SceneManager) {
    this.sceneManager = sceneManager;
  }

  async loadModel(url: string): Promise<THREE.Group> {
    const gltf = await this.loader.loadAsync(url);
    this.dispose();

    this.model = gltf.scene;
    this.model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
      if (child instanceof THREE.Bone) {
        this.bones.set(child.name, child);
      }
    });

    // 动画
    if (gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(this.model);

      for (const clip of gltf.animations) {
        const action = this.mixer.clipAction(clip);
        const name = clip.name.toLowerCase();
        if (name.includes('idle')) {
          this.actions.set('idle', action);
        } else if (name.includes('run') || name.includes('walk')) {
          this.actions.set('run', action);
        } else {
          this.actions.set(clip.name, action);
        }
      }

      // 默认播放 idle
      const idle = this.actions.get('idle') || this.actions.values().next().value;
      if (idle) {
        idle.play();
        this.currentAction = 'idle';
      }
    }

    return this.model;
  }

  /** 切换动画（带平滑过渡） */
  playAnimation(name: string, fadeDuration = 0.2) {
    if (name === this.currentAction) return;
    const next = this.actions.get(name);
    if (!next) return;

    const prev = this.actions.get(this.currentAction);
    if (prev) {
      prev.fadeOut(fadeDuration);
    }
    next.reset().fadeIn(fadeDuration).play();
    this.currentAction = name;
  }

  getModel(): THREE.Group | null {
    return this.model;
  }

  getBone(name: string): THREE.Bone | undefined {
    return this.bones.get(name);
  }

  getAllBoneNames(): string[] {
    return Array.from(this.bones.keys());
  }

  update(dt: number) {
    this.mixer?.update(dt);
  }

  dispose() {
    if (this.model) {
      this.model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      this.model = null;
    }
    this.mixer = null;
    this.bones.clear();
    this.actions.clear();
    this.currentAction = '';
  }
}
