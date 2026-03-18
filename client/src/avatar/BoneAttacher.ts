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
    boneName: 'mixamorig:Head_06',
    offset: new THREE.Vector3(0, 0.1, 0),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
  hat: {
    boneName: 'mixamorig:Head_06',
    offset: new THREE.Vector3(0, 0.2, 0),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
  top: {
    boneName: 'mixamorig:Spine2_04',
    offset: new THREE.Vector3(0, 0, 0),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
  bottom: {
    boneName: 'mixamorig:Hips_01',
    offset: new THREE.Vector3(0, 0, 0),
    rotation: new THREE.Euler(0, 0, 0),
    scale: new THREE.Vector3(1, 1, 1),
  },
  glasses: {
    boneName: 'mixamorig:Head_06',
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
      boneName: 'mixamorig:Spine_02',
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
      const fuzzy = allBones.find(n =>
        n.toLowerCase().includes(point.boneName.toLowerCase().replace('mixamorig', ''))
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
