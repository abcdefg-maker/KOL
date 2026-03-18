import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BoneAttacher, AttachPoint } from './BoneAttacher';
import type { EventBus } from '../core/EventBus';

export interface AccessoryRecord {
  id: string;
  category: string;
  name: string;
  modelUrl: string;
  attachId: string;
  prompt: string;
  attachPoint: AttachPoint;
}

export interface AvatarConfig {
  baseModelUrl: string;
  accessories: Array<{
    category: string;
    modelUrl: string;
    prompt: string;
    attachPoint: {
      boneName: string;
      offset: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    };
  }>;
}

const STORAGE_KEY = 'kol_avatar_config';

export class AccessoryManager {
  private loader = new GLTFLoader();
  private boneAttacher: BoneAttacher;
  private eventBus: EventBus;
  private equipped = new Map<string, AccessoryRecord>();
  private cache = new Map<string, THREE.Group>();

  constructor(boneAttacher: BoneAttacher, eventBus: EventBus) {
    this.boneAttacher = boneAttacher;
    this.eventBus = eventBus;
  }

  /** 生成配件（调用后端API） */
  async generateAccessory(prompt: string, category: string): Promise<string> {
    this.eventBus.emit('accessory:generating', { prompt, category });

    // 提交生成任务
    const res = await fetch('/api/accessory-gen/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, category }),
    });
    const { taskId } = await res.json();

    // 轮询任务状态
    const modelUrl = await this.pollTask(taskId);

    // 装备配件
    await this.equip(category, modelUrl, prompt);

    this.eventBus.emit('accessory:generated', { category, modelUrl });
    return modelUrl;
  }

  private async pollTask(taskId: string): Promise<string> {
    while (true) {
      await new Promise(r => setTimeout(r, 5000));
      const res = await fetch(`/api/accessory-gen/task/${taskId}`);
      const data = await res.json();

      if (data.status === 'success' && data.modelUrl) {
        return data.modelUrl;
      }
      if (data.status === 'failed') {
        throw new Error('配件生成失败');
      }
      this.eventBus.emit('accessory:progress', { taskId, status: data.status });
    }
  }

  /** 装备配件 */
  async equip(category: string, modelUrl: string, prompt: string = ''): Promise<void> {
    // 先卸载同类别的旧配件
    this.unequip(category);

    // 加载模型
    let model = this.cache.get(modelUrl);
    if (!model) {
      const gltf = await this.loader.loadAsync(modelUrl);
      model = gltf.scene;
      this.cache.set(modelUrl, model);
    }

    const clone = model.clone();
    const attachPoint = this.boneAttacher.inferAttachPoint(category);
    const attachId = this.boneAttacher.attach(clone, attachPoint);

    const record: AccessoryRecord = {
      id: `acc_${Date.now()}`,
      category,
      name: prompt || category,
      modelUrl,
      attachId,
      prompt,
      attachPoint,
    };

    this.equipped.set(category, record);
    this.eventBus.emit('accessory:equipped', record);
  }

  /** 卸载指定类别的配件 */
  unequip(category: string): void {
    const existing = this.equipped.get(category);
    if (existing) {
      this.boneAttacher.detach(existing.attachId);
      this.equipped.delete(category);
      this.eventBus.emit('accessory:unequipped', category);
    }
  }

  /** 获取所有已装备的配件 */
  getEquipped(): Map<string, AccessoryRecord> {
    return this.equipped;
  }

  /** 更新配件挂载参数 */
  updateAttachPoint(category: string, point: Partial<AttachPoint>): void {
    const record = this.equipped.get(category);
    if (record) {
      this.boneAttacher.updateAttachPoint(record.attachId, point);
    }
  }

  /** 保存配置到 localStorage */
  saveConfig(): void {
    const config: AvatarConfig = {
      baseModelUrl: '/models/base/stickman.glb',
      accessories: Array.from(this.equipped.values()).map(r => ({
        category: r.category,
        modelUrl: r.modelUrl,
        prompt: r.prompt,
        attachPoint: {
          boneName: r.attachPoint.boneName,
          offset: [r.attachPoint.offset.x, r.attachPoint.offset.y, r.attachPoint.offset.z],
          rotation: [r.attachPoint.rotation.x, r.attachPoint.rotation.y, r.attachPoint.rotation.z],
          scale: [r.attachPoint.scale.x, r.attachPoint.scale.y, r.attachPoint.scale.z],
        },
      })),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  }

  /** 从 localStorage 加载配置 */
  async loadConfig(): Promise<void> {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const config: AvatarConfig = JSON.parse(raw);
    for (const acc of config.accessories) {
      await this.equip(acc.category, acc.modelUrl, acc.prompt);
      // 恢复微调参数
      this.updateAttachPoint(acc.category, {
        offset: new THREE.Vector3(...acc.attachPoint.offset),
        rotation: new THREE.Euler(...acc.attachPoint.rotation),
        scale: new THREE.Vector3(...acc.attachPoint.scale),
      });
    }
  }
}
