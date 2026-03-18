import * as THREE from 'three';
import type { AccessoryManager } from '../avatar/AccessoryManager';
import type { AvatarCustomizer } from '../avatar/AvatarCustomizer';
import type { EventBus } from '../core/EventBus';

interface HairCatalogItem {
  id: string;
  file: string;
  name: string;
  nameZh: string;
  tags: string[];
}

const CATEGORIES = [
  { id: 'hair', label: '头发' },
  { id: 'hat', label: '帽子' },
  { id: 'top', label: '上衣' },
  { id: 'bottom', label: '下装' },
  { id: 'glasses', label: '眼镜' },
];

export class AvatarCustomizePanel {
  private el: HTMLDivElement;
  private accessoryManager: AccessoryManager;
  private avatarCustomizer: AvatarCustomizer;
  private eventBus: EventBus;
  private visible = false;
  private hairCatalog: HairCatalogItem[] = [];

  constructor(
    parent: HTMLElement,
    accessoryManager: AccessoryManager,
    avatarCustomizer: AvatarCustomizer,
    eventBus: EventBus
  ) {
    this.accessoryManager = accessoryManager;
    this.avatarCustomizer = avatarCustomizer;
    this.eventBus = eventBus;

    this.el = document.createElement('div');
    this.el.className = 'side-panel';
    this.el.style.display = 'none';
    this.el.innerHTML = this.buildHTML();
    parent.appendChild(this.el);

    this.bindEvents();
    this.listenEvents();
    this.loadHairCatalog();
  }

  private buildHTML(): string {
    return `
      <h3>AI 角色定制</h3>

      <label>描述你想要的外观</label>
      <textarea id="acc-prompt" rows="3" placeholder="例如：红色长卷发，蓝色卫衣配黑色裤子"></textarea>

      <button id="acc-generate">AI 定制</button>

      <div id="acc-status" style="margin-top:8px;font-size:12px;color:#888;"></div>
      <div id="acc-interpretation" style="margin-top:4px;font-size:12px;color:#4a9eff;display:none;"></div>

      <div id="hair-quick-select" style="margin-top:16px;">
        <h3>快速选择发型</h3>
        <div id="hair-grid" class="hair-grid"></div>
      </div>

      <div class="accessory-list" id="acc-list">
        <h3 style="margin-top:16px;">已装备</h3>
        <div id="acc-items"></div>
      </div>

      <div id="acc-adjust" style="display:none;margin-top:16px;">
        <h3>微调</h3>
        <div class="slider-group">
          <label>X 偏移 <span id="adj-ox-val">0</span></label>
          <input type="range" id="adj-ox" min="-0.5" max="0.5" step="0.01" value="0" />
        </div>
        <div class="slider-group">
          <label>Y 偏移 <span id="adj-oy-val">0</span></label>
          <input type="range" id="adj-oy" min="-0.5" max="0.5" step="0.01" value="0" />
        </div>
        <div class="slider-group">
          <label>Z 偏移 <span id="adj-oz-val">0</span></label>
          <input type="range" id="adj-oz" min="-0.5" max="0.5" step="0.01" value="0" />
        </div>
        <div class="slider-group">
          <label>缩放 <span id="adj-scale-val">1</span></label>
          <input type="range" id="adj-scale" min="0.1" max="3" step="0.05" value="1" />
        </div>
      </div>

      <button id="acc-save" style="margin-top:16px;">保存配置</button>
    `;
  }

  private bindEvents() {
    const genBtn = this.el.querySelector('#acc-generate') as HTMLButtonElement;
    const saveBtn = this.el.querySelector('#acc-save') as HTMLButtonElement;

    genBtn.addEventListener('click', () => this.onAICustomize());
    saveBtn.addEventListener('click', () => this.accessoryManager.saveConfig());

    // 微调滑条
    const sliderIds = ['adj-ox', 'adj-oy', 'adj-oz', 'adj-scale'];
    for (const id of sliderIds) {
      const slider = this.el.querySelector(`#${id}`) as HTMLInputElement;
      slider?.addEventListener('input', () => this.onAdjust());
    }
  }

  private listenEvents() {
    this.eventBus.on('customize:start', () => {
      this.setStatus('AI 正在分析你的需求...');
      this.setGenerateEnabled(false);
    });

    this.eventBus.on('customize:done', (result: any) => {
      this.setStatus('定制完成！');
      this.setGenerateEnabled(true);
      if (result.interpretation) {
        const interpEl = this.el.querySelector('#acc-interpretation') as HTMLElement;
        interpEl.textContent = `AI 理解: ${result.interpretation}`;
        interpEl.style.display = 'block';
      }
      this.refreshList();
    });

    this.eventBus.on('customize:error', (data: any) => {
      this.setStatus(`定制失败: ${data.error}`);
      this.setGenerateEnabled(true);
    });

    // Texture generation events
    this.eventBus.on('texture:generating', () => {
      this.setStatus('正在生成衣服纹理（预计 10 秒）...');
    });

    this.eventBus.on('texture:done', () => {
      this.setStatus('纹理生成完成！');
    });

    this.eventBus.on('texture:failed', () => {
      this.setStatus('纹理生成失败，已使用纯色方案');
    });

    // Legacy events for direct equip/unequip
    this.eventBus.on('accessory:equipped', () => this.refreshList());
    this.eventBus.on('accessory:unequipped', () => this.refreshList());
  }

  private async onAICustomize() {
    const prompt = (this.el.querySelector('#acc-prompt') as HTMLTextAreaElement).value.trim();
    if (!prompt) {
      this.setStatus('请输入角色外观描述');
      return;
    }

    try {
      await this.avatarCustomizer.customize(prompt);
    } catch (err: any) {
      this.setStatus(`定制失败: ${err.message}`);
      this.setGenerateEnabled(true);
    }
  }

  private async loadHairCatalog() {
    try {
      const res = await fetch('/api/avatar/hair-catalog');
      if (res.ok) {
        this.hairCatalog = await res.json();
      } else {
        // Fallback: load catalog.json directly
        const res2 = await fetch('/models/hairs/catalog.json');
        if (res2.ok) {
          const data = await res2.json();
          this.hairCatalog = data.hairs || [];
        }
      }
      this.renderHairGrid();
    } catch {
      // Silently fail, hair grid just won't show
    }
  }

  private renderHairGrid() {
    const grid = this.el.querySelector('#hair-grid') as HTMLDivElement;
    if (!grid || this.hairCatalog.length === 0) return;

    grid.innerHTML = '';
    for (const hair of this.hairCatalog) {
      const item = document.createElement('div');
      item.className = 'hair-grid-item';
      item.title = hair.nameZh;
      item.innerHTML = `<span class="hair-name">${hair.nameZh}</span>`;
      item.addEventListener('click', () => this.onQuickSelectHair(hair));
      grid.appendChild(item);
    }
  }

  private async onQuickSelectHair(hair: HairCatalogItem) {
    this.setStatus(`正在装备: ${hair.nameZh}...`);
    try {
      await this.avatarCustomizer.equipHairDirect(`/models/hairs/${hair.file}`, hair.nameZh);
      this.setStatus(`已装备: ${hair.nameZh}`);
      this.refreshList();
    } catch (err: any) {
      this.setStatus(`装备失败: ${err.message}`);
    }
  }

  private onAdjust() {
    // Get the first equipped accessory category for adjustment
    const equipped = this.accessoryManager.getEquipped();
    if (equipped.size === 0) return;

    const category = equipped.keys().next().value!;
    const ox = parseFloat((this.el.querySelector('#adj-ox') as HTMLInputElement).value);
    const oy = parseFloat((this.el.querySelector('#adj-oy') as HTMLInputElement).value);
    const oz = parseFloat((this.el.querySelector('#adj-oz') as HTMLInputElement).value);
    const s = parseFloat((this.el.querySelector('#adj-scale') as HTMLInputElement).value);

    // 更新显示值
    (this.el.querySelector('#adj-ox-val') as HTMLElement).textContent = ox.toFixed(2);
    (this.el.querySelector('#adj-oy-val') as HTMLElement).textContent = oy.toFixed(2);
    (this.el.querySelector('#adj-oz-val') as HTMLElement).textContent = oz.toFixed(2);
    (this.el.querySelector('#adj-scale-val') as HTMLElement).textContent = s.toFixed(2);

    this.accessoryManager.updateAttachPoint(category, {
      offset: new THREE.Vector3(ox, oy, oz),
      scale: new THREE.Vector3(s, s, s),
    });
  }

  private refreshList() {
    const container = this.el.querySelector('#acc-items') as HTMLDivElement;
    const equipped = this.accessoryManager.getEquipped();
    const adjustPanel = this.el.querySelector('#acc-adjust') as HTMLDivElement;

    if (equipped.size === 0) {
      container.innerHTML = '<p style="font-size:12px;color:#666;">暂无配件</p>';
      adjustPanel.style.display = 'none';
      return;
    }

    adjustPanel.style.display = 'block';

    container.innerHTML = '';
    for (const [category, record] of equipped) {
      const item = document.createElement('div');
      item.className = 'accessory-item';
      item.innerHTML = `
        <span class="name">${CATEGORIES.find(c => c.id === category)?.label || category}: ${record.name}</span>
        <button class="remove-btn" data-category="${category}">移除</button>
      `;
      container.appendChild(item);
    }

    container.querySelectorAll('.remove-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cat = (btn as HTMLElement).dataset.category!;
        this.accessoryManager.unequip(cat);
      });
    });
  }

  private setStatus(text: string) {
    const el = this.el.querySelector('#acc-status') as HTMLElement;
    if (el) el.textContent = text;
  }

  private setGenerateEnabled(enabled: boolean) {
    const btn = this.el.querySelector('#acc-generate') as HTMLButtonElement;
    if (btn) btn.disabled = !enabled;
  }

  show() {
    this.visible = true;
    this.el.style.display = 'block';
    this.refreshList();
  }

  hide() {
    this.visible = false;
    this.el.style.display = 'none';
  }
}
