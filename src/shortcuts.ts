import { assetManager } from './assets';
import type { AppContext } from './context';
import { mountSanitizedSvg, uid } from './sanitize';
import type { Shortcut, ShortcutLoc } from './types';
import { showConfirm, showToast } from './ui';

const ALL_GRID_SVG =
  '<svg viewBox="0 0 24 24"><path d="M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z"/></svg>';

const DEFAULT_CAT_SVG = '<svg viewBox="0 0 24 24" fill="#fff"><circle cx="12" cy="12" r="10"/></svg>';

export class ShortcutsController {
  private drawerQuery = '';

  constructor(private ctx: AppContext) {}

  setDrawerQuery(q: string): void {
    this.drawerQuery = q.trim().toLowerCase();
    this.renderExtendedList();
  }

  renderShortcuts(): void {
    const grid = document.getElementById('main-grid');
    if (!grid) return;
    grid.textContent = '';

    const frag = document.createDocumentFragment();
    this.ctx.data.shortcuts
      .filter((i) => i.loc === 'main' || i.loc === 'both')
      .forEach((item) => {
        const el = document.createElement('div');
        el.className = 'shortcut-item';
        el.draggable = true;
        el.dataset.id = item.id;

        const iconBox = document.createElement('div');
        iconBox.className = 'icon-box';

        if (item.icon && item.icon.trim().startsWith('<svg')) {
          mountSanitizedSvg(iconBox, item.icon, {
            sizePercent: item.svgSize || 60,
            fill: item.iconColor || undefined,
            stroke: item.iconColor || undefined,
          });
        } else {
          const letter = document.createElement('div');
          letter.className = 'icon-letter';
          letter.textContent = item.name ? item.name[0].toUpperCase() : '?';

          const img = document.createElement('img');
          img.alt = '';
          iconBox.append(letter, img);

          const url = item.icon || this.ctx.getIconUrl(item.url);
          if (url) assetManager.loadImg(img, url, letter);
          else letter.style.display = 'flex';
        }

        const title = document.createElement('div');
        title.className = 'item-title';
        title.textContent = item.name;
        el.append(iconBox, title);

        el.addEventListener('dragstart', (e) => {
          e.stopPropagation();
          // Firefox 必须在 dragstart 设置 dataTransfer，否则拖拽不会启动
          e.dataTransfer?.setData('text/plain', item.id);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
          this.ctx.state.dragSrc = el;
          this.ctx.state.dragType = 'item';
          el.classList.add('dragging');
          document.getElementById('trash-zone')?.classList.add('active');
        });

        el.addEventListener('dragend', (e) => {
          e.stopPropagation();
          this.ctx.state.dragSrc = null;
          this.ctx.state.dragType = null;
          el.classList.remove('dragging');
          document.getElementById('trash-zone')?.classList.remove('active');
          document.getElementById('trash-zone')?.classList.remove('hover');
        });

        el.addEventListener('dragover', (e) => e.preventDefault());
        el.addEventListener('drop', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (this.ctx.state.dragType !== 'item') return;
          const srcEl = this.ctx.state.dragSrc;
          this.ctx.state.dragSrc = null;
          this.ctx.state.dragType = null;
          const target = (e.target as HTMLElement).closest<HTMLElement>('.shortcut-item');
          if (srcEl instanceof HTMLElement && target && target !== srcEl && srcEl.dataset.id && target.dataset.id) {
            this.reorder(srcEl.dataset.id, target.dataset.id);
          }
        });

        el.onclick = () => this.ctx.handleShortcutClick(item);
        el.oncontextmenu = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openEditModal(item.id);
        };
        frag.appendChild(el);
      });

    grid.appendChild(frag);
    this.renderExtendedTabs();
    this.renderExtendedList();
  }

  renderExtendedTabs(): void {
    const tabs = document.getElementById('category-tabs');
    if (!tabs) return;
    tabs.textContent = '';

    const allBtn = document.createElement('div');
    allBtn.className = `cat-btn ${this.ctx.state.catFilter === 'all' ? 'active' : ''}`;
    mountSanitizedSvg(allBtn, ALL_GRID_SVG);
    const allLabel = document.createElement('span');
    allLabel.textContent = '全部';
    allBtn.appendChild(allLabel);
    allBtn.onclick = () => {
      this.ctx.state.catFilter = 'all';
      this.renderExtendedTabs();
      this.renderExtendedList();
    };
    tabs.appendChild(allBtn);

    this.ctx.data.categories.forEach((cat, idx) => {
      const btn = document.createElement('div');
      btn.className = `cat-btn ${this.ctx.state.catFilter === cat.id ? 'active' : ''}`;
      btn.draggable = true;

      if (cat.icon && cat.icon.trim().startsWith('<svg')) {
        mountSanitizedSvg(btn, cat.icon);
      } else if (cat.icon) {
        const img = document.createElement('img');
        img.alt = '';
        img.style.display = 'none';
        btn.appendChild(img);
        assetManager.loadImg(img, cat.icon);
      }

      const nameSpan = document.createElement('span');
      nameSpan.textContent = cat.name;
      btn.appendChild(nameSpan);

      btn.onclick = () => {
        this.ctx.state.catFilter = cat.id;
        this.renderExtendedTabs();
        this.renderExtendedList();
      };
      btn.oncontextmenu = (e) => {
        e.preventDefault();
        this.openCatEdit(cat.id);
      };

      btn.addEventListener('dragstart', (e) => {
        e.stopPropagation();
        e.dataTransfer?.setData('text/plain', cat.id);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        this.ctx.state.dragType = 'cat';
        this.ctx.state.dragSrc = idx;
      });

      btn.addEventListener('dragend', (e) => {
        e.stopPropagation();
        this.ctx.state.dragSrc = null;
        this.ctx.state.dragType = null;
        btn.classList.remove('drag-over');
      });

      btn.addEventListener('dragover', (e) => {
        e.preventDefault();
        btn.classList.add('drag-over');
      });

      btn.addEventListener('dragleave', () => btn.classList.remove('drag-over'));

      btn.addEventListener('drop', (e) => {
        e.stopPropagation();
        e.preventDefault();
        btn.classList.remove('drag-over');
        const dragType = this.ctx.state.dragType;
        const dragSrc = this.ctx.state.dragSrc;
        this.ctx.state.dragSrc = null;
        this.ctx.state.dragType = null;
        if (dragType === 'cat' && typeof dragSrc === 'number') {
          const fromIdx = dragSrc;
          const toIdx = idx;
          if (fromIdx !== toIdx) {
            const [moved] = this.ctx.data.categories.splice(fromIdx, 1);
            this.ctx.data.categories.splice(toIdx, 0, moved);
            void this.ctx.save();
            this.renderExtendedTabs();
            if (this.ctx.state.catFilter !== 'all') this.renderExtendedList();
          }
        } else if (dragType === 'item' && dragSrc instanceof HTMLElement) {
          const itemId = dragSrc.dataset.id;
          if (itemId) this.moveItemToCategory(itemId, cat.id);
        }
      });

      tabs.appendChild(btn);
    });
  }

  private moveItemToCategory(itemId: string, catId: string): void {
    const item = this.ctx.data.shortcuts.find((i) => i.id === itemId);
    if (item) {
      item.cat = catId;
      if (item.loc === 'main') item.loc = 'both';
      void this.ctx.save();
      this.renderShortcuts();
      showToast('已移动至目标分类', 'success');
    }
  }

  renderExtendedList(): void {
    const container = document.getElementById('extended-list');
    if (!container) return;
    container.textContent = '';

    const matchQuery = (i: Shortcut) =>
      !this.drawerQuery ||
      i.name.toLowerCase().includes(this.drawerQuery) ||
      i.url.toLowerCase().includes(this.drawerQuery);

    if (this.ctx.state.catFilter === 'all') {
      let totalMatched = 0;
      this.ctx.data.categories.forEach((cat) => {
        const items = this.ctx.data.shortcuts.filter(
          (i) => (i.loc === 'extended' || i.loc === 'both') && i.cat === cat.id && matchQuery(i)
        );
        if (items.length > 0) {
          totalMatched += items.length;
          const title = document.createElement('div');
          title.className = 'drawer-section-title';
          title.textContent = cat.name;
          container.appendChild(title);

          const grid = document.createElement('div');
          grid.className = 'ext-grid';
          this.appendItemsToGrid(grid, items);
          container.appendChild(grid);
        }
      });
      if (this.drawerQuery && totalMatched === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:30px;color:var(--theme-subtext);text-align:center';
        empty.textContent = '未找到匹配的应用';
        container.appendChild(empty);
      }
    } else {
      const grid = document.createElement('div');
      grid.className = 'ext-grid';
      const items = this.ctx.data.shortcuts.filter(
        (i) => (i.loc === 'extended' || i.loc === 'both') && i.cat === this.ctx.state.catFilter && matchQuery(i)
      );
      if (this.drawerQuery && items.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:30px;color:var(--theme-subtext);text-align:center';
        empty.textContent = '当前分类下未找到匹配的应用';
        container.appendChild(empty);
      } else {
        this.appendItemsToGrid(grid, items);
        container.appendChild(grid);
      }
    }
  }

  private appendItemsToGrid(gridEl: HTMLElement, items: Shortcut[]): void {
    const frag = document.createDocumentFragment();
    items.forEach((item) => {
      const a = document.createElement('a');
      a.className = 'mini-card';
      a.draggable = true;
      a.dataset.id = item.id;
      a.onclick = (e) => {
        e.preventDefault();
        this.ctx.handleShortcutClick(item);
      };

      if (item.icon && item.icon.trim().startsWith('<svg')) {
        mountSanitizedSvg(a, item.icon, { fill: item.iconColor || undefined });
      } else {
        const img = document.createElement('img');
        img.alt = '';
        img.style.display = 'none';
        a.appendChild(img);
        const url = item.icon || this.ctx.getIconUrl(item.url);
        if (url) assetManager.loadImg(img, url);
      }

      const span = document.createElement('span');
      span.textContent = item.name;
      a.appendChild(span);

      a.oncontextmenu = (e) => {
        e.preventDefault();
        this.openEditModal(item.id);
      };

      a.addEventListener('dragstart', (e) => {
        e.stopPropagation();
        e.dataTransfer?.setData('text/plain', item.id);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        this.ctx.state.dragSrc = a;
        this.ctx.state.dragType = 'item';
        a.classList.add('dragging');
        document.getElementById('trash-zone')?.classList.add('active');
      });

      a.addEventListener('dragend', (e) => {
        e.stopPropagation();
        this.ctx.state.dragSrc = null;
        this.ctx.state.dragType = null;
        a.classList.remove('dragging');
        document.getElementById('trash-zone')?.classList.remove('active');
        document.getElementById('trash-zone')?.classList.remove('hover');
      });

      frag.appendChild(a);
    });
    gridEl.appendChild(frag);
  }

  async handleTrashDrop(e: DragEvent): Promise<void> {
    e.preventDefault();
    const trash = document.getElementById('trash-zone');
    trash?.classList.remove('active');
    trash?.classList.remove('hover');

    const el = this.ctx.state.dragSrc;
    const dragType = this.ctx.state.dragType;
    this.ctx.state.dragSrc = null;
    this.ctx.state.dragType = null;
    if (el instanceof HTMLElement && el.dataset.id && dragType === 'item') {
      const ok = await showConfirm('确定删除此快捷方式吗？', { danger: true, confirmText: '删除' });
      if (!ok) return;
      const id = el.dataset.id;
      const idx = this.ctx.data.shortcuts.findIndex((s) => s.id === id);
      if (idx > -1) {
        this.ctx.data.shortcuts.splice(idx, 1);
        await this.ctx.save();
        this.renderShortcuts();
        this.renderExtendedList();
        showToast('已删除快捷方式', 'info');
      }
    }
  }

  openEditModal(id: string | null): void {
    const item = id ? this.ctx.data.shortcuts.find((i) => i.id === id) : null;
    const cats = document.getElementById('item-cat') as HTMLSelectElement | null;
    if (cats) {
      cats.textContent = '';
      this.ctx.data.categories.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        cats.appendChild(opt);
      });
    }

    (document.getElementById('edit-id') as HTMLInputElement).value = item ? item.id : '';
    (document.getElementById('item-name') as HTMLInputElement).value = item ? item.name : '';
    (document.getElementById('item-url') as HTMLInputElement).value = item ? item.url : '';
    (document.getElementById('item-icon') as HTMLInputElement).value = item ? item.icon : '';
    (document.getElementById('item-svg-color') as HTMLInputElement).value = item ? item.iconColor || '' : '';
    const svgSizeVal = item ? item.svgSize || 60 : 60;
    const svgSizeInput = document.getElementById('item-svg-size') as HTMLInputElement;
    svgSizeInput.value = String(svgSizeVal);
    const svgSizeLbl = document.getElementById('val-item-svg-size');
    if (svgSizeLbl) svgSizeLbl.textContent = `${svgSizeVal}%`;
    svgSizeInput.oninput = () => {
      if (svgSizeLbl) svgSizeLbl.textContent = `${svgSizeInput.value}%`;
    };

    const delBtn = document.getElementById('btn-delete-shortcut') as HTMLButtonElement | null;
    if (delBtn) {
      delBtn.style.display = item ? 'inline-block' : 'none';
      delBtn.onclick = item ? () => void this.deleteShortcutById(item.id) : null;
    }

    const loc: ShortcutLoc = item ? item.loc : 'main';
    (document.getElementById('chk-loc-main') as HTMLInputElement).checked = loc === 'main' || loc === 'both';
    (document.getElementById('chk-loc-ext') as HTMLInputElement).checked = loc === 'extended' || loc === 'both';

    if (item && cats) cats.value = item.cat;
    document.getElementById('modal-shortcut')?.classList.add('active');
  }

  async deleteShortcutById(id: string): Promise<void> {
    const ok = await showConfirm('确定删除此快捷方式吗？', { danger: true, confirmText: '删除' });
    if (!ok) return;
    const idx = this.ctx.data.shortcuts.findIndex((s) => s.id === id);
    if (idx > -1) {
      this.ctx.data.shortcuts.splice(idx, 1);
      await this.ctx.save();
      this.renderShortcuts();
      this.renderExtendedList();
      document.getElementById('modal-shortcut')?.classList.remove('active');
      showToast('已删除快捷方式', 'info');
    }
  }

  saveShortcut(): void {
    const id = (document.getElementById('edit-id') as HTMLInputElement).value;
    const mainChk = (document.getElementById('chk-loc-main') as HTMLInputElement).checked;
    const extChk = (document.getElementById('chk-loc-ext') as HTMLInputElement).checked;
    let locVal: ShortcutLoc = 'main';
    if (mainChk && extChk) locVal = 'both';
    else if (extChk) locVal = 'extended';

    let url = (document.getElementById('item-url') as HTMLInputElement).value.trim();
    if (!url) {
      showToast('请输入链接地址', 'error');
      return;
    }
    if (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('ext://')) {
      url = `https://${url}`;
    }

    const name = (document.getElementById('item-name') as HTMLInputElement).value.trim() || url;
    const item: Shortcut = {
      id: id || `s${uid()}`,
      name,
      url,
      icon: (document.getElementById('item-icon') as HTMLInputElement).value.trim(),
      iconColor: (document.getElementById('item-svg-color') as HTMLInputElement).value.trim(),
      svgSize: Number((document.getElementById('item-svg-size') as HTMLInputElement).value) || 60,
      cat: (document.getElementById('item-cat') as HTMLSelectElement).value || this.ctx.data.categories[0].id,
      loc: locVal,
    };

    if (id) {
      const i = this.ctx.data.shortcuts.findIndex((x) => x.id === id);
      if (i > -1) this.ctx.data.shortcuts[i] = item;
    } else {
      this.ctx.data.shortcuts.push(item);
    }

    void this.ctx.save();
    this.renderShortcuts();
    document.getElementById('modal-shortcut')?.classList.remove('active');
    showToast('快捷方式已保存', 'success');
  }

  private reorder(sid: string, tid: string): void {
    const arr = this.ctx.data.shortcuts;
    const s = arr.findIndex((x) => x.id === sid);
    const t = arr.findIndex((x) => x.id === tid);
    if (s > -1 && t > -1) {
      const [mv] = arr.splice(s, 1);
      arr.splice(t, 0, mv);
      void this.ctx.save();
      this.renderShortcuts();
    }
  }

  renderCatList(): void {
    const list = document.getElementById('cat-list-editor');
    if (!list) return;
    list.textContent = '';

    this.ctx.data.categories.forEach((c, idx) => {
      const d = document.createElement('div');
      d.className = 'list-row';

      const info = document.createElement('div');
      info.className = 'list-info';
      const isSvg = typeof c.icon === 'string' && c.icon.trim().startsWith('<svg');
      if (isSvg) {
        mountSanitizedSvg(info, c.icon);
      } else {
        const img = document.createElement('img');
        img.alt = '';
        img.style.display = 'none';
        info.appendChild(img);
        if (c.icon) assetManager.loadImg(img, c.icon);
      }
      const nameSpan = document.createElement('span');
      nameSpan.textContent = c.name;
      info.appendChild(nameSpan);

      const actions = document.createElement('div');
      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-secondary';
      editBtn.textContent = '编辑';
      editBtn.onclick = () => this.openCatEdit(c.id);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger';
      delBtn.style.marginLeft = '6px';
      delBtn.textContent = '×';
      delBtn.onclick = () => void this.delCat(idx);

      actions.append(editBtn, delBtn);
      d.append(info, actions);
      list.appendChild(d);
    });

    const closeBtn = document.getElementById('btn-close-cats');
    if (closeBtn) closeBtn.onclick = () => document.getElementById('modal-cats')?.classList.remove('active');
    const addBtn = document.getElementById('btn-add-cat');
    if (addBtn) addBtn.onclick = () => this.openCatEdit(null);
  }

  openCatEdit(id: string | null): void {
    document.getElementById('modal-cats')?.classList.remove('active');
    document.getElementById('modal-cat-edit')?.classList.add('active');
    const cat = id ? this.ctx.data.categories.find((c) => c.id === id) : null;
    (document.getElementById('cat-edit-id') as HTMLInputElement).value = cat ? cat.id : '';
    (document.getElementById('cat-edit-name') as HTMLInputElement).value = cat ? cat.name : '';
    (document.getElementById('cat-edit-icon') as HTMLInputElement).value = cat ? cat.icon : '';
    const saveBtn = document.getElementById('btn-save-cat');
    if (saveBtn) saveBtn.onclick = () => this.saveCat();
  }

  private saveCat(): void {
    const id = (document.getElementById('cat-edit-id') as HTMLInputElement).value;
    const name = (document.getElementById('cat-edit-name') as HTMLInputElement).value.trim();
    if (!name) {
      showToast('请输入分类名称', 'error');
      return;
    }
    const icon = (document.getElementById('cat-edit-icon') as HTMLInputElement).value.trim() || DEFAULT_CAT_SVG;
    if (id) {
      const idx = this.ctx.data.categories.findIndex((c) => c.id === id);
      if (idx > -1) this.ctx.data.categories[idx] = { id, name, icon };
    } else {
      this.ctx.data.categories.push({ id: `c${uid()}`, name, icon });
    }
    void this.ctx.save();
    document.getElementById('modal-cat-edit')?.classList.remove('active');
    this.renderCatList();
    document.getElementById('modal-cats')?.classList.add('active');
    this.renderExtendedTabs();
    showToast('分类已保存', 'success');
  }

  private async delCat(i: number): Promise<void> {
    if (this.ctx.data.categories.length <= 1) {
      showToast('至少保留一个分类', 'error');
      return;
    }
    const ok = await showConfirm('删除此分类后，其中的快捷方式将移至首个分类。确定删除吗？', {
      danger: true,
      confirmText: '删除',
    });
    if (!ok) return;
    const [removed] = this.ctx.data.categories.splice(i, 1);
    const fallback = this.ctx.data.categories[0].id;
    this.ctx.data.shortcuts.forEach((s) => {
      if (s.cat === removed.id) s.cat = fallback;
    });
    if (this.ctx.state.catFilter === removed.id) this.ctx.state.catFilter = fallback;
    await this.ctx.save();
    this.renderCatList();
    this.renderExtendedTabs();
    this.renderShortcuts();
    showToast('已删除分类', 'info');
  }
}
