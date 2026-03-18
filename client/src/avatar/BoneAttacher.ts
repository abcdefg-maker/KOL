import * as THREE from 'three';
import type { AvatarLoader } from './AvatarLoader';

export interface AttachPoint {
  boneName: string;
  offset: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
}

interface Attachment {
  container: THREE.Group;
  bone: THREE.Bone;
  point: AttachPoint;
}

/** 类别到骨骼的默认映射（适配 stickman.glb Mixamo 骨骼命名） */
const CATEGORY_BONE_MAP: Record<string, AttachPoint> = {
  hair: {
    boneName: 'mixamorigHead_06',
    offset: new THREE.Vector3(0, 0.1, 0),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
  hat: {
    boneName: 'mixamorigHead_06',
    offset: new THREE.Vector3(0, 0.2, 0),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
  top: {
    boneName: 'mixamorigSpine2_04',
    offset: new THREE.Vector3(0, 0, 0),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
  bottom: {
    boneName: 'mixamorigHips_01',
    offset: new THREE.Vector3(0, 0, 0),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
  glasses: {
    boneName: 'mixamorigHead_06',
    offset: new THREE.Vector3(0, 0.05, 0.08),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
};

export class BoneAttacher {
  private avatarLoader: AvatarLoader;
  private attachments = new Map<string, Attachment>();

  constructor(avatarLoader: AvatarLoader) {
    this.avatarLoader = avatarLoader;
  }

  /** 获取所有可用骨骼名 */
  getAvailableBones(): string[] {
    return this.avatarLoader.getAllBoneNames();
  }

  /** 根据类别推断挂载点 */
  inferAttachPoint(category: string): AttachPoint {
    const preset = CATEGORY_BONE_MAP[category];
    if (preset) {
      return {
        boneName: preset.boneName,
        offset: preset.offset.clone(),
        rotation: preset.rotation.clone(),
        scale: preset.scale.clone(),
      };
    }
    // 默认挂到 spine
    return {
      boneName: 'mixamorigSpine_02',
      offset: new THREE.Vector3(0, 0, 0),
      rotation: new THREE.Euler(0, 0, 0),
      scale: new THREE.Vector3(1, 1, 1),
    };
  }

  /** 将配件模型挂载到指定骨骼 */
  attach(accessoryModel: THREE.Group, point: AttachPoint): string {
    const bone = this.avatarLoader.getBone(point.boneName);
    if (!bone) {
      // 尝试模糊匹配
      const allBones = this.avatarLoader.getAllBoneNames();
      const searchTerm = point.boneName.toLowerCase().replace('mixamorig:', '').replace('mixamorig', '');
      const fuzzy = allBones.find(n =>
        n.toLowerCase().includes(searchTerm)
      );
      if (fuzzy) {
        const foundBone = this.avatarLoader.getBone(fuzzy);
        if (foundBone) return this.attachToBone(accessoryModel, foundBone, point);
      }
      throw new Error(`Bone "${point.boneName}" not found. Available: ${allBones.join(', ')}`);
    }

    return this.attachToBone(accessoryModel, bone, point);
  }

  private attachToBone(accessoryModel: THREE.Group, bone: THREE.Bone, point: AttachPoint): string {
    // 将 SkinnedMesh 烘焙为普通 Mesh，避免独立骨架导致不跟随父节点
    this.bakeSkinnedMeshes(accessoryModel);

    // 自动归一化配件尺寸
    const box = new THREE.Box3().setFromObject(accessoryModel);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0.5) {
      const scaleFactor = 0.3 / maxDim;
      accessoryModel.scale.multiplyScalar(scaleFactor);
    }

    // 居中
    const center = box.getCenter(new THREE.Vector3());
    accessoryModel.position.sub(center);

    const container = new THREE.Group();
    container.position.copy(point.offset);
    container.rotation.copy(point.rotation);
    container.scale.copy(point.scale);
    container.add(accessoryModel);

    const attachId = `attach_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    container.userData.attachId = attachId;
    bone.add(container);

    this.attachments.set(attachId, { container, bone, point });
    return attachId;
  }

  /**
   * 将模型中的 SkinnedMesh 烘焙为普通 Mesh。
   * SkinnedMesh 有独立骨架，顶点位置由自己的骨骼矩阵驱动，
   * 导致父节点的 position/scale 变化无法影响渲染结果，
   * 且在房间场景中不会跟随角色移动。
   */
  private bakeSkinnedMeshes(model: THREE.Group): void {
    const replacements: Array<{ old: THREE.SkinnedMesh; mesh: THREE.Mesh; parent: THREE.Object3D }> = [];

    model.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh && child.parent) {
        // 确保骨骼矩阵是最新的
        child.skeleton?.update();

        // 烘焙当前骨骼姿势到几何体
        const bakedGeometry = child.geometry.clone();
        const posAttr = bakedGeometry.getAttribute('position');
        const normalAttr = bakedGeometry.getAttribute('normal');
        const skinIndexAttr = bakedGeometry.getAttribute('skinIndex');
        const skinWeightAttr = bakedGeometry.getAttribute('skinWeight');

        if (posAttr && skinIndexAttr && skinWeightAttr) {
          const skeleton = child.skeleton;
          const bindMatrix = child.bindMatrix;
          const bindMatrixInverse = child.bindMatrixInverse;

          // 更新骨骼矩阵
          skeleton.bones.forEach(b => b.updateWorldMatrix(true, false));
          skeleton.update();

          const skinMatrixElements = new Float32Array(16);
          const boneMatrix = new THREE.Matrix4();
          const vertex = new THREE.Vector4();

          for (let i = 0; i < posAttr.count; i++) {
            // 清零累加矩阵
            skinMatrixElements.fill(0);

            // 累加骨骼权重
            for (let j = 0; j < 4; j++) {
              const boneIdx = Math.round(skinIndexAttr.array[i * 4 + j]);
              const weight = skinWeightAttr.array[i * 4 + j];
              if (weight === 0) continue;

              if (skeleton.boneMatrices) {
                boneMatrix.fromArray(skeleton.boneMatrices, boneIdx * 16);
              } else {
                boneMatrix.multiplyMatrices(skeleton.bones[boneIdx].matrixWorld, bindMatrixInverse);
              }

              // 手动累加: skinMatrix += boneMatrix * weight
              const bm = boneMatrix.elements;
              for (let k = 0; k < 16; k++) {
                skinMatrixElements[k] += bm[k] * weight;
              }
            }

            const skinMatrix = new THREE.Matrix4().fromArray(skinMatrixElements);

            // 变换顶点位置
            vertex.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i), 1);
            vertex.applyMatrix4(bindMatrix);
            vertex.applyMatrix4(skinMatrix);
            posAttr.setXYZ(i, vertex.x, vertex.y, vertex.z);

            // 变换法线
            if (normalAttr) {
              vertex.set(normalAttr.getX(i), normalAttr.getY(i), normalAttr.getZ(i), 0);
              vertex.applyMatrix4(skinMatrix);
              const len = Math.sqrt(vertex.x ** 2 + vertex.y ** 2 + vertex.z ** 2);
              if (len > 0) {
                normalAttr.setXYZ(i, vertex.x / len, vertex.y / len, vertex.z / len);
              }
            }
          }

          posAttr.needsUpdate = true;
          if (normalAttr) normalAttr.needsUpdate = true;
        }

        // 移除骨骼相关属性
        bakedGeometry.deleteAttribute('skinIndex');
        bakedGeometry.deleteAttribute('skinWeight');

        const mesh = new THREE.Mesh(bakedGeometry, child.material);
        mesh.name = child.name;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        replacements.push({ old: child, mesh, parent: child.parent });
      }
    });

    // 替换（不在 traverse 中修改树结构）
    for (const { old, mesh, parent } of replacements) {
      parent.add(mesh);
      parent.remove(old);
      old.geometry.dispose();
    }
  }

  /** 卸载配件 */
  detach(attachId: string): void {
    const attachment = this.attachments.get(attachId);
    if (attachment) {
      attachment.bone.remove(attachment.container);
      this.attachments.delete(attachId);
    }
  }

  /** 更新挂载点参数 */
  updateAttachPoint(attachId: string, point: Partial<AttachPoint>): void {
    const attachment = this.attachments.get(attachId);
    if (!attachment) return;

    if (point.offset) {
      attachment.container.position.copy(point.offset);
      attachment.point.offset.copy(point.offset);
    }
    if (point.rotation) {
      attachment.container.rotation.copy(point.rotation);
      attachment.point.rotation.copy(point.rotation);
    }
    if (point.scale) {
      attachment.container.scale.copy(point.scale);
      attachment.point.scale.copy(point.scale);
    }
  }

  /** 获取当前所有挂载 */
  getAttachments(): Map<string, Attachment> {
    return this.attachments;
  }
}
