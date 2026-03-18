import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SceneManager } from '../core/SceneManager';

/** Bone names: head/neck region (should NOT be colored by clothing) */
const HEAD_KEYWORDS = ['head', 'neck'];
/** Bone names that belong to the upper body (torso + arms) */
const UPPER_BODY_KEYWORDS = ['spine', 'shoulder', 'arm', 'hand', 'finger', 'thumb'];
/** Bone names that belong to the lower body */
const LOWER_BODY_KEYWORDS = ['hips', 'upleg', 'leg', 'foot', 'toe'];

export class AvatarLoader {
  private loader = new GLTFLoader();
  private model: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private bones = new Map<string, THREE.Bone>();
  private sceneManager: SceneManager;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: string = '';
  private skinnedMesh: THREE.SkinnedMesh | null = null;
  private originalMaterial: THREE.Material | null = null;
  /** Maps bone index in the skeleton → 'top' | 'bottom' | 'unknown' */
  private boneRegionMap = new Map<number, string>();
  /** Per-vertex region assignment: 0 = top, 1 = bottom */
  private vertexRegions: Uint8Array | null = null;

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

    // 缓存 SkinnedMesh 并构建骨骼区域映射
    this.model.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh && !this.skinnedMesh) {
        this.skinnedMesh = child;
        this.originalMaterial = child.material.clone();
        this.buildBoneRegionMap(child);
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

  /** Build mapping of skeleton bone indices → body region */
  private buildBoneRegionMap(mesh: THREE.SkinnedMesh): void {
    const skeleton = mesh.skeleton;
    if (!skeleton) return;

    skeleton.bones.forEach((bone, index) => {
      const name = bone.name.toLowerCase();
      const isHead = HEAD_KEYWORDS.some(kw => name.includes(kw));
      const isUpper = UPPER_BODY_KEYWORDS.some(kw => name.includes(kw));
      const isLower = LOWER_BODY_KEYWORDS.some(kw => name.includes(kw));
      this.boneRegionMap.set(index, isHead ? 'head' : isUpper ? 'top' : isLower ? 'bottom' : 'unknown');
    });

    // Precompute per-vertex region based on dominant bone weight
    const geometry = mesh.geometry;
    const skinIndex = geometry.getAttribute('skinIndex');
    const skinWeight = geometry.getAttribute('skinWeight');
    if (!skinIndex || !skinWeight) return;

    const vertexCount = geometry.getAttribute('position').count;
    this.vertexRegions = new Uint8Array(vertexCount); // 0=top, 1=bottom, 2=head (no color)

    for (let i = 0; i < vertexCount; i++) {
      let topWeight = 0;
      let bottomWeight = 0;
      let headWeight = 0;
      for (let j = 0; j < 4; j++) {
        const idx = Math.round(skinIndex.array[i * 4 + j]);
        const weight = skinWeight.array[i * 4 + j];
        const region = this.boneRegionMap.get(idx) || 'unknown';
        if (region === 'top') topWeight += weight;
        else if (region === 'bottom') bottomWeight += weight;
        else if (region === 'head') headWeight += weight;
      }
      if (headWeight >= topWeight && headWeight >= bottomWeight) {
        this.vertexRegions[i] = 2; // head — not affected by clothing color
      } else {
        this.vertexRegions[i] = bottomWeight > topWeight ? 1 : 0;
      }
    }

    // vertexRegions 构建完成，着色时使用 splitMaterialsByRegion
  }

  /** Current clothing colors applied */
  private clothingColors: { top: string | null; bottom: string | null } = { top: null, bottom: null };
  /** Split materials: original single material → per-vertex-group materials */
  private bodyMaterials: { top: THREE.MeshBasicMaterial | null; bottom: THREE.MeshBasicMaterial | null } = { top: null, bottom: null };
  private materialsSplit = false;

  /**
   * Set body color for a specific region.
   * Replaces the texture with a solid color on the affected region
   * by splitting the mesh into two geometry groups with separate materials.
   */
  setBodyColor(region: 'top' | 'bottom' | 'all', hexColor: string): void {
    if (!this.skinnedMesh || !this.vertexRegions) return;

    if (!this.materialsSplit) {
      this.splitMaterialsByRegion();
    }

    if (region === 'top' || region === 'all') {
      this.clothingColors.top = hexColor;
      if (this.bodyMaterials.top) {
        this.bodyMaterials.top.color.set(hexColor);
        this.bodyMaterials.top.map = null;  // remove texture, pure color
        this.bodyMaterials.top.needsUpdate = true;
      }
    }
    if (region === 'bottom' || region === 'all') {
      this.clothingColors.bottom = hexColor;
      if (this.bodyMaterials.bottom) {
        this.bodyMaterials.bottom.color.set(hexColor);
        this.bodyMaterials.bottom.map = null;
        this.bodyMaterials.bottom.needsUpdate = true;
      }
    }
  }

  /**
   * Split the single-mesh single-material into three geometry groups
   * (head / upper body / lower body) with independent materials.
   * Head keeps the original texture, top and bottom can be recolored.
   */
  private splitMaterialsByRegion(): void {
    if (!this.skinnedMesh || !this.vertexRegions) return;

    const origMat = this.skinnedMesh.material as THREE.MeshStandardMaterial;
    const geometry = this.skinnedMesh.geometry;

    // Head keeps original PBR material with texture
    const headMat = origMat.clone();
    // Top/bottom use MeshBasicMaterial — not affected by lighting or tone mapping,
    // so the color the user picks is exactly the color they see.
    const topMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: origMat.side });
    topMat.map = origMat.map;  // start with original texture until user sets a color
    const bottomMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: origMat.side });
    bottomMat.map = origMat.map;
    this.bodyMaterials.top = topMat;
    this.bodyMaterials.bottom = bottomMat;

    const index = geometry.getIndex();
    if (!index) return;

    const headIndices: number[] = [];
    const topIndices: number[] = [];
    const bottomIndices: number[] = [];

    // Classify each triangle by its vertices' dominant region
    for (let i = 0; i < index.count; i += 3) {
      const i0 = index.getX(i);
      const i1 = index.getX(i + 1);
      const i2 = index.getX(i + 2);

      const r0 = this.vertexRegions[i0]; // 0=top, 1=bottom, 2=head
      const r1 = this.vertexRegions[i1];
      const r2 = this.vertexRegions[i2];

      // If any vertex is head, the triangle belongs to head
      if (r0 === 2 || r1 === 2 || r2 === 2) {
        headIndices.push(i0, i1, i2);
      } else {
        const bottomCount = (r0 === 1 ? 1 : 0) + (r1 === 1 ? 1 : 0) + (r2 === 1 ? 1 : 0);
        if (bottomCount >= 2) {
          bottomIndices.push(i0, i1, i2);
        } else {
          topIndices.push(i0, i1, i2);
        }
      }
    }

    // Rebuild index: head first, then top, then bottom
    geometry.clearGroups();
    const total = headIndices.length + topIndices.length + bottomIndices.length;
    const newIndexArray = new Uint32Array(total);
    let offset = 0;
    newIndexArray.set(headIndices, offset);
    offset += headIndices.length;
    newIndexArray.set(topIndices, offset);
    const topStart = offset;
    offset += topIndices.length;
    newIndexArray.set(bottomIndices, offset);
    const bottomStart = offset;

    geometry.setIndex(new THREE.BufferAttribute(newIndexArray, 1));
    geometry.addGroup(0, headIndices.length, 0);                  // group 0 = head (original)
    geometry.addGroup(topStart, topIndices.length, 1);            // group 1 = top
    geometry.addGroup(bottomStart, bottomIndices.length, 2);      // group 2 = bottom

    // material[0]=head, material[1]=top, material[2]=bottom
    this.skinnedMesh.material = [headMat, topMat, bottomMat];
    this.materialsSplit = true;
  }

  /** Currently applied textures (for disposal) */
  private bodyTextures: { top: THREE.Texture | null; bottom: THREE.Texture | null } = { top: null, bottom: null };

  /**
   * Set a generated texture on a body region (top or bottom).
   * Replaces the solid color with an AI-generated texture image.
   */
  /** Cached UV bounds per region for texture mapping */
  private uvBounds: Record<string, { minU: number; maxU: number; minV: number; maxV: number }> = {};

  /** Compute UV bounds for a region (top/bottom) */
  private getUVBounds(region: 'top' | 'bottom'): { minU: number; maxU: number; minV: number; maxV: number } | null {
    if (this.uvBounds[region]) return this.uvBounds[region];
    if (!this.skinnedMesh || !this.vertexRegions) return null;

    const uv = this.skinnedMesh.geometry.getAttribute('uv');
    if (!uv) return null;

    const regionCode = region === 'top' ? 0 : 1;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;

    for (let i = 0; i < this.vertexRegions.length; i++) {
      if (this.vertexRegions[i] === regionCode) {
        const u = uv.getX(i);
        const v = uv.getY(i);
        minU = Math.min(minU, u);
        maxU = Math.max(maxU, u);
        minV = Math.min(minV, v);
        maxV = Math.max(maxV, v);
      }
    }

    const bounds = { minU, maxU, minV, maxV };
    this.uvBounds[region] = bounds;
    return bounds;
  }

  setBodyTexture(region: 'top' | 'bottom', texture: THREE.Texture): void {
    if (!this.skinnedMesh || !this.vertexRegions) return;

    if (!this.materialsSplit) {
      this.splitMaterialsByRegion();
    }

    // Dispose old material and create a fresh one with the texture
    const oldMat = this.bodyMaterials[region];
    const side = oldMat?.side ?? THREE.FrontSide;

    if (oldMat) oldMat.dispose();
    if (this.bodyTextures[region]) {
      this.bodyTextures[region]!.dispose();
    }

    // Compute texture repeat/offset to map the full texture into the tiny UV range
    // UV range is ~1% of [0,1], so we need to scale the texture to fit
    const bounds = this.getUVBounds(region);
    if (bounds) {
      const rangeU = bounds.maxU - bounds.minU;
      const rangeV = bounds.maxV - bounds.minV;

      // Transform: sampledUV = uv * repeat + offset
      // We want: when uv=minU → sample 0, when uv=maxU → sample 1
      // So: repeat = 1/range, offset = -min/range
      const repeatU = 1.0 / rangeU;
      const repeatV = 1.0 / rangeV;
      texture.repeat.set(repeatU, repeatV);
      texture.offset.set(-bounds.minU * repeatU, -bounds.minV * repeatV);
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
    } else {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(1, 1);
    }

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    const newMat = new THREE.MeshBasicMaterial({
      map: texture,
      color: 0xffffff,
      side,
    });

    this.bodyMaterials[region] = newMat;
    this.bodyTextures[region] = texture;

    // Update the material array on the mesh
    if (this.skinnedMesh && Array.isArray(this.skinnedMesh.material)) {
      const matIndex = region === 'top' ? 1 : 2;
      this.skinnedMesh.material[matIndex] = newMat;
    }
  }

  /** Reset body colors to original texture */
  resetBodyColors(): void {
    if (!this.skinnedMesh || !this.originalMaterial) return;

    if (this.materialsSplit) {
      // Restore original single material and remove groups
      const geometry = this.skinnedMesh.geometry;
      geometry.clearGroups();
      this.skinnedMesh.material = this.originalMaterial.clone();
      this.materialsSplit = false;
      this.bodyMaterials = { top: null, bottom: null };
      this.clothingColors = { top: null, bottom: null };
      // Dispose textures
      if (this.bodyTextures.top) this.bodyTextures.top.dispose();
      if (this.bodyTextures.bottom) this.bodyTextures.bottom.dispose();
      this.bodyTextures = { top: null, bottom: null };
    }
  }

  /** Get the skinned mesh reference */
  getSkinnedMesh(): THREE.SkinnedMesh | null {
    return this.skinnedMesh;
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
    this.skinnedMesh = null;
    this.originalMaterial = null;
    this.boneRegionMap.clear();
    this.vertexRegions = null;
    this.materialsSplit = false;
    this.bodyMaterials = { top: null, bottom: null };
    this.clothingColors = { top: null, bottom: null };
    if (this.bodyTextures.top) this.bodyTextures.top.dispose();
    if (this.bodyTextures.bottom) this.bodyTextures.bottom.dispose();
    this.bodyTextures = { top: null, bottom: null };
  }
}
