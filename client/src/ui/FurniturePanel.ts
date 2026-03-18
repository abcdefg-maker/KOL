import type { FurnitureManager, FurnitureCatalogCategory, FurnitureCatalogItem } from '../room/FurnitureManager';
import type { FurniturePlacer } from '../room/FurniturePlacer';
import type { EventBus } from '../core/EventBus';

const CATEGORY_ICONS: Record<string, string> = {
  seating: '\u{1F6CB}',
  table: '\u{1F4CE}',
  lighting: '\u{1F4A1}',
  decoration: '\u{1F33F}',
  cars: '\u{1F697}',
};

export class FurniturePanel {
  private el: HTMLDivElement;
  private furnitureManager: FurnitureManager;
  private furniturePlacer: FurniturePlacer;
  private visible = false;

  constructor(
    parent: HTMLElement,
    furnitureManager: FurnitureManager,
    furniturePlacer: FurniturePlacer,
    eventBus: EventBus,
  ) {
    this.furnitureManager = furnitureManager;
    this.furniturePlacer = furniturePlacer;

    this.el = document.createElement('div');
    this.el.className = 'side-panel';
    this.el.style.display = 'none';
    this.el.innerHTML = `
      <h3>房间家具</h3>
      <div id="furniture-categories"></div>
      <div class="furniture-grid" id="furniture-grid"></div>
      <hr style="border-color:rgba(255,255,255,0.1);margin:16px 0;" />
      <h3>已放置</h3>
      <div id="placed-list"></div>
      <div style="margin-top:12px;">
        <p style="font-size:11px;color:#666;">
          快捷键：R 旋转 | Delete 删除 | Esc 取消
        </p>
      </div>
    `;
    parent.appendChild(this.el);

    // 加载目录后填充
    this.loadAndRender();
  }

  private async loadAndRender() {
    try {
      const catalog = await this.furnitureManager.loadCatalog();
      this.renderCategories(catalog.categories);
      if (catalog.categories.length > 0) {
        this.renderItems(catalog.categories[0]);
      }
    } catch {
      // catalog 不存在时显示提示
      const grid = this.el.querySelector('#furniture-grid') as HTMLDivElement;
      grid.innerHTML = '<p style="font-size:12px;color:#666;">暂无家具素材，请在 public/models/furniture/ 中添加</p>';
    }
  }

  private renderCategories(categories: FurnitureCatalogCategory[]) {
    const container = this.el.querySelector('#furniture-categories') as HTMLDivElement;
    container.innerHTML = '';

    for (const cat of categories) {
      const btn = document.createElement('button');
      btn.textContent = cat.name;
      btn.style.cssText = 'width:auto;padding:6px 14px;margin:0 4px 8px 0;font-size:12px;';
      btn.addEventListener('click', () => this.renderItems(cat));
      container.appendChild(btn);
    }
  }

  private renderItems(category: FurnitureCatalogCategory) {
    const grid = this.el.querySelector('#furniture-grid') as HTMLDivElement;
    grid.innerHTML = '';

    if (category.items.length === 0) {
      grid.innerHTML = '<p style="font-size:12px;color:#666;">该分类暂无素材</p>';
      return;
    }

    const icon = CATEGORY_ICONS[category.id] || '\u{1F4E6}';

    for (const item of category.items) {
      const div = document.createElement('div');
      div.className = 'furniture-item';
      div.innerHTML = `
        <div style="height:60px;display:flex;align-items:center;justify-content:center;color:#555;font-size:24px;">
          ${icon}
        </div>
        <span>${item.name}</span>
      `;
      div.addEventListener('click', () => {
        this.furniturePlacer.startPlacing(item.id);
      });
      grid.appendChild(div);
    }
  }

  private refreshPlacedList() {
    const container = this.el.querySelector('#placed-list') as HTMLDivElement;
    const placed = this.furnitureManager.getPlaced();

    if (placed.size === 0) {
      container.innerHTML = '<p style="font-size:12px;color:#666;">暂无家具</p>';
      return;
    }

    container.innerHTML = '';
    for (const [id, item] of placed) {
      const catalogItem = this.findCatalogItemName(item.modelId);
      const div = document.createElement('div');
      div.className = 'accessory-item';
      div.innerHTML = `
        <span class="name">${catalogItem || item.modelId}</span>
        <button class="remove-btn" data-id="${id}">删除</button>
      `;
      container.appendChild(div);
    }

    container.querySelectorAll('.remove-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const fid = (btn as HTMLElement).dataset.id!;
        this.furnitureManager.remove(fid);
        this.furnitureManager.saveLayout();
        this.refreshPlacedList();
      });
    });
  }

  private findCatalogItemName(modelId: string): string | null {
    const catalog = this.furnitureManager.getCatalog();
    if (!catalog) return null;
    for (const cat of catalog.categories) {
      const found = cat.items.find(i => i.id === modelId);
      if (found) return found.name;
    }
    return null;
  }

  show() {
    this.visible = true;
    this.el.style.display = 'block';
    this.refreshPlacedList();
  }

  hide() {
    this.visible = false;
    this.el.style.display = 'none';
  }
}
