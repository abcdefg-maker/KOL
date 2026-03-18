import * as THREE from 'three';
import type { AccessoryManager } from './AccessoryManager';
import type { AvatarLoader } from './AvatarLoader';
import type { EventBus } from '../core/EventBus';

export interface CustomizeResult {
  hair?: {
    modelId: string;
    modelUrl: string;
    reason: string;
  };
  clothing?: {
    top: string | null;
    bottom: string | null;
  };
  texturePrompts?: {
    top: string | null;
    bottom: string | null;
  };
  interpretation: string;
}

export class AvatarCustomizer {
  private accessoryManager: AccessoryManager;
  private avatarLoader: AvatarLoader;
  private eventBus: EventBus;

  constructor(
    accessoryManager: AccessoryManager,
    avatarLoader: AvatarLoader,
    eventBus: EventBus
  ) {
    this.accessoryManager = accessoryManager;
    this.avatarLoader = avatarLoader;
    this.eventBus = eventBus;
  }

  /** Main entry: user describes their avatar, AI returns selections */
  async customize(description: string): Promise<CustomizeResult> {
    this.eventBus.emit('customize:start', { description });

    try {
      const res = await fetch('/api/avatar/customize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '请求失败');
      }

      const result: CustomizeResult = await res.json();

      // Apply hair
      if (result.hair) {
        await this.applyHair(result.hair.modelUrl, description);
      }

      // Apply clothing colors (fast preview / fallback)
      if (result.clothing) {
        this.applyClothingColors(result.clothing);
      }

      this.eventBus.emit('customize:done', result);

      // Async texture generation (non-blocking, fallback to solid color on failure)
      if (result.texturePrompts?.top || result.texturePrompts?.bottom) {
        this.generateAndApplyTextures(result.texturePrompts);
      }

      return result;
    } catch (err: any) {
      this.eventBus.emit('customize:error', { error: err.message });
      throw err;
    }
  }

  /** Equip a hair model directly by URL (for quick-select from catalog) */
  async equipHairDirect(modelUrl: string, name: string): Promise<void> {
    await this.accessoryManager.equip('hair', modelUrl, name);
  }

  private async applyHair(modelUrl: string, prompt: string): Promise<void> {
    await this.accessoryManager.equip('hair', modelUrl, prompt);
  }

  private applyClothingColors(colors: { top: string | null; bottom: string | null }): void {
    if (colors.top) {
      this.avatarLoader.setBodyColor('top', colors.top);
    }
    if (colors.bottom) {
      this.avatarLoader.setBodyColor('bottom', colors.bottom);
    }
  }

  /** Generate textures via Gemini and apply them (async, non-blocking) */
  private async generateAndApplyTextures(
    prompts: { top: string | null; bottom: string | null }
  ): Promise<void> {
    this.eventBus.emit('texture:generating');

    try {
      const res = await fetch('/api/avatar/generate-texture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topPrompt: prompts.top,
          bottomPrompt: prompts.bottom,
        }),
      });

      if (!res.ok) {
        throw new Error('Texture generation request failed');
      }

      const data = await res.json();
      if (data.errors) console.warn('[Texture] Partial errors:', data.errors);

      const loader = new THREE.TextureLoader();
      const promises: Promise<void>[] = [];

      if (data.top) {
        promises.push(
          loader.loadAsync(data.top).then((tex) => {
            this.avatarLoader.setBodyTexture('top', tex);
          })
        );
      }
      if (data.bottom) {
        promises.push(
          loader.loadAsync(data.bottom).then((tex) => {
            this.avatarLoader.setBodyTexture('bottom', tex);
          })
        );
      }

      await Promise.all(promises);

      if (data.top || data.bottom) {
        this.eventBus.emit('texture:done');
      } else {
        this.eventBus.emit('texture:failed', { error: '纹理生成失败' });
      }
    } catch (err: any) {
      console.warn('[Texture] Generation failed:', err.message);
      this.eventBus.emit('texture:failed', { error: err.message });
    }
  }
}
