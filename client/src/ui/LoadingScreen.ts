export class LoadingScreen {
  private el: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'loading-screen';
    this.el.innerHTML = `
      <h1>KOL</h1>
      <p style="margin-bottom:20px;color:#aaa">虚拟社交空间</p>
      <div class="loading-bar"><div class="loading-bar-fill"></div></div>
      <p class="loading-text" style="margin-top:12px;font-size:13px;color:#888"></p>
    `;
    parent.appendChild(this.el);
  }

  show(text = '加载中...') {
    this.el.style.display = 'flex';
    this.el.classList.remove('fade-out');
    const textEl = this.el.querySelector('.loading-text') as HTMLElement;
    if (textEl) textEl.textContent = text;
  }

  setProgress(percent: number) {
    const fill = this.el.querySelector('.loading-bar-fill') as HTMLElement;
    if (fill) fill.style.width = `${Math.min(100, percent)}%`;
  }

  hide() {
    this.el.classList.add('fade-out');
    setTimeout(() => {
      this.el.style.display = 'none';
    }, 500);
  }
}
