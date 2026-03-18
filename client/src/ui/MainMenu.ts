import type { EventBus } from '../core/EventBus';

export class MainMenu {
  private el: HTMLDivElement;
  private buttons: HTMLButtonElement[] = [];

  constructor(parent: HTMLElement, eventBus: EventBus) {
    this.el = document.createElement('div');
    this.el.className = 'main-menu';

    const scenes = [
      { id: 'avatar', label: '角色定制' },
      { id: 'room', label: '我的房间' },
    ];

    for (const s of scenes) {
      const btn = document.createElement('button');
      btn.textContent = s.label;
      btn.dataset.scene = s.id;
      btn.addEventListener('click', () => {
        eventBus.emit('scene:switch', s.id);
        this.setActive(s.id);
      });
      this.buttons.push(btn);
      this.el.appendChild(btn);
    }

    // 默认选中角色定制
    this.setActive('avatar');

    parent.appendChild(this.el);

    eventBus.on('scene:changed', (scene: string) => {
      this.setActive(scene);
    });
  }

  private setActive(sceneId: string) {
    for (const btn of this.buttons) {
      btn.classList.toggle('active', btn.dataset.scene === sceneId);
    }
  }
}
