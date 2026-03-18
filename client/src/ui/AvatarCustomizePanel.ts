import * as THREE from 'three';
import type { AccessoryManager } from '../avatar/AccessoryManager';
import type { EventBus } from '../core/EventBus';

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
  private eventBus: EventBus;
  private visible = false;

  constructor(parent: HTMLElement, accessoryManager: AccessoryManager, eventBus: EventBus) {
    this.accessoryManager = accessoryManager;
    this.eventBus = eventBus;

    this.el = document.createElement('div');
    this.el.className = 'side-panel';
    this.el.style.display = 'none';
    this.el.innerHTML = this.buildHTML();
    parent.appendChild(this.el);

    this.bindEvents();
    this.listenEvents();
  }

  private buildHTML(): string {
    const categoryOptions = CATEGORIES.map(
      c => `<option value="${c.id}">${c.label}</option>`
    ).join('');

    return `
      <h3>角色定制</h3>

      <label>配件类别</label>
      <select id="acc-category">${categoryOptions}</select>

      <label>描述（如：红色长卷发）</label>
      <textarea id="acc-prompt" rows="2" placeholder="输入配件描述..."></textarea>

      <button id="acc-generate">生成配件</button>

      <div id="acc-status" style="margin-top:8px;font-size:12px;color:#888;"></div>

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

    genBtn.addEventListener('click', () => this.onGenerate());
    saveBtn.addEventListener('click', () => this.accessoryManager.saveConfig());

    // 微调滑条
    const sliderIds = ['adj-ox', 'adj-oy', 'adj-oz', 'adj-scale'];
    for (const id of sliderIds) {
      const slider = this.el.querySelector(`#${id}`) as HTMLInputElement;
      slider?.addEventListener('input', () => this.onAdjust());
    }
  }

  private listenEvents() {
    this.eventBus.on('accessory:generating', () => {
      this.setStatus('正在生成配件...');
      this.setGenerateEnabled(false);
    });

    this.eventBus.on('accessory:progress', () => {
      this.setStatus('生成中，请稍候...');
    });

    this.eventBus.on('accessory:generated', () => {
      this.setStatus('生成完成！');
      this.setGenerateEnabled(true);
      this.refreshList();
    });

    this.eventBus.on('accessory:equipped', () => this.refreshList());
    this.eventBus.on('accessory:unequipped', () => this.refreshList());
  }

  private async onGenerate() {
    const category = (this.el.querySelector('#acc-category') as HTMLSelectElement).value;
    const prompt = (this.el.querySelector('#acc-prompt') as HTMLTextAreaElement).value.trim();
    if (!prompt) {
      this.setStatus('请输入配件描述');
      return;
    }

    try {
      await this.accessoryManager.generateAccessory(prompt, category);
    } catch (err: any) {
      this.setStatus(`生成失败: ${err.message}`);
      this.setGenerateEnabled(true);
    }
  }

  private onAdjust() {
    const category = (this.el.querySelector('#acc-category') as HTMLSelectElement).value;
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
